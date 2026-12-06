// تقرير الزيارات بالمرشحات (قرار المالك «العمود الأوسط» 2026-11-29): التحقق من المرشحات في الخادم، وعتبة k = 5،
// ومدى الرياض والفترة السابقة، وحالة الرابط إلى الطلب، والتصدير التجميعي، ومنشئ UTM.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { delta, K_MIN, kDaily, kMerge, kTotals, OTHER, shapeReport, visitFilters } from '../../supabase/functions/leaders-api/visit-report.js';
import { activeFilters, deltaNeutral, deltaText, filtersText, engageRate, fillDays, labelOf, reportRows, requestOf, utmUrl } from './visits.js';

const NOW = Date.parse('2026-11-29T22:30:00Z'); // 01:30 الرياض يوم 30

describe('visitFilters: المدى بتوقيت الرياض والمرشحات بقوائم مغلقة', () => {
  it('آخر 7 أيام تنتهي بنهاية يوم الرياض الجاري، والسابقة بالطول نفسه قبلها', () => {
    const q = visitFilters({ days: 7 }, NOW);
    expect(q.to).toBe('2026-11-30T21:00:00.000Z');
    expect(q.from).toBe('2026-11-23T21:00:00.000Z');
    expect(q.prevFrom).toBe('2026-11-16T21:00:00.000Z');
    // السابقة بقدر ما مضى من الجارية (6 أيام وساعة ونصف)، فلا يقارن يوم ناقص بيوم كامل
    expect(q.prevTo).toBe('2026-11-22T22:30:00.000Z');
    expect(q.filters).toEqual({ class: 'likely_human' });
  });
  it('الفئة likely_human (بشري أو غير مصنف) افتراضيًا، وall بلا قيد، والمجهول يعود إلى الافتراضي', () => {
    expect(visitFilters({ class: 'all' }, NOW).filters.class).toBeUndefined();
    expect(visitFilters({ class: 'ai_agent' }, NOW).filters.class).toBe('ai_agent');
    expect(visitFilters({ class: "x' or 1=1" }, NOW).filters.class).toBe('likely_human');
    expect(visitFilters({ class: 'human' }, NOW).filters.class).toBe('human');
    expect(visitFilters({ class: 'declared_bot' }, NOW).filters.class).toBe('declared_bot');
  });
  it('كل مرشح بنمطه، وما لا يطابق يسقط', () => {
    const q = visitFilters({ site: 'mi-home', channel: 'ai', source: 'WhatsApp', device: 'mobile', country: 'SA', lang: 'ar', min_conf: '70', path: '/pri_ce%', event: 'cta_click', browser: 'Chrome', os: 'iOS' }, NOW);
    expect(q.filters).toMatchObject({ site: 'mi-home', channel: 'ai', source: 'whatsapp', device: 'mobile', country: 'SA', lang: 'ar', min_conf: 70, event: 'cta_click', browser: 'Chrome', os: 'iOS' });
    expect(q.filters.path).toBeUndefined(); // % مرفوض
    // _ لا تُحذف: تُهرَّب في SQL فتبقى حرفية
    expect(visitFilters({ path: '/pri_ce' }, NOW).filters.path).toBe('/pri_ce');
    const bad = visitFilters({ site: 'evil', channel: 'x', country: 'sa', lang: 'arabic', min_conf: 500, event: 'view', device: 'phone' }, NOW).filters;
    expect(bad).toEqual({ class: 'likely_human' });
  });
  it('مدى مخصص حتى 13 شهرًا، وما زاد يرجع إلى المدة', () => {
    const q = visitFilters({ from: '2026-11-01', to: '2026-11-10' }, NOW);
    expect(q.days).toBe(10);
    expect(q.from).toBe('2026-10-31T21:00:00.000Z');
    expect(visitFilters({ from: '2020-01-01', to: '2026-11-10' }, NOW).days).toBe(30);
    expect(visitFilters({ days: 9999 }, NOW).days).toBe(395);
  });
});

