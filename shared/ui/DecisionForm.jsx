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
import { SELF_AR, selfLevelAr } from '../../supabase/functions/leaders-api/doc-loop.js';
import { RubricLevels, useRadioKeys } from './RubricLevels.jsx';
import NoteTemplates from './NoteTemplates.jsx';
import UndoToast from './UndoToast.jsx';
import { createUndoSend, flushOnLeave } from './undo-send.js';
import { UNDO_AR, XP_KEYS_AR } from '../../supabase/functions/leaders-api/labels.js';
import {
  CRIT_NOTE_MAX, DECISION_FORM_AR as T, DECISION_KEYS_AR, decisionBody, decisionCheck, decisionKey, decisionLinesAr,
  draftKey, draftWorth, EXCEPTIONAL_MIN, exceptionalOnly, NOTE_MAX, packDraft, roundLineAr, unpackDraft, withGaps,
} from '../../supabase/functions/leaders-api/decision-form.js';

// أصناف تطبيق القادة افتراضًا، ولوحة الإدارة تمرر أصنافها (DECISION_UI_ADMIN)
export const DECISION_UI_APP = { btn: 'btn sm', ghost: 'btn ghost sm', link: 'link small', input: 'input', muted: 'muted', chip: 'chip', chipWarn: 'chip warn', warn: 'alert warn small', err: 'alert err small', ok: 'alert ok small' };
export const DECISION_UI_ADMIN = { btn: 'btn-sm primary', ghost: 'btn-sm ghost', link: 'la-link', input: 'la-input', muted: 'la-muted', chip: 'la-chip', chipWarn: 'la-chip warn', warn: 'la-warn', err: 'la-err', ok: 'la-muted' };

const todayIso = () => new Date().toISOString().slice(0, 10);
export const emptyRequest = () => ({ scope: 'chapters', chapters: [], chapter_notes: {}, due_date: addDays(todayIso(), DUE_DEFAULT_DAYS) });
const store = () => { try { return typeof sessionStorage === 'undefined' ? null : sessionStorage; } catch { return null; } };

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

// مستويات بُعد واحد بوصفها ظاهرًا: في RubricLevels.jsx لتقرأها صفحة المشارك (التقييم الذاتي، المرحلة 5) دون حمل نموذج القرار كله
export { RubricLevels };

