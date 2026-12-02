// رسائل التحميل بحسب السبب (المرحلة 5): الشبكة والذاكرة والخط والعام، والنسخة المرسومة مسمّاة، وiOS
import { describe, expect, it } from 'vitest';
import { DOWNLOAD_AR, downloadDoneAr, downloadErrorAr, downloadErrorKind, isIOS } from './download-errors.js';

describe('downloadErrorKind', () => {
  it('يسمّي السبب', () => {
    expect(downloadErrorKind(new Error('x'), { onLine: false })).toBe('network');
    expect(downloadErrorKind(new TypeError('Failed to fetch'), { onLine: true })).toBe('network');
    expect(downloadErrorKind(new TypeError('Load failed'), { onLine: true })).toBe('network');
    expect(downloadErrorKind(new RangeError('Array buffer allocation failed'), { onLine: true })).toBe('memory');
    expect(downloadErrorKind(new Error('Out of memory'), { onLine: true })).toBe('memory');
    expect(downloadErrorKind(new Error('font load failed: NotoKufiArabic'), { onLine: true })).toBe('font');
    expect(downloadErrorKind(new Error('غير معروف'), { onLine: true })).toBe('generic');
    expect(downloadErrorAr(new Error('x'), { onLine: false })).toBe(DOWNLOAD_AR.network);
  });
  it('النجاح: المرسومة بعد تعذّر المولّد مسمّاة، وiOS بخطوة الحفظ', () => {
    expect(downloadDoneAr('server', true)).toBe(DOWNLOAD_AR.done);
    expect(downloadDoneAr('browser', false)).toBe(DOWNLOAD_AR.done);
    expect(downloadDoneAr('browser', true)).toBe(DOWNLOAD_AR.image);
    expect(downloadDoneAr('server', true, true)).toBe(DOWNLOAD_AR.doneIos);
  });
  it('isIOS: iPhone وiPadOS بشاشة لمس، لا الحاسوب', () => {
    expect(isIOS({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)' })).toBe(true);
    expect(isIOS({ userAgent: 'Mozilla/5.0 (Macintosh)', platform: 'MacIntel', maxTouchPoints: 5 })).toBe(true);
    expect(isIOS({ userAgent: 'Mozilla/5.0 (Macintosh)', platform: 'MacIntel', maxTouchPoints: 0 })).toBe(false);
    expect(isIOS(null)).toBe(false);
  });
  it('لا شَرطة في نصوص الواجهة', () => {
    for (const t of Object.values(DOWNLOAD_AR)) expect(t).not.toMatch(/[–—]| - /);
  });
});
