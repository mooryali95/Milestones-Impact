// تنزيل بيانات المشاركين لمشرف الجهة ومستشار الدفعة (تصور 2026-12-01، المرحلتان 3 و4): لوحة صغيرة تسأل أي مجموعات وأي دفعة
// وأي صيغة، ثم تطلب المصدّر الموحد (coord.participants-export أو xp.participants-export). الخادم يحصر النطاق والمجموعات
// بالصلاحيات وموافقة المشارك ويسجل التنزيل؛ groups هنا تلميح العرض وحده. التعريف والملف من participants-export.js.
import React, { useEffect, useId, useState } from 'react';
import { CSV_HINT, downloadExport, groupLabel, PEXPORT_GROUPS, pickedByDefault, withheldLine } from '../../supabase/functions/leaders-api/participants-export.js';

// who: { kind, perms } لسطر ما لا يشمله الدور. scopeAll: اسم النطاق كاملًا («هيئة أ كاملة» أو «دفعاتك»)
export default function ParticipantsDownload({ call, groups: allowed, cohorts = [], who = null, scopeAll = '', title, file = 'Participants', label = 'تنزيل البيانات', className = 'btn ghost sm', style }) {
  const groups = PEXPORT_GROUPS.filter((g) => allowed.includes(g.key));
  const uid = useId();
  const panelId = `pdl-panel-${uid.replace(/:/g, '')}`;
  const [open, setOpen] = useState(false);
  const [chosen, setPicked] = useState(null);
  // الاختيار الابتدائي يتبع المسموح إن وصل متأخرًا أو تغيّر، وما اختاره المستخدم يُحصر في المسموح
  const picked = (chosen ?? groups.filter(pickedByDefault).map((g) => g.key)).filter((k) => groups.some((g) => g.key === k));
  const [cohort, setCohort] = useState('');
  const [format, setFormat] = useState('xlsx');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [preview, setPreview] = useState(null);
  const toggle = (k) => setPicked(() => (picked.includes(k) ? picked.filter((x) => x !== k) : [...picked, k]));
  const scopeBody = cohort ? { scope: 'cohort', cohort_id: cohort } : {};
  // دفعة واحدة: لا قائمة اختيار، بل سطر يسمّي النطاق
  const only = cohorts.length === 1 ? cohorts[0] : null;
  const scopeName = cohort ? cohorts.find((c) => c.id === cohort)?.name || '' : only ? only.name : scopeAll;
  const statusOn = picked.includes('status');
  // معاينة العدد من الخادم (preview: بلا قراءة مصادر ولا تسجيل) للنطاق المختار
  useEffect(() => {
    if (!open) return undefined;
    let live = true;
    setPreview(null);
    Promise.resolve(call({ ...scopeBody, groups: picked.length ? picked : undefined, preview: true }))
      .then((r) => { if (live && r?.success && r.preview) setPreview(r); }).catch(() => {});
    return () => { live = false; };
  }, [open, cohort, statusOn]); // eslint-disable-line
  const close = () => { setOpen(false); setMsg(''); };
  const run = async (e) => {
    e.preventDefault();
    setBusy(true); setMsg('');
    try {
      const r = await call({ ...scopeBody, groups: picked, format, ...(scopeName ? { scope_name: scopeName } : {}) }).catch((x) => ({ success: false, message: x?.message }));
      if (!r?.success) return setMsg(r?.message || 'تعذّر التنزيل');
      const { exportWorkbook } = format === 'xlsx' ? await import('../../src/lib/brand/xlsx.js') : { exportWorkbook: null };
      await downloadExport(r, { title, file, scope: scopeName, format, exportWorkbook });
      setMsg(`نُزّل ${r.rows.length} مشارك${r.withheld?.length ? `، وحُجب: ${r.withheld.map(groupLabel).join('، ')}` : ''}`);
    } catch { setMsg('تعذّر التنزيل'); } finally { setBusy(false); }
  };
  if (!groups.length) return null;
  const sensitive = groups.filter((g) => g.sensitive && picked.includes(g.key));
  const missing = who ? withheldLine(who) : '';
  return (
    <>
      <button type="button" className={className} style={style} aria-expanded={open} aria-controls={panelId} onClick={() => (open ? close() : setOpen(true))}>{label}</button>
      {open && (
        <form className="card stack pdl" id={panelId} role="region" aria-label="تنزيل بيانات المشاركين" onSubmit={run}>
          <fieldset className="stack">
            <legend className="small">البيانات</legend>
            {groups.map((g) => (
              <label key={g.key} className="row small pdl-opt">
                <input type="checkbox" checked={picked.includes(g.key)} onChange={() => toggle(g.key)} /> <span>{g.label} <span className="muted">({g.hint})</span></span>
              </label>
            ))}
            {missing && <p className="small muted pdl-missing">لا يشملها دورك: {missing}</p>}
          </fieldset>
          {cohorts.length > 1 ? (
            <label className="small pdl-field">الدفعة
              <select className="input" value={cohort} onChange={(e) => setCohort(e.target.value)}>
                <option value="">الكل</option>{cohorts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
          ) : scopeName ? <p className="small" data-testid="pdl-scope">النطاق: {scopeName}</p> : null}
          <fieldset className="stack">
            <legend className="small">الصيغة</legend>
            <div className="row small">
              <label className="pdl-opt"><input type="radio" name={`pdl-format-${panelId}`} checked={format === 'xlsx'} onChange={() => setFormat('xlsx')} /> Excel</label>
              <label className="pdl-opt"><input type="radio" name={`pdl-format-${panelId}`} checked={format === 'csv'} onChange={() => setFormat('csv')} /> CSV</label>
            </div>
            <p className="small muted">{CSV_HINT}</p>
          </fieldset>
          {sensitive.length > 0 && <p className="small alert" role="status">تنبيه: اخترت بيانات شخصية ({sensitive.map((g) => g.hint).join('، ')}). احفظ الملف في مكان آمن ولا تشاركه إلا لحاجة.</p>}
          <p className="small muted">ما لم يوافق صاحبه على اطلاع جهته يظهر «غير متاح». كل تنزيل يُسجَّل.</p>
          {!picked.length && <p className="small muted" role="status">اختر مجموعة واحدة على الأقل</p>}
          <p className="small pdl-preview" aria-live="polite" data-testid="pdl-preview">{preview ? preview.over ? `النطاق ${preview.count} مشارك، والحضور والحالة حدها ${preview.limit}: اختر دفعة أو أزل هذه المجموعة` : `سيُنزَّل ${preview.count} مشارك` : ''}</p>
          {msg && <p className="small" role="status">{msg}</p>}
          <div className="row">
            <button className="btn sm" type="submit" disabled={busy || !picked.length}>{busy ? 'جارٍ التنزيل…' : 'نزّل'}</button>
            <button className="btn ghost sm" type="button" onClick={close}>إغلاق</button>
          </div>
        </form>
      )}
    </>
  );
}
