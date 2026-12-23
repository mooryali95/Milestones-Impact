#!/usr/bin/env node
// بعد نشر workers/backup-monitor (deploy-backup-monitor.yml): يقرأ /health ويحكم على النشر وعلى قناة التنبيه.
// - 200 سليم، و503 منشور والنسخة متأخرة (تحذير)، وغيرهما فشل. ورد بلا alerts نسخة العامل السابقة، فيُنتظر دقيقة ثم يفشل.
// - alerts صح أو خطأ لكل قناة بلا قيمها. بلا قناة واحدة مضبوطة يحذّر بأسماء ما يضبطه المالك وأين: المراقب يعمل ولا يخبر أحدًا.
// والوضع --guard للحارس الليلي (nightly-watch.yml، وظيفة monitor): يحمرّ كل يوم ما دام المراقب صامتًا، أي لم تصل رسالة التحقق أي
// قناة، أو توقفت جدولته، أو لا يجيب، أو لا يُعرف عنوانه. عطل في المنصة أو نسخة متأخرة لا يحمّره: لهما فحصاهما.
//
//   node scripts/ops/monitor-health.mjs <عنوان العامل>             بعد النشر
//   node scripts/ops/monitor-health.mjs --guard <عنوان العامل>     ليليًا، والعنوان من متغير المستودع BACKUP_MONITOR_URL
import { appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const CHANNELS = { slack: ['SLACK_BOT_TOKEN', 'SLACK_CHANNEL'], mail: ['RESEND_API_KEY', 'ALERT_TO'] };
const WHERE = 'Cloudflare، Workers & Pages، mi-backup-monitor، Settings، Variables and Secrets (نوع Secret)';

/** المنطق المحض: { retry, ok, lines, summary } من رمز الرد وجسمه */
export function judgeHealth(status, text) {
  let body = null;
  try { body = JSON.parse(text); } catch { /* ليس JSON */ }
  if (status !== 200 && status !== 503) return { retry: true, ok: false, lines: [`::error::The monitor did not answer /health (HTTP ${status}).`], summary: [] };
  if (!body?.alerts) return { retry: true, ok: false, lines: ['::error::/health is not served by the version just deployed (no alerts key).'], summary: [] };
  const lines = [], summary = [];
  if (status === 503) lines.push('::warning::The monitor is live but reports the latest backup as stale or missing.');
  const on = Object.keys(CHANNELS).filter((c) => body.alerts[c] === true);
  if (on.length) {
    const wait = on.filter((c) => body.alerts.delivered?.[c] !== true);
    summary.push(`- قنوات التنبيه المضبوطة: ${on.join('، ')}`);
    if (wait.length) summary.push(`- لم تصل رسالة التحقق بعد إلى: ${wait.join('، ')}. تُرسل مرة خلال ساعة، ثم يصير delivered في /health صحيحًا`);
  } else {
    const pairs = Object.values(CHANNELS).map((p) => p.join(' و'));
    lines.push(`::warning::المراقب منشور بلا قناة تنبيه، فلا يصل أحدًا خبر أي عطل. يضبط المالك في ${WHERE} أحد الزوجين: ${pairs.join('، أو ')}`);
    summary.push('', '**لا قناة تنبيه مضبوطة، فلا يصل أحدًا خبر أي عطل.**', '', `يضبط المالك في ${WHERE} أحد الزوجين:`, '', ...pairs.map((p) => `- ${p}`));
  }
  return { retry: false, ok: true, lines, summary };
}

/** الموعد يعمل فعلًا: قراءة /health تضبط المنبّه، فيظهر أول فحص في /uptime خلال دقيقة. منشور بلا موعد لا يفحص شيئًا */
export async function readBeat(url, { fetchImpl = fetch, tries = 18, waitMs = 5000, now = Date.now } = {}) {
  let at = null;
  for (let i = 0; i < tries; i++) {
    if (i) await new Promise((r) => setTimeout(r, waitMs));
    try { at = (await (await fetchImpl(`${url}/uptime`, { signal: AbortSignal.timeout(20000) })).json()).at || at; } catch { /* يُعاد */ }
    if (now() - Date.parse(at) < STALE_MS) return { ok: true, at };
  }
  return { ok: false, at };
}

export const URL_VAR = 'BACKUP_MONITOR_URL';
const STALE_MS = 2 * 36e5;   // كما في workers/backup-monitor/uptime.js
const pairsAr = () => Object.values(CHANNELS).map((p) => p.join(' و')).join('، أو ');

/** حكم الحارس الليلي (خالص) من ردي /health و/uptime، كل منهما { status, text } */
export function judgeGuard(health, uptime, now = Date.now()) {
  const parse = (r) => { try { return JSON.parse(r?.text); } catch { return null; } };
  const alerts = parse(health)?.alerts, up = parse(uptime);
  const problems = [];
  if (!alerts) problems.push(`المراقب لا يجيب على /health (HTTP ${health?.status || 0}): أعد تشغيل «Deploy backup monitor»`);
  else {
    const on = Object.keys(CHANNELS).filter((c) => alerts[c] === true);
    if (!on.length) problems.push(`المراقب بلا قناة تنبيه، فلا يصل أحدًا خبر أي عطل. يضبط المالك في ${WHERE} أحد الزوجين: ${pairsAr()}`);
    else if (!on.some((c) => alerts.delivered?.[c] === true)) problems.push(`قناة التنبيه مضبوطة (${on.join('، ')}) ولم تصلها رسالة التحقق: راجع قيمتيها في ${WHERE}`);
  }
  const at = Date.parse(up?.at);
  if (!(now - at < STALE_MS)) problems.push(`فحص الخدمة كل 5 دقائق متوقف، وآخر فحص: ${up?.at || 'لا فحص'}. أعد تشغيل «Deploy backup monitor»`);
  return { ok: !problems.length, problems };
}

export async function readHealth(url, { fetchImpl = fetch, tries = 12, waitMs = 5000 } = {}) {
  let last;
  for (let i = 0; i < tries; i++) {
    if (i) await new Promise((r) => setTimeout(r, waitMs));
    try {
      const r = await fetchImpl(`${url}/health`, { signal: AbortSignal.timeout(20000) });
      last = { status: r.status, text: await r.text() };
    } catch (e) { last = { status: 0, text: String(e?.message || e) }; }
    last.verdict = judgeHealth(last.status, last.text);
    if (!last.verdict.retry) break;
  }
  return last;
}

const main = !!process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (main && process.argv[2] === '--guard') {
  const url = (process.argv[3] || '').trim().replace(/\/+$/, '');
  const read = async (path) => {
    let r = { status: 0, text: '' };
    for (let i = 0; i < 3 && r.status !== 200 && r.status !== 503; i++) {
      if (i) await new Promise((ok) => setTimeout(ok, 10000));
      try { const x = await fetch(`${url}${path}`, { signal: AbortSignal.timeout(20000) }); r = { status: x.status, text: await x.text() }; } catch { /* يُعاد */ }
    }
    return r;
  };
  const { ok, problems } = /^https:\/\//.test(url) ? judgeGuard(await read('/health'), await read('/uptime'))
    : { ok: false, problems: [`عنوان المراقب غير مضبوط، فلا يُعرف هل يصل تنبيهه أحدًا. يضعه المالك مرة في متغير المستودع ${URL_VAR} (Settings، Secrets and variables، Actions، Variables)، وهو في ملخص آخر تشغيل من «Deploy backup monitor»`] };
  for (const p of problems) console.log(`::error::${p}`);
  const summary = ['### المراقب الخارجي', '', ...(ok ? ['- يعمل، وتنبيهه يصل'] : problems.map((p) => `- ${p}`))].join('\n');
  if (ok) console.log(summary);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`);
  process.exit(ok ? 0 : 1);
}
if (main) {
  const url = (process.argv[2] || '').replace(/\/+$/, '');
  if (!/^https:\/\//.test(url)) { console.error('عنوان العامل مطلوب'); process.exit(2); }
  const { status, verdict } = await readHealth(url);
  for (const l of verdict.lines) console.log(l);
  if ((process.env[URL_VAR] || '').trim().replace(/\/+$/, '') !== url) {
    const line = `متغير المستودع ${URL_VAR} لا يساوي عنوان المراقب، فلا يقرؤه الحارس الليلي. اجعله: ${url}`;
    console.log(`::warning::${line}`);
    verdict.summary.push('', line);
  }
  const beat = verdict.ok ? await readBeat(url) : { ok: false, at: null };
  if (verdict.ok && !beat.ok) console.log('::error::The monitor is deployed but its clock did not run a check, so it watches nothing (RUNBOOK.md §4).');
  verdict.summary.push('', beat.ok ? `- آخر فحص للخدمة: ${beat.at}` : '- لم يجر فحص للخدمة بعد النشر');
  const summary = [`### Backup monitor deployed: ${url}/health answered ${status}`, '', ...verdict.summary].join('\n');
  console.log(summary);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`);
  process.exit(verdict.ok && beat.ok ? 0 : 1);
}
