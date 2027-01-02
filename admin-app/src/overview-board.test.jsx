// @vitest-environment jsdom
// صف نتائج الدفعة وقائمة التعثر وطابور الخبراء في بيوتها: التحليل العام، والمتوقفون، والخبراء (تصور لوحة الإدارة 2026-12-14، والرئيسية 2026-12-23): العرض وحده،
// «لم يُقس بعد» بدل الصفر، وكل خلية رابط إلى مصدرها، والتذكير الجماعي admin.remind-stuck لما على المشارك وحده، والقارئ بلا تذكير
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let reply = {};
const calls = [];
vi.mock('./leaders.js', async (orig) => ({
  ...(await orig()),
  L: vi.fn((action, body) => { calls.push([action, body]); const r = reply[action]; return Promise.resolve(typeof r === 'function' ? r(body) : r ?? { success: true }); }),
}));
vi.mock('./ui.jsx', async (orig) => ({ ...(await orig()), useUI: () => ({ toast: () => {}, confirm: () => Promise.resolve(true), prompt: () => Promise.resolve('') }) }));
let phoneOn = false;
vi.mock('./mobile-ui.js', async (orig) => ({ ...(await orig()), usePhoneUi: () => phoneOn }));
const { default: StuckScreen, CohortBoard, SCORECARD_HREF } = await import('./screens/OverviewBoard.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
const flush = async () => { for (let i = 0; i < 8; i += 1) await act(async () => { await Promise.resolve(); }); };
const row = (id, extra = {}) => ({ cohort_id: id, name: `دفعة ${id}`, org: 'جهة', members: 5, stage: 'enrolled', stage_ar: 'بدأت دفعته', completion: { pct: 80, late: 1, members: 5 },
  initiatives: { submitted: 3, approved: 1 }, impact: null, rater: null, attendance: null, stuck: 2, ...extra });
const S = (id, reason, extra = {}) => ({ participant_id: id, name: `قائد ${id}`, cohort_id: 'c1', cohort: 'دفعة c1', reason, days: 4, owner: reason === 'approval' ? 'admin' : 'participant', remindable: reason !== 'approval', stopped: reason !== 'approval', quiet_days: 12, ...extra });
// معاينة الخادم: كل من طُلب يصله، إلا من في skip
const previewOf = (skip = []) => (b) => { const people = b.participant_ids.filter((id) => !skip.includes(id)).map((id) => ({ id, name: `قائد ${id}` })); return { success: true, count: people.length, skipped: skip.filter((id) => b.participant_ids.includes(id)).map((id) => ({ id, name: `قائد ${id}`, why: 'recent', reason: 'ذُكِّر قريبًا' })), groups: people.length ? [{ key: 'a', stage: 'الملف', step: '', sample: 'نص', people }] : [] }; };

beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); calls.length = 0; });
afterEach(() => { act(() => root.unmount()); host.remove(); reply = {}; phoneOn = false; window.location.hash = ''; });

describe('صف نتائج الدفعة', () => {
  it('لا يُرسم شيء بلا دفعات ولا متعثرين (الرد الفارغ لا يغير شكل المكتب)', async () => {
    await act(async () => root.render(<CohortBoard />));
    await flush();
    expect(host.textContent).toBe('');
  });
  it('«لم يُقس بعد» بدل الصفر، وكل خلية رابط إلى مصدرها', async () => {
    reply['admin.scorecard'] = { success: true, cohorts: [row('c1'), row('c2', { impact: { delta: 4.5, n: 3 }, rater: { delta: -1, n: 2 }, attendance: { pct: 90, held: 2 }, stuck: 0 })], stuck: [S('p1', 'profile')], stuck_total: 1 };
    await act(async () => root.render(<CohortBoard />));
    await flush();
    const c1 = host.querySelector('tr[data-cohort="c1"]');
    expect(c1.querySelector('[data-k="impact"]').textContent).toBe('لم يُقس بعد');
    expect(c1.querySelector('[data-k="rater"]').textContent).toBe('لم يُقس بعد');
    expect(c1.querySelector('[data-k="impact"]').textContent).not.toMatch(/\b0\b/);
    expect(c1.querySelector('[data-k="stage"] a').getAttribute('href')).toBe(SCORECARD_HREF.stage('c1'));
    expect(c1.querySelector('[data-k="completion"] a').getAttribute('href')).toBe('#/leaders/progress?cohort=c1');
    expect(c1.querySelector('[data-k="attendance"] a').getAttribute('href')).toBe('#/leaders/activities?cohort=c1');
    // عدد المتعثرين يفتح قسم «المتوقفون» على دفعته
    expect(c1.querySelector('[data-k="stuck"] a').getAttribute('href')).toBe('#/leaders/stuck?cohort=c1');
    const c2 = host.querySelector('tr[data-cohort="c2"]');
    expect(c2.querySelector('[data-k="impact"]').textContent).toContain('+4.5 نقطة');
    expect(c2.querySelector('[data-k="rater"]').textContent).toContain('-1 نقطة');
    expect(c2.querySelector('[data-k="attendance"]').textContent).toBe('90٪');
  });
});

