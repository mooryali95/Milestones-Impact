// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { claimPersonQueue, markPersonCursor, navKey, openFromList, personQueueFor, position, readPersonQueue, readQueue, safeBack, saveQueue, TAB_KEY, takeSpot } from './review-queue.js';

beforeEach(() => { sessionStorage.clear(); location.hash = ''; });

describe('openFromList: الطابور الموحد لملف المشارك', () => {
  it('يحفظ الترتيب والوصف ورابط القائمة ومن فُتح', () => {
    location.hash = '#/leaders/progress?cohort=c1';
    openFromList('b', { ids: ['a', 'b', 'b', 'c'], label: 'جدول التقدم' });
    expect(readPersonQueue()).toEqual({ ids: ['a', 'b', 'c'], label: 'جدول التقدم', back: '#/leaders/progress?cohort=c1', opened: 'b' });
    expect(position(readPersonQueue(), 'b')).toMatchObject({ index: 2, total: 3, prev: 'a', next: 'c' });
  });
  it('يحد الطابور بـ500 ولا يمس طابور المبادرات', () => {
    saveQueue(['x', 'y'], 'مقدمة', { scope: 'capstones', ctx: 'v' });
    openFromList('p0', { ids: Array.from({ length: 700 }, (_, i) => `p${i}`), label: 'L' });
    expect(readPersonQueue().ids).toHaveLength(500);
    expect(readQueue('capstones')).toEqual({ ids: ['x', 'y'], label: 'مقدمة', ctx: 'v' });
  });
  it('يحفظ التبويب المطلوب', () => {
    openFromList('a', { ids: ['a', 'b'], label: 'L', tab: 'journey' });
    expect(sessionStorage.getItem('mi_admin_pf_tab')).toBe('journey');
  });
  it('لا يقبل رجوعًا خارج اللوحة', () => {
    expect(safeBack('#/leaders/x')).toBe(true);
    expect(safeBack('https://evil')).toBe(false);
    openFromList('a', { ids: ['a', 'b'], back: 'javascript:alert(1)' });
    expect(readPersonQueue().back).toBeUndefined();
  });
  it('يقرأ الطابور القديم بلا scope إن لم يوجد الموحد', () => {
    saveQueue(['a', 'b'], 'قديم');
    expect(readPersonQueue()).toEqual({ ids: ['a', 'b'], label: 'قديم' });
  });
  it('الفتح من خارج قائمة ينسى الطابور السابق، والفتح من القائمة يبقيه', () => {
    openFromList('a', { ids: ['a', 'b'], label: 'L' });
    claimPersonQueue('a');
    expect(readPersonQueue().ids).toEqual(['a', 'b']);
    claimPersonQueue('b');
    expect(position(readPersonQueue(), 'b')).toBeNull();
    saveQueue(['b', 'c'], 'قديم'); // لا يعود القديم بعد النسيان
    expect(position(readPersonQueue(), 'b')).toBeNull();
  });
  it('التبويب مفتاح واحد، ويُنسى إن فُتح الملف من قائمة لا تطلب تبويبًا', () => {
    expect(TAB_KEY).toBe('mi_admin_pf_tab');
    openFromList('a', { ids: ['a', 'b'], tab: 'journey' });
    openFromList('b', { ids: ['a', 'b'] });
    expect(sessionStorage.getItem(TAB_KEY)).toBeNull();
  });
  it('نافذة حول الملف إن تجاوزت القائمة 500 (طابور المبادرات حتى 5000)', () => {
    const ids = Array.from({ length: 3000 }, (_, i) => `c${i}`);
    openFromList('c2000', { ids, label: 'المبادرات' });
    const q = readPersonQueue();
    expect(q.ids).toHaveLength(500);
    expect(position(q, 'c2000')).toMatchObject({ prev: 'c1999', next: 'c2001' });
    openFromList('c2999', { ids });
    expect(position(readPersonQueue(), 'c2999')).toMatchObject({ next: null, total: 500 });
  });
  it('الطابور صالح لما فُتح منه أو وُصل إليه بالتنقل فقط', () => {
    location.hash = '#/leaders/progress';
    openFromList('a', { ids: ['a', 'b', 'c'], label: 'L' });
    expect(personQueueFor('a')?.back).toBe('#/leaders/progress');
    expect(personQueueFor('b')).toBeNull(); // وصول من بحث أو رابط: لا طابور ولا رجوع
    markPersonCursor('b');
    expect(personQueueFor('b')?.label).toBe('L');
    expect(personQueueFor('a')).toBeNull();
    markPersonCursor('zz'); // خارج الطابور: لا يغيّره
    expect(personQueueFor('b')).not.toBeNull();
  });
  it('يحفظ موضع القائمة بنطاق رابطها', () => {
    location.hash = '#/leaders/tracks/M1';
    openFromList('a', { ids: ['a', 'b'] });
    expect(takeSpot('#/leaders/tracks/M1')).toEqual({ y: 0, id: 'a' });
  });
  it('J داخل حقل نص لا ينقل', () => {
    const ta = document.createElement('textarea');
    expect(navKey({ code: 'KeyJ', key: 'j', target: ta })).toBeNull();
    expect(navKey({ code: 'KeyJ', key: 'j', target: document.body })).toBe('next');
  });
});
