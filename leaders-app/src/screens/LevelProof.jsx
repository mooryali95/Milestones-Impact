// ════════════════════════════════════════════════════════════════
// إثبات المستوى: ثلاثة أسئلة عن مبادرته، ثم حالة كل إطار (تصور 2026-12-24، المرحلة أ2)
// ════════════════════════════════════════════════════════════════
// الأسئلة والحالات والأسباب من الخادم (proof.mine، level-proofs.ts)، وهنا العرض وحده. الحفظ من وحدة الحفظ التلقائي (autosave.js)،
// والإرسال عملية حصرية فيها فلا يسابقه حفظ مسودة. ولا يُقال للمشارك مستوى قياسه ولا مستوى قراءته قبل القرار.
import React, { useEffect, useId, useRef, useState } from 'react';
import { call } from '../api.js';
import { createAutosave } from '../autosave.js';
import { drafts, useUnsavedGuard } from '../unsaved.js';
import { saveStateOf } from '../form-ux.js';
import { dimOf, levelOf } from '../labels.js';
import { fmtDate, riyadhDay } from '../journey-copy.js';
import { answersOf, canAnswer, firstSprintAr, keepAnswers, restoreAnswers } from '../level-state.js';
import { ErrorBox, Notice, useNotice } from '../ui.jsx';
import { answersMissing, PROOF_MAX, PROOF_MIN, PROOF_NOTE_MAX, PROOF_NOTE_MIN } from '../../../supabase/functions/leaders-api/level-proof.js';

const CHIP = {
  open: ['warn', 'لم تُجب بعد'], submitted: ['blue', 'قيد القراءة'], talk: ['warn', 'حديث قصير مطلوب'], offer: ['gold', 'مستوى أعلى معروض عليك'], confirmed: ['ok', 'مثبت'],
};
const size = (t) => String(t || '').trim().length;

/** سؤال إطار واحد: سؤال مبادرته أو الحالة الموحدة، ونصه، وعداده */
function Ask({ d, value, bad, busy, onChange, onBlur }) {
  const id = useId();
  const n = size(value.answer);
  return (
    <section className="card stack" aria-labelledby={`${id}-h`} data-testid={`proof-ask-${d.dimension}`}>
      <h2 id={`${id}-h`} style={{ fontSize: 'var(--fs-lead)' }}>{dimOf(d.dimension).title}</h2>
      {/* تبديل السؤال يُعلن لقارئ الشاشة، وما كُتب يبقى */}
      <div id={`${id}-q`} role="status" aria-live="polite"><label htmlFor={`${id}-t`}><b>{d.ask?.[value.variant]}</b></label></div>
      <label className="row between" htmlFor={`${id}-v`} style={{ minHeight: 44, flexWrap: 'nowrap' }}>
        <span className="small">لم يمر بي هذا الموقف</span>
        <input id={`${id}-v`} type="checkbox" role="switch" style={{ width: 22, height: 22, flex: 'none' }} checked={value.variant === 'case'} disabled={busy} aria-controls={`${id}-q`}
          onChange={(e) => onChange({ ...value, variant: e.target.checked ? 'case' : 'own' })} />
      </label>
      <textarea id={`${id}-t`} className="input" rows={6} maxLength={PROOF_MAX} value={value.answer} disabled={busy} data-dimension={d.dimension}
        aria-invalid={bad || undefined} aria-describedby={`${id}-c${bad ? ` ${id}-e` : ''}`}
        onChange={(e) => onChange({ ...value, answer: e.target.value })} onBlur={onBlur} />
      <small id={`${id}-c`} className="muted" style={{ display: 'block' }}>{n} من {PROOF_MAX} حرف{n < PROOF_MIN ? `، والحد الأدنى ${PROOF_MIN}` : ''}</small>
      {bad && <p id={`${id}-e`} className="alert err small">أكمل إجابتك إلى {PROOF_MIN} حرفًا على الأقل.</p>}
    </section>
  );
}

