// P-04: لا اجتياز بالوثيقة مع مستوى 1 من 4 في أي معيار من القرار الرسمي. خلف علم الدفعة، ويُشحن مطفأً بلا تاريخ تفعيل
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { holdReason, passChecklist, passFloorOf, passOutcome, PASS_FLOOR_EARLIEST, PASS_FLOOR_FROM, reviewRights } from '../../supabase/functions/leaders-api/pass.js';
import { decisionSummaryAr, RUBRIC, rubricMinLevel, rubricScore } from '../../supabase/functions/leaders-api/capstone.js';
import { SECOND_TRIGGERS } from '../../supabase/functions/leaders-api/capstone-second.js';
import { insertDecisionRow } from '../../supabase/functions/leaders-api/decision-log.js';
import { PASS_FLOOR_AR, PASS_FLOOR_DECIDER_AR, PASS_FLOOR_RULE_AR } from '../../supabase/functions/leaders-api/labels.js';

const api = (f) => readFileSync(join(__dirname, '../../supabase/functions/leaders-api', f), 'utf8');
const trained = { completed: true, count: 4, total: 4 };
// معيار مخصص بأربعة معايير
const CUSTOM = ['a', 'b', 'c', 'd'].map((k, i) => ({ key: k, title: `معيار ${i + 1}`, dimension: null, anchors: ['1', '2', '3', '4'] }));
const facts = (scores, { floor = true, def = CUSTOM, threshold = 60, status = 'accepted' } = {}) => {
  const lv = rubricMinLevel(scores, def);
  return { formula: 2, training: trained, days: 60, document: { enabled: true, status, score: rubricScore(scores, null, def), threshold, floor, min_level: lv.min_level, floor_titles: lv.floor.map((x) => x.title) } };
};

describe('rubricMinLevel', () => {
  it('أدنى مستوى ومعايير المستوى الأول بعناوينها', () => {
    expect(rubricMinLevel({ a: 4, b: 3, c: 1, d: 4 }, CUSTOM)).toEqual({ min_level: 1, floor: [{ key: 'c', title: 'معيار 3' }] });
    expect(rubricMinLevel({ a: 4, b: 2, c: 3, d: 4 }, CUSTOM)).toEqual({ min_level: 2, floor: [] });
  });
  it('null بشرط rubricScore نفسه: مفتاح ناقص أو خارج المدى', () => {
    for (const s of [{ a: 4, b: 3, c: 1 }, { a: 4, b: 3, c: 1, d: 5 }, null]) {
      expect(rubricMinLevel(s, CUSTOM).min_level).toBe(null);
      expect(rubricScore(s, null, CUSTOM)).toBe(null);
    }
  });
  it('بلا معيار مخصص فالأصل RUBRIC', () => {
    const all4 = Object.fromEntries(RUBRIC.map((r) => [r.key, 4]));
    expect(rubricMinLevel(all4).min_level).toBe(4);
  });
});

describe('العلم (passFloorOf): يُشحن مطفأً', () => {
  const co = (starts_on, extra = {}) => ({ starts_on, delivery: { pass: { formula: 2, ...extra } } });
  it('لا تاريخ تفعيل: PASS_FLOOR_FROM = null، فلا دفعة تلتقطه ولو اختارت التفعيل', () => {
    expect(PASS_FLOOR_FROM).toBe(null);
    expect(passFloorOf(co('2027-03-01'))).toBe(false);
    expect(passFloorOf(co('2027-03-01', { floor: true }))).toBe(false);
  });
  it('بتاريخ: ما بدأ منه فما بعد، والإطفاء الصريح يغلب، والصيغة 1 والافتراضية خارجه', () => {
    expect(passFloorOf(co('2027-03-01'), '2027-02-01')).toBe(true);
    expect(passFloorOf(co('2027-01-15'), '2027-02-01')).toBe(false);
    expect(passFloorOf(co('2027-03-01', { floor: false }), '2027-02-01')).toBe(false);
    expect(passFloorOf({ starts_on: '2027-03-01', delivery: { pass: { formula: 1 } } }, '2027-02-01')).toBe(false);
    expect(passFloorOf({ ...co('2027-03-01'), is_default: true }, '2027-02-01')).toBe(false);
  });
  it('(د) لا يلتقط أي تاريخ دفعة بدأت قبل دمج القاعدة', () => {
    expect(passFloorOf(co('2026-12-03'), '2026-12-01')).toBe(false);
    expect(passFloorOf(co(PASS_FLOOR_EARLIEST), '2026-12-01')).toBe(true);
  });
});

