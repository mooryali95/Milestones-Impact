// ════════════════════════════════════════════════════════════════
// مكوّن القرار الواحد للمستشار والإدارة (تقرير خبراء الوثيقة، المرحلة 3)
// ════════════════════════════════════════════════════════════════
// قرار الوثيقة نفسه أيًا كان صاحبه، فيُبنى مرة: القرارات الثلاثة ببطاقات ملونة بمعناها ولا قرار مختار سلفًا، وما بقي من جولات
// التحسين قبل الاختيار، ووصف المستويات ظاهرًا لكل بُعد، وملاحظة لكل بُعد في القرارات الثلاثة، والرأي الآلي مجمّعًا بعد اكتمال
// التقدير، والتأكيد بملخص، و«قرر ثم التالي»، ومسودة في الجلسة، واختصارات لوحة المفاتيح. المنطق والنصوص في decision-form.js.
// الفروق بين الدورين تأتي من الخاصيات: ما يُرسل وكيف (submit)، والتأكيد (confirm)، وأصناف الواجهة (ui) كما في HallControl،
// وما تضيفه الإدارة عند القبول (الاعتماد دون تأييد الراعي) عبر acceptExtra وacceptBody وacceptBlocked.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { addDays, CHANGE_REQUEST_AR, DUE_DEFAULT_DAYS, DUE_MAX_DAYS } from '../../supabase/functions/leaders-api/capstone-change-request.js';
import { acceptAskAr, DECISION_ASK_AR, docScaleAr, PRIORITY_WEIGHT } from '../../supabase/functions/leaders-api/capstone.js';
import { AI_AR, AI_CONFIDENCE_AR, AI_REASON_MAX, aiFor, aiRevealed, pinFirst } from '../../supabase/functions/leaders-api/capstone-ai.js';
import { LEVEL_AR, RUBRIC_LEVEL_AR } from '../../supabase/functions/leaders-api/labels.js';
import {
  arrowStep, CRIT_NOTE_MAX, DECISION_FORM_AR as T, DECISION_KEYS_AR, decisionBody, decisionCheck, decisionKey, decisionLinesAr,
  draftKey, draftWorth, EXCEPTIONAL_MIN, exceptionalOnly, NOTE_MAX, packDraft, roundLineAr, unpackDraft, withGaps,
} from '../../supabase/functions/leaders-api/decision-form.js';

// أصناف تطبيق القادة افتراضًا، ولوحة الإدارة تمرر أصنافها (DECISION_UI_ADMIN)
export const DECISION_UI_APP = { btn: 'btn sm', ghost: 'btn ghost sm', link: 'link small', input: 'input', muted: 'muted', chip: 'chip', chipWarn: 'chip warn', warn: 'alert warn small', err: 'alert err small', ok: 'alert ok small' };
export const DECISION_UI_ADMIN = { btn: 'btn-sm primary', ghost: 'btn-sm ghost', link: 'la-link', input: 'la-input', muted: 'la-muted', chip: 'la-chip', chipWarn: 'la-chip warn', warn: 'la-warn', err: 'la-err', ok: 'la-muted' };

const todayIso = () => new Date().toISOString().slice(0, 10);
export const emptyRequest = () => ({ scope: 'chapters', chapters: [], chapter_notes: {}, due_date: addDays(todayIso(), DUE_DEFAULT_DAYS) });
const rtlOf = (el) => { try { return getComputedStyle(el).direction !== 'ltr'; } catch { return true; } };
const store = () => { try { return typeof sessionStorage === 'undefined' ? null : sessionStorage; } catch { return null; } };

// مجموعة اختيار بالأسهم (roving tabindex): محطة تبويب واحدة، والأسهم باتجاه الصفحة تنقل وتختار كما في أزرار الراديو الأصلية
function useRadioKeys(count, index, choose) {
  return (e) => {
    const step = arrowStep(e.key, rtlOf(e.currentTarget));
    if (!step) return;
    e.preventDefault();
    const at = index < 0 ? 0 : index;
    const to = step === 'first' ? 0 : step === 'last' ? count - 1 : (at + step + count) % count;
    choose(to);
    const btn = e.currentTarget.querySelectorAll('[role="radio"]')[to];
    btn?.focus();
  };
}

