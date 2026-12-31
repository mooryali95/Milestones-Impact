// ════════════════════════════════════════════════════════════════
// تأكيد الراعي لأثر المبادرة: leaders.sunkvalue.com/outcome?t=<الرمز>
// ════════════════════════════════════════════════════════════════
// صفحة مفتوحة بلا حساب، يصلها راعي المبادرة حين يرسل القائد مراجعة الأثر
// (اليوم 90 أو 180). يرى المعالم والمنافع بأرقامها الحالية، فيؤكدها أو
// يعترض بملاحظة تعود للقائد ليصححها.
import React, { useEffect, useRef, useState } from 'react';
import { call } from '../api.js';
import { dateAr } from '../../../supabase/functions/leaders-api/capstone.js';
import { linkToken } from '../link-token.js';
import { transientFail } from '../xp-triage.js';
import { ErrorBox } from '../ui.jsx';
import { askConfirm } from '../ConfirmDialog.jsx';
import { useLinkPage } from '../link-page.js';
import { fmtPct, LEGAL_PATH, SPONSOR_PRIVACY_AR } from '../../../supabase/functions/leaders-api/labels.js';

const NOTE_NEEDED = 'اكتب ما الذي لا يطابق ما تراه في الجهة';
const pct = (r) => (r == null ? '·' : fmtPct(r * 100));

