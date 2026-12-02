// ════════════════════════════════════════════════════════════════
// المنظومة: بوابة المشارك من تطبيق القادة (قرار المالك 2026-12-01)
// ════════════════════════════════════════════════════════════════
// الانضمام باختيار صاحب الحساب، والبريد من جلسته لا من المتصفح. لا يُنسخ من بياناته شيء: دوال public.eco_* تكتب معرّفات
// الربط وحدها (ترحيل 20261201510000). الاستحقاق لا يُخزَّن: يُشتق من حالته في البرنامج وقت السؤال.
// قبل الترحيل لا توجد الدوال: ready:false فلا يظهر معيّن البوابة لأحد ولا يفشل شيء. والحساب التجريبي خارج المنظومة.
import { audit, db, Fail, hash, randomToken } from './core.ts';
import { approvalOf, inProgram } from './logic.js';
import { ecoEntitled, ecoLinks, ECO_TICKET_RE } from './eco.js';

type Body = Record<string, any>;
const pub = () => (db as any).schema('public');
const OFF = { success: true, ready: false, member: false };

// من اعتُمد مساره وهو داخل البرنامج: قاعدة بوابة البرنامج نفسها (index.ts)، من تسكيناته لا من حالته وحدها
async function eligibleNow(p: any): Promise<boolean> {
  if (!inProgram(p.status)) return false;
  const { data, error } = await db.from('placements').select('dimension, level, approved_at').eq('participant_id', p.id);
  return !error && approvalOf(data || []).approved;
}

function shape(p: any, s: any, eligible: boolean) {
  return { success: true, ready: true, member: s?.member === true, joined_at: s?.joined_at || null, eligible,
    found: Object.fromEntries(Object.entries(s?.found || {}).map(([k, v]) => [k, v === true])),
    links: Array.isArray(s?.links) ? s.links : [],
    // أدوات المنظومة الموصولة من سجلها (eco_apps). قبل ترحيل السجل لا تأتي، فيعرض التطبيق قائمته المبنية
    ...(Array.isArray(s?.apps) ? { apps: s.apps } : {}) };
}

export async function state(p: any) {
  if (p?.is_demo || !p?.email) return OFF;
  const { data, error } = await pub().rpc('eco_member_state', { p_email: p.email });
  if (error) return OFF;
  return shape(p, data, await eligibleNow(p));
}

export async function join(p: any, b: Body) {
  if (p?.is_demo) throw new Fail('الحساب التجريبي لا ينضم إلى المنظومة', 400, 'demo');
  if (!p?.email || !p.email_verified_at) throw new Fail('وثّق بريدك أولًا ثم ادخل المنظومة', 403, 'unverified');
  const { data, error } = await pub().rpc('eco_join', { p_email: p.email, p_app: 'leaders', p_ref: String(p.id), p_links: ecoLinks(b.links) });
  if (error) throw new Fail('تعذّر الدخول إلى المنظومة الآن، حاول بعد قليل', 503, 'busy');
  await audit('participant', p.id, 'eco.join', 'eco_members', null, null, { links: data?.links || [] });
  return shape(p, data, await eligibleNow(p));
}

export async function leave(p: any) {
  if (p?.is_demo || !p?.email) throw new Fail('لا عضوية لهذا الحساب', 400, 'demo');
  const { data, error } = await pub().rpc('eco_leave', { p_email: p.email });
  if (error) throw new Fail('تعذّر الخروج من المنظومة الآن، حاول بعد قليل', 503, 'busy');
  await audit('participant', p.id, 'eco.leave', 'eco_members', null);
  return shape(p, data, await eligibleNow(p));
}

