// تقويم رحلتي (calendar-feed.ts): اشتراك واحد في تقويم المشارك يتحدث بنفسه، ويُستبدل أو يُوقف متى شاء.
// سطر في «ملفي» (row من step.jsx) بحاله، وفي رحلة السبرنتات سطر يُفتح تحت خريطتها (fold): لا يُقرأ الرابط قبل فتحه.
import React, { useEffect, useRef, useState } from 'react';
import { call } from '../api.js';
import { askConfirm } from '../ConfirmDialog.jsx';
import { fmtWhen } from '../journey-copy.js';

const APPS = [['webcal', 'Apple'], ['google', 'Google'], ['office', 'Outlook للعمل'], ['outlook', 'Outlook الشخصي']];
const T = { title: 'تقويم رحلتي', fold: 'أضف مواعيدك إلى تقويمك', privacy: 'من يفتح له تقويمك يرى هذه المواعيد، فأوقفه متى شئت.' };

function Body({ d, load, onDone }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState(null);
  const at = useRef(null);
  const run = async (op, text, ask) => {
    if (ask && !(await askConfirm(ask.q, { ok: ask.ok, danger: true }))) return;
    setBusy(true); setNote(null);
    const r = await call('me.calendar-link-set', { op });
    setBusy(false);
    if (r.success) { onDone(r); setNote({ text }); at.current?.focus(); } else setNote({ text: r.message, bad: true });
  };
  const copy = async () => { try { await navigator.clipboard.writeText(d.url); setNote({ text: 'نُسخ رابط التقويم.' }); } catch { setNote({ text: 'تعذّر النسخ. اضغط مطولًا على أحد الأزرار وانسخ رابطه.', bad: true }); } };
  if (!d) return <p className="small muted">جارٍ التحميل…</p>;
  if (!d.success) return <p className="small muted" role="alert">{d.message} <button type="button" className="link" onClick={load}>أعد المحاولة</button></p>;
  return (
    <div className="stack" ref={at} tabIndex={-1} role="group" aria-label={T.title}>
      {!d.active ? (
        <>
          <p className="small muted">اشترك مرة واحدة، فتظهر جلساتك ومواعيد رحلتك في تقويمك وتتحدث إن تغيّر موعد. {T.privacy}</p>
          <div className="row"><button type="button" className="btn sm" disabled={busy} onClick={() => run('on', 'رابط تقويمك جاهز. اختر تطبيقك.')}>{busy ? 'جارٍ التجهيز…' : 'أنشئ رابط تقويمي'}</button></div>
        </>
      ) : (
        <>
          <p className="small">على iPhone اختر Apple. وGoogle وOutlook يُضافان من متصفح الحاسوب، ثم تظهر المواعيد في هاتفك.</p>
          <div className="row">
            {APPS.map(([k, name]) => <a key={k} className="btn ghost sm" href={d.links[k]} aria-label={`أضف إلى تقويم ${name}`} {...(k === 'webcal' ? {} : { target: '_blank', rel: 'noopener noreferrer' })}>{name}</a>)}
            <button type="button" className="btn ghost sm" onClick={copy}>انسخ الرابط</button>
          </div>
          <p className="small muted">{d.last_read_at ? `آخر قراءة من تقويمك: ${fmtWhen(d.last_read_at)}.` : 'لم يقرأه تقويم بعد.'} تطبيق التقويم يحدد سرعة التحديث، وقد تبلغ يومًا. {T.privacy}</p>
          <div className="row">
            <button type="button" className="link small" disabled={busy} onClick={() => run('rotate', 'رابط جديد. أضفه إلى تقويمك.', { q: 'استبدال الرابط؟ يتوقف الرابط الحالي في كل تقويم أضفته إليه، وتضيف الجديد مكانه.', ok: 'استبدل الرابط' })}>استبدل الرابط</button>
            <button type="button" className="link small" disabled={busy} onClick={() => run('off', 'أُوقف رابط تقويمك. احذف الاشتراك من تطبيق التقويم لتزول مواعيده.', { q: 'إيقاف الرابط؟ لا تصل تقويمك مواعيد بعده.', ok: 'أوقف الرابط' })}>أوقف الرابط</button>
          </div>
        </>
      )}
      <p className={note?.bad ? 'alert err' : 'small'} role="status" data-testid="my-calendar-note" hidden={!note}>{note?.text}</p>
    </div>
  );
}
// قبل الترحيل ولحساب العرض (ready=false) لا سطر. ومن خرج من البرنامج يراها ليوقف رابطًا قائمًا وحده
const shown = (d) => !d || !d.success || (d.ready && (d.active || d.can_open));

export default function MyCalendar({ fold = false, row: R = null }) {
  const [open, setOpen] = useState(false);
  const [d, setD] = useState(null);
  const [known, setKnown] = useState(false);   // بعد أول رد: لا سطر يظهر ثم يختفي
  const on = useRef(true);
  const load = () => { setD(null); call('me.calendar-link').then((r) => { if (on.current) { setD(r); setKnown(true); } }); };
  useEffect(() => { on.current = true; if (!fold || open) load(); return () => { on.current = false; }; }, [fold, open]);
  if (!shown(d)) return fold && open ? <p className="small muted spr-cal">رابط التقويم غير متاح الآن.</p> : null;
  const body = <Body d={d} load={load} onDone={setD} />;
  if (R) return !known ? null : <R id="calendar" title={T.title} value={!d?.success ? null : d.active ? 'مفعّل' : 'غير مفعّل'} data-testid="my-calendar">{body}</R>;
  return (
    <details className="spr-cal" data-testid="my-calendar" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{T.fold}</summary>
      {open && body}
    </details>
  );
}
