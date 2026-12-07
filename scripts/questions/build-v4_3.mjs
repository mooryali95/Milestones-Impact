// يبني v4.3: بنك baseline-v4 وpost-v2 كما هو في الإنتاج، أي v4.2 بعد ترحيل قرينة الطول المطبّق
// 20261130800000_leaders_length_cue_rewrite (اعتماد المالك 2026-11-30). الترحيل غيّر خيارات L-K7B في الأداتين على الإنتاج
// ولم يُحدَّث معه مصدر البنك، فاحمرّ فحص المحتوى الليلي منذ 2026-12-01 (export-live --check). قرار المالك 2026-12-07:
// الحي هو المعتمد، فلا يتغير ما يراه المشارك ولا ترحيل جديد (الإنتاج عليه أصلًا).
//   node scripts/questions/build-v4_3.mjs            يكتب supabase/content/questions/v4.3/items.json
//   node scripts/questions/build-v4_3.mjs --check    يفشل إن لم يطابق الملف المودع ناتج البناء
// المصدر الواحد للتغيير هو الترحيل المطبّق نفسه: تُقرأ منه أزواج الخيارات وشرط النص، فلا تُنسخ هنا.
// v4.2 يبقى كما هو، لأن build-v5.mjs ينسخ محتواه إلى ترحيل v5 المطبّق.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
export const MIGRATION = '20261130800000_leaders_length_cue_rewrite';
const V42 = join(ROOT, 'supabase/content/questions/v4.2/items.json');
const OUT = join(ROOT, 'supabase/content/questions/v4.3/items.json');
const unq = (s) => s.replace(/''/g, "'");

// تحديث leaders.questions في الترحيل: شرط النص وأزواج الخيار القديم والجديد
export function questionEdits(sql = readFileSync(join(ROOT, `supabase/migrations/${MIGRATION}.sql`), 'utf8')) {
  const stmt = sql.split('\n').map((l, i, a) => (l.startsWith('update leaders.questions t set options') ? `${l}\n${a[i + 1] || ''}` : null)).filter(Boolean);
  if (stmt.length !== 1) throw new Error(`${MIGRATION}: أمر تحديث خيارات واحد متوقع، وُجد ${stmt.length}`);
  const text = stmt[0].match(/where t\.text_ar = '((?:[^']|'')*)'/)?.[1];
  const pairs = [...stmt[0].matchAll(/o->>'label' = '((?:[^']|'')*)' then jsonb_set\(o, '\{label\}', to_jsonb\('((?:[^']|'')*)'::text\)\)/g)].map((m) => [unq(m[1]), unq(m[2])]);
  if (!text || !pairs.length) throw new Error(`${MIGRATION}: تعذرت قراءة شرط النص أو أزواج الخيارات`);
  return { text_ar: unq(text), labels: new Map(pairs) };
}

// ما يفعله الترحيل في القاعدة: كل فقرة نصها النص المشروط وخياراتها مصفوفة، يُبدَّل الخيار المطابق حرفيًا وحده
export function applyEdits(items, { text_ar, labels } = questionEdits()) {
  return items.map((q) => (q.text_ar === text_ar && Array.isArray(q.options)
    ? { ...q, options: q.options.map((o) => (labels.has(o.label) ? { ...o, label: labels.get(o.label) } : o)) }
    : q));
}

export const build = () => `${JSON.stringify(applyEdits(JSON.parse(readFileSync(V42, 'utf8'))), null, 2)}\n`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = build();
  if (process.argv.includes('--check')) {
    let cur = '';
    try { cur = readFileSync(OUT, 'utf8'); } catch { /* غائب */ }
    if (cur !== out) { console.error('v4.3/items.json لا يطابق ناتج build-v4_3.mjs: شغّله وأودع الناتج'); process.exit(1); }
    console.log('v4.3 مطابق لناتج البناء');
  } else {
    mkdirSync(dirname(OUT), { recursive: true });
    writeFileSync(OUT, out);
    console.log(`v4.3: ${JSON.parse(out).length} صفًا → ${OUT}`);
  }
}
