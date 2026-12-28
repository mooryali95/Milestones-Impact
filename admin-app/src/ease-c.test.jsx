// @vitest-environment jsdom
// سهولة المبادرات والقرار وإعداد الوثيقة والقاعة و360 والكتابين: الفشل يُقال ويُعاد، وما اختير يبقى في الرابط
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UIProvider } from './ui.jsx';

const calls = [];
let reply = {};
vi.mock('./leaders.js', async (orig) => ({
  ...(await orig()),
  L: vi.fn(async (action, body) => { calls.push([action, body]); const r = reply[action]; return (typeof r === 'function' ? r(body) : r) ?? { success: false, message: 'غير متوقع' }; }),
}));
vi.mock('../../shared/hall/HallControl.jsx', () => ({ default: () => <p>القاعة مفتوحة</p> }));
const { default: Hall } = await import('./screens/Hall.jsx');
const { default: Feedback360 } = await import('./screens/Feedback360.jsx');
const { default: Handbook } = await import('./screens/Handbook.jsx');
const { default: CapstoneSettings } = await import('./screens/CapstoneSettings.jsx');
const { default: MasterBookScreen } = await import('./screens/MasterBookScreen.jsx');
const { default: Capstones, screenType } = await import('./screens/Capstones.jsx');
const { BLOCKABLE_CHECKS, CAPSTONE_DEFAULTS, capstoneConfig, effectiveRubric, RUBRIC_LEVEL_NAMES_AR } = await import('../../supabase/functions/leaders-api/capstone.js');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); localStorage.clear(); sessionStorage.clear(); calls.length = 0; reply = {}; window.scrollTo = () => {}; Element.prototype.scrollTo ||= () => {}; });
afterEach(() => { act(() => root.unmount()); host.remove(); });
const settle = async (n = 6) => { for (let i = 0; i < n; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 5)); }); };
const show = async (el) => { await act(async () => root.render(<UIProvider>{el}</UIProvider>)); await settle(); };
const at = (hash) => window.history.replaceState(null, '', hash);
const btn = (t) => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === t);
const click = async (el) => { await act(async () => { (typeof el === 'string' ? btn(el) : el).click(); }); await settle(); };
const q = (id) => host.querySelector(`[data-testid="${id}"]`);
const set = async (el, v) => { await act(async () => { Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, v); el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); }); await settle(); };

describe('القاعة الحية', () => {
  it('تعذّر الدفعات يُقال ويُعاد، ولا يُكتب «لا دفعة مفتوحة»، ولا تُنسى الدفعة المحفوظة', async () => {
    localStorage.setItem('hall.cohort', 'c2');
    reply['admin.peer'] = { success: true, items: [] };
    reply['admin.programs'] = { success: false, message: 'الخادم مشغول' };
    await show(<Hall canWrite />);
    expect(host.querySelector('[role="alert"]').textContent).toContain('الخادم مشغول');
    expect(host.textContent).not.toContain('لا دفعة مفتوحة');
    expect(localStorage.getItem('hall.cohort')).toBe('c2');
    reply['admin.programs'] = { success: true, cohorts: [{ id: 'c1', name: 'الأولى', status: 'open' }, { id: 'c2', name: 'الثانية', status: 'open' }] };
    await click('حاول مرة أخرى');
    expect(host.querySelector('[role="alert"]')).toBeNull();
    expect(host.querySelector('select').value).toBe('c2');
  });
});

