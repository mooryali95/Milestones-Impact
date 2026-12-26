// @vitest-environment jsdom
// سهولة الاستخدام في المشاركين وملف المشارك والاستيراد والتقييم الختامي وسياسة المبادرة: كل اختبار سلوك كان ناقصًا
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let reply; const calls = [];
vi.mock('./leaders.js', async (orig) => ({ ...(await orig()), L: vi.fn((action, body) => { calls.push([action, body]); return Promise.resolve(reply[action]?.(body) ?? { success: true }); }) }));
const { UIProvider } = await import('./ui.jsx');
const { InitiativePanel, Observations } = await import('./screens/PersonFile.jsx');
const { FinalEvalCard } = await import('./screens/FinalEval.jsx');
const { InitiativePolicyCard } = await import('./screens/InitiativePolicy.jsx');
const { default: ImportParticipants } = await import('./screens/ImportParticipants.jsx');
const { default: FilterBar, useFilters } = await import('./FilterBar.jsx');
const { default: Participants } = await import('./screens/Participants.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
beforeEach(() => {
  calls.length = 0; reply = {}; sessionStorage.clear(); localStorage.clear();
  window.history.replaceState(null, '', '#/leaders/participants');
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); });
const settle = async () => { for (let i = 0; i < 6; i += 1) await act(async () => { await Promise.resolve(); }); };
const show = async (el) => { await act(async () => root.render(<UIProvider>{el}</UIProvider>)); await settle(); };
const again = async (el) => { act(() => root.unmount()); root = createRoot(host); await show(el); };
const btn = (t, at = document) => [...at.querySelectorAll('button')].find((b) => (t instanceof RegExp ? t.test(b.textContent) : b.textContent === t));
const click = async (el) => { await act(async () => { el.click(); }); await settle(); };
const type = (el, v) => act(async () => {
  const P = { INPUT: HTMLInputElement, TEXTAREA: HTMLTextAreaElement, SELECT: HTMLSelectElement }[el.tagName].prototype;
  Object.getOwnPropertyDescriptor(P, 'value').set.call(el, v);
  el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
});
const dialog = () => document.querySelector('.mid-box');

describe('ملاحظة الملف', () => {
  const Obs = (p) => <Observations participantId="p1" name="سارة الأحمد" list={[]} canWrite {...p} />;
  const body = () => host.querySelector('textarea');
  it('تعود مسودتها بعد مغادرة التبويب، ولا تظهر في ملف غيره، وتُمسح بالحفظ', async () => {
    await show(<Obs />);
    await type(body(), 'غاب عن ورشتين');
    await again(<Obs participantId="p2" />);
    expect(body().value).toBe('');
    await again(<Obs />);
    expect(body().value).toBe('غاب عن ورشتين');
    expect(host.textContent).toContain('استعدنا مسودتك');
    await act(async () => { host.querySelector('form').requestSubmit(); }); await settle();
    expect(calls.at(-1)).toEqual(['admin.observation-add', { participant_id: 'p1', kind: 'note', title: '', body: 'غاب عن ورشتين', visible: false }]);
    await again(<Obs />);
    expect(body().value).toBe('');
  });
  it('تعذّر الحفظ يبقى تحت الزر والنص مكانه، ويزول بالكتابة', async () => {
    reply['admin.observation-add'] = () => ({ success: false, message: 'الخادم مشغول' });
    await show(<Obs />);
    await type(body(), 'واقعة');
    await act(async () => { host.querySelector('form').requestSubmit(); }); await settle();
    expect(host.querySelector('.act-err').textContent).toBe('لم يُحفظ: الخادم مشغول');
    expect(document.querySelector('[data-testid="toast-error"]')).toBeNull();
    expect(body().value).toBe('واقعة');
    await type(body(), 'واقعة ثانية');
    expect(host.querySelector('.act-err')).toBeNull();
  });
  it('سؤال الحذف يسمي الملاحظة وصاحبها، وزره فعله', async () => {
    await show(<Obs list={[{ id: 'o1', kind: 'warning', title: 'تأخر', body: 'نص', source: 'admin', created_at: '2026-12-01' }]} />);
    await click(btn('حذف'));
    expect(dialog().textContent).toContain('حذف تنبيه «تأخر» من ملف سارة الأحمد');
    await click(btn('احذف الملاحظة', dialog()));
    expect(calls.at(-1)).toEqual(['admin.observation-remove', { id: 'o1' }]);
  });
});

