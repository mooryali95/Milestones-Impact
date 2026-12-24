import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseXpRoute, mergeXpSearch, viewPatch, XP_VIEWS, xpCardPath, xpDecidePath, xpPath, xpUrl, xpQuestionPath } from './xp-route.js';
import { cardPath, decisionPath } from '../../supabase/functions/leaders-api/decision-form.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('روابط بوابة الخبير العميقة (H16/M5)', () => {
  it('/x اللوحة، و/x/p/<معرف> ملف المشارك، والمجهول يقع على اللوحة', () => {
    expect(parseXpRoute('/x', '')).toEqual({ file: null, decide: null, card: null, read: null, col: null, q: '', needs: false, k: '', cohort: '', org: '', view: '', item: null });
    expect(parseXpRoute('/x/p/3f2a-11', '').file).toBe('3f2a-11');
    expect(parseXpRoute('/x/p/3f2a-11/', '').file).toBe('3f2a-11');
    expect(parseXpRoute('/x/zzz', '').file).toBeNull();
    expect(parseXpRoute('/x/p/%E0%A4', '').file).toBeNull();
    expect(parseXpRoute('/x/p/a%2Fb', '').file).toBeNull();
  });
  it('القراءة حسب النموذج والعمود والبحث والتصفية من العنوان، والقيم الغريبة تُهمل', () => {
    const r = parseXpRoute('/x', '?read=model&col=late&q=%D8%B3%D8%A7%D8%B1%D8%A9&needs=1&tab=messages');
    expect(r).toEqual({ file: null, decide: null, card: null, read: 'model', col: 'late', q: 'سارة', needs: true, k: '', cohort: '', org: '', view: '', item: null });
    expect(parseXpRoute('/x', '?read=x&col=bogus&needs=yes')).toMatchObject({ read: null, col: null, needs: false });
  });
  it('/x/g/<التسليم> قرار البطاقة (2026-12-13)، ومساره من مصدر رابط البريد، والمشوّه يقع على اللوحة', () => {
    expect(parseXpRoute('/x/g/s-1', '')).toMatchObject({ file: null, decide: null, card: 's-1' });
    expect(parseXpRoute('/x/g/a%2Fb', '').card).toBeNull();
    expect(xpCardPath('s-1')).toBe('/x/g/s-1');
    expect(xpCardPath('s-1')).toBe(cardPath('s-1'));
    const portal = read('./screens/ExpertPortal.jsx');
    expect(portal).toContain("xpCall('xp.card', { id: sid })");
    expect(portal).toContain('{card && <CardLink sid={card} onBack={closePage} onOpen={openRow}');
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
    expect(s).toContain("{ xpDecide: id, xpFromList: true, xpFrom: fromHere() }, (kind === 'gate' ? xpCardPath(id) : xpDecidePath(id)) + location.search");
    expect(s).toContain("const ExpertDecision = lazyRetry(() => import('./ExpertDecision.jsx'));");
  });
  it('«الإشراف» وبندها في عنوان /x نفسه، والبند بلا الإشراف أو المشوّه يُهمل', () => {
    expect(parseXpRoute('/x', '?view=supervision&item=model_gate:g-1')).toMatchObject({ view: 'supervision', item: 'model_gate:g-1', file: null });
    expect(parseXpRoute('/x', '?item=model_gate:g-1')).toMatchObject({ view: '', item: null });
    expect(parseXpRoute('/x', '?view=supervision&item=%3Cb%3E')).toMatchObject({ view: 'supervision', item: null });
    expect(parseXpRoute('/x', '?view=other').view).toBe('');
    const s = read('./screens/ExpertPortal.jsx');
    // لا تُعرض إلا بصفة المشرف العام من اللوحة، ولا تُحمَّل شاشتها لغيره
    expect(s).toContain("place.view === 'supervision' && d?.success && !d.supervisor ? '' : place.view");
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
    expect(s).toContain('pushUrl({ xpFile: id, xpFromList: true, xpFrom: fromHere() }, xpPath(id) + location.search)');
    expect(s).toContain('xpScroll: window.scrollY');
    expect(s).toContain("window.addEventListener('popstate', on)");
    expect(s).toContain('history.state?.xpScroll');
    expect(s).toContain('if (history.state?.xpFromList) { history.back(); return; }');
    expect(s).toContain('useState(() => parseXpRoute(location.pathname, location.search).file)');
    expect(s).toContain("replaceXpQuery({ read: k === 'model' ? 'model' : null })");
    expect(s).toContain('replaceXpQuery({ col: k })');
    expect(s).toContain('replaceXpQuery({ needs: v })');
    // العودة تعيد تحميل اللوحة كما كانت
    expect(s).toContain("if (spot === 'inbox' || spot === 'sessions') load(true);");
  });
});

