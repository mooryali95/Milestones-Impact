// @vitest-environment jsdom
// حارس المرحلة 3 من تقرير خبراء وثيقة المبادرة (2026-12-05): الخبير. مكوّن قرار واحد للمستشار والإدارة (shared/ui/DecisionForm.jsx)
// بمنطقه ونصوصه من مصدر واحد (decision-form.js): ملاحظة لكل بُعد في القرارات الثلاثة، ووصف المستويات ظاهرًا، و«بقيت جولة واحدة»
// قبل الاختيار، و«قرر ثم التالي»، ومسودة القرار في الجلسة، والرأي الآلي مجمّعًا بعد اكتمال التقدير، وصفحة القرار ورابط البريد إليها،
// واختصارات لوحة المفاتيح، وتقسيم حزمة الخبير
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import { XP_WORK_AR } from '../../supabase/functions/leaders-api/labels.js';
import DecisionForm from '../../shared/ui/DecisionForm.jsx';
import {
  arrowStep, cleanCritNotes, decisionBody, decisionCheck, decisionKey, decisionLinesAr, decisionPath, draftKey, DRAFT_TTL_MS,
  nextInQueue, packDraft, roundLineAr, unpackDraft, withGaps,
} from '../../supabase/functions/leaders-api/decision-form.js';
import { aiFor, aiRevealed, AI_AR, pinFirst } from '../../supabase/functions/leaders-api/capstone-ai.js';
import { CHANGE_REQUEST_AR } from '../../supabase/functions/leaders-api/capstone-change-request.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const ROOT = join(__dirname, '../..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const RUB = [
  { key: 'a', title: 'الأثر', anchors: ['غائب', 'جزئي', 'واضح', 'مقيس'] },
  { key: 'b', title: 'الخطة', anchors: ['غائبة', 'عامة', 'بمعالم', 'بمعالم ومالكين'] },
];
const AI = { status: 'ready', criteria: { a: { level: 4, level_ar: 'متميز', evidence: ['نص'], gaps: ['لا خط أساس للأثر'], confidence: 'high' }, b: { level: 2, level_ar: 'مقبول', evidence: [], gaps: [], confidence: 'low' } } };

describe('ما بقي من جولات التحسين قبل الاختيار', () => {
  it('«بقيت جولة واحدة» من نوع الإعادة الذي يحسمه الخادم وعدّاده، والاستنفاد وجولة الراعي بنصهما', () => {
    expect(roundLineAr({ kind: 'counted', revisions: 0, max: 1 })).toMatch(/^بقيت جولة واحدة للتحسين/);
    expect(roundLineAr({ kind: 'counted', revisions: 0, max: 2 })).toBe('بقيت جولتان للتحسين');
    expect(roundLineAr({ kind: 'counted', revisions: 0, max: 3 })).toBe('بقيت 3 جولات للتحسين');
    expect(roundLineAr({ kind: 'exhausted', revisions: 1, max: 1 })).toMatch(/^استُنفدت جولات التحسين/);
    expect(roundLineAr({ kind: 'sponsor_round', revisions: 1, max: 1 })).toMatch(/لا تُحسب/);
    expect(roundLineAr({ kind: 'unknown' })).toBe('');
    expect(roundLineAr(null)).toBe('');
  });
});

