// ════════════════════════════════════════════════════════════════
// لوحة القرار أعلى صفحة المبادرة (تدقيق نقاط القرار 2026-11-30)
// ════════════════════════════════════════════════════════════════
// تقرأ حالة واحدة يحسبها الخادم (admin.capstone ← decision_state): المرحلة بجملة، ومن ينتظر منه الفعل ومنذ متى،
// ومن قرر من سجل التدقيق، وما المتاح للإدارة الآن وما لا يُتاح ولماذا. القرارات نفسها في الخادم كما هي:
// البطاقة عبر admin.card-action وadmin.review-submission، والوثيقة عبر admin.capstone-review (Review)، والتذكير admin.remind-stuck.
// كل إجراء بسبب مكتوب ونافذة تأكيد (useUI().confirm)، ويُنسب في السجل إلى الإدارة، ويقرأ المشارك «فريق البرنامج».
import React, { useEffect, useState } from 'react';
import { L, date } from '../leaders.js';
import { useUI } from '../ui.jsx';
import { Acts } from '../DecisionBar.jsx';
import PastReturns from '../PastReturns.jsx';
import { useSessionDraft } from '../session-draft.js';
import { countAr } from '../../../supabase/functions/leaders-api/count-ar.js';
import { DECISION_NOTES_AR } from '../../../supabase/functions/leaders-api/capstone.js';
import { decidedByAr, PANEL_ADVISORY_AR, SUBMISSION_STATUS_ADMIN } from '../../../supabase/functions/leaders-api/labels.js';
import { CLOSE_REASON_AR, CONFIDENCE_AR, PANEL_STATE_AR } from '../../../supabase/functions/leaders-api/panel-admin.js';
import { NUDGE_SKIP_AR } from '../../../supabase/functions/leaders-api/nudge.js';

export const REASON_MIN = 10;

// ما لا يُتاح في هذه المرحلة ولماذا، من سطور الخادم الثابتة (DECISION_NOTES_AR)
export function decisionNotes(stage, sections = []) {
  const out = [];
  if (['draft', 'submitted', 'returned'].includes(stage)) out.push(DECISION_NOTES_AR.living);
  if (['draft', 'returned'].includes(stage) && sections.some((x) => !x.optional && (!x.sub_id || !x.status || x.status === 'draft'))) out.push(DECISION_NOTES_AR.unsent_chapter);
  if (stage === 'submitted') out.push(DECISION_NOTES_AR.no_withdraw);
  if (['accepted', 'approved'].includes(stage)) out.push(DECISION_NOTES_AR.final);
  out.push(DECISION_NOTES_AR.score);
  return out;
}

