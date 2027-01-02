// صيغة الاجتياز للدفعة (المرحلة هـ «الاجتياز والوثيقة»): cohorts.delivery.pass عبر admin.cohort-pass وحده.
// الدفعة الجديدة على الصيغة المركّبة تلقائيًا، والجارية على القائمة ما لم ينقلها المدير بعد معاينة فردية لكل مشارك.
// المعاينة لا تكتب شيئًا، والنتائج المجمدة (مرفوعة أو معتمدة) تُعرض كما هي ولا يُعاد حسابها
import React, { useEffect, useState } from 'react';
import { L } from '../leaders.js';
import { Spinner, useUI } from '../ui.jsx';
import { RubricEditor, withRubricReason } from './CapstoneSettings.jsx';
import { RUBRIC_LEVEL_NAMES_AR } from '../../../supabase/functions/leaders-api/capstone.js';
import { daysAr } from '../dates.js';

const FORMULA_AR = { 1: 'القائمة: قرار التقييم الختامي، والوثيقة مكوّن موزون فيه', 2: 'المركّبة: إتمام التدريب ودرجة وثيقة تبلغ العتبة' };
const DECISION_AR = { pass: 'اجتاز', pass_notes: 'اجتاز بملاحظات', extend: 'يُمدَّد', fail: 'لم يجتز' };
const EMPTY_RUBRIC = [0, 1, 2, 3].map((i) => ({ key: `c${i + 1}`, title: '', dimension: null, anchors: ['', '', '', ''] }));
// حد المعيار (P-04 ش4): الحال من الخادم (pass.js passFloorState)، والإعفاء false وحدها عبر admin.cohort-pass-save
export const FLOOR_STATE_AR = {
  on: 'نافذ: لا تجتاز وثيقة فيها معيار بالمستوى الأول ولو بلغت العتبة',
  waived: 'هذه الدفعة معفاة منه بقرار الإدارة',
  not_activated: 'لم يُفعَّل بعد',
  before: 'لا ينطبق: الدفعة بدأت قبل تفعيله',
  not_combined: 'لا ينطبق إلا على الصيغة المركّبة',
};
const dec = (x) => (x ? DECISION_AR[x] || x : '—');

