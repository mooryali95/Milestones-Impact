// تحقق أداتي v6 — يفشل (رمز خروج 1) عند أي خرق
//   node scripts/questions/verify-v6.mjs                     كل الفحوص
//   node scripts/questions/verify-v6.mjs --only=milestone    فحوص فقرات إطار واحد (أثناء الصياغة)
//   node scripts/questions/verify-v6.mjs --sheet             ورقة المراجعة للجنة: قبل وبعد وسبب كل تعديل
// القواعد: الدرجات ومواضع المفاتيح كما في v5.2 · المفتاح في حدود ±10% من وسيط أطوال خيارات فقرته، ورتبة طوله كما كانت،
// فتبقى ضوابط الطول D03 كلها · خيارات أربعة مختلفة بلا قرائن مطلقة · مشتت واحد على الأكثر بكلمة تدينه · عدّاد الكلمات
// (cues.mjs) لا يتجاوز حده في كل جانب · المودع مولَّد من مصدره.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { applyEdits, build, EDITS, MIGRATION, ROOT, V52 } from './build-v6.mjs';
import { SELF_BLAME, uniqueChoices, wordCounter } from './cues.mjs';
import { CHI2_CRIT_DF3, cells, gains, isChoice, KEY_MEDIAN_BAND, keyBand, keyIndex, keyRank, len, MAX_GAIN, MAX_RANK_SHARE, OVER_CHANCE, responders } from './lengths.mjs';

export const MAX_CUE = 40;   // حصة عدّاد الكلمات من مفاتيح كل جانب. التخمين 25%، وكانت 52% و62% في v5.2
const ABSOLUTE = /(دائمًا|أبدًا|مطلقًا|إطلاقًا|حصرًا|فقط|تمامًا|بالكامل|لا شيء مما|كل ما سبق)/;
const DASH = /[—–]| - /;

export function itemIssues(before, after, edit) {
  const out = [];
  const fail = (m) => out.push(`${after.code}: ${m}`);
  if (JSON.stringify(before.options.map((o) => o.score)) !== JSON.stringify(after.options.map((o) => o.score))) fail('الدرجات أو موضع المفتاح تغيّرت');
  if (new Set(after.options.map((o) => o.label.trim())).size !== 4) fail('خياران متطابقان');
  if (keyRank(after) !== keyRank(before)) fail(`رتبة طول المفتاح ${keyRank(after)} وكانت ${keyRank(before)} (أطوال ${after.options.map((o) => len(o.label)).join('/')}، والمفتاح ${'ABCD'[keyIndex(after)]})`);
  const b = keyBand(after);
  if (Math.abs(b) > KEY_MEDIAN_BAND * 100) fail(`المفتاح ${b > 0 ? '+' : ''}${b}% عن وسيط الأطوال (الحد 10%)`);
  after.options.forEach((o, i) => { if (ABSOLUTE.test(o.label) && !ABSOLUTE.test(before.options[i].label)) fail(`${'ABCD'[i]}: قرينة مطلقة`); });
  const blamed = after.options.filter((o, i) => i !== keyIndex(after) && SELF_BLAME.test(o.label)).length;
  if (blamed > 1) fail(`${blamed} مشتتات بكلمة تدينها`);
  for (const t of [after.text_ar, ...after.options.map((o) => o.label)]) if (DASH.test(t)) fail('شرطة في النص');
  for (const k of 'ABCD') if (edit?.[k] != null && edit[k] === before.options['ABCD'.indexOf(k)].label) fail(`${k}: النص لم يتغير`);
  if (edit?.text_ar != null && edit.text_ar === before.text_ar) fail('الجذع لم يتغير');
  return out;
}

