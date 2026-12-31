// @vitest-environment jsdom
// «نظرة عامة» في لوحة الجهة على الهاتف: الترتيب، وجملة الأسبوع الهادئ وحدودها، وما يُطوى وما لا يُطوى، وما كُتب يبقى مع تدوير الشاشة
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ORG_VIEW_AR as V } from '../../supabase/functions/leaders-api/org-view-text.js';
import { SUS_ITEMS } from '../../supabase/functions/leaders-api/sus.js';
import { ORG_ASK_AR as A } from '../../supabase/functions/leaders-api/org-ask.js';
import { orgMe } from '../../e2e/org-fixture.js';

let me, again = () => ({ success: false });
vi.mock('./api.js', async (orig) => ({ ...(await orig()), coordCall: vi.fn(async (a) => (a === 'coord.me' ? me : a === 'coord.scorecard' ? me.preload.scorecard : a === 'coord.dashboard' ? again() : { success: true })) }));
const { coordSession } = await import('./api.js');
const { default: OrgPortal } = await import('./screens/OrgPortal.jsx');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const screen = { narrow: true, on: new Set() };
const turn = (narrow) => act(async () => { screen.narrow = narrow; screen.on.forEach((f) => f()); });
const ASK = { cohort_id: 'c1', cohort: 'دفعة الخريف', state: 'now', title: 'البناء', ask: '', from: '2026-12-20', to: '2027-01-02', day: null, need: 'أتح لهم وقتًا.' };
const RATER = { id: 'r1', participant_id: 'p1', participant: 'سارة العتيبي', email: 'a@b.co', full_name: 'خالد', relation_ar: 'المدير', phase: 'pre', flags_ar: ['بريد عام'] };
const NONE = { success: true, cohorts: [], stuck: [], stuck_counts: [], remind_counts: [], remind: { enabled: true, left: 60 } };

let el, root;
beforeEach(() => {
  screen.narrow = true; screen.on.clear(); coordSession.set('t'.repeat(40)); window.scrollTo = () => {}; Element.prototype.scrollIntoView = () => {}; globalThis.requestAnimationFrame = (f) => f();
  window.matchMedia = (q) => ({ get matches() { return q.includes('760') && screen.narrow; }, addEventListener: (_, f) => screen.on.add(f), removeEventListener: (_, f) => screen.on.delete(f), addListener() {}, removeListener() {} });
});
afterEach(() => { act(() => root.unmount()); el.remove(); delete window.matchMedia; });
const open = async (edit = () => {}, o = {}) => {
  me = orgMe(o); me.preload.dashboard.asks = []; edit(me.preload.dashboard, me.preload);
  history.replaceState(null, '', '/org'); el = document.createElement('div'); document.body.append(el); root = createRoot(el);
  await act(async () => { root.render(<OrgPortal />); }); await act(async () => {});
};
const q = (id) => el.querySelector(`[data-testid="${id}"]`);
const inOrder = (...xs) => xs.every((x, i) => !i || !!(xs[i - 1].compareDocumentPosition(x) & Node.DOCUMENT_POSITION_FOLLOWING));
const btn = (t) => [...el.querySelectorAll('button')].find((b) => b.textContent.includes(t));
const click = (x) => act(async () => { x.click(); });

