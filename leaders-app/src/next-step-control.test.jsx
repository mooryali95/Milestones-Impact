// لا زر بلا فعل: ما يعرضه زر الرئيسية يفتح بندًا فيه ما يُضغط أو يُكتب، والتذكير يسمي البند نفسه أو يسكت،
// ومن لا خطوة بيده وحضوره لم يُسجَّل يرى ذلك وما يفعله. كل حالات الحضور في اختبار واحد، من حساب الخادم نفسه
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildJourney, raterToInvite, workshopStatus } from '../../supabase/functions/leaders-api/logic.js';
import { attendanceGap, attendanceHold, canDo, journeyMap, nextStep, ownStep } from '../../supabase/functions/leaders-api/journey-map.js';
import { nudgeFor } from '../../supabase/functions/leaders-api/nudge.js';
import { whereNow } from '../../supabase/functions/leaders-api/now.js';
import { withoutAnswers } from '../../supabase/functions/leaders-api/journey-scope.js';
import { holdDays, holdSayAr, holdTitleAr } from './attendance-hold.js';
import { nextIn, sprintNow, stepAction } from './sprint-view.js';

const store = new Map();
vi.stubGlobal('localStorage', { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) });
const { default: Journey } = await import('./screens/Journey.jsx');

const NOW = new Date('2027-01-20T09:00:00Z');
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(NOW); });
afterEach(() => vi.useRealTimers());

const at = (h) => new Date(NOW.getTime() + h * 36e5).toISOString();
const day = (id, h, o = {}) => ({ id, title_ar: `اليوم ${id}`, mode: 'in_person', location_ar: 'القاعة', starts_at: at(h), ends_at: at(h + 6), active: true, ...o });
const undated = (id) => day(id, 0, { starts_at: null, ends_at: null });
const SURVEY = { questions: [{ id: 'q1', type: 'text', label_ar: 'ما أهم ما تعلمته؟' }] };
const LEVELS = { milestone: 'intermediate', impact: 'intermediate', leadership: 'intermediate' };

/** رحلة من حساب الخادم: تدريب بحضور واستبانة، ثم مرحلة بعده */
function build({ sessions = [], attended = [], needed = 1, verify = 'qr', survey = {}, more = [], progress = {} }) {
  const config = { verify, sessions_required: needed };
  const act = workshopStatus(config, sessions, new Set(attended), NOW.getTime());
  const req = (id, code, kind, sort, o = {}) => ({ id, code, kind, sort, stage_key: 'training', title_ar: code, required: true, active: true, config: {}, ...o });
  return buildJourney({
    stages: [{ key: 'training', sort: 1, title_ar: 'التدريب', active: true, rules: {} }, { key: 'after', sort: 2, title_ar: 'التطبيق', active: true, rules: {} }],
    requirements: [req('w', 'T-ATTEND', 'workshop', 1, { title_ar: 'حضور الأيام التدريبية', config }), req('s', 'T-REACTION', 'survey', 2, { title_ar: 'رأيك في أيام التدريب', config: SURVEY, ...survey }), ...more,
      req('n', 'A-DO', 'upload', 1, { stage_key: 'after', title_ar: 'خطتك' })],
    progress, levels: LEVELS, state: {}, activity: { w: act }, today: NOW,
  });
}
const p = { id: 'p', status: 'enrolled', email: 'x@example.com', created_at: '2026-12-01T00:00:00Z' };
const me = (journey, o = {}) => ({ participant: { ...p, full_name: 'سارة أحمد' }, profile: { approved: true, dimensions: [] }, journey, milestones: [], milestone_summary: { done: 0, total: 0, late: 0, pct: 0 }, notices: [], progress: 40, levels: [], ...o });
const screen = (journey, o) => renderToStaticMarkup(<Journey me={me(journey, o)} onUpdate={() => {}} onHandbook={() => {}} onCapstone={() => {}} />);
/** ما في صف البند من فعل: زر أو حقل أو رابط غير معطل */
const controls = (html, id) => {
  const from = html.indexOf(`id="item-${id}"`);
  if (from < 0) return null;
  const next = html.indexOf('id="item-', from + 10);
  return (html.slice(from, next < 0 ? undefined : next).match(/<(button|input|textarea|select|a)\b(?![^>]*\bdisabled)[^>]*>/g) || []).length;
};

