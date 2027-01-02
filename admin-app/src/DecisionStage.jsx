// ════════════════════════════════════════════════════════════════
// شاشة التقييم في صفحة المبادرة (التصميم المعتمد 2026-12-24): سطر لكل بُعد، وشريط بأربع درجات، والفعل تحتها
// ════════════════════════════════════════════════════════════════
// عرض آخر لنموذج القرار الواحد (shared/ui/DecisionForm.jsx، خاصية view): الحالة والتحقق والإرسال والمسودة والاختصارات منه كما هي.
// التقييم يظهر أولًا، والإعادة وطلب التعديل فعلان بجوار الاعتماد يفتحان ملاحظتيهما، ويعودان إلى التقييم بلا ضياع ما كُتب.
import React, { useEffect, useRef, useState } from 'react';
import { Acts, useInQueue } from './DecisionBar.jsx';
import { ActionError } from './ui.jsx';
import { AiPanel, ChangeRequestFields } from '../../shared/ui/DecisionForm.jsx';
import { useRadioKeys } from '../../shared/ui/RubricLevels.jsx';
import NoteTemplates from '../../shared/ui/NoteTemplates.jsx';
import { AI_AR } from '../../supabase/functions/leaders-api/capstone-ai.js';
import { docScaleAr, PRIORITY_WEIGHT } from '../../supabase/functions/leaders-api/capstone.js';
import { SELF_AR, selfLevelAr } from '../../supabase/functions/leaders-api/doc-loop.js';
import { countAr, LEVEL_AR, RUBRIC_LEVEL_AR, XP_KEYS_AR } from '../../supabase/functions/leaders-api/labels.js';
import { CRIT_NOTE_MAX, DECISION_FORM_AR as T, DECISION_KEYS_AR, EXCEPTIONAL_MIN, NOTE_MAX, withGaps } from '../../supabase/functions/leaders-api/decision-form.js';

/** ما بقي قبل الاعتماد، بكلمات قليلة */
export const leftAr = (n) => `قيّم ${n === 1 ? 'بُعدًا واحدًا' : n === 2 ? 'بُعدين' : countAr(n, 'بُعد', 'بُعدان', 'أبعاد', 'بُعدًا')} لتعتمد`;

// الشريط: أربع درجات باتجاه القراءة. المختارة داكنة، وما دونها أفتح، واسمها وحده تحتها. وقبل الاختيار أسماء الأربع
export function Levels({ r, value, disabled, onPick, nameOf = null }) {
  const anchors = r.anchors || [];
  const keys = useRadioKeys(anchors.length, value ? value - 1 : -1, (i) => onPick(i + 1));
  return (
    <div className={`cdz-bar${value ? ' is-set' : ''}`} role="radiogroup" aria-label={r.title} onKeyDown={keys} data-testid="rubric-levels" style={{ '--n': anchors.length }}>
      {anchors.map((a, i) => {
        const n = i + 1;
        return (
          <button key={n} type="button" role="radio" aria-checked={value === n} disabled={disabled} tabIndex={value === n || (!value && i === 0) ? 0 : -1} title={a}
            aria-label={nameOf ? nameOf(n) : `${n}. ${RUBRIC_LEVEL_AR[n] || ''}: ${a}`} className={value === n ? 'is-on' : value > n ? 'is-under' : undefined} onClick={() => onPick(n)}>
            <i /><span>{RUBRIC_LEVEL_AR[n]}</span>
          </button>
        );
      })}
    </div>
  );
}

// حقل يُفتح بطلب: زر هادئ حتى يُضغط أو يصل إليه نص (مسودة أو فجوات أُدرجت). وما فُتح يبقى مفتوحًا ولو مُسح نصه
function Expand({ label, value, children }) {
  const [asked, setAsked] = useState(false);
  const kept = useRef(false);
  if (String(value || '').trim()) kept.current = true;
  if (asked || kept.current) return children(asked);
  return <button type="button" className="stg-act quiet" onClick={() => setAsked(true)}>{label}</button>;
}

function CritNote({ x, r, focus }) {
  return (
    <textarea className="la-input" rows={2} maxLength={CRIT_NOTE_MAX} disabled={x.disabled || x.locked} value={x.notes[r.key] || ''} autoFocus={focus} data-testid="crit-note"
      aria-label={`${T.critNote}: ${r.title}`} placeholder="ملاحظتك على هذا البُعد، تصل المشارك" onChange={(e) => x.setNotes({ ...x.notes, [r.key]: e.target.value })} />
  );
}