describe('«نظرة عامة» على الهاتف', () => {
  it('المطلوب، فالمقيّمون، فمن توقف، فالأرقام، فالدفعات، فالأسطر، فالخصوصية. وعدد المتوقفين في الصفحة ولا يُعرض ثانية', async () => {
    await open((d) => { d.asks = [ASK]; d.raters_pending = [RATER]; });
    expect(inOrder(q('org-ask'), el.querySelector('#ra-h'), q('org-stuck'), q('org-kpis'), q('org-board'), q('org-lines'), el.querySelector('.op-privacy'))).toBe(true);
    expect(q('org-kpis').querySelectorAll('li')).toHaveLength(4);
    expect(q('org-kpi-stuck').textContent).toBe('5');
    expect(q('org-kpi-stuck').closest('li').hidden).toBe(true);
    // زر التقرير صار سطرًا، ولا نسخة ثانية منه
    expect(el.querySelector('.op-report')).toBeNull();
    expect(q('org-line-report').textContent).toBe(V.report);
  });
  it('الحاسوب: الأرقام أولًا والأسباب ظاهرة والمرحلة الخالية في اللوحة', async () => {
    screen.narrow = false;
    await open((d) => { d.asks = [ASK]; });
    expect(inOrder(q('org-kpis'), q('org-ask'), q('org-stuck'))).toBe(true);
    expect(q('cc-reason-pick').closest('details')).toBeNull();
    expect(q('org-board').querySelectorAll('.ob-t thead th')).toHaveLength(4);
    expect(q('org-kpi-stuck').closest('li').hidden).toBe(false);
    for (const id of ['org-lines', 'cc-others', 'org-calm']) expect(q(id), id).toBeNull();
  });
  it('أسبوع هادئ: جملة واحدة بلا زر تذكير، ولا تُقال مع أي طلب، ولا فوق قائمة تعذرت، ولا بلا علم بالطلبات', async () => {
    const shut = () => { act(() => root.unmount()); el.remove(); };
    await open((d, p) => { p.scorecard = NONE; });
    expect(q('org-calm').textContent).toBe(V.calm);
    expect(q('cc-remind')).toBeNull();
    expect(q('cc-none')).toBeNull();
    for (const edit of [(d) => { d.asks = [ASK]; }, (d) => { d.raters_pending = [RATER]; }, (d) => { d.kpis.seats_waiting = 1; }, (d) => { d.own_cohorts = 0; }, (d) => { delete d.asks; }, (d) => { d.asks_failed = ['c1']; }, (d) => { d.by_cohort = Array.from({ length: 9 }, (_, i) => ({ ...d.by_cohort[0], cohort_id: `c${i + 1}` })); }]) {
      shut();
      await open((d, p) => { p.scorecard = NONE; edit(d); });
      expect(q('org-calm')).toBeNull();
      expect(q('cc-none').textContent).toBe(V.noneStuck);
    }
    shut();
    await open((d, p) => { p.scorecard = { success: false, message: 'انقطع الاتصال' }; });
    expect(q('org-calm')).toBeNull();
    expect(el.textContent).toContain('انقطع الاتصال');
    me.preload.scorecard = NONE;
    await click(btn('حاول مرة أخرى'));
    expect(q('org-calm')).toBeTruthy();
  });
  it('المطلوب من الجهة حين تتعذر قراءته: يُقال ولا يختفي القسم، والإعادة في مكانها، ومعها ما قُرئ لغير الدفعة المتعذرة', async () => {
    for (const narrow of [true, false]) {
      screen.narrow = narrow;
      await open((d) => { d.asks = null; d.asks_failed = ['c1']; });
      expect(q('org-ask').textContent).toContain(A.failed);
      // إعادة تعذّرت: اللوحة كلها باقية والزر يعود
      again = () => ({ success: false });
      await click(btn(A.retry));
      expect(q('org-ask-failed')).toBeTruthy();
      expect(q('org-kpis')).toBeTruthy();
      expect(btn(A.retry).disabled).toBe(false);
      again = () => ({ ...me.preload.dashboard, asks: [ASK], asks_failed: [] });
      await click(btn(A.retry));
      expect(q('org-ask-failed')).toBeNull();
      expect(q('org-ask').textContent).toContain(ASK.need);
      act(() => root.unmount()); el.remove();
    }
    await open((d) => { d.asks = [ASK]; d.asks_failed = ['c2']; });
    expect(q('org-ask').textContent).toContain(ASK.need);
    expect(q('org-ask').textContent).toContain(A.failedRest);
  });
  it('من خطوتهم على غيره في سطر بعدد كل جهة، وقول «أقدم …» خارج الطي، والأسباب سطر ولو قصرت القائمة', async () => {
    await open((d, p) => { p.scorecard.stuck_counts = p.scorecard.stuck_counts.map((x) => (x.reason === 'approval' ? { ...x, n: 14 } : x)); });
    expect(q('cc-others').querySelector('summary small').textContent).toBe('إدارة البرنامج 14، الخبير 1');
    expect(q('cc-others').open).toBe(false);
    expect(q('cc-others').querySelectorAll('[data-testid="cc-stuck-row"]')).toHaveLength(2);
    expect(q('cc-others-capped').textContent).toBe(`${V.others}: ${V.capped(2, 15)}`);
    expect(q('cc-others-capped').closest('details')).toBeNull();
    expect(q('cc-reason').querySelector('summary').textContent).toContain(V.oneReason);
    expect(inOrder(q('cc-group'), q('cc-remind'), q('cc-others'), q('cc-reason'))).toBe(true);
  });
  it('لا أحد تُذكَّر خطوته: لا زر معطّل، ومن ينتظرون غيره مفتوحون', async () => {
    await open((d, p) => { const s = p.scorecard; s.stuck = s.stuck.filter((x) => x.owner !== 'participant'); s.stuck_counts = s.stuck.map((x) => ({ cohort_id: x.cohort_id, reason: x.reason, n: 1 })); s.remind_counts = []; });
    expect(q('cc-remind')).toBeNull();
    expect(q('cc-others').open).toBe(true);
    // لا وعد بتذكير لا يجد أحدًا: السطر مرشح أسباب
    expect(q('cc-reason').querySelector('summary').textContent).toContain(V.reason);
    expect(el.textContent).not.toContain(V.oneReason);
  });
  it('مرحلة لا أحد فيها من أي دفعة لا تُرسم، ومن في غيرها كما هو', async () => {
    await open();
    expect([...q('org-board').querySelectorAll('.ob-t thead th')].map((x) => x.firstChild.textContent)).toEqual(['القياس المبدئي', 'التعلم والتطبيق', 'مبادرة التخرج']);
    expect(q('org-board').querySelectorAll('tbody tr[data-cohort="c1"] td')).toHaveLength(3);
  });
  it('سطر الأثر بالكلام المحسوب: ارتفع وانخفض بأسماء المحاور، ولا سطر لأثر محجوب', async () => {
    await open((d) => { d.impact.cohort.leadership.diff = -2; });
    expect(q('org-line-impact').querySelector('small').textContent).toBe('ارتفع في إدارة المشروعات وتحويل المشروع إلى أثر، وانخفض في تمكين القائد');
    expect(V.brief.impactSay([{ name: 'أ', diff: 1 }, { name: 'ب', diff: 2 }, { name: 'ج', diff: 3 }])).toBe('ارتفع في المحاور الثلاثة');
    expect(V.brief.impactSay([{ name: 'أ', diff: 0 }])).toBe('لم يتغير');
    expect(q('org-line-initiatives').querySelector('small').textContent).toBe('واحدة تجاوزت المهلة');
    act(() => root.unmount()); el.remove();
    await open((d) => { d.impact.suppressed = 5; });
    expect(q('org-line-impact')).toBeNull();
  });
  it('دفعة مختارة: سطر الأثر بلا قيمة، فالأثر محسوب للجهة كلها', async () => {
    await open((d) => { d.asks = [ASK]; });
    expect(q('org-line-impact').querySelector('small')?.textContent).toBeTruthy();
    await click(btn('دفعة الخريف'));
    expect(q('org-line-impact').querySelector('small')?.textContent || '').toBe('');
  });
  it('راعٍ تنفيذي: مقاعد تنتظر بعد الأثر لا فوقه', async () => {
    await open((d) => { d.asks = [ASK]; d.kpis.seats_waiting = 2; }, { perms: { list: false, activity: false, initiatives: false } });
    expect(inOrder(q('org-brief-impact'), q('org-ask'), q('org-seats-waiting'), q('org-kpis'))).toBe(true);
    expect(el.querySelectorAll('[data-testid="org-seats-waiting"]')).toHaveLength(1);
  });
  it('راعٍ تنفيذي: الأثر، فالأرقام الأربعة بلا لون إنذار، فالمبادرات، وجملة صلاحيته آخرًا بلا تكرار', async () => {
    await open((d) => { d.asks = [ASK]; }, { perms: { list: false, activity: false, initiatives: false } });
    expect(inOrder(q('org-sponsor'), q('org-brief-impact'), q('org-ask'), q('org-kpis'), q('org-brief-initiatives'), q('org-aggregate'), el.querySelector('.op-privacy'))).toBe(true);
    expect([...q('org-kpis').querySelectorAll('li')].filter((x) => x.hidden || x.classList.contains('op-bad'))).toHaveLength(0);
    expect(el.querySelectorAll('[data-testid="org-aggregate"]')).toHaveLength(1);
  });
  it('قبل أول دعوة: نسخ الرابط هو الذهبي وحده، والمقاعد مرة. وبلا رابط يصير الذهبي للمراسلة', async () => {
    await open(undefined, { empty: true });
    const gold = () => [...q('org-start').querySelectorAll('.btn.gold')].map((x) => x.textContent);
    expect(gold()).toEqual([V.copy]);
    expect(q('org-start').textContent).toContain('لجهتك 20 مقعدًا.');
    expect(q('org-start').textContent).not.toContain('شُغل');
    act(() => root.unmount()); el.remove();
    await open((d) => { d.org.join_url = null; }, { empty: true });
    expect(gold()).toEqual([V.mail]);
  });
  it('تدوير الشاشة يبدل الترتيب ولا يضيع سببًا كُتب ولا إجابة استبيان', async () => {
    await open((d, p) => { d.raters_pending = [RATER]; p.sus = { success: true, due: true }; });
    await click(btn('لا أعتمده'));
    const area = () => el.querySelector('.raters-awaiting textarea');
    await act(async () => { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(area(), 'لا يعمل معه'); area().dispatchEvent(new Event('input', { bubbles: true })); });
    const sus = () => el.querySelector('[data-row="sus"]');
    expect(inOrder(q('org-lines'), sus(), el.querySelector('.op-privacy'))).toBe(true);
    await click(sus().querySelector('[role="radio"]'));
    await turn(false);
    expect(area().value).toBe('لا يعمل معه');
    await click(btn('ابدأ'));
    expect(el.querySelectorAll('.sus-list [aria-checked="true"]')).toHaveLength(1);
    expect(el.querySelectorAll('.sus-list > li')).toHaveLength(SUS_ITEMS.length);
    await turn(true);
    expect(area().value).toBe('لا يعمل معه');
  });
  it('تدوير الشاشة لا يغلق «تفاصيل المراحل ومواعيدها» ولا يعيد الدفعة المفتوحة فيها', async () => {
    await open();
    const box = q('org-board-full');
    box.open = true;
    const heads = () => [...q('org-board-full').querySelectorAll('[aria-expanded]')];
    const was = heads().map((x) => x.getAttribute('aria-expanded'));
    expect(was.length).toBeGreaterThan(1);
    await click(heads()[was.indexOf('false')]);
    const now = heads().map((x) => x.getAttribute('aria-expanded'));
    expect(now).not.toEqual(was);
    for (const narrow of [false, true]) {
      await turn(narrow);
      expect(q('org-board-full')).toBe(box);
      expect(box.open).toBe(true);
      expect(heads().map((x) => x.getAttribute('aria-expanded'))).toEqual(now);
    }
  });
});

