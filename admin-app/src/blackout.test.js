// الأيام المحجوبة (blackout.js): التنظيف والعد والاقتراح بأم القرى، وتوزيع السبرنتات والأيام حولها بلا حضور فيها ولا نهاية سبرنت،
// وبلا أي تغيير حين لا تتقاطع مع المدة
import { blockedNotes } from './cohort-journey.js';
import { describe, expect, it } from 'vitest';
import fx from '../../leaders-app/src/sprint.fixture.json';
import { sprintProgram } from '../../supabase/functions/leaders-api/sprint-template.js';
import { generateJourney } from '../../supabase/functions/leaders-api/journey-gen.js';
import { SPRINT_DAYS_MIN, suggestDays } from '../../supabase/functions/leaders-api/cohort-plan.js';
import { addDays, daysBetween } from '../../supabase/functions/leaders-api/milestones.js';
import { blockedConflicts, conflictAr, generateDays, placeDays, riyadhDayOf, sprintGroupPlan } from '../../supabase/functions/leaders-api/nadwa-days.js';
import { BLACKOUT_MAX, blockedAt, blockedDays, cleanRanges, freeBetween, freeEnd, hijriBreaks } from '../../supabase/functions/leaders-api/blackout.js';
import { cleanGroup, resolveSettings } from '../../supabase/functions/leaders-api/settings.js';

const make = (count) => {
  const p = sprintProgram({ source: { stages: fx.stages, requirements: fx.requirements, milestones: [] }, library: { modules: fx.modules, models: fx.models, labs: fx.labs }, loads: fx.loads, stamp: 't', count });
  return { ...p, requirements: p.requirements.map((r, i) => ({ ...r, id: `r${i}` })) };
};
const TODAY = '2026-12-22';
const RANGES = hijriBreaks('2027-01-01', '2028-12-31');
const run = (p, inputs, blocked, cohort = {}, today = TODAY) => generateJourney(inputs, { stages: p.stages, requirements: p.requirements, cohort, today, blocked });
const spr = (g) => g.plan.stages.filter((s) => /^sp-t-\d+$/.test(s.key) && !s.off);
const work = (s) => s.days - blockedDays(s.from, s.to, RANGES);

describe('القائمة', () => {
  it('تنظيفها: مرتبة، وكل خطأ باسم فترته', () => {
    const a = { title: ' ب ', from: '2027-05-01', to: '2027-05-03' }, b = { title: 'أ', from: '2027-02-01', to: '2027-02-02' };
    expect(cleanRanges([a, b]).value).toEqual([b, { ...a, title: 'ب' }]);
    expect(cleanRanges([]).value).toEqual([]);
    for (const [x, re] of [[{ ...b, title: '' }, /اسم/], [{ ...b, to: '' }, /«أ»/], [{ ...b, to: '2027-01-01' }, /قبل بدايتها/], [{ ...b, from: '2027-02-31' }, /«أ»/], [{ ...b, to: '2027-08-01' }, /أطول/]]) expect(cleanRanges([x]).error).toMatch(re);
    expect(cleanRanges(Array(BLACKOUT_MAX + 1).fill(b)).error).toBeTruthy();
    expect(cleanRanges('x').error).toBeTruthy();
  });
  it('إعداد: فارغ افتراضيًا، ويُحفظ مرتبًا، والتالف يعود فارغًا', () => {
    expect(resolveSettings([]).blackout.ranges).toEqual([]);
    expect(cleanGroup('blackout', { ranges: RANGES }).value.ranges).toEqual(RANGES);
    expect(cleanGroup('blackout', { ranges: [{ title: 'س' }] }).ok).toBe(false);
    expect(resolveSettings([{ key: 'blackout', value: { ranges: [{ title: 'س' }] } }]).blackout.ranges).toEqual([]);
  });
  it('العد: لا يوم مرتين في فترتين متداخلتين، وأيام العمل بينهما', () => {
    const two = [{ title: 'أ', from: '2027-02-05', to: '2027-02-10' }, { title: 'ب', from: '2027-02-08', to: '2027-02-12' }];
    expect(blockedDays('2027-02-01', '2027-02-28', two)).toBe(8);
    expect(blockedDays('2027-02-09', '2027-02-09', two)).toBe(1);
    expect(blockedDays('2027-03-01', '2027-03-09', two)).toBe(0);
    expect(freeBetween('2027-02-04', '2027-02-14', two)).toBe(2);
    expect(freeBetween('2027-02-14', '2027-02-04', two)).toBe(-2);
    expect(freeEnd('2027-02-04', 2, two)).toBe('2027-02-13');
    expect(freeEnd('2027-02-01', 2, two)).toBe('2027-02-02');
  });
  it('الاقتراح: رمضان والعيدان لكل سنة بتواريخ متصلة', () => {
    expect(RANGES.map((r) => r.title)).toEqual(['رمضان 1448', 'عيد الفطر 1448', 'عيد الأضحى 1448', 'رمضان 1449', 'عيد الفطر 1449', 'عيد الأضحى 1449']);
    expect(RANGES[0]).toEqual({ title: 'رمضان 1448', from: '2027-02-08', to: '2027-03-08' });
    expect(RANGES[1].from).toBe(addDays(RANGES[0].to, 1));
    expect(cleanRanges(RANGES).value).toEqual(RANGES);
  });
});