// طلب التعديل: النطاق والفصول وملاحظة كل فصل والموعد. الخلاصة سببه، والخادم يتحقق من كل شيء (cleanChangeRequest)
export function ChangeRequestFields({ chapters, value: q, onChange, ui = DECISION_UI_APP }) {
  const set = (x) => onChange({ ...q, ...x });
  const toggle = (k) => set({ chapters: q.chapters.includes(k) ? q.chapters.filter((x) => x !== k) : [...q.chapters, k] });
  const shown = q.scope === 'whole' ? [] : chapters.filter((ch) => q.chapters.includes(ch.key));
  const scopes = ['chapters', 'whole'];
  const keys = useRadioKeys(scopes.length, scopes.indexOf(q.scope), (i) => set({ scope: scopes[i] }));
  return (
    <fieldset className="dz-request" data-testid="change-request-fields">
      <legend><b>{CHANGE_REQUEST_AR.scope}</b></legend>
      <div className="dz-seg" role="radiogroup" aria-label={CHANGE_REQUEST_AR.scope} onKeyDown={keys}>
        {scopes.map((k) => (
          <button key={k} type="button" role="radio" aria-checked={q.scope === k} tabIndex={q.scope === k ? 0 : -1} className={q.scope === k ? 'on' : ''} onClick={() => set({ scope: k })}>{CHANGE_REQUEST_AR[k]}</button>
        ))}
      </div>
      {q.scope === 'chapters' && (
        <div className="dz-checks">{chapters.map((ch) => (
          <label key={ch.key}><input type="checkbox" checked={q.chapters.includes(ch.key)} onChange={() => toggle(ch.key)} /> {ch.title}</label>
        ))}</div>
      )}
      {shown.map((ch) => (
        <label key={ch.key} className="dz-field">{ch.title}: {CHANGE_REQUEST_AR.chapterNote}
          <textarea className={ui.input} rows={2} maxLength={CRIT_NOTE_MAX} value={q.chapter_notes[ch.key] || ''} onChange={(e) => set({ chapter_notes: { ...q.chapter_notes, [ch.key]: e.target.value } })} />
        </label>
      ))}
      <label className="dz-field">{CHANGE_REQUEST_AR.due}
        <input className={ui.input} type="date" min={addDays(todayIso(), 1)} max={addDays(todayIso(), DUE_MAX_DAYS)} value={q.due_date} onChange={(e) => set({ due_date: e.target.value })} data-testid="change-request-due" />
      </label>
    </fieldset>
  );
}

// مستويات بُعد واحد بوصفها ظاهرًا: بطاقة لكل مستوى، والمختار مميز، والأسهم تنقل بينها. يُصدَّر للرأي الثاني وتقييم خط الأساس
export function RubricLevels({ r, value, onPick, disabled }) {
  const anchors = r.anchors || [];
  const keys = useRadioKeys(anchors.length, value ? value - 1 : -1, (i) => onPick(i + 1));
  return (
    <div className="dz-levels" role="radiogroup" aria-label={r.title} onKeyDown={keys} data-testid="rubric-levels">
      {anchors.map((a, i) => {
        const on = value === i + 1;
        return (
          <button key={i} type="button" role="radio" aria-checked={on} disabled={disabled} tabIndex={on || (!value && i === 0) ? 0 : -1} className={on ? 'on' : ''} onClick={() => onPick(i + 1)}>
            <b>{i + 1}. {RUBRIC_LEVEL_AR[i + 1] || ''}</b><span>{a}</span>
          </button>
        );
      })}
    </div>
  );
}

