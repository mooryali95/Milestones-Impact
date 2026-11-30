import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseXpRoute, mergeXpSearch, xpPath } from './xp-route.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('روابط بوابة الخبير العميقة (H16/M5)', () => {
  it('/x اللوحة، و/x/p/<معرف> ملف المشارك، والمجهول يقع على اللوحة', () => {
    expect(parseXpRoute('/x', '')).toEqual({ file: null, read: null, col: null, q: '', needs: false });
    expect(parseXpRoute('/x/p/3f2a-11', '').file).toBe('3f2a-11');
    expect(parseXpRoute('/x/p/3f2a-11/', '').file).toBe('3f2a-11');
    expect(parseXpRoute('/x/zzz', '').file).toBeNull();
    expect(parseXpRoute('/x/p/%E0%A4', '').file).toBeNull();
    expect(parseXpRoute('/x/p/a%2Fb', '').file).toBeNull();
  });
  it('القراءة حسب النموذج والعمود والبحث والتصفية من العنوان، والقيم الغريبة تُهمل', () => {
    const r = parseXpRoute('/x', '?read=model&col=late&q=%D8%B3%D8%A7%D8%B1%D8%A9&needs=1&tab=messages');
    expect(r).toEqual({ file: null, read: 'model', col: 'late', q: 'سارة', needs: true });
    expect(parseXpRoute('/x', '?read=x&col=bogus&needs=yes')).toMatchObject({ read: null, col: null, needs: false });
  });
  it('دمج المعاملات يبقي ما لا تعرفه البوابة ويحذف الفارغ', () => {
    expect(mergeXpSearch('?tab=messages&prefs=x', { q: 'أ', needs: true })).toBe(`?tab=messages&prefs=x&q=${encodeURIComponent('أ')}&needs=1`);
    expect(mergeXpSearch('?q=a&needs=1', { q: null, needs: false })).toBe('');
    expect(xpPath('ab-1')).toBe('/x/p/ab-1');
    expect(xpPath(null)).toBe('/x');
  });
  it('التطبيق يوجّه /x وما تحته إلى البوابة، ورأس عدم التخزين يشمل المسارات العميقة', () => {
    const app = read('./App.jsx');
    expect(app).toContain("location.pathname === '/x' || location.pathname.startsWith('/x/')");
    expect(read('../public/_headers')).toContain('\n/x/*\n  Cache-Control: no-cache\n  ! Access-Control-Allow-Origin\n');
  });
  it('فتح الملف مدخل تاريخ بموضع التمرير، والرجوع بزر المتصفح يعيد اللوحة وموضعها وتصفيتها', () => {
    const s = read('./screens/ExpertPortal.jsx');
    expect(s).toContain("history.pushState({ xpFile: id, xpFromList: true }, '', xpPath(id) + location.search)");
    expect(s).toContain('xpScroll: window.scrollY');
    expect(s).toContain("window.addEventListener('popstate', on)");
    expect(s).toContain('history.state?.xpScroll');
    expect(s).toContain('if (history.state?.xpFromList) { history.back(); return; }');
    expect(s).toContain('useState(() => parseXpRoute(location.pathname, location.search).file)');
    expect(s).toContain("replaceXpQuery({ read: k === 'model' ? 'model' : null })");
    expect(s).toContain('replaceXpQuery({ col: key })');
    expect(s).toContain('replaceXpQuery({ needs: v })');
    // العودة تعيد تحميل اللوحة كما كانت
    expect(s).toMatch(/if \(prevView\.current && !view\) load\(true\)/);
  });
});