describe('تقييم 360', () => {
  const cycle = { id: 'k1', participant_id: 'p1', participant: 'سارة', wave: 't1', status: 'open', status_ar: 'مفتوحة', closes_at: '2026-12-30', counts: {} };
  const tab = (t) => [...host.querySelectorAll('[role=tab]')].find((b) => b.textContent.trim().startsWith(t));
  it('الحالة من الرابط وإليه، والقيمة المجهولة تُهمل', async () => {
    reply['admin.f360'] = { success: true, ready: true, cycles: [cycle] };
    at('#/leaders/f360?status=open');
    await show(<Feedback360 canWrite />);
    expect(calls).toEqual([['admin.f360', {}]]);
    expect(tab('مفتوحة').getAttribute('aria-selected')).toBe('true');
    expect(host.querySelectorAll('.stg-rows > li')).toHaveLength(1);
    await click(tab('تنتظر التسليم'));
    expect(window.location.hash).toBe('#/leaders/f360?status=closed');
    expect(host.querySelectorAll('.stg-rows > li')).toHaveLength(0);
    await click(tab('الكل'));
    expect(window.location.hash).toBe('#/leaders/f360?status=all');
    expect(host.querySelectorAll('.stg-rows > li')).toHaveLength(1);
    act(() => root.unmount()); root = createRoot(host); at('#/leaders/f360?status=zzz'); calls.length = 0;
    await show(<Feedback360 canWrite />);
    expect(calls[0]).toEqual(['admin.f360', {}]);
    expect(tab('مفتوحة').getAttribute('aria-selected')).toBe('true');
  });
  it('الصف يقول الموجة والحال والمجموعات والإغلاق، والعنوان لا يتكرر، والتعذّر يُعاد', async () => {
    at('#/leaders/f360?status=all');
    reply['admin.f360'] = { success: false, message: 'انقطع' };
    await show(<Feedback360 canWrite />);
    reply['admin.f360'] = { success: true, ready: true, cycles: [{ ...cycle, invited: 3, submitted: 1, counts: { manager: { invited: 1, submitted: 1 }, peer: { invited: 2, submitted: 0 } } }] };
    await click('حاول مرة أخرى');
    const row = host.querySelector('.stg-rows > li').textContent;
    for (const t of ['سارة', 'الموجة الأولى', 'مفتوح للمقيّمين', 'المدير المباشر 1 من 1، الزملاء 0 من 2', 'الإغلاق 30 ديسمبر 2026', 'أرسل 1 من 3']) expect(row).toContain(t);
    expect(host.textContent.split('تقييم 360')).toHaveLength(2);
    expect(host.querySelector('h3')).toBeNull();
    expect(btn('أغلق الآن')).toBeTruthy();
  });
});

describe('كتاب القائد', () => {
  const catalog = { handbook_modules: [], learning_models: [], tracks: [], book_stats: { chapters: {}, models: {}, points: {}, to_review: 0 } };
  const el = () => <Handbook catalog={catalog} reload={() => {}} canWrite />;
  const on = () => host.querySelector('[role="tab"][aria-selected="true"]').id.replace('hb-tab-', '');
  const again = async () => { act(() => root.unmount()); root = createRoot(host); await show(el()); };
  it('التبويب في الرابط ويبقى بعد التحديث، ومعه مرشحات التقييم', async () => {
    reply['admin.submissions'] = { success: true, submissions: [] };
    at('#/leaders/handbook');
    await show(el());
    expect(on()).toBe('chapters');
    expect(window.location.hash).toBe('#/leaders/handbook');
    await click(host.querySelector('#hb-tab-models'));
    expect(window.location.hash).toBe('#/leaders/handbook?tab=models');
    await again();
    expect(on()).toBe('models');
    await click(host.querySelector('#hb-tab-reviews'));
    expect(window.location.hash).toContain('tab=reviews');
    expect(window.location.hash).toContain('status=submitted');
    await set(host.querySelector('input[type="search"], .search-input'), 'سارة');
    expect(window.location.hash).toContain('tab=reviews');
    expect(window.location.hash).toContain('q=');
    await click(host.querySelector('#hb-tab-chapters'));
    expect(window.location.hash).toBe('#/leaders/handbook');
  });
  it('رابط بمرشح التقييم وحده يفتح تبويبه، والانتقال إلى شاشة أخرى لا يمس سؤالها', async () => {
    reply['admin.submissions'] = { success: true, submissions: [] };
    at('#/leaders/handbook?status=reviewed');
    await show(el());
    expect(on()).toBe('reviews');
    at('#/leaders/experts?tab=models');
    await act(async () => { window.dispatchEvent(new HashChangeEvent('hashchange')); });
    expect(window.location.hash).toBe('#/leaders/experts?tab=models');
  });
});

