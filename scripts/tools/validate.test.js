// @vitest-environment node
// قواعد فحص صفحات الأدوات على الأداة المصطنعة وحدها (تصور استقبال الأدوات v2، T1)
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ANCHORS, combos, evalExpr, exampleIndex, filterTool, parseTool, releaseState, sectionsOf, validateAll, validateTool,
} from './validate.mjs';

const FIXTURE = readFileSync(new URL('./fixtures/T-FIXTURE.md', import.meta.url), 'utf8');
const anatomy = JSON.parse(readFileSync(new URL('../../supabase/content/initiative-guide/v1/anatomy.json', import.meta.url), 'utf8'));
const CHAPTERS = Object.keys(anatomy.chapters);
const CTX = { chapters: CHAPTERS, example: { 'milestone-register': 'مدة التجديد 9 أيام' } };
const fx = () => parseTool(FIXTURE, 'T-FIXTURE.md');
// نسخة معدّلة من الأداة المصطنعة لحالة واحدة
const variant = (fn) => parseTool(fn(FIXTURE), 'variant.md');
const msgs = (r) => r.errors.map((e) => e.msg).join('\n');

describe('الصيغة', () => {
  it('الترويسة تُقرأ بقوائمها وكائن release', () => {
    const t = fx();
    expect(t.meta.tool_id).toBe('T-FIXTURE');
    expect(t.meta.chapters).toEqual(['milestone-register']);
    expect(t.meta.fixture).toBe(true);
    expect(t.meta.program_only).toBe(false);
    expect(Object.keys(t.meta.release)).toEqual(['expert_review', 'sources', 'legal']);
  });
  it('البنود الثمانية بمراسيها بالترتيب', () => {
    expect(sectionsOf(fx().body).map((s) => s.anchor)).toEqual(ANCHORS);
  });
  it('ملف بلا ترويسة يُرفض', () => {
    const r = validateTool(parseTool('## ما هي {#what}\nنص', 'x.md'), CTX);
    expect(r.errors.length).toBeGreaterThan(0);
  });
});

describe('الأداة المصطنعة', () => {
  it('سليمة على التركيبات كلها', () => {
    const r = validateTool(fx(), CTX);
    expect(msgs(r)).toBe('');
    expect(r.published).toBe(false);
    expect(r.illus).toEqual(['40']);
  });
  it('لا تُنشر ولو اكتملت release', () => {
    const t = variant((s) => s.replace(/expert_review:\n  sources:\n  legal:/, 'expert_review: أ | 2026-12-12\n  sources: ب | 2026-12-12\n  legal: ج | 2026-12-12'));
    const r = validateTool(t, CTX);
    expect(r.published).toBe(false);
    expect(msgs(r)).toMatch(/لا تُنشر/);
  });
  it('التركيبات 27 مستوى × 3 نطاقات', () => {
    expect(combos()).toHaveLength(81);
  });
});

