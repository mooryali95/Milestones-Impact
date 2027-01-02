// @vitest-environment jsdom
// سهولة البرامج والدفعات والجلسات والتذكير: سبب المنع تحت حقله، وما لم يُحفظ يُسأل عنه باسمه، والفشل يبقى في مكانه ومعه طريق الإعادة
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const net = vi.hoisted(() => ({ calls: [], reply: {} }));
vi.mock('./leaders.js', async (orig) => ({ ...(await orig()), L: vi.fn((a, b) => { net.calls.push([a, b]); const r = net.reply[a]; return Promise.resolve(typeof r === 'function' ? r(b) : r ?? { success: false, message: `بلا رد: ${a}` }); }) }));
const { default: CohortWizard } = await import('./screens/CohortWizard.jsx');
const { default: CohortPage } = await import('./screens/CohortPage.jsx');
const { default: CohortRoster } = await import('./screens/CohortRoster.jsx');
const { default: Programs } = await import('./screens/Programs.jsx');
const { default: Activities } = await import('./screens/Activities.jsx');
const { NudgeReport, NudgeSheet } = await import('./screens/Nudges.jsx');
const { exportCount } = await import('./ExportButton.jsx');
const { viewOf, viewQuery } = await import('./sessions-now.js');
const { UIProvider } = await import('./ui.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
const flush = async () => { for (let i = 0; i < 8; i += 1) await act(async () => { await Promise.resolve(); }); };
const show = async (el) => { await act(async () => root.render(<UIProvider>{el}</UIProvider>)); await flush(); };
const button = (t, within = document) => [...within.querySelectorAll('button')].find((b) => b.textContent.trim() === t);
const press = async (el) => { await act(async () => { el.click(); }); await flush(); };
const pick = async (el, v) => { await act(async () => { Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, v); el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); }); await flush(); };
const sent = (a) => net.calls.filter(([x]) => x === a).map(([, b]) => b);
const css = (p) => readFileSync(resolve(__dirname, p), 'utf8');
const plusDays = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

beforeEach(() => {
  sessionStorage.clear(); localStorage.clear(); window.location.hash = '#/leaders/programs'; window.scrollTo = () => {}; Element.prototype.scrollIntoView = vi.fn();
  Object.assign(net, { calls: [], reply: {} });
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); delete Element.prototype.scrollIntoView; vi.useRealTimers(); });

describe('«دفعة جديدة» نافذة واحدة', () => {
  const data = { organizations: [{ id: 'o1', name: 'جمعية', status: 'active' }], cohorts: [], programs: [{ id: 'p1', name: 'القادة', requirements: 3, versions: [{ id: 'v1', number: 1, label: 'أ' }] }] };
  it('الناقص سطر تحت حقله وعليه التركيز، ويزول باختياره', async () => {
    await show(<CohortWizard data={data} onClose={() => {}} />);
    await press(button('أنشئ الدفعة'));
    const org = host.querySelector('select[aria-label="الجهة"]');
    expect(document.activeElement).toBe(org);
    expect(org.getAttribute('aria-invalid')).toBe('true');
    expect(document.getElementById(org.getAttribute('aria-describedby')).textContent).toBe('اختر الجهة');
    expect(sent('admin.cohort-save')).toEqual([]);
    await pick(org, 'o1');
    // الاسم يُقترح من الجهة، فلا يبقى ناقص
    expect(host.querySelector('.cohort-wizard [role="alert"]')).toBeNull();
    expect(host.querySelector('#f-name').value).toBe('دفعة جمعية');
  });
  it('الاسم الناقص تحت حقله، وفشل الحفظ سطر ثابت فوق الأزرار ولا يضيع ما كُتب', async () => {
    net.reply['admin.cohort-save'] = { success: false, message: 'تعذّر الاتصال بالخادم' };
    await show(<CohortWizard data={data} preset={{ organization_id: 'o1' }} onClose={() => {}} />);
    const name = host.querySelector('#f-name');
    await pick(name, '');
    await press(button('أنشئ الدفعة'));
    expect(document.activeElement).toBe(name);
    expect(host.querySelector('#f-name-err').textContent).toBe('اكتب اسم الدفعة');
    await pick(name, 'دفعة الخريف');
    await press(button('أنشئ الدفعة'));
    expect(host.querySelector('.cohort-wizard [role="alert"]').textContent).toContain('تعذّر الاتصال بالخادم');
    expect(document.querySelector('[data-testid="toast-error"]')).toBeNull();
    expect(host.querySelector('#f-name').value).toBe('دفعة الخريف');
  });
  it('برنامج بلا متطلبات يُقال فور اختياره، ولا «ما سيحدث» معه', async () => {
    const bare = { ...data, programs: [...data.programs, { id: 'p2', name: 'فارغ', requirements: 0, versions: [] }] };
    await show(<CohortWizard data={bare} preset={{ organization_id: 'o1', program_id: 'p2' }} onClose={() => {}} />);
    expect(host.querySelector('#wiz-program-err').textContent).toContain('بلا متطلبات بعد');
    expect(host.querySelector('[data-testid="wiz-effect"]')).toBeNull();
    await pick(host.querySelector('#wiz-program'), 'p1');
    expect(host.querySelector('[data-testid="wiz-effect"]').textContent).toContain('ولا يصل أحدًا بريد الآن');
  });
});

