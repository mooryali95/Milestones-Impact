// ════════════════════════════════════════════════════════════════
// تقرير الفجوات للإدارة في صفحة واحدة (تصور لوحة الفجوات م6): الإطار ← المعيار ← الحالة ← الفجوات
// ════════════════════════════════════════════════════════════════
// من gapView نفسه الذي تعرضه لوحة الإدارة (دور admin: كل الإشارات)، فلا يختلف التقرير عن الشاشة. يُرسم بمكتبة الوثائق (doc.js)
// ويُنزَّل PDF بمسارها الواحد (pdf.js downloadBest). التاريخ بتوقيت الرياض (humanDate)
import { esc, humanDate, section, table, raw } from '../../src/lib/brand/doc.js';
import { DIM_AR, GAP_PANEL_AR, RUBRIC_ONE_AR } from '../../supabase/functions/leaders-api/labels.js';
import { gapSignals, gapView } from './gap-panel.js';

/** الوثيقة { meta, body } للتقرير من رد صفحة المبادرة للإدارة (admin.capstone) @param {any} d @param {Date} [now] */
export function gapReportDoc(d, now = new Date()) {
  const doc = d?.doc || {};
  const m = doc.meta || {};
  const v = gapView(doc.review_levels?.frameworks || [], gapSignals(doc, { scores: d?.review?.scores || doc.review?.scores || null, ai: d?.ai, checks: d?.checks }), 'admin');
  const cols = GAP_PANEL_AR.reportCols.map((label, i) => ({ label, width: ['26%', '16%', '14%', '44%'][i] }));
  const groups = v.groups.map((g) => section(GAP_PANEL_AR.reportEyebrow, `${RUBRIC_ONE_AR.readerBox}: ${DIM_AR[g.dimension] || RUBRIC_ONE_AR.general}`,
    table(cols, g.rows.map((r) => [r.title, `${GAP_PANEL_AR.icon[r.status] || ''} ${r.label}`.trim(), r.basis_ar || '',
      r.gaps.length ? raw(`<ul>${r.gaps.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`) : GAP_PANEL_AR.reportNone]))));
  const head = `<p class="note" data-testid="gap-report-tally">${esc(GAP_PANEL_AR.tally(v.tally))}</p>`;
  const body = section(GAP_PANEL_AR.reportEyebrow, GAP_PANEL_AR.reportTitle, head, GAP_PANEL_AR.reportSub) + (groups.join('') || `<p class="muted">${esc(GAP_PANEL_AR.noCriteria)}</p>`);
  const name = m.initiative || m.participant?.name || '';
  const meta = {
    kind: 'GAP', eyebrow: GAP_PANEL_AR.reportEyebrow, title: GAP_PANEL_AR.reportTitle, subtitle: name, selfFonts: true,
    rows: [[GAP_PANEL_AR.reportRows.initiative, name], [GAP_PANEL_AR.reportRows.leader, m.participant?.name || ''], [GAP_PANEL_AR.reportRows.org, m.org?.name || ''], [GAP_PANEL_AR.reportRows.date, humanDate(now)]].filter(([, x]) => x),
    pdfName: `${GAP_PANEL_AR.reportTitle}${name ? ` - ${name}` : ''}`,
  };
  return { meta, body, tally: v.tally, rows: v.rows };
}
