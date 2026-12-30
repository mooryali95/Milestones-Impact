// جلسات الخبير الفردية (coach-thread.js): قبل الجلسة موجزها وآخر خطوة، وبعدها تأكيد الحضور وخطوة واحدة يراها المشارك
import React, { useEffect, useRef, useState } from 'react';
import { xpCall } from '../api.js';
import { askConfirm } from '../ConfirmDialog.jsx';
import { useKeepFocus } from '../keep-focus.js';
import { usePhone } from '../xp-sheet.js';
import { fmtWhen } from '../journey-copy.js';
import { XP_DAY_AR } from '../xp-people-text.js';
import { STEP_MAX, THREAD_AR } from '../../../supabase/functions/leaders-api/coach-thread.js';

/** قبل الجلسة: سؤال سبرنته وما بقي بيده بالاسم، وآخر خطوة بسؤالها */
export function SessionBrief({ s, onFile }) {
  const [open, setOpen] = useState(false);
  const [b, setB] = useState(null);
  const [err, setErr] = useState('');
  const load = async () => {
    setErr('');
    const r = await xpCall('xp.session-brief', { id: s.id });
    if (r?.success) setB(r); else setErr(r?.message || 'تعذّر تحميل الموجز، حاول بعد قليل');
  };
  const toggle = () => { if (!open && !b) load(); setOpen(!open); };
  const id = `brief-${s.id}`;
  return (
    <div className="xpp-brief" data-testid="session-brief">
      <button type="button" className="link small" aria-expanded={open} aria-controls={id} aria-label={`قبل الجلسة: ${s.participant}`} onClick={toggle}>قبل الجلسة</button>
      <div id={id} hidden={!open} className="stack" role="status">
        {err ? <p className="small">{err} <button type="button" className="link small" onClick={load}>حاول مرة أخرى</button></p>
          : !b ? <p className="small muted">لحظة…</p> : <>
            {b.last && <p><b>ابدأ بسؤال: هل تمت؟</b> <span data-testid="brief-step">{b.last.text}</span> <small className="muted">{b.last.mine === false ? 'اتُّفق عليها مع خبير آخر' : 'اتفقتما عليها'} {fmtWhen(b.last.at)}</small></p>}
            {b.now && <p>{[b.now.no, b.now.title].filter(Boolean).join('، ')}{b.now.ask ? `: ${b.now.ask}` : ''}</p>}
            {b.now && <p className="small muted">{b.now.left.length ? `بقي بيده: ${b.now.left.join('، ')}` : 'سلّم ما عليه حتى الآن'}{b.now.review.length ? `. وينتظر المراجعة: ${b.now.review.join('، ')}` : ''}.</p>}
            {!b.last && !b.now && <p className="small muted">لا شيء سابق لهذه الجلسة.</p>}
            {b.file && <div className="row"><button type="button" className="btn ghost sm" onClick={() => onFile(s.participant_id)}>افتح ملفه</button></div>}
          </>}
      </div>
    </div>
  );
}