describe('عتبة k = 5', () => {
  it('ما دون 5 يُدمج في «أخرى»، و«أخرى» دون 5 تبقى صفًا بلا أرقام فلا يكشفها الطرح من الإجمالي', () => {
    expect(K_MIN).toBe(5);
    const r = kMerge([{ label: 'SA', visits: 40 }, { label: 'AE', visits: 3 }, { label: 'QA', visits: 2 }, { label: 'KW', visits: 1 }]);
    expect(r).toEqual([{ label: 'SA', visits: 40 }, { label: OTHER, visits: 6, merged: 3 }]);
    expect(kMerge([{ label: 'SA', visits: 9 }, { label: 'AE', visits: 2 }])).toEqual([{ label: 'SA', visits: 9 }, { label: OTHER, visits: null, merged: 1, small: true }]);
  });
  it('الإجمالي والأيام تحت k تُخفى، والمرشح المزدوج لا يكشف العدد الدقيق', () => {
    expect(kTotals({ visits: 2, views: 3, visitors: 1 })).toEqual({ visits: null, views: null, visitors: null, small: true });
    expect(kTotals({ visits: 5, views: 7 })).toEqual({ visits: 5, views: 7 });
    expect(kTotals({ visits: 0, views: 0 })).toEqual({ visits: 0, views: 0 });
    expect(kDaily([{ day: 'a', visits: 3, views: 4 }, { day: 'b', visits: 0, views: 0 }, { day: 'c', visits: 7, views: 9 }]))
      .toEqual([{ day: 'a', visits: null, views: null, small: true }, { day: 'b', visits: 0, views: 0 }, { day: 'c', visits: 7, views: 9 }]);
    // دولة + جهاز: زيارتان فقط تحت المرشحين
    const out = shapeReport({
      totals: { visits: 2, views: 2, visitors: 2 },
      daily: [{ day: '2026-11-29', visits: 2, views: 2 }],
      dims: [{ dim: 'browser', label: 'Chrome', visits: 2 }],
      pages: [{ site: 'mi-home', path: '/p', views: 2, visits: 2 }],
      classes: [{ label: 'human', visits: 2, views: 2, avg_conf: 60 }, { label: 'unknown', visits: 40, views: 50 }],
      datacenter: [{ day: '2026-11-29', dc: 1, known: 2 }],
    }, { totals: { visits: 3 } }, { filters: { country: 'QA', device: 'tablet' } });
    expect(out.totals).toMatchObject({ visits: null, small: true });
    expect(out.prev).toMatchObject({ visits: null, small: true });
    expect(out.daily[0]).toMatchObject({ visits: null, small: true });
    expect(out.dims.browser).toEqual([{ label: OTHER, visits: null, merged: 1, small: true }]);
    expect(out.classes[0]).toMatchObject({ visits: null, small: true });
    expect(out.classes[1].visits).toBe(40);
    expect(out.datacenter[0]).toMatchObject({ dc: null, known: null, small: true });
    expect(JSON.stringify(out)).not.toMatch(/"visits":[1-4][,}]/);
  });
  it('shapeReport يطبقها على الأبعاد والصفحات والهبوط والبوتات قبل مغادرة الخادم', () => {
    const out = shapeReport({
      totals: { visits: 50 },
      dims: [{ dim: 'country', label: 'SA', visits: 45 }, { dim: 'country', label: 'AE', visits: 2 }, { dim: 'country', label: 'QA', visits: 3 }],
      pages: [{ site: 'mi-home', path: '/', views: 60, visits: 45 }, { site: 'mi-home', path: '/secret', views: 1, visits: 1 }],
      landing: [{ label: '/x', visits: 4 }],
    }, { totals: { visits: 40 } }, { days: 30 });
    expect(out.dims.country.map((x) => x.label)).toEqual(['SA', OTHER]);
    expect(out.pages.map((p) => p.path || p.label)).toEqual(['/', OTHER]);
    expect(out.pages[1]).toMatchObject({ visits: null, small: true });
    expect(out.landing).toEqual([{ label: OTHER, visits: null, merged: 1, small: true }]);
    expect(out.prev.visits).toBe(40);
    expect(JSON.stringify(out)).not.toContain('/secret');
  });
});

