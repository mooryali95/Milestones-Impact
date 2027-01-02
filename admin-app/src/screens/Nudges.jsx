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
import { lastLine, mergePreviews, skippedByReason, NUDGE_OUTCOME_AR, NUDGE_REPORT_WINDOWS, NUDGE_SKIP_AR } from '../../../supabase/functions/leaders-api/nudge.js';
import { countAr, lastDaysAr, participantsAr } from '../../../supabase/functions/leaders-api/labels.js';
import { unitAr } from '../../../supabase/functions/leaders-api/count-ar.js';

const remindersAr = (n) => countAr(n, 'تذكير واحد', 'تذكيران', 'تذكيرات', 'تذكيرًا');
const sendAr = (n) => `أرسل ${countAr(n, 'تذكيرًا واحدًا', 'تذكيرين', 'تذكيرات', 'تذكيرًا')}`;
const toPeopleAr = (n) => (n === 1 ? 'لمشارك واحد' : n === 2 ? 'لمشاركَين' : `لـ${participantsAr(n)}`);
// المعدود وحده حين يكون الرقم كبيرًا فوقه
const reminderWord = (n) => (n === 2 ? 'تذكيران' : unitAr(n, 'تذكيرات', 'تذكيرًا'));
const OUTCOME_TONE = { progressed: 'ok', waiting: '', none: 'warn' };
const daysAr = (n) => (n == null ? '' : n === 0 ? 'اليوم' : n === 1 ? 'منذ يوم' : n === 2 ? 'منذ يومين' : `منذ ${n} ${unitAr(n, 'أيام', 'يومًا')}`);
const skipCounts = (skipped) => Object.entries(skipped || {}).map(([k, n]) => `${n} ${NUDGE_SKIP_AR[k] || k}`).join('، ');

const CHUNK = 50; // حد الخادم للطلب الواحد (NUDGE_MAX في nudges.ts): المختارون كلهم يُعاينون ويُرسل إليهم على دفعات
// الخادم يعامل الواحد وحده معاملة خاصة (يُذكَّر حساب الاختبار إن اختير وحده): فلا تبقى دفعة أخيرة بواحد
const chunks = (ids) => {
  const out = [];
  for (let i = 0; i < ids.length;) { const n = ids.length - i === CHUNK + 1 ? CHUNK - 1 : CHUNK; out.push(ids.slice(i, i + n)); i += n; }
  return out;
};
const ask = (action, participant_ids) => L(action, { participant_ids }).catch((e) => ({ success: false, message: e?.message || 'تعذّر الاتصال بالخادم' }));

/** المستثنَون: لكل سبب عدده، وأسماؤه تحته عند فتحه */
function Left({ skipped }) {
  return (
    <section className="nd-left" aria-label="لا يُذكَّر">
      <h3>لا يصلهم التذكير: {skipped.length}</h3>
      {skippedByReason(skipped).map((g) => (
        <details key={g.why} className="dy-fold"><summary><span>{g.reason}: <b>{g.people.length}</b></span><span className="nd-names">الأسماء</span></summary>
          <Names rows={g.people} line={(x) => (x.why === 'recent' && x.last ? lastLine(x.last) : '')} />
        </details>
      ))}
    </section>
  );
}

