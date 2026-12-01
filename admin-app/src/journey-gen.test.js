// مولد الرحلة (المرحلتان 1 و2): الدالة النقية generateJourney بجدول القواعد والتناسب بين الأعمدة، والحدود، والأنواع الثلاثة،
// والثبات، واتساق الرحلة الناتجة (journeyCoherence)، وحماية الدفعة الجارية، وما يُحفظ في أعمدة الدفعة وحدها.
import { describe, expect, it } from 'vitest';
import {
  cleanJourneyInputs, deliveryWithJourney, generateJourney, identityWithTemplate, interpolate, JOURNEY_RULES, journeyRules,
} from '../../supabase/functions/leaders-api/journey-gen.js';
import { journeyCoherence } from '../../supabase/functions/leaders-api/journey.js';
import { planStages } from '../../supabase/functions/leaders-api/stage-windows.js';
import { addDays, daysBetween } from '../../supabase/functions/leaders-api/milestones.js';
import { cleanDelivery } from '../../supabase/functions/leaders-api/logic.js';
import { historyRows } from './cohort-journey.js';

const S = (key, sort, days, extra = {}) => ({ key, sort, title_ar: `مرحلة ${key}`, duration_days: days, active: true, rules: {}, ...extra });
const STAGES = [S('profile', 1, 2), S('assessment', 2, 3), S('approval', 3, 2), S('training', 4, 30), S('project', 5, 45), S('support', 6, 30)];
const REQS = [
  { id: 'r1', stage_key: 'profile', code: 'P-INFO', kind: 'auto', title_ar: 'الملف', required: true, active: true },
  { id: 'r2', stage_key: 'training', code: 'T-W', kind: 'workshop', title_ar: 'الأيام التدريبية', required: true, active: true, config: { sessions_required: 4 } },
  { id: 'r3', stage_key: 'project', code: 'C-DOC', kind: 'capstone', title_ar: 'الوثيقة', required: true, active: true },
  { id: 'r4', stage_key: 'support', code: 'S-1', kind: 'check', title_ar: 'المتابعة', required: true, active: true },
];
const START = '2027-01-03';
const gen = (inputs, ctx = {}) => generateJourney({ start: START, type: 'org', participants: 25, ...inputs }, { stages: STAGES, requirements: REQS, cohort: {}, ...ctx });

describe('جدول القواعد والتناسب بين الأعمدة', () => {
  it('الأعمدة الأربعة كما اعتُمدت', () => {
    expect([30, 90, 180, 365].map((d) => journeyRules(d).training)).toEqual([4, 6, 8, 12]);
    expect([30, 90, 180, 365].map((d) => journeyRules(d).coaching)).toEqual([1, 2, 3, 6]);
    expect([30, 90, 180, 365].map((d) => journeyRules(d).silence)).toEqual([3, 7, 10, 14]);
    expect(journeyRules(365).impact).toEqual([90, 180]);
    expect(journeyRules(90).impact).toEqual([90]);
  });
  it('ما بين الأعمدة بالتناسب الخطي', () => {
    expect(interpolate(JOURNEY_RULES.training, 60)).toBeCloseTo(5);
    expect(journeyRules(45).prep).toBe(4);
    expect(journeyRules(120).training).toBe(7);
    expect(journeyRules(240).coaching).toBe(4);
    // كل بند بين قيمتي العمودين المحيطين
    for (const [d, lo, hi] of [[45, 30, 90], [120, 90, 180], [240, 180, 365]]) {
      for (const k of Object.keys(JOURNEY_RULES)) {
        const v = journeyRules(d)[k], a = journeyRules(lo)[k], b = journeyRules(hi)[k];
        expect(v).toBeGreaterThanOrEqual(Math.min(a, b));
        expect(v).toBeLessThanOrEqual(Math.max(a, b));
      }
    }
  });
});

