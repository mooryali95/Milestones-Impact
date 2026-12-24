// يبني زوج القياس v6: baseline-v6 وpost-v4 (المرحلة أ1 من تصور إثبات المستوى، 2026-12-24)
//   node scripts/questions/build-v6.mjs
// كل أداة = نظيرتها الحية في v5.2 بمعرّفات جديدة، مع تعديلات الصياغة في scripts/questions/v6/{milestone,impact,leadership}.mjs.
// أداة جديدة لا تعديل على الحية: من بدأ على v5 يكمل عليها بنصها، وتبقى مقارنة قبليه ببعديه صحيحة.
// الدرجات ومواضع المفاتيح لا تتغير. الترحيل واحد يُدرج ويفعّل، ومؤجل حتى توقيع اللجنة (D03): ما تعدّله اللجنة يُكتب في v6/ ويُعاد
// التوليد، فلا تدخل القاعدة صياغة لم تُوقَّع. الناتج: supabase/content/questions/v6/items.json والترحيل أدناه
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stableId } from './stable-id.mjs';
import impact from './v6/impact.mjs';
import leadership from './v6/leadership.mjs';
import milestone from './v6/milestone.mjs';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
export const V52 = JSON.parse(readFileSync(join(ROOT, 'supabase/content/questions/v5.2/items.json'), 'utf8'));
export const RENAME = { 'baseline-v5': 'baseline-v6', 'post-v3': 'post-v4' };
export const EDITS = { ...milestone, ...impact, ...leadership };
export const MIGRATION = '20261224120000_leaders_instruments_v6';
const POS = 'ABCD';
const FIELDS = new Set([...POS, 'text_ar', 'why']);
const fail = (m) => { throw new Error(m); };

/** v5.2 بعد التعديلات، بأسماء أداتي v5 (للمقاييس في lengths.mjs) */
export function applyEdits(rows = V52, edits = EDITS) {
  const seen = new Set();
  const out = rows.map((q) => {
    const e = edits[q.code];
    if (!e) return q;
    for (const k of Object.keys(e)) if (!FIELDS.has(k)) fail(`${q.code}: حقل ${k}`);
    if (q.kind !== 'choice') fail(`${q.code}: التعديل لفقرات الاختيار وحدها`);
    if (String(e.why || '').trim().length < 10) fail(`${q.code}: سبب التعديل (why) لازم لمراجعة اللجنة`);
    seen.add(q.code);
    return { ...q, text_ar: e.text_ar ?? q.text_ar, options: q.options.map((o, i) => (e[POS[i]] == null ? o : { ...o, label: e[POS[i]] })) };
  });
  for (const c of Object.keys(edits)) if (!seen.has(c)) fail(`${c}: رمز غير موجود في v5.2`);
  return out;
}

export const renamed = (rows) => rows.map((q) => ({ ...q, instrument: RENAME[q.instrument], id: stableId(RENAME[q.instrument], q.code) }));

