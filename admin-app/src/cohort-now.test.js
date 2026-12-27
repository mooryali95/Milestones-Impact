// ملف الدفعة: المحطات والمتابعة والأرقام والقادم والفعل الواحد (cohort-now.js)
import { describe, expect, it } from 'vitest';
import { attention, comingUp, leftAr, mainAct, nobodyIn, remindable, rowAr, soFar, splitDays, stations } from './cohort-now.js';
import { cohortLine } from '../../supabase/functions/leaders-api/cohort-line.js';
import { cohortPlan } from '../../supabase/functions/leaders-api/stage-windows.js';
import { COHORT_TABS, cohortTab, followShow, followStage, tabQuery } from './cohort-journey.js';

const T = '2026-12-24';
const S = (key, title, from, to, here, done, x = {}) => ({ key, title, window: from ? { from, to } : null, here, done, of: 10, off: false, service: false, ...x });
const map = {
  stages: [S('a', 'التدريب', '2026-11-01', '2026-12-10', 2, 8), S('b', 'التوجيه', '2026-12-11', '2026-12-30', 6, 2), S('k', 'الكتاب', '2026-11-01', '2027-02-01', 1, 0), S('v', 'الإرشاد', null, null, 0, 0, { service: true }), S('d', 'الاستشارة', '2026-12-31', '2027-01-14', 0, 0)],
  lanes: { tracks: ['k'] }, cohort: { today_stage: 'b', starts_on: '2026-11-01', is_default: false }, totals: { total: 10 },
};
const M = (id, state, stage_keys, days, x = {}) => ({ id, name: id, state, late: state === 'late', stage_keys, stage: 'التوجيه', days, turns: ['participant'], stuck: [{ needs: 'احضر جلسة' }], progress: 40, attendance: { count: 1, total: 2 }, ...x });
const rows = [M('سارة', 'ontime', ['b'], 6), M('خالد', 'late', ['a'], 20, { stage: 'التدريب' }), M('هند', 'ontime', ['d'], 1), M('نورة', 'ontime', ['b'], 9, { turns: ['expert'] }), M('سعد', 'finished', [], null, { progress: 100 }), M('علي', 'out', [], null)];

describe('محطات الرأس', () => {
  it('ما مضى تم، واليوم الآن، وما بعده بيوم بدايته، بلا خدمة ولا مسار مستمر', () => {
    expect(stations(map, null, T).map((s) => [s.title, s.st, s.note])).toEqual([['التدريب', 'done', '8 من 10'], ['التوجيه', 'now', '2 من 10'], ['الاستشارة', 'next', '31 ديسمبر']]);
  });
  it('قبل قراءة الناس من جدول الدفعة، وبلا جدول من الأعداد وحدها', () => {
    expect(stations(null, { marks: [{ from: '2026-12-01', to: '2026-12-20', title: 'أ' }, { from: '2026-12-21', to: '2027-01-02', title: 'ب' }] }, T).map((s) => s.st)).toEqual(['done', 'now']);
    expect(stations(null, null, T)).toEqual([]);
    const open = { ...map, cohort: { is_default: true }, stages: [S('a', 'أ', null, null, 0, 10), S('b', 'ب', null, null, 3, 2), S('c', 'ج', null, null, 0, 0)] };
    expect(stations(open, null, T).map((s) => [s.st, s.note])).toEqual([['done', '10 من 10'], ['now', '2 من 10'], ['next', '0 من 10']]);
  });
});

