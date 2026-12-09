// الملخص التنفيذي ومسودة البطاقة بلا عناوين متسربة، وكاشف صدى القالب (template_echo) في بوابة الجودة
import { describe, expect, it } from 'vitest';
import { charterFromDiscovery } from './guide.js';
import { execSummary, stripCardLabels, summaryFromCard } from '../../supabase/functions/leaders-api/business-case.js';
import { cleanDoc, isTemplateEcho, reasonOf, REASONS, validValue } from '../../supabase/functions/leaders-api/doc-quality.js';
import { qualityBlockers } from '../../supabase/functions/leaders-api/submit-quality.js';

const LABEL = /(^|[.؟!،]\s*)(المشكلة|المستفيدون|الهدف|الخطوة الأولى|حجمها|المؤشر|القرار المطلوب)\s*:/;

describe('summaryFromCard نثر بلا بادئات', () => {
  const card = { title: 'تجديد في يوم', host: 'البلدية', problem: 'تجديد الترخيص يأخذ أسبوعين', beneficiaries: '1,200 مراجع شهريًا', objective: 'رفع الرضا إلى 85%', first_step: 'اجتماع مع مالك البيانات' };
  it('فقرة متصلة تحمل كل القيم', () => {
    const s = summaryFromCard(card);
    expect(s).not.toMatch(LABEL);
    expect(s).toBe('تجديد الترخيص يأخذ أسبوعين، وهذا ما تعالجه مبادرة «تجديد في يوم» في البلدية. وتستهدف 1,200 مراجع شهريًا، وتسعى إلى رفع الرضا إلى 85%. وأول خطوة فيها اجتماع مع مالك البيانات.');
  });
  it('تُنزع بادئات الاكتشاف القديمة من داخل القيم', () => {
    const s = summaryFromCard({ ...card, problem: 'الانتظار طويل. المستفيدون أو المتأثرون: 300 أسرة. حجمها: 9 أيام. المؤشر: من 34 إلى 14. القرار المطلوب: التمويل.', beneficiaries: 'المستفيدون: الطلاب' });
    expect(s).not.toMatch(LABEL);
    expect(s).toContain('300 أسرة');
    expect(stripCardLabels('الهدف: رفع الرضا')).toBe('رفع الرضا');
  });
  it('بلا مشكلة: الهدف جملة لها فاعل؛ وبلا مشكلة ولا هدف: null', () => {
    expect(summaryFromCard({ objective: 'رفع الرضا', beneficiaries: 'الطلاب' })).toBe('تستهدف المبادرة الطلاب، وتسعى إلى رفع الرضا.');
    expect(summaryFromCard({ title: 'س' })).toBe(null);
  });
});

describe('execSummary', () => {
  const doc = (summary) => ({ summary, meta: {}, sections: [{ key: 'initiative-charter', fields: [
    { key: 'title', value: 'تجديد في يوم' }, { key: 'problem', value: 'تجديد الترخيص يأخذ أسبوعين. حجمها: 9 أيام' },
    { key: 'beneficiaries', value: 'المراجعون' }, { key: 'objective', value: 'رفع الرضا' }] }] });
  it('البديل من البطاقة بلا عناوين', () => {
    const s = execSummary(doc('')).summary;
    expect(s).toBeTruthy();
    expect(s).not.toMatch(LABEL);
  });
  it('ما حفظه المشارك لا يُمس ولو كان فيه عنوان', () => expect(execSummary(doc('المشكلة: نص المشارك كما هو')).summary).toBe('المشكلة: نص المشارك كما هو'));
});

describe('charterFromDiscovery', () => {
  const answers = { who: '300 أسرة', size: '9 أيام', goal: 'هدف', first: 'خطوة', metric: 'من 34 إلى 14', decision: 'التمويل' };
  for (const lv of ['beginner', 'intermediate', 'advanced']) {
    it(`المشكلة بلا عناوين (${lv})`, () => expect(charterFromDiscovery(lv, { idea: 'الانتظار طويل', answers }).problem).not.toMatch(LABEL));
  }
  it('لا يكتب فوق حقل المستفيدين المحفوظ', () => {
    expect(charterFromDiscovery('beginner', { idea: 'x', answers }, { beneficiaries: 'ما كتبه المشارك' }).beneficiaries).toBe('ما كتبه المشارك');
  });
});

