// @vitest-environment jsdom
// سهولة الاستخدام: الرئيسية، والقائمة الكاملة، والمتوقفون، والرؤية الشاملة، وجدول التقدم، والاعتماد الجماعي
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let reply = {};
const calls = [], said = [];
vi.mock('./leaders.js', async (orig) => ({
  ...(await orig()),
  L: vi.fn((action, body) => { calls.push([action, body]); const r = reply[action]; return Promise.resolve(typeof r === 'function' ? r(body) : r ?? { success: true }); }),
}));
let asks = 0;
const toast = (m) => said.push(m), confirm = () => { asks += 1; return Promise.resolve(true); };
vi.mock('./ui.jsx', async (orig) => ({ ...(await orig()), useUI: () => ({ toast, confirm, prompt: () => Promise.resolve('') }) }));
let box;
vi.mock('./pending.js', async (orig) => ({ ...(await orig()), useInbox: () => box, refreshPending: vi.fn() }));

const { default: StuckScreen } = await import('./screens/OverviewBoard.jsx');
const { default: Waiting } = await import('./screens/Waiting.jsx');
const { default: Insight } = await import('./screens/Insight.jsx');
const { default: ProgressTable } = await import('./screens/ProgressTable.jsx');
const { default: BulkApprove } = await import('./screens/BulkApprove.jsx');
const { default: LevelCard } = await import('./screens/LevelCard.jsx');
const { moreKindsAr } = await import('./home.js');
const { kindRows } = await import('../../supabase/functions/leaders-api/inbox.js');
const { PIPELINE: INSIGHT_KEYS } = await import('../../supabase/functions/leaders-api/insight.js');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
const flush = async () => { for (let i = 0; i < 12; i += 1) await act(async () => { await Promise.resolve(); }); };
const show = async (el) => { await act(async () => root.render(el)); await flush(); };
const again = async (el) => { act(() => root.unmount()); root = createRoot(host); await show(el); };
const btn = (t, el = host) => [...el.querySelectorAll('button')].find((b) => b.textContent.trim() === t);
const click = async (el) => { await act(async () => el.click()); await flush(); };
const type = (el, v) => act(async () => { Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, v); el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); });
const sent = (a) => calls.filter(([x]) => x === a).map(([, b]) => b);
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); calls.length = 0; said.length = 0; asks = 0; reply = {}; box = [null, () => {}]; sessionStorage.clear(); });
afterEach(() => { act(() => root.unmount()); host.remove(); window.location.hash = ''; localStorage.clear(); });