describe('الواجهة: حالة الرابط والمقارنة والتصدير', () => {
  it('requestOf يرسل المعروف وحده', () => {
    expect(requestOf({ days: '7', site: 'mi-home', class: 'all', channel: 'ai', device: 'phone', min_conf: 'x', tab: 'bots' })).toEqual({ days: 7, site: 'mi-home', class: 'all', channel: 'ai' });
    expect(requestOf({})).toEqual({ days: 30 });
    expect(activeFilters({ channel: 'ai', country: 'SA' }).map(([k]) => k)).toEqual(['channel', 'country']);
  });
  it('المقارنة بالفترة السابقة', () => {
    expect(deltaText(delta(30, 20))).toBe('+10 (50%) عن الفترة السابقة');
    expect(deltaText(delta(5, 0))).toBe('+5 عن الفترة السابقة');
    expect(deltaText(delta(3, 3))).toBe('مثل الفترة السابقة');
    // الصغير بلا نسبة ولا لون: من 1 إلى 2 ليس «+100%»
    expect(deltaText(delta(2, 1))).toBe('+1 عن الفترة السابقة (عدد صغير)');
    expect(deltaNeutral(delta(2, 1))).toBe(true);
    expect(deltaNeutral(delta(30, 20))).toBe(false);
    expect(engageRate({ engaged: 3, engage_known: 4 })).toBe(75);
    expect(engageRate({})).toBeNull();
  });
  it('التسميات و«أخرى»', () => {
    expect(labelOf('channel', 'ai')).toBe('مساعدات الذكاء الاصطناعي');
    expect(labelOf('class', 'suspected_bot')).toBe('مشتبه');
    expect(labelOf('country', OTHER)).toMatch(/أخرى/);
  });
  it('الأيام بتوقيت الرياض', () => {
    const r = fillDays([{ day: '2026-11-30', visits: 2, views: 3 }], 7, NOW);
    expect(r.at(-1)).toEqual({ day: '2026-11-30', visits: 2, views: 3 });
  });
  it('التصدير تجميعي بلا visit_id ولا تجزئة', () => {
    const rows = reportRows({ totals: { visits: 9, views: 12 }, daily: [{ day: '2026-11-29', visits: 9, views: 12 }], dims: { source: [{ label: 'google.com', visits: 9 }] }, pages: [], classes: [{ label: 'human', visits: 9, views: 12 }] });
    expect(rows[0]).toEqual({ section: 'الإجمالي', dim: '', label: 'الزيارات والمشاهدات', visits: 9, views: 12, prev: '' });
    // بترتيب التبويبات: الإجمالي وعمق التصفح، ثم الأيام والفئات، ثم الاكتساب (المرحلة 2)
    expect(rows.map((r) => r.section)).toEqual(['الإجمالي', 'الإجمالي', 'يوميًا', 'من الزائر', 'الاكتساب']);
    // الخلية المخفية «أقل من 5» لا صفر، والفترة السابقة صف، والمرشحات مكتوبة في العنوان الفرعي والفئة الافتراضية صراحة
    const r2 = reportRows({ totals: { visits: null, small: true }, prev: { visits: 9, views: 9 }, dims: {} });
    expect(r2[0].visits).toBe('أقل من 5');
    expect(r2[1]).toMatchObject({ section: 'الفترة السابقة', visits: 9 });
    expect(filtersText({})).toBe('الفئة: بشري أو غير مصنف');
    expect(filtersText({ channel: 'ai', class: 'human' })).toBe('الفئة: بشري · القناة: مساعدات الذكاء الاصطناعي');
    expect(JSON.stringify(rows)).not.toMatch(/visit_id|visitor_day/);
  });
  it('منشئ UTM: نطاقنا وحده بـ https، وأحرف صغيرة، والحقول الثلاثة لازمة', () => {
    expect(utmUrl('https://sunkvalue.com/leaders/', { source: 'WhatsApp', medium: 'social', campaign: 'Cohort 2027' })).toBe('https://sunkvalue.com/leaders/?utm_source=whatsapp&utm_medium=social&utm_campaign=cohort-2027');
    expect(utmUrl('https://evil.example/', { source: 'a', medium: 'b', campaign: 'c' })).toBeNull();
    expect(utmUrl('http://sunkvalue.com/', { source: 'a', medium: 'b', campaign: 'c' })).toBeNull();
    expect(utmUrl('https://sunkvalue.com/', { source: 'a', medium: 'b' })).toBeNull();
  });
});

