// مولد الرحلة لبرنامج السبرنتات: المدة على السبرنتات أيًا كان عددها، ويوم الختام بعد آخرها، والأثر بعده، وكل يوم حضور داخل
// نافذة مرحلته وفي يوم عمل. وبرنامج بلا سبرنتات: الناتج كما كان ومعه تنبيه وحده. وإيقاف سبرنت في دفعة، وتوزيع مدده
import { describe, expect, it } from 'vitest';
import fx from '../../leaders-app/src/sprint.fixture.json';
import { sprintProgram } from '../../supabase/functions/leaders-api/sprint-template.js';
import { generateJourney } from '../../supabase/functions/leaders-api/journey-gen.js';
import { impactLines, planEdit, planImpact, planNotice, planOffBlock, planUpgradeBlock, SPRINT_DAYS_MIN, suggestDays } from '../../supabase/functions/leaders-api/cohort-plan.js';
import { cohortPlan } from '../../supabase/functions/leaders-api/stage-windows.js';
import { addDays, daysBetween } from '../../supabase/functions/leaders-api/milestones.js';
import { daysInWindow, placeDays, sprintDayItems, sprintGroupPlan, sprintSummaryAr } from '../../supabase/functions/leaders-api/nadwa-days.js';

const library = { modules: fx.modules, models: fx.models, labs: fx.labs };
const make = (o = {}) => {
  const p = sprintProgram({ source: { stages: fx.stages, requirements: fx.requirements, milestones: [] }, library, loads: fx.loads, stamp: 't', ...o });
  return { ...p, requirements: p.requirements.map((r, i) => ({ ...r, id: `r${i}` })) };
};
const TODAY = '2026-12-22', START = '2027-01-03';
const wd = (d) => new Date(`${d}T00:00:00Z`).getUTCDay();
const run = (p, inputs, cohort = {}, today = TODAY) => generateJourney({ start: START, ...inputs }, { stages: p.stages, requirements: p.requirements, cohort, today });
const chain = (g) => g.plan.stages.filter((s) => s.lane !== 'service' && !s.off);
const isKey = (k) => /^sp-t-\d+$/.test(k);