describe('جاهزية القرار وجسمه من مصدر واحد للشاشتين', () => {
  it('بلا قرار لا إرسال، والقبول يلزمه كل الأبعاد، والإعادة وطلب التعديل يلزمهما ما يحسّنه المشارك', () => {
    expect(decisionCheck({ decision: null }).ready).toBe(false);
    expect(decisionCheck({ decision: 'accept', rubric: RUB, scores: { a: 3 } }).missing).toEqual(['الخطة']);
    expect(decisionCheck({ decision: 'accept', rubric: RUB, scores: { a: 3, b: 2 } }).ready).toBe(true);
    expect(decisionCheck({ decision: 'return', note: ' ' }).ready).toBe(false);
    expect(decisionCheck({ decision: 'return', note: 'حسّن الخطة', exceptional: true, why: 'قصير' }).ready).toBe(false);
    expect(decisionCheck({ decision: 'request', note: 'س', req: { scope: 'chapters', chapters: [], due_date: '2026-12-20' } }).why).toBe(CHANGE_REQUEST_AR.chaptersRequired);
    expect(decisionCheck({ decision: 'accept', rubric: RUB, scores: { a: 3, b: 2 }, blocked: 'سبب' }).why).toBe('سبب');
  });
  it('ملاحظة كل بُعد تُرسل في القرارات الثلاثة، منظفة على أبعاد المعيار', () => {
    const notes = { a: '  وضّح الأثر ', b: '', zz: 'خارج المعيار' };
    expect(cleanCritNotes(notes, RUB)).toEqual({ a: 'وضّح الأثر' });
    for (const decision of ['accept', 'return', 'request']) {
      const body = decisionBody({ decision, rubric: RUB, scores: { a: 3, b: 9 }, notes, note: ' خلاصة ', req: { scope: 'whole', chapters: ['x'], chapter_notes: {}, due_date: '2026-12-20' } });
      expect(body.notes, decision).toEqual({ a: 'وضّح الأثر' });
      expect(body.note).toBe('خلاصة');
    }
    expect(decisionBody({ decision: 'accept', rubric: RUB, scores: { a: 3, b: 2 }, first: { a: 1 } })).toMatchObject({ scores: { a: 3, b: 2 }, ai_first: { a: 1 } });
    expect(decisionBody({ decision: 'request', rubric: RUB, req: { scope: 'whole', chapters: ['x'], due_date: '2026-12-20' } }).chapters).toEqual([]);
    expect(decisionBody({ decision: 'return', exceptional: true, why: ' سبب مكتوب كاف ' })).toMatchObject({ exceptional: true, exceptional_reason: 'سبب مكتوب كاف' });
  });
  it('ملخص التأكيد يبني على ملخص الإدارة نفسه ويضيف عدد ملاحظات الأبعاد وما بقي من الجولات', () => {
    const lines = decisionLinesAr({ decision: 'return', rubric: RUB, notes: { a: 'س', b: 'ص' }, note: 'خلاصة', by: 'expert', round: { kind: 'counted', revisions: 0, max: 1 } });
    expect(lines).toContain('ملاحظات الأبعاد: ملاحظتان تصل المشارك');
    expect(lines.some((l) => String(l).startsWith('بقيت جولة واحدة'))).toBe(true);
    expect(decisionLinesAr({ decision: 'accept', rubric: RUB, scores: { a: 4, b: 4 }, note: '', by: 'admin' })[0]).toMatch(/ومجموعها 100 من 100/);
  });
});

describe('مسودة القرار في الجلسة', () => {
  it('تُحفظ وتُستعاد منظفة على المعيار الحالي، ومعها الاختيار الأول أمام الرأي الآلي', () => {
    const now = Date.parse('2026-12-05T10:00:00Z');
    const raw = packDraft({ decision: 'accept', scores: { a: 3, zz: 2, b: 'x' }, notes: { a: 'ن' }, note: 'خ', first: { a: 2 }, req: null }, now);
    const d = unpackDraft(raw, RUB, now + 1000);
    expect(d).toMatchObject({ decision: 'accept', scores: { a: 3 }, notes: { a: 'ن' }, note: 'خ', first: { a: 2 } });
    expect(unpackDraft(raw, RUB, now + DRAFT_TTL_MS + 1)).toBeNull();
    expect(unpackDraft('{bad', RUB, now)).toBeNull();
    expect(unpackDraft(packDraft({ scores: {}, notes: {} }, now), RUB, now)).toBeNull();
    expect(draftKey('expert', 'p1')).toBe('mi_decision_draft:expert:p1');
  });
});

describe('الرأي الآلي مجمّعًا بعد اكتمال التقدير', () => {
  it('لا يُكشف ولا يُثبَّت الاختيار الأول قبل تقدير كل الأبعاد، ثم يُثبَّت لها كلها معًا', () => {
    expect(aiRevealed(AI, { a: 1 })).toBe(false);
    expect(pinFirst(AI, { a: 1 }, {})).toEqual({});
    expect(aiRevealed(AI, { a: 1, b: 2 })).toBe(true);
    const first = pinFirst(AI, { a: 1, b: 2 }, {});
    expect(first).toEqual({ a: 1, b: 2 });
    expect(pinFirst(AI, { a: 4, b: 2 }, first)).toBe(first);
    expect(aiFor(AI, 'a', 4, first.a).needsReason).toBe(true);
    expect(AI_AR.hidden).toMatch(/كل الأبعاد/);
  });
  it('إدراج الفجوات في ملاحظة البعد مسودة تُحرَّر، بلا تكرار', () => {
    const once = withGaps('ملاحظتي', ['لا خط أساس للأثر']);
    expect(once).toBe('ملاحظتي\n• لا خط أساس للأثر');
    expect(withGaps(once, ['لا خط أساس للأثر'])).toBe(once);
  });
});