export function check(edits = EDITS, { only = null } = {}) {
  const rows = applyEdits(V52, edits);
  const fails = [];
  rows.forEach((q, i) => { if (isChoice(q) && edits[q.code] && (!only || q.dimension === only)) fails.push(...itemIssues(V52[i], q, edits[q.code])); });
  if (only) return { fails: [...new Set(fails)], cue: wordCounter(rows), rows };
  for (const c of cells(rows)) {
    if (c.max_share > MAX_RANK_SHARE) fails.push(`${c.cell}: حصة رتبة ${Math.round(c.max_share * 100)}% فوق 35%`);
    if (c.chi2 >= CHI2_CRIT_DF3) fails.push(`${c.cell}: مربع كاي ${c.chi2}`);
  }
  for (const r of responders(rows)) {
    for (const [d, l] of Object.entries(r.levels)) if (l !== 'beginner') fails.push(`${r.instrument}/${r.form}/${r.strategy}: سُكّن ${l} في ${d}`);
    for (const c of r.cells) if (c.pct != null && c.pct > c.chance + OVER_CHANCE) fails.push(`${r.instrument}/${r.form}/${r.strategy}/${c.dim}/${c.tier}: ${c.pct}% والتخمين ${c.chance}%`);
  }
  for (const g of gains(rows)) if (g.gain > MAX_GAIN) fails.push(`المجيب ${g.strategy} (القبلي ${g.pre_form})/${g.dim}: مكسب ${g.gain}`);
  const cue = wordCounter(rows);
  for (const t of ['knowledge', 'skill']) if (cue[t] > MAX_CUE) fails.push(`عدّاد الكلمات يعرف ${cue[t]}% من مفاتيح ${t} من الخيارات وحدها (الحد ${MAX_CUE}%)`);
  for (const q of uniqueChoices(rows)) if (q.options.filter((o, i) => i !== keyIndex(q) && SELF_BLAME.test(o.label)).length > 1) fails.push(`${q.code}: أكثر من مشتت بكلمة تدينه`);
  return { fails: [...new Set(fails)], cue, rows };
}

export function committed() {
  const b = build();
  const at = (p) => (existsSync(join(ROOT, p)) ? readFileSync(join(ROOT, p), 'utf8') : null);
  return [['supabase/content/questions/v6/items.json', b.json], [`supabase/migrations/${MIGRATION}.sql`, b.sql]]
    .filter(([p, want]) => at(p) !== want).map(([p]) => `${p} لا يطابق مصدره: شغّل node scripts/questions/build-v6.mjs`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7) || null;
  const { fails, cue, rows } = check(EDITS, { only });
  if (process.argv.includes('--sheet')) {
    const names = { milestone: 'المعالم', impact: 'الأثر', leadership: 'القيادة' };
    const post = new Set(V52.filter((q) => q.instrument === 'baseline-v5').map((q) => q.code));
    for (const d of Object.keys(names)) {
      console.log(`\n## ${names[d]}`);
      for (const q of uniqueChoices(rows).filter((x) => x.dimension === d && EDITS[x.code])) {
        const was = V52.find((x) => x.code === q.code);
        console.log(`\n### ${q.code} · ${q.competency_ar} · ${post.has(q.code) ? 'المبدئي والبعدي' : 'البعدي وحده'}\n\n**السبب:** ${EDITS[q.code].why}\n`);
        if (was.text_ar !== q.text_ar) console.log(`* **السؤال كان:** ${was.text_ar}\n* **وصار:** ${q.text_ar}`); else console.log(`* **السؤال:** ${q.text_ar}`);
        q.options.forEach((o, i) => console.log(`* **${'أبجد'[i]}** (${o.score}) ${o.label}${o.label === was.options[i].label ? '' : ` [كان: ${was.options[i].label}]`}`));
      }
    }
  } else {
    const all = only ? fails : [...fails, ...committed()];
    console.log(`v6: ${Object.keys(EDITS).length} رمزًا معدّلًا، وعدّاد الكلمات: المعرفة ${cue.knowledge}%، المواقف ${cue.skill}%`);
    if (all.length) { console.error(`${all.length} خرقًا\n${all.join('\n')}`); process.exit(1); }
    console.log('v6: كل الفحوص ناجحة');
  }
}
