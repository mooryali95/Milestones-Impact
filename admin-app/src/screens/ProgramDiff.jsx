import React from 'react';

/** معالم وقواعد تقييم تغيّرت (versionDiff على الخادم)، بصفوف القائمة نفسها. الخادم الأقدم لا يرسلهما */
export const rulesRows = (diff) => [['معالم أُضيفت', diff.milestones?.added], ['معالم حُذفت أو أُوقفت', diff.milestones?.removed], ['معالم تغيّرت', diff.milestones?.changed],
  ['قواعد التقييم', (diff.rules || []).map((title) => ({ title }))]];
/** هل في الفرق شيء؟ */
export const diffHas = (diff) => [diff, diff?.stages, diff?.milestones].some((d) => ['added', 'removed', 'changed'].some((k) => d?.[k]?.length)) || !!diff?.rules?.length;

// الفرق في المتطلبات ثم في المراحل (programDiff)، والخادم قبل حقل المراحل يُقرأ بمتطلباته وحدها
export default function DiffList({ diff }) {
  const st = diff.stages || { added: [], removed: [], changed: [] };
  const rows = [['أُضيف', diff.added], ['حُذف', diff.removed], ['تغيّر', diff.changed],
    ['مراحل أُضيفت', st.added], ['مراحل حُذفت أو أُوقفت', st.removed], ['مراحل تغيّرت', st.changed], ...rulesRows(diff)].filter(([, l]) => l?.length);
  if (!rows.length) return <p className="la-muted">لا فرق في المتطلبات ولا المراحل ولا المعالم ولا قواعد التقييم.</p>;
  return (
    <ul className="la-diff">
      {rows.map(([t, l]) => <li key={t}><b>{t}:</b> {l.map((x) => x.title || x.code || x.key).join('، ')}</li>)}
    </ul>
  );
}