const lit = (v) => (v == null ? 'null' : `'${String(v).replace(/'/g, "''")}'`);
export function instrumentsSql(rows, changed) {
  const L = [
    '-- ════════════════════════════════════════════════════════════════',
    '-- القياس v6: baseline-v6 وpost-v4، إدراجًا وتفعيلًا (تصور إثبات المستوى، المرحلة أ1، اعتماد المالك 2026-12-24)',
    '-- ════════════════════════════════════════════════════════════════',
    '-- deploy-gate: deferred بقرار D03: يُطبَّق بعد توقيع لجنة المحتوى ولجنة القياس، ولا تعتمد عليه الدوال',
    '-- مولَّد بـ scripts/questions/build-v6.mjs من supabase/content/questions/v5.2 وscripts/questions/v6',
    `-- ${changed} رمزًا تغيرت صياغته، والدرجات ومواضع المفاتيح ثابتة. لا يمس الأداتين الحيتين ولا قياسًا ولا إجابة.`,
    '-- من بدأ على v5 أو سلّم يبقى على أداته (baselineInstrumentFor في participant.ts)، والأدوات البعدية السابقة تبقى مفعّلة لمن بدأ على ما يقابلها.',
    '-- قاعدة بلا أداتي v5 (لقطة المخطط المحلية): بلا أثر. آمن لإعادة التشغيل.',
    "-- restore: update leaders.instruments set active = false where key in ('baseline-v6', 'post-v4'); update leaders.instruments t set active = b.active from leaders.backup_20261224_instruments_active b where t.id = b.id",
    '',
    '-- 0) ما كان مفعّلًا قبل التطبيق',
    'create table if not exists leaders.backup_20261224_instruments_active as select id, key, active from leaders.instruments;',
    'alter table leaders.backup_20261224_instruments_active enable row level security;',
    'revoke all on leaders.backup_20261224_instruments_active from public;',
    'do $$ declare r text; begin',
    "  foreach r in array array['anon','authenticated'] loop",
    "    if exists (select 1 from pg_roles where rolname = r) then execute format('revoke all on leaders.backup_20261224_instruments_active from %I', r); end if;",
    '  end loop;',
    'end $$;',
    '',
    '-- 1) الأداتان: العنوان والمقدمة والزمن من النظيرة الحية كما هي وقت التطبيق',
  ];
  for (const [from, to, version, pair] of [['baseline-v5', 'baseline-v6', 6, null], ['post-v3', 'post-v4', 4, 'baseline-v6']]) {
    L.push('insert into leaders.instruments (key, title_ar, kind, active, version, intro_ar, est_minutes, pairs_with)');
    L.push(`select ${lit(to)}, title_ar, kind, false, ${version}, intro_ar, est_minutes, ${lit(pair)} from leaders.instruments where key = ${lit(from)}`);
    L.push('on conflict (key) do nothing;');
  }
  L.push('', '-- 2) الفقرات. وما ضُبط على فقرات v5 في القاعدة لا في الملف يُنسخ من النظيرة (o): من يقدر على ملاحظتها في تقييم 360، ونواة الصيغة القصيرة، وما أوقفته الإدارة');
  for (const [from, inst] of Object.entries(RENAME)) {
    const of = rows.filter((q) => q.instrument === inst);
    L.push(`-- ${inst}: ${of.length} فقرة`);
    L.push('insert into leaders.questions (id, instrument_id, dimension, code, tier, text_ar, help_ar, kind, options, weight, sort,');
    L.push('  competency_ar, chapter_key, form, text_rater_ar, anchor_code, retro, min_level, observable_by, core, active)');
    L.push('select v.id::uuid, i.id, v.dimension, v.code, v.tier, v.text_ar, v.help_ar, v.kind, v.options::jsonb, v.weight::numeric, v.sort,');
    L.push('  v.competency_ar, v.chapter_key, v.form, v.text_rater_ar, v.anchor_code, v.retro, v.min_level, o.observable_by, coalesce(o.core, false), coalesce(o.active, true)');
    L.push('from leaders.instruments i', 'cross join (values');
    L.push(of.map((q) => `  (${[q.id, q.dimension, q.code, q.tier, q.text_ar, q.help_ar, q.kind].map(lit).join(', ')}, ${lit(JSON.stringify(q.options))}, ${lit(q.weight)}, ${q.sort}, ${[q.competency_ar, q.chapter_key, q.form, q.text_rater_ar, q.anchor_code].map(lit).join(', ')}, ${q.retro}, ${lit(q.min_level)})`).join(',\n'));
    L.push(') as v(id, dimension, code, tier, text_ar, help_ar, kind, options, weight, sort, competency_ar, chapter_key, form, text_rater_ar, anchor_code, retro, min_level)');
    L.push(`left join (select q.code, q.observable_by, q.core, q.active from leaders.questions q join leaders.instruments x on x.id = q.instrument_id where x.key = ${lit(from)}) o on o.code = v.code`);
    L.push(`where i.key = ${lit(inst)}`, 'on conflict (instrument_id, code) do nothing;', '');
  }
  const n = (inst) => rows.filter((q) => q.instrument === inst).length;
  L.push('-- 3) التفعيل، بعد التحقق أن فقرات الأداتين كاملة', 'do $$ begin', "  if exists (select 1 from leaders.instruments where key = 'baseline-v5') and (");
  L.push(`    (select count(*) from leaders.questions q join leaders.instruments i on i.id = q.instrument_id where i.key = 'baseline-v6') <> ${n('baseline-v6')}`);
  L.push(`    or (select count(*) from leaders.questions q join leaders.instruments i on i.id = q.instrument_id where i.key = 'post-v4') <> ${n('post-v4')}) then`);
  L.push("    raise exception 'v6: فقرات الأداتين ناقصة، فلا تفعيل';", '  end if;', 'end $$;');
  L.push("update leaders.instruments set active = (key = 'baseline-v6') where kind = 'baseline' and exists (select 1 from leaders.instruments x where x.key = 'baseline-v6');");
  L.push("update leaders.instruments set active = true where key = 'post-v4';", '');
  L.push(`insert into leaders.schema_migrations (name) values (${lit(MIGRATION)}) on conflict do nothing;`);
  return L.join('\n') + '\n';
}

export function build() {
  const rows = renamed(applyEdits());
  return { rows, json: JSON.stringify(rows, null, 2) + '\n', sql: instrumentsSql(rows, Object.keys(EDITS).length) };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const b = build();
  mkdirSync(join(ROOT, 'supabase/content/questions/v6'), { recursive: true });
  writeFileSync(join(ROOT, 'supabase/content/questions/v6/items.json'), b.json);
  writeFileSync(join(ROOT, `supabase/migrations/${MIGRATION}.sql`), b.sql);
  console.log(`v6: ${b.rows.length} صفًا، ${Object.keys(EDITS).length} رمزًا معدّلًا`);
}