describe('من يحتاج النظر', () => {
  it('من لم يجاوز مرحلة اليوم، المتأخر أولًا ثم الأطول، وبلا من تجاوزها أو أتم أو خرج', () => {
    const f = attention(map, rows, T);
    expect([f.title, f.left, leftAr(f.left)]).toEqual(['لم يكتمل التوجيه', 6, 'تنتهي المرحلة بعد 6 أيام']);
    expect(f.rows.map((m) => m.id)).toEqual(['خالد', 'نورة', 'سارة']);
    expect(remindable(f.rows)).toEqual(['خالد', 'سارة']);
    expect(rowAr(f.rows[0], f.stage)).toEqual({ needs: 'احضر جلسة', where: 'التدريب', since: 'منذ 20 يومًا' });
    expect(rowAr(f.rows[1], f.stage).where).toBe('');
  });
  it('الدفعة المفتوحة وما بعد نهاية الجدول: المتأخرون وحدهم', () => {
    for (const cohort of [{ is_default: true, today_stage: 'b' }, { today_stage: null, starts_on: '2026-11-01' }]) {
      const f = attention({ ...map, cohort }, rows, T);
      expect([f.kind, f.rows.map((m) => m.id)]).toEqual(['late', ['خالد']]);
    }
  });
});

describe('لا أحد في الرحلة', () => {
  it('كل من فيها منسحب أو موقوف: جملة تقول ذلك، وفيها أحد أو أتمها أحد: لا شيء', () => {
    expect(nobodyIn([M('أ', 'out', [], null), M('ب', 'out', [], null)])).toBe('لا أحد في رحلة هذه الدفعة الآن. من فيها حالته «منسحب» أو «موقوف».');
    expect(nobodyIn([])).toBe('لا أحد في رحلة هذه الدفعة الآن.');
    expect([nobodyIn(rows), nobodyIn([M('أ', 'finished', [], null)])]).toEqual(['', '']);
  });
});

describe('الدفعة حتى الآن', () => {
  it('ثلاثة أرقام من الصفوف نفسها، وما لا بيانات له لا يظهر', () => {
    expect(soFar(rows).map((x) => [x.key, x.n])).toEqual([['attend', 50], ['progress', 52], ['ontime', 3]]);
    expect(soFar([M('أ', 'finished', [], null, { attendance: null, progress: null })]).map((x) => x.key)).toEqual(['finished']);
    expect(soFar([M('أ', 'out', [], null)])).toEqual([]);
  });
});

describe('القادم والمواعيد', () => {
  const now = Date.parse('2026-12-24T09:00:00Z');
  const ses = [
    { id: 's1', title_ar: 'توجيه جماعي', starts_at: '2026-12-24T16:00:00Z', ends_at: '2026-12-24T17:00:00Z', mode: 'online' },
    { id: 's2', title_ar: 'ورشة', starts_at: '2027-01-05T07:00:00Z', ends_at: '2027-01-05T09:00:00Z', mode: 'in_person', location_ar: 'المقر' },
    { id: 's3', title_ar: 'ملغاة', starts_at: '2026-12-26T07:00:00Z', ends_at: '2026-12-26T09:00:00Z', active: false },
    { id: 's4', title_ar: 'بلا موعد', starts_at: null, ends_at: null },
    { id: 's5', title_ar: 'مضت', starts_at: '2026-12-01T07:00:00Z', ends_at: '2026-12-01T09:00:00Z' },
  ];
  it('الجلسات ونهاية مرحلة اليوم وبداية ما بعدها بترتيبها', () => {
    expect(comingUp({ sessions: ses, map, today: T, now }).map((x) => [x.when, x.title])).toEqual([['اليوم', 'توجيه جماعي'], ['30 ديسمبر', 'نهاية التوجيه'], ['31 ديسمبر', 'بداية الاستشارة'], ['5 يناير', 'ورشة']]);
    expect(comingUp({ sessions: ses, map, today: T, now })[0].sub).toBe('7:00 م، عن بعد');
  });
  it('القادمة بأقربها، وبلا موعد، وما مضى', () => {
    const g = splitDays(ses, now);
    expect([g.next, g.undated, g.past].map((x) => x.map((s) => s.id))).toEqual([['s1', 's3', 's2'], ['s4'], ['s5']]);
  });
  it('الجلسة الجارية تبقى في القادمة حتى تنتهي، ثم تمضي', () => {
    const run = [{ id: 'r', starts_at: '2026-12-24T08:55:00Z', ends_at: '2026-12-24T12:00:00Z' }];
    expect(splitDays(run, now)).toMatchObject({ next: [{ id: 'r' }], past: [] });
    expect(splitDays(run, Date.parse('2026-12-24T12:00:00Z'))).toMatchObject({ next: [], past: [{ id: 'r' }] });
  });
});

