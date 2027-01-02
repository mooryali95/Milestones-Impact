// تنزيل بيانات المشاركين بالمجموعات (تصور 2026-12-01، المرحلة 2): نافذة تسأل ماذا (المحدد أو القائمة الآن أو الكل) وأي
// مجموعات وأي صيغة، ثم تطلب admin.participants-export. الخادم يحصر الصلاحيات ويكتب «غير متاح» ويسجل التنزيل، وهنا العرض وحده.
// تعريف المجموعات والصيغ وبناء الملف من participants-export.js (مصدر واحد مع الخادم وبوابة الجهة والخبير).
import React, { useEffect, useRef, useState } from 'react';
import { CSV_HINT, downloadExport, groupLabel, PEXPORT_GROUPS, pickedByDefault, withheldLine } from '../../supabase/functions/leaders-api/participants-export.js';
import { whichOptions } from './exports.js';
import { L } from './leaders.js';
import { useEscape, useUI } from './ui.jsx';
import { peopleAr } from '../../supabase/functions/leaders-api/count-ar.js';

// الطلب لنطاق «من»: المحدد معرّفات، و«ما في القائمة الآن» نطاق الجهة أو الدفعة حين يكون فلترها وحده (narrow.exact)، وإلا معرّفات
// باسم النطاق، و«الكل» الكل. scope_name يسمّي النطاق في سطر التدقيق، واسمه في الملف من name
export function scopeFor(which, sets, narrow = null) {
  if (which === 'all') return { body: { scope: 'all' }, name: 'الكل' };
  const ids = (which === 'selected' ? sets.selected : sets.filtered).map((p) => p.id);
  if (which === 'filtered' && narrow?.exact && narrow.scope === 'organization') return { body: { scope: 'organization', organization_id: narrow.id, scope_name: narrow.name }, name: narrow.name };
  if (which === 'filtered' && narrow?.exact && narrow.scope === 'cohort') return { body: { scope: 'cohort', cohort_id: narrow.id, scope_name: narrow.name }, name: narrow.name };
  const name = which === 'selected' ? 'المحدد' : narrow?.name || (sets.filtered.length === sets.all.length ? 'الكل' : 'المفلتر');
  return { body: { scope: which, ids, scope_name: name }, name };
}