// الرأي الآلي لكل الأبعاد معًا بعد اكتمال التقدير: المستوى والثقة والشواهد والفجوات، وسطر سبب لاختلاف بمستويين أو أكثر،
// وإدراج الفجوات في ملاحظة البعد مسودة يحررها المراجع. لا يصل المشارك منه إلا ما أبقاه المراجع في ملاحظته
export function AiPanel({ panel, rubric, scores, first, reasons, onReason, notes, onInsert, ui }) {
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
 * @param {((r: any) => void)|null} [p.onLost] أُرسل المعلّق بعد مغادرة النموذج ولم يُحفظ: لا مكان هنا يقوله، فتقوله الصفحة باسم صاحبه
 * @param {((x: any) => any)|null} [p.view] عرض آخر للنموذج نفسه (شاشة التقييم في الإدارة، DecisionStage.jsx): يستلم الحالة والأفعال كلها. ومعه يبدأ النموذج بالتقييم، ولا يُحفظ قرار لم يختره أحد
 * @param {string|null} [p.startWith] القرار الذي يبدأ به العرض الآخر قبل أن يختار أحد. null: يسأل أولًا (هاتف الخبير، DecisionPhone.jsx)
 * @param {((state: 'wait'|'undone'|'saved'|'failed', o: { left: boolean }) => void)|null} [p.onTrack] حال القرار لمن يعرض الطابور حوله (left: بعد المغادرة)
 * @param {string|null} [p.version] النسخة المعروضة (وقت إرسالها): تُحفظ مع المسودة، فإن تغيّرت بعدها قيل إن المكتوب كان لسابقتها. null: بلا ذلك
 */
export default function DecisionForm({
  role, pid, rubric = [], priority = null, ai = null, round = null, changeRequest = null, submit, confirm, onDone, onStale = null, onFailed = null,
  hasNext = false, disabled = false, ui = DECISION_UI_APP, initial = null, top = null, onClose = null, globalKeys = false, onNextDoc = null,
  inlineErrors = true, endorse = false, acceptAsk = null, acceptLabel = null, acceptExtra = null, acceptBody = null, acceptBlocked = null, weightNote = null,
  selfScores = null, undoMs = 0, keys = true, templates = false, onScores = null, onLost = null, draftOwner = '', onTrack = null, view = null, startWith = view ? 'accept' : null, version = null,
}) {
  const key = draftKey(role, pid) + (draftOwner ? `:${draftOwner}` : '');   // من دخل بعده من النافذة نفسها لا يرى مسودته
  const saved = useMemo(() => unpackDraft(store()?.getItem(key) ?? null, rubric), [key, rubric.map((r) => r.key).join(',')]);
  const seed = saved || {};
  const [picked, setDecision] = useState(seed.decision || null);
  const decision = picked || startWith;
  const [scores, setScores] = useState(() => seed.scores || { ...(initial?.scores || {}) });
  // التقييم الجاري قبل الحفظ للوحة الفجوات بجواره (تقييمك الحالي)، لا يُحفظ ولا يُرسل بهذا
  useEffect(() => { onScores?.(scores); }, [scores]);
  const [notes, setNotes] = useState(() => seed.notes || { ...(initial?.notes || {}) });
  const [note, setNote] = useState(() => seed.note ?? (initial?.note || ''));
  const [why, setWhy] = useState(seed.why || '');
  const [reasons, setReasons] = useState(seed.reasons || {});
  const [first, setFirst] = useState(seed.first || {});
  const [req, setReq] = useState(() => seed.req || emptyRequest());
  const [restored, setRestored] = useState(!!saved);
  const born = useRef(seed.version || version);   // النسخة التي كُتبت عليها المسودة
  const [exForced, setExForced] = useState(false);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  // سطر حالة أثناء الانتظار يرسله submit (progress)، كالتحقق من حفظ قرار لم يصل رده (بوابة الخبير، N1). الإدارة لا ترسله
  const [progress, setProgress] = useState('');
  const [help, setHelp] = useState(false);
  const [cur, setCur] = useState(0);
  const [say, setSay] = useState('');
  const root = useRef(null);
  const critRefs = useRef([]);
  const noteRef = useRef(null);
  // القرار المؤجَّل بنافذة تراجع (undoMs، بوابة الخبير): الطلب لا يخرج قبل انتهاء العدّ، فالتراجع إلغاء محلي خالص
  const [pending, setPending] = useState(null);
  const pendingRef = useRef(null);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    const off = flushOnLeave(typeof window === 'undefined' ? null : window, () => pendingRef.current);
    // مغادرة النموذج داخل التطبيق (رجوع أو وثيقة أخرى) ترسل المعلّق فورًا، ولا يُستدعى بعدها ما يخص نموذجًا زال
    return () => { off(); live.current = false; const q = pendingRef.current; if (q?.state === 'waiting') q.flush({ keepalive: true }); };
  }, []);

  const exceptional = exceptionalOnly(round) || exForced;
  const canRequest = !!changeRequest?.enabled && !exceptional;
  const decisions = ['accept', 'return', ...(canRequest ? ['request'] : [])];
  // الاختيار الأول أمام الرأي الآلي: يُثبَّت مرة لحظة كشفه مجمّعًا (pinFirst)، ويُرسل مع القبول
  useEffect(() => { setFirst((f) => pinFirst(ai, scores, f)); }, [ai, scores]);
  const revealed = decision === 'accept' && aiRevealed(ai, scores);
  // تقدير المشارك لوثيقته (المرحلة 5، doc-loop.js): يُكشف بعد اكتمال تقدير المستشار في القبول كالرأي الآلي، فلا يرسو عليه حكمه،
  // وفورًا في الإعادة وطلب التعديل لأنهما بلا درجات. لا يدخل الدرجة
  const selfShown = !!selfScores && !!decision && (decision !== 'accept' || rubric.every((r) => scores[r.key]));
  const state = { decision, rubric, scores, notes, note, exceptional, why, req, ai, reasons, first };
  const check = decisionCheck({ ...state, blocked: decision === 'accept' ? acceptBlocked : null });

  // المسودة: تُكتب بعد كل تغيير بمهلة قصيرة، وتُمسح بالإرسال أو بـ«ابدأ من جديد»
  useEffect(() => {
    const s = store();
    if (!s) return undefined;
    const t = setTimeout(() => {
      const st = { ...state, decision: picked, version: born.current };
      try { if (draftWorth(st)) s.setItem(key, packDraft(st)); else s.removeItem(key); } catch { /* مخزن ممتلئ أو ممنوع */ }
    }, 400);
    return () => clearTimeout(t);
  }, [key, picked, scores, notes, note, why, reasons, first, req]);
  const clearDraft = () => { try { store()?.removeItem(key); } catch { /* لا شيء */ } };
  const reset = () => {
    clearDraft(); born.current = version;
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
    if (busy || disabled || pendingRef.current) return;
    if (!check.ready) { setErr(check.why || ''); return; }
    const lines = decisionLinesAr({ ...state, priority, by: role === 'admin' ? 'admin' : 'expert', round });
    if (!(await confirm(askFor(), { ok: sendLabel, lines }))) return;
    const body = { ...decisionBody(state), ...(decision === 'accept' && acceptBody ? acceptBody : {}) };
    if (!undoMs) { await deliver(body, decision, andNext, false); return; }
    setErr(''); setSay('');
    const p = createUndoSend({
      ms: undoMs,
      send: ({ keepalive }) => deliver(body, decision, andNext, keepalive),
      onTick: (left) => { if (live.current) setPending((x) => (x ? { ...x, left } : x)); },
    });
    pendingRef.current = p;
    setPending({ kind: decision, left: Math.ceil(undoMs / 1000) });
    p.start();
    onTrack?.('wait', { left: false });
  };
  const undo = () => {
    if (!pendingRef.current?.cancel()) return;
    pendingRef.current = null; setPending(null); setSay(UNDO_AR.undone); onTrack?.('undone', { left: false });
  };
  const sendNow = () => { pendingRef.current?.flush(); };
  const deliver = async (body, decision, andNext, keepalive) => {
    if (live.current) { setPending(null); setBusy(andNext ? 'next' : decision); setErr(''); }
    const r = await Promise.resolve().then(() => submit(body, { progress: (m) => { if (live.current) setProgress(m); }, ...(keepalive && { keepalive: true }) })).catch((e) => ({ success: false, message: e?.message || String(e) }));
    pendingRef.current = null;
    onTrack?.(r?.success ? 'saved' : 'failed', { left: !live.current });
    if (!live.current) { if (r?.success || r?.code === 'stale') clearDraft(); if (!r?.success) onLost?.(r); return r; }
    setBusy(''); setProgress('');
    // قرر غيرك للتو (409 stale): المسودة لا تُستعاد على قرار قائم، ويُعرض القرار القائم
    if (!r?.success && r?.code === 'stale') { clearDraft(); onStale?.(r.message); return r; }
    if (!r?.success) {
      if (r?.code === 'revisions') setExForced(true);
      // الإدارة تعرض الخطأ في تنبيهها وتعيد التحميل (inlineErrors=false)، فلا يظهر مرتين
      if (inlineErrors) setErr(r?.message || '');
      onFailed?.(r);
      return r;
    }
    clearDraft();
    onDone?.(r, { decision, andNext });
    return r;
  };

  // الاختصارات: داخل النموذج، أو في الصفحة كلها حين تكون صفحة القرار (globalKeys). الكتابة في حقل لا تُقرأ اختصارًا إلا Ctrl+Enter
  const onKey = (e) => {
    if (!keys) return;
    if (e.key === 'Escape' && help) { e.preventDefault(); setHelp(false); return; }
    const k = decisionKey(e);
    if (!k) return;
    if (pending || busy) return;
    if (k.type === 'accept' || k.type === 'return') {
      if (disabled) return;
      e.preventDefault();
      pickDecision(k.type);
      if (k.type === 'return') setTimeout(() => noteRef.current?.focus?.(), 0);
      return;
    }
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
    if (!globalKeys || !keys) return undefined;
    const h = (e) => { if (!e.defaultPrevented) onKeyRef.current(e); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [globalKeys, keys]);
  const locked = !!busy || !!pending;
  const shortcut = { accept: 'A', return: 'R' };

  const roundLine = roundLineAr(round);
  const noteLabel = decision === 'accept' ? T.noteAccept : decision === 'request' ? T.noteRequest : T.noteReturn;
  const tone = { accept: 'ok', return: 'warn', request: 'info' };
  const hint = { accept: T.acceptHint, return: T.returnHint, request: T.requestHint };
  if (view) {
    return view({
      root, onKeyDown: globalKeys ? undefined : onKey, pid, ui, top, disabled, locked, busy, pending, undo, sendNow, progress, err, say, restored, older: !!version && !!born.current && born.current !== version && draftWorth({ ...state, decision: picked }), reset, help, setHelp, keys,
      decision, decisions, pickDecision, exceptional, round, roundLine, rubric, priority, scores, setLevel, cur, setCur, critRefs, notes, setNotes, note, setNote, noteRef, noteLabel,
      why, setWhy, req, setReq, changeRequest, check, run, sendLabel, hasNext, acceptExtra, weightNote, selfScores: selfShown ? selfScores : null, ai, revealed, reasons, setReasons, first, templates,
    });
  }
  return (
    <div ref={root} className="dz" aria-label="مراجعة وثيقة المبادرة" data-qbusy={busy ? '' : undefined} data-decision={decision || ''} onKeyDown={globalKeys ? undefined : onKey}>
      {top}
      {restored && <p className={`${ui.muted} small dz-draft`} role="status" data-testid="draft-restored">{T.draftBack} <button type="button" className={ui.link} onClick={reset}>{T.draftClear}</button></p>}
      {/* ما بقي من جولات التحسين قبل الاختيار، من الخادم (returnKind)، فلا يُكتشف الاستنفاد بعد إرسال يُرد */}
      {roundLine && <p className={`dz-round${exceptional || Number(round?.max) - Number(round?.revisions || 0) === 1 ? ' is-last' : ''}`} data-testid="round-line">{roundLine}</p>}
      <div className="dz-decisions" role="radiogroup" aria-label={T.group} onKeyDown={decKeys}>
        {!decision && <small className={ui.muted} data-testid="decision-pick">{T.pick}:</small>}
        {decisions.map((k, i) => (
          <button key={k} type="button" role="radio" aria-checked={decision === k} tabIndex={decision === k || (!decision && i === 0) ? 0 : -1} disabled={disabled || !!pending}
            aria-keyshortcuts={keys ? shortcut[k] : undefined}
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
                  {selfShown && selfLevelAr(selfScores[r.key]) && <span className={ui.chip} title={SELF_AR.staffNote} data-testid="self-level">{SELF_AR.staffShort}: {selfLevelAr(selfScores[r.key])}</span>}
                </span>
              </div>
              {decision === 'accept'
                ? <RubricLevels r={r} value={scores[r.key] || null} disabled={disabled || locked} onPick={(n) => { setCur(i); setLevel(i, n); }} />
                : <details className="dz-anchors"><summary className="small">{T.levels}</summary>
                  <ol className="small">{(r.anchors || []).map((a, j) => <li key={j}><b>{RUBRIC_LEVEL_AR[j + 1]}</b>: {a}</li>)}</ol></details>}
              <label className="dz-field small">{T.critNote}
                <textarea className={ui.input} rows={2} maxLength={CRIT_NOTE_MAX} disabled={disabled || locked} value={notes[r.key] || ''} onChange={(e) => setNotes({ ...notes, [r.key]: e.target.value })} data-testid="crit-note" />
              </label>
            </li>
          ))}
        </ol>
      )}
      {revealed && <AiPanel panel={ai} rubric={rubric} scores={scores} first={first} reasons={reasons} notes={notes} ui={ui}
        onReason={(k, v) => setReasons((x) => ({ ...x, [k]: v }))} onInsert={(k, gaps) => setNotes((x) => ({ ...x, [k]: withGaps(x[k], gaps) }))} />}
      {decision && <label className="dz-field">{noteLabel}
        <textarea ref={noteRef} className={ui.input} rows={3} maxLength={NOTE_MAX} aria-required={decision !== 'accept' || undefined} disabled={disabled || locked} value={note} onChange={(e) => setNote(e.target.value)} data-testid="review-note" />
      </label>}
      {templates && decision && decision !== 'accept' && !locked && !disabled && <NoteTemplates value={note} onChange={setNote} max={NOTE_MAX} linkClass={ui.link} muted={ui.muted} />}
      {decision === 'return' && exceptional && <label className="dz-field">{T.exWhy}
        <input className={ui.input} maxLength={500} aria-required="true" minLength={EXCEPTIONAL_MIN} disabled={disabled || locked} value={why} onChange={(e) => setWhy(e.target.value)} data-testid="exceptional-why" />
      </label>}
      {decision === 'accept' && acceptExtra}
      {decision && !check.ready && check.why && <p className={`${ui.muted} small`} id={`dz-why-${pid}`} data-testid="decision-why">{check.why}</p>}
      {progress && busy && <p className={ui.muted} role="status" data-testid="decision-progress">{progress}</p>}
      {err && <p className={ui.err} role="alert">{err}</p>}
      {pending && <UndoToast kind={pending.kind} left={pending.left} onUndo={undo} onNow={sendNow} linkClass={ui.link} />}
      <div className="dz-actions">
        {decision && <button type="button" className={ui.btn} disabled={disabled || locked || !check.ready} aria-keyshortcuts={keys ? 'Control+Enter' : undefined} aria-describedby={!check.ready ? `dz-why-${pid}` : undefined}
          onClick={() => run(false)} data-testid={decision === 'request' ? 'send-request' : 'decision-send'}>{busy && busy !== 'next' ? T.wait : sendLabel}</button>}
        {/* القرار ثم الوثيقة التالية في القائمة: القرار نفسه بتأكيده، ثم تُفتح التالية */}
        {decision && hasNext && <button type="button" className={ui.ghost} disabled={disabled || locked || !check.ready} onClick={() => run(true)} data-testid={`${decision}-next`}>{busy === 'next' ? T.wait : T.next}</button>}
        {onClose && <button type="button" className={ui.link} onClick={onClose}>{T.cancel}</button>}
        {keys && <button type="button" className={`${ui.link} dz-keys-btn`} aria-expanded={help} aria-keyshortcuts="?" onClick={() => setHelp((h) => !h)}>{T.keysOpen}</button>}
      </div>
      {help && keys && <div role="dialog" aria-label={T.keysTitle} className="dz-keys-box" data-testid="decision-keys-dialog" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setHelp(false); } }}>
        <dl className="dz-keys small" data-testid="decision-keys">{DECISION_KEYS_AR.map(([k, v]) => <React.Fragment key={k}><dt><kbd>{k}</kbd></dt><dd>{v}</dd></React.Fragment>)}</dl>
        <button type="button" className={ui.link} onClick={() => setHelp(false)}>{XP_KEYS_AR.close}</button>
      </div>}
      <p className={`${ui.muted} small dz-draft-note`}>{T.draftOn}</p>
      <span className="sr-only" aria-live="polite">{say}</span>
    </div>
  );
}