const upload = { id: 'u', code: 'T-UP', kind: 'upload', sort: 3, stage_key: 'training', title_ar: 'خطة التدريب', required: true, active: true, config: {} };
// كل حال: ما يبنيه الخادم، وخطوته المنتظرة، وسبب التوقف حين لا خطوة
const CASES = {
  'مضى يومه ولم يُسجَّل': [{ sessions: [day('1', -72)] }, null, 'unrecorded'],
  'سُجّل له يوم من يومين ومضيا': [{ sessions: [day('1', -72), day('2', -48)], attended: ['1'], needed: 2 }, 's', null],
  'سُجّل له يوم من يومين وأرسل رأيه': [{ sessions: [day('1', -72), day('2', -48)], attended: ['1'], needed: 2, progress: { s: { status: 'done' } } }, null, 'unrecorded'],
  'بلا أيام': [{}, null, 'none'],
  'أيام بلا موعد': [{ sessions: [undated('1')] }, null, 'undated'],
  'المطلوب أكثر مما أُقيم وحضره كله': [{ sessions: [day('1', -72)], attended: ['1'], needed: 2, progress: { s: { status: 'done' } } }, null, 'short'],
  'له يوم قادم': [{ sessions: [day('1', -72), day('2', 48)], needed: 2 }, null, null],
  'يومه جارٍ الآن': [{ sessions: [day('1', -1)] }, null, null],
  'حضر وبقي رأيه': [{ sessions: [day('1', -72)], attended: ['1'] }, 's', null],
  'اعتمد الفريق حضوره بلا أيام': [{ progress: { w: { status: 'done' } } }, 's', null],
  'رأيه اختياري وحضوره لم يُسجَّل': [{ sessions: [day('1', -72)], survey: { required: false } }, null, 'unrecorded'],
  'استبانة بلا أسئلة': [{ sessions: [day('1', -72)], attended: ['1'], survey: { config: {} } }, null, null],
  'حضوره لم يُسجَّل وبقي عمل': [{ sessions: [day('1', -72)], more: [upload] }, 'u', null],
};

describe('كل حالات الحضور: الزر والتذكير والمتابعة على قاعدة واحدة', () => {
  it.each(Object.entries(CASES))('%s', (_, [given, step, hold]) => {
    const j = build(given);
    const next = nextStep(j, NOW) || ownStep(j, NOW);
    expect(next?.item.id ?? null).toBe(step);
    expect(attendanceHold(j, NOW)?.kind ?? null).toBe(hold);
    const html = screen(j);
    const bar = html.match(/data-testid="next-bar".*?<\/div>/)?.[0] || '';
    // زر الرئيسية: موجود بخطوة، والخطوة في صفها ما يُضغط
    expect(bar.includes('<button')).toBe(!!step);
    if (step) expect(controls(html, step)).toBeGreaterThan(0);
    expect(html.includes('data-testid="attendance-hold"')).toBe(!!hold);
    // التذكير: الخطوة نفسها، أو لا تذكير
    const n = nudgeFor({ p, journey: j, progress: 40, now: NOW });
    if (step) expect([n.ok, n.step]).toEqual([true, next.item.title_ar]);
    else expect(n.ok, n.subject).toBe(false);
    if (hold) expect(n.why).toBe('held');
    // ملف المشارك في الإدارة يقول إن الأمر عندها
    expect(whereNow({ participant: p, journey: j }, NOW.getTime()).waiting_on.who).toBe(hold ? 'admin' : null);
  });

  it('ما ينتظر غيره لا يُعد عملًا بيده، ولا يُسأل عن يوم حضر نظيره مع مجموعة أخرى', () => {
    const [stage] = build({ sessions: [day('1', -72)] });
    const survey = stage.items.find((i) => i.id === 's');
    expect([!!survey.waits, canDo(survey, NOW)]).toEqual([true, false]);
    const a = workshopStatus({ sessions_required: 2 }, [day('1', -72, { day_key: 'd1' }), day('1b', -70, { day_key: 'd1' }), day('2', 40, { day_key: 'd2' })], new Set(['1b']), NOW.getTime());
    expect(attendanceGap({ kind: 'workshop', status: 'pending', activity: a }, NOW)).toBeNull();
  });
  it('الإدارة تقرأ السبب نفسه في متابعة الدفعة', () => {
    const j = build({ sessions: [day('1', -72)] });
    const m = journeyMap({ stages: j, people: [{ ...p, name: 'سارة', journey: j, milestones: [], dates: [] }], cohort: { name: 'د', starts_on: '2026-12-01' }, today: NOW, list: true, activity: true, roster: true });
    expect([m.members[0].turn, m.members[0].stuck[0].why]).toEqual(['admin', 'حضوره لم يُسجَّل ولا يوم قادم له']);
  });
});

