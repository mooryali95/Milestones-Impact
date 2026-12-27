// @vitest-environment jsdom
// أيام السبرنتات في اللوحة: جدول «ابنِ الرحلة آليًا» قبل الحفظ بلا أسئلة زائدة وطلب أيام واحد، وتنبيه تبويب «الرحلة» حين يخرج يوم
// عن تاريخي سبرنته ونقله إليهما، ونص السبرنت الموقوف
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fx from '../../leaders-app/src/sprint.fixture.json';
import { sprintProgram } from '../../supabase/functions/leaders-api/sprint-template.js';
import { generateJourney } from '../../supabase/functions/leaders-api/journey-gen.js';
import { sprintDayItems, sprintGroupPlan, sprintSummaryAr, riyadhDayOf } from '../../supabase/functions/leaders-api/nadwa-days.js';
import { cohortPlan } from '../../supabase/functions/leaders-api/stage-windows.js';
import { addDays } from '../../supabase/functions/leaders-api/milestones.js';

const calls = [], toasts = [];
let srv;
vi.mock('./leaders.js', async (orig) => ({ ...(await orig().catch(() => ({}))), L: vi.fn(async (action, body) => { calls.push([action, body]); return srv(action, body || {}); }) }));
vi.mock('./ui.jsx', async (orig) => ({ ...(await orig()), useUI: () => ({ toast: (x) => toasts.push(x), confirm: async () => true, prompt: async () => 'سبب' }) }));
const { default: JourneyWizard, daysBody, genSummaryAr, sprintRows } = await import('./screens/JourneyWizard.jsx');
const { default: CohortJourney } = await import('./screens/CohortJourney.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const p = sprintProgram({ source: { stages: fx.stages, requirements: fx.requirements, milestones: [] }, library: { modules: fx.modules, models: fx.models, labs: fx.labs }, loads: fx.loads, stamp: 't', count: 3 });
const requirements = p.requirements.map((r, i) => ({ ...r, id: `r${i}`, stage_active: true, stage_title_ar: p.stages.find((s) => s.key === r.stage_key)?.title_ar }));
const START = addDays(new Date().toISOString().slice(0, 10), 40);
const g0 = generateJourney({ start: START, days: 90 }, { stages: p.stages, requirements, cohort: {}, today: new Date() });
const cohort = (extra = {}) => ({ id: 'c1', name: 'دفعة', program_id: 'pa', program_version_id: 'v1', status: 'open', starts_on: START, ends_on: g0.end, schedule: g0.schedule, updated_at: 'u1', members: 0, delivery: {}, ...extra });
let groups, sessions, current;
const def = () => ({ success: true, program_id: 'pa', version: { id: 'v1', number: 1, label: 'الأولى' }, stages: p.stages, requirements, hidden: [], sessions });
// الخادم المحاكى بالدوال النقية نفسها التي يستعملها generateSprints
function days(b) {
  const plan = cohortPlan(p.stages, current);
  const items = sprintDayItems({ stages: p.stages, requirements, windows: b.windows || plan.windows, off: new Set(plan.off), cohort: current });
  const sets = groups.flatMap((g) => sprintGroupPlan(items, sessions.filter((s) => s.group_id === g.id), { weekdays: b.weekdays, mode: b.mode }).map((x) => ({ ...x, group: g.id })));
  return { success: true, preview: b.preview, summary: sprintSummaryAr(sets.flatMap((x) => x.plan)), conflicts: [],
    days: sets.flatMap((x) => x.plan.map((y) => ({ requirement_id: x.item.requirement_id, stage_key: x.item.stage_key, group_id: x.group, op: y.op, date: riyadhDayOf(y.day.starts_at), mode: y.day.mode, why: y.why }))) };
}
let host, root;
beforeEach(() => {
  calls.length = 0; toasts.length = 0;
  groups = [{ id: 'g1', name: 'المجموعة 1' }, { id: 'g2', name: 'المجموعة 2' }]; sessions = []; current = cohort();
  srv = (action, b) => {
    if (action === 'admin.days-grid') return { success: true, ready: true, requirement_id: 'x', requirements: [], groups, days: [], keys: [], trainers: [] };
    if (action === 'admin.days-generate') return days(b);
    if (action === 'admin.cohort-definition') return def();
    if (action === 'admin.milestones') return { success: true, milestones: [] };
    if (action === 'admin.cohort-workshops') return { success: true, sessions, trainers: [], capacity_ready: true };
    if (action === 'admin.cohort-plan') return { success: true, cohort: current, plan: {}, impact: null, history: [] };
    return { success: false, message: 'لا' };
  };
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); });
const q = (id) => document.querySelector(`[data-testid="${id}"]`);
const wait = (ms = 0) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const generates = () => calls.filter(([a]) => a === 'admin.days-generate').map(([, b]) => b);

