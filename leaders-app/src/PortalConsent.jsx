// ════════════════════════════════════════════════════════════════
// بوابتا الخبير والمنسق: سطر الموافقة عند أول دخول (D18)، والمقيّمون بانتظار التأكيد (D19)
// ════════════════════════════════════════════════════════════════
// الموافقة تُسجَّل في السجل التاريخي بالنسخة وبصمة النص، وتُطلب مجددًا عند كل نسخة جوهرية.
// المقيّم المنتظر بريده عام أو من نطاق آخر أو مشاركه فردي: يؤكده المستشار أو المنسق فتُرسل دعوته، أو لا يعتمده بسبب يصل المشارك.
import React, { useState } from 'react';
import Scope from './Scope.jsx';
import { useKeepFocus } from './keep-focus.js';
import { LEGAL_PATH, POLICY_VERSION } from '../../supabase/functions/leaders-api/labels.js';

const TEXT = {
  expert: 'تطّلع في هذه البوابة على بيانات مشاركين (ملفاتهم ونماذجهم وتقييماتهم ومقيّميهم) لتؤدي دورك في البرنامج وحده. لا تنسخها خارج البوابة ولا تشاركها، وتحذف ما نزّلته منها حين ينتهي دورك.',
  coordinator: 'تطّلع على ما تسمح به صلاحيتك من بيانات مشاركي جهتك لمتابعة رحلتهم وحده. لا تنسخها خارج البوابة ولا تشاركها إلا لغرض البرنامج داخل جهتك.',
};

export default function PortalConsent({ role, onAccept }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const go = async () => {
    setBusy(true); setErr('');
    const r = await onAccept();
    setBusy(false);
    if (!r?.success) setErr(r?.message || 'تعذّر الحفظ، حاول مرة أخرى');
  };
  return (
    <div className="page narrow">
      <div className="card stack">
        <p className="eyebrow">قبل أن تتابع</p>
        <h1>بيانات المشاركين أمانة</h1>
        <p>{TEXT[role]}</p>
        <p className="small muted">وتُعالَج بياناتك أنت (اسمك وبريدك وسجل عملك في البوابة) بموجب <a className="link" href={LEGAL_PATH.privacy} target="_blank" rel="noopener noreferrer">سياسة الخصوصية</a> (النسخة <bdi dir="ltr" style={{ whiteSpace: 'nowrap' }}>{POLICY_VERSION}</bdi>).</p>
        {err && <div className="alert err" role="alert">{err}</div>}
        <button className="btn block" disabled={busy} onClick={go}>{busy ? 'لحظة…' : 'أوافق وأتابع'}</button>
      </div>
    </div>
  );
}

const RATERS_NOTE = 'بريد المقيّم عام أو من غير نطاق الجهة، أو المشارك فردي. تأكد أنه يعمل معه فعلًا: تقديره يدخل حكم «تغير مؤكد» وتقرير الأثر للجهة.';
const Bare = ({ children }) => children;
// row وphone: من بوابة الخبير وحدها. على الهاتف كل مقيّم سطر باسم مشاركه يُفتح ببريده وتنبيهه كاملًا وقراره، وبلاهما القسم كما هو
export function RatersAwaiting({ items, onDecide, row: Wrap = Bare, phone = false }) {
  const [open, setOpen] = useState(null);
  const [reason, setReason] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  // زر القرار يختفي مع صاحبه: التركيز على نتيجته
  const [box, keep] = useKeepFocus([msg, items?.length]);
  // بعد القرار في آخر مقيّم منتظر تبقى رسالة نتيجته ظاهرة وحدها (org-5)، فلا يُطوى القسم قبل أن يقرأها
  if (!items?.length) return msg ? <div className="alert" role="status" ref={box} tabIndex={-1}>{msg}</div> : null;
  const decide = async (x, decision) => {
    keep(); setBusy(true); setMsg('');
    const r = await onDecide({ id: x.id, decision, reason });
    setBusy(false);
    setMsg(r.success ? (decision === 'confirm' ? `أُرسلت الدعوة إلى ${x.full_name || x.email}.` : 'سُجّل عدم الاعتماد، وأُبلغ المشارك بسببه.') : r.message);
    if (r.success) { setOpen(null); setReason(''); }
  };
  return (
    <section className="card stack raters-awaiting" aria-labelledby="ra-h">
      <h2 className={phone ? 'sr-only' : 'as-h3'} id="ra-h" tabIndex={-1}>مقيّمون بانتظار تأكيدك <small className="muted">· {items.length}</small></h2>
      {!phone && <p className="small muted">{RATERS_NOTE}</p>}
      {msg && <div className="alert" role="status" ref={box} tabIndex={-1}>{msg}</div>}
      {items.map((x) => (
        <Wrap key={x.id} title={x.participant} value={`مقيّم: ${x.relation_ar}`} open={open === x.id} data-wait="">
        <div className="xpp-person">
          {(!phone || x.phase === 'pre') && <div className="row between">{!phone && <b>{x.participant}</b>}<small className="muted">{phone ? 'قبل البرنامج' : `${x.relation_ar}${x.phase === 'pre' ? ' · قبل البرنامج' : ''}`}</small></div>}
          {/* لبوابة الخبير وحدها: حقول الموضع لا تُرسل لمسؤول الجهة، فلا سطر عنده */}
          <Scope x={x} />
          <small><span className="ltr">{x.email}</span>{x.full_name ? ` · ${x.full_name}` : ''} · {x.flags_ar.join('، ')}</small>
          {phone && <p className="small muted">{RATERS_NOTE}</p>}
          {open === x.id ? (
            <div className="stack" style={{ gap: 6 }}>
              <label className="field"><span>سبب عدم الاعتماد (يصل المشارك)</span><textarea className="input" rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
              <div className="row"><button className="btn sm" disabled={busy || reason.trim().length < 5} onClick={() => decide(x, 'reject')}>لا أعتمده</button><button className="link small" onClick={() => setOpen(null)}>إلغاء</button></div>
            </div>
          ) : (
            <div className="row"><button className="btn sm" disabled={busy} onClick={() => decide(x, 'confirm')}>أكّد وأرسل الدعوة</button><button className="link small" disabled={busy} onClick={() => { setOpen(x.id); setReason(''); }}>لا أعتمده</button></div>
          )}
        </div>
        </Wrap>
      ))}
    </section>
  );
}