describe('شاشة من ينتظر تسجيل حضوره', () => {
  const hold = (given) => { const j = build(given); return [attendanceHold(j, NOW), j]; };
  it('العنوان والسطر والأيام: لا يُقال إلا ما هو واقع', () => {
    const [h, j] = hold({ sessions: [day('1', -72), day('2', -48)], attended: ['1'], needed: 2, progress: { s: { status: 'done' } } });
    expect(holdTitleAr(h, 'سارة')).toBe('سارة، بقي تسجيل حضورك');
    expect(holdSayAr(h, j)).toBe('أنجزت ما عليك في «التدريب». يسجّل فريق البرنامج حضورك، ثم تُفتح مرحلتك التالية.');
    expect(holdDays(h).map((d) => d.state)).toEqual(['حضرت', 'لم يُسجَّل حضورك بعد']);
    const [w, k] = hold({ sessions: [day('1', -72)] });
    expect(holdSayAr(w, k)).toBe('يسجّل فريق البرنامج حضورك، ثم يُفتح ما بعده.');
    const [n, l] = hold({});
    expect([holdTitleAr(n, 'سارة'), holdSayAr(n, l), holdDays(n)]).toEqual(['سارة، بقي يوم تدريب يُحدد موعده', 'يحدد فريق البرنامج موعده ويظهر هنا، ثم يُفتح ما بعده.', []]);
  });
  it('زر واحد ذهبي قبل الطلب، وبعده ما وصل، ولا تذكير آلي بخطوة لم تعد بيده', () => {
    const j = build({ sessions: [day('1', -72)] });
    const nudge = { id: 'n', body: 'خطوتك التالية: رأيك في أيام التدريب.', by: null };
    const before = screen(j, { nudge });
    expect(before).toContain('سارة، بقي تسجيل حضورك');
    expect(before.match(/class="btn gold"/g)).toHaveLength(1);
    expect(before).toContain('حضرتُ، راجعوا التسجيل');
    expect(before).toContain('فاتني يوم، ما البديل؟');
    expect(before).not.toContain('nudge-banner');
    expect(screen(j, { nudge: { ...nudge, by: 'فريق البرنامج' } })).toContain('nudge-banner');
    const after = screen(j, { attendance: { requirement_id: 'w', asked: { kind: 'attended', at: at(-2) } } });
    expect(after).toContain('وصل طلبك إلى فريق البرنامج');
    expect(after).not.toContain('class="btn gold"');
  });
  it('حساب العرض لا يُطلب منه ما لا يكتبه', () => {
    const j = build({ sessions: [day('1', -72)] });
    const demo = me(j);
    demo.participant.is_demo = true;
    expect(renderToStaticMarkup(<Journey me={demo} onUpdate={() => {}} onHandbook={() => {}} onCapstone={() => {}} />)).not.toContain('attendance-hold');
  });
});

