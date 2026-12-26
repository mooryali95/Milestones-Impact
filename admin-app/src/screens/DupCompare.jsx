// ════════════════════════════════════════════════════════════════
// «قارن» لحسابين «قد يكون مكررًا»: جنبًا إلى جنب، ثم «دمج» أو «ليس مكررًا» (حماية التكرار، duplicates.ts)
// ════════════════════════════════════════════════════════════════
// ومن «قارن بينهم» في شريط المحددين: من ليسا موسومين يُقارنان للاطلاع وحده (flagged)، فالخادم لا يدمج إلا اسمًا واحدًا في جهة واحدة.
// للإدارة وحدها ولا يُبلَّغ المشارك بشيء. الدمج يُبقي حسابًا ويؤرشف الآخر (منسحب) ولا يحذف صفًا، والسبب مطلوب
import React, { useState } from 'react';
import { date, L } from '../leaders.js';
import { statusAr } from '../people-line.js';
import { useUI } from '../ui.jsx';
import { Dlg } from '../Daily.jsx';
import { maskPhoneTail } from '../../../supabase/functions/leaders-api/phone-key.js';

const REASON_MIN = 5;

export default function DupCompare({ a, b, orgName, cohortName, canWrite: writer, flagged = true, onClose }) {
  const canWrite = writer && flagged;
  const { toast, confirm } = useUI();
  const [keep, setKeep] = useState(a.id);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const pair = [a, b];
  const other = pair.find((p) => p.id !== keep);
  const rows = [
    ['الاسم', (p) => p.full_name],
    ['البريد', (p) => <span dir="ltr">{p.email}</span>],
    ['الجوال', (p) => (p.phone ? <span dir="ltr">{maskPhoneTail(p.phone)}</span> : 'بلا جوال')],
    ['الجهة', (p) => orgName(p) || 'بلا جهة'],
    ['الدفعة', (p) => cohortName(p) || 'بلا دفعة'],
    ['الحالة', (p) => statusAr(p)],
    ['التسجيل', (p) => date(p.created_at)],
    ['التقدم', (p) => p.onboarding?.label || 'غير معروف'],
    ['آخر نشاط', (p) => date(p.last_active_at || p.last_login_at) || 'لا نشاط'],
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
    <Dlg title={flagged ? 'مقارنة حسابين قد يكونان مكررين' : 'مقارنة مشاركَين'} sub={canWrite ? 'الدمج يؤرشف الحساب الآخر بنسخة احتياطية وبلا بريد، ولا يُحذف شيء.' : null} wide busy={busy} onClose={() => onClose(false)} className="dup-compare" testid="dup-compare"
      foot={<>
        {canWrite && <button type="button" className="dy-gold" disabled={busy} onClick={merge}>دمج</button>}
        {canWrite && <button type="button" className="dy-txt is-do" disabled={busy} onClick={dismiss}>ليس مكررًا</button>}
        <button type="button" className={canWrite ? 'dy-txt' : 'dy-gold'} disabled={busy} onClick={() => onClose(false)}>إغلاق</button>
      </>}>
      <div className="table-wrap"><table className="dup-table">
        <thead><tr><th scope="col"><span className="sr-only">البند</span></th>{pair.map((p, i) => <th key={p.id} scope="col">{flagged ? 'الحساب' : 'المشارك'} {i + 1}</th>)}</tr></thead>
        <tbody>
          {rows.map(([label, get]) => <tr key={label}><th scope="row">{label}</th>{pair.map((p) => <td key={p.id}>{get(p)}</td>)}</tr>)}
          {canWrite && <tr><th scope="row">يبقى</th>{pair.map((p) => <td key={p.id}><label className="dy-pick"><input type="radio" name="dup-keep" checked={keep === p.id} onChange={() => setKeep(p.id)} /> أبقِ هذا</label></td>)}</tr>}
        </tbody>
      </table></div>
      {canWrite && (
        <label className="dy-field">سبب الدمج (يُحفظ في السجل)
          <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} maxLength={500} />
        </label>
      )}
    </Dlg>
  );
}