describe('التقييم الختامي', () => {
  const live = { components: [{ key: 'book', label: 'الكتاب', source: 'الكتاب', weight: 20, auto: 70, reason: 'قرأ' }], score: 70, auto_score: 70, coverage: 100, suggested: 'pass', config: { large_adjust: 15, approval: 'expert' } };
  let rec;
  const Card = () => <FinalEvalCard participantId="p1" canWrite />;
  const cell = () => host.querySelector('[aria-label="قيمة معدلة لـالكتاب"]');
  const edit = (name) => click(host.querySelector(`[aria-label="عدّل: ${name}"]`));
  beforeEach(() => {
    rec = { status: 'draft', adjust: { components: {} } };
    reply['admin.final-eval'] = () => ({ success: true, program: { name: 'ب' }, record: rec, live, approval: { yes: 0, need: 1 }, can_withdraw: true });
  });
  it('التعديل غير المحفوظ يعود بعد مغادرة التبويب، والحفظ يعتمد ما في الخادم', async () => {
    await show(<Card />);
    await edit('الكتاب');
    await type(cell(), '88');
    await again(<Card />);
    expect(cell().value).toBe('88');
    expect(host.textContent).toContain('استعدنا مسودتك');
    reply['admin.final-eval-save'] = () => { rec = { status: 'draft', adjust: { components: { book: { value: '87', reason: 'س' } } } }; return { success: true }; };
    await click(btn('حفظ مسودة'));
    expect(cell().value).toBe('87');
    await again(<Card />);
    expect(cell().value).toBe('87');
    expect(host.textContent).not.toContain('استعدنا مسودتك');
  });
  it('تعذّر الرفع يبقى بجوار الأزرار والتعديل مكانه، والسحب يرسل ما رُفع لا مسودة قديمة', async () => {
    reply['admin.final-eval-save'] = () => ({ success: false, message: 'التعليل قصير' });
    await show(<Card />);
    await edit('الكتاب');
    await type(cell(), '88');
    await click(btn('ارفع للاعتماد'));
    expect(host.querySelector('.act-err').textContent).toBe('لم يُحفظ: التعليل قصير');
    expect(cell().value).toBe('88');
    rec = { status: 'pending', adjust: { components: { book: { value: '60', reason: 'رُفع' } } } };
    await again(<Card />);
    await click(btn('اسحب للتعديل'));
    await click(btn('اسحبه للتعديل', dialog()));
    const sent = calls.filter((c) => c[0] === 'admin.final-eval-save').at(-1)[1];
    expect(sent.adjust.components.book.value).toBe('60');
  });
  it('الدرجة النهائية باسمها وحده، وشرحها سطر تحتها مربوط بها', async () => {
    await show(<Card />);
    await edit('الدرجة النهائية');
    const f = document.getElementById(host.querySelector('[aria-describedby="fin-score-hint"]').getAttribute('aria-describedby'));
    expect(f.textContent).toContain('فرق فوق 15');
    expect(f.parentElement.querySelector('span').textContent).toBe('الدرجة النهائية');
  });
  it('سطر لكل مكوّن بلا حقول حتى «عدّل»، والقرار المخالف يفتح تعليله وملاحظته الإلزامية', async () => {
    await show(<Card />);
    expect(host.querySelectorAll('.fe input, .fe select, .fe textarea')).toHaveLength(0);
    expect(host.querySelector('.fe-row').textContent).toMatch(/الكتاب.*70%.*وزنه 20.*قرأ/);
    await edit('القرار');
    await type(host.querySelector('.fe select'), 'fail');
    expect(host.querySelector('.fe').textContent).toContain('إلزامي: يخالف المقترح');
    expect(host.querySelector('.fe textarea').getAttribute('aria-required')).toBe('true');
    expect(host.querySelectorAll('.stg-go')).toHaveLength(0);
  });
  it('من لا يكتب يقرأ الأسطر بلا «عدّل» ولا حفظ', async () => {
    await show(<FinalEvalCard participantId="p1" canWrite={false} />);
    expect(host.querySelectorAll('.fe-row')).toHaveLength(1);
    expect(btn('عدّل', host)).toBeUndefined(); expect(btn('حفظ مسودة', host)).toBeUndefined();
  });
});

