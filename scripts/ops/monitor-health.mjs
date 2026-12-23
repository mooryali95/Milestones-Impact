#!/usr/bin/env node
// بعد نشر workers/backup-monitor (deploy-backup-monitor.yml): يقرأ /health ويحكم على النشر وعلى قناة التنبيه.
// - 200 سليم، و503 منشور والنسخة متأخرة (تحذير)، وغيرهما فشل. ورد بلا alerts نسخة العامل السابقة، فيُنتظر دقيقة ثم يفشل.
// - alerts صح أو خطأ لكل قناة بلا قيمها. بلا قناة واحدة مضبوطة يحذّر بأسماء ما يضبطه المالك وأين: المراقب يعمل ولا يخبر أحدًا.
//
//   node scripts/ops/monitor-health.mjs <عنوان العامل>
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

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const url = (process.argv[2] || '').replace(/\/+$/, '');
  if (!/^https:\/\//.test(url)) { console.error('عنوان العامل مطلوب'); process.exit(2); }
  const { status, verdict } = await readHealth(url);
  for (const l of verdict.lines) console.log(l);
  const summary = [`### Backup monitor deployed: ${url}/health answered ${status}`, '', ...verdict.summary].join('\n');
  console.log(summary);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`);
  process.exit(verdict.ok ? 0 : 1);
}