describe('لوحة المفاتيح', () => {
  it('الأرقام والحروف بموضعها فتعمل باللوحة العربية، والكتابة في حقل لا تُقرأ اختصارًا إلا Ctrl+Enter', () => {
    expect(decisionKey({ code: 'Digit3', key: '3' })).toEqual({ type: 'level', n: 3 });
    expect(decisionKey({ code: '', key: '٢' })).toEqual({ type: 'level', n: 2 });
    expect(decisionKey({ code: 'KeyJ', key: 'ت' })).toEqual({ type: 'move', d: 1 });
    expect(decisionKey({ code: 'KeyK', key: 'ن' })).toEqual({ type: 'move', d: -1 });
    expect(decisionKey({ code: 'BracketRight', key: 'د' })).toEqual({ type: 'next' });
    expect(decisionKey({ code: 'Slash', key: '؟', shiftKey: true })).toEqual({ type: 'help' });
    expect(decisionKey({ code: 'Digit3', key: '3', target: { tagName: 'TEXTAREA' } })).toBeNull();
    expect(decisionKey({ code: 'Enter', key: 'Enter', ctrlKey: true, target: { tagName: 'TEXTAREA' } })).toEqual({ type: 'submit' });
    expect(decisionKey({ code: 'Digit3', key: '3', ctrlKey: true })).toBeNull();
  });
  it('الأسهم باتجاه الصفحة: في العربية اليسار إلى التالي', () => {
    expect(arrowStep('ArrowLeft', true)).toBe(1);
    expect(arrowStep('ArrowRight', true)).toBe(-1);
    expect(arrowStep('ArrowLeft', false)).toBe(-1);
    expect(arrowStep('End')).toBe('last');
    expect(arrowStep('a')).toBe(0);
  });
  it('التالية في القائمة بعد الحالية، وتدور إلى أولها', () => {
    expect(nextInQueue(['a', 'b', 'c'], 'b')).toBe('c');
    expect(nextInQueue(['a', 'b', 'c'], 'c')).toBe('a');
    expect(nextInQueue(['a'], 'a')).toBeNull();
    expect(nextInQueue(['a', 'b'], 'zz')).toBe('a');
  });
});

