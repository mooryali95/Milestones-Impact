// ════════════════════════════════════════════════════════════════
// «قواعد التنبيهات»، تبويب «المشاركون» (تصور التنبيهات، المرحلة أ، اعتمده المالك 2026-12-22)
// ════════════════════════════════════════════════════════════════
// الفهرس والقنوات المسموحة من participant-alerts.js نفسه الذي يقرر به الخادم عند كل إرسال، والحقول وتحققها من تعريف
// المجموعة (SETTINGS.participant_alerts)، فلا قائمة ثانية هنا. القراءة مع القواعد كلها (admin.notify-routing: participant_alerts)،
// والحفظ عبر admin.settings-save للمدير الأعلى والمالك.
import React, { useEffect, useMemo, useState } from 'react';
import { dateTime, L } from '../leaders.js';
import { useUI } from '../ui.jsx';
import { useLeaveGuard } from '../leave-guard.js';
import { StagePage } from '../Stage.jsx';
import { RulesHead } from './MailStage.jsx';
import { Chev, NotReady, Panel, Switch, Ticks, SaveDock, Updated, useFirstError } from './NotifyParts.jsx';
import { alertSplit, alertsSay, alertsSub, daysAr, pendingAr, stable, writtenAr } from '../notify-rules.js';
import { countAr } from '../../../supabase/functions/leaders-api/labels.js';
import { cleanGroup, SETTINGS } from '../../../supabase/functions/leaders-api/settings.js';
import { addedMail, ALERT_CHANNEL_AR, ALERT_GROUP_AR, alertChannel, ALERTS, compactAlerts } from '../../../supabase/functions/leaders-api/participant-alerts.js';
import { MAIL_TYPES } from '../../../supabase/functions/leaders-api/mail-catalog.js';

const DEF = SETTINGS.participant_alerts;
const F = DEF.fields;
// الاسم الظاهر جزء من اسم الحقل الكامل، فيقرأ القارئ الاسم كاملًا ويرى غيره المختصر
const LIMITS = [['gap_days', 'أقل مدة بين تذكيرين', 'بالأيام'], ['never_max', 'لمن لم يدخل قط', 'أقصى تذكير آلي'], ['day_max', 'رسائل بريد للشخص في اليوم', 'على الأكثر']];
const NUMS = LIMITS.map(([k]) => k);
// الحقل يعيد «5» والخادم 5، وهما قيمة واحدة
const num = (v, k) => String(v[k] ?? '').trim();
// رسائل الخدمة: ما يصل المشارك بالبريد ولا موضوع له يُضبط، من فهرس البريد نفسه
export const SERVICE_MAIL = MAIL_TYPES.filter((t) => t.audience === 'participant' && t.layer !== 'platform' && !t.topics.length && !t.key.endsWith('-other')).map((t) => t.label);

function AlertRow({ a, rows, count, canEdit, onSet }) {
  const now = alertChannel(a.key, rows);
  return (
    <li data-alert={a.key} className={now !== a.channel ? 'custom' : ''}>
      <p>{a.label} {(count > 0 || now !== a.channel) && <small>{now !== a.channel && <em>معدّل</em>}{now !== a.channel && count > 0 && '، '}{writtenAr(count)}</small>}</p>
      {a.allow.length === 1 ? <span className="nt-sel is-lock">{ALERT_CHANNEL_AR[now]} <small>دائمًا</small></span> : (
        <span className={`nt-sel is-${now}`}>
          <select aria-label={`قناة ${a.label}`} value={now} disabled={!canEdit} onChange={(e) => onSet(a.key, e.target.value)}>
            {a.allow.map((c) => <option key={c} value={c}>{ALERT_CHANNEL_AR[c]}{c === a.channel && c !== now ? ' (الافتراضي)' : ''}</option>)}
          </select><Chev />
        </span>
      )}
    </li>
  );
}

