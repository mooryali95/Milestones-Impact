// مراقب حداثة النسخ الاحتياطية (D09): Cloudflare Worker مربوط بدلو R2، مستقل عن GitHub وSupabase.
// كل ساعة يقرأ latest.json الذي يكتبه scripts/ops/backup.sh، ويعدّ النسخة متأخرة إن تجاوز عمرها 36 ساعة.
//   GET /health   200 {"ok":true,...} أو 503 {"ok":false,...}: يراقبه مراقب خارجي (UptimeRobot) بكلمة "ok":true
//                 ومعه alerts: هل ضُبطت كل قناة تنبيه وهل وصلتها رسالة التحقق، صح أو خطأ بلا قيمة ولا عنوان
//   كل ساعة      تنبيه ببريد Resend و/أو سلاك إن ضُبطت أسرارهما، مرة كل 12 ساعة على الأكثر
//   كل 5 دقائق   المراقب الخارجي (uptime.js): الدوال والخطافان والمواقع، وتنبيه عند فشلين متتاليين وعند العودة
//   GET /uptime  آخر حالة للمراقب الخارجي: ما لا يجيب الآن ومنذ متى. 503 كذلك إن لم يجر فحص منذ ساعتين
// الموعد من منبّه Durable Object (Clock) لا من cron: الحساب المجاني يسمح بخمسة cron لكل مشاريعه، وكلها مستعملة (نشر 2026-12-23).
// كل تشغيل يضبط ما بعده أولًا، وكل قراءة لـ/health أو /uptime تعيد ضبطه إن غاب، فيبدأ من أول قراءة بعد النشر.
// لا يقرأ محتوى النسخ ولا يملك ما يفك تشفيرها. النشر: .github/workflows/deploy-backup-monitor.yml وREADME.md في هذا المجلد.
// لا يُصدَّر من هذا الملف إلا دالة أو صنف: مشغّل Cloudflare يرفض أن يبدأ بثابت مُصدَّر من ملف الدخول
import { check, downNow, HEARTBEAT_MS, hourlyResult, MAX_HOURS, STALE_MS, step, targets, TICK_MS, uptimeText } from './uptime.js';

// هامش 30 ثانية: المنبّه قد يسبق موعده أو يتأخر عنه قليلًا، فلا تُفوَّت ساعة
const HOURLY_MS = 36e5 - 30000;
const ALERT_EVERY_MS = 12 * 36e5;
const SEND_TIMEOUT_MS = 15000;

export function evaluate(latest, now = Date.now(), maxHours = MAX_HOURS) {
  if (!latest) return { ok: false, reason: 'لا latest.json في الدلو: لم تُرفع نسخة بعد' };
  const at = Date.parse(latest.at);
  if (!Number.isFinite(at)) return { ok: false, reason: 'latest.json بلا وقت صالح' };
  const age = Math.floor((now - at) / 36e5);
  if (age > maxHours) return { ok: false, age_hours: age, at: latest.at, reason: `آخر نسخة عمرها ${age} ساعة، فوق ${maxHours}` };
  return { ok: true, age_hours: age, at: latest.at, files: (latest.files || []).length };
}

async function read(env, key) {
  const o = await env.BACKUPS.get(key);
  if (!o) return null;
  try { return JSON.parse(await o.text()); } catch { return null; }
}

// قناتا التنبيه، وكلتاهما اختيارية: بريد Resend (RESEND_API_KEY وALERT_TO)، وسلاك (SLACK_BOT_TOKEN وSLACK_CHANNEL، قيمتا
// LEADERS_SLACK_BOT_TOKEN وLEADERS_SLACK_CHANNEL نفسيهما) فيصل التنبيه الهاتف بإشعار تطبيق سلاك من قناة #mi-ops. مهلة
// الـ12 ساعة واحدة للقناتين. النص سبب التأخر وحده (عمر النسخة)، بلا اسم ملف ولا مفتاح.
export function alertText(state) {
  return `⚠️ النسخ الاحتياطي متأخر: ${state.reason}\nافتح آخر تشغيل وأعده: https://github.com/mooryali95/Milestones-Impact/actions/workflows/backup.yml\nالدليل: RUNBOOK.md §4`;
}

/** القنوات المضبوطة: صح أو خطأ لكل منها */
export const channels = (env) => ({ slack: !!(env.SLACK_BOT_TOKEN && env.SLACK_CHANNEL), mail: !!(env.RESEND_API_KEY && env.ALERT_TO) });

