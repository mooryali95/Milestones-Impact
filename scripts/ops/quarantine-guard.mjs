#!/usr/bin/env node
// حارس حجر الاختبارات المتذبذبة (OPS-06): يفشل إن وُجد في scripts/ops/quarantine.json إدخال ناقص الحقول،
// أو بلا تاريخ قرار المالك، أو أجله أبعد من 14 يومًا من القرار، أو انتهى أجله. فلا يطول الحجر صامتًا.
//   node scripts/ops/quarantine-guard.mjs [--today=YYYY-MM-DD]
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const FILE = fileURLToPath(new URL('./quarantine.json', import.meta.url));
const MAX_DAYS = 14;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const day = (s) => Date.parse(`${s}T00:00:00Z`);

export function problems(q, today) {
  const out = [];
  if (!q || !Array.isArray(q.entries)) return ['quarantine.json بلا مصفوفة entries'];
  const seen = new Set();
  for (const [i, e] of q.entries.entries()) {
    const id = e?.test || `#${i}`;
    if (!e?.test) out.push(`${id}: بلا اسم اختبار`);
    if (seen.has(e?.test)) out.push(`${id}: مكرر`);
    seen.add(e?.test);
    if (!Array.isArray(e?.evidence) || !e.evidence.length) out.push(`${id}: بلا دليل تذبذب (أرقام التشغيلات)`);
    if (!DATE.test(e?.decided || '')) { out.push(`${id}: بلا تاريخ قرار المالك`); continue; }
    if (!DATE.test(e?.expires || '')) { out.push(`${id}: بلا تاريخ انتهاء`); continue; }
    const span = (day(e.expires) - day(e.decided)) / 86400000;
    if (span < 0 || span > MAX_DAYS) out.push(`${id}: الأجل ${span} يومًا، والحد ${MAX_DAYS} من تاريخ القرار`);
    if (day(today) > day(e.expires)) out.push(`${id}: انتهى أجله في ${e.expires}؛ أصلحه أو اطلب من المالك قرارًا جديدًا`);
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const today = process.argv.find((a) => a.startsWith('--today='))?.split('=')[1] || new Date().toISOString().slice(0, 10);
  const q = JSON.parse(readFileSync(FILE, 'utf8'));
  const p = problems(q, today);
  for (const x of p) console.error(`✗ ${x}`);
  if (p.length) process.exit(1);
  console.log(`الحجر سليم: ${q.entries.length} إدخال${q.entries.length ? '' : ' (لا اختبار محجور)'}`);
}