describe('template_echo', () => {
  const real1 = 'اتركه فارغاً إذا كانت المبادرة مستقلة/ريادية';
  const real2 = 'استبانة رضا (ملاحظة: ضع اسم الجهة أو الاستبانة الفعلية التي لديك)';
  it('يكشف عبارات الحالة الحقيقية وأخواتها', () => {
    for (const t of [real1, real2, 'اكتب هنا وصف المبادرة كاملًا', 'الجهة المنفذة (أو اتركه إن لم توجد)', 'نوع المبادرة (مستقلة/ريادية)', 'الهدف:', 'الهدف: رفع الرضا\nالمؤشر:']) {
      expect(isTemplateEcho(t), t).toBe(true);
    }
    expect(reasonOf('textarea', real1)).toBe('template_echo');
    expect(REASONS.template_echo).toMatch(/[ء-ي]/);
  });
  it('لا يكشف المضمون العادي فيه نقطتان أو شرطة مائلة', () => {
    for (const t of ['الهدف: رفع الرضا إلى 80%', 'الهدف:\nرفع الرضا إلى 80% خلال عام', 'نسبة 5:1 بين المتطوعين والمستفيدين', 'العام 2025/2026 الدراسي', 'الشركاء (وزارة التعليم/الجامعة) مهمون']) {
      expect(isTemplateEcho(t), t).toBe(false);
    }
  });
  it('يُعلَّم «يحتاج مراجعة» ولا يُسقط القيمة ولا يمنع التسليم', () => {
    const d = { meta: {}, sections: [{ key: 'initiative-charter', title: 'البطاقة', fields: [{ key: 'problem', label: 'المشكلة', type: 'textarea', value: real2 }] }] };
    const strict = cleanDoc(d, { strict: true });
    expect(strict.doc.sections[0].fields[0].value).toBe(real2);
    expect(strict.gaps.map((g) => g.reason)).toEqual(['template_echo']);
    const keep = cleanDoc(d, { keep: true }).doc.sections[0].fields[0];
    expect(keep.issue).toBe('template_echo');
    expect(keep.clean).toBe(real2);
    expect(validValue('textarea', real2)).toBe(true);
    expect(qualityBlockers([{ key: 'problem', label: 'المشكلة', type: 'textarea' }], { problem: real2 })).toEqual([]);
  });
  it('خلية جدول فيها صدى قالب تبقى في الوثيقة المؤسسية', () => {
    const c = cleanDoc({ meta: {}, sections: [{ key: 's', title: 'س', fields: [{ key: 't', type: 'table', columns: ['البند', 'المصدر'], value: [['استبانة', real2]] }] }] }, { strict: true });
    expect(c.doc.sections[0].fields[0].value).toEqual([['استبانة', real2]]);
  });
});

describe('ترتيب الأسباب', () => {
  it('نص قصير هو عنوان وحده يبقى too_short (صلبًا) لا template_echo', () => {
    expect(reasonOf('textarea', 'الهدف:')).toBe('too_short');
  });
});

describe('charterFromDiscovery: بطاقة بلا حقل beneficiaries', () => {
  it('يبقى المستفيدون في المشكلة جملة بلا عنوان، ولا يُكتب حقل غير موجود', async () => {
    const { charterFromDiscovery } = await import('./guide.js');
    const out = charterFromDiscovery('beginner', { idea: 'فكرة', answers: { who: 'ألف موظف', size: 'سجل الطلبات' } }, {}, [{ key: 'title' }, { key: 'problem' }]);
    expect(out.problem).toBe('فكرة. ويتأثر بها ألف موظف. ويُعرف حجمها من سجل الطلبات.');
    expect(out.beneficiaries).toBeUndefined();
    expect(out.problem).not.toMatch(/المستفيدون|حجمها:/);
  });
  it('ومع حقل beneficiaries يذهب إليه', async () => {
    const { charterFromDiscovery } = await import('./guide.js');
    const out = charterFromDiscovery('beginner', { idea: 'فكرة', answers: { who: 'ألف موظف' } }, {}, [{ key: 'problem' }, { key: 'beneficiaries' }]);
    expect([out.problem, out.beneficiaries]).toEqual(['فكرة.', 'ألف موظف']);
  });
});