describe('توزيع المدة على السبرنتات', () => {
  for (const count of [1, 3, 5, 8]) {
    const p = make({ count });
    for (const days of [30, 90, 180]) {
      it(`${count} في ${days} يومًا`, () => {
        const g = run(p, { days });
        expect(g.ok).toBe(true);
        const rows = chain(g);
        const spr = rows.filter((s) => isKey(s.key));
        const end = rows.find((s) => s.key === 'sp-t-end');
        expect(spr).toHaveLength(count);
        // متتابعة بلا فجوة، متقاربة الطول، ويوم الختام يوم واحد بعد آخرها، والأثر بعده
        spr.slice(1).forEach((s, i) => expect(s.from).toBe(addDays(spr[i].to, 1)));
        const len = spr.map((s) => s.days);
        expect(Math.min(...len)).toBeGreaterThanOrEqual(SPRINT_DAYS_MIN);
        // الأخير قد يقصر أيامًا ليقع الختام في يوم عمل
        expect(Math.max(...len.slice(0, -1), len.at(-1)) - Math.min(...(len.slice(0, -1).length ? len.slice(0, -1) : len))).toBeLessThanOrEqual(1);
        expect(end.days).toBe(1);
        expect(end.from).toBe(addDays(spr.at(-1).to, 1));
        expect(end.to <= g.end).toBe(true);
        const after = rows.slice(rows.indexOf(end) + 1);
        expect(after.length).toBeGreaterThan(0);
        expect(after[0].from).toBe(addDays(end.to, 1));
        // المتابعة داخل المدة كاملة، أو كلها بعد الختام القريب من النهاية بتنبيه يسمي تاريخها
        const out = g.warnings.find((w) => w.code === 'impact_after');
        if (g.plan.end > g.end) { expect(out).toBeTruthy(); expect(daysBetween(end.to, g.end)).toBeLessThanOrEqual(3); }
        else { expect(out).toBeUndefined(); expect(daysBetween(g.plan.end, g.end)).toBeLessThanOrEqual(3); }
        expect(g.warnings.some((w) => ['overflow', 'no_day', 'too_short'].includes(w.code))).toBe(false);

        // لكل نشاط حضور أيامه داخل نافذته وفي يوم عمل
        const want = p.requirements.filter((r) => r.kind === 'workshop').map((r) => r.id).sort();
        expect(g.dayPlan.map((x) => x.requirement_id).sort()).toEqual(want);
        const placed = placeDays(g.dayPlan);
        const seen = new Set();
        g.dayPlan.forEach((x, i) => {
          expect([x.from, x.to]).toEqual([rows.find((s) => s.key === x.stage_key).from, rows.find((s) => s.key === x.stage_key).to]);
          expect(placed[i].missing).toBe(0);
          expect(placed[i].dates).toHaveLength(x.count);
          for (const d of placed[i].dates) {
            expect(d >= x.from && d <= x.to).toBe(true);
            expect([5, 6]).not.toContain(wd(d));
            expect(seen.has(d)).toBe(false);
            seen.add(d);
          }
        });
        // المدخلات نفسها تعطي الناتج نفسه، وإعادة التوليد على خطة محفوظة لا تحركها
        expect(run(p, { days })).toEqual(g);
        const again = run(p, { days }, { schedule: g.schedule });
        expect(again.schedule).toEqual(g.schedule);
      });
    }
  }
  it('أي عدد وأي اسم ومدة: سبرنتات بأطوال مختلفة تأخذ أنصبتها', () => {
    const p = make({ count: 4, unit: 'محطة' });
    p.stages = p.stages.map((s) => (s.key === 'sp-t-2' ? { ...s, duration_days: 28 } : s));
    const g = run(p, { days: 90 });
    const by = Object.fromEntries(chain(g).map((s) => [s.key, s.days]));
    expect(by['sp-t-2']).toBeGreaterThan(by['sp-t-1'] * 1.8);
    expect(g.sprints.unit).toBe('محطة');
    expect(g.summary).toContain('4 × محطة');
  });
  it('المدة القصيرة تُرفض بأقصر مدة تسع الرحلة، وبها تمر', () => {
    const p = make({ count: 8 });
    const g = run(p, { days: 20 });
    expect(g.ok).toBe(false);
    expect(g.error.code).toBe('too_short');
    expect(run(p, { days: g.error.min_days }).ok).toBe(true);
  });
  it('أيام أسبوع مختارة: كل الأيام فيها، والختام أيضًا', () => {
    const p = make({ count: 5 });
    const g = run(p, { days: 90, advanced: { weekdays: [2] } });
    expect(placeDays(g.dayPlan, { weekdays: g.sprints.weekdays }).flatMap((x) => x.dates).map(wd)).toEqual([2, 2, 2, 2]);
  });
  it('سبرنت لا يخص الجميع بلا يوم إلا إن وضع المدير فيه نشاط حضور', () => {
    const p = make({ count: 5 });
    const some = p.stages.filter((s) => s.rules.sprint?.for).map((s) => s.key);
    expect(some.length).toBeGreaterThan(0);
    const g = run(p, { days: 90 });
    expect(g.dayPlan.some((x) => some.includes(x.stage_key))).toBe(false);
    expect(g.sprints.bare).toEqual(some);
    const day = p.requirements.find((r) => r.kind === 'workshop');
    const q = { ...p, requirements: [...p.requirements, { ...day, id: 'mine', code: 'X-DAY', stage_key: some[0] }] };
    const x = run(q, { days: 90 }).dayPlan.find((y) => y.requirement_id === 'mine');
    expect(x.stage_key).toBe(some[0]);
    expect(x.for).toEqual(p.stages.find((s) => s.key === some[0]).rules.sprint.for);
  });
  it('أكثر من يوم في سبرنت: موزعة داخله، وتاريخ لكل يوم', () => {
    const p = make({ count: 3 });
    p.requirements = p.requirements.map((r) => (r.kind === 'workshop' && r.stage_key === 'sp-t-2' ? { ...r, config: { ...r.config, sessions_required: 3 } } : r));
    const g = run(p, { days: 90 });
    const i = g.dayPlan.findIndex((x) => x.stage_key === 'sp-t-2');
    const dates = placeDays(g.dayPlan)[i].dates;
    expect(dates).toHaveLength(3);
    expect(new Set(dates).size).toBe(3);
    expect([...dates].sort()).toEqual(dates);
    expect(dates.every((d) => d >= g.dayPlan[i].from && d <= g.dayPlan[i].to)).toBe(true);
  });
  it('الموقوف لا يأخذ من المدة، والمثبت لا يُمس وما قبله ينتهي قبله', () => {
    const p = make({ count: 5 });
    const off = run(p, { days: 90 }, { schedule: { 'sp-t-3': { off: true } } });
    expect(chain(off).filter((s) => isKey(s.key))).toHaveLength(4);
    expect(off.dayPlan.some((x) => x.stage_key === 'sp-t-3')).toBe(false);
    const pin = { start: '2027-03-01', end: '2027-03-01' };
    const g = run(p, { days: 90 }, { schedule: { 'sp-t-end': pin } });
    expect(g.schedule['sp-t-end']).toEqual(pin);
    const last = chain(g).find((s) => s.key === 'sp-t-5');
    expect(last.to < '2027-03-01').toBe(true);
    expect(daysBetween(last.to, '2027-03-01')).toBe(1);
  });
  it('الدفعة الجارية: ما بدأ يبقى، ولا يوم قبل الغد', () => {
    const p = make({ count: 5 });
    const saved = run(p, { days: 90 });
    const cohort = { starts_on: START, ends_on: saved.end, schedule: saved.schedule };
    const sp = Object.fromEntries(chain(saved).map((s) => [s.key, s]));
    const today = addDays(sp['sp-t-2'].from, 9);
    const g = run(p, { days: 120 }, cohort, today);
    const now = Object.fromEntries(chain(g).map((s) => [s.key, s]));
    expect(now['sp-t-1']).toEqual(sp['sp-t-1']);
    expect(now['sp-t-2']).toEqual(sp['sp-t-2']);
    expect(now['sp-t-4'].days).toBeGreaterThan(sp['sp-t-4'].days);
    const dates = placeDays(g.dayPlan.filter((x) => x.to >= g.sprints.not_before), { notBefore: g.sprints.not_before }).flatMap((x) => x.dates);
    expect(dates.every((d) => d > today)).toBe(true);
  });
  it('«اقترح مددًا» في تبويب الرحلة يوزع على السبرنتات ويبقي الختام يومًا واحدًا', () => {
    const p = make({ count: 5 });
    const d = suggestDays(p.stages, START, addDays(START, 89), {});
    expect(d['sp-t-end']).toBe(1);
    const plan = cohortPlan(p.stages, { starts_on: START, ends_on: addDays(START, 89), schedule: Object.fromEntries(Object.entries(d).map(([k, n]) => [k, { days: n }])) });
    expect(plan.byKey['sp-t-end'].to).toBe(addDays(START, 89));
  });
});