describe('الكتاب الأم', () => {
  const book = { success: true, version: null, proposals_ready: true, comments_ready: true, proposals: [], proposal_counts: {}, counts: { total: 0, byModule: {} }, comments: [],
    chapters: Array.from({ length: 27 }, (_, i) => ({ id: `m${i}`, title: `باب ${i}`, dimension: 'milestone', sections: [], md: '' })), viewer: { id: 'u1', kind: 'admin', name: 'سارة', role: 'مدير', watermark: 'سارة' } };
  it('التعذّر يُعاد من مكانه، والعدد «27 بابًا»', async () => {
    reply['admin.book'] = { success: false, message: 'انقطع' };
    await show(<MasterBookScreen onClose={() => {}} />);
    expect([...host.querySelectorAll('.mb-loading button')].map((b) => b.textContent)).toEqual(['حاول مرة أخرى', 'رجوع']);
    reply['admin.book'] = book;
    await click('حاول مرة أخرى');
    expect(host.querySelector('.mb-status').textContent).toContain('27 بابًا');
  });
  it('«ملء الشاشة» بجانب «إجراءات» بلا شريط، وفي ملء الشاشة شريطه، والتركيز على الزر الظاهر', async () => {
    reply['admin.book'] = book;
    await show(<MasterBookScreen onClose={() => {}} />);
    expect(host.querySelector('.mbs-bar')).toBeNull();
    expect(host.querySelector('.screen-head-acts').contains(btn('ملء الشاشة'))).toBe(true);
    await click('ملء الشاشة');
    expect(host.querySelector('.mbs-bar').textContent).toContain('رجوع إلى لوحة الإدارة');
    expect(btn('ملء الشاشة')).toBeUndefined();
    expect(document.activeElement).toBe(btn('الخروج من ملء الشاشة'));
    await click('الخروج من ملء الشاشة');
    expect(document.activeElement).toBe(btn('ملء الشاشة'));
    await click('افتح الكتاب');
    expect(host.querySelector('.br-bar [aria-label="ملء الشاشة"]')).toBeTruthy();
  });
});

describe('إعداد الوثيقة', () => {
  it('تعذّر الحفظ يبقى بجوار الزر حتى يُعدَّل أو ينجح', async () => {
    reply['admin.capstone-settings'] = { success: true, settings: capstoneConfig({}), custom: {}, defaults: CAPSTONE_DEFAULTS, blockable: BLOCKABLE_CHECKS, rubric_base: effectiveRubric(null), rubric_limits: { min: 4, max: 6 },
      rubric_levels: RUBRIC_LEVEL_NAMES_AR, rubric_lock: null, weights_preview: null, grace_days: 5, preview: [], ai_gate: null };
    reply['admin.capstone-settings-save'] = { success: false, message: 'الخادم مشغول' };
    const onClose = vi.fn();
    await show(<CapstoneSettings program={{ id: 'g1', name: 'برنامج' }} onClose={onClose} />);
    const num = host.querySelector('input.sd-num');
    await set(num, String(Number(num.value) + 1));
    await click('حفظ');
    expect(host.querySelector('.sd-foot [role="alert"]').textContent).toBe('لم يُحفظ: الخادم مشغول');
    expect(host.querySelector('.toast.fail')).toBeNull();
    await set(num, String(Number(num.value) + 1));
    expect(host.querySelector('.sd-foot [role="alert"]')).toBeNull();
    reply['admin.capstone-settings-save'] = { success: true };
    await click('حفظ');
    expect(onClose).toHaveBeenCalledWith(true);
  });
});