describe('سياسة خاصة بهذه المبادرة', () => {
  it('عنوان لكل سؤال، والسبب الناقص يُقال تحت حقله ويأخذ التركيز ولا يُرسل', async () => {
    reply['admin.initiative-approval-policy'] = () => ({ success: true, ready: true, has_doc: true, effective: { source_ar: 'البرنامج' }, program_method: 'expert' });
    await show(<InitiativePolicyCard participantId="p1" canWrite />);
    await click(btn('سياسة خاصة بهذه المبادرة'));
    const names = [...host.querySelectorAll('[role="radiogroup"]')].map((g) => document.getElementById(g.getAttribute('aria-labelledby')).textContent);
    expect(names).toEqual(['من يوقّع الشهادة', 'هل يعتمد من قيّم؟']);
    const n = calls.length;
    await click(btn('احفظ'));
    const why = host.querySelector('textarea');
    expect(document.activeElement).toBe(why);
    expect(document.getElementById(why.getAttribute('aria-describedby')).textContent).toContain('5 أحرف');
    expect(calls).toHaveLength(n);
    await type(why, 'سبب كاف');
    expect(why.getAttribute('aria-invalid')).toBeNull();
  });
});

describe('حال البطاقة والوثيقة مرة واحدة', () => {
  const cap = (path) => ({ success: true, path, doc: { meta: { initiative: 'م' } }, capstone: { status: 'submitted' }, readiness: 80, sections: [{ id: 'm', key: 'initiative-charter', title: 'بطاقة المبادرة', status: 'reviewed', complete: true }] });
  it('مع شريط المسار لا رقاقة لهما، وبلا مسار تبقيان', async () => {
    reply['admin.capstone'] = () => cap([]);
    await show(<InitiativePanel participantId="p1" />);
    expect(host.querySelector('[data-testid="pf-card-state"]')).not.toBeNull();
    reply['admin.capstone'] = () => cap([{ key: 'card', label: 'البطاقة', state: 'done' }, { key: 'review', label: 'المراجعة', state: 'current' }]);
    await again(<InitiativePanel participantId="p1" />);
    expect(host.querySelector('[data-testid="pf-card-state"]')).toBeNull();
    expect(host.querySelector('.pf-cap-kpis').textContent).toContain('80%');
    expect(host.querySelector('.ist-tracks').textContent).toMatch(/بطاقة المبادرة.*وثيقة المبادرة/);
  });
});

describe('نافذة الاستيراد', () => {
  it('جدول لُصق ولم يُستورد: الإلغاء يسأل، والفارغة تُغلق مباشرة', async () => {
    const onClose = vi.fn();
    await show(<ImportParticipants orgs={[]} onClose={onClose} />);
    await click(btn('إلغاء'));
    expect(onClose).toHaveBeenCalledOnce();
    await type(host.querySelector('textarea'), 'سارة الأحمد\tsara@example.sa');
    await click(btn('إلغاء'));
    expect(onClose).toHaveBeenCalledOnce();
    expect(dialog()).not.toBeNull();
  });
});

describe('الفلاتر والعنوان', () => {
  const KEYS = ['q', 'view', 'sort'];
  let state;
  function List() { const [f, setF, clearF, replaceF] = useFilters(KEYS); state = f; return <FilterBar scope="t" state={f} set={setF} clear={clearF} replace={replaceF} presets={[]} total={3} shown={3} />; }
  const go = (h) => act(async () => { window.history.pushState(null, '', h); window.dispatchEvent(new HashChangeEvent('hashchange')); });
  it('تغيّر العنوان والشاشة مفتوحة يغيّر الفلاتر، وسؤال ليس منها لا يمسها', async () => {
    await show(<List />);
    await go('#/leaders/participants?view=approval');
    expect(state.view).toBe('approval');
    await go('#/leaders/participants');
    expect(state.view || '').toBe('');
    await go('#/leaders/participants?view=approval');
    await go('#/leaders/participants?new=1');
    expect(state.view).toBe('approval');
  });
  it('اسم العرض المحفوظ يُسأل في نافذة المنصة', async () => {
    const native = vi.spyOn(window, 'prompt').mockReturnValue(null);
    await show(<List />);
    await type(host.querySelector('.search-input'), 'سارة');
    await click(btn('حفظ هذا العرض'));
    expect(native).not.toHaveBeenCalled();
    await type(dialog().querySelector('input'), 'بحثي');
    await click(btn('احفظ العرض', dialog()));
    expect(host.querySelector('.flt-views').textContent).toContain('بحثي');
    native.mockRestore();
  });
});