describe('التوزيع حولها', () => {
  for (const count of [3, 5, 8]) {
    const p = make(count);
    // المدة تبدأ قبل رمضان بمسافات مختلفة: يقع في أول سبرنت وفي وسطها وعند الختام وبعده
    for (const start of ['2026-12-27', '2027-01-03', '2027-01-17', '2027-01-31', '2027-02-08', '2027-02-21', '2027-03-14']) for (const days of [90, 120, 180]) {
      it(`${count} في ${days} يومًا من ${start}`, () => {
        const g = run(p, { start, days }, RANGES);
        expect(g.ok, g.error?.msg).toBe(true);
        const s = spr(g), end = g.plan.stages.find((x) => x.key === 'sp-t-end');
        expect(s).toHaveLength(count);
        s.slice(1).forEach((x, i) => expect(x.from).toBe(addDays(s[i].to, 1)));
        for (const x of [...s, end]) expect(blockedAt(x.to, RANGES), `${x.key} ${x.from} ${x.to}`).toBeNull();
        expect(end.from).toBe(addDays(s.at(-1).to, 1));
        expect(end.days, `${end.from} ${end.to}`).toBe(1);
        expect(end.to <= g.end, `${end.to} ${g.end}`).toBe(true);
        // أيام العمل متقاربة ولا تقل عن الحد، والأخير يختلف أيامًا ليقع الختام في يوم عمل
        const w = s.map(work);
        expect(Math.min(...w)).toBeGreaterThanOrEqual(SPRINT_DAYS_MIN);
        expect(Math.max(...w.slice(0, -1)) - Math.min(...w.slice(0, -1)), w.join()).toBeLessThanOrEqual(1);
        expect(Math.abs(w.at(-1) - w[0]), w.join()).toBeLessThanOrEqual(8);
        placeDays(g.dayPlan, { blocked: RANGES }).forEach((r, i) => {
          expect(r.missing, g.dayPlan[i].stage_title).toBe(0);
          for (const d of r.dates) { expect(blockedAt(d, RANGES)).toBeNull(); expect(d >= g.dayPlan[i].from && d <= g.dayPlan[i].to).toBe(true); }
        });
        expect(g.warnings.some((x) => ['overflow', 'no_day'].includes(x.code)), JSON.stringify(g.warnings)).toBe(false);
        expect(g.warnings.some((x) => x.code === 'blocked')).toBe(true);
      });
    }
  }
  it('بلا تقاطع: الخطة نفسها حرفيًا، وبلا قائمة محفوظة يُقال إن رمضان في المدة ولا يتغير شيء', () => {
    const p = make(5), at = { start: '2027-08-01', days: 90 };
    expect(run(p, at, RANGES)).toEqual(run(p, at));
    const plain = run(p, { start: '2027-01-03', days: 90 }), asked = run(p, { start: '2027-01-03', days: 90 }, []);
    expect(asked.schedule).toEqual(plain.schedule);
    expect(asked.warnings.filter((w) => w.code === 'blocked_unset')).toHaveLength(1);
    expect(asked.warnings.find((w) => w.code === 'blocked_unset').msg).toContain('رمضان 1448');
    expect(plain.warnings.some((w) => w.code.startsWith('blocked'))).toBe(false);
  });
  it('التنبيه يقول ما حُجب وما بقي، ثابتًا لا يطلب مدة بعد مدة، وبلا سبرنتات لا يعد بما لا يحرسه', () => {
    const p = make(5), msg = (days) => run(p, { start: '2027-01-03', days }, RANGES).warnings.find((w) => w.code === 'blocked').msg;
    expect(msg(90)).toBe('«رمضان 1448» و«عيد الفطر 1448» داخل المدة: 33 يومًا بلا حضور ولا نهاية سبرنت. الباقي 57 يومًا، فإن قلّت فأطل المدة');
    expect(msg(123)).toContain('الباقي 90 يومًا');
    const old = generateJourney({ start: '2027-01-10', days: 60 }, { stages: fx.stages, requirements: fx.requirements, cohort: {}, today: TODAY, blocked: RANGES });
    expect(old.warnings.find((w) => w.code === 'blocked').msg).toMatch(/بلا حضور\. /);
  });
  it('محجوب يبدأ قبل نهاية الدفعة بأيام: التجاوز داخله تجاوز، فلا تُعصر السبرنتات ولا يُقدَّم الختام', () => {
    const p = make(3), at = { start: '2027-09-26', days: 127, type: 'org', participants: 20 };
    const g = run(p, at, RANGES), o = run(p, at);
    const day = (x) => x.plan.stages.find((s) => s.key === 'sp-t-end').to;
    expect(Math.abs(daysBetween(day(o), day(g)))).toBeLessThanOrEqual(7);
    expect(spr(g).every((s) => s.days > 25)).toBe(true);
  });
  it('فترة من يوم واحد تلاصق ما قبلها: لا ينتهي فيها سبرنت', () => {
    const B = [...RANGES, { title: 'إجازة', from: '2027-03-13', to: '2027-03-13' }];
    for (const c of [3, 4, 5]) for (let d = 70; d < 100; d++) {
      const g = run(make(c), { start: '2026-12-25', days: d }, B);
      if (g.ok) for (const s of spr(g)) expect(blockedAt(s.to, B), `${c} ${d} ${s.key} ${s.to}`).toBeNull();
    }
  });
  it('أقصر مدة في الرفض تُقبل كما هي، وما دونها بيوم يُرفض', () => {
    for (const [c, start, days] of [[4, '2028-01-13', 26], [3, '2028-01-24', 32], [8, '2027-02-01', 30]]) {
      const m = run(make(c), { start, days }, RANGES).error.min_days;
      expect(run(make(c), { start, days: m }, RANGES).ok, `${start} ${m}`).toBe(true);
      expect(run(make(c), { start, days: m - 1 }, RANGES).ok).toBe(false);
    }
  });
  it('مدة أقصر من أن تسع الرحلة: أقصر مدة تُحسب بأيام العمل وتصح', () => {
    const p = make(8);
    const g = run(p, { start: '2027-02-08', days: 40 }, RANGES);
    expect(g.ok).toBe(false);
    expect(run(p, { start: '2027-02-08', days: g.error.min_days }, RANGES).ok).toBe(true);
  });
  it('دفعة جارية: ما بدأ يبقى كما هو، وما بعده يتخطى رمضان. و«اقترح مددًا» بالقائمة نفسها', () => {
    const p = make(5);
    const g = run(p, { start: '2027-01-03', days: 120 });
    const cohort = { starts_on: '2027-01-03', ends_on: g.end, schedule: g.schedule };
    const now = spr(g)[1].from;
    const r = run(p, { days: 120 }, RANGES, cohort, now);
    expect(spr(r).slice(0, 2).map((s) => [s.from, s.to])).toEqual(spr(g).slice(0, 2).map((s) => [s.from, s.to]));
    for (const s of spr(r).slice(2)) expect(blockedAt(s.to, RANGES)).toBeNull();
    const live = p.stages.filter((s) => s.active !== false).sort((a, b) => a.sort - b.sort);
    expect(suggestDays(live, '2027-08-01', '2027-10-29', {}, RANGES)).toEqual(suggestDays(live, '2027-08-01', '2027-10-29', {}));
    expect(suggestDays(live, '2027-01-03', '2027-05-02', {}, RANGES)).not.toEqual(suggestDays(live, '2027-01-03', '2027-05-02', {}));
  });
});