describe('المدد المختبرة', () => {
  for (const D of [30, 45, 90, 120, 180, 240, 365]) {
    it(`${D} يومًا: خطة كاملة داخل مدة الدفعة ومتسقة`, () => {
      const g = gen({ days: D });
      expect(g.ok).toBe(true);
      expect(g.end).toBe(addDays(START, D - 1));
      expect(daysBetween(g.start, g.end) + 1).toBe(D);
      expect(g.plan.end <= g.end).toBe(true);
      expect(g.warnings.filter((w) => w.code === 'overflow')).toEqual([]);
      const r = journeyRules(D);
      expect(g.dates.training.length).toBe(r.training);
      expect(g.dates.coaching.length).toBe(r.coaching);
      expect(g.dates.milestones.length).toBe(r.milestones);
      // الأيام مرتبة بلا تكرار، والأول بعد التهيئة، والأخير قبل التسليم بأسبوعين
      const t = g.dates.training;
      expect([...t].sort()).toEqual(t);
      expect(new Set(t).size).toBe(t.length);
      expect(t[0] >= addDays(START, r.prep)).toBe(true);
      expect(t[t.length - 1] <= addDays(g.dates.submit, -14)).toBe(true);
      expect(g.dates.submit < g.dates.close).toBe(true);
      for (const x of g.timeline.filter((i) => i.kind !== 'impact')) expect(x.date >= START && x.date <= g.end).toBe(true);
      // الخطة تُكتب في أعمدة الدفعة القائمة وحدها
      expect(Object.keys(g.columns).sort()).toEqual(['content_level', 'delivery_journey', 'ends_on', 'focus', 'level_mode', 'project_mode', 'stage_modes', 'starts_on']);
      expect(g.columns.delivery_journey).toEqual({ silence_days: r.silence, coaching_min: r.coaching });
      // اتساق الرحلة بالمدد المولدة
      const errs = journeyCoherence(planStages(STAGES, g.schedule), REQS).filter((x) => x.level === 'error');
      expect(errs).toEqual([]);
      expect(g.summary).toMatch(/التسليم/);
      expect(g.summary).not.toMatch(/[-–—]/);
    });
  }
  it('شهر: يومان أسبوعيًا والكوتش في الأسبوع الثالث', () => {
    const g = gen({ days: 30 });
    expect(g.dates.training).toEqual(['2027-01-06', '2027-01-07', '2027-01-13', '2027-01-14']);
    expect(g.dates.coaching).toEqual(['2027-01-22']);
    expect(g.dates.submit).toBe('2027-01-29');
    expect(g.summary).toMatch(/يومان أسبوعيًا/);
  });
  it('السنة: يومان متتاليان في الافتتاح ومتابعتا أثر', () => {
    const g = gen({ days: 365 });
    expect(daysBetween(g.dates.training[0], g.dates.training[1])).toBe(1);
    expect(g.timeline.filter((x) => x.kind === 'impact').length).toBe(2);
    expect(g.timeline.find((x) => x.kind === 'submit').label).toMatch(/العرض الختامي/);
  });
  it('3 أشهر: كل أسبوعين يوم الأحد', () => {
    const g = gen({ days: 90 });
    expect(g.dates.training[0]).toBe('2027-01-10');
    expect(g.dates.training.length).toBe(6);
    for (const d of g.dates.training) expect(new Date(`${d}T00:00:00Z`).getUTCDay()).toBe(0);
    // الكوتش لا يقع على يوم تدريب
    for (const d of g.dates.coaching) expect(g.dates.training).not.toContain(d);
    expect(g.summary).toMatch(/كل أسبوعين/);
  });
  it('تاريخ نهاية بدل المدة', () => {
    const g = gen({ end: '2027-03-02' });
    expect(g.days).toBe(59);
    expect(g.end).toBe('2027-03-02');
  });
});

