// @vitest-environment jsdom
// فحوص بطاقة المبادرة في نموذج المشارك وقارئ الخبير (N5 إلى N9): الملخص والخطأ بجانب الحقل، «مطلوب للإرسال»، عدّاد الاسم،
// تاريخ الأسبوع، وتنبيه إعادة الإرسال بلا تعديل. والمسودة تُحفظ دائمًا
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CARD_CHECKS_AR } from '../../supabase/functions/leaders-api/labels.js';

const calls = [];
let model;
vi.mock('./api.js', () => ({ call: vi.fn((action, body) => {
  calls.push([action, body]);
  if (action === 'models.get') return Promise.resolve(model);
  if (action === 'models.save') return Promise.resolve({ success: true, submission: { ...model.submission, status: body.submit ? 'submitted' : 'draft' }, gained: 0, points: { total: 0, rank: 0 } });
  return Promise.resolve({ success: true });
}), lastRead: { get: () => null } }));
const { ModelView } = await import('./screens/Models.jsx');
const { AnswerVal, isOptionalField } = await import('./screens/ModelAnswers.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const FIELDS = [
  { key: 'title', label: 'اسم المبادرة', type: 'text' },
  { key: 'beneficiaries', label: 'من سيستفيد، وكم عددهم؟', type: 'textarea', required: false },
  { key: 'start', label: 'البداية', type: 'text' }, { key: 'end', label: 'النهاية', type: 'text' },
  { key: 'sponsor', label: 'الراعي', type: 'text', required: false },
];
const base = (answers, sub = {}) => ({ success: true, model: { id: 'm1', key: 'initiative-charter', title_ar: 'بطاقة المبادرة', dimension: 'execution', min_level: 'beginner', level: 'intermediate', points: 20, fields: FIELDS },
  submission: { id: 's1', status: 'draft', answers, ...sub }, initiative: null, examples: null, reviewer: 'advisor', cohort_start: '2027-01-04', card_gate: 'provisional' });
const GOOD = { title: 'تسريع صرف المستحقات', beneficiaries: 'عشرون موردًا من المتعاملين مع الإدارة كل شهر', start: 'الأسبوع 1', end: 'الأسبوع 4–8', sponsor: 'المدير العام' };

