// ════════════════════════════════════════════════════════════════
// وثيقة المبادرة
// ════════════════════════════════════════════════════════════════
// فصول الوثيقة هي نماذجك التعليمية نفسها، تفتحها من هنا أو من المكتبة
// فتجد العمل ذاته. الصفحة تجمعها، وتفحص اتساقها، وتقدّمها إلى المستشار، وتصدر
// الوثيقة الاحترافية للطباعة. لا محتوى يُكتب مرتين.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import Ico from '../Ico.jsx';
import FirstOpen from '../FirstOpen.jsx';
import { usePhone } from '../layers.js';
import { CONTACT } from '../../../src/config/constants.js';
import { isPastDay, RESUBMIT_OVERDUE } from '../labels.js';
import { guideNarrow, initiativeGuide } from '../initiative-guide.js';
import { call } from '../api.js';
import CardReopenRequest from './CardReopenRequest.jsx';
import { DIMENSIONS, dimOf, DOC_RETURNED_AR, fmtPct, levelOf, PANEL_ADVISORY_AR, PANEL_PARTICIPANT_AR, PROGRESS_TERMS_AR } from '../labels.js';
import { ModelView } from './Models.jsx';
import ChapterNav from '../ChapterNav.jsx';
import Tracking from './Tracking.jsx';
import Discovery from './Discovery.jsx';
import { CHECK_CHAPTERS, stuckSignals } from '../../../supabase/functions/leaders-api/stuck.js';
import { GuidanceButton } from './Guidance.jsx';
import { askContext, fieldContext, openConsult, useConsultNews, useConsultReady, useConsultSpot } from '../consult.js';
import { CONSULT_TEXT } from '../../../supabase/functions/leaders-api/labels.js';
import { AssistantContext, AssistantDrawer, GateLine, useAssistantAccess } from './Assistant.jsx';
import { CHANGE_REQUEST_AR, dueLineAr, SUMMARY_CHAPTER } from '../../../supabase/functions/leaders-api/capstone-change-request.js';
import { AUTHENTICITY_AR, CARD_WAIT_LINE_AR, cardPasses, cardStartLineAr, cardStartTitleAr, cardWaitTitleAr, dateAr, MAX_REVISIONS, PRIORITY_WEIGHT, returnedBy, RUBRIC_MAX, SPONSOR_EXPIRED_PARTICIPANT_AR } from '../../../supabase/functions/leaders-api/capstone.js';
import { CAPSTONE_UNDER_REVIEW_AR, CAPSTONE_WITHDRAW_AR, doerAr, markProvisional, revisionRoundAr, REVISIONS_SPENT_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { CARD_NEXT_AR, DOC_ACTIONS_GLOSSARY_AR, DOC_TERMS_AR, TERMS } from '../../../supabase/functions/leaders-api/labels.js';
import { docDownloadAr, WORKING_DOWNLOAD_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { caseStatus } from '../../../supabase/functions/leaders-api/business-case.js';
import { ANNEX_AR, annexOpenItems } from '../../../supabase/functions/leaders-api/capstone-annexes.js';
import { CORE_UPDATE_AR, REASON_MIN } from '../../../supabase/functions/leaders-api/capstone-core-update.js';
import { JOURNEY_AR, TREND_AR } from '../../../supabase/functions/leaders-api/capstone-journey.js';
import { LEADER_GROWTH_AR, SELF_AR } from '../../../supabase/functions/leaders-api/doc-loop.js';
import { RubricLevels } from '../../../shared/ui/RubricLevels.jsx';
import { exampleDoc, examplesFor } from '../guide.js';
import { isoLtr, POPUP_BLOCKED } from '../ui.jsx';
import { downloadDoneAr, downloadErrorAr, isIOS } from '../../../src/lib/brand/download-errors.js';
import { bookRef, continueOf, Meaning, Spine } from './InitiativeMap.jsx';
import SummaryChapter from './SummaryChapter.jsx';
import { trackManifest } from '../../../supabase/functions/leaders-api/track-manifest.js';
import { beforeSubmit, completenessAr, continueAr, docCompleteness, docProgress, docRoleAr, docScoreAr, DOC_READY_AR, progressAr, READINESS_NOT_QUALITY_AR, readinessShown } from '../../../supabase/functions/leaders-api/doc-summary.js';
import { cardNextVisible, initiativeTracks, sponsorStepOn, workDaysAr } from '../../../supabase/functions/leaders-api/capstone-stage.js';
import { APPEAL_REPLY_DAYS } from '../../../supabase/functions/leaders-api/grade-wait.js';
import { afterOf, chapterCheckGroups, chapterState, checkDetailAr, LENS, readinessQuestions, recentChanges, unitsFor, whereOf } from '../../../supabase/content/initiative-guide/v1/spine.js';
import SharePanel, { ShareCard, Toggle, unreadNotesAr, unreadNotesOf } from './Share.jsx';
import PlanFromInitiative from './PlanFromInitiative.jsx';
import { DOC_QR_AR } from '../../../supabase/functions/leaders-api/labels.js';
import Visuals, { VisualsCard } from './Visuals.jsx';
import { Annotated, TermLevels } from '../Term.jsx';
import { flagsOf } from '../features.js';
import { CalmFacade } from '../calm.jsx';
import { deadlineAr, docAct, docHead, requestedChapters } from '../doc-step.js';
import { revealIn, Row, RowLink, StepHead } from '../step.jsx';
import { countAr } from '../../../supabase/functions/leaders-api/labels.js';
import { toolForChapter } from '../tool-reader.js';
import { useHistoryLayer } from '../history-layer.js';


// من قرر بالدور وحده (doerAr): «فريق البرنامج» حين قررت الإدارة. والانتظار محايد لا يسمي من ينتظر (قرار المالك 2026-11-30)
// ما قبل التسليم يقوله رأس الصفحة (docHead)، وهذا لما بعده
const TRACK_DUE_AR = { needs: 'تحتاج منك إجراء', due: 'تحديثها مستحق' };
// مبادرة برنامجه السابق: سطر باسمها يُقرأ حين يُفتح، إلى أن تنقضي مدة متابعتها
function PreviousTracking({ x, owner }) {
  const [open, setOpen] = useState(false);
  const [due, setDue] = useState(x.due);
  return (
    <Row id={`tracking-${x.archive_id}`} data-testid="previous-tracking" title="متابعة مبادرتك السابقة" value={due ? TRACK_DUE_AR[due] : null} open={open} onToggle={(e) => { if (e.target === e.currentTarget) setOpen(e.currentTarget.open); }}>
      <p><b>{x.title}</b></p>
      {open && <Tracking owner={owner} archive={x.archive_id} onDue={setDue} />}
    </Row>
  );
}
const CARD_GATE_TITLE = { waiting: cardWaitTitleAr, returned: (by) => `أعاد ${doerAr(by)} بطاقة مبادرتك` };
// إغلاق بطاقة التوجيه راحة عرض لكل مشارك في جهازه (لا حالة رحلة)، فلا تعود الإشارة نفسها بعد «ليس الآن»
const DISMISS_KEY = 'mi_leaders_stuck_dismissed';
const readDismissed = () => { try { return JSON.parse(localStorage.getItem(DISMISS_KEY) || '[]'); } catch { return []; } };
const saveDismissed = (list) => { try { localStorage.setItem(DISMISS_KEY, JSON.stringify(list.slice(-50))); } catch { /* تخزين محجوب: تبقى في الجلسة */ } };

// «جديد في مستواك» من القاعدة (participant_new_items): ما أضافه مسار جديد اعتمده المستشار، حتى يفتحه المشارك على أي جهاز.
// لا تخزين متصفح: الوسم حالة رحلة لا راحة عرض (بطاقة المسار، المرحلة 3)
export const freshOf = (sections) => (sections || []).filter((x) => x.new || x.new_fields?.length).map((x) => x.key);

// سطر العدسة: لماذا يأتي إطار أعمق من غيره. من مستوى المشارك في إطار كل فصل (sections[].level)، لا من مستوى ملخص
export function lensLine(sections) {
  const by = {};
  for (const s of sections || []) if (s.level && s.dimension) by[s.dimension] = s.level;
  const ds = DIMENSIONS.filter((x) => by[x.key]);
  if (new Set(ds.map((x) => by[x.key])).size < 2) return null;
  return `فصول كل إطار بعمق مستواك فيه: ${ds.map((x) => `${x.short} ${levelOf(by[x.key]).title}`).join('، ')}. لذلك يأتي بعضها مجمّعًا في وحدات وبعضها فصلًا فصلًا.`;
}

// مستوى المشارك في كل إطار لإحالة الكتاب: من بيان المسار، وإلا من مستوى إطار كل فصل كما يرسله الخادم (sections[].level)
export function bookLevels(d) {
  const m = manifestOf(d).levels;
  if (m) return m;
  const by = {};
  for (const s of d?.sections || []) if (s.level && s.dimension) by[s.dimension] = s.level;
  return Object.keys(by).length ? by : null;
}

// بيان المسار الواحد (track-manifest.js): الكثافة لا تُحسب من المستويات هنا. بلا مسار بعد: كثافة المتوسط
const manifestOf = (r) => trackManifest(r?.track_key, r?.profile?.dimension);

// «ما بقي على وثيقتك» (تقرير خبراء الوثيقة، المرحلة 2): القائمة الواحدة. تُطوى فيها قائمة المهام و«قبل التقديم» وبطاقة التعثر وفحوص
// الاتساق ولا يُحذف منها شيء: رأسها سبب المنع من الخادم (canSubmit) أو «جاهزة للتقديم» (head)، ثم إشارة التعثر (lead)، ثم المجموعات
// الثلاث من submitTasks في الخادم (يلزم، يحسّن، بعد التنفيذ)، ثم الفحوص كاملة مطوية (tail). ولكل بند قفز إلى فصله.
// بند الفحص يقفز إلى أول فصل يقرؤه الفحص (CHECK_CHAPTERS)، وبند النطاق إلى الملف
export function taskTarget(t, sections) {
  if (t.target === 'profile') return { kind: 'profile' };
  const keys = t.section ? [t.section] : CHECK_CHAPTERS[t.check] || [];
  const s = (sections || []).find((x) => keys.includes(x.key));
  return s ? { kind: 'section', id: s.id, title: s.title } : null;
}
const TASK_GROUPS = [['required', DOC_TERMS_AR.required], ['improve', DOC_TERMS_AR.improve], ['deferred', DOC_TERMS_AR.later]];
function TaskList({ tasks, sections, onOpen, onProfile, head = null, lead = null, tail = null }) {
  const groups = TASK_GROUPS.filter(([k]) => tasks?.[k]?.length);
  if (!groups.length && !head && !lead && !tail) return null;
  return (
    <section className="card cp-tasks" aria-labelledby="cp-tasks-h" data-testid="task-list">
      <h3 id="cp-tasks-h">{DOC_TERMS_AR.left}</h3>
      {head}
      {lead}
      {groups.map(([k, title]) => (
        <div key={k} data-group={k}>
          <p className="mf-group">{title}</p>
          <ul className="cp-checks">
            {tasks[k].map((t) => {
              const to = taskTarget(t, sections);
              return (
                <li key={t.key} className={k === 'required' ? 'no' : ''}>
                  <b>{t.title}</b>
                  {k === 'deferred' && <small>{t.opens_at ? `يُفتح ${dateAr(t.opens_at)}` : t.deferred_ar || 'يُفتح في الأسابيع الأخيرة'}</small>}
                  {t.detail && <small>{isoLtr(t.detail)}</small>}
                  {k !== 'deferred' && to?.kind === 'section' && <button type="button" className="link small" onClick={() => onOpen(to.id)}>افتح «{to.title}»</button>}
                  {to?.kind === 'profile' && <button type="button" className="link small" onClick={onProfile}>افتح ملفك</button>}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      {tail}
    </section>
  );
}

// قرار رمز التحقق في الوثيقة المعتمدة (المرحلة 33): مفتاح وسطر يشرح ما يُرى عند المسح، ومعطل حين يقرر فريق البرنامج
// أو قبل تجميد البصمة. القيمة الفعلية من الخادم (effectiveQr)، فلا يُحسب هنا شيء
export function QrOption({ state, onSaved }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const locked = state.forced || !state.available;
  const hint = state.forced ? `${DOC_QR_AR.forced}: ${state.qr ? DOC_QR_AR.owner_on : DOC_QR_AR.owner_off}` : !state.available ? DOC_QR_AR.unavailable : state.qr ? DOC_QR_AR.owner_on : DOC_QR_AR.owner_off;
  const change = async (qr) => {
    setBusy(true); setErr('');
    const r = await call('capstone.options', { qr }).catch((e) => ({ success: false, message: e.message }));
    setBusy(false);
    if (r?.success) onSaved(r.qr_state); else setErr(r?.message || '');
  };
  return (
    <div className="cp-qr" data-qr={state.qr ? 'on' : 'off'}>
      <Toggle on={state.qr} label={DOC_QR_AR.owner_label} hint={hint} disabled={busy || locked} onChange={change} />
      {err && <small className="bad" role="alert">{err}</small>}
    </div>
  );
}

const STATUS_CHIP = { draft: '', submitted: 'gold', returned: 'bad', accepted: 'gold', approved: 'ok' };
const FLOW = [['draft', 'بناء الفصول'], ['submitted', 'مراجعة المستشار'], ['accepted', 'تأييد الراعي'], ['approved', 'الاعتماد']];
// طور «تأييد الراعي» لمن له راعٍ وحده: بريد راعٍ في البطاقة أو حالة تأييد مسجلة
export const flowFor = (hasSponsor) => (hasSponsor ? FLOW : FLOW.filter(([k]) => k !== 'accepted'));

function Meter({ value, min }) {
  const r = 34, c = 2 * Math.PI * r;
  return (
    <div className={`cp-meter${value >= min ? ' ok' : ''}`} role="progressbar" aria-label={PROGRESS_TERMS_AR.readiness} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, value)} aria-valuetext={`${PROGRESS_TERMS_AR.readiness} ${fmtPct(value)}، يلزم ${fmtPct(min)}`}>
      <svg width="84" height="84" viewBox="0 0 84 84" aria-hidden="true">
        <circle cx="42" cy="42" r={r} className="bg" />
        <circle cx="42" cy="42" r={r} className="fg" strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(100, value) / 100)} />
      </svg>
      <b>{fmtPct(value)}</b>
      <small>{PROGRESS_TERMS_AR.readiness} · يلزم {fmtPct(min)}</small>
      {/* الجاهزية رقم ثانوي في الحلقة وحدها (المرحلة 2): كانت تتكرر في «قبل التقديم» */}
      <small className="cp-meter-note" data-testid="readiness-note">{READINESS_NOT_QUALITY_AR}</small>
    </div>
  );
}

// win: نافذة فُتحت متزامنة مع النقرة قبل أي انتظار، وإلا حجبها Safari (p-capstone-5). من يملك الوثيقة عند النقر
// (رابط الراعي) يتركها فتُفتح هنا متزامنة أيضًا
// keepReadiness: قراءة داخلية (الخبير) تبقي الجاهزية
// kind: 'working' ملف العمل الكامل، أو 'institutional' الوثيقة المؤسسية؛ المحجوبة تعيد { blocked, message }
// annex: ملحق المراجع بطلب صريح (المرحلة 21)، تمرره شاشة الخبير وحدها. دونه لا يُرسم ولو حملت الوثيقة الحقل
// appendix: false يطبع بلا ملحق «ما ينقص» (ملف نسخة محفوظة من لقطتها، المرحلة الرابعة)، وبلاه افتراض النوع كما كان
export async function openCapstoneDoc(doc, win = window.open('', '_blank'), { keepReadiness = false, kind = 'working', annex = false, appendix = undefined, pdf = null, stage = null } = {}) {
  // الرسم من مصدر واحد مع العرض داخل صفحة القرار (capstone-render.js)
  const [{ writeDocument }, { capstoneReport }] = await Promise.all([import('../../../src/lib/brand/doc.js'), import('../capstone-render.js')]);
  const r = await capstoneReport(doc, { keepReadiness, kind, annex, appendix, stage });
  if (r.blocked) { win?.close(); return r; }
  // pdf: تذكرة مربوطة ببصمة هذه الوثيقة من النقطة التي أعادتها، فيأخذ زر «تحميل PDF» المسار المتجهي ولو كانت معتمدة
  return writeDocument(win, r.meta, r.body, pdf ? { pdf: async () => pdf } : {});
}

// onHandbook: إحالة فصل إلى بابه في الكتاب؛ reopen: الفصل الذي يُفتح عند العودة من الكتاب
// تأكيد داخل الصفحة بدل نافذة المتصفح (كتأكيد «أعد من البداية» في شريط العرض): سطر بما يحدث، ثم زران
export function AskInline({ text, yes, busy, onYes, onNo, testid }) {
  return (
    <div className="row" role="alertdialog" aria-label={yes} data-testid={testid}>
      <span className="small">{text}</span>
      <button type="button" className="btn sm" disabled={busy} onClick={onYes}>{busy ? 'لحظة…' : yes}</button>
      <button type="button" className="btn ghost sm" disabled={busy} onClick={onNo}>تراجع</button>
    </div>
  );
}

// طلب تحديث الجوهر: سبب إلزامي، وطلب واحد معلق. يفتح الفصول نسخةَ عمل، ثم «أرسل التحديث للمراجعة» يقفلها ويضعه أمام المستشار.
// السطر هنا وحده في صفحة المبادرة، لا في كل فصل
function CoreUpdate({ state, onDone }) {
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  const run = async (action, body) => {
    setBusy(true); setErr('');
    const r = await call(action, body).catch((e) => ({ success: false, message: e.message }));
    setBusy(false);
    if (!r.success) { setErr(r.message); return null; }
    return r;
  };
  if (state.pending) return <p className="alert info small" role="status" data-testid="core-update-pending">{ok || CORE_UPDATE_AR.pending_line}</p>;
  if (state.editing) {
    return (
      <section className="card stack" data-testid="core-update-editing">
        <p className="small">{CORE_UPDATE_AR.editing_line}</p>
        {err && <p className="alert err small" role="alert">{err}</p>}
        {asking
          ? <AskInline text={CORE_UPDATE_AR.send_confirm} yes={CORE_UPDATE_AR.send} busy={busy} testid="core-update-ask" onNo={() => setAsking(false)}
            onYes={async () => { const r = await run('capstone.update-send'); if (r) { setAsking(false); setOk(CORE_UPDATE_AR.sent); onDone(r); } }} />
          : <div><button type="button" className="btn sm" onClick={() => setAsking(true)} data-testid="core-update-submit">{CORE_UPDATE_AR.send}</button></div>}
      </section>
    );
  }
  if (!state.can_request) return null;
  const start = async () => {
    const r = await run('capstone.update-request', { reason });
    if (r) { setOpen(false); setReason(''); onDone(r); }
  };
  return (
    <section className="card stack" data-testid="core-update">
      {!open ? <div><button type="button" className="btn ghost sm" onClick={() => setOpen(true)} data-testid="core-update-open">{CORE_UPDATE_AR.request}</button></div> : (<>
        <label htmlFor="core-reason">{CORE_UPDATE_AR.reason}</label>
        <textarea id="core-reason" className="input" rows={3} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
        {err && <p className="alert err small" role="alert">{err}</p>}
        <div className="row">
          <button type="button" className="btn sm" disabled={busy || [...reason.trim()].length < REASON_MIN} onClick={start} data-testid="core-update-send">{busy ? 'لحظة…' : CORE_UPDATE_AR.start}</button>
          <button type="button" className="btn ghost sm" disabled={busy} onClick={() => setOpen(false)}>إلغاء</button>
        </div>
      </>)}
    </section>
  );
}

// مرجع ثابت: يصعد إلى الرسالة حين تظهر، لا مع كل رسم للصفحة
const toCenter = (el) => el?.scrollIntoView?.({ block: 'center' });

export default function Capstone({ me, onEditProfile, onBack, onHandbook = null, reopen = null, onReopened = () => {} }) {
  const [d, setD] = useState(null);
  const [open, setOpen] = useState(null);
  const [askWithdraw, setAskWithdraw] = useState(false);
  // الملخص التنفيذي فصل بالحفظ التلقائي (SummaryChapter، المرحلة 2). هنا نصه كما حمّله الخادم أو اقتراحه من البطاقة،
  // يُحفظ عند التقديم إن بقي اقتراحًا لم يُحفظ (كما كان)
  const [summary, setSummary] = useState('');
  const [busy, setBusy] = useState('');
  const [pdfNote, setPdfNote] = useState('');
  // المشاركة برابط وملاحظات القراء (Share.jsx): ملخصها في الصفحة، ولوحتها تُفتح مكانها كالفصل
  const [shares, setShares] = useState(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [vizOpen, setVizOpen] = useState(false);
  // «المزيد» يبقى كما تركه حين يعود من المرئيات أو المشاركة، وسطر المتابعة يقول ما عليه وهو مطوي
  const [moreOpen, setMoreOpen] = useState(false);
  const [trackDue, setTrackDue] = useState(null);
  // ما يلزم يفتح سطر المتابعة ولا يغلقه: نتيجة الحفظ تُقرأ في مكانها
  const [trackOpen, setTrackOpen] = useState(false);
  const onTrackDue = useCallback((x) => { setTrackDue(x); if (x === 'needs') setTrackOpen(true); }, []);
  const [msg, setMsg] = useState(null);
  const [askSubmit, setAskSubmit] = useState(false);
  // إقرار الأصالة (المرحلة هـ): سطر واحد يُقَر قبل كل تقديم، ويُرسل مع الطلب
  const [attest, setAttest] = useState(false);
  // التقييم الذاتي الاختياري (المرحلة 5): يبدأ من تقديره المحفوظ مع آخر تقديم، ويُرسل مع التقديم وحده
  const [selfScores, setSelfScores] = useState(null);
  const [appealText, setAppealText] = useState('');
  const [askAppeal, setAskAppeal] = useState(false);
  // null: يُفتح وحده لمن لم يكتب شيئًا بعد. ومن كتب فصلًا تبقى وثيقته أمامه، والأسئلة في سطر
  const [discover, setDiscover] = useState(null);
  // درج «التوجيه والإرشاد» في الرأس: مدخل واحد، وبطاقة التعثر والفحوص تفتحه على سياقها (ask)
  const [ask, setAsk] = useState(null);
  const [gdOpen, setGdOpen] = useState(false);
  useEffect(() => { if (ask) setGdOpen(true); }, [ask]);
  // م2: المدخل الواحد «استشارة» مركّب، فتفتحه هذه المداخل بسياقها بدل درجيها، وبدونه يعمل درج «التوجيه والإرشاد» كما كان
  const consultOn = useConsultReady(), consultNews = useConsultNews();
  // الهاتف: شروح الصفحة في طي واحد «كيف تعمل هذه الصفحة؟» بدل ست طيات متفرقة (تدقيق الهاتف 2026-12-18)
  const phone = usePhone();
  const askAbout = (a) => { if (!openConsult({ context: askContext(a) })) setAsk(a); };
  const [dismissed, setDismissed] = useState(readDismissed);
  const [fresh, setFresh] = useState([]);
  // «اسأل المساعد» من الفصول: البوابة نفسها (guide.state)، ونص السؤال المملوء باسم الحقل وحده
  const access = useAssistantAccess(me);
  const [asst, setAsst] = useState(null);
  const assistant = { access, open: (text, at) => { if (!openConsult({ context: fieldContext(at?.chapter, at?.field), path: 'ai' })) setAsst({ text }); } };
  const load = () => call('capstone.get').then((r) => {
    setD(r);
    if (!r.success) return;
    setSummary(r.capstone.summary || (manifestOf(r).density.summary === 'auto' ? r.summary_draft || '' : ''));
    setFresh((f) => (f.length ? f : freshOf(r.sections)));
  });
  useEffect(() => { load(); call('capstone.shares').then(setShares).catch(() => {}); }, []);
  // فهرس صفحات الأدوات بلا متن (tools.index، تصور استقبال الأدوات v2، T3): حين تُظهَر الميزة يظهر في دليل الحقل زر الأداة التي تخدم الفصل
  const [tools, setTools] = useState([]);
  const toolsOn = flagsOf(me).tools;
  useEffect(() => { if (toolsOn && onHandbook) call('tools.index').then((r) => setTools(r?.success ? r.tools || [] : [])).catch(() => {}); }, [toolsOn, !!onHandbook]);
  // العودة من الكتاب تفتح الفصل الذي خرج منه المشارك
  useEffect(() => { if (reopen && d?.success) { setOpen(reopen); onReopened(); } }, [reopen, d]);
  // «استشارة» (ConsultLauncher): الفصل المفتوح سياق شريحة «عن:»، يراه المشارك في نص طلبه ويعدّله، ولا يُرسل منه شيء
  // الرجوع داخل الوثيقة (تدقيق الهاتف، الجولة 2): المرئيات والمشاركة والفصل المفتوح طبقة واحدة في سجل المتصفح، فزر الرجوع
  // يعيد إلى الوثيقة ولا يغادر «مبادرتي». الانتقال بين الفصول يستبدل المدخل ولا يكرره
  const layer = vizOpen ? 'viz' : shareOpen ? 'share' : open || null;
  useHistoryLayer('cp', layer, (v) => {
    setVizOpen(v === 'viz'); setShareOpen(v === 'share');
    const ch = v && v !== 'viz' && v !== 'share' ? v : null;
    if (open && !ch) load();
    setOpen(ch);
    window.scrollTo({ top: 0 });
  });
  const spotSec = open && open !== 'summary' && d?.success ? d.sections.find((x) => x.id === open) : null;
  useConsultSpot(spotSec?.title ? { view: 'capstone', kind: 'section', id: spotSec.id, title: spotSec.title, dimension: spotSec.dimension, n: d.sections.indexOf(spotSec) + 1 } : null);
  // الملخص خارج طلب تعديل بفصول محددة (summary_outside من الخادم): يُعرض ولا يُحفظ، كالفصل خارج النطاق
  const summaryLocked = d?.summary_outside === true;

  // حفظ الفصل المفتوح قبل الانتقال منه (ModelView يملؤه)، فلا يضيع تعديل ولا يسبق load() الحفظ
  const leaveRef = useRef(null);
  const go = (x) => { setOpen(x); load(); window.scrollTo({ top: 0 }); };
  // الفحوص المعروضة بكثافة الصفحة (manifestOf density.checks): المصدر الواحد لقائمة «ما بقي» وشارات الخط وما يظهر داخل الفصل،
  // فلا تعدّ شارة في الخط فحصًا لا تذكره القائمة ولا يجده المشارك في فصله
  const shownChecks = d?.success ? (manifestOf(d).density.checks === 'blocking' ? d.checks.filter((x) => x.blocking) : d.checks) : [];
  // «أنهيت ← التالي»: الفصل التالي غير المنتهي، و«أنهيت الوحدة» حين يكون آخر فصل في وحدته
  const chapterCtx = (id) => {
    const next = afterOf(d.sections, id);
    const unit = unitsFor(d.sections).find((u) => u.items.some((x) => x.id === id));
    return { where: whereOf(d.sections, id), nextId: next?.id || null, nextTitle: next?.title || '', unitLast: !!unit && unit.items.length > 1 && unit.items[unit.items.length - 1].id === id, onNext: (x) => go(x),
      // حقول أضافها مسار جديد في هذا الفصل («جديد في مستواك»)
      newFields: d.sections.find((x) => x.id === id)?.new_fields || [],
      // سلسلة ملاحظات الفصل (المرحلة 7): الفريق بصفته وحدها، والرد يعيد تحميل الوثيقة
      thread: d.sections.find((x) => x.id === id)?.thread || [], threadsReady: d.sections.find((x) => x.id === id)?.threads_ready === true, onThread: () => load(),
      // معيار الوثيقة داخل الفصل (المرحلة 2): أبعاد إطار الفصل بمرساة أعلى مستوى، مما يرسله الخادم في الفصل (sectionView.criteria)
      criteria: d.sections.find((x) => x.id === id)?.criteria || [], topLevel: d.rubric_levels?.[RUBRIC_MAX - 1] || '',
      // الفصل الختامي المؤجل للتأسيسي: مقفل حتى آخر أسبوعين من برنامجه، أو حتى اعتماد الوثيقة بلا نهاية معروفة (closingState في capstone.js)
      deferred: d.sections.find((x) => x.id === id)?.deferred ? d.sections.find((x) => x.id === id) : null,
      // ملاحظات التحسين داخل الفصل: ما تعدّه شارته في الخط بعينه، من الفحوص المعروضة نفسها (chapter-checks.js)
      checks: chapterCheckGroups(shownChecks, d.sections.find((x) => x.id === id), d.sections),
      // إحالة الفصل إلى الكتاب في رأسه (المرحلة 1ب): بمستوى المشارك، أو المثال المحلول حيث لا قسم يكفي (المرحلة 1أ)
      book: chapterBookNode(d.sections.find((x) => x.id === id)),
      // صفحة الأداة التي تخدم الفصل، تُفتح من دليل الحقل على بندها (T3)
      tool: chapterTool(d.sections.find((x) => x.id === id)) };
  };
  const leaveOpen = () => (leaveRef.current ? leaveRef.current() : true);
  const backFromChapter = () => { setOpen(null); load(); window.scrollTo({ top: 0 }); };
  // كل مخرج من الفصل (رابط الرجوع، وخط الوثيقة) يمر بحفظه الصريح كالسابق والتالي: ينتظره ثم ينتقل ويعيد التحميل بعده،
  // وفشله يبقي الفصل مفتوحًا وخطأ الحفظ ظاهرًا، فلا يضيع ما كُتب ولا تُعرض الوثيقة بحال قديمة
  const leaveThen = async (to) => { if ((await leaveOpen()) !== false) to(); };
  // إحالة الفصل إلى الكتاب بمستوى المشارك ونطاقه (تصور تنضيج الكتاب v3، المرحلة 1أ): حيث لا قسم في كتابه يكفي الفصل
  // يُعرض المثال المحلول الأقرب لقطاعه، ما لم يحجبه المالك أو كثافة الصفحة (كمثال بطاقة التعثر)
  const bookEx = d?.success && manifestOf(d).density.examples !== 'adjacent' && d.examples?.doc !== false
    ? examplesFor(me?.participant?.sector, d.examples?.sectors ?? null, d.examples?.context ?? null)[0] || null : null;
  // زر الإحالة في رأس الفصل، على الحاسوب والهاتف، لا في لوحة الفصول المطوية على الهاتف (تصور تنضيج الكتاب v3، المرحلة 1ب)
  const chapterBookNode = (sec) => {
    if (!sec || !d?.success) return null;
    const ref = onHandbook ? bookRef(sec, bookLevels(d), d.scope || null) : null;
    if (ref) return <button type="button" className="btn ghost sm ch-book" data-book-ref={ref.section_id} onClick={() => leaveThen(() => onHandbook(ref))}>اقرأ في الكتاب: {ref.look_for}</button>;
    if (bookEx) return <button type="button" className="btn ghost sm ch-book" data-book-ref="example" onClick={() => openCapstoneDoc(exampleDoc(bookEx))}>أرني مثالًا محلولًا لهذا الفصل</button>;
    return null;
  };
  const chapterTool = (sec) => {
    const t = sec && onHandbook ? toolForChapter(tools, sec.key) : null;
    return t ? { id: t.id, title: t.title, open: (anchor = 'how') => leaveThen(() => onHandbook({ tool_id: t.id, anchor, from: sec.title, chapter_id: sec.id })) } : null;
  };
  // حالة الملخص على الخط: مكتوب أو لم يبدأ، ومقفل خارج طلب التعديل
  const summaryNode = d?.success ? { state: summaryLocked ? 'locked' : d.capstone.summary ? 'done' : 'empty' } : null;
  if (open === 'summary' && d?.success) {
    const st = d.capstone.status;
    return (
      <div className="page">
        <SummaryChapter key="summary" initial={summary} editable={st === 'draft' || st === 'returned'} locked={summaryLocked} leaveRef={leaveRef}
          hint={manifestOf(d).density.summary === 'auto' && !d.capstone.summary ? 'اقترحناه لك من بطاقة مبادرتك. عدّله إن شئت، ويُحفظ تلقائيًا أثناء الكتابة.' : 'رسالتك إلى صاحب القرار في فقرة أو فقرتين: المشكلة، والحل، والقيمة، وما تطلبه.'}
          onBack={() => leaveThen(backFromChapter)}
          nav={<Spine sections={d.sections} checks={shownChecks} card={d.card} status={st} sponsor={sponsorStepOn(d)} current="summary" fresh={fresh} summary={summaryNode} onOpen={(x) => leaveThen(() => go(x))} onHandbook={onHandbook} />} />
      </div>
    );
  }
  if (open) {
    const cur = d?.success ? d.sections.find((x) => x.id === open) : null;
    return (
      <div className="page">
        <AssistantContext.Provider value={assistant}>
        <ModelView key={open} id={open} name={me.participant.full_name} owner={me.participant.id} backLabel="وثيقة مبادرتك" onBack={() => leaveThen(backFromChapter)} onPoints={() => {}}
          nav={d?.success ? <Spine sections={d.sections} checks={shownChecks} card={d.card} status={d.capstone.status} sponsor={sponsorStepOn(d)} current={open} fresh={fresh} summary={summaryNode} onOpen={(x) => leaveThen(() => go(x))} onHandbook={onHandbook} /> : null}
          chapter={d?.success ? { ...chapterCtx(open), compactNav: <ChapterNav compact sections={d.sections} current={open} done={chapterState(cur) === 'done'} onBeforeLeave={leaveOpen} onGo={go} onBack={backFromChapter} /> } : null} leaveRef={leaveRef} />
        {/* السابق والتالي بترتيب الفصول، أيًا كانت حال التقديم. الانتقال ينتظر حفظ الفصل صريحًا، وفشله يبقيه مكانه */}
        {d?.success && <ChapterNav sections={d.sections} current={open} done={chapterState(cur) === 'done'} onBeforeLeave={leaveOpen} onGo={go} onBack={backFromChapter} />}
        </AssistantContext.Provider>
        <AssistantDrawer open={!!asst} initialText={asst?.text || ''} onClose={() => setAsst(null)} />
      </div>
    );
  }
  // قابلية التحرير تُحسب قبل العودات المبكرة لتصل إلى اللوحة المرئية (زر «افتح الفصل» حين يُتاح التعديل وحده)
  const vizStatus = d?.success ? d.capstone?.status : null;
  const editable = vizStatus === 'draft' || vizStatus === 'returned';
  if (vizOpen && d?.success) {
    return <div className="page"><Visuals initiative={d.initiative} sections={d.sections} editable={editable} status={vizStatus} onBack={() => setVizOpen(false)} onOpenChapter={(id) => { setVizOpen(false); setOpen(id); window.scrollTo({ top: 0 }); }} /></div>;
  }
  if (shareOpen && d?.success) {
    return <div className="page"><SharePanel initiative={d.initiative} sections={d.sections} onBack={() => setShareOpen(false)} onChanged={setShares} /></div>;
  }
  if (!d) return <div className="center-load"><div className="spinner" /></div>;
  // سبب القفل ظاهر بصيغة معلومة لا خطأ: الوثيقة تُفتح بعد اعتماد المسار (build في capstone.ts، code: locked)
  if (!d.success) return <div className="page narrow"><div className={`alert ${d.code === 'locked' ? 'info' : 'err'}`} role="status" data-locked={d.code === 'locked' || undefined}>{d.message}</div></div>;

  const c = d.capstone;
  // طلب تعديل بفصول محددة: ما خارجه لا يُقترح فتحه للتعديل (إشارة التعثر وأسئلة الجاهزية وقائمة المهام)، ويُقرأ من الخط وحده
  const openSecs = d.change_request?.scope === 'chapters' ? d.sections.filter((s) => !s.outside) : d.sections;
  // بطاقة الملاحظات تحمل الطلب في مكان تذييلها العام، فتكون التعليمات في موضع واحد
  const reqInline = c.status === 'returned' && !c.stage?.self_resubmit && (returnedBy(c) === 'sponsor' || !!c.review);
  // مرحلة الراعي لا تظهر إلا ببرنامج أبقى تأييده (قرار المالك 2026-12-02: الاعتماد للمستشار أو الخبير وحده)
  const hasSponsor = sponsorStepOn(d);
  const flow = flowFor(hasSponsor);
  // بلا راعٍ: «مقبولة» تُعرض في طور المراجعة نفسه
  // حالة الوثيقة من المصدر الواحد (capstoneStage في الخادم): الشارة والشريط والسطر والمهلة. بلا راعٍ: ثلاث مراحل
  const stage = c.stage || null;
  const steps = !hasSponsor && stage ? stage.steps.map((x) => [x.key, x.title]) : flow;
  const step = !hasSponsor && stage ? stage.step : c.status === 'returned' ? 0 : Math.max(0, flow.findIndex(([k]) => k === (!hasSponsor && c.status === 'accepted' ? 'submitted' : c.status)));
  // نموذج التقدم الواحد (doc-summary.js docProgress): المقام والمنتهي و«مكتمل، لم تُنهه»، فلا يقول الرأس رقمًا والخط غيره
  const progress = docProgress(d.sections);
  // اكتمال الوثيقة (قرار المالك 2026-12-09): بعد القرار، أو حين يدخل الختاميان المقام، يقول ما كُتب من بنودها كلها
  const completeness = docCompleteness(d.sections, { status: c.status });
  // «قبل التقديم» (توحيد التقدم، المرحلة 4): ما بقي بأسمائه بقاعدة الخادم، والجاهزية رقم ثانوي لا يقيس الجودة
  // و«بقي» يعد الفصول المفتوحة وحدها: في طلب تعديل بفصول محددة لا يُطلب ما خارجه (openSecs)
  const before = beforeSubmit({ ...d, sections: openSecs });
  const failing = d.checks.filter((x) => !x.ok);
  // كثافة الصفحة بملف التعريف (track-manifest.js من lens.json)، لا بمستوى ملخص
  const den = manifestOf(d).density;
  // أسئلة صاحب القرار بمستواك في الأثر من بطاقة المسار (slices.json)، متسقة مع أسئلة الجاهزية الثلاثة
  const caseQ = manifestOf(d).card?.support.case.questions || {};
  const checksTitle = den.checks === 'blocking' ? `ما يلزم ${DOC_TERMS_AR.before}` : DOC_TERMS_AR.checks;
  const checksHint = den.checks === 'blocking' ? 'هذه وحدها تمنع تقديم الوثيقة، وكل منها يظهر داخل فصله حين تفتحه.' : 'يفحص النظام اتساق الفصول كلما فتحت الصفحة، وكل فحص مفتوح يظهر داخل فصله حين تفتحه.';
  const failingShown = shownChecks.filter((x) => !x.ok).length;
  // قائمة الفحوص الواحدة: في ذيل «ما بقي على وثيقتك» قبل التقديم، وبطاقة بعده
  const checksList = (
    <ul className="cp-checks">
      {shownChecks.map((x) => {
        const ch = !x.ok && editable ? d.sections.find((sec) => (CHECK_CHAPTERS[x.key] || []).includes(sec.key)) : null;
        return (
          <li key={x.key} className={x.ok ? 'ok' : 'no'}><b><Annotated text={x.title} />{x.blocking && <span className="chip bad"> إلزامي</span>}</b>{x.blocking && !x.ok && <small>لا تُقدَّم الوثيقة قبله.</small>}{checkDetailAr(x.detail) && <small>{isoLtr(checkDetailAr(x.detail))}</small>}
            {ch && <button type="button" className="link small" onClick={() => askAbout({ chapterTitle: ch.title, detail: x.title, dimension: ch.dimension, from: 'check' })}>{consultOn ? CONSULT_TEXT.entry.button : 'اسأل خبيرًا'}</button>}
          </li>
        );
      })}
      {!shownChecks.length && <li className="muted">تظهر الفحوص حين تملأ الفصول.</li>}
    </ul>
  );
  // القاعدة الواحدة من الخادم (cardGate عبر card.ok): في دفعة with_document تمر البطاقة المسلَّمة قبل اعتمادها
  const cardOk = cardPasses(d.card);
  const recent = recentChanges(d.sections);

  // الفصل (والملخص التنفيذي فصلًا) يُفتح والصفحة قائمة خلفه، ثم تُحمَّل من جديد عند الرجوع
  const openSection = async (id) => {
    setOpen(id);
    // الفصل يبدأ من أعلاه كالتنقل بين الفصول (go): خط الوثيقة أسفل الصفحة على الهاتف، فبلا هذا يفتح الفصل وعنوانه تحت شريط «الفصل n من N»
    window.scrollTo({ top: 0 });
    // فتح فصل جديد في مستواك يعلّمه مرئيًا (ومعه حقوله الجديدة)
    const sec = d.sections.find((x) => x.id === id);
    if (sec && (sec.new || sec.new_fields?.length)) call('track.seen', { kind: 'chapter', keys: [sec.key] }).catch(() => {});
  };
  // جولات التحسين الباقية من إعداد البرنامج (c.max_revisions، والافتراض MAX_REVISIONS) بعد طرح ما استُهلك (c.revisions)
  const leftRounds = Math.max(0, (c.max_revisions ?? MAX_REVISIONS) - (c.revisions || 0));
  const submitAskText = `تُقدَّم الوثيقة إلى المستشار، وتُقفل فصولها حتى تعود إليك. ${leftRounds ? revisionRoundAr(leftRounds) : REVISIONS_SPENT_AR} متابعة؟`;
  // التأكيد داخل الصفحة (AskInline) بدل نافذة المتصفح
  const submit = async () => {
    setAskSubmit(false);
    setBusy('submit'); setMsg(null);
    // الملخص يُحفظ قبل التقديم، وتعذّر حفظه يوقف التقديم ويبقي ما كُتب: لا تُقدَّم الوثيقة بملخص قديم
    if (!summaryLocked && summary !== (c.summary || '')) {
      const sv = await call('capstone.summary', { summary });
      if (!sv.success) { setBusy(''); return setMsg({ err: sv.message || 'تعذّر حفظ الملخص، فلم تُقدَّم الوثيقة. حاول مرة أخرى' }); }
    }
    const mine = selfScores ?? d.self?.scores ?? null;
    const r = await call('capstone.submit', { attest, ...(d.self_assessment && mine && Object.keys(mine).length ? { self_scores: mine } : {}) });
    setBusy('');
    if (!r.success) return setMsg({ err: r.message });
    setD(r);
    // notified.reviewer من الخادم: لا يُوعد ببريد المستشار إن لم يصل إشعار التقديم إلى مراجع
    setMsg({ ok: 'قُدّمت الوثيقة للمراجعة. يصلك بريد بالقرار.', submitted: true });
  };
  // إعادة التقديم الواحدة والتظلم (المرحلة هـ): الحق والمهلة من الخادم (pass)، والواجهة لا تعيد القاعدة
  const resubmit = async () => {
    setBusy('resubmit'); setMsg(null);
    const r = await call('capstone.resubmit');
    setBusy('');
    if (!r.success) return setMsg({ err: r.message });
    setD(r); setMsg({ ok: 'عادت الوثيقة إليك. حسّنها وأعد تقديمها قبل المهلة.' });
  };
  const sendAppeal = async () => {
    setBusy('appeal'); setMsg(null);
    const r = await call('capstone.appeal', { reason: appealText });
    setBusy('');
    if (!r.success) return setMsg({ err: r.message });
    setD(r); setAskAppeal(false); setAppealText(''); setMsg({ ok: `وصل تظلمك إلى فريق البرنامج. ${APPEAL_WHEN_AR}، ببريد.` });
  };
  // سحب التقديم للتعديل قبل بدء المراجعة (can_withdraw من الخادم): لا يُحسب من جولات التحسين
  const withdraw = async () => {
    setBusy('withdraw'); setMsg(null);
    const r = await call('capstone.withdraw');
    setBusy('');
    if (!r.success) return setMsg({ err: r.message });
    setD(r);
    setMsg({ ok: CAPSTONE_WITHDRAW_AR.done });
  };
  // ملف PDF لكل نسخة بزرها (قرار المالك 2026-11-25): يُبنى من وثيقة الخادم لحظة الطلب، فيعكس آخر ما كُتب، والمعتمدة من لقطتها.
  // متجهي من الخادم حين يتاح (r.pdf)، وإلا في المتصفح (pdf.js downloadBest). التقدم يظهر في الزر نفسه
  // المرحلة 5: النجاح يبقى ظاهرًا، والخطأ بسببه (downloadErrorAr)، والمرسومة بعد تعذّر المولّد مسمّاة، وiOS بنافذة مفتوحة مع النقرة
  const downloadPdfNow = async (kind = 'working') => {
    const ios = isIOS();
    const win = ios ? window.open('', '_blank') : null;
    setBusy(kind === 'institutional' ? 'pdf-inst' : 'pdf'); setMsg(null); setPdfNote('لحظة…');
    const r = await call('capstone.doc');
    if (!r.success) { win?.close(); setBusy(''); setPdfNote(''); return setMsg({ err: r.message, download: true }); }
    try {
      const [{ withoutReadiness }, { renderInitiative }, { downloadBest }, { stampByStage }] = await Promise.all([import('../../../src/lib/brand/capstone.js'), import('../../../src/lib/brand/institutional.js'), import('../../../src/lib/brand/pdf.js'), import('../../../src/lib/brand/stage-stamp.js')]);
      // ختم الملف واسمه من حالة الوثيقة (capstoneStage): لا تنزل نسخة مقدَّمة مختومة «مسودة»
      const out = stampByStage(renderInitiative(withoutReadiness(r.doc), kind), c.stage);
      if (out.blocked) { win?.close(); setBusy(''); setPdfNote(''); return setMsg({ err: out.message, download: true }); }
      const how = await downloadBest(out.meta, out.body, { server: r.pdf, onProgress: setPdfNote, win });
      setMsg({ ok: downloadDoneAr(how, !!r.pdf?.url, ios), download: true });
    } catch (e) {
      console.error(e);
      win?.close();
      setMsg({ err: downloadErrorAr(e), download: true });
    }
    setBusy(''); setPdfNote('');
  };
  const view = async (kind = 'working') => {
    const win = window.open('', '_blank');   // متزامنة مع النقرة حتى لا يحجبها المتصفح، ثم تُملأ بعد رد الخادم
    setBusy(kind === 'institutional' ? 'inst' : 'doc'); setMsg(null);
    const r = await call('capstone.doc');
    setBusy('');
    if (!r.success) { win?.close(); return setMsg({ err: r.message }); }
    const ok = await openCapstoneDoc(r.doc, win, { kind, pdf: r.pdf, stage: c.stage });
    if (ok?.blocked) return setMsg({ err: ok.message });
    if (!ok) setMsg({ err: POPUP_BLOCKED });
  };

  // إشارات التعثر (4د): أعلاها أولوية وحدها، بثلاثة خيارات، تُشتق مما يرسله الخادم (stuck.js). موضعها تحت رأس الصفحة
  const stuckNode = () => {
    if (!editable) return null;
    const sig = stuckSignals({ sections: d.sections, checks: d.checks, card: d.card }).find((x) => !dismissed.includes(x.key) && !x.chapter?.outside);
    if (!sig) return null;
    const ex = den.examples !== 'adjacent' && d.examples?.doc !== false ? examplesFor(me?.participant?.sector, d.examples?.sectors ?? null, d.examples?.context ?? null)[0] : null;
    return (
      <section className="stuck cp-stuck" aria-labelledby="stuck-h" data-stuck={sig.kind}>
        <h3 id="stuck-h">تحتاج توجيهًا؟</h3>
        <p><b>{sig.title}</b>{sig.detail && <small className="muted"> {isoLtr(sig.detail)}</small>}</p>
        <div className="row">
          <button type="button" className="btn gold sm" onClick={() => openSection(sig.chapter.id)}>افتح «{sig.chapter.title}»</button>
          {ex && <button type="button" className="btn ghost sm" onClick={() => openCapstoneDoc(exampleDoc(ex))}>اعرض المثال</button>}
          <button type="button" className="btn ghost sm" onClick={() => askAbout({ chapterTitle: sig.chapter.title, detail: sig.kind === 'check' ? sig.title : null, dimension: sig.chapter.dimension })}>{consultOn ? CONSULT_TEXT.entry.button : 'اطلب استشارة خبير'}</button>
          <button type="button" className="link small" onClick={() => { const n = [...dismissed, sig.key]; setDismissed(n); saveDismissed(n); }}>ليس الآن</button>
        </div>
      </section>
    );
  };
  // زر التقديم والإجراء اللاصق على الهاتف بقاعدة واحدة: جاهزة بلا إقرار تنقل التركيز إلى الإقرار، وجاهزة تفتح التأكيد،
  // وغير جاهزة تنتقل إلى رأس «ما بقي على وثيقتك» حيث سبب المنع
  const trySubmit = () => {
    if (d.can_submit && !attest) { setMsg({ err: 'أكّد الإقرار أولًا', attest: true }); const a = document.getElementById('cp-attest'); a?.scrollIntoView?.({ block: 'center' }); a?.focus(); }
    else if (d.can_submit) { setAskSubmit(true); document.getElementById('cp-act')?.scrollIntoView?.({ behavior: 'smooth', block: 'center' }); }
    else revealIn('[data-row="tasks"]', { focus: '#cp-submit-why' });
  };
  // الفعل الواحد في الصفحة (doc-step.js): الفصل التالي من مصدر الخط نفسه (continueOf)، والجاهزية من الخادم (can_submit)
  const nextSec = editable ? continueOf(d.sections) : null;
  // موعد إعادة التقديم انقضى: سطر تأخر، والإجراء الرئيس طلب تمديد عبر بريد البرنامج (المسار القائم، بلا نقطة خادم جديدة)
  const overdueDay = (stage ? (stage.returned || stage.self_resubmit) && stage.deadline : c.status === 'returned' && d.resubmit_until) || null;
  const overdue = !!overdueDay && isPastDay(overdueDay);
  const extendHref = `mailto:${CONTACT.email}?subject=${encodeURIComponent(`${RESUBMIT_OVERDUE.ask}: ${d.initiative || ''}`)}`;
  const requested = c.status === 'returned' ? requestedChapters(d.change_request, d.sections, c.review?.reviewed_at) : [];
  const act = docAct({ editable, overdue, canSubmit: d.can_submit, next: nextSec, requested, returned: c.status === 'returned' });
  const head = docHead({ c, act, next: nextSec, canSubmit: d.can_submit, card: d.card, sections: d.sections });
  const submitting = act?.kind === 'submit';
  // الإقرار والتقديم يظهران حين يكونان الخطوة، أو حين يتاح التقديم والخطوة غيره، فلا يغيب حق التقديم
  const canAct = editable && (submitting || d.can_submit);
  const submitLabel = c.status === 'returned' ? 'أعد تقديم الوثيقة' : 'قدّم الوثيقة إلى المستشار';
  // المهلة فوق الزر بيومها وعاقبتها: للمعادة ولمن فتحها بنفسه، ولا تُطوى
  const deadline = c.status === 'returned' && !overdue ? deadlineAr({ deadline: stage?.deadline, zeroAfter: d.resubmit_until }) : '';
  const requiredN = d.tasks ? d.tasks.required.length : before.left.length;
  const improveN = d.tasks?.improve.length || 0;
  const hasTasks = requiredN > 0 || improveN > 0 || !!d.tasks?.deferred.length;
  const stuckNow = stuckNode();

  const glossaryNode = (
    //  «ماذا تعني هذه الحالات؟» (المرحلة 4، P6): الإعادة والتعديل وإعادة التقديم والسحب والتحديث والتظلم بسطر لكل منها، من مصدر واحد 
          <details className="cp-glossary" data-testid="cp-glossary">
            <summary>{DOC_ACTIONS_GLOSSARY_AR.title}</summary>
            <dl>{DOC_ACTIONS_GLOSSARY_AR.items.map(([k, t, line]) => <div key={k}><dt>{t}</dt><dd>{line}</dd></div>)}</dl>
          </details>
  );
  const rubricNode = (
          <details className="card cp-rubric" data-testid="doc-rubric">
            <summary>كيف تُقيَّم الوثيقة</summary>
            {den.rubric === 'lines4' ? <>
              <p className="muted small">ما يُنتظر منك في وثيقتك:</p>
              <ul>{LENS.density.rubric_lines.map((x) => <li key={x}><small>{x}</small></li>)}</ul>
            </> : <>
            <p className="muted small">{d.rubric.length} أبعاد، كل بُعد من 1 إلى {RUBRIC_MAX}. {d.track?.priority ? `أبعاد الإطار ذي الأولوية في مسارك (${dimOf(d.track.priority).short}) وزنها ×${PRIORITY_WEIGHT}.` : 'مستوياتك في الأطر الثلاثة متساوية، فكل الأبعاد بوزن واحد.'} {d.pass?.formula === 2 ? 'درجة الوثيقة مستقلة، ولا تدخل أوزان المنصة.' : <>الدرجة مكوّن «المشروع» في التقييم الختامي {d.project_weight != null ? `بوزن ${fmtPct(d.project_weight)}` : 'بوزنه المعلن في برنامجك'}، ومنه قرار الشهادة.</>}</p>
            <ul>{d.rubric.map((r) => <li key={r.key}><b>{r.title}{den.rubric === 'weighted' && d.track?.priority === r.dimension ? ` · ×${PRIORITY_WEIGHT}` : ''}</b><small>{r.anchors[3]}</small></li>)}</ul>
            </>}
            {/* المعيار المعلن من اليوم الأول (المرحلة هـ): كل معيار بمستوياته السلوكية الأربعة كما يقيّم بها المراجع */}
            {d.pass?.formula === 2 && <p className="small" data-testid="doc-threshold">درجة الوثيقة مستقلة من 100، وتجتاز بها حين تبلغ {d.pass.threshold} مع إتمام أيام التدريب.</p>}
            <div className="cp-rubric-levels">{d.rubric.map((r) => (
              <div key={r.key} data-testid="rubric-criterion"><b>{r.title}</b>
                <ol>{(r.anchors || []).map((a, i) => <li key={i}><small><b>{d.rubric_levels?.[i] || i + 1}:</b> {a}</small></li>)}</ol>
              </div>
            ))}</div>
          </details>
  );

  const charter = d.sections.find((s) => s.key === 'initiative-charter');
  // اكتشاف المبادرة (4ج): قبل البطاقة وحدها، حين لا اسم للمبادرة ولم تُسلَّم البطاقة بعد. ناتجه مسودة البطاقة نفسها.
  // أسئلة متتابعة، سؤال في كل شاشة، فتأخذ الصفحة كلها حتى تُحفظ المسودة أو يقول المشارك إن لديه مبادرة
  const canDiscover = editable && !d.initiative && !!charter && (!d.card || d.card.state === 'none');
  if (canDiscover && (discover ?? d.sections.every((s) => chapterState(s) === 'empty'))) {
    return (
      <TermLevels.Provider value={manifestOf(d).levels}>
        <div className="page capstone" data-tour="capstone-sections">
          <Discovery level={charter.level} charterId={charter.id} onSkip={() => { setDiscover(false); openSection(charter.id); }} onDone={() => { setDiscover(false); openSection(charter.id); }}
            consult={consultOn ? <button type="button" className="link calm-consult" aria-haspopup="dialog" data-consult-entry="capstone" onClick={() => openConsult()}>{CONSULT_TEXT.entry.button}</button> : null}
            meaning={<Meaning scope={d.scope} open={false} onHandbook={onHandbook} levels={bookLevels(d)} />}
            notice={!d.scope ? <>نوع مبادرتك يأتي من نطاق عملك في ملفك. <button type="button" className="link" onClick={onEditProfile}>حدد نطاق عملك</button></> : null} />
        </div>
      </TermLevels.Provider>
    );
  }

  const done = c.status === 'approved';
  const unreadNotes = den.panels !== 'after_card' || cardOk ? unreadNotesOf(shares) : 0;
  // لا منع بلا سبب ظاهر: سبب canSubmit نفسه، فوق الزر حين يكون التقديم هو الخطوة ورأس القائمة فيما عداه
  const blockerNode = !d.can_submit && <p className="cp-blocker" role="status" id="cp-submit-why" tabIndex={-1} data-testid="submit-blocker">{d.blocker || 'لا تُقدَّم الوثيقة الآن.'}</p>;
  const tasksNode = (
    <TaskList tasks={d.tasks} sections={openSecs} onOpen={openSection} onProfile={onEditProfile}
      head={(
        <div className="cp-left-head" data-testid="before-submit">
          {!submitting && blockerNode}
          {before.ready && <p data-testid="before-ready"><b>{DOC_READY_AR}</b></p>}
          {/* بلا قائمة مهام من الخادم: ما بقي بأسمائه من القاعدة نفسها (beforeSubmit) */}
          {!before.ready && !d.tasks && before.left.length > 0 && <p data-testid="before-left">بقي: {before.left.join('، ')}</p>}
        </div>
      )}
      tail={(
        <details className="cp-left-checks" data-testid="doc-checks" open={failingShown > 0 && !d.tasks ? true : undefined}>
          <summary>{checksTitle}{failingShown > 0 && den.checks !== 'blocking' ? <small className="muted"> ({failingShown} فحص مفتوح)</small> : null}</summary>
          <p className="muted small">{checksHint}</p>
          {checksList}
        </details>
      )} />
  );
  // نتيجة الفعل (خطأ أو نجاح) فوق الزر حيث يُرى وتُعلن لقارئ الشاشة: الخطأ تنبيه فوري، والنجاح حالة مهذبة
  const msgNode = msg && !msg.submitted ? (
    msg.err ? <p className="stp-note bad" role="alert" id="cp-act-err" data-testid={msg.download ? 'download-err' : 'act-err'}>{msg.err}</p>
      : <p className="stp-note" role="status" data-testid={msg.download ? 'download-ok' : 'act-ok'}>{msg.ok}</p>
  ) : null;
  const nWhole = progress.total;
  // الإقرار والتقديم: تحت الرأس حين يكون التقديم خطوته، وسطرًا حين يتاح والخطوة غيره
  const actNode = canAct && (
    <section className="cp-act" id="cp-act" aria-label={TERMS.submit}>
      <label className="cp-attest" data-testid="attest"><input type="checkbox" id="cp-attest" checked={attest} aria-invalid={msg?.attest && !attest ? true : undefined} aria-describedby={msg?.attest && !attest ? 'cp-act-err' : undefined} onChange={(e) => setAttest(e.target.checked)} /> <span>{AUTHENTICITY_AR}</span></label>
      {!submitting && <div><button type="button" className="btn ghost" disabled={!!busy} onClick={trySubmit}>{busy === 'submit' ? 'لحظة…' : submitLabel}</button></div>}
      {askSubmit && <AskInline text={submitAskText} yes="قدّم الوثيقة" busy={busy === 'submit'} onYes={submit} onNo={() => setAskSubmit(false)} testid="submit-ask" />}
      {d.can_submit && !askSubmit && <small className="muted">بعد التقديم تُقفل الفصول حتى يرد المستشار{hasSponsor ? '، ثم يؤيدها راعيها' : ''}.</small>}
    </section>
  );
  const nameNote = [progress.total > 0 && !done ? progressAr(progress) : '', !readinessShown(c.status) && completeness.total > 0 ? completenessAr(completeness) : ''].filter(Boolean);

  return (
    <TermLevels.Provider value={manifestOf(d).levels}>
    <div className="page capstone stp" data-doc-state={stage?.key || c.status}>
      <StepHead titleId="cp-now" title={head.title}
        picture={nWhole > 0 ? <CalmFacade wide n={done ? nWhole : progress.done} next={editable && !d.can_submit} total={nWhole} full="اكتملت فصول وثيقتك" /> : null}
        name={<h1>{d.initiative || 'وثيقة مبادرتك'}</h1>}
        note={nameNote.length ? <span className="cp-progress" data-testid="cp-progress">{nameNote.join(' · ')}</span> : null}>
        {head.line && <p className="stp-line" data-testid="cp-line">{head.line}</p>}
        {/* نجاح التقديم رسالة واحدة في أعلى الصفحة، والصفحة تصعد إليها */}
        {msg?.submitted && <p className="stp-line" role="status" data-testid="submit-ok-top" ref={toCenter}>{msg.ok}</p>}
      </StepHead>
      {/* منطقة إعلان واحدة لتقدم التحميل ونتيجته، بدل aria-live مكرر على كل زر */}
      <p className="sr-only" role="status" aria-live="polite" data-testid="cp-download-status">{pdfNote || (msg?.download ? msg.ok : '')}</p>

      <div className="stp-now">
        {!d.scope && (
          <p>نوع مبادرتك (مشروع، أو برنامج، أو محفظة) يأتي من نطاق عملك في ملفك، وبه تتحدد فصول الوثيقة.
            {' '}<button type="button" className="link" onClick={onEditProfile}>حدد نطاق عملك</button></p>
        )}
        {/* إعادة التقديم التي طلبها المشارك نفسه (#641): لم يعدها المراجع، فملاحظات التقييم السابق للاسترشاد وحدها */}
        {stage?.self_resubmit && c.review?.note && <div className="stp-said" data-testid="self-resubmit"><small>ملاحظات التقييم السابق للاسترشاد</small><p>{c.review.note}</p></div>}
        {/* كلام المراجع كاملًا، والمطلوب بعده في موضع واحد. الأحدث بين رفض الراعي ومراجعة المستشار */}
        {c.status === 'returned' && !stage?.self_resubmit && (returnedBy(c) === 'sponsor'
          ? <div className="stp-said cp-review"><p>{c.sponsor.note}</p></div>
          : c.review && (
            <div className="stp-said cp-review">
              {c.review.note && <p>{c.review.note}</p>}
              {Object.keys(c.review.notes || {}).length > 0 && (
                <ul>{d.rubric.filter((r) => c.review.notes[r.key]).map((r) => <li key={r.key}><b>{r.title}:</b> {c.review.notes[r.key]}</li>)}</ul>
              )}
            </div>
          ))}
        {/* طلب التعديل (الوثيقة الحية، المرحلة الثانية): ما طُلب تعديله قبل موعده، بفصوله وملاحظة خبيره. ما سواه مقفل */}
        {c.status === 'returned' && d.change_request && <ChangeRequestCard inline r={d.change_request} sections={d.sections} edited={requested} onOpen={openSection} />}
        {c.status === 'returned' && !stage?.self_resubmit && !d.change_request && <p className="muted">{DOC_RETURNED_AR}</p>}
        {/* توقع القرار من مهلة المراجع في إعداد البرنامج (capstoneStage.expect)، وبلا إعداد لا سطر */}
        {c.status === 'submitted' && stage?.expect && <p data-testid="decision-expect">{stage.expect}</p>}
        {d.pass && <PassCard pass={d.pass} score={c.score ?? c.review?.score ?? null} busy={busy} onResubmit={resubmit} appealText={appealText} setAppealText={setAppealText} askAppeal={askAppeal} setAskAppeal={setAskAppeal} onAppeal={sendAppeal} />}
        {/* انتهت مهلة رابط الراعي (حالة مشتقة من الخادم): سطر للمشارك، والمدير يعيد الدعوة أو يعتمد (تصور المرحلة 2، 2.3) */}
        {c.status === 'accepted' && !hasSponsor && <p data-testid="accepted-held">{stage ? stage.line : `قيّم ${doerAr(c.review?.by)} وثيقتك. تُعتمد بدرجتها حين تنقضي مهلة إعادة التقديم.`}</p>}
        {c.status === 'accepted' && hasSponsor && <p>{c.sponsor?.state === 'expired' ? `${SPONSOR_EXPIRED_PARTICIPANT_AR}.`
          : `قيّم ${doerAr(c.review?.by)} وثيقتك، وأُرسل طلب التأييد إلى راعيها${c.sponsor?.name ? ` ${c.sponsor.name}` : ''}. تُعتمد حين يؤيدها.`}</p>}
        {done && c.review?.score != null && !d.pass?.score_line && <p className="cp-score"><b>{c.review.score}</b> من 100 بمعيار التقييم</p>}
        {done && c.sponsor?.status === 'endorsed' && <p>أيّدها راعيها{c.sponsor.name ? ` ${c.sponsor.name}` : ''}{c.sponsor.note ? `: «${c.sponsor.note}»` : '.'}</p>}
        {done && c.review?.note && <div className="stp-said"><p>{c.review.note}</p></div>}
        {/* نتيجة اللجنة استشارية (T-04): تحت القرار ودرجته، بوسمها، ولا تُقرأ اجتيازًا */}
        {d.panel && <PanelResult panel={d.panel} />}
        {/* بوابة البطاقة: ما ينتظره المشارك من المستشار قبل تقديم الوثيقة، وما يفعله في الأثناء. قبل كتابتها تقوله الخطوة نفسها */}
        {editable && d.card && ['waiting', 'returned'].includes(d.card.state) && (
          <div className="stp-said" data-card-gate={d.card.state}>
            <b>{d.card.state === 'returned' ? CARD_GATE_TITLE.returned(d.card.by) : CARD_GATE_TITLE.waiting(d.card.gate)}</b>
            <p>{d.card.state === 'waiting' ? (d.card.gate !== 'approval' ? `${d.card.wait_line || CARD_WAIT_LINE_AR}.` : `الاعتماد عادةً خلال ${d.card.sla}. تابع بقية الفصول في الأثناء، وتُقدَّم الوثيقة بعد اعتماد البطاقة.`)
              : d.card.gate === 'approval' ? `افتح بطاقة المبادرة لترى ملاحظات ${doerAr(d.card.by)}، ثم عدّلها وقدّمها من جديد.`
                : `رحلتك مستمرة. افتح بطاقة المبادرة لترى ملاحظات ${doerAr(d.card.by)}، ثم عدّلها وقدّمها من جديد${d.card.bound?.length ? `، وراجع ما يرتبط بها: ${d.card.bound.slice(0, 5).map((b) => b.title).join('، ')}` : ''}.`}</p>
          </div>
        )}
        {/* البطاقة معتمدة والوثيقة لم يُحفظ فيها فصل بعد (cardNextVisible): سطر واحد، والزر زر الصفحة نفسه */}
        {editable && nextSec && cardNextVisible(d.card, c.status, d.sections) && <p data-testid="card-next">{CARD_NEXT_AR.title}.</p>}
        {stuckNow}
        {submitting && actNode}
      </div>

      <div className="stp-rows">
        {done && (
          <Row id="after" title={ANNEX_AR.openTitle} open>
            <p>{ANNEX_AR.open}</p>
            <ul className="small">
            <li>{ANNEX_AR.tracking}</li>
            {annexOpenItems(d.sections).map((x) => (
              <li key={x.id}>{x.open
                ? <button type="button" className="link" onClick={() => go(x.id)}>{x.written ? ANNEX_AR.edit(x.title) : ANNEX_AR.write(x.title)}</button>
                : <span className="muted">{x.opens_at ? ANNEX_AR.opensAt(x.title, dateAr(x.opens_at)) : ANNEX_AR.opensLater(x.title)}</span>}</li>
            ))}
          </ul>
            <PlanFromInitiative />
            {/* «اقترح تحديثًا» لفصول الجوهر بعد الاعتماد (المرحلة 4): المعتمدة تبقى المنشورة، والشارة بلا رقم نسخة */}
            {c.core_update && <CoreUpdate state={c.core_update} onDone={(r) => setD(r)} />}
          </Row>
        )}
        {/* الحساب التجريبي: المتابعة تُفتح للعرض بلا اعتماد (الخادم يحسبه له وحده ولا يخزّنه)، والشاشة تسمها «للعرض» */}
        {(done || me.participant.is_demo) && <Row id="tracking" title="متابعة التنفيذ" open={trackOpen} onToggle={(e) => { if (e.target === e.currentTarget) setTrackOpen(e.currentTarget.open); }} value={trackDue ? TRACK_DUE_AR[trackDue] : null}><Tracking owner={me.participant.id} onDue={onTrackDue} /></Row>}
        {(d.previous_tracking || []).map((x) => <PreviousTracking key={x.archive_id} x={x} owner={me.participant.id} />)}
        {c.status === 'submitted' && c.can_withdraw && (
          <Row id="withdraw" title={CAPSTONE_WITHDRAW_AR.button}>
            <p>{CAPSTONE_WITHDRAW_AR.hint}</p>
            {askWithdraw
              ? <AskInline text={CAPSTONE_WITHDRAW_AR.confirm} yes={CAPSTONE_WITHDRAW_AR.button} busy={busy === 'withdraw'} testid="withdraw-ask" onNo={() => setAskWithdraw(false)} onYes={async () => { await withdraw(); setAskWithdraw(false); }} />
              : <div><button type="button" className="btn ghost sm" disabled={!!busy} onClick={() => setAskWithdraw(true)} data-testid="withdraw">{CAPSTONE_WITHDRAW_AR.button}</button></div>}
          </Row>
        )}
        {canDiscover && <RowLink data-testid="open-discovery" title="أسئلة تساعدك على اختيار مبادرتك" onClick={() => { setDiscover(true); window.scrollTo({ top: 0 }); }} />}
        <Row id="chapters" title="كل الفصول">
          <Spine inline sections={d.sections} checks={shownChecks} card={d.card} status={c.status} sponsor={hasSponsor} fresh={fresh} summary={summaryNode} onOpen={openSection} onHandbook={onHandbook} lensLine={lensLine(d.sections)} />
        </Row>
        {(d.can_submit || !editable) && <RowLink data-testid="read-doc" title={editable ? 'اقرأها كما يقرؤها' : done ? 'اقرأ وثيقتك' : 'اقرأ ما قدّمته'} disabled={!!busy} onClick={() => view()} />}
        {editable && hasTasks && (
          <Row id="tasks" title={requiredN ? 'ما يلزم قبل التقديم' : DOC_TERMS_AR.improve} value={requiredN ? countAr(requiredN, 'بند واحد', 'بندان', 'بنود', 'بندًا') : improveN ? countAr(improveN, 'ملاحظة', 'ملاحظتان', 'ملاحظات', 'ملاحظة') : null}>{tasksNode}</Row>
        )}
        {editable && d.can_submit && d.self_assessment && <SelfAssess rubric={d.rubric || []} value={selfScores ?? d.self?.scores ?? {}} onChange={setSelfScores} disabled={!!busy} />}
        {!submitting && canAct && <Row id="submit" title={submitLabel}>{actNode}</Row>}
        {consultOn && <RowLink title={CONSULT_TEXT.entry.button} value={consultNews} aria-haspopup="dialog" data-consult-entry="capstone" onClick={() => openConsult()} />}
        {!done && !consultOn && <GuidanceButton className="stp-row stp-go" badge guidance={me.guidance} context="capstone" consultTitle="استشارة لمبادرتك" open={gdOpen} onOpenChange={(o) => { setGdOpen(o); if (!o) setAsk(null); }} focus={ask} />}
        <Row id="more" title="المزيد" value={unreadNotes ? unreadNotesAr(unreadNotes) : null} open={moreOpen} onToggle={(e) => { if (e.target === e.currentTarget) setMoreOpen(e.currentTarget.open); }}>
          {!done && stage?.download && <RowLink data-testid="cp-download" title={busy === 'pdf' ? pdfNote || 'لحظة…' : stage.download} disabled={!!busy} onClick={() => downloadPdfNow('working')} />}
          <details className="cp-more" data-testid="export-more">
              <summary>الملفات والتحميل</summary>
              <button className="btn ghost block" disabled={!!busy} onClick={() => view()}>{busy === 'doc' ? 'لحظة…' : 'ملف العمل الكامل'}</button>
              <button className="btn ghost block" disabled={!!busy} onClick={() => view('institutional')}>{busy === 'inst' ? 'لحظة…' : (d.doc_form?.name || 'الوثيقة المؤسسية')}</button>
              <button className="btn ghost block" disabled={!!busy} onClick={() => downloadPdfNow('institutional')}>{busy === 'pdf-inst' ? pdfNote || 'لحظة…' : docDownloadAr(d.doc_form?.name || 'الوثيقة المؤسسية')}</button>
              <button className="btn ghost block" disabled={!!busy} onClick={() => downloadPdfNow('working')}>{busy === 'pdf' ? pdfNote || 'لحظة…' : WORKING_DOWNLOAD_AR}</button>
            </details>
          {(den.panels !== 'after_card' || cardOk) && <ShareCard data={shares} onOpen={() => { setShareOpen(true); window.scrollTo({ top: 0 }); }} />}
          {(den.panels !== 'after_card' || cardOk) && <VisualsCard onOpen={() => { setVizOpen(true); window.scrollTo({ top: 0 }); }} />}
          <Row h={3} id="about" title="حال الوثيقة" value={<span data-testid="cp-stage" data-stage={stage?.key} aria-label={`حالة الوثيقة: ${stage ? stage.label : c.status_title}`}>{stage ? stage.label : c.status_title}</span>}>
            <p>{d.scope_title ? <b>{d.scope_title}</b> : 'وثيقة مبادرتك'}{d.track?.title ? <> · {markProvisional(d.track.title, d.track.provisional)}</> : null}</p>
            {stage?.appeal_label && <p data-testid="cp-appeal-chip">{stage.appeal_label}</p>}
            {readinessShown(c.status) && completeness.total > progress.total && <p className="small cp-completeness" data-testid="cp-completeness">{completenessAr(completeness)}</p>}
            {/* المساران «البطاقة ← الوثيقة» من الدالة الواحدة (initiativeTracks) التي يقرؤها شريط الإدارة أيضًا. بلا فصل بطاقة: الوثيقة وحدها، فلا سطر */}
          {d.card && (
            <ol className="cp-tracks" aria-label="مسارا المبادرة" data-testid="cp-tracks">
              {initiativeTracks({ card: d.card, doc: c, stage }).map((t) => (
                <li key={t.key} className={t.done ? 'past' : t.current ? 'now' : ''} data-track={t.key} data-state={t.state}>
                  <b>{t.title}</b> {t.label}{t.done ? <span aria-hidden="true"> ✓</span> : null}
                </li>
              ))}
            </ol>
          )}
          <ol className="cp-flow">
            {steps.map(([k, t], i) => {
              // المرحلة مكتملة قبل الحالية، والمراجعة مكتملة في «مقيَّمة»، والكل مكتمل في المعتمدة
              const past = i < step || c.status === 'approved' || (i === step && stage?.reviewDone && !hasSponsor);
              return <li key={k} className={past ? 'past' : i === step ? 'now' : ''} aria-current={i === step && !past ? 'step' : undefined}><span>{past ? '✓' : i + 1}</span>{t}{i === 0 && stage?.returned ? <small className="cp-flow-mark"> (معادة)</small> : null}</li>;
            })}
          </ol>
            {/* الجاهزية مقياس ما قبل القرار: بعده تبقى الدرجة وحدها، فلا تجاور 92٪ درجة 71 */}
            {readinessShown(c.status) && <Meter value={d.readiness} min={d.ready_min} />}
            {/* سطر واحد لموقع الوثيقة من النتيجة: الوزن في الصيغة القائمة، والشرط في المركّبة */}
            {d.project_weight != null ? <p className="small muted" data-testid="project-weight">وزن وثيقتك في نتيجتك {fmtPct(d.project_weight)}</p>
              : docRoleAr(d.pass?.formula, d.project_weight) && <p className="small muted" data-testid="doc-role">{docRoleAr(d.pass?.formula, d.project_weight)}</p>}
            {glossaryNode}
          </Row>
          {d.track?.brief && <Row h={3} id="brief" title="توجيه مسارك"><p>{d.track.brief}</p></Row>}
          {recent.length > 0 && <Row h={3} id="recent" title="آخر ما تغيّر في وثيقتك"><ul className="cp-recent">{recent.map((x) => (
                <li key={x.id}><button type="button" className="link" onClick={() => openSection(x.id)}>{x.title}</button> <small className="muted">{new Date(x.updated_at).toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'long' })}</small></li>
              ))}</ul></Row>}
          {/* بلا ما يلزم ولا ما يحسّن، وبعد التقديم: الفحوص نفسها هنا */}
          {editable && !hasTasks && <Row h={3} id="tasks" title={DOC_TERMS_AR.left}>{tasksNode}</Row>}
          {!editable && <Row h={3} id="checks" title={checksTitle}><p className="muted small">{checksHint}</p>{checksList}</Row>}
          {d.self_gap && <SelfGap gap={d.self_gap} />}
          {/* طلب تعديل البطاقة المعتمدة قبل تقديم الوثيقة (طلبات إعادة الفتح، المرحلة ب) */}
          {editable && d.card?.state === 'approved' && <CardReopenRequest />}
          {done && d.qr_state && <QrOption state={d.qr_state} onSaved={(qr_state) => setD((x) => ({ ...x, qr_state }))} />}
          {/* المبادرات المحلولة ومسوّغات المبادرة، بكثافة ملف التعريف */}
          <details className="card cp-fold">
            <summary>ملحقات الوثيقة: {[den.examples !== 'adjacent' && 'مثال محلول', den.case === 'readiness' ? 'جاهزية وثيقتك' : 'مسوّغات المبادرة'].filter(Boolean).join('، ')}</summary>
            <div className="cp-side">

          {/* المبادرات المحلولة كاملة: يعرضها أو يحجبها المالك عامةً أو للدفعة، وكل قطاع وحده (examples من الخادم) */}
          {den.examples !== 'adjacent' && d.examples?.doc !== false && examplesFor(me?.participant?.sector, d.examples?.sectors ?? null, d.examples?.context ?? null).length > 0 && (
            <section className="card cp-example" aria-labelledby="cp-ex-h">
              <h3 id="cp-ex-h">مبادرة محلولة كاملة</h3>
              <p className="muted small">قبل أن تكتب، شاهد كيف تبدو وثيقة مكتملة من أول البطاقة إلى قصة التحول. للتعلم من بنيتها لا لنقلها: مبادرتك من واقع تعرفه.</p>
              <div className="row">
                {examplesFor(me?.participant?.sector, d.examples?.sectors ?? null, d.examples?.context ?? null).slice(0, den.examples === 'sector' ? 1 : undefined).map((ex, i) => (
                  <button key={ex.sector} type="button" className={`btn ${i ? 'ghost' : 'gold'} sm`} onClick={() => openCapstoneDoc(exampleDoc(ex))}>مثال {ex.sector_title}</button>
                ))}
              </div>
            </section>
          )}

          {den.case === 'readiness' ? (
            <section className="card cp-case" aria-labelledby="cp-case-h" data-case="readiness">
              <h3 id="cp-case-h">جاهزية وثيقتك</h3>
              <p className="muted small">ثلاثة أسئلة يسألها صاحب القرار، يجاب عنها من فصولك نفسها.</p>
              <ul className="cp-checks">
                {readinessQuestions(d.sections).map((q) => { const ch = q.chapters.find((x) => !x.outside); return <li key={q.key} className={q.done ? 'ok' : 'no'}><b>{q.question}</b>{ch && !q.done && <button type="button" className="link small" onClick={() => openSection(ch.id)}>افتح «{ch.title}»</button>}</li>; })}
              </ul>
            </section>
          ) : (
          <section className="card cp-case" aria-labelledby="cp-case-h" data-case={den.case}>
            <h3 id="cp-case-h">مسوّغات المبادرة</h3>
            <p className="muted small">{den.case === 'case3' ? 'ثلاثة' : 'خمسة'} أسئلة يطرحها صاحب القرار قبل التمويل، يجاب عنها من فصولك نفسها، وتظهر مع ميثاق المبادرة (صفحة القرار المولَّدة من بطاقتك) في الوثيقة الاحترافية.</p>
            <ul className="cp-checks">
              {caseStatus(d.sections).filter((x) => den.case !== 'case3' || LENS.density.case3.includes(x.key)).map((c) => (
                <li key={c.key} className={c.state === 'done' ? 'ok' : 'no'}>
                  <b>{c.title}{c.total > 0 && <span className="muted"> · {c.done} من {c.total}</span>}</b>
                  <small>{c.state === 'none' ? 'ليس من فصول وثيقتك في مستواك' : caseQ[c.key] || c.question}</small>
                </li>
              ))}
            </ul>
          </section>
          )}
            </div>
          </details>
          <DocJourneyCard />
          {rubricNode}
          <Meaning scope={d.scope} open={false} onHandbook={onHandbook} levels={bookLevels(d)} />
          {/* رابط دليل بناء الوثيقة (PDF) للتأسيسي في الأطر الثلاثة وحده، بنسخة الهاتف أو الحاسوب: القرار كله في initiative-guide.js */}
          <FirstOpen id="capstone" icon="compass" title="مبادرتك من واقع تعرفه" me={{ submitted: c.status !== 'draft' || !!c.submitted_at || !!c.revisions, readiness: d.readiness }} guide={initiativeGuide(manifestOf(d).levels, guideNarrow())} lines={[
        'ابنِ مبادرة تقودها من واقع تعرفه: في جهة أو مجتمع أو سوق، وفصول الوثيقة تتبع نوعها (مشروع أو برنامج أو محفظة) كما حددته في ملفك.',
        'احفظ مسودتك متى شئت؛ لا يراها المستشار إلا حين تقدّمها.',
        'قدّمها حين تكتمل، ويخبرك تأكيد التقديم بما بقي لك من جولات التحسين.',
      ]}>{null}</FirstOpen>
          {/* سطر السبب حين يستطيع المشارك فتح بوابة المساعد */}
          {!done && access.kind === 'line' && access.reason !== 'start' && <AssistantContext.Provider value={assistant}><GateLine /></AssistantContext.Provider>}
          <RowLink title="رحلتي" onClick={onBack} />
        </Row>
      </div>

      {(act || done || msgNode) && (
        <div className="stp-act" data-testid="cp-bar">
          {overdue && <p className="stp-note" data-testid="resubmit-overdue" role="status"><b>{RESUBMIT_OVERDUE.line(dateAr(String(overdueDay).slice(0, 10)))}</b> {RESUBMIT_OVERDUE.hint}</p>}
          {deadline && <p className="stp-note" data-testid="resubmit-until">{deadline}</p>}
          {submitting && blockerNode}
          {msgNode}
          {act?.kind === 'extend' && <a className="btn gold" data-testid="cp-sticky-act" data-act="extend" href={extendHref}>{RESUBMIT_OVERDUE.ask}</a>}
          {act?.kind === 'open' && <button type="button" className="btn gold" data-testid="cp-sticky-act" data-act="next" disabled={!!busy} onClick={() => openSection(act.id)}>{act.verb || continueAr(nextSec)}: {act.title}</button>}
          {submitting && <button type="button" className={`btn ${d.can_submit ? 'gold' : 'ghost cp-submit-off'}`} data-testid="cp-sticky-act" data-act="submit" disabled={!!busy} aria-disabled={!d.can_submit || undefined} aria-describedby={!d.can_submit ? 'cp-submit-why' : undefined} onClick={trySubmit}>{busy === 'submit' ? 'لحظة…' : submitLabel}</button>}
          {done && <button type="button" className="btn gold" data-testid="cp-download" disabled={!!busy} onClick={() => downloadPdfNow('working')}>{busy === 'pdf' ? pdfNote || 'لحظة…' : stage?.download || 'حمّل وثيقتك'}</button>}
        </div>
      )}
    </div>
    </TermLevels.Provider>
  );
}

// «مسيرة وثيقتك» (الوثيقة الحية، المرحلة الأولى): محطات الوثيقة بتواريخها وأسمائها وحدها، بلا أرقام نسخ ولا رأي آلي،
// ونموه بعد الاعتماد بأسماء المستويات بُعدًا ببُعد. مطوية تُجلب عند فتحها (capstone.journey)، ولا تُعرض إن تعذّرت
// «مطلوب تعديله قبل تاريخ»: الفصول بملاحظاتها وزر فتح كل منها، أو الوثيقة كلها. بلا معرّف ولا صاحب فعل
// inline: داخل بطاقة ملاحظات المراجع مكان تذييلها، فالسبب (ملاحظة المراجع) والفصول المطلوبة كتلة واحدة
export function ChangeRequestCard({ r, sections = [], onOpen, inline = false, edited = [] }) {
  const idOf = (key) => sections.find((x) => x.key === key)?.id || null;
  const H = inline ? 'h3' : 'h2';
  return (
    <div className={inline ? 'cp-request' : `card cp-review${r.overdue ? ' bad' : ''}`} data-testid="change-request">
      <H>{dueLineAr(dateAr(r.due_date))}</H>
      {r.overdue && <p className="small"><span className="chip bad">{CHANGE_REQUEST_AR.overdue}</span></p>}
      {r.scope === 'whole' && <p className="small">{CHANGE_REQUEST_AR.whole}</p>}
      {r.chapters.length > 0 && (
        <ol className="stack cp-asked">{r.chapters.map((ch) => (
          <li key={ch.key}>
            {idOf(ch.key) ? <button type="button" className="link" onClick={() => onOpen(idOf(ch.key))}>{ch.title}</button> : <b>{ch.title}</b>}
            {edited.find((x) => x.key === ch.key)?.edited && <small className="muted"> عدّلته</small>}
            {ch.note && <p className="small muted" style={{ whiteSpace: 'pre-wrap' }}>{ch.note}</p>}
          </li>
        ))}</ol>
      )}
      <small className="muted">{r.scope === 'whole' ? CHANGE_REQUEST_AR.noteWhole : CHANGE_REQUEST_AR.note}</small>
    </div>
  );
}

export function DocJourneyCard() {
  const [open, setOpen] = useState(false);
  const [j, setJ] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!open || j) return;
    call('capstone.journey').then((r) => (r?.success && r.journey ? setJ(r.journey) : setFailed(true)), () => setFailed(true));
  }, [open]);
  return (
    <details className="card cp-journey" data-testid="doc-journey" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{JOURNEY_AR.title}</summary>
      <p className="muted small">{JOURNEY_AR.note}</p>
      {open && !j && !failed && <div className="spinner" />}
      {failed && <p className="muted small">تعذّر عرض المسيرة الآن، حاول بعد قليل.</p>}
      {j && (!j.items.length ? <p className="muted small">{JOURNEY_AR.empty}</p> : (
        <ol className="small" data-testid="journey-items">{j.items.map((x, i) => <li key={i}><b>{dateAr(String(x.at || '').slice(0, 10))}</b> · {x.label}</li>)}</ol>
      ))}
      {/* «تطور وثيقتك» (المرحلة 5): من أول تقديم إلى الاعتماد (evolutionView)، واتجاه المستويات حين يقع حكمان بالمعيار. بلا نسب ولا درجات */}
      {j?.growth && (
        <div className="stack" style={{ gap: 4 }} data-testid="journey-growth">
          <b className="small">{JOURNEY_AR.growth}</b>
          <p className="muted small">{JOURNEY_AR.growthNote}</p>
          {j.growth.line_ar && <p className="small" data-testid="journey-evolution">{j.growth.line_ar}</p>}
          {j.growth.levels?.summary_ar && <p className="small" data-testid="journey-growth-summary">{j.growth.levels.summary_ar}</p>}
          {j.growth.levels && <table className="small cp-growth"><thead><tr>{JOURNEY_AR.growthCols.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
            <tbody>{j.growth.levels.dims.map((g) => <tr key={g.key}><th scope="row">{g.title}</th><td>{g.from}</td><td>{g.to}</td><td>{TREND_AR[g.trend]}</td></tr>)}</tbody></table>}
        </div>
      )}
      {/* لمن قدّم ولم تُعتمد بعد (growth_later من الخادم): وإلا لا يُعرض شيء */}
      {j && !j.growth && j.growth_later && <p className="muted small">{JOURNEY_AR.growthEmpty}</p>}
      {/* نمو القائد من القياس بجوار تطور الوثيقة (المرحلة 5): للقراءة وحدها، ولا يدخل الدرجة */}
      {j && (
        <div className="stack" style={{ gap: 4 }} data-testid="journey-leader">
          <b className="small">{LEADER_GROWTH_AR.title}</b>
          {j.leader ? <><p className="small">{j.leader.line}</p><p className="muted small">{j.leader.verdict} {LEADER_GROWTH_AR.note}</p></>
            : <p className="muted small">{LEADER_GROWTH_AR.empty}</p>}
        </div>
      )}
    </details>
  );
}

// التقييم الذاتي الاختياري قبل التقديم (المرحلة 5، إعداد البرنامج self_assessment): مطوي، ولكل بُعد بطاقات المستويات نفسها التي
// يقيّم بها المستشار (RubricLevels)، والاختيار الثاني على المستوى نفسه يلغيه. لا يمنع التقديم ولا يدخل الدرجة
function SelfAssess({ rubric, value, onChange, disabled }) {
  const n = rubric.filter((r) => value?.[r.key]).length;
  return (
    <details className="cp-self" data-testid="self-assess">
      <summary className="small">{SELF_AR.title}{n ? <small className="muted"> ({n} من {rubric.length})</small> : null}</summary>
      <p className="muted small">{SELF_AR.note}</p>
      {rubric.map((r) => (
        <div key={r.key} className="stack" style={{ gap: 4 }}>
          <b className="small">{r.title}</b>
          <RubricLevels r={r} value={value?.[r.key] || null} disabled={disabled} onPick={(v) => onChange({ ...(value || {}), [r.key]: value?.[r.key] === v ? undefined : v })} />
        </div>
      ))}
      {n > 0 && <button type="button" className="link small" disabled={disabled} onClick={() => onChange({})}>{SELF_AR.clear}</button>}
    </details>
  );
}

// الفارق بين تقديره وتقدير مستشاره بعد الاعتماد (selfGapView): بأسماء المستويات وحدها
function SelfGap({ gap }) {
  return (
    <details className="card cp-review" data-testid="self-gap">
      <summary>{SELF_AR.gapTitle}</summary>
      {gap.line_ar && <p className="small">{gap.line_ar}</p>}
      <table className="small cp-growth"><thead><tr>{SELF_AR.gapCols.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
        <tbody>{gap.rows.map((g) => <tr key={g.key}><th scope="row">{g.title}</th><td>{g.self}</td><td>{g.advisor}</td></tr>)}</tbody></table>
    </details>
  );
}

// درجة الوثيقة وحقوق ما بعد التقييم (المرحلة هـ): السطر المستقل، وإعادة التقديم الواحدة، والتظلم. كلها من الخادم
/** لجنة التحكيم للمشارك: «قيد تحكيم اللجنة»، أو الدرجة المجمّعة وخلاصة الرئيس (أو سطر النتيجة العام). بلا هوية محكّم ولا عدد */
export function PanelResult({ panel }) {
  if (!panel) return null;
  if (panel.state === 'pending') return <p className="small" data-testid="panel-pending">{PANEL_PARTICIPANT_AR.pending}</p>;
  if (panel.state !== 'closed') return null;
  return (
    <div className="card" data-testid="panel-result" data-advisory="">
      <p className="small"><span className="chip" data-testid="panel-advisory">{PANEL_ADVISORY_AR.tag}</span> {PANEL_ADVISORY_AR.participant}</p>
      {panel.score != null ? <p className="cp-score"><b>{PANEL_PARTICIPANT_AR.score(panel.score)}</b></p> : <p>{PANEL_PARTICIPANT_AR.closed}</p>}
      {panel.summary ? <p className="small"><b>{PANEL_PARTICIPANT_AR.summary}:</b> {panel.summary}</p> : <p className="small muted">{PANEL_PARTICIPANT_AR.closed}</p>}
    </div>
  );
}

// ما يُوعد به من تظلّم من درجة وثيقته، من مصدره الواحد (grade-wait.js)
const APPEAL_WHEN_AR = `يصلك القرار خلال ${workDaysAr(APPEAL_REPLY_DAYS)} من إرساله`;
function PassCard({ pass, score = null, busy, onResubmit, appealText, setAppealText, askAppeal, setAskAppeal, onAppeal }) {
  const { score_line: line, resubmit, appeal_rights: ar, appeal } = pass;
  if (!line && !resubmit?.allowed && !ar?.allowed && !appeal) return null;
  return (
    <div className="card cp-review" data-testid="pass-card">
      {/* صندوق الدرجة بعتبتها (doc-summary.js docScoreAr)، ويظهر حيث يظهر سطر الخادم وحده */}
      {line && <p className="cp-score" data-testid="doc-score-line"><b>{(score != null && docScoreAr(score, pass.threshold)) || line}</b></p>}
      {line && score == null && pass.below && pass.threshold != null && <p className="small">دون عتبة الاجتياز {pass.threshold}.</p>}
      {resubmit?.allowed && (<>
        <p className="small" data-testid="right-resubmit">يحق لك {DOC_TERMS_AR.resubmit} مرة واحدة حتى نهاية {dateAr(resubmit.until)}، فتعود الوثيقة إليك لتحسّنها بملاحظات المراجع.</p>
        <div><button className={`btn sm${pass.below ? '' : ' ghost'}`} disabled={!!busy} onClick={onResubmit} data-testid="resubmit">{busy === 'resubmit' ? 'لحظة…' : 'أعد تقديم الوثيقة'}</button></div>
      </>)}
      {appeal && <p className="small" data-testid="appeal-state">{appeal.status === 'open' ? `تظلمك عند فريق البرنامج. ${APPEAL_WHEN_AR}.` : `قرار تظلمك: ${appeal.status === 'rescored' ? 'أُعيد تقييم الوثيقة' : 'بقيت الدرجة'}${appeal.note ? `. ${appeal.note}` : ''}`}</p>}
      {!appeal && ar?.allowed && (askAppeal ? (
        <div className="stack" style={{ gap: 6 }}>
          <textarea className="input" rows={3} maxLength={1500} aria-label="سبب التظلم" aria-describedby="cp-appeal-count" placeholder="سبب التظلم: أي معيار ترى أن تقييمه لم ينصفك، ولماذا" value={appealText} onChange={(e) => setAppealText(e.target.value)} data-testid="appeal-text" />
          <p className="small muted" id="cp-appeal-count" aria-live="polite">20 حرفًا على الأقل (كتبت {appealText.trim().length})</p>
          <div className="row"><button className="btn sm" disabled={!!busy || appealText.trim().length < 20} onClick={onAppeal} data-testid="appeal-send">{busy === 'appeal' ? 'لحظة…' : 'أرسل التظلم'}</button><button type="button" className="link small" onClick={() => setAskAppeal(false)}>إلغاء</button></div>
        </div>
      ) : <p className="small">يحق لك الاعتراض حتى نهاية {dateAr(ar.until)}. <button type="button" className="link" onClick={() => setAskAppeal(true)} data-testid="appeal">تظلّم على الدرجة</button></p>)}
    </div>
  );
}
