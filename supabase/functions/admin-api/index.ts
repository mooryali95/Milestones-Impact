import "jsr:@supabase/functions-js@2.119.1/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.119.1";
import {
  generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from "npm:@simplewebauthn/server@13.3.3";
import { slackConfigured, slackDeliver, slackPost, slackUse } from "../_shared/slack.ts";
import { loginFingerprint } from "../_shared/login-device.js";
import { knownDevice, METHOD_LABELS, ownerLoginNotice } from "./login_notice.ts";
import { bdi, MAIL_FROM_DEFAULT, mailButton, mailCode, type MailKind, mailNote, mailRows, mailShell, mailText, plain, sendCounted } from "../_shared/mail.ts";
import { SITES } from "../_shared/sites.js";
import { hasSecondFactor } from "../_shared/second_factor.js";
import { contactForRole, maskContact } from "../_shared/contact-mask.js";
import { REPLY_MAX, REPLY_SUBJECT, replyFail, replyHtml, replyText, replyTo } from "./contact_reply.ts";
import { IDLE_MS, issueTimes, openWrite, sessionAccess, slideSession } from "../_shared/admin-session.js";
import { STEP_UP_ACTIONS, stepUp, writeAccess } from "./step_up.ts";
import { claimTotpStep, consumeEmailOtp, reserveAttempt, resetTotpStep } from "./login_guard.ts";
import { verifyLoginFactors } from "./login_factors.ts";
import { readTotpSecret, TOTP_UNAVAILABLE, writeTotpSecret } from "./totp_store.ts";
import { ecoWriteBlock, isFresh, NEED_ELEVATE, NEED_SECOND, STALE } from "./write_gate.ts";

// admin-api: دخول لوحة الإدارة وكل عملياتها.
// النشر: supabase functions deploy admin-api
//
// عقد مع leaders-api (لا تغيّره دون تنسيق): جدول api_sessions،
// token_hash = sha256 hex للتوكن بلا ملح، kind = 'admin'، expires_at،
// meta.email وmeta.role ('super_admin' | 'admin' | 'viewer').
//
// مفاتيح المرور: النطاق sunkvalue.com، فالمفتاح نفسه يدخل لوحة الإدارة
// ودخول المستشار في المصفوفة. الجداول في 20261022100000_passkeys_owner.sql.

const SB_URL = Deno.env.get("SUPABASE_URL") || "";
const SB_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const RESEND = Deno.env.get("RESEND_API_KEY") || "";
const FROM = MAIL_FROM_DEFAULT;
const APP = "Milestone Impact Admin";
const RP_ID = Deno.env.get("ADMIN_RP_ID") || "sunkvalue.com";
const RP_NAME = "Milestone Impact";
// الأصول التي يُقبل منها توقيع مفتاح المرور: اللوحة والمصفوفة وحدهما. موقع المشاركين العام (SITES.mi) لا يدخل الإدارة
// ولا يسجّل مفاتيحها، فلا يُقبل منه توقيع إدارة (تدقيق الأمن 2026-12-05)
const ORIGINS = (Deno.env.get("ADMIN_ORIGINS") ||
  [SITES.admin, SITES.matrix].join(",")).split(",").map((s) => s.trim());

// عمر الجلسة (خمول منزلق وسقف مطلق) في _shared/admin-session.js، مصدره الواحد مع leaders-api واللوحة
const OTP_COOLDOWN_MS = 60 * 1000;
const OTP_TTL_MS = 10 * 60 * 1000;
const CHALLENGE_TTL_MS = 5 * 60 * 1000;
// العمليات الحساسة (مفاتيح المرور ووضع المفتاح وحده وتعديل المستخدمين وكتابات المنظومة) تتطلب دخولًا حديثًا: FRESH_MS في write_gate.ts.

const ROLES = ["super_admin", "admin", "viewer"];
// المراقب يقرأ فقط؛ هذه الإجراءات تكتب.
const WRITE_ACTIONS = ["unlock-reg", "update-reg", "save-process", "save-content", "update-contact", "reply-contact"];
const CONTACT_STATUSES = ["new", "read", "replied", "archived"];

// رد واحد لكل بريد، مسجّلًا كان أم لا، كي لا يكشف من هم المدراء.
const SENT_MSG = "إن كان البريد مسجّلًا فسيصله رمز الدخول خلال دقيقة";
const BAD_CODE_MSG = "الرمز غير صحيح أو منتهي الصلاحية";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, apikey",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  // الطلب التمهيدي يُخزَّن في المتصفح بدل أن يسبق كل طلب (تدقيق الإنتاج 2026-11-10، البندان 8.1 و9.13)
  "Access-Control-Max-Age": "86400",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

async function sha256hex(s: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function randomToken(): string {
  const b = crypto.getRandomValues(new Uint8Array(32));
  return [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
}
// رمز من 6 أرقام بمولّد تشفيري (Math.random قابل للتنبؤ)، بلا انحياز للباقي.
function randomCode(): string {
  const buf = new Uint32Array(1);
  const limit = Math.floor(0x100000000 / 1_000_000) * 1_000_000;
  do { crypto.getRandomValues(buf); } while (buf[0] >= limit);
  return String(buf[0] % 1_000_000).padStart(6, "0");
}
// الرمز يُحفظ هاشًا في email_otps.otp_code، لا نصًا صريحًا.
const otpHash = (email: string, code: string) => sha256hex(`admin-otp:${email}:${code}`);
const isEmail = (s: string) => /^[^\s@<>"'();,]+@[^\s@<>"'();,]+\.[a-z]{2,}$/i.test(s) && s.length <= 254;

// ── TOTP (RFC 6238) ──
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
function b32enc(b: Uint8Array): string {
  let o = "", bits = 0, val = 0;
  for (const x of b) { val = (val << 8) | x; bits += 8; while (bits >= 5) { bits -= 5; o += B32[(val >> bits) & 31]; } }
  if (bits > 0) o += B32[(val << (5 - bits)) & 31];
  return o;
}
function b32dec(s: string): Uint8Array {
  s = s.toUpperCase().replace(/=+$/, "");
  const o: number[] = []; let bits = 0, val = 0;
  for (const c of s) { const i = B32.indexOf(c); if (i < 0) continue; val = (val << 5) | i; bits += 5; if (bits >= 8) { bits -= 8; o.push((val >> bits) & 0xff); } }
  return new Uint8Array(o);
}
async function hotp(secret: string, counter: bigint): Promise<string> {
  const ck = await crypto.subtle.importKey("raw", b32dec(secret) as BufferSource, { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  const buf = new ArrayBuffer(8);
  new DataView(buf).setBigUint64(0, counter);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", ck, buf));
  const off = sig[19] & 0xf;
  return ((((sig[off] & 0x7f) << 24) | ((sig[off + 1] & 0xff) << 16) | ((sig[off + 2] & 0xff) << 8) | (sig[off + 3] & 0xff)) % 1_000_000).toString().padStart(6, "0");
}
// الخطوة الزمنية المطابقة (للتحقق الإضافي الذي يمنع الرمز نفسه مرتين)، أو null
async function totpMatch(secret: string, token: string, win = 1): Promise<bigint | null> {
  if (!/^\d{6}$/.test(token)) return null;
  const t = BigInt(Math.floor(Date.now() / 1000 / 30));
  for (let i = -win; i <= win; i++) if (await hotp(secret, t + BigInt(i)) === token) return t + BigInt(i);
  return null;
}
function genSecret(): string { return b32enc(crypto.getRandomValues(new Uint8Array(20))); }
function totpUri(secret: string, email: string): string {
  return `otpauth://totp/${encodeURIComponent(APP)}:${encodeURIComponent(email)}?secret=${secret}&issuer=${encodeURIComponent(APP)}&algorithm=SHA1&digits=6&period=30`;
}

// البريد بالقالب الموحّد (_shared/mail.ts)
// كل رسالة بالعداد الموحد (D15): رمز الدخول code، والتنبيه الأمني alert، وما سواهما notify
const MAIL_CAP = Number(Deno.env.get("LEADERS_MAIL_DAILY_CAP") || "80") || 80;
const counter = createClient(SB_URL, SB_KEY);
slackUse(counter);
const sendEmail = async (to: string, subject: string, html: string, kind: MailKind = "notify") =>
  (await sendCounted(counter, to, subject, html, { kind, source: "admin-api", cap: MAIL_CAP, key: RESEND, from: FROM, purpose: kind === "code" ? "دخول الإدارة" : null })).ok;
const ADMIN_MAIL = { family: "access" as const };
const otpHtml = (code: string) => mailShell("رمز الدخول إلى لوحة الإدارة", `
${mailText("أدخل هذا الرمز في صفحة الدخول لإكمال تسجيل دخولك.")}
${mailCode(code, "صالح 10 دقائق ولمرة واحدة.")}`, ADMIN_MAIL);

// بلا أنواع مولَّدة للقاعدة: العميل any كما في send-otp حتى يمر deno check لكل الدوال (المرحلة ي)
// deno-lint-ignore no-explicit-any
type SB = any;

// القفل لكل شبكة (5 للعنوان) وسقف للبريد كله (20) خلال ربع ساعة، والمحاولة تُحجز ذريًا قبل فحص الرمز: login_guard.ts
// (تدقيق 2026-11-14، N8؛ وتقرير الأمن 2026-11-27: كان العد قبل التسجيل فتتجاوزه الطلبات المتزامنة)
const RATE_MSG = { success: false, message: "تجاوزت عدد المحاولات، انتظر 15 دقيقة" };
// رمز تطبيق المصادقة لهذا المدير: يطابق ثم تُحجز خطوته، فلا يُقبل الرمز نفسه مرتين لأي غرض
async function useTotp(sb: SB, userId: string, secret: string, code: string): Promise<boolean> {
  const step = await totpMatch(secret, code);
  return step !== null && await claimTotpStep(sb, userId, step);
}
// رموز الدخول لبريد واحد في اليوم: بلا هذا الحد يستنزف طلب متكرر كل دقيقة حصة رموز المنصة كلها
const OTP_PER_EMAIL_DAY = 12;

// الجلسة صالحة فقط إن كان صاحبها ما زال نشطًا؛ والدور يُقرأ من admin_users
// لا من meta، فيسري سحب الصلاحية فورًا دون انتظار انتهاء الجلسة.
async function getAdminSession(sb: SB, token: string, quiet = false) {
  if (!token || token.length < 32) return null;
  const { data } = await sb.from("api_sessions").select("subject, meta, expires_at")
    .eq("token_hash", await sha256hex(token)).eq("kind", "admin").limit(1);
  if (!data?.length) return null;
  if (new Date(data[0].expires_at as string).getTime() < Date.now()) return null;
  const userId = data[0].subject as string;
  const { data: us } = await sb.from("admin_users")
    .select("role_id, is_active, email, name, is_owner, passkey_only").eq("id", userId).limit(1);
  if (!us?.length || !us[0].is_active) return null;
  const meta = (data[0].meta || {}) as Record<string, unknown>;
  // وضع المفتاح وحده يُسقط الجلسات التي فُتحت برمز قبل تفعيله.
  if (us[0].passkey_only && meta.method !== "passkey") return null;
  // الانزلاق: من يعمل لا تسقط جلسته عند 4 ساعات من الدخول، والسقف المطلق في meta.abs_exp لا يتجاوزه التمديد
  await slideSession(sb, await sha256hex(token), data[0] as any, Date.now(), quiet);
  // جلسة الاطلاع: طريقتها الآن «read» حتى تأكيد الهوية، فتردها حراس الكتابة والحداثة كلها (_shared/admin-session.js)
  const now = sessionAccess(meta);
  return {
    userId,
    role: String(us[0].role_id || ""),
    email: String(us[0].email || meta.email || ""),
    name: String(us[0].name || ""),
    isOwner: !!us[0].is_owner,
    passkeyOnly: !!us[0].passkey_only,
    method: now.method, authAt: now.authAt, remembered: now.remembered, reading: now.reading,
    // حتى متى يبقى التعديل مفتوحًا في جلسة الاطلاع: تعرف به اللوحة حالها عند التحميل قبل رد me
    writeUntil: now.remembered && !now.reading ? Math.min(Number(meta.write_exp), Number(meta.write_abs)) : 0,
  };
}

async function revokeSessions(sb: SB, userId: string) {
  await sb.from("api_sessions").delete().eq("kind", "admin").eq("subject", String(userId));
}

// معرّف حساب Supabase Auth لهذا البريد، يُنشأ مؤكَّدًا إن لم يوجد. الدخول نفسه
// لا يمر بـ Auth (رمز البريد أو مفتاح المرور عبر هذه الدالة)، فلا كلمة مرور.
async function authUserId(sb: SB, email: string): Promise<string | null> {
  const { data, error } = await sb.auth.admin.createUser({ email, email_confirm: true });
  if (data?.user?.id) return data.user.id;
  if (error) console.error("admin-api createUser:", error.message);
  for (let page = 1; page <= 20; page++) {
    const { data: list } = await sb.auth.admin.listUsers({ page, perPage: 1000 });
    const found = list?.users?.find((u: any) => (u.email || "").toLowerCase() === email);
    if (found) return found.id;
    if (!list?.users?.length || list.users.length < 1000) break;
  }
  return null;
}

// trustedIp: عنوان رأس الوكيل وحده (cf-connecting-ip يكتبه Cloudflare ولا يمرره من العميل). أول x-forwarded-for يرسله العميل
// فيُزوَّر، فلا يدخل قرارًا أمنيًا: بصمة «الجهاز المعروف» منه وحده، وبلاه لا بصمة فيُعد الجهاز جديدًا ويُرسل البريد
type Ctx = { ip: string; ua: string; trustedIp?: string };
const clientCtx = (req: Request): Ctx => ({
  ip: req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "",
  trustedIp: req.headers.get("cf-connecting-ip")?.trim() || "",
  ua: (req.headers.get("user-agent") || "").slice(0, 300),
});

// يُصدر جلسة إدارة. method وauth_at يحددان ما تسمح به الجلسة من عمليات حساسة.
// passkeyUsedBefore: مفتاح المرور الذي دخل به سبق استعماله (last_used_at قبل هذا الدخول)، أحد شرطي «الجهاز المعروف»
async function issueSession(sb: SB, user: Record<string, unknown>, email: string, method: "passkey" | "totp" | "email", ctx: Ctx, passkeyUsedBefore = false, wantRemember = false) {
  const token = randomToken();
  const now = Date.now();
  // «ابقني داخلًا للاطلاع»: لمن دخل بعامل ثانٍ وحده. ومن دخل برمز البريد يؤكد هويته أولًا ثم تُحوَّل جلسته (step_up.ts)
  const remember = wantRemember && hasSecondFactor(method);
  const t = issueTimes(now, remember);
  const { error } = await sb.from("api_sessions").insert({
    token_hash: await sha256hex(token), kind: "admin", subject: String(user.id),
    meta: { role: user.role_id, name: user.name, email, method, auth_at: now, abs_exp: t.abs_exp, ip: ctx.ip, ua: ctx.ua, login_at: now, ...(remember ? { remember: true, ...openWrite(method, now) } : {}) },
    expires_at: t.expires_at,
  });
  if (error) throw error;
  await sb.from("admin_users").update({ last_login: new Date().toISOString() }).eq("id", user.id);
  // بصمة الجهاز (تجزئة العنوان المقرب من رأس الوكيل الموثوق ووصف المتصفح، _shared/login-device.js) تُحفظ في سطر الدخول بلا نص المتصفح.
  // والمعرفة تُسأل قبل كتابة السطر، فلا يطابق الدخول نفسه
  let fp: string | null = null;
  try { fp = await loginFingerprint(ctx.trustedIp ?? "", ctx.ua); } catch { fp = null; }
  const device = user.is_owner
    ? ((await knownDevice(sb, { userId: String(user.id), method, fp, passkeyUsedBefore })) ? "known" : "new")
    : null;
  try {
    await sb.from("admin_audit_log").insert({
      user_id: user.id, user_email: email, action: "login",
      meta: { role: user.role_id, method, ip: ctx.ip, ...(fp ? { fp } : {}), ...(device ? { device } : {}) },
    });
  } catch { /* audit best-effort */ }
  // المالك: جهاز جديد بالبريد وSlack، وجهاز معروف بسطر Slack وحده (والبريد احتياطه)، login_notice.ts.
  // يُكمل بعد الرد إن أمكن، فلا ينتظر الدخول نشر Slack
  if (device) {
    const job = ownerLoginNotice({
      sb, mail: (title, rows) => securityMail(email, title, rows),
      slackPost: (text) => slackPost("alerts", text), slackDeliver: (text) => slackDeliver("alerts", text), slackConfigured,
    }, method, device, [["الطريقة", METHOD_LABELS[method]], ["عنوان IP", ctx.ip || "غير معروف"], ["المتصفح", ctx.ua || "غير معروف"], ...(remember ? [["المدة", "30 يومًا للاطلاع على هذا الجهاز"] as [string, string]] : [])])
      .catch((e) => console.error("admin-api owner login notice:", e));
    // deno-lint-ignore no-explicit-any
    const rt = (globalThis as any).EdgeRuntime;
    if (typeof rt?.waitUntil === "function") rt.waitUntil(job);
    else await job;
  }
  // بلا مفتاح مرور: تعرض اللوحة إنشاءه بعد الدخول. تعذّر العدّ لا يعرض شيئًا
  const { count: keys } = await sb.from("admin_passkeys").select("id", { count: "exact", head: true }).eq("admin_id", user.id);
  return {
    token,
    user: {
      id: user.id, name: user.name, role: user.role_id, email, totp_enabled: !!user.totp_enabled,
      // طريقة الدخول: اللوحة تعرف من أول رسم أن جلسة رمز البريد للقراءة، ثم يؤكدها «me»
      is_owner: !!user.is_owner, passkey_only: !!user.passkey_only, method, ...(remember ? { remembered: true, write_until: now + IDLE_MS } : {}), ...(keys === 0 ? { no_passkey: true } : {}),
    },
  };
}

// تنبيه أمني بالبريد: إضافة مفتاح أو حذفه، تغيير وضع الدخول، دخول المالك (login_notice.ts يقرر متى).
async function securityMail(to: string, title: string, rows: [string, string][]) {
  const when = new Date().toLocaleString("ar-SA-u-nu-latn", { timeZone: "Asia/Riyadh" });
  const html = mailShell(title, `
${mailRows(rows.concat([["الوقت", when]]).map(([k, v]) => [k, v, /^[\x00-\x7F]*$/.test(v)] as [string, string, boolean]))}
${mailNote("إن لم تكن أنت، ادخل فورًا وأنهِ الجلسات الأخرى واحذف أي مفتاح لا تعرفه.")}`, { ...ADMIN_MAIL, footnote: "" });
  if (!(await sendEmail(to, `تنبيه أمني: ${plain(title)} — ${APP}`, html, "alert"))) console.error("admin-api securityMail failed");
}

// ── WebAuthn ──
// bytea عبر PostgREST يُكتب ويُقرأ نصًا سداسيًا يبدأ بـ \x
const toBytea = (u: Uint8Array) => "\\x" + Array.from(u, (b) => b.toString(16).padStart(2, "0")).join("");
function fromBytea(s: string): Uint8Array<ArrayBuffer> {
  const hex = s.startsWith("\\x") ? s.slice(2) : s;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
  return out;
}
function challengeOf(response: unknown): string {
  try {
    const r = response as { response?: { clientDataJSON?: string } };
    const b64 = String(r?.response?.clientDataJSON || "").replace(/-/g, "+").replace(/_/g, "/");
    return String(JSON.parse(atob(b64)).challenge || "");
  } catch { return ""; }
}
async function saveChallenge(sb: SB, challenge: string, purpose: "register" | "authenticate" | "step_up", subject: string | null) {
  const { error } = await sb.from("webauthn_challenges").insert({
    scope: "admin", purpose, subject, challenge, expires_at: new Date(Date.now() + CHALLENGE_TTL_MS).toISOString(),
  });
  if (error) throw error;
}
// يستهلك التحدي مرة واحدة فقط.
async function takeChallenge(sb: SB, challenge: string, purpose: string) {
  if (!challenge) return null;
  const { data } = await sb.from("webauthn_challenges").update({ consumed_at: new Date().toISOString() })
    .eq("challenge", challenge).eq("scope", "admin").eq("purpose", purpose).is("consumed_at", null)
    .gt("expires_at", new Date().toISOString()).select("*");
  return data?.[0] || null;
}
// سقف لتحديات الدخول المجهولة كي لا يُغرَق الجدول.
async function challengeFlood(sb: SB): Promise<boolean> {
  const since = new Date(Date.now() - 60 * 1000).toISOString();
  const { count } = await sb.from("webauthn_challenges").select("*", { count: "exact", head: true })
    .eq("scope", "admin").gte("created_at", since);
  return (count ?? 0) >= 60;
}

// whitelists: what admin sessions may write
const PROCESS_FIELDS = ["insight", "why_it_matters", "description", "outputs", "duration", "feeds", "fed_by"];
// is_test: وسم حساب اختبار (20261129160000). يكتبه هذا المسار وحده بصلاحية الكتابة (المدير)، ويُدقَّق بالفاعل والوقت،
// فيُستبعد من إحصاءات المصفوفة و«متوقفون وطلبات إعادة فتح» وحدها، ويبقى في القوائم بشارة. لا قاعدة له في الواجهة.
const REG_ADMIN_FIELDS = ["submitted", "submittedAt", "reopenRequested", "dates", "confirmed", "is_test"];
// مواعيد التسجيل وتأكيدها: مفاتيح العمليات الست عشرة وحدها، والقيمة تاريخ صحيح أو منطقية
const PROC_KEY = /^(creation|innovation|establishment|making)-[1-4]$/;
function cleanRegField(k: string, v: unknown): unknown {
  if (k === "dates") {
    if (!v || typeof v !== "object") throw new Error("مواعيد غير صحيحة");
    const out: Record<string, string> = {};
    for (const [key, d] of Object.entries(v as Record<string, unknown>)) {
      if (!PROC_KEY.test(key)) throw new Error(`عملية غير معروفة: ${key}`);
      if (d == null || d === "") continue;
      if (Number.isNaN(Date.parse(String(d)))) throw new Error(`تاريخ غير صحيح: ${key}`);
      out[key] = String(d).slice(0, 10);
    }
    return out;
  }
  if (k === "confirmed") {
    if (!v || typeof v !== "object") throw new Error("تأكيدات غير صحيحة");
    const out: Record<string, boolean> = {};
    for (const [key, c] of Object.entries(v as Record<string, unknown>)) {
      if (!PROC_KEY.test(key)) throw new Error(`عملية غير معروفة: ${key}`);
      if (c === true) out[key] = true;
    }
    return out;
  }
  if (k === "submitted" || k === "reopenRequested") return v === true;
  // قيمة منطقية صريحة لا تُخمَّن: «"false"» نصًا كانت ستُقرأ وسمًا
  if (k === "is_test") { if (typeof v !== "boolean") throw new Error("وسم الاختبار غير صحيح"); return v; }
  if (k === "submittedAt") return v ? new Date(String(v)).toISOString() : null;
  return v;
}
const CONTACT_FIELDS = ["status", "context"];

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    const body = await req.json();
    const action = body.action as string;
    const sb: SB = createClient(SB_URL, SB_KEY);

    // ══ ping: مسبار النشر والمراقبة (RUNBOOK.md §1 و§3)؛ طلب مفتوح يمر بالقاعدة فعلًا ولا يكشف شيئًا ══
    if (action === "ping") {
      const t0 = Date.now();
      const { error } = await sb.from("api_sessions").select("id").limit(1);
      if (error) throw error;
      return json({ success: true, fn: "admin-api", db_ms: Date.now() - t0 });
    }

    // ══ login-send: same reply whether or not the email is an admin ══
    // مطابقة البريد تامة (eq) لا ilike في الدخول والتحقق والاستعادة: البريد يقبل «_» و«%»، وهما في ilike حرفان
    // شاملان، فكان صاحب بريد مثل a_b@example.com يطابق حساب مدير a.b@example.com ويتسلم رمزه على بريده هو
    // (التدقيق الشامل 2026-11-11، server-sec-1). البريد يُخزَّن بحروف صغيرة عند الإنشاء (newEmail) ويُطبَّع هنا كذلك.
    if (action === "login-send") {
      const email = String(body.email || "").trim().toLowerCase();
      if (!isEmail(email)) return json({ success: false, message: "البريد غير صحيح" }, 400);
      const since = new Date(Date.now() - OTP_COOLDOWN_MS).toISOString();
      const { data: recent } = await sb.from("email_otps").select("id").eq("email", email).gte("created_at", since).limit(1);
      if (recent?.length) return json({ success: false, message: "يرجى الانتظار دقيقة قبل إعادة الإرسال" }, 429);
      const { count: today } = await sb.from("email_otps").select("id", { count: "exact", head: true })
        .eq("email", email).gte("created_at", new Date(Date.now() - 864e5).toISOString());
      if ((today ?? 0) >= OTP_PER_EMAIL_DAY) return json({ success: true, message: SENT_MSG });   // الرد نفسه: لا يكشف أن البريد لمدير

      // رمز البريد عامل أول للجميع، ومن فعّل TOTP يتبعه رمز التطبيق (login_factors.ts).
      // ومن جعل دخوله بمفتاح المرور وحده لا يُرسل له رمز.
      const { data: admins } = await sb.from("admin_users").select("id, is_active, passkey_only").eq("email", email).limit(1);
      if (admins?.length && admins[0].is_active && !admins[0].passkey_only) {
        const code = randomCode();
        const exp = new Date(Date.now() + OTP_TTL_MS).toISOString();
        const { error } = await sb.from("email_otps")
          .insert({ email, otp_code: await otpHash(email, code), verified: false, expires_at: exp });
        if (error) throw error;
        await sendEmail(email, `رمز الدخول: ${code} — ${APP}`, otpHtml(code), "code");
      }
      return json({ success: true, message: SENT_MSG });
    }

    // ══ recovery-request: فقد المدير مفتاح مروره أو تطبيق المصادقة ══
    // الرد واحد لكل بريد. يُبلَّغ المالك ليعيد الوصول من «المستخدمون»، ويُبلَّغ صاحب الحساب بما يحدث.
    // الرسالتان بنوع alert (صف admin_recovery_request المقفل في notify-routing.js): استرداد حساب لا تحجبه حصة الإشعارات.
    if (action === "recovery-request") {
      const email = String(body.email || "").trim().toLowerCase();
      if (!isEmail(email)) return json({ success: false, message: "البريد غير صحيح" }, 400);
      const reply = json({ success: true, message: "إن كان البريد لحساب إدارة يدخل بمفتاح مرور أو تطبيق مصادقة، أُبلغ المالك ليعيد وصولك، ويصلك بريد بذلك." });
      const { data: u } = await sb.from("admin_users").select("id, name, email, is_active, totp_enabled, passkey_only, is_owner").eq("email", email).limit(1);
      const user = u?.[0];
      let hasKey = false;
      if (user && !(user.totp_enabled || user.passkey_only)) {
        const { count } = await sb.from("admin_passkeys").select("id", { count: "exact", head: true }).eq("admin_id", user.id);
        hasKey = (count ?? 0) > 0;
      }
      if (!user?.is_active || user.is_owner || !(user.totp_enabled || user.passkey_only || hasKey)) return reply;
      const hourAgo = new Date(Date.now() - 36e5).toISOString();
      const { count } = await sb.from("admin_audit_log").select("id", { count: "exact", head: true }).eq("action", "recovery-request").eq("user_id", user.id).gte("created_at", hourAgo);
      if ((count ?? 0) >= 1) return reply;
      await sb.from("admin_audit_log").insert({ user_id: user.id, user_email: user.email, action: "recovery-request", meta: { ip: req.headers.get("x-forwarded-for") || null } });
      const { data: owners } = await sb.from("admin_users").select("email").eq("is_owner", true).eq("is_active", true);
      for (const o of owners || []) {
        await sendEmail(o.email, `طلب استعادة وصول: ${user.name} — ${APP}`, mailShell("طلب استعادة وصول", `
${mailText(`طلب <b>${bdi(user.name)}</b> (<span dir="ltr">${bdi(user.email)}</span>) استعادة الدخول إلى لوحة الإدارة، لفقده ${user.passkey_only || hasKey ? "مفتاح المرور" : "تطبيق المصادقة"}.`)}
${mailNote("إن عرفت أنه طلبه: من «المستخدمون» اضغط «إعادة الوصول» لحسابه، فيدخل برمز البريد ثم يضبط وسيلته من جديد. وإن لم تعرف، تجاهل الطلب.")}
${mailButton(SITES.admin, "افتح لوحة الإدارة")}`, { family: "access", preheader: `${user.name} يطلب استعادة الدخول`, footnote: "" }), "alert");
      }
      await sendEmail(user.email, `وصل طلب استعادة الوصول — ${APP}`, mailShell("وصل طلب استعادة الوصول", `
${mailText(`أهلًا ${bdi(user.name)}، أُبلغ مالك اللوحة بطلبك. حين يعيد وصولك تدخل برمز يصل إلى بريدك، ثم تضبط مفتاح مرور أو تطبيق مصادقة جديدًا من الإعدادات.`)}
${mailNote("إن لم تطلب هذا، أبلغ المالك فورًا.")}`, { family: "access", preheader: "أُبلغ مالك اللوحة بطلبك" }), "alert");
      return reply;
    }

    // ══ login-verify: رمز البريد، ثم رمز التطبيق (totp) لمن فعّله: عاملان لا عامل يحل محل آخر (login_factors.ts) ══
    if (action === "login-verify") {
      const email = String(body.email || "").trim().toLowerCase();
      const code = String(body.code || "");
      if (!email || !/^\d{6}$/.test(code)) return json({ success: false, message: "الرمز يجب أن يكون 6 أرقام" }, 400);
      const ip = clientCtx(req).ip;
      const attempt = await reserveAttempt(sb, email, ip);
      if (!attempt.ok) return json(RATE_MSG, 429);

      const { data: admins } = await sb.from("admin_users")
        .select("id, name, role_id, is_active, totp_secret, totp_enabled, is_owner, passkey_only").eq("email", email).limit(1);
      const row = admins?.[0];
      // السر من القاعدة مفكوكًا (totp_store.ts، مشفر منذ 20261207100100)، والعمود النصي احتياط ما قبل الترحيل
      const material = row?.totp_enabled ? await readTotpSecret(sb, String(row.id), row.totp_secret) : null;
      const user = row && {
        ...row,
        totp_secret: material?.state === "ok" ? material.secret : null,
        totp_error: material?.state === "error",
      };

      const { verified, method, needTotp, totpUnavailable } = await verifyLoginFactors(user, { code, totp: String(body.totp || "") }, {
        findEmailOtp: async (c) => {
          const { data: otps } = await sb.from("email_otps").select("id")
            .eq("email", email).eq("otp_code", await otpHash(email, c)).eq("verified", false).gte("expires_at", new Date().toISOString())
            .order("created_at", { ascending: false }).limit(1);
          return otps?.length ? String(otps[0].id) : null;
        },
        // التعليم مشروط بأنه لم يُستعمل: طلبان متزامنان بالرمز نفسه ينجح أحدهما
        consumeEmailOtp: (id) => consumeEmailOtp(sb, id),
        useTotp: (uid, secret, c) => useTotp(sb, uid, secret, c),
      });
      // رمز البريد الصحيح بانتظار رمز التطبيق ليس محاولة خاطئة؛ والخطأ في رمز التطبيق بعده يُعد كأي رمز خاطئ
      await attempt.done((verified || !!needTotp || !!totpUnavailable) && !!user);
      if (needTotp) return json({ success: false, code: "need_totp", message: "أدخل الرمز من تطبيق المصادقة لإكمال الدخول" });
      if (totpUnavailable) return json(TOTP_UNAVAILABLE, 503);
      if (!verified || !user) return json({ success: false, message: BAD_CODE_MSG });
      return json({ success: true, ...(await issueSession(sb, row, email, method, clientCtx(req), false, body.remember === true)) });
    }

    // ══ passkey-login: بلا بريد، المتصفح يعرض مفاتيح sunkvalue.com المحفوظة ══
    if (action === "passkey-login-options") {
      if (await challengeFlood(sb)) return json({ success: false, message: "محاولات كثيرة، انتظر دقيقة" }, 429);
      const options = await generateAuthenticationOptions({ rpID: RP_ID, userVerification: "required" });
      await saveChallenge(sb, options.challenge, "authenticate", null);
      return json({ success: true, options });
    }

    if (action === "passkey-login-verify") {
      const ch = await takeChallenge(sb, challengeOf(body.response), "authenticate");
      if (!ch) return json({ success: false, message: "انتهت مهلة العملية، حاول مرة أخرى" }, 400);
      const credId = String(body.response?.id || "");
      const { data: pks } = await sb.from("admin_passkeys").select("*").eq("credential_id", credId).limit(1);
      const pk = pks?.[0];
      if (!pk) return json({ success: false, code: "unknown_passkey", message: "هذا المفتاح غير مسجّل لحساب إدارة، ادخل بالبريد ثم أضفه من الإعدادات" }, 404);
      let v;
      try {
        v = await verifyAuthenticationResponse({
          response: body.response, expectedChallenge: ch.challenge, expectedOrigin: ORIGINS, expectedRPID: RP_ID,
          requireUserVerification: true,
          credential: { id: pk.credential_id, publicKey: fromBytea(pk.public_key), counter: Number(pk.sign_count), transports: pk.transports || undefined },
        });
      } catch (e) {
        console.error("admin-api passkey verify:", e);
        return json({ success: false, message: "تعذّر التحقق من مفتاح المرور" }, 400);
      }
      if (!v.verified) return json({ success: false, message: "تعذّر التحقق من مفتاح المرور" }, 400);
      const usedBefore = !!pk.last_used_at;
      await sb.from("admin_passkeys").update({ sign_count: v.authenticationInfo.newCounter, last_used_at: new Date().toISOString() }).eq("id", pk.id);
      const { data: us } = await sb.from("admin_users")
        .select("id, name, email, role_id, is_active, totp_enabled, is_owner, passkey_only").eq("id", pk.admin_id).limit(1);
      const user = us?.[0];
      if (!user?.is_active) return json({ success: false, message: "الحساب غير نشط" }, 403);
      const email = String(user.email || "").toLowerCase();
      return json({ success: true, ...(await issueSession(sb, user, email, "passkey", clientCtx(req), usedBefore, body.remember === true)) });
    }

    // ══ everything below requires a valid admin session ══
    const bearer = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const tok = String(body.token || bearer || "");
    const session = await getAdminSession(sb, tok, body.quiet === true);
    if (!session) return json({ success: false, message: "انتهت الجلسة، سجّل دخولك مجددًا" }, 401);
    const role = session.role;
    const adminEmail = session.email;
    // ما يُعرض من بيانات التواصل: جلسة الاطلاع كالإدارة للقراءة فقط حتى تأكيد الهوية
    const seen = session.reading ? "viewer" : role;
    // شاشات المنظومة بصلاحيتها ECO لا بالدور، فتُحجب في جلسة الاطلاع وحدها. وreadMark كما في leaders-api (identity.js)
    const noContact = <T>(rows: T): T => (session.reading ? maskContact(rows) as T : rows);
    const readMark = session.reading ? { reading: true } : {};

    const audit = async (act: string, meta: Record<string, unknown> = {}) => {
      try { await sb.from("admin_audit_log").insert({ user_id: session.userId, user_email: adminEmail, action: act, meta }); } catch { /* best-effort */ }
    };

    // ══ التحقق الإضافي قبل تغيير مفتاح المساعد (step_up.ts): مفتاح مرور بالبصمة أو رمز تطبيق المصادقة ══
    if (STEP_UP_ACTIONS.includes(action)) {
      const r = await stepUp(action, body, {
        userId: String(session.userId), role, email: adminEmail, method: session.method, passkeyOnly: session.passkeyOnly, remembered: session.remembered,
      }, {
        sb, sessionHash: await sha256hex(tok), ip: clientCtx(req).ip, rpId: RP_ID, origins: ORIGINS,
        genOptions: generateAuthenticationOptions, verifyAuth: verifyAuthenticationResponse, matchTotp: (sec, code) => totpMatch(sec, code),
        totpSecret: (uid, plainSecret) => readTotpSecret(sb, uid, plainSecret),
        reserveAttempt, claimTotpStep, saveChallenge, takeChallenge, challengeFlood, challengeOf, fromBytea,
      });
      // تفعيل الكتابة في جلسة المالك كدخوله: يصله بريد أمني
      // وفي جلسة الاطلاع يتكرر التأكيد كل يوم عمل على الجهاز نفسه: لا بريد من جهاز معروف، والسجل يحفظه
      const again = async () => {
        const ctx = clientCtx(req);
        const fp = await loginFingerprint(ctx.trustedIp ?? "", ctx.ua).catch(() => null);
        return await knownDevice(sb, { userId: String(session.userId), method: String(r.body.method), fp, passkeyUsedBefore: r.usedBefore === true });
      };
      if (r.status === 200 && r.body.elevated && session.isOwner && !(session.remembered && await again())) {
        await securityMail(adminEmail, "تفعيل الكتابة في جلستك", [["الطريقة", METHOD_LABELS[String(r.body.method)] || String(r.body.method)], ["عنوان IP", clientCtx(req).ip || "غير معروف"]]);
      }
      return json(r.body, r.status);
    }

    // ══ من أنا الآن: الدور وطريقة دخول الجلسة وصلاحية الكتابة كما يحكم بها الخادم، فلا تخمّن اللوحة من الدور وحده ══
    if (action === "me") {
      return json({
        success: true, role, method: session.method || null, is_owner: session.isOwner, passkey_only: session.passkeyOnly,
        remembered: session.remembered, reading: session.reading, write_until: session.writeUntil, ...writeAccess(role, session.method),
      });
    }

    if (WRITE_ACTIONS.includes(action) && role !== "admin" && role !== "super_admin") {
      return json({ success: false, message: "صلاحية المراقب للقراءة فقط" }, 403);
    }
    // كتابات هذه الدالة بعامل ثانٍ، كحارس الكتابة في leaders-api (requireWrite): جلسة رمز البريد للقراءة
    if (WRITE_ACTIONS.includes(action) && !hasSecondFactor(session.method)) {
      return json(NEED_ELEVATE, 403);
    }
    // كتابات المنظومة (وصل المنتجات وقرار الترقية ومنح الأدوات وسحبها) بعامل ثانٍ ودخول حديث، والقائمة في write_gate.ts مصدرها
    // الواحد؛ القراءة بصلاحية ECO وحدها كما هي (عيب التدقيق 2)
    const ecoBlocked = ecoWriteBlock(action, session);
    if (ecoBlocked) return json(ecoBlocked, 403);

    // ══ حراس أمان الحساب: حداثة الدخول، ومفتاح المرور ══
    const fresh = isFresh(session.authAt);
    const NEED_PASSKEY = { success: false, code: "reauth_passkey", message: "هذه العملية تتطلب تأكيد هويتك بمفتاح مرور مسجّل" };
    const myPasskeys = async () => {
      const { data } = await sb.from("admin_passkeys")
        .select("id, credential_id, transports, device_label, backed_up, created_at, last_used_at")
        .eq("admin_id", session.userId).order("created_at", { ascending: true });
      return data || [];
    };

    // جلسة رمز البريد عامل واحد. تسجيل عامل ثانٍ (TOTP أو مفتاح مرور) يجعل جلسات الحساب التالية «عاملًا ثانيًا» تمر
    // بحارس الكتابة في leaders-api، فبلا حارس يصير بريد مدير مخترق، أو رمز بريد مخمَّن، مديرًا بكامل الصلاحية
    // (sec-authn-v-totp-enroll، تدقيق الجاهزية 14 نوفمبر). القاعدة: الجلسة حديثة دائمًا، ومن له عامل ثانٍ لا يسجّل غيره
    // إلا بجلسة عامل ثانٍ (مفتاح أو TOTP)، وحساب بلا عامل ثانٍ (جديد، أو أعاد المالك وصوله) يسجّل أول عامل برمز البريد
    // ويُبلَّغ المالكون بذلك. وكل تفعيل أو تعطيل أو أول مفتاح يصل صاحب الحساب والمالكين ببريد أمني.
    const SECOND_FACTOR = hasSecondFactor(session.method);
    const totpEnrollBlocked = async () => {
      if (!fresh) return json(STALE, 403);
      if (!SECOND_FACTOR && (await myPasskeys()).length) return json(NEED_PASSKEY, 403);
      return null;
    };
    const notifyAccountAndOwners = async (title: string, extra: [string, string][] = []) => {
      const rows: [string, string][] = [["الحساب", adminEmail], ...extra, ["طريقة دخول الجلسة", METHOD_LABELS[session.method] || session.method], ["عنوان IP", clientCtx(req).ip || "غير معروف"]];
      await securityMail(adminEmail, title, rows);
      const { data: owners } = await sb.from("admin_users").select("email").eq("is_owner", true).eq("is_active", true);
      for (const o of owners || []) if (String(o.email).toLowerCase() !== adminEmail.toLowerCase()) await securityMail(String(o.email), title, rows);
    };
    // تعديل المستخدمين وكتابات هذه الدالة بعامل ثانٍ وجلسة حديثة (NEED_SECOND وSTALE في write_gate.ts)، كحارس الكتابة في
    // leaders-api: جلسة رمز بريد مسروق لا تضيف حسابًا جديدًا تدخل به، ولا ترفع دورًا، ولا تعيد وصول أحد

    // ══ TOTP self-management — always operates on the session's OWN user ══
    // تغيير TOTP المفعّل أو تعطيله يتطلب رمزه الحالي، فلا تكفي جلسة مسروقة لإزالته.
    if (action === "setup-totp" || action === "reset-totp" || action === "disable-totp") {
      const { data: us } = await sb.from("admin_users").select("totp_enabled, totp_secret").eq("id", session.userId).limit(1);
      const enabled = !!us?.[0]?.totp_enabled;
      if (action === "setup-totp" && enabled) return json({ success: false, message: "TOTP مفعّل بالفعل" });
      if (action !== "setup-totp" && !enabled) return json({ success: false, message: "TOTP غير مفعّل" });
      if (action !== "disable-totp") { const blocked = await totpEnrollBlocked(); if (blocked) return blocked; }
      if (enabled && action !== "setup-totp") {
        const attempt = await reserveAttempt(sb, adminEmail, clientCtx(req).ip);
        if (!attempt.ok) return json(RATE_MSG, 429);
        const material = await readTotpSecret(sb, String(session.userId), us?.[0]?.totp_secret);
        if (material.state === "error") { await attempt.done(true); return json(TOTP_UNAVAILABLE, 503); }
        const ok = material.state === "ok" && await useTotp(sb, String(session.userId), material.secret, String(body.code || ""));
        await attempt.done(ok);
        if (!ok) return json({ success: false, message: "أدخل الرمز الحالي من تطبيق المصادقة" }, 403);
      }
      if (action === "disable-totp") {
        await sb.from("admin_users").update({ totp_secret: null, totp_enabled: false }).eq("id", session.userId);
        // التعطيل تم قبل المسح؛ إن تعذر مسح السر المحفوظ يُقال صراحة ولا يُدّعى النجاح، والمسح يُعاد بإعادة الوصول من المالك
        const cleared = await writeTotpSecret(sb, String(session.userId), null);
        await resetTotpStep(sb, String(session.userId));
        await audit("disable-totp");
        await notifyAccountAndOwners("عُطّل تطبيق المصادقة على حساب إدارة");
        if (!cleared) return json({ success: false, message: "عُطّل تطبيق المصادقة وتعذر مسح سره المحفوظ، أبلغ مالك اللوحة لإعادة الوصول" }, 500);
        return json({ success: true, message: "تم تعطيل TOTP" });
      }
      const secret = genSecret();
      // يُحفظ مشفرًا (totp_store.ts) قبل أي تغيير، فإن تعذر لم يتغير شيء ولا يُسلَّم السر
      if (!(await writeTotpSecret(sb, String(session.userId), secret))) return json({ success: false, message: "تعذر حفظ الإعداد، أعد المحاولة" }, 500);
      await sb.from("admin_users").update({ totp_enabled: false }).eq("id", session.userId);
      await resetTotpStep(sb, String(session.userId));
      await audit(action);
      return json({ success: true, secret, uri: totpUri(secret, adminEmail) });
    }
    if (action === "confirm-totp") {
      // الحداثة تُقاس عند الإعداد؛ والتأكيد يُقبل خلال 15 دقيقة من إعداد هذا الحساب نفسه، فلا يفشل لأن الدخول تجاوز 10 دقائق
      // بين المسح والكتابة
      if (!fresh) {
        const since = new Date(Date.now() - 15 * 60 * 1000).toISOString();
        const { count } = await sb.from("admin_audit_log").select("id", { count: "exact", head: true })
          .eq("user_id", session.userId).in("action", ["setup-totp", "reset-totp"]).gte("created_at", since);
        if (!count) return json(STALE, 403);
      }
      if (!SECOND_FACTOR && (await myPasskeys()).length) return json(NEED_PASSKEY, 403);
      const code = String(body.code || "");
      const attempt = await reserveAttempt(sb, adminEmail, clientCtx(req).ip);
      if (!attempt.ok) return json(RATE_MSG, 429);
      const { data: us } = await sb.from("admin_users").select("totp_secret, totp_enabled").eq("id", session.userId).limit(1);
      if (us?.[0]?.totp_enabled) return json({ success: false, message: "TOTP مفعّل بالفعل" });
      const material = await readTotpSecret(sb, String(session.userId), us?.[0]?.totp_secret);
      if (material.state === "error") { await attempt.done(true); return json(TOTP_UNAVAILABLE, 503); }
      if (material.state !== "ok") return json({ success: false, message: "ابدأ الإعداد أولاً" });
      const ok = await useTotp(sb, String(session.userId), material.secret, code);
      await attempt.done(ok);
      if (!ok) return json({ success: false, message: "الرمز غير صحيح، تأكد من الوقت وأعد المحاولة" });
      await sb.from("admin_users").update({ totp_enabled: true }).eq("id", session.userId);
      await audit("confirm-totp");
      await notifyAccountAndOwners("فُعّل تطبيق المصادقة على حساب إدارة");
      return json({ success: true, message: "تم تفعيل TOTP" });
    }

    // ══ مفاتيح المرور وأمان الحساب: دائمًا على حساب الجلسة نفسها (الحراس معرّفة قبل TOTP لأنه يستعملها) ══

    if (action === "security-status") {
      const pks = await myPasskeys();
      // حال تطبيق المصادقة الآن لا من جلسة الدخول، فنافذة التحقق الإضافي لا تعرض طريقة أُطفئت أو تخفي طريقة فُعّلت بعده
      const { data: mine } = await sb.from("admin_users").select("totp_enabled").eq("id", session.userId).maybeSingle();
      return json({
        success: true, is_owner: session.isOwner, passkey_only: session.passkeyOnly, method: session.method, totp_enabled: !!mine?.totp_enabled,
        passkeys: pks.map(({ credential_id: _c, ...p }: any) => p),
      });
    }

    if (action === "passkey-register-options" || action === "passkey-register-verify") {
      if (!fresh) return json(STALE, 403);
      const existing = await myPasskeys();
      // من لديه مفتاح يضيف غيره بجلسة مفتاح فقط، فلا يكفي رمز بريد مسروق لزرع مفتاح. ومن له TOTP يضيف أول مفتاح بجلسة TOTP.
      if (existing.length && session.method !== "passkey") return json(NEED_PASSKEY, 403);
      if (!existing.length && !SECOND_FACTOR) {
        const { data: me } = await sb.from("admin_users").select("totp_enabled").eq("id", session.userId).limit(1);
        if (me?.[0]?.totp_enabled) return json(NEED_SECOND, 403);
      }
      if (existing.length >= 10) return json({ success: false, message: "الحد الأقصى 10 مفاتيح" }, 400);

      if (action === "passkey-register-options") {
        const options = await generateRegistrationOptions({
          rpName: RP_NAME,
          rpID: RP_ID,
          userName: `${adminEmail} (إدارة)`,
          userDisplayName: `${session.name || adminEmail} (إدارة)`,
          userID: new TextEncoder().encode(`admin:${session.userId}`),
          attestationType: "none",
          excludeCredentials: existing.map((c: any) => ({ id: c.credential_id as string, transports: (c.transports as never) || undefined })),
          authenticatorSelection: { residentKey: "required", userVerification: "required" },
        });
        await saveChallenge(sb, options.challenge, "register", String(session.userId));
        return json({ success: true, options });
      }

      const ch = await takeChallenge(sb, challengeOf(body.response), "register");
      if (!ch || ch.subject !== String(session.userId)) return json({ success: false, message: "انتهت مهلة العملية، حاول مرة أخرى" }, 400);
      let v;
      try {
        v = await verifyRegistrationResponse({
          response: body.response, expectedChallenge: ch.challenge, expectedOrigin: ORIGINS, expectedRPID: RP_ID,
          requireUserVerification: true,
        });
      } catch (e) {
        console.error("admin-api passkey register:", e);
        return json({ success: false, message: "تعذّر التحقق من مفتاح المرور" }, 400);
      }
      if (!v.verified || !v.registrationInfo) return json({ success: false, message: "تعذّر التحقق من مفتاح المرور" }, 400);
      const info = v.registrationInfo;
      const label = String(body.label || "").trim().slice(0, 80) || null;
      const { error } = await sb.from("admin_passkeys").insert({
        admin_id: session.userId,
        credential_id: info.credential.id,
        public_key: toBytea(info.credential.publicKey),
        sign_count: info.credential.counter,
        transports: info.credential.transports || body.response?.response?.transports || null,
        aaguid: info.aaguid,
        backed_up: info.credentialBackedUp,
        device_label: label,
      });
      if (error) throw error;
      await audit("passkey-register", { label });
      const ctx = clientCtx(req);
      if (session.method === "passkey") {
        await securityMail(adminEmail, "أُضيف مفتاح مرور إلى حسابك", [
          ["الجهاز", label || "بلا اسم"], ["عنوان IP", ctx.ip || "غير معروف"], ["المتصفح", ctx.ua || "غير معروف"],
        ]);
      } else {
        // أول مفتاح من جلسة رمز بريد أو TOTP: يُبلَّغ المالكون أيضًا، فصندوق البريد المخترق وحده لا يخفيه
        await notifyAccountAndOwners("أُضيف مفتاح مرور إلى حساب إدارة", [["الجهاز", label || "بلا اسم"], ["المتصفح", ctx.ua || "غير معروف"]]);
      }
      return json({ success: true, message: "تم حفظ مفتاح المرور" });
    }

    if (action === "passkey-delete") {
      if (!fresh) return json(STALE, 403);
      if (session.method !== "passkey") return json(NEED_PASSKEY, 403);
      const id = String(body.id || "");
      const pks = await myPasskeys();
      const target = pks.find((p: any) => p.id === id);
      if (!target) return json({ success: false, message: "المفتاح غير موجود" }, 404);
      if (session.passkeyOnly && pks.length <= 2) {
        return json({ success: false, message: "الدخول بالمفتاح وحده يتطلب مفتاحين على الأقل، أضف مفتاحًا آخر أو عطّل الوضع أولًا" });
      }
      await sb.from("admin_passkeys").delete().eq("id", id).eq("admin_id", session.userId);
      await audit("passkey-delete", { label: target.device_label });
      await securityMail(adminEmail, "حُذف مفتاح مرور من حسابك", [["الجهاز", String(target.device_label || "بلا اسم")]]);
      return json({ success: true, message: "تم حذف المفتاح" });
    }

    // الدخول بمفتاح المرور وحده: يُغلق باب رموز البريد وتطبيق المصادقة.
    if (action === "passkey-only") {
      if (!fresh) return json(STALE, 403);
      if (session.method !== "passkey") return json(NEED_PASSKEY, 403);
      const enable = body.enable === true;
      if (enable) {
        const pks = await myPasskeys();
        if (pks.length < 2) {
          return json({ success: false, message: "سجّل مفتاحين على الأقل (جهازان، أو مفتاح متزامن ومفتاح احتياطي) قبل التفعيل كي لا تفقد الوصول" });
        }
      }
      await sb.from("admin_users").update({ passkey_only: enable }).eq("id", session.userId);
      // الجلسات المفتوحة برمز تسقط تلقائيًا في getAdminSession، ونحذفها صراحة أيضًا.
      if (enable) {
        const { data: rows } = await sb.from("api_sessions").select("token_hash, meta").eq("kind", "admin").eq("subject", String(session.userId));
        const drop = (rows || []).filter((r: any) => (r.meta as Record<string, unknown>)?.method !== "passkey").map((r: any) => r.token_hash);
        if (drop.length) await sb.from("api_sessions").delete().in("token_hash", drop);
      }
      await audit("passkey-only", { enable });
      await securityMail(adminEmail, enable ? "فُعّل الدخول بمفتاح المرور وحده" : "عُطّل الدخول بمفتاح المرور وحده", [
        ["الحالة", enable ? "رموز البريد وتطبيق المصادقة لا تُقبل" : "رموز البريد وتطبيق المصادقة مقبولة"],
      ]);
      return json({ success: true, passkey_only: enable });
    }

    if (action === "sessions-list") {
      const curHash = await sha256hex(tok);
      const { data } = await sb.from("api_sessions").select("token_hash, meta, expires_at")
        .eq("kind", "admin").eq("subject", String(session.userId)).gt("expires_at", new Date().toISOString());
      return json({
        success: true,
        sessions: (data || []).map((r: any) => {
          const m = (r.meta || {}) as Record<string, unknown>;
          return {
            // المعرّف مقتطع من تجزئة التوكن: يدل على الجلسة لإنهائها ولا يفتحها
            id: String(r.token_hash).slice(0, 16), current: r.token_hash === curHash, method: m.method || null, ip: m.ip || null, ua: m.ua || null,
            auth_at: m.login_at || m.auth_at || null, expires_at: r.expires_at, remembered: !!m.remember, ...(m.remember ? { until: m.abs_exp || null } : {}),
          };
        }),
      });
    }

    // إنهاء جلسة واحدة من صاحبها: يقلّل الوصول ولا يزيده، فلا يُطلب له تأكيد
    if (action === "session-end") {
      const id = String(body.id || "");
      if (!/^[0-9a-f]{16}$/.test(id)) return json({ success: false, message: "معرّف مفقود" }, 400);
      const { data, error } = await sb.from("api_sessions").delete().eq("kind", "admin").eq("subject", String(session.userId))
        .like("token_hash", `${id}%`).neq("token_hash", await sha256hex(tok)).select("token_hash");
      if (error) throw error;
      if (!data?.length) return json({ success: false, message: "أُنهي هذا الدخول من قبل" }, 404);
      await audit("session-end");
      return json({ success: true, message: "أُنهيت الجلسة" });
    }

    if (action === "sessions-revoke-others") {
      const { error } = await sb.from("api_sessions").delete().eq("kind", "admin")
        .eq("subject", String(session.userId)).neq("token_hash", await sha256hex(tok));
      if (error) throw error;
      await audit("sessions-revoke-others");
      return json({ success: true, message: "أُنهيت كل الجلسات الأخرى" });
    }

    if (action === "list-regs") {
      // كل الصفوف بلا حذف، ومعها is_test: الواجهة تستبعده من الإحصاءات وحدها (counted في matrix.js) وتُبقيه في القوائم
      const { data } = await sb.from("registrations").select("*").order("registeredAt", { ascending: false });
      // الإدارة للقراءة فقط لا تصلها أعمدة التواصل (قرار المالك 2026-12-01، _shared/contact-mask.js)
      return json({ success: true, registrations: contactForRole(seen, data || []), ...(session.reading ? { reading: true } : {}) });
    }

    if (action === "unlock-reg") {
      const id = String(body.id || "");
      if (!id) return json({ success: false, message: "معرّف مفقود" }, 400);
      const { error } = await sb.from("registrations")
        .update({ submitted: false, reopenRequested: false, submittedAt: null }).eq("id", id);
      if (error) throw error;
      await audit("unlock-reg", { id });
      return json({ success: true });
    }

    if (action === "update-reg") {
      const id = String(body.id || "");
      const fields = body.fields || {};
      const updates: Record<string, unknown> = {};
      try {
        for (const k of REG_ADMIN_FIELDS) if (k in fields) updates[k] = cleanRegField(k, fields[k]);
      } catch (e) { return json({ success: false, message: (e as Error).message }, 400); }
      if (!id || !Object.keys(updates).length) return json({ success: false, message: "بيانات ناقصة" }, 400);
      // تأكيد بلا موعد لا معنى له: يسقط التأكيد عن عملية حُذف موعدها
      if (updates.dates && updates.confirmed) {
        for (const key of Object.keys(updates.confirmed as Record<string, boolean>)) if (!(key in (updates.dates as Record<string, string>))) delete (updates.confirmed as Record<string, boolean>)[key];
      }
      const { error } = await sb.from("registrations").update(updates).eq("id", id);
      if (error) throw error;
      // الفاعل (user_id وuser_email) يكتبه audit، والوقت صريح هنا، وتغيّر وسم الاختبار ضمن updates
      await audit("update-reg", { id, updates, at: new Date().toISOString() });
      return json({ success: true });
    }

    if (action === "save-process") {
      const key = String(body.process_key || "");
      const updates: Record<string, unknown> = {};
      for (const k of PROCESS_FIELDS) {
        if (!(k in (body.updates || {}))) continue;
        const v = body.updates[k];
        if (["outputs", "feeds", "fed_by"].includes(k)) {
          const list = (Array.isArray(v) ? v : []).map((x) => String(x).trim()).filter(Boolean).slice(0, 20);
          if (k !== "outputs" && list.some((x) => !PROC_KEY.test(x))) return json({ success: false, message: "تبعية لعملية غير معروفة" }, 400);
          updates[k] = list;
        } else updates[k] = String(v ?? "").slice(0, 4000);
      }
      updates.updated_at = new Date().toISOString();
      if (!key || !Object.keys(updates).length) return json({ success: false, message: "بيانات ناقصة" }, 400);
      const { error } = await sb.from("process_details").update(updates).eq("process_key", key);
      if (error) throw error;
      await audit("save-process", { key });
      return json({ success: true });
    }

    if (action === "save-content") {
      const key = String(body.key || "");
      if (!key || !("value" in body)) return json({ success: false, message: "بيانات ناقصة" }, 400);
      const { error } = await sb.from("app_content")
        .update({ value: String(body.value ?? "").slice(0, 4000), updated_at: new Date().toISOString() }).eq("key", key);
      if (error) throw error;
      await audit("save-content", { key });
      return json({ success: true });
    }

    if (action === "list-contacts") {
      // خطأ القراءة يُرمى: القائمة الفارغة كانت تُقرأ «لم يتواصل أحد»
      const { data, error } = await sb.from("contact_requests").select("*").order("created_at", { ascending: false }).limit(500);
      if (error) throw error;
      return json({ success: true, contacts: contactForRole(seen, data || []), ...(session.reading ? { reading: true } : {}) });
    }

    if (action === "update-contact") {
      const id = String(body.id || "");
      const fields = body.fields || {};
      const updates: Record<string, unknown> = {};
      for (const k of CONTACT_FIELDS) if (k in fields) updates[k] = fields[k];
      if (!id || !Object.keys(updates).length) return json({ success: false, message: "بيانات ناقصة" }, 400);
      if ("status" in updates && !CONTACT_STATUSES.includes(String(updates.status))) {
        return json({ success: false, message: "حالة غير معروفة" }, 400);
      }
      const { error } = await sb.from("contact_requests").update(updates).eq("id", id);
      if (error) throw error;
      await audit("update-contact", { id, updates });
      return json({ success: true });
    }

    // الرد من اللوحة: يصل بريد صاحب الطلب المحفوظ عندنا لا عنوانًا يرسله العميل، ثم يصير الطلب «تم الرد». الرسالة نفسها لا تصل مرتين
    // خلال يوم ولو أُعيد الطلب (مفتاح من الطلب ونصه)، ونص الرد لا يُحفظ ولا يُسجَّل
    if (action === "reply-contact") {
      const id = String(body.id || "");
      const text = replyText(body.text);
      if (!id) return json({ success: false, message: "بيانات ناقصة" }, 400);
      if (!text) return json({ success: false, message: String(body.text || "").trim().length > REPLY_MAX ? `الرد أطول من ${REPLY_MAX} حرف` : "اكتب ردك أولًا" }, 400);
      const { data: row, error } = await sb.from("contact_requests").select("id, name, email").eq("id", id).maybeSingle();
      if (error) throw error;
      const to = replyTo(row?.email);
      if (!row) return json({ success: false, message: "الطلب غير موجود" }, 404);
      if (!to) return json({ success: false, message: "البريد المكتوب في الطلب غير صالح للإرسال" }, 400);
      const sent = await sendCounted(counter, to, REPLY_SUBJECT, replyHtml(row.name, text), {
        kind: "contact", source: "admin-api", ref: `contact:${id}`, cap: MAIL_CAP, key: RESEND, from: FROM,
        idempotencyKey: `contact-reply:${await sha256hex(`${id}:${text}`)}`,
      });
      // 409 لا 502: اللوحة تقرأ 502 خادمًا مشغولًا فتحجب السبب
      if (!sent.ok) return json({ success: false, message: replyFail(sent.reason) }, 409);
      // وصل الرد: فشل تعليم الحالة لا يُقال «لم يُرسل»، فيُعاد الإرسال
      const { error: se } = await sb.from("contact_requests").update({ status: "replied" }).eq("id", id);
      await audit("reply-contact", { id });
      return json({ success: true, marked: !se });
    }

    // ══ المنظومة: الصورة الشاملة (قرار المالك 2026-12-01). قراءة فقط من جداول كل تطبيق عبر public.eco_admin_overview،
    // بصلاحية مستقلة (ECO:read في admin_role_permissions، والمدير العام يملكها ضمنًا)، وكل اطلاع يُسجَّل في سجل التدقيق.
    // قبل ترحيل 20261201320000 لا توجد الدالة: يعود ready:false فيعرض التبويب أن القاعدة لم تُحدَّث بعد
    if (action === "eco-overview") {
      let allowed = role === "super_admin";
      if (!allowed) {
        const { data: perms } = await sb.from("admin_role_permissions").select("id").eq("role_id", role).in("system", ["ECO", "*"]).in("permission", ["read", "manage"]).limit(1);
        allowed = !!perms?.length;
      }
      if (!allowed) return json({ success: false, message: "غير مصرح" }, 403);
      const { data, error } = await sb.rpc("eco_admin_overview");
      if (error) return json({ success: true, ready: false, people: [], sspdf: null });
      await audit("eco-overview");
      // عدادات العبور (السبرنت 1، F1): من سطور سجل التدقيق القائمة (eco.ticket وeco.redeem) في آخر 30 يومًا، أعداد لكل منصة وحدها.
      // لا بريد ولا معرّف يخرج من هنا. تعذّر القراءة يعيد null فلا يظهر القسم، ولا يتعطل التبويب
      let crossings: Record<string, { issued: number; done: number }> | null = null;
      const since = new Date(Date.now() - 30 * 864e5).toISOString();
      const { data: hops, error: he } = await sb.schema("leaders").from("audit_log").select("action, app:after->>app")
        .in("action", ["eco.ticket", "eco.redeem"]).gte("created_at", since).limit(10000);
      if (!he) {
        crossings = {};
        for (const h of (hops || []) as any[]) {
          const k = String(h.app || "");
          if (!/^[a-z]{2,20}$/.test(k)) continue;
          const c = (crossings[k] ||= { issued: 0, done: 0 });
          if (h.action === "eco.ticket") c.issued += 1; else c.done += 1;
        }
      }
      return json({ success: true, ready: true, people: noContact(data?.people || []), sspdf: data?.sspdf || null, crossings, ...readMark });
    }
    // سجل منتجات المنظومة ووصل كل منها أو فصله (ترحيل 20261201520000). القراءة بـECO:read، والتغيير بـECO:manage (المدير العام يملكهما).
    // الفصل يوقف ظهور المنتج وعبوره ولا يحذف حسابًا ولا رابطًا، ومصدر الهوية لا يُفصل. كل تغيير في سجل التدقيق
    if (action === "eco-apps" || action === "eco-app-set") {
      const need = action === "eco-app-set" ? ["manage"] : ["read", "manage"];
      let allowed = role === "super_admin";
      if (!allowed) {
        const { data: perms } = await sb.from("admin_role_permissions").select("id").eq("role_id", role).in("system", ["ECO", "*"]).in("permission", need).limit(1);
        allowed = !!perms?.length;
      }
      if (!allowed) return json({ success: false, message: "غير مصرح" }, 403);
      if (action === "eco-apps") {
        const { data, error } = await sb.rpc("eco_apps_admin");
        if (error) return json({ success: true, ready: false, apps: [] });
        let canManage = role === "super_admin";
        if (!canManage) {
          const { data: m } = await sb.from("admin_role_permissions").select("id").eq("role_id", role).in("system", ["ECO", "*"]).eq("permission", "manage").limit(1);
          canManage = !!m?.length;
        }
        return json({ success: true, ready: true, apps: data || [], can_manage: canManage });
      }
      const key = String(body.app || "");
      if (!/^[a-z][a-z0-9_]{1,30}$/.test(key) || typeof body.connected !== "boolean") return json({ success: false, message: "طلب غير صحيح" }, 400);
      const { data, error } = await sb.rpc("eco_app_set", { p_key: key, p_connected: body.connected, p_by: adminEmail });
      if (error) return json({ success: false, message: /الهوية/.test(error.message || "") ? "مصدر الهوية لا يُفصل" : "تعذّر التغيير الآن" }, 400);
      await audit("eco-app-set", { app: key, connected: body.connected });
      return json({ success: true, ready: true, apps: data || [], can_manage: true });
    }
    // طلبات ترقية حد المشاريع (ترحيل 20261201710000): القراءة بـECO:read، والقرار بـECO:manage. المنح يكتب حد الحساب ويغلق الطلب، وكل قرار في سجل التدقيق
    if (action === "eco-upgrades" || action === "eco-upgrade-decide") {
      const need = action === "eco-upgrade-decide" ? ["manage"] : ["read", "manage"];
      let allowed = role === "super_admin";
      if (!allowed) {
        const { data: perms } = await sb.from("admin_role_permissions").select("id").eq("role_id", role).in("system", ["ECO", "*"]).in("permission", need).limit(1);
        allowed = !!perms?.length;
      }
      if (!allowed) return json({ success: false, message: "غير مصرح" }, 403);
      if (action === "eco-upgrades") {
        const { data, error } = await sb.rpc("eco_upgrades_admin");
        if (error) return json({ success: true, ready: false, requests: [] });
        return json({ success: true, ready: true, requests: noContact(data || []), ...readMark });
      }
      const id = String(body.id || "");
      const grant = body.limit === null || body.limit === undefined ? null : Number(body.limit);
      if (!/^[0-9a-f-]{36}$/.test(id) || (grant !== null && (!Number.isInteger(grant) || grant < 1 || grant > 1000))) return json({ success: false, message: "طلب غير صحيح" }, 400);
      const { data, error } = await sb.rpc("eco_upgrade_decide", { p_id: id, p_limit: grant, p_by: adminEmail });
      if (error) return json({ success: false, message: "تعذّر تنفيذ القرار. قد يكون الطلب حُسم من قبل" }, 400);
      await audit("eco-upgrade-decide", { id, limit: grant });
      return json({ success: true, ready: true, requests: data || [] });
    }
    // منح الأدوات (ترحيل 20261203150000): القراءة بـECO:read، والمنح والسحب بـECO:manage. المنحة تفتح الأداة لحساب لم يستحقها بالبرنامج،
    // والسحب يحذف صفها ولا يمس حسابًا ولا مشروعًا في الأداة. كل منح وسحب في سجل التدقيق. قبل الترحيل يعود ready:false فلا يظهر القسم
    if (action === "eco-grants" || action === "eco-grant-set" || action === "eco-grant-revoke") {
      const need = action === "eco-grants" ? ["read", "manage"] : ["manage"];
      let allowed = role === "super_admin";
      if (!allowed) {
        const { data: perms } = await sb.from("admin_role_permissions").select("id").eq("role_id", role).in("system", ["ECO", "*"]).in("permission", need).limit(1);
        allowed = !!perms?.length;
      }
      if (!allowed) return json({ success: false, message: "غير مصرح" }, 403);
      if (action === "eco-grants") {
        const { data, error } = await sb.rpc("eco_grants_admin");
        if (error) return json({ success: true, ready: false, grants: [] });
        let canManage = role === "super_admin";
        if (!canManage) {
          const { data: m } = await sb.from("admin_role_permissions").select("id").eq("role_id", role).in("system", ["ECO", "*"]).eq("permission", "manage").limit(1);
          canManage = !!m?.length;
        }
        return json({ success: true, ready: true, grants: noContact(data || []), can_manage: canManage && !session.reading, ...readMark });
      }
      const email = String(body.email || "").trim().toLowerCase();
      const app = String(body.app || "");
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 254 || !/^[a-z][a-z0-9_]{1,30}$/.test(app)) return json({ success: false, message: "طلب غير صحيح" }, 400);
      if (action === "eco-grant-set") {
        const { data, error } = await sb.rpc("eco_grant_set", { p_email: email, p_app: app, p_by: adminEmail, p_expires: null });
        if (error) return json({ success: false, message: "تعذّر المنح. المنصة لا تُمنح أو ليست موصولة" }, 400);
        await audit("eco-grant-set", { email, app });
        return json({ success: true, ready: true, grants: data || [], can_manage: true });
      }
      const { data, error } = await sb.rpc("eco_grant_revoke", { p_email: email, p_app: app });
      if (error) return json({ success: false, message: "تعذّر السحب. قد تكون المنحة سُحبت من قبل" }, 400);
      await audit("eco-grant-revoke", { email, app });
      return json({ success: true, ready: true, grants: data || [], can_manage: true });
    }
    // صورة أداة واحدة (تبويبا «المخطِّط» و«SSPDF»): أعداد وحالات من جداولها عبر public.eco_admin_tool، بلا اسم مشروع ولا محتوى.
    // بالصلاحية نفسها ECO:read، وقبل ترحيل 20261201510000 يعود ready:false
    if (action === "eco-tool") {
      const app = String(body.app || "");
      if (!["planner", "sspdf"].includes(app)) return json({ success: false, message: "أداة غير معروفة" }, 400);
      let allowed = role === "super_admin";
      if (!allowed) {
        const { data: perms } = await sb.from("admin_role_permissions").select("id").eq("role_id", role).in("system", ["ECO", "*"]).in("permission", ["read", "manage"]).limit(1);
        allowed = !!perms?.length;
      }
      if (!allowed) return json({ success: false, message: "غير مصرح" }, 403);
      const { data, error } = await sb.rpc("eco_admin_tool", { p_app: app });
      if (error) return json({ success: true, ready: false, people: [], projects: [], totals: null });
      await audit("eco-tool", { app });
      return json({ success: true, ready: true, people: noContact(data?.people || []), projects: noContact(data?.projects || []), totals: data?.totals || null, ...readMark });
    }

    // ══ user management: super_admin only ══
    if (action === "list-users" || action === "add-user" || action === "update-user") {
      if (role !== "super_admin") return json({ success: false, message: "غير مصرح" }, 403);
      // إن وُجد مالك فهو وحده من يمنح صلاحية المدير العام أو يعدّل مديرًا عامًا آخر.
      const mayGrantSuper = async () => {
        if (session.isOwner) return true;
        const { count } = await sb.from("admin_users").select("*", { count: "exact", head: true }).eq("is_owner", true);
        return (count ?? 0) === 0;
      };
      if (action === "list-users") {
        const { data } = await sb.from("admin_users")
          .select("id, name, email, role_id, is_active, totp_enabled, is_owner, passkey_only, created_at")
          .order("created_at", { ascending: true });
        // عدد مفاتيح كل حساب، فيظهر «إعادة الوصول» لمن فقد مفتاحه ولو لم يكن في وضع المفتاح وحده
        const { data: pk } = await sb.from("admin_passkeys").select("admin_id");
        const keys: Record<string, number> = {};
        for (const r of pk || []) keys[String(r.admin_id)] = (keys[String(r.admin_id)] || 0) + 1;
        const users = (data || []).map((u: Record<string, unknown>) => ({ ...u, passkeys: keys[String(u.id)] || 0 }));
        return json({ success: true, users: contactForRole(seen, users), ...(session.reading ? { reading: true } : {}) });
      }
      if (!SECOND_FACTOR) return json(NEED_SECOND, 403);
      if (!fresh) return json(STALE, 403);
      if (action === "add-user") {
        const newName = String(body.newName || "").trim();
        const newEmail = String(body.newEmail || "").trim().toLowerCase();
        const newRole = String(body.newRole || "");
        if (!newName || newName.length > 120 || !isEmail(newEmail) || !ROLES.includes(newRole)) {
          return json({ success: false, message: "بيانات غير مكتملة" }, 400);
        }
        if (newRole === "super_admin" && !(await mayGrantSuper())) {
          return json({ success: false, message: "منح صلاحية المدير العام للمالك وحده" }, 403);
        }
        // admin_users.id مفتاح أجنبي إلى auth.users: نأخذ معرّف حساب Auth بالبريد أو ننشئه.
        const authId = await authUserId(sb, newEmail);
        if (!authId) return json({ success: false, message: "تعذّر إنشاء حساب الدخول لهذا البريد" }, 500);
        const { error } = await sb.from("admin_users")
          .insert({ id: authId, name: newName, email: newEmail, role_id: newRole, is_active: true });
        if (error) {
          console.error("admin-api add-user:", error);
          return json({ success: false, message: "تعذّرت الإضافة، ربما البريد مسجّل مسبقًا" }, 400);
        }
        await audit("add-user", { newEmail, newRole });
        await notifyAccountAndOwners("أُضيف حساب إلى لوحة الإدارة", [["الحساب الجديد", newEmail], ["الدور", newRole]]);
        return json({ success: true, message: "تم إضافة المستخدم" });
      }
      // update-user
      const targetId = String(body.targetId || "");
      const field = String(body.field || "");
      const value = body.value;
      // إعادة الوصول (المالك وحده): يُلغى الدخول بمفتاح المرور وحده وتطبيق المصادقة، فيدخل صاحبه برمز البريد
      if (field === "reset_access") {
        if (!session.isOwner) return json({ success: false, message: "إعادة الوصول للمالك وحده" }, 403);
        const { data: t } = await sb.from("admin_users").select("id, name, email, is_owner").eq("id", targetId).limit(1);
        if (!t?.length || t[0].is_owner) return json({ success: false, message: "المستخدم غير موجود أو محمي" }, 404);
        const tid = String(t[0].id);
        // يُحذف معه كل مفتاح مرور قديم (الجهاز المفقود)، فيصير الحساب بلا عامل ثانٍ ويسجّل صاحبه أول عامل برمز البريد،
        // ويُبلَّغ المالكون بتسجيله
        await sb.from("admin_users").update({ passkey_only: false, totp_enabled: false, totp_secret: null }).eq("id", tid);
        const cleared = await writeTotpSecret(sb, tid, null);
        await resetTotpStep(sb, String(tid));
        await sb.from("admin_passkeys").delete().eq("admin_id", tid);
        await revokeSessions(sb, tid);
        // رابط تقويمه مفتاح دائم كالجلسة، فيتوقف معها (leaders-api/calendar-feed.ts). وغياب الجدول قبل ترحيله لا يمنع إعادة الوصول
        const { error: calErr } = await sb.schema("leaders").from("admin_calendar_links").update({ active: false }).eq("admin_id", tid);
        const linkKept = !!calErr && !["42P01", "PGRST205"].includes(String(calErr.code || ""));
        await audit("reset-access", { targetId: tid });
        await sendEmail(t[0].email, `أُعيد وصولك إلى لوحة الإدارة — ${APP}`, mailShell("أُعيد وصولك إلى لوحة الإدارة", `
${mailText(`أهلًا ${bdi(t[0].name)}، أعاد مالك اللوحة وصولك. ادخل الآن برمز يصل إلى بريدك، ثم اضبط مفتاح مرور أو تطبيق مصادقة جديدًا من الإعدادات.`)}
${mailButton(SITES.admin, "الدخول إلى اللوحة")}`, { family: "access", preheader: "ادخل برمز البريد ثم اضبط وسيلتك الجديدة" }));
        // كل ما سبق تم؛ إن تعذر مسح السر المحفوظ يُقال صراحة، وإعادة الوصول تُعاد بأمان فتمسحه
        if (!cleared) return json({ success: false, message: "أُعيد الوصول وتعذر مسح سر تطبيق المصادقة القديم، أعد المحاولة" }, 500);
        if (linkKept) return json({ success: false, message: "أُعيد الوصول وتعذر إيقاف رابط تقويمه، أعد المحاولة" }, 500);
        return json({ success: true });
      }
      if (!["role_id", "is_active"].includes(field)) return json({ success: false, message: "حقل غير مسموح" }, 400);
      if (field === "role_id" && !ROLES.includes(String(value))) return json({ success: false, message: "دور غير معروف" }, 400);
      if (field === "is_active" && typeof value !== "boolean") return json({ success: false, message: "قيمة غير صحيحة" }, 400);
      if (targetId === String(session.userId)) {
        return json({ success: false, message: "لا يمكن تغيير دورك أو تعطيل حسابك بنفسك" });
      }
      // لا يُترك النظام بلا مدير عام نشط.
      const { data: target } = await sb.from("admin_users").select("role_id, is_active, is_owner").eq("id", targetId).limit(1);
      if (!target?.length) return json({ success: false, message: "المستخدم غير موجود" }, 404);
      // القاعدة تمنع هذا أيضًا (admin_owner_guard)؛ الفحص هنا لرسالة واضحة.
      if (target[0].is_owner) return json({ success: false, message: "حساب المالك محمي ولا يُعدَّل من اللوحة" }, 403);
      if ((target[0].role_id === "super_admin" || (field === "role_id" && value === "super_admin")) && !(await mayGrantSuper())) {
        return json({ success: false, message: "تعديل المدراء العامين للمالك وحده" }, 403);
      }
      const demotes = target[0].role_id === "super_admin" && target[0].is_active &&
        ((field === "role_id" && value !== "super_admin") || (field === "is_active" && value === false));
      if (demotes) {
        const { count } = await sb.from("admin_users").select("*", { count: "exact", head: true })
          .eq("role_id", "super_admin").eq("is_active", true);
        if ((count ?? 0) <= 1) return json({ success: false, message: "يجب أن يبقى مدير عام نشط واحد على الأقل" });
      }
      const { error } = await sb.from("admin_users").update({ [field]: value }).eq("id", targetId);
      if (error) throw error;
      // الدور القديم محفوظ في meta الجلسات المفتوحة؛ إنهاؤها يفرض الدخول بالصلاحية الجديدة.
      await revokeSessions(sb, targetId);
      await audit("update-user", { targetId, field, value });
      if (field === "role_id") await notifyAccountAndOwners("تغيّر دور حساب إدارة", [["الحساب المعدَّل", targetId], ["الدور الجديد", String(value)]]);
      return json({ success: true });
    }

    if (action === "logout") {
      await sb.from("api_sessions").delete().eq("token_hash", await sha256hex(tok));
      return json({ success: true });
    }

    return json({ success: false, message: "action غير معروف" }, 400);
  } catch (err) {
    console.error("admin-api:", err);
    return json({ success: false, message: "خطأ داخلي" }, 500);
  }
});