/** @param {{ ids: string[], onClose: (sent?: string[]|null) => void }} props يُغلق بمن وصلهم التذكير أو تُخطّوا، أو null إن لم يُرسل شيء */
export function NudgeSheet({ ids, onClose }) {
  const [preview, setPreview] = useState(null);
  const [read, setRead] = useState(0);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  // ما أُرسل قبل تعذّر دفعة: الإعادة تكمل الباقي ولا تعيد على أحد
  const [sent, setSent] = useState({ ids: [], n: 0, platform: 0, skipped: {} });
  const [failed, setFailed] = useState('');
  useEffect(() => {
    let live = true;
    (async () => {
      const parts = [];
      for (const part of chunks(ids)) {
        const r = await ask('admin.nudge-preview', part);
        if (!live) return;
        if (!r?.success) return setPreview({ success: false, message: r?.message || 'تعذّرت المعاينة' });
        parts.push(r); setRead(parts.length * CHUNK);
      }
      setPreview(parts.length === 1 ? parts[0] : mergePreviews(parts));
    })();
    return () => { live = false; };
  }, [ids]);
  const reach = preview?.success ? preview.groups.flatMap((g) => g.people.map((p) => p.id)) : [];
  const run = async () => {
    setBusy(true); setFailed('');
    let at = sent;
    for (const part of chunks(reach.filter((id) => !at.ids.includes(id)))) {
      const r = await ask('admin.nudge', part);
      if (!r?.success) { setBusy(false); return setFailed(r?.message || 'تعذّر الإرسال'); }
      const skipped = { ...at.skipped };
      for (const [k, n] of Object.entries(r.skipped || {})) skipped[k] = (skipped[k] || 0) + n;
      at = { ids: [...at.ids, ...part], n: at.n + (r.sent || 0), platform: at.platform + (r.platform || 0), skipped };
      setSent(at);
    }
    setBusy(false); setDone(at);
  };
  // واحد وحده: يُسمّى بعد أن تصل المعاينة باسمه
  const one = ids.length === 1 && preview?.success ? [...preview.groups.flatMap((g) => g.people), ...preview.skipped][0]?.name : '';
  const name = one ? `تذكير ${one}` : ids.length === 1 ? 'تذكير' : 'تذكير المحددين';
  const skipped = preview?.success ? preview.skipped : [];
  const only = preview?.success ? [...(preview.platform_only?.muted || []), ...(preview.platform_only?.bounced || [])] : [];
  const left = reach.length - sent.ids.length;
  const title = done ? <span role="status">{`أُرسل ${done.n}`}{done.platform > 0 && <small>{`منها ${done.platform} داخل المنصة فقط`}</small>}{Object.keys(done.skipped).length > 0 && <small>{`تُخطّي: ${skipCounts(done.skipped)}`}</small>}</span>
    : !preview?.success || ids.length === 1 ? name
      : preview.count ? `يصل التذكير إلى ${preview.count}${skipped.length ? `، ويُستثنى ${skipped.length}` : ''}` : 'لا أحد يصله التذكير الآن';
  const close = () => onClose(done || sent.ids.length ? [...sent.ids, ...skipped.map((x) => x.id)] : null);
  return (
    <Dlg title={title} sub={done ? null : 'بريد بمرحلة كل مشارك وخطوته التالية. لا يُذكَّر من ذُكِّر قريبًا، ولا من ينتظر غيره، ولا من أتم.'} busy={busy} onClose={close} className="nudge-sheet" aria-label={name} aria-labelledby={undefined}
      foot={<>
        <ActionError lead={sent.n ? `أُرسل ${sent.n} وتعذّر الباقي` : 'لم يُرسل'} message={failed} />
        {!done && preview?.success && preview.count > 0 && <button type="button" className="dy-gold" onClick={run} disabled={busy}>{busy ? (reach.length > CHUNK ? `أُرسل ${sent.ids.length} من ${reach.length}` : 'يُرسل…') : failed ? 'أعد الإرسال' : sendAr(left)}</button>}
        <button type="button" className={done || (preview?.success && !preview.count) ? 'dy-gold' : 'dy-txt'} onClick={close} disabled={busy}>{done ? 'إغلاق' : 'إلغاء'}</button>
      </>}>
      {!preview ? <><Spinner />{ids.length > CHUNK && <p className="dy-s" role="status">{`قُرئ ${Math.min(read, ids.length)} من ${ids.length}`}</p>}</> : !preview.success ? <p className="dy-note act-err" role="alert">{preview.message}</p> : !done && (
        <>
          {/* المستثنون قبل النصوص حين يكون المختارون كثيرين: العدد الذي يقرر به المدير أولًا */}
          {skipped.length > 0 && ids.length > 1 && <Left skipped={skipped} />}
          {ids.length === 1 && skipped.map((x) => <p key={x.id} className="dy-note dy-warn">{x.reason}{x.why === 'recent' && x.last ? `: ${lastLine(x.last)}` : ''}</p>)}
          {only.length > 0 && <details className="dy-fold"><summary>داخل المنصة فقط، بلا بريد: <b>{only.length}</b></summary>
            <Names rows={only} line={(x) => (preview.platform_only.muted.includes(x) ? 'أوقف بريد التذكيرات' : 'بريده مرتد')} /></details>}
          {preview.groups.map((g) => (
            <section key={g.key} className="nd-group" aria-label={`مرحلة ${g.stage}`}>
              <h3>{g.stage}{g.step && `، ${g.step}`}{ids.length > 1 && `: ${g.people.length}`}</h3>
              <blockquote className="nd-sample" aria-label="نص التذكير لأولهم">{g.sample}</blockquote>
              <Names rows={g.people} line={(x) => [x.step, x.days != null && `متوقف ${daysAr(x.days)}`, x.last && lastLine(x.last)].filter(Boolean).join('، ')} />
            </section>
          ))}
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
          <button type="button" className="btn-sm ghost" onClick={send} disabled={!r.now.allowed} aria-describedby={r.now.allowed ? undefined : 'pf-nd-why'}>أرسل التذكير الآن</button>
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
const pctText = (v) => (v == null ? '·' : `${v}٪`);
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
