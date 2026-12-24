// حراس القياس v6 (تصور إثبات المستوى، المرحلة أ1): صياغة لا يُعرف جوابها من الخيارات وحدها، على أداة جديدة لا تمس من بدأ على
// v5، وبترحيل مؤجل حتى توقيع اللجنة. ومعه جملة «أجب وحدك» أول المقدمة. الترحيلان يُختبران في PGlite.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';
import { applyEdits, build, EDITS, MIGRATION, V52 } from '../../scripts/questions/build-v6.mjs';
import { SELF_BLAME, uniqueChoices, wordCounter, words } from '../../scripts/questions/cues.mjs';
import { check, committed, itemIssues, MAX_CUE } from '../../scripts/questions/verify-v6.mjs';
import { gateOf } from '../../scripts/ops/pending-migrations.mjs';

const root = join(__dirname, '../..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const V6 = JSON.parse(read('supabase/content/questions/v6/items.json'));

describe('عدّاد الكلمات', () => {
  const item = (code, key, others) => ({ code, tier: 'skill', kind: 'choice', options: [...others.map((label) => ({ label, score: 0 })), { label: key, score: 4 }] });
  it('يلتقط لغة تخص المفتاح، ولا يتعلم من الفقرة نفسها ولا من شقيقتها', () => {
    const leak = ['ا', 'ب', 'ج', 'د'].map((x, i) => item(`M-S${i + 1}`, `تحقق ثم قرار ${x}${x}`, [`تقرير شهري ${x}`, `محضر رسمي ${x}`, `بريد عاجل ${x}`]));
    expect(wordCounter(leak).all).toBe(100);
    // فقرة وشقيقتها وحدهما: لا بنك يتعلم منه
    expect(wordCounter([leak[0], { ...leak[1], code: 'M-S1B' }]).hits).toEqual([]);
  });
  it('الكلمة بلا تشكيل ولا أداة تعريف ولا عطف', () => {
    expect([...words('والقرارُ')]).toEqual([...words('قرار')]);
  });
});

describe('الفقرات', () => {
  it('كل القواعد ناجحة، والمودع مولَّد من مصدره', () => {
    expect(check().fails).toEqual([]);
    expect(committed()).toEqual([]);
  });
  it('العدّاد دون حده في الجانبين، وأقل مما كان', () => {
    const was = wordCounter(V52), now = check().cue;
    for (const t of ['knowledge', 'skill']) { expect(now[t], t).toBeLessThanOrEqual(MAX_CUE); expect(now[t], t).toBeLessThan(was[t]); }
  });
  it('الأداتان بعدد فقرات نظيرتيهما ودرجاتها ومواضع مفاتيحها، بمعرّفات جديدة، ولا يتغير غير نص الاختيار', () => {
    expect(V6).toHaveLength(V52.length);
    expect(new Set([...V6, ...V52].map((q) => q.id)).size).toBe(2 * V52.length);
    V52.forEach((a, i) => {
      const b = V6[i];
      expect({ ...b, id: 0, instrument: 0, text_ar: 0, options: 0 }).toEqual({ ...a, id: 0, instrument: 0, text_ar: 0, options: 0 });
      expect(b.options.map((o) => o.score)).toEqual(a.options.map((o) => o.score));
      if (!EDITS[a.code]) expect([b.text_ar, b.options]).toEqual([a.text_ar, a.options]);
    });
    // الفقرة نفسها في المبدئي والبعدي بنص واحد، وإلا لم يُقارنا
    const pre = new Map(V6.filter((q) => q.instrument === 'baseline-v6' && q.kind === 'choice').map((q) => [q.code, q]));
    for (const q of V6.filter((x) => x.instrument === 'post-v4' && pre.has(x.code))) expect([q.text_ar, q.options]).toEqual([pre.get(q.code).text_ar, pre.get(q.code).options]);
  });
  it('كل تعديل بسببه للجنة، والحارس يرفض ما يخالف القواعد', () => {
    for (const [code, e] of Object.entries(EDITS)) expect(String(e.why).length, code).toBeGreaterThanOrEqual(10);
    expect(() => applyEdits(V52, { 'M-K2': { A: 'نص' } })).toThrow(/سبب التعديل/);
    expect(() => applyEdits(V52, { 'X-1': { A: 'نص', why: 'سبب مكتوب للجنة' } })).toThrow(/غير موجود/);
    const q = uniqueChoices(V52)[0];
    const bad = { ...q, options: q.options.map((o) => ({ ...o, label: `${o.label} دائمًا فورًا — نعم` })) };
    expect(itemIssues(q, bad, {}).join(' ')).toMatch(/قرينة مطلقة[\s\S]*مشتتات بكلمة تدينها[\s\S]*شرطة/);
    expect(SELF_BLAME.test('معالجتها فورًا')).toBe(true);
  });
});

describe('الترحيلات', () => {
  const SQL = read(`supabase/migrations/${MIGRATION}.sql`);
  const INTRO = '20261224110000_leaders_answer_alone_intro';
  const lit = (v) => (v == null ? 'null' : `'${String(v).replace(/'/g, "''")}'`);
  let db;
  const rows = async (q) => (await db.query(q)).rows;
  const intros = async () => Object.fromEntries((await rows('select key, intro_ar from leaders.instruments')).map((r) => [r.key, r.intro_ar]));
  beforeAll(async () => {
    db = new PGlite();
    await db.exec(`create schema leaders; create role anon; create role authenticated; create table leaders.schema_migrations (name text primary key);
      create table leaders.instruments (id uuid primary key default gen_random_uuid(), key text unique, title_ar text, kind text, active boolean, version int, intro_ar text, est_minutes int, pairs_with text);
      create table leaders.questions (id uuid primary key, instrument_id uuid, dimension text, code text, tier text, text_ar text, help_ar text, kind text, options jsonb, weight numeric, sort int, competency_ar text, chapter_key text,
        form text, text_rater_ar text, anchor_code text, retro boolean, min_level text, observable_by text[], core boolean not null default false, active boolean not null default true, unique (instrument_id, code));`);
    await db.exec(SQL);   // قاعدة بلا أداتي v5 (لقطة المخطط): بلا أثر
    expect(await rows('select 1 from leaders.instruments')).toEqual([]);
    await db.exec(`insert into leaders.instruments (key, title_ar, kind, active, version, intro_ar, est_minutes, pairs_with) values
      ('baseline-v4', 'ق', 'baseline', false, 4, 'مقدمة قديمة.', 30, null), ('baseline-v5', 'القياس', 'baseline', true, 5, 'مقدمة المبدئي.', 35, null),
      ('post-v2', 'ب', 'post', true, 2, null, 30, null), ('post-v3', 'البعدي', 'post', true, 3, 'مقدمة البعدي.', 40, 'baseline-v5');
      insert into leaders.questions (id, instrument_id, code, observable_by, core, active) select v.id::uuid, i.id, v.code, v.o::text[], v.core, v.active from (values
      ${V52.map((q) => `(${[q.id, q.instrument, q.code].map(lit).join(', ')}, ${q.code === 'M-B1' ? "'{self,manager}'" : 'null'}, ${q.code === 'M-K2'}, ${q.code !== 'L-K2'})`).join(',')}) as v(id, instrument, code, o, core, active) join leaders.instruments i on i.key = v.instrument;`);
  });

  it('المقدمة: «أجب وحدك» أولها وما بعدها كما كان، والإعادة بلا أثر، والإرجاع يعيد النص', async () => {
    const sql = read(`supabase/migrations/${INTRO}.sql`);
    expect(gateOf(sql).gate).toBe('tolerant');
    const was = await intros();
    await db.exec(sql); await db.exec(sql);
    const now = await intros();
    expect(now['baseline-v5']).toBe('أجب وحدك، بلا بحث ولا أداة ذكاء اصطناعي ولا مساعدة أحد، فالنتيجة تحدد من أين تبدأ. مقدمة المبدئي.');
    expect(now['post-v3']).toBe('أجب وحدك، بلا بحث ولا أداة ذكاء اصطناعي ولا مساعدة أحد. مقدمة البعدي.');
    expect(now['post-v2']).toBeNull();
    await db.exec(sql.match(/^-- restore: (.*)$/m)[1]);
    expect(await intros()).toEqual(was);
    await db.exec(sql);
  });

  it('v6 مؤجل حتى توقيع اللجنة، ويُدرج ويفعّل كاملًا بضبط فقرات v5، ولا يمس الأداتين الحيتين', async () => {
    expect(gateOf(SQL).gate).toBe('deferred');
    expect(build().sql).toBe(SQL);
    const old = await rows("select q.* from leaders.questions q join leaders.instruments i on i.id = q.instrument_id where i.key in ('baseline-v5', 'post-v3') order by q.id");
    await db.exec(SQL); await db.exec(SQL);
    expect(await rows("select q.* from leaders.questions q join leaders.instruments i on i.id = q.instrument_id where i.key in ('baseline-v5', 'post-v3') order by q.id")).toEqual(old);
    expect(await rows('select key, active, version, pairs_with, est_minutes from leaders.instruments order by key')).toEqual([
      { key: 'baseline-v4', active: false, version: 4, pairs_with: null, est_minutes: 30 }, { key: 'baseline-v5', active: false, version: 5, pairs_with: null, est_minutes: 35 },
      { key: 'baseline-v6', active: true, version: 6, pairs_with: null, est_minutes: 35 }, { key: 'post-v2', active: true, version: 2, pairs_with: null, est_minutes: 30 },
      { key: 'post-v3', active: true, version: 3, pairs_with: 'baseline-v5', est_minutes: 40 }, { key: 'post-v4', active: true, version: 4, pairs_with: 'baseline-v6', est_minutes: 40 }]);
    expect((await intros())['baseline-v6']).toMatch(/^أجب وحدك/);
    const got = await rows("select q.id, q.code, i.key, q.text_ar, q.options, q.observable_by, q.core, q.active from leaders.questions q join leaders.instruments i on i.id = q.instrument_id where i.key in ('baseline-v6', 'post-v4')");
    expect(got).toHaveLength(V6.length);
    const by = new Map(V6.map((q) => [q.id, q]));
    for (const r of got) {
      expect([r.key, r.code, r.text_ar, r.options]).toEqual([by.get(r.id).instrument, by.get(r.id).code, by.get(r.id).text_ar, by.get(r.id).options]);
      expect([r.observable_by, r.core, r.active]).toEqual([r.code === 'M-B1' ? ['self', 'manager'] : null, r.code === 'M-K2', r.code !== 'L-K2']);
    }
    // جدول النسخة أُخذ قبل التطبيق على قاعدة فارغة في هذا الاختبار، فيُملأ بما كان
    await db.exec("insert into leaders.backup_20261224_instruments_active select id, key, key <> 'baseline-v4' from leaders.instruments where version < 6 and key <> 'post-v4'");
    await db.exec(SQL.match(/^-- restore: (.*)$/m)[1]);
    expect((await rows('select key from leaders.instruments where active order by key')).map((r) => r.key)).toEqual(['baseline-v5', 'post-v2', 'post-v3']);
  });
});