describe('السبرنتات: «سجّل حضورك» حيث يوجد رمز يُمسح وحده', () => {
  const live = (verify, o = {}) => {
    const act = workshopStatus({ verify }, [day('1', -1, o)], new Set(), NOW.getTime());
    const s = { key: 's1', title_ar: 'س1', status: 'active', stage_mode: 'required', sprint: { n: 1, of: 1, unit: 'سبرنت' }, items: [{ id: 'w', kind: 'workshop', title_ar: 'يوم', status: 'pending', required: true, activity: act }] };
    return stepAction(nextIn(sprintNow([s], { now: NOW }), NOW).item, NOW).label;
  };
  it('رمز القاعة، ورابط الانضمام، وما يسجّله المدرب', () => {
    expect(live('qr')).toBe('سجّل حضورك');
    expect(live('join', { mode: 'online', join_url: 'https://meet.example/x' })).toBe('انضم إلى جلستك');
    expect(live('manual')).toBe('اعرض جلستك');
  });
});

it('إجابات استبانة الرأي لا تخرج إلى الخبير، وما عداها كما هو', () => {
  const j = [{ key: 'a', items: [{ id: 's', kind: 'survey', status: 'done', answers: { q1: 'نص' } }, { id: 'u', kind: 'upload', answers: { file: { name: 'x' } } }] }];
  const [s] = withoutAnswers(j);
  expect([s.items[0].answers, s.items[0].status, s.items[1].answers]).toEqual([undefined, 'done', { file: { name: 'x' } }]);
  expect(j[0].items[0].answers).toEqual({ q1: 'نص' });
});

describe('ما ينتظر غيره لا يُعرض زرًا، وما عاد إليه لا يُنسى', () => {
  it('وثيقة قُيّمت تنتظر راعيها أو انتهاء مهلتها: لا زر ولا تذكير', () => {
    const doc = (status) => ({ id: 'c', code: 'P-CAP', kind: 'capstone', title_ar: 'وثيقة مبادرتك', required: true, status: 'pending', activity: { type: 'capstone', status } });
    const journey = (status) => [{ key: 'p', status: 'active', rules: {}, items: [doc(status)] }];
    expect(['draft', 'returned', 'submitted', 'accepted'].map((s) => nextStep(journey(s), NOW)?.item.id ?? null)).toEqual(['c', 'c', null, null]);
  });
  it('دعوة المدير: تُذكر ما لم تُرسل أو انقضت مهلتها، وتسكت ما دامت سارية أو وصل تقديرها', () => {
    const r = (status, h) => [{ phase: 'pre', status, expires_at: h == null ? null : at(h) }];
    const ask = (rows) => raterToInvite(rows, 'pre', NOW.getTime());
    expect([ask([]), ask(r('invited', -24)), ask([{ ...r('submitted')[0], phase: 'post' }])]).toEqual([true, true, true]);
    expect([ask(r('invited', 24)), ask(r('awaiting', -24)), ask(r('submitted', -24)), ask([...r('invited', -24), ...r('invited', 24)])]).toEqual([false, false, false, false]);
  });
  it('حضوره لم يُسجَّل ودعوته بيده: التذكير بالدعوة يبقى ظاهرًا', () => {
    const j = build({ sessions: [day('1', -72)] });
    expect(attendanceHold(j, NOW).asks).toBe(false);
    j[0].items.push({ id: 'm', code: 'T-360', kind: 'auto', auto: true, asks: true, required: true, status: 'pending', title_ar: 'تقدير المدير' });
    expect(attendanceHold(j, NOW).asks).toBe(true);
  });
});