/** حالة إطار أُرسلت إجابته: قراءة أو حديث أو عرض أو مستوى مثبت واعتراض واحد */
function DimState({ dim, busy, later = '', onOffer, onObject }) {
  const id = useId();
  const [text, setText] = useState(null);   // null: صندوق الاعتراض مغلق
  const box = useRef(null);
  const again = useRef(null);
  const open = text !== null;
  const wasOpen = useRef(false);
  useEffect(() => { if (open) box.current?.focus(); else if (wasOpen.current) again.current?.focus(); wasOpen.current = open; }, [open]);
  const [cls, chip] = CHIP[dim.status] || ['', ''];
  const ready = size(text) >= PROOF_NOTE_MIN;
  return (
    <section className="card stack" aria-labelledby={`${id}-h`} data-testid={`proof-state-${dim.dimension}`} data-status={dim.status}>
      <div className="row between">
        <h2 id={`${id}-h`} style={{ fontSize: 'var(--fs-lead)' }}>{dimOf(dim.dimension).title}</h2>
        <span className={`chip ${cls}`}>{chip}</span>
      </div>
      {dim.status === 'open' && <p className="small muted">{later || 'يبقى مستواك هنا مبدئيًا حتى تجيب عن سؤاله.'}</p>}
      {dim.status === 'submitted' && <p className="small">وصلت إجابتك، ويقرؤها من لم يطلع على نتيجة قياسك. رحلتك مستمرة.</p>}
      {dim.status === 'talk' && <><p className="small">{dim.talk}</p><p className="small muted">نتواصل معك لتحديد موعده، ورحلتك مستمرة.</p></>}
      {dim.status === 'offer' && (
        <>
          <p className="small">إجابتك أعلى من نتيجة قياسك. نعرض عليك مستوى <b>{levelOf(dim.offer).title}</b> في هذا الإطار، وقبوله يزيد عمق ما تقرؤه وتكتبه فيه.</p>
          <div className="row">
            <button type="button" className="btn sm" disabled={busy} aria-describedby={`${id}-h`} onClick={() => onOffer(true)}>اقبل المستوى الأعلى</button>
            <button type="button" className="btn ghost sm" disabled={busy} aria-describedby={`${id}-h`} onClick={() => onOffer(false)}>أبقِ مستواي كما هو</button>
          </div>
        </>
      )}
      {dim.status === 'confirmed' && <p className="small">مستواك المثبت: <b>{levelOf(dim.level).title}</b></p>}
      {dim.objecting && <p className="small" data-testid="proof-objecting">وصل اعتراضك، ويحسمه شخص لم يقرأ إجابتك ولم يقرر فيها.</p>}
      {dim.can_object && !open && <p><button type="button" ref={again} className="link small" aria-describedby={`${id}-h`} onClick={() => setText('')}>أعترض على هذا المستوى</button></p>}
      {dim.can_object && open && (
        <div className="stack">
          <label className="small" htmlFor={`${id}-o`}>لماذا ترى أن مستواك مختلف؟ لك اعتراض واحد في كل إطار.</label>
          <textarea id={`${id}-o`} ref={box} className="input" rows={3} maxLength={PROOF_NOTE_MAX} value={text} disabled={busy} aria-describedby={`${id}-n`} onChange={(e) => setText(e.target.value)} />
          <small id={`${id}-n`} className="muted" style={{ display: 'block' }}>{size(text)} من {PROOF_NOTE_MAX} حرف{ready ? '' : `، والحد الأدنى ${PROOF_NOTE_MIN}`}</small>
          <div className="row">
            <button type="button" className="btn sm" disabled={busy || !ready} onClick={() => onObject(text.trim())}>أرسل الاعتراض</button>
            <button type="button" className="link small" disabled={busy} onClick={() => setText(null)}>إلغاء</button>
          </div>
        </div>
      )}
      {dim.answer && dim.status !== 'open' && (
        <details>
          <summary className="small">إجابتك</summary>
          <p className="small muted">{dim.ask?.[dim.variant] || dim.ask?.own}</p>
          <p className="small" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{dim.answer}</p>
        </details>
      )}
    </section>
  );
}

