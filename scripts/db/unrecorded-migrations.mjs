#!/usr/bin/env node
// بوابة النشر (ci.yml): كل ترحيل في supabase/migrations لا يسجله scripts/db/applied-manifest.json مطبقًا يُصنَّف بوسمه
// (gateOf في scripts/ops/pending-migrations.mjs، مصدر الوسم الواحد) ويُطبع كله بصنفه دائمًا، ولو خرج بصفر (T-31):
//   حاجب (بلا وسم) غير مسجل  → فشل: لا يُنشر قبله، والبوابة الحية تحجبه أيضًا
//   tolerant أو deferred      → يمر بتنبيه وسطر في ملخص التشغيل: الدوال تعمل قبله وبعده بوعد الوسم
// قبل T-31 كان أي غير مسجل يُسقط النشر، فسقط نشر كل دمج يحمل ترحيلًا متسامحًا (61b6ae0d، 2026-12-07) حتى يُدمج طلب
// تسجيل منفصل. تغيّر بصمة ترحيل مسجل يحرسه applied-manifest.mjs --check (drift) كما كان، بلا مساس.
// ألا يُنسى تسجيل المطبّق ولا تطبيق المتسامح: scripts/ops/migration-watch.mjs. قراءة فقط، بلا أسرار ولا شبكة.
// التسجيل بعد التطبيق: node scripts/db/applied-manifest.mjs --add <الاسم>، في طلب الشفرة اللاحق أو طلب صغير.
import { appendFileSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MIGRATIONS, readManifest, unrecorded } from './applied-manifest.mjs';
import { gateOf } from '../ops/pending-migrations.mjs';

// خالصة: تصنيف غير المسجل. الحاجب يفشل، والموسوم يمر بتنبيه
export function judgeUnrecorded(manifest, names, readSql) {
  const rows = unrecorded(manifest, names).map((n) => ({ name: n, ...gateOf(readSql(n), n) }));
  return { rows, failing: rows.filter((r) => r.gate === 'blocking'), passing: rows.filter((r) => r.gate !== 'blocking') };
}

export function report({ rows, failing }, total) {
  const lines = [];
  for (const r of rows) {
    const mark = r.gate === 'blocking' ? '✗' : '•';
    lines.push(`${mark} ${r.name} (${r.gate}${r.note ? `: ${r.note}` : ''}): غير مسجل مطبقًا؛ بعد تطبيقه بسير migrate.yml: node scripts/db/applied-manifest.mjs --add ${r.name}`);
  }
  lines.push(rows.length
    ? `غير المسجل ${rows.length} من ${total}: ${failing.length} حاجب و${rows.length - failing.length} موسوم`
    : `كل ترحيلات المستودع (${total}) مسجلة مطبقة`);
  return lines;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const names = readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).map((f) => f.slice(0, -4));
  const res = judgeUnrecorded(readManifest(), names, (n) => readFileSync(join(MIGRATIONS, `${n}.sql`), 'utf8'));
  for (const l of report(res, names.length)) (l.startsWith('✗') ? console.error : console.log)(l);
  for (const r of res.passing) console.log(`::warning::${r.name} (${r.gate}) غير مسجل مطبقًا: طبّقه بسير migrate.yml ثم سجّله`);
  if (process.env.GITHUB_STEP_SUMMARY && res.rows.length) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### ترحيلات غير مسجلة مطبقة\n\n${res.rows.map((r) => `- \`${r.name}\` (${r.gate})`).join('\n')}\n\n`);
  }
  if (res.failing.length) process.exit(1);
}
