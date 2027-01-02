// ════════════════════════════════════════════════════════════════
// رؤية الدفعة: ما يراه مستشارها والخبير المسند، باستثناء من الإعداد العام
// ════════════════════════════════════════════════════════════════
// المفاتيح وتسمياتها من الخادم (visibility.js عبر admin.cohort-visibility): لكل مفتاح الإعداد العام، واستثناء هذه
// الدفعة إن وُجد، والنافذ. «كالإعداد العام» يزيل الاستثناء. الحفظ يُسجَّل، وما وُسّع يُسمّى في الرد.
import React, { useEffect, useState } from 'react';
import { L } from '../leaders.js';
import { ROLE_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { Spinner, useEscape, useUI } from '../ui.jsx';
import { VIS_AR } from '../cohort-hub.js';

const stateAr = (on) => (on ? 'مرئي' : 'محجوب');

const same = (a, b) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());

export default function CohortVisibility({ cohort, canWrite, onClose }) {
  const { toast } = useUI();
  const [d, setD] = useState(null);
  const [v, setV] = useState({});
  const [base, setBase] = useState({});
  const [busy, setBusy] = useState(false);
  useEscape(() => onClose());
  useEffect(() => {
    L('admin.cohort-visibility', { cohort_id: cohort.id }).then((r) => {
      setD(r);
      if (r.success) { const o = Object.fromEntries(r.keys.filter((k) => k.override !== null).map((k) => [k.key, k.override])); setV(o); setBase(o); }
    });
  }, [cohort.id]);
  const set = (key, value) => setV((x) => { const n = { ...x }; if (value === '') delete n[key]; else n[key] = value === 'on'; return n; });
  const save = async () => {
    setBusy(true);
    const r = await L('admin.cohort-visibility-save', { cohort_id: cohort.id, visibility: v });
    setBusy(false);
    if (!r.success) return toast(r.message, 'error');
    toast(r.widened?.length ? `حُفظت. ويرون الآن أيضًا: ${r.widened.join('، ')}` : `حُفظ ${VIS_AR}`);
    onClose(true);
  };
  const groups = d?.success ? [...new Set(d.keys.map((k) => k.audience))] : [];
  const dirty = !same(v, base);
  const overridden = d?.success ? d.keys.filter((k) => k.key in v) : [];
  const off = !canWrite || !d?.ready || busy;
  return (
    <div className="mid-ov" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="la-form mi-form dy-form cv-form sd-dialog" role="dialog" aria-modal="true" aria-label={`${VIS_AR}: ${cohort.name}`}>
        <header className="sd-head">
          <div className="sd-title">
            <small className="sd-eyebrow">{cohort.name}</small>
            <h3>{VIS_AR}</h3>
          </div>
          {dirty && <span className="la-chip warn sd-dirty" role="status">تعديلات غير محفوظة</span>}
        </header>
        <div className="sd-body">
          {!d ? <Spinner /> : !d.success ? <div className="la-err">{d.message}</div> : (
            <>
              <p className="la-muted sd-intro">ما يراه مستشار هذه الدفعة والخبير المسند إلى مشاركيها. «كالإعداد العام» يتبع ما ضُبط في الإعدادات العامة، وأي اختيار آخر استثناء لهذه الدفعة وحدها.</p>
              {!d.ready && <p className="la-err">استثناءات الدفعة غير متاحة قبل تطبيق ترحيلها. الإعداد العام يعمل.</p>}
              <div className="sd-chips" role="group" aria-label="استثناءات هذه الدفعة">
                {overridden.length ? overridden.map((k) => <span key={k.key} className={`la-chip ${v[k.key] ? 'ok' : 'warn'}`}>{k.label}: {stateAr(v[k.key])}</span>)
                  : <span className="la-chip">كلها كالإعداد العام</span>}
              </div>
              {groups.map((g) => (
                <fieldset key={g} className="cv-group" disabled={off}>
                  <legend>{d.keys.find((k) => k.audience === g).audience_ar}</legend>
                  {d.keys.filter((k) => k.audience === g).map((k) => {
                    const cur = k.key in v ? (v[k.key] ? 'on' : 'off') : '';
                    const name = `${k.audience_ar}: ${k.label}`;
                    return (
                      <div key={k.key} className={`cv-row${cur ? ' over' : ''}`}>
                        <span className="cv-lbl"><b>{k.label}</b><small className="la-muted">{k.hint}</small></span>
                        <div className="cv-ctl">
                          <div className="cv-seg" role="radiogroup" aria-label={name}>
                            <label className="cv-opt inherit"><input type="radio" name={`cv-${k.key}`} value="" checked={cur === ''} onChange={() => set(k.key, '')} /><span>كالإعداد العام <small>({stateAr(k.general)})</small></span></label>
                            <label className="cv-opt"><input type="radio" name={`cv-${k.key}`} value="on" checked={cur === 'on'} onChange={() => set(k.key, 'on')} aria-label="مرئي لهذه الدفعة" /><span aria-hidden="true">مرئي</span></label>
                            <label className="cv-opt"><input type="radio" name={`cv-${k.key}`} value="off" checked={cur === 'off'} onChange={() => set(k.key, 'off')} aria-label="محجوب عن هذه الدفعة" /><span aria-hidden="true">محجوب</span></label>
                          </div>
                          {cur && <button type="button" className="la-link cv-reset" aria-label={`إعادة للإعداد العام: ${name}`} onClick={() => set(k.key, '')}>إعادة للإعداد العام</button>}
                        </div>
                      </div>
                    );
                  })}
                </fieldset>
              ))}
            </>
          )}
        </div>
        <footer className="sd-foot">
          {d?.success && canWrite && d.ready && <button type="button" className="btn-sm primary" disabled={busy} onClick={save}>{busy ? 'لحظة…' : 'احفظ الاستثناءات'}</button>}
          <button type="button" className="btn-sm ghost" onClick={() => onClose()}>إغلاق</button>
        </footer>
      </div>
    </div>
  );
}