// الإرسال إلى القنوات المضبوطة (أو only منها)، ويعيد ما وصل. بمهلة: قناة معلّقة لا توقف حفظ الحالة بعدها
async function send(env, subject, text, slackText = text, only = channels(env)) {
  const sent = [];
  if (only.mail) {
    try {
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
        headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: env.ALERT_FROM || 'Milestone Impact <alerts@sunkvalue.com>', to: env.ALERT_TO, subject, text }),
      });
      if (r.ok) sent.push('mail'); else console.error('backup-monitor mail:', r.status);
    } catch (e) { console.error('backup-monitor mail:', String(e)); }
  }
  if (only.slack) {
    try {
      const r = await fetch('https://slack.com/api/chat.postMessage', {
        method: 'POST',
        signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
        headers: { Authorization: `Bearer ${env.SLACK_BOT_TOKEN}`, 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({ channel: env.SLACK_CHANNEL, text: slackText, unfurl_links: false }),
      });
      const j = await r.json().catch(() => ({}));
      if (j.ok) sent.push('slack'); else console.error('backup-monitor slack:', j.error || r.status);
    } catch (e) { console.error('backup-monitor slack:', String(e)); }
  }
  return sent;
}

// تنبيه حقيقي لم يصل قناة مضبوطة يمحو إثباتها (monitor/channels.json)، فلا يبقى delivered صحيحًا، وتُعاد إليها رسالة التحقق كل ساعة حتى تصل
async function sendAlert(env, subject, text, slackText) {
  const on = channels(env);
  const sent = await send(env, subject, text, slackText, on);
  const lost = Object.keys(on).filter((c) => on[c] && !sent.includes(c));
  const saved = lost.length ? await read(env, 'monitor/channels.json') : null;
  if (saved && lost.some((c) => saved[c])) {
    await env.BACKUPS.put('monitor/channels.json', JSON.stringify(Object.fromEntries(Object.entries(saved).filter(([c]) => !lost.includes(c)))));
  }
  return sent;
}

async function alert(env, state) {
  const on = channels(env);
  if (!on.mail && !on.slack) return;
  const last = await read(env, 'monitor/last-alert.json');
  if (last && Date.now() - Date.parse(last.at) < ALERT_EVERY_MS) return;
  const sent = await sendAlert(env, 'النسخ الاحتياطي متأخر', alertText(state), alertText(state));
  // المهلة تبدأ بتنبيه وصل فعلًا: إن فشلت القناتان يُعاد في الساعة التالية
  if (sent.length) await env.BACKUPS.put('monitor/last-alert.json', JSON.stringify({ at: new Date().toISOString(), reason: state.reason, sent }));
}

// رسالة تحقق واحدة لكل قناة حين تُضبط، من الجدولة وحدها: لا مسار عام يرسلها، فلا يستغلها أحد. ما لم يصل يُعاد في الساعة التالية،
// وقناة أُزيلت يُنسى إثباتها، فإعادة ضبطها تعيد الرسالة
export async function proveChannels(env, now = Date.now()) {
  const on = channels(env);
  const saved = (await read(env, 'monitor/channels.json')) || {};
  const next = Object.fromEntries(Object.entries(saved).filter(([c]) => on[c]));
  const due = { slack: on.slack && !next.slack, mail: on.mail && !next.mail };
  const sent = due.slack || due.mail
    ? await send(env, 'مراقب المنصة: رسالة تحقق', 'مراقب المنصة: هذه القناة مربوطة، وتصلها تنبيهات الأعطال. رسالة تحقق واحدة وليست تنبيهًا.', undefined, due) : [];
  for (const c of sent) next[c] = new Date(now).toISOString();
  if (sent.length || Object.keys(next).length !== Object.keys(saved).length) await env.BACKUPS.put('monitor/channels.json', JSON.stringify(next));
  return next;
}