// الرأي الآلي لكل الأبعاد معًا بعد اكتمال التقدير: المستوى والثقة والشواهد والفجوات، وسطر سبب لاختلاف بمستويين أو أكثر،
// وإدراج الفجوات في ملاحظة البعد مسودة يحررها المراجع. لا يصل المشارك منه إلا ما أبقاه المراجع في ملاحظته
function AiPanel({ panel, rubric, scores, first, reasons, onReason, notes, onInsert, ui }) {
  const [done, setDone] = useState('');
  const rows = rubric.map((r) => ({ r, x: aiFor(panel, r.key, scores[r.key], first[r.key]) })).filter((y) => y.x);
  if (!rows.length) return null;
  return (
    <section className="dz-ai" aria-label={T.aiTitle} data-testid="ai-panel">
      <h4>{T.aiTitle}</h4>
      <p className={`${ui.muted} small`}>{AI_AR.note}</p>
      {done && <p className={ui.ok} role="status">{done}</p>}
      {rows.map(({ r, x }) => (
        <div key={r.key} className="dz-ai-row" data-testid="ai-criterion">
          <p><b>{r.title}</b> · {AI_AR.level}: <b>{x.level_ar}</b> · {AI_AR.confidence}: {AI_CONFIDENCE_AR[x.confidence] || ''}
            {x.chip ? <span className={ui.chipWarn}> {x.chip}</span> : null}</p>
          <details>
            <summary className="small">{AI_AR.evidence}{x.gaps.length ? ` و${AI_AR.gaps}` : ''}</summary>
            {x.evidence.length ? <ul className="small">{x.evidence.map((e, i) => <li key={i} className={ui.muted}>«{e}»</li>)}</ul> : <p className={`${ui.muted} small`}>{AI_AR.noEvidence}</p>}
            {!!x.gaps.length && <><b className="small">{AI_AR.gaps}</b><ul className="small">{x.gaps.map((g, i) => <li key={i}>{g}</li>)}</ul></>}
          </details>
          {!!x.gaps.length && <button type="button" className={ui.link} disabled={withGaps(notes[r.key], x.gaps) === String(notes[r.key] || '')} onClick={() => { onInsert(r.key, x.gaps); setDone(T.aiInserted); }} data-testid="ai-insert">{T.aiInsert}</button>}
          {x.needsReason && <input className={ui.input} maxLength={AI_REASON_MAX} placeholder={AI_AR.reason} aria-label={`${AI_AR.reason}: ${r.title}`} value={reasons[r.key] || ''} onChange={(e) => onReason(r.key, e.target.value)} data-testid="ai-reason" />}
        </div>
      ))}
    </section>
  );
}

/**
 * @param {object} p
 * @param {'admin'|'expert'} p.role
 * @param {string} p.pid
 * @param {any[]} p.rubric
 * @param {string|null} [p.priority]
 * @param {any} [p.ai]
 * @param {{ kind?: string|null, revisions?: number, max?: number }|null} [p.round]
 * @param {{ enabled?: boolean, chapters?: any[] }|null} [p.changeRequest]
 * @param {(body: any) => Promise<any>} p.submit
 * @param {(ask: string, o: any) => Promise<boolean>} p.confirm
 * @param {(r: any, o: { decision: string, andNext: boolean }) => void} p.onDone
 */
