// ════════════════════════════════════════════════════════════════
// «تنبيهات المشارك» في «قواعد التوجيه» (تصور التنبيهات، المرحلة أ، اعتمده المالك 2026-12-22)
// ════════════════════════════════════════════════════════════════
// الفهرس والقنوات المسموحة من participant-alerts.js نفسه الذي يقرر به الخادم عند كل إرسال، والحقول وتحققها من تعريف
// المجموعة (SETTINGS.participant_alerts)، فلا قائمة ثانية هنا. القراءة مع «التوجيه» (admin.notify-routing: participant_alerts)،
// والحفظ عبر admin.settings-save للمدير الأعلى والمالك.
import React, { useEffect, useState } from 'react';
import { dateTime, L } from '../leaders.js';
import { useUI } from '../ui.jsx';
import { useLeaveGuard } from '../leave-guard.js';
import { cleanGroup, SETTINGS } from '../../../supabase/functions/leaders-api/settings.js';
import { addedMail, ALERT_CHANNEL_AR, ALERT_GROUP_AR, alertChannel, ALERTS, compactAlerts } from '../../../supabase/functions/leaders-api/participant-alerts.js';
import { MAIL_TYPES } from '../../../supabase/functions/leaders-api/mail-catalog.js';

const DEF = SETTINGS.participant_alerts;
const NUMS = ['gap_days', 'never_max', 'day_max'];
// الحقل يعيد «5» والخادم 5، وهما قيمة واحدة
const text = (v) => JSON.stringify({ ...v, ...Object.fromEntries(NUMS.map((k) => [k, String(v[k] ?? '').trim()])) });
// رسائل الخدمة: ما يصل المشارك بالبريد ولا موضوع له يُضبط، من فهرس البريد نفسه
export const SERVICE_MAIL = MAIL_TYPES.filter((t) => t.audience === 'participant' && t.layer !== 'platform' && !t.topics.length && !t.key.endsWith('-other')).map((t) => t.label);

