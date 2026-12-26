// ════════════════════════════════════════════════════════════════
// «ما ينتظر قرار الخبير» في «التوجيه»: افتراضيات البريد المجمّع (تصور طابور القرار، اعتمده المالك 2026-12-04، المرحلة ب)
// ════════════════════════════════════════════════════════════════
// الحقول وتحققها من تعريف المجموعة نفسه الذي يتحقق به الخادم (SETTINGS.decision_queue وcleanGroup في settings.js)، فلا
// قائمة حقول ثانية هنا. القراءة مع «التوجيه» (admin.notify-routing: decision_queue)، والحفظ عبر admin.settings-save للمالك
// وحده. مطفأ للجميع افتراضيًا، ويُفعَّل لخبراء التجربة بأعيانهم أولًا، ولكل خبير تفضيله فوق هذه الافتراضيات من لوحته.
import React, { useEffect, useState } from 'react';
import { dateTime, L } from '../leaders.js';
import { useUI } from '../ui.jsx';
import { useLeaveGuard } from '../leave-guard.js';
import { cleanGroup, SETTINGS } from '../../../supabase/functions/leaders-api/settings.js';
import { DQ_MODE_AR } from '../../../supabase/functions/leaders-api/decision-queue.js';

const DEF = SETTINGS.decision_queue;
const HOURS = Array.from({ length: 24 }, (_, h) => h);
const hourAr = (h) => `${String(h).padStart(2, '0')}:00`;
const NUMS = ['window_hours', 'card_window_hours', 'daily_cap'];
// الحقل يعيد «5» والخادم 5، وهما قيمة واحدة
const text = (v) => JSON.stringify({ ...v, ...Object.fromEntries(NUMS.map((k) => [k, String(v[k] ?? '').trim()])) });