function CardDecision({ card, canWrite, onDone, hasNext = false }) {
  const { toast, confirm } = useUI();
  const [reason, setReason, { clear }] = useSessionDraft(`card.reason.${card.id}`, '');
  const [busy, setBusy] = useState('');
  const short = reason.trim().length < REASON_MIN;
  const act = async (kind, andNext = false) => {
    if (short || busy) return;
    const ask = {
      approve: ['تُعتمد بطاقة المبادرة باسم الإدارة، ويُبلَّغ المشارك أن فريق البرنامج اعتمدها، ولا تراجع عن الاعتماد. متابعة؟', 'اعتمد البطاقة'],
      return: ['تُعاد بطاقة المبادرة للمشارك ومعها سببك، ويقرؤه من فريق البرنامج. متابعة؟', 'أعد البطاقة'],
      reassign: ['تُسند البطاقة إلى فريق البرنامج بدل المستشار حتى يقرر فيها أحد منه. متابعة؟', 'أعد الإسناد'],
    }[kind];
    if (!(await confirm(ask[0], { ok: ask[1], lines: [`السبب: ${reason.trim()}`, 'يُسجَّل القرار في سجل التدقيق منسوبًا إلى الإدارة.'] }))) return;
    setBusy(kind);
    const r = kind === 'return'
      ? await L('admin.review-submission', { id: card.id, status: 'returned', feedback: reason.trim() })
      : await L('admin.card-action', { id: card.id, card_action: kind, reason: reason.trim() });
    setBusy('');
    if (!r.success) return toast(r.message, 'error');
    toast(kind === 'approve' ? 'اعتُمدت البطاقة' : kind === 'return' ? 'أُعيدت البطاقة للمشارك' : 'أُسندت البطاقة إلى فريق البرنامج');
    clear();
    onDone(andNext);
  };
  return (
    <div className="dec-card" data-testid="dec-card" data-card={card.status} tabIndex={-1}>
      <p><b>بطاقة المبادرة:</b> {SUBMISSION_STATUS_ADMIN[card.status] || card.status}
        {card.submitted_at && card.status === 'submitted' ? <span className="la-muted"> · سُلّمت {date(card.submitted_at)}</span> : null}
        {card.decided_by ? <span className="la-muted" data-testid="dec-card-by"> · {decidedByAr(card.decided_by, { returned: card.status === 'returned', obj: 'ها' })}{card.reviewed_at ? ` ${date(card.reviewed_at)}` : ''}</span> : null}</p>
      {card.decidable && canWrite && (
        <div className="dec-act" data-qbusy={busy ? '' : undefined}>
          <label>سبب القرار (عشرة أحرف على الأقل، ويصل المشارك عند الإعادة)
            <textarea className="la-input" rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
          </label>
          <div className="la-row">
            <button type="button" className="btn-sm primary" disabled={short || !!busy} onClick={() => act('approve')}>{busy === 'approve' ? 'لحظة…' : 'اعتمد البطاقة'}</button>
            <button type="button" className="btn-sm ghost" disabled={short || !!busy} onClick={() => act('return')}>{busy === 'return' ? 'لحظة…' : 'أعد البطاقة للمشارك'}</button>
            {/* القرار ثم التالية في طابور القائمة (المرحلة 2 من صفحة المبادرات) */}
            {hasNext && <button type="button" className="btn-sm" data-testid="card-approve-next" disabled={short || !!busy} onClick={() => act('approve', true)}>اعتمد وانتقل للتالي</button>}
            {hasNext && <button type="button" className="btn-sm ghost" data-testid="card-return-next" disabled={short || !!busy} onClick={() => act('return', true)}>أعد وانتقل للتالي</button>}
            {card.reassign_open && <button type="button" className="btn-sm ghost" disabled={short || !!busy} onClick={() => act('reassign')}>{busy === 'reassign' ? 'لحظة…' : 'أسندها لفريق البرنامج'}</button>}
          </div>
        </div>
      )}
    </div>
  );
}

// كتلة «لجنة التحكيم» (التصور 2026-12-06، المرحلة الثانية): لكل محكّم الإسناد والفتح والتسليم والدرجة والملاحظة، والنتيجة بعددها
// وتباينها وثقتها وسبب إغلاقها، وإجراءات الإدارة: إعادة للمجمع، وإسناد بديل، وأغلق الآن بسبب، وتجاوز بدرجة وسبب.
// لا لجنة على المبادرة (admin.panel-item ← panel: null): لا شيء يظهر. الأسماء للإدارة وحدها
const judgeAr = (j) => [`أُسند ${date(j.assigned_at)}`, j.opened_at ? `فُتح ${date(j.opened_at)}` : 'لم يُفتح',
  j.submitted_at ? `سلّم ${date(j.submitted_at)}` : j.status === 'released' ? 'أُعيد للمجمع' : j.late ? null : `يستحق ${date(j.due_date)}`].filter(Boolean).join('، ');

/** own: اللوحة هي القرار نفسه في الطابور، فزر الإغلاق في شريطه. وفي صفحة المبادرة قسم بعد قرار الوثيقة
 *  start: ما قُرئ قبل فتحها فلا يُقرأ مرتين. onReload(ما تم، الفعل): يعيد true إن قال هو ما تم */
