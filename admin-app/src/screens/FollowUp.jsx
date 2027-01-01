// ════════════════════════════════════════════════════════════════
// «موعد متابعة» على مشارك: قسم في ملفه، و«متابعاتك» في رئيسية كاتبه (اعتماد المالك 2026-12-31)
// ════════════════════════════════════════════════════════════════
// الأزرار تظهر لمن دوره يكتب ولو كانت جلسته للاطلاع: الضغط يسأل عن الهوية ثم ينفّذ (identity.js)
import React, { useEffect, useId, useRef, useState } from 'react';
import '../follow-up.css';
import { riyadhDay, weekDay } from '../dates.js';
import { aimFocus, closeFollow, dropDone, finishFollow, lateAr, markOf, quickDays, saveFollow, takeFocus, undoFollow, useFollows } from '../follow-up.js';
import { askIdentity } from '../identity.js';
import { useSessionDraft } from '../session-draft.js';
import { ActionError, useUI } from '../ui.jsx';
import { FOLLOW_MAX, FOLLOW_MIN } from '../../../supabase/functions/leaders-api/followups.js';

const HOME_ROWS = 3;
const now = () => riyadhDay(new Date());
const noteHref = (pid) => `#/leaders/participants/${encodeURIComponent(pid)}?tab=log`;

function DayPick({ day, onDay, today, legend = 'متى؟', busy, children }) {
  const list = quickDays(today);
  const [other, setOther] = useState(() => !!day && !list.some((x) => x.day === day));
  return (
    <fieldset className="fu-days" disabled={busy}><legend>{legend}</legend>
      {list.map((x) => <button key={x.day} type="button" aria-pressed={!other && day === x.day} onClick={() => { setOther(false); onDay(x.day, true); }}>{x.label}</button>)}
      <button type="button" aria-pressed={other} onClick={() => setOther(true)}>يوم آخر</button>
      {other && <span className="fu-other"><input type="date" aria-label="اليوم" min={today} value={day} onChange={(e) => onDay(e.target.value, false)} />{children}</span>}
    </fieldset>
  );
}

/** نموذج الموعد: جديد (f فارغ) أو تعديل. مسودته باسم المشارك، فلا يضيع ما كُتب مع تأكيد الهوية أو تبديل التبويب */
export function FollowForm({ participantId, f, onClose }) {
  const { toast } = useUI();
  const today = now(), h = useId();
  const [v, setV, { clear }] = useSessionDraft(`follow.${f?.id || participantId}`, { body: f?.body || '', due_on: f && f.due_on >= today ? f.due_on : quickDays(today)[0].day });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const box = useRef(null), here = useRef(true);
  useEffect(() => { here.current = true; box.current?.focus(); return () => { here.current = false; }; }, []);
  const save = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setErr('');
    const r = await saveFollow({ ...(f ? { id: f.id } : { participant_id: participantId }), ...v });
    setBusy(false);
    if (r.success) { clear(); toast(`حُفظ الموعد، ويظهر في رئيسيتك ${weekDay(v.due_on)}`); onClose(); }
    else if (here.current) setErr(r.message);
    else toast(r.message, 'error');
  };
  return (
    <form className="fu-form" aria-labelledby={h} onSubmit={save}>
      <h2 id={h}>موعد متابعة</h2>
      <label className="fu-what"><span>ما الذي ستفعله؟</span>
        <input ref={box} type="text" maxLength={FOLLOW_MAX} value={v.body} onChange={(e) => setV({ ...v, body: e.target.value })} placeholder="أتصل لأسأل عن موعد تسليم البطاقة" /></label>
      <DayPick day={v.due_on} onDay={(due_on) => setV((x) => ({ ...x, due_on }))} today={today} />
      {v.due_on && <p className="stg-m">يظهر في رئيسيتك {weekDay(v.due_on)}، ويبقى حتى تنجزه. لا يراه المشارك.</p>}
      <ActionError message={err} />
      <p className="stg-line-acts"><button className="stg-do" disabled={busy || v.body.trim().length < FOLLOW_MIN || !v.due_on}>{busy ? 'لحظة…' : 'احفظ الموعد'}</button><button type="button" className="stg-act quiet" onClick={() => { clear(); aimFocus(f?.id); onClose(); if (!f) setTimeout(() => document.getElementById('fu-open')?.focus(), 0); }}>إلغاء</button></p>
    </form>
  );
}