const mount = (props) => {
  const div = document.createElement('div');
  document.body.appendChild(div);
  const root = createRoot(div);
  act(() => root.render(<DecisionForm role="expert" pid="p1" rubric={RUB} confirm={async () => true} submit={async () => ({ success: true })} onDone={() => {}} {...props} />));
  return { div, root };
};
const click = (el) => act(() => { el.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
const type = (el, v) => act(() => {
  const set = Object.getOwnPropertyDescriptor(el.constructor.prototype, 'value').set;
  set.call(el, v);
  el.dispatchEvent(new Event('input', { bubbles: true }));
});

describe('مكوّن القرار الواحد', () => {
  it('بلا قرار مختار، و«بقيت جولة واحدة» ظاهرة قبل الاختيار، وبطاقات القرار مجموعة اختيار بمحطة تبويب واحدة', () => {
    sessionStorage.clear();
    const { div, root } = mount({ round: { kind: 'counted', revisions: 0, max: 1 } });
    expect(div.querySelector('[data-testid="round-line"]').textContent).toMatch(/^بقيت جولة واحدة/);
    const radios = [...div.querySelectorAll('.dz-decisions [role="radio"]')];
    expect(radios.map((r) => r.getAttribute('aria-checked'))).toEqual(['false', 'false']);
    expect(radios.map((r) => r.tabIndex)).toEqual([0, -1]);
    expect(div.querySelector('[data-testid="decision-send"]')).toBeNull();
    act(() => root.unmount());
  });
  it('وصف المستويات ظاهر عند القبول، وملاحظة لكل بُعد في الإعادة، والرأي الآلي يظهر مجمّعًا بعد تقدير الأبعاد كلها', () => {
    sessionStorage.clear();
    const { div, root } = mount({ ai: AI });
    click(div.querySelector('[data-testid="decision-accept"]'));
    const levels = div.querySelectorAll('[data-testid="rubric-levels"]');
    expect(levels.length).toBe(2);
    expect(levels[0].textContent).toContain('مقيس');
    expect(div.querySelector('[data-testid="ai-hint"]')).not.toBeNull();
    click(levels[0].querySelectorAll('[role="radio"]')[0]);
    expect(div.querySelector('[data-testid="ai-panel"]')).toBeNull();
    click(levels[1].querySelectorAll('[role="radio"]')[1]);
    expect(div.querySelector('[data-testid="ai-panel"]')).not.toBeNull();
    expect(div.querySelectorAll('[data-testid="ai-criterion"]').length).toBe(2);
    // اختلاف بمستويين أو أكثر يلزمه سطر سبب، والفجوات تُدرج في ملاحظة البعد
    expect(div.querySelector('[data-testid="ai-reason"]')).not.toBeNull();
    click(div.querySelector('[data-testid="ai-insert"]'));
    expect(div.querySelectorAll('[data-testid="crit-note"]')[0].value).toContain('لا خط أساس للأثر');
    click(div.querySelector('[data-testid="decision-return"]'));
    expect(div.querySelectorAll('[data-testid="rubric-levels"]').length).toBe(0);
    expect(div.querySelectorAll('[data-testid="crit-note"]').length).toBe(2);
    act(() => root.unmount());
  });
  it('الإعادة ترسل ملاحظات الأبعاد بعد التأكيد بملخص، وتمسح المسودة، و«قرر ثم التالي» يبلّغ بالانتقال', async () => {
    sessionStorage.clear();
    const submit = vi.fn(async () => ({ success: true }));
    const confirm = vi.fn(async () => true);
    const onDone = vi.fn();
    const { div, root } = mount({ submit, confirm, onDone, hasNext: true, round: { kind: 'counted', revisions: 0, max: 2 } });
    click(div.querySelector('[data-testid="decision-return"]'));
    type(div.querySelectorAll('[data-testid="crit-note"]')[1], 'أضف المالكين');
    type(div.querySelector('[data-testid="review-note"]'), 'حسّن الخطة');
    await act(async () => { await new Promise((r) => setTimeout(r, 450)); });
    expect(sessionStorage.getItem(draftKey('expert', 'p1'))).toContain('أضف المالكين');
    await act(async () => { div.querySelector('[data-testid="return-next"]').dispatchEvent(new MouseEvent('click', { bubbles: true })); });
    expect(confirm.mock.calls[0][1].lines).toContain('ملاحظات الأبعاد: ملاحظة واحدة تصل المشارك');
    // والثاني سطر الحالة أثناء الانتظار (progress، N1)
    expect(submit).toHaveBeenCalledWith({ decision: 'return', notes: { b: 'أضف المالكين' }, note: 'حسّن الخطة' }, { progress: expect.any(Function) });
    expect(onDone.mock.calls[0][1]).toEqual({ decision: 'return', andNext: true });
    expect(sessionStorage.getItem(draftKey('expert', 'p1'))).toBeNull();
    act(() => root.unmount());
  });
  it('المسودة تُستعاد بعد إعادة التحميل بسطر ظاهر، و«ابدأ من جديد» يمسحها', () => {
    sessionStorage.clear();
    sessionStorage.setItem(draftKey('expert', 'p1'), packDraft({ decision: 'return', notes: { a: 'محفوظ' }, note: 'خلاصة' }));
    const { div, root } = mount({});
    expect(div.querySelector('[data-testid="draft-restored"]')).not.toBeNull();
    expect(div.querySelectorAll('[data-testid="crit-note"]')[0].value).toBe('محفوظ');
    click(div.querySelector('[data-testid="draft-restored"] button'));
    expect(div.querySelector('[data-testid="crit-note"]')).toBeNull();
    act(() => root.unmount());
  });
  it('الاستنفاد يحوّل الإعادة إلى استثنائية بسبب مكتوب ويخفي طلب التعديل', () => {
    sessionStorage.clear();
    const { div, root } = mount({ round: { kind: 'exhausted', revisions: 1, max: 1 }, changeRequest: { enabled: true, chapters: [] } });
    expect(div.querySelector('[data-testid="decision-request"]')).toBeNull();
    click(div.querySelector('[data-testid="decision-return"]'));
    expect(div.querySelector('[data-testid="exceptional-why"]')).not.toBeNull();
    act(() => root.unmount());
  });
  it('1 إلى 4 تقدّر البعد المحدد وتنتقل إلى التالي، وJ وK تتنقلان، و? تعرض الورقة', () => {
    sessionStorage.clear();
    const { div, root } = mount({});
    click(div.querySelector('[data-testid="decision-accept"]'));
    const box = div.querySelector('.dz');
    const key = (code, key2 = '', extra = {}) => act(() => { box.dispatchEvent(new KeyboardEvent('keydown', { code, key: key2, bubbles: true, ...extra })); });
    key('Digit3', '3');
    key('Digit2', '2');
    const on = [...div.querySelectorAll('[data-testid="rubric-levels"]')].map((g) => g.querySelector('[aria-checked="true"]')?.textContent || '');
    expect(on[0]).toMatch(/^3\./);
    expect(on[1]).toMatch(/^2\./);
    key('Slash', '?', { shiftKey: true });
    expect(div.querySelector('[data-testid="decision-keys"]')).not.toBeNull();
    act(() => root.unmount());
  });
});

describe('الشاشتان والصفحة والبريد والحزمة', () => {
  it('الإدارة والمستشار بالمكوّن نفسه، والقديم مطوي فيه لا محذوف', () => {
    const admin = read('admin-app/src/screens/CapReview.jsx') + read('admin-app/src/screens/Capstones.jsx');
    const xp = read('leaders-app/src/screens/CapstoneReview.jsx');
    expect(admin).toMatch(/<DecisionForm role="admin"/);
    expect(xp).toMatch(/<DecisionForm role="expert"/);
    // ما كان للإدارة وحدها يبقى لها: الاعتماد دون تأييد الراعي بسبب مكتوب
    expect(admin).toMatch(/acceptBody=\{\{ waive_sponsor: why \}\}/);
    // لا نسخة ثانية من نماذج القرار في الشاشتين
    for (const s of [admin, xp]) { expect(s).not.toMatch(/role="radiogroup" aria-label=\{r\.title\}/); expect(s).not.toMatch(/function AiCriterion/); }
  });
  it('صفحة القرار: الوثيقة في عمودها والقرار لاصق بجوارها، وتبويبات الجوال الثلاثة', () => {
    const page = read('leaders-app/src/screens/ExpertDecision.jsx');
    expect(XP_WORK_AR.tabs).toEqual([['doc', 'الوثيقة'], ['changes', 'ما تغيّر'], ['decide', 'القرار']]);
    expect(page).toMatch(/<CapstoneReviewForm pid=\{pid\} loaded=\{r\} showChanges=\{false\} (onJump=\{html \? jump : null\} )?globalKeys/);
    const css = read('shared/css/decision-form.css');
    expect(css).toMatch(/\.xd-rail \{ position: sticky;/);
    expect(css).toMatch(/\.xd\[data-tab="doc"\] \.xd-rail \{ display: none; \}/);
    // رسم الوثيقة من مصدر واحد للنافذة والصفحة
    expect(read('leaders-app/src/screens/Capstone.jsx')).toMatch(/capstoneReport\(doc, \{ keepReadiness, kind, annex, appendix, stage \}\)/);
  });
  it('بريد «بانتظار مراجعتك» وتنبيه الوثيقة المعلّقة بعد انتهاء الدفعة يفتحان صفحة القرار، بالمسار نفسه الذي تقرؤه البوابة', () => {
    expect(decisionPath('ab-1')).toBe('/x/c/ab-1');
    const ts = read('supabase/functions/leaders-api/capstone.ts');
    expect((ts.match(/\$\{SITES\.leaders\}\$\{decisionPath\(p\.id\)\}/g) || []).length).toBe(3);
    expect(ts).toMatch(/endPendingMail\(firstName\(adv\.full_name\), [^\n]*\$\{decisionPath\(p\.id\)\}/);
    // معاينة المعرض بالرابط نفسه الذي يُرسل
    expect((read('supabase/functions/leaders-api/mail-journey.ts').match(/decisionPath\('sample'\)/g) || []).length).toBe(2);
    // ما بقي من الجولات للمراجع الفعلي من الخادم
    expect(read('supabase/functions/leaders-api/file.ts')).toMatch(/const round = decides && doc\?\.meta\?\.status === 'submitted' \? await reviewRoundFor\(pid\)/);
  });
  it('حزمة الخبير: الملف وصفحة القرار والقاعة والحضور تُحمَّل عند الحاجة', () => {
    const portal = read('leaders-app/src/screens/ExpertPortal.jsx');
    for (const m of ['ExpertFile', 'ExpertDecision', 'HallRoom', 'HallDisplay', 'PresenterQr', 'AttendanceSheet', 'GroupSessionSheet']) {
      expect(portal, m).toMatch(new RegExp(`const ${m} = lazyRetry\\(`));
      expect(portal, m).not.toMatch(new RegExp(`^import ${m} from`, 'm'));
    }
  });
});
