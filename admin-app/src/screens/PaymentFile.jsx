// ════════════════════════════════════════════════════════════════
// صفحة العملية في سجل المدفوعات (#/leaders/payments/<id>): ما جرى لها بترتيبه، وعميلها، والتواصل معه
// ════════════════════════════════════════════════════════════════
// قراءة من admin.payment. السجل هو جدول payments نفسه، والتفاصيل من إشعار Creem المحفوظ (payments-ledger.js).
// ما لا يرسله Creem (رسومه والصافي، وسيلة الدفع، الإيصال) يُفتح من لوحته برابط الطلب.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { date, dateTime, L } from '../leaders.js';
import { statusAr } from '../people-line.js';
import { LoadError, useUI } from '../ui.jsx';
import { useLeaveGuard } from '../leave-guard.js';
import { Stage, StagePage } from '../Stage.jsx';
import { HeldBar } from '../PayStage.jsx';
import { amountAr, amountOf, heldGap, heldSay, unitOf } from '../payments-view.js';
import { acceptBlock, heldReasons, isHeld, money, payNoteAr, unopened } from '../../../supabase/functions/leaders-api/payments-ledger.js';

export const PAY_ST = { paid: ['مدفوع', 'ok'], pending: ['لم يكتمل', 'warn'], refunded: ['مسترد', 'bad'], failed: ['تعذّر', 'bad'], expired: ['انتهى', ''] };
// حال العملية جملةً تحت مبلغها
const SAY = { paid: 'دُفعت', pending: 'لم يكتمل دفعها', refunded: 'استُردّت', failed: 'تعذّر دفعها', expired: 'انتهت بلا دفع' };

