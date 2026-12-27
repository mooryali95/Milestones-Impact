// ════════════════════════════════════════════════════════════════
// قيّم خبيرك: بطاقة في الرحلة بعد كل جلسة منعقدة أو خدمة مكتملة
// ════════════════════════════════════════════════════════════════
// ثلاثة معايير من 1 إلى 5 (RATE_TO_EXPERT من الخادم). يرى الخبير المتوسط
// فقط بعد خمسة تقييمات، فلا يُعرف رأي أحد بعينه.
import React, { useEffect, useState } from 'react';
import { bootPreload, call } from '../api.js';

function Stars({ label, value, onChange }) {
  return (
    <div className="rx-row" role="radiogroup" aria-label={label}>
      <span>{label}</span>
      <span className="rx-stars">{[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} من 5`} className={n <= (value || 0) ? 'on' : ''} onClick={() => onChange(n)}>★</button>
      ))}</span>
    </div>
  );
}

const Thanks = ({ text }) => <div className="banner" role="status"><span className="ico">✓</span><div className="grow">{text}</div></div>;

// row: مكوّن السطر (step.jsx) حين تُعرض في «رحلتي»: السؤال عنوان السطر، والنجوم داخله
// onDue: هل ينتظر تقييم؟ فلا يُطلب من المشارك رأيان معًا في الرئيسية
export default function RateExpert({ row: R = null, onDue = null }) {
  // ما جاء مع الحساب عند الفتح يُعرض فورًا ويُؤخذ مرة واحدة (البند 7.5)
  const [first] = useState(() => bootPreload.take('ratings'));
  const [d, setD] = useState(first ?? null);
  const [v, setV] = useState({});
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  // الشكر لافتة نجاح، والخطأ وحده في الصندوق الأحمر تحت التقييم الذي لم يُرسل. كانا حالة واحدة، فظهر الشكر
  // أحمر فوق التقييم التالي كأن الإرسال فشل (p-capstone-8، تدقيق 2026-11-11)
  const [ok, setOk] = useState('');
  const [err, setErr] = useState('');
  const load = () => call('ratings.pending').then((r) => { setD(r); setV({}); setComment(''); });
  useEffect(() => { if (!first) load(); }, []);
  useEffect(() => { if (d) onDue?.(!!(d.success && d.items?.length)); }, [d]);
  if (!d?.success || !d.items?.length) return ok ? <Thanks text={ok} /> : null;
  const it = d.items[0];
  const keys = Object.keys(d.criteria);
  const ready = keys.every((k) => v[k]);
  const send = async () => {
    setBusy(true); setErr('');
    const r = await call('ratings.submit', { kind: it.kind, id: it.id, scores: v, comment });
    setBusy(false);
    if (r.success) { setOk('شكرًا، وصل تقييمك. يساعدنا في اختيار الخبير الأنسب لكل قائد.'); load(); } else { setOk(''); setErr(r.message); }
  };
  const title = `كيف كانت ${it.what} مع ${it.expert}؟`;
  const more = d.items.length > 1 ? `${d.items.length} بانتظار تقييمك` : null;
  const form = (
    <>
      <p className="small muted">{new Date(it.when).toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'long' })}{it.title ? ` · ${it.title}` : ''} · تقييمك سري، ولا يرى الخبير إلا المتوسط بعد 5 تقييمات.</p>
      {keys.map((k) => <Stars key={k} label={d.criteria[k]} value={v[k]} onChange={(n) => setV({ ...v, [k]: n })} />)}
      <textarea className="input" rows={2} maxLength={1000} placeholder="كلمة للخبير أو للبرنامج (اختياري)" value={comment} onChange={(e) => setComment(e.target.value)} />
      {err && <div className="alert err small" role="alert">{err}</div>}
      <div className="row"><button className="btn sm" disabled={!ready || busy} onClick={send}>{busy ? 'لحظة…' : 'أرسل التقييم'}</button></div>
    </>
  );
  if (R) return <>{ok && <Thanks text={ok} />}<R id="rate" title={title} value={more}>{form}</R></>;
  return (
    <>
      {ok && <Thanks text={ok} />}
      <section className="card stack rx" aria-labelledby="rx-h">
        <div className="row between"><h3 id="rx-h">{title}</h3>{more && <small className="muted">{more}</small>}</div>
        {form}
      </section>
    </>
  );
}
