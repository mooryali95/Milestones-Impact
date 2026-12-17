// «معيار هذا الفصل لمستواه» (المعيار مصدرًا واحدًا، الخيار أ): للقراءة وحدها في قارئ الفصل للإدارة ولوحة الخبير.
// المعايير من الخادم (levelCriteria بالمعيار النافذ للدفعة، effectiveRubric)، والدرجة الحالية من القرار الرسمي إن وُجد. لا قاعدة هنا
import React from 'react';
import { GAP_PANEL_AR, RUBRIC_ONE_AR } from '../../supabase/functions/leaders-api/labels.js';
import { RUBRIC_LEVEL_NAMES_AR, RUBRIC_MAX } from '../../supabase/functions/leaders-api/capstone.js';

/** المعيار الذي قُيِّمت به الدرجة يطابق هذا المعيار؟ بلا معيار محفوظ يُعد مطابقًا (السلوك السابق) @param {any} r @param {any[]|null} assessed */
export const sameCriterion = (r, assessed) => !Array.isArray(assessed) || !assessed.length || assessed.some((x) => x?.key === r.key && x?.title === r.title);
/** criteria: [{ key, title, anchors?, anchor? }]، scores: درجات القرار الرسمي أو null، assessed: المعيار الذي قُيِّمت به (doc.rubric)،
 * فلا تُنسب درجة إلى معيار تغيّر بعدها. title: عنوان اختياري فوق الصندوق. pending: سطر ما لم يُقيَّم؛ للخبير المستقل
 * «تقييمك يظهر بعد الحفظ» (لا يرى درجات سابقة، قرار المالك)، وللإدارة «لم يُقيَّم بعد» */
/** شارة حالة المعيار (لوحة الفجوات م4): أيقونة ونص، لا لون وحده @param {{ row: any }} p */
export function CriterionChip({ row }) {
  if (!row) return null;
  return <span className={`gap-chip gap-${row.status}`} data-testid="criterion-status" data-status={row.status}><span aria-hidden="true">{GAP_PANEL_AR.icon[row.status] || '○'}</span> {row.label}</span>;
}

/** ما ينقص المعيار: الفجوات نصًا، وكل حقل ناقص رابط يقفز إلى موضعه في الوثيقة (onJump) إن وُجدت الوثيقة بجوارها */
export function CriterionGaps({ row, onJump = null, titles = {} }) {
  if (!row?.gaps?.length) return null;
  const linked = new Map((row.evidence || []).map((e) => [`${titles[e.section] || e.section}: ${e.field}`, e]));
  return (
    <ul className="gap-list small" data-testid="criterion-gaps">{row.gaps.map((g, i) => {
      const e = linked.get(g);
      return <li key={i}>{e && onJump
        ? <button type="button" className="link small gap-jump" data-testid="gap-jump" data-section={e.section} onClick={() => onJump(e)} aria-label={GAP_PANEL_AR.jump(titles[e.section] || e.section, e.field)}>{g}</button>
        : g}</li>;
    })}</ul>
  );
}

/** status: حالة كل معيار بمفتاحه (criterionStatus)، فتظهر الشارة والأساس والفجوات. onJump وtitles لروابط الأدلة */
export default function ChapterCriteria({ criteria, scores = null, assessed = null, title = RUBRIC_ONE_AR.readerBox, testid = 'chapter-criteria', pending = RUBRIC_ONE_AR.notAssessed, status = null, onJump = null, titles = {} }) {
  const list = Array.isArray(criteria) ? criteria : [];
  if (!list.length) return null;
  return (
    <aside className="la-card chapter-criteria" data-testid={testid} aria-label={title} style={{ maxWidth: '100%', overflowWrap: 'anywhere' }}>
      <h5>{title}</h5>
      <ul className="stack">{list.map((r) => {
        const anchors = Array.isArray(r.anchors) && r.anchors.length ? r.anchors : r.anchor ? [r.anchor] : [];
        const n = Number(scores?.[r.key]);
        const valid = n >= 1 && n <= RUBRIC_MAX;
        const scored = valid && sameCriterion(r, assessed);
        const prior = !scored && scores && Array.isArray(assessed) && assessed.length > 0;
        return (
          <li key={r.key} data-key={r.key} data-status={status?.[r.key]?.status}>
            <b>{r.title}</b>{status?.[r.key] && <> <CriterionChip row={status[r.key]} /></>}
            {anchors.length > 0 && <ol className="small">{anchors.map((a, i) => (
              <li key={i} value={anchors.length === 1 ? RUBRIC_MAX : i + 1}><small className="la-muted">{RUBRIC_LEVEL_NAMES_AR[anchors.length === 1 ? RUBRIC_MAX - 1 : i]}:</small> {a}</li>
            ))}</ol>}
            <small className="la-muted" data-testid="criteria-feeds">{RUBRIC_ONE_AR.feedsInto(r.title)} · {scored ? RUBRIC_ONE_AR.current(n, RUBRIC_MAX) : prior ? RUBRIC_ONE_AR.priorRubric : pending}{status?.[r.key] ? ` · ${GAP_PANEL_AR.basis(status[r.key].basis_ar)}` : ''}</small>
            {status?.[r.key] && <CriterionGaps row={status[r.key]} onJump={onJump} titles={titles} />}
          </li>
        );
      })}</ul>
    </aside>
  );
}