/** @param {{ alerts: any, days: number, ready: boolean, onSaved: () => void }} props */
export default function ParticipantAlerts({ alerts, days, ready, onSaved }) {
  const { toast, confirm } = useUI();
  const [v, setV] = useState(alerts.values);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  // بالمحتوى لا بالكائن: قراءة جديدة بعد حفظ قسم آخر لا تمحو ما عُدّل هنا
  useEffect(() => { setV(alerts.values); setErrors({}); }, [JSON.stringify(alerts.values)]); // eslint-disable-line
  const canEdit = alerts.can_edit && ready;
  const F = DEF.fields;
  const dirty = text(v) !== text(alerts.values);
  useLeaveGuard(dirty, confirm, `في «${DEF.title_ar}»`);
  const set = (k, x) => setV((cur) => ({ ...cur, [k]: x }));
  const setRow = (k, c) => setV((cur) => {
    const next = compactAlerts({ ...cur.rows, [k]: c });
    // ترتيب الفهرس، فالعودة إلى المحفوظ لا تبقى «تعديلًا»
    return { ...cur, rows: Object.fromEntries(Object.keys(alerts.values.rows).concat(ALERTS.map((a) => a.key)).filter((x, i, l) => l.indexOf(x) === i && x in next).map((x) => [x, next[x]])) };
  });
  const added = alerts.counts ? addedMail(alerts.counts, alerts.values.rows, v.rows) : null;
  const save = async (e) => {
    e.preventDefault();
    const c = cleanGroup('participant_alerts', v);
    if (!c.ok) { setErrors(c.errors || {}); return; }
    setBusy(true);
    const r = await L('admin.settings-save', { group: 'participant_alerts', values: c.value });
    setBusy(false);
    if (!r.success) { setErrors(r.errors || { _: r.message }); toast(r.message, 'error'); return; }
    setErrors({}); setV(c.value);
    toast('حُفظت تنبيهات المشارك');
    onSaved();
  };
  const err = (k) => (errors[k] ? <small className="la-err" role="alert">{errors[k]}</small> : null);
  return (
    <form className="nr-pa" onSubmit={save} aria-labelledby="nr-pa-title" data-section="participant-alerts">
      <div className="stg-h">
        <h2 id="nr-pa-title">{DEF.title_ar}</h2>
        {alerts.updated && <span className="stg-m">آخر تعديل: <bdi>{alerts.updated.by}</bdi>، {dateTime(alerts.updated.at)}</span>}
      </div>
      {!alerts.can_edit && <p className="stg-m" data-super-only>الحفظ للمدير الأعلى والمالك. ترى هنا ما يجري الآن.</p>}
      <div className="la-table-wrap">
        <table className="la-table nr-alerts">
          <thead><tr><th scope="col">التنبيه</th><th scope="col">القناة</th><th scope="col">بلا بريد في {days} أيام</th></tr></thead>
          {Object.entries(ALERT_GROUP_AR).map(([g, label]) => (
            <tbody key={g}>
              <tr className="nr-cat"><th colSpan={3} scope="colgroup">{label}</th></tr>
              {ALERTS.filter((a) => a.group === g).map((a) => {
                const now = alertChannel(a.key, v.rows);
                const locked = a.allow.length === 1;
                return (
                  <tr key={a.key} data-alert={a.key} className={now !== a.channel ? 'custom' : ''}>
                    <th scope="row">{a.label}<small>{a.when}</small></th>
                    <td>
                      {locked ? <span>{ALERT_CHANNEL_AR[now]} <span className="nr-lock">لا يمكن إيقافه</span></span> : (
                        <select aria-label={`قناة ${a.label}`} value={now} disabled={!canEdit} onChange={(e) => setRow(a.key, e.target.value)}>
                          {a.allow.map((c) => <option key={c} value={c}>{ALERT_CHANNEL_AR[c]}{c === a.channel ? ' (الافتراضي)' : ''}</option>)}
                        </select>
                      )}
                    </td>
                    <td>{alerts.counts ? alerts.counts[a.key] || 0 : <span className="stg-m">·</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          ))}
        </table>
      </div>
      {err('rows')}
      <p role="status" aria-live="polite" data-added>
        {added == null ? <span className="stg-m">تعذّر عدّ ما كُتب بلا بريد، فلا يُقدَّر أثر التعديل الآن.</span>
          : added > 0 ? <>بحسب آخر {days} أيام يضيف هذا التعديل نحو <b>{added}</b> من الرسائل. ما زاد على حصة اليوم ينتظر في الطابور ولا يزاحم رموز الدخول.</>
            : <span className="stg-m">لا يضيف هذا الإعداد بريدًا على المحفوظ.</span>}
      </p>
      <p className="stg-m" data-service>تصل بالبريد دائمًا ولا تُضبط هنا: {SERVICE_MAIL.join('، ')}. وللمشارك أن يكتم بريد غير الضروري منها من مركز رسائله.</p>

      <h3>حدود التذكير</h3>
      <div className="of-grid">
        <div className="of-field">
          <label className="row"><input type="checkbox" checked={!!v.auto_enabled} disabled={!canEdit} onChange={(e) => set('auto_enabled', e.target.checked)} aria-describedby="nr-pa-auto-h" /> <span className="of-label">{F.auto_enabled.label_ar}</span></label>
          <small className="stg-m" id="nr-pa-auto-h">{F.auto_enabled.hint_ar}</small>{err('auto_enabled')}
        </div>
        {NUMS.map((k) => (
          <label key={k} className="of-field"><span className="of-label">{F[k].label_ar}</span>
            <input dir="ltr" inputMode="numeric" value={v[k] ?? ''} disabled={!canEdit} aria-invalid={errors[k] ? 'true' : undefined} onChange={(e) => set(k, e.target.value)} />
            <small className="stg-m">{F[k].hint_ar}</small>{err(k)}
          </label>
        ))}
      </div>
      {errors._ && <p className="la-err" role="alert">{errors._}</p>}
      {canEdit && (
        <div className="stg-line-acts nr-save">
          <button className="stg-do" disabled={busy || !dirty}>{busy ? 'لحظة…' : 'احفظ التنبيهات'}</button>
          <button type="button" className="stg-act quiet" disabled={busy || !dirty} onClick={() => { setV(alerts.values); setErrors({}); }}>تراجع</button>
        </div>
      )}
    </form>
  );
}
