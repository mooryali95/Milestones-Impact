// الهبوط على القسم المحال إليه في الكتاب (تصور تنضيج الكتاب v3، المرحلة 1ب): موضع العنوان من مفتاح القسم في سجل الهويات
import { describe, expect, it } from 'vitest';
import { sectionTop } from './screens/Handbook.jsx';

const heads = [{ text: 'إعادة تعريف المعلم', top: 120 }, { text: 'أساسيات الضبط حول المعلم', top: 900 }, { text: 'تركيزك في هذا الإطار', top: 400 }, { text: 'القيمة المكتسبة (EVM)', top: 1300 }];

describe('موضع القسم في صفحة الباب', () => {
  it('بالعنوان نفسه', () => {
    expect(sectionTop(heads, 'أساسيات الضبط حول المعلم')).toBe(900);
    expect(sectionTop(heads, 'القيمة المكتسبة (EVM)')).toBe(1300);
  });
  it('المفتاح بوسم المستوى أو رقم التكرار يطابق أصله', () => {
    expect(sectionTop(heads, 'تركيزك في هذا الإطار · للتأسيسي فقط')).toBe(400);
    expect(sectionTop(heads, 'إعادة تعريف المعلم (2)')).toBe(120);
  });
  it('قسم غائب أو مفتاح فارغ: لا موضع، فيبقى الهبوط على رأس الباب', () => {
    expect(sectionTop(heads, 'سلّم الأدلة')).toBeNull();
    expect(sectionTop(heads, '')).toBeNull();
    expect(sectionTop([], 'أي شيء')).toBeNull();
  });
});