export default function DecisionForm({
  role, pid, rubric = [], priority = null, ai = null, round = null, changeRequest = null, submit, confirm, onDone, onStale = null, onFailed = null,
  hasNext = false, disabled = false, ui = DECISION_UI_APP, initial = null, top = null, onClose = null, globalKeys = false, onNextDoc = null,
  inlineErrors = true, endorse = false, acceptAsk = null, acceptLabel = null, acceptExtra = null, acceptBody = null, acceptBlocked = null, weightNote = null,
}) {
  const key = draftKey(role, pid);
  const saved = useMemo(() => unpackDraft(store()?.getItem(key) ?? null, rubric), [key, rubric.map((r) => r.key).join(',')]);
  const seed = saved || {};
  const [decision, setDecision] = useState(seed.decision || null);
  const [scores, setScores] = useState(() => seed.scores || { ...(initial?.scores || {}) });
  const [notes, setNotes] = useState(() => seed.notes || { ...(initial?.notes || {}) });
  const [note, setNote] = useState(() => seed.note ?? (initial?.note || ''));
  const [why, setWhy] = useState(seed.why || '');
  const [reasons, setReasons] = useState(seed.reasons || {});
  const [first, setFirst] = useState(seed.first || {});
  const [req, setReq] = useState(() => seed.req || emptyRequest());
  const [restored, setRestored] = useState(!!saved);
  const [exForced, setExForced] = useState(false);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [help, setHelp] = useState(false);
  const [cur, setCur] = useState(0);
  const [say, setSay] = useState('');
  const root = useRef(null);
  const critRefs = useRef([]);

  const exceptional = exceptionalOnly(round) || exForced;
  const canRequest = !!changeRequest?.enabled && !exceptional;
  const decisions = ['accept', 'return', ...(canRequest ? ['request'] : [])];
  // الاختيار الأول أمام الرأي الآلي: يُثبَّت مرة لحظة كشفه مجمّعًا (pinFirst)، ويُرسل مع القبول
  useEffect(() => { setFirst((f) => pinFirst(ai, scores, f)); }, [ai, scores]);
  const revealed = decision === 'accept' && aiRevealed(ai, scores);
  const state = { decision, rubric, scores, notes, note, exceptional, why, req, ai, reasons, first };
  const check = decisionCheck({ ...state, blocked: decision === 'accept' ? acceptBlocked : null });

  // المسودة: تُكتب بعد كل تغيير بمهلة قصيرة، وتُمسح بالإرسال أو بـ«ابدأ من جديد»
  useEffect(() => {
    const s = store();
    if (!s) return undefined;
    const t = setTimeout(() => {
      try { if (draftWorth(state)) s.setItem(key, packDraft(state)); else s.removeItem(key); } catch { /* مخزن ممتلئ أو ممنوع */ }
    }, 400);
    return () => clearTimeout(t);
  }, [key, decision, scores, notes, note, why, reasons, first, req]);
  const clearDraft = () => { try { store()?.removeItem(key); } catch { /* لا شيء */ } };
  const reset = () => {
    clearDraft();
    setDecision(null); setScores({ ...(initial?.scores || {}) }); setNotes({ ...(initial?.notes || {}) }); setNote(initial?.note || ''); setWhy(''); setReasons({}); setReq(emptyRequest()); setRestored(false); setErr('');
  };

  const pickDecision = (k) => { setDecision(k); setErr(''); };
  const decKeys = useRadioKeys(decisions.length, decisions.indexOf(decision), (i) => pickDecision(decisions[i]));
  const focusCrit = (i) => {
    const box = critRefs.current[i];
    if (!box) return;
    const el = box.querySelector('[role="radio"][aria-checked="true"]') || box.querySelector('[role="radio"]') || box.querySelector('textarea');
    el?.focus?.();
    box.scrollIntoView?.({ block: 'nearest' });
  };
  const setLevel = (i, n) => {
    const r = rubric[i];
    if (!r || n > (r.anchors?.length || 4)) return;
    setScores((s) => ({ ...s, [r.key]: n }));
    setSay(`${r.title}: ${n}. ${RUBRIC_LEVEL_AR[n] || ''}`);
  };

  const sendLabel = decision === 'accept' ? (acceptLabel || T.sendAccept) : decision === 'request' ? T.sendRequest : exceptional ? T.returnExceptional : T.sendReturn;
  const askFor = () => {
    const sponsorRound = round?.kind === 'sponsor_round';
    if (decision === 'request') return sponsorRound ? CHANGE_REQUEST_AR.confirmSponsor : CHANGE_REQUEST_AR.confirm;
    if (decision === 'return') return exceptional ? DECISION_ASK_AR.returnExceptional : sponsorRound ? DECISION_ASK_AR.returnSponsor : DECISION_ASK_AR.return;
    return acceptAsk || acceptAskAr({ endorse });
  };
  const run = async (andNext = false) => {
    if (busy || disabled) return;
    if (!check.ready) { setErr(check.why || ''); return; }
    const lines = decisionLinesAr({ ...state, priority, by: role === 'admin' ? 'admin' : 'expert', round });
    if (!(await confirm(askFor(), { ok: sendLabel, lines }))) return;
    setBusy(andNext ? 'next' : decision); setErr('');
    const body = { ...decisionBody(state), ...(decision === 'accept' && acceptBody ? acceptBody : {}) };
    const r = await Promise.resolve().then(() => submit(body)).catch((e) => ({ success: false, message: e?.message || String(e) }));
    setBusy('');
    // قرر غيرك للتو (409 stale): المسودة لا تُستعاد على قرار قائم، ويُعرض القرار القائم
    if (!r?.success && r?.code === 'stale') { clearDraft(); onStale?.(r.message); return; }
    if (!r?.success) {
      if (r?.code === 'revisions') setExForced(true);
      // الإدارة تعرض الخطأ في تنبيهها وتعيد التحميل (inlineErrors=false)، فلا يظهر مرتين
      if (inlineErrors) setErr(r?.message || '');
      onFailed?.(r);
      return;
    }
    clearDraft();
    onDone?.(r, { decision, andNext });
  };

  // الاختصارات: داخل النموذج، أو في الصفحة كلها حين تكون صفحة القرار (globalKeys). الكتابة في حقل لا تُقرأ اختصارًا إلا Ctrl+Enter
  const onKey = (e) => {
    const k = decisionKey(e);
    if (!k) return;
    if (k.type === 'submit') { e.preventDefault(); run(false); return; }
    if (k.type === 'help') { e.preventDefault(); setHelp((h) => !h); return; }
    if (k.type === 'next') { if (onNextDoc) { e.preventDefault(); onNextDoc(); } return; }
    if (decision !== 'accept' && k.type === 'level') return;
    e.preventDefault();
    e.stopPropagation?.();
    if (k.type === 'move') {
      const to = Math.max(0, Math.min(rubric.length - 1, cur + k.d));
      setCur(to); focusCrit(to);
      return;
    }
    if (k.type === 'level') {
      setLevel(cur, k.n);
      const to = Math.min(rubric.length - 1, cur + 1);
      if (to !== cur) { setCur(to); setTimeout(() => focusCrit(to), 0); }
    }
  };
  const onKeyRef = useRef(onKey);
  onKeyRef.current = onKey;
  useEffect(() => {
    if (!globalKeys) return undefined;
    const h = (e) => { if (!e.defaultPrevented) onKeyRef.current(e); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [globalKeys]);

  const roundLine = roundLineAr(round);
  const noteLabel = decision === 'accept' ? T.noteAccept : decision === 'request' ? T.noteRequest : T.noteReturn;
  const tone = { accept: 'ok', return: 'warn', request: 'info' };
  const hint = { accept: T.acceptHint, return: T.returnHint, request: T.requestHint };
  return (
    <div ref={root} className="dz" aria-label="مراجعة وثيقة المبادرة" data-qbusy={busy ? '' : undefined} data-decision={decision || ''} onKeyDown={globalKeys ? undefined : onKey}>
      {top}
      {restored && <p className={`${ui.muted} small dz-draft`} role="status" data-testid="draft-restored">{T.draftBack} <button type="button" className={ui.link} onClick={reset}>{T.draftClear}</button></p>}
      {/* ما بقي من جولات التحسين قبل الاختيار، من الخادم (returnKind)، فلا يُكتشف الاستنفاد بعد إرسال يُرد */}
      {roundLine && <p className={`dz-round${exceptional || Number(round?.max) - Number(round?.revisions || 0) === 1 ? ' is-last' : ''}`} data-testid="round-line">{roundLine}</p>}
      <div className="dz-decisions" role="radiogroup" aria-label={T.group} onKeyDown={decKeys}>
        {!decision && <small className={ui.muted} data-testid="decision-pick">{T.pick}:</small>}
        {decisions.map((k, i) => (
          <button key={k} type="button" role="radio" aria-checked={decision === k} tabIndex={decision === k || (!decision && i === 0) ? 0 : -1} disabled={disabled}
            className={`dz-choice tone-${tone[k]}${decision === k ? ' on' : ''}`} onClick={() => pickDecision(k)} data-testid={k === 'request' ? 'decision-request' : `decision-${k}`}>
            <b>{k === 'return' && exceptional ? T.returnExceptional : T[k]}</b><small>{hint[k]}</small>
          </button>
        ))}
      </div>
      {decision === 'request' && <ChangeRequestFields chapters={changeRequest?.chapters || []} value={req} onChange={setReq} ui={ui} />}
      {decision === 'accept' && <p className={`${ui.muted} small`} data-testid="doc-scale">{docScaleAr()}{weightNote ? ` ${weightNote}` : ''}</p>}
      {decision === 'accept' && ai?.status === 'ready' && !revealed && <p className={`${ui.muted} small`} data-testid="ai-hint">{AI_AR.hidden}</p>}
      {decision === 'accept' && (ai?.status === 'pending' || ai?.status === 'failed') && <p className={`${ui.muted} small`} data-testid="ai-status">{ai.status === 'pending' ? AI_AR.pending : AI_AR.failed}</p>}
      {decision && decision !== 'accept' && <p className={`${ui.muted} small`}>{T.critNotes}</p>}
      {decision && (
        <ol className="dz-crits" data-testid="review-rubric" aria-label={decision === 'accept' ? 'تقديرك بالمعيار' : T.critNotes}>
          {rubric.map((r, i) => (
            <li key={r.key} ref={(el) => { critRefs.current[i] = el; }} className={`dz-crit${cur === i ? ' cur' : ''}`} onFocusCapture={() => setCur(i)}>
              <div className="dz-crit-head"><b>{r.title}</b>
                <span>
                  {decision === 'accept' && <small className={ui.muted}>(إلزامي)</small>}
                  {r.level && LEVEL_AR[r.level] && <span className={ui.chip} title="مراسي هذا البعد مكتوبة لمستوى المشارك في إطاره، فالدرجة تُقرأ نسبةً إلى مستواه">مراسي مستوى {LEVEL_AR[r.level]}</span>}
                  {priority && r.dimension === priority && <span className={ui.chipWarn}>الوزن ×{PRIORITY_WEIGHT}</span>}
                </span>
              </div>
              {decision === 'accept'
                ? <RubricLevels r={r} value={scores[r.key] || null} disabled={disabled || !!busy} onPick={(n) => { setCur(i); setLevel(i, n); }} />
                : <details className="dz-anchors"><summary className="small">{T.levels}</summary>
                  <ol className="small">{(r.anchors || []).map((a, j) => <li key={j}><b>{RUBRIC_LEVEL_AR[j + 1]}</b>: {a}</li>)}</ol></details>}
              <label className="dz-field small">{T.critNote}
                <textarea className={ui.input} rows={2} maxLength={CRIT_NOTE_MAX} disabled={disabled || !!busy} value={notes[r.key] || ''} onChange={(e) => setNotes({ ...notes, [r.key]: e.target.value })} data-testid="crit-note" />
              </label>
            </li>
          ))}
        </ol>
      )}
      {revealed && <AiPanel panel={ai} rubric={rubric} scores={scores} first={first} reasons={reasons} notes={notes} ui={ui}
        onReason={(k, v) => setReasons((x) => ({ ...x, [k]: v }))} onInsert={(k, gaps) => setNotes((x) => ({ ...x, [k]: withGaps(x[k], gaps) }))} />}
      {decision && <label className="dz-field">{noteLabel}
        <textarea className={ui.input} rows={3} maxLength={NOTE_MAX} aria-required={decision !== 'accept' || undefined} disabled={disabled || !!busy} value={note} onChange={(e) => setNote(e.target.value)} data-testid="review-note" />
      </label>}
      {decision === 'return' && exceptional && <label className="dz-field">{T.exWhy}
        <input className={ui.input} maxLength={500} aria-required="true" minLength={EXCEPTIONAL_MIN} disabled={disabled || !!busy} value={why} onChange={(e) => setWhy(e.target.value)} data-testid="exceptional-why" />
      </label>}
      {decision === 'accept' && acceptExtra}
      {decision && !check.ready && check.why && <p className={`${ui.muted} small`} id={`dz-why-${pid}`} data-testid="decision-why">{check.why}</p>}
      {err && <p className={ui.err} role="alert">{err}</p>}
      <div className="dz-actions">
        {decision && <button type="button" className={ui.btn} disabled={disabled || !!busy || !check.ready} aria-describedby={!check.ready ? `dz-why-${pid}` : undefined}
          onClick={() => run(false)} data-testid={decision === 'request' ? 'send-request' : 'decision-send'}>{busy && busy !== 'next' ? T.wait : sendLabel}</button>}
        {/* القرار ثم الوثيقة التالية في القائمة: القرار نفسه بتأكيده، ثم تُفتح التالية */}
        {decision && hasNext && <button type="button" className={ui.ghost} disabled={disabled || !!busy || !check.ready} onClick={() => run(true)} data-testid={`${decision}-next`}>{busy === 'next' ? T.wait : T.next}</button>}
        {onClose && <button type="button" className={ui.link} onClick={onClose}>{T.cancel}</button>}
        <button type="button" className={`${ui.link} dz-keys-btn`} aria-expanded={help} onClick={() => setHelp((h) => !h)}>{T.keysOpen}</button>
      </div>
      {help && <dl className="dz-keys small" aria-label={T.keysTitle} data-testid="decision-keys">{DECISION_KEYS_AR.map(([k, v]) => <React.Fragment key={k}><dt><kbd>{k}</kbd></dt><dd>{v}</dd></React.Fragment>)}</dl>}
      <p className={`${ui.muted} small dz-draft-note`}>{T.draftOn}</p>
      <span className="sr-only" aria-live="polite">{say}</span>
    </div>
  );
}