describe('المتوقفون', () => {
  const S = (id, reason, x = {}) => ({ participant_id: id, name: `قائد ${id}`, cohort_id: 'c1', cohort: 'دفعة أ', reason, days: 4, owner: 'participant', remindable: true, stopped: true, quiet_days: 12, ...x });
  const preview = (b) => ({ success: true, count: b.participant_ids.length, skipped: [], groups: [{ key: 'a', stage: 'الملف', step: '', sample: 'نص', people: b.participant_ids.map((id) => ({ id, name: id })) }] });
  const dlg = (t) => [...document.querySelectorAll('[role="dialog"] button')].find((b) => b.textContent.startsWith(t));
  const card = (stuck) => ({ success: true, cohorts: [{ cohort_id: 'c1', name: 'دفعة أ' }, { cohort_id: 'c2', name: 'دفعة ب' }], stuck, stuck_total: stuck.length });
  const screen = () => <StuckScreen canWrite onPerson={() => {}} />;
  beforeEach(() => { window.location.hash = '#/leaders/stuck'; });
  const all = () => host.querySelector('.dy-bar input');

  it('تعذّر الإرسال يبقى في النافذة بمحاولة ثانية بلا تأكيد آخر، والتحديد باقٍ حتى يصل', async () => {
    reply = { 'admin.scorecard': card([S('p1', 'profile'), S('p2', 'profile')]), 'admin.nudge-preview': preview, 'admin.nudge': { success: false, message: 'الخادم مشغول' } };
    await show(screen());
    await click(all());
    await click(host.querySelector('.dy-dock .stg-go'));
    await click(dlg('أرسل'));
    expect(document.querySelector('.act-err').textContent).toContain('الخادم مشغول');
    expect(host.querySelectorAll('.dy-list input:checked')).toHaveLength(2);
    reply['admin.nudge'] = { success: true, sent: 2, skipped: {} };
    await click(dlg('أعد'));
    expect(asks).toBe(0);
    expect(sent('admin.nudge').at(-1)).toEqual({ participant_ids: ['p1', 'p2'] });
    expect(document.querySelector('[role="dialog"] [role="status"]').textContent).toContain('أُرسل 2');
    await click(dlg('إغلاق'));
    expect(host.querySelectorAll('.dy-list input:checked')).toHaveLength(0);
  });
  it('تحديد الكل لمن يُذكَّر وحده، والزر بعد التحديد، وما فوق الخمسين يُعاين ويصل على دفعات، والتعذّر في الثانية لا يعيد على الأولى', async () => {
    const many = Array.from({ length: 60 }, (_, i) => S(`p${i}`, 'profile'));
    let fail = true;
    reply = { 'admin.scorecard': card([...many, S('x', 'approval', { owner: 'admin', remindable: false, stopped: false })]), 'admin.nudge-preview': preview,
      'admin.nudge': (b) => (b.participant_ids.length === 10 && fail ? { success: false, message: 'انقطع' } : { success: true, sent: b.participant_ids.length, skipped: {} }) };
    window.location.hash = '#/leaders/stuck?owner=all';
    await show(screen());
    expect(host.querySelector('.dy-dock')).toBeNull();
    await click(all());
    expect(host.querySelectorAll('.dy-list li')).toHaveLength(61);
    const x = host.querySelector('li[data-reason="approval"]');
    expect(x.querySelector('[data-k="pick"]').textContent).toBe('عند الإدارة');
    expect(x.querySelector('[data-k="act"] a').getAttribute('href')).toBe('#/leaders/review?kind=approval&item=x');
    await click(btn('ذكّر المحددين (60)'));
    expect(sent('admin.nudge-preview').map((b) => b.participant_ids.length)).toEqual([50, 10]);
    await click(dlg('أرسل'));
    expect(document.querySelector('.act-err').textContent).toContain('أُرسل 50 وتعذّر الباقي');
    fail = false;
    await click(dlg('أعد'));
    expect(sent('admin.nudge').map((b) => b.participant_ids.length)).toEqual([50, 10, 10]);
    expect(document.querySelector('[role="dialog"] [role="status"]').textContent).toContain('أُرسل 60');
  });
  it('التصفية في الرابط، والفارغ يقول تصفيته ويعود إلى الكل', async () => {
    reply = { 'admin.scorecard': card([S('p1', 'profile')]) };
    window.location.hash = '#/leaders/stuck?reason=profile';
    await show(screen());
    await type(host.querySelector('select'), 'c2');
    expect(window.location.hash).toBe('#/leaders/stuck?cohort=c2&owner=all&reason=profile');
    expect(host.querySelector('.dy-list')).toBeNull();
    await click(btn('عد إلى المتوقفين'));
    expect(window.location.hash).toBe('#/leaders/stuck');
    expect(host.querySelectorAll('.dy-list li')).toHaveLength(1);
  });
});

describe('الرئيسية', () => {
  it('ما فيه متأخر يسبق الأكثر عددًا، وسطر الباقي يقول إن كان فيه متأخر', () => {
    const it2 = (kind, id, late) => ({ kind, id, days: 3, late, to: {} });
    const items = [it2('model', 1), it2('model', 2), it2('model', 3), it2('sponsor', 4, true)];
    expect(kindRows({ success: true, items, counts: { model: 3, sponsor: 1 } }).map((r) => r.kind)).toEqual(['sponsor', 'model']);
    expect(moreKindsAr([{ late: 1 }, { late: 0 }, { late: 0 }])).toBe('و3 أنواع أخرى، منها واحد متأخر');
    expect(moreKindsAr([{ late: 0 }, { late: 0 }, { late: 0 }])).not.toContain('متأخر');
  });
});

