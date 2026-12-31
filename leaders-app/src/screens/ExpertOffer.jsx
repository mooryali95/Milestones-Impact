// ════════════════════════════════════════════════════════════════
// عرض خدمة للخبير: leaders.sunkvalue.com/offer?t=<الرمز>
// ════════════════════════════════════════════════════════════════
// الرابط وحده هو الإذن، ومهلته 24 ساعة. قبل القبول يرى الخبير الاسم الأول
// والخدمة والبُعد والمستوى فقط؛ وبعده يُبلَّغ المشارك باسم خبيره.
import React, { useEffect, useState } from 'react';
import { call } from '../api.js';
import { linkToken } from '../link-token.js';
import { xpPath } from '../xp-route.js';
import { transientFail } from '../xp-triage.js';
import { ErrorBox } from '../ui.jsx';
import { useLinkPage } from '../link-page.js';
import { countAr, LEVEL_HIDDEN_AR } from '../../../supabase/functions/leaders-api/labels.js';

const left = (iso) => {
  const h = Math.max(0, Math.round((Date.parse(iso) - Date.now()) / 36e5));
  return h >= 1 ? countAr(h, 'ساعة واحدة', 'ساعتان', 'ساعات', 'ساعة') : 'أقل من ساعة';
};

export default function ExpertOffer() {
  const [t] = useState(() => linkToken());
  const [d, setD] = useState(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  // بعد القبول من رابط البريد (H11): المشارك الذي قُبل طلبه، ليُفتح ملفه وفيه «اقترح جلسة»
  const [nextPid, setNextPid] = useState(null);
  const [error, setError] = useState('');
  const [phone, page] = useLinkPage();
  const load = () => { setD(null); call('offer.get', { t }).then(setD); };
  useEffect(load, [t]);

  // gone: رد الخادم بأن العرض لم يعد قائمًا (انتهت مهلته أو أُغلق)، فلا تبقى الأزرار تَعِد بما لا يقع
  const [gone, setGone] = useState(false);
  const respond = async (accept) => {
    setBusy(true); setError('');
    const r = await call('offer.respond', { t, accept });
    setBusy(false);
    if (r.success) { setDone(accept ? 'accepted' : 'declined'); if (accept && r.next === 'session' && r.participant_id) setNextPid(r.participant_id); } else { setError(r.message); if (r.code === 'gone') setGone(true); }
  };

  if (!d) return <div className="center-load"><div className="spinner" /></div>;
  // انقطاع الشبكة ليس رابطًا منتهيًا: يُعاد من مكانه
  if (transientFail(d)) return <div className={page('page narrow')}><div className="card stack"><h1 className="as-h2">تعذّر فتح العرض</h1><ErrorBox message={d.message} onRetry={load} /></div></div>;
  if (!d.success) return <div className={page('page narrow')}><div className="card stack"><h1 className="as-h2">العرض غير متاح</h1><p className="muted">{d.message}</p></div></div>;
  const o = d.offer;
  // كل حالة غير «معروض» منتهية بنصها (links-expert-6): المقبول من الرابط أو من اللوحة، والمكتمل، وما أُغلق؛ وبعد القبول طريق إلى اللوحة
  const end = done === 'declined' ? ['شكرًا لك', 'سُجّل اعتذارك، وعُرض الطلب على خبير آخر.', false]
    : done === 'accepted' || o.status === 'accepted' ? ['قُبل الطلب', 'أُبلغ المشارك باسمك، وتجده مع تفاصيله ومواعيد الجلسات في لوحة الخبير.', true]
      : o.status === 'completed' ? ['اكتملت هذه الخدمة', 'أُغلقت الخدمة بعد أدائها، وتجدها وتقييمها في لوحة الخبير.', true]
        : o.status !== 'offered' ? ['لم يعد هذا العرض قائمًا', 'أُغلق هذا الطلب أو عُرض على خبير آخر، ولا يلزمك شيء.', false]
          : null;
  if (end) {
    return (
      <div className={page('page narrow')}><div className="card milestone-card stack">
        {end[2] && <div className="badge"><span aria-hidden="true">✓</span></div>}
        <h1 className="as-h2">{end[0]}</h1>
        <p className="muted">{end[1]}</p>
        {nextPid && done === 'accepted' && <p className="small">الخطوة التالية: اقترح عليه جلسة من ملفه.</p>}
        {nextPid && done === 'accepted' && <a className="btn" href={xpPath(nextPid)} data-testid="xo-next-session">اقترح جلسة</a>}
        {end[2] && <a className={nextPid && done === 'accepted' ? 'btn ghost' : 'btn'} href="/x">افتح لوحة الخبير</a>}
      </div></div>
    );
  }
  const expired = !!o.expires_at && Date.parse(o.expires_at) <= Date.now();
  const closed = expired || gone;
  const said = error && <div className="alert err" role="alert">{error}</div>;
  const calm = <p className="small muted">إن لم ترد خلال المهلة يُعرض الطلب على الخبير التالي، ولا يؤثر الاعتذار على ملفك.</p>;
  return (
    <div className={page('page narrow')}>
      <div className="card stack xo">
        <p className="eyebrow">طلب خدمة</p>
        <h1 className="as-h2">أهلًا {o.expert}</h1>
        <p className="muted">رشّحك النظام لخدمة مشارك في برنامج القادة، بناءً على تخصصك وسعتك المتاحة.</p>
        <dl className="xo-facts">
          <div><dt>الخدمة</dt><dd>{o.role_ar}</dd></div>
          {o.dimension_ar && <div><dt>البُعد</dt><dd>{o.dimension_ar}</dd></div>}
          {(o.level_ar || o.level_hidden) && <div><dt>مستوى المشارك</dt><dd>{o.level_ar || LEVEL_HIDDEN_AR}</dd></div>}
          {o.context && <div><dt>التوقيت</dt><dd>{o.context}</dd></div>}
          {o.note && <div className="xo-note"><dt>ما يحتاجه</dt><dd>{o.note}</dd></div>}
          <div><dt>المشارك</dt><dd>{o.participant}</dd></div>
          {o.expires_at && <div className="xo-due"><dt>المهلة</dt><dd>{expired ? 'انتهت' : left(o.expires_at)}</dd></div>}
        </dl>
        {(!phone || closed) && said}
        {closed ? <p className="alert info" role="status">{expired ? 'انتهت مهلة هذا العرض، ويُعرض الطلب على الخبير التالي. لا يلزمك شيء.' : 'لم يعد هذا العرض قائمًا، ولا يلزمك شيء.'}</p> : <>
          {phone && calm}
          <div className={phone ? 'stp-act' : 'row xo-acts'}>
            {phone && said}
            <button className={phone ? 'btn gold' : 'btn'} disabled={busy} onClick={() => respond(true)}>أقبل الطلب</button>
            <button className="btn ghost" disabled={busy} onClick={() => respond(false)}>أعتذر هذه المرة</button>
          </div>
          {!phone && calm}
        </>}
      </div>
    </div>
  );
}
