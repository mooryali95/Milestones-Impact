// ════════════════════════════════════════════════════════════════
// التذكير الموحد في اللوحة (المرحلة P3، اعتمدها المالك 2026-11-16)
// ════════════════════════════════════════════════════════════════
// · NudgeSheet: «ذكّر المحددين» من القائمة: معاينة مجمّعة بالمرحلة بنص المحرك نفسه، ومن يُتخطى ولماذا، ثم الإرسال.
// · NudgeLog: في ملف المشارك (تبويب «السجل»): التذكير الذي يناسبه الآن، وكل تذكير سبق بمرسله ومرحلته وأثره.
// القواعد كلها على الخادم (nudges.ts والمحرك nudge.js): الحد المشترك بين كل المرسلين، والنص، والأثر.
import React, { useCallback, useEffect, useState } from 'react';
import { date, dateTime, L } from '../leaders.js';
import { ActionError, Spinner, useUI } from '../ui.jsx';
import { Dlg } from '../Daily.jsx';
import { Names } from '../BulkPeople.jsx';
import { lastLine, NUDGE_OUTCOME_AR, NUDGE_REPORT_WINDOWS, NUDGE_SKIP_AR } from '../../../supabase/functions/leaders-api/nudge.js';
import { countAr, lastDaysAr, participantsAr } from '../../../supabase/functions/leaders-api/labels.js';

const remindersAr = (n) => countAr(n, 'تذكير واحد', 'تذكيران', 'تذكيرات', 'تذكيرًا');
const sendAr = (n) => `أرسل ${countAr(n, 'تذكيرًا واحدًا', 'تذكيرين', 'تذكيرات', 'تذكيرًا')}`;
const toPeopleAr = (n) => (n === 1 ? 'لمشارك واحد' : n === 2 ? 'لمشاركَين' : `لـ${participantsAr(n)}`);
// المعدود وحده حين يكون الرقم كبيرًا فوقه
const reminderWord = (n) => (n === 2 ? 'تذكيران' : n >= 3 && n <= 10 ? 'تذكيرات' : n > 10 ? 'تذكيرًا' : 'تذكير');
const OUTCOME_TONE = { progressed: 'ok', waiting: '', none: 'warn' };
const daysAr = (n) => (n == null ? '' : n === 0 ? 'اليوم' : n === 1 ? 'منذ يوم' : n === 2 ? 'منذ يومين' : n <= 10 ? `منذ ${n} أيام` : `منذ ${n} يومًا`);
const skipCounts = (skipped) => Object.entries(skipped || {}).map(([k, n]) => `${n} ${NUDGE_SKIP_AR[k] || k}`).join('، ');

/** @param {{ ids: string[], onClose: (sent?: boolean) => void }} props */
export function NudgeSheet({ ids, onClose }) {
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  // الفشل ليس انتهاءً: تبقى المعاينة وزر الإرسال
  const [failed, setFailed] = useState('');
  useEffect(() => { L('admin.nudge-preview', { participant_ids: ids }).then(setPreview); }, [ids]);
  const run = async () => {
    setBusy(true); setFailed('');
    const r = await L('admin.nudge', { participant_ids: ids });
    setBusy(false);
    if (r?.success) setDone(r); else setFailed(r?.message || 'تعذّر الإرسال');
  };
  // واحد وحده: يُسمّى بعد أن تصل المعاينة باسمه
  const one = ids.length === 1 && preview?.success ? [...preview.groups.flatMap((g) => g.people), ...preview.skipped][0]?.name : '';
  const name = one ? `تذكير ${one}` : ids.length === 1 ? 'تذكير' : 'تذكير المحددين';
  const skipped = preview?.success ? preview.skipped : [];
  const title = done ? <span role="status">{`أُرسل ${done.sent}`}{Object.keys(done.skipped || {}).length > 0 && <small>{`تُخطّي: ${skipCounts(done.skipped)}`}</small>}</span>
    : !preview?.success || ids.length === 1 ? name
      : preview.count ? `يصل التذكير إلى ${preview.count}${skipped.length ? `، ويُتخطى ${skipped.length}` : ''}` : 'لا أحد يصله التذكير الآن';
  const close = () => onClose(!!done);
  return (
    <Dlg title={title} sub={done ? null : 'بريد بمرحلة كل مشارك وخطوته التالية، ومن ذُكِّر قريبًا يُتخطى.'} busy={busy} onClose={close} className="nudge-sheet" aria-label={name} aria-labelledby={undefined}
      foot={<>
        <ActionError lead="لم يُرسل" message={failed} />
        {!done && preview?.success && preview.count > 0 && <button type="button" className="dy-gold" onClick={run} disabled={busy}>{busy ? 'يُرسل…' : failed ? 'أعد الإرسال' : sendAr(preview.count)}</button>}
        <button type="button" className={done || (preview?.success && !preview.count) ? 'dy-gold' : 'dy-txt'} onClick={close} disabled={busy}>{done ? 'إغلاق' : 'إلغاء'}</button>
      </>}>
      {!preview ? <Spinner /> : !preview.success ? <p className="dy-note act-err" role="alert">{preview.message}</p> : !done && (
        <>
          {preview.groups.map((g) => (
            <section key={g.key} className="nd-group" aria-label={`مرحلة ${g.stage}`}>
              <h3>{g.stage}{g.step && `، ${g.step}`}</h3>
              <blockquote className="nd-sample" aria-label="نص التذكير لأولهم">{g.sample}</blockquote>
              <Names rows={g.people} line={(x) => [x.step, x.days != null && `متوقف ${daysAr(x.days)}`, x.last && lastLine(x.last)].filter(Boolean).join('، ')} />
            </section>
          ))}
          {skipped.length > 0 && <><h3>لا يُذكَّر</h3><Names rows={skipped} warn line={(x) => (x.why === 'recent' && x.last ? lastLine(x.last) : x.reason)} /></>}
        </>
      )}
    </Dlg>
  );
}