// «نهاية التدريب» كانت تُرى في «القادم» بعد يومها في «الرحلة» بيوم حين تتداخل نافذتان في البيانات: المصدر واحد ونهايته يومها الأخير
describe('يوم نهاية المرحلة واحد في «القادم» و«الرحلة»', () => {
  const stages = [['a', 4], ['b', 10], ['t', 42], ['d', 27]].map(([key, days], i) => ({ id: key, key, title_ar: key === 't' ? 'التدريب' : key, sort: i, active: true, mode: 'required', plan: { days }, duration_days: days }));
  const cohort = { id: 'c1', starts_on: '2026-11-10', schedule: Object.fromEntries(stages.map((s) => [s.key, { days: s.duration_days }])) };
  const plan = cohortPlan(stages, cohort);
  it('آخر يوم شامل، وما بعدها يبدأ في اليوم التالي، من الخريطة ومن خط الدفعة معًا', () => {
    expect(plan.windows.t).toMatchObject({ from: '2026-11-24', to: '2027-01-04' });
    const pick = (x) => comingUp({ ...x, today: T }).map((e) => [e.title, e.at, e.when]);
    const m = { cohort: { is_default: false }, lanes: { tracks: [] }, stages: stages.map((s) => ({ key: s.key, title: s.title_ar, window: plan.windows[s.key] })) };
    const want = [['نهاية التدريب', '2027-01-04', '4 يناير'], ['بداية d', '2027-01-05', '5 يناير']];
    expect(pick({ map: m })).toEqual(want);
    expect(pick({ line: cohortLine(cohort, { data: { stages, requirements: [] } }, T) })).toEqual(want);
  });
});

describe('الفعل الواحد في الرأس', () => {
  const focus = attention(map, rows, T);
  it('الإعداد قبل البداية، ثم الاعتماد، ثم التذكير، ولا فعل لمن يطّلع', () => {
    expect(mainAct({ canWrite: true, missing: 2, members: 0, started: false, pending: 3, focus }).key).toBe('setup');
    expect(mainAct({ canWrite: true, missing: 1, members: 9, pending: 3, focus }).label).toBe('اعتمد 3 ينتظرون');
    expect(mainAct({ canWrite: true, missing: 1, members: 9, focus })).toEqual({ key: 'remind', ids: ['خالد', 'سارة'], label: 'ذكّر 2 لم يكملوا التوجيه' });
    expect(mainAct({ canWrite: true, missing: 1, members: 9, focus: { rows: [] } }).key).toBe('setup');
    expect(mainAct({ canWrite: true, members: 9, focus: { rows: [] } })).toBe(null);
    expect(mainAct({ canWrite: false, missing: 1, members: 0, focus })).toBe(null);
  });
  it('التذكير بحد الدفعة الواحدة', () => {
    const many = { ...focus, rows: Array.from({ length: 80 }, (_, i) => M(`م${i}`, 'late', ['b'], 5)) };
    expect(mainAct({ canWrite: true, members: 80, focus: many, max: 50 }).ids).toHaveLength(50);
  });
});

describe('التبويبات في العنوان', () => {
  it('المتابعة هي الأصل، والروابط القديمة تفتح المشاركين بفلترها', () => {
    expect(COHORT_TABS.map(([, l]) => l)).toEqual(['المتابعة', 'المشاركون', 'المواعيد', 'الفريق', 'الرحلة', 'الإعداد']);
    expect(['', 'view=x', 'view=follow&stage=b', 'view=follow&show=late', 'view=journey'].map(cohortTab)).toEqual(['now', 'now', 'follow', 'follow', 'journey']);
    expect([followStage('view=follow&stage=b'), followShow('view=follow&show=late'), followStage('view=team&stage=b')]).toEqual(['b', 'late', '']);
    expect([tabQuery('now'), tabQuery('follow', 'b'), tabQuery('setup')]).toEqual(['', 'view=follow&stage=b', 'view=setup']);
  });
});
