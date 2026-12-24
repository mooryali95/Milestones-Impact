// «البرامج والدفعات»: الترتيب والجملة وخط الأشهر (cohort-board.js)، وخط الدفعة من نسختها (cohort-line.js في الخادم)
import { describe, expect, it } from 'vitest';
import { boardSay, inDaysAr, monthsFigure, splitCohorts, startsIn } from './cohort-board.js';
import { cohortLine } from '../../supabase/functions/leaders-api/cohort-line.js';

const T = '2026-12-24';
const c = (id, starts_on, ends_on, o = {}) => ({ id, name: id, status: 'running', starts_on, ends_on, ...o });
const all = [c('late', '2026-02-01', '2026-06-30'), c('b', '2026-10-01', '2027-04-01'), c('next', '2027-01-15', null, { status: 'open' }), c('a', '2026-09-10', '2027-03-01'),
  c('open', null, null, { is_default: true, status: 'open' }), c('shut', '2026-11-01', '2027-02-01', { status: 'closed' }), c('far', '2027-05-01', '2027-08-01', { status: 'planned' })];

describe('ترتيب الدفعات', () => {
  const s = splitCohorts(all, T);
  it('الجارية بأقربها نهاية، ثم القادمة بأقربها بداية، ثم ما بلا موعد؛ والمغلقة والمنتهية وحدها', () => {
    expect(s.current.map((x) => x.id)).toEqual(['a', 'b', 'next', 'far', 'open']);
    expect(s.past.map((x) => x.id)).toEqual(['late', 'shut']);
    expect([s.running.length, s.next.id]).toEqual([2, 'next']);
  });
  it('الجملة بالمعدود العربي وباسم القادمة، ولا تعد المفتوحة بلا تاريخ «تسير»', () => {
    const say = (running, next) => boardSay({ programs: 1, cohorts: 9, running: Array(running).fill({}), next });
    expect(say(2, s.next)).toBe('دفعتان تسيران الآن، و«next» تبدأ 15 يناير');
    expect([say(0), say(1), say(3), say(11)]).toEqual(['لا دفعة تسير الآن', 'دفعة واحدة تسير الآن', '3 دفعات تسير الآن', '11 دفعة تسير الآن']);
    expect([boardSay({ programs: 0, cohorts: 0, running: [] }), boardSay({ programs: 1, cohorts: 0, running: [] })]).toEqual(['ابدأ ببناء برنامجك الأول', 'لا دفعات بعد']);
  });
  it('الأيام حتى البداية', () => {
    expect([startsIn(all[2], T), startsIn(all[1], T), startsIn(all[4], T)]).toEqual([22, null, null]);
    expect([1, 2, 5, 22].map(inDaysAr)).toEqual(['تبدأ غدًا', 'تبدأ بعد يومين', 'تبدأ بعد 5 أيام', 'تبدأ بعد 22 يومًا']);
  });
});

describe('خط الأشهر', () => {
  it('من شهر أقدم بداية إلى شهر أبعد نهاية، والذهبي إلى اليوم، والمحطة ممتلئة بعد انتهائها ونصف في وقتها', () => {
    const line = { end: '2027-02-28', marks: [{ from: '2026-09-10', to: '2026-10-09', title: 'أ' }, { from: '2026-12-01', to: '2027-01-10', title: 'ب' }, { from: '2027-01-11', to: '2027-02-28', title: 'ج' }] };
    const f = monthsFigure([{ ...all[3], line }], T);
    expect(f.months.map((m) => m.label)).toEqual(['سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر', 'يناير', 'فبراير', 'مارس']);
    expect(f.rows[0].marks.map((m) => m.state)).toEqual(['full', 'half', 'empty']);
    expect(f.rows[0].s + f.rows[0].g).toBeCloseTo(f.now, 1);
  });
  it('بلا دفعة مؤرخة لا خط، والطويلة لا تضغط غيرها، والقادمة بلا ذهبي', () => {
    expect(monthsFigure([all[4]], T)).toBe(null);
    const f = monthsFigure([c('x', '2024-01-01', '2029-01-01'), all[2]], T);
    expect(f.months.length).toBeLessThanOrEqual(17);
    expect(f.rows[1].g).toBe(0);
  });
});

describe('خط الدفعة من نسختها المثبتة', () => {
  const stage = (key, duration_days, sort, rules = {}) => ({ key, title_ar: key, duration_days, sort, rules: { mode: 'required', unlock: 'previous', ...rules } });
  const version = { data: { stages: [stage('أ', 10, 1), stage('ب', 20, 2), stage('ج', 30, 3)], requirements: [] } };
  it('مرحلة اليوم ومواعيد المراحل من خطة الدفعة', () => {
    const l = cohortLine({ starts_on: '2026-12-10' }, version, T);
    expect(l.now).toBe('ب');
    expect(l.marks.map((m) => [m.title, m.from])).toEqual([['أ', '2026-12-10'], ['ب', '2026-12-20'], ['ج', '2027-01-09']]);
    expect(l.end).toBe('2027-02-07');
  });
  it('بلا بداية أو نسخة، والمفتوحة على الدوام: لا خط', () => {
    expect([cohortLine({}, version, T), cohortLine({ starts_on: T }, null, T), cohortLine({ starts_on: T, is_default: true }, version, T)]).toEqual([null, null, null]);
  });
});
