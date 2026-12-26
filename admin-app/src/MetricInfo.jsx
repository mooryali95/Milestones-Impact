// ════════════════════════════════════════════════════════════════
// قاموس الأرقام في الواجهة (تصور لوحة الإدارة 2026-12-14، المرحلة 1): عرض وحده
// ════════════════════════════════════════════════════════════════
// الاسم والتعريف من METRIC_AR (labels.js) والقيمة من رد الخادم (metrics في admin.overview وadmin.insight وadmin.impact).
// لا عدّ هنا ولا في الشاشات: حارس ذلك single-source.test.js.
import React from 'react';
import { METRIC_AR, METRICS_GLOSSARY_AR as G, SCORECARD_AR } from '../../supabase/functions/leaders-api/labels.js';

export const metricName = (k) => METRIC_AR[k]?.name || k;
export const metricDef = (k) => METRIC_AR[k]?.def || '';
/** القيمة كما ردها الخادم، والمجهول نقطة لا صفر */
export const metricValue = (m, k) => (m && m[k] != null ? m[k] : null);

/** علامة التعريف بجانب الرقم: تلميح بالمؤشر، ونص مقروء لقارئ الشاشة */
export function MetricInfo({ k }) {
  const def = metricDef(k);
  if (!def) return null;
  return <span className="metric-info" role="img" tabIndex={0} title={def} aria-label={`${G.info(metricName(k))}: ${def}`}> ⓘ</span>;
}

/** اسم الرقم وعلامة تعريفه معًا */
export function MetricLabel({ k, label }) {
  return <>{label || metricName(k)}<MetricInfo k={k} /></>;
}

/** «تعريفات الأرقام»: القائمة الواحدة لكل أرقام القاموس. board: ومعها أعمدة «نتائج الدفعات»، فتلميح الرأس لا يصل إليه من يلمس الشاشة */
export function MetricsGlossary({ board = false }) {
  return (
    <details className="metrics-glossary" id="metrics-glossary">
      <summary>{G.open}</summary>
      <p className="la-muted">{G.intro}</p>
      <dl>
        {Object.keys(METRIC_AR).map((k) => (
          <div key={k} data-k={k}><dt>{metricName(k)}</dt><dd>{metricDef(k)}</dd></div>
        ))}
        {board && Object.entries(SCORECARD_AR.defs).map(([k, def]) => (
          <div key={`sc-${k}`} data-k={`sc-${k}`}><dt>{SCORECARD_AR.title}: {SCORECARD_AR.cols[k]}</dt><dd>{def}</dd></div>
        ))}
      </dl>
    </details>
  );
}