export default function CohortPass({ cohortId, canWrite }) {
  const { toast, prompt } = useUI();
  const [d, setD] = useState(null);
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState('');
  const load = (preview = false) => L('admin.cohort-pass', { cohort_id: cohortId, preview }).then((r) => {
    // قبل نشر الخادم الجديد أو ردٍّ بلا صيغة: لا تُعرض اللوحة، ولا يتعطل المحرر
    if (!r?.success || r.formula == null) { if (r && !r.success && r.message) toast(r.message, 'error'); setD(false); return; }
    const st = r.settings || {};
    setD(r); setF({ formula: st.formula ?? '', doc_threshold: st.doc_threshold ?? '', rubric: st.rubric || null, floor: st.floor === false ? false : true });
  });
  useEffect(() => { load(false); }, [cohortId]);
  if (d === false) return null;
  if (!d || !f) return <Spinner />;
  const target = f.formula === '' ? d.default_formula : Number(f.formula);
  const needsConfirm = d.cohort.started && target === 2 && d.formula !== 2;
  const save = async () => {
    setBusy('save');
    const r = await withRubricReason((more) => L('admin.cohort-pass-save', { cohort_id: cohortId, pass: f, confirm: needsConfirm && !!d.preview, ...more }), prompt, d.rubric_lock?.reason_min);
    setBusy('');
    if (r.cancelled) return;
    if (!r.success) return toast(r.message, 'error');
    toast('حُفظت صيغة الاجتياز للدفعة'); setD(r);
  };
  return (
    <section className="ce-sec" aria-labelledby="ce-pass-h" data-testid="cohort-pass">
      <h3 id="ce-pass-h">الاجتياز والوثيقة</h3>
      <p className="la-muted">النافذة الآن: {FORMULA_AR[d.formula]}. {d.days != null && d.days < d.short_days ? `مدة الدفعة ${daysAr(d.days)}، أقصر من ثلاثة أسابيع، فيحل التقييم الختامي محل الوثيقة في المركّبة.` : ''}</p>
      <fieldset disabled={!canWrite || !!busy} className="ce-grid">
        <label className="ce-field">الصيغة
          <select value={f.formula} onChange={(e) => setF({ ...f, formula: e.target.value })}>
            <option value="">بتاريخ البدء ({d.default_formula === 2 ? 'المركّبة' : 'القائمة'})</option>
            <option value="1">{FORMULA_AR[1]}</option><option value="2">{FORMULA_AR[2]}</option>
          </select></label>
        <label className="ce-field">عتبة الوثيقة لهذه الدفعة
          <input type="number" min="0" max="100" placeholder={`البرنامج: ${d.program_threshold}`} value={f.doc_threshold} onChange={(e) => setF({ ...f, doc_threshold: e.target.value })} /></label>
      </fieldset>
      {d.floor && (
        <div data-testid="pass-floor">
          <p className="la-muted">حد المعيار: {FLOOR_STATE_AR[d.floor.state] || '—'}</p>
          {d.floor.eligible && (
            <label className="la-row">
              <input type="checkbox" className="sd-switch" role="switch" checked={f.floor === false} disabled={!canWrite || !!busy || d.floor.locked}
                onChange={(e) => setF({ ...f, floor: e.target.checked ? false : true })} data-testid="pass-floor-waive" />
              إعفاء هذه الدفعة من حد المعيار
              {d.floor.locked && <small className="la-muted"> · صدرت قرارات في الدفعة، فلا يتغير</small>}
            </label>
          )}
        </div>
      )}
      <details><summary>معيار خاص بالدفعة (اختياري)</summary>
        <RubricEditor value={f.rubric} base={EMPTY_RUBRIC} limits={{ min: 4, max: 6 }} levels={RUBRIC_LEVEL_NAMES_AR} current={d.settings?.rubric || null} inherit={d.program_rubric || null} lock={d.rubric_lock} onChange={(rubric) => setF({ ...f, rubric })} />
      </details>
      {needsConfirm && <p className="la-warn" role="note">الدفعة جارية: اعرض المعاينة أولًا، ثم يُحفظ النقل بتأكيدك ويُسجَّل باسمك. النتائج المرفوعة والمعتمدة لا تتغير.</p>}
      <div className="la-row">
        <button type="button" className="btn-sm ghost" onClick={async () => { setBusy('preview'); await load(true); setBusy(''); }} data-testid="pass-preview">{busy === 'preview' ? 'لحظة…' : 'عاين الفرق'}</button>
        {canWrite && <button type="button" className="btn-sm primary" disabled={!!busy || (needsConfirm && !d.preview)} onClick={save}>{busy === 'save' ? 'لحظة…' : needsConfirm ? 'أكّد النقل واحفظ' : 'احفظ'}</button>}
      </div>
      {d.preview && (
        <div className="sd-table"><table className="la-table" data-testid="pass-preview-table">
          <caption className="la-muted">تغيّر المقترح عند {d.preview.changed}، ومجمَّد لا يتغير {d.preview.frozen}{d.preview.truncated ? ' (أول 300 مشارك)' : ''}</caption>
          <thead><tr><th scope="col">المشارك</th><th scope="col">القائمة</th><th scope="col">المركّبة</th><th scope="col">السبب</th></tr></thead>
          <tbody>{d.preview.rows.map((r) => (
            <tr key={r.participant_id}><th scope="row">{r.name || '—'}</th>
              {r.frozen ? <td colSpan={3}>مجمَّد: {dec(r.decision)} ({r.score ?? '—'})</td>
                : r.error ? <td colSpan={3} className="la-err">{r.error}</td>
                : <><td>{dec(r.legacy.suggested)} ({r.legacy.score ?? '—'})</td><td>{dec(r.combined.suggested)} ({r.combined.score ?? '—'})</td><td><small>{(r.combined.reasons || []).join('؛ ')}</small></td></>}
            </tr>
          ))}</tbody></table></div>
      )}
    </section>
  );
}