describe('القائمة الكاملة', () => {
  const Q = (id, name) => ({ kind: 'requirement', kind_ar: 'متطلب للمراجعة', id, title: name, sub: 'خطة', days: 3, to: { tab: 'participants', id } });
  const items = [Q('p1:r', 'سارة'), Q('p2:r', 'عمر'), { kind: 'approval', kind_ar: 'اعتماد مسار', id: 'p3', title: 'خالد', days: 9, late: true, to: { tab: 'participants', id: 'p3' } }];
  const row = (t) => [...host.querySelectorAll('.wt-list li')].find((x) => x.textContent.includes(t));
  const kinds = () => host.querySelector('select[aria-label="نوع البند"]');
  beforeEach(() => {
    window.location.hash = '#/leaders/waiting';
    box = [{ success: true, items, counts: { requirement: 2, approval: 1 }, total: 3, late: 1 }, () => {}];
    reply = { 'admin.reviews': { success: true, submitted: ['p1', 'p2'].map((p) => ({ participant_id: p, requirement_id: 'r', evidence_path: null, stage_requirements: { kind: 'check' } })) } };
  });
  it('النوع باسم سطره في الرئيسية، ويبقى في الرابط ويصل معه إلى المراجعة', async () => {
    await show(<Waiting canWrite />);
    expect(kinds().textContent).toContain('اعتماد المسارات (1)');
    await type(kinds(), 'approval');
    expect(window.location.hash).toBe('#/leaders/waiting?kind=approval');
    await again(<Waiting canWrite />);
    expect(host.querySelectorAll('.wt-list li')).toHaveLength(1);
    await click(btn('خالد'));
    expect(new URLSearchParams(window.location.hash.split('?')[1]).get('list')).toBe('kind=approval');
  });
  it('أعداد الأنواع من العرض المختار', async () => {
    window.location.hash = '#/leaders/waiting?view=late';
    await show(<Waiting canWrite />);
    expect(kinds().textContent).toBe('كل الأنواعاعتماد المسارات (1)');
  });
  it('زر الاعتماد بعد التحديد، والمتعذر على بنده بسببه ومحاولته تُبقي علم الجماعي', async () => {
    reply['admin.review'] = (b) => (b.participant_id === 'p2' ? { success: false, message: 'انقطع الاتصال' } : { success: true });
    await show(<Waiting canWrite />);
    expect(host.querySelector('.dy-dock')).toBeNull();
    await click(host.querySelector('.dy-bar input'));
    await click(btn('اعتمد 2'));
    expect(row('سارة').querySelector('[role="alert"]')).toBeNull();
    expect(row('عمر').querySelector('[role="alert"]').textContent).toContain('انقطع الاتصال');
    reply['admin.review'] = { success: true };
    await click(btn('حاول مرة أخرى', row('عمر')));
    expect(sent('admin.review').at(-1)).toEqual({ participant_id: 'p2', requirement_id: 'r', status: 'done', bulk: true });
    expect(host.querySelector('[role="alert"]')).toBeNull();
  });
  it('ملاحظة الإعادة تعود بعد المغادرة، وتُمسح بعد الإرسال وحده', async () => {
    await show(<Waiting canWrite />);
    await click(btn('أعد بملاحظة', row('سارة')));
    await type(host.querySelector('textarea'), 'أضف الدليل');
    await again(<Waiting canWrite />);
    expect(row('سارة').querySelector('textarea').value).toBe('أضف الدليل');
    expect(row('سارة').textContent).toContain('استعدنا مسودتك');
    reply['admin.review'] = { success: false, message: 'انقطع الاتصال' };
    await click(btn('أرسل الإعادة'));
    expect(row('سارة').querySelector('[role="alert"]').textContent).toContain('انقطع الاتصال');
    expect(host.querySelector('textarea').value).toBe('أضف الدليل');
    reply['admin.review'] = { success: true };
    await click(btn('أرسل الإعادة'));
    await again(<Waiting canWrite />);
    expect(host.querySelector('textarea')).toBeNull();
  });
});

