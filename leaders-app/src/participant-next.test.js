// المرحلة 1 من تصور سهولة الاستخدام: رحلة المشارك (شريط الخطوة التالية، رقم تقدم واحد، عداد القياس، حالة العودة).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { stagePercent, returnStateAr, quizPosition, nextAction } from './participant-next.js';

const read = (p) => readFileSync(`${process.cwd()}/${p}`, 'utf8');
const st = (key, status, extra = {}) => ({ key, title_ar: `مرحلة ${key}`, status, items: [], ...extra });
const J = [st('a', 'done'), st('b', 'done'), st('c', 'active'), st('d', 'locked'), st('t', 'active', { lane: 'track' }), st('o', 'locked', { stage_mode: 'optional' })];

describe('رقم تقدم واحد من المراحل', () => {
  it('النسبة من المراحل المعدودة وحدها فتطابق «أنجزت X من N»', () => expect(stagePercent(J)).toBe(50));
  it('بلا مراحل صفر', () => expect(stagePercent([])).toBe(0));
  it('الرأس يقرأ النسبة من me.progress (journeyProgress) وstagePercent بديل فقط، ولا رقم ثانٍ في الرأس', () => {
    const j = read('leaders-app/src/screens/Journey.jsx');
    expect(j).toMatch(/<Ring value=\{ringPercent\(me\)\}/);
    expect(j).not.toMatch(/\{me\.progress\}% من الرحلة/);
  });
});

describe('حالة العودة: ما أُنجز وما بقي', () => {
  it('سطر واحد بالعددين', () => expect(returnStateAr(J)).toBe('أنجزت 2 من 4 مراحل، وبقيت مرحلتان.'));
  it('صيغة الرأس نفسها «أنجزت X من N» مع ما بقي', () => expect(returnStateAr([st('a', 'done'), st('b', 'active'), st('c', 'locked'), st('d', 'locked'), st('e', 'locked')])).toBe('أنجزت 1 من 5 مراحل، وبقيت 4 مراحل.'));
  it('بعد الإنجاز كله', () => expect(returnStateAr([st('a', 'done')])).toBe('أنجزت المراحل كلها.'));
});

describe('عداد القياس', () => {
  it('سؤال x من N والوقت الباقي تقديرًا', () => {
    expect(quizPosition(4, 40, 20)).toEqual({ pos: 'سؤال 5 من 40', left: 'بقي نحو 18 دقيقة' });
    expect(quizPosition(39, 40, 20).left).toBe('بقيت دقيقة تقريبًا');
    expect(quizPosition(0, 10, null).left).toBe('');
  });
  it('الشاشة تعرض العداد وتأكيد الحفظ بحالة مسموعة والاستئناف', () => {
    const a = read('leaders-app/src/screens/Assessment.jsx');
    expect(a).toMatch(/data-testid="quiz-pos"/);
    expect(a).toMatch(/className="saving" role="status"/);
    expect(a).toMatch(/تعود إلى أول سؤال لم تُجب عنه/);
  });
});

describe('الخطوة التالية: زر أساسي واحد', () => {
  const item = { id: 7, title_ar: 'اكتب التأمل', status: 'pending' };
  it('بند معاد يُعدَّل أولًا', () => expect(nextAction({ next: { stage: J[2], item: { ...item, status: 'returned' } }, approved: true }).label).toBe('عدّل «اكتب التأمل»'));
  it('بند قائم', () => expect(nextAction({ next: { stage: J[2], item }, approved: true })).toMatchObject({ label: 'ابدأ «اكتب التأمل»', kind: 'item' }));
  it('القراءة: أكمل الفصل التالي', () => expect(nextAction({ reading: { title: 'الفصل 3' }, approved: true })).toMatchObject({ label: 'أكمل الفصل التالي', kind: 'read' }));
  it('قبل الاعتماد معطل بسبب ظاهر', () => expect(nextAction({ approved: false })).toMatchObject({ kind: 'wait', label: 'بانتظار اعتماد مسارك', disabled: true, reason: expect.stringMatching(/يعتمد مسارك/) }));
  it('لا شيء: لا شريط', () => expect(nextAction({ approved: true })).toBeNull());
  it('الانتظار سطر حالة بسببه لا زر معطل، والصفحة تترك للشريط مساحة التمرير', () => {
    const j = read('leaders-app/src/screens/Journey.jsx');
    // الشكلان (المراحل والسبرنتات): حالة الانتظار <p role="status"> بنص السبب، والزر لما سواها
    expect(j.match(/act\.kind === 'wait'\s+\? <p [^>]*data-testid="next-status" role="status">[^\n]*act\.reason/g)).toHaveLength(2);
    expect(j).not.toMatch(/disabled=\{act/);
    expect(read('leaders-app/src/styles.css')).toMatch(/scroll-padding-bottom: var\(--next-bar-h\)/);
  });
});

describe('المبادرة: التصدير في «المزيد» و«قدّم» بسببه', () => {
  const c = read('leaders-app/src/screens/Capstone.jsx');
  it('أزرار الملفات داخل «المزيد» لا محذوفة', () => {
    const more = c.slice(c.indexOf('data-testid="export-more"'));
    expect(more.slice(0, 1500)).toMatch(/ملف العمل الكامل/);
    expect(more.slice(0, 1500)).toMatch(/WORKING_DOWNLOAD_AR/);
  });
  it('«قدّم» لا يُعطَّل بـ disabled بل بـ aria-disabled مع السبب', () => {
    expect(c).toMatch(/aria-disabled=\{!d\.can_submit \|\| undefined\}/);
    expect(c).toMatch(/aria-describedby=\{!d\.can_submit \? 'cp-submit-why' : undefined\}/);
    expect(c).toMatch(/id="cp-submit-why"/);
  });
});
