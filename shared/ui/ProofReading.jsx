// ════════════════════════════════════════════════════════════════
// قراءة إثبات المستوى لمشارك واحد: مشتركة بين بوابة الخبير ولوحة الإدارة (تصور إثبات المستوى، المرحلة أ2)
// ════════════════════════════════════════════════════════════════
// بطاقة لكل إطار: السؤال والإجابة ثم السلم بثلاثة أوصاف، والاختيار وصفٌ لا اسم مستوى وحده. ولا تظهر نتيجة القياس إلا بعد حفظ
// القراءة: الخادم يحجبها (proofForReader)، ولا مكان لها في الواجهة قبلها. ثم النتيجة، والحديث إن لزم، وحسم الاعتراض للإدارة.
// المكوّن لا يعرف مصدره: load وcall يمرّرهما المستعمل (xp.proof* أو admin.proof*)، وكل فعل يعيد الحال كاملة. النصوص في proof-reading.js.
import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useUnsavedFlag } from './unsaved-registry.js';
import { DIM_AR } from '../../supabase/functions/leaders-api/labels.js';
import { levelAr, noteMust, PROOF_AR as T, PROOF_LEVELS, PROOF_NOTE_MAX, proofBlock, proofFacts, proofStep, talkReasonAr } from './proof-reading.js';
import '../css/proof-reading.css';

/** السلم: ثلاثة أوصاف بأزرار اختيار أصلية، فالأسهم وقارئ الشاشة يعملان بلا منطق إضافي */
function Rubric({ legend, rubric, value, onPick, disabled }) {
  const name = useId();
  return (
    <fieldset className="pfr-rubric" disabled={disabled}>
      <legend>{legend}</legend>
      {PROOF_LEVELS.map((l) => (
        <label key={l} className={`pfr-level${value === l ? ' on' : ''}`}>
          <input type="radio" name={name} value={l} checked={value === l} onChange={() => onPick(l)} />
          <span><b>{levelAr(l)}</b><span>{rubric?.[l]}</span></span>
        </label>
      ))}
    </fieldset>
  );
}

// نموذج واحد للقراءة والحديث والاعتراض: الوصف ثم ملاحظة ثم حفظ. ما يمنع الحفظ يُقال بجوار الزر، والمسودة تبقى عند التعذر
function DecideForm({ kind, d, legend, saveLabel, needBlind, blind, onSave, onReload, onDirty, draft }) {
  // draft: ما كُتب ولم يُحفظ، بمفتاح الإطار وخطوته. اختياري، ولا يمرره المستشار
  const key = `${kind}.${d.id}`;
  const [seed] = useState(() => draft?.get(key) || {});
  const [level, setLevel] = useState(seed.level || '');
  const [note, setNote] = useState(seed.note || '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const from = d.provisional_level || null;
  const must = noteMust(kind, from, level, d.talk_reason);
  const block = proofBlock({ kind, level, note, from, reason: d.talk_reason, needBlind, blind });
  const dirty = !!level || !!note.trim();
  useUnsavedFlag(dirty);
  useEffect(() => { onDirty?.(d.id, dirty); return () => onDirty?.(d.id, false); }, [d.id, dirty, onDirty]);
  // يُبلَّغ من معالج التغيير نفسه لا من أثر بعد الرسم وحده: رجوع فور أول ضغطة على جهاز بطيء كان يسبق الأثر فيخرج بلا سؤال
  const tell = (l, n) => { const on = !!l || !!n.trim(); onDirty?.(d.id, on); draft?.set(key, on ? { level: l, note: n } : null); };
  const id = `pfr-${kind}-${d.id}`;
  const again = async () => { const m = await onReload(); if (m) setErr({ message: m, stale: true }); };
  const save = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (block) { setErr({ message: block }); return; }
    setBusy(true); setErr(null);
    const r = await onSave({ id: d.id, level, note: note.trim(), ...(needBlind ? { blind: true } : {}) });
    // النجاح يبدّل حال الإطار فيُستبدل النموذج، فلا حال تُكتب بعده
    if (!r?.success) { setBusy(false); setErr({ message: r?.message || T.failed, stale: r?.code === 'stale' }); return; }
    draft?.set(key, null);
  };
  return (
    <form className="pfr-form" onSubmit={save} data-testid={`proof-${kind}`}>
      <Rubric legend={legend} rubric={d.rubric} value={level} onPick={(l) => { setLevel(l); setErr(null); tell(l, note); }} disabled={busy} />
      <label className="pfr-note" htmlFor={id}>{must ? T.noteMust : T.note}
        <textarea id={id} rows={3} maxLength={PROOF_NOTE_MAX} value={note} disabled={busy} aria-required={must || undefined} onChange={(e) => { setNote(e.target.value); setErr(null); tell(level, e.target.value); }} />
        <small>{T.notePrivate}</small>
      </label>
      {err && <p className="pfr-err" role="alert">{err.message}{err.stale && <> <button type="button" className="pfr-link" onClick={again}>{T.reload}</button></>}</p>}
      <button type="submit" className="pfr-btn primary" disabled={busy}>{busy ? T.busy : saveLabel}</button>
    </form>
  );
}