/** @param {{ dq: any, owner: boolean, ready: boolean, onSaved: () => void }} props */
export default function DecisionQueueDefaults({ dq, owner, ready, onSaved }) {
  const { toast, confirm } = useUI();
  const [v, setV] = useState(dq.values);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [pick, setPick] = useState('');
  // بالمحتوى لا بالكائن: قراءة جديدة بعد حفظ قسم آخر لا تمحو ما عُدّل هنا
  useEffect(() => { setV(dq.values); setErrors({}); }, [JSON.stringify(dq.values)]); // eslint-disable-line
  const canEdit = owner && ready;
  const dirty = text(v) !== text(dq.values);
  useLeaveGuard(dirty, confirm, `في «${DEF.title_ar}»`);
  const F = DEF.fields;
  const set = (k, x) => setV((cur) => ({ ...cur, [k]: x }));
  const names = new Map((dq.experts || []).map((e) => [e.id, e.full_name]));
  const save = async (e) => {
    e.preventDefault();
    const c = cleanGroup('decision_queue', v);
    if (!c.ok) { setErrors(c.errors || {}); return; }
    setBusy(true);
    const r = await L('admin.settings-save', { group: 'decision_queue', values: c.value });
    setBusy(false);
    if (!r.success) { setErrors(r.errors || { _: r.message }); toast(r.message, 'error'); return; }
    setErrors({}); setV(c.value);
    toast('حُفظت افتراضيات ما ينتظر القرار');
    onSaved();
  };
  const err = (k) => (errors[k] ? <small className="la-err" role="alert">{errors[k]}</small> : null);
  return (
    <form className="nr-dq" onSubmit={save} aria-labelledby="nr-dq-title" data-section="decision-queue">
      <div className="stg-h">
        <h2 id="nr-dq-title">{DEF.title_ar}</h2>
        {dq.updated && <span className="stg-m">آخر تعديل: <bdi>{dq.updated.by}</bdi>، {dateTime(dq.updated.at)}</span>}
      </div>
      <p className="stg-m">{DEF.note_ar}</p>
      <p role="status">
        <span className={v.enabled || v.experts.length ? '' : 'is-warn'} data-dq-state>
          {v.enabled ? 'مفعّل لكل الخبراء' : v.experts.length ? `مفعّل لخبراء التجربة (${v.experts.length})` : 'مطفأ للجميع'}
        </span>
        {dq.held_now != null && <span className="stg-m">، <span>ينتظر الإرسال المجمّع الآن: {dq.held_now}</span></span>}
      </p>
      {!owner && <p className="stg-m" data-owner-only>الحفظ للمالك وحده. ترى هنا ما يجري الآن.</p>}

      <div className="of-grid">
        <div className="of-field">
          <label className="row"><input type="checkbox" checked={!!v.enabled} disabled={!canEdit} onChange={(e) => set('enabled', e.target.checked)} aria-describedby="nr-dq-enabled-h" /> <span className="of-label">{F.enabled.label_ar}</span></label>
          <small className="stg-m" id="nr-dq-enabled-h">{F.enabled.hint_ar}</small>{err('enabled')}
        </div>
        <fieldset className="of-field">
          <legend className="of-label">{F.experts.label_ar}</legend>
          <ul className="bc-picked" aria-label={F.experts.label_ar}>
            {v.experts.length === 0 && <li className="stg-m">لا أحد بعد</li>}
            {v.experts.map((id) => (
              <li key={id}>
                {names.get(id) || 'خبير غير معتمد الآن'}
                {canEdit && <button type="button" aria-label={`أزل ${names.get(id) || 'الخبير'} من التجربة`} onClick={() => set('experts', v.experts.filter((x) => x !== id))}>×</button>}
              </li>
            ))}
          </ul>
          {canEdit && (
            <div className="nr-hour">
              <select value={pick} onChange={(e) => setPick(e.target.value)} aria-label="اختر خبيرًا للتجربة">
                <option value="">اختر خبيرًا</option>
                {(dq.experts || []).filter((x) => !v.experts.includes(x.id)).map((x) => <option key={x.id} value={x.id}>{x.full_name}</option>)}
              </select>
              <button type="button" className="stg-act" disabled={!pick} onClick={() => { set('experts', [...v.experts, pick]); setPick(''); }}>أضف</button>
            </div>
          )}
          {dq.experts_error && <small className="la-err" role="alert">{dq.experts_error}</small>}
          <small className="stg-m">{F.experts.hint_ar}</small>{err('experts')}
        </fieldset>
        <label className="of-field"><span className="of-label">{F.default_mode.label_ar}</span>
          <select value={v.default_mode} disabled={!canEdit} onChange={(e) => set('default_mode', e.target.value)}>
            {F.default_mode.options.map((k) => <option key={k} value={k}>{DQ_MODE_AR[k]}</option>)}
          </select>
          <small className="stg-m">{F.default_mode.hint_ar}</small>{err('default_mode')}
        </label>
        {NUMS.map((k) => (
          <label key={k} className="of-field"><span className="of-label">{F[k].label_ar}</span>
            <input dir="ltr" inputMode="numeric" value={v[k] ?? ''} disabled={!canEdit} aria-invalid={errors[k] ? 'true' : undefined} onChange={(e) => set(k, e.target.value)} />
            {F[k].hint_ar && <small className="stg-m">{F[k].hint_ar}</small>}{err(k)}
          </label>
        ))}
        <fieldset className="of-field">
          <legend className="of-label">ساعات الهدوء بتوقيت الرياض</legend>
          <div className="nr-hour">
            <span>من</span>
            <select aria-label={F.quiet_from.label_ar} value={v.quiet_from} disabled={!canEdit} onChange={(e) => set('quiet_from', Number(e.target.value))}>
              {HOURS.map((h) => <option key={h} value={h} dir="ltr">{hourAr(h)}</option>)}
            </select>
            <span>إلى</span>
            <select aria-label={F.quiet_to.label_ar} value={v.quiet_to} disabled={!canEdit} onChange={(e) => set('quiet_to', Number(e.target.value))}>
              {HOURS.map((h) => <option key={h} value={h} dir="ltr">{hourAr(h)}</option>)}
            </select>
          </div>
          <small className="stg-m">{F.quiet_from.hint_ar}</small>{err('quiet_from')}{err('quiet_to')}
        </fieldset>
        <div className="of-field">
          <label className="row"><input type="checkbox" checked={!!v.admin_route} disabled={!canEdit} onChange={(e) => set('admin_route', e.target.checked)} aria-describedby="nr-dq-admin-h" /> <span className="of-label">{F.admin_route.label_ar}</span></label>
          <small className="stg-m" id="nr-dq-admin-h">{F.admin_route.hint_ar}</small>{err('admin_route')}
        </div>
      </div>
      {errors._ && <p className="la-err" role="alert">{errors._}</p>}
      {canEdit && (
        <div className="stg-line-acts nr-save">
          <button className="stg-do" disabled={busy || !dirty}>{busy ? 'لحظة…' : 'احفظ الافتراضيات'}</button>
          <button type="button" className="stg-act quiet" disabled={busy || !dirty} onClick={() => { setV(dq.values); setErrors({}); }}>تراجع</button>
        </div>
      )}
    </form>
  );
}