describe('الأيام', () => {
  const g = { start: '2027-02-01', weekdays: [1], count: 3, time: '09:00', minutes: 60, mode: 'online', goals: [], title: 'يوم' };
  it('المولد يتخطاها إلى ما بعدها بالعدد نفسه', () => {
    expect(generateDays({ ...g, blocked: RANGES }).map((d) => riyadhDayOf(d.starts_at))).toEqual(['2027-02-01', '2027-03-15', '2027-03-22']);
    expect(generateDays(g)).toEqual(generateDays({ ...g, blocked: [] }));
  });
  it('يوم قائم داخلها يُنقل إلى خارجها في نافذته', () => {
    const item = { requirement_id: 'r', stage_key: 's', stage_title: 'س', title: 'يوم', from: '2027-02-01', to: '2027-03-20', count: 1, minutes: 60, mode: 'online', sprint: true };
    const day = { id: 'd', requirement_id: 'r', day_key: 'يوم 1', starts_at: '2027-02-15T06:00:00Z', ends_at: '2027-02-15T07:00:00Z', mode: 'online', active: true };
    const [r] = sprintGroupPlan([item], [day], { now: Date.parse('2027-01-01'), blocked: RANGES });
    expect(r.plan).toHaveLength(1);
    expect(r.plan[0].op).toBe('update');
    expect(blockedAt(riyadhDayOf(r.plan[0].day.starts_at), RANGES)).toBeNull();
    expect(daysBetween(item.from, riyadhDayOf(r.plan[0].day.starts_at))).toBeGreaterThanOrEqual(0);
  });
  it('وضع يوم فيها باليد تعارض يسمي الفترة، والملغى لا يتعارض', () => {
    const d = { starts_at: '2027-03-08T20:00:00Z', ends_at: '2027-03-08T22:00:00Z' };
    const [c] = blockedConflicts({ ...d, starts_at: '2027-03-08T06:00:00Z' }, RANGES);
    expect([c.kind, c.title]).toEqual(['blocked', 'رمضان 1448']);
    expect(conflictAr(c, () => 'الاثنين')).toBe('الاثنين داخل «رمضان 1448» من الأيام المحجوبة');
    expect(blockedConflicts({ ...d, active: false }, RANGES)).toEqual([]);
    expect(blockedConflicts({ starts_at: '2027-04-08T06:00:00Z', ends_at: '2027-04-08T07:00:00Z' }, RANGES)).toEqual([]);
  });
});