describe('مشهد القائمة الكاملة وأقسامها', () => {
  const Q = (kind, id, days, x = {}) => ({ kind, id, title: `قائد ${id}`, sub: '', days, to: { tab: 'participants', id }, ...x });
  const boxOf = (items, x = {}) => [{ success: true, items, total: items.length, late: items.filter((i) => i.late).length, counts: items.reduce((c, i) => ({ ...c, [i.kind]: (c[i.kind] || 0) + 1 }), {}), ...x }, () => {}];
  const row = (t) => [...host.querySelectorAll('.wt-list li')].find((x) => x.textContent.includes(t));
  const items = [Q('model', 'm', 40, { sub: 'نموذج المشكلة' }), Q('erasure', 'e', 26, { soon: true }), Q('approval', 'a', 9, { late: true, sub: 'جهة أ', org: 'جهة أ' }), Q('payment_held', 'p', 2, { late: true, to: { tab: 'payments', id: 'p' } })];
  beforeEach(() => { window.location.hash = '#/leaders/waiting'; box = boxOf(items); });

  it('المتأخر قسم أول ثم ما في وقته، والذهبي واحد إلى أقدم المتأخر ويعود إلى القائمة', async () => {
    await show(<Waiting canWrite />);
    expect([...host.querySelectorAll('.dy-h')].map((h) => h.textContent)).toEqual(['تأخرت 2', 'في وقتها 2']);
    expect(host.querySelector('.stg-sub').textContent).toBe('اثنان منها تأخرا، وأقدمها منذ 9 أيام');
    expect(host.querySelectorAll('.stg-go')).toHaveLength(1);
    expect(host.querySelector('.stg-go').getAttribute('href')).toBe('#/leaders/review?kind=approval&item=a&from=waiting');
    expect([...host.querySelectorAll('.stg-tabs button')].map((b) => b.textContent)).toEqual(['كلها 4', 'المتأخر 2', 'أكثر من 7 أيام 3']);
    expect(row('قائد e').textContent).toContain('موعده قريب');
    expect(row('قائد p').querySelector('.dy-a').textContent).toBe('قرّر');
    // الجهة مرة واحدة تحت الاسم، ولو أرسلها خادم أقدم في sub وحده
    expect(row('قائد a').textContent.match(/جهة أ/g)).toHaveLength(1);
    box = boxOf([Q('approval', 'a', 9, { sub: 'جهة أ' })]);
    await again(<Waiting canWrite />);
    expect(row('قائد a').querySelector('.wt-who').textContent).toBe('قائد aجهة أ');
    await click(host.querySelector('.stg-back'));
    expect(window.location.hash).toBe('#/leaders/overview');
  });
  it('فوق الستين يُقال، والمتأخر لا يحجبه ما هو أقدم منه بلا مهلة', async () => {
    box = boxOf([...Array.from({ length: 61 }, (_, i) => Q('model', `m${i}`, 90)), Q('sponsor', 'late', 5, { late: true })]);
    await show(<Waiting canWrite />);
    expect(host.querySelectorAll('.wt-list li')).toHaveLength(60);
    expect(row('قائد late')).toBeTruthy();
    expect(host.textContent).toContain('يُعرض 60 من 62');
  });
  it('طلبات التواصل سطر واحد في الجانب، وبلا جانب حين لا شيء فيه', async () => {
    await show(<Waiting canWrite contacts={1} contactsLate={1} />);
    const s = host.querySelector('.stg-side');
    expect(s.textContent).toBe('طلبات التواصلطلبان، واحد تأخر الرد عليهرد الآن');
    expect(s.querySelector('a').getAttribute('href')).toBe('#/contacts?status=open&late=0');
    await again(<Waiting canWrite />);
    expect(host.querySelector('.stg-side')).toBeNull();
  });
  it('التحميل والتعذر والفارغ: لا يُقال «لا شيء» قبل القراءة ولا مع نوع لم يُقرأ', async () => {
    box = [null, () => {}];
    await show(<Waiting canWrite />);
    expect(host.querySelector('#inbox-h').textContent).toBe('نقرأ ما ينتظرك');
    const load = vi.fn();
    box = [{ success: false, message: 'انقطع الاتصال' }, load];
    await again(<Waiting canWrite />);
    expect(host.textContent).toContain('انقطع الاتصال');
    await click(btn('حاول مرة أخرى'));
    expect(load).toHaveBeenCalled();
    box = boxOf([], { skipped: ['capstone'] });
    await again(<Waiting canWrite />);
    expect(host.querySelector('#inbox-h').textContent).toBe('لا شيء فيما قرأناه');
    expect(host.textContent).toContain('تعذّرت قراءة: وثائق المبادرات');
    box = boxOf([]);
    await again(<Waiting canWrite />);
    expect(host.querySelector('#inbox-h').textContent).toBe('لا شيء ينتظرك');
    expect(host.querySelector('.stg-go, .stg-pg')).toBeNull();
  });
  it('قسم خلا بعد حسم آخر بنوده وفي غيره ما ينتظر: يُسمّى وحده، ويُقال ما بقي في سواه، وفعله القائمة كلها', async () => {
    window.location.hash = '#/leaders/waiting?tab=capstones';
    const say = () => host.querySelector('#inbox-h').textContent;
    box = boxOf([Q('approval', 'p1', 9, { late: true }), Q('approval', 'p2', 2)], { late: 1, by_tab: { participants: { n: 2, late: 1 } } });
    await show(<Waiting canWrite contacts={3} />);
    expect(say()).toBe('لا شيء ينتظر في «المبادرات»');
    expect(host.querySelector('.stg-say').textContent).toContain('في الأقسام الأخرى قراران ينتظرانك، واحد منها تأخر');
    expect(host.textContent).not.toContain('كل القرارات محسومة');
    expect(host.textContent).not.toContain('لا شيء ينتظرك');
    expect(host.querySelectorAll('.stg-go')).toHaveLength(1);
    await click(btn('اعرض القائمة كلها'));
    expect(window.location.hash).toBe('#/leaders/waiting');
    expect(say()).toBe('قراران ينتظرانك');
    // ما لم يُقرأ في غيره لا يُقال معه إن كل شيء محسوم، ولا ينسب النقص إلى القسم
    window.location.hash = '#/leaders/waiting?tab=capstones';
    box = boxOf([], { skipped: ['approval'] });
    await again(<Waiting canWrite />);
    expect(say()).toBe('لا شيء ينتظر في «المبادرات»');
    expect(host.textContent).toContain('بعض الأنواع لم يُقرأ');
    expect(host.textContent).not.toContain('كل القرارات محسومة');
    box = boxOf([], { skipped: ['capstone'] });
    await again(<Waiting canWrite />);
    expect(say()).toBe('لا شيء فيما قرأناه من «المبادرات»');
  });
});

