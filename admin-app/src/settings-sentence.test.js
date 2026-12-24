import { describe, expect, it } from 'vitest';
import { sentence, shortTitle } from './screens/AppSettings.jsx';

describe('الإعدادات: القيمة ووحدتها في جملة واحدة', () => {
  it('الوحدة من عنوان الحقل، وتمييزها بعددها', () => {
    const h = (n) => sentence('مهلة رد الخبير بالساعات', n);
    expect(h(48)).toEqual({ text: 'مهلة رد الخبير', unit: 'ساعة' });
    expect(h(5).unit).toBe('ساعات');
    expect(h(103).unit).toBe('ساعات');
    expect(h(100).unit).toBe('ساعة');
    expect(sentence('نافذة التقدير بالأيام', 14).unit).toBe('يومًا');
    expect(sentence('حد التقدير بالثواني', 1.5).unit).toBe('ثانية');
    expect(sentence('أعلى نسبة مقبولة (٪)', 40)).toEqual({ text: 'أعلى نسبة مقبولة', unit: '٪' });
  });
  it('عنوان بلا وحدة يبقى كما هو', () => {
    expect(sentence('أيام التذكير', '5، 10')).toEqual({ text: 'أيام التذكير', unit: '' });
  });
  it('اسم المجموعة في الفهرس بلا شرحه', () => {
    expect(shortTitle('الرؤية: ما يراه المستشار')).toBe('الرؤية');
    expect(shortTitle('التوجيه والإرشاد (المساعد الذكي)')).toBe('التوجيه والإرشاد');
  });
});
