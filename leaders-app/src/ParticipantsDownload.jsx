// تنزيل بيانات المشاركين لمشرف الجهة ومستشار الدفعة (تصور 2026-12-01، المرحلتان 3 و4): لوحة صغيرة تسأل أي مجموعات وأي دفعة
// وأي صيغة، ثم تطلب المصدّر الموحد (coord.participants-export أو xp.participants-export). الخادم يحصر النطاق والمجموعات
// بالصلاحيات وموافقة المشارك ويسجل التنزيل؛ groups هنا تلميح العرض وحده. التعريف والملف من participants-export.js.
import React, { useState } from 'react';
import { downloadExport, groupLabel, PEXPORT_GROUPS } from '../../supabase/functions/leaders-api/participants-export.js';

export default function ParticipantsDownload({ call, groups: allowed, cohorts = [], title, file = 'Participants', label = 'تنزيل البيانات', className = 'btn ghost sm', style }) {
  const groups = PEXPORT_GROUPS.filter((g) => allowed.includes(g.key));
  const [open, setOpen] = useState(false);
  const [chosen, setPicked] = useState(null);
  // الاختيار الابتدائي يتبع المسموح إن وصل متأخرًا أو تغيّر، وما اختاره المستخدم يُحصر في المسموح
  const picked = (chosen ?? groups.filter((g) => !g.sensitive).map((g) => g.key)).filter((k) => groups.some((g) => g.key === k));
  const [cohort, setCohort] = useState('');
  const [format, setFormat] = useState('xlsx');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const toggle = (k) => setPicked(() => (picked.includes(k) ? picked.filter((x) => x !== k) : [...picked, k]));
  const run = async (e) => {
    e.preventDefault();
    setBusy(true); setMsg('');
    try {
      const r = await call({ ...(cohort ? { scope: 'cohort', cohort_id: cohort } : {}), groups: picked, format }).catch((x) => ({ success: false, message: x?.message }));
      if (!r?.success) return setMsg(r?.message || 'تعذّر التنزيل');
      const { exportWorkbook } = format === 'xlsx' ? await import('../../src/lib/brand/xlsx.js') : { exportWorkbook: null };
      await downloadExport(r, { title, file, format, exportWorkbook });
      setMsg(`نُزّل ${r.rows.length} مشارك${r.withheld?.length ? `، وحُجب: ${r.withheld.map(groupLabel).join('، ')}` : ''}`);
    } catch { setMsg('تعذّر التنزيل'); } finally { setBusy(false); }
  };
  if (!groups.length) return null;
  const sensitive = groups.filter((g) => g.sensitive && picked.includes(g.key));
  return (
    <>
      <button type="button" className={className} style={style} aria-expanded={open} aria-controls="pdl-panel" onClick={() => setOpen((v) => !v)}>{label}</button>
      {open && (
        <form className="card stack pdl" id="pdl-panel" role="region" aria-label="تنزيل بيانات المشاركين" onSubmit={run}>
          <fieldset className="stack">
            <legend className="small">البيانات</legend>
            {groups.map((g) => (
              <label key={g.key} className="row small">
                <input type="checkbox" checked={picked.includes(g.key)} onChange={() => toggle(g.key)} /> <span>{g.label} <span className="muted">({g.hint})</span></span>
              </label>
            ))}
          </fieldset>
          {cohorts.length > 1 && (
            <label className="small">الدفعة{' '}
              <select value={cohort} onChange={(e) => setCohort(e.target.value)}>
                <option value="">الكل</option>{cohorts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
          )}
          <div className="row small" role="radiogroup" aria-label="الصيغة">
            <label><input type="radio" name="pdl-format" checked={format === 'xlsx'} onChange={() => setFormat('xlsx')} /> Excel</label>
            <label><input type="radio" name="pdl-format" checked={format === 'csv'} onChange={() => setFormat('csv')} /> CSV</label>
          </div>
          {sensitive.length > 0 && <p className="small alert" role="status">تنبيه: اخترت بيانات شخصية ({sensitive.map((g) => g.hint).join('، ')}). احفظ الملف في مكان آمن ولا تشاركه إلا لحاجة.</p>}
          <p className="small muted">ما لا تشمله صلاحيتك أو لم يوافق صاحبه على اطلاع جهته يظهر «غير متاح». كل تنزيل يُسجَّل.</p>
          {!picked.length && <p className="small muted" role="status">اختر مجموعة واحدة على الأقل</p>}
          {msg && <p className="small" role="status">{msg}</p>}
          <div className="row">
            <button className="btn sm" type="submit" disabled={busy || !picked.length}>{busy ? 'جارٍ التنزيل…' : 'نزّل'}</button>
            <button className="btn ghost sm" type="button" onClick={() => setOpen(false)}>إغلاق</button>
          </div>
        </form>
      )}
    </>
  );
}
