// جلسة التوجيه قصة واحدة: بلا موعد، ثم بموعد، ثم تنتظر التأكيد، ثم منعقدة. الشاشة والتذكير والمتابعة والمعالم يقولون الشيء نفسه،
// في رحلة السبرنتات ورحلة المراحل، ولا يعود المشارك إلى ما سلّمه ولا يُطلب منه ما لا يملكه
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { coachingStatus } from '../../supabase/functions/leaders-api/logic.js';
import { currentStages, handedIn, journeyMap, rosterAgrees } from '../../supabase/functions/leaders-api/journey-map.js';
import { milestoneStatuses } from '../../supabase/functions/leaders-api/milestones.js';
import { RULES } from '../../supabase/functions/leaders-api/notice-rules.js';
import { overdueSprint } from '../../supabase/functions/leaders-api/now.js';
import { nudgeFor } from '../../supabase/functions/leaders-api/nudge.js';
import { completionMoment, nextIn, sprintMap, sprintNow, waitingOn } from './sprint-view.js';

const store = new Map();
vi.stubGlobal('localStorage', { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) });
const { default: Journey, NextSession, nextSession, nextStep, ownStep, sessionUnset } = await import('./screens/Journey.jsx');
const { SprintWeek, SprintMap } = await import('./screens/SprintHome.jsx');

const NOW = new Date('2027-01-20T09:00:00Z');
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(NOW); });
afterEach(() => vi.useRealTimers());

const ahead = { id: 'cs1', status: 'booked', starts_at: '2027-01-25T13:00:00Z', ends_at: '2027-01-25T14:00:00Z', join_url: 'https://meet.example/x' };
const past = { ...ahead, starts_at: '2027-01-19T13:00:00Z', ends_at: '2027-01-19T14:00:00Z' };
const coach = (sessions = [], x = {}, link = null) => {
  const a = coachingStatus({}, sessions, NOW.getTime());
  return { id: 'c', kind: 'coaching', title_ar: 'جلسة مع مستشارك', status: a.done ? 'done' : 'pending', required: true, activity: { ...a, book_url: a.can_book ? link : null, instant: false, mode: 'online', location: null }, ...x };
};
const doc = (o = {}) => ({ id: 'm', kind: 'upload', title_ar: 'خطة', status: 'pending', required: true, ...o });
const day = (o = {}) => ({ id: 'w', kind: 'workshop', title_ar: 'ورشة', status: 'pending', required: true, activity: { type: 'workshop', sessions: [{ id: 'ws', title: 'ورشة', starts_at: '2027-01-27T06:00:00Z', ends_at: '2027-01-27T09:00:00Z' }] }, ...o });
const sp = (n, items, x = {}) => ({ key: `s${n}`, title_ar: `س${n}`, status: 'active', stage_mode: 'required', phase: 'qualification', sprint: { n, of: 2, unit: 'سبرنت' }, items, window: n === 1 ? { from: '2027-01-01', to: '2027-01-07' } : { from: '2027-01-08', to: '2027-01-28' }, ...x });
const two = (c) => [sp(1, [doc({ id: 'd1', status: 'done' }), c], c.status === 'done' ? { status: 'done' } : {}), sp(2, [doc()])];
const PHASES = { 'بلا موعد': coach(), 'بموعد': coach([ahead]), 'تنتظر التأكيد': coach([past]), 'منعقدة': coach([{ ...past, status: 'attended' }]) };
const p = { id: 'p', status: 'enrolled', email: 'x@example.com', created_at: '2027-01-01T00:00:00Z' };
const remind = (journey) => nudgeFor({ p, journey, progress: 40, now: NOW });