const M = (id, x = {}) => ({ id, name: id, status: 'enrolled', state: 'ontime', late: false, stage_keys: ['a'], track_keys: [], late_keys: [], stage: 'التدريب', tracks: [], days: 3, turns: ['participant'], stuck: [], progress: 40, services: [], attendance: null, consult: null, done_at: [], waiting: [], ws: [], ...x });
const C = (x = {}) => ({ id: 'c1', name: 'سفراء', program_id: 'p1', program_version_id: 'v1', starts_on: plusDays(-10), ends_on: plusDays(20), status: 'running', members: 2, is_default: false, ...x });
const journey = () => ({ success: true, at: new Date().toISOString(), visit: { since: null, first: true, stored: true }, roster: [M('سارة'), M('فهد', { status: 'pending_approval' })],
  journey_map: { program: { name: 'القادة' }, cohort: { name: 'سفراء', starts_on: plusDays(-10), today_stage: 'a', is_default: false }, lanes: { tracks: [] }, totals: { total: 2 }, stages: [{ key: 'a', title: 'التدريب', window: { from: plusDays(-10), to: plusDays(20) }, here: 2, done: 0, of: 2 }] } });

describe('«المشاركون» في ملف الدفعة', () => {
  const src = (r = journey()) => ({ want: true, ask() {}, r, reload: vi.fn(), onRead() {} });
  const other = { success: true, cohorts: [{ id: 'c1', name: 'سفراء', status: 'running' }, { id: 'c2', name: 'دفعة الربيع', status: 'running' }], programs: [], organizations: [] };
  const box = (n) => host.querySelector(`input[aria-label="تحديد ${n}"]`);
  const dock = () => host.querySelector('[data-testid="cr-bulk"]');
  const open = async (r, more = {}) => { net.reply['admin.programs'] = other; const s = src(r); await show(<CohortRoster c={C()} canWrite src={s} {...more} />); return s; };

  it('شريط المحددين: ذهبي واحد «اعتمد الجاهز» وبجواره «ذكّر»، والبقية كلها خلف «إجراءات أخرى»', async () => {
    await open();
    expect(box('فهد').closest('label').className).toBe('dy-pick');
    await press(box('فهد'));
    expect(dock().textContent).toContain('1 محدد');
    expect(host.querySelector('.cr-table').compareDocumentPosition(dock()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect([...dock().querySelectorAll('.stg-go')].map((b) => b.textContent)).toEqual(['اعتمد الجاهز']);
    expect(button('ذكّر', dock())).toBeTruthy();
    const more = dock().querySelector('.dy-menu');
    expect(more.hidden).toBe(true);
    await press(button('إجراءات أخرى', dock()));
    expect(more.hidden).toBe(false);
    for (const t of ['سجّل حضورهم في جلسة', 'جلسة مع مستشار', 'غيّر الحالة', 'انقل إلى دفعة أخرى']) expect(button(t, more), t).toBeTruthy();
    await press(button('غيّر الحالة', more));
    expect(document.querySelector('[data-testid="status-dialog"]')).toBeTruthy();
    await press(button('إلغاء', document.querySelector('[data-testid="status-dialog"]')));
    await press(button('إجراءات أخرى', dock())); await press(button('انقل إلى دفعة أخرى', dock()));
    expect(document.querySelector('[data-testid="enroll-dialog"]').textContent).toContain('دفعة الربيع');
    await press(button('إلغاء', document.querySelector('[data-testid="enroll-dialog"]')));
    // مع من لا ينتظر الاعتماد يُذكر عدد من ينتظره، وبدونه «ذكّر» هو الذهبي
    await press(box('سارة'));
    expect(dock().querySelector('.stg-go').textContent).toBe('اعتمد الجاهز (1)');
    await press(box('فهد'));
    expect(dock().querySelector('.stg-go').textContent).toBe('ذكّر');
    await press(button('إلغاء التحديد', dock()) || (await press(button('إجراءات أخرى', dock())), button('إلغاء التحديد', dock())));
    expect(dock()).toBeNull();
  });
  it('فوق الخمسين: كل فعل يقول إنه لأول 50، والحد مكتوب في الشريط', async () => {
    await open({ ...journey(), roster: Array.from({ length: 60 }, (_, i) => M(`عضو ${i + 1}`)) });
    await press(host.querySelector('input[aria-label="تحديد الكل"]'));
    expect(dock().textContent).toContain('60 محددًا 50 في كل مرة');
    expect(dock().querySelector('.stg-go').textContent).toBe('ذكّر أول 50');
    for (const t of ['سجّل حضور أول 50 في جلسة', 'جلسة مع مستشار لأول 50']) expect(button(t, dock()), t).toBeTruthy();
    await press(dock().querySelector('.stg-go'));
    expect(sent('admin.nudge-preview')[0].participant_ids).toHaveLength(50);
  });
  it('الصف: من ينتظر الاعتماد «راجع» إلى طابور المراجعة، ومن عليه الدور «ذكّر» وحده ولا يمس التحديد ولا يفتح ملفه', async () => {
    const seen = [];
    await open(journey(), { onPerson: (id) => seen.push(id) });
    const go = host.querySelector('a[aria-label="راجع طلب فهد"]');
    expect(go.getAttribute('href')).toMatch(/^#\/leaders\/review\?/);
    expect(decodeURIComponent(go.getAttribute('href'))).toContain('فهد');
    await press(box('فهد'));
    await press(host.querySelector('button[aria-label="ذكّر سارة"]'));
    expect(sent('admin.nudge-preview')[0].participant_ids).toEqual(['سارة']);
    expect(dock().textContent).toContain('1 محدد');
    expect(seen).toEqual([]);
    await press(host.querySelector('.cr-table tbody tr'));
    expect(seen).toHaveLength(1);
  });
  it('المطّلع: لا خانات ولا أفعال في الصفوف، والدور يُقرأ نصًا', async () => {
    await open(journey(), { canWrite: false });
    expect(host.querySelectorAll('.cr-table input, .cr-table tbody button, .cr-table tbody a')).toHaveLength(0);
    expect(host.querySelectorAll('.cr-table tbody tr')).toHaveLength(2);
  });
  it('«تصدير»: الملفان و«تحديث» في قائمة، ونافذة التصدير تبقى بعد إغلاقها', async () => {
    const s = await open();
    const list = host.querySelector('.cr-file-in');
    expect(list.className).toBe('cr-file-in');
    await press(button('تصدير'));
    expect(list.className).toContain('open');
    expect([...list.querySelectorAll(':scope > button')].map((b) => b.textContent.trim())).toEqual(['تصدير Excel', 'تنزيل البيانات', 'تحديث']);
    await press(button('تصدير Excel', list));
    expect(list.className).toBe('cr-file-in');
    expect(document.querySelector('[role="dialog"][aria-label="تصدير Excel"], form[aria-label="تصدير Excel"]')).toBeTruthy();
    await press(button('تصدير')); await press(button('تحديث', list));
    expect(s.reload).toHaveBeenCalledTimes(1);
    expect(css('cohort-journey.css')).toMatch(/\.cr-file-in:not\(\.open\) > button \{ display: none; \}/);
  });
  it('«منذ آخر زيارة»: ثلاثة سطور والباقي خلف «المزيد»، والسطر يصفّي، والمدة خلف «غيّر المدة»', async () => {
    const at = new Date().toISOString(); const h = (n) => new Date(Date.now() - n * 36e5).toISOString();
    const roster = [M('سارة', { joined_at: h(2) }), M('فهد', { late: true, late_at: h(3), state: 'late' }), M('ريم', { ws: [{ id: 'w', title: 'ورشة', at: h(5), attended_at: h(4) }], waiting: [h(3)], done_at: [h(2)] })];
    await open({ ...journey(), at, visit: { since: h(48), first: false, stored: true }, roster });
    const lines = () => [...host.querySelectorAll('.cs-line')];
    const n = lines().length;
    expect(n).toBeGreaterThan(0); expect(n).toBeLessThanOrEqual(3);
    const rest = [...host.querySelectorAll('.cs-quiet')].find((b) => b.textContent.startsWith('المزيد'));
    if (rest) { await press(rest); expect(lines().length).toBeGreaterThan(3); }
    await press(lines()[0]);
    expect(host.querySelector('[data-testid="cs-only"]')).toBeTruthy();
    expect(lines()[0].getAttribute('aria-pressed')).toBe('true');
    await press(button('اعرض الكل'));
    expect(host.querySelectorAll('.cr-table tbody tr')).toHaveLength(3);
    const panel = host.querySelector('#cs-span');
    expect(panel.hidden).toBe(true);
    await press(button('غيّر المدة'));
    expect(panel.hidden).toBe(false);
    expect([...panel.querySelectorAll('[role="group"] button')].map((b) => b.textContent)).toEqual(['آخر زيارة', 'أمس', '7 أيام']);
    expect(button('اعتبرها مقروءة', panel)).toBeTruthy();
  });
});

describe('مدد الرحلة غير المحفوظة', () => {
  const HUB = { kind: 'org', link: 'https://x.sa/j', items: [{ key: 'intake', title: 'التسجيل', ok: true, detail: '', action: null }, { key: 'approval', title: 'اعتماد المشاركين', ok: false, detail: '', action: 'approve' }], missing: 1 };
  const stages = [{ key: 'a', title_ar: 'القياس', sort: 1, active: true, default_days: 10 }, { key: 'b', title_ar: 'التدريب', sort: 2, active: true, default_days: 20 }];
  const page = async (over = {}) => {
    net.reply = { 'admin.cohort-journey': journey, 'admin.milestones': { success: true, milestones: [] }, 'admin.cohort-workshops': { success: true, sessions: [], trainers: [] }, 'admin.days-grid': { success: false, message: 'لا' },
      'admin.cohort-definition': { success: true, program_id: 'p1', version: { id: 'v1', number: 1, label: 'أ' }, stages, requirements: [], hidden: [], sessions: [] }, ...net.reply };
    await show(<CohortPage c={C({ pending_approval: 2 })} hub={HUB} canWrite orgName={() => 'الجهة'} progName={() => 'القادة'} version={{ number: 1 }} onBack={over.onBack || (() => {})} on={{ reload() {}, edit() {}, exports() {}, person() {}, approve() {} }} />);
  };
  const tab = (k) => press(host.querySelector(`#cohort-tab-${k}`));
  const asked = () => document.querySelector('.mid-box')?.textContent || '';
  it('تبديل التبويب والرجوع والقائمة الجانبية وإغلاق المتصفح تسأل، وبلا تعديل لا سؤال', async () => {
    const back = vi.fn();
    window.location.hash = '#/leaders/programs/c1';
    await page({ onBack: back });
    await tab('journey');
    await press(button('عدّل المدد'));
    await tab('dates');
    expect(asked()).toBe('');
    await tab('journey');
    await press(button('عدّل المدد'));
    await press(host.querySelector('.jx-step button:last-of-type'));
    expect(host.querySelector('[aria-label="حفظ الخطة"]').textContent).toContain('غير محفوظ');
    await tab('dates');
    expect(asked()).toContain('لديك تعديلات لم تُحفظ في الرحلة');
    await press(button('إلغاء', document.querySelector('.mid-box')));
    expect(host.querySelector('[aria-label="حفظ الخطة"]').textContent).toContain('غير محفوظ');
    await press(host.querySelector('.stg-back'));
    expect(asked()).toContain('في الرحلة');
    await press(button('إلغاء', document.querySelector('.mid-box')));
    expect(back).not.toHaveBeenCalled();
    const unload = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(unload);
    expect(unload.defaultPrevented).toBe(true);
    const oldURL = window.location.href;
    await act(async () => { window.history.pushState(null, '', '#/leaders/orgs'); window.dispatchEvent(new HashChangeEvent('hashchange', { oldURL, newURL: window.location.href })); });
    expect(asked()).toContain('في الرحلة');
    expect(window.location.hash).toContain('#/leaders/programs/c1');
    await press(button('إلغاء', document.querySelector('.mid-box')));
    await tab('dates');
    await press(button('متابعة دون حفظ'));
    expect(host.querySelector('[aria-label="حفظ الخطة"]')).toBeNull();
    expect(host.querySelector('#cohort-tab-dates').getAttribute('aria-selected')).toBe('true');
    await press(host.querySelector('.stg-back'));
    expect(back).toHaveBeenCalledOnce();
  });
  it('«الإعداد»: من ينتظر الاعتماد بفعل واحد فيه، والدخول التلقائي يقال مرة واحدة', async () => {
    await page();
    await tab('setup');
    const about = host.querySelector('.su');
    expect([...about.querySelectorAll('button')].map((b) => b.textContent).filter((t) => /^اعتمد المسار/.test(t))).toEqual(['اعتمد المسارين']);
    expect(about.textContent.match(/تلقائيًا/g)).toHaveLength(1);
  });
});

describe('ملف دفعة لا يُقرأ أو لا يوجد', () => {
  const open = (onCohort) => show(<Programs canWrite cohortId="c9" onEditJourney={() => {}} onCohort={onCohort} />);
  it('تعذّرت القراءة: جملة ورجوع وإعادة محاولة', async () => {
    const go = vi.fn();
    net.reply['admin.programs'] = { success: false, message: 'الخادم مشغول' };
    await open(go);
    expect(host.querySelector('#stg-h').textContent).toBe('تعذّرت قراءة الدفعة');
    await press(host.querySelector('.stg-back'));
    expect(go).toHaveBeenCalledWith(null);
    net.reply['admin.programs'] = { success: true, organizations: [], cohorts: [], programs: [] };
    await press(button('حاول مرة أخرى'));
    expect(host.querySelector('#stg-h').textContent).toBe('الدفعة غير موجودة');
    expect(host.textContent).toContain('ربما حُذفت');
  });
});

describe('التذكير', () => {
  const preview = (n, skipped = []) => ({ success: true, count: n, skipped, groups: n ? [{ key: 'a', stage: 'التدريب', step: '', sample: 'نص', people: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: i ? `مشارك ${i}` : 'عبدالرحمن' })) }] : [] });
  it('فشل الإرسال ليس انتهاءً: المعاينة باقية ومعها «أعد الإرسال»، والإغلاق بعده لا يفرغ التحديد', async () => {
    const closed = vi.fn(), ids = ['p0'];
    net.reply['admin.nudge-preview'] = preview(1);
    net.reply['admin.nudge'] = { success: false, message: 'تعذّر الاتصال' };
    await show(<NudgeSheet ids={ids} onClose={closed} />);
    expect(host.querySelector('[role="dialog"] h2').textContent).toBe('تذكير عبدالرحمن');
    await press(button('أرسل تذكيرًا واحدًا'));
    expect(host.querySelector('.act-err').textContent).toContain('تعذّر الاتصال');
    expect(host.querySelector('.nd-sample')).toBeTruthy();
    await press(button('إلغاء'));
    expect(closed).toHaveBeenCalledWith(null);
    net.reply['admin.nudge'] = { success: true, sent: 1, skipped: {} };
    await press(button('أعد الإرسال'));
    expect(host.querySelector('.act-err')).toBeNull();
    expect(host.textContent).toContain('أُرسل 1');
    await press(button('إغلاق'));
    expect(closed).toHaveBeenLastCalledWith(['p0']);
  });
  it('الأعداد بمعدودها في المعاينة والتقرير والتصدير', async () => {
    const ids = ['p0', 'p1', 'p2'];
    net.reply['admin.nudge-preview'] = preview(3);
    await show(<NudgeSheet ids={ids} onClose={() => {}} />);
    expect(host.querySelector('[role="dialog"]').getAttribute('aria-label')).toBe('تذكير المحددين');
    expect(button('أرسل 3 تذكيرات')).toBeTruthy();
    const t = (sent, key = 'k') => ({ key, label: key, sent, seen_pct: 1, progressed_pct: 1, waiting: 0 });
    net.reply['admin.nudge-report'] = { success: true, ledger: true, people: 2, total: t(5), by_sender: [], by_stage: [], stuck: [{ id: 'x', name: 'أ', stage: 'س', nudges: 2, misses: 2, last: '2026-12-01' }] };
    await show(<NudgeReport onClose={() => {}} onOpen={() => {}} />);
    expect(host.querySelector('.nr-kpis span').textContent).toBe('5تذكيرات لمشاركَين');
    expect(host.textContent).toContain('تذكيران، 2 بلا أثر');
    expect([1, 2, 3, 11].map((n) => exportCount(n, 'مشارك'))).toEqual(['مشاركًا واحدًا', 'مشاركين', '3 مشاركين', '11 مشاركًا']);
    expect([exportCount(1, 'مبادرة'), exportCount(2, 'مبادرة'), exportCount(1, 'سجل')]).toEqual(['مبادرة واحدة', 'مبادرتين', '1 سجل']);
  });
});

