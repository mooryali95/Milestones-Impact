// الاجتياز والوثيقة (المرحلة هـ): التعريف الواحد للاجتياز، والصيغتان، والمعيار بيانات، وإعادة التقديم والتظلم، والمجمَّد لا يُمس
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  cohortDays, configForFormula, docFreeWeights, docScoreLineAr, finalPasses, passBasis, passFormulaOf, passOutcome, PASSING, PASS_V2_FROM,
  reviewRights, trainingFacts, weightsPreview,
} from '../../supabase/functions/leaders-api/pass.js';
import { cleanCohortPass, cohortCapstoneOverride } from '../../supabase/functions/leaders-api/pass-settings.js';
import { computeFinal, finalComponents, finalConfig, PASSING as FINAL_PASSING, statusAfterFinal } from '../../supabase/functions/leaders-api/final.js';
import { AUTHENTICITY_AR, capstoneConfig, capstoneSettingsDiff, cleanRubric, cleanRubricDef, RUBRIC, rubricFor, rubricScore } from '../../supabase/functions/leaders-api/capstone.js';
import { finalPassed } from '../../supabase/functions/leaders-api/logic.js';

const api = (f) => readFileSync(join(__dirname, '../../supabase/functions/leaders-api', f), 'utf8');
const trained = { completed: true, count: 4, total: 4 };
const untrained = { completed: false, count: 2, total: 4 };
const doc = (score, status = 'accepted', threshold = 60) => ({ enabled: true, status, score, threshold });

describe('مصفوفة الاجتياز (passOutcome)', () => {
  it('الصيغة القائمة: قرار التقييم الختامي المعتمد وحده', () => {
    expect(passOutcome({ formula: 1, final: { status: 'approved', decision: 'pass' } }).passed).toBe(true);
    expect(passOutcome({ formula: 1, final: { status: 'approved', decision: 'extend' } }).passed).toBe(false);
    expect(passOutcome({ formula: 1, final: { status: 'pending', decision: 'pass' } }).passed).toBe(false);
    expect(passOutcome({ formula: 1, final: null }).passed).toBe(false);
  });
  const cases = [
    // [التدريب، درجة الوثيقة، الحالة، المتوقع]
    [trained, 75, 'accepted', true],
    [trained, 60, 'approved', true],
    [trained, 59, 'accepted', false],
    [untrained, 90, 'approved', false],
    [trained, 80, 'submitted', false],
    [trained, 80, 'returned', false],
    [trained, null, 'accepted', false],
  ];
  it.each(cases)('المركّبة بأساس الوثيقة: تدريب %o ودرجة %s (%s) = %s', (training, score, status, want) => {
    const o = passOutcome({ formula: 2, training, document: doc(score, status), days: 30 });
    expect(o.basis).toBe('document');
    expect(o.passed).toBe(want);
    expect(o.reasons).toHaveLength(2);
  });
  it('الدفعة الأقصر من 21 يومًا أو بلا وثيقة: التقييم الختامي بديلًا، والتدريب شرط', () => {
    expect(passBasis({ formula: 2, days: 20 })).toBe('final_alt');
    expect(passBasis({ formula: 2, days: 21 })).toBe('document');
    expect(passBasis({ formula: 2, docEnabled: false, days: 60 })).toBe('final_alt');
    const short = { formula: 2, training: trained, document: doc(10), days: 14 };
    expect(passOutcome({ ...short, final: { status: 'approved', decision: 'pass_notes' } }).passed).toBe(true);
    expect(passOutcome({ ...short, final: { status: 'approved', decision: 'extend' } }).passed).toBe(false);
    expect(passOutcome({ ...short, training: untrained, final: { status: 'approved', decision: 'pass' } }).passed).toBe(false);
    expect(passOutcome({ ...short, final: { status: 'approved', decision: 'pass' } }).reasons.join(' ')).toMatch(/أقصر من ثلاثة أسابيع/);
  });
  it('عتبة الدفعة تعلو الافتراض، والسطر المستقل للدرجة', () => {
    expect(passOutcome({ formula: 2, training: trained, document: doc(65, 'accepted', 70), days: 30 }).passed).toBe(false);
    expect(docScoreLineAr(72.4)).toBe('درجة الوثيقة: 72 من 100');
    expect(docScoreLineAr(null)).toMatch(/لم تُسجَّل/);
  });
  it('إتمام التدريب من بنود الأيام في الرحلة، وبلا أيام لا يشترط شيئًا', () => {
    const j = [{ items: [{ kind: 'workshop', status: 'done', required: true, activity: { count: 3, total: 3 } }, { kind: 'reading', status: 'pending' }] }];
    expect(trainingFacts(j)).toEqual({ completed: true, count: 3, total: 3 });
    expect(trainingFacts([{ items: [{ kind: 'workshop', status: 'pending', activity: { count: 1, total: 3 } }] }]).completed).toBe(false);
    expect(trainingFacts([{ items: [{ kind: 'workshop', status: 'pending', required: false }] }]).completed).toBe(true);
    expect(trainingFacts([]).none).toBe(true);
  });
});