describe('المبادرة الواحدة', () => {
  const doc = { meta: { initiative: 'مبادرة', participant: { name: 'قائد' }, org: { name: 'جهة' }, scope_title: 'مشروع', track: { title: 'مسار' } }, sections: [], tracking: null };
  const detail = (status) => ({ success: true, doc, readiness: 60, checks: [], leader: null, max_revisions: 1, priority: null, qr_state: null, sections: [], return_kind: 'counted', sponsor_email: null, changes: null,
    rubric: [{ key: 'r1', title: 'وضوح المشكلة', anchors: ['ضعيف', 'مقبول', 'جيد', 'ممتاز'] }], capstone: { status, revisions: 0, score: null },
    decision_state: { stage: status, waiting_on: status === 'submitted' ? 'reviewer' : 'none', since: '2026-11-25T08:00:00Z', line: 'بانتظار القرار', final: false, decided_by: null, decided_at: null, card: null } });
  const list = { success: true, rows: [], capstones: [], total: 0, page: 1, per: 50, pages: 1, counts: { stages: {}, flags: {} }, facets: {} };
  const open = async (id) => { at(`#/leaders/capstones/${id}`); reply['admin.capstones'] = list; await show(<Capstones canWrite capId={id} onOpen={() => {}} onPerson={() => {}} />); await settle(20); };
  const rate = async () => { await click(host.querySelectorAll('[data-testid="rubric-levels"] [role="radio"]')[2]); await click(q('decision-send')); await click(document.querySelector('[role="alertdialog"] .primary') || [...document.querySelectorAll('[role="alertdialog"] button')].find((b) => /^قيّم/.test(b.textContent))); await settle(10); };

  it('تعذّر الفتح يُعاد من الصفحة، والتنقل بلا تعليمات دائمة، و«لم يُحسب» سطر ظاهر', async () => {
    reply['admin.capstone'] = { success: false, message: 'انقطع' };
    await open('e1');
    expect(host.querySelector('.load-err').textContent).toContain('انقطع');
    reply['admin.capstone'] = detail('submitted');
    await click(host.querySelector('.load-err button'));
    await settle(10);
    expect(host.querySelector('.load-err')).toBeNull();
    expect(q('qnav-outside')).toBeNull();
    expect(host.textContent).not.toContain('للتنقل بينها افتحها من القائمة');
    expect(q('final-missing').textContent).toBe('لم يُحسب بعد، يُحسب بعد أول قياس');
  });

  it('قرار لم يصل: سطر ثابت فوق الزر والدرجات كما هي ولو تعذّر التجديد، ويزول بنجاح المحاولة', async () => {
    reply['admin.capstone'] = detail('submitted');
    await open('e2');
    reply['admin.capstone-review'] = { success: false, message: 'تعذّر الحفظ.' };
    reply['admin.capstone'] = { success: false, message: 'انقطع' };
    await rate();
    expect(calls.filter(([a]) => a === 'admin.capstone-review')).toHaveLength(1);
    expect(host.querySelector('.cdz .act-err').textContent).toBe('لم يصل قرارك: تعذّر الحفظ. ما كتبته محفوظ، أرسله مرة أخرى');
    expect(host.querySelectorAll('.cdz [role="radio"][aria-checked="true"]').length).toBe(1);
    expect(host.querySelector('.toast.fail')).toBeNull();
    reply['admin.capstone-review'] = detail('accepted'); reply['admin.capstone'] = detail('accepted');
    await click(q('decision-send'));
    await click([...document.querySelectorAll('[role="alertdialog"] button')].find((b) => /^قيّم/.test(b.textContent)));
    expect(host.querySelector('.act-err')).toBeNull();
  });

  it('الخادم غيّر الحالة رغم الخطأ: النموذج يُطوى ورسالته تبقى في التنبيه', async () => {
    reply['admin.capstone'] = detail('submitted');
    await open('e3');
    reply['admin.capstone-review'] = { success: false, message: 'بلغت الرسائل حدها اليومي' };
    reply['admin.capstone'] = detail('accepted');
    await rate();
    expect(host.querySelector('.cdz')).toBeNull();
    expect(host.querySelector('.toast.fail').textContent).toContain('بلغت الرسائل حدها اليومي');
  });

  it('قارئ الفصل: لا خط دون 10.5 نقطة على الشاشة، وما فوقه كما هو', () => {
    expect(screenType('.a { font-size: 8.5pt; padding: 2pt; } .b { font: 400 9pt "Noto Sans"; } .c { font-size: 18pt }'))
      .toBe('.a { font-size: 10.5pt; padding: 2pt; } .b { font: 400 10.5pt "Noto Sans"; } .c { font-size: 18pt }');
  });
});