function Rate({ x }) {
  const [words, setWords] = useState(false);
  const done = x.rubric.filter((r) => x.scores[r.key]).length;
  const lvl = x.rubric.find((r) => r.level && LEVEL_AR[r.level])?.level;
  return (<>
    <div className="stg-h cdz-h">
      <h2>تقييمك <small>{done} من {x.rubric.length}</small></h2>
      <button type="button" className="stg-act quiet" aria-expanded={words} onClick={() => setWords((v) => !v)} data-testid="rubric-words">{words ? 'أخفِ وصف الدرجات' : 'وصف الدرجات'}</button>
    </div>
    {words && <p className="stg-note" data-testid="doc-scale">{docScaleAr()}{x.weightNote ? ` ${x.weightNote}` : ''}{lvl ? ` الوصف مكتوب لمستوى المشارك (${LEVEL_AR[lvl]}).` : ''}</p>}
    <ol className="cdz-list" data-testid="review-rubric" aria-label="تقديرك بالمعيار">
      {x.rubric.map((r, i) => {
        const v = x.scores[r.key] || null;
        const self = x.selfScores && selfLevelAr(x.selfScores[r.key]);
        return (
          <li key={r.key} ref={(el) => { x.critRefs.current[i] = el; }} onFocusCapture={() => x.setCur(i)}>
            <div className="cdz-t">
              <h3>{r.title}{x.priority && r.dimension === x.priority && <small title={`وزن هذا البُعد مضاعف ×${PRIORITY_WEIGHT}`}>وزنه ×{PRIORITY_WEIGHT}</small>}</h3>
              <p>{v ? r.anchors?.[v - 1] : 'لم يُقيَّم بعد'}</p>
              {self && <p title={SELF_AR.staffNote} data-testid="self-level">{SELF_AR.staffShort}: {self}</p>}
            </div>
            <Levels r={r} value={v} disabled={x.disabled || x.locked} onPick={(n) => { x.setCur(i); x.setLevel(i, n); }} />
            {words && <ol className="cdz-words">{(r.anchors || []).map((a, j) => <li key={j} className={v === j + 1 ? 'is-on' : undefined}><b>{RUBRIC_LEVEL_AR[j + 1]}</b>{a}</li>)}</ol>}
            {(v || words || x.notes[r.key]) && <div className="cdz-note"><Expand label="أضف ملاحظة" value={x.notes[r.key]}>{(f) => <CritNote x={x} r={r} focus={f} />}</Expand></div>}
          </li>
        );
      })}
    </ol>
    {x.ai?.status === 'ready' && !x.revealed && <p className="stg-note" data-testid="ai-hint">{AI_AR.hidden}</p>}
    {(x.ai?.status === 'pending' || x.ai?.status === 'failed') && <p className="stg-note" data-testid="ai-status">{x.ai.status === 'pending' ? AI_AR.pending : AI_AR.failed}</p>}
    {x.revealed && <AiPanel panel={x.ai} rubric={x.rubric} scores={x.scores} first={x.first} reasons={x.reasons} notes={x.notes} ui={x.ui}
      onReason={(k, v) => x.setReasons((m) => ({ ...m, [k]: v }))} onInsert={(k, gaps) => x.setNotes((m) => ({ ...m, [k]: withGaps(m[k], gaps) }))} />}
    <div className="cdz-sum">
      <Expand label="أضف خلاصتك للمشارك" value={x.note}>{(f) => <label className="cdz-field">{x.noteLabel}
        <textarea ref={x.noteRef} className="la-input" rows={3} maxLength={NOTE_MAX} disabled={x.disabled || x.locked} value={x.note} autoFocus={f} onChange={(e) => x.setNote(e.target.value)} data-testid="review-note" /></label>}</Expand>
      {x.acceptExtra}
    </div>
  </>);
}

function Back({ x }) {
  const request = x.decision === 'request';
  return (<>
    <h2>{request ? T.request : x.exceptional ? T.returnExceptional : 'أعدها بملاحظات'}</h2>
    <p className="stg-m">{request ? T.requestHint : T.returnHint}{x.roundLine && <span data-testid="round-line">. {x.roundLine}</span>}</p>
    {request && <ChangeRequestFields chapters={x.changeRequest?.chapters || []} value={x.req} onChange={x.setReq} ui={x.ui} />}
    <label className="cdz-field">{x.noteLabel}
      <textarea ref={x.noteRef} className="la-input" rows={4} maxLength={NOTE_MAX} aria-required="true" disabled={x.disabled || x.locked} value={x.note} onChange={(e) => x.setNote(e.target.value)} data-testid="review-note" />
    </label>
    {x.templates && !x.locked && !x.disabled && <NoteTemplates value={x.note} onChange={x.setNote} max={NOTE_MAX} linkClass={x.ui.link} muted={x.ui.muted} />}
    {!request && x.exceptional && <label className="cdz-field">{T.exWhy}
      <input className="la-input" maxLength={500} aria-required="true" minLength={EXCEPTIONAL_MIN} disabled={x.disabled || x.locked} value={x.why} onChange={(e) => x.setWhy(e.target.value)} data-testid="exceptional-why" />
    </label>}
    <h3 className="cdz-by">ملاحظة على بُعد بعينه <small>اختيارية</small></h3>
    <ol className="cdz-notes" data-testid="review-rubric" aria-label={T.critNotes}>
      {x.rubric.map((r, i) => (
        <li key={r.key} ref={(el) => { x.critRefs.current[i] = el; }} onFocusCapture={() => x.setCur(i)}>
          <b>{r.title}</b><div><Expand label="أضف ملاحظة" value={x.notes[r.key]}>{(f) => <CritNote x={x} r={r} focus={f} />}</Expand></div>
          <details className="dz-anchors"><summary>وصف الدرجات</summary><ol>{(r.anchors || []).map((a, j) => <li key={j}><b>{RUBRIC_LEVEL_AR[j + 1]}</b>: {a}</li>)}</ol></details>
        </li>
      ))}
    </ol>
  </>);
}