describe('تعريف واحد للاجتياز', () => {
  it('PASSING واحدة في pass.js، وfinal.js يعيد تصديرها، والحالة المحسوبة والشهادة تقرآنها', () => {
    expect(FINAL_PASSING).toBe(PASSING);
    for (const d of ['pass', 'pass_notes', 'extend', 'fail']) {
      expect(finalPassed({ status: 'approved', decision: d })).toBe(finalPasses({ status: 'approved', decision: d }));
      expect(statusAfterFinal('enrolled', d) === 'completed').toBe(PASSING.includes(d));
    }
    expect(api('logic.js')).toMatch(/export const finalPassed = \(f\) => finalPasses\(f\)/);
    expect(api('certificates.ts')).toMatch(/passingDecision\(final\.decision\)/);
    expect(api('final.js')).not.toMatch(/const PASSING = \[/);
  });
});

describe('الصيغة للدفعة وحماية الجارية', () => {
  it('الجديدة بتاريخ البدء، والجارية على القائمة ما لم تُنقل صراحة', () => {
    expect(passFormulaOf({ starts_on: PASS_V2_FROM })).toBe(2);
    expect(passFormulaOf({ starts_on: '2026-11-01' })).toBe(1);
    expect(passFormulaOf({ is_default: true, starts_on: '2027-01-01' })).toBe(1);
    expect(passFormulaOf({ starts_on: '2026-11-01', delivery: { pass: { formula: 2 } } })).toBe(2);
    expect(passFormulaOf({ starts_on: '2027-01-01', delivery: { pass: { formula: 1 } } })).toBe(1);
    expect(cohortDays({ starts_on: '2026-12-01', ends_on: '2026-12-21' })).toBe(21);
  });
  it('نقل دفعة جارية إلى المركّبة يلزمه تأكيد بعد معاينة، ويُنسب لمن نقلها', () => {
    const running = { starts_on: '2026-11-01', delivery: {} };
    expect(() => cleanCohortPass({ formula: 2 }, running, { started: true })).toThrow(/المعاينة/);
    const ok = cleanCohortPass({ formula: 2, doc_threshold: 70 }, running, { started: true, confirm: true, by: 'a@x.sa', now: 'T' });
    expect(ok).toEqual({ formula: 2, opted_in_by: 'a@x.sa', opted_in_at: 'T', doc_threshold: 70 });
    expect(() => cleanCohortPass({ doc_threshold: 120 }, running)).toThrow(/0 إلى 100/);
    expect(cohortCapstoneOverride({ delivery: { pass: ok } })).toEqual({ doc_threshold: 70 });
  });
});

describe('الوثيقة خارج أوزان المنصة في المركّبة', () => {
  it('إعادة تطبيع نسبية إلى 100 تحفظ ترتيب المكوّنات، ومعاينة الفرق', () => {
    const w = docFreeWeights({ continuous: 30, milestones: 20, project: 30, post: 20 });
    expect(w).toEqual({ continuous: 43, milestones: 29, post: 28, project: 0 });
    expect(Object.values(w).reduce((a, b) => a + b, 0)).toBe(100);
    const pv = weightsPreview({ continuous: 30, milestones: 20, project: 30, post: 20 });
    expect(pv.find((x) => x.key === 'project')).toEqual({ key: 'project', before: 30, after: 0, diff: -30 });
    const c = configForFormula(finalConfig({}), 2);
    expect(c.required_components).toEqual(['post']);
    expect(configForFormula(finalConfig({}), 1)).toEqual(finalConfig({}));
  });
  const src = {
    continuous: { index: 80, components: [] },
    milestones: { total: 4, done: 4, late: 0, done_late: 0 },
    capstone: { score: 50, status: 'accepted' },
    post: { pct: 66, test_pre: 50, test_post: 70, direction: 'up' },
  };
  it('المقترح من passOutcome: وثيقة دون العتبة لا تُقترح اجتيازًا ولو علت درجة المنصة', () => {
    const comps = finalComponents(src);
    const legacy = computeFinal(comps, {});
    expect(legacy.pass_formula).toBe(1);
    expect(legacy.pass).toBeNull();
    const pass = { formula: 2, training: trained, days: 30, document: doc(50) };
    const v2 = computeFinal(comps, {}, {}, { pass });
    expect(v2.components.find((x) => x.key === 'project').weight).toBe(0);
    expect(v2.suggested).toBe('extend');
    expect(v2.pass.document_line).toBe('درجة الوثيقة: 50 من 100');
    const good = computeFinal(finalComponents({ ...src, capstone: { score: 80, status: 'accepted' } }), {}, {}, { pass: { ...pass, document: doc(80) } });
    expect(['pass', 'pass_notes']).toContain(good.suggested);
    expect(computeFinal(comps, {}, {}, { pass: { ...pass, training: untrained, document: doc(80) } }).suggested).toBe('extend');
  });
  it('درجة الوثيقة لم تُسجَّل قبل نهاية الدفعة: مانع لا قرار', () => {
    const r = computeFinal(finalComponents({ ...src, capstone: { status: 'submitted' } }), {}, {}, { pass: { formula: 2, training: trained, days: 30, document: doc(null, 'submitted') } });
    expect(r.suggested).toBeNull();
    expect(r.blockers).toContain('لم تُسجَّل درجة الوثيقة بعد');
  });
  it('النتيجة المجمدة لا يُعاد حسابها: get يقرأ اللقطة، والمعاينة تعيد المجمد كما هو', () => {
    expect(api('final.ts')).toMatch(/const live = frozen \? record\.snapshot : computeFinal/);
    expect(api('final.ts')).toMatch(/if \(frozen\) return \{ participant_id: p\.id, frozen: true/);
  });
});

describe('المعيار بيانات', () => {
  const custom = [0, 1, 2, 3].map((i) => ({ key: `k${i}`, title: `معيار ${i}`, dimension: i % 2 ? 'impact' : null, anchors: ['أ', 'ب', 'ج', 'د'] }));
  it('4 إلى 6 معايير بأربعة أوصاف، والخطأ مسمًّى، والفارغ يعني الأصل', () => {
    expect(cleanRubricDef(null)).toBeNull();
    expect(cleanRubricDef(custom)).toHaveLength(4);
    expect(() => cleanRubricDef(custom.slice(0, 3))).toThrow(/من 4 إلى 6/);
    expect(() => cleanRubricDef([...custom.slice(0, 3), { title: 'س', anchors: ['أ', '', 'ج', 'د'] }])).toThrow(/الأوصاف السلوكية الأربعة/);
    expect(capstoneConfig({ rubric: custom.slice(0, 2) }).rubric).toBeNull();
    expect(capstoneSettingsDiff({ rubric: custom, doc_threshold: 70 })).toMatchObject({ rubric: custom, doc_threshold: 70 });
    expect(capstoneConfig({}).doc_threshold).toBe(60);
  });
  it('درجة المراجع بالمعيار المخصص، والأصل بلا تخصيص', () => {
    const s = { k0: 4, k1: 4, k2: 2, k3: 2 };
    expect(rubricScore(s, null, custom)).toBe(75);
    expect(rubricScore(s, 'impact', custom)).toBe(Math.round(((4 * 1 + 4 * 2 + 2 + 2 * 2) / (4 * 6)) * 1000) / 10);
    expect(() => cleanRubric({ k0: 4 }, {}, custom)).toThrow(/معيار 1/);
    expect(rubricFor({}, custom).map((r) => r.key)).toEqual(['k0', 'k1', 'k2', 'k3']);
    expect(rubricFor({}).length).toBe(RUBRIC.length);
    expect(rubricScore(Object.fromEntries(RUBRIC.map((r) => [r.key, 4])))).toBe(100);
  });
});

describe('إعادة التقديم والتظلم وإقرار الأصالة', () => {
  const cfg = { doc_threshold: 60, resubmit_days: 14, appeal_days: 7 };
  const cap = { status: 'accepted', score: 50, reviewed_at: '2026-12-01T10:00:00Z' };
  it('إعادة تقديم واحدة لوثيقة دون العتبة داخل مهلتها', () => {
    expect(reviewRights(cap, {}, cfg, '2026-12-10', 2).resubmit).toEqual({ allowed: true, until: '2026-12-15', used: false });
    expect(reviewRights(cap, {}, cfg, '2026-12-16', 2).resubmit.allowed).toBe(false);
    expect(reviewRights(cap, { resubmission: { used: true } }, cfg, '2026-12-02', 2).resubmit.allowed).toBe(false);
    expect(reviewRights({ ...cap, score: 70 }, {}, cfg, '2026-12-02', 2).resubmit.allowed).toBe(false);
    expect(reviewRights(cap, { appeal: { status: 'open' } }, cfg, '2026-12-02', 2).resubmit.allowed).toBe(false);
  });
  it('الدفعة على الصيغة القائمة والوثيقة المعتمدة والتقييم المجمَّد: لا حق جديد', () => {
    expect(reviewRights(cap, {}, cfg, '2026-12-02', 1).resubmit.allowed).toBe(false);
    expect(reviewRights(cap, {}, cfg, '2026-12-02', 1).appeal.allowed).toBe(false);
    expect(reviewRights(cap, {}, cfg, '2026-12-02').appeal.allowed).toBe(false);
    expect(reviewRights({ ...cap, status: 'approved' }, {}, cfg, '2026-12-02', 2).resubmit.allowed).toBe(false);
    expect(reviewRights(cap, {}, cfg, '2026-12-02', 2, true).resubmit.allowed).toBe(false);
    expect(reviewRights(cap, {}, cfg, '2026-12-02', 2, true).appeal.allowed).toBe(false);
  });
  it('تظلم واحد لوثيقة مقيَّمة داخل مهلته', () => {
    expect(reviewRights(cap, {}, cfg, '2026-12-08', 2).appeal).toEqual({ allowed: true, until: '2026-12-08', status: null });
    expect(reviewRights(cap, {}, cfg, '2026-12-09', 2).appeal.allowed).toBe(false);
    expect(reviewRights(cap, { appeal: { status: 'upheld' } }, cfg, '2026-12-02', 2).appeal).toMatchObject({ allowed: false, status: 'upheld' });
    expect(reviewRights({ status: 'submitted' }, {}, cfg, '2026-12-02', 2).appeal.allowed).toBe(false);
  });
  it('الإقرار سطر واحد يُشترط في الخادم ويُحفظ مع التقديم', () => {
    expect(AUTHENTICITY_AR).toBe('أقرّ بأن الوثيقة من عملي');
    const src = api('capstone.ts');
    expect(src).toMatch(/if \(b\?\.attest !== true\) throw new Fail\(AUTHENTICITY_REQUIRED_AR/);
    expect(src).toMatch(/attest: \{ at: now \}/);
  });
});