// «عاين بعين…»: ما يصل المستشار أو الخبير المسند أو منسق الجهة بقالبه أو المشرف العام عن هذا المشارك (admin.preview-as).
// لا حساب ولا جلسة: الخادم يبني الحمولة بدوال الدور نفسها ويسجّل الفتح باسم المدير
const ROLES = [['advisor', ROLE_AR.advisor], ['assigned', 'خبير مسند بطلب'], ['coordinator', ROLE_AR.org], ['supervisor', ROLE_AR.supervisor]];
const TEMPLATES = [['program', 'مدير البرنامج في الجهة'], ['hr', 'الموارد البشرية'], ['executive', 'راعٍ تنفيذي']];
const EXPERT_INTRO = 'من الحمولة الحقيقية التي تصله الآن، بمفاتيح الرؤية النافذة لدفعة المشارك. «محجوب» قد يعني أيضًا أن لا بيانات بعد.';
const ROLE_INTRO = {
  coordinator: 'بصلاحيات القالب المختار ومفاتيح رؤية الجهة، بالدالة نفسها التي تبني لوحة مسؤول الجهة.',
  supervisor: 'من نظرة المشرف نفسها: محكّمه وما ينتظر قرارًا من بنوده.',
};
const expertCan = (c) => [c.answers && 'فتح الإجابات', c.observe && 'إضافة ملاحظة', c.final_edit && 'تعديل الختامي', c.hall && 'إدارة القاعة'].filter(Boolean);

export function PreviewAs({ participantId, onClose }) {
  const [as, setAs] = useState('advisor');
  const [template, setTemplate] = useState('program');
  const [d, setD] = useState(null);
  useEscape(onClose);
  useEffect(() => {
    setD(null);
    L('admin.preview-as', { participant_id: participantId, as, ...(as === 'coordinator' ? { template } : {}) }).then(setD);
  }, [participantId, as, template]);
  const roleAr = ROLES.find(([k]) => k === as)[1];
  const can = d?.success ? (Array.isArray(d.can) ? d.can : expertCan(d.can || {})) : [];
  return (
    <div className="mid-ov" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="la-form mi-form dy-form cv-form" role="dialog" aria-modal="true" aria-label={as === 'advisor' || as === 'assigned' ? 'معاينة بعين الخبير' : `معاينة بعين ${roleAr}`}>
        <h3>ماذا يرى {roleAr} عن {d?.name || 'هذا المشارك'}</h3>
        <div className="la-row" role="group" aria-label="الدور">
          {ROLES.map(([k, label]) => (
            <button key={k} type="button" className={`btn-sm ${as === k ? 'primary' : 'ghost'}`} aria-pressed={as === k} onClick={() => setAs(k)}>{label}</button>
          ))}
        </div>
        {as === 'coordinator' && (
          <label className="la-row">
            <span>قالب الصلاحيات</span>
            <select aria-label="قالب صلاحيات مسؤول الجهة" value={template} onChange={(e) => setTemplate(e.target.value)}>
              {TEMPLATES.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
            </select>
          </label>
        )}
        {!d ? <Spinner /> : !d.success ? <div className="la-err">{d.message}</div> : (
          <>
            <p className="la-muted">{ROLE_INTRO[as] || EXPERT_INTRO}</p>
            {d.note && <p className="la-muted">{d.note}</p>}
            {d.sees.length > 0 && (
              <ul className="cv-sees">
                {d.sees.map((x) => <li key={x.label} className={x.visible ? 'ok' : 'off'}><span aria-hidden="true">{x.visible ? '✓' : '·'}</span> {x.label} <small className="la-muted">{x.visible ? (x.value || 'مرئي') : (x.value || 'محجوب أو فارغ')}</small></li>)}
              </ul>
            )}
            <p className="la-muted small">ما يحق له فعله: {can.join('، ') || 'القراءة فقط'}.</p>
          </>
        )}
        <div className="la-row"><button type="button" className="btn-sm ghost" onClick={onClose}>إغلاق</button></div>
      </div>
    </div>
  );
}
