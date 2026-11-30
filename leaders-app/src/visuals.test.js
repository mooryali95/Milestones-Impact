// اللوحات المرئية (src/lib/brand/visuals.js): كل لوحة تُرسم من المثالين المحلولين كاملة، وما ينقص يُقال، والنص مهرَّب
import { describe, expect, it } from 'vitest';
import * as V from '../../src/lib/brand/visuals.js';
import { RISK_HIGH } from '../../supabase/functions/leaders-api/capstone.js';
import { BRAND } from '../../shared/js/brand.js';
import { EXAMPLES, exampleDoc } from './guide.js';

describe('كل لوحة تكتمل من المبادرة المحلولة', () => {
  for (const ex of EXAMPLES) {
    it(ex.sector, () => {
      const doc = exampleDoc(ex);
      const m = V.scheduleModel(doc);
      const boards = V.boardsFor(doc);
      expect(boards.map((b) => b.key)).toEqual(['gantt', 'network', 'wbs', 'roadmap', 'cost', 'risk', 'stakeholders', 'change', 'benefits', 'raci']);
      for (const b of boards) {
        for (const p of b.parts(doc, m)) {
          expect(p.svg, b.key).toMatch(/^<svg [^>]*role="img" aria-label="[^"]+"/);
          // منحنى الإنفاق وحده قد يذكر بندًا لم يرتبط بنشاط (إدارة المبادرة)، ومصفوفة المسؤوليات تكشف ما يخالف قاعدتها
          if (!['cost', 'raci'].includes(b.key)) expect(p.missing, b.key).toEqual([]);
        }
      }
      expect(m.analysis.cycle).toBeNull();
      expect(m.analysis.critical.length).toBeGreaterThan(2);
      expect(Object.keys(m.risks).length).toBeGreaterThan(0);
    });
  }
});

describe('ما ينقص يُقال، ولا رسم ناقص', () => {
  const empty = { meta: {}, sections: [{ key: 'schedule', fields: [{ key: 'activities', columns: ['الرمز', 'النشاط', 'البداية', 'النهاية', 'يعتمد على'], value: [['A1', 'نشاط', '', '', '']] }] }] };
  it('أنشطة بلا تواريخ: لا جانت ولا شبكة، والسبب مكتوب', () => {
    const m = V.scheduleModel(empty);
    expect(V.ganttSvg(m)).toMatchObject({ svg: '', missing: expect.arrayContaining(['اكتب تاريخي البداية والنهاية لكل نشاط']) });
    expect(V.networkSvg(m).svg).toBe('');
    expect(V.wbsChartSvg(empty).missing[0]).toMatch(/حزم العمل/);
    expect(V.boardsFor(empty).map((b) => b.key)).toEqual(['gantt', 'network']);
  });
  it('الحلقة تمنع الشبكة وتسمّي أنشطتها', () => {
    const d = { sections: [{ key: 'schedule', fields: [{ key: 'activities', columns: ['الرمز', 'النشاط', 'البداية', 'النهاية', 'يعتمد على'], value: [['A', 'أ', '2026-01-01', '2026-01-02', 'B'], ['B', 'ب', '2026-01-03', '2026-01-04', 'A']] }] }] };
    expect(V.networkSvg(V.scheduleModel(d)).missing[0]).toMatch(/احذف الحلقة بين/);
  });
});

describe('أمان الرسم ومصادره', () => {
  it('نص المشارك مهرَّب: لا وسم يخرج إلى الصفحة', () => {
    const d = { sections: [{ key: 'schedule', fields: [{ key: 'activities', columns: ['الرمز', 'النشاط', 'البداية', 'النهاية', 'يعتمد على'], value: [['A1', '<img src=x onerror=alert(1)>', '2026-01-01', '2026-01-05', '']] }] }] };
    const svg = V.ganttSvg(V.scheduleModel(d)).svg;
    expect(svg).not.toContain('<img');
    expect(svg).toContain('&lt;img');
  });
  it('الألوان من الهوية، وحد الخطر العالي من مصدره', () => {
    for (const c of Object.values(V.VC)) expect(Object.values(BRAND)).toContain(c);
    expect(V.riskLegend()).toContain(`عالٍ (${RISK_HIGH} فأكثر)`);
  });
  it('المنافع بعد الاعتماد: الفعلي من المتابعة على خطه', () => {
    const doc = { ...exampleDoc(EXAMPLES[1]), tracking: { state: { benefits: [{ title: 'انتظار أقصر للموعد الأول', value: '19', realization: 0.75 }] } } };
    const b = V.benefitsSvg(doc);
    expect(b.svg).toContain('الفعلي 19 (تحقق 75%)');
  });
});