describe('الحدود', () => {
  it('أقل من 3 أسابيع: صيغة مكثفة والوثيقة مطفأة بتنبيه', () => {
    const g = gen({ days: 14 });
    expect(g.ok).toBe(true);
    expect(g.intensive).toBe(true);
    expect(g.warnings.map((w) => w.code)).toContain('intensive');
    expect(g.schedule.project).toEqual({ off: true });
    expect(g.dates.submit).toBe(null);
    expect(g.dates.training.length).toBe(3);
  });
  it('المكثفة تشغّل الوثيقة من «متقدم»', () => {
    const g = gen({ days: 14, advanced: { document: { on: true } } });
    expect(g.schedule.project?.off).toBeUndefined();
    expect(g.dates.submit).toBeTruthy();
  });
  it('أكثر من سنة: يُرفض ويُقترح تقسيمه', () => {
    const g = gen({ days: 400 });
    expect(g.ok).toBe(false);
    expect(g.error.code).toBe('too_long');
    expect(g.error.split).toEqual([{ start: START, end: addDays(START, 199) }, { start: addDays(START, 200), end: addDays(START, 399) }]);
  });
  it('بلا بداية، أو نهاية قبل البدء، أو الدفعة المفتوحة', () => {
    expect(generateJourney({ days: 90 }, { stages: STAGES, requirements: REQS }).error.code).toBe('start');
    expect(gen({ end: '2026-12-01' }).error.code).toBe('order');
    expect(gen({ days: 90 }, { cohort: { is_default: true } }).error.code).toBe('open_cohort');
  });
});

describe('الأنواع الثلاثة', () => {
  it('جهة: المجموعات من عدد المشاركين والسعة', () => {
    expect(gen({ days: 90, participants: 60 }).groups).toBe(3);
    expect(gen({ days: 90, participants: 60, advanced: { capacity: 30 } }).groups).toBe(2);
    expect(gen({ days: 90, participants: 60 }).columns).toMatchObject({ focus: null, level_mode: 'mixed', project_mode: 'individual' });
  });
  it('ذاتي: لا أيام مؤرخة، وورشة أونلاين شهرية', () => {
    const g = gen({ days: 180, type: 'self' });
    expect(g.dates.training).toEqual([]);
    expect(g.dates.workshops.length).toBe(6);
    expect(g.timeline.filter((x) => x.kind === 'workshop').every((x) => x.mode === 'online')).toBe(true);
    expect(g.groups).toBe(1);
  });
  it('مبادرة: المحور مبادرة ومستوى مبتدئ موحد ووثيقة جماعية', () => {
    const g = gen({ days: 90, type: 'initiative' });
    expect(g.columns).toMatchObject({ focus: 'initiative', level_mode: 'uniform', content_level: 'beginner', project_mode: 'group' });
    expect(g.columns.stage_modes.project).toBe('groups');
  });
});

describe('الثبات والتعديل', () => {
  it('المدخلات نفسها تعطي الخطة نفسها', () => {
    expect(gen({ days: 120, advanced: { holidays: ['2027-01-17'] } })).toEqual(gen({ days: 120, advanced: { holidays: ['2027-01-17'] } }));
  });
  it('العطل تُتخطى وأيام الأسبوع تُحترم', () => {
    const g = gen({ days: 90, advanced: { holidays: ['2027-01-10'], weekdays: [0, 2] } });
    expect(g.dates.training).not.toContain('2027-01-10');
    for (const d of g.dates.training) expect([0, 2]).toContain(new Date(`${d}T00:00:00Z`).getUTCDay());
  });
  it('«متقدم» يغير أيام التدريب والكوتش والعتبة', () => {
    const g = gen({ days: 90, advanced: { trainingDays: 9, coachingMin: 4, silenceDays: 5 } });
    expect(g.dates.training.length).toBe(9);
    expect(g.dates.coaching.length).toBe(4);
    expect(g.columns.delivery_journey).toEqual({ silence_days: 5, coaching_min: 4 });
  });
  it('عدد المشاركين لا يُحفظ في القالب', () => {
    const g = gen({ days: 90, participants: 80 });
    expect(g.template).toMatchObject({ name: 'journey-gen', version: 1 });
    expect(g.template.inputs.participants).toBeUndefined();
    expect(cleanJourneyInputs({ participants: 'x' }).participants).toBe(25);
  });
});