// المراقب الخارجي: يفحص المواقع ثم الدوال (للعامل ست طلبات معلّقة معًا، والسابع ينتظر دوره ومهلته تجري، فتعليق الدوال كان يُظهر
// المواقع السليمة متوقفة)، ويحفظ الحالة في الدلو حين تتغير ومرة كل ساعة، وينبّه بما استحق
export async function uptime(env, now = Date.now()) {
  const all = targets(env), isSite = (t) => t.status === 200;
  const results = [];
  for (const group of [all.filter(isSite), all.filter((t) => !isSite(t))]) results.push(...await Promise.all(group.map((t) => check(t, env))));
  if (results.some((r) => r.name === 'leaders-api')) results.push(hourlyResult(results));
  const saved = await read(env, 'monitor/uptime.json');
  const prev = saved?.state || {};
  const next = step(prev, results, now);
  if (next.down.length || next.up.length) {
    const text = uptimeText(next);
    const sent = await sendAlert(env, next.down.length ? 'المنصة: خدمة متوقفة' : 'المنصة: عادت الخدمة', text);
    // تنبيه لم يصل من أي قناة لا يُحسب: يُعاد في الفحص التالي، تعطلًا كان أو عودة
    if (!sent.length) {
      for (const d of next.down) next.state[d.name].alerted_at = prev[d.name]?.alerted_at || null;
      for (const u of next.up) next.state[u.name] = { ...prev[u.name], up_at: prev[u.name].up_at || new Date(now).toISOString() };
    }
  }
  const beat = !(now - Date.parse(saved?.at) < HEARTBEAT_MS);
  if (next.changed || beat) await env.BACKUPS.put('monitor/uptime.json', JSON.stringify({ at: new Date(now).toISOString(), state: next.state }));
  return { results, ...next };
}

const json = (body, init) => new Response(JSON.stringify(body), { ...init, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

// العمل الساعي بالترتيب: كلاهما يكتب monitor/channels.json
export async function hourly(env) {
  await proveChannels(env).catch((e) => console.error('channels:', String(e)));
  const state = evaluate(await read(env, 'latest.json'));
  if (!state.ok) await alert(env, state);
}

/** المنبّه: كائن واحد (اسمه monitor)، فلا يجري فحصان معًا. لا يحفظ إلا وقت آخر عمل ساعي */
export class Clock {
  constructor(ctx, env) { this.storage = ctx.storage; this.env = env; }

  // يُضبط إن غاب وحده، فلا تؤخره القراءات المتتابعة
  async fetch() {
    if (await this.storage.getAlarm() == null) await this.storage.setAlarm(Date.now() + 1000);
    return new Response(null, { status: 204 });
  }

  // الموعد التالي قبل العمل، ولا خطأ يخرج منه: خطأ متكرر يستنفد إعادات Cloudflare فيتوقف المراقب صامتًا
  async alarm() {
    const now = Date.now();
    await this.storage.setAlarm((Math.floor(now / TICK_MS) + 1) * TICK_MS);
    await uptime(this.env).catch((e) => console.error('uptime:', String(e)));
    try {
      const last = await this.storage.get('hourly_at');
      if (last && now - last < HOURLY_MS) return;
      await this.storage.put('hourly_at', now);
      await hourly(this.env);
    } catch (e) { console.error('hourly:', String(e)); }
  }
}

const wind = async (env) => {
  if (!env.CLOCK) return;
  try { await env.CLOCK.get(env.CLOCK.idFromName('monitor')).fetch('https://clock/'); } catch (e) { console.error('clock:', String(e)); }
};

export default {
  async fetch(req, env, ctx) {
    const path = new URL(req.url).pathname;
    if (path === '/uptime' || path === '/health') ctx?.waitUntil(wind(env));
    if (path === '/uptime') {
      const u = await read(env, 'monitor/uptime.json');
      const down = downNow(u?.state);
      // بلا فحص حديث لا يُقال «سليم»: جدولة توقفت أو لم تبدأ بعد أول نشر
      const fresh = Date.now() - Date.parse(u?.at) < STALE_MS;
      const ok = fresh && !down.length;
      return json({ ok, down, state: u?.state || {}, at: u?.at || null, ...(fresh ? {} : { reason: u ? 'لم يجر فحص منذ ساعتين' : 'لم يجر فحص بعد' }) }, { status: ok ? 200 : 503 });
    }
    if (path !== '/health') return new Response('not found', { status: 404 });
    const state = evaluate(await read(env, 'latest.json'));
    const proven = (await read(env, 'monitor/channels.json')) || {};
    const on = channels(env);
    return json({ ...state, alerts: { ...on, delivered: { slack: on.slack && !!proven.slack, mail: on.mail && !!proven.mail } } }, { status: state.ok ? 200 : 503 });
  },
};