describe('عروض البوابة في العنوان (?view=) والروابط القديمة', () => {
  it('أربعة عروض، والرابط القديم يقع على عرضه', () => {
    expect(XP_VIEWS).toEqual(['', 'people', 'sessions', 'supervision']);
    for (const v of XP_VIEWS) expect(parseXpRoute('/x', v ? `?view=${v}` : '').view).toBe(v);
    for (const [q, v] of [['?ref=hall', 'sessions'], ['?ref=mine,sessions', 'sessions'], ['?ref=more', 'sessions'], ['?ref=mine', 'people'], ['?ref=-', ''], ['?q=x', 'people'], ['?needs=1', 'people'], ['?col=late', 'people'], ['?k=doc', ''], ['?read=model&q=x', ''], ['?tab=messages', '']]) expect(parseXpRoute('/x', q).view, q).toBe(v);
    // view الصريح يغلب القديم
    expect(parseXpRoute('/x', '?view=people&ref=hall').view).toBe('people');
  });
  it('الرابط القديم يُكتب بعرضه، والحالي يبقى كما هو', () => {
    expect(xpUrl('/x', '?ref=hall')).toBe('/x?view=sessions');
    expect(xpUrl('/x', '?ref=-')).toBe('/x');
    expect(xpUrl('/x', '?q=x')).toBe('/x?q=x&view=people');
    expect(xpUrl('/x', '?view=people&q=x')).toBe('/x?view=people&q=x');
    expect(xpUrl('/x', '?k=doc')).toBe('/x?k=doc');
    expect(xpUrl('/x/p/a-1', '')).toBe('/x/p/a-1');
  });
  it('بحث «مشاركوك» لا يبقى في عرض آخر', () => {
    expect(mergeXpSearch('?view=people&q=x&needs=1&k=doc', viewPatch('sessions'))).toBe('?view=sessions&k=doc');
    expect(mergeXpSearch('?view=people&q=x', viewPatch(''))).toBe('');
    expect(mergeXpSearch('?view=supervision&item=final:p', viewPatch('people'))).toBe('?view=people');
  });
});

describe('شريحة الصندوق الواحد في العنوان (?k=)', () => {
  it('النوع المعروف يُقرأ، والمجهول «الكل»، ويُكتب ويُحذف بالدمج', () => {
    expect(parseXpRoute('/x', '?k=peer').k).toBe('peer');
    expect(parseXpRoute('/x', '?k=evil').k).toBe('');
    const s = mergeXpSearch('?tab=messages', { k: 'change' });
    expect(parseXpRoute('/x', s)).toMatchObject({ k: 'change', view: '' });
    expect(mergeXpSearch(s, { k: '' })).toBe('?tab=messages');
  });
});

describe('سؤال من الكتاب (/x/q/<السؤال>)', () => {
  it('المعرّف يفتح صفحته، وغير الصالح لا يفتحها، والعنوان يعود كما كُتب', () => {
    const id = '00000000-0000-4000-8000-000000000001';
    expect(xpQuestionPath(id)).toBe(`/x/q/${id}`);
    expect(parseXpRoute(xpQuestionPath(id), '').question).toBe(id);
    expect(parseXpRoute('/x', '').question || null).toBe(null);
  });
});
