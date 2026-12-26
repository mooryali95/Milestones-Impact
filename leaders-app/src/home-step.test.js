import { describe, it, expect } from 'vitest';
import { homeDocAr, homeLineAr, homePlaceAr, homeStagesAr, homeTitleAr } from './home-step.js';

const st = (key, status, title_ar = key, o = {}) => ({ key, status, title_ar, items: [], ...o });
const J = [st('a', 'done', 'الملف'), st('b', 'active', 'التدريب'), st('c', 'locked', 'الدعم'), st('t', 'active', 'التوجيه', { lane: 'track', track: { due_before: 'c' } })];
const item = (o = {}) => ({ act: { kind: 'item' }, next: { stage: J[1], item: { title_ar: 'سجل المخاطر', status: 'pending', ...o } } });

describe('الموضع: أين أنا', () => {
  it('رقم المرحلة من المعدودة وحدها، بلا المسار المستمر', () => expect(homePlaceAr(J, { now: [J[1]], tracksNow: [], current: J[1] })).toBe('المرحلة 2 من 3: التدريب'));
  it('ما يسير معًا يُسمى كله', () => {
    expect(homePlaceAr(J, { now: [J[1], J[2]], tracksNow: [], current: J[1] })).toBe('مرحلتاك الحاليتان تسيران معًا: التدريب والدعم');
    expect(homePlaceAr(J, { now: [J[0], J[1], J[2]], tracksNow: [], current: J[1] })).toBe('مراحلك الحالية تسير معًا: الملف، التدريب والدعم');
  });
  it('لا يبقى غير المسار: اسمه وما ينتظره', () => expect(homePlaceAr(J, { now: [], tracksNow: [J[3]], current: J[3] })).toBe('بقي لك المسار المستمر: «التوجيه»، وبنوده مطلوبة قبل «الدعم»'));
  it('بلا مرحلة جارية لا سطر', () => expect(homePlaceAr(J, { now: [], tracksNow: [], current: null })).toBe(''));
});

describe('العنوان وسطره', () => {
  const base = { firstName: 'سارة', opened: true };
  it('الخطوة، والمعاد للتعديل باسمه', () => {
    expect(homeTitleAr({ ...base, ...item() })).toBe('سارة، خطوتك الآن: سجل المخاطر');
    expect(homeTitleAr({ ...base, ...item({ status: 'returned' }) })).toBe('سارة، مطلوب تعديله: سجل المخاطر');
    expect(homeLineAr({ ...base, ...item({ status: 'returned', note: 'سمِّ المالك.' }) })).toBe('ملاحظة مستشارك: سمِّ المالك.');
  });
  it('قبل الاعتماد ينتظر، وقرار التقييم يغلب، والخطوة الباقية تُقال تحتهما', () => {
    expect(homeTitleAr({ ...base, opened: false, act: { kind: 'wait' } })).toBe('شكرًا سارة، نتيجتك قيد المراجعة');
    const fin = { title: 'سارة، مُدّدت مرحلتك', line: 'أكمل ما ينقص.' };
    expect(homeTitleAr({ ...base, fin, ...item() })).toBe('سارة، مُدّدت مرحلتك');
    expect(homeLineAr({ ...base, fin, ...item() })).toBe('أكمل ما ينقص. خطوتك الآن: سجل المخاطر.');
  });
  it('بند من المسار يُسمى مساره، وما يسير معًا يُسمى مرحلته، وغيرهما بلا سطر', () => {
    const track = { act: { kind: 'item' }, next: { stage: J[3], item: { title_ar: 'سجل المنافع', status: 'pending' } } };
    expect(homeLineAr({ ...base, ...track })).toBe('من مسارك المستمر: التوجيه');
    expect(homeLineAr({ ...base, ...item(), parallel: true })).toBe('من مرحلة «التدريب»');
    expect(homeLineAr({ ...base, ...item() })).toBe('');
  });
  it('لا خطوة: رحلته مفتوحة', () => expect(homeTitleAr({ ...base, act: null })).toBe('سارة، رحلتك مفتوحة'));
});

describe('قيم الأسطر', () => {
  it('المبادرة: الفصول، ثم درجتها أو حالها', () => {
    expect(homeDocAr(null)).toBe('');
    expect(homeDocAr({ chapters: { done: 3, total: 8 }, line: 'وثيقة مبادرتك: x' })).toBe('أنجزت 3 من 8 فصول أساسية');
    expect(homeDocAr({ score: 'درجتها 84 من 100' })).toBe('درجتها 84 من 100');
    expect(homeDocAr({ line: 'وثيقة مبادرتك: مقبولة' })).toBe('مقبولة');
  });
  it('المراحل بالمعدود العربي', () => {
    expect(homeStagesAr({ done: 1, total: 3 })).toBe('أنجزت 1 من 3 مراحل');
    expect(homeStagesAr({ done: 0, total: 0 })).toBe('');
  });
});