const Said = ({ d }) => (
  <>
    <div className="pfr-ask"><small>{T.ask}</small><p>{d.ask}</p></div>
    {d.answer && <div className="pfr-answer"><small>{T.answer}</small><p dir="auto">{d.answer}</p></div>}
    {d.variant === 'case' && d.answer && <p className="pfr-fine">{T.caseNote}</p>}
  </>
);
const Facts = ({ d }) => {
  const rows = proofFacts(d);
  return rows.length > 0 && <dl className="pfr-facts" data-testid="proof-facts">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
};
const Note = ({ text }) => (text ? <p className="pfr-kept" dir="auto">{text}</p> : null);

function StartTalk({ d, onStart, onReload }) {
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const go = async () => {
    setBusy(true); setErr(null);
    const r = await onStart(d.dimension);
    if (!r?.success) { setBusy(false); setErr({ message: r?.message || T.failed, stale: r?.code === 'stale' }); }
  };
  const again = async () => { const m = await onReload(); if (m) setErr({ message: m, stale: true }); };
  if (!ask) return <button type="button" className="pfr-btn" onClick={() => setAsk(true)} data-testid="proof-start">{T.startTalk}</button>;
  return (
    <div className="pfr-confirm" role="group" aria-label={T.startTalk}>
      <p>{T.startTalkWhy}</p>
      {err && <p className="pfr-err" role="alert">{err.message}{err.stale && <> <button type="button" className="pfr-link" onClick={again}>{T.reload}</button></>}</p>}
      <div className="pfr-row">
        <button type="button" className="pfr-btn primary" disabled={busy} onClick={go} autoFocus>{busy ? T.busy : T.startTalkYes}</button>
        <button type="button" className="pfr-btn" disabled={busy} onClick={() => setAsk(false)}>{T.no}</button>
      </div>
    </div>
  );
}

function ProofCard({ d, talkAsk, role, blind, call, onReload, onDirty, draft }) {
  const step = proofStep(d);
  const admin = role === 'admin';
  const form = { d, onReload, onDirty, draft };
  return (
    <section className={`pfr-card s-${step}`} aria-labelledby={`pfr-h-${d.id}`} data-testid={`proof-card-${d.dimension}`} data-step={step}>
      <h3 id={`pfr-h-${d.id}`} tabIndex={-1}>{DIM_AR[d.dimension]}</h3>
      {/* المسودة ليست إجابة: لا يُعرض ما لم يرسله المشارك ولو وصل */}
      <Said d={step === 'open' ? { ...d, answer: '' } : d} />
      {step === 'open' && <>
        <p className="pfr-state">{T.waiting}. <span className="pfr-fine">{T.waitingWhy}</span></p>
        {admin && <StartTalk d={d} onStart={(dimension) => call('start', { dimension })} onReload={onReload} />}
      </>}
      {step === 'read' && <DecideForm {...form} kind="read" legend={T.pick} saveLabel={T.save} needBlind={admin} blind={blind} onSave={(b) => call('read', b)} />}
      {step !== 'open' && step !== 'read' && <>
        <Facts d={d} />
        <Note text={d.read_note} />
      </>}
      {step === 'saved' && <p className="pfr-state" role="status">{T.saved}</p>}
      {step === 'offer' && <p className="pfr-state" role="status">{T.offer(levelAr(d.offer_level))}</p>}
      {step === 'talk' && <div className="pfr-talk">
        <h4>{T.talkTitle}</h4>
        {talkReasonAr(d.talk_reason) && <p className="pfr-fine">{T.talkWhy}: {talkReasonAr(d.talk_reason)}.</p>}
        <p><b>{T.talkAsk}:</b> {talkAsk}</p>
        <DecideForm {...form} kind="talk" legend={T.pickTalk} saveLabel={T.saveTalk} onSave={(b) => call('talk', b)} />
      </div>}
      {(step === 'done' || step === 'objection') && <>
        <Note text={d.talk_note} />
        <p className="pfr-state ok" role="status">{T.done(levelAr(d.final_level))}</p>
        {d.objection && <div className="pfr-answer"><small>{T.objection}</small><p dir="auto">{d.objection}</p></div>}
        {step === 'done' && d.objection_at && <p className="pfr-fine">{T.objectionDone}</p>}
      </>}
      {step === 'objection' && (admin ? <>
        <p className="pfr-fine">{T.objectionRule}</p>
        <DecideForm {...form} kind="objection" legend={T.pickFinal} saveLabel={T.saveFinal} onSave={(b) => call('objection', b)} />
      </> : <p className="pfr-fine">{T.objectionAdmin}</p>)}
    </section>
  );
}

