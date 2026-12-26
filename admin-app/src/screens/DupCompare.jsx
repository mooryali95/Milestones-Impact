// ════════════════════════════════════════════════════════════════
// «قارن» لحسابين «قد يكون مكررًا»: جنبًا إلى جنب، ثم «دمج» أو «ليس مكررًا» (حماية التكرار، duplicates.ts)
// ════════════════════════════════════════════════════════════════
// للإدارة وحدها ولا يُبلَّغ المشارك بشيء. الدمج يُبقي حسابًا ويؤرشف الآخر (منسحب) ولا يحذف صفًا، والسبب مطلوب
import React, { useState } from 'react';
import { date, L } from '../leaders.js';
import { statusAr } from '../people-line.js';
import { useEscape, useUI } from '../ui.jsx';
import { maskPhoneTail } from '../../../supabase/functions/leaders-api/phone-key.js';

const REASON_MIN = 5;

export default function DupCompare({ a, b, orgName, cohortName, canWrite, onClose }) {
  const { toast, confirm } = useUI();
  const [keep, setKeep] = useState(a.id);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  useEscape(() => !busy && onClose(false));
  const pair = [a, b];
  const other = pair.find((p) => p.id !== keep);
  const rows = [
    ['الاسم', (p) => p.full_name],
    ['البريد', (p) => <span dir="ltr">{p.email}</span>],
    ['الجوال', (p) => (p.phone ? <span dir="ltr">{maskPhoneTail(p.phone)}</span> : '·')],
    ['الجهة', (p) => orgName(p) || '·'],
    ['الدفعة', (p) => cohortName(p) || '·'],
    ['الحالة', (p) => statusAr(p)],
    ['التسجيل', (p) => date(p.created_at)],
    ['التقدم', (p) => p.onboarding?.label || '·'],
    ['آخر نشاط', (p) => date(p.last_active_at || p.last_login_at) || '·'],
  ];
  const merge = async () => {
    if (reason.trim().length < REASON_MIN) return toast(`السبب قصير: ${REASON_MIN} أحرف على الأقل`);
    if (!(await confirm(`يبقى حساب ${pair.find((p) => p.id === keep).email} ويُؤرشف ${other.email} (منسحب). تُنقل إلى الحساب الباقي البنود التي ليست عنده فقط، ولا يُحذف شيء. متابعة؟`, { danger: true, ok: 'ادمج الحسابين' }))) return;
    setBusy(true);
    const r = await L('admin.duplicate-merge', { keep_id: keep, other_id: other.id, reason: reason.trim() });
    setBusy(false);
    if (!r.success) return toast(r.message, 'error');
    toast('دُمج الحسابان');
    onClose(true);
  };
  const dismiss = async () => {
    if (!(await confirm('تأكيد أن الحسابين لشخصين مختلفين؟ يختفي الوسم عنهما.', { ok: 'ليسا مكررين' }))) return;
    setBusy(true);
    const r = await L('admin.duplicate-dismiss', { keep_id: a.id, other_id: b.id, reason: reason.trim() || undefined });
    setBusy(false);
    if (!r.success) return toast(r.message, 'error');
    toast('سُجّل أنهما ليسا مكررين');
    onClose(true);
  };
  return (
    <div className="mid-ov" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose(false)}>
      <div className="la-form mi-form dup-compare" role="dialog" aria-modal="true" aria-labelledby="dup-h" data-testid="dup-compare">
        <h3 id="dup-h">مقارنة حسابين قد يكونان مكررين</h3>
        <div className="table-wrap"><table className="data-table dup-table">
          <thead><tr><th scope="col"><span className="sr-only">البند</span></th>{pair.map((p, i) => <th key={p.id} scope="col">الحساب {i + 1}</th>)}</tr></thead>
          <tbody>
            {rows.map(([label, get]) => <tr key={label}><th scope="row">{label}</th>{pair.map((p) => <td key={p.id}>{get(p)}</td>)}</tr>)}
            {canWrite && <tr><th scope="row">يبقى</th>{pair.map((p) => <td key={p.id}><label><input type="radio" name="dup-keep" checked={keep === p.id} onChange={() => setKeep(p.id)} /> أبقِ هذا</label></td>)}</tr>}
          </tbody>
        </table></div>
        {canWrite && (
          <label className="wiz-field">سبب الدمج (يُحفظ في السجل)
            <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} maxLength={500} />
          </label>
        )}
        <p className="la-muted">الدمج يؤرشف الحساب الآخر (منسحب) دون بريد له، ويأخذ نسخة احتياطية قبل أي تغيير، ولا يُحذف شيء ولا يُكتب فوق ما للباقي.</p>
        <div className="la-row">
          {canWrite && <button type="button" className="btn-sm danger" disabled={busy} onClick={merge}>دمج</button>}
          {canWrite && <button type="button" className="btn-sm ghost" disabled={busy} onClick={dismiss}>ليس مكررًا</button>}
          <button type="button" className="btn-sm ghost" disabled={busy} onClick={() => onClose(false)}>إغلاق</button>
        </div>
      </div>
    </div>
  );
}