export function ParticipantsExportDialog({ sets, contact, narrow = null, title = 'بيانات المشاركين', file = 'ParticipantsData', base = {}, onClose }) {
  const { toast } = useUI();
  const groups = PEXPORT_GROUPS.filter((g) => contact || g.key !== 'contact');
  // ما لا يصله الدور ولماذا: سطر خافت بدل إخفاء صامت
  const missing = contact ? '' : withheldLine({ kind: 'admin', role: 'viewer' });
  const options = whichOptions(sets);
  const [which, setWhich] = useState(options[0].key);
  const [picked, setPicked] = useState(() => groups.filter(pickedByDefault).map((g) => g.key));
  const [format, setFormat] = useState('xlsx');
  const [withTest, setWithTest] = useState(false);
  const [busy, setBusy] = useState(false);
  const form = useRef(null);
  const busyRef = useRef(false);
  const close = () => { if (!busyRef.current) onClose(); };
  useEscape(close);
  // التركيز يدخل النافذة عند فتحها ويعود إلى زر الفتح عند إغلاقها
  useEffect(() => {
    const back = document.activeElement;
    form.current?.querySelector('input')?.focus();
    return () => { if (back && typeof back.focus === 'function') back.focus(); };
  }, []);
  // معاينة العدد من الخادم (preview بلا قراءة مصادر ولا تسجيل): القائمة على الشاشة محدودة وفيها ما يستبعده الخادم
  const [preview, setPreview] = useState(null);
  const scopeKey = JSON.stringify([which, picked.includes('status'), withTest]);
  useEffect(() => {
    let live = true;
    setPreview(null);
    const { body } = scopeFor(which, sets, narrow);
    L('admin.participants-export', { ...base, ...body, groups: picked.length ? picked : undefined, with_test: withTest, preview: true })
      .then((r) => { if (live && r?.success) setPreview(r); }).catch(() => {});
    return () => { live = false; };
  }, [scopeKey]); // eslint-disable-line
  const toggle = (k) => setPicked((s) => (s.includes(k) ? s.filter((x) => x !== k) : [...s, k]));
  const run = async (e) => {
    e.preventDefault();
    setBusy(true); busyRef.current = true;
    try {
    const { body, name } = scopeFor(which, sets, narrow);
    const r = await L('admin.participants-export', { ...base, ...body, groups: picked, format, with_test: withTest }).catch((x) => ({ success: false, message: x?.message }));
    if (!r?.success) return toast(r?.message || 'تعذّر التنزيل', 'error');
    const { exportWorkbook } = format === 'xlsx' ? await import('../../src/lib/brand/xlsx.js') : { exportWorkbook: null };
    await downloadExport(r, { title, file, scope: name, format, exportWorkbook });
    busyRef.current = false; setBusy(false);
    toast(`نُزّل ${peopleAr(r.rows.length)}${r.withheld?.length ? `، وحُجب: ${r.withheld.map(groupLabel).join('، ')}` : ''}`);
    onClose();
    } catch { toast('تعذّر التنزيل', 'error'); } finally { busyRef.current = false; setBusy(false); }
  };
  const sensitive = groups.filter((g) => g.sensitive && picked.includes(g.key));
  return (
    <div className="mid-ov" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <form ref={form} className="la-form mi-form dy-form exp-form" role="dialog" aria-modal="true" aria-label="تنزيل بيانات المشاركين" onSubmit={run}>
        <h3>تنزيل بيانات المشاركين</h3>
        <fieldset className="exp-set">
          <legend>من</legend>
          {options.map((o) => (
            <label key={o.key} className="la-check">
              <input type="radio" name="pexp-which" checked={which === o.key} onChange={() => setWhich(o.key)} /> <span>{o.key === 'filtered' && narrow?.name ? `${o.label}: ${narrow.name}` : o.label} <b>({o.n} في القائمة)</b></span>
            </label>
          ))}
          <label className="la-check exp-test">
            <input type="checkbox" checked={withTest} onChange={(e) => setWithTest(e.target.checked)} /> <span>تضمين حسابات الاختبار</span>
          </label>
        </fieldset>
        <fieldset className="exp-set">
          <legend>البيانات</legend>
          <div className="exp-cols">
            {groups.map((g) => (
              <label key={g.key} className="la-check">
                <input type="checkbox" checked={picked.includes(g.key)} onChange={() => toggle(g.key)} /> <span>{g.label} <small className="la-muted">{g.hint}</small></span>
              </label>
            ))}
          </div>
          {missing && <p className="la-muted small exp-missing">لا يشملها دورك: {missing}</p>}
        </fieldset>
        <fieldset className="exp-set">
          <legend>الصيغة</legend>
          <label className="la-check"><input type="radio" name="pexp-format" checked={format === 'xlsx'} onChange={() => setFormat('xlsx')} /> <span>Excel</span></label>
          <label className="la-check"><input type="radio" name="pexp-format" checked={format === 'csv'} onChange={() => setFormat('csv')} /> <span>CSV</span></label>
          <p className="la-muted small">{CSV_HINT}</p>
        </fieldset>
        {sensitive.length > 0 && (
          <p className="exp-warn" role="status">تنبيه: اخترت بيانات شخصية ({sensitive.map((g) => g.hint).join('، ')}). احفظ الملف في مكان آمن ولا تشاركه إلا لحاجة.</p>
        )}
        {!picked.length && <p className="la-muted" role="status">اختر مجموعة واحدة على الأقل</p>}
        <p className="la-muted">كل تنزيل يُسجَّل باسمك ونطاقه وما شمله.</p>
        <p className="exp-preview" aria-live="polite" data-testid="pexp-preview">{preview ? preview.over ? `النطاق ${peopleAr(preview.count)}، والحضور والحالة حدها ${preview.limit}: ضيّق النطاق أو أزل هذه المجموعة` : `سيُنزَّل ${preview.count} مشارك` : ''}</p>
        <div className="la-row exp-actions">
          <button className="btn-sm primary" type="submit" disabled={busy || !picked.length}>{busy ? 'جارٍ التنزيل…' : 'نزّل'}</button>
          <button className="btn-sm ghost" type="button" onClick={close} disabled={busy}>إلغاء</button>
        </div>
      </form>
    </div>
  );
}

export default function ParticipantsExportButton({ all, filtered = all, selected = [], contact = true, className = 'refresh-btn', label = 'تنزيل البيانات', ...rest }) {
  // rest: narrow (نطاق الفلتر)، title، file، base
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className={className} type="button" disabled={!all.length} onClick={() => setOpen(true)}>{label}</button>
      {open && <ParticipantsExportDialog sets={{ selected, filtered, all }} contact={contact} {...rest} onClose={() => setOpen(false)} />}
    </>
  );
}