// ── العبور بين الأدوات (المرحلة 2، ترحيل 20261201520000) ──
// التذكرة عشوائية (32 بايت) عمرها 60 ثانية ولمرة واحدة، ولأداة بعينها. تُحفظ بصمتها وحدها، ونصها يذهب إلى صاحب الجلسة
// ليحمله في جزء الرابط بعد # فلا يصل خادمًا ولا سجلًا. الاستحقاق يُحسب هنا من حالته في البرنامج وبوابة الأداة، لا من الطلب.
const TICKET_FAIL: Record<string, [string, number]> = {
  not_member: ['ادخل المنظومة أولًا', 403], disconnected: ['هذه الأداة غير موصولة بالمنظومة الآن', 409], no_sso: ['تُفتح هذه الأداة بدخولها المعتاد', 409],
  not_entitled: ['هذه الأداة ليست مفتوحة لك بعد', 403], rate: ['محاولات كثيرة. انتظر قليلًا ثم حاول', 429],
};

export async function ticket(p: any, b: Body) {
  if (p?.is_demo || !p?.email) throw new Fail('الحساب التجريبي لا يعبر إلى الأدوات', 400, 'demo');
  const app = String(b.app || '');
  if (!/^[a-z][a-z0-9_]{1,30}$/.test(app) || app === 'leaders') throw new Fail('أداة غير معروفة', 400, 'invalid');
  const { data: st, error: e1 } = await pub().rpc('eco_member_state', { p_email: p.email });
  if (e1) throw new Fail('تعذّر العبور الآن، حاول بعد قليل', 503, 'busy');
  const gate = (st?.apps || []).find((a: any) => a.key === app)?.gate;
  const raw = randomToken();
  const { data, error } = await pub().rpc('eco_ticket_issue', { p_email: p.email, p_app: app, p_hash: await hash(raw), p_entitled: ecoEntitled(gate, await eligibleNow(p)) });
  if (error) throw new Fail('تعذّر العبور الآن، حاول بعد قليل', 503, 'busy');
  if (!data?.ok) { const [msg, code] = TICKET_FAIL[data?.reason] || ['تعذّر العبور الآن', 400]; throw new Fail(msg, code, `eco_${data?.reason || 'failed'}`); }
  await audit('participant', p.id, 'eco.ticket', 'eco_tickets', null, null, { app });
  return { success: true, ticket: raw, url: data.url };
}

// الاستبدال تطلبه الأداة نفسها بلا جلسة: التذكرة هي الإثبات. الرد واحد عند أي فشل (ok:false) فلا يُعرف منه سببه.
// المخطِّط: دخول لحساب قائم معتمد، وللمستحق بلا حساب يُنشأ حساب معتمد (قرار المالك 2026-12-01).
// SSPDF: لا اعتماد حسابات فيه (صاحب الحساب ينشئ مشروعه ويدعو من يشاء): دخول لحساب قائم، وللمستحق بلا حساب يُنشأ حساب دخول.
// الأدوات التي تستبدل التذكرة، ودالة حال الحساب لكل منها. أداة جديدة تستقبل التذاكر تُضاف هنا مع دالتها
const ECO_REDEEM: Record<string, string> = { planner: 'eco_planner_account', sspdf: 'eco_auth_account' };

export async function redeem(b: Body) {
  const no = { success: true, ok: false };
  const raw = String(b.ticket || ''), app = String(b.app || '');
  if (!ECO_TICKET_RE.test(raw) || !ECO_REDEEM[app]) return no;
  const { data: t, error } = await pub().rpc('eco_ticket_redeem', { p_hash: await hash(raw), p_app: app });
  if (error || !t?.ok || !t.email) return no;
  const account = async () => (await pub().rpc(ECO_REDEEM[app], { p_email: t.email, p_entitled: t.entitled === true })).data;
  let acct = await account();
  if (acct === 'create') {
    const { error: ce } = await (db as any).auth.admin.createUser({ email: t.email, email_confirm: true });
    if (ce) { console.error('eco.redeem: create user failed', ce.message); return no; }
    acct = await account();
  }
  if (acct !== 'approved' && acct !== 'exists') return no;
  const { data: link, error: le } = await (db as any).auth.admin.generateLink({ type: 'magiclink', email: t.email });
  const token_hash = link?.properties?.hashed_token;
  if (le || !token_hash) { console.error('eco.redeem: link failed', le?.message); return no; }
  await audit('system', t.email, 'eco.redeem', 'eco_tickets', null, null, { app });
  return { success: true, ok: true, token_hash };
}