describe('الرؤية الشاملة', () => {
  const g = (key, name, x = {}) => ({ key, name, total: 6, stuck: 2, waiting: 3, approved_pct: 50, active_pct: 20, completed_pct: 0, stages: { ...Object.fromEntries(INSIGHT_KEYS.map((k) => [k, 0])), approval: 2, placed: 1 }, metrics: { registered: 6, awaiting_admin: 3 }, ...x });
  const data = { success: true, by_org: { groups: [g('o1', 'جهة')], total: g('all', 'الكل') }, by_cohort: { groups: [g('c1', 'دفعة أ')], total: g('all', 'الكل') }, experts: [] };
  const screen = () => <Insight onPerson={() => {}} onExpert={() => {}} />;
  beforeEach(() => { window.location.hash = '#/leaders/insight'; reply = { 'admin.insight': data, 'admin.changes': { success: true, changes: [], more: false } }; });

  it('التبويب في الرابط وبالأسهم، ولكل تبويب لوحته', async () => {
    await show(screen());
    const tab = (k) => host.querySelector(`#ins-tab-${k}`);
    await act(async () => tab('org').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true })));
    await flush();
    expect(window.location.hash).toBe('#/leaders/insight?tab=cohort');
    expect(document.activeElement).toBe(tab('cohort'));
    expect(host.querySelector('[role="tabpanel"]').getAttribute('aria-labelledby')).toBe('ins-tab-cohort');
    window.location.hash = '#/leaders/insight?tab=changes';
    await again(screen());
    expect(tab('changes').getAttribute('aria-selected')).toBe('true');
    // أعداد المراحل للجهات والدفعات وحدها، فلا تبقى فوق السجل
    expect(host.querySelector('[data-testid="insight-flow"]')).toBeNull();
  });
  it('الأرقام روابط إلى أصحابها، ومن ينتظر فوق أعمدته', async () => {
    await show(screen());
    const href = (x) => x.getAttribute('href');
    const stops = (k) => host.querySelector(`.ins-outs [data-k="${k}"] a`);
    // المسجلون، ومن لم يُنهِ القياس، ومحطتا من ينتظر الإدارة كل منهما إلى قائمتها
    expect(href(host.querySelector('[data-metric="registered"] a'))).toBe('#/leaders/participants?');
    expect(href(host.querySelector('a.stg-go2'))).toBe('#/leaders/participants?view=stuck');
    expect(host.querySelector('[data-metric="awaiting_admin"]').textContent).toBe('3 ينتظرون قرارك');
    expect(href(stops('approval'))).toBe('#/leaders/participants?status=pending_approval');
    expect(href(stops('placed'))).toMatch(/^#\/leaders\/participants\?.+/);
    expect(href(host.querySelector('.stg-go'))).toBe(href(stops('approval')));
    // الصفر والنسبة رقمان بلا قائمة تطابقهما، فلا رابط لهما
    expect(stops('profile')).toBeNull();
    expect(host.querySelector('.ins-pct a')).toBeNull();
    const heads = [...host.querySelectorAll('.ins-heads th')];
    expect(heads.map((x) => x.textContent)).toEqual(expect.arrayContaining(['ينتظر المشارك', 'ينتظر الإدارة']));
    const span = [...host.querySelectorAll('.ins-heads > *')].reduce((n, x) => n + x.colSpan, 0);
    expect(span).toBe(host.querySelectorAll('thead tr:last-child th').length);
  });
  it('تعذّر السجل: الرسالة وزرها، بلا عدد 0 ولا «لا أحداث»', async () => {
    window.location.hash = '#/leaders/insight?tab=changes';
    reply['admin.changes'] = { success: false, message: 'انقطع الاتصال' };
    await show(screen());
    const panel = () => host.querySelector('[role="tabpanel"]').textContent;
    expect(panel()).toContain('انقطع الاتصال');
    expect(panel()).not.toMatch(/لا أحداث|0/);
    reply['admin.changes'] = { success: true, changes: [], more: false };
    await click(btn('حاول مرة أخرى'));
    expect(panel()).toContain('لا أحداث');
  });
});

