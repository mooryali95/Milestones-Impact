// ════════════════════════════════════════════════════════════════
// ملف المشارك للخبير (المرحلة 9): صفحة واحدة تُقرأ في دقيقة
// ════════════════════════════════════════════════════════════════
// من هو (المستوى والمسار)، أين هو (المرحلة والمعالم والتأخر)، ما حدث (الجلسات والطلبات والتسليمات)،
// التقييم المستمر واتجاهه، إجابات زملائه بانتظار تأكيده، والتقييم الختامي، وسطر «المطلوب منك الآن».
// المصدر الواحد: xp.participant يبني من ملف الإدارة نفسه ويقصّه. مستشار الدفعة يعتمد الختامي ويقيّم
// المعالم ويؤكّد إجابات الأقران؛ المسند إليه بطلب خدمة يقرأ فقط.
import { Evolution, TrackHistory } from './Journey.jsx';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { EFFORT_AR } from '../../../supabase/functions/leaders-api/answer-review.js';
import { OBS_KIND_AR, OBS_SOURCE_AR } from '../../../supabase/functions/leaders-api/observations.js';
import { xpCall } from '../api.js';
import { askConfirm } from '../ConfirmDialog.jsx';
import { rubricVerdict } from '../../../supabase/functions/leaders-api/continuous.js';
import { OVERRIDE_MIN } from '../../../supabase/functions/leaders-api/milestones.js';
import { lastLine, NUDGE_OUTCOME_AR, NUDGE_SKIP_AR } from '../../../supabase/functions/leaders-api/nudge.js';
import ExpertAnswers from './ExpertAnswers.jsx';
import PassChecklist, { checkMeta } from './PassChecklist.jsx';
import { ModelAnswers } from './ModelAnswers.jsx';
import PrevNote from './PrevNote.jsx';
import { Moved, PhoneRow } from './PhoneRow.jsx';
import { openFolds } from '../step.jsx';
import { PHONE_SHEET_Q, usePhone } from '../xp-sheet.js';
import { XP_DAY_AR, XP_FILE_AR as T } from '../xp-people-text.js';
import ContactActions from './ContactActions.jsx';
import { AnnexTimeline, CapstoneReviewForm, CoreUpdateReview, DocJourney, openInitiative } from './CapstoneReview.jsx';
import CardReopenReview from './CardReopenReview.jsx';
import SprintReview from './SprintReview.jsx';
import JourneyLedgerList from '../../../shared/ui/JourneyLedgerList.jsx';
import { PROOF_AR } from '../../../shared/ui/proof-reading.js';
import { JOURNEY_SCOPE_AR as JS_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { DisabledWhy, ErrorBox, Notice, Skel, useNotice } from '../ui.jsx';
import { XP_VIEW_AR, XP_WHY_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { currentStages, journeyBlocks, stageNow } from '../../../supabase/functions/leaders-api/journey-map.js';
import { sprintNo, sprintOf } from '../sprint-view.js';
import { DOC_STATE_AR, COACH_OPEN_AR, DIM_AR, LEVEL_AR, LEVEL_HIDDEN_AR, METRIC_TIP_AR, MILESTONE_RUBRIC, RUBRIC_LEVEL_AR, rubricLevelAr } from '../../../supabase/functions/leaders-api/labels.js';
import { planBasisAr, stageLineAr } from '../../../supabase/functions/leaders-api/stage-state.js';
import { FINAL_APPROVAL_AR, FINAL_DECISION_AR, FINAL_STATUS_AR, finalApproveConfirm, finalWaitingAr, MILESTONE_STATUS_AR, finalFlowAr, NOTES_REQUIRED, scoreRangeError, SUPERVISION_AR } from '../../../supabase/functions/leaders-api/logic.js';
import { RUBRIC_NA, RUBRIC_NA_AR, rubricScaleAr, rubricScoresAr } from '../../../supabase/functions/leaders-api/labels.js';
import { cardApprovedAr, cardStateLineAr, cohortAr, countAr, fmtPct, peerPendingAr, daysObjAr, lastDaysAr, timesObjAr, yearsExpAr } from '../../../supabase/functions/leaders-api/labels.js';
const FILE_MISSING_AR = 'تعذّر عرض ملف المشارك. أعد المحاولة.';

const MS_CHIP = { done: 'ok', late: 'bad', due_soon: 'gold', on_time: '', unscheduled: '', not_open: '', awaiting_reviewer: 'gold' };
const DEC_CHIP = { pass: 'ok', pass_notes: 'ok', extend: 'warn', fail: 'bad' };
const day = (d) => (d ? new Date(d.length === 10 ? `${d}T00:00:00Z` : d).toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'long', year: 'numeric', timeZone: d.length === 10 ? 'UTC' : 'Asia/Riyadh' }) : '');
const when = (d) => (d ? new Date(d).toLocaleString('ar-SA-u-ca-gregory-nu-latn', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Riyadh' }) : '');
const SESSION_AR = { booked: 'محجوزة', requested: 'اتصال فوري', attended: 'انعقدت', no_show: 'لم يحضر', cancelled: 'أُلغيت' };

// اعتماد المعلم وتقييمه بالمعيار الوصفي (المعيار نفسه في اللوحة). كل البنود إلزامية، وما دون «متقن» يحتاج تعديلًا
// (rubricVerdict، المصدر نفسه الذي يحكم به الخادم). المعلم المقفل أو بلا تسليم لا يُعتمد إلا بمبرر استثناء (approve_block)
function RubricForm({ m, onSave, onClose }) {
  const [v, setV] = useState(Object.fromEntries(Object.entries(m.scores || {}).map(([k, x]) => [k, String(x)])));
  const [note, setNote] = useState('');
  const [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false);
  const blocked = !m.done && m.approve_block;
  const verdict = rubricVerdict(v);
  const revoke = m.done && verdict.complete && verdict.needs_revision;
  const stop = !verdict.complete ? `قيّم كل البنود: ينقص ${verdict.missing_ar.join('، ')}`
    : revoke && why.trim().length < OVERRIDE_MIN ? 'اكتب سبب إلغاء الاعتماد (عشرة أحرف على الأقل)'
    : blocked && why.trim().length < OVERRIDE_MIN ? 'اكتب مبرر الاستثناء (عشرة أحرف على الأقل)' : '';
  const save = async () => {
    setBusy(true);
    await onSave({ scores: Object.fromEntries(Object.entries(v).filter(([, x]) => x)), note, ...(m.done ? {} : { done: true }), ...(blocked ? { override_reason: why.trim() } : {}), ...(revoke ? { reason: why.trim() } : {}) });
    setBusy(false);
  };
  return (
    <div className="stack xf-rubric" style={{ gap: 8 }}>
      {blocked && <p className="alert warn small" role="note">{m.approve_block}. الاعتماد الآن استثناء يُسجَّل في التدقيق بمبرره.</p>}
      {Object.entries(MILESTONE_RUBRIC).map(([k, r]) => (
        <label key={k} className="field"><span>{r.title} *</span>
          <select className="input" required aria-label={`مستوى ${r.title}`} value={v[k] || ''} onChange={(e) => setV({ ...v, [k]: e.target.value })}>
            <option value="">اختر المستوى</option>
            {r.levels.map((t, i) => <option key={i} value={String(i + 1)}>{i + 1}. {RUBRIC_LEVEL_AR[i + 1]}: {t}</option>)}
            <option value={RUBRIC_NA}>{RUBRIC_NA_AR} (لا يدخل المتوسط)</option>
          </select></label>
      ))}
      <p className="small muted">{rubricScaleAr()}. «{RUBRIC_NA_AR}» لا يدخل المتوسط.</p>
      {verdict.needs_revision && <p className="alert info small" role="note">المتوسط {verdict.avg} دون مستوى «متقن»: يُحفظ التقييم والمَعلم «يحتاج تعديلًا» فلا يُحتسب منجزًا.</p>}
      {(blocked || revoke) && <label className="field"><span>{revoke ? 'سبب إلغاء الاعتماد' : 'مبرر الاعتماد استثناءً'}</span><textarea className="input" rows={2} maxLength={1000} value={why} onChange={(e) => setWhy(e.target.value)} /></label>}
      <label className="field"><span>ملاحظة للسجل</span><textarea className="input" rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} /></label>
      {stop && <p className="small muted" role="status">{stop}</p>}
      <div className="row"><button className="btn sm" disabled={busy || !!stop} title={stop || undefined} onClick={save}>{revoke ? 'احفظ: يحتاج تعديلًا (يُلغى الاعتماد)' : m.done ? 'احفظ التقييم' : verdict.needs_revision ? 'احفظ: يحتاج تعديلًا' : 'اعتمد الإنجاز'}</button><button className="link small" onClick={onClose}>إلغاء</button></div>
    </div>
  );
}

// إلغاء اعتماد المعلم بمبرر يُسجَّل في التدقيق (C3b)
function RevokeForm({ onSave, onClose }) {
  const [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false);
  const short = why.trim().length < OVERRIDE_MIN;
  return (
    <div className="stack xf-rubric" style={{ gap: 8 }}>
      <label className="field"><span>سبب إلغاء الاعتماد (يُسجَّل في التدقيق)</span><textarea className="input" rows={2} maxLength={1000} value={why} onChange={(e) => setWhy(e.target.value)} /></label>
      <div className="row"><button className="btn sm" disabled={busy || short} title={short ? 'عشرة أحرف على الأقل' : undefined} onClick={async () => { setBusy(true); await onSave({ done: false, reason: why.trim(), note: why.trim() }); setBusy(false); }}>ألغِ الاعتماد</button><button className="link small" onClick={onClose}>تراجع</button></div>
    </div>
  );
}

// ملاحظة واحدة في الملف. ملاحظة الناظر نفسه (mine) يعدّلها ويحذفها، والخادم يعيد التحقق ويحفظ ما قبلها في التدقيق.
// المرئية للمشارك بُلِّغ بها ببريد، فالتعديل لا يرسل بريدًا ثانيًا ولا يغير الرؤية
const NOTES_SHOWN = 10;
export const NOTE_EDIT_AR = { edit: 'عدّل', remove: 'احذف', save: 'احفظ التعديل', cancel: 'إلغاء', edited: 'عُدّلت',
  confirm: 'تُحذف الملاحظة من ملفه، ويبقى نصها في سجل التدقيق. أتحذفها؟', visibleHint: 'يراها المشارك: التعديل يظهر له في بطاقته ولا يصله بريد جديد.' };
function NoteItem({ o, reload }) {
  const [edit, setEdit] = useState(null);
  const [busy, setBusy] = useState(false);
  const [note, say] = useNotice();
  const run = async (action, body, ok) => {
    setBusy(true);
    const r = await xpCall(action, { id: o.id, ...body });
    setBusy(false);
    if (!r.success) return say(r.message, true);
    setEdit(null); say(ok); reload();
  };
  return (
    <li>
      {edit ? (
        <form className="stack" style={{ gap: 6 }} onSubmit={(e) => { e.preventDefault(); run('xp.observation-edit', edit, 'حُفظ التعديل.'); }}>
          <select aria-label="النوع" value={edit.kind} onChange={(e) => setEdit({ ...edit, kind: e.target.value })}>
            {Object.entries(OBS_KIND_AR).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          <textarea aria-label="نص الملاحظة" rows={3} required minLength={3} maxLength={2000} value={edit.body} onChange={(e) => setEdit({ ...edit, body: e.target.value })} />
          {o.visible && <small className="muted">{NOTE_EDIT_AR.visibleHint}</small>}
          <div className="row"><button className="btn sm" disabled={busy || edit.body.trim().length < 3}>{busy ? 'لحظة…' : NOTE_EDIT_AR.save}</button><button type="button" className="link small" onClick={() => setEdit(null)}>{NOTE_EDIT_AR.cancel}</button></div>
        </form>
      ) : (
        <>
          <span className={`chip ${o.kind === 'warning' ? 'warn' : ''}`}>{OBS_KIND_AR[o.kind]}</span> {o.title && <b>{o.title}. </b>}<span className="xf-note-body">{o.body}</span>{' '}
          <span className="small muted">· {OBS_SOURCE_AR[o.source]}{o.visible ? '' : ' · داخلية'}{o.created_at ? ` · ${day(o.created_at)}` : ''}{o.edited_at ? ` · ${NOTE_EDIT_AR.edited}` : ''}</span>
          {o.mine && <span className="row xf-note-acts">
            <button type="button" className="link small" disabled={busy} onClick={() => setEdit({ kind: o.kind, title: o.title || '', body: o.body })}>{NOTE_EDIT_AR.edit}</button>
            <button type="button" className="link small" disabled={busy} onClick={async () => { if (await askConfirm(NOTE_EDIT_AR.confirm, { ok: 'احذف الملاحظة', danger: true })) run('xp.observation-remove', {}, 'حُذفت الملاحظة.'); }}>{NOTE_EDIT_AR.remove}</button>
          </span>}
        </>
      )}
      <Notice note={note} onClose={() => say(null)} />
    </li>
  );
}

// النماذج المسلّمة في الملف (M4): كل نموذج يُفتح في مكانه بإجاباته كاملة من القارئ نفسه في «للقراءة» (ModelAnswers)،
// وتُجلب إجاباته عند فتحه وحده (xp.model-read) فلا يثقل الملف. كل النماذج تظهر: لا قص صامت
export function FileModels({ pid, models }) {
  const [open, setOpen] = useState(null);
  const [got, setGot] = useState({});
  const toggle = async (m) => {
    if (open === m.id) return setOpen(null);
    setOpen(m.id);
    if (!got[m.id]?.success) setGot((g) => ({ ...g, [m.id]: { loading: true } }));
    if (!got[m.id]?.success) { const r = await xpCall('xp.model-read', { participant_id: pid, submission_id: m.id }); setGot((g) => ({ ...g, [m.id]: r })); }
  };
  if (!models?.length) return <p className="muted small">لا تسليمات.</p>;
  return (
    <ul className="plain stack xf-models">{models.map((m) => {
      const r = got[m.id], isOpen = open === m.id;
      return (
        <li key={m.id}>
          <button type="button" className="xf-model-head" data-waiting={m.status === 'submitted' ? (m.gate ? 'card' : 'submissions') : undefined} aria-expanded={isOpen} aria-controls={`xf-model-${m.id}`} onClick={() => toggle(m)}>
            <span className="grow">{m.title}</span><small className="muted">{m.status_ar}{m.rating ? ` (${rubricLevelAr(m.rating)})` : ''}{m.submitted_at ? ` · ${day(m.submitted_at)}` : ''}</small><span aria-hidden="true">{isOpen ? '▴' : '▾'}</span>
          </button>
          {isOpen && (
            <div id={`xf-model-${m.id}`} className="xf-model-body" aria-busy={r?.loading ? 'true' : undefined}>
              {!r || r.loading ? <Skel h={12} /> : !r.success ? <p className="small alert warn" role="alert">{r.message}</p> : (
                <>
                  {/* بطاقة أُعيد تسليمها: ملاحظة الإعادة السابقة بجانبها بعنوانها، لا «ملاحظة المراجع» كأنها قرار قائم */}
                  <PrevNote p={r.submission.prev} />
                  <ModelAnswers fields={r.submission.fields} answers={r.submission.answers} />
                  {r.submission.feedback_ar && !r.submission.prev && <p className="small"><b>ملاحظة المراجع:</b> {r.submission.feedback_ar}</p>}
                </>
              )}
            </div>
          )}
        </li>
      );
    })}</ul>
  );
}

// التواصل مع المشارك (M8): زر يفتح البريد مباشرة، والهاتف نصًا بلا رابط اتصال (حارس single-source)، بالمفتاح نفسه
// الذي يكشف الوسيلة (adv_contact/asg_contact)
// ذكّره وراسله واقترح جلسة (H13) تمر بالخادم فتُحد وتُسجل، ولا تكشف بريده لمن حُجب عنه
export function ContactCard({ p, actsAt = null }) {
  if (!p.email && !p.phone) return <PhoneRow id="contact" title={T.contact} value={T.hidden}><section className="card stack" aria-label="التواصل"><h3 className="xf-dup">التواصل</h3><p className="small muted">وسائل التواصل محجوبة بإعداد البرنامج.</p></section></PhoneRow>;
  // على الهاتف: أفعاله تحت الاسم (actsAt)، وبريده وجواله سطر في آخر الملف
  return (
    <PhoneRow id="contact" title={p.phone ? T.contact : T.mail} value={<bdi>{p.phone || p.email}</bdi>}><section className="card stack" aria-label="التواصل">
      <h3 className="xf-dup">التواصل</h3>
      <Moved to={actsAt}><ContactActions pid={p.id} /></Moved>
      <div className="row wrap">
        {p.email && <a className="btn ghost sm" href={`mailto:${p.email}`}>راسله بالبريد</a>}
      </div>
      <p className="small ltr muted">{[p.email, p.phone].filter(Boolean).join(' · ')}</p>
    </section></PhoneRow>
  );
}

// التقييم الختامي من البوابة: تعديل بتعليل، رفع للاعتماد، واعتماد أو إعادة (الخادم يطبّق قواعد اللجنة والتوقيعين)
function AdvisorNotes({ pid, flags, list, reload, canAdd = true }) {
  const [all, setAll] = useState(false);
  const [v, setV] = useState({ kind: 'note', body: '', visible: false });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    const r = await xpCall('xp.observation-add', { participant_id: pid, ...v });
    setBusy(false);
    setMsg(r.success ? (v.visible ? 'حُفظت وأُبلغ المشارك.' : 'حُفظت في ملفه.') : r.message);
    if (r.success) { setV({ kind: 'note', body: '', visible: false }); reload(); }
  };
  return (
    <PhoneRow id="notes" title="ملاحظات الملف" value={flags?.find((f) => f.tone === 'bad' || f.tone === 'warn')?.label || T.notes(list?.length || 0)}><section className="card stack" aria-label="ملاحظات الملف">
      <h3 className="xf-dup">ملاحظات الملف</h3>
      {flags?.length > 0 && <p className="chips">{flags.map((f, i) => <span key={i} className={`chip ${f.tone === 'bad' || f.tone === 'warn' ? 'warn' : ''}`} title={f.detail || undefined}>{f.label}</span>)}</p>}
      {canAdd && <form className="stack" onSubmit={save}>
        <div className="row">
          <select aria-label="النوع" value={v.kind} onChange={(e) => setV({ ...v, kind: e.target.value })}>
            {Object.entries(OBS_KIND_AR).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          <label className="small"><input type="checkbox" checked={v.visible} onChange={(e) => setV({ ...v, visible: e.target.checked })} /> يراها المشارك</label>
        </div>
        <textarea aria-label="نص الملاحظة" rows={3} required minLength={3} maxLength={2000} placeholder="الواقعة وتاريخها وما يُنتظر بعدها" value={v.body} onChange={(e) => setV({ ...v, body: e.target.value })} />
        <div className="row"><button className="btn ghost sm" disabled={busy}>{busy ? 'لحظة…' : 'أضف إلى ملفه'}</button>{msg && <span className="small muted" role="status">{msg}</span>}</div>
      </form>}
      {list?.length > 0 && (
        <>
          <ul className="plain stack xf-notes">{(all ? list : list.slice(0, NOTES_SHOWN)).map((o) => <NoteItem key={o.id} o={o} reload={reload} />)}</ul>
          {/* لا قص صامت: ما وراء الأوائل يُقال بعدده ويُفتح */}
          {list.length > NOTES_SHOWN && <button type="button" className="link small" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'اعرض الأحدث وحدها' : `اعرض كل الملاحظات (${list.length})`}</button>}
        </>
      )}
    </section></PhoneRow>
  );
}

const NO_SCORE = 'لم تُحتسب درجة بعد';

function FinalEval({ pid, f, advisor, reload }) {
  const [adj, setAdj] = useState(f?.record?.adjust || { components: {} });
  const [busy, setBusy] = useState(false);
  const [ret, setRet] = useState('');
  // رفض الخادم (تعليل ناقص، ملاحظات إلزامية) يُعرض خطأً تحت أزرار القسم، لا نجاحًا في رأس الصفحة
  const [note, say] = useNotice();
  useEffect(() => { setAdj(f?.record?.adjust || { components: {} }); }, [f?.record?.updated_at, f?.record?.status]);
  if (!f?.live) return null;
  const live = f.live, rec = f.record, status = rec?.status || 'draft';
  const line = [FINAL_STATUS_AR[status], !live.project_pending && live.score != null ? fmtPct(live.score) : null, live.partial ? METRIC_TIP_AR.partial : null].filter(Boolean).join('، ');
  if (!advisor) return <PhoneRow id="final" title="التقييم الختامي" value={line}><section className="card stack" aria-label="التقييم الختامي" data-need-at="final"><h3 className="xf-dup">التقييم الختامي</h3><p className="muted small">{FINAL_STATUS_AR[status]}{live.score != null ? ` · ${live.score}٪` : ''}{live.decision ? ` · ${FINAL_DECISION_AR[live.decision]}` : ''}{live.partial ? ` · ${METRIC_TIP_AR.partial}${live.partial_note ? ` (${live.partial_note})` : ''}` : ''}. الاعتماد للقائد أو نائبه المعتمد.</p></section></PhoneRow>;
  const locked = status === 'approved' || status === 'pending';
  const setComp = (k, field, val) => setAdj({ ...adj, components: { ...adj.components, [k]: { ...(adj.components?.[k] || {}), [field]: val } } });
  const clearComp = (k) => { const c = { ...adj.components }; delete c[k]; setAdj({ ...adj, components: c }); };
  const run = async (action, body, ok) => {
    setBusy(true);
    const r = await xpCall(action, { participant_id: pid, ...body });
    setBusy(false);
    // 2د: من قيّم في دفعة فصلها «تنبيه» يؤكد صراحة ثم يُعاد الصوت نفسه بتأكيده
    if (!r.success && r.code === 'self_approve_confirm' && !body.confirm_self) { if (await askConfirm(r.message, { ok: 'أؤكد الاعتماد' })) run(action, { ...body, confirm_self: true }, ok); return; }
    if (!r.success) { say(r.message, true); if (r.code === 'stale') reload(); return; }   // سبقه غيره بقرار: يرى القرار الحالي
    say(ok); reload();
  };
  const effective = adj.decision?.value || live.suggested;
  const blockers = live.blockers || [];
  const notesRequired = NOTES_REQUIRED.includes(effective);
  const rangeBad = live.components.some((c) => scoreRangeError(adj.components?.[c.key]?.value, c.label));
  return (
    <PhoneRow id="final" title="التقييم الختامي" value={line}><section className="card stack" aria-label="التقييم الختامي" data-need-at="final">
      <div className="row between">
        <h3 className="xf-dup">التقييم الختامي <small className="muted">· {f.program?.name}</small></h3>
        <span className="row"><span className={`chip ${status === 'approved' ? 'ok' : status === 'pending' ? 'warn' : status === 'returned' ? 'bad' : ''}`}>{FINAL_STATUS_AR[status]}</span>
          {live.partial && <span className="chip warn" title={live.partial_note || undefined} data-testid="final-partial">{METRIC_TIP_AR.partial}</span>}
          {live.project_pending ? <span className="chip warn" title={live.project_pending.reason}>معلّقة: وثيقة المبادرة {live.project_pending.state === 'review' ? 'بانتظار تقييمك' : `في مهلة إعادة الإرسال${live.project_pending.until_ar ? ` حتى ${live.project_pending.until_ar}` : ''}`}</span>
            : live.score != null ? <b className="kt-big">{fmtPct(live.score)}</b> : <span className="muted">{NO_SCORE}</span>}
          {live.decision && <span className={`chip ${DEC_CHIP[live.decision]}`}>{FINAL_DECISION_AR[live.decision]}</span>}
          {live.large_adjust && <span className="chip warn">تعديل كبير: توقيعان</span>}
          {live.near_cut && <span className="chip warn" title={`الدرجة على بعد ${live.near_cut.gap} من حد «${FINAL_DECISION_AR[live.near_cut.key]}» (${live.near_cut.cut}). الفرق داخل هامش الخطأ، فراجع الأدلة قبل القرار`}>قريب من الحد</span>}</span>
      </div>
      <p className="small muted">{live.auto_score != null ? `الدرجة الآلية ${fmtPct(live.auto_score)} من مكوّنات تغطي` : 'لا درجة آلية بعد. المكوّنات المكتملة تغطي'} {live.coverage}٪ من الأوزان{live.missing?.length ? ` (لم يكتمل: ${live.missing.join('، ')})` : ''}{live.score_adjusted && live.score != null ? `، وبعد تعديل الخبير ${live.score}٪` : ''}. القرار المقترح: <b>{live.suggested ? FINAL_DECISION_AR[live.suggested] : live.project_pending ? 'لا يُقترح والوثيقة معلّقة' : 'لا يُقترح قبل اكتمال الأدلة'}</b>{live.project_pending ? `؛ ${live.project_pending.reason}` : ''}.{f.frozen ? ` لقطة الرفع بإصدار المعادلة ${live.config_version}.` : ''}</p>
      <p className="small muted" role="note">{finalFlowAr()}</p>
      {/* C2: ثلاثة أرقام بأسمائها، وموانع القرار من computeFinal نفسها التي يرفض بها الخادم الرفع */}
      <p className="small">{live.score != null && <>الدرجة الحالية <b>{fmtPct(live.score)}</b> · </>}{live.floor_score != null && <>الحد الأدنى إن احتُسب الغائب صفرًا <b>{fmtPct(live.floor_score)}</b> · </>}تغطية الأوزان <b>{live.coverage}٪</b>{live.config?.min_coverage ? <small className="muted"> (حد الأدلة {live.config.min_coverage}٪)</small> : null}</p>
      {f.doc_hold && <div className="banner" data-testid="final-doc-hold"><div className="grow small">{f.doc_hold}.</div></div>}
      {blockers.length > 0 && <div className="banner"><div className="grow small"><b>أدلة غير كافية لقرار نهائي.</b> {blockers.join('؛ ')}. لا يُقترح قرار ولا يُرفع التقييم حتى تكتمل.</div></div>}
      <ul className="ca-list">{live.components.map((c) => {
        const a = adj.components?.[c.key];
        return (
          <li key={c.key}><span>{c.label} <small className="muted">· وزن {c.weight}</small></span>
            <small className="muted">{c.auto != null ? `الآلي ${fmtPct(c.auto)} · ` : ''}{c.reason}{c.adjusted ? ` · عُدّل إلى ${c.value}٪ («${c.adjust_reason}»)` : ''}</small>
            {!locked && <span className="row xf-adj">
              <input className="input" type="number" min="0" max="100" aria-label={`قيمة معدلة لـ${c.label}`} value={a?.value ?? ''} placeholder="بلا تعديل" onChange={(e) => (e.target.value === '' ? clearComp(c.key) : setComp(c.key, 'value', e.target.value))} />
              {scoreRangeError(a?.value, `«${c.label}»`) && <small className="alert err small" role="alert">{scoreRangeError(a?.value, `«${c.label}»`)}</small>}
              {a?.value !== undefined && <input className="input" aria-label={`تعليل تعديل ${c.label}`} value={a?.reason || ''} placeholder="لماذا؟ (إلزامي)" onChange={(e) => setComp(c.key, 'reason', e.target.value)} />}
            </span>}
          </li>
        );
      })}</ul>
      {!locked && (
        <div className="stack" style={{ gap: 8 }}>
          <label className="field"><span>القرار</span>
            <select className="input" value={adj.decision?.value || ''} onChange={(e) => setAdj({ ...adj, decision: e.target.value ? { ...(adj.decision || {}), value: e.target.value } : undefined })}>
              <option value="">{live.suggested ? `المقترح (${FINAL_DECISION_AR[live.suggested]})` : 'لا قرار مقترح بعد'}</option>
              {Object.entries(FINAL_DECISION_AR).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
            </select></label>
          {adj.decision && <label className="field"><span>تعليل القرار{adj.decision.value !== live.suggested ? ' (إلزامي: يخالف المقترح)' : ''}</span><input className="input" value={adj.decision.reason || ''} onChange={(e) => setAdj({ ...adj, decision: { ...adj.decision, reason: e.target.value } })} /></label>}
          <label className="field"><span>ملاحظات تصل المشارك{notesRequired ? ' (إلزامية لهذا القرار: ما الذي ينقصه وكيف يستكمله)' : ' (اختيارية)'}</span>
            <textarea className="input" rows={2} maxLength={2000} value={adj.notes_to_participant || ''} onChange={(e) => setAdj({ ...adj, notes_to_participant: e.target.value })} /></label>
        </div>
      )}
      {locked && live.notes_to_participant && <p className="small muted">ملاحظات للمشارك: «{live.notes_to_participant}»</p>}
      <div className="row">
        {(status === 'draft' || status === 'returned') && <>
          <button className="btn ghost sm" disabled={busy || rangeBad} onClick={() => run('xp.final-eval-save', { adjust: adj }, 'حُفظت المسودة')}>حفظ مسودة</button>
          <button className="btn sm" disabled={busy || rangeBad || blockers.length > 0 || !!f.doc_hold} title={f.doc_hold || (blockers.length ? `أدلة غير كافية: ${blockers.join('؛ ')}` : '')} onClick={() => run('xp.final-eval-save', { adjust: adj, submit: true }, 'رُفع للاعتماد')}>ارفع للاعتماد</button>
        </>}
        {status === 'pending' && f.vote_block && <small className="muted" role="note">{finalWaitingAr(live.config, f.approval)}. {f.vote_block}.</small>}
        {status === 'pending' && !f.vote_block && <>
          <button className="btn sm" disabled={busy || !!f.doc_hold} title={f.doc_hold || ''} onClick={async () => { if (await askConfirm(finalApproveConfirm(live, f.approval), { ok: 'اعتمد التقييم' })) run('xp.final-eval-vote', { vote: 'approve' }, 'سُجل اعتمادك'); }}>اعتمد</button>
          <input className="input" aria-label="سبب الإعادة" placeholder="سبب الإعادة (يصل لمن رفعه)" value={ret} onChange={(e) => setRet(e.target.value)} />
          <DisabledWhy why={ret.trim().length < 10 ? XP_WHY_AR.returned : null} text={XP_WHY_AR.returned} id="xf-ret-why"><button className="btn ghost sm" disabled={busy || ret.trim().length < 10} onClick={() => run('xp.final-eval-vote', { vote: 'return', note: ret }, 'أُعيد للمراجعة')}>أعِد للمراجعة</button></DisabledWhy>
          <small className="muted">{FINAL_APPROVAL_AR[live.config?.approval]}: {f.approval?.yes} من {f.approval?.need}</small>
        </>}
      </div>
      <Notice note={note} onClose={() => say(null)} reveal />
      {(rec?.votes || []).length > 0 && <ul className="small muted">{rec.votes.map((v) => <li key={v.by}>{v.vote === 'approve' ? '✓ اعتمد' : '↩ أعاد'} · {v.by} · {when(v.at)}{v.note ? ` · «${v.note}»` : ''}</li>)}</ul>}
    </section></PhoneRow>
  );
}

// إجابات الزملاء عن طلبات هذا المشارك بانتظار التأكيد، وطلباته
function PeerPending({ peer, advisor, reload }) {
  const [note, setNote] = useState({});
  const [busy, setBusy] = useState(false);
  const [result, say] = useNotice();
  const review = async (a, status) => {
    setBusy(true);
    const r = await xpCall('xp.peer-review', { answer_id: a.id, status, note: note[a.id] || '' });
    setBusy(false);
    if (!r.success) return say(r.message, true);
    say(status === 'confirmed' ? 'أُكّدت الإجابة.' : status === 'corrected' ? 'صُحّحت الإجابة بملاحظتك.' : 'أُخفيت الإجابة.'); reload();
  };
  if (!peer?.requests?.length) return null;
  return (
    <PhoneRow id="peer" title="طلبات توجيهه" value={peer.pending_answers.length > 0 ? peerPendingAr(peer.pending_answers.length) : T.requests(peer.requests.length)}><section className="card stack" aria-label="طلبات التوجيه" data-need-at="peer">
      <h3 className="xf-dup">طلبات توجيهه <small className="muted">· {peer.requests.length}</small>{peer.pending_answers.length > 0 && <>{' '}<span className="chip warn">{peerPendingAr(peer.pending_answers.length)}</span></>}</h3>
      <Notice note={result} onClose={() => say(null)} reveal />
      <ul className="xf-peer">{peer.requests.map((r) => (
        <li key={r.id}><div><b>{r.source_ar}</b> ← {r.target_team_ar} · «{r.text}» <span className={`chip ${r.status === 'confirmed' ? 'ok' : r.status === 'answered' ? 'warn' : ''}`}>{r.status_ar}</span></div>
          {r.answers.map((a) => (
            <div key={a.id} className="xf-answer"><span><b>{a.author}</b>: «{a.text}» <small className="muted">{a.status_ar}{a.expert_note ? ` · ملاحظتك: ${a.expert_note}` : ''}</small></span>
              {advisor && a.status === 'pending' && (
                <span className="row">
                  <input className="input" aria-label="ملاحظة التصحيح" placeholder="ملاحظة (إلزامية للتصحيح)" value={note[a.id] || ''} onChange={(e) => setNote({ ...note, [a.id]: e.target.value })} />
                  <button className="btn sm" disabled={busy} onClick={() => review(a, 'confirmed')}>أكّد</button>
                  <DisabledWhy why={(note[a.id] || '').trim().length < 10 ? XP_WHY_AR.fix : null} text={XP_WHY_AR.fix} id={`fwhy-${a.id}`}><button className="btn ghost sm" disabled={busy || (note[a.id] || '').trim().length < 10} onClick={() => review(a, 'corrected')}>صحّح</button></DisabledWhy>
                  <button className="link small" disabled={busy} onClick={() => review(a, 'hidden')}>أخفِ</button>
                </span>
              )}
            </div>
          ))}
        </li>
      ))}</ul>
    </section></PhoneRow>
  );
}

// تذكير المرشد (مشرف الرحلة) لمن يرشده (P4، 2026-11-16): ما سيصله الآن بنص المحرك الموحد، ومن ذكّره ومتى،
// وأثر كل تذكير. الإرسال بخطوتين (المعاينة ثم «أرسل»)، والحد المشترك مع الإدارة والجهة والمساعد على الخادم.
const OUT_CHIP = { progressed: 'ok', waiting: '', none: 'warn' };
function MentorNudge({ pid }) {
  const [r, setR] = useState(null);
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, say] = useNotice();
  const load = useCallback(() => xpCall('xp.nudge-ledger', { participant_id: pid }).then(setR), [pid]);
  useEffect(() => { load(); }, [load]);
  if (!r) return null;
  if (!r.success) return <PhoneRow id="nudge" title="تذكيره" open><section className="card stack" aria-label="تذكيره"><h3 className="xf-dup">تذكيره</h3><p className="muted small">{r.message}</p></section></PhoneRow>;
  const send = async () => {
    setBusy(true);
    const d = await xpCall('xp.nudge', { participant_ids: [pid] });
    setBusy(false); setAsk(false);
    say(!d.success ? d.message : d.sent ? 'أُرسل التذكير باسمك، ويراه في بريده وأعلى رحلته' : `لم يُرسل: ${Object.keys(d.skipped || {}).map((k) => NUDGE_SKIP_AR[k] || k).join('، ')}`, !d.success || !d.sent);
    load();
  };
  return (
    <PhoneRow id="nudge" title="تذكيره" value={r.total > 0 ? T.nudges(r.total) : null}><section className="card stack xf-nudge" aria-label="تذكيره">
      <div className="row between"><h3 className="xf-dup">تذكيره</h3>{r.total > 0 && <small className="muted">{r.total} تذكير · تقدّم بعد {r.progressed}</small>}</div>
      <Notice note={note} onClose={() => say(null)} />
      {r.now?.ok ? (
        <>
          <p className="small muted">ما سيصله باسمك الآن · {r.now.stage}</p>
          <blockquote className="xf-nudge-text">{r.now.text}</blockquote>
          {r.last && <p className="small muted">{lastLine(r.last)}{r.now.allowed ? '' : `، والتذكير التالي بعد ${r.gap_days} أيام من آخر تذكير`}.</p>}
          {!ask ? <button type="button" className="btn sm" disabled={!r.now.allowed} onClick={() => setAsk(true)}>ذكّره</button> : (
            <div className="row"><button type="button" className="btn sm" disabled={busy} onClick={send}>{busy ? 'يُرسل…' : 'أرسل التذكير'}</button>
              <button type="button" className="link small" onClick={() => setAsk(false)}>إلغاء</button></div>
          )}
        </>
      ) : <p className="muted small">لا تذكير يناسبه الآن: {NUDGE_SKIP_AR[r.now?.why] || 'لا خطوة مطلوبة منه'}.</p>}
      {r.rows.length > 0 && (
        <ul className="ca-list">{r.rows.slice(0, 6).map((n) => (
          <li key={n.id}><span>{n.by} · {n.stage_title}</span><small className="muted">{day(n.created_at)} · <span className={`chip ${OUT_CHIP[n.outcome]}`}>{NUDGE_OUTCOME_AR[n.outcome]}</span>{n.seen_at ? ' · رآه' : ''}</small></li>
        ))}</ul>
      )}
    </section></PhoneRow>
  );
}

// الرحلة بعين الخبير كما يراها المشارك (التوازي 2): المراحل التي تسير معًا كتلة واحدة «تسير معًا»، ثم المسارات المستمرة
// والخدمات لمن يريد، فلا تُقرأ مرحلتان متوازيتان كأنهما متتاليتان
// وسم البند التلقائي غير القابل للتجاوز (auto_note، مثل «اكتمل بعدد أقل» في E-360، تصور المرحلة 1 البند 6) يراه المرشد بجانب مرحلته
const autoNotes = (s) => (s.items || []).filter((i) => i.auto_note && !i.override_ok).map((i) => `${i.title_ar}: ${i.auto_note}`);
// الحالة مشتقة من التقدم (M1) والعدد من بنودها المعدودة (H3): stage-state.js
const stageRow = (s) => <li key={s.key}><span>{s.title_ar}{s.sprint && s.status !== 'locked' ? <small className="muted"> {sprintNo(s)}</small> : ''}</span><small className="muted">{stageLineAr(s)}{autoNotes(s).map((t) => ` · ${t}`).join('')}</small></li>;
function XpLedger({ list }) {
  const [open, setOpen] = useState(false);
  return open
    ? <><JourneyLedgerList list={list} title={JS_AR.ledgerTitle} testId="xf-ledger" className="xf-ledger" btn={{ on: 'btn sm', off: 'btn ghost sm' }} muted="muted" chip="chip" />
      <button type="button" className="btn ghost sm" onClick={() => setOpen(false)}>{JS_AR.ledgerHide}</button></>
    : <button type="button" className="btn ghost sm" data-testid="xf-ledger-open" onClick={() => setOpen(true)}>{JS_AR.ledgerShow}</button>;
}
function JourneyShape({ shape }) {
  return (
    <>
      <ul className="ca-list xf-journey">{shape.blocks.map((b) => (b.together ? (
        <li key={b.key} className="xf-together" aria-label={`تسير معًا: ${b.stages.map((s) => s.title_ar).join(' و')}`}>
          <b className="xf-lane">تسير معًا</b>
          <ul className="ca-list">{b.stages.map(stageRow)}</ul>
        </li>
      ) : stageRow(b.stages[0])))}</ul>
      {shape.tracks.length > 0 && (
        <div className="xf-side"><b className="xf-lane">مسار مستمر يسير بجانب الرحلة</b><ul className="ca-list xf-journey">{shape.tracks.map(stageRow)}</ul></div>
      )}
      {shape.services.length > 0 && (
        <div className="xf-side"><b className="xf-lane">خدمات لمن يريد</b>
          <ul className="ca-list xf-journey">{shape.services.map((s) => <li key={s.key}><span>{s.title_ar}</span><small className="muted">{s.used ? 'استفاد منها' : 'لم يستفد منها بعد'}</small></li>)}</ul></div>
      )}
    </>
  );
}

// onChanged: يُبلغ اللوحة بكل كتابة هنا (اعتماد معلم، تقييم ختامي، مراجعة)، والعودة (onBack) تعيد تحميلها أيضًا
// onLost: قرار وثيقة أُرسل بعد مغادرة الملف ولم يُحفظ، تقوله اللوحة باسم صاحبه
// أين يُنجز كل بند من «المطلوب منك الآن» في الملف (data-need-at). بند لا موضع له هنا يبقى نصًا، فلا رابط ميت
const NEED_AT = { sprint_review: 'sprints', capstone: 'capstone', core_update: 'update', card_reopen: 'reopen', card: 'models', submissions: 'models', rubric: 'milestones', final: 'final', final_returned: 'final', peer: 'peer' };

export default function ExpertFile({ id, onBack, onChanged, onProof = null, onCard = null, backLabel = `→ ${XP_VIEW_AR.tab.people}`, onLost = null }) {
  const [d, setD] = useState(null);
  const [msNote, sayMs] = useNotice();
  const [rub, setRub] = useState(null);
  const [capOpen, setCapOpen] = useState(false);
  const [docMsg, setDocMsg] = useState('');
  const [docErr, setDocErr] = useState('');
  const [answers, setAnswers] = useState(false);
  const root = useRef(null);
  // على الهاتف سطر لكل قسم بقيمته، والحاسوب كما هو. وموضعان ينتقل إليهما ما هو في غير مكانه على الهاتف: أفعال التواصل ومسيرة الوثيقة
  const phone = usePhone();
  const [actsAt, setActsAt] = useState(null);
  const [docAt, setDocAt] = useState(null);
  const [jump, setJump] = useState(null);
  // بعد الرسم: ما فتحه الضغط (نموذج القرار أو المعيار) صار في الصفحة، فيُمرَّر إليه ويأخذ أول فعل فيه التركيز
  useEffect(() => {
    if (!jump) return;
    const go = () => {
      const box = root.current?.querySelector(`[data-need-at="${jump.at}"]`);
      if (!box) return false;
      const el = (jump.sel && box.querySelector(jump.sel)) || box;
      openFolds(el);
      const head = el.matches('.xf-model-head');
      if (head && el.getAttribute('aria-expanded') === 'false') el.click();
      // المعيار نموذج أطول من الشاشة: يُمرَّر إلى رأس مَعلمه، فلا يقع اسمه وأول حقوله تحت الشريط العلوي. والقسم المطوي إلى سطره باسمه
      (el.closest('.ms-list > li') || (el === box && window.matchMedia?.(PHONE_SHEET_Q).matches && box.closest('.xi-row')) || el).scrollIntoView?.({ block: head ? 'center' : 'start' });
      const to = head ? el : el.querySelector('button:not(:disabled), select, textarea, input, summary');
      to?.focus?.({ preventScroll: true });
      return true;
    };
    if (go() || !root.current) return undefined;
    // قسم يقرأ حاله بطلب مستقل (تحديث الوثيقة، تعديل البطاقة) قد لا يكون رُسم بعد: يُنتظر لحظات ثم يُترك
    const seen = new MutationObserver(() => { if (go()) stop(); });
    const timer = setTimeout(() => stop(), 5000);
    const stop = () => { clearTimeout(timer); seen.disconnect(); };
    seen.observe(root.current, { childList: true, subtree: true });
    return stop;
  }, [jump]);
  const load = useCallback(() => xpCall('xp.participant', { id }).then(setD), [id]);
  useEffect(() => { load(); }, [load]);
  const changed = useCallback(() => { onChanged?.(); return load(); }, [load, onChanged]);
  if (!d) return <FileSkeleton />;
  // رد بلا ملف مشارك (مشوّه أو ناقص) خطأ قابل لإعادة المحاولة، لا انهيار للقسم
  if (!d.success || !d.participant) return <div className="page narrow"><ErrorBox message={d.message || FILE_MISSING_AR} onRetry={load} /><button className="link small" onClick={onBack}>{backLabel}</button></div>;
  const p = d.participant, advisor = d.scope === 'advisor';
  // النائب المعتمد ببوابة الختامي وحدها: هويته العامة والتقييم الختامي، والخادم لا يرسل غيرهما
  if (d.scope === 'team') return (
    <div className="page narrow stack xf">
      <button className="link small" onClick={onBack}>{backLabel}</button>
      <section className="card stack">
        <p className="eyebrow">ملف المشارك</p><h1>{p.full_name}{p.is_test && <span className="chip"> حساب اختبار</span>}</h1>
        <p className="muted small">{[p.job_title, p.organization_name, d.cohort?.name ? cohortAr(d.cohort.name) : null].filter(Boolean).join(' · ')}</p>
        <span className="chip gold">نائب قائد فريق دفعته</span>
      </section>
      {/* تحديث الوثيقة المعتمدة لمن يقرّرها بفريق الدفعة (المرحلة أ من إعادة الفتح): الخادم لا يرسل الحالة إلا له */}
      {d.capstone?.status === 'approved' && <section className="card stack"><CoreUpdateReview pid={p.id} onDone={changed} /></section>}
      {d.card_reopen_pending && <CardReopenReview pid={p.id} onDone={changed} />}
      {/* المحرَّر بحق الخادم can.final_edit وحده: بلا مفتاح adv_final_edit يصل الملخص فيُعرض للقراءة */}
      {d.final_decider && <FinalEval pid={p.id} f={d.final} advisor={!!d.can?.final_edit} reload={changed} />}
    </div>
  );
  // المرحلة الحالية والرحلة كتلًا من الدالتين نفسيهما اللتين تقرأ منهما رحلة المشارك (currentStages وwithGroups)
  // stage_now: ما يليه سبرنت لم يُفتح، ولم يُقرأ دليل مستواه بعد (hideSprintCount)
  const now = d.stage_now || stageNow(d.journey);
  // رحلة سبرنتات: موضعه بالرقم الذي يراه هو، «سبرنت 2 من 5، البناء». والعدد من مساره، فيُعرض هنا لمستشاره ولا يصل إلى الجهة (journey-map.js)
  const at = d.stage_now ? null : currentStages(d.journey).stage;
  const sprintAt = at?.sprint && at.status === 'active' ? at : null;
  const shape = journeyBlocks(d.journey);
  const c = d.continuous;
  // العدد الكلي للسبرنتات يتبع مستواه: لا يُقال لمن حُجب عنه المستوى حتى يقرأ دليله
  const sprintName = (x) => sprintOf(x, !d.level_hidden) || sprintNo(x);
  const aboutLine = [p.job_title, p.organization_name, d.cohort?.name ? cohortAr(d.cohort.name) : null, d.team_ar, d.cohort?.content_release ? `إصدار المحتوى ${d.cohort.content_release}` : null].filter(Boolean).join(' · ');
  const approved = d.capstone?.status === 'approved';
  // على الهاتف بند «المطلوب منك» هو باب المراجعة، فلا يُعاد تحته سطر «راجعها» حتى تُفتح
  const docAsk = capOpen || !phone || !d.needs.some((n) => n.key === 'capstone');
  const rateMilestone = async (m, body) => {
    const r = await xpCall('xp.milestone', { participant_id: p.id, milestone_id: m.id, ...body });
    sayMs(r.success ? (r.message || (body.done === false ? 'أُلغي الاعتماد' : 'حُفظ')) : r.message, !r.success);
    if (r.success) { setRub(null); changed(); }
  };
  const goNeed = (key) => {
    if (key === 'proof') return onProof(p.id);
    // بطاقة المبادرة يقرّرها مستشار الدفعة في صفحتها، ولغيره تُفتح هنا للقراءة
    const card = key === 'card' && advisor ? d.models.find((m) => m.gate && m.status === 'submitted') : null;
    if (card && onCard) return onCard(card.id);
    if (key === 'capstone') setCapOpen(true);
    const m = key === 'rubric' && advisor ? d.milestones.find((x) => x.done && !Object.keys(x.scores || {}).length) : null;
    if (m) setRub(m.id);
    setJump({ at: NEED_AT[key], sel: NEED_AT[key] === 'models' ? `[data-waiting="${key}"]` : m ? '.xf-rubric' : null });
  };
  // رابط حين يكون لموضعه ما يُعرض لهذا الناظر: التسليمات قد يحجبها إعداد البرنامج، والوثيقة لمستشاره وحده
  const canGo = (key) => (key === 'proof' ? !!onProof : !!NEED_AT[key]) && (NEED_AT[key] !== 'models' || d.models.length > 0) && (key !== 'capstone' || (advisor && d.capstone?.status === 'submitted'));
  return (
    <div className="page wide stack xf" ref={root}>
      <button className="link small" onClick={onBack}>{backLabel}</button>
      <section className="card stack">
        <div className="row between">
          <div>{!phone && <p className="eyebrow">ملف المشارك</p>}<h1>{p.full_name}{p.is_test && <span className="chip"> حساب اختبار</span>}</h1>
            <p className="muted small">{phone ? [p.job_title, p.organization_name, d.cohort?.name ? cohortAr(d.cohort.name) : null].filter(Boolean).join('، ') : aboutLine}</p>
            {phone && <p className="small" data-testid="xf-at">{T.at(sprintAt ? `${sprintName(sprintAt)}، ${sprintAt.title_ar}` : now.stage, d.progress)}</p>}
          </div>
          {!(phone && advisor) && <span className="chip gold">{advisor ? 'أنت مستشار دفعته' : 'مسند إليك بطلب خدمة'}</span>}
        </div>
        <div className="xf-needs" aria-label="المطلوب منك الآن">
          <b>المطلوب منك الآن</b>
          {d.needs.length ? <ul>{d.needs.map((n) => { const text = n.gate ? <b>{n.text}</b> : n.text; return <li key={n.key}>{canGo(n.key) ? <button type="button" className="xf-need" data-need={n.key} onClick={() => goNeed(n.key)}>{text}</button> : text}</li>; })}</ul> : <p className="muted small">لا شيء ينتظرك الآن.</p>}
          {/* H2: التأخير دين على المشارك لا إجراء لك، فيظهر مؤشرًا منفصلًا من تعريفه الواحد (delayOf) */}
          {d.stuck && <p className="small"><span className="chip bad">عالق</span> في «{d.stuck.title}» متأخرًا {daysObjAr(d.stuck.days)}</p>}
        </div>
        {/* وثيقة المبادرة المسلّمة بوابة عند مستشاره (R2، القسم 11): يقرؤها ثم يقبلها بالمعيار أو يعيدها */}
        {advisor && d.capstone?.status === 'submitted' && docAsk && (
          <div className="stack" style={{ gap: 6 }} data-need-at="capstone" aria-label="وثيقة المبادرة بانتظار مراجعتك">
            <div className="row between"><b>وثيقة المبادرة بانتظار مراجعتك{d.capstone.revisions ? ` · بعد تحسين ${d.capstone.revisions}` : ''}</b>
              <span className="row"><button type="button" className="link small" onClick={async () => setDocMsg(await openInitiative(p.id))}>اقرأ الوثيقة ↗</button>
                {!capOpen && <button type="button" className="btn ghost sm" onClick={() => setCapOpen(true)}>راجعها</button>}</span></div>
            {capOpen && <CapstoneReviewForm pid={p.id} onClose={() => setCapOpen(false)} onLost={(x) => onLost?.(p.full_name, x?.message)} onDone={(m) => { setCapOpen(false); setDocMsg(m); changed(); }} />}
          </div>
        )}
        {/* طلب التحديث وملاحق ما بعد الاعتماد (المرحلتان 3 و4): للمراجع الفعلي وحده (advisorOf)، والخادم يحسم من يراهما */}
        {/* طلب تعديل البطاقة المعتمدة (المرحلة ب): الخادم يرسل العلم لمن يقرّر المبادرة وحده */}
        {d.sprint_review && <SprintReview key={`${d.sprint_review.count}${d.sprint_review.reviewed?.at || ''}`} pid={p.id} r={d.sprint_review} onDone={changed} />}
        {d.card_reopen_pending && <CardReopenReview pid={p.id} onDone={changed} />}
        {/* مسيرة الوثيقة (الوثيقة الحية، المرحلة الأولى): لمستشار الدفعة، تُفتح عند الطلب، والخادم يحسم من يراها.
            وعلى الهاتف الثلاثة في سطر «وثيقته» */}
        {(approved || advisor) && <Moved to={docAt}>
          {d.capstone?.status === 'approved' && <CoreUpdateReview pid={p.id} onDone={changed} />}
          {d.capstone?.status === 'approved' && <AnnexTimeline pid={p.id} />}
          {advisor && <DocJourney pid={p.id} />}
        </Moved>}
        {docMsg && <p className="small alert info" role="status">{docMsg}</p>}
      </section>

      {/* M8: عمودان على الشاشة العريضة. الأيمن الرحلة والمعالم والنماذج، والأيسر ثابت عند التمرير: التقييم بتغطية
          أوزانه، وملاحظات الملف، والتواصل. على الهاتف عمود واحد: المسار أولًا ثم الشريط */}
      {phone && <div className="xf-acts" ref={setActsAt} />}
      <div className="xf-grid">
      <div className="xf-main stack">
        <PhoneRow id="who" title="من هو" value={d.profile ? d.profile.track?.title || null : d.level_hidden ? T.levelHidden : advisor ? T.unmeasured : null}><section className="card stack" aria-label="من هو">
          <h3 className="xf-dup">من هو</h3>
          {d.profile ? (
            <>
              <ul className="ca-list">{(d.profile.dimensions || []).map((x) => (
                <li key={x.dimension}><span>{DIM_AR[x.dimension]} · <b>{LEVEL_AR[x.level]}</b>{x.approved ? '' : ' (مبدئي)'}</span>{x.path && <small className="muted">{x.path}</small>}</li>
              ))}</ul>
              {d.profile.track?.title && <p className="small">المسار: <b>{d.profile.track.title}</b></p>}
              {d.profile.history?.[0]?.line && <Evolution h={d.profile.history[0]} />}
              <TrackHistory history={d.profile.history} />
            </>
          ) : d.level_hidden ? <p className="muted small" data-testid="xf-level-hidden">مستواه {LEVEL_HIDDEN_AR}. {onProof && advisor && <button type="button" className="link small" onClick={() => onProof(p.id)}>{PROOF_AR.title}</button>}</p>
          : <p className="muted small">{d.onboarding?.remaining ? `${d.onboarding.label}: ${d.onboarding.remaining}.` : 'لم يُتم القياس المبدئي بعد.'}</p>}
          {d.effort?.level && d.effort.level !== 'ok' && <p className="alert info small" role="note"><b>{EFFORT_AR[d.effort.level]}:</b> {d.effort.note}</p>}
          {/* إجابات القياس لمستشار الدفعة وحده (قرار المالك 2026-11-11)، ويُسجَّل كل اطلاع */}
          {advisor && d.can?.answers !== false && d.assessments?.length > 0 && <button type="button" className="link small" onClick={() => setAnswers(true)}>إجابات القياس</button>}
          {p.bio && <p className="small muted">{p.bio}</p>}
          <p className="small muted">{[p.sector, p.years_experience != null ? yearsExpAr(p.years_experience) : null].filter(Boolean).join(' · ')}</p>
          {phone && (d.team_ar || d.cohort?.content_release) && <p className="small muted">{[d.team_ar, d.cohort?.content_release ? `إصدار المحتوى ${d.cohort.content_release}` : null].filter(Boolean).join(' · ')}</p>}
        </section></PhoneRow>

        <PhoneRow id="journey" title={T.journey} value={d.milestones?.length ? T.milestones(d.milestone_summary) : fmtPct(d.progress)}><section className="card stack" aria-label={phone ? T.journey : 'أين هو'} data-need-at="milestones">
          <h3 className="xf-dup">أين هو</h3>
          <p className="small">التقدم <b>{d.progress}٪</b>{now.label ? <> · {sprintAt ? <b data-testid="xf-sprint">{sprintName(sprintAt)}، {sprintAt.title_ar}</b> : now.together ? now.label : <>المرحلة الحالية: <b>{now.stage}</b></>}</> : ''}</p>
          <JourneyShape shape={shape} />
          {d.journey_cut && <p className="muted small" data-testid="xf-journey-cut">{T.journeyCut}</p>}
          {/* سجل الرحلة بنطاق الخبير (ملف الرحلة الموحد، المرحلة 5): اسمه فيما فعله وصفة غيره، للقراءة وحدها. الأفعال في مواضعها */}
          {Array.isArray(d.journey_ledger) && d.journey_ledger.length > 0 && <XpLedger list={d.journey_ledger} />}
          {/* حالة بطاقة المبادرة للمستشار (تصور البطاقة والوثيقة، المرحلة 4): معتمدة في تاريخها ومن اعتمدها بصفته، وإلا حالتها */}
          {d.card && <p className="small" data-testid="xf-card-state" data-card={d.card.state}>{d.card.state === 'approved' ? cardApprovedAr({ date: day(d.card.at), role: d.card.by_role }) : cardStateLineAr(d.card.state)}</p>}
          {planBasisAr(d.program?.version) && <p className="small muted">{planBasisAr(d.program?.version)}</p>}
          {d.milestones?.length > 0 && (
            <>
              <p className="small muted">المعالم: <bdi>{d.milestone_summary.done}/{d.milestone_summary.total}</bdi> منجز{d.milestone_summary.delay ? ` · عالق في «${d.milestone_summary.delay.title}» متأخرًا ${daysObjAr(d.milestone_summary.delay.days)} عن موعده` : ''}{d.milestone_summary.not_open ? ` · ${d.milestone_summary.not_open} لم يُفتح بعد` : ''}</p>
              <Notice note={msNote} onClose={() => sayMs(null)} reveal />
              <ol className="ms-list">{d.milestones.map((m) => (
                <li key={m.id} className={m.status}>
                  <div className="grow"><b>{m.title_ar}</b>{Object.keys(m.scores || {}).length > 0 && <small className="muted"> · {rubricScoresAr(m.scores)}</small>}
                    {!m.done && rubricVerdict(m.scores).needs_revision && <small className="chip warn">يحتاج تعديلًا</small>}
                    {!m.done && m.approve_block && advisor && rub !== m.id && <small className="muted d-block">{m.approve_block}</small>}
                    {advisor && rub === m.id && <RubricForm m={m} onSave={(body) => rateMilestone(m, body)} onClose={() => setRub(null)} />}
                    {advisor && rub === `x:${m.id}` && <RevokeForm onSave={(body) => rateMilestone(m, body)} onClose={() => setRub(null)} />}</div>
                  <div className="ms-when">{m.due && <small className="muted">{day(m.due)}</small>}<span className={`chip ${MS_CHIP[m.status]}`}>{MILESTONE_STATUS_AR[m.status]}{m.status === 'late' ? ` ${daysObjAr(m.late_days)}` : ''}</span>{m.planned_due && m.due !== m.planned_due && <small className="muted" title="الموعد الفعلي يُزاح بتأخر البوابة السابقة">المخطط {day(m.planned_due)}</small>}
                    {advisor && rub !== m.id && <button className="link small" title={!m.done && m.approve_block ? `${m.approve_block}: يلزم مبرر استثناء` : undefined} onClick={() => setRub(m.id)}>{m.done ? (Object.keys(m.scores || {}).length ? 'عدّل التقييم' : 'قيّم بالمعيار') : m.approve_block ? 'اعتمد استثناءً' : 'اعتمد الإنجاز'}</button>}
                    {advisor && m.done && m.done_at && rub !== `x:${m.id}` && <button className="link small" onClick={() => setRub(`x:${m.id}`)}>ألغِ الاعتماد</button>}</div>
                </li>
              ))}</ol>
            </>
          )}
        </section></PhoneRow>

      <section className="card stack xf-past" aria-label="ما حدث">
        <h3 className="xf-dup">ما حدث</h3>
        <div className="xpp-cols">
          <PhoneRow id="sessions" title="الجلسات" value={d.sessions.length ? XP_DAY_AR.groups(d.sessions.length) : T.none}><div><b className="small xf-dup">الجلسات</b>{d.sessions.length ? <ul className="small muted">{d.sessions.slice(0, 8).map((s) => <li key={s.id}>{when(s.starts_at)} · {SESSION_AR[s.status] || s.status}{s.expert ? ` · ${s.expert}` : ''}</li>)}{d.sessions.length > 8 && <li>و{d.sessions.length - 8} أقدم</li>}</ul> : <p className="muted small">لا جلسات.</p>}</div></PhoneRow>
          <PhoneRow id="requests" title="طلبات الخبراء" value={d.expert_requests.length ? T.requests(d.expert_requests.length) : T.none}><div><b className="small xf-dup">طلبات الخبراء</b>{d.expert_requests.length ? <ul className="small muted">{d.expert_requests.slice(0, 8).map((r) => <li key={r.id}>{r.role_ar}{r.expert ? ` · ${r.expert}` : ''} · {r.status_ar}</li>)}{d.expert_requests.length > 8 && <li>و{d.expert_requests.length - 8} أقدم</li>}</ul> : <p className="muted small">لا طلبات.</p>}</div></PhoneRow>
        </div>
        <PhoneRow id="models" title="النماذج المسلّمة" value={advisor || d.models.length ? T.models(d.models) : null}><div className="stack" data-need-at="models"><b className="small xf-dup">النماذج المسلّمة{d.models.length ? ` · ${d.models.length}` : ''}</b><FileModels pid={p.id} models={d.models} />
            {/* وثيقة المبادرة للقراءة: يجيب الخبير سؤال المشارك عن فصل وهو يراه (مرافق بناء المبادرة 4د). الصلاحية نفسها التي تكشف النماذج */}
            {!phone && d.models.length > 0 && <button type="button" className="link small" onClick={async () => setDocMsg(await openInitiative(d.participant.id))}>اقرأ وثيقة المبادرة ↗</button>}
        </div></PhoneRow>
        {phone && (approved || advisor || d.models.length > 0) && <PhoneRow id="doc" title={T.doc} value={DOC_STATE_AR[d.capstone?.status] || null}>
          {d.models.length > 0 && <button type="button" className="link small" onClick={async () => setDocErr(await openInitiative(d.participant.id))}>اقرأ وثيقة المبادرة ↗</button>}
          {docErr && <p className="small alert info" role="status">{docErr}</p>}
          <div className="stack" ref={setDocAt} />
        </PhoneRow>}
      </section>

      {d.pass_checklist?.items?.length > 0 && (
        <PhoneRow id="pass" title="طريقه إلى الشهادة" value={checkMeta(d.pass_checklist)}><section className="card stack" aria-label="طريقه إلى الشهادة" data-testid="xf-pass">
          <div className="row between xf-dup"><h3>طريقه إلى الشهادة</h3><span className="small muted">{checkMeta(d.pass_checklist)}</span></div>
          <PassChecklist c={d.pass_checklist} />
        </section></PhoneRow>
      )}
      {c && (
        <PhoneRow id="continuous" title="التقييم المستمر" value={c.index != null ? T.trend(fmtPct(c.index), c.trend?.dir) : NO_SCORE}><section className="card stack" aria-label="التقييم المستمر">
          <div className="row between xf-dup"><h3>التقييم المستمر</h3>{c.index != null ? <b className="ca-index">{fmtPct(c.index)}</b> : <span className="small muted">{NO_SCORE}</span>}</div>
          {c.trend && <p className="small muted">{c.trend.dir === 'up' ? '↑ يتحسن' : c.trend.dir === 'down' ? '↓ يتراجع' : '→ مستقر'} ({c.trend.delta > 0 ? '+' : ''}{c.trend.delta})</p>}
          <ul className="ca-list">{c.components.map((x) => <li key={x.key}><span>{x.label}</span><small className="muted">{x.value != null ? `${x.value}٪ · ${x.reason}` : x.reason}</small></li>)}
            {c.engagement?.value != null && <li><span>{c.engagement.label}</span><small className="muted">{c.engagement.value}٪ · لا يدخل المؤشر</small></li>}</ul>
          {c.flags?.length > 0 && <p className="small">{c.flags.join(' · ')}</p>}
        </section></PhoneRow>
      )}

      {/* «التوجيه والإرشاد» G3: لمستشار الدفعة أعداد وحدها، والمحادثة خاصة بالمشارك (قرار المالك) */}
      {d.guidance && d.guidance.asked > 0 && (
        <PhoneRow id="guidance" title="التوجيه والإرشاد" value={T.asked(d.guidance.asked)}><section className="card stack" aria-label="التوجيه والإرشاد">
          <h3 className="xf-dup">التوجيه والإرشاد</h3>
          <p className="small">في {lastDaysAr(d.guidance.days)}: سأل المساعد الذكي {timesObjAr(d.guidance.asked)}{d.guidance.unsure > 0 ? `، ولم يتأكد المساعد في ${countAr(d.guidance.unsure, 'إجابة واحدة', 'إجابتين', 'إجابات', 'إجابة')}` : ''}{d.guidance.confirmed > 0 ? `، وطلب التأكد من خبير ${timesObjAr(d.guidance.confirmed)}` : '، ولم يطلب التأكد من خبير'}.</p>
          {d.guidance.confirmed > 0 && <p className="small">طلب التأكد إشارة إلى أنه يحتاج متابعتك. ما يرسله إليك من أسئلته يصلك في طلب استشارة.</p>}
          <p className="muted small">المحادثة نفسها خاصة به ولا تظهر لك.</p>
        </section></PhoneRow>
      )}
      {d.commitments && <CoachCommitments c={d.commitments} />}
      {d.manager_rating && <CoachManagerRating list={d.manager_rating} />}
      {d.mentor && <MentorNudge pid={p.id} />}
      <PeerPending peer={d.peer} advisor={advisor} reload={changed} />
      </div>
      <aside className="xf-aside stack" tabIndex={0} aria-label="التقييم والملاحظات والتواصل">
        <FinalEval pid={p.id} f={d.final} advisor={'final_decider' in d ? !!d.final_decider && !!d.can?.final_edit : advisor && d.can?.final_edit !== false} reload={changed} />
        {/* ملف المشارك لمستشار دفعته: أعلامه وملاحظاته من المصدر نفسه الذي تقرؤه الإدارة، وله أن يضيف ملاحظته ويعدّلها */}
        {advisor && <AdvisorNotes pid={id} flags={d.flags} list={d.observations} reload={load} canAdd={d.can?.observe !== false} />}
        <ContactCard p={p} actsAt={actsAt} />
      </aside>
      </div>
      {answers && advisor && <ExpertAnswers participant={p} onClose={() => setAnswers(false)} />}
    </div>
  );
}

// التزامات ما بعد الورش للمستشار (تصور المرحلة 3 §5.2): من طبّق ومن لم يطبق ومن ينتظر، لاختيار حديث الجلسة
function CoachCommitments({ c }) {
  const groups = [['طبّق', c.applied], ['لم يطبق', c.not_applied], ['ينتظر المراجعة', c.pending]].filter(([, l]) => l.length);
  if (!groups.length) return null;
  return (
    <PhoneRow id="commitments" title="الالتزامات بعد الورش" value={T.applied(c.applied.length, groups.reduce((n, [, l]) => n + l.length, 0))}><section className="card stack" aria-label="الالتزامات بعد الورش">
      <h3 className="xf-dup">الالتزامات بعد الورش</h3>
      {groups.map(([title, list]) => (
        <div key={title} className="stack">
          <b className="small">{title} ({list.length})</b>
          <ul className="small">
            {list.map((x) => <li key={x.id}>«{x.action}»{x.session ? ` · ${x.session}` : ''}{x.outcome_ar ? ` · ${x.outcome_ar}` : ''}{x.learned ? `: ${x.learned}` : ''}</li>)}
          </ul>
        </div>
      ))}
    </section></PhoneRow>
  );
}

// فقرات تقدير خانة المدير بنصها وإجاباتها وما كتبه، للمستشار وحده (تصور المرحلة 3، القرار 4)
function CoachManagerRating({ list }) {
  return (
    <PhoneRow id="manager" title="تقدير المدير" value={T.phases(list.map((r) => r.phase))}><section className="card stack" aria-label="تقدير المدير">
      <h3 className="xf-dup">تقدير المدير</h3>
      {list.map((r) => (
        <div key={r.phase} className="stack">
          <b className="small">{r.phase === 'pre' ? 'قبل البرنامج' : 'بعد البرنامج'}{r.contact_ar ? ` · يرى عمله ${r.contact_ar}` : ''}</b>
          <ul className="small">
            {r.items.map((x, i) => <li key={i}>{x.text}: {x.now}{x.before ? ` (قبل: ${x.before})` : ''}</li>)}
          </ul>
          {r.idea && (
            <div data-testid="manager-idea">
              <p className="small muted">{COACH_OPEN_AR.label}</p>
              <p style={{ whiteSpace: 'pre-line' }}>«{r.idea}»</p>
              <p className="small muted">ناقش الفكرة بكلماتك ولا تنسبها إلى أحد. ولا تدخل في حساب التقييم الختامي.</p>
            </div>
          )}
        </div>
      ))}
    </section></PhoneRow>
  );
}

// هيكل ملف المشارك أثناء التحميل (R8/H15): رأس الملف ثم بطاقاته، بدل دائرة في صفحة فارغة
function FileSkeleton() {
  return (
    <div className="page wide" aria-busy="true" aria-label="جارٍ تحميل ملف المشارك">
      <div className="skel-hero"><Skel h={14} w="18%" /><Skel h={28} w="45%" /><Skel h={14} w="30%" /></div>
      {[0, 1, 2].map((i) => <div key={i} className="card"><Skel h={18} w="35%" /><Skel h={12} style={{ marginTop: 10 }} /><Skel h={12} w="75%" style={{ marginTop: 6 }} /></div>)}
    </div>
  );
}