export function PanelBlock({ id, canWrite, onReload, own = false, start = null }) {
  const { toast, confirm } = useUI();
  const [p, setP] = useState(start);
  const [reason, setReason, { clear }] = useSessionDraft(own ? `panel.${id}` : null, '');
  const [score, setScore] = useState('');
  const [pick, setPick] = useState('');
  const [busy, setBusy] = useState('');
  const load = async () => { const r = await L('admin.panel-item', { participant_id: id }); if (r.success) setP(r.panel || null); };
  useEffect(() => { if (!start) load(); }, [id]); // eslint-disable-line
  if (!p) return null;
  const short = reason.trim().length < REASON_MIN;
  const act = async (key, action, body, ask, ok, done) => {
    if (busy || !(await confirm(ask, { ok, lines: body.reason ? [`السبب: ${body.reason}`, 'يُسجَّل في سجل التدقيق منسوبًا إلى الإدارة.'] : undefined }))) return;
    setBusy(key);
    const r = await L(action, body);
    setBusy('');
    if (!r.success) return toast(r.message, 'error');
    clear(); setScore(''); setPick('');
    await load();
    if (onReload?.(done, key) !== true) toast(done);
  };
  const res = p.result, chosen = p.pool?.find((e) => e.id === pick);
  const facts = res ? [`من ${countAr(res.n, 'تقييم واحد', 'تقييمين', 'تقييمات', 'تقييمًا')}، والمحكّمون ${res.n_assigned}`, res.n > 1 && `التباين ${res.spread}`, `الثقة ${CONFIDENCE_AR[res.confidence] || res.confidence}`,
    CLOSE_REASON_AR[res.reason] || res.reason, !res.published && `مؤقتة حتى ${date(res.provisional_until)}`].filter(Boolean).join('، ') : '';
  const assign = () => act('assign', 'admin.panel-assign', { cohort_id: p.cohort_id, mode: 'manual', participant_id: id, expert_id: pick, dry_run: false, ...(chosen?.advisor ? { allow_advisor: true, reason: reason.trim() } : {}) }, 'يُسند التحكيم إلى المحكّم المختار. متابعة؟', 'أسنده', 'أُسند');
  const close = () => act('close', 'admin.panel-close', { participant_id: id, reason: reason.trim() }, 'تُغلق اللجنة الآن وتُجمَّع النتيجة مما سُلّم، ويعود المفتوح إلى المجمع. متابعة؟', 'أغلق اللجنة', 'أُغلقت النتيجة');
  const override = () => act('override', 'admin.panel-close', { participant_id: id, reason: reason.trim(), override: Number(score) }, 'تُسجَّل درجة الإدارة بديلًا عن نتيجة اللجنة، ولا تدخل المتوسط. متابعة؟', 'سجّل الدرجة', 'سُجّل التجاوز');
  const shut = canWrite && !p.unassigned && !res && <>
    <button type="button" className={own ? (short ? 'stg-do' : 'stg-go') : 'stg-act'} disabled={short || !!busy} aria-describedby={short ? `pnl-why-${id}` : undefined} onClick={close}>أغلق اللجنة</button>
    {short && <p id={`pnl-why-${id}`}>اكتب السبب لتغلقها</p>}
  </>;
  return (
    <section className={`cgd pnl${own ? '' : ' stg-sec'}`} aria-label="لجنة التحكيم" data-testid="dec-panel" data-state={p.state || ''} data-qbusy={busy ? '' : undefined}>
      <div className="stg-h"><h2>لجنة التحكيم</h2><p className="stg-m">{p.unassigned ? 'لم يُسند إلى محكّم بعد' : PANEL_STATE_AR[p.state] || ''}</p></div>
      {p.judges.length > 0 && <ul className="pnl-who">{p.judges.map((j) => (
        <li key={j.id} data-testid="dec-panel-judge">
          <div><b>{j.name}</b><small>{judgeAr(j)}{j.late && !j.submitted_at && j.status !== 'released' && <>، <em className="stg-late">متأخر</em></>}</small>{j.note && <p>{j.note}</p>}</div>
          {j.submitted_at ? <span className="pnl-n">{j.score ?? <small>بلا درجة</small>}</span>
            : canWrite && j.status === 'assigned' && <button type="button" className="stg-act" disabled={!!busy}
              onClick={() => act(`rel:${j.id}`, 'admin.panel-release', { id: j.id }, `يعود إسناد ${j.name} إلى المجمع. متابعة؟`, 'أعده للمجمع', 'أُعيد الإسناد للمجمع')}>أعده للمجمع</button>}
        </li>
      ))}</ul>}
      {res ? <p className="cgd-line" data-testid="dec-panel-result"><b className="pnl-n">{res.score ?? 'لا درجة'}</b> <span data-testid="dec-panel-advisory">{PANEL_ADVISORY_AR.tag}</span><span className="stg-m">، {facts}</span></p>
        : p.preview?.n ? <p className="cgd-line">الدرجة حتى الآن <b>{p.preview.score}</b><span className="stg-m">، من {countAr(p.preview.n, 'تقييم واحد', 'تقييمين', 'تقييمات', 'تقييمًا')}</span></p> : null}
      {p.override && <p className="cgd-line" data-testid="dec-panel-override">درجة الإدارة بديلًا عنها <b>{p.override.score}</b> {PANEL_ADVISORY_AR.tag}<span className="stg-m">، {p.override.reason}</span></p>}
      {(res || p.override) && <p className="stg-m" data-testid="dec-panel-advisory-note">{PANEL_ADVISORY_AR.admin}</p>}
      {canWrite && <>
        {p.enabled && p.pool?.length > 0 && !res && (
          <div className="cgd-assign pnl-act">
            <label>{p.unassigned ? 'أسند إلى محكّم' : 'أسند إلى محكّم آخر'}<select className="la-input" aria-label="أسند إلى محكّم" value={pick} onChange={(e) => setPick(e.target.value)}>
              <option value="">اختر المحكّم</option>
              {p.pool.map((e) => <option key={e.id} value={e.id}>{e.full_name}{e.advisor ? ' (المرشد: يلزم سبب)' : ''}</option>)}
            </select></label>
            <button type="button" className="stg-act" disabled={!pick || !!busy} onClick={assign}>أسنده</button>
          </div>
        )}
        {(!p.unassigned || chosen?.advisor) && (
          <label className="pnl-why">{p.unassigned ? 'سبب إسناد المرشد' : 'سبب الإغلاق أو الدرجة'}<small> عشرة أحرف على الأقل، ويبقى في السجل</small>
            <textarea className="la-input" rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
          </label>)}
        {!p.unassigned && (
          <div className="cgd-assign pnl-act">
            <label>درجة الإدارة بديلًا عن اللجنة<input className="la-input" type="number" min={0} max={100} inputMode="numeric" aria-label="درجة التجاوز" value={score} onChange={(e) => setScore(e.target.value)} /></label>
            <button type="button" className="stg-act" disabled={short || score === '' || !!busy} onClick={override}>سجّل الدرجة</button>
            {!own && shut}
          </div>)}
        {own && shut && <Acts>{shut}</Acts>}
      </>}
    </section>
  );
}