describe('البنية والمراسي', () => {
  it('مرساة ناقصة أو بترتيب آخر تُرفض', () => {
    const r = validateTool(variant((s) => s.replace(' {#good}', '')), CTX);
    expect(msgs(r)).toMatch(/البنود الثمانية/);
  });
  it('بند أساسي فارغ للتأسيسي يُرفض', () => {
    const r = validateTool(variant((s) => s.replace('خطأ تجريبي.', ':::min=intermediate\nخطأ تجريبي.\n:::')), CTX);
    expect(msgs(r)).toMatch(/\{#mistakes\} فارغ لمستوى beginner/);
  });
  it('كتلة لم تُغلق تُرفض بفحص الكتاب نفسه', () => {
    const r = validateTool(variant((s) => s.replace('خطوة تجريبية للمتقدم.\n:::', 'خطوة تجريبية للمتقدم.')), CTX);
    expect(msgs(r)).toMatch(/لم تُغلق/);
  });
  it('الترشيح بمستوى المشارك يحجب كتل غيره', () => {
    const lv = { milestone: 'beginner', impact: 'beginner', leadership: 'beginner' };
    expect(filterTool(fx().body, 'beginner', 'project', lv)).not.toMatch(/للمتوسط/);
    expect(filterTool(fx().body, 'intermediate', 'project', { ...lv, milestone: 'intermediate' })).toMatch(/للمتوسط/);
  });
});

describe('الإحالات', () => {
  it('قسم محجوب عن قارئ الأداة يُرفض، ولو لُف بمستوى إطار الأداة لا إطار القسم', () => {
    const t = variant((s) => s.replace(':::when=leadership:intermediate+', ':::min=intermediate'));
    expect(msgs(validateTool(t, CTX))).toMatch(/محجوب عن هذه النسخة: L-CH5-02/);
  });
  it('قسم غير موجود يُرفض', () => {
    expect(msgs(validateTool(variant((s) => s.replace('M-CH4-01', 'M-CH9-99')), CTX))).toMatch(/غير موجود في الكتاب/);
  });
  it('إحالة إلى أداة غير منشورة تُرفض، وإلى المنشورة تُقبل', () => {
    const t = variant((s) => s.replace('نص تجريبي للبند الأول.', 'نص تجريبي للبند الأول. انظر [[tool:I-T-baseline]].'));
    expect(msgs(validateTool(t, CTX))).toMatch(/أداة غير منشورة: I-T-baseline/);
    expect(msgs(validateTool(t, { ...CTX, published: ['I-T-baseline'] }))).toBe('');
  });
  it('الإحالة النصية إلى باب تنبيه', () => {
    const r = validateTool(variant((s) => s.replace('معيار تجريبي.', 'معيار تجريبي. راجع الباب الرابع.')), CTX);
    expect(r.warnings.map((w) => w.msg).join()).toMatch(/إحالة نصية/);
  });
  it('فصل غير معروف في الوثيقة يُرفض', () => {
    expect(msgs(validateTool(variant((s) => s.replace('[milestone-register]', '[no-such-chapter]')), CTX))).toMatch(/فصل غير معروف/);
  });
});

describe('أرقام المثال', () => {
  it('رقم بلا وسم يُرفض', () => {
    expect(msgs(validateTool(variant((s) => s.replace('{=40:illus}', '40')), CTX))).toMatch(/بلا وسم/);
  });
  it('الأرقام العربية الهندية بلا وسم تُرفض كذلك', () => {
    expect(msgs(validateTool(variant((s) => s.replace('{=40:illus}', '٤٠')), CTX))).toMatch(/بلا وسم/);
  });
  it('علامة الترقيم بعد الرقم ليست منه', () => {
    expect(msgs(validateTool(variant((s) => s.replace('{=40:illus}.', '2025.')), CTX))).toMatch(/بلا وسم[^\n]*: 2025$/m);
  });
  it('المنقول بفواصل آلاف متعددة يطابق', () => {
    const ctx = { ...CTX, example: { 'milestone-register': 'الميزانية 1,000,000 ريال، و9 أيام' } };
    expect(msgs(validateTool(variant((s) => s.replace('{=40:illus}', '{=1,000,000:copied}')), ctx))).toBe('');
  });
  it('الفاصلة العشرية العربية تُقرأ', () => {
    const r = validateTool(variant((s) => s.replace('{=40:illus}', '{=6٫5:illus}')), CTX);
    expect(msgs(r)).toBe('');
    expect(r.illus).toEqual(['6٫5']);
  });
  it('رسالة الوسم المعيب لا تنقل نص سطره', () => {
    const r = validateTool(variant((s) => s.replace('خطأ تجريبي.', '::: جملة سرية\nخطأ تجريبي.')), CTX);
    expect(msgs(r)).not.toMatch(/جملة سرية/);
  });
  it('المنقول يطابق المثال المحلول', () => {
    expect(msgs(validateTool(variant((s) => s.replace('{=9:copied}', '{=11:copied}')), CTX))).toMatch(/الرقم 11 موسوم منقولًا/);
  });
  it('المحسوب تُعاد حسبته', () => {
    expect(msgs(validateTool(variant((s) => s.replace('{=4.5:derived=9/2}', '{=5:derived=9/2}')), CTX))).toMatch(/= 4.5 لا 5/);
  });
  it('الحسبة الآمنة', () => {
    expect(evalExpr('(9-2.5)*2')).toBe(13);
    expect(evalExpr('٩÷٢')).toBe(4.5);
    expect(evalExpr('alert(1)')).toBeNull();
    expect(evalExpr('9-')).toBeNull();
  });
  it('فهرس المثال المحلول الحكومي يحمل قيم حقول كل فصل', () => {
    const gov = JSON.parse(readFileSync(new URL('../../supabase/content/initiative-guide/v1/sectors/gov.json', import.meta.url), 'utf8'));
    const ix = exampleIndex(gov);
    expect(Object.keys(ix)).toContain('initiative-charter');
    expect(ix['initiative-charter']).toMatch(/9/);
  });
});

describe('الطول وبوابة النشر', () => {
  it('ما يراه التأسيسي فوق 300 كلمة تنبيه لا رفض', () => {
    const long = Array.from({ length: 320 }, () => 'كلمة').join(' ');
    const r = validateTool(variant((s) => s.replace('نص تجريبي للبند الأول.', long)), CTX);
    expect(r.errors).toHaveLength(0);
    expect(r.warnings.map((w) => w.msg).join()).toMatch(/التأسيسي يرى/);
  });
  it('النشر يحتاج البنود الثلاثة باسم وتاريخ', () => {
    expect(releaseState({ release: { expert_review: 'أ | 2026-12-12', sources: 'ب | 2026-12-12' } })).toEqual({ published: false, missing: ['legal'] });
    expect(releaseState({ release: { expert_review: 'أ | 2026-12-12', sources: 'ب | 2026-12-12', legal: 'ج | 2026-12-12' } }).published).toBe(true);
    expect(releaseState({ release: { expert_review: 'أ', sources: 'ب', legal: 'ج' } }).published).toBe(false);
  });
  it('الهوية المكررة تُرفض في المجموعة', () => {
    const { ok, results } = validateAll([fx(), fx()], CTX);
    expect(ok).toBe(false);
    expect(msgs(results[0])).toMatch(/هوية مكررة/);
  });
});
