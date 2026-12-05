#!/usr/bin/env node
// مؤشر خضرة ci.yml على main (OPS-06): آخر N تشغيلًا مكتملًا، مصنفة بالوظيفة والخطوة الفاشلة.
//   GH_TOKEN=... node scripts/ops/ci-health.mjs [--n=40] [--min=90] [--repo=owner/name]
// يطبع النسبة وجدول الأسباب (ويكتبه في GITHUB_STEP_SUMMARY إن وُجد)، ويفشل إن نزلت النسبة عن --min.
// قراءة فقط عبر gh api. الأسباب تُصنَّف بـ classify: بوابة الترحيل (عملية) غير تذبذب الاختبار غير عيب في الشفرة.
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const GATE_STEPS = new Set(['Every repo migration is recorded as applied', 'Pending migrations block deploy']);

// فئة الفشل من الوظيفة والخطوة: لا تخمين، والمجهول يُعرض باسمه للمراجعة
export function classify(job, step) {
  if (job === 'deploy' && GATE_STEPS.has(step)) return 'بوابة الترحيل (ترحيل دُمج ولم يُطبَّق أو لم يُسجَّل بعد)';
  if (job === 'deploy') return 'نشر';
  return 'فحص';
}

// runs: [{id, conclusion, failures:[{job, step}]}] → النسبة والأسباب
export function health(runs) {
  const done = runs.filter((r) => ['success', 'failure'].includes(r.conclusion));
  const green = done.filter((r) => r.conclusion === 'success').length;
  const causes = new Map();
  for (const r of done.filter((x) => x.conclusion === 'failure')) {
    for (const f of r.failures.length ? r.failures : [{ job: '?', step: '?' }]) {
      const k = `${classify(f.job, f.step)} | ${f.job} | ${f.step}`;
      const c = causes.get(k) || { count: 0, runs: [] };
      c.count += 1; c.runs.push(r.id); causes.set(k, c);
    }
  }
  return { total: done.length, green, rate: done.length ? Math.round((green / done.length) * 1000) / 10 : 100, causes: [...causes].sort((a, b) => b[1].count - a[1].count) };
}

export function report(h, min) {
  const lines = [`### خضرة ci.yml على main: ${h.rate}% (${h.green}/${h.total})، العتبة ${min}%`, ''];
  if (h.causes.length) {
    lines.push('| الفئة | الوظيفة | الخطوة | المرات | أمثلة |', '|---|---|---|---|---|');
    for (const [k, c] of h.causes) lines.push(`| ${k.split(' | ').join(' | ')} | ${c.count} | ${c.runs.slice(0, 3).join(', ')} |`);
  }
  return lines.join('\n') + '\n';
}

const gh = (path) => JSON.parse(execFileSync('gh', ['api', path], { encoding: 'utf8', maxBuffer: 64 << 20 }));

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
  const n = Number(arg('n', 40)), min = Number(arg('min', 90)), repo = arg('repo', process.env.GITHUB_REPOSITORY || 'mooryali95/Milestones-Impact');
  const list = gh(`repos/${repo}/actions/workflows/ci.yml/runs?branch=main&status=completed&per_page=100`).workflow_runs
    .filter((r) => ['success', 'failure'].includes(r.conclusion)).slice(0, n);
  const runs = list.map((r) => ({
    id: r.id, conclusion: r.conclusion,
    failures: r.conclusion !== 'failure' ? [] : gh(`repos/${repo}/actions/runs/${r.id}/jobs?per_page=100`).jobs
      .filter((j) => j.conclusion === 'failure')
      .map((j) => ({ job: j.name, step: (j.steps || []).find((s) => s.conclusion === 'failure')?.name || '?' })),
  }));
  const h = health(runs);
  const txt = report(h, min);
  console.log(txt);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, txt);
  if (h.rate < min) { console.error(`خضرة ci.yml ${h.rate}% تحت العتبة ${min}%`); process.exit(1); }
}