/** أفعال الموعد لكاتبه: تم وأجّله، وبعد الإنجاز ملاحظة أو تراجع. before وafter: ما تضيفه الشاشة بجانبها */
function Acts({ f, place = 'home', before, after, onNote }) {
  const { toast } = useUI();
  const [later, setLater] = useState(false);
  const [day, setDay] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const here = useRef(true), box = useRef(null), was = useRef(null);
  const state = f.done ? 'done' : later ? 'later' : 'open';
  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);
  // تبدّلت الأزرار بفعله: يبقى التركيز في السطر نفسه. ولا يُنتزع من موضع آخر انتقل إليه
  useEffect(() => {
    const moved = was.current !== null && was.current !== state;
    was.current = state;
    if ((moved || takeFocus(f.id)) && [document.body, null].includes(document.activeElement)) box.current?.querySelector('button, a')?.focus();
  }, [state, f.id]);
  const run = async (job, said) => {
    if (busy) return;
    setBusy(true); setErr('');
    const r = await job();
    setBusy(false);
    if (r.success) { setLater(false); if (said) toast(said); }
    // أعاد تأكيد الهوية رسم الشاشة: يُقال الخطأ في شريطها لا في سطر زال
    else if (here.current) setErr(r.message);
    else toast(r.message, 'error');
  };
  const move = (due_on) => run(() => saveFollow({ id: f.id, due_on }), `أُجّل إلى ${weekDay(due_on)}`);
  if (f.done) return (
    <div ref={box}><p className="stg-m" role="status">تم.</p>
      <p className="stg-line-acts"><a className="stg-act" href={noteHref(f.participant_id)} onClick={(e) => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; dropDone(f); if (onNote) { e.preventDefault(); onNote(); } }}>أضف ملاحظة في ملفه</a>
        <button type="button" className="stg-act quiet" disabled={busy} onClick={() => run(() => undoFollow(f))}>تراجع</button></p>
      <ActionError message={err} /></div>
  );
  return (
    <div ref={box}>{later
      ? <><DayPick legend="أجّله إلى" day={day} today={now()} busy={busy} onDay={(d, go) => { setDay(d); if (go) move(d); }}><button type="button" className="stg-act" disabled={busy || !day} onClick={() => move(day)}>أجّله</button></DayPick>
        <p className="stg-line-acts"><button type="button" className="stg-act quiet" onClick={() => setLater(false)}>إلغاء</button></p></>
      : <p className="stg-line-acts">{before}
        <button type="button" className="stg-act" disabled={busy} onClick={() => run(() => finishFollow(f, place))}>تم</button>
        <button type="button" className="stg-act quiet" disabled={busy} onClick={() => { setDay(''); setLater(true); }}>أجّله</button>{after}</p>}
      <ActionError message={err} /></div>
  );
}

const When = ({ f }) => { const t = now(); return <span className={f.due_on < t ? 'stg-late' : undefined}>{f.due_on === t ? 'اليوم' : weekDay(f.due_on)}</span>; };

/** موعد كتبه من لم يعد يكتب في اللوحة: لا أحد غيرنا يغلقه */
function CloseOther({ f }) {
  const { toast } = useUI();
  const [busy, setBusy] = useState(false);
  const close = async () => { setBusy(true); const r = await closeFollow(f); setBusy(false); toast(r.success ? 'أُغلق الموعد' : r.message, !r.success && 'error'); };
  return <p className="stg-line-acts"><button type="button" className="stg-act quiet" disabled={busy} onClick={close}>أغلق الموعد</button></p>;
}

/** سطر «من يتابعه» تحت اسم المشارك في القوائم. لا شيء لمن لا يتابعه أحد */
export function FollowMark({ list }) {
  const m = markOf(list);
  return m && <p className={`dy-s fu-mark${m.late ? ' is-late' : ''}`}>{m.text}</p>;
}
/** تعذّرت قراءة المتابعات: يُقال فوق القائمة، فلا يُظن أن أحدًا لا يتابعهم */
export const MarksFailed = ({ marks }) => (marks.failed ? <p className="dy-s" role="alert">تعذّر عرض من يتابعهم. <button type="button" className="stg-act" onClick={marks.retry}>حاول مرة أخرى</button></p> : null);