// hasNext وonDecided (اختياريان): صفحة فُتحت من قائمة لها تالٍ، فيُتاح «اعتمد/أعد وانتقل للتالي»، ويُبلَّغ الطابور بكل قرار
export default function DecisionPanel({ d, id, canWrite, onReload, children, hasNext = false, onDecided = null }) {
  const { toast, confirm } = useUI();
  const [busy, setBusy] = useState(false);
  const s = d.decision_state;
  if (!s) return null;
  const remind = async () => {
    if (busy) return;
    if (!(await confirm('يصل المشارك تذكير من فريق البرنامج بما ينتظره في وثيقته. متابعة؟', { ok: 'أرسل التذكير' }))) return;
    setBusy(true);
    const r = await L('admin.remind-stuck', { participant_ids: [id] });
    setBusy(false);
    if (!r.success) toast(r.message, 'error');
    else if (r.sent > 0) toast('أُرسل التذكير');
    else {
      const why = Object.keys(r.skipped || {})[0];
      toast(why === 'recent' ? `لم يُرسل: ذُكّر خلال آخر ${r.gap_days} أيام` : `لم يُرسل: ${NUDGE_SKIP_AR[why] || 'لا شيء ينتظره الآن'}`);
    }
  };
  const notes = decisionNotes(s.stage, d.sections || []);
  // عند من هي ومنذ متى في رأس الصفحة وحده (capTurn). المقدَّمة تبدأ بالتقييم نفسه، وغيرها بجملة حالها
  return (
    <section className="cpd-dec" aria-label="لوحة القرار" data-testid="decision-panel" data-stage={s.stage} tabIndex={-1}>
      {s.stage !== 'submitted' && <>
        <p className="psn-lead" data-testid="dec-line">{s.line}</p>
        {s.decided_by && !d.approval && <p className="stg-m" data-testid="dec-by">{decidedByAr(s.decided_by, { returned: s.stage === 'returned', obj: 'ها' })}{s.decided_at ? ` ${date(s.decided_at)}` : ''}</p>}
        {s.stage === 'returned' && d.capstone?.review_note && <p data-testid="dec-return-note">سبب الإعادة: {d.capstone.review_note}</p>}
      </>}
      {s.stage === 'draft' && s.card && <CardDecision card={s.card} canWrite={canWrite} hasNext={hasNext && !!onDecided} onDone={(andNext) => { if (!andNext) onReload(); onDecided?.(andNext); }} />}
      {s.stage === 'submitted' && <PastReturns list={d.past_returns} />}
      {children}
      {/* قرار على الدرجة ينتظر الإدارة: لا شيء عند المشارك ليُذكَّر به */}
      {canWrite && !d.grade_wait && ['draft', 'returned', 'accepted'].includes(s.stage) && (
        <button type="button" className="stg-act" disabled={busy} onClick={remind}>{busy ? 'لحظة…' : 'ذكّر المشارك'}</button>
      )}
      {['submitted', 'accepted', 'approved'].includes(s.stage) && <PanelBlock id={id} canWrite={canWrite} onReload={onReload} />}
      <details className="cpd-notes" data-testid="dec-notes"><summary>ما لا يتاح في هذه المرحلة ولماذا</summary><ul>{notes.map((x) => <li key={x}>{x}</li>)}</ul></details>
    </section>
  );
}
