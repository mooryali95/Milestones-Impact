// مولد الرحلة: الدالة النقية generateJourney بجدول القواعد والتناسب بين الأعمدة، والحدود، والأنواع الثلاثة، والثبات، واتساق
// الرحلة الناتجة (journeyCoherence)، وحماية الدفعة الجارية، وما يُحفظ في أعمدة الدفعة وحدها. ولا تواريخ أيام في الخطة: «خطة
// الأيام» مدخلات لمولد الأيام (generateDays) الذي يكتبها وحده، و«أعد توزيع ما لم يبدأ» (redistributeDays) لا يمس ما مضى.
import { describe, expect, it } from 'vitest';
import {
  cleanJourneyInputs, generateJourney, identityWithTemplate, interpolate, JOURNEY_RULES, journeyRules,
} from '../../supabase/functions/leaders-api/journey-gen.js';
import { journeyCoherence } from '../../supabase/functions/leaders-api/journey.js';
import { planStages } from '../../supabase/functions/leaders-api/stage-windows.js';
import { addDays, daysBetween } from '../../supabase/functions/leaders-api/milestones.js';
import { cleanDelivery } from '../../supabase/functions/leaders-api/logic.js';
import { historyRows } from './cohort-journey.js';
import { cleanGenerator, generateDays, mergeDays, redistributeDays } from '../../supabase/functions/leaders-api/nadwa-days.js';
import { daysBody } from './screens/JourneyWizard.jsx';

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

// أيام الخطة كما يحسبها مولد الأيام (الكاتب الوحيد) من مدخلاتها، بتاريخ الرياض
const daysOf = (g) => {
  const c = cleanGenerator(daysBody(g.dayPlan, { cohortId: 'c', requirementId: 'r', groupId: 'g' }));
  expect(c.error).toBeUndefined();
  return generateDays(c).map((d) => new Date(Date.parse(d.starts_at) + 3 * 36e5).toISOString().slice(0, 10));
};
const DATE = /\d{4}-\d{2}-\d{2}/;

