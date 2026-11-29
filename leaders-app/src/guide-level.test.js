// تكييف عرض الإرشاد بالمستوى ومفتاح «الإرشاد» (تصور الإرشاد، الخيار ب، المرحلتان 1 و2)
import { afterEach, describe, expect, it, vi } from 'vitest';
import { guidanceView, guideFor, readGuidancePref, resetWhyMemory, takeWhyOnce, writeGuidancePref } from './guide.js';

describe('صورة العرض بالمستوى', () => {
  it('المتقدم: المرجع المنهجي مطوي، ومساعد الحقل أيقونة', () => {
    expect(guidanceView('advanced')).toMatchObject({ tier: 'advanced', methodFold: true, whenOpen: false, askIcon: true, byDimension: false });
  });
  it('المتوسط: «متى تستخدمه» ظاهر والخطوات مطوية', () => {
    expect(guidanceView('intermediate')).toMatchObject({ tier: 'intermediate', methodFold: false, whenOpen: true, stepsOpen: false, askIcon: false });
  });
  it('التأسيسي: كل شيء ظاهر، وسطر إرشاد واحد بمعنى التأسيسي', () => {
    expect(guidanceView('beginner')).toMatchObject({ tier: 'beginner', methodFold: false, whenOpen: true, stepsOpen: true, askIcon: false });
    expect(guideFor('cost-plan', 'items', 'beginner').mode).toBe('open');
  });
  it('مستوى مجهول يُعامل متوسطًا', () => expect(guidanceView(null).tier).toBe('intermediate'));
  it('المتقدم يجد المثال عند الطلب', () => expect(guideFor('cost-plan', 'items', 'advanced', 'صحي').example).not.toBeNull());
  it('التأسيسي بسبب البُعد وحده يُفسَّر له، ومن هو تأسيسي في كل الأبعاد لا', () => {
    expect(guidanceView('beginner', 'auto', 'advanced').byDimension).toBe(true);
    expect(guidanceView('beginner', 'auto', 'beginner').byDimension).toBe(false);
    expect(guidanceView('beginner', 'full', 'advanced').byDimension).toBe(false);
  });
});

describe('مفتاح «الإرشاد»', () => {
  afterEach(() => { localStorage.clear(); vi.restoreAllMocks(); });
  it('مختصر يفرض صورة المتقدم، وكامل صورة التأسيسي، وتلقائي يتبع المستوى', () => {
    expect(guidanceView('beginner', 'brief').tier).toBe('advanced');
    expect(guidanceView('advanced', 'full').tier).toBe('beginner');
    expect(guidanceView('advanced', 'auto').tier).toBe('advanced');
  });
  it('يُحفظ على الجهاز، والقيمة الغريبة تعود تلقائيًا', () => {
    expect(readGuidancePref()).toBe('auto');
    writeGuidancePref('brief');
    expect(readGuidancePref()).toBe('brief');
    localStorage.setItem('mi_leaders_guidance', 'xx');
    expect(readGuidancePref()).toBe('auto');
  });
  it('التخزين المحجوب لا يكسر شيئًا', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    expect(readGuidancePref()).toBe('auto');
    expect(() => writeGuidancePref('full')).not.toThrow();
  });
  it('سطر التفسير مرة واحدة حتى مع التخزين المحجوب', () => {
    resetWhyMemory();
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    expect(takeWhyOnce()).toBe(true);
    expect(takeWhyOnce()).toBe(false);
    vi.restoreAllMocks();
  });
  it('سطر التفسير مرة واحدة', () => {
    resetWhyMemory(); localStorage.clear();
    expect(takeWhyOnce()).toBe(true);
    expect(takeWhyOnce()).toBe(false);
  });
});
