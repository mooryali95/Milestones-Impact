// @vitest-environment jsdom
// أسئلة القياس وجودتها بالتصميم المعتمد (2026-12-26): الفعل كله يصل، والرد الناقص لا يُسقط الشاشة، والمحرر لا يرى ما لا يُحرَّر
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const srv = vi.hoisted(() => ({ map: {}, sent: [] }));
vi.mock('./leaders.js', async (orig) => ({ ...(await orig()), L: (a, b) => { srv.sent.push([a, b]); const r = srv.map[a]; return Promise.resolve(typeof r === 'function' ? r(b) : r ?? { success: true }); } }));
const { UIProvider } = await import('./ui.jsx');
const { Assessment } = await import('./screens/Questions.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
const wide = (on) => { window.matchMedia = (q) => ({ matches: on, media: q, addEventListener() {}, removeEventListener() {} }); };
beforeEach(() => { srv.map = {}; srv.sent = []; sessionStorage.clear(); localStorage.clear(); wide(true); window.history.replaceState(null, '', '#/leaders/assessment'); window.scrollTo = () => {}; host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); delete window.matchMedia; });
const tick = () => act(async () => { await new Promise((r) => setTimeout(r, 25)); });
const btn = (t) => [...host.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') || b.textContent).trim() === t || b.textContent.startsWith(t) || b.querySelector('.sr-only')?.textContent === t);
const click = async (t) => { const b = typeof t === 'string' ? btn(t) : t; expect(b, String(t)).toBeTruthy(); await act(async () => { b.click(); }); await tick(); };
const alt = async (el, key) => { await act(async () => { el.dispatchEvent(new KeyboardEvent('keydown', { key, altKey: true, bubbles: true, cancelable: true })); }); await tick(); };
const sent = (a) => srv.sent.filter(([x]) => x === a).map(([, b]) => b);

const Q = (id, o = {}) => ({ id, instrument_id: 'i1', dimension: 'milestone', tier: 'knowledge', form: null, code: `C-${id}`, competency_ar: 'المسار الحرج', text_ar: `نص ${id}`, sort: Number(id.slice(1)), active: true, options: [{ label: 'صواب', score: 4 }, { label: 'خطأ', score: 0 }], ...o });
const CAT = {
  program_id: 'p', locked_instruments: ['i1'],
  instruments: [{ id: 'i1', key: 'baseline-v6', kind: 'baseline', version: 6, title_ar: 'القبلي', active: true }, { id: 'i2', key: 'baseline-v5', kind: 'baseline', version: 5, title_ar: 'القبلي', active: false }],
  questions: [Q('q1'), Q('q2', { help_ar: 'فكّر في مشروعك' }), Q('q3', { active: false, competency_ar: 'ضبط التغيير' }), Q('q4', { tier: 'behavior', options: [{ label: 'دائمًا', score: 4 }, { label: 'لا ينطبق', score: -1 }] }), Q('q9', { instrument_id: 'i2', competency_ar: null })],
};
function Host({ catalog, canWrite }) { const [c, setC] = React.useState(catalog); return <Assessment catalog={c} reload={() => setC({ ...c })} canWrite={canWrite} />; }
const show = async (catalog = CAT, canWrite = true) => { act(() => root.render(<UIProvider><Host catalog={catalog} canWrite={canWrite} /></UIProvider>)); await tick(); };

describe('أسئلة القياس', () => {
  it('الأول مفتوح على العريض بخياراته ودرجاته، والموقوف يقول ذلك، والقفل تحته', async () => {
    await show();
    expect(host.querySelector('.stg-line').textContent).toBe('3 أسئلة، يجيبها المشارك كلها');
    expect(host.querySelector('.msr-d h2').textContent).toBe('نص q1');
    expect([...host.querySelectorAll('.msr-d li')].map((l) => l.textContent)).toEqual(['صواب4', 'خطأ0']);
    expect([...host.querySelectorAll('.msr-l h3')].map((h) => h.textContent)).toEqual(['المسار الحرج', 'ضبط التغيير']);
    expect(btn('نص q3').textContent).toContain('موقوف');
    expect(host.querySelector('[role="note"]').textContent).toContain('ولهذا الإصدار نتائج سابقة');
    expect(host.textContent).not.toContain('C-q1');
    await click('الممارسة');
    expect(host.querySelector('.msr-d').textContent).toContain('لا تُحسب');
    expect(host.querySelector('.msr-d').textContent).not.toContain('-1');
  });
  it('على الهاتف يُفتح تحت سؤاله ويُغلق به، ولا شيء مفتوح قبل الاختيار', async () => {
    wide(false);
    await show();
    expect(host.querySelector('.msr-d')).toBeNull();
    await click('نص q2');
    expect(btn('نص q2').getAttribute('aria-expanded')).toBe('true');
    expect(btn('نص q2').parentElement.querySelector('.msr-d').textContent).toContain('التلميح تحته: فكّر في مشروعك');
    await click('نص q2');
    expect(host.querySelector('.msr-d')).toBeNull();
  });
  it('النقل بالزر وبـAlt من سؤال غير مفتوح: ترتيب الأداة كاملًا، والسؤال يبقى مفتوحًا والتركيز معه', async () => {
    await show();
    await click('انقل السؤال لأسفل');
    expect(sent('admin.reorder')).toEqual([{ entity: 'questions', ids: ['q2', 'q1', 'q3', 'q4'], program_id: 'p' }]);
    expect(host.querySelector('.msr-d h2').textContent).toBe('نص q1');
    expect(document.activeElement.closest('[data-mt-row]')?.dataset.mtRow).toBe('q1');
    await alt(btn('نص q2'), 'ArrowUp');
    expect(sent('admin.reorder')[1].ids).toEqual(['q2', 'q1', 'q3', 'q4']);
    expect(host.querySelector('.msr-d h2').textContent).toBe('نص q2');
  });
  it('التلميح والمقدمة والمدة وحدها تُحفظ، بلا نص ولا حذف', async () => {
    await show();
    await click('نص q2');
    await click('حرّر التلميح');
    const box = document.querySelector('.la-form, [role="dialog"]');
    expect(box.querySelectorAll('textarea, input')).toHaveLength(1);
    expect(box.textContent).not.toContain('حذف');
    await click('إلغاء');
    await click('المقدمة والمدة');
    expect(document.querySelector('.la-form, [role="dialog"]').querySelectorAll('textarea, input')).toHaveLength(3);
  });
  it('من يرى فقط: لا نقل ولا تحرير، والأسئلة وجودتها تُقرأ', async () => {
    await show(CAT, false);
    for (const t of ['حرّر التلميح', 'اكتب تلميحًا', 'المقدمة والمدة', 'انقل السؤال لأعلى']) expect(btn(t), t).toBeFalsy();
    await alt(btn('نص q2'), 'ArrowUp');
    expect(sent('admin.reorder')).toEqual([]);
    expect(btn('راجع جودة الأسئلة')).toBeTruthy();
  });
  it('الأداة الأقدم بلا جدارات قائمة بلا عناوين، وبلا أسئلة تقول ذلك', async () => {
    window.history.replaceState(null, '', '#/leaders/assessment?tool=baseline-v5');
    await show();
    expect(host.querySelector('.msr-l h3')).toBeNull();
    expect(btn('نص q9')).toBeTruthy();
    await click('تمكين القائد');
    expect(host.textContent).toContain('لا أسئلة لهذا الإطار في هذه الأداة.');
  });
  it('رد ناقص: {success:true} وحده لا يُسقط الشاشة، ولا أدوات تُقال', async () => {
    await show({ success: true });
    expect(host.querySelector('.stg-line').textContent).toBe('لم تصل أدوات القياس');
    expect(host.querySelector('[role="alert"] button')).toBeTruthy();
    act(() => root.render(null));
    await show({ instruments: [], questions: [] });
    expect(host.querySelector('.stg-line').textContent).toBe('لا أدوات قياس');
    act(() => root.render(null));
    await show({ instruments: CAT.instruments });
    expect(host.querySelector('.stg-line').textContent).toBe('لم تصل أسئلة الأداة');
    expect(host.querySelector('[role="alert"] button')).toBeTruthy();
    act(() => root.render(null));
    await show({ instruments: CAT.instruments, questions: [] });
    expect(host.querySelector('.stg-line').textContent).toBe('لا أسئلة في هذه الأداة بعد');
  });
});

const ITEMS = [
  { id: 'a', code: 'M-K1', dimension: 'milestone', tier: 'knowledge', text: 'سؤال سليم', n: 24, p: 0.6, discrimination: 0.45, flags: [], options: [{ k: 0, label: 'صواب', score: 4, share: 0.6 }, { k: 1, label: 'خطأ', score: 0, share: 0.4 }] },
  { id: 'b', code: 'I-K1', dimension: 'impact', tier: 'knowledge', text: 'سؤال معلَّم', n: 24, p: 0.95, discrimination: 0.05, flags: ['easy', 'hard', 'low_discrimination', 'dead_option', 'length_cue'], options: [{ k: 0, label: 'أ', score: 4, share: 0.95 }] },
];
const FULL = {
  success: true, respondents: 24, items: ITEMS, dimensions: [{ dimension: 'milestone', items: 34, complete: 24, alpha: 0.55 }],
  correlations: [{ a: 'milestone', b: 'impact', n: 24, r: 0.72, corrected: 0.9, overlap: true }],
  evidence: {
    gates: { first: { need: 30, met: false }, forms: { need: 50, met: false }, fairness: { need: 100, met: false } }, accuracy_target: 0.8, joint_accuracy: 0.43,
    dimensions: [{ dimension: 'milestone', n: 24, alpha: 0.67, sem: 8.2, borderline_now: 8, borderline_suggested: 9, accuracy: 0.7, below_target: true }],
    overrides: { n: 60, overridden: 6, up: 4, down: 2, rate: 0.1 }, tracks: { total: 20, cells: 27, used: 6, top6_share: 0.9 }, fairness: { split_ar: 'الخبرة', n_ref: 14, n_focal: 10, need: 100, ready: false, items: [] },
  },
};
describe('جودة الأسئلة', () => {
  const quality = async (r) => { srv.map['admin.item-analysis'] = r; window.history.replaceState(null, '', '#/leaders/assessment?view=quality'); await show(); };
  it('كل رقم ومعنى يبقى مقروءًا: العلامات الخمس والثبات والخطأ والهامشان والدقة والمخالفات والمسارات والعدالة والصيغتان', async () => {
    await quality(FULL);
    const t = host.textContent;
    for (const x of ['سؤال واحد من 2 يحتاج مراجعة', 'والأرقام أولية حتى 30', 'سهل جدًا', 'صعب جدًا', 'تمييز ضعيف', 'خيار مهمل', 'يُعرف بطوله', '95٪', '0.05', '0.55', 'ضعيف، و24 أجابوا كل أسئلته', '0.72', 'متداخلان، وبعد تصحيح الثبات 0.9', '0.67', '8.2', '70٪', 'دون الهدف 80٪', '43٪', '6 من 60', '(10٪)، رفع 4 وخفض 2', 'دقة التصنيف المتوقعة', 'الدقة المتوقعة للمسار كله', 'فلا تفرّق المسارات بينهما فعلًا', '6 من 27', '90٪', 'وعددهم 20', 'تُحسب من 100 قياس، والآن 24', 'من 50 قياسًا لكل صيغة', 'استشارية ولا تدخل أي درجة', 'التمييز ارتباط', '0.2', '0.7']) expect(t, x).toContain(x);
    expect(t).not.toMatch(/NaN|undefined|I-K1/);
    expect(host.querySelector('.msr-dots').getAttribute('aria-label')).toContain('سؤالان');
    expect(t.match(/أولي/g)).toHaveLength(1);
    const how = btn('كيف يُحسب؟'), rules = document.getElementById(how.getAttribute('aria-controls'));
    expect(rules.hidden).toBe(true);
    await click(how);
    expect([rules.hidden, how.getAttribute('aria-expanded')]).toEqual([false, 'true']);
  });
  it('الذهبي لأعلى درجة وحدها والجزئية تُكتب، وبلا إجابات لا نسب صفرية', async () => {
    const opts = [4, 1, 0].map((score, k) => ({ k, label: `خيار ${k}`, score, share: 0 }));
    await quality({ ...FULL, respondents: 0, items: [{ ...ITEMS[0], n: 0, p: null, discrimination: null, options: opts }] });
    await click('كل الأسئلة');
    await click('سؤال سليم');
    const box = host.querySelector('.msr-o');
    expect(box.textContent).not.toContain('%');
    expect(box.textContent).toContain('بلا إجابات بعد');
    expect(box.textContent).toContain('درجته 1');
    expect([...box.querySelectorAll('.is-good')].map((l) => l.textContent)).toEqual(['خيار 0 درجته 4']);
  });
  it('أسئلة العدالة الكثيرة: أوائلها ثم الباقي بزر، بنصها وفرقها', async () => {
    const rows = Array.from({ length: 7 }, (_, i) => ({ id: i ? `f${i}` : 'a', code: `F-${i}`, dimension: 'impact', cls: 'B', delta: -1.2 }));
    await quality({ ...FULL, evidence: { ...FULL.evidence, fairness: { ...FULL.evidence.fairness, ready: true, items: rows } } });
    const seen = () => [...host.querySelectorAll('.msr-fair li')];
    expect(seen()).toHaveLength(5);
    expect(seen()[0].textContent).toBe('سؤال سليمفرق متوسط، دلتا \u2066-1.2\u2069');
    await click('اعرض الباقي 2');
    expect(seen()).toHaveLength(7);
  });
  it('«ابدأ بأولها» يفتح الأول ونسب خياراته ويضع التركيز عليه، و«كل الأسئلة» تعرض السليم', async () => {
    await quality(FULL);
    await click('كل الأسئلة');
    expect(host.querySelectorAll('.msr-il > li')).toHaveLength(2);
    await click('سؤال سليم');
    expect(host.querySelector('.msr-o').textContent).toContain('درجته 4');
    expect(host.querySelector('.msr-o').textContent).toContain('40٪');
    expect(host.querySelector('.msr-o').textContent).toContain('ووصلته 24 إجابة');
    await click('ابدأ بأولها');
    await tick();
    expect(host.querySelectorAll('.msr-il > li')).toHaveLength(1);
    expect(document.activeElement.textContent).toBe('سؤال معلَّم');
    expect(document.activeElement.getAttribute('aria-expanded')).toBe('true');
  });
  it('تبديل الأداة يقرأ تحليلها، والرجوع يعيد الأسئلة والتركيز إلى جملتها', async () => {
    await quality(FULL);
    const s = host.querySelector('select');
    await act(async () => { Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, 'i2'); s.dispatchEvent(new Event('change', { bubbles: true })); });
    await tick();
    s.focus(); await tick();
    expect(sent('admin.item-analysis').map((b) => b.instrument_id)).toEqual(['i1', 'i2']);
    expect(host.querySelector('select')).toBe(s);
    await click('أسئلة القياس');
    expect(window.location.hash).toBe('#/leaders/assessment?tool=baseline-v5');
    expect(document.activeElement.className).toBe('stg-line');
  });
  it('رد ناقص: بلا أسئلة يقول ذلك ويعيد، وبلا أدلة تبقى الأرقام، وحقول غائبة لا تكتب NaN', async () => {
    await quality({ success: true });
    expect(host.querySelector('[role="alert"]').textContent).toContain('الرد وصل بلا أسئلة');
    srv.map['admin.item-analysis'] = { success: true, items: [{ id: 'z' }], evidence: null };
    await click(host.querySelector('[role="alert"] button'));
    expect(host.textContent).toContain('تعذّر حساب أدلة القياس الآن');
    await click('كل الأسئلة');
    expect(host.textContent).toContain('لم يُحسب');
    srv.map['admin.item-analysis'] = { success: true, items: ITEMS, evidence: {} };
    act(() => root.render(null));
    await show();
    expect(host.textContent).toContain('لم تصل مخالفات الاعتماد');
    expect(host.textContent).not.toMatch(/NaN|undefined|null/);
  });
});