describe('ابنِ الرحلة آليًا: برنامج سبرنتات', () => {
  const open = async (extra = {}) => { await act(async () => { root.render(<JourneyWizard def={def()} cohort={cohort({ schedule: {}, ...extra })} onClose={() => {}} onSaved={(r) => toasts.push(r)} />); }); await wait(); };
  it('جدول بكل سبرنت وتاريخيه ويومه، ثم حفظ واحد لكل المجموعات', async () => {
    await open(); await wait(750);
    const rows = [...q('gen-sprints').querySelectorAll('tbody tr')];
    expect(rows.map((r) => r.dataset.stage)).toEqual(['sp-t-1', 'sp-t-2', 'sp-t-3', 'sp-t-end']);
    for (const s of p.stages.filter((x) => rows.some((r) => r.dataset.stage === x.key))) expect(q('gen-sprints').textContent).toContain(s.title_ar);
    expect(rows.every((r) => /الأحد|الاثنين|الثلاثاء|الأربعاء|الخميس/.test(r.lastChild.textContent))).toBe(true);
    expect(generates()).toHaveLength(1);
    expect(generates()[0]).toMatchObject({ scope: 'sprints', preview: true });
    expect(generates()[0].windows['sp-t-1'].from).toBeTruthy();
    // بلا سؤال زائد: عدد أيام التدريب ليس من أسئلة هذا البرنامج
    act(() => [...document.querySelectorAll('button')].find((b) => b.textContent === 'متقدم').click());
    expect(q('gen-training')).toBe(null);
    await act(async () => { q('gen-create').click(); }); await wait();
    const order = calls.filter(([a, b]) => (a === 'admin.cohort-plan' && b.save) || (a === 'admin.days-generate' && !b.preview));
    expect(order.map(([a]) => a)).toEqual(['admin.cohort-plan', 'admin.days-generate']);
    expect('windows' in order[1][1]).toBe(false);
    expect(toasts.at(-1).days_groups).toBe(2);
  });
  it('بلا مجموعة: الجدول نفسه بتواريخه، والخطة تُحفظ وحدها', async () => {
    groups = [];
    await open(); await wait(750);
    expect(q('gen-sprints').querySelectorAll('tbody tr')).toHaveLength(4);
    expect(q('gen-days-none').textContent).toContain('لا مجموعة');
    expect(generates()).toHaveLength(0);
    await act(async () => { q('gen-create').click(); }); await wait();
    expect(generates()).toHaveLength(0);
    expect(toasts.at(-1).days_groups).toBe(0);
  });
  it('بلا مجموعة: زر واحد يضيفها وتُنشأ أيامها مع الخطة بلا خروج من المعالج', async () => {
    groups = [];
    const base = srv;
    srv = (a, b) => { if (a !== 'admin.cohort-group-save') return base(a, b); groups = [{ id: 'g1', name: b.name }]; return { success: true }; };
    await open(); await wait(750);
    await act(async () => { q('gen-add-group').click(); }); await wait(750);
    expect(calls.find(([a]) => a === 'admin.cohort-group-save')[1]).toEqual({ cohort_id: 'c1', name: 'المجموعة 1' });
    expect(q('gen-days-none')).toBe(null);
    await act(async () => { q('gen-create').click(); }); await wait();
    expect(toasts.at(-1).days_groups).toBe(1);
  });
  it('الملخص بمعدود الوحدة', () => {
    expect(genSummaryAr('6 × محطة، خمسة أيام حضور')).toBe('6 محطات، خمسة أيام حضور');
    expect(genSummaryAr('2 × دورة، بلا أيام حضور')).toBe('دورتان، بلا أيام حضور');
    expect(genSummaryAr('ثلاثة أشهر')).toBe('ثلاثة أشهر');
  });
  it('تعارض عند الحفظ: يُسأل عن السبب مرة ويُعاد الطلب به', async () => {
    const base = srv;
    srv = (a, b) => (a === 'admin.days-generate' && !b.preview && !b.override_reason ? { success: false, code: 'day_conflict', message: 'تعارض' } : base(a, b));
    await open(); await wait(750);
    await act(async () => { q('gen-create').click(); }); await wait();
    expect(generates().filter((b) => !b.preview).map((b) => b.override_reason)).toEqual([undefined, 'سبب']);
    expect(toasts.at(-1).days_groups).toBe(2);
  });
  it('صفوف الجدول بلا خادم: كل يوم داخل تاريخي صفه، وطلب البرنامج العادي كما كان', () => {
    for (const r of sprintRows(g0)) for (const x of r.dates) expect(x.date >= r.from && x.date <= r.to).toBe(true);
    const legacy = generateJourney({ start: START, days: 90 }, { stages: fx.stages, requirements: fx.requirements, cohort: {}, today: new Date() });
    expect(Object.keys(daysBody(legacy.dayPlan, { cohortId: 'c', requirementId: 'r', groupId: 'g' })).sort()).toEqual(['cohort_id', 'count', 'every_weeks', 'group_id', 'minutes', 'mode', 'requirement_id', 'start', 'time', 'title', 'weekdays']);
  });
});