describe('أيام مجموعة في السبرنتات', () => {
  const p = make({ count: 3 });
  const g = run(p, { days: 90 });
  const items = g.dayPlan.map((x) => ({ ...x, mode: 'in_person' }));
  const NOW = Date.parse(`${TODAY}T08:00:00Z`);
  const toRows = (sets, id = (r, k) => `${r}:${k}`) => sets.flatMap((s) => s.plan.filter((x) => x.op !== 'cancel').map((x) => ({ id: id(s.item.requirement_id, x.day.day_key), requirement_id: s.item.requirement_id, active: true, ...x.day })));
  it('تُنشأ كلها داخل نوافذها، وإعادتها لا تغيّر شيئًا', () => {
    const first = sprintGroupPlan(items, [], { now: NOW });
    expect(first.every((s) => s.plan.length === 1 && s.plan[0].op === 'create')).toBe(true);
    expect(first[0].plan[0].day.title_ar).toContain(items[0].stage_title);
    expect(sprintSummaryAr(first.flatMap((s) => s.plan))).toBe('يُنشأ 4 أيام');
    const again = sprintGroupPlan(items, toRows(first), { now: NOW });
    expect(again.flatMap((s) => s.plan.map((x) => `${x.op}:${x.why}`))).toEqual(Array(4).fill('keep:inside'));
  });
  it('ما خرج عن نافذته يُنقل إليها بمكانه ومدربه ووقته، وما نقله المدير داخلها يبقى، وما فيه حضور لا يُمس', () => {
    const rows = toRows(sprintGroupPlan(items, [], { now: NOW }));
    rows[0] = { ...rows[0], starts_at: '2027-06-01T13:00:00.000Z', ends_at: '2027-06-01T15:00:00.000Z', location_ar: 'القاعة', expert_id: 'e1' };
    const free = daysInWindow(items[1].from, items[1].to)[0];
    rows[1] = { ...rows[1], starts_at: `${free}T06:00:00.000Z`, ends_at: `${free}T12:00:00.000Z` };
    rows[2] = { ...rows[2], starts_at: '2027-06-02T06:00:00.000Z', ends_at: '2027-06-02T12:00:00.000Z' };
    const [a, b, c] = sprintGroupPlan(items, rows, { now: NOW, attendance: { [rows[2].id]: 1 } });
    expect(a.plan).toHaveLength(1);
    expect(a.plan[0]).toMatchObject({ op: 'update', id: rows[0].id, day: { location_ar: 'القاعة', expert_id: 'e1' } });
    expect(a.plan[0].day.starts_at.slice(11, 16)).toBe('13:00');
    expect(Date.parse(a.plan[0].day.ends_at) - Date.parse(a.plan[0].day.starts_at)).toBe(2 * 36e5);
    expect(a.plan[0].day.starts_at.slice(0, 10) >= items[0].from && a.plan[0].day.starts_at.slice(0, 10) <= items[0].to).toBe(true);
    expect(b.plan).toEqual([{ op: 'keep', id: rows[1].id, day: rows[1], why: 'inside' }]);
    expect(c.plan[0]).toMatchObject({ op: 'keep', why: 'attended' });
  });
  it('نافذة بلا يوم مسموح: لا يوم خارجها، ولا يُلغى القائم، والنقص يُذكر', () => {
    const one = [{ ...items[0], from: '2027-01-08', to: '2027-01-09' }];
    expect(sprintGroupPlan(one, [], { now: NOW })[0]).toMatchObject({ missing: 1, plan: [] });
    const row = { id: 'x', requirement_id: one[0].requirement_id, day_key: 'يوم 1', active: true, starts_at: '2027-02-01T06:00:00Z', ends_at: '2027-02-01T07:00:00Z' };
    expect(sprintGroupPlan(one, [row], { now: NOW })[0].plan).toEqual([{ op: 'keep', id: 'x', day: row, why: 'no_room' }]);
  });
  it('المخفي وما حُوّل إلى كتاب و«ورش إضافية» لا يُولَّد لها يوم', () => {
    const w = p.requirements.filter((r) => r.kind === 'workshop');
    const o = { stages: p.stages, windows: Object.fromEntries(chain(g).map((s) => [s.key, s])) };
    const n = (requirements, cohort) => sprintDayItems({ ...o, requirements, cohort }).length;
    expect(n(w)).toBe(4);
    expect(n(w, { hidden_requirements: [w[0].code] })).toBe(3);
    expect(n(w, { delivery: { [w[0].code]: { format: 'handbook' } } })).toBe(3);
    expect(n(w.map((r, i) => (i ? r : { ...r, config: { each: true } })))).toBe(3);
  });
});