describe('السبرنتات: تحديد الفريق موعد الجلسة لا يعيد المشارك إلى ما سلّمه', () => {
  it.each(Object.entries(PHASES))('%s: يقوده السبرنت الثاني، ومعلم الأول ليس متأخرًا، والتذكير بعمله', (_, c) => {
    const j = two(c);
    expect(handedIn(j[0], NOW)).toBe(true);
    expect(sprintNow(j, { now: NOW }).lead.key).toBe('s2');
    expect(currentStages(j, NOW).stage.key).toBe('s2');
    expect(nextIn(sprintNow(j, { now: NOW }), NOW).item.id).toBe('m');
    expect(overdueSprint(j, NOW.getTime())).toBeNull();
    const ms = milestoneStatuses([{ id: 'x', title_ar: 'م1', stage_key: 's1', complete: 'stage', sort: 1 }], {
      stagesDone: new Set(j.filter((s) => s.status === 'done').map((s) => s.key)), handed: new Set(j.filter((s) => s.status === 'active' && handedIn(s, NOW)).map((s) => s.key)),
      cohort: { starts_on: '2027-01-01', schedule: { s1: { start: '2027-01-01', end: '2027-01-07' } } }, today: '2027-01-20',
    });
    expect([ms[0].status, ms[0].late_days]).toEqual([c.status === 'done' ? 'done' : 'awaiting_reviewer', 0]);
    expect(remind(j).step).toBe('خطة');
  });
  it('ما يحجزه بنفسه يبقى بيده، والورشة القادمة على قاعدتها: لا تُعد مسلَّمة', () => {
    expect(handedIn(sp(1, [coach([], {}, 'https://cal.example/x')]), NOW)).toBe(false);
    expect(handedIn(sp(1, [day()]), NOW)).toBe(false);
    expect(handedIn(sp(1, [doc(), coach([ahead])]), NOW)).toBe(false);
  });
  it('لم يبق إلا الجلسة المحجوزة: تُسمى بيومها ولا يُقال «لا شيء مطلوب»، ولا «أتممت» قبل انعقادها، ولا تذكير', () => {
    const j = [sp(1, [doc({ status: 'done' }), PHASES['بموعد']], { sprint: { n: 1, of: 1, unit: 'سبرنت' } })];
    const here = sprintNow(j, { now: NOW });
    expect(here.waiting).toBe(true);
    expect(waitingOn(here.lead, NOW).booked).toEqual([expect.stringMatching(/^جلسة مع مستشارك، .*25 يناير/)]);
    const html = renderToStaticMarkup(<SprintWeek journey={j} here={here} next={null} now={NOW} session={null} onShow={() => {}} />);
    expect(html).toContain('موعدك القادم: جلسة مع مستشارك');
    expect(html).not.toContain('لا شيء مطلوب منك الآن');
    for (const k of ['بلا موعد', 'بموعد', 'تنتظر التأكيد']) expect(completionMoment(two(PHASES[k]), { now: NOW }).title, k).toBe('سلّمت ما عليك في «س1»');
    expect(completionMoment(two(PHASES['منعقدة']), { now: NOW }).title).toBe('أتممت «س1»');
    expect(remind(j)).toMatchObject({ ok: false, why: 'nothing' });
  });
  it('الخريطة تقول ما بقي من سبرنت سلّمه، لا «مكتمل»', () => {
    const at = (c) => sprintMap(two(c), { now: NOW })[0];
    expect(at(PHASES['بلا موعد'])).toMatchObject({ state: 'done', held: true, sub: 'سلّمت ما عليك، وجلستك يحدد الفريق موعدها' });
    expect(at(PHASES['بموعد']).sub).toMatch(/^سلّمت ما عليك، وجلستك .*25 يناير/);
    expect(at(PHASES['منعقدة'])).toMatchObject({ state: 'done', sub: '' });
    const html = (c) => renderToStaticMarkup(<SprintMap journey={two(c)} approved now={NOW} onSprint={() => {}} onStage={() => {}} />);
    expect(html(PHASES['بلا موعد'])).not.toContain('مكتمل');
    expect(html(PHASES['منعقدة'])).toContain('مكتمل');
  });
});

describe('المتابعة: جلسة سبرنت مضى تبقى على الفريق حتى يُحدد موعدها', () => {
  const stages = [1, 2].map((n) => ({ key: `s${n}`, title_ar: `س${n}`, sort: n, phase: 'qualification', duration_days: 7, rules: { sprint: { n } } }));
  const map = (c, o = {}) => journeyMap({ stages, people: [{ ...p, name: 'سارة', journey: two(c), milestones: [], dates: [] }], cohort: { name: 'د', starts_on: '2027-01-01' }, today: NOW, list: true, activity: true, roster: true, ...o });
  it('موضعه السبرنت الثاني، ويبقى في «ينتظرونني» باسم الجلسة وسببها، والأعداد متطابقة', () => {
    const m = map(PHASES['بلا موعد']), r = m.members[0];
    expect([r.stage, r.stage_keys, r.turn]).toEqual(['س2', ['s2'], 'participant']);
    expect(r.stuck[1]).toEqual({ key: 's1', title: 'س1', needs: 'جلسة مع مستشارك', turn: 'admin', why: 'جلسة بلا رابط حجز تنتظر موعدًا' });
    expect(r.turns).toEqual(['participant', 'admin']);
    expect(rosterAgrees(m)).toEqual([]);
    expect(map(PHASES['بلا موعد'], { activity: false }).members[0].stuck[1].needs).toBeNull();
  });
  it('وبعد تحديد الموعد يخرج منها، والاختيارية لا تدخلها', () => {
    expect(map(PHASES['بموعد']).members[0].turns).toEqual(['participant']);
    expect(map(coach([], { required: false })).members[0].turns).toEqual(['participant']);
  });
});

