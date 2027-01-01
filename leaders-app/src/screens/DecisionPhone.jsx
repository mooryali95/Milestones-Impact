// ════════════════════════════════════════════════════════════════
// قرار وثيقة المبادرة على الهاتف: سؤال واحد، ثم المعايير، ثم القرار
// ════════════════════════════════════════════════════════════════
// عرض آخر لنموذج القرار الواحد (shared/ui/DecisionForm.jsx، خاصية view): الحالة والتحقق والإرسال والمسودة والتراجع منه كما هي، فلا قاعدة هنا.
// المعيار يُطوى حين يُقيَّم ويُفتح التالي (CritFolds). والرأي الآلي وتقدير المشارك لا يظهران قبل اكتمال المعايير، كما في الحاسوب.
// ما ينقص المعيار تحت اسمه من بنية الوثيقة وحدها، بلا التقدير الآلي، فلا يميل إليه تقييمه. الأنماط في xp-stage.css (.bl-)
import React, { useEffect, useRef, useState } from 'react';
import { AiPanel, ChangeRequestFields } from '../../../shared/ui/DecisionForm.jsx';
import NoteTemplates from '../../../shared/ui/NoteTemplates.jsx';
import UndoToast from '../../../shared/ui/UndoToast.jsx';
import { gapCriteria } from '../../../shared/ui/gap-panel.js';
import { AI_AR, aiFor } from '../../../supabase/functions/leaders-api/capstone-ai.js';
import { criterionStatus, docScaleAr, PRIORITY_WEIGHT } from '../../../supabase/functions/leaders-api/capstone.js';
import { CRIT_NOTE_MAX, DECISION_FORM_AR as T, EXCEPTIONAL_MIN, NOTE_MAX, withGaps } from '../../../supabase/functions/leaders-api/decision-form.js';
import { SELF_AR, selfLevelAr } from '../../../supabase/functions/leaders-api/doc-loop.js';
import { LEVEL_AR, RUBRIC_LEVEL_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { Row, RowLink } from '../step.jsx';
import { BLIND_SHEET_AR, CritFolds } from './BlindSheet.jsx';

export const DECISION_PHONE_AR = Object.freeze({
  ask: 'ما قرارك؟', done: 'هذا قرارك', change: 'غيّر القرار',
  place: 'موضعه في الوثيقة', addNote: 'أضف ملاحظة', critNote: 'ملاحظتك على هذا المعيار', lacks: 'ينقصه',
  round: (/** @type {number} */ n, /** @type {number} */ all) => `الجولة ${n} من ${all}`,
  type: 'نوع المبادرة', typeWhy: 'كما اختاره المشارك، للسياق وحده ولا يغيّر المعيار.',
  scale: 'كيف تُحسب الدرجة', one: 'ملاحظة على معيار بعينه', written: 'مكتوبة',
});
const P = DECISION_PHONE_AR;

/** ما ينقص المعيار من بنية الوثيقة، ومواضعه فيها بالترتيب: ما ينقص، ثم فصول إطاره. فالفصل الذي لم يُرسم يُتجاوز إلى ما بعده @param {any} r @param {any} ctx */
export function criterionPlace(r, ctx) {
  const c = gapCriteria(ctx?.frameworks).find((x) => x.key === r.key) || r;
  const row = criterionStatus([c], { ...ctx?.signals, scores: null, own: null, ai: null }, 'blind')[0];
  const lacks = (row?.evidence || []).map((e) => ({ section: e.section, field: e.field || null, ...(e.key ? { key: e.key } : {}) }));
  const chapters = (ctx?.signals?.sections || []).filter((x) => x.dimension === c.dimension && !x.draft_hidden).map((x) => ({ section: x.key, field: null }));
  return { gaps: row?.gaps || [], to: [...lacks, ...chapters] };
}

function CritNote({ s, r }) {
  const [asked, setAsked] = useState(false);
  const kept = useRef(false);
  if (String(s.notes[r.key] || '').trim()) kept.current = true;
  if (!asked && !kept.current) return <button type="button" className="link small" disabled={s.disabled || s.locked} onClick={() => setAsked(true)} data-testid="crit-note-add">{P.addNote}</button>;
  return (
    <label className="dz-field dp-note">{P.critNote}
      <textarea rows={2} maxLength={CRIT_NOTE_MAX} disabled={s.disabled || s.locked} value={s.notes[r.key] || ''} autoFocus={asked} onChange={(e) => s.setNotes({ ...s.notes, [r.key]: e.target.value })} data-testid="crit-note" />
    </label>
  );
}

const Self = ({ s }) => (s.selfScores ? (
  <Row id="self" h={3} title={SELF_AR.staff}>
    <p className="bl-fine">{SELF_AR.staffNote}</p>
    <ul className="dp-pairs">{s.rubric.map((r) => selfLevelAr(s.selfScores[r.key]) && <li key={r.key} data-testid="self-level"><span>{r.title}</span><b>{selfLevelAr(s.selfScores[r.key])}</b></li>)}</ul>
  </Row>
) : null);

function Ask({ s, ctx, gaps }) {
  const r = s.round;
  const left = Math.max(0, Number(r?.max || 0) - Number(r?.revisions || 0));
  const counted = r?.kind === 'counted' && left > 0;
  return (<>
    {ctx.cardNote && <p className="alert warn small" role="note" data-card-pending>{ctx.cardNote}</p>}
    {/* جولتان فأكثر: تكفيها القيمة في سطرها. وما دونها يُقال كاملًا قبل الاختيار */}
    {s.roundLine && !(counted && left > 1) && <p className="bl-fine" data-testid="round-line">{s.roundLine}</p>}
    <div className="dp-rows" role="group" aria-label={T.group}>
      {s.decisions.map((k) => <RowLink key={k} title={k === 'return' && s.exceptional ? T.returnExceptional : T[k]} value={k === 'return' && counted ? P.round(Number(r.revisions || 0) + 1, Number(r.max)) : null}
        disabled={s.disabled || !!s.pending} onClick={() => s.pickDecision(k)} data-testid={`decision-${k}`} />)}
    </div>
    {gaps}
    {ctx.type && <Row id="type" h={3} title={P.type} value={ctx.type}><p data-testid="initiative-type-tag">{P.typeWhy}</p></Row>}
  </>);
}

function Rate({ s, ctx, gaps, onJump, full }) {
  const { ai, rubric, scores } = s;
  // سبب لازم: يُفتح سطر الرأي الآلي ويبقى مفتوحًا وهو يُكتب
  const must = useRef(false);
  if (s.revealed && rubric.some((r) => aiFor(ai, r.key, scores[r.key], s.first[r.key])?.needsReason)) must.current = true;
  const before = (r) => {
    const { gaps: lacks } = criterionPlace(r, ctx);
    const about = [r.level && LEVEL_AR[r.level] ? `الوصف لمستوى ${LEVEL_AR[r.level]}` : null, s.priority && r.dimension === s.priority ? `الوزن ×${PRIORITY_WEIGHT}` : null].filter(Boolean);
    return <>{about.length > 0 && <p className="bl-fine">{about.join('، ')}</p>}{lacks.length > 0 && <p className="bl-fine" data-testid="crit-lacks">{P.lacks}: {lacks.slice(0, 2).join('، ')}{lacks.length > 2 ? '…' : ''}</p>}</>;
  };
  const after = (r) => {
    const { to } = criterionPlace(r, ctx);
    return <div className="bl-ways">{onJump && to.length > 0 && <button type="button" className="link small" onClick={() => onJump(to)} data-testid="crit-place">{P.place}</button>}<CritNote s={s} r={r} /></div>;
  };
  return (<>
    <CritFolds rubric={rubric} scores={scores} disabled={s.disabled || s.locked} testid="review-rubric" before={before} after={after}
      onPick={(k, n) => { const i = rubric.findIndex((r) => r.key === k); s.setCur(i); s.setLevel(i, n); }} />
    {!full && ai?.status === 'ready' && <p className="bl-fine" data-testid="ai-hint">{AI_AR.hidden}</p>}
    {(ai?.status === 'pending' || ai?.status === 'failed') && <p className="bl-fine" data-testid="ai-status">{ai.status === 'pending' ? AI_AR.pending : AI_AR.failed}</p>}
    <div className="dp-rows">
      {full && <Self s={s} />}
      {s.revealed && <Row id="ai" h={3} title={AI_AR.title} open={must.current}><AiPanel panel={ai} rubric={rubric} scores={scores} first={s.first} reasons={s.reasons} notes={s.notes} ui={s.ui}
        onReason={(k, v) => s.setReasons((m) => ({ ...m, [k]: v }))} onInsert={(k, x) => s.setNotes((m) => ({ ...m, [k]: withGaps(m[k], x) }))} /></Row>}
      {full && <Row id="note" h={3} title={s.noteLabel} value={String(s.note).trim() ? P.written : null}><textarea ref={s.noteRef} aria-label={s.noteLabel} rows={4} maxLength={NOTE_MAX} disabled={s.disabled || s.locked} value={s.note} onChange={(e) => s.setNote(e.target.value)} data-testid="review-note" /></Row>}
      {gaps}
      <Row id="scale" h={3} title={P.scale}><p data-testid="doc-scale">{docScaleAr()}{s.weightNote ? ` ${s.weightNote}` : ''}</p></Row>
    </div>
  </>);
}

function Back({ s, gaps }) {
  const request = s.decision === 'request';
  return (<>
    <p className="bl-fine">{request ? T.requestHint : T.returnHint}</p>
    {s.roundLine && <p className="bl-fine" data-testid="round-line">{s.roundLine}</p>}
    {request && <ChangeRequestFields chapters={s.changeRequest?.chapters || []} value={s.req} onChange={s.setReq} ui={s.ui} />}
    <label className="dz-field">{s.noteLabel}
      <textarea ref={s.noteRef} rows={5} maxLength={NOTE_MAX} aria-required="true" disabled={s.disabled || s.locked} value={s.note} onChange={(e) => s.setNote(e.target.value)} data-testid="review-note" />
    </label>
    {s.templates && !s.locked && !s.disabled && <NoteTemplates value={s.note} onChange={s.setNote} max={NOTE_MAX} linkClass={s.ui.link} muted={s.ui.muted} />}
    {!request && s.exceptional && <label className="dz-field">{T.exWhy}
      <input maxLength={500} aria-required="true" minLength={EXCEPTIONAL_MIN} disabled={s.disabled || s.locked} value={s.why} onChange={(e) => s.setWhy(e.target.value)} data-testid="exceptional-why" />
    </label>}
    <div className="dp-rows">
      <Row id="crit-notes" h={3} title={P.one}>
        <div data-testid="review-rubric">{s.rubric.map((r) => (
          <Row key={r.key} id={`crit-${r.key}`} h={4} title={r.title} value={String(s.notes[r.key] || '').trim() ? P.written : null}>
            <label className="dz-field">{P.critNote}
              <textarea rows={2} maxLength={CRIT_NOTE_MAX} disabled={s.disabled || s.locked} value={s.notes[r.key] || ''} onChange={(e) => s.setNotes({ ...s.notes, [r.key]: e.target.value })} data-testid="crit-note" />
            </label>
            <ol className="dp-levels" aria-label={T.levels}>{(r.anchors || []).map((a, j) => <li key={j}><b>{RUBRIC_LEVEL_AR[j + 1]}</b> {a}</li>)}</ol>
          </Row>
        ))}</div>
      </Row>
      <Self s={s} />
      {gaps}
    </div>
  </>);
}

/** @param {{ s: any, ctx: any, about?: any, gaps?: any, onJump?: ((t: any) => void)|null }} p s: حالة DecisionForm وأفعاله كاملة. ctx: سياق المراجعة (reviewContext). about: سطر الوثيقة فوق العنوان */
export default function DecisionPhone({ s, ctx, about = null, gaps = null, onJump = null }) {
  const rate = s.decision === 'accept';
  const n = s.rubric.filter((r) => s.scores[r.key]).length;
  const full = rate && n === s.rubric.length;
  const title = useRef(null);
  const was = useRef(s.decision);
  // خطوة جديدة: من أعلاها، والتركيز على عنوانها. والرجوع إلى السؤال كذلك
  useEffect(() => {
    if (was.current === s.decision) return;
    was.current = s.decision;
    const box = title.current?.closest('.bl-on');
    if (box) box.scrollTop = 0;
    title.current?.focus({ preventScroll: true });
  }, [s.decision]);
  const head = !s.decision ? P.ask : rate ? (full ? P.done : BLIND_SHEET_AR.rate) : s.decision === 'return' && s.exceptional ? T.returnExceptional : T[s.decision];
  const off = s.disabled || s.locked || !s.check.ready;
  // شريط الفعل: بعد اكتمال المعايير في الاعتماد، ومن أول الخطوة في الإعادة وطلب التعديل
  const bar = s.pending || s.busy || s.err || full || (s.decision && !rate);
  return (
    <div ref={s.root} className="bl-form dp" aria-label="مراجعة وثيقة المبادرة" data-qbusy={s.busy ? '' : undefined} data-decision={s.decision || ''} data-testid="decision-phone">
      {about && <p className="bl-kind">{about}</p>}
      <div className="bl-rate"><h2 ref={title} tabIndex={-1} data-testid="decision-step">{head}</h2>{rate && !full && <small role="status">{BLIND_SHEET_AR.progress(n, s.rubric.length)}</small>}</div>
      {s.restored && <p className="bl-fine" role="status" data-testid="draft-restored">{T.draftBack} <button type="button" className="link small" disabled={s.locked} onClick={s.reset}>{T.draftClear}</button></p>}
      {!s.decision ? <Ask s={s} ctx={ctx} gaps={gaps} /> : rate ? <Rate s={s} ctx={ctx} gaps={gaps} onJump={onJump} full={full} /> : <Back s={s} gaps={gaps} />}
      {s.decision && <div className="bl-ways dp-foot"><button type="button" className="link small" disabled={s.locked} onClick={() => s.pickDecision(null)} data-testid="decision-change">{P.change}</button></div>}
      {s.decision && <p className="bl-fine">{T.draftOn}</p>}
      <span className="sr-only" aria-live="polite">{s.say}</span>
      {bar && <div className="stp-act">
        {s.err && <p className="alert err small" role="alert">{s.err}</p>}
        {s.progress && s.busy && <p role="status" data-testid="decision-progress">{s.progress}</p>}
        {!s.pending && !s.check.ready && s.check.why && <p className="bl-fine" id={`dz-why-${s.pid}`} data-testid="decision-why">{s.check.why}</p>}
        {s.pending ? <UndoToast kind={s.pending.kind} left={s.pending.left} onUndo={s.undo} onNow={s.sendNow} linkClass={s.ui.link} /> : <>
          <button type="button" className="btn" disabled={off} aria-describedby={!s.check.ready ? `dz-why-${s.pid}` : undefined} onClick={() => s.run(false)} data-testid={s.decision === 'request' ? 'send-request' : 'decision-send'}>{s.busy ? T.wait : s.sendLabel}</button>
          {s.hasNext && !off && <button type="button" className="btn ghost dp-next" onClick={() => s.run(true)} data-testid={`${s.decision}-next`}>{T.next}</button>}
        </>}
      </div>}
    </div>
  );
}