describe('محور الشهور في المخطط الزمني', () => {
  it('لا تسمية شهر تخرج عن عرض الرسم ولو انتهى الجدول عند الحافة', () => {
    const d = { sections: [{ key: 'schedule', fields: [{ key: 'activities', columns: ['الرمز', 'النشاط', 'البداية', 'النهاية', 'يعتمد على'], value: [['A', 'أ', '2026-01-01', '2026-06-15', ''], ['B', 'ب', '2026-06-16', '2026-10-31', 'A']] }] }] };
    const svg = V.ganttSvg(V.scheduleModel(d), { today: 0 }).svg;
    const W = Number(svg.match(/viewBox="0 0 ([\d.]+)/)[1]);
    const labels = [...svg.matchAll(/<text x="([\d.-]+)"[^>]*data-axis-w="([\d.]+)"/g)];
    expect(labels.length).toBeGreaterThan(5);
    for (const [, x, w] of labels) {
      expect(Number(x) - Number(w) / 2).toBeGreaterThanOrEqual(0);
      expect(Number(x) + Number(w) / 2).toBeLessThanOrEqual(W);
    }
  });
});

describe('صفوف جانت والمعالم: لا تراكب ولا عناوين ملصقة', () => {
  const cols = ['النشاط', 'البداية', 'النهاية', 'يعتمد على'];
  const long = 'تشخيص واقع المشاريع واعتماد الميثاق مع الجهات الشريكة كلها';
  const doc = (deps) => ({ meta: {}, sections: [
    { key: 'schedule', fields: [{ key: 'activities', columns: cols, value: [[long, '2027-01-01', '2027-01-10', ''], ['تصميم الحل', '2027-01-11', '2027-01-20', deps]] }] },
    { key: 'milestone-register', fields: [{ key: 'milestones', columns: ['المعلم', 'التاريخ'], value: [['اعتماد ميثاق المبادرة من اللجنة التوجيهية العليا', '2027-01-10'], ['إطلاق', '2027-01-20']] }] },
  ] });
  it('الرمز المشتق قصير، والعمود مقصوص بفاصل، والاسم كامل في التلميح', () => {
    const g = V.ganttSvg(V.scheduleModel(doc('ن1')), { today: null });
    expect(g.svg).not.toContain('تشخيصواقع');
    expect(g.svg).toMatch(/<clipPath id="gl-[^"]+"><rect/);
    expect(g.svg).toContain('data-label-col="1"');
    expect(g.svg).toContain(`<title>ن1 · ${long}</title>`);
    // نص التسمية المقتطع ضمن ميزانية العمود (300 بحجم 13)
    const shown = [...g.svg.matchAll(/data-row-label="[^"]+"><title>[^<]*<\/title><text[^>]*><tspan[^>]*>([^<]*)<\/tspan>([^<]*)<\/text>/g)].map((x) => `${x[1]}${x[2]}`);
    for (const t of shown) expect([...t].length).toBeLessThanOrEqual(Math.floor((300 - 24) / (13 * 0.56)) + 2);
    expect(g.stats.linked).toBe(true);
  });
  it('بلا علاقات: linked خاطئ', () => {
    expect(V.ganttStats(V.scheduleModel(doc(''))).linked).toBe(false);
  });
  it('الشاشة الضيقة: مسارات بلا عمود تسمية، وصفوف للعمود الثابت', () => {
    const g = V.ganttSvg(V.scheduleModel(doc('ن1')), { today: null, compact: true, labels: false, width: 760 });
    expect(g.svg).not.toContain('data-label-col');
    expect(g.rows.map((r) => r.code)).toEqual(['ن1', 'ن2', '◆', '◆']);
  });
  it('عنوان المعلم الطويل يُلف على سطرين لا يُقتطع من الحرف 22', () => {
    const r = V.roadmapSvg(V.scheduleModel(doc('')));
    expect(r.svg).toMatch(/data-ms-title="1"><tspan[^>]*>[^<]+<\/tspan><tspan[^>]*dy="14">/);
    expect(r.svg).toContain('اعتماد ميثاق المبادرة');
    expect(r.svg).toContain('العليا');
  });
});