function ConfirmRow({ s, onSaved }) {
  const start = s.status === 'booked' ? null : s.status;
  const [pick, setPick] = useState(null);
  const [step, setStep] = useState(s.step || '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const box = useRef(null), opener = useRef(null), was = useRef(null);
  // إلى الحقل عند فتحه، وإلى الزر الذي فتحه عند إغلاقه: لا يسقط التركيز إلى أول الصفحة
  useEffect(() => { if (pick === 'attended') box.current?.focus(); else if (was.current) opener.current?.focus(); was.current = pick; }, [pick]);
  const save = async (status) => {
    if (status === 'no_show' && !(await askConfirm(`تسجيل غياب ${s.participant}؟ يظهر له تنبيه بغيابه في رحلته. إن تأجلت الجلسة أو لم تنعقد فاطلب من فريق البرنامج إلغاءها.`, { ok: 'سجّل الغياب' }))) return undefined;
    setBusy(true); setErr('');
    const r = await xpCall('xp.coaching-mark', { id: s.id, status, ...(status === 'attended' ? { step } : {}) });
    setBusy(false);
    if (!r?.success) return setErr(r?.message || 'تعذّر الحفظ، حاول بعد قليل');
    setPick(null);
    return onSaved(status === 'attended' ? `أكّدت حضور ${s.participant}${r.step ? '، والخطوة ظاهرة له الآن' : ''}.` : `سجّلت أن ${s.participant} لم يحضر.`);
  };
  const open = start !== 'attended' ? 'حضر' : s.step ? 'عدّل الخطوة' : 'اكتب الخطوة';
  return (
    <div className="xpp-confirm stack" role="group" aria-label={`${s.participant}، ${fmtWhen(s.starts_at)}`} data-testid="session-confirm" data-state={s.mark}>
      <div className="row between wrap"><span><b className="xpp-who">{s.participant}</b> <small className="muted">{fmtWhen(s.starts_at)}</small></span>
        {start && <span className={`chip ${start === 'attended' ? 'ok' : ''}`}>{start === 'attended' ? 'حضر' : 'لم يحضر'}</span>}</div>
      {start === 'attended' && pick !== 'attended' && s.step && <p className="small">الخطوة: {s.step}</p>}
      {pick !== 'attended' && (
        <div className="row wrap">
          <button ref={opener} type="button" className="btn sm" disabled={busy} aria-label={`${open}: ${s.participant}`} onClick={() => setPick('attended')}>{open}</button>
          {s.mark !== 'step' && start !== 'no_show' && <button type="button" className="btn ghost sm" disabled={busy} aria-label={`لم يحضر: ${s.participant}`} onClick={() => save('no_show')}>لم يحضر</button>}
        </div>
      )}
      {pick === 'attended' && (
        <div className="stack">
          <label className="field"><span>خطوة واحدة اتفقتما عليها (اختياري)</span>
            <textarea ref={box} className="input" rows={2} maxLength={STEP_MAX} value={step} onChange={(e) => setStep(e.target.value)} placeholder="مثال: يعرض خطة القياس على مديره قبل الخميس" /></label>
          <p className="small muted">{THREAD_AR.seenXp}</p>
          <div className="row"><button type="button" className="btn sm" disabled={busy} onClick={() => save('attended')}>{busy ? 'يحفظ…' : 'احفظ'}</button>
            <button type="button" className="link small" onClick={() => { setPick(null); setStep(s.step || ''); setErr(''); }}>إلغاء</button></div>
        </div>
      )}
      {err && <p className="alert err small" role="alert">{err}</p>}
    </div>
  );
}

/** ما ينتظر تأكيده أولًا، وما أكده في أسبوعه مطوي للتعديل */
export function ConfirmSessions({ sessions, onSaved }) {
  const mine = (sessions || []).filter((s) => s.mark);
  const wait = mine.filter((s) => s.mark === 'confirm'), rest = mine.filter((s) => s.mark !== 'confirm');
  const [head, keep] = useKeepFocus([sessions]);
  const phone = usePhone();
  // ما فتحه أو أغلقه بيده يبقى، وما كان مفتوحًا والجهاز بالعرض لا ينطوي على خطوة تُكتب حين يدور
  const [own, setOwn] = useState(null);
  const wide = useRef(false);
  wide.current ||= !wait.length && !phone;
  const shown = own ?? wide.current;
  if (!mine.length) return null;
  const row = (s) => <ConfirmRow key={`${s.id}:${s.status}`} s={s} onSaved={(t) => { keep(); onSaved(t); }} />;
  return (
    <section className="card stack" aria-labelledby="xp-confirm" data-testid="xp-confirm">
      <h2 className={phone && !wait.length ? 'sr-only' : 'as-h3'} id="xp-confirm" ref={head} tabIndex={-1}>{wait.length ? 'أكّد حضور جلساتك' : 'جلساتك هذا الأسبوع'}</h2>
      {wait.map(row)}
      {/* شجرة واحدة في الحالين: خلو الانتظار يفتحها ولا يعيد تركيبها، فلا تضيع خطوة تُكتب فيها */}
      {rest.length > 0 && <details className="xi-row is-own" open={shown} onToggle={(e) => { if (e.target === e.currentTarget && e.currentTarget.open !== shown) setOwn(e.currentTarget.open); }}><summary className="small"><span>أكّدتها هذا الأسبوع</span><small className="xi-n">{XP_DAY_AR.groups(rest.length)}</small></summary><div className="stack">{rest.map(row)}</div></details>}
    </section>
  );
}