describe('حماية الجاري', () => {
  it('ما بدأ أو ثُبّت أو أُوقف لا يمسه المولد، والبداية تبقى', () => {
    const cohort = { starts_on: '2026-11-01', ends_on: '2027-01-29', schedule: { support: { start: '2027-01-01', end: '2027-01-29' } } };
    const g = generateJourney({ start: '2027-02-01', days: 120, type: 'org' }, { stages: STAGES, requirements: REQS, cohort, today: '2026-12-01' });
    expect(g.ok).toBe(true);
    expect(g.start).toBe('2026-11-01');
    expect(g.columns.starts_on).toBeUndefined();
    expect(g.warnings.map((w) => w.code)).toEqual(expect.arrayContaining(['start_kept', 'kept']));
    expect(g.kept).toEqual(expect.arrayContaining(['profile', 'assessment', 'approval', 'support']));
    expect(g.schedule.support).toEqual({ start: '2027-01-01', end: '2027-01-29' });
    for (const k of ['profile', 'assessment', 'approval']) expect(g.edit.days[k]).toBeUndefined();
  });
  it('الدفعة الجارية: نوع المشروع والتركيز والمستوى ونمط الوثيقة تبقى', () => {
    const cohort = { starts_on: '2026-11-01', ends_on: '2027-01-29', project_mode: 'group', focus: 'initiative', stage_modes: { project: 'groups' }, schedule: {} };
    const g = generateJourney({ start: '2026-11-01', days: 120, type: 'org', advanced: { document: { mode: 'individual' } } }, { stages: STAGES, requirements: REQS, cohort, today: '2026-12-01' });
    expect(g.ok).toBe(true);
    for (const k of ['project_mode', 'focus', 'level_mode', 'content_level', 'stage_modes', 'starts_on']) expect(g.columns[k]).toBeUndefined();
    expect(g.columns.delivery_journey).toBeTruthy();
  });
  it('أيام التدريب لا تتجاوز سقفها 12', () => {
    expect(cleanJourneyInputs({ advanced: { trainingDays: 20 } }).advanced.trainingDays).toBeUndefined();
    expect(cleanJourneyInputs({ advanced: { trainingDays: 12 } }).advanced.trainingDays).toBe(12);
  });
});

describe('الحفظ في الأعمدة القائمة', () => {
  it('delivery.journey وidentity.template لا يمسان ما سواهما', () => {
    expect(deliveryWithJourney({ 'T-W': { format: 'handbook' } }, { silence_days: 7, coaching_min: 2 })).toEqual({ 'T-W': { format: 'handbook' }, journey: { silence_days: 7, coaching_min: 2 } });
    expect(identityWithTemplate({ program: 'س', color: '#112233' }, { name: 'journey-gen' })).toEqual({ program: 'س', color: '#112233', template: { name: 'journey-gen' } });
  });
  it('حفظ نموذج الدفعة يبقي قيم الرحلة في delivery', () => {
    expect(cleanDelivery({ journey: { silence_days: 7, coaching_min: 2, x: 1 } }, REQS)).toEqual({ journey: { silence_days: 7, coaching_min: 2 } });
    expect(cleanDelivery({ journey: { silence_days: 'a' } }, REQS)).toEqual({});
  });
  it('سجل الخطة يسمي التوليد', () => {
    expect(historyRows([{ id: 'a', action: 'journey.generate', at: '2027-01-01', summary: { changes: [] } }])[0].text).toBe('بُنيت الرحلة آليًا');
  });
});
