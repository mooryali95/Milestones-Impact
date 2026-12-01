// تنزيل بيانات المشاركين بالمجموعات (تصور 2026-12-01، المرحلة 2): نافذة تسأل ماذا (المحدد أو القائمة الآن أو الكل) وأي
// مجموعات وأي صيغة، ثم تطلب admin.participants-export. الخادم يحصر الصلاحيات ويكتب «غير متاح» ويسجل التنزيل، وهنا العرض وحده.
// تعريف المجموعات والصيغ وبناء الملف من participants-export.js (مصدر واحد مع الخادم وبوابة الجهة والخبير).
import React, { useEffect, useRef, useState } from 'react';
import { downloadExport, groupLabel, PEXPORT_GROUPS } from '../../supabase/functions/leaders-api/participants-export.js';
import { whichOptions } from './exports.js';
import { L } from './leaders.js';
import { useEscape, useUI } from './ui.jsx';

export function ParticipantsExportDialog({ sets, contact, title = 'بيانات المشاركين', file = 'ParticipantsData', base = {}, onClose }) {
  const { toast } = useUI();
  const groups = PEXPORT_GROUPS.filter((g) => contact || g.key !== 'contact');
  const options = whichOptions(sets);
  const [which, setWhich] = useState(options[0].key);
  const [picked, setPicked] = useState(() => groups.filter((g) => !g.sensitive).map((g) => g.key));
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
  const toggle = (k) => setPicked((s) => (s.includes(k) ? s.filter((x) => x !== k) : [...s, k]));
  const run = async (e) => {
    e.preventDefault();
    setBusy(true); busyRef.current = true;
    try {
    const ids = (which === 'selected' ? sets.selected : sets.filtered).map((p) => p.id);
    const scope = which === 'all' ? { scope: 'all' } : { scope: which, ids };
    const r = await L('admin.participants-export', { ...base, ...scope, groups: picked, format, with_test: withTest }).catch((x) => ({ success: false, message: x?.message }));
    if (!r?.success) return toast(r?.message || 'تعذّر التنزيل');
    const { exportWorkbook } = format === 'xlsx' ? await import('../../src/lib/brand/xlsx.js') : { exportWorkbook: null };
    await downloadExport(r, { title, file, format, exportWorkbook });
    busyRef.current = false; setBusy(false);
    toast(`نُزّل ${r.rows.length} مشارك${r.withheld?.length ? `، وحُجب: ${r.withheld.map(groupLabel).join('، ')}` : ''}`);
    onClose();
    } catch { toast('تعذّر التنزيل'); } finally { busyRef.current = false; setBusy(false); }
  };
  const sensitive = groups.filter((g) => g.sensitive && picked.includes(g.key));
  return (
    <div className="mid-ov" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <form ref={form} className="la-form mi-form exp-form" role="dialog" aria-modal="true" aria-label="تنزيل بيانات المشاركين" onSubmit={run}>
        <h3>تنزيل بيانات المشاركين</h3>
        <fieldset className="exp-set">
          <legend>من</legend>
          {options.map((o) => (
            <label key={o.key} className="la-check">
              <input type="radio" name="pexp-which" checked={which === o.key} onChange={() => setWhich(o.key)} /> <span>{o.label} <b>({o.n})</b></span>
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
        </fieldset>
        <fieldset className="exp-set">
          <legend>الصيغة</legend>
          <label className="la-check"><input type="radio" name="pexp-format" checked={format === 'xlsx'} onChange={() => setFormat('xlsx')} /> <span>Excel</span></label>
          <label className="la-check"><input type="radio" name="pexp-format" checked={format === 'csv'} onChange={() => setFormat('csv')} /> <span>CSV</span></label>
        </fieldset>
        {sensitive.length > 0 && (
          <p className="exp-warn" role="status">تنبيه: اخترت بيانات شخصية ({sensitive.map((g) => g.hint).join('، ')}). احفظ الملف في مكان آمن ولا تشاركه إلا لحاجة.</p>
        )}
        {!picked.length && <p className="la-muted" role="status">اختر مجموعة واحدة على الأقل</p>}
        <p className="la-muted">كل تنزيل يُسجَّل باسمك ونطاقه وما شمله.</p>
        <div className="la-row">
          <button className="btn-sm primary" type="submit" disabled={busy || !picked.length}>{busy ? 'جارٍ التنزيل…' : 'نزّل'}</button>
          <button className="btn-sm ghost" type="button" onClick={close} disabled={busy}>إلغاء</button>
        </div>
      </form>
    </div>
  );
}

export default function ParticipantsExportButton({ all, filtered = all, selected = [], contact = true, className = 'refresh-btn', label = 'تنزيل البيانات', ...rest }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className={className} type="button" disabled={!all.length} onClick={() => setOpen(true)}>{label}</button>
      {open && <ParticipantsExportDialog sets={{ selected, filtered, all }} contact={contact} {...rest} onClose={() => setOpen(false)} />}
    </>
  );
}