/** سجل التذكير في ملف المشارك، والتذكير الذي يناسبه الآن بزر واحد */
export function NudgeLog({ participantId, canWrite }) {
  const { toast, confirm } = useUI();
  const [r, setR] = useState(null);
  const load = useCallback(() => L('admin.nudge-ledger', { participant_id: participantId }).then(setR), [participantId]);
  useEffect(() => { load(); }, [load]);
  const send = async () => {
    const warn = r.last ? `\n${lastLine(r.last)}.` : '';
    if (!(await confirm(`يصله بريد بخطوته التالية في «${r.now.stage}» وزر يعيده إلى المنصة، ويُكتب في مركز رسائله.${warn}`, { ok: 'أرسل التذكير' }))) return;
    const d = await L('admin.nudge', { participant_ids: [participantId] });
    toast(!d.success ? d.message : d.sent ? 'أُرسل التذكير وكُتب في سجله' : `لم يُرسل: ${skipCounts(d.skipped)}`, !(d.success && d.sent) && 'error');
    load();
  };
  return (
    <section className="la-card nd-log" aria-labelledby="pf-nd-h">
      <div className="la-row between">
        <h3 id="pf-nd-h">التذكيرات {r?.success && <small className="la-muted">· {r.total}{r.total ? ` · تقدّم بعد ${r.progressed}` : ''}</small>}</h3>
        {r?.success && r.now?.ok && canWrite && (
          <button type="button" className="btn-sm ghost" onClick={send} disabled={!r.now.allowed} aria-describedby={r.now.allowed ? undefined : 'pf-nd-why'}>ذكّره الآن</button>
        )}
      </div>
      {!r ? <Spinner /> : !r.success ? <p className="la-err">{r.message}</p> : <>
        {r.now?.ok ? (
          <div className="nd-now">
            <small className="la-muted">ما سيصله الآن · {r.now.stage}{r.now.days != null ? ` · متوقف ${daysAr(r.now.days)}` : ''}</small>
            <blockquote className="nd-sample">{r.now.text}</blockquote>
            {r.last && <small className="la-muted">{lastLine(r.last)}</small>}
            {!r.now.allowed && <small id="pf-nd-why" className="nd-recent" role="note" data-testid="nd-why">الزر متوقف: بين كل تذكيرين من الإدارة {r.gap_days} أيام{r.now.allowed_at ? `، ويُتاح ${dateTime(r.now.allowed_at)}` : ''}.</small>}
          </div>
        ) : <p className="la-muted">لا تذكير يناسبه الآن: {NUDGE_SKIP_AR[r.now?.why] || 'لا خطوة مطلوبة منه'}.</p>}
        {!r.ledger && <p className="la-muted">سجل التذكير يبدأ بعد تطبيق ترحيله.</p>}
        {r.rows.length > 0 && (
          <ol className="nd-list">{r.rows.map((n) => (
            <li key={n.id}>
              <span className="pf-when">{date(n.created_at)}</span>
              <span><b>{n.by}</b> · {n.stage_title}{n.step ? `: ${n.step}` : ''}
                <span className={`la-chip ${OUTCOME_TONE[n.outcome]}`}>{NUDGE_OUTCOME_AR[n.outcome]}</span>
                {n.seen_at && <small className="la-muted"> · رآه في الموقع</small>}</span>
            </li>
          ))}</ol>
        )}
      </>}
    </section>
  );
}