describe('passOutcome بحد المعيار', () => {
  const hit = { a: 4, b: 4, c: 1, d: 4 }; // 81.3 فوق العتبة
  it('معيار بالمستوى 1 والعلم نافذ: رسوب بالحد وسبب بعنوان المعيار', () => {
    const o = passOutcome(facts(hit));
    expect(o.document.score).toBeGreaterThanOrEqual(60);
    expect(o.passed).toBe(false);
    expect(o.floor).toBe(true);
    expect(o.document.floor_hit).toBe(true);
    expect(o.reasons).toContain(PASS_FLOOR_AR(['معيار 3']));
    expect(PASS_FLOOR_AR(['معيار 3'])).toContain('«معيار 3»');
  });
  it('أكثر من معيار: العناوين بفاصلة عربية', () => {
    expect(PASS_FLOOR_AR(['أ', 'ب'])).toContain('«أ»، «ب»');
  });
  it('العلم مطفأ: يجتاز (حارس التحوير: الحد يأتي من العلم وحده)', () => {
    expect(passOutcome(facts(hit, { floor: false })).passed).toBe(true);
  });
  it('تظلم أو تعديل رأي ثانٍ يرفع المستوى من 1 إلى 2: يجتاز', () => {
    expect(passOutcome(facts({ a: 4, b: 4, c: 2, d: 4 })).passed).toBe(true);
  });
  it('الصيغة 1 وfinal_alt مستثناتان', () => {
    const f = facts(hit);
    expect(passOutcome({ ...f, formula: 1, final: { status: 'approved', decision: 'pass' } }).passed).toBe(true);
    const alt = passOutcome({ ...f, days: 10, final: { decision: 'pass' } });
    expect(alt.basis).toBe('final_alt');
    expect(alt.passed).toBe(true);
    expect(alt.floor).toBe(false);
  });
  it('(أ) الصف القديم: min_level = null لا يُحكم فيه بالحد', () => {
    const f = facts(hit);
    expect(passOutcome({ ...f, document: { ...f.document, min_level: null } }).passed).toBe(true);
  });
  it('دون العتبة يبقى رسوبًا بالدرجة لا بالحد', () => {
    const o = passOutcome(facts({ a: 1, b: 2, c: 1, d: 2 }));
    expect(o.passed).toBe(false);
    expect(o.document.floor_hit).toBe(false);
  });
});

describe('(ب) «طريقك إلى الشهادة»', () => {
  const doc = (list) => list.items.find((x) => x.key === 'document');
  it('سطر القاعدة حين العلم نافذ، وسبب الرسوب بعنوانه عند وقوعه، ولا شيء والعلم مطفأ', () => {
    expect(doc(passChecklist(facts({ a: 4, b: 4, c: 3, d: 4 }))).note).toContain(PASS_FLOOR_RULE_AR);
    const h = doc(passChecklist(facts({ a: 4, b: 4, c: 1, d: 4 })));
    expect(h.done).toBe(false);
    expect(h.note).toContain('«معيار 3»');
    expect(doc(passChecklist(facts({ a: 4, b: 4, c: 1, d: 4 }, { floor: false }))).note).not.toContain('المستوى الأول');
  });
});

describe('(و) تنبيه المقرِّر قبل الإرسال', () => {
  it('سطر تحذير حين العلم نافذ وفي القرار مستوى 1، ولا يظهر غير ذلك', () => {
    const w = decisionSummaryAr({ rubric: CUSTOM, scores: { a: 4, b: 4, c: 1, d: 4 }, note: 'x', floor: true });
    expect(w).toContainEqual({ text: PASS_FLOOR_DECIDER_AR, tone: 'warn' });
    expect(decisionSummaryAr({ rubric: CUSTOM, scores: { a: 4, b: 4, c: 1, d: 4 }, note: 'x' })).not.toContainEqual({ text: PASS_FLOOR_DECIDER_AR, tone: 'warn' });
    expect(decisionSummaryAr({ rubric: CUSTOM, scores: { a: 4, b: 4, c: 2, d: 4 }, note: 'x', floor: true })).not.toContainEqual({ text: PASS_FLOOR_DECIDER_AR, tone: 'warn' });
  });
});