describe('قائمة التعثر والتذكير الجماعي', () => {
  const data = { success: true, cohorts: [row('c1')], stuck: [S('p1', 'profile'), S('p2', 'approval'), S('p3', 'assessment_todo', { cohort_id: 'c2' })], stuck_total: 3 };
  const open1 = async (hash = '') => { window.location.hash = hash; reply['admin.scorecard'] = data; reply['admin.nudge-preview'] = previewOf(); reply['admin.nudge'] = (b) => ({ success: true, sent: b.participant_ids.length, skipped: {} }); await act(async () => root.render(<StuckScreen canWrite />)); await flush(); };
  const press = async (el) => { await act(async () => el.click()); await flush(); };
  const dialog = (t) => [...document.querySelectorAll('[role="dialog"] button')].find((b) => b.textContent.startsWith(t));
  it('الأولى للمتوقفين وحدهم، و«الكل» يُظهر من عند الإدارة بلا خانة اختيار، والمحدد يُذكَّر بمعرّفاته', async () => {
    await open1();
    expect([...host.querySelectorAll('#stuck-list li')].map((li) => li.dataset.reason)).toEqual(['profile', 'assessment_todo']);
    await press([...host.querySelectorAll('.stg-tabs button')].find((b) => b.textContent.startsWith('الكل')));
    expect(host.querySelectorAll('#stuck-list li').length).toBe(3);
    expect(host.querySelector('li[data-reason="approval"] input')).toBeNull();
    await press(host.querySelector('li[data-reason="profile"] input'));
    const btn = host.querySelector('.dy-dock .stg-go');
    expect(btn.textContent).toBe('ذكّر قائد');
    await press(btn);
    expect(calls.find(([a]) => a === 'admin.nudge')).toBeUndefined(); // المعاينة أولًا
    await press(dialog('أرسل'));
    expect(calls.find(([a]) => a === 'admin.nudge')[1]).toEqual({ participant_ids: ['p1'] });
  });
  it('الرابط بدفعة وسبب يصفّي القائمة، والذهبي يذكّر من في الاختيار وحدهم', async () => {
    await open1('#/leaders/stuck?cohort=c1&reason=profile');
    expect(host.querySelectorAll('#stuck-list li').length).toBe(1);
    await press(host.querySelector('.stg .stg-go'));
    expect(calls.find(([a]) => a === 'admin.nudge-preview')[1]).toEqual({ participant_ids: ['p1'] });
  });
  it('القارئ يرى القائمة بلا أزرار تذكير ولا خانات', async () => {
    reply['admin.scorecard'] = data;
    await act(async () => root.render(<StuckScreen canWrite={false} />));
    await flush();
    expect(host.querySelectorAll('#stuck-list input').length).toBe(0);
    expect([...host.querySelectorAll('button')].some((b) => b.textContent.startsWith('ذكّر'))).toBe(false);
  });
  it('الهاتف: عشرة صفوف أولًا ثم «و n آخرون»', async () => {
    phoneOn = true;
    reply['admin.scorecard'] = { ...data, stuck: Array.from({ length: 12 }, (_, i) => S(`p${i}`, 'profile')), stuck_total: 12 };
    await act(async () => root.render(<StuckScreen canWrite />));
    await flush();
    expect(host.querySelectorAll('#stuck-list li').length).toBe(10);
    expect(host.textContent).toContain('اعرض اثنين آخرين');
  });

  // ما أضافه تصميم 2026-12-26: على من الخطوة، وذهبي المشهد، والتذكير من السطر، ونتيجته بجواره
  const P = (id, name, reason, x = {}) => S(id, reason, { name, ...(reason === 'capstone' ? { owner: 'expert', remindable: false, stopped: false } : {}), ...x });
  const five = [P('p1', 'خالد السالم', 'profile'), P('p2', 'هند الغامدي', 'assessment_todo'), P('p3', 'عبد الله ناصر', 'profile', { cohort_id: 'c2' }), P('p4', 'نورة العتيبي', 'approval'), P('p5', 'تركي الشمري', 'capstone')];
  const open = async (stuck = five, props = {}, total = stuck.filter((x) => x.stopped).length) => {
    reply['admin.scorecard'] = { success: true, cohorts: [row('c1'), row('c2')], stuck, stuck_total: total };
    await act(async () => root.render(<StuckScreen canWrite onPerson={() => {}} {...props} />));
    await flush();
  };
  const click = async (el) => { await act(async () => el.click()); await flush(); };
  const tab = (t) => [...host.querySelectorAll('.stg-tabs button')].find((b) => b.textContent.startsWith(t));
  const asked = () => calls.filter(([a]) => a === 'admin.nudge-preview').map(([, b]) => b.participant_ids);
  const sent = () => calls.filter(([a]) => a === 'admin.nudge').map(([, b]) => b.participant_ids);

  it('المشهد يقول كم توقف بتعريف واحد، والتبويبات أعدادها من القائمة، وذهبيه يعاين ثم يرسل لمن يصلهم وحدهم', async () => {
    reply['admin.nudge-preview'] = previewOf(['p2']);
    reply['admin.nudge'] = (b) => ({ success: true, sent: b.participant_ids.length, skipped: {} });
    await open([...five, P('p6', 'ليلى الحربي', 'profile', { stopped: false, quiet_days: 2 })], {}, 3);
    expect(host.querySelector('.stg-line').textContent).toBe('3 مشاركين توقفوا');
    expect(host.querySelector('.stg-sub').textContent).toBe('الخطوة التالية عليهم، ولا نشاط لهم منذ أكثر من 10 أيام.');
    expect([...host.querySelectorAll('.stg-tabs button')].map((b) => b.textContent)).toEqual(['المتوقفون 3', 'في مهلتهم 1', 'عند الإدارة 1', 'عند الخبير 1', 'الكل 6']);
    const go = host.querySelector('.stg .stg-go');
    expect(go.textContent).toBe('ذكّر الثلاثة');
    await click(go);
    expect(asked()).toEqual([['p1', 'p2', 'p3']]);
    // العدد والمستثنون وأسماؤهم قبل الإرسال
    const dlg = document.querySelector('[role="dialog"]');
    expect(dlg.textContent).toContain('يصل التذكير إلى 2، ويُستثنى 1');
    expect([...dlg.querySelectorAll('details')].some((d) => d.textContent.includes('قائد p2'))).toBe(true);
    expect(sent()).toEqual([]);
    await click(dialog('أرسل'));
    expect(sent()).toEqual([['p1', 'p3']]);
    expect(dlg.querySelector('[role="status"]').textContent).toContain('أُرسل 2');
  });
  it('تعذّر العدّ يُقال ولا يُكتب صفر', async () => {
    await open(five, {}, null);
    expect(host.querySelector('.stg-line').textContent).toBe('تعذّر عدّ المتوقفين الآن');
  });
  it('الخادم يرسل أقدم الحالات وحدها: عدد الدفعة المختارة من صفها، ولا يُقال «لا أحد» ولم تصل أسطرها', async () => {
    const many = { cohorts: [row('c1', { stuck: 40 }), row('c2', { stuck: 7 })], stuck: [S('p1', 'profile')], stuck_total: 47 };
    window.location.hash = '#/leaders/stuck?cohort=c1';
    reply['admin.scorecard'] = { success: true, ...many };
    await act(async () => root.render(<StuckScreen canWrite />)); await flush();
    expect(host.querySelector('.stg-line').textContent).toContain('40');
    act(() => root.unmount()); root = createRoot(host);
    window.location.hash = '#/leaders/stuck?cohort=c2';
    await act(async () => root.render(<StuckScreen canWrite />)); await flush();
    expect(host.querySelector('.stg-line').textContent).toContain('7');
    expect(host.textContent).not.toContain('لا أحد');
  });
  it('التبويب في الرابط ويبقى معه، ولا ذهبي حيث لا يُذكَّر أحد، وسبب لا يخص التبويب يُرفع', async () => {
    window.location.hash = '#/leaders/stuck?owner=expert';
    await open();
    expect(host.querySelectorAll('.stk-list li')).toHaveLength(1);
    expect(host.querySelector('.stk-list [data-k="act"]').textContent).toBe('عند الخبير');
    expect(host.querySelector('.stg-go')).toBeNull();
    await click(tab('المتوقفون'));
    expect(window.location.hash).toBe('#/leaders/stuck');
    const sel = host.querySelector('select[aria-label="السبب"]');
    expect([...sel.options].map((o) => o.textContent)).toEqual(['كل الأسباب', 'لم يكمل ملفه (2)', 'لم يبدأ القياس (1)']);
    await act(async () => { sel.value = 'profile'; sel.dispatchEvent(new Event('change', { bubbles: true })); });
    expect(window.location.hash).toBe('#/leaders/stuck?reason=profile');
    await click(tab('عند الإدارة'));
    expect(window.location.hash).toBe('#/leaders/stuck?owner=admin');
    expect(host.querySelectorAll('.stk-list li')).toHaveLength(1);
  });
  it('«ذكّر» في السطر لصاحبه وحده، وما وصل يخرج من التحديد وحده، وتحديد غيره باقٍ', async () => {
    reply['admin.nudge-preview'] = previewOf();
    reply['admin.nudge'] = { success: false, message: 'الخادم مشغول' };
    await open();
    const li = (id) => host.querySelectorAll('.stk-list li')[id];
    await click(li(0).querySelector('input')); await click(li(1).querySelector('input'));
    expect(host.querySelector('.dy-dock .stg-go').textContent).toBe('ذكّر خالد وهند');
    await click(li(1).querySelector('[data-k="act"] button'));
    expect(asked()).toEqual([['p2']]);
    await click(dialog('أرسل'));
    expect(document.querySelector('[role="dialog"] .act-err').textContent).toContain('الخادم مشغول');
    reply['admin.nudge'] = { success: true, sent: 1, skipped: {} };
    await click(dialog('أعد'));
    await click(dialog('إغلاق'));
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(host.querySelectorAll('.stk-list input:checked')).toHaveLength(1);
    await click(host.querySelector('.dy-clear'));
    expect(host.querySelector('.dy-dock')).toBeNull();
  });
  it('لا أحد متوقف، ودفعة بلا متوقفين، وتعذّر القراءة بمحاولة ثانية', async () => {
    await open([]);
    expect(host.querySelector('.stg-line').textContent).toBe('لا أحد متوقف الآن');
    act(() => root.unmount()); root = createRoot(host);
    window.location.hash = '#/leaders/stuck?cohort=c9';
    await open();
    expect(host.querySelector('.stg-line').textContent).toBe('لا أحد توقف في هذه الدفعة');
    await click([...host.querySelectorAll('button')].find((b) => b.textContent === 'عد إلى المتوقفين'));
    expect(host.querySelectorAll('.stk-list li')).toHaveLength(3);
    act(() => root.unmount()); root = createRoot(host);
    reply['admin.scorecard'] = { success: false, message: 'انقطع' };
    await act(async () => root.render(<StuckScreen canWrite />));
    await flush();
    expect(host.querySelector('[role="alert"]').textContent).toContain('انقطع');
    reply['admin.scorecard'] = { success: true, cohorts: [], stuck: five, stuck_total: 5 };
    await click(host.querySelector('[role="alert"] button'));
    expect(host.querySelectorAll('.stk-list li')).toHaveLength(3);
  });
});

describe('من يتابع المتوقف', () => {
  it('السطر تحت صاحبه وحده، والتعذّر يُقال فوق القائمة ولا يغيّر صفوفها', async () => {
    reply['admin.scorecard'] = { success: true, cohorts: [row('c1')], stuck: [S('p1', 'profile'), S('p2', 'approval')], stuck_total: 2 };
    reply['admin.followups'] = { success: true, ready: true, people: { p1: [{ mine: false, by: 'هند السالم', due_on: '2099-01-04' }] } };
    await act(async () => root.render(<StuckScreen canWrite />));
    await flush();
    expect(calls.find(([a]) => a === 'admin.followups')[1]).toEqual({ marks: true });
    expect([...host.querySelectorAll('#stuck-list li')].map((li) => li.querySelector('.fu-mark')?.textContent.slice(0, 18) || '')).toEqual(['بمتابعة هند السالم']);
    reply['admin.followups'] = { success: false, message: 'x' };
    await act(async () => window.dispatchEvent(new Event('mi:followups')));
    await flush();
    expect([host.querySelectorAll('.fu-mark').length, host.querySelectorAll('#stuck-list li').length, host.textContent.includes('تعذّر عرض من يتابعهم')]).toEqual([0, 1, true]);
  });
});

