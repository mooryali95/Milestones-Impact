#!/usr/bin/env node
// فحص النسخة في R2 بلا فك تشفير (D09): يقرأ latest.json، ويفشل إن تجاوز عمرها الحد، أو غاب ملف من البيان
// أو اختلف حجمه، أو خلا البيان من عدد الصفوف. يشغله restore-drill.yml والمالك؛ والتمرين الكامل بفك
// التشفير والاستعادة في scripts/ops/restore-drill.sh على جهاز المالك (المفتاح الخاص خارج GitHub).
//   R2_...=... node scripts/ops/backup-check.mjs [--max-hours=36]     النسخة الأحدث، وتشملها المخططات المتوقعة
//   R2_...=... node scripts/ops/backup-check.mjs --drill-max-days=35  شهادة آخر تمرين استعادة (OPS-02)
//   node scripts/ops/backup-check.mjs --manifest=<ملف>                 بيان محلي بعد النسخ (OPS-N02)
import { client } from './r2.mjs';

// expected: بصمات المستلمين المعتمدة (متغير المستودع BACKUP_RECIPIENTS)؛ كل بصمة منها يجب أن تكون في البيان،
// فيُكشف يوميًا مستلم سقط من السر بدل أن يُكتشف يوم الاستعادة
export const parseRecipients = (s) => String(s || '').split(/[\s,]+/).map((x) => x.replace(/\s/g, '').toUpperCase()).filter(Boolean);

export function checkManifest(m, heads, now = Date.now(), maxHours = 36, expected = []) {
  const issues = [];
  const age = (now - Date.parse(m?.at)) / 36e5;
  if (!Number.isFinite(age)) issues.push('البيان بلا وقت صالح');
  else if (age > maxHours) issues.push(`آخر نسخة عمرها ${Math.floor(age)} ساعة، فوق ${maxHours}`);
  if (!m?.rows || !Object.keys(m.rows).length) issues.push('البيان بلا عدد صفوف');
  if (m?.encryption !== 'public-key') issues.push(`التشفير ${m?.encryption || 'غير معروف'}، والمعتمد public-key (D09)`);
  if (expected.length) {
    const got = new Set((m?.recipients || []).map((x) => String(x).toUpperCase()));
    for (const f of expected) if (!got.has(f)) issues.push(`المستلم ${f} غائب من البيان (BACKUP_RECIPIENTS)`);
  }
  if (!m?.files?.length) issues.push('البيان بلا ملفات');
  for (const f of m?.files || []) {
    const h = heads[f.key];
    if (!h) issues.push(`${f.key} غائب من الدلو`);
    else if (h.bytes !== f.bytes) issues.push(`${f.key}: ${h.bytes} بايت في الدلو و${f.bytes} في البيان`);
  }
  return { age_hours: Number.isFinite(age) ? Math.floor(age) : null, issues };
}

// المخططات التي يجب أن تشملها النسخة الليلية (OPS-N02): كل منها في m.schemas، وله جدول واحد على الأقل في عدد الصفوف،
// فنسخة سقط منها مخطط (sspdf مثلًا) تُكشف ليلًا ويفشل بها التمرين، لا يوم الاستعادة
export const EXPECTED_SCHEMAS = ['leaders', 'public', 'auth', 'sspdf'];
export function checkCoverage(m, expected = EXPECTED_SCHEMAS) {
  const issues = [];
  const schemas = new Set(String(m?.schemas || '').split(',').map((x) => x.trim()).filter(Boolean));
  const counted = new Set(Object.keys(m?.rows || {}).map((k) => k.split('.')[0]));
  for (const s of expected) {
    if (!schemas.has(s)) issues.push(`المخطط ${s} غائب من النسخة (schemas: ${m?.schemas || 'فارغ'})`);
    else if (!counted.has(s)) issues.push(`المخطط ${s} بلا عدد صفوف في البيان، فلا يتحقق منه التمرين`);
  }
  return issues;
}

// شهادة التمرين (OPS-02): restore-drill.sh يرفع drill-latest.json بعد كل تمرين ناجح من R2، والفحص الليلي يفشل إن غابت
// أو تجاوز عمرها maxDays (35)، أو لم تشمل المخططات المتوقعة
export function checkDrill(cert, now = Date.now(), maxDays = 35, expected = EXPECTED_SCHEMAS) {
  if (!cert) return { age_days: null, issues: ['لا شهادة تمرين استعادة (drill-latest.json): أجرِ scripts/ops/restore-drill.sh (RUNBOOK.md §4)'] };
  const issues = [];
  const age = (now - Date.parse(cert.at)) / 864e5;
  if (!Number.isFinite(age)) issues.push('شهادة التمرين بلا وقت صالح');
  else if (age > maxDays) issues.push(`آخر تمرين استعادة ناجح قبل ${Math.floor(age)} يومًا، فوق ${maxDays}`);
  if (cert.ok !== true) issues.push('شهادة التمرين ليست لتمرين ناجح');
  for (const s of expected) if (!(cert.schemas || []).includes(s)) issues.push(`شهادة التمرين لا تشمل المخطط ${s}`);
  return { age_days: Number.isFinite(age) ? Math.floor(age) : null, issues };
}

const arg = (name, dflt) => { const a = process.argv.find((x) => x.startsWith(`--${name}=`)); return a ? a.slice(name.length + 3) : dflt; };

if (import.meta.url === `file://${process.argv[1]}` && arg('manifest')) {
  // بيان محلي بعد النسخ مباشرة (backup.yml): المخططات المتوقعة كلها نُسخت وعُدّت
  const { readFileSync } = await import('node:fs');
  const issues = checkCoverage(JSON.parse(readFileSync(arg('manifest'), 'utf8')));
  issues.forEach((x) => console.error(`✗ ${x}`));
  if (issues.length) process.exit(1);
  console.log(`✓ النسخة تشمل ${EXPECTED_SCHEMAS.join('، ')} بعدد صفوفها`);
} else if (import.meta.url === `file://${process.argv[1]}` && arg('drill-max-days')) {
  const maxDays = Number(arg('drill-max-days'));
  let cert = null;
  try { cert = JSON.parse((await client().get('drill-latest.json')).toString('utf8')); } catch { cert = null; }
  const { age_days, issues } = checkDrill(cert, Date.now(), maxDays);
  issues.forEach((x) => console.error(`✗ ${x}`));
  if (issues.length) process.exit(1);
  console.log(`✓ آخر تمرين استعادة ناجح ${cert.at} (قبل ${age_days} يومًا): RPO ${cert.rpo_hours} ساعة، وزمن الاستعادة ${cert.restore_seconds} ثانية`);
} else if (import.meta.url === `file://${process.argv[1]}`) {
  const max = Number((process.argv.find((a) => a.startsWith('--max-hours=')) || '=36').split('=')[1]);
  const r2 = client();
  const m = JSON.parse((await r2.get('latest.json')).toString('utf8'));
  const heads = Object.fromEntries(await Promise.all((m.files || []).map(async (f) => [f.key, await r2.head(f.key)])));
  const { age_hours, issues } = checkManifest(m, heads, Date.now(), max, parseRecipients(process.env.BACKUP_RECIPIENTS));
  issues.push(...checkCoverage(m));
  issues.forEach((x) => console.error(`✗ ${x}`));
  if (issues.length) process.exit(1);
  console.log(`✓ نسخة ${m.at} (عمرها ${age_hours} ساعة)، و${m.files.length} ملفًا بأحجام البيان، والمستلمون: ${(m.recipients || []).join('، ') || 'غير مسجلين'}`);
}