export default function PaymentFile({ id, canWrite, onBack, onPerson }) {
  const { toast, confirm } = useUI();
  const [d, setD] = useState(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  // إعادة القراءة بعد فعل لا تمحو ملاحظة كُتبت ولم تُحفظ
  const saved = useRef('');
  const load = useCallback(async () => {
    const r = await L('admin.payment', { id }); setD(r);
    if (!r.success) return;
    const was = saved.current; saved.current = r.payment.admin_note || '';
    setNote((n) => (n === was || n === '' ? saved.current : n));
  }, [id]);
  useEffect(() => { setD(null); saved.current = ''; setNote(''); load(); }, [load]);
  // الرجوع وأي رابط يغيّران العنوان، فيسأل الحارس قبل أن تضيع ملاحظة لم تُحفظ
  useLeaveGuard(() => canWrite && !!d?.success && note.trim() !== saved.current.trim(), confirm, 'في ملاحظة العملية');
  const back = { label: 'المدفوعات', onClick: onBack };
  if (!d) return <Stage low busy title="العملية" back={back} say="نقرأ العملية" />;
  if (!d.success) return <><Stage low title="العملية" back={back} say="تعذّرت قراءة العملية" /><StagePage><LoadError message={d.message} onRetry={load} /></StagePage></>;
  const p = d.payment;
  const who = d.participant;
  const cur = p.currency || 'USD';
  const name = who?.full_name || p.customer_name || p.email;
  const act = async (action, body, ok) => {
    setBusy(true);
    const r = await L(action, { id, ...body });
    setBusy(false);
    toast(r.success ? ok : r.message, !r.success && 'error');
    if (r.success) load();
  };
  const saveNote = async () => {
    setBusy(true);
    const r = await L('admin.payment-note', { id, note });
    setBusy(false);
    toast(r.success ? 'حُفظت الملاحظة' : r.message, !r.success && 'error');
    if (!r.success) return;
    saved.current = note.trim(); setNote(saved.current); load();
  };
  const remind = async () => {
    if (!(await confirm(`إرسال بريد إلى ${who?.full_name || p.email} يذكّر بأن الدفع لم يكتمل؟`, { ok: 'أرسل البريد' }))) return;
    act('admin.payment-remind', {}, 'أُرسل التذكير');
  };
  const reconcile = async () => {
    setBusy(true);
    const r = await L('admin.payment-reconcile', { id });
    setBusy(false);
    toast(r.success ? `حالة Creem: ${r.status || 'غير معروفة'}` : r.message, !r.success && 'error');
    if (r.success) load();
  };
  const held = isHeld(p);
  const gap = held ? heldGap(p) : null;
  const block = held ? acceptBlock(p) : '';
  const reasons = held ? heldReasons(p.note, cur) : [];
  const say = held ? heldSay(p, d.item_ar) : '';
  const decide = async (decision) => {
    const ask = decision === 'accept'
      ? `قبول العملية وفتح «${d.item_ar}» لـ${name}؟ تدخل الإيراد بالمبلغ الذي دُفع فعلًا.`
      : `إغلاق العملية بلا فتح «${d.item_ar}» لـ${name}؟ لا يُسترد المبلغ من هنا، والاسترداد من Creem.`;
    if (!(await confirm(ask, { ok: decision === 'accept' ? 'اقبلها وافتح' : 'أغلقها' }))) return;
    // سبب القرار المكتوب يُحفظ معه: إن تعذّر حفظه لا يُتخذ القرار بلا سببه
    if (note.trim() !== (p.admin_note || '').trim()) {
      setBusy(true);
      const n = await L('admin.payment-note', { id, note });
      if (!n.success) { setBusy(false); toast(n.message, 'error'); return; }
      saved.current = note.trim(); setNote(saved.current);
    }
    act('admin.payment-held', { decision }, decision === 'accept' ? `قُبلت العملية وفُتح «${d.item_ar}»` : 'أُغلقت العملية بلا فتح');
  };
  const row = (k, v, ltr) => (v == null || v === '' ? null : <div><dt>{k}</dt><dd>{ltr ? <bdi dir="ltr">{v}</bdi> : v}</dd></div>);
  const at = dateTime(p.paid_at || p.created_at);
  const nudge = canWrite && p.status === 'pending' && !held;
  return (
    <div className="payf">
      <Stage low={!held} title="العملية" back={back} className="payf-stg"
        {...(held ? { say } : { num: amountOf(p.amount_cents), unit: unitOf(p.amount_cents, cur) })}
        sub={held ? <>{say.startsWith('المدفوع') ? '' : `${d.item_ar}، `}{name}، {at}</> : <>{SAY[p.status] || p.status}{p.status === 'paid' && p.refund_cents > 0 ? `، واستُرد منها ${amountAr(p.refund_cents, cur)}` : ''}، {d.item_ar}{p.mode === 'test' ? '، وضع الاختبار' : ''}<br />{name}، {at}</>}
        act={held ? canWrite && !block && <button type="button" className="stg-go" disabled={busy} onClick={() => decide('accept')}>اقبلها وافتح {d.item_ar}</button>
          : nudge && <button type="button" className="stg-go" disabled={busy} onClick={remind}>أرسل تذكيرًا بإكمال الدفع</button>}
        act2={held && canWrite && <button type="button" className="stg-go2" disabled={busy} onClick={() => decide('close')}>أغلقها بلا فتح</button>}
        links={<>
          {canWrite && ['pending', 'expired'].includes(p.status) && <button type="button" disabled={busy} onClick={reconcile}>تحقق من Creem</button>}
          {d.creem_url && <a href={d.creem_url} target="_blank" rel="noopener noreferrer">{p.status === 'paid' || held ? 'استردّها من Creem' : 'افتحها في Creem'}</a>}
          {p.order_id && <button type="button" onClick={() => navigator.clipboard?.writeText(p.order_id).then(() => toast('نُسخ رقم الطلب'), () => toast('تعذّر النسخ', 'error'))}>انسخ رقم الطلب</button>}
          {who && <button type="button" onClick={() => onPerson(who.id)}>افتح الملف</button>}
        </>}
        fig={held && (
          <div className="payf-fig">
            {gap && <p style={{ gridTemplateColumns: `minmax(max-content, ${gap.pct}fr) minmax(max-content, ${100 - gap.pct}fr)` }}>
              <span><b><bdi dir="ltr">{amountOf(gap.paid)}</bdi></b> وصل</span><span className="is-short"><b><bdi dir="ltr">{amountOf(gap.short)}</bdi></b> ينقص</span></p>}
            <HeldBar p={p} />
            <small>السعر {amountAr(gap ? gap.need : p.amount_cents, cur)}</small>
          </div>
        )} />
      <StagePage className="payf-pg" sideLabel="صاحب العملية وما جرى لها" side={<>
        <h2>{name}</h2>
        <dl className="stg-dl">
          {who ? <>
            {row('الاسم كما دفع', p.customer_name && p.customer_name !== who.full_name ? p.customer_name : null)}
            {row('البريد', who.email, true)}
            {row('الجوال', who.phone, true)}
            {row('المسمى', who.job_title)}
            {row('جهة العمل', who.organization_name)}
            {row('بلد الدفع', p.country, true)}
            {row('حالته في البرنامج', statusAr(who))}
            {row('سجّل', date(who.created_at))}
          </> : <>
            {row('البريد', p.email, true)}
            {row('بلد الدفع', p.country, true)}
          </>}
        </dl>
        {who ? (
          <div className="stg-line-acts payf-contact">
            {d.whatsapp && <a className="stg-act" href={d.whatsapp} target="_blank" rel="noopener noreferrer">واتساب</a>}
            <a className="stg-act" href={`mailto:${who.email}`}>راسل بالبريد</a>
          </div>
        ) : <p className="stg-note">حُذف حساب صاحب العملية، وبقي سجلها.</p>}
        <section className="stg-sec">
          <h2>ما جرى</h2>
          <ol className="stg-tl payf-line">
            {d.timeline.map((t, i) => (
              <li key={i} className={t.tone}><time dateTime={t.at}>{dateTime(t.at)}</time><span>{t.text}{t.detail && <small>{t.detail}</small>}</span></li>
            ))}
          </ol>
        </section>
      </>}>
        {held && (
          <div data-testid="payment-held">
            {reasons.length > 1 && <ul className="payf-why">{reasons.map((x) => <li key={x}>{x}</li>)}</ul>}
            {canWrite && (
              <ul className="payf-two" role="list">
                <li><h2>{block ? 'لماذا لا تُقبل من هنا' : 'إن قبلتها'}</h2><p>{block || <>يُفتح {d.item_ar} الآن، {gap ? <>وتُسجّل {amountAr(gap.paid, cur)} إيرادًا.</> : 'وتدخل الإيراد بالمبلغ الذي دُفع فعلًا.'}</>}</p></li>
                <li><h2>إن أعدت المال</h2><p>استردّه من <bdi>Creem</bdi> أولًا، ثم أغلقها هنا إن بقيت.</p></li>
              </ul>
            )}
          </div>
        )}
        {p.note && !held && <p className="payf-why">{payNoteAr(p.note, cur)}</p>}

        <section className="payf-note">
          <h2>ملاحظة الإدارة</h2>
          <textarea rows={2} aria-label="ملاحظة الإدارة على العملية" value={note} disabled={!canWrite} maxLength={1000} onChange={(e) => setNote(e.target.value)} placeholder={canWrite ? 'ما اتُّفق عليه، أو سبب القرار…' : 'لا ملاحظة'} />
          {canWrite && <button type="button" className="stg-act" disabled={busy || note.trim() === (p.admin_note || '').trim()} onClick={saveNote}>احفظ الملاحظة</button>}
        </section>

        <section className="stg-sec">
          <h2>تفاصيل العملية</h2>
          <dl className="stg-dl payf-dl">
            {row(unopened(p) || p.status === 'pending' ? 'المبلغ المطلوب' : 'المبلغ المدفوع', money(p.amount_cents, cur), true)}
            {row('قبل الضريبة', p.subtotal_cents != null ? money(p.subtotal_cents, cur) : null, true)}
            {row('الضريبة', p.tax_cents != null ? money(p.tax_cents, cur) : null, true)}
            {/* ما لم يُفتح به شيء قد يُدفع بعملة غير المطلوبة: مستردّه بعملته في «ما جرى» */}
            {row('المسترد', p.refund_cents != null && !unopened(p) ? money(p.refund_cents, cur) : null, true)}
            {row('سبب الاسترداد', p.refund_reason)}
            {row('رقم الطلب', p.order_id, true)}
            {row('رقم المعاملة', p.transaction_id, true)}
            {row('رقم العميل في Creem', p.customer_id, true)}
            {row('صفحة الدفع', p.checkout_id, true)}
            {row('فُتحت', dateTime(p.created_at))}
            {row('دُفعت', dateTime(p.paid_at))}
            {row('استُردّت', dateTime(p.refunded_at))}
          </dl>
          <p className="stg-note">رسوم <bdi>Creem</bdi> والصافي ووسيلة الدفع والإيصال تجدها في لوحته من الرابط أعلى الصفحة.</p>
        </section>
      </StagePage>
    </div>
  );
}
