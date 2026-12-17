// ════════════════════════════════════════════════════════════════
// لوحة الفجوات (تصور لوحة الفجوات م4-م5): مكوّن واحد للخبير بجوار الوثيقة وللإدارة في وثيقتها ووضع الفحص
// ════════════════════════════════════════════════════════════════
// الرأس خلاصة الحالات «X مكتمل · Y جزئي · Z فجوة · W لم يُقيَّم» وشريحة «الفجوات فقط»، ثم صندوق معيار لكل إطار (ChapterCriteria)
// بشارة كل معيار وأساسه وفجواته. الحالة من criterionStatus بدور الناظر (gap-panel.js)، فالمستقل لا يرى إلا البنية ودرجته
import React, { useMemo, useState } from 'react';
import ChapterCriteria from './ChapterCriteria.jsx';
import { gapView } from './gap-panel.js';
import { DIM_AR, GAP_PANEL_AR, RUBRIC_ONE_AR } from '../../supabase/functions/leaders-api/labels.js';

/** frameworks: review_levels.frameworks. chapters: review_levels.chapters (عناوين فصول الإطار). signals: gapSignals. role: دور الناظر.
 * onJump: القفزة إلى الدليل في الوثيقة (بلا وثيقة بجوارها تبقى الفجوات نصًا). titles: عناوين الفصول بمفاتيحها */
export default function GapPanel({ frameworks, chapters = [], signals, role = 'viewer', onJump = null, titles = {}, gapsFirst = false, scores = null, assessed = null, pending = RUBRIC_ONE_AR.notAssessed, testid = 'gap-panel', own = null }) {
  const [only, setOnly] = useState(gapsFirst);
  // تقييم الناظر الجاري (قبل الحفظ) يدخل الحالة أساسًا «تقييمك»، ولا يرى غيره شيئًا منه
  const sig = useMemo(() => (own && Object.keys(own).length ? { ...signals, own } : signals), [signals, own]);
  const v = useMemo(() => gapView(frameworks, sig, role), [frameworks, sig, role]);
  if (!v.groups.length) return null;
  const shown = v.groups.map((g) => ({ ...g, criteria: only ? g.criteria.filter((c) => g.rows.find((r) => r.key === c.key)?.status === 'gap') : g.criteria })).filter((g) => g.criteria.length);
  return (
    <div className="stack gap-panel" data-testid={testid} data-role={role}>
      <div className="gap-head">
        <b>{GAP_PANEL_AR.title}</b>
        <span className="gap-tally small" data-testid="gap-tally" role="status">{GAP_PANEL_AR.tally(v.tally)}</span>
        <button type="button" className={`gap-filter${only ? ' on' : ''}`} aria-pressed={only} data-testid="gap-only" onClick={() => setOnly((x) => !x)}>{GAP_PANEL_AR.gapsOnly}</button>
      </div>
      {only && !shown.length && <p className="small muted la-muted" data-testid="gap-none">{GAP_PANEL_AR.noGaps}</p>}
      {shown.map((g) => {
        const names = (chapters || []).filter((c) => c.dimension === g.dimension).map((c) => c.title).filter(Boolean);
        const dim = DIM_AR[g.dimension] || RUBRIC_ONE_AR.general;
        const status = Object.fromEntries(g.rows.map((r) => [r.key, r]));
        return <ChapterCriteria key={g.dimension} criteria={g.criteria} scores={scores} assessed={assessed} testid="chapter-criteria" pending={pending} status={status} onJump={onJump} titles={titles} own={own}
          title={`${RUBRIC_ONE_AR.readerBox}: ${dim}${names.length ? ` (${names.join('، ')})` : ''}`} />;
      })}
    </div>
  );
}