describe('جدول التقدم', () => {
  const page = { success: true, members: 2, total: 0, per: 50, counts: { late: 0, ready_unsent: null }, rows: [], next_cursor: null, cohort: { id: 'c1', name: 'دفعة أ' } };
  it('تعذّر الجدول يُعاد من مكانه، وما لم يُحسب يُقال، والفارغ بالتصفية يمسحها', async () => {
    window.location.hash = '#/leaders/progress?cohort=c1&preset=late';
    reply = { 'admin.programs': { success: true, cohorts: [{ id: 'c1', name: 'دفعة أ' }] }, 'admin.progress-table': { success: false, message: 'انقطع الاتصال' } };
    await show(<ProgressTable canWrite onPerson={() => {}} />);
    expect(host.querySelector('[role="alert"]').textContent).toContain('انقطع الاتصال');
    expect(host.textContent).not.toContain('لا أحد');
    reply['admin.progress-table'] = page;
    await click(btn('حاول مرة أخرى'));
    expect(host.querySelector('[data-testid="pt-preset-ready_unsent"]').textContent).toContain('لم يُحسب بعد');
    expect(host.querySelector('[data-testid="pt-preset-ready_unsent"]').tagName).toBe('DIV');
    expect(host.textContent).toContain('لا أحد بهذه التصفية');
    await click(btn('امسح التصفية'));
    expect(window.location.hash).not.toContain('preset');
  });
});