describe('سجل القرار: pass_floor متحمّل لغياب العمود', () => {
  const row = { participant_id: 'p', kind: 'approve', pass_floor: true };
  it('بعد الترحيل: إدراج واحد يحمل pass_floor', async () => {
    const insert = vi.fn(async () => ({ error: null }));
    expect(await insertDecisionRow(insert, row)).toEqual({ error: null, dropped: [] });
    expect(insert).toHaveBeenCalledTimes(1);
    expect(insert.mock.calls[0][0]).toHaveProperty('pass_floor', true);
  });
  it('قبل الترحيل (عمود غائب): يُعاد الإدراج بلا pass_floor فلا يسقط صف القرار', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    for (const code of ['42703', 'PGRST204']) {
      const insert = vi.fn(async (r) => ('pass_floor' in r ? { error: { code, message: 'column pass_floor does not exist' } } : { error: null }));
      const out = await insertDecisionRow(insert, row);
      expect(out.error).toBe(null);
      expect(out.dropped).toEqual(['pass_floor']);
      expect(insert).toHaveBeenCalledTimes(2);
      expect(insert.mock.calls[1][0]).not.toHaveProperty('pass_floor');
      expect(insert.mock.calls[1][0]).toMatchObject({ participant_id: 'p', kind: 'approve' });
    }
    spy.mockRestore();
  });
  it('عمود غائب غير pass_floor: يُرد بلا إعادة ولا سطر مضلل', async () => {
    const insert = vi.fn(async () => ({ error: { code: '42703', message: 'column "decided_as" does not exist' } }));
    expect((await insertDecisionRow(insert, row)).dropped).toEqual([]);
    expect(insert).toHaveBeenCalledTimes(1);
  });
  it('أي خطأ آخر يُرد بلا إعادة', async () => {
    const insert = vi.fn(async () => ({ error: { code: '23505', message: 'dup' } }));
    expect((await insertDecisionRow(insert, row)).error).toEqual({ code: '23505', message: 'dup' });
    expect(insert).toHaveBeenCalledTimes(1);
  });
  it('final.ts يكتب عبرها، ويجمّد pass_floor من لقطة القرار', () => {
    const src = api('final.ts');
    expect(src).toMatch(/insertDecisionRow\(\(r\) => db\.from\('certificate_decision_log'\)\.insert\(r\)/);
    expect(src).not.toMatch(/db\.from\('certificate_decision_log'\)\.insert\(row\)/);
    expect(src).toMatch(/pass_floor: typeof snap\.pass\?\.floor === 'boolean' \? snap\.pass\.floor : null/);
  });
  it('T-04: min_level من capstones.scores لا من capstone_assessments', () => {
    for (const f of ['final.ts', 'participant.ts']) expect(api(f)).toMatch(/rubricMinLevel\(\(?cap(\.data as any\))?\??\.scores/);
  });
});

describe('م1: محفز floor من pass.js وحدها', () => {
  it('floor في المحفزات، ولا شرط حد مكرر خارج pass.js (سلوكه في pass-floor-trigger.test.js)', () => {
    expect(SECOND_TRIGGERS).toContain('floor');
    for (const f of ['capstone.ts', 'capstone-second.ts', 'capstone-second.js', 'capstone-second-floor.js', 'final.ts', 'participant.ts', 'programs.ts', 'pass-settings.js']) {
      expect(api(f)).not.toMatch(/min_level\s*===\s*1|min_level\s*==\s*1|floor_hit\s*=/);
    }
  });
});

describe('م2: إعادة التقديم تتبع «لم تجتز» من passOutcome', () => {
  const today = '2026-12-10';
  const cap = (score, scores = { a: 4, b: 4, c: 3, d: 4 }) => ({ status: 'accepted', score, scores, reviewed_at: '2026-12-09' });
  const cfg = (floor) => ({ doc_threshold: 60, pass_floor: floor, floor_rubric: CUSTOM });
  it('راسب بالحد وحده (85، معيار بالمستوى 1): يحق له إعادة التقديم، والإبقاء resubmit', () => {
    const c = cap(85, { a: 4, b: 4, c: 1, d: 4 });
    const r = reviewRights(c, {}, cfg(true), today, 2, false);
    expect(r.below).toBe(true);
    expect(r.resubmit.allowed).toBe(true);
    expect(holdReason(c, {}, cfg(true), today, 2, false)).toBe('resubmit');
  });
  it('اجتياز عادي: لا إعادة تقديم، والعلم مطفأ لا أثر للحد', () => {
    expect(reviewRights(cap(85), {}, cfg(true), today, 2, false).resubmit.allowed).toBe(false);
    expect(reviewRights(cap(85, { a: 4, b: 4, c: 1, d: 4 }), {}, cfg(false), today, 2, false).resubmit.allowed).toBe(false);
  });
});

describe('T-34 (تغيير يسري اليوم): الدرجة المقرّبة في الحكم والحقوق والإبقاء معًا', () => {
  const today = '2026-12-10';
  const c = (score) => ({ status: 'accepted', score, reviewed_at: '2026-12-09' });
  const cfg = { doc_threshold: 60 };
  for (const [score, passed] of [[59.4, false], [59.5, true], [59.6, true], [60, true]]) {
    it(`${score}: ${passed ? 'تجتاز ولا إعادة ولا إبقاء resubmit' : 'لا تجتاز وإعادة التقديم متاحة'}`, () => {
      const o = passOutcome({ formula: 2, training: trained, days: 60, document: { enabled: true, status: 'accepted', score, threshold: 60 } });
      expect(o.passed).toBe(passed);
      const r = reviewRights(c(score), {}, cfg, today, 2, false);
      expect(r.below).toBe(!passed);
      expect(r.resubmit.allowed).toBe(!passed);
      expect(holdReason(c(score), {}, cfg, today, 2, false)).toBe(passed ? 'appeal_window' : 'resubmit');
    });
  }
  it('المجمّد لا يتغير: لا حقوق ولا إبقاء بعد التجميد، والمعتمدة لا إبقاء لها', () => {
    expect(reviewRights(c(59.6), {}, cfg, today, 2, true).resubmit.allowed).toBe(false);
    expect(holdReason(c(59.6), {}, cfg, today, 2, true)).toBe(null);
    expect(holdReason({ ...c(59.6), status: 'approved' }, {}, cfg, today, 2, false)).toBe(null);
  });
});