describe('برنامج بلا سبرنتات: تنبيه وحده', () => {
  const ctx = { stages: fx.stages, requirements: fx.requirements, cohort: {}, today: TODAY };
  it('شكل خطة الأيام كما كان، والتنبيه يعد ما يقع خارج النافذة', () => {
    const g = generateJourney({ start: START, days: 90 }, ctx);
    expect(Object.keys(g.dayPlan).sort()).toEqual(['count', 'every_weeks', 'mode', 'start', 'title', 'weekdays']);
    expect('sprints' in g).toBe(false);
    const w = g.warnings.find((x) => x.code === 'days_outside');
    expect(w?.msg).toMatch(/خارج نافذة «/);
    // لا بلا نشاط حضور، ولا حين تسع نافذته الأيام كلها
    expect(generateJourney({ start: START, days: 90 }, { ...ctx, requirements: fx.requirements.filter((r) => r.kind !== 'workshop') }).warnings.some((x) => x.code === 'days_outside')).toBe(false);
    const one = [{ key: 'all', title_ar: 'كلها', sort: 1, duration_days: 90, active: true, phase: 'qualification' }];
    expect(generateJourney({ start: START, days: 90 }, { ...ctx, stages: one, requirements: [{ id: 'w', kind: 'workshop', stage_key: 'all', active: true }] }).warnings.some((x) => x.code === 'days_outside')).toBe(false);
  });
});