/** @param {any} x حالة DecisionForm وأفعاله كاملة */
export default function DecisionStage(x) {
  const rate = x.decision === 'accept';
  const missing = rate ? x.rubric.filter((r) => !x.scores[r.key]).length : 0;
  const off = x.disabled || x.locked;
  // من يقرأ فقط في الطابور: الشريط يقول إنه عرض، فلا أزرار معطلة فوقه
  const queued = useInQueue();
  // الذهبي للقرار حين يصير ممكنًا. label: اسمه في رأس الصفحة لبقية الأقسام، وsend: زره هنا ذهبي
  const send = !x.disabled && x.check.ready;
  const label = !x.disabled && (send || (rate && !missing)) ? x.sendLabel : null;
  const { onReady } = x;
  useEffect(() => { onReady?.({ label, send }); }, [onReady, label, send]);
  useEffect(() => () => onReady?.(null), [onReady]);
  const go = (k) => {
    x.pickDecision(k);
    if (k) setTimeout(() => x.noteRef.current?.focus?.(), 0);
  };
  return (
    <section ref={x.root} className="cdz" aria-label="مراجعة وثيقة المبادرة" data-decision={x.decision} data-qbusy={x.busy ? '' : undefined} onKeyDown={x.onKeyDown}>
      {x.top}
      {(x.restored || x.older) && <p className="stg-note" role="status" data-testid="draft-restored">{x.older ? T.draftOld : T.draftBack}. <button type="button" className="stg-act" onClick={x.reset}>{T.draftClear}</button></p>}
      {rate ? <Rate x={x} /> : <Back x={x} />}
      {x.progress && x.busy && <p className="stg-m" role="status" data-testid="decision-progress">{x.progress}</p>}
      {x.err && <p className="stg-late" role="alert">{x.err}</p>}
      <ActionError lead="لم يصل قرارك" message={x.unsent && `${x.unsent.replace(/[.\s]+$/, '')}. ما كتبته محفوظ، أرسله مرة أخرى`} />
      {!(queued && x.disabled) && <Acts className="cdz-acts">
        {!x.check.ready && x.check.why && <p id={`dz-why-${x.pid}`} data-testid="decision-why">{missing ? leftAr(missing) : x.check.why}</p>}
        <button type="button" className={send ? 'stg-go' : 'stg-do'} disabled={off || !x.check.ready} aria-keyshortcuts="Control+Enter" aria-describedby={!x.check.ready ? `dz-why-${x.pid}` : undefined}
          onClick={() => x.run(false)} data-testid={x.decision === 'request' ? 'send-request' : 'decision-send'}>{x.busy && x.busy !== 'next' ? T.wait : x.sendLabel}</button>
        {x.hasNext && x.check.ready && <button type="button" className="stg-act" disabled={off} onClick={() => x.run(true)} data-testid={`${x.decision}-next`}>{x.busy === 'next' ? T.wait : T.next}</button>}
        {rate ? <>
          <button type="button" className="stg-act" disabled={off} aria-keyshortcuts="R" onClick={() => go('return')} data-testid="decision-return">{x.exceptional ? T.returnExceptional : 'أعدها بملاحظات'}</button>
          {x.decisions.includes('request') && <button type="button" className="stg-act quiet" disabled={off} onClick={() => go('request')} data-testid="decision-request">اطلب تعديل فصول</button>}
        </> : <button type="button" className="stg-act quiet" disabled={off} aria-keyshortcuts="A" onClick={() => go(null)} data-testid="decision-accept">ارجع إلى التقييم</button>}
        {x.keys && <button type="button" className="stg-act quiet cdz-keys" aria-expanded={x.help} aria-keyshortcuts="?" onClick={() => x.setHelp((h) => !h)}>{T.keysOpen}</button>}
      </Acts>}
      {x.help && x.keys && <div role="dialog" aria-label={T.keysTitle} className="cdz-help" data-testid="decision-keys-dialog" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); x.setHelp(false); } }}>
        <dl data-testid="decision-keys">{DECISION_KEYS_AR.map(([k, v]) => <React.Fragment key={k}><dt><kbd>{k}</kbd></dt><dd>{v}</dd></React.Fragment>)}</dl>
        <p className="stg-note">{T.draftOn}</p>
        <button type="button" className="stg-act" onClick={() => x.setHelp(false)}>{XP_KEYS_AR.close}</button>
      </div>}
      <span className="sr-only" aria-live="polite">{x.say}</span>
    </section>
  );
}