describe('تنبيه الرحلة المحفوظة (blockedNotes)', () => {
  const stages = [{ key: 's1', title_ar: 'الجدوى', sort: 1, active: true, phase: 'qualification', duration_days: 14, rules: { sprint: {} } }, { key: 's2', title_ar: 'البناء', sort: 2, active: true, phase: 'qualification', duration_days: 14, rules: { sprint: {} } }];
  const cohort = { id: 'c', starts_on: '2027-01-26', schedule: {} };
  const blocked = [{ title: 'رمضان 1448', from: '2027-02-08', to: '2027-03-08' }];
  // 22:00 بتوقيت غرينتش في 7 فبراير هو 8 فبراير في الرياض
  const sessions = [{ id: 'x', title_ar: 'اليوم الحي', starts_at: '2027-02-07T22:00:00Z', active: true }, { id: 'y', starts_at: '2027-02-10T06:00:00Z', active: false }];
  it('نهاية سبرنت ويوم حضور داخل المحجوب يُذكران، بتوقيت الرياض، والموقوف لا', () => {
    const r = blockedNotes({ stages, sessions, cohort, blocked, today: '2026-12-22' });
    expect(r.map((x) => x.key)).toEqual(['s:s1', 's:s2', 'd:x']);
    expect(r[0].text).toContain('«الجدوى»');
    expect(r[2].text).toContain('«رمضان 1448»');
  });
  it('لا تنبيه بلا قائمة، ولا لما مضى، ولا لدفعة مغلقة أو بلا تاريخ', () => {
    expect(blockedNotes({ stages, sessions, cohort, blocked: [], today: '2026-12-22' })).toEqual([]);
    expect(blockedNotes({ stages, sessions, cohort, blocked, today: '2027-04-01' })).toEqual([]);
    for (const c of [{ ...cohort, status: 'closed' }, { ...cohort, starts_on: null }, { ...cohort, is_default: true }]) expect(blockedNotes({ stages, sessions, cohort: c, blocked, today: '2026-12-22' })).toEqual([]);
  });
});