/** @param {{ alerts: any, days?: number, ready: boolean, onSaved: (patch: any) => void, tab?: string, onTab?: (k: string) => void }} props */
export default function ParticipantAlerts({ alerts, days, ready, onSaved, tab = 'routing-people', onTab }) {
  const { toast, confirm } = useUI();
  const saved = useMemo(() => ({ ...alerts.values, rows: alerts.values?.rows || {} }), [alerts.values]);
  const [v, setV] = useState(saved);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const form = useFirstError(errors);
  // بالمحتوى لا بالكائن: قراءة جديدة بالقيم نفسها لا تمحو ما عُدّل هنا
  useEffect(() => { setV(saved); setErrors({}); }, [stable(saved)]); // eslint-disable-line
  // قيمة لم تصل تُحفظ بافتراضها فتمحو المحفوظ، فلا حفظ إلا بعد وصول الكل
  const whole = Object.keys(F).every((k) => k in (alerts.values || {}));
  const canEdit = !!alerts.can_edit && ready && whole;
  const split = useMemo(() => alertSplit(saved.rows, v.rows), [saved, v]);
  const edits = split.edits + NUMS.filter((k) => num(v, k) !== num(saved, k)).length + Number(!!v.auto_enabled !== !!saved.auto_enabled);
  const dirty = edits > 0;
  useLeaveGuard(dirty, confirm, `في «${DEF.title_ar}»`);
  const set = (k, x) => setV((cur) => ({ ...cur, [k]: x }));
  const setRow = (k, c) => setV((cur) => ({ ...cur, rows: compactAlerts({ ...cur.rows, [k]: c }) }));
  const added = alerts.counts ? addedMail(alerts.counts, saved.rows, v.rows) : null;
  const save = async (e) => {
    e.preventDefault();
    if (!dirty || busy || !canEdit) return;
    const c = cleanGroup('participant_alerts', v);
    if (!c.ok) { setErrors(c.errors || {}); return; }
    setBusy(true);
    const r = await L('admin.settings-save', { group: 'participant_alerts', values: c.value });
    setBusy(false);
    if (!r.success) { setErrors(r.errors || { _: r.message }); toast(r.message, 'error'); return; }
    setErrors({}); setV(c.value);
    toast('حُفظت تنبيهات المشارك');
    onSaved({ participant_alerts: { ...alerts, values: c.value } });
  };
  const err = (k) => (errors[k] ? <p className="la-err" role="alert" id={`nt-e-${k}`}>{errors[k]}</p> : null);
  const effect = added == null ? `تعذّر عدّ ما كُتب بلا بريد${dirty ? '، فلا يُقدَّر أثر التعديل الآن' : ''}`
    : !dirty ? '' : added > 0 ? <>يضيف نحو <b>{countAr(added, 'رسالة واحدة', 'رسالتين', 'رسائل', 'رسالة')}</b> بحسب {daysAr(days)}، وما زاد على حصة اليوم ينتظر دوره</> : 'لا يضيف بريدًا على المحفوظ';
  const act = { type: 'submit', children: 'احفظ التنبيهات' };
  const side = <>
    <h2>حدود التذكير</h2>
    <Switch label="التذكير الآلي الأسبوعي" hint="لمن غاب أسبوعًا" name={F.auto_enabled.label_ar} checked={!!v.auto_enabled} disabled={!canEdit} aria-describedby="nt-h-auto_enabled" onChange={(e) => set('auto_enabled', e.target.checked)}>{err('auto_enabled')}</Switch>
    {LIMITS.map(([k, label, unit]) => (
      <div key={k} className="nt-lim">
        <label><span className="nt-t">{label}<small>{unit}</small></span>
          <input dir="ltr" inputMode="numeric" className="nt-num" aria-label={F[k].label_ar} value={v[k] ?? ''} disabled={!canEdit} aria-invalid={errors[k] ? 'true' : undefined} aria-describedby={errors[k] ? `nt-e-${k}` : `nt-h-${k}`} onChange={(e) => set(k, e.target.value)} />
        </label>{err(k)}
      </div>
    ))}
    <div className="stg-sec">
      <details className="nt-how"><summary>كيف تعمل الحدود؟</summary>
        <dl>{['auto_enabled', ...NUMS].map((k) => <div key={k}><dt>{F[k].label_ar}</dt><dd id={`nt-h-${k}`}>{F[k].hint_ar}</dd></div>)}</dl>
      </details>
      <details className="nt-how"><summary>ما يصل بالبريد دائمًا</summary>
        <p data-service>{SERVICE_MAIL.join('، ')}. ولا تُضبط هنا، وللمشارك أن يكتم بريد غير الضروري منها من مركز رسائله.</p>
      </details>
      <Updated u={alerts.updated} at={dateTime} />
    </div>
  </>;
  return (
    <form ref={form} onSubmit={save} aria-labelledby="nt-h" data-section="participant-alerts" data-rules noValidate>
      <RulesHead tab={tab} onTab={onTab} dirty={dirty} canEdit={canEdit} busy={busy} undo={() => { setV(saved); setErrors({}); }}
        why={!alerts.can_edit ? <span data-super-only>الحفظ للمدير الأعلى والمالك. ترى هنا ما يجري الآن.</span> : null}
        say={dirty ? pendingAr(edits) : alertsSay(split)} sub={dirty ? (split.email === split.was ? null : `${alertsSay(split)} بعد الحفظ`) : alertsSub(split)}
        more={<p className="stg-sub" role="status" aria-live="polite" data-added>{effect}</p>}
        save={act} fig={<Ticks s={split} />} />
      <Panel tab={tab} busy={busy}>
        <StagePage className="nt-pg" side={side} sideLabel="حدود التذكير">
          <NotReady ready={ready} whole={whole} />
          {err('_')}{err('rows')}
          {Object.entries(ALERT_GROUP_AR).map(([g, label]) => (
            <section key={g} className="nt-ag" aria-labelledby={`nt-ag-${g}`}>
              <h2 id={`nt-ag-${g}`}>{label}</h2>
              <ul>{ALERTS.filter((a) => a.group === g).map((a) => <AlertRow key={a.key} a={a} rows={v.rows} count={alerts.counts?.[a.key] || 0} canEdit={canEdit} onSet={setRow} />)}</ul>
            </section>
          ))}
          <details className="nt-how nt-when"><summary>متى يصل كل تنبيه؟</summary>
            <dl>{ALERTS.map((a) => <div key={a.key}><dt>{a.label}</dt><dd>{a.when}</dd></div>)}</dl>
            {alerts.counts && <p>العدد بجوار الاسم ما كُتب للمشاركين بلا بريد في {daysAr(days)}.</p>}
          </details>
          {dirty && <SaveDock say={pendingAr(edits)} save={act} busy={busy} />}
        </StagePage>
      </Panel>
    </form>
  );
}