describe('جدول القواعد والتناسب بين الأعمدة', () => {
  it('الأعمدة الأربعة كما اعتُمدت', () => {
    expect([30, 90, 180, 365].map((d) => journeyRules(d).training)).toEqual([4, 6, 8, 12]);
    expect(journeyRules(365).impact).toEqual([90, 180]);
    expect(journeyRules(90).impact).toEqual([90]);
    expect(Object.keys(JOURNEY_RULES).sort()).toEqual(['prep', 'training', 'workshops']);
  });
  it('ما بين الأعمدة بالتناسب الخطي', () => {
    expect(interpolate(JOURNEY_RULES.training, 60)).toBeCloseTo(5);
    expect(journeyRules(45).prep).toBe(4);
    expect(journeyRules(120).training).toBe(7);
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
    it(`${D} يومًا: خطة داخل مدة الدفعة ومتسقة، وخطة أيام بلا تواريخ`, () => {
      const g = gen({ days: D });
      expect(g.ok).toBe(true);
      expect(g.end).toBe(addDays(START, D - 1));
      expect(g.plan.end <= g.end).toBe(true);
      expect(g.warnings.filter((w) => w.code === 'overflow')).toEqual([]);
      const r = journeyRules(D);
      // لا تواريخ أيام في الخطة: لا dates ولا timeline، وخطة الأيام مدخلات وحدها
      expect(g.dates).toBeUndefined();
      expect(g.timeline).toBeUndefined();
      expect(Object.keys(g.dayPlan).sort()).toEqual(['count', 'every_weeks', 'mode', 'start', 'title', 'weekdays']);
      expect(g.dayPlan.count).toBe(r.training);
      expect(g.dayPlan.start).toBe(addDays(START, r.prep));
      // الأيام كما يكتبها مولد الأيام: مرتبة، بعد التهيئة، داخل الدفعة
      const t = daysOf(g);
      expect(t).toHaveLength(r.training);
      expect([...t].sort()).toEqual(t);
      expect(t[0] >= addDays(START, r.prep)).toBe(true);
      expect(t[t.length - 1] <= g.end).toBe(true);
      expect(Object.keys(g.columns).sort()).toEqual(['content_level', 'ends_on', 'focus', 'level_mode', 'project_mode', 'stage_modes', 'starts_on']);
      const errs = journeyCoherence(planStages(STAGES, g.schedule), REQS).filter((x) => x.level === 'error');
      expect(errs).toEqual([]);
      expect(g.summary).toMatch(/التسليم/);
      expect(g.summary).not.toMatch(/[-–—]/);
      expect(g.summary).not.toMatch(/الكوتش/);
    });
  }
  it('شهر: يومان متتاليان كل أسبوعين', () => {
    const g = gen({ days: 30 });
    expect(g.dayPlan.weekdays).toHaveLength(2);
    expect(daysOf(g)).toEqual(['2027-01-06', '2027-01-07', '2027-01-20', '2027-01-21']);
    expect(g.summary).toMatch(/يومين كل أسبوعين/);
  });
  it('3 أشهر: كل أسبوعين يوم الأحد', () => {
    const g = gen({ days: 90 });
    expect(g.dayPlan).toMatchObject({ weekdays: [0], every_weeks: 2, count: 6 });
    const t = daysOf(g);
    expect(t[0]).toBe('2027-01-10');
    for (const d of t) expect(new Date(`${d}T00:00:00Z`).getUTCDay()).toBe(0);
    expect(g.summary).toMatch(/كل أسبوعين/);
  });
  it('تاريخ نهاية بدل المدة', () => {
    const g = gen({ end: '2027-03-02' });
    expect(g.days).toBe(59);
    expect(g.end).toBe('2027-03-02');
  });
});

describe('الحدود', () => {
  it('أقل من 3 أسابيع: صيغة مكثفة بلا وثيقة، والتقييم الختامي يقوم مقامها', () => {
    const g = gen({ days: 14 });
    expect(g.ok).toBe(true);
    expect(g.intensive).toBe(true);
    expect(g.warnings.find((w) => w.code === 'intensive').msg).toMatch(/التقييم الختامي/);
    expect(g.schedule.project).toEqual({ off: true });
    expect(g.summary).toMatch(/بلا وثيقة/);
    expect(g.dayPlan.count).toBe(3);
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
  it('جهة: المجموعات من عدد المشاركين', () => {
    expect(gen({ days: 90, participants: 60 }).groups).toBe(3);
    expect(gen({ days: 90, participants: 60 }).columns).toMatchObject({ focus: null, level_mode: 'mixed', project_mode: 'individual' });
  });
  it('ذاتي: ورش أونلاين متباعدة', () => {
    const g = gen({ days: 180, type: 'self' });
    expect(g.dayPlan).toMatchObject({ count: 6, mode: 'online', title: 'الورشة الشهرية' });
    expect(g.dayPlan.every_weeks).toBeGreaterThanOrEqual(3);
    expect(g.groups).toBe(1);
  });
  it('مبادرة: المحور مبادرة ومستوى مبتدئ موحد ووثيقة جماعية وأونلاين', () => {
    const g = gen({ days: 90, type: 'initiative' });
    expect(g.columns).toMatchObject({ focus: 'initiative', level_mode: 'uniform', content_level: 'beginner', project_mode: 'group' });
    expect(g.columns.stage_modes.project).toBe('groups');
    expect(g.dayPlan.mode).toBe('online');
  });
});

describe('الثبات و«متقدم» بثلاثة أسئلة', () => {
  it('المدخلات نفسها تعطي الخطة نفسها، وأيامها نفسها', () => {
    for (const D of [30, 90, 365]) {
      const a = gen({ days: D, advanced: { weekdays: [0, 2] } });
      const b = gen({ days: D, advanced: { weekdays: [0, 2] } });
      expect(a).toEqual(b);
      expect(daysOf(a)).toEqual(daysOf(b));
    }
  });
  it('لا تاريخ في أي قيمة من الخطة إلا نوافذ المراحل والبداية والنهاية', () => {
    const g = gen({ days: 180 });
    const { plan: _p, schedule: _s, start: _a, end: _b, columns: _c, template: _t, inputs: _i, edit: _e, dayPlan, ...rest } = g;
    expect(JSON.stringify(rest)).not.toMatch(DATE);
    const { start: _ds, ...dp } = dayPlan;
    expect(JSON.stringify(dp)).not.toMatch(DATE);
  });
  it('ثلاثة أسئلة وحدها: أيام التدريب وأيام الأسبوع والنمط، وما عداها يسقط', () => {
    const c = cleanJourneyInputs({ advanced: { trainingDays: 9, weekdays: [2, 0, 2], mode: 'online', silenceDays: 5, coachingMin: 4, holidays: ['2027-01-10'], capacity: 30, time: '10:00', level: 'advanced', document: { on: true } } });
    expect(c.advanced).toEqual({ trainingDays: 9, weekdays: [0, 2], mode: 'online' });
    const g = gen({ days: 90, advanced: { trainingDays: 9, weekdays: [0, 2], mode: 'online' } });
    expect(g.dayPlan).toMatchObject({ count: 9, weekdays: [0, 2], mode: 'online' });
    for (const d of daysOf(g)) expect([0, 2]).toContain(new Date(`${d}T00:00:00Z`).getUTCDay());
    expect(g.columns.delivery_journey).toBeUndefined();
  });
  it('عدد المشاركين لا يُحفظ في القالب', () => {
    const g = gen({ days: 90, participants: 80 });
    expect(g.template).toMatchObject({ name: 'journey-gen', version: 1 });
    expect(g.template.inputs.participants).toBeUndefined();
    expect(cleanJourneyInputs({ participants: 'x' }).participants).toBe(25);
  });
  it('أيام التدريب لا تتجاوز سقفها 12', () => {
    expect(cleanJourneyInputs({ advanced: { trainingDays: 20 } }).advanced.trainingDays).toBeUndefined();
    expect(cleanJourneyInputs({ advanced: { trainingDays: 12 } }).advanced.trainingDays).toBe(12);
  });
});

describe('حماية الجاري', () => {
  it('ما بدأ أو ثُبّت أو أُوقف لا يمسه المولد، والبداية تبقى', () => {
    const cohort = { starts_on: '2026-11-01', ends_on: '2027-01-29', schedule: { support: { start: '2027-01-01', end: '2027-01-29' } } };
    const g = generateJourney({ start: '2027-02-01', days: 120, type: 'org' }, { stages: STAGES, requirements: REQS, cohort, today: '2026-12-01' });
    expect(g.ok).toBe(true);
    expect(g.started).toBe(true);
    expect(g.start).toBe('2026-11-01');
    expect(g.columns.starts_on).toBeUndefined();
    expect(g.warnings.map((w) => w.code)).toEqual(expect.arrayContaining(['start_kept', 'kept']));
    expect(g.schedule.support).toEqual({ start: '2027-01-01', end: '2027-01-29' });
    for (const k of ['profile', 'assessment', 'approval']) expect(g.edit.days[k]).toBeUndefined();
  });
  it('الدفعة الجارية: نوع المشروع والتركيز والمستوى ونمط الوثيقة تبقى', () => {
    const cohort = { starts_on: '2026-11-01', ends_on: '2027-01-29', project_mode: 'group', focus: 'initiative', stage_modes: { project: 'groups' }, schedule: {} };
    const g = generateJourney({ start: '2026-11-01', days: 120, type: 'org' }, { stages: STAGES, requirements: REQS, cohort, today: '2026-12-01' });
    for (const k of ['project_mode', 'focus', 'level_mode', 'content_level', 'stage_modes', 'starts_on']) expect(g.columns[k]).toBeUndefined();
  });
  it('«أعد توزيع ما لم يبدأ»: ما مضى أو فيه حضور يبقى بموعده، والباقي من الغد بمفاتيحه، ولا حذف', () => {
    const now = Date.parse('2026-12-01T09:00:00Z');
    const g = generateJourney({ start: '2026-11-01', days: 120, type: 'org' }, { stages: STAGES, requirements: REQS, cohort: { starts_on: '2026-11-01' }, today: '2026-12-01' });
    const gin = cleanGenerator(daysBody(g.dayPlan, { cohortId: 'c', requirementId: 'r', groupId: 'g' }));
    const existing = [
      { id: 'a', day_key: 'يوم 1', starts_at: '2026-11-08T06:00:00.000Z', ends_at: '2026-11-08T12:00:00.000Z', active: true },
      { id: 'b', day_key: 'يوم 2', starts_at: '2026-11-22T06:00:00.000Z', ends_at: '2026-11-22T12:00:00.000Z', active: true },
      { id: 'c', day_key: 'يوم 3', starts_at: '2026-12-20T06:00:00.000Z', ends_at: '2026-12-20T12:00:00.000Z', active: true },
      { id: 'd', day_key: 'يوم 4', starts_at: '2026-12-25T06:00:00.000Z', ends_at: '2026-12-25T12:00:00.000Z', active: true },
    ];
    const att = { c: 3 };
    const next = redistributeDays(gin, existing, att, now);
    expect(next.map((d) => d.day_key)).not.toContain('يوم 1');
    expect(next.map((d) => d.day_key)).not.toContain('يوم 3');
    expect(next).toHaveLength(gin.count - 3);
    // الموزَّع بعد آخر يوم مقفل
    for (const d of next) expect(Date.parse(d.starts_at)).toBeGreaterThan(Date.parse('2026-12-21T00:00:00Z'));
    const plan = mergeDays(next, existing, att, now);
    expect(plan.find((p) => p.id === 'a').op).toBe('keep');
    expect(plan.find((p) => p.id === 'b').op).toBe('keep');
    expect(plan.find((p) => p.id === 'c').op).toBe('keep');
    expect(plan.find((p) => p.id === 'd').op).toBe('update');
    expect(plan.filter((p) => p.op === 'keep' || p.op === 'update' || p.op === 'create')).toHaveLength(gin.count);
    expect(redistributeDays(gin, existing, att, now)).toEqual(next);
  });
});

describe('الحفظ في الأعمدة القائمة', () => {
  it('identity.template لا يمس ما سواه', () => {
    expect(identityWithTemplate({ program: 'س', color: '#112233' }, { name: 'journey-gen' })).toEqual({ program: 'س', color: '#112233', template: { name: 'journey-gen' } });
  });
  it('قيم الرحلة القديمة في delivery تبقى كما هي عند حفظ نموذج الدفعة', () => {
    const stored = { journey: { silence_days: 7, coaching_min: 2, x: 1 } };
    expect(cleanDelivery(stored, REQS, stored)).toEqual({ journey: { silence_days: 7, coaching_min: 2, x: 1 } });
  });
  it('لا تُقبل قيم رحلة جديدة في delivery (معلّقة بلا قارئ)', () => {
    expect(cleanDelivery({ journey: { silence_days: 7, coaching_min: 2 } }, REQS)).toEqual({});
    expect(cleanDelivery({ journey: { silence_days: 9 } }, REQS, { journey: { silence_days: 7 } })).toEqual({ journey: { silence_days: 7 } });
  });
  it('سجل الخطة يسمي التوليد', () => {
    expect(historyRows([{ id: 'a', action: 'journey.generate', at: '2027-01-01', summary: { changes: [] } }])[0].text).toBe('بُنيت الرحلة آليًا');
  });
});
