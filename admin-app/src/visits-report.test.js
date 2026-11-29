// تقرير الزيارات بالمرشحات (قرار المالك «العمود الأوسط» 2026-11-29): التحقق من المرشحات في الخادم، وعتبة k = 5،
// ومدى الرياض والفترة السابقة، وحالة الرابط إلى الطلب، والتصدير التجميعي، ومنشئ UTM.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { delta, K_MIN, kMerge, OTHER, shapeReport, visitFilters } from '../../supabase/functions/leaders-api/visit-report.js';
import { activeFilters, deltaText, engageRate, fillDays, labelOf, reportRows, requestOf, utmUrl } from './visits.js';

const NOW = Date.parse('2026-11-29T22:30:00Z'); // 01:30 الرياض يوم 30

describe('visitFilters: المدى بتوقيت الرياض والمرشحات بقوائم مغلقة', () => {
  it('آخر 7 أيام تنتهي بنهاية يوم الرياض الجاري، والسابقة بالطول نفسه قبلها', () => {
    const q = visitFilters({ days: 7 }, NOW);
    expect(q.to).toBe('2026-11-30T21:00:00.000Z');
    expect(q.from).toBe('2026-11-23T21:00:00.000Z');
    expect(q.prevFrom).toBe('2026-11-16T21:00:00.000Z');
    expect(q.filters).toEqual({ class: 'human' });
  });
  it('الفئة human افتراضيًا، وall بلا قيد، والمجهول يعود إلى human', () => {
    expect(visitFilters({ class: 'all' }, NOW).filters.class).toBeUndefined();
    expect(visitFilters({ class: 'ai_agent' }, NOW).filters.class).toBe('ai_agent');
    expect(visitFilters({ class: "x' or 1=1" }, NOW).filters.class).toBe('human');
  });
  it('كل مرشح بنمطه، وما لا يطابق يسقط', () => {
    const q = visitFilters({ site: 'mi-home', channel: 'ai', source: 'WhatsApp', device: 'mobile', country: 'SA', lang: 'ar', min_conf: '70', path: '/pri_ce%', event: 'cta_click', browser: 'Chrome', os: 'iOS' }, NOW);
    expect(q.filters).toMatchObject({ site: 'mi-home', channel: 'ai', source: 'whatsapp', device: 'mobile', country: 'SA', lang: 'ar', min_conf: 70, event: 'cta_click', browser: 'Chrome', os: 'iOS' });
    expect(q.filters.path).toBeUndefined(); // % مرفوض
    expect(visitFilters({ path: '/pri_ce' }, NOW).filters.path).toBe('/price');
    const bad = visitFilters({ site: 'evil', channel: 'x', country: 'sa', lang: 'arabic', min_conf: 500, event: 'view', device: 'phone' }, NOW).filters;
    expect(bad).toEqual({ class: 'human' });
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
  it('ما دون 5 يُدمج في «أخرى»، و«أخرى» دون 5 تُحذف', () => {
    expect(K_MIN).toBe(5);
    const r = kMerge([{ label: 'SA', visits: 40 }, { label: 'AE', visits: 3 }, { label: 'QA', visits: 2 }, { label: 'KW', visits: 1 }]);
    expect(r).toEqual([{ label: 'SA', visits: 40 }, { label: OTHER, visits: 6, merged: 3 }]);
    expect(kMerge([{ label: 'SA', visits: 9 }, { label: 'AE', visits: 2 }])).toEqual([{ label: 'SA', visits: 9 }]);
  });
  it('shapeReport يطبقها على الأبعاد والصفحات والهبوط والبوتات قبل مغادرة الخادم', () => {
    const out = shapeReport({
      totals: { visits: 50 },
      dims: [{ dim: 'country', label: 'SA', visits: 45 }, { dim: 'country', label: 'AE', visits: 2 }, { dim: 'country', label: 'QA', visits: 3 }],
      pages: [{ site: 'mi-home', path: '/', views: 60, visits: 45 }, { site: 'mi-home', path: '/secret', views: 1, visits: 1 }],
      landing: [{ label: '/x', visits: 4 }],
    }, { totals: { visits: 40 } }, { days: 30 });
    expect(out.dims.country.map((x) => x.label)).toEqual(['SA', OTHER]);
    expect(out.pages.map((p) => p.path || p.label)).toEqual(['/']);
    expect(out.landing).toEqual([]);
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
    expect(rows[0]).toEqual({ section: 'الإجمالي', dim: '', label: 'الزيارات والمشاهدات', visits: 9, views: 12 });
    expect(rows.map((r) => r.section)).toEqual(['الإجمالي', 'يوميًا', 'الجمهور والاكتساب', 'الفئات']);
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
    expect(src).toMatch(/LIMITS_LINE = 'حدود التصنيف: لا botScore/);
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