describe('إيقاف سبرنت في دفعة', () => {
  const p = make({ count: 3 });
  const o = { stages: p.stages, requirements: p.requirements };
  const off = (...ks) => Object.fromEntries(ks.map((k) => [`sp-t-${k}`, { off: true }]));
  it('يُوقف ولو كان فيه بند يحسمه النظام، ولا يُوقف آخر ما بقي', () => {
    expect(p.requirements.some((r) => r.code === 'T-360' && r.stage_key === 'sp-t-1')).toBe(true);
    for (const k of [1, 2, 3]) expect(planEdit({ ...o, schedule: {}, edit: { off: { [`sp-t-${k}`]: true } } }).errors).toEqual([]);
    const last = planEdit({ ...o, schedule: off(1, 2), edit: { off: { 'sp-t-3': true } } });
    expect(last.errors.map((e) => e.code)).toEqual(['last_sprint']);
    expect(planEdit({ ...o, schedule: {}, edit: { off: { 'sp-t-1': true, 'sp-t-2': true, 'sp-t-3': true } } }).errors.length).toBeGreaterThan(0);
    // تعديل مدة ما بقي وإعادة الموقوف يعملان
    expect(planEdit({ ...o, schedule: off(1, 2), edit: { days: { 'sp-t-3': 20 }, off: { 'sp-t-1': false } } })).toMatchObject({ errors: [], schedule: { 'sp-t-3': { days: 20 }, 'sp-t-2': { off: true } } });
  });
  it('بند يحسمه النظام ولا ينطوي (استبانة) يمنع، ويوم الختام محمي كما كان', () => {
    const q = p.requirements.map((r) => (r.code === 'T-REACT' ? { ...r, stage_key: 'sp-t-2' } : r));
    expect(planOffBlock(p.stages.find((s) => s.key === 'sp-t-2'), { stages: p.stages, requirements: q })?.code).toBe('protected');
    expect(planOffBlock(p.stages.find((s) => s.key === 'sp-t-end'), o)?.code).toBe('protected');
  });
  it('ترقية نسخة لا يبقى فيها سبرنت يعمل تُمنع برسالة واحدة', () => {
    expect(planUpgradeBlock({ ...o, schedule: off(1) })).toBe('');
    const msg = planUpgradeBlock({ ...o, schedule: off(1, 2, 3) });
    expect(msg.match(/لا يبقي/g)).toHaveLength(1);
  });
  it('نافذة الأثر والإشعار يسميان أين ينتقل المحتوى', () => {
    const cohort = { starts_on: START, ends_on: addDays(START, 89) };
    const impact = planImpact({ stages: p.stages, before: {}, after: off(2), cohort });
    const [a, b] = ['sp-t-2', 'sp-t-1'].map((k) => p.stages.find((s) => s.key === k).title_ar);
    expect(impact.folds).toEqual([{ key: 'sp-t-2', title: a, to: 'sp-t-1', to_title: b }]);
    expect(impactLines(impact).find((x) => x.key === 'fold-sp-t-2').text).toContain(`«${b}»`);
    expect(planNotice(impact).body).toContain(`محتوى «${a}» صار ضمن «${b}»`);
    expect('folds' in planImpact({ stages: fx.stages, before: {}, after: {}, cohort })).toBe(false);
  });
});
