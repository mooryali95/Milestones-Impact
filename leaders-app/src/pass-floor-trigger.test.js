// P-04 المرحلة 4 (م8): محفز floor للرأي الثاني. الرسوب بحد المعيار وحده يُعلَّم للإدارة حيث القاعدة نافذة، والقاعدة مطفأة بلا تاريخ تفعيل.
// اختبارات سلوك: كل منها يسقط إن حُوّر الحكم (العلم، التقريب، المصدر الواحد، تحمل القيد القديم)
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it, vi } from 'vitest';
import { floorOnlyFail, passOutcome, PASS_FLOOR_FROM, reviewRights } from '../../supabase/functions/leaders-api/pass.js';
import { capstoneSettingsFor } from '../../supabase/functions/leaders-api/pass-settings.js';
import { SECOND_TRIGGERS, secondTriggers, TRIGGER_AR } from '../../supabase/functions/leaders-api/capstone-second.js';
import { acceptSecond, insertSecondRequest, regradePatch, regradeSecond, sponsorAcceptStep } from '../../supabase/functions/leaders-api/capstone-second-floor.js';
import { MIGRATION_GATES, MIGRATIONS } from '../../supabase/functions/leaders-api/migrations.js';

const root = join(__dirname, '../..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const NAME = '20261207130000_leaders_capstone_second_opinion_floor_trigger';
const SQL = read(`supabase/migrations/${NAME}.sql`);
const CRIT = ['a', 'b', 'c', 'd'].map((k, i) => ({ key: k, title: `معيار ${i + 1}` }));
const HIT = { a: 4, b: 4, c: 1, d: 4 };
const CLEAR = { a: 4, b: 4, c: 2, d: 4 };
const cfg = (over = {}) => ({ doc_threshold: 60, second_opinion: false, pass_floor: true, floor_rubric: CRIT, ...over });
const AT = '2026-12-07T10:00:00.000Z';

describe('floorOnlyFail: الحكم من docPasses وminLevelOf وحدهما', () => {
  it('العلم نافذ، والدرجة تبلغ العتبة، ومعيار بالمستوى الأول: رسوب بالحد وحده', () => {
    expect(floorOnlyFail({ score: 81, threshold: 60, floor: true, scores: HIT, criteria: CRIT })).toBe(true);
  });
  it('العلم مطفأ: لا محفز', () => {
    expect(floorOnlyFail({ score: 81, threshold: 60, floor: false, scores: HIT, criteria: CRIT })).toBe(false);
  });
  it('بلا معيار بالمستوى الأول، أو دون العتبة (رسوب بالدرجة لا بالحد): لا محفز', () => {
    expect(floorOnlyFail({ score: 81, threshold: 60, floor: true, scores: CLEAR, criteria: CRIT })).toBe(false);
    expect(floorOnlyFail({ score: 58, threshold: 60, floor: true, scores: HIT, criteria: CRIT })).toBe(false);
  });
  it('التقريب (T-34): 59.5 إلى 59.9 تبلغ عتبة 60، و59.4 دونها', () => {
    for (const s of [59.5, 59.6, 59.9]) expect(floorOnlyFail({ score: s, threshold: 60, floor: true, scores: HIT, criteria: CRIT })).toBe(true);
    expect(floorOnlyFail({ score: 59.4, threshold: 60, floor: true, scores: HIT, criteria: CRIT })).toBe(false);
  });
  it('يطابق passOutcome (floor_hit) ودون العتبة في reviewRights لكل درجة بين 55 و65 بخطوة عُشر', () => {
    for (let i = 550; i <= 650; i++) {
      const score = i / 10;
      const o = passOutcome({ formula: 2, days: 60, training: { completed: true }, document: { enabled: true, status: 'accepted', score, threshold: 60, floor: true, min_level: 1 } });
      expect(floorOnlyFail({ score, threshold: 60, floor: true, scores: HIT, criteria: CRIT })).toBe(o.document.floor_hit);
      const r = reviewRights({ status: 'accepted', score, scores: HIT, reviewed_at: '2026-12-07' }, {}, cfg(), '2026-12-08', 2, false);
      if (o.document.floor_hit) expect(r.below).toBe(true);
    }
  });
  it('عتبة غائبة: الافتراض نفسه في passOutcome (60)', () => {
    expect(floorOnlyFail({ score: 60, threshold: null, floor: true, scores: HIT, criteria: CRIT })).toBe(true);
    expect(floorOnlyFail({ score: 59, threshold: undefined, floor: true, scores: HIT, criteria: CRIT })).toBe(false);
  });
});

describe('acceptSecond: علامة القبول', () => {
  it('رسوب بالحد وحده والعلم نافذ: floor يُكتب ولو أُطفئ مفتاح الرأي الثاني', () => {
    const x = acceptSecond({ cfg: cfg(), score: 81, scores: HIT, at: AT });
    expect(x.floor).toBe(true);
    expect(x.triggers).toEqual(['floor']);
    expect(x.mark).toEqual({ status: 'pending', triggers: ['floor'], at: AT });
  });
  it('العلم مطفأ: لا علامة ولا محفز', () => {
    const x = acceptSecond({ cfg: cfg({ pass_floor: false }), score: 81, scores: HIT, at: AT });
    expect(x.triggers).toEqual([]);
    expect(x.mark).toBe(null);
  });
  it('مسار تأييد الراعي غير مستثنى من floor، ويبقى مستثنى من محفزات المفتاح', () => {
    const x = acceptSecond({ cfg: cfg({ second_opinion: true }), endorse: true, aiReview: { second_opinion: true }, score: 61, scores: HIT, at: AT });
    expect(x.secondOn).toBe(false);
    expect(x.triggers).toEqual(['floor']);
    expect(x.mark.status).toBe('pending');
  });
  it('المفتاح مفعّل: floor مع غيره بالترتيب الثابت', () => {
    const x = acceptSecond({ cfg: cfg({ second_opinion: true }), aiReview: { second_opinion: true }, score: 61, scores: HIT, at: AT });
    expect(x.triggers).toEqual(['ai_gap', 'borderline', 'floor']);
  });
  it('بلا محفز: علامة معلقة قديمة تُطوى، وغيرها يبقى كما هو', () => {
    const prev = { status: 'pending', triggers: ['floor'], at: '2026-12-01' };
    expect(acceptSecond({ cfg: cfg(), score: 81, scores: CLEAR, prev, at: AT }).mark.status).toBe('superseded');
    const decided = { status: 'decided', triggers: ['floor'] };
    expect(acceptSecond({ cfg: cfg({ pass_floor: false }), score: 81, scores: HIT, prev: decided, at: AT }).mark).toBe(decided);
  });
});

describe('regradeSecond: إعادة التقييم عند قبول تحديث جوهري', () => {
  it('الدرجة الجديدة راسبة بالحد وحده: علامة floor', () => {
    expect(regradeSecond({ cfg: cfg(), score: 70, scores: HIT, at: AT })).toEqual({ status: 'pending', triggers: ['floor'], at: AT });
  });
  it('العلم مطفأ أو لا معيار بالأول: لا علامة', () => {
    expect(regradeSecond({ cfg: cfg({ pass_floor: false }), score: 70, scores: HIT, at: AT })).toBe(null);
    expect(regradeSecond({ cfg: cfg(), score: 70, scores: CLEAR, at: AT })).toBe(null);
  });
});

describe('capstoneSettingsFor: الإعداد الساري يحمل حد المعيار (الشرط السابع قبل التفعيل)', () => {
  const cohort = { starts_on: '2027-03-01', delivery: { pass: { formula: 2 } } };
  it('بتاريخ تفعيل يلتقط الدفعة: pass_floor true والمعايير النافذة', () => {
    const c = capstoneSettingsFor(cohort, null, '2027-02-01');
    expect(c.pass_floor).toBe(true);
    expect(Array.isArray(c.floor_rubric) && c.floor_rubric.length > 0).toBe(true);
    // ويصل إلى المحفز من الإعداد نفسه
    const scores = Object.fromEntries(c.floor_rubric.map((r, i) => [r.key, i === 0 ? 1 : 4]));
    expect(acceptSecond({ cfg: c, score: 80, scores, at: AT }).triggers).toEqual(['floor']);
  });
  it('الشحن الحالي (PASS_FLOOR_FROM = null): مطفأ لكل دفعة، فلا محفز', () => {
    expect(PASS_FLOOR_FROM).toBe(null);
    const c = capstoneSettingsFor(cohort, null);
    expect(c.pass_floor).toBe(false);
    const scores = Object.fromEntries(c.floor_rubric.map((r, i) => [r.key, i === 0 ? 1 : 4]));
    expect(acceptSecond({ cfg: c, score: 80, scores, at: AT }).mark).toBe(null);
  });
  it('الإطفاء الصريح في الدفعة يغلب التاريخ', () => {
    expect(capstoneSettingsFor({ ...cohort, delivery: { pass: { formula: 2, floor: false } } }, null, '2027-02-01').pass_floor).toBe(false);
  });
});

describe('المحفزات والنص', () => {
  it('floor رابع بنصه، ويحسبه secondTriggers من floorOnly وحده', () => {
    expect(SECOND_TRIGGERS).toEqual(['ai_gap', 'borderline', 'appeal', 'floor']);
    expect(TRIGGER_AR.floor).toBeTruthy();
    expect(secondTriggers({ floorOnly: true })).toEqual(['floor']);
    expect(secondTriggers({ floorOnly: false })).toEqual([]);
  });
});

// جدول مصغر بقيد المحفزات القديم كما في ترحيل 20261204120100، ثم الترحيل الجديد عليه
async function oldTable() {
  const old = read('supabase/migrations/20261204120100_leaders_capstone_second_opinion.sql').match(/triggers\s+text\[\] not null (check \(.*\)),\n/)[1];
  const db = new PGlite();
  await db.exec(`create schema leaders; create table leaders.schema_migrations (name text primary key);
    create table leaders.capstone_second_opinions (id serial primary key, triggers text[] not null ${old});`);
  const insert = (row) => db.query('insert into leaders.capstone_second_opinions (triggers) values ($1) returning id, triggers', [row.triggers])
    .then((r) => ({ data: r.rows, error: null }), (e) => ({ data: null, error: { code: e.code, message: e.message } }));
  return { db, insert };
}

describe('تحمل القيد القديم (insertSecondRequest)', () => {
  it('قبل الترحيل: floor مع غيره يُعاد بلا floor بسطر في السجل، فيُدرج الطلب', async () => {
    const { insert } = await oldTable();
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const out = await insertSecondRequest(insert, { triggers: ['borderline', 'floor'] });
    expect(out.error).toBe(null);
    expect(out.dropped).toEqual(['floor']);
    expect(out.data[0].triggers).toEqual(['borderline']);
    expect(err).toHaveBeenCalled();
    err.mockRestore();
  }, 30000);
  it('قبل الترحيل: floor وحده لا يُدرج، ويُرد floor_pending', async () => {
    const { db, insert } = await oldTable();
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const out = await insertSecondRequest(insert, { triggers: ['floor'] });
    expect(out.error.code).toBe('floor_pending');
    expect((await db.query('select count(*)::int n from leaders.capstone_second_opinions')).rows[0].n).toBe(0);
    err.mockRestore();
  }, 30000);
  it('بعد الترحيل (مرتين): floor يُحفظ بإدراج واحد، والمجهول يُرفض، والصفوف القائمة باقية', async () => {
    const { db, insert } = await oldTable();
    await insert({ triggers: ['appeal'] });
    await db.exec(SQL);
    await db.exec(SQL);
    const spy = vi.fn(insert);
    const out = await insertSecondRequest(spy, { triggers: ['floor'] });
    expect(out.error).toBe(null);
    expect(out.dropped).toEqual([]);
    expect(out.data[0].triggers).toEqual(['floor']);
    expect(spy).toHaveBeenCalledTimes(1);
    expect((await insert({ triggers: ['robot'] })).error.code).toBe('23514');
    expect((await insert({ triggers: [] })).error.code).toBe('23514');
    expect((await db.query('select count(*)::int n from leaders.capstone_second_opinions')).rows[0].n).toBe(2);
    expect((await db.query('select name from leaders.schema_migrations')).rows).toEqual([{ name: NAME }]);
  }, 30000);
  it('أي خطأ آخر يُرد كما هو بلا إعادة', async () => {
    const insert = vi.fn(async () => ({ data: null, error: { code: '23505', message: 'dup' } }));
    const out = await insertSecondRequest(insert, { triggers: ['floor', 'appeal'] });
    expect(out.error.code).toBe('23505');
    expect(insert).toHaveBeenCalledTimes(1);
  });
});

describe('الترحيل', () => {
  it('متسامح ومسجل في القائمة، ولا يحذف بيانات', () => {
    expect(SQL.split('\n')[0]).toMatch(/^-- deploy-gate: tolerant /);
    expect(MIGRATIONS).toContain(NAME);
    expect(MIGRATION_GATES[NAME][0]).toBe('tolerant');
    const code = SQL.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n');
    expect(code).not.toMatch(/\b(drop table|delete from|truncate|update leaders\.)/i);
    expect(code.trim().split('\n').pop()).toBe(`insert into leaders.schema_migrations (name) values ('${NAME}') on conflict do nothing;`);
  });
});

describe('الربط بعلم نافذ (منطق خالص، لا مفتاح في الإنتاج)', () => {
  const PREV = { status: 'pending', triggers: ['floor'], at: '2026-12-01' };
  it('regradeSecond: درجة لا ترسب بالحد تطوي علامة معلقة، فلا تبقى بلا مخرج', () => {
    expect(regradeSecond({ cfg: cfg(), score: 80, scores: CLEAR, prev: PREV, at: AT }).status).toBe('superseded');
    expect(regradeSecond({ cfg: cfg(), score: 80, scores: HIT, prev: PREV, at: AT })).toEqual({ status: 'pending', triggers: ['floor'], at: AT });
  });
  it('regradePatch: الرسوب بالحد يكتب العلامة في doc_options ويفتحها، وبلا إعادة تقييم لا شيء', () => {
    const opts = { review: { appeal: null }, other: 1 };
    const x = regradePatch({ regrade: true, cfg: cfg(), graded: { score: 80, scores: HIT }, opts, at: AT });
    expect(x.opened).toBe(true);
    expect(x.patch).toEqual({ doc_options: { other: 1, review: { appeal: null, second: { status: 'pending', triggers: ['floor'], at: AT } } } });
    expect(regradePatch({ regrade: false, cfg: cfg(), graded: { score: 80, scores: HIT }, opts, at: AT }).patch).toEqual({});
    expect(regradePatch({ regrade: true, cfg: cfg({ pass_floor: false }), graded: { score: 80, scores: HIT }, opts, at: AT }).patch).toEqual({});
  });
  it('sponsorAcceptStep: floor يُبقي (hold) ويكتب العلامة وheld_at، والسابقة المعلقة تُطوى بلا إبقاء، وغير ذلك null', () => {
    const plan = acceptSecond({ cfg: cfg(), endorse: true, score: 80, scores: HIT, at: AT });
    const sp = sponsorAcceptStep(plan, {}, { x: 1 }, AT);
    expect(sp.hold).toBe(true);
    expect(sp.doc_options).toEqual({ x: 1, review: { second: { status: 'pending', triggers: ['floor'], at: AT }, held_at: AT } });
    const fold = sponsorAcceptStep(acceptSecond({ cfg: cfg(), endorse: true, score: 80, scores: CLEAR, prev: PREV, at: AT }), { second: PREV }, {}, AT);
    expect([fold.hold, fold.settle, fold.doc_options.review.second.status]).toEqual([false, true, 'superseded']);
    expect(sponsorAcceptStep(acceptSecond({ cfg: cfg(), endorse: true, score: 80, scores: CLEAR, at: AT }), {}, {}, AT)).toBe(null);
  });
  it('acceptSecond يعيد min_level من الدرجات نفسها', () => {
    expect(acceptSecond({ cfg: cfg({ pass_floor: false }), score: 80, scores: HIT, at: AT }).min_level).toBe(1);
    expect(acceptSecond({ cfg: cfg({ pass_floor: false }), score: 80, scores: null, at: AT }).min_level).toBe(null);
  });
});