describe('الصفحة والسياسة', () => {
  const read = (p) => readFileSync(join(__dirname, '../..', p), 'utf8');
  it('الشعار صادق ومختصر، وحدود التصنيف سطر معلن', () => {
    const src = read('admin-app/src/screens/Visits.jsx');
    expect(src).toContain('بلا تخزين عنوان IP ولا كوكي. الأرقام زيارات لا أشخاص، والتصنيف تقديري بمستوى ثقة');
    expect(src).toMatch(/LIMITS_LINE = 'التصنيف تقديري: بعض البرامج الآلية/);
    expect(src).not.toMatch(/botScore|الانحراف|خط أساس 28/);
  });
  it('سياسة الموقع: سطر مجمل بلا أدوات، والمادة 7 بلا وعد بالبريد', () => {
    const p = read('home/privacy.html');
    expect(p).toContain('نقيس استخدام الموقع بإحصاءات مجمّعة لتحسينه وحمايته، ولا نبيع هذه البيانات، ونحتفظ بها مدة محدودة.');
    const s7 = p.slice(p.indexOf('id="s7"'), p.indexOf('</section>', p.indexOf('id="s7"')));
    expect(s7).not.toMatch(/البريد|14 يومًا/);
    expect(s7).toContain('سجل التغييرات');
  });
  it('لوحة الإدارة لا تُقاس، وتطبيق القادة يُقاس', () => {
    expect(read('admin-app/index.html')).not.toContain('analytics.js');
    expect(read('leaders-app/index.html')).toContain('data-site="mi-leaders" data-spa');
  });
});

describe('المرحلة 2: مرشحات صادقة ونافذة المقارنة والسابقة بالبعد', () => {
  it('المسار العربي والمرمَّز بالنسبة ومسار الشاشة #/ مقبولة، والنسبة المنفردة مرفوضة', () => {
    expect(visitFilters({ path: '/برامج' }, NOW).filters.path).toBe('/برامج');
    expect(visitFilters({ path: '/%D8%A8%D8%B1' }, NOW).filters.path).toBe('/%D8%A8%D8%B1');
    expect(visitFilters({ landing: '/#/tools' }, NOW).filters.landing).toBe('/#/tools');
    expect(visitFilters({ path: '/a%zz' }, NOW).filters.path).toBeUndefined();
  });
  it('الحملة بالعربية أو بالأحرف الكبيرة تُقبل بأحرف صغيرة كما يخزنها الجامع، والمصدر بمنفذ', () => {
    const f = visitFilters({ campaign: 'Ramadan-2027', medium: 'رسائل', source: 'LocalHost:8080' }, NOW).filters;
    expect(f).toMatchObject({ campaign: 'ramadan-2027', medium: 'رسائل', source: 'localhost:8080' });
    expect(visitFilters({ campaign: 'حملة رمضان' }, NOW).filters.campaign).toBe('حملة رمضان');
  });
  it('المرشح المرفوض يُعاد مسمًّى في dropped ولا يُطبق', () => {
    const q = visitFilters({ country: 'sa', path: '/ok', class: 'bogus', site: '' }, NOW);
    expect(q.filters.country).toBeUndefined();
    expect(q.dropped).toEqual([{ key: 'class', value: 'bogus' }, { key: 'country', value: 'sa' }]);
    expect(visitFilters({ class: 'all' }, NOW).dropped).toEqual([]);
  });
  it('prev_by: السابقة لكل قناة ومصدر وحملة وهبوط وصفحة، وما دون k في السابقة بلا مقارنة', () => {
    const out = shapeReport({ totals: { visits: 50 } }, {
      totals: { visits: 40 },
      dims: [{ dim: 'channel', label: 'search', visits: 20 }, { dim: 'channel', label: 'ai', visits: 3 }, { dim: 'campaign', label: 'c1', visits: 6 }, { dim: 'source', label: 'google.com', visits: 9 }],
      landing: [{ label: '/', visits: 12 }, { label: '/x', visits: 2 }],
      pages: [{ site: 'mi-home', path: '/', visits: 30, views: 40 }, { site: 'mi-home', path: '/y', visits: 4, views: 4 }],
    }, { prevFrom: 'a', prevTo: 'b' });
    expect(out.prev_by).toEqual({
      channel: { search: 20 }, source: { 'google.com': 9 }, campaign: { c1: 6 },
      landing: { '/': 12 }, pages: { 'mi-home\u0000/': 30 },
    });
    expect(out).toMatchObject({ prevFrom: 'a', prevTo: 'b' });
    expect(shapeReport({ totals: { visits: 5 } }, { totals: { visits: 5 } }).prev_by).toBeNull();
  });
});