describe('المراحل: الخطوة التالية والتذكير من قاعدة واحدة', () => {
  const st = (items) => [{ key: 'a', title_ar: 'التطبيق', status: 'active', stage_mode: 'required', phase: 'qualification', items }];
  it.each(['بلا موعد', 'بموعد', 'تنتظر التأكيد'])('%s: ما يستطيعه المشارك أولًا في الشاشة والتذكير معًا', (k) => {
    const j = st([PHASES[k], doc()]);
    expect(nextStep(j).item.id).toBe('m');
    expect(remind(j).step).toBe('خطة');
    // وحدها: لا خطوة ولا تذكير بما ليس بيده
    expect(nextStep(st([PHASES[k]]))).toBeNull();
    expect(remind(st([PHASES[k]]))).toMatchObject({ ok: false, why: 'nothing' });
  });
  it('القياس البعدي يكتمل آليًا وبيد المشارك وحده: خطوته حين لا يبقى غيره، وما ينتظر غيره ليس خطوة', () => {
    const auto = (code, x = {}) => ({ id: code, code, title_ar: code, kind: 'auto', auto: true, required: true, status: 'pending', ...x });
    expect(ownStep(st([auto('E-360'), auto('E-POST')])).item.id).toBe('E-POST');
    for (const items of [[auto('E-360')], [auto('R-ISSUE')], [auto('E-POST', { status: 'done' })], [auto('E-POST', { required: false })]]) expect(ownStep(st(items))).toBeNull();
    expect(ownStep([{ ...st([auto('E-POST')])[0], status: 'locked' }])).toBeNull();
  });
  it('ما يحجزه بنفسه خطوته في الاثنين', () => {
    const j = st([coach([], {}, 'https://cal.example/x'), doc()]);
    expect([nextStep(j).item.id, remind(j).step]).toEqual(['c', 'جلسة مع مستشارك']);
  });
  const me = (journey) => ({ participant: { ...p, full_name: 'سارة أحمد' }, profile: { approved: true, dimensions: [] }, journey, milestones: [], milestone_summary: { done: 0, total: 0, late: 0, pct: 0 }, notices: [], progress: 40, levels: [] });
  const screen = (journey) => renderToStaticMarkup(<Journey me={me(journey)} onUpdate={() => {}} onHandbook={() => {}} onCapstone={() => {}} />);
  it('لم يبق إلا جلسة بلا موعد: الشاشة تقول من يحدده، بلا زر. وبعمل بيده لا تظهر', () => {
    const only = screen(st([doc({ status: 'done' }), PHASES['بلا موعد']]));
    const card = only.match(/<div class="next-card" data-testid="session-unset".*?<\/div>/)[0];
    expect(card).toContain('جلسة مع مستشارك');
    expect(card).toContain('يحدد فريق البرنامج موعدها ويصلك');
    expect(card).not.toContain('<button');
    expect(screen(st([PHASES['بلا موعد'], doc()]))).not.toContain('session-unset');
    expect(sessionUnset(st([coach([], { required: false })]))).toBeNull();
    expect(sessionUnset(st([PHASES['بموعد']]))).toBeNull();
  });
});

describe('جلستك القادمة: التوجيه المحجوز مع الورش بترتيب مواعيدها', () => {
  const j = (sessions, x = {}) => [{ key: 'a', items: [day(), { ...coach(sessions), ...x }] }];
  it('الأقرب أولًا باسمه ومكانه، والمنتهية والملغاة خارجها', () => {
    expect(nextSession(j([ahead]), NOW.getTime())).toMatchObject({ id: 'cs1', title: 'جلسة مع مستشارك', mode: 'online', join_url: ahead.join_url });
    expect(nextSession(j([past]), NOW.getTime()).id).toBe('ws');
    expect(nextSession(j([{ ...ahead, status: 'cancelled' }]), NOW.getTime()).id).toBe('ws');
    const group = coach([{ ...ahead, group_id: 'g', group: { title: 'جلسة المجموعة', with: 'د. سالم', mode: 'in_person', location: 'قاعة 2' } }]);
    expect(nextSession([{ items: [group] }], NOW.getTime())).toMatchObject({ title: 'جلسة المجموعة', trainer: 'د. سالم', mode: 'in_person', location: 'قاعة 2' });
  });
  it('البطاقة بالاسم واليوم، وزر الانضمام قبلها بربع ساعة وحده', () => {
    const card = () => renderToStaticMarkup(<NextSession session={nextSession(j([ahead]))} onHall={() => {}} />);
    expect(card()).toContain('جلسة مع مستشارك');
    expect(card()).toMatch(/25 يناير/);
    expect(card()).not.toContain('انضم الآن');
    vi.setSystemTime(new Date('2027-01-25T12:50:00Z'));
    expect(card()).toContain('انضم الآن');
    expect(card()).not.toContain('ادخل القاعة');
  });
});

it('الغياب: الجملة صادقة لمن يحجز بنفسه ولمن يحدد الفريق موعده', () => {
  const { body } = RULES.coaching_no_show({ starts_at: past.starts_at });
  expect(body).toContain('ويحدد فريق البرنامج موعدًا بديلًا، أو تحجزه من رحلتك إن ظهر لك زر الحجز.');
  expect(body).not.toContain('واحجز موعدًا بديلًا');
});