describe('بقية العروض على الهاتف: لا خطأ يُطوى', () => {
  const to = async (v) => { await click(q(`org-tab-${v}`)); await act(async () => {}); };
  const row = (t) => [...el.querySelectorAll('.stp-row')].find((r) => r.querySelector('summary')?.textContent.includes(t));

  it('تعذّرت نتائج الدفعات أو فريق البرنامج: سطرها مفتوح وعليه أنها تعذّرت', async () => {
    await open((d, p) => { d.program_team = { error: 'تعذر عرض الفريق' }; p.scorecard = { success: false, message: 'تعذّرت النتائج' }; });
    await to('impact');
    for (const [t, say] of [['نتائج دفعات جهتك', 'تعذّرت النتائج'], [V.phone.team, 'تعذر عرض الفريق']]) {
      expect(row(t).open, t).toBe(true); expect(row(t).textContent).toContain(V.phone.failed); expect(row(t).textContent).toContain(say);
    }
    // إعادة محاولة ناجحة: يبقى السطر مفتوحًا على نتيجته
    me.preload.scorecard = NONE;
    await click(row('نتائج دفعات جهتك').querySelector('.stp-body button'));
    expect(row('نتائج دفعات جهتك').open).toBe(true); expect(row('نتائج دفعات جهتك').textContent).not.toContain('تعذّر');
  });

  it('لا بيانات فلا سطر: بلا 360 ولا فريق ولا مسارات، وبلا مبادرات تبقى الجملة وحدها', async () => {
    await open((d) => { d.feedback360 = null; d.program_team = []; d.permissions = { ...d.permissions, scores: false }; d.initiatives = []; });
    await to('impact');
    for (const t of [V.phone.f360, V.phone.team, V.phone.tracks]) expect(row(t), t).toBeUndefined();
    await to('initiatives');
    expect(q('org-no-initiatives')).toBeTruthy(); expect(q('org-initiatives')).toBeNull();
  });

  it('تدوير الجهاز لا يغلق لوحة تنزيل القائمة ولا يمحو ما اختير فيها، وموضعها تحت القائمة على الهاتف وبجانب العدد على الحاسوب', async () => {
    await open(); await to('people');
    await vi.waitFor(async () => { await act(async () => {}); expect(btn('تنزيل القائمة')).toBeTruthy(); });
    await click(btn('تنزيل القائمة'));
    const boxes = () => [...el.querySelectorAll('.pdl fieldset input')].map((x) => x.checked);
    const free = [...el.querySelectorAll('.pdl fieldset input')].find((x) => !x.disabled);
    const before = boxes(); await click(free); const chosen = boxes();
    expect(chosen).not.toEqual(before);
    expect(el.querySelector('.op-dl-end .pdl')).toBeTruthy();
    const panel = el.querySelector('.pdl');
    await turn(false);
    expect(el.querySelector('.op-people-acts .pdl')).toBe(panel); expect(boxes()).toEqual(chosen);
    await turn(true);
    expect(el.querySelector('.op-dl-end .pdl')).toBe(panel); expect(boxes()).toEqual(chosen);
  });

  it('من لا يرى الأسماء: سطر المبادرة يبدأ بحالها لا بفاصلة', async () => {
    await open((d) => { d.initiatives = d.initiatives.map((x) => ({ ...x, full_name: null })); });
    await to('initiatives');
    const said = [...el.querySelectorAll('[data-testid="org-initiative"] summary small')].map((x) => x.textContent);
    expect(said.length).toBeGreaterThan(0);
    for (const t of said) expect(t).not.toMatch(/^\s*،/);
  });
});
