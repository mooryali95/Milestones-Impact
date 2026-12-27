// ════════════════════════════════════════════════════════════════
// «قواعد التنبيهات»، تبويب «الخبراء»: افتراضيات البريد المجمّع (تصور طابور القرار، اعتمده المالك 2026-12-04، المرحلة ب)
// ════════════════════════════════════════════════════════════════
// الحقول وتحققها من تعريف المجموعة نفسه الذي يتحقق به الخادم (SETTINGS.decision_queue وcleanGroup في settings.js)، فلا
// قائمة حقول ثانية هنا. القراءة مع القواعد كلها (admin.notify-routing: decision_queue)، والحفظ عبر admin.settings-save للمالك
// وحده. مطفأ للجميع افتراضيًا، ويُفعَّل لخبراء التجربة بأعيانهم أولًا، ولكل خبير تفضيله فوق هذه الافتراضيات من لوحته.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { dateTime, L } from '../leaders.js';
import { useUI } from '../ui.jsx';
import { useLeaveGuard } from '../leave-guard.js';
import { StagePage } from '../Stage.jsx';
import { RulesHead } from './MailStage.jsx';
import { Chev, Columns, Hour, NotReady, Panel, QuietDay, Switch, SaveDock, Updated, useFirstError } from './NotifyParts.jsx';
import { heldAr, pendingAr, queueSay, quietDay, stable } from '../notify-rules.js';
import { cleanGroup, SETTINGS } from '../../../supabase/functions/leaders-api/settings.js';
import { DQ_MODE_AR } from '../../../supabase/functions/leaders-api/decision-queue.js';

const DEF = SETTINGS.decision_queue;
const F = DEF.fields;
const MODE_HINT = { grouped: 'رسالة واحدة بعدد ما ينتظر', instant: 'رسالة عند كل عنصر', daily: 'رسالة واحدة كل يوم' };
const range = (k) => `من ${F[k].min} إلى ${F[k].max}`;
// الاسم الظاهر جزء من اسم الحقل الكامل، فيقرأ القارئ الاسم كاملًا ويرى غيره المختصر
const NUMS = [['window_hours', 'أقصر فاصل بين رسالتين', `بالساعات، ${range('window_hours')}`], ['card_window_hours', 'فاصل بطاقة المبادرة', `بالساعات، ${range('card_window_hours')}. ${F.card_window_hours.hint_ar}`],
  ['daily_cap', 'أقصى عدد رسائل في اليوم', `لكل خبير، ${range('daily_cap')}`]];
// الحقل يعيد «5» والخادم 5، وهما قيمة واحدة
const text = (k, x) => (k === 'experts' ? JSON.stringify([...x].sort()) : String(x ?? '').trim());
// ساعات الهدوء تعديل واحد بطرفيها
const editsOf = (a, b) => Object.keys(F).filter((k) => k !== 'quiet_to' && (text(k, a[k]) !== text(k, b[k]) || (k === 'quiet_from' && text('quiet_to', a.quiet_to) !== text('quiet_to', b.quiet_to)))).length;