export default function Outcome() {
  const [t] = useState(() => linkToken());
  const [data, setData] = useState(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(null);
  // على الهاتف تُفتح الملاحظة عند الطلب: 'note' لمن يؤكد ويضيف، و'dispute' لمن يعترض. على الحاسوب ظاهرة دائمًا
  const [asking, setAsking] = useState(/** @type {'note' | 'dispute' | null} */ (null));
  const [noteErr, setNoteErr] = useState(false);
  const noteRef = useRef(null);
  const [phone, page] = useLinkPage();

  const load = () => { setData(null); call('outcome.get', { t }).then(setData); };
  useEffect(load, [t]);

  if (!data) return <div className="center-load"><div className="spinner" /></div>;
  // انقطاع الشبكة ليس رابطًا منتهيًا: يُعاد من مكانه
  if (transientFail(data)) return <div className={page('page narrow')}><div className="card stack"><h1 className="as-h2">تعذّر فتح الصفحة</h1><ErrorBox message={data.message} onRetry={load} /></div></div>;
  if (!data.success) return <div className={page('page narrow')}><div className="card stack"><h1 className="as-h2">الرابط غير متاح</h1><div className="alert err" role="alert">{data.message}</div></div></div>;
  const decision = done || (data.done ? data.decision : null);
  if (decision) {
    return (
      <div className={page('page narrow')}>
        <div className="card milestone-card stack">
          <div className="badge"><span>✓</span></div>
          <h1 className="as-h2">شكرًا لك</h1>
          <p className="muted">{decision === 'confirmed' ? 'سُجّل تأكيدك، وصار أثر المبادرة موثقًا في تقرير القائد والجهة.' : 'وصلت ملاحظتك إلى قائد المبادرة ليصحح الأرقام.'}</p>
          <p className="small" data-next>{decision === 'confirmed' ? 'لا مطلوب منك الآن، ويمكنك إغلاق هذه الصفحة.' : 'لا مطلوب منك الآن. حين يصحح الأرقام ويرسلها يصلك رابط جديد على بريدك، ويمكنك إغلاق هذه الصفحة.'}</p>
        </div>
      </div>
    );
  }

  const send = async (dec) => {
    if (dec === 'dispute' && !note.trim()) { setError(''); setNoteErr(true); noteRef.current?.focus(); return; }
    // القرار نهائي على الخادم، فيُسأل عنه بملخصه كما في تأييد الراعي
    const said = note.trim() ? [`ملاحظتك: ${note.trim().slice(0, 160)}${note.trim().length > 160 ? '…' : ''}`] : [];
    const ok = dec === 'confirm'
      ? await askConfirm('يُسجَّل تأكيدك، ولا يُعدَّل بعد الإرسال.', { title: `تأكيد أثر «${data.initiative}»`, lines: [...data.state.benefits.map((b) => `${b.title}: ${b.value ?? 'لم يُسجَّل'}`), ...said], ok: 'أؤكد الأرقام' })
      : await askConfirm('تصل ملاحظتك إلى قائد المبادرة ليصحح الأرقام. وحين يرسلها من جديد يصلك رابط آخر.', { title: `اعتراض على أرقام «${data.initiative}»`, lines: said, ok: 'أرسل ملاحظتي' });
    if (!ok) return;
    setBusy(true); setError(''); setNoteErr(false);
    const r = await call('outcome.submit', { t, decision: dec, note });
    setBusy(false);
    if (r.success) setDone(r.decision); else setError(r.message);
  };
  const s = data.state;
  const ask = (k) => { setAsking(k); setNoteErr(false); setError(''); setTimeout(() => noteRef.current?.focus(), 0); };
  // ما كُتب يبقى ظاهرًا بعد التراجع عن الاعتراض، فلا تُرسل ملاحظة لا يراها كاتبها
  const back = () => { setAsking(note.trim() ? 'note' : null); setNoteErr(false); setError(''); };
  const disputing = phone && asking === 'dispute';

  return (
    <div className={page('page narrow stack')}>
      <div className="card stack">
        <p className="eyebrow">تأكيد أثر المبادرة · {data.checkpoint}</p>
        <h1 style={{ fontSize: 'var(--fs-h3)' }}>{data.sponsor ? `أهلًا ${data.sponsor}، ` : ''}هل تعكس هذه الأرقام ما تراه في مبادرة «{data.initiative}»؟</h1>
        <p className="muted">أرسلها {data.leader}{data.org ? ` من ${data.org}` : ''} بعد اعتماد الوثيقة التي أيدتها. تأكيدك يوثّق أثر المبادرة في تقرير القائد وتقرير الجهة.</p>
      </div>

      <div className="card stack">
        <h3>المنافع</h3>
        {/* على الجوال بطاقة لكل منفعة بوسم كل قيمة (oc-benefits)، فلا تختفي «الآن» و«التحقق» خارج الإطار والراعي يُطلب منه تأكيدها (links-expert-7) */}
        <div className="tr-scroll"><table className="mtable oc-benefits">
          <thead><tr><th>المنفعة</th><th>خط الأساس</th><th>المستهدف</th><th>الآن</th><th>التحقق</th></tr></thead>
          <tbody>{s.benefits.map((b) => (
            <tr key={b.key}><td className="oc-title">{b.title}{b.evidence && <> · <a href={b.evidence} target="_blank" rel="noreferrer noopener">الدليل</a></>}</td><td data-label="خط الأساس">{b.baseline || '·'}</td><td data-label="المستهدف">{b.target || '·'}</td><td className="oc-now" data-label="الآن"><b>{b.value ?? '·'}</b></td><td data-label="التحقق">{pct(b.realization)}</td></tr>
          ))}</tbody>
        </table></div>
        <h3>المعالم</h3>
        <ul className="tr-ms">{s.milestones.map((m) => <li key={m.key}><b>{m.title}</b> · {data.statuses[m.status] || 'لم يُحدَّث'}{m.actual ? ` في ${dateAr(m.actual)}` : ''}<small> · المستهدف {m.due ? dateAr(m.due) : '·'}</small></li>)}</ul>
        {data.narrative && <><h3>ما تغيّر بحسب قائد المبادرة</h3><p>{data.narrative}</p></>}
        {data.blockers && <><h3>ما يعيقه</h3><p>{data.blockers}</p></>}
        {data.support && <><h3>ما يحتاجه من جهته أو مستشاره</h3><p>{data.support}</p></>}
      </div>

      <div className="card stack">
        {(!phone || asking) && <label className="field">
          <span>{disputing ? 'ما الذي لا يطابق ما تراه؟ (تصل إلى قائد المبادرة)' : phone ? 'ملاحظتك (تصل إلى قائد المبادرة)' : 'ملاحظتك (تصل إلى قائد المبادرة، وهي مطلوبة إن اعترضت)'}</span>
          <textarea ref={noteRef} className="input" rows={4} maxLength={2000} value={note} aria-invalid={noteErr || undefined} aria-describedby={noteErr ? 'oc-note-err' : undefined}
            onChange={(e) => { setNote(e.target.value); if (!asking) setAsking('note'); if (noteErr && e.target.value.trim()) setNoteErr(false); }} />
          {noteErr && <span id="oc-note-err" className="small field-err" role="alert" style={{ color: 'var(--bad)' }}>{NOTE_NEEDED}</span>}
        </label>}
        {phone && !asking && <button type="button" className="link small lp-quiet" onClick={() => ask('note')}>أضف ملاحظة</button>}
        {/* تصور المرحلة 2، 2.1: إشعار خصوصية الراعي عند نقطة الجمع، ويُسجَّل قبوله بالإرسال */}
        <p className="small muted rater-privacy">{SPONSOR_PRIVACY_AR} <a className="link" href={LEGAL_PATH.privacy} target="_blank" rel="noopener noreferrer">سياسة الخصوصية</a>.</p>
        {!phone && error && <div className="alert err" role="alert">{error}</div>}
        {!phone && <div className="row">
          <button className="btn gold" disabled={busy} onClick={() => send('confirm')}>أؤكد الأرقام</button>
          <button className="btn ghost" disabled={busy} onClick={() => send('dispute')}>لا تطابق ما أراه</button>
        </div>}
      </div>
      {phone && <div className="stp-act">
        {error && <div className="alert err" role="alert">{error}</div>}
        <button className="btn gold" disabled={busy} onClick={() => send(disputing ? 'dispute' : 'confirm')}>{disputing ? 'أرسل ملاحظتي' : 'أؤكد الأرقام'}</button>
        <button className="btn ghost" disabled={busy} onClick={() => (disputing ? back() : ask('dispute'))}>{disputing ? 'تراجع' : 'لا تطابق ما أراه'}</button>
      </div>}
    </div>
  );
}
