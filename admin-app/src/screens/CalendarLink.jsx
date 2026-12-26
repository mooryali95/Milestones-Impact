// رابط تقويم المدير (calendar-feed.ts): اشتراك واحد في Google أو Apple أو Outlook يتحدث بنفسه، ويُستبدل أو يُوقف متى شاء.
// الرابط مفتاح دائم: يصل من الخادم لجلسة بعامل ثانٍ وحدها، وغيرها يرى الحالة وطريق التفعيل.
import React, { useEffect, useState } from 'react';
import { L, weekTime } from '../leaders.js';
import { useCopy, useUI } from '../ui.jsx';

const APPS = [['google', 'Google'], ['webcal', 'Apple'], ['office', 'Outlook للعمل'], ['outlook', 'Outlook الشخصي']];

export default function CalendarLink() {
  const { toast, confirm } = useUI();
  const copy = useCopy();
  const [d, setD] = useState(null);
  const [busy, setBusy] = useState(false);
  const load = () => { setD(null); L('admin.calendar-link').then(setD); };
  useEffect(() => {
    let live = true;
    L('admin.calendar-link').then((r) => { if (live) setD(r); });
    return () => { live = false; };
  }, []);

  const run = async (op, done, ask, ok) => {
    if (ask && !(await confirm(ask, { danger: true, ok }))) return;
    setBusy(true);
    const r = await L('admin.calendar-link-set', { op });
    setBusy(false);
    if (!r.success) { toast('❌ ' + r.message, 'error'); return; }
    setD(r); toast(done);
  };

  let body;
  if (!d) body = <div className="pk-sub">جارٍ التحميل...</div>;
  else if (!d.success) body = <div className="pk-sub">{d.message} <button type="button" className="la-link" onClick={load}>أعد المحاولة</button></div>;
  // دور العرض لا ينشئ رابطًا، فلا تُعرض له البطاقة إلا ليوقف رابطًا من دور سابق
  else if (!d.can_write && !d.active) return null;
  else if (!d.ready) body = <div className="pk-sub">غير مفعّل بعد في قاعدة البيانات.</div>;
  else if (!d.active) {
    body = (
      <>
        <div className="security-note">اشترك مرة واحدة، فتظهر جلسات الدفعات وبداية كل سبرنت ونهايته والأيام المحجوبة في تقويمك بالتاريخين الميلادي والهجري، وتتحدث بنفسها. بلا أسماء مشاركين ولا روابط اجتماعات.</div>
        <button type="button" className="btn-sm primary" disabled={busy} onClick={() => run('on', '✅ رابط تقويمك جاهز')}>أنشئ رابط تقويمي</button>
      </>
    );
  } else {
    body = (
      <>
        {d.url ? (
          <div className="la-row" role="group" aria-label="أضف إلى تقويمك">
            {APPS.map(([k, name]) => <a key={k} className="btn-sm ghost" href={d.links[k]} {...(k === 'webcal' ? {} : { target: '_blank', rel: 'noopener noreferrer' })}>{name}</a>)}
            <button type="button" className="btn-sm ghost" onClick={() => copy(d.url, 'نُسخ رابط التقويم')}>انسخ الرابط</button>
          </div>
        ) : <div className="pk-sub">{d.can_write ? 'الرابط مفعّل. لعرضه اضغط «فعّل الكتابة» أعلى اللوحة.' : 'توقف تحديث تقويمك لأن صلاحيتك صارت للعرض فقط.'}</div>}
        <div className="pk-sub" style={{ marginTop: 10 }}>{d.last_read_at ? `آخر قراءة من تقويمك: ${weekTime(d.last_read_at)}` : 'لم يقرأه تقويم بعد.'}</div>
        <div className="pk-sub">سرعة التحديث يحددها تطبيق التقويم، وقد تبلغ يومًا في Google. ومن يملك الرابط يرى المواعيد، فاستبدله إن وصل إلى غيرك.</div>
        <div className="la-row" style={{ marginTop: 10 }}>
          {d.url && <button type="button" className="btn-sm ghost" disabled={busy} onClick={() => run('rotate', '✅ رابط جديد. أضفه إلى تقويمك', 'استبدال الرابط؟ يتوقف القديم فورًا، وتضيف الجديد إلى تقويمك.', 'استبدله')}>استبدل الرابط</button>}
          <button type="button" className="btn-sm danger" disabled={busy} onClick={() => run('off', '✅ أُوقف رابط التقويم', 'إيقاف الرابط؟ يتوقف تحديث تقويمك.', 'أوقف الرابط')}>أوقفه</button>
        </div>
      </>
    );
  }
  return (
    <div className="settings-section">
      <div className="settings-section-title">تقويمي</div>
      {body}
    </div>
  );
}