// ── تقرير فاعلية التذكير (P5): هل يحرّك التذكير المشاركين؟ من أي مرسل وفي أي مرحلة، ومن لم يعد يكفيه التذكير ──
// الحساب كله على الخادم (effectReport في nudge.js) من السجل الواحد وحال كل مشارك الآن.
const pctText = (v) => (v == null ? '·' : `${v}%`);
function Rate({ t }) {
  return (
    <>
      <td data-label="أُرسل">{t.sent}</td>
      <td data-label="رآه في الموقع">{pctText(t.seen_pct)}</td>
      <td data-label="تقدّم بعده"><b>{pctText(t.progressed_pct)}</b>{t.waiting > 0 && <small>{t.waiting} ينتظر</small>}</td>
    </>
  );
}
/** @param {{ onClose: () => void, onOpen: (id: string) => void }} props */
export function NudgeReport({ onClose, onOpen }) {
  const [days, setDays] = useState(30);
  const [r, setR] = useState(null);
  useEffect(() => { setR(null); L('admin.nudge-report', { days }).then(setR); }, [days]);
  return (
    <Dlg title="فاعلية التذكير" wide onClose={onClose} className="nudge-report" foot={<button type="button" className="dy-gold" onClick={onClose}>إغلاق</button>}>
      <div className="dy-tabs" role="group" aria-label="المدة">
        {NUDGE_REPORT_WINDOWS.map((d) => <button key={d} type="button" aria-pressed={days === d} onClick={() => setDays(d)}>{lastDaysAr(d)}</button>)}
      </div>
      {!r ? <Spinner /> : !r.success ? <p className="dy-note act-err" role="alert">{r.message}</p> : !r.ledger ? <p className="dy-note">سجل التذكير يبدأ بعد تطبيق ترحيله.</p> : !r.total.sent ? <p className="dy-note">لا تذكير في هذه المدة.</p> : (
        <>
          <div className="nr-kpis">
            <span><b>{r.total.sent}</b>{reminderWord(r.total.sent)} {toPeopleAr(r.people)}</span>
            <span><b>{pctText(r.total.progressed_pct)}</b>تقدّم بعده</span>
            <span><b>{pctText(r.total.seen_pct)}</b>رآه في الموقع</span>
            <span><b>{r.stuck.length}</b>لم يعد يكفيه التذكير</span>
          </div>
          {r.capped && <p className="dy-note dy-warn">يشمل أحدث 300 مشارك فقط.</p>}
          <section aria-labelledby="nr-k-h">
            <h3 id="nr-k-h">يحتاجون تدخلًا شخصيًا</h3>
            {r.stuck.length ? <Names rows={r.stuck} onOpen={onOpen} line={(x) => `${x.stage}، ${remindersAr(x.nudges)}، ${x.misses} بلا أثر، آخرها ${date(x.last)}`} />
              : <p className="dy-s">لا أحد: كل من ذُكِّر تحرّك أو ما زال ينتظر.</p>}
          </section>
          <section aria-labelledby="nr-s-h">
            <h3 id="nr-s-h">بحسب المرسل</h3>
            <div className="table-wrap"><table className="nr-table"><thead><tr><th>المرسل</th><th>أُرسل</th><th>رآه في الموقع</th><th>تقدّم بعده</th></tr></thead>
              <tbody>{r.by_sender.map((t) => <tr key={t.key}><td data-label="المرسل">{t.label}</td><Rate t={t} /></tr>)}</tbody></table></div>
          </section>
          <section aria-labelledby="nr-st-h">
            <h3 id="nr-st-h">بحسب المرحلة</h3>
            <div className="table-wrap"><table className="nr-table"><thead><tr><th>المرحلة</th><th>أُرسل</th><th>رآه في الموقع</th><th>تقدّم بعده</th></tr></thead>
              <tbody>{r.by_stage.map((t) => <tr key={t.key}><td data-label="المرحلة">{t.key}</td><Rate t={t} /></tr>)}</tbody></table></div>
          </section>
          <details className="dy-fold"><summary>كيف تُحسب؟</summary>
            <p className="dy-s">«تقدّم بعده»: انتقل من موضعه أو أنجز فيه شيئًا قبل التذكير التالي أو حتى الآن. ما أُرسل منذ أقل من أسبوع ولم يتحرك بعده يُعدّ «ينتظر» ولا يدخل النسبة. والتدخل الشخصي لمن ذُكِّر مرتين فأكثر بلا أثر.{r.ms != null ? ` حُسب في ${(r.ms / 1000).toFixed(1)} ث.` : ''}</p>
          </details>
        </>
      )}
    </Dlg>
  );
}