/**
 * @param {{ load: () => Promise<any>, call: (kind: 'read'|'talk'|'start'|'objection', body: any) => Promise<any>, role?: 'admin'|'expert',
 *   heading?: 'h1'|'h2', onChanged?: (view: any) => void, onDirty?: (dirty: boolean) => void,
 *   draft?: { get: (key: string) => any, set: (key: string, v: any) => void } | null }} p
 */
export default function ProofReading({ load, call, role = 'expert', heading: H = 'h2', onChanged = null, onDirty = null, draft = null }) {
  const [v, setV] = useState(null);
  const [blind, setBlind] = useState(false);
  const live = useRef(true);
  const open = useRef(new Set());
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  const read = useCallback(async () => {
    const r = await Promise.resolve(load()).catch((e) => ({ success: false, message: e?.message }));
    // تحديث تعذّر والإطارات أمامه: تبقى بما كُتب فيها، ورسالته بجوار زر «حدّث»
    if (live.current) setV((cur) => (r?.success || !cur?.success ? r || { success: false } : cur));
    return r?.success ? null : r?.message || T.loadFailed;
  }, [load]);
  useEffect(() => { setV(null); setBlind(false); read(); }, [read]);
  const dirty = useCallback((id, on) => { const n = open.current.size; if (on) open.current.add(id); else open.current.delete(id); if (!!n !== !!open.current.size) onDirty?.(open.current.size > 0); }, [onDirty]);
  const act = async (kind, body) => {
    const was = v.dims.find((d) => d.id === body.id || d.dimension === body.dimension);
    const r = await Promise.resolve(call(kind, body)).catch((e) => ({ success: false, message: e?.message }));
    if (r?.success && live.current) {
      setV(r);
      onChanged?.(r);
      // النموذج استُبدل بنتيجته: التركيز على عنوان إطاره فلا يضيع عند قارئ الشاشة ولوحة المفاتيح
      requestAnimationFrame(() => document.getElementById(`pfr-h-${was?.id}`)?.focus?.());
    }
    return r;
  };
  if (!v) return <p className="pfr-state" role="status">{T.busy}</p>;
  if (!v.success) return <p className="pfr-err" role="alert">{v.message || T.loadFailed} <button type="button" className="pfr-link" onClick={() => { setV(null); read(); }}>{T.retry}</button></p>;
  const reading = v.dims.some((d) => proofStep(d) === 'read');
  return (
    <div className="pfr" data-testid="proof-reading">
      <header className="pfr-head">
        <H>{v.participant.full_name}</H>
        {v.initiative_title && <p>{T.initiative}: <b>{v.initiative_title}</b></p>}
        <p className="pfr-fine">{reading ? `${T.lead} ${T.going}` : T.going}</p>
      </header>
      {role === 'admin' && reading && (
        <label className="pfr-blind">
          <input type="checkbox" checked={blind} onChange={(e) => setBlind(e.target.checked)} />
          <span><b>{T.blind}</b><small>{T.blindWhy}</small></span>
        </label>
      )}
      {/* المفتاح يحمل حال الإطار: يُستبدل نموذجه بعد الحفظ، ومسودة إطار آخر تبقى */}
      {v.dims.map((d) => <ProofCard key={`${d.id}:${proofStep(d)}`} d={d} talkAsk={v.talk_ask} role={role} blind={blind} call={act} onReload={read} onDirty={dirty} draft={draft} />)}
    </div>
  );
}
