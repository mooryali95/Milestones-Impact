// تنزيل بيانات المشاركين لمشرف الجهة ومستشار الدفعة (تصور 2026-12-01، المرحلتان 3 و4): لوحة صغيرة تسأل أي مجموعات وأي دفعة
// وأي صيغة، ثم تطلب المصدّر الموحد (coord.participants-export أو xp.participants-export). الخادم يحصر النطاق والمجموعات
// بالصلاحيات وموافقة المشارك ويسجل التنزيل؛ groups هنا تلميح العرض وحده. التعريف والملف من participants-export.js.
import React, { useEffect, useId, useState } from 'react';
import { useKeepFocus } from './keep-focus.js';
import { CSV_HINT, downloadExport, fetchExport, groupLabel, PEXPORT_GROUPS, pickedByDefault, withheldLine } from '../../supabase/functions/leaders-api/participants-export.js';
import { ORG_SHARE_CONSENT_REQUIRED } from '../../supabase/functions/leaders-api/org-share.js';
import { countAr } from '../../supabase/functions/leaders-api/labels.js';

// scope: نطاق الشاشة حين يحكمه مبدّلها (بوابة الجهة): { id, name } دفعة واحدة، وnull النطاق كله، فلا قائمة دفعات هنا
// who: { kind, perms } لسطر ما لا يشمله الدور. scopeAll: اسم النطاق كاملًا («هيئة أ كاملة» أو «دفعاتك»)
export default function ParticipantsDownload({ call, groups: allowed, cohorts = [], who = null, scopeAll = '', title, file = 'Participants', label = 'تنزيل البيانات', className = 'btn ghost sm', style, shown = null, scope = undefined }) {
  const groups = PEXPORT_GROUPS.filter((g) => allowed.includes(g.key));
  const uid = useId();
  const panelId = `pdl-panel-${uid.replace(/:/g, '')}`;
  const [open, setOpen] = useState(false);
  const [chosen, setPicked] = useState(null);
  // الاختيار الابتدائي يتبع المسموح إن وصل متأخرًا أو تغيّر، وما اختاره المستخدم يُحصر في المسموح
  const picked = (chosen ?? groups.filter(pickedByDefault).map((g) => g.key)).filter((k) => groups.some((g) => g.key === k));
  const [chosenCohort, setCohort] = useState('');
  const fixed = scope !== undefined;
  const cohort = fixed ? scope?.id || '' : chosenCohort;
  const [format, setFormat] = useState('xlsx');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  // زر «نزّل» يُعطَّل أثناء التنزيل: التركيز يعود إليه
  const [go, keepGo] = useKeepFocus([busy]);
  const [preview, setPreview] = useState(null);
  const toggle = (k) => setPicked(() => (picked.includes(k) ? picked.filter((x) => x !== k) : [...picked, k]));
  // تصفية الشاشة (shown: { ids, total }): خيار «المعروضون على الشاشة فقط» حين تُظهر الشاشة بعض النطاق، مختار ابتداءً
  const filtered = !!(shown && Array.isArray(shown.ids) && shown.ids.length < shown.total);
  const [onlyShown, setOnlyShown] = useState(true);
  const useShown = filtered && onlyShown && (fixed || !cohort);
  const shownKey = useShown ? shown.ids.join(',') : '';
  const scopeBody = { ...(cohort ? { scope: 'cohort', cohort_id: cohort } : {}), ...(useShown ? { only_ids: shown.ids } : {}) };
  // دفعة واحدة: لا قائمة اختيار، بل سطر يسمّي النطاق
  const only = !fixed && cohorts.length === 1 ? cohorts[0] : null;
  const scopeName = fixed ? scope?.name || scopeAll : cohort ? cohorts.find((c) => c.id === cohort)?.name || '' : only ? only.name : scopeAll;
  // المعاينة تتبع المجموعات الثقيلة (الحالة والمبادرة): هما ما يجعل النطاق فوق حد الطلب الواحد
  const heavyKey = ['status', 'initiative'].filter((k) => picked.includes(k)).join(',');
  // معاينة العدد من الخادم (preview: بلا قراءة مصادر ولا تسجيل) للنطاق المختار
  useEffect(() => {
    if (!open) return undefined;
    let live = true;
    setPreview(null);
    Promise.resolve(call({ ...scopeBody, groups: picked.length ? picked : undefined, preview: true }))
      .then((r) => { if (live && r?.success && r.preview) setPreview(r); }).catch(() => {});
    return () => { live = false; };
  }, [open, cohort, heavyKey, shownKey]); // eslint-disable-line
  const close = () => { setOpen(false); setMsg(''); };
  const run = async (e) => {
    e.preventDefault();
    // تصفية لا تُظهر أحدًا: لا ملف فارغ ولا رجوع صامت إلى النطاق كله
    if (useShown && !shown.ids.length) return setMsg('لا مشارك معروض على الشاشة بهذه التصفية');
    keepGo(); setBusy(true); setMsg('');
    try {
      // فوق حد الطلب الواحد: أجزاء متتالية بمعرّفات المعاينة ثم ملف واحد (fetchExport)، وكل جزء يُسجَّل برقمه
      const body = { ...scopeBody, groups: picked, format, ...(scopeName ? { scope_name: scopeName } : {}) };
      const r = await fetchExport((x) => Promise.resolve(call(x)), body, preview, (i, n) => setMsg(`جارٍ التنزيل: الجزء ${i} من ${n}`)).catch((x) => ({ success: false, message: x?.message }));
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
          {!fixed && cohorts.length > 1 ? (
            <label className="small pdl-field">الدفعة
              <select className="input" value={cohort} onChange={(e) => setCohort(e.target.value)}>
                <option value="">الكل</option>{cohorts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
          ) : scopeName ? <p className="small" data-testid="pdl-scope">النطاق: {scopeName}</p> : null}
          {filtered && (fixed || !cohort) && (
            <label className="row small pdl-opt" data-testid="pdl-shown">
              <input type="checkbox" checked={onlyShown} onChange={() => setOnlyShown(!onlyShown)} /> <span>المعروضون على الشاشة فقط ({shown.ids.length} من {shown.total})</span>
            </label>
          )}
          <fieldset className="stack">
            <legend className="small">الصيغة</legend>
            <div className="row small">
              <label className="pdl-opt"><input type="radio" name={`pdl-format-${panelId}`} checked={format === 'xlsx'} onChange={() => setFormat('xlsx')} /> Excel</label>
              <label className="pdl-opt"><input type="radio" name={`pdl-format-${panelId}`} checked={format === 'csv'} onChange={() => setFormat('csv')} /> CSV</label>
            </div>
            <p className="small muted">{CSV_HINT}</p>
          </fieldset>
          {sensitive.length > 0 && <p className="small alert" role="status">تنبيه: اخترت بيانات شخصية ({sensitive.map((g) => g.hint).join('، ')}). احفظ الملف في مكان آمن ولا تشاركه إلا لحاجة.</p>}
          {/* سطر الموافقة حين تُشترط وحدها (ORG_SHARE_CONSENT_REQUIRED، قرار المالك 2026-12-02 ألا تُشترط): الملف يطابق الشاشة */}
          <p className="small muted">{ORG_SHARE_CONSENT_REQUIRED ? 'ما لم يوافق صاحبه على اطلاع جهته يظهر «غير متاح». ' : ''}كل تنزيل يُسجَّل.</p>
          {!picked.length && <p className="small muted" role="status">اختر مجموعة واحدة على الأقل</p>}
          <p className="small pdl-preview" aria-live="polite" data-testid="pdl-preview">{preview ? preview.over ? `سيُنزَّل ${preview.count} مشارك على ${countAr(Math.ceil(preview.count / preview.limit), 'جزء واحد', 'جزأين', 'أجزاء', 'جزءًا')} في ملف واحد` : `سيُنزَّل ${preview.count} مشارك` : ''}</p>
          {msg && <p className="small" role="status">{msg}</p>}
          <div className="row">
            <button ref={go} className="btn sm" type="submit" disabled={busy || !picked.length}>{busy ? 'جارٍ التنزيل…' : 'نزّل'}</button>
            <button className="btn ghost sm" type="button" onClick={close}>إغلاق</button>
          </div>
        </form>
      )}
    </>
  );
}