export default function LevelProof({ me, onUpdate, onBack }) {
  const key = `proof:${me.participant.id}`;
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [answers, setAnswers] = useState({});
  const [missing, setMissing] = useState([]);
  const [busy, setBusy] = useState(false);
  const [lost, setLost] = useState([]);
  const [note, say] = useNotice();
  const [st, setSt] = useState({ dirty: false, saving: false, error: false, retrying: false, final: null, savedAt: null });
  const title = useRef(null);
  const live = useRef({});
  const [saver] = useState(() => createAutosave({
    save: async (value, { keepalive }) => {
      const r = await call('proof.save', { answers: value }, keepalive ? { keepalive: true } : null);
      if (r?.success) live.current.base = value;
      else if (r?.code === 'stale' && !live.current.off) live.current.load?.(r.message);
      return r;
    },
    enabled: () => live.current.can,
    onChange: setSt,
  }));

  // رد الخادم بحاله كله: يحل محل ما في الشاشة. ما كُتب هنا ولم يُحفظ يعود من نسخته إن بقي المحفوظ كما كان
  const show = (r) => {
    const saved = answersOf(r.dims);
    const backup = drafts.take(key);
    const back = !canAnswer(r) ? null : saver.state().dirty ? keepAnswers(saver.value, saved) : restoreAnswers(backup, saved);
    Object.assign(live.current, { can: canAnswer(r), base: saved });
    setData(r); setAnswers(back || saved); setMissing([]);
    saver.reset(saved);
    if (back) saver.edit(back);
  };
  // why: رُد الحفظ لأن الحال تغيّر على الخادم. وما لم يُحفظ من النص يبقى أمامه لينسخه إن لم يعد يُقبل
  const load = async (why = null) => {
    setError('');
    const r = await call('proof.mine').catch(() => null);
    if (r?.success && typeof why === 'string' && !live.current.off) {
      say(why, true);
      const base = live.current.base || {};
      if (!canAnswer(r)) setLost(Object.entries(saver.value || {}).filter(([d, x]) => x?.answer?.trim() && x.answer !== base[d]?.answer).map(([d, x]) => [d, x.answer]));
    }
    if (!live.current.off) { if (r?.success) show(r); else setError(r?.message || 'تعذّر فتح الصفحة. حاول مرة أخرى.'); }
  };
  live.current.load = load;
  useEffect(() => {
    live.current.off = false;
    saver.start();
    load();
    const away = () => { if (live.current.can && saver.state().dirty) saver.flush({ keepalive: true }); };
    const vis = () => { if (document.visibilityState === 'hidden') away(); };
    const back = () => saver.online();
    window.addEventListener('pagehide', away);
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('online', back);
    return () => {
      live.current.off = true;
      window.removeEventListener('pagehide', away);
      document.removeEventListener('visibilitychange', vis);
      window.removeEventListener('online', back);
      if (saver.state().dirty) drafts.save(key, { base: live.current.base, answers: saver.value });
      saver.stop();
    };
  }, []);
  const can = !!data && canAnswer(data);
  useUnsavedGuard(st.dirty && can, () => saver.flush({ keepalive: true }));

  // بعد كل فعل: الحال من رده، والحساب من جديد فتتبعه الرحلة والتنقل، والتركيز إلى العنوان فلا يضيع مع البطاقة التي زالت
  const done = async (r, text) => {
    show(r); say(text);
    title.current?.focus({ preventScroll: true });
    title.current?.scrollIntoView?.({ block: 'start' });
    const m = await call('me').catch(() => null);
    if (m?.success && !live.current.off) onUpdate(m);
  };
  const act = async (action, body, text) => {
    setBusy(true); say('');
    // ما كُتب في بقية الأسئلة يُحفظ أولًا، فرد هذا الفعل يحمل إجاباته
    if (live.current.can && saver.state().dirty) await saver.flush();
    const r = await call(action, body).catch(() => null);
    setBusy(false);
    if (r?.success) return done(r, text);
    say(r?.message || 'لم يصل طلبك. حاول مرة أخرى.', true);
    // قرر غيره قبله: الحال الجديد من الخادم
    if (r?.code === 'stale' || r?.code === 'objected') load();
    return undefined;
  };
  const edit = (dimension, value) => {
    const next = { ...answers, [dimension]: value };
    setAnswers(next); saver.edit(next);
    if (missing.includes(dimension) && size(value.answer) >= PROOF_MIN) setMissing(missing.filter((d) => d !== dimension));
  };
  const point = (list) => {
    setMissing(list);
    requestAnimationFrame(() => document.querySelector(`textarea[data-dimension="${list[0]}"]`)?.focus());
  };
  const submit = async () => {
    const short = answersMissing(Object.fromEntries(Object.entries(answers).map(([d, x]) => [d, { answer: x.answer.trim() }])), Object.keys(answers));
    if (short.length) return point(short);
    setBusy(true); say('');
    const r = await saver.exclusive(() => call('proof.submit', { answers }).catch(() => null));
    setBusy(false);
    if (r?.success) return done(r, 'وصلت إجاباتك.');
    if (r?.code === 'incomplete' && r.dimensions?.length) point(r.dimensions);
    say(r?.message || 'لم تُرسل إجاباتك، وهي باقية هنا. حاول مرة أخرى.', true);
    // تغيّر الحال على الخادم (أُرسلت من جهاز آخر، أو فُتح حديث): الحال الجديد بدل زر يُرد دائمًا
    if (r?.code === 'stale') load(r.message);
    return undefined;
  };

  const back = <p><button type="button" className="link small" onClick={onBack}>→ رحلتي</button></p>;
  if (error && !data) return <div className="page narrow stack">{back}<ErrorBox message={error} onRetry={load} /></div>;
  if (!data) return <div className="center-load"><div className="spinner" role="status" aria-label="جارٍ التحميل" /></div>;

  const dims = data.dims || [];
  const asks = can ? dims.filter((d) => d.status === 'open') : [];
  const rest = dims.filter((d) => !asks.includes(d));
  const waiting = !can && dims.length > 0 && dims.every((d) => d.status === 'open');
  const first = firstSprintAr(me.journey);
  const late = data.due_at && new Date(data.due_at) < new Date();
  const state = saveStateOf({ saveErr: st.error, saving: st.saving, dirty: st.dirty, savedAt: st.savedAt });
  return (
    <div className="page narrow stack" data-testid="level-proof">
      {back}
      <header>
        <p className="eyebrow">{data.state === 'done' ? 'مستواك مثبت' : 'مستواك مبدئي'}</p>
        <h1 ref={title} tabIndex={-1} style={{ fontSize: 'var(--fs-h2)' }}>إثبات مستواك</h1>
        <p className="muted">{!dims.length ? 'لا أسئلة لك هنا الآن.'
          : waiting ? `سؤال واحد في كل إطار عن مبادرتك أنت، تُفتح لك قرب نهاية ${first || 'هذه المرحلة'}.`
            : asks.length ? `سؤال واحد في كل إطار عن مبادرتك أنت. ${data.due_at && !late ? `أرسل إجابتك قبل ${fmtDate(riyadhDay(data.due_at))}. ` : ''}رحلتك مستمرة، ولا يوقفها شيء هنا.`
              : 'حالة كل إطار كما هي الآن.'}</p>
      </header>
      <Notice note={note} onClose={() => say('')} reveal />
      {lost.length > 0 && (
        <section className="card stack" data-testid="proof-lost">
          <h2 style={{ fontSize: 'var(--fs-lead)' }}>نص كتبته ولم يُحفظ</h2>
          <p className="small muted">انسخه إن أردته، فهو لا يصل القارئ.</p>
          {lost.map(([d, text]) => <p key={d} className="small" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}><b>{dimOf(d).title}: </b>{text}</p>)}
        </section>
      )}
      {asks.length > 0 && (
        <form className="stack" noValidate onSubmit={(e) => { e.preventDefault(); submit(); }}>
          {asks.map((d) => (
            <Ask key={d.dimension} d={d} value={answers[d.dimension] || { variant: 'own', answer: '' }} bad={missing.includes(d.dimension)} busy={busy}
              onChange={(v) => edit(d.dimension, v)} onBlur={() => { if (saver.state().dirty) saver.flush(); }} />
          ))}
          <div className="row between">
            <button type="submit" className="btn" disabled={busy}>{busy ? 'جارٍ الإرسال…' : 'أرسل إجاباتك'}</button>
            <small className="muted" data-testid="proof-save-state" data-state={state}>{{
              saving: 'جارٍ الحفظ…',
              error: <span role="alert">{st.retrying ? 'لم يُحفظ بعد، ونعيد المحاولة تلقائيًا. ما كتبته باقٍ في هذه الصفحة.' : 'لم يُحفظ، وما كتبته باقٍ في هذه الصفحة.'} <button type="button" className="link small" onClick={() => saver.flush({ force: true })}>أعد المحاولة</button></span>,
              dirty: 'تعديلات غير محفوظة…',
              saved: 'محفوظ',
              idle: 'يُحفظ تلقائيًا أثناء الكتابة',
            }[state]}</small>
          </div>
          <p className="small muted">بعد الإرسال لا تُعدَّل الإجابات. يقرؤها من لم يطلع على نتيجة قياسك.</p>
        </form>
      )}
      {!waiting && rest.map((d) => (
        <DimState key={d.dimension} dim={d} busy={busy} later={can ? '' : `يُفتح سؤاله قرب نهاية ${first || 'هذه المرحلة'}.`}
          onOffer={(accept) => act('proof.offer', { dimension: d.dimension, accept }, accept ? 'ثبت مستواك الأعلى في هذا الإطار.' : 'ثبت مستواك كما هو في هذا الإطار.')}
          onObject={(text) => act('proof.object', { dimension: d.dimension, text }, 'وصل اعتراضك.')} />
      ))}
    </div>
  );
}
