import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseXpRoute, mergeXpSearch, xpCardPath, xpDecidePath, xpPath } from './xp-route.js';
import { cardPath, decisionPath } from '../../supabase/functions/leaders-api/decision-form.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('روابط بوابة الخبير العميقة (H16/M5)', () => {
  it('/x اللوحة، و/x/p/<معرف> ملف المشارك، والمجهول يقع على اللوحة', () => {
    expect(parseXpRoute('/x', '')).toEqual({ file: null, decide: null, card: null, read: null, col: null, q: '', needs: false, ref: null, k: '', sup: false, item: null });
    expect(parseXpRoute('/x/p/3f2a-11', '').file).toBe('3f2a-11');
    expect(parseXpRoute('/x/p/3f2a-11/', '').file).toBe('3f2a-11');
    expect(parseXpRoute('/x/zzz', '').file).toBeNull();
    expect(parseXpRoute('/x/p/%E0%A4', '').file).toBeNull();
    expect(parseXpRoute('/x/p/a%2Fb', '').file).toBeNull();
  });
  it('القراءة حسب النموذج والعمود والبحث والتصفية من العنوان، والقيم الغريبة تُهمل', () => {
    const r = parseXpRoute('/x', '?read=model&col=late&q=%D8%B3%D8%A7%D8%B1%D8%A9&needs=1&tab=messages');
    expect(r).toEqual({ file: null, decide: null, card: null, read: 'model', col: 'late', q: 'سارة', needs: true, ref: null, k: '', sup: false, item: null });
    expect(parseXpRoute('/x', '?read=x&col=bogus&needs=yes')).toMatchObject({ read: null, col: null, needs: false });
  });
  it('/x/g/<التسليم> قرار البطاقة (2026-12-13)، ومساره من مصدر رابط البريد، والمشوّه يقع على اللوحة', () => {
    expect(parseXpRoute('/x/g/s-1', '')).toMatchObject({ file: null, decide: null, card: 's-1' });
    expect(parseXpRoute('/x/g/a%2Fb', '').card).toBeNull();
    expect(xpCardPath('s-1')).toBe('/x/g/s-1');
    expect(xpCardPath('s-1')).toBe(cardPath('s-1'));
    const portal = read('./screens/ExpertPortal.jsx');
    expect(portal).toContain("xpCall('xp.card', { id: sid })");
    expect(portal).toContain('if (card) return <CardLink sid={card}');
  });
  it('/x/c/<معرف> صفحة قرار الوثيقة (المرحلة 3)، ومسارها من المصدر الذي يكتب منه البريد رابطه', () => {
    expect(parseXpRoute('/x/c/3f2a-11', '')).toMatchObject({ file: null, decide: '3f2a-11' });
    expect(parseXpRoute('/x/c/a%2Fb', '').decide).toBeNull();
    expect(xpDecidePath('ab-1')).toBe('/x/c/ab-1');
    expect(xpDecidePath('ab-1')).toBe(decisionPath('ab-1'));
    const mail = read('../../supabase/functions/leaders-api/capstone.ts');
    expect(mail).toContain("const link = adv ? `${SITES.leaders}${decisionPath(p.id)}`");
    expect(mail).toContain("mailButton(link, reviewer ? 'افتح صفحة القرار' : 'افتح صفحة المراجعة')");
    const s = read('./screens/ExpertPortal.jsx');
    expect(s).toContain("history.pushState({ xpDecide: id, xpFromList: true }, '', xpDecidePath(id) + location.search)");
    expect(s).toContain("const ExpertDecision = lazyRetry(() => import('./ExpertDecision.jsx'));");
  });
  it('«الإشراف» وبندها في عنوان /x نفسه، والبند بلا الإشراف أو المشوّه يُهمل', () => {
    expect(parseXpRoute('/x', '?view=supervision&item=model_gate:g-1')).toMatchObject({ sup: true, item: 'model_gate:g-1', file: null });
    expect(parseXpRoute('/x', '?item=model_gate:g-1')).toMatchObject({ sup: false, item: null });
    expect(parseXpRoute('/x', '?view=supervision&item=%3Cb%3E')).toMatchObject({ sup: true, item: null });
    expect(parseXpRoute('/x', '?view=other').sup).toBe(false);
    const s = read('./screens/ExpertPortal.jsx');
    // لا تُعرض إلا بصفة المشرف العام من اللوحة، ولا تُحمَّل شاشتها لغيره
    expect(s).toContain('const supOn = sup.on && !!d?.supervisor;');
    expect(s).toContain("const SupervisorOverview = lazyRetry(() => import('./SupervisorOverview.jsx'));");
    expect(s).not.toContain('نظرة المشرف');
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
    expect(s).toContain('replaceXpQuery({ col: k })');
    expect(s).toContain('replaceXpQuery({ needs: v })');
    // العودة تعيد تحميل اللوحة كما كانت
    expect(s).toMatch(/const now = view \|\| decide \|\| sup\.on; if \(prevView\.current && !now\) load\(true\)/);
  });
});

describe('شريحة الصندوق الواحد في العنوان (?k=)', () => {
  it('النوع المعروف يُقرأ، والمجهول «الكل»، ويُكتب ويُحذف بالدمج', () => {
    expect(parseXpRoute('/x', '?k=peer').k).toBe('peer');
    expect(parseXpRoute('/x', '?k=evil').k).toBe('');
    const s = mergeXpSearch('?ref=mine', { k: 'change' });
    expect(parseXpRoute('/x', s)).toMatchObject({ k: 'change', ref: ['mine'] });
    expect(mergeXpSearch(s, { k: '' })).toBe('?ref=mine');
  });
});