describe('الاعتماد الجماعي', () => {
  const plan = { success: true, ready: [{ id: 'a', full_name: 'أ', levels: {} }, { id: 'b', full_name: 'ب', levels: {} }], held: [{ id: 'h', full_name: 'ح', holds: [{ text: 'حدّي' }] }], mail: null };
  const closed = vi.fn();
  it('تعذّر كله: المعاينة باقية والزر نفسه يعيد', async () => {
    reply['admin.approve-bulk'] = (b) => (b.dry_run ? plan : { success: false, message: 'انقطع الاتصال' });
    await show(<BulkApprove ids={['a', 'b', 'h']} onClose={closed} onPerson={() => {}} />);
    await click(btn('اعتمد 2'));
    expect(host.querySelector('[role="alert"]').textContent).toContain('لم يُعتمد أحد: انقطع الاتصال');
    expect(host.textContent).toContain('سيُعتمد 2');
    reply['admin.approve-bulk'] = { success: true, results: [{ id: 'a', ok: true }, { id: 'b', ok: true }], held: plan.held, sample: [] };
    await click(btn('حاول مرة أخرى'));
    expect(sent('admin.approve-bulk').at(-1)).toEqual({ participant_ids: ['a', 'b', 'h'] });
    expect(host.querySelector('.ba-sum').textContent).toBe('اعتُمد 2، وبقي واحد لمراجعتك');
    expect(btn('حاول مرة أخرى')).toBeUndefined();
  });
  it('تعذّر بعضهم: المحاولة لهم وحدهم، والخلاصة تجمع المحاولتين', async () => {
    reply['admin.approve-bulk'] = (b) => (b.dry_run ? plan : { success: true, results: b.participant_ids.includes('a') ? [{ id: 'a', ok: true }, { id: 'b', full_name: 'ب', ok: false, error: 'مشغول' }] : [{ id: 'b', ok: true }], held: b.participant_ids.includes('a') ? plan.held : [], sample: [] });
    await show(<BulkApprove ids={['a', 'b', 'h']} onClose={closed} onPerson={() => {}} />);
    await click(btn('اعتمد 2'));
    expect(host.querySelector('.ba-sum').textContent).toBe('اعتُمد واحد، وتعذّر واحد، وبقي واحد لمراجعتك');
    await click(btn('حاول مرة أخرى'));
    expect(sent('admin.approve-bulk').at(-1)).toEqual({ participant_ids: ['b'] });
    expect(host.querySelector('.ba-sum').textContent).toBe('اعتُمد 2، وبقي واحد لمراجعتك');
  });
});

describe('بطاقة المستوى', () => {
  const card = (results) => <LevelCard prof={null} latest={results ? { assessment_results: results } : null} model={{}} canWrite levels={{}} setLevels={() => {}} notes={{}} setNotes={() => {}} currentLevel={() => null} onApprove={() => {}} onAnswers={() => {}} />;
  it('ما لم يُقس يُقال مرة لكل بُعد بلا مؤشر ولا أشرطة، والمقيس كما كان', async () => {
    await show(card(null));
    expect([...host.querySelectorAll('.lc-none')].map((x) => x.textContent)).toEqual(['لم يُقس', 'لم يُقس', 'لم يُقس']);
    expect(host.textContent).not.toMatch(/لا مؤشر|لا قياس|المؤشر/);
    expect(host.querySelector('.lc-tier')).toBeNull();
    await show(card([{ dimension: 'impact', behavior_pct: 60, skill_pct: null, knowledge_pct: null, evaluation: { composite: 55, level: 'beginner' } }]));
    expect(host.querySelectorAll('.lc-none')).toHaveLength(2);
    expect([...host.querySelectorAll('.lc-tier')].map((x) => x.getAttribute('aria-label'))).toEqual(['ممارسة 60٪', 'مواقف لا قياس', 'معرفة لا قياس']);
  });
});

describe('نتائج الدفعات على الهاتف', () => {
  it('أقسام بخط فاصل بلا صندوق، والسطر كله رابطه بارتفاع لمس', () => {
    const css = readFileSync(resolve(__dirname, 'impact.css'), 'utf8');
    const phone = css.slice(css.indexOf('@media (max-width: 640px)'));
    expect(phone).toMatch(/\.im-pg \.sc-table tr \{[^}]*border: 0;[^}]*border-bottom: 1px solid var\(--s-hair\)/);
    expect(phone).toMatch(/\.im-pg \.sc-table td \{[^}]*min-height: var\(--s-tap\)/);
    expect(phone).toContain('.im-pg .sc-table td .la-link::after');
  });
});
