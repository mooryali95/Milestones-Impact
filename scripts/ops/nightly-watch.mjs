#!/usr/bin/env node
// حارس الفحوص الليلية (ش11، تصور تحديث المنصة، المرحلة 0 البند 3): يحمرّ إن مرت 36 ساعة على أي فحص ليلي واحد بلا نجاح.
// كل فحص يُحكم عليه وحده (2026-12-05): كان يكفي نجاح واحد فيخضرّ الحارس وفحص المخطط أحمر منذ أيام، فيُخفى الأحمر.
// فشل الفوترة في GitHub أوقف الفحوص الليلية من 2026-11-07 إلى 2026-11-10 («The job was not started because recent
// account payments have failed»)، فضاع وسط إنذار المحتوى الكاذب. يشغّله nightly-watch.yml يوميًا بـ GITHUB_TOKEN
// (قراءة سجل Actions وحده، لا الإنتاج). كان في probe.yml حتى 2026-12-23. منطق القرار نقي يختبره scripts/ops/release-safety.test.js.
//
// النجاح المحسوب تشغيل على main بالجدولة أو يدويًا: تشغيل طلب دمج لا يعمل فيه إلا الفحص الذاتي وينتهي بنجاح، فكان يُخضّر الحارس
// 36 ساعة والفحص الحقيقي فاشل (restore-drill.yml في 2026-12-06).
//
//   GH_TOKEN=... GITHUB_REPOSITORY=owner/repo [CHECK=backup.yml] node scripts/ops/nightly-watch.mjs     CHECK فحص واحد، وبلاه الثلاثة
import { appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const NIGHTLY = ['schema-check.yml', 'backup.yml', 'restore-drill.yml'];
export const MAX_HOURS = 36;

// last: { ملف: آخر نجاح ISO أو null }. يحمرّ (ok false) إن خلت النافذة من نجاح لأي فحص منها، وstale أسماؤها.
// الفحوص الثلاثة يومية، فغياب نجاح أحدها 36 ساعة يعني أنه أحمر أو متوقف، ولا يغطيه نجاح غيره.
export function watch(last, now = new Date(), maxHours = MAX_HOURS) {
  const rows = Object.entries(last).map(([file, at]) => {
    const hours = at ? (now.getTime() - Date.parse(at)) / 36e5 : Infinity;
    return { file, at, hours, fresh: hours <= maxHours };
  });
  const stale = rows.filter((r) => !r.fresh).map((r) => r.file);
  return { ok: rows.length > 0 && !stale.length, stale, rows };
}

/** طلب آخر التشغيلات الناجحة على main (خالص) */
export const runsPath = (file) => `/actions/workflows/${file}/runs?branch=main&status=success&per_page=10`;
/** وقت آخر نجاح لفحص الليل نفسه من ردها: مجدول أو يدوي على main، وإلا null */
export const lastSuccess = (runs) => (runs || []).find((r) => r.head_branch === 'main' && ['schedule', 'workflow_dispatch'].includes(r.event))?.updated_at || null;

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const repo = process.env.GITHUB_REPOSITORY;
  const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
  if (!repo || !token) { console.error('GITHUB_REPOSITORY وGH_TOKEN مطلوبان'); process.exit(2); }
  const only = process.env.CHECK;
  if (only && !NIGHTLY.includes(only)) { console.error(`CHECK غير معروف: ${only}`); process.exit(2); }
  const last = {};
  for (const file of only ? [only] : NIGHTLY) {
    const r = await fetch(`https://api.github.com/repos/${repo}${runsPath(file)}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' },
    });
    // تعذّر قراءة السجل لا يُعدّ توقفًا للفحوص: يُذكر ويُتخطى، والقرار من الباقي
    if (!r.ok) { console.log(`::warning::تعذّرت قراءة تشغيلات ${file}: ${r.status}`); continue; }
    last[file] = lastSuccess((await r.json()).workflow_runs);
  }
  if (!Object.keys(last).length) { console.log('::warning::لم يُقرأ أي سجل؛ لا حكم'); process.exit(0); }
  const res = watch(last);
  const lines = res.rows.map((x) => `- ${x.file}: ${x.at ? `آخر نجاح ${x.at} (قبل ${Math.round(x.hours)} ساعة)` : 'لا نجاح مسجّل'}`);
  console.log(lines.join('\n'));
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### الفحوص الليلية\n\n${lines.join('\n')}\n\n`);
  if (!res.ok) {
    console.log(`::error::لم ينجح منذ ${MAX_HOURS} ساعة: ${res.stale.join('، ')}. افتح Actions: إن كان السبب «recent account payments have failed» فالحل في Settings، Billing and plans؛ وإلا فافتح آخر تشغيل فاشل لكل فحص منها.`);
    process.exit(1);
  }
}