describe('الحضور والجلسات', () => {
  const NOW = Date.parse('2026-12-24T09:00:00Z');
  const at = (h) => new Date(NOW + h * 36e5).toISOString();
  const REQ = { id: 'r', kind: 'coaching', code: 'C', title_ar: 'جلسات التوجيه', active: true, config: {} };
  const waiting = { id: 's1', requirement_id: 'r', status: 'booked', starts_at: '2026-12-23T13:00:00Z', ends_at: '2026-12-23T14:00:00Z', participants: { full_name: 'نورة العتيبي' } };
  const coming = { id: 's2', requirement_id: 'r', status: 'booked', starts_at: at(24), ends_at: at(25), participants: { full_name: 'جود' } };
  const open = async (over = {}, q = '') => {
    window.location.hash = `#/leaders/activities${q}`;
    net.reply['admin.activities'] = { success: true, programs: [{ id: 'p1', name: 'القادة' }], cohorts: [{ id: 'c1', name: 'الخريف', program_id: 'p1' }], archived_programs: [], workshops: [], coaching_groups: [], coaching: [waiting, coming], requirements: [REQ], ...over };
    await show(<Activities canWrite />);
  };
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'], now: NOW }); });

  it('«أضف جلسة»: التركيز على عنوان اللوحة والنزول إليها، والإغلاق يعيده إلى الزر', async () => {
    await open();
    const rect = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ top: 2000, bottom: 2100, left: 0, right: 0, width: 0, height: 0 });
    await press(button('أضف جلسة'));
    rect.mockRestore();
    expect(document.activeElement.id).toBe('ses-add-h');
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
    await press(button('أضف جلسة'));
    expect(document.getElementById('ses-add-h')).toBeNull();
    expect(document.activeElement).toBe(button('أضف جلسة'));
  });
  it('فشل التأكيد يُكتب في صف الجلسة حتى ينجح، وأزرار الصف معطلة أثناء الإرسال', async () => {
    let answer;
    await open();
    net.reply['admin.coaching-mark'] = () => new Promise((r) => { answer = r; });
    const row = () => [...host.querySelectorAll('.ses-wait > li')].find((li) => li.textContent.includes('نورة'));
    await press(button('حضر', row()));
    expect([...row().querySelectorAll('button')].every((b) => b.disabled)).toBe(true);
    await act(async () => answer({ success: false, message: 'تعذّر الاتصال' })); await flush();
    expect(row().querySelector('[role="alert"]').textContent).toContain('لم يُسجَّل، أعد المحاولة');
    expect(document.querySelector('[data-testid="toast-error"]')).toBeNull();
    // الخبر نفسه في تبويب الفردية
    await press([...host.querySelectorAll('.stg-tabs button')].find((b) => b.textContent.includes('الفردية')));
    expect(host.querySelector('#cs-s1 [role="alert"]')).toBeTruthy();
    await press(button('حضر', host.querySelector('#cs-s1')));
    net.reply['admin.activities'] = { ...net.reply['admin.activities'], coaching: [{ ...waiting, status: 'attended' }, coming] };
    await act(async () => answer({ success: true })); await flush();
    expect(host.querySelector('#cs-s1 [role="alert"]')).toBeNull();
  });
  it('«لم يحضر» يسمّي صاحب الجلسة وموعدها وما يفعله الزر، وما كُتب يعود بعد الفشل', async () => {
    await open();
    net.reply['admin.coaching-mark'] = { success: false, message: 'تعذّر' };
    await press(button('لم يحضر'));
    const box = () => document.querySelector('.mid-box');
    expect(box().textContent).toMatch(/لم يحضر نورة العتيبي، الأربعاء.*23 ديسمبر.*4:00/);
    expect(box().textContent).toContain('ملاحظة، اختيارية');
    await pick(box().querySelector('input, textarea'), 'اعتذر');
    await press(button('سجّل الغياب'));
    expect(sent('admin.coaching-mark')[0]).toEqual({ id: 's1', status: 'no_show', note: 'اعتذر' });
    await press(button('لم يحضر'));
    expect(box().querySelector('input, textarea').value).toBe('اعتذر');
  });
  it('الأسبوع واليوم والشهر في الرابط: تُكتب عند الاختيار وتُقرأ عند الفتح', async () => {
    expect(viewOf('week=2026-12-13', '2026-12-24')).toEqual({ shift: -1, day: null, month: null });
    expect(viewOf('day=2026-12-29', '2026-12-24')).toEqual({ shift: 1, day: '2026-12-29', month: null });
    expect(viewOf('week=x&day=2026-99-99&month=13', '2026-12-24')).toEqual({ shift: 0, day: null, month: null });
    expect(viewQuery({ shift: 0 }, '2026-12-24')).toBe('');
    await open();
    await press(button('الأسبوع التالي'));
    expect(window.location.hash).toBe('#/leaders/activities?week=2026-12-27');
    await press(button('اعرض الشهر'));
    expect(window.location.hash).toContain('month=2026-12');
    act(() => root.unmount()); root = createRoot(host);
    await open({}, '?month=2026-11');
    expect(host.querySelector('#ses-m-h').textContent).toContain('نوفمبر');
    await press(button('الشهر التالي'));
    expect(window.location.hash).toBe('#/leaders/activities?month=2026-12');
  });
  it('قائمة الرأس على الهاتف تُغلق بعد الاختيار ويعود التركيز إلى زرها', async () => {
    await open();
    const more = host.querySelector('.stg-more');
    await press(more);
    expect(more.getAttribute('aria-expanded')).toBe('true');
    await press(button('اعرض الشهر'));
    expect(more.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(more);
  });
  it('الجلسة اليدوية لا تُرسل بلا مشارك: الرسالة تحت الحقل والتركيز عليه', async () => {
    net.reply['admin.participants'] = { success: true, participants: [{ id: 'p9', full_name: 'سارة', email: 's@x.com' }] };
    net.reply['admin.experts'] = { success: true, experts: [] };
    net.reply['admin.coaching-add'] = { success: true };
    await open({}, '?sub=coaching');
    await press(button('+ جلسة يدوية'));
    const who = host.querySelector('#f-participant_id');
    expect(who.options[0].textContent).toBe('اختر المشارك');
    await press(button('حفظ'));
    expect(sent('admin.coaching-add')).toEqual([]);
    expect(document.activeElement).toBe(who);
    expect(document.getElementById(who.getAttribute('aria-describedby')).textContent).toBe('اختر المشارك');
    await pick(who, 'p9');
    expect(host.querySelector('#f-participant_id-err')).toBeNull();
    await press(button('حفظ'));
    expect(sent('admin.coaching-add')[0].participant_id).toBe('p9');
  });
  it('الحالة الفارغة تحمل فعلها: إلى الرحلة، أو إلى البرامج حين لا برنامج', async () => {
    const link = (t) => [...host.querySelectorAll('a')].find((a) => a.textContent === t)?.getAttribute('href');
    await open({ requirements: [], coaching: [] }, '?sub=coaching');
    expect(link('أضف متطلبًا في الرحلة')).toBe('#/leaders/journey?mode=build');
    act(() => root.unmount()); root = createRoot(host);
    await open({ requirements: [], coaching: [], programs: [] }, '?sub=workshops');
    expect(link('أنشئ برنامجًا')).toBe('#/leaders/programs');
    expect(host.textContent).not.toContain('أضفه بـ');
  });
});

describe('أنماط الصفحة', () => {
  it('أبواب الإعداد قائمتان بعرض الصفحة وكل اسم في أول سطره، والجدول العريض يتمرر في حاويته على الهاتف بلا علم الطبقة', () => {
    expect(css('cohort-setup.css')).toMatch(/\.su-cols \{ display: grid; grid-template-columns: repeat\(2, /);
    expect(css('cohort-setup.css')).toMatch(/\.su-cols li button \{[^}]*width: 100%;[^}]*text-align: start;/);
    expect(css('admin.css')).toMatch(/@media \(max-width: 720px\) \{\s*:root:not\(\[data-mobile-ui="on"\]\) \.la-tscroll \{ display: block;[^}]*overflow-x: auto;/);
  });
});
