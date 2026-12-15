// قارئ الفصول (المرحلة 4): ترتيب القراءة والعدّاد و«التالي غير المقروء» ووسم كاتب الملاحظة ومفاتيح التنقل
import { describe, expect, it } from 'vitest';
import { CHIPS_LEGEND_AR, isSubmitted, neighbours, nextUnread, noteWho, readCount, readCountAr, readerEscape, readerKey } from './chapter-reader.js';
import { CHAPTER_READ_AR } from '../../supabase/functions/leaders-api/labels.js';

const T0 = '2026-12-01T10:00:00Z', T1 = '2026-12-02T10:00:00Z';
const ch = (key, o = {}) => ({ key, title: key, ...o });
const order = [
  ch('a', { status: 'submitted', updated_at: T1, reviewed_at: T0 }), // تغيّر بعد القراءة
  ch('b', { status: 'reviewed', updated_at: T0, reviewed_at: T1 }), // مقروء
  ch('c', { status: 'draft', updated_at: T1 }), // مسودة: خارج العدّاد
  ch('d', { status: 'submitted', updated_at: T1 }), // لم يُقرأ قط
];

describe('قارئ الفصول', () => {
  it('العدّاد: المقام المسلّمة غير المسودة، والبسط ما لم يتغير بعد القراءة', () => {
    expect(order.filter(isSubmitted).map((x) => x.key)).toEqual(['a', 'b', 'd']);
    expect(readCount(order)).toEqual({ n: 1, m: 3 });
    expect(readCountAr(order)).toBe(CHAPTER_READ_AR.counter(1, 3));
    expect(readCount([])).toEqual({ n: 0, m: 0 });
  });
  it('التالي غير المقروء يلتف، ولا يعود إلى الحالي، وnull حين لا غيره', () => {
    expect(nextUnread(order, 'a')).toBe('d');
    expect(nextUnread(order, 'd')).toBe('a');
    expect(nextUnread(order, 'b')).toBe('d');
    expect(nextUnread([order[0], order[1]], 'a')).toBe(null);
    expect(nextUnread(order, null)).toBe('a');
  });
  it('السابق والتالي بترتيب القراءة', () => {
    expect(neighbours(order, 'a')).toEqual({ prev: null, next: 'b', index: 0 });
    expect(neighbours(order, 'd')).toEqual({ prev: 'c', next: null, index: 3 });
  });
  it('كاتب الملاحظة: ملاحظتك، الخبير باسمه، الإدارة بصفتها', () => {
    expect(noteWho({ mine: true, kind: 'expert', name: 'منى' })).toBe(CHAPTER_READ_AR.yours);
    expect(noteWho({ kind: 'expert', name: 'د. منى' })).toBe('ملاحظة الخبير د. منى');
    expect(noteWho({ kind: 'admin', name: null })).toBe(CHAPTER_READ_AR.admin);
    // كاتب مجهول: وسم محايد لا «ملاحظة الخبير»
    expect(noteWho(null)).toBe(CHAPTER_READ_AR.team);
    expect(noteWho({ kind: 'unknown' })).toBe(CHAPTER_READ_AR.team);
    expect(noteWho({ kind: 'team' })).toBe(CHAPTER_READ_AR.team);
  });
  it('المفاتيح: ← وJ للتالي، → وK للسابق، ولا شيء في حقل كتابة أو بمفتاح تعديل', () => {
    const doc = { querySelector: () => null };
    const ev = (o) => ({ target: { tagName: 'DIV' }, ...o });
    expect(readerKey(ev({ key: 'ArrowLeft' }), doc)).toBe('next');
    expect(readerKey(ev({ code: 'KeyJ', key: 'ت' }), doc)).toBe('next');
    expect(readerKey(ev({ key: 'ArrowRight' }), doc)).toBe('prev');
    expect(readerKey(ev({ code: 'KeyK' }), doc)).toBe('prev');
    expect(readerKey(ev({ key: 'ArrowLeft', target: { tagName: 'TEXTAREA' } }), doc)).toBe(null);
    expect(readerKey(ev({ key: 'ArrowLeft', ctrlKey: true }), doc)).toBe(null);
  });
  it('دليل الشارات من مصادرها', () => {
    const chips = CHIPS_LEGEND_AR.map((x) => x[0]);
    expect(chips).toEqual(expect.arrayContaining(['جديد', 'منتهٍ', 'اختياري', 'مطلوب لمستواه', 'اختياري لمستواه']));
  });
});

describe('readerEscape', () => {
  const doc = { querySelector: () => null };
  it('يغلق بـEscape خارج حقول الكتابة وحدها', () => {
    expect(readerEscape({ key: 'Escape', target: { tagName: 'DIV' } }, doc)).toBe(true);
    expect(readerEscape({ key: 'Escape', target: { tagName: 'TEXTAREA' } }, doc)).toBe(false);
    expect(readerEscape({ key: 'Escape', target: { tagName: 'INPUT' } }, doc)).toBe(false);
    expect(readerEscape({ key: 'Escape', target: { tagName: 'DIV', isContentEditable: true } }, doc)).toBe(false);
    expect(readerEscape({ key: 'Escape', ctrlKey: true, target: { tagName: 'DIV' } }, doc)).toBe(false);
    expect(readerEscape({ key: 'Escape', target: { tagName: 'DIV' } }, { querySelector: () => ({}) })).toBe(false);
    expect(readerEscape({ key: 'j', target: { tagName: 'DIV' } }, doc)).toBe(false);
  });
});
