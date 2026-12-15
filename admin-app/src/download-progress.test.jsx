// قائمة «تنزيل ▾» ومؤشر التقدم الواحد (2026-12-15): موضع القائمة داخل الشاشة، والنسبة حقيقية لا ترجع، وغير المحدد بلا رقم،
// ورسالة الانتهاء والتعذر، والبديل المصور ظاهر دائمًا
import { describe, expect, it, vi } from 'vitest';
import React from 'react';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { createProgress, fallbackNote, IDLE, progressReducer } from '../../src/lib/brand/export-progress.js';
import { EXPORT_PROGRESS_AR as T } from '../../supabase/functions/leaders-api/labels.js';
import { menuShift } from './menu-place.js';
import ExportProgress from './ExportProgress.jsx';

describe('menuShift: القائمة داخل الشاشة', () => {
  it('داخلها: بلا إزاحة', () => expect(menuShift({ left: 40, right: 380, width: 340 }, 1280)).toBe(0));
  it('تجاوزت يسارًا على 390: تُزاح يمينًا إلى الهامش', () => expect(menuShift({ left: -60, right: 280, width: 340 }, 390)).toBe(68));
  it('تجاوزت يمينًا: تُزاح يسارًا', () => expect(menuShift({ left: 100, right: 420, width: 320 }, 390)).toBe(-38));
  it('أعرض من الشاشة: تبدأ من الهامش', () => expect(menuShift({ left: -20, right: 400, width: 420 }, 390)).toBe(28));
});

describe('مخزن التقدم', () => {
  it('النسبة حقيقية لا ترجع، وغير المحدد بلا رقم، والانتهاء 100', () => {
    let s = progressReducer(IDLE, { type: 'start', label: 'الوثيقة النهائية' });
    expect(s).toMatchObject({ phase: 'run', pct: null, text: T.prepare });
    s = progressReducer(s, { type: 'progress', text: 'صفحة 3 من 10…', pct: 30 });
    expect(s.pct).toBe(30);
    s = progressReducer(s, { type: 'progress', text: 'صفحة 2 من 10…', pct: 20 });
    expect(s.pct).toBe(30);
    s = progressReducer(s, { type: 'progress', text: T.server, pct: null, mode: 'indeterminate' });
    expect(s.pct).toBe(null);
    s = progressReducer(s, { type: 'done' });
    expect(s).toMatchObject({ phase: 'done', pct: 100, text: T.done });
    expect(progressReducer(s, { type: 'progress', pct: 5 })).toBe(s);
  });
  it('onProgress متوافق مع النص وحده (المسارات القديمة)، والمشتركون يُبلَّغون، والتعذر برسالته', () => {
    const p = createProgress();
    const f = vi.fn();
    p.subscribe(f);
    p.start('x');
    p.onProgress('يُولَّد الملف…');
    expect(p.get()).toMatchObject({ text: 'يُولَّد الملف…', pct: null });
    p.onProgress('صفحة 1 من 2…', { pct: 50, mode: 'determinate' });
    expect(p.get().pct).toBe(50);
    p.fail('تعذّر');
    expect(p.get()).toMatchObject({ phase: 'failed', note: 'تعذّر', text: T.failed });
    expect(f).toHaveBeenCalledTimes(4);
    p.clear();
    expect(p.get()).toBe(IDLE);
  });
  it('البديل المصور ظاهر دائمًا بسببه، والخادم بلا سطر', () => {
    expect(fallbackNote('server', null)).toBe('');
    expect(fallbackNote('browser', 'render')).toBe(T.fallback);
    expect(fallbackNote('browser', 'network')).toBe(T.fallback);
    expect(fallbackNote('browser', 'unconfigured')).toBe(T.fallbackOff);
  });
  it('reset يبدأ نسبة مرحلة جديدة من الصفر (بناء المتصفح بعد تعذّر الاستلام)', () => {
    const p = createProgress();
    p.start('x');
    p.onProgress(T.receive, { pct: 60, mode: 'determinate' });
    p.onProgress(T.browser, { pct: 0, mode: 'determinate', reset: true });
    expect(p.get().pct).toBe(0);
    p.onProgress('صفحة', { pct: 10 });
    expect(p.get().pct).toBe(10);
  });
  it('تنزيل ثانٍ يأخذ المؤشر، وأحداث الأول بعده تُهمل (مقبض بالرمز)', () => {
    const p = createProgress();
    const a = p.start('أ');
    const b = p.start('ب');
    a.onProgress('من أ', { pct: 90 });
    a.done();
    expect(p.get()).toMatchObject({ phase: 'run', label: 'ب', pct: null });
    b.onProgress('من ب', { pct: 30 });
    b.fail('x');
    expect(p.get()).toMatchObject({ phase: 'failed', label: 'ب', pct: 30 });
  });
});

describe('ExportProgress: مؤشر واحد بدور status', () => {
  it('يعرض النسبة والشريط، وغير المحدد بلا رقم، ورسالة الانتهاء مع سطر البديل', () => {
    const p = createProgress();
    expect(renderToStaticMarkup(<ExportProgress store={p} />)).toContain('role="status"');
    p.start('الوثيقة النهائية');
    p.onProgress('صفحة 4 من 8…', { pct: 50 });
    let html = renderToStaticMarkup(<ExportProgress store={p} />);
    expect(html).toContain('50٪');
    expect(html).toContain('<progress');
    p.onProgress(T.server, { pct: null, mode: 'indeterminate' });
    html = renderToStaticMarkup(<ExportProgress store={p} />);
    expect(html).toContain('xp-indet');
    expect(html).not.toContain('٪');
    p.done(undefined, fallbackNote('browser', 'render'));
    html = renderToStaticMarkup(<ExportProgress store={p} />);
    expect(html).toContain(T.done);
    expect(html).toContain('100٪');
    expect(html).toContain(T.fallback);
  });
});

describe('ربط المسارات بالمؤشر الواحد وموضع القائمة', () => {
  const cap = readFileSync('admin-app/src/screens/Capstones.jsx', 'utf8');
  const css = readFileSync('admin-app/src/leaders-admin.css', 'utf8');
  it('.cps-dl حاوية نسبية والقائمة تحت الزر، وخيارات الوثيقة النهائية داخل القائمة لا لوح فوق لوح', () => {
    expect(css).toMatch(/\.cps-dl \{ position: relative; display: inline-block; \}/);
    expect(css).toMatch(/\.cps-dl > \.cps-dl-panel \{ position: absolute; top: calc\(100% \+ 6px\);/);
    expect(css).toMatch(/\.cps-export-panel\.cps-export-panel-inline \{ position: static;/);
    expect(cap).toContain('inline onStart={closeMenu}');
  });
  it('كل مسار تنزيل في الصفحة يبلّغ المؤشر: الوثيقة النهائية وقائمة الصف وفتح الوثيقة', () => {
    expect(cap).toMatch(/onProgress: \(t, i\) => \{ setBusy\(t\); prog\.onProgress\(t, i\); \}, win, onFallback/);
    expect(cap).toMatch(/downloadBest\(out\.meta, out\.body, \{ server: r\.pdf, win, onProgress: prog\.onProgress, onFallback/);
    expect(cap).toContain('openTracked(DL_LABEL_AR.working');
    expect((cap.match(/<ExportProgress \/>/g) || []).length).toBe(2);
    // سطر البديل من سببه (onFallback) لا من وجود r.pdf
    expect((cap.match(/prog\.done\(undefined, fallbackNote\(how, why\)\)/g) || []).length).toBe(2);
    expect(cap).not.toContain('fallbackNote(how, !!r.pdf)');
  });
});