describe('قائمة المشاركين وملف المشارك', () => {
  const P = (id, full_name, status, o = {}) => ({ id, full_name, email: `${id}@x.sa`, status, placements: [], created_at: '2026-11-11', onboarding: { step: 'done' }, ...o });
  const list = [P('p1', 'سارة الأحمد', 'enrolled'), P('p2', 'خالد العمر', 'pending_approval', { effort: { level: 'low', note: 'سريع' } })];
  const cohorts = [{ id: 'c1', name: 'دفعة الرياض', status: 'running' }, { id: 'c2', name: 'دفعة جدة', status: 'running' }];
  const file = () => ({ success: true, participant: list[1], profile: { approved: false, dimensions: [{ dimension: 'milestone', level: 'beginner' }, { dimension: 'impact', level: 'intermediate' }, { dimension: 'leadership', level: 'beginner' }] },
    assessments: [{ id: 'a1', status: 'submitted', submitted_at: '2026-11-02T10:00:00Z', assessment_results: [] }], journey: [], observations: [], needs: [], models: [], placements: [], placement_model: null });
  const Page = (p) => <Participants orgs={[]} canWrite onOpen={() => {}} {...p} />;
  beforeEach(() => {
    reply['admin.participants'] = () => ({ success: true, participants: list, cohorts });
    reply['admin.participant'] = file;
    reply['admin.cohorts'] = () => ({ success: true, cohorts });
  });
  const search = () => host.querySelector('.flt-search input, .search-input');
  it('بحث لا يجد داخل تبويب: يقول كم في القائمة كلها ويبحث فيها، ويُمسح', async () => {
    window.history.replaceState(null, '', '#/leaders/participants?view=approval');
    await show(<Page />);
    await type(search(), 'سارة'); await settle();
    expect(host.querySelector('tbody').textContent).toContain('خارج ما يُعرض الآن');
    await click(btn('ابحث في الكل (2)'));
    expect(host.querySelector('tr[data-pid="p1"]')).not.toBeNull();
    expect(search().value).toBe('سارة');
    await type(search(), 'لا أحد'); await settle();
    expect(btn(/^ابحث في الكل/)).toBeUndefined();
    await click(btn('امسح البحث'));
    expect(host.querySelectorAll('tr[data-pid]')).toHaveLength(2);
  });
  it('الاسم رابط ملفه: النقر العادي للصف، ومع Ctrl للمتصفح، والإجابة السريعة باسم واحد', async () => {
    const onOpen = vi.fn();
    await show(<Page onOpen={onOpen} />);
    const a = host.querySelector('tr[data-pid="p1"] .col-name a');
    expect(a.getAttribute('href')).toBe('#/leaders/participants/p1');
    const stop = (e) => e.preventDefault();
    window.addEventListener('click', stop);
    await act(async () => { a.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true })); });
    window.removeEventListener('click', stop);
    expect(onOpen).not.toHaveBeenCalled();
    await act(async () => { a.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); });
    expect(onOpen.mock.calls[0][0]).toBe('p1');
    expect(host.querySelector('tr[data-pid="p2"] .la-chip.bad').textContent).toBe('أجاب باستعجال');
    expect(host.textContent).toContain('ينتظرون قرارك');
  });
  it('الاعتماد يسأل باسمه ومستوياته، وتعذّره يبقى تحت البطاقة', async () => {
    reply['admin.approve'] = () => ({ success: false, message: 'سبقك غيرك' });
    await show(<Page personId="p2" />);
    await click(btn('اعتماد المسار وفتح البرنامج'));
    expect(dialog().textContent).toContain('اعتماد مستويات خالد العمر؟');
    expect(dialog().querySelectorAll('li').length).toBeGreaterThanOrEqual(3);
    await click(btn('اعتمد', dialog()));
    expect(host.querySelector('.act-err').textContent).toBe('لم يُحفظ الاعتماد: سبقك غيرك');
  });
});

describe('أنماط الهاتف', () => {
  const css = (f) => readFileSync(resolve(__dirname, f), 'utf8');
  it('مقارنة الحسابين خارج قاعدة الجداول العريضة، وعمودا الحسابين متساويان', () => {
    expect(css('mobile-ui.css')).toMatch(/table:not\([^)]*\.dup-table[^)]*\) \{ min-width: max-content; \}/);
    expect(css('leaders-admin.css')).toMatch(/\.dup-table \{ table-layout: fixed;/);
  });
  it('حقل ربط الحساب لا يفيض، وصف الفصل كله هدف لمس', () => {
    expect(css('person-stage.css')).toMatch(/\.pf-link-form input \{ flex: 1 1 100%; inline-size: 100%; min-inline-size: 0;/);
    expect(css('person-stage.css')).toMatch(/\.pf-row-tap::after \{ content: ''; position: absolute; inset: 0; \}/);
  });
});
