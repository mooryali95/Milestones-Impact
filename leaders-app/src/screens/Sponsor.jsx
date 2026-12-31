// ════════════════════════════════════════════════════════════════
// تأييد راعي المبادرة: leaders.sunkvalue.com/sponsor?t=<الرمز>
// ════════════════════════════════════════════════════════════════
// صفحة مفتوحة بلا حساب، يصلها الراعي من بريد الدعوة بعد قبول المستشار.
// يقرأ الوثيقة كاملة بالقالب نفسه، ثم يؤيدها أو يعيدها بملاحظة.
import React, { useEffect, useRef, useState } from 'react';
import { call } from '../api.js';
import { openCapstoneDoc } from './Capstone.jsx';
import { POPUP_BLOCKED } from '../ui.jsx';
import { dateAr } from '../../../supabase/functions/leaders-api/capstone.js';
import { linkToken } from '../link-token.js';
import { askConfirm } from '../ConfirmDialog.jsx';
import { useLinkPage } from '../link-page.js';
import { doerAr, fmtNum, LEGAL_PATH, SPONSOR_PRIVACY_AR } from '../../../supabase/functions/leaders-api/labels.js';

export default function Sponsor() {
  const [t] = useState(() => linkToken());
  const [data, setData] = useState(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(null);
  const [noteErr, setNoteErr] = useState(false);
  // المرحلة 0أ: حقل الملاحظة يظهر بعد «اطلب تعديلًا» وحده، وكل قرار يُسأل عنه بملخص قبل الإرسال
  const [asking, setAsking] = useState(false);
  const [tries, setTries] = useState(0);
  const noteRef = useRef(null);
  const [phone, page] = useLinkPage();

  useEffect(() => { setData(null); call('sponsor.get', { t }).then(setData); }, [t, tries]);

  if (!data) return <div className="center-load"><div className="spinner" /></div>;
  if (!data.success) return <div className={page('page narrow')}><div className="card stack"><h1 className="as-h2">الرابط غير متاح</h1><div className="alert err" role="alert">{data.message}</div>{data.code === 'network' && <div className="row"><button className="btn" onClick={() => setTries((n) => n + 1)}>أعد المحاولة</button></div>}</div></div>;
  const decision = done || (data.done ? data.decision : null);
  if (decision) {
    return (
      <div className={page('page narrow')}>
        <div className="card milestone-card stack">
          <div className="badge"><span>✓</span></div>
          <h1 className="as-h2">شكرًا لك</h1>
          <p className="muted">{decision === 'endorsed' ? 'سُجّل تأييدك، واعتُمدت الوثيقة.' : 'وصلت ملاحظتك إلى قائد المبادرة ليعدّل الوثيقة.'}</p>
          <p className="small" data-next>{decision === 'endorsed' ? 'لا مطلوب منك الآن. نراسلك على بريدك إن احتاجت المبادرة رأيك لاحقًا، ويمكنك إغلاق هذه الصفحة.' : 'لا مطلوب منك الآن. حين يعدّلها تصلك دعوة جديدة على بريدك لتراجعها، ويمكنك إغلاق هذه الصفحة.'}</p>
        </div>
      </div>
    );
  }

  const m = data.doc.meta;
  const cost = data.doc.cost ? `${fmtNum(Math.round(data.doc.cost.withContingency))} ريال` : null;
  const summary = [
    `أعدّها ${m.participant?.name || '·'}${m.org?.name ? ` من ${m.org.name}` : ''}`,
    m.start || m.end ? `المدة: ${m.start ? dateAr(m.start) : '·'} إلى ${m.end ? dateAr(m.end) : '·'}` : null,
    cost ? `التكلفة: ${cost}` : null,
  ].filter(Boolean);
  const send = async (dec) => {
    if (dec === 'decline' && !note.trim()) { setNoteErr(true); setError(''); noteRef.current?.focus(); return; }
    const ok = dec === 'endorse'
      ? await askConfirm('يُسجَّل تأييدك وتُعتمد الوثيقة، ولا يُعدَّل بعد الإرسال.', { title: `تأييد مبادرة «${m.initiative}»`, lines: summary, ok: 'أؤيد المبادرة' })
      : await askConfirm('تصل ملاحظتك إلى قائد المبادرة ليعدّل الوثيقة، ثم تصلك دعوة جديدة لتراجعها.', { title: `طلب تعديل على «${m.initiative}»`, lines: [`ملاحظتك: ${note.trim().slice(0, 160)}${note.trim().length > 160 ? '…' : ''}`], ok: 'أرسل طلب التعديل' });
    if (!ok) return;
    setBusy(true); setError(''); setNoteErr(false);
    // ملاحظة تراجع كاتبها عن طلب التعديل لا تُرسل مع التأييد وهي مخفية عنه
    const r = await call('sponsor.submit', { t, decision: dec, note: asking ? note : '' });
    setBusy(false);
    if (r.success) setDone(r.decision); else setError(r.message);
  };
  const openNote = () => { setAsking(true); setError(''); setTimeout(() => noteRef.current?.focus(), 0); };

  return (
    <div className={page('page narrow stack')}>
      <div className="card stack">
        <p className="eyebrow">تأييد راعي المبادرة</p>
        <h1 style={{ fontSize: 'var(--fs-h3)' }}>{data.sponsor ? `أهلًا ${data.sponsor}، ` : ''}هل تؤيد مبادرة «{m.initiative}»؟</h1>
        <p className="muted">
          أعدّها {m.participant?.name}{m.org?.name ? ` من ${m.org.name}` : ''} في برنامج القادة، وقيّمها {doerAr(data.accepted_by)}.
          تأييدك يعني أنها مبادرة حقيقية تخدم أولويات تعنيك، وأن خطتها واقعية.
        </p>
        <dl className="sp-meta">
          <div><dt>النوع</dt><dd>{m.scope_title || '·'}</dd></div>
          <div><dt>المدة</dt><dd>{m.start ? dateAr(m.start) : '·'} إلى {m.end ? dateAr(m.end) : '·'}</dd></div>
          <div><dt>{data.doc.cost?.contingency ? 'التكلفة مع الاحتياطي' : 'التكلفة'}</dt><dd>{cost || '·'}</dd></div>
          <div><dt>الفصول</dt><dd>{data.doc.sections.length}</dd></div>
        </dl>
        <button className={phone ? 'stp-go' : 'btn ghost'} onClick={() => openCapstoneDoc(data.doc, undefined, { kind: 'reader', pdf: data.pdf }).then((ok) => !ok && setError(POPUP_BLOCKED))}><span>اقرأ الوثيقة كاملة</span></button>
      </div>
      <div className="card stack">
        {asking && (
        <label className="field">
          <span>ما الذي يعدّله قائد المبادرة؟ (تصله ملاحظتك كما هي)</span>
          <textarea ref={noteRef} className="input" rows={4} maxLength={2000} value={note} aria-invalid={noteErr || undefined} aria-describedby={noteErr ? 'sp-note-err' : undefined} onChange={(e) => { setNote(e.target.value); if (noteErr && e.target.value.trim()) setNoteErr(false); }} />
          {noteErr && <span id="sp-note-err" className="small field-err" role="alert" style={{ color: 'var(--bad)' }}>اكتب ما الذي يعدّله قائد المبادرة</span>}
        </label>
        )}
        {/* تصور المرحلة 2، 2.1: إشعار خصوصية الراعي عند نقطة الجمع، ويُسجَّل قبوله بالإرسال */}
        <p className="small muted rater-privacy">{SPONSOR_PRIVACY_AR} <a className="link" href={LEGAL_PATH.privacy} target="_blank" rel="noopener noreferrer">سياسة الخصوصية</a>.</p>
        {!phone && error && <div className="alert err" role="alert">{error}</div>}
        {!phone && <div className="row">
          <button className="btn gold" disabled={busy} onClick={() => send('endorse')}>أؤيد المبادرة</button>
          {asking
            ? <><button className="btn ghost" disabled={busy} onClick={() => send('decline')}>أرسل طلب التعديل</button><button className="link small" disabled={busy} onClick={() => { setAsking(false); setNoteErr(false); }}>تراجع</button></>
            : <button className="btn ghost" disabled={busy} onClick={openNote}>اطلب تعديلًا</button>}
        </div>}
      </div>
      {phone && <div className="stp-act">
        {error && <div className="alert err" role="alert">{error}</div>}
        <button className="btn gold" disabled={busy} onClick={() => send(asking ? 'decline' : 'endorse')}>{asking ? 'أرسل طلب التعديل' : 'أؤيد المبادرة'}</button>
        <button className="btn ghost" disabled={busy} onClick={asking ? () => { setAsking(false); setNoteErr(false); setError(''); } : openNote}>{asking ? 'تراجع' : 'اطلب تعديلًا'}</button>
      </div>}
    </div>
  );
}