/** @param {{ dq: any, owner: boolean, ready: boolean, onSaved: (patch: any) => void, tab?: string, onTab?: (k: string) => void }} props */
export default function DecisionQueueDefaults({ dq, owner, ready, onSaved, tab = 'routing-experts', onTab }) {
  const { toast, confirm } = useUI();
  const saved = useMemo(() => ({ ...dq.values, experts: dq.values?.experts || [] }), [dq.values]);
  const [v, setV] = useState(saved);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [pick, setPick] = useState('');
  const form = useFirstError(errors);
  // بالمحتوى لا بالكائن: قراءة جديدة بالقيم نفسها لا تمحو ما عُدّل هنا
  useEffect(() => { setV(saved); setErrors({}); }, [stable(saved)]); // eslint-disable-line
  // قيمة لم تصل تُحفظ بافتراضها فتمحو المحفوظ، فلا حفظ إلا بعد وصول الكل
  const whole = Object.keys(F).every((k) => k in (dq.values || {}));
  const canEdit = owner && ready && whole;
  const edits = editsOf(saved, v);
  const dirty = edits > 0;
  useLeaveGuard(dirty, confirm, `في «${DEF.title_ar}»`);
  const set = (k, x) => setV((cur) => ({ ...cur, [k]: x }));
  // الزر المضغوط يغيب أو يتعطل بفعله، فيبقى التركيز على قائمة التجربة
  const trial = useRef(null);
  const setTrial = (ids) => { set('experts', ids); trial.current?.focus({ preventScroll: true }); };
  const names = new Map((dq.experts || []).map((e) => [e.id, e.full_name]));
  const nameOf = (id) => names.get(id) || (dq.experts_error ? 'خبير لم يُقرأ اسمه الآن' : 'خبير غير معتمد الآن');
  const save = async (e) => {
    e.preventDefault();
    if (!dirty || busy || !canEdit) return;
    const c = cleanGroup('decision_queue', v);
    if (!c.ok) { setErrors(c.errors || {}); return; }
    setBusy(true);
    const r = await L('admin.settings-save', { group: 'decision_queue', values: c.value });
    setBusy(false);
    if (!r.success) { setErrors(r.errors || { _: r.message }); toast(r.message, 'error'); return; }
    setErrors({}); setV(c.value);
    toast('حُفظت افتراضيات ما ينتظر القرار');
    onSaved({ decision_queue: { ...dq, values: c.value } });
  };
  const err = (k) => (errors[k] ? <p className="la-err" role="alert" id={`nt-e-${k}`}>{errors[k]}</p> : null);
  // بلا حال مقروءة لا يُقال «مطفأ»
  const known = typeof v.enabled === 'boolean';
  const state = <span data-dq-state>{known ? queueSay(v) : 'لم تصل حال البريد المجمّع'}</span>;
  const left = (dq.experts || []).filter((x) => !v.experts.includes(x.id));
  const act = { type: 'submit', children: 'احفظ الافتراضيات' };
  const side = <>
    <h2>من يعمل له</h2>
    <Switch label="لكل الخبراء" name={F.enabled.label_ar} checked={!!v.enabled} disabled={!canEdit} aria-describedby="nt-h-enabled" onChange={(e) => set('enabled', e.target.checked)}
      hint={!known ? null : v.enabled ? 'يعمل للجميع، ومنهم خبراء التجربة' : v.experts.length ? 'مطفأ، فيعمل لخبراء التجربة وحدهم' : 'مطفأ، فيصل كل خبير بريد لكل عنصر'}>{err('enabled')}</Switch>
    <fieldset className="nt-trial" ref={trial} tabIndex={-1}>
      <legend>{F.experts.label_ar}</legend>
      <ul aria-label={F.experts.label_ar}>
        {v.experts.length === 0 && <li className="stg-m">لا أحد بعد</li>}
        {v.experts.map((id) => (
          <li key={id}>{nameOf(id)}{canEdit && <button type="button" className="stg-act quiet" aria-label={`أزل ${names.get(id) || 'الخبير'} من التجربة`} onClick={() => setTrial(v.experts.filter((x) => x !== id))}>أزل</button>}</li>
        ))}
      </ul>
      {canEdit && left.length > 0 && (
        <div className="nt-add">
          <span className="nt-sel">
            <select value={pick} onChange={(e) => setPick(e.target.value)} aria-label="اختر خبيرًا للتجربة">
              <option value="">اختر خبيرًا</option>
              {left.map((x) => <option key={x.id} value={x.id}>{x.full_name}</option>)}
            </select><Chev />
          </span>
          <button type="button" className="stg-act" disabled={!pick} onClick={() => { setTrial([...v.experts, pick]); setPick(''); }}>أضف</button>
        </div>
      )}
      {dq.experts_error && <p className="la-err" role="alert">{dq.experts_error}</p>}
      {err('experts')}
    </fieldset>
    <div className="stg-sec">
      <details className="nt-how"><summary>كيف يعمل؟</summary>
        <p>{DEF.note_ar}</p>
        <dl>{['enabled', 'experts', 'quiet_from', 'admin_route'].map((k) => <div key={k}><dt>{k === 'quiet_from' ? 'ساعات الهدوء' : F[k].label_ar}</dt><dd id={`nt-h-${k}`}>{F[k].hint_ar}</dd></div>)}</dl>
      </details>
      <p className="stg-m">{F.default_mode.hint_ar}</p>
      <Updated u={dq.updated} at={dateTime} />
    </div>
  </>;
  return (
    <form ref={form} onSubmit={save} aria-labelledby="nt-h" data-section="decision-queue" data-rules noValidate>
      <RulesHead tab={tab} onTab={onTab} dirty={dirty} canEdit={canEdit} busy={busy} undo={() => { setV(saved); setErrors({}); }}
        why={!owner ? <span data-owner-only>الحفظ للمالك وحده. ترى هنا ما يجري الآن.</span> : null}
        say={dirty ? pendingAr(edits) : state} sub={dirty ? <>بعد الحفظ: {state}</> : dq.held_now != null ? <span data-held>{heldAr(dq.held_now)}</span> : null}
        save={act} fig={<QuietDay day={quietDay(saved, v)} from={v.quiet_from} to={v.quiet_to} />} />
      <Panel tab={tab} busy={busy}>
        <StagePage className="nt-pg" side={side} sideLabel="من يعمل له البريد المجمّع">
          <NotReady ready={ready} whole={whole} />
          {err('_')}
          <Columns name="nt-mode" label={F.default_mode.label_ar} value={v.default_mode} disabled={!canEdit} options={F.default_mode.options.map((k) => [k, DQ_MODE_AR[k], MODE_HINT[k]])} onChange={(k) => set('default_mode', k)} />
          {err('default_mode')}
          <div className="nt-vals">
            {NUMS.map(([k, label, hint]) => (
              <div key={k}>
                <label><span className="nt-t">{label}<small>{hint}</small></span>
                  <input dir="ltr" inputMode="numeric" className="nt-num" aria-label={F[k].label_ar} value={v[k] ?? ''} disabled={!canEdit} aria-invalid={errors[k] ? 'true' : undefined} aria-describedby={errors[k] ? `nt-e-${k}` : undefined} onChange={(e) => set(k, e.target.value)} />
                </label>{err(k)}
              </div>
            ))}
            <div role="group" aria-label="ساعات الهدوء بتوقيت الرياض">
              <div className="nt-two"><span className="nt-t">ساعات الهدوء<small>بتوقيت الرياض، ولا يُرسل فيها شيء</small></span>
                <span>من <Hour label={F.quiet_from.label_ar} value={v.quiet_from} disabled={!canEdit} onChange={(h) => set('quiet_from', h)} /> إلى <Hour label={F.quiet_to.label_ar} value={v.quiet_to} disabled={!canEdit} onChange={(h) => set('quiet_to', h)} /></span>
              </div>{err('quiet_from')}{err('quiet_to')}
            </div>
            <Switch label="بريد الإدارة عن المبادرة" hint="يمر بقواعد التنبيهات بدل بريد مباشر لكل وثيقة وبطاقة" name={F.admin_route.label_ar} checked={!!v.admin_route} disabled={!canEdit} aria-describedby="nt-h-admin_route" onChange={(e) => set('admin_route', e.target.checked)}>{err('admin_route')}</Switch>
          </div>
          {dirty && <SaveDock say={pendingAr(edits)} save={act} busy={busy} />}
        </StagePage>
      </Panel>
    </form>
  );
}
