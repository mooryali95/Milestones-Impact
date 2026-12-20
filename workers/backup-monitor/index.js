// مراقب حداثة النسخ الاحتياطية (D09): Cloudflare Worker مربوط بدلو R2، مستقل عن GitHub وSupabase.
// كل ساعة يقرأ latest.json الذي يكتبه scripts/ops/backup.sh، ويعدّ النسخة متأخرة إن تجاوز عمرها 26 ساعة.
//   GET /health   200 {"ok":true,...} أو 503 {"ok":false,...}: يراقبه مراقب خارجي (UptimeRobot) بكلمة "ok":true
//   cron          تنبيه ببريد Resend و/أو سلاك إن ضُبطت أسرارهما، مرة كل 12 ساعة على الأكثر
//   cron */5     المراقب الخارجي (uptime.js): الدوال والخطافان والمواقع، وتنبيه عند فشلين متتاليين وعند العودة
//   GET /uptime  آخر حالة للمراقب الخارجي: ما لا يجيب الآن ومنذ متى
// لا يقرأ محتوى النسخ ولا يملك ما يفك تشفيرها. النشر: .github/workflows/deploy-backup-monitor.yml وREADME.md في هذا المجلد.
import { check, step, targets, UPTIME_CRON, uptimeText } from './uptime.js';

export const MAX_HOURS = 26;
const ALERT_EVERY_MS = 12 * 36e5;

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
  return `⚠️ النسخ الاحتياطي متأخر: ${state.reason}. الدليل: RUNBOOK.md §4`;
}

// الإرسال إلى القناتين المضبوطتين، ويعيد ما وصل منهما
async function send(env, subject, text, slackText = text) {
  const sent = [];
  if (env.RESEND_API_KEY && env.ALERT_TO) {
    try {
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: env.ALERT_FROM || 'Milestone Impact <alerts@sunkvalue.com>', to: env.ALERT_TO, subject, text }),
      });
      if (r.ok) sent.push('mail'); else console.error('backup-monitor mail:', r.status);
    } catch (e) { console.error('backup-monitor mail:', String(e)); }
  }
  if (env.SLACK_BOT_TOKEN && env.SLACK_CHANNEL) {
    try {
      const r = await fetch('https://slack.com/api/chat.postMessage', {
        method: 'POST',
        headers: { Authorization: `Bearer ${env.SLACK_BOT_TOKEN}`, 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({ channel: env.SLACK_CHANNEL, text: slackText, unfurl_links: false }),
      });
      const j = await r.json().catch(() => ({}));
      if (j.ok) sent.push('slack'); else console.error('backup-monitor slack:', j.error || r.status);
    } catch (e) { console.error('backup-monitor slack:', String(e)); }
  }
  return sent;
}

async function alert(env, state) {
  const mail = !!(env.RESEND_API_KEY && env.ALERT_TO);
  const slack = !!(env.SLACK_BOT_TOKEN && env.SLACK_CHANNEL);
  if (!mail && !slack) return;
  const last = await read(env, 'monitor/last-alert.json');
  if (last && Date.now() - Date.parse(last.at) < ALERT_EVERY_MS) return;
  const sent = await send(env, 'النسخ الاحتياطي متأخر', `${state.reason}\nالدليل: RUNBOOK.md §4`, alertText(state));
  // المهلة تبدأ بتنبيه وصل فعلًا: إن فشلت القناتان يُعاد في الساعة التالية
  if (sent.length) await env.BACKUPS.put('monitor/last-alert.json', JSON.stringify({ at: new Date().toISOString(), reason: state.reason, sent }));
}

// المراقب الخارجي: يفحص الأهداف معًا، ويحفظ الحالة في الدلو حين تتغير وحده، وينبّه بما استحق
export async function uptime(env, now = Date.now()) {
  const results = await Promise.all(targets(env).map((t) => check(t, env)));
  const prev = (await read(env, 'monitor/uptime.json'))?.state || {};
  const next = step(prev, results, now);
  if (next.down.length || next.up.length) {
    const text = uptimeText(next);
    const sent = await send(env, next.down.length ? 'المنصة: خدمة لا تجيب' : 'المنصة: عادت الخدمة', text);
    // تنبيه لم يصل من أي قناة لا يُحسب: يُعاد في الفحص التالي
    if (!sent.length) for (const d of next.down) next.state[d.name].alerted_at = prev[d.name]?.alerted_at || null;
  }
  if (next.changed) await env.BACKUPS.put('monitor/uptime.json', JSON.stringify({ at: new Date(now).toISOString(), state: next.state }));
  return { results, ...next };
}

export default {
  async fetch(req, env) {
    const path = new URL(req.url).pathname;
    if (path === '/uptime') {
      const u = await read(env, 'monitor/uptime.json');
      const down = Object.keys(u?.state || {});
      return new Response(JSON.stringify({ ok: !down.length, down, state: u?.state || {}, at: u?.at || null }), { status: down.length ? 503 : 200, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
    }
    if (path !== '/health') return new Response('not found', { status: 404 });
    const state = evaluate(await read(env, 'latest.json'));
    return new Response(JSON.stringify(state), { status: state.ok ? 200 : 503, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
  },
  async scheduled(event, env, ctx) {
    if (event?.cron === UPTIME_CRON) { ctx.waitUntil(uptime(env).catch((e) => console.error('uptime:', String(e)))); return; }
    const state = evaluate(await read(env, 'latest.json'));
    if (!state.ok) ctx.waitUntil(alert(env, state));
  },
};