let root, host;
beforeEach(() => { calls.length = 0; Element.prototype.scrollIntoView = () => {}; });
afterEach(() => { act(() => root?.unmount()); host?.remove(); });
const flush = async () => { for (let i = 0; i < 6; i++) await act(async () => { await Promise.resolve(); }); };
const mount = async () => { host = document.createElement('div'); document.body.append(host); root = createRoot(host); act(() => root.render(<ModelView id="m1" name="س" onBack={() => {}} onPoints={() => {}} />)); await flush(); return host; };
const submit = async (h) => { await act(async () => { h.querySelector('form.model-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); }); await flush(); };
const submits = () => calls.filter(([a, b]) => a === 'models.save' && b.submit);

describe('نموذج البطاقة', () => {
  it('«مطلوب للإرسال» لا «اختياري»، والعدّاد والمثال، وتاريخ الأسبوع بمداه، وتلميح «أو»', async () => {
    model = base({ ...GOOD, sponsor: 'المدير أو الوكيل' });
    const h = await mount();
    const box = h.querySelector('[data-field="beneficiaries"]');
    expect(box.querySelector('[data-testid="send-required"]').textContent).toContain(CARD_CHECKS_AR.sendRequired);
    expect(h.querySelector('[data-testid="name-counter"]').textContent).toContain(`${[...GOOD.title].length} من 70`);
    expect(h.querySelector('[data-testid="name-counter"]').textContent).toContain(CARD_CHECKS_AR.nameExample);
    expect(h.querySelector('[data-field="end"] [data-testid="week-anchor"]').textContent).toBe('من 25 يناير 2027 إلى 28 فبراير 2027');
    expect(h.querySelector('[data-testid="sponsor-hint"]').textContent).toBe(CARD_CHECKS_AR.sponsorOr);
  });
  it('الإرسال يُمنع بالتناقض والناقص والاسم الطويل: ملخص بروابط وخطأ بجانب الحقل، ولا طلب للخادم', async () => {
    model = base({ ...GOOD, title: 'ا'.repeat(80), beneficiaries: '', start: 'الأسبوع 5–9' });
    const h = await mount();
    await submit(h);
    expect(submits()).toHaveLength(0);
    const sum = h.querySelector('[data-testid="error-summary"]');
    expect(sum.querySelectorAll('[data-testid="card-check-item"]')).toHaveLength(3);
    const title = h.querySelector('[data-field="title"]');
    expect(title.querySelector('[data-testid="card-check-error"]').textContent).toContain('أطول من 70');
    const input = title.querySelector('input');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toContain(title.querySelector('[data-testid="card-check-error"]').id);
    expect(h.querySelector('[data-field="start"] [data-testid="card-check-error"]').textContent).toContain(CARD_CHECKS_AR.startAfterEnd);
    expect(h.querySelector('[data-testid="name-counter"]').className).toContain('mf-err');
  });
  it('المسودة تُحفظ بالاسم الطويل والتناقض', async () => {
    model = base({ ...GOOD, title: 'ا'.repeat(80), start: 'الأسبوع 5–9' });
    const h = await mount();
    // «احفظ الآن» بلا تعديل لا يطلب شيئًا جديدًا، ولا يظهر ملخص
    await act(async () => [...h.querySelectorAll('button')].find((b) => b.textContent === 'احفظ الآن').click());
    await flush();
    expect(h.querySelector('[data-testid="error-summary"]')).toBe(null);
  });
  it('البطاقة المعادة بلا تعديل: ملاحظة الخبير وتأكيد، و«أرسلها كما هي» يرسل', async () => {
    model = base(GOOD, { status: 'returned', feedback_ar: 'وضّح المستفيدين', unchanged_since_return: true });
    const h = await mount();
    await submit(h);
    const box = h.querySelector('[data-testid="resend-unchanged"]');
    expect(box.textContent).toContain('وضّح المستفيدين');
    expect(box.textContent).toContain(CARD_CHECKS_AR.unchangedAsk);
    expect(submits()).toHaveLength(0);
    await act(async () => [...box.querySelectorAll('button')].find((b) => b.textContent === CARD_CHECKS_AR.unchangedSend).click());
    await flush();
    expect(submits()).toHaveLength(1);
  });
  it('البطاقة المعادة بعد تعديل تُرسل بلا تنبيه', async () => {
    model = base(GOOD, { status: 'returned', feedback_ar: 'وضّح', unchanged_since_return: false });
    const h = await mount();
    await submit(h);
    expect(h.querySelector('[data-testid="resend-unchanged"]')).toBe(null);
    // تلميحات ما قبل التقديم (presubmit.js) إن ظهرت تُتجاوز كما كانت
    const anyway = [...h.querySelectorAll('button')].find((b) => b.textContent === 'قدّم على أي حال');
    if (anyway) { await act(async () => anyway.click()); await flush(); }
    expect(submits()).toHaveLength(1);
  });
});

describe('قارئ الخبير', () => {
  it('تاريخ الأسبوع بجانبه في البداية والنهاية وعمود الموعد، ولا شيء بلا بداية', () => {
    expect(renderToStaticMarkup(<AnswerVal field={{ key: 'end' }} value="الأسبوع 4–8" cohortStart="2027-01-04" />)).toContain('من 25 يناير 2027 إلى 28 فبراير 2027');
    expect(renderToStaticMarkup(<AnswerVal field={{ key: 'end' }} value="الأسبوع 4–8" />)).toBe('الأسبوع 4–8');
    const t = renderToStaticMarkup(<AnswerVal field={{ key: 'deliverables', type: 'table', columns: ['المخرج', 'معيار القبول', 'الموعد'] }} value={[['دليل', 'يعتمده', 'الأسبوع 2']]} cohortStart="2027-01-04" />);
    expect(t).toContain('يبدأ 11 يناير 2027');
  });
  it('المطلوب للإرسال لا يُقرأ «اختياري، لم يُكتب»', () => {
    expect(isOptionalField({ key: 'beneficiaries', required: false })).toBe(false);
    expect(isOptionalField({ key: 'context', required: false })).toBe(true);
  });
});