describe('تبويب «الرحلة»: يوم خارج تاريخي سبرنته', () => {
  const src = { want: false, ask: () => {}, r: null, reload: () => {} };
  const show = async () => { await act(async () => { root.render(<CohortJourney c={current} canWrite on={{}} src={src} />); }); await wait(50); };
  const row = (requirement_id, date) => ({ id: `s-${requirement_id}`, requirement_id, cohort_id: 'c1', group_id: 'g1', day_key: 'يوم 1', title_ar: 'اليوم الحي', starts_at: `${date}T06:00:00Z`, ends_at: `${date}T12:00:00Z`, mode: 'in_person', active: true });
  it('ينبه باسم السبرنت وتاريخيه، ويعرض نقله، ولا ينبه على يوم في مكانه', async () => {
    const [a, b] = g0.dayPlan;
    sessions = [row(a.requirement_id, addDays(a.to, 3)), row(b.requirement_id, addDays(b.from, 2))];
    await show();
    const alert = q('cj-outside');
    expect(alert.textContent).toContain(`يوم حضور خارج تاريخي «${a.stage_title}»`);
    expect(alert.querySelectorAll('li')).toHaveLength(1);
    if (!document.getElementById('cj-days-in-sp-t-1')) act(() => document.getElementById('cj-st-sp-t-1').click());
    expect(document.querySelector('#cj-days-in-sp-t-1 .jx-out').textContent).toContain(`خارج تاريخي «${a.stage_title}»`);
    await act(async () => { q('cj-refit').click(); }); await wait();
    expect(generates().map((x) => [x.scope, !!x.preview])).toEqual([['sprints', true], ['sprints', false]]);
    expect(toasts.at(-1)).toContain('حُفظت الأيام');
  });
  it('التأهيل ضمن الدفعة والأثر بعدها: سطر يقوله، لا تنبيه يطلب تمديد الدفعة بعد بنائها', async () => {
    await show();
    expect(q('cj-impact-tail').textContent).toMatch(/^التأهيل كله ضمن الدفعة، ومتابعة الأثر تمتد بعدها إلى /);
    expect(q('cj-ends')).toBe(null);
    expect(host.querySelector('.jx-lead').textContent).not.toContain('بعد نهاية الدفعة');
    // وتأهيل يتجاوز الدفعة تقوله جملة الصدر بفارقه
    act(() => root.unmount()); root = createRoot(host);
    current = cohort({ ends_on: addDays(START, 30) });
    await show();
    expect(q('cj-impact-tail')).toBe(null);
    expect(host.querySelector('.jx-lead').textContent).toMatch(/بعد نهاية الدفعة بـ?\S+/);
  });
  it('السبرنت الموقوف يقول أين انتقل محتواه', async () => {
    current = cohort({ schedule: { ...g0.schedule, 'sp-t-2': { off: true } } });
    await show();
    act(() => document.getElementById('cj-st-sp-t-2').click());
    expect(document.getElementById('cj-stage-sp-t-2').textContent).toContain(`تنتقل إلى «${p.stages.find((s) => s.key === 'sp-t-1').title_ar}»`);
  });
});