/** في ملف المشارك: موعدي وأفعاله ورقم الاتصال، ثم مواعيد غيري باسم كاتبها. follows من useFollows(pid) في صاحب الشاشة */
export function FileFollow({ participantId, follows, phone, masked, open, onOpen, onNote }) {
  const { items, ready, failed, canAct, retry } = follows;
  const h = useId();
  if (!ready) return null;
  if (failed) return <p className="stg-m fu-now" role="alert">تعذّر عرض موعد المتابعة. <button type="button" className="stg-act" onClick={retry}>حاول مرة أخرى</button></p>;
  const mine = items.find((x) => x.mine), others = items.filter((x) => !x.mine);
  const call = phone ? <a className="stg-act" href={`tel:${String(phone).replace(/[^\d+]/g, '')}`}>اتصل <bdi dir="ltr">{phone}</bdi></a>
    : masked && <button type="button" className="stg-act" onClick={() => askIdentity({})}>أظهر رقمه</button>;
  return (
    <>
      {open && canAct ? <FollowForm key={mine?.id || 'new'} participantId={participantId} f={mine && !mine.done ? mine : null} onClose={() => onOpen(false)} />
        : mine && (
          <section className="fu-now" aria-labelledby={h}>
            <h2 id={h}>موعد متابعة</h2>
            <p className="fu-lead">{mine.body}</p>
            {!mine.done && <p className="stg-m"><When f={mine} /></p>}
            {canAct && <Acts f={{ ...mine, participant_id: participantId }} place="file" onNote={onNote} before={call} after={<button type="button" className="stg-act quiet" onClick={() => onOpen(true)}>عدّله</button>} />}
          </section>
        )}
      {others.length > 0 && (
        <section className="fu-now" aria-labelledby={`${h}o`}>
          <h2 id={`${h}o`}>{mine || open ? 'متابعة من غيرك' : 'موعد متابعة'}</h2>
          <ul role="list">{others.map((x) => <li key={x.id}><p className="fu-lead">{x.body}</p><p className="stg-m"><When f={x} />، من {x.by || 'الإدارة'}</p>{x.orphan && canAct && <CloseOther f={x} />}</li>)}</ul>
        </section>
      )}
    </>
  );
}

/** في الرئيسية: ما حلّ يومه أو فات، وما بعده مطوي في سطر. لا يظهر القسم لمن لا متابعة له */
export function HomeFollow() {
  const { items, ready, failed, canAct, retry } = useFollows();
  const [all, setAll] = useState(false);
  const [next, setNext] = useState(false);
  if (!ready || (!failed && !items.length)) return null;
  const today = now();
  // المنجز قبل قليل يبقى في موضعه للتراجع، ولا يأخذ مكان قائم ولا يُعد معه
  const live = items.filter((x) => !x.done);
  const due = live.filter((x) => x.due_on <= today), later = live.filter((x) => x.due_on > today);
  const shown = all ? due : due.slice(0, HOME_ROWS);
  const rows = items.filter((x) => (x.done ? x.due_on <= today || !next : shown.includes(x)));
  const row = (x) => (
    <li key={x.id} data-fu={x.id}>
      <div className="fu-who"><a href={`#/leaders/participants/${encodeURIComponent(x.participant_id)}`}>{x.name || 'ملف المشارك'}</a>
        {!x.done && (x.due_on < today ? <span className="stg-late">{lateAr(x.due_on, today)}</span> : x.due_on > today && <span className="stg-m">{weekDay(x.due_on)}</span>)}</div>
      {!x.done && <p>{x.body}</p>}
      {canAct && <Acts f={x} />}
    </li>
  );
  return (
    <section className="fu-home" aria-labelledby="fu-home-h">
      <h2 id="fu-home-h">متابعاتك</h2>
      {failed ? <p className="stg-m" role="alert">تعذّر عرضها الآن. <button type="button" className="stg-act" onClick={retry}>حاول مرة أخرى</button></p>
        : rows.length ? <ul role="list">{rows.map(row)}</ul> : <p className="stg-m">لا متابعة اليوم.</p>}
      {due.length > shown.length && <button type="button" className="stg-act" onClick={() => setAll(true)}>اعرض الباقي ({due.length - shown.length})</button>}
      {next && <ul role="list">{items.filter((x) => x.due_on > today).map(row)}</ul>}
      {later.length > 0 && !next && <button type="button" className="stg-act quiet" onClick={() => setNext(true)}>القادمة {later.length}، أقربها {weekDay(later[0].due_on)}</button>}
    </section>
  );
}
