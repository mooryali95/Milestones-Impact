// ════════════════════════════════════════════════════════════════
// المبادرات: مراجعة وثائق المبادرات واعتمادها
// ════════════════════════════════════════════════════════════════
// قائمة واحدة لكل الوثائق بحالتها، وصفحة لكل وثيقة: تقرأها بالقالب
// نفسه الذي يراه المشارك والراعي، وتقيّمها بالمعيار السداسي، ثم تعيدها
// للتحسين مرة أو تقبلها فيُطلب تأييد راعيها. الفصول نفسها نماذج تعليمية،
// فتقييم كل فصل منفردًا يبقى في «كتاب القائد ← التقييم».
import { EXAMPLES } from '../../../supabase/content/initiative-guide/v1/examples.js';
import { copiedFromExamples } from '../../../supabase/functions/leaders-api/example-check.js';
import { createPortal } from 'react-dom';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { DIM, L as rawL, date, dateOnly, dayMonth } from '../leaders.js';
import { CHAPTER_STANDING_AR, CHARTER_KEY, docScaleAr, PRIORITY_WEIGHT, SPONSOR_STATE_AR, STATUS_TITLES_ADMIN } from '../../../supabase/functions/leaders-api/capstone.js';
import { CARD_FILTER_AR, GAP_PANEL_AR, CARD_STATE_AR, CAPSTONE_STATUS_TONE, CHAPTER_STANDING_TONE, DECIDER_AR, TERMS, decidedByAr, DOC_QR_AR, DOC_TERMS_AR, DOC_QR_EXPORT_AR, LEVEL_AR, NO_REVIEWER_VIEW, NO_TITLE, REVIEWER_STATE_AR, SPONSOR_STATE_TONE, SUBMISSION_STATUS, SUBMISSION_STATUS_ADMIN, SUBMISSION_STATUS_STAFF_AR, PERSON_QUEUE_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { ADMIN_QR_CHOICES, REASON_MAX } from '../../../supabase/functions/leaders-api/doc-options.js';
import { CAP_FLAGS, CAP_PRESETS, CAP_VIEWS, DECIDED_AR, EXPIRED_PRESET, GROUP_AR, GROUP_KEYS, NO_REVIEWER_PRESET, OVER_SLA_AR, READY_AR, TURN_KEYS, TURN_WAITS, viewCounts, viewQuery, WAITED_AR, waitingAr } from '../../../supabase/functions/leaders-api/capstone-views.js';
import StageBoard, { CapFlags } from './StageBoard.jsx';
import CapStage, { CapRows, capTabs, viewOptions } from './CapStage.jsx';
import { Stage, StagePage } from '../Stage.jsx';
import { CARD_STATE_KEYS, INITIATIVE_STAGE_KEYS, INITIATIVE_STAGE_LABEL, initiativeStageLabel } from '../../../supabase/functions/leaders-api/capstone-stage.js';
import { docCompleteness, readinessShown } from '../../../supabase/functions/leaders-api/doc-summary.js';
// حالة الفصل في صفحة الوثيقة بصيغة الفريق المحايدة (المرحلة 4 من تقرير خبراء الوثيقة): لا «رحلتك» بلسان المشارك في شاشة
// الإدارة. التقديم محتسب للقائد، والإعادة بفعل الفصل المذكر نفسه (يحتاج تعديلًا) لا اسم حالة الوثيقة المؤنث
export const SECTION_STATUS_AR = { ...SUBMISSION_STATUS_ADMIN, submitted: SUBMISSION_STATUS_STAFF_AR.submitted, reviewed: SUBMISSION_STATUS.reviewed };
import { DocLevelMeter, Empty, foldEmptyColumns, LoadError, Missing, Pager, Spinner, StatusChip, useUI } from '../ui.jsx';
import { usePhoneUi } from '../mobile-ui.js';
import ExportButton from '../ExportButton.jsx';
import { demoDaysAr } from '../DemoLinks.jsx';
import { daysAr } from '../../../supabase/functions/leaders-api/journey.js';
import { downloadDoneAr, downloadErrorAr, isIOS } from '../../../src/lib/brand/download-errors.js';
import { exportProgress, fallbackNote } from '../../../src/lib/brand/export-progress.js';
import ExportProgress from '../ExportProgress.jsx';
import { menuShift } from '../menu-place.js';
import UnifiedExport from '../UnifiedExport.jsx';
import { DocsBundleButton } from '../DocsBundle.jsx';
import DecisionPanel from './DecisionPanel.jsx';
import QueueNav, { useQueueKeys } from '../QueueNav.jsx';
import { capAwareL, capDetailCache, capListCache, capListStale, capWritten, restoreListWritten, takeListWritten } from '../query-cache.js';
import { mergeQr, mergeSlice, partialAction, patchSection } from '../cap-patch.js';
// كل كتابة على المبادرات من أي مكوّن تُسقط ذاكرتي القائمة والمبادرة (query-cache.js)
const L = capAwareL(rawL);
import { CAP_NAV, CAP_TABS, CapHead, CapSide } from './CapHead.jsx';
import DecisionStage from '../DecisionStage.jsx';
import BulkBar from '../BulkBar.jsx';
import PanelBar from './PanelBar.jsx';
import DocSetup from './DocSetup.jsx';
import { cardFilterAr, CHAPTER_READ_AR, CHAPTER_THREAD_AR, DL_LABEL_AR, EXPORT_PROGRESS_AR, closingLeftAr, domainBadgeAr, JOURNEY_COL_AR, JOURNEY_VOCAB_HELP_AR, primaryStateAr, PROGRESS_COL_AR, PROGRESS_TIP_AR, scoreOfAr, stageFilterAr, waitingAtAr } from '../../../supabase/functions/leaders-api/labels.js';
import { COMPLETENESS_AR, countAr, fmtPct, FULLY_COMPLETE_AR, METRIC_TIP_AR, READINESS_AR, READINESS_AT_SUBMIT_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { DECISION_FORM_AR } from '../../../supabase/functions/leaders-api/decision-form.js';
import FieldDiff from '../../../shared/ui/FieldDiff.jsx';
import { FIELD_DIFF_AR } from '../../../supabase/functions/leaders-api/word-diff.js';
import { ctxParam, nextAfter, openFromList, queueLabel, readCtx, readQueue, saveQueue, staleQueue } from '../review-queue.js';
import { readQuery, writeQuery } from '../route.js';
import StepPanel from '../StepPanel.jsx';
import { decodeState } from '../filters.js';
import FilterBar, { SortTh, useFilters } from '../FilterBar.jsx';
import { applyFilters, isFiltered, presetCounts, sortRows } from '../filters.js';
import { HEALTH_CHIP, TrackingPanel } from './Outcomes.jsx';
import { CHECK_CHAPTERS } from '../../../supabase/functions/leaders-api/stuck.js';
import { boardJumps, checkTarget, openDocAt, scrollDocTo } from '../../../shared/ui/doc-scroll.js';
import { changedSinceRead, chapterChecks, chapterState, STATE_AR } from '../../../supabase/content/initiative-guide/v1/spine.js';
import { isClosingSection } from '../../../supabase/functions/leaders-api/capstone.js';
import { canResetBaseline, chapterBoardRow, chapterCheck, FINAL_VIEW_AR, finalCompact, frameCriteria, journeyEmptyAr } from '../../../supabase/functions/leaders-api/detail-view.js';
import { CHANGE_STATE_AR, valueText } from '../../../supabase/functions/leaders-api/capstone-versions.js';
import { ANNEX_AR, ANNEX_KIND_AR } from '../../../supabase/functions/leaders-api/capstone-annexes.js';
import { BASELINE_REASON_MIN, JOURNEY_AR, LIVE, ORIGIN_AR, TREND_AR } from '../../../supabase/functions/leaders-api/capstone-journey.js';
import { acceptAskAr, RUBRIC_LEVEL_NAMES_AR, RUBRIC_MAX } from '../../../supabase/functions/leaders-api/capstone.js';
import ChapterCriteria from '../../../shared/ui/ChapterCriteria.jsx';
import { CHANGE_REQUEST_AR } from '../../../supabase/functions/leaders-api/capstone-change-request.js';
import { SECOND_AR, SECOND_NOTE_MIN } from '../../../supabase/functions/leaders-api/capstone-second.js';
import TableWrap from '../TableWrap.jsx';
import { mergeProgressCols, mergedSortKey, progressPct } from '../cap-progress.js';
import Moment from '../Moment.jsx';
import { chapterPhase, CHIPS_LEGEND_AR, isSubmitted, neighbours, nextUnread, noteWho, readerEscape, readerKey, spineUnits } from '../chapter-reader.js';
import { byNeed, CAP_CHAPTERS_AR, chapterCounts, chapterNeed, chaptersLineAr, hasThread, noteOf, openThread, stripKeyAr, threaded } from '../cap-chapters.js';
import { agoAr } from '../../../supabase/functions/leaders-api/ops-health.js';
import DecisionForm, { DECISION_UI_ADMIN } from '../../../shared/ui/DecisionForm.jsx';
import { chapterFromQuery, pushChapter, useWsMode } from '../cap-workspace.js';
import { CAP_WS_AR, CHAPTER_BOARD_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { GapReportButton, useGapInspect } from '../GapInspect.jsx';

// خط الوثيقة عند الخبير («الوثيقة الحية»، 2026-11-25): الوحدات نفسها التي يراها المشارك، و«جديد» على ما تغيّر بعد قراءته،
// وملاحظة لكل فصل في مكانه. الملاحظة لا تقفل الفصل ولا تعيده (admin.ts reviewSubmissionBy)، ويراها المشارك سطرًا في أعلى فصله
// onPartial (المرحلة د): { get, apply } لنسخة المبادرة، فيُدمج رد الإجراء في الفصل وحده بلا إعادة جلب الصفحة؛ بدونه onSaved كما كان
// مساحة العمل (المرحلة هـ): منطقة القارئ الثالثة (host) والفصل المفتوح في الرابط (urlSync). خارجها القارئ في موضعه كما كان
export const WsCtx = React.createContext(null);
// active: قسم «الفصول» ظاهر الآن. tools: ما تضعه الصفحة بجوار مفتاح الشريط
export function ExpertSpine({ doc, sections, checks, canWrite, onSaved, participantId, onReadFull, openReq = null, scores = null, onPartial = null, active = true, tools = null }) {
  const { toast, confirm } = useUI();
  const phone = usePhoneUi();
  const ws = React.useContext(WsCtx);
  const sync = !!ws?.urlSync && !phone;
  const [edit, setEdit] = useState(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [reading, setReadingRaw] = useState(() => (sync ? chapterFromQuery(readQuery()) : null));
  const readingRef = useRef(reading);
  readingRef.current = reading;
  // قيد تاريخ واحد للقارئ: فتحه من مغلق أو إغلاقه يضيف قيدًا، والتنقل بين الفصول وهو مفتوح يستبدله
  const setReading = useCallback((k) => { const prev = readingRef.current; readingRef.current = k; setReadingRaw(k); if (sync) pushChapter(k || null, undefined, undefined, !!prev && !!k); }, [sync]);
  // الرجوع والتقدم في المتصفح يعيدان الفصل الذي كان مفتوحًا
  useEffect(() => {
    if (!sync) return undefined;
    const on = () => setReadingRaw(chapterFromQuery(readQuery()));
    addEventListener('popstate', on);
    return () => removeEventListener('popstate', on);
  }, [sync]);
  // المرحلة 6: خطوة «الفصول» في مسار المبادرة تفتح القارئ نفسه على فصل بعينه (openReq: { key, n } يتجدد مع كل طلب)، فلا قارئ ثانٍ
  // روابط اللوحة (ما ينقص والفحص) تمر بالطلب نفسه، فمسار واحد لكل قفزة إلى القارئ
  // الطلب قد يحمل حقلًا (field): يقفز القارئ إليه بعد رسم الفصل (مرساة sec-<فصل>-<حقل> في chapterHtml)
  const [readAt, setReadAt] = useState(null);
  useEffect(() => {
    const req = openReq?.key ? openReq : null;
    if (!req) return;
    setReadAt(req.field ? { section: req.key, field: req.field, n: req.n } : null);
    setReading(req.key);
    requestAnimationFrame(() => { const el = document.getElementById('xsp-reader'); el?.scrollIntoView?.({ block: 'start' }); el?.querySelector('#xsp-reader-h')?.focus({ preventScroll: true }); });
  }, [openReq]);
  // روابط الناقص والشارة تذهب إلى «الوثيقة» نفسها عند الحقل (openDocAt): «الوثيقة» على الشاشة ترسم الحقل المطلوب الفارغ بمرساته
  // (empties في GapInspect)، و«اقرأ» يبقى للقارئ
  const units = useMemo(() => spineUnits(sections), [sections]);
  const order = useMemo(() => units.flatMap((u) => u.items), [units]);
  // قواعد العرض من المصدر الواحد (detail-view.js): الفحص باسمه ولا يظهر على فصل لم يبدأ، وحال الفصل وترتيبه من cap-chapters.js
  const info = useMemo(() => new Map(order.map((x) => {
    const st = chapterState(x);
    const check = chapterCheck(chapterChecks(checks, x, sections, CHECK_CHAPTERS), st);
    const b = chapterBoardRow(x, st, check, STATE_AR, isClosingSection(x));
    return [x.key, { st, b, j: boardJumps(x, b), need: chapterNeed(x, b.checks.length > 0) }];
  })), [order, checks, sections]);
  const needOf = (x) => info.get(x.key).need;
  const counts = chapterCounts(order, needOf);
  const [byDoc, setByDoc] = useState(false);
  const [notesOf, setNotesOf] = useState(null);   // الفصل الذي فُتحت ملاحظاته تحت سطره
  // العمود الرملي لا يبدأ فارغًا: أول فصل لم يُقرأ معروض فيه حتى يُفتح فصل أو يُغلق القارئ. عرض هادئ: لا يأخذ التركيز ولا المفاتيح ولا الرابط
  const [first, setFirst] = useState(() => (reading ? null : byNeed(order, needOf).find((x) => changedSinceRead(x) && !x.draft_hidden)?.key || null));
  useEffect(() => { if (reading) setFirst(null); }, [reading]);
  // المرحلة 5: القراءة والملاحظة فعلان منفصلان. mark_read يكتب وقت القراءة وحده فلا يمسح ملاحظة قائمة، وnote_only يكتب الملاحظة
  // وحدها فلا يمسح تقدير الفصل (admin.ts reviewSubmissionBy). استبدال ملاحظة قائمة أو حذفها بتأكيد يسمي كاتبها
  // المرحلة د: مع onPartial يُطلب من الخادم شريحة الفصل (slice) فيُدمج وحده، و«قرأته» يظهر فورًا (متفائل) ويُسترجع إن فشل.
  // أي رد بلا شريحة صالحة يعود إلى onSaved (إعادة الجلب الكاملة)
  const write = async (action, body, optimistic = null) => {
    if (!onPartial) { const r = await L(action, body); if (r.success) onSaved(); return r; }
    const o = await partialAction({ ...onPartial, optimistic, request: () => L(action, { ...body, slice: true }),
      reconcile: (cur, r) => mergeSlice(cur, r.slice), fallback: () => onSaved() });
    return o.r;
  };
  const review = async (x, body, done) => {
    setBusy(true);
    const r = await write('admin.review-submission', { id: x.sub_id, status: 'reviewed', ...body },
      body.mark_read ? (cur) => patchSection(cur, x.sub_id, { reviewed_at: new Date().toISOString() }) : null).catch((e) => ({ success: false, message: e?.message }));
    setBusy(false);
    if (!r.success) { toast(r.message, 'error'); return false; }
    toast(done); setEdit(null);
    return true;
  };
  const markRead = (x) => review(x, { mark_read: true }, CHAPTER_READ_AR.marked);
  const saveNote = async (x) => {
    const t = text.trim();
    if (!t) return toast(CHAPTER_READ_AR.emptyText);
    // مع السلسلة (threads_ready) الملاحظة رسالة جديدة لا تستبدل شيئًا، فلا تأكيد استبدال
    if (!x.threads_ready && x.note && t !== String(x.note).trim() && !(await confirm(CHAPTER_READ_AR.replaceAsk(noteWho(x.note_by)), { ok: CHAPTER_READ_AR.saveNote }))) return undefined;
    return review(x, { feedback: t, note_only: true }, CHAPTER_READ_AR.saved);
  };
  const deleteNote = async (x) => {
    if (!(await confirm(CHAPTER_READ_AR.deleteAsk(noteWho(x.note_by)), { danger: true, ok: CHAPTER_READ_AR.deleteNote }))) return undefined;
    return review(x, { feedback: '', note_only: true }, CHAPTER_READ_AR.deleted);
  };
  // سلسلة ملاحظات الفصل (المرحلة 7): الرد رسالة جديدة في السلسلة بلا تأكيد استبدال، و«تمت» وإعادة الفتح فعل منفصل بلا بريد
  const replyNote = async (x) => {
    const t = text.trim();
    if (!t) return toast(CHAPTER_READ_AR.emptyText);
    return review(x, { feedback: t, note_only: true }, CHAPTER_READ_AR.saved);
  };
  const threadState = async (root, state) => {
    setBusy(true);
    const r = await write('admin.chapter-note-state', { note_id: root.id, state }).catch((e) => ({ success: false, message: e?.message }));
    setBusy(false);
    if (!r.success) { toast(r.message, 'error'); return false; }
    return true;
  };
  const follow = { canWrite, busy, edit, text, setText, setEdit, markRead, saveNote, deleteNote, replyNote, threadState };
  const open = reading && order.some((x) => x.key === reading) ? order.find((x) => x.key === reading) : null;
  // إغلاق القارئ يعيد التركيز إلى زر «اقرأ» في صف الفصل نفسه
  const closeReader = () => {
    const k = reading;
    setReading(null);
    requestAnimationFrame(() => document.querySelector(`.cps-secs li[data-chapter="${CSS.escape(k || '')}"] [data-testid="chapter-read"]`)?.focus());
  };
  const inZone = !!ws?.host && !phone;
  // في مساحة العمل ينتظر القارئ منطقته الثالثة، فلا يُركّب في موضعه ثم يُنقل (وميض وفقد تركيز في الرابط العميق)
  const waitHost = !!ws && !ws.host && !phone;
  const quiet = !open && inZone && active && first ? order.find((x) => x.key === first) || null : null;
  const shown = open || quiet;
  const reader = shown ? <ChapterReader key={shown.key} quiet={!open} at={readAt?.section === shown.key ? readAt : null} doc={doc} x={shown} order={order} onGo={setReading} onClose={closeReader} follow={follow} participantId={participantId} phone={phone} scores={scores} /> : null;
  const list = (items) => (
    <ol className="cps-secs dy-list">{items.map((x) => <ChapterRow key={x.id} x={x} {...info.get(x.key)} follow={follow} on={reading === x.key} inReader={shown?.key === x.key}
      notes={notesOf === x.id} onNotes={() => setNotesOf(notesOf === x.id ? null : x.id)} onRead={() => setReading(reading === x.key ? null : x.key)} />)}</ol>
  );
  return (
    <div className="xsp dy" data-expert-spine>
      {inZone && reader && createPortal(reader, ws.host)}
      <h2 aria-live="polite" data-testid="read-counter">{chaptersLineAr(counts)}</h2>
      {/* الشريط زينة ومفتاحه يقوله بالكلمات والأعداد، والنقر على قطعته اختصار لـ«اقرأ» في سطرها */}
      {counts.total > 0 && <div className="chl-strip" aria-hidden="true">{order.filter((x) => needOf(x).seg).map((x) => <i key={x.key} className={`is-${needOf(x).seg}${reading === x.key ? ' is-on' : ''}`} title={`${x.n ? `${x.n}. ` : ''}${x.title}`} onClick={() => setReading(x.key)} />)}</div>}
      <div className="chl-key">
        {counts.total > 0 && <p data-testid="strip-key">{stripKeyAr(counts).map(([k, t, n]) => <span key={k} className={`is-${k}`}>{t} {n}</span>)}</p>}
        <div className="chl-tools">
          {order.length > 1 && <button type="button" className="stg-act quiet" data-testid="chapters-order" onClick={() => setByDoc((v) => !v)}>{byDoc ? CAP_CHAPTERS_AR.byNeed : CAP_CHAPTERS_AR.byDoc}</button>}
          {tools}
        </div>
      </div>
      <div className={`xsp-body${open && !phone && !inZone && !waitHost ? ' reading' : ''}`}>
      <div className="xsp-list" data-order={byDoc ? 'doc' : 'need'}>
      {!byDoc ? list(byNeed(order, needOf)) : units.map((u) => (
        <div key={u.key} className="xsp-unit" data-unit={u.key} data-closing-group={u.closing || undefined}>
          {(u.items.length > 1 || u.closing) && <h3 className="xsp-unit-t">{u.title}</h3>}
          {u.line && <p className="dy-s">{u.line}</p>}
          {/* معيار الإطار مرة واحدة في رأس الوحدة لا تحت كل فصل (قرار المالك 2026-12-06)، والتلميح على شارة المستوى باقٍ */}
          {frameCriteria(u.items).map((t) => <p key={t} className="dy-s cps-crit-line" data-testid="frame-criteria">{t}</p>)}
          {list(u.items)}
        </div>
      ))}
      </div>
      {open && !inZone && !waitHost && reader}
      </div>
      <div className="chl-foot">
        {onReadFull && <button type="button" className="stg-act quiet" data-testid="read-full" onClick={onReadFull}>{CHAPTER_READ_AR.readFull}</button>}
        {/* دليل الكلمات والإرشاد خلف إفصاح واحد مطوي (طلب المالك: الصفحة مليئة بالكلام) */}
        <details className="xsp-how" data-testid="how-to-read">
          <summary>{GAP_PANEL_AR.howToRead}</summary>
          <dl data-testid="chips-legend">{[...CAP_CHAPTERS_AR.legend, ...CHIPS_LEGEND_AR.slice(2)].map(([chip, means]) => <div key={chip}><dt>{chip}</dt><dd>{means}</dd></div>)}</dl>
          <p className="dy-s">ملاحظتك على الفصل لا تقفله، ويرى المشارك «{DOC_TERMS_AR.readByAdvisor}» حين تقرؤه.</p>
        </details>
      </div>
    </div>
  );
}

// سطر الفصل: رقمه واسمه وجملة حاله، ثم ما يُفعل به. العنوان والناقص والفحص تقفز إلى موضعها في «الوثيقة» (openDocAt)،
// و«اقرأ» يفتح القارئ وفيه القراءة والملاحظة. الفصل المخفي (مسودة لم تُكشف) نص بلا قفزات
function ChapterRow({ x, b, j, st, need, follow: f, on, inReader, notes, onNotes, onRead }) {
  const { kind } = need;
  const note = noteOf(x);
  const draft = chapterPhase(x) === 'draft';
  const editing = !inReader && (f.edit === x.id || f.edit === `${x.id}:reply`);
  const openNotes = !inReader && notes && threaded(x);
  const missing = b.missingCount > 0 && (
    <span className="xsp-miss" data-testid="chapter-missing">{CAP_CHAPTERS_AR.missing}{!j ? (b.missing.length ? b.missing.join('، ') : CAP_CHAPTERS_AR.missingN(b.missingCount))
      : j.missing.length ? j.missing.map((m, i) => <React.Fragment key={m.label}>{i ? '، ' : ''}<button type="button" className="gap-jump" data-testid="chapter-gap-jump" data-section={m.target.section} data-field={m.target.field} data-key={m.target.key || undefined} onClick={() => openDocAt(m.target)} aria-label={GAP_PANEL_AR.jump(x.title, m.label)}>{m.label}</button></React.Fragment>)
      : <button type="button" className="gap-jump" data-testid="chapter-gap-jump" data-section={j.title.section} onClick={() => openDocAt(j.title)} aria-label={GAP_PANEL_AR.jump(x.title, null)}>{CAP_CHAPTERS_AR.missingN(b.missingCount)}</button>}</span>
  );
  const fails = b.checks.length > 0 && <p className="dy-s is-late" data-testid="chapter-checks-text">{j?.check ? <button type="button" className="gap-jump" data-testid="chapter-check-jump" data-section={j.check.section} onClick={() => openDocAt(j.check)} aria-label={GAP_PANEL_AR.jumpCheck(x.title)}>{CHAPTER_BOARD_AR.checkLine}: {b.checks.join('، ')}</button> : <>{CHAPTER_BOARD_AR.checkLine}: {b.checks.join('، ')}</>}</p>;
  const notSent = draft ? <span data-testid="chapter-draft">{CHAPTER_READ_AR.draft}</span> : isSubmitted(x) ? null : CHAPTER_READ_AR.notStarted;
  // الفحص والنقص لا يخفيان أن الفصل جديد أو تغيّر بعد القراءة
  const news = !changedSinceRead(x) ? '' : !x.reviewed_at ? CAP_CHAPTERS_AR.unread : note ? CAP_CHAPTERS_AR.changedNote(note.who) : CAP_CHAPTERS_AR.changed;
  const say = kind === 'reply' ? <span className="dy-warn">{CHAPTER_THREAD_AR.awaiting}</span>
    : kind === 'note' && note ? <span className="dy-warn chl-note" data-testid="chapter-note">{note.who}{note.at ? `، ${dayMonth(note.at)}` : ''}: {note.text}</span>
    : kind === 'gap' ? <>{news}{news && missing && '، '}<span className="is-late">{notSent}{notSent && missing && '، '}{missing}</span></>
    : ['check', 'changed', 'unread'].includes(kind) ? news : kind === 'read' ? CAP_CHAPTERS_AR.read
    : <>{x.optional ? CAP_CHAPTERS_AR.optional : isClosingSection(x) ? CAP_CHAPTERS_AR.closing : ''}{(draft || !(x.optional || isClosingSection(x))) && <>{x.optional || isClosingSection(x) ? '، ' : ''}{notSent}</>}</>;
  const go = `stg-act${need.rank > 4 ? ' quiet' : ''}`;
  return (
    <li className={on ? 'xsp-on' : undefined} data-chapter={x.key} data-state={st} data-need={kind} data-standing={x.standing || undefined}>
      <span className="chl-n">{x.n || ''}</span>
      <div className="chl-t">
        <p className="dy-n">{j ? <button type="button" className="gap-jump xsp-title" data-testid="chapter-title-jump" onClick={() => openDocAt(j.title)} aria-label={GAP_PANEL_AR.jump(x.title, null)}>{x.title}</button> : x.title}<ChapterLevel s={x} /></p>
        {say && <p className="dy-s" data-testid="chapter-state">{say}</p>}
        {kind !== 'gap' && missing && <p className="dy-s is-late">{missing}</p>}
        {fails}
      </div>
      <div className="dy-a">
        {!inReader && threaded(x) && <button type="button" className={go} data-testid="chapter-notes" aria-expanded={openNotes} onClick={onNotes}>{CAP_CHAPTERS_AR.notes}<span className="sr-only">: {x.title}</span></button>}
        {canNote(x, f) && !x.threads_ready && x.note && !editing && <button type="button" className={go} data-testid="note-edit" onClick={() => startNote(x, f)}>{CHAPTER_READ_AR.editNote}<span className="sr-only">: {x.title}</span></button>}
        <button type="button" className={go} data-testid="chapter-read" aria-expanded={on} aria-controls={on ? 'xsp-reader' : undefined} onClick={onRead}>{CHAPTER_READ_AR.read} <span className="sr-only">{x.title}</span></button>
      </div>
      {(editing || openNotes) && <div className="dy-full"><ChapterFollow x={x} f={f} /></div>}
    </li>
  );
}

// ملاحظة الفصل وقراءته (المرحلة 5): «علّمه مقروءًا» حين تغيّر بعد قراءتك، و«ملاحظة» أو «عدّل الملاحظة» فعل منفصل.
// الملاحظة بكاتبها ووقتها من السجل (note_by)، و«عرض فقط» يقرأ ولا يرى زر كتابة
// صف البطاقة (chapter_note=false) لا يرى أزرارًا يرفضها الخادم: قرارها في لوحة القرار
const canNote = (x, f) => !!(f.canWrite && x.chapter_note !== false && x.sub_id && isSubmitted(x));
const startNote = (x, f) => { f.setEdit(x.id); f.setText(x.threads_ready ? '' : x.note || ''); };
function ChapterFollow({ x, f }) {
  const editing = f.edit === x.id;
  const can = canNote(x, f);
  const who = noteWho(x.note_by);
  return (
    <div className="xsp-follow" data-testid="chapter-follow">
      {x.note && !editing && !threaded(x) && <small className="xsp-note" data-testid="chapter-note"><b>{CHAPTER_READ_AR.at(who, x.note_by?.at ? date(x.note_by.at) : '')}:</b> {x.note}</small>}
      {threaded(x) && <ChapterThread x={x} f={f} can={can} />}
      {can && !editing && (
        <span className="la-row">
          {changedSinceRead(x) && <button type="button" className="btn-sm" disabled={f.busy} data-testid="mark-read" onClick={() => f.markRead(x)}>{CHAPTER_READ_AR.markRead}</button>}
          {/* مع السلسلة: «ملاحظة جديدة» بمربع فارغ (رسالة تُضاف)، وبلاها «عدّل الملاحظة» كما كان */}
          <button type="button" className="la-link" data-testid="note-edit" onClick={() => startNote(x, f)}>{x.threads_ready ? (x.note || hasThread(x) ? CHAPTER_THREAD_AR.newNote : CAP_CHAPTERS_AR.write) : x.note ? CHAPTER_READ_AR.editNote : CAP_CHAPTERS_AR.write}</button>
          {openThread(x) && <button type="button" className="la-link" data-testid="thread-reply" onClick={() => { f.setEdit(`${x.id}:reply`); f.setText(''); }}>{CHAPTER_THREAD_AR.reply}</button>}
        </span>
      )}
      {can && f.edit === `${x.id}:reply` && (
        <div className="xsp-edit" data-testid="thread-reply-box">
          <textarea autoFocus className="la-input" rows={3} maxLength={2000} placeholder={CHAPTER_THREAD_AR.replyPlaceholder} aria-label={`${CHAPTER_THREAD_AR.replyPlaceholder}: ${x.title}`} value={f.text} onChange={(e) => f.setText(e.target.value)} />
          <div className="la-row">
            <button type="button" className="btn-sm" disabled={f.busy || !f.text.trim()} data-testid="thread-send" onClick={() => f.replyNote(x)}>{CHAPTER_THREAD_AR.send}</button>
            <button type="button" className="btn-sm ghost" onClick={() => f.setEdit(null)}>{CHAPTER_READ_AR.cancel}</button>
          </div>
        </div>
      )}
      {can && editing && (
        <div className="xsp-edit">
          {x.note && <small className="la-muted" data-testid="note-meta">{CHAPTER_READ_AR.at(who, x.note_by?.at ? date(x.note_by.at) : '')}</small>}
          <textarea autoFocus className="la-input" rows={3} maxLength={4000} placeholder={CHAPTER_READ_AR.placeholder} aria-label={`${CHAPTER_READ_AR.placeholder}: ${x.title}`} value={f.text} onChange={(e) => f.setText(e.target.value)} />
          <div className="la-row">
            <button type="button" className="btn-sm" disabled={f.busy || !f.text.trim()} data-testid="note-save" onClick={() => f.saveNote(x)}>{CHAPTER_READ_AR.saveNote}</button>
            {x.note && <button type="button" className="btn-sm ghost danger" disabled={f.busy} data-testid="note-delete" onClick={() => f.deleteNote(x)}>{CHAPTER_READ_AR.deleteNote}</button>}
            <button type="button" className="btn-sm ghost" onClick={() => f.setEdit(null)}>{CHAPTER_READ_AR.cancel}</button>
          </div>
        </div>
      )}
    </div>
  );
}

// سلسلة ملاحظات الفصل (المرحلة 7، قرار المالك 2026-12-15): كل ملاحظة بكاتبها ووقتها وحالتها، وتحتها ردود الفريق والمشارك.
const whoOf = (by) => (by?.mine ? CHAPTER_THREAD_AR.you : by?.label) || '';
function ChapterThread({ x, f, can }) {
  return (
    <ol className="xsp-thread" data-testid="chapter-thread" aria-label={`${CHAPTER_THREAD_AR.title}: ${x.title}`}>
      {x.thread.map((t, i) => (
        <li key={t.id || i} className={`xsp-thread-root ${t.status}`} data-testid="thread-root" data-status={t.status}>
          <small className="xsp-note" data-testid="chapter-note"><b>{whoOf(t.by)}{t.at ? `، ${date(t.at)}` : ''}:</b> {t.body}</small>
          {x.threads_ready && t.id && <span className={t.status === 'open' ? 'la-chip warn' : 'la-chip ok'} data-testid="thread-status"> {CHAPTER_THREAD_AR[t.status]}</span>}
          {t.awaiting && <span className="la-chip warn" data-testid="thread-awaiting"> {CHAPTER_THREAD_AR.awaiting}</span>}
          {can && x.threads_ready && t.id && (
            <button type="button" className="la-link" disabled={f.busy} data-testid={t.status === 'open' ? 'thread-resolve' : 'thread-reopen'}
              onClick={() => f.threadState(t, t.status === 'open' ? 'resolved' : 'open')}>{t.status === 'open' ? CHAPTER_THREAD_AR.resolve : CHAPTER_THREAD_AR.reopen}</button>
          )}
          {t.replies?.length > 0 && (
            <ul className="xsp-thread-replies">
              {t.replies.map((r) => <li key={r.id} data-testid="thread-reply-item" data-kind={r.by?.kind}><small><b>{whoOf(r.by)}{r.at ? `، ${date(r.at)}` : ''}:</b> {r.body}</small></li>)}
            </ul>
          )}
        </li>
      ))}
    </ol>
  );
}

// مقاسات الوثيقة للورق (7.5 إلى 9 نقاط)، فعلى الشاشة لا ينزل خط عن 14px (10.5 نقطة). نمط الطباعة لا يُمس
export const screenType = (css) => String(css || '').replace(/(font(?:-size)?:[^;{}]*?)(\d+(?:\.\d+)?)pt/g, (m, a, n) => (Number(n) < 10.5 ? `${a}10.5pt` : m));

// الهاتف الداكن: ورقة الفصل شفافة على الصفحة، ونصها وخطوطها من رموز الصفحة نفسها. ألوان الوثيقة ثابتة للطباعة، فتُستبدل هنا وحدها،
// والرسوم وألوان مفاتيحها تُعكس مع حفظ صبغتها. الإطار معزول لا تصله الرموز، فتُقرأ قيمها من الصفحة. وcolor-scheme كالصفحة، وإلا رسمه المتصفح معتمًا
const DARK_MQ = '(prefers-color-scheme: dark)';
function usePhoneDark(phone) {
  const [dark, setDark] = useState(() => !!globalThis.matchMedia?.(DARK_MQ)?.matches);
  useEffect(() => {
    const mq = globalThis.matchMedia?.(DARK_MQ);
    const upd = () => setDark(!!mq?.matches);
    mq?.addEventListener?.('change', upd);
    return () => mq?.removeEventListener?.('change', upd);
  }, []);
  return phone && dark;
}
export function nightPaper(token) {
  const v = Object.entries({ ink: '--ui-text-graphite', soft: '--brand-muted', line: '--brand-line', gold: '--brand-gold-deep' }).map(([k, t]) => `--n-${k}:${token(t)};`).join('');
  const own = ':not(svg,svg *,.cp-heat,.cp-heat *)';
  return `:root{${v}color-scheme:dark}body{color:var(--n-ink)}body *${own}{color:inherit!important;border-color:var(--n-line)!important}`
    + `body :is(small,th,figcaption,.cp-f>b,.cp-ref,.cp-why,.cp-legend,.mi-legend)${own}{color:var(--n-soft)!important}body :is(a,.cp-rev,.tag)${own}{color:var(--n-gold)!important}`
    + 'svg,.cp-heat,:is(.cp-legend,.mi-legend) i{filter:invert(.87) hue-rotate(180deg) brightness(1.15)}';
}

// قارئ الفصل (المرحلة 4): إجابات الفصل بعارض ملف العمل الكامل نفسه (chapterHtml في brand/capstone.js) داخل إطار معزول
// بلا نصوص برمجية، فلا يتسرب نمط الوثيقة إلى اللوحة. السابق والتالي بترتيب الوثيقة، و«التالي غير المقروء» يلتف،
// ومفاتيح الطابور نفسها (navKey) والقارئ مفتوح يُسكت طابور المبادرات (data-qbusy). على الهاتف لوح بعرض الشاشة
// quiet: عرض أول فصل لم يُقرأ في العمود الرملي قبل أن يُختار فصل، فلا تركيز ولا مفاتيح ولا تنقل.
function ChapterReader({ doc, x, order, onGo, onClose, follow, participantId, phone, scores = null, at = null, quiet = false }) {
  const head = useRef(null);
  const frame = useRef(null);
  const [html, setHtml] = useState(null);
  const [failed, setFailed] = useState(false);
  const { prev, next, index } = neighbours(order, x.key);
  const unread = nextUnread(order, x.key);
  useEffect(() => { if (!quiet) head.current?.focus(); }, [x.key, quiet]);
  useEffect(() => {
    let live = true;
    setHtml(null); setFailed(false);
    import('../../../src/lib/brand/capstone.js').then((B) => { if (live) setHtml({ body: B.chapterHtml(doc, x.key, { empties: !x.draft_hidden }), style: screenType(B.STYLE) }); }).catch((e) => { console.error(e); if (live) setFailed(true); });
    return () => { live = false; };
  }, [doc, x.key]);
  useEffect(() => {
    if (quiet) return undefined;
    const k = (e) => { const to = readerKey(e); const dest = to === 'next' ? next : to === 'prev' ? prev : null; if (dest) { e.preventDefault(); onGo(dest); } else if (readerEscape(e)) onClose(); };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [next, prev, onGo, onClose, quiet]);
  // الارتفاع من المحتوى نفسه (body)، لا من scrollHeight الجذر الذي لا ينزل عن ارتفاع الإطار الحالي فيبقى فراغ تحت الفصل القصير
  const fit = () => {
    const d = frame.current?.contentDocument; const b = d?.body;
    if (!b || !frame.current) return;
    const cs = d.defaultView?.getComputedStyle(b);
    const h = Math.ceil(b.getBoundingClientRect().height + (parseFloat(cs?.marginTop) || 0) + (parseFloat(cs?.marginBottom) || 0));
    frame.current.style.height = `${Math.max(48, h)}px`;
  };
  // المحتوى يعيد التدفق بعد التحميل (خطوط، جداول تلتف، تدوير الهاتف): يُعاد القياس مع كل تغير في حجمه
  const ro = useRef(null);
  const onFrameLoad = () => {
    fit();
    ro.current?.disconnect();
    const d = frame.current?.contentDocument;
    if (d?.documentElement && typeof ResizeObserver !== 'undefined') { ro.current = new ResizeObserver(() => fit()); ro.current.observe(d.documentElement); }
    if (at) jumpTo(at.field, at.key);
  };
  // القفزة إلى حقل داخل الفصل: الحقل المكتوب أو مرساة الناقص (chapterHtml empties)، وإلا بداية الفصل
  const jumpTo = (field, key = null) => { const d = frame.current?.contentDocument; if (d) scrollDocTo(d, { section: x.key, field, ...(key ? { key } : {}) }); };
  useEffect(() => { if (at && frame.current?.contentDocument?.body?.childElementCount) jumpTo(at.field, at.key); }, [at?.n]);
  useEffect(() => () => ro.current?.disconnect(), []);
  // المسودة تُعرض للقراءة وحدها بشريط ظاهر (المرحلة ب): الإدارة ترى ما كتبه المشارك ولو لم يُرسله. ما لم يبدأ وحده فارغ
  const draft = chapterPhase(x) === 'draft';
  const empty = !x.status;
  const night = usePhoneDark(phone);
  const src = html?.body ? `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><link rel="stylesheet" href="/fonts/fonts.css">${html.style}<style>:root body *{font-family:inherit}html,body{max-width:100%}body{margin:0;padding:.25rem 0;background:transparent;overflow-x:auto;font-family:"Noto Kufi Arabic","Noto Sans",system-ui,sans-serif;font-size:10.5pt;line-height:1.7}small{font-size:10.5pt}table{display:block;max-width:100%;overflow-x:auto;border-collapse:collapse}th,td{text-align:start;vertical-align:top;padding:.35rem 0;padding-inline-end:.8rem;border-bottom:1px solid color-mix(in srgb,currentColor 14%,transparent)}${night ? nightPaper((t) => getComputedStyle(head.current || document.body).getPropertyValue(t).trim()) : ''}</style></head><body>${html.body}</body></html>` : '';
  return (
    <section id={quiet ? undefined : 'xsp-reader'} className={`xsp-reader${phone ? ' phone' : ''}`} data-testid={quiet ? 'chapter-preview' : 'chapter-reader'} data-reading={x.key} data-qbusy={quiet ? undefined : ''} aria-labelledby="xsp-reader-h">
      <div className="xsp-reader-head">
        <h3 id="xsp-reader-h" ref={head} tabIndex={-1}>{x.n ? `${x.n}. ` : ''}{x.title}</h3>
        {!quiet && <button type="button" className="stg-act quiet" data-testid="reader-close" onClick={onClose} aria-label={CHAPTER_READ_AR.close}>أغلق</button>}
      </div>
      {isSubmitted(x) && (changedSinceRead(x) && x.reviewed_at ? <p className="dy-s" data-testid="reader-changed">{CHAPTER_READ_AR.changedAt(x.updated_at ? date(x.updated_at) : '')}</p>
        : <p className="dy-s">{changedSinceRead(x) ? CAP_CHAPTERS_AR.unread : CAP_CHAPTERS_AR.read}</p>)}
      {!quiet && (
        <nav className="xsp-reader-nav" aria-label={`${CHAPTER_READ_AR.keysHint}. الفصل ${index + 1} من ${order.length}`}>
          <button type="button" className="stg-act quiet" disabled={!prev} data-testid="reader-prev" onClick={() => onGo(prev)} title={`${CHAPTER_READ_AR.prev} (→ أو K)`}>{CHAPTER_READ_AR.prev}</button>
          <button type="button" className="stg-act quiet" disabled={!next} data-testid="reader-next" onClick={() => onGo(next)} title={`${CHAPTER_READ_AR.next} (← أو J)`}>{CHAPTER_READ_AR.next}</button>
          <button type="button" className="stg-act" disabled={!unread} data-testid="reader-next-unread" onClick={() => onGo(unread)}>{unread ? CHAPTER_READ_AR.nextUnread : CHAPTER_READ_AR.noUnread}</button>
        </nav>
      )}
      {changedSinceRead(x) && x.reviewed_at && participantId && <ChapterSince participantId={participantId} chapterKey={x.key} />}
      {draft && !x.deferred && <DraftBanner at={x.updated_at} />}
      {x.deferred && x.lock_ar ? <p className="la-muted" data-testid="reader-locked">{x.lock_ar}</p>
        : empty ? <p className="la-muted" data-testid="reader-empty">{x.missing && !x.complete ? `${CHAPTER_READ_AR.notStarted}، ${CAP_CHAPTERS_AR.missing}${CAP_CHAPTERS_AR.missingN(x.missing)}` : CHAPTER_READ_AR.notStarted}</p>
        : failed ? <p className="la-muted" role="alert">{CHAPTER_READ_AR.failed}</p>
        : !html ? <p className="la-muted">{CHAPTER_READ_AR.loading}</p>
        : !html.body ? <p className="la-muted" data-testid="reader-empty">{CHAPTER_READ_AR.empty}</p>
        : <div className={quiet ? 'xsp-peek' : undefined}><iframe ref={frame} className={`xsp-frame${draft ? ' draft' : ''}`} data-testid="reader-frame" data-draft={draft || undefined} title={x.title} sandbox="allow-same-origin" srcDoc={src} onLoad={onFrameLoad} /></div>}
      {quiet && <button type="button" className="stg-act" data-testid="preview-open" onClick={() => onGo(x.key)}>{CAP_CHAPTERS_AR.more}</button>}
      {/* ما ينقص الفصل: كل حقل رابط يقفز إلى موضعه في القارئ نفسه (المسودة المخفية بلا روابط) */}
      {!x.complete && !x.optional && !empty && !isClosingSection(x) && (
        html?.body && !x.draft_hidden && Array.isArray(x.missing_fields) && x.missing_fields.length
          ? <small className="la-muted xsp-lack" data-testid="reader-missing">{CHAPTER_BOARD_AR.missingOf('')}{x.missing_fields.map((f, i) => <React.Fragment key={f}>{i ? '، ' : ''}<button type="button" className="la-link gap-jump" data-testid="reader-field-jump" data-field={f} data-key={x.missing_keys?.[i] || undefined} onClick={() => jumpTo(f, x.missing_keys?.[i] || null)} aria-label={GAP_PANEL_AR.jump(x.title, f)}>{f}</button></React.Fragment>)}</small>
          : Number(x.missing) > 0 && <small className="la-muted xsp-lack">{CAP_CHAPTERS_AR.missing}{CAP_CHAPTERS_AR.missingN(x.missing)}</small>)}
      <ChapterCriteria criteria={x.criteria} scores={scores} assessed={doc?.rubric || null} />
      <ChapterFollow x={x} f={follow} />
    </section>
  );
}

// شريط المسودة (المرحلة ب): «مسودة لم تُرسل، آخر تعديل منذ …» لما في اليوم، وإلا لحظته بتوقيت المشاهد (Moment)
function DraftBanner({ at }) {
  const ago = at ? agoAr(at) : null;
  return (
    <div className="xsp-draft" role="note" data-testid="reader-draft">
      <b>{CHAPTER_READ_AR.draft}</b>
      {at && <>، {CHAPTER_READ_AR.draftEdited} {ago || <Moment at={at} />}</>}
      <small className="la-muted">{CHAPTER_READ_AR.draftReadOnly}</small>
    </div>
  );
}

// ما تغيّر في الفصل منذ آخر نسخة مسلّمة قبل قراءتك (المرحلة 5): تقريبي معلن، يُجلب عند فتحه وحده (admin.capstone-chapter-since)
function ChapterSince({ participantId, chapterKey }) {
  const [d, setD] = useState(null);
  const load = async (e) => {
    if (!e.currentTarget.open || d) return;
    const r = await L('admin.capstone-chapter-since', { participant_id: participantId, key: chapterKey });
    setD(r.success ? r : { failed: r.message || CHAPTER_READ_AR.failed });
  };
  return (
    <details className="xsp-since" data-testid="chapter-since" onToggle={load}>
      <summary>{CHAPTER_READ_AR.sinceShow}</summary>
      {!d ? <Spinner /> : d.failed ? <p className="la-muted" role="alert">{d.failed}</p>
        : !d.from ? <p className="la-muted">{CHAPTER_READ_AR.sinceNone}</p>
        : (<>
          <p className="la-muted small"><b>{CHAPTER_READ_AR.since(d.from.version, d.from.at ? date(d.from.at) : '')}</b> {CHAPTER_READ_AR.sinceNote}</p>
          {d.fields.length ? <FieldChanges fields={d.fields} /> : <p className="la-muted">{CHAPTER_READ_AR.sinceSame}</p>}
        </>)}
    </details>
  );
}

// جدول تغيّر الحقول بالفرق كلمةً بكلمة (FieldDiff): مصدر واحد لـ«ما تغيّر منذ النسخة السابقة» و«ما تغيّر منذ قراءتك»
export function FieldChanges({ fields }) {
  return (
    <TableWrap><table className="la-table"><thead><tr><th>الحقل</th><th>التغيير</th></tr></thead><tbody>
      {fields.map((f) => <tr key={f.key}><td>{f.label}</td><td><FieldDiff before={valueText(f.before)} after={valueText(f.after)} link="la-link" muted="la-muted" /></td></tr>)}
    </tbody></table></TableWrap>
  );
}

const STATUS = STATUS_TITLES_ADMIN;
// الشارات بـStatusChip والنبرة من labels (المرحلة 17)، فلا نبرة في سطر الشاشة
const CapChip = ({ status }) => <StatusChip status={status} labels={STATUS} tones={CAPSTONE_STATUS_TONE} />;
// domain: «الراعي: …» شارةً ثانوية في جدول المبادرات (المفردات الموحدة)
const SponsorChip = ({ state, domain = false }) => <StatusChip status={state} labels={domain ? { [state]: domainBadgeAr('sponsor', SPONSOR[state]) } : SPONSOR} tones={SPONSOR_STATE_TONE} />;
// المبادرة بلا اسم: NO_TITLE خافتًا ومعه اسم المشارك (المرحلة 17)
export const Untitled = ({ name }) => <span className="cps-untitled"><span className="la-muted">{NO_TITLE}</span>{name ? <small className="la-muted"> ({name})</small> : null}</span>;
// أسباب الخانة الغائبة، يقرؤها Missing في title ونصه المقروء
export const CAP_MISSING = { org: 'بلا جهة', scope: 'لم يُحدد النوع', ready: 'لم تُحسب', score: 'لم تُقيَّم', at: 'لم تُسلَّم', lead: 'لم يُحسب' };
const SCOPE = { project: 'مشروع', program: 'برنامج', portfolio: 'محفظة' };
// حالة الراعي من الخادم (sponsor_state): «انتهت مهلة الرابط» مشتقة هناك من sponsor_expires_at (تصور المرحلة 2، 2.2)
const SPONSOR = SPONSOR_STATE_AR;

// kind: 'working' ملف العمل الكامل، و'institutional' الوثيقة المؤسسية (تُحجب حتى تكتمل الأسئلة العشرة).
// شاشات الإدارة مراجع: ملحق المراجع بخيار صريح (annex، المرحلة 21) لا بمجرد وصول الحقل
// win: نافذة فُتحت متزامنة مع النقرة قبل طلب الخادم (ملف النسخة المحفوظة)، فلا يحجبها المتصفح
export async function openDoc(doc, toast, kind = 'working', onBlocked = null, options = { annex: true }, pdf = null, win = window.open('', '_blank')) {
  const [{ writeDocument }, { renderInitiative }] = await Promise.all([import('../../../src/lib/brand/doc.js'), import('../../../src/lib/brand/institutional.js')]);
  const r = renderInitiative(doc, kind, options);
  if (r.blocked) { win?.close(); if (onBlocked) onBlocked(r.missing); else toast(r.message, 'error'); return false; }
  // pdf: تذكرة admin.capstone المربوطة ببصمة الوثيقة، فيأخذ «تحميل PDF» في نافذتها المسار المتجهي
  if (!writeDocument(win, r.meta, r.body, pdf ? { pdf: async () => pdf } : {})) { toast('اسمح بالنوافذ المنبثقة لعرض الوثيقة'); return false; }
  return true;
}

// فتح الوثيقة في نافذة بمؤشر التقدم الواحد: النافذة تُفتح متزامنة مع النقرة (لا يحجبها المتصفح)، ثم تُكتب فيها الوثيقة
export async function openTracked(label, fn) {
  const win = window.open('', '_blank');
  const prog = exportProgress.start(label, EXPORT_PROGRESS_AR.open);
  // حُجبت (أسئلة ناقصة) أو منع المتصفح النافذة: سبب ذلك ظاهر في مكانه، فلا يُعلن «فُتحت»
  try { if ((await fn(win)) === false) prog.clear(); else prog.done(EXPORT_PROGRESS_AR.opened); } catch (e) { console.error(e); prog.fail(downloadErrorAr(e)); }
}

// قائمة «تنزيل ▾» في رأس صفحة المبادرة: <details> بموضع نسبي فتنفتح القائمة تحت الزر مباشرة، وتُزاح أفقيًا إن جاوزت الشاشة (menuShift).
// الإزاحة بالموضع لا بـtransform، فلا تصير القائمة حاوية لنافذة «تصدير المبادرات» الثابتة
export function DownloadMenu({ children }) {
  const ref = useRef(null);
  const menu = useRef(null);
  const [shift, setShift] = useState(0);
  const now = useRef(0);
  const [open, setOpen] = useState(false);
  // إغلاق القائمة يعيد التركيز إلى زرها، فلا يسقط إلى body حين يختفي العنصر المركّز داخل القائمة المغلقة (لوحة المفاتيح وقارئ الشاشة)
  const close = () => { if (ref.current?.open) { ref.current.open = false; ref.current.querySelector('summary')?.focus(); } };
  // الصندوق يُقاس بلا الإزاحة الحالية، فلا تتراكم الإزاحات بين فتح وآخر أو عند تغيير حجم النافذة
  const measure = () => {
    const el = menu.current;
    const r = ref.current?.open && el?.getBoundingClientRect();
    if (!r) return;
    const next = menuShift({ left: r.left - now.current, right: r.right - now.current, width: r.width }, document.documentElement.clientWidth || window.innerWidth);
    if (next !== now.current) { now.current = next; el.style.right = next ? `${-next}px` : ''; el.style.left = next ? 'auto' : ''; }
    setShift(next);
  };
  const place = () => requestAnimationFrame(measure);
  // عند الفتح يُقاس ويُزاح قبل الرسم (useLayoutEffect والكتابة في النمط مباشرة)، فلا تظهر القائمة إطارًا خارج الشاشة ثم تقفز
  useLayoutEffect(() => { if (open) measure(); }, [open]);
  // تمدد قسم الوثيقة النهائية داخل القائمة يغيّر عرضها: يُعاد القياس
  useEffect(() => {
    if (!open || typeof ResizeObserver === 'undefined' || !menu.current) return undefined;
    const ro = new ResizeObserver(() => measure());
    ro.observe(menu.current);
    return () => ro.disconnect();
  }, [open]);
  useEffect(() => {
    const out = (e) => { if (ref.current?.open && !ref.current.contains(e.target)) close(); };
    const esc = (e) => { if (e.key === 'Escape' && ref.current?.open) close(); };
    document.addEventListener('mousedown', out);
    document.addEventListener('keydown', esc);
    window.addEventListener('resize', place);
    return () => { document.removeEventListener('mousedown', out); document.removeEventListener('keydown', esc); window.removeEventListener('resize', place); };
  }, []);
  return (
    <details className="cps-dl" data-testid="cps-download" ref={ref} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary data-testid="cps-download-btn">تنزيل</summary>
      <div ref={menu} className="cps-dl-menu cps-dl-panel" data-testid="cps-download-menu" style={shift ? { right: `${-shift}px`, left: 'auto' } : undefined}>
        {children(close)}
      </div>
    </details>
  );
}

// تحميل الوثيقة النهائية PDF (المرحلة 21): زر أساسي ولوح صغير. «نسخة للإرسال» (الافتراض) بلا ملحق المراجع ولا صفحة القرار ولا ملحق
// ما ينقص، أو «نسخة كاملة»، ومفاتيح ثلاثة للتعديل اليدوي. الخيارات لكل تنزيل ولا تُحفظ. الوثيقة من الخادم لحظة الطلب مع تذكرة
// مربوطة ببصمتها، ويُسجَّل التنزيل admin.docExport. الملف عبر downloadBest فيطابق ما يُرى، وبلا نسبة الجاهزية
const EXPORT_SWITCHES = [['decision', 'صفحة القرار'], ['annex', 'ملحق المراجع'], ['appendix', 'ملحق ما ينقص'], ['qr', 'رمز التحقق']];
// qr: حالة الرمز من الخادم (qrStateFor): { qr, available, reason }. المفتاح يُفعَّل للمعتمدة ذات البصمة المجمّدة غير المحجوبة وحدها،
// وسبب تعطيله سطر ظاهر تحته قبل التحميل (DOC_QR_EXPORT_AR)، لا تلميح title
// canWrite: النسخة النظيفة بصلاحية نسخة المالك (قرار المالك 2026-12-09): المدير القارئ لا يرى مفتاحها، والخادم يرفضها له (docExportGuard)
// inline: داخل قائمة «تنزيل ▾» تُعرض الخيارات في القائمة نفسها قسمًا يتمدد، لا لوحًا عائمًا داخل لوح عائم. onStart: يغلق القائمة
// عند بدء التحميل، ومؤشر التقدم الواحد في الصفحة (ExportProgress) يبقى ظاهرًا بعدها
export function FinalDocExport({ participantId, approved = false, qr = null, canWrite = false, inline = false, onStart = null }) {
  const available = approved && !!qr?.available;
  const canQr = available && qr?.qr !== false;
  const reason = qr?.reason || (!approved ? 'draft' : !available ? 'unissued' : canQr ? null : 'withheld');
  const { toast } = useUI();
  const [open, setOpen] = useState(false);
  const [preset, setPreset] = useState('send');
  const [opts, setOpts] = useState(null);
  const [mod, setMod] = useState(null);
  const [busy, setBusy] = useState('');
  // نسخة نظيفة بلا ختم ولا علامة ولا رمز تحقق (قرار المالك 2026-12-02)، والافتراض نسخة الحالة بختمها
  const [clean, setClean] = useState(false);
  const trigger = useRef(null);
  const wrap = useRef(null);
  const panel = useRef(null);
  const close = () => { setOpen(false); trigger.current?.focus(); };
  useEffect(() => { if (open) panel.current?.querySelector('input[type=radio]:checked')?.focus(); }, [open]);
  useEffect(() => {
    if (!open || busy) return undefined;
    const out = (e) => { if (wrap.current && !wrap.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', out);
    return () => document.removeEventListener('mousedown', out);
  }, [open, busy]);
  useEffect(() => { if (open && !mod) import('../../../src/lib/brand/institutional.js').then(setMod); }, [open, mod]);
  const base = mod?.EXPORT_PRESETS[preset];
  const options = base ? { ...base, ...(opts || {}), ...(canQr ? {} : { qr: false }) } : null;
  const pick = (p) => { setPreset(p); setOpts(null); };
  const download = async () => {
    if (!options) return;
    const ios = isIOS();
    const win = ios ? window.open('', '_blank') : null;
    setBusy('لحظة…');
    const prog = exportProgress.start(DL_LABEL_AR.final);
    let why = null;
    onStart?.();
    try {
      const r = await L('admin.doc-export', { participant_id: participantId, preset, options, clean: canWrite && clean });
      if (!r.success) { win?.close(); setBusy(''); prog.fail(r.message); return toast(r.message, 'error'); }
      const [{ finalDocument }, { downloadBest }, { stampByStage }] = await Promise.all([import('../../../src/lib/brand/institutional.js'), import('../../../src/lib/brand/pdf.js'), import('../../../src/lib/brand/stage-stamp.js')]);
      const asClean = canWrite && clean;
      const out = stampByStage(finalDocument(r.doc, asClean ? { ...options, qr: false } : options), r.stage, { clean: asClean });
      const how = await downloadBest(out.meta, out.body, { server: r.pdf, onProgress: (t, i) => { setBusy(t); prog.onProgress(t, i); }, win, onFallback: (x) => { why = x; } });
      setOpen(false);
      // السطر من سبب البديل نفسه (غير مهيأ أو تعذّر)، لا من وجود r.pdf
      prog.done(undefined, fallbackNote(how, why));
      toast(downloadDoneAr(how, why !== 'unconfigured', ios));
    } catch (e) {
      console.error(e);
      win?.close();
      prog.fail(downloadErrorAr(e));
      toast(downloadErrorAr(e));
    }
    setBusy('');
  };
  return (
    <span className={`cps-export${inline ? ' cps-export-inline' : ''}`} ref={wrap}>
      <button type="button" ref={trigger} className="btn-sm primary" aria-expanded={open} onClick={() => setOpen((x) => !x)} data-testid="final-export-toggle">تنزيل الوثيقة النهائية PDF</button>
      {open && (
        <div ref={panel} className={inline ? 'cps-export-panel cps-export-panel-inline' : 'la-card cps-export-panel'} role="group" data-testid="final-export-panel" onKeyDown={(e) => { if (e.key === 'Escape' && !busy) { e.stopPropagation(); close(); } }} aria-label="خيارات الوثيقة النهائية">
          <div className="la-row" role="radiogroup" aria-label="النسخة">
            {[['send', 'نسخة للإرسال'], ['full', 'نسخة كاملة']].map(([k, t]) => (
              <label key={k} className="row"><input type="radio" name={`cps-export-${participantId}`} checked={preset === k} onChange={() => pick(k)} /> {t}</label>
            ))}
          </div>
          <div className="la-row">
            {EXPORT_SWITCHES.map(([k, t]) => (
              <label key={k} className="row"><input type="checkbox" role="switch" aria-describedby={k === 'qr' && reason ? `cps-qr-why-${participantId}` : undefined} disabled={!options || (k === 'qr' && !canQr)} checked={k === 'qr' ? canQr && !!options?.qr : !!options?.[k]} onChange={(e) => setOpts((o) => ({ ...(o || {}), [k]: e.target.checked }))} /> {t}</label>
            ))}
          </div>
          {canWrite && <label className="row"><input type="checkbox" role="switch" checked={clean} onChange={(e) => setClean(e.target.checked)} data-testid="cps-clean" /> نسخة نظيفة بلا ختم ولا رمز تحقق</label>}
          {options && reason && <p className="la-muted small" id={`cps-qr-why-${participantId}`}>{DOC_QR_EXPORT_AR[reason]}</p>}
          {options && <p className="la-muted small" aria-live="polite">{mod.exportSummary(options, { approved, available })}</p>}
          <div className="la-row">
            <button type="button" className="btn-sm primary" disabled={!options || !!busy} onClick={download} data-testid="final-export-go">{busy || 'تنزيل'}</button>
            <button type="button" className="btn-sm ghost" disabled={!!busy} onClick={close}>إلغاء</button>
          </div>
        </div>
      )}
    </span>
  );
}

// موقع الفصل من مستوى الوثيقة (المرحلة 4): مستوى القائد في إطار الفصل، ومطلوب أو اختياري أو باقٍ بقاعدة «لا فقد»،
// ومعيار المستوى في تلميح. كله من الخادم (capstone.js chapterLevel)، فلا قاعدة هنا. يقرؤه ملف المشارك أيضًا (PersonFile)
export function ChapterLevel({ s }) {
  if (!s?.standing) return null;
  const crit = (s.criteria || []).map((r) => `${r.title}: ${r.anchor}`).join('\n');
  return (
    <span className="cps-lvl">
      {LEVEL_AR[s.level] && <span className="la-chip" title={crit ? `معيار المستوى (الدرجة العليا)\n${crit}` : undefined}>{LEVEL_AR[s.level]}</span>}
      <StatusChip status={s.standing} labels={CHAPTER_STANDING_AR} tones={CHAPTER_STANDING_TONE} />
      {s.kept_fields > 0 && <span className="la-chip warn">{s.kept_fields === 1 ? 'حقل باقٍ مما كتبه' : `${s.kept_fields} حقول باقية مما كتبه`}</span>}
    </span>
  );
}

// طلب التعديل (الوثيقة الحية، المرحلة الثانية): القرار الثالث بعد القبول والإعادة، بحقوله من مكوّن القرار الواحد (DecisionForm)
export { ChangeRequestFields } from '../../../shared/ui/DecisionForm.jsx';

// طلب التعديل المفتوح على الوثيقة المعادة: نطاقه وموعده ومصدره، وملاحظة كل فصل كما تصل المشارك
export function OpenChangeRequest({ r }) {
  if (!r) return null;
  return (
    <section className="la-card" aria-label={CHANGE_REQUEST_AR.staffOpen} data-testid="open-change-request">
      <h3>{CHANGE_REQUEST_AR.staffOpen} <small className="la-muted">· {r.source === 'admin' ? 'من الإدارة' : 'من المراجع'}{r.by ? ` · ${r.by}` : ''}{r.at ? ` · ${date(r.at)}` : ''}</small></h3>
      <div className="la-row">
        <span className="la-chip">{r.scope === 'whole' ? CHANGE_REQUEST_AR.whole : CHANGE_REQUEST_AR.chapters}</span>
        <span className={`la-chip${r.overdue ? ' warn' : ''}`}>{CHANGE_REQUEST_AR.due}: {dateOnly(r.due_date)}{r.overdue ? ` · ${CHANGE_REQUEST_AR.overdue}` : ''}</span>
      </div>
      {r.reason && <p style={{ whiteSpace: 'pre-wrap' }}>{r.reason}</p>}
      {!!r.chapters?.length && <ul>{r.chapters.map((ch) => <li key={ch.key}><b>{ch.title}</b>{ch.note ? `: ${ch.note}` : ''}</li>)}</ul>}
    </section>
  );
}

// قرار الوثيقة بمكوّن واحد مع بوابة المستشار (تقرير خبراء الوثيقة، المرحلة 3): shared/ui/DecisionForm.jsx. ما يخص الإدارة هنا:
// الاعتماد دون تأييد الراعي بسبب مكتوب حين يُفعَّل التأييد، وتنبيهات بريد الراعي، و«قرر ثم التالي» في طابور القائمة
// onReady: هل اكتمل التقييم وهل القرار جاهز، فينتقل الذهبي من «اقرأ الوثيقة» إلى القرار (Detail)
function Review({ d, canWrite, onSaved, onFailed, hasNext = false, onReady = null }) {
  const { toast, confirm } = useUI();
  const c = d.capstone;
  const [waive, setWaive] = useState('');
  const [unsent, setUnsent] = useState(''); // سبب آخر إرسال لم يصل: سطر ثابت فوق الزر حتى تنجح المحاولة
  // نوع الإعادة من الخادم (returnKind): جولة ما بعد إعادة الراعي لا تُحسب، وبعد الاستنفاد إعادة استثنائية بسبب مكتوب
  // تعذّر التحقق من جولة الراعي (return_kind_unknown): لا يُفترض الاستنفاد، والخادم يحسم النوع عند الإعادة
  const kind = d.return_kind || (d.return_kind_unknown ? 'unknown' : ((c.revisions || 0) < d.max_revisions ? 'counted' : 'exhausted'));
  const round = { kind, revisions: c.revisions || 0, max: d.max_revisions };
  // تأييد الراعي مطفأ (قرار المالك 2026-12-02، الافتراض): القبول اعتماد بقرار المراجع وحده، بلا بريد راعٍ ولا سبب.
  // وبلا بريد صحيح للراعي لا يُطلب تأييد (قرار المالك 2026-11-14)، فالقبول اعتماد مباشر يسجّل الخادم سببه الثابت
  const endorse = d.sponsor_endorsement === true;
  const noSponsor = !endorse || !d.sponsor_email;
  // سبب الاعتماد دون تأييد راعٍ له بريد، بحد الخادم نفسه (عشرة أحرف، capstone.ts)
  const why = noSponsor ? '' : waive.trim();
  const waiveShort = !!why && why.length < 10;
  // أي خطأ يعيد تحميل الوثيقة، فلا تبقى الشاشة على حالة تغيّرت على الخادم. ومنه 409 stale: قرر غيرك للتو، فتظهر رسالة الخادم ثم القرار القائم.
  // المسودة في الجلسة تبقى، فإعادة التحميل لا تمحو ما كتبته
  return (
      <DecisionForm role="admin" view={(x) => <DecisionStage {...x} unsent={unsent} onReady={onReady} />} pid={d.participant_id} rubric={d.rubric} priority={d.priority || null} ai={d.ai} round={round}
        changeRequest={d.change_request?.enabled === true ? d.change_request : null} endorse={endorse} ui={DECISION_UI_ADMIN} confirm={confirm} inlineErrors={false}
        initial={{ scores: c.scores || {}, notes: c.notes || {}, note: c.review_note || '' }} disabled={!canWrite} hasNext={hasNext}
        weightNote={d.priority ? `أبعاد ${DIM[d.priority]} وزنها ×${PRIORITY_WEIGHT}.` : 'المستويات الثلاثة متساوية، فكل الأبعاد بوزن واحد.'}
        acceptAsk={acceptAskAr({ endorse, noSponsor, waive: why })}
        acceptLabel={!endorse ? DECISION_FORM_AR.acceptAdmin : noSponsor ? DECISION_FORM_AR.acceptAdminNoSponsor : why ? DECISION_FORM_AR.acceptAdmin : DECISION_FORM_AR.acceptAdminEndorse}
        acceptBody={{ waive_sponsor: why }} acceptBlocked={waiveShort ? 'اكتب سبب الاعتماد دون تأييد (عشرة أحرف على الأقل)' : null}
        submit={(body) => { setUnsent(''); return L('admin.capstone-review', { participant_id: d.participant_id, ...body }); }}
        onStale={(m) => { toast(m); onFailed(); }}
        onFailed={(r) => { setUnsent(r?.message || 'انقطع الاتصال'); onFailed(r); }}
        onDone={(r, o) => {
          toast(r.warning || (o.decision === 'request' ? CHANGE_REQUEST_AR.sent : o.decision === 'return' ? 'أُعيدت للمشارك' : r.capstone?.status === 'accepted' && !endorse ? 'قُيّمت الوثيقة، وتُعتمد بعد مهلة إعادة التقديم' : why || noSponsor ? 'اعتُمدت الوثيقة' : 'قُبلت وأُرسل طلب التأييد'));
          onSaved(r, o.andNext);   // تحديث العدّادات من L نفسه (CHANGES_PENDING)، وandNext: فتح التالية في الطابور (المرحلة 2)
        }}
        top={<>
          {/* البطاقة مسلَّمة لم تُراجَع والوثيقة عندك (دفعة لا تشترط اعتماد البطاقة): النص من الخادم (CARD_PENDING_REVIEWER_AR) */}
          {d.card_note && <p className="la-warn" role="note" data-card-pending>{d.card_note}</p>}
          {endorse && d.sponsor_self && <p className="la-warn" role="note">بريد الراعي في بطاقة المبادرة هو بريد المشارك نفسه، فلا يُرسل له طلب تأييد. القبول يعتمدها دون تأييد، أو أعدها له ليكتب بريد راعيها.</p>}
          {endorse && !!d.sponsor_warnings?.length && <p className="la-muted small" role="note">تنبيه عن بريد الراعي (لا يمنع القبول): {d.sponsor_warnings.join('، ')}. تأكد أنه صاحب قرار يعرف المبادرة قبل أن يُدعى.</p>}
        </>}
        acceptExtra={<>
          {!endorse && <p className="stg-note" role="note">قبولك يعتمد الوثيقة بدرجتها، فالاعتماد للمراجع وحده.</p>}
          {endorse && noSponsor && <p className="stg-note" role="note">لا راعٍ فعلي في بطاقة المبادرة (الراعي توضيح لدوره، والمبادرة قد تكون افتراضية)، فقبولك يعتمد الوثيقة مباشرة.</p>}
          {!noSponsor && <label className="cps-note">اعتماد دون تأييد الراعي (اختياري، بسبب مكتوب)<input value={waive} placeholder="مثال: الراعي في إجازة طويلة، والجهة أكدت الرعاية بخطاب" onChange={(e) => setWaive(e.target.value)} /></label>}
        </>} />
  );
}

// درجة الوثيقة المستقلة والتظلم (المرحلة هـ): المدير يقرر التظلم بإبقاء الدرجة أو إعادة التقييم بالمعيار نفسه، بتعليل يصل
// المشارك. القرار منسوب لمن اتخذه في سجل التدقيق، والدرجة قبله محفوظة مع التظلم
export function PassPanel({ d, canWrite, onSaved }) {
  const { toast } = useUI();
  const p = d.pass;
  const [note, setNote] = useState('');
  const [mode, setMode] = useState('uphold');
  const [scores, setScores] = useState(() => d.capstone?.scores || {});
  const [busy, setBusy] = useState(false);
  if (!p?.score_line && !p?.appeal && !p?.resubmit?.used) return null;
  const open = p.appeal?.status === 'open';
  const decide = async () => {
    setBusy(true);
    const r = await L('admin.capstone-appeal', { participant_id: d.participant_id, decision: mode, note, ...(mode === 'rescore' ? { scores } : {}) });
    setBusy(false);
    if (!r.success) return toast(r.message, 'error');
    toast('سُجل قرار التظلم وأُبلغ المشارك');
    onSaved(r);
  };
  return (
    <section className="la-card" data-testid="pass-panel">
      <h3>درجة الوثيقة</h3>
      {p.score_line && <p><b>{p.score_line}</b>{p.threshold != null && <small className="la-muted"> · العتبة {p.threshold}{p.below ? ' · دونها' : ''}</small>}</p>}
      {p.resubmit?.used && <p className="la-muted">استخدم المشارك إعادة التقديم الواحدة{p.resubmit.until ? ` (المهلة ${p.resubmit.until})` : ''}.</p>}
      {p.attested_at && <p className="la-muted small">أقرّ المشارك بأصالة الوثيقة عند تقديمها.</p>}
      {p.appeal && !open && <p className="la-muted">التظلم: {p.appeal.status === 'rescored' ? 'أُعيد التقييم' : 'بقيت الدرجة'}{p.appeal.decided_by ? ' بقرار فريق البرنامج' : ''}{p.appeal.previous_score != null ? ` (كانت ${p.appeal.previous_score})` : ''}.</p>}
      {open && (
        <fieldset disabled={!canWrite || busy} data-testid="appeal-decide">
          <p className="la-warn" role="note">تظلم مفتوح: {p.appeal.reason}</p>
          <div className="la-row" role="radiogroup" aria-label="قرار التظلم">
            <label><input type="radio" name="appeal-decision" checked={mode === 'uphold'} onChange={() => setMode('uphold')} /> إبقاء الدرجة</label>
            <label><input type="radio" name="appeal-decision" checked={mode === 'rescore'} onChange={() => setMode('rescore')} /> إعادة التقييم</label>
          </div>
          {mode === 'rescore' && d.rubric.map((r) => (
            <div key={r.key} className="cps-crit"><b id={`appeal-crit-${r.key}`}>{r.title}</b>
              <div className="la-row" role="radiogroup" aria-labelledby={`appeal-crit-${r.key}`}>
                {[1, 2, 3, 4].map((n) => <button key={n} type="button" role="radio" aria-checked={scores[r.key] === n} aria-label={`${r.title}: ${n}`} className={`btn-sm ${scores[r.key] === n ? 'primary' : 'ghost'}`} onClick={() => setScores({ ...scores, [r.key]: n })}>{n}</button>)}
              </div>
              {scores[r.key] && r.anchors?.[scores[r.key] - 1] && <p className="la-muted small" aria-live="polite">{r.anchors[scores[r.key] - 1]}</p>}
            </div>
          ))}
          <label className="cps-note">تعليل القرار للمشارك<textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></label>
          <button className="btn-sm primary" disabled={note.trim().length < 10} onClick={decide}>{busy ? 'لحظة…' : 'سجّل القرار'}</button>
        </fieldset>
      )}
    </section>
  );
}

// الرأي الثاني عند الاستثناء (الوثيقة الحية، المرحلة الرابعة): المحفزات، وإسناد خبير غير المراجع الأول، والمقارنة بُعدًا ببُعد
// بين المراجع الأول والرأي الآلي والرأي الثاني، والقرار النهائي للإدارة. لا يراه المشارك، والقرار برأي ثانٍ أو دونه
export function SecondOpinionPanel({ d, canWrite, onSaved }) {
  const { toast, confirm } = useUI();
  const sp = d.second;
  const [expert, setExpert] = useState('');
  const [due, setDue] = useState(() => sp?.due_default || '');
  const [mode, setMode] = useState('keep');
  const [scores, setScores] = useState(() => ({ ...(d.capstone?.scores || {}) }));
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState('');
  const [local, setLocal] = useState(null);
  const s = local || sp;
  if (!s || (!s.eligible && !s.request && !s.last && !s.decided)) return null;
  // الإسناد والإلغاء يعيدان اللوحة وحدها، والقرار يعيد صفحة الوثيقة كلها (adminGet) لأن الحالة والدرجة قد تتغيران
  const call = async (action, body, ok, whole = false) => {
    setBusy(action);
    const r = await L(action, { participant_id: d.participant_id, ...body });
    setBusy('');
    if (!r.success) return toast(r.message, 'error');
    toast(ok);
    if (whole) { setLocal(null); onSaved(r); } else setLocal(r.second || null);
  };
  const fromSecond = () => setScores({ ...(d.capstone?.scores || {}), ...(s.opinion?.scores || {}) });
  const decide = async () => {
    if (!(await confirm(mode === 'adjust' ? 'تُعدَّل درجات الوثيقة بما اخترت، ثم تُعتمد ما لم يبقَ سبب إبقاء آخر. متابعة؟' : 'يُثبَّت تقييم المراجع الأول، ثم تُعتمد الوثيقة ما لم يبقَ سبب إبقاء آخر. متابعة؟', { ok: mode === 'adjust' ? 'عدّل الدرجات' : 'ثبّت القرار' }))) return;
    call('admin.capstone-second-decide', { decision: mode, note, ...(mode === 'adjust' ? { scores } : {}) }, SECOND_AR.decided, true);
  };
  const lvl = (n) => (n ? RUBRIC_LEVEL_NAMES_AR[n - 1] : SECOND_AR.calNone);
  return (
    <section className="la-card" data-testid="second-opinion">
      <h3>{SECOND_AR.title}</h3>
      <p className="la-muted small">{SECOND_AR.note}</p>
      {s.triggers?.length > 0 && <p data-testid="second-triggers">{SECOND_AR.eligible}: {s.triggers.map((t) => <span key={t.key} className="la-chip warn">{t.label}</span>)}{s.pending && <span className="la-muted small"> · {SECOND_AR.held}</span>}</p>}
      {s.request && <p data-testid="second-request">{s.request.status === 'submitted' ? SECOND_AR.submitted : SECOND_AR.waiting}: <b>{s.request.expert?.name || ''}</b>
        {s.request.due_date ? <span className="la-muted"> · {SECOND_AR.due} {dateOnly(s.request.due_date)}</span> : null}
        {canWrite && s.request.status === 'open' && <button type="button" className="btn-sm ghost" disabled={!!busy} onClick={() => call('admin.capstone-second-cancel', {}, SECOND_AR.cancelled)}>{SECOND_AR.cancel}</button>}</p>}
      {s.decided && <p className="la-muted" data-testid="second-decided">{SECOND_AR.decide}: {s.decided.outcome === 'adjust' ? SECOND_AR.adjusted : SECOND_AR.kept}{s.decided.at ? ` · ${date(s.decided.at)}` : ''}{s.decided.note ? ` · ${s.decided.note}` : ''}</p>}
      {canWrite && s.can_request && (
        <fieldset disabled={!!busy} data-testid="second-assign">
          <legend>{SECOND_AR.request}</legend>
          {!s.experts?.length ? <p className="la-muted">{SECOND_AR.noExperts}</p> : (<>
            <label>{SECOND_AR.expert} <select className="la-input" value={expert} onChange={(e) => setExpert(e.target.value)} data-testid="second-expert">
              <option value="">{SECOND_AR.pickExpert}</option>
              {s.experts.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select></label>
            <label>{SECOND_AR.due} <input className="la-input" type="date" value={due} onChange={(e) => setDue(e.target.value)} /></label>
            <button type="button" className="btn-sm primary" disabled={!expert} onClick={() => call('admin.capstone-second-request', { expert_id: expert, due_date: due }, SECOND_AR.requested)}>{busy === 'admin.capstone-second-request' ? 'لحظة…' : SECOND_AR.request}</button>
          </>)}
        </fieldset>
      )}
      {s.compare?.length > 0 && (s.opinion || s.compare.some((r) => r.ai)) && (<>
        <h4>{SECOND_AR.compare}</h4>
        <TableWrap><table className="la-table" data-testid="second-compare"><thead><tr><th>البُعد</th><th>{SECOND_AR.first}</th><th>{SECOND_AR.ai}</th><th>{SECOND_AR.second}</th></tr></thead><tbody>
          {s.compare.map((r) => <tr key={r.key}><td>{r.title}</td><td>{lvl(r.first)}</td><td>{lvl(r.ai)}{r.ai_wide ? <span className="la-chip warn"> {SECOND_AR.gap}</span> : null}</td><td>{lvl(r.second)}{r.wide ? <span className="la-chip warn"> {SECOND_AR.gap}</span> : null}</td></tr>)}
        </tbody></table></TableWrap>
        {s.opinion?.note && <p className="la-muted">{SECOND_AR.second}: {s.opinion.note}</p>}
      </>)}
      {canWrite && s.can_decide && (
        <fieldset disabled={!!busy} data-testid="second-decide">
          <legend>{SECOND_AR.decide}</legend>
          {s.appeal_open && <p className="la-warn small" role="note">{SECOND_AR.appealNote}</p>}
          {!s.opinion && <p className="la-muted small">{SECOND_AR.decideWithout}</p>}
          <div className="la-row" role="radiogroup" aria-label={SECOND_AR.decide}>
            <label><input type="radio" name="second-decision" checked={mode === 'keep'} onChange={() => setMode('keep')} /> {SECOND_AR.keep}</label>
            <label><input type="radio" name="second-decision" checked={mode === 'adjust'} onChange={() => { setMode('adjust'); if (s.opinion) fromSecond(); }} /> {SECOND_AR.adjust}</label>
          </div>
          {mode === 'adjust' && d.rubric.map((r) => (
            <div key={r.key} className="cps-crit"><b id={`second-crit-${r.key}`}>{r.title}</b>
              <div className="la-row" role="radiogroup" aria-labelledby={`second-crit-${r.key}`}>
                {RUBRIC_LEVEL_NAMES_AR.map((_, i) => i + 1).map((n) => <button key={n} type="button" role="radio" aria-checked={scores[r.key] === n} aria-label={`${r.title}: ${RUBRIC_LEVEL_NAMES_AR[n - 1]}`} className={`btn-sm ${scores[r.key] === n ? 'primary' : 'ghost'}`} onClick={() => setScores({ ...scores, [r.key]: n })}>{RUBRIC_LEVEL_NAMES_AR[n - 1]}</button>)}
              </div>
            </div>
          ))}
          <label className="cps-note">{s.appeal_open ? SECOND_AR.decideAppealNote : SECOND_AR.decideNote}<textarea rows={2} maxLength={1500} value={note} onChange={(e) => setNote(e.target.value)} data-testid="second-note" /></label>
          <button type="button" className="btn-sm primary" disabled={note.trim().length < SECOND_NOTE_MIN || (mode === 'adjust' && d.rubric.some((r) => !scores[r.key]))} onClick={decide} data-testid="second-decide-go">{busy === 'admin.capstone-second-decide' ? 'لحظة…' : SECOND_AR.decide}</button>
        </fieldset>
      )}
    </section>
  );
}

// قرار رمز التحقق (المرحلة 33): يتبع صاحبها (الافتراض) أو إظهار أو منع، ومن قرر ومتى وسبب اختياري. قرار الأدمن يعلو
// تفضيل القائد، والقيمة الفعلية من الخادم (effectiveQr) وتُقرأ حيًا في كل نسخة وفي التحقق
export function QrDecision({ id, q, canWrite, onSaved }) {
  const { toast } = useUI();
  const [choice, setChoice] = useState(q.choice || 'follow');
  const [reason, setReason] = useState(q.admin?.reason || '');
  const [busy, setBusy] = useState(false);
  const dirty = choice !== (q.choice || 'follow') || (choice !== 'follow' && reason.trim() !== (q.admin?.reason || ''));
  const save = async () => {
    setBusy(true);
    const r = await L('admin.capstone-options', { participant_id: id, qr: choice, reason: reason.trim() });
    setBusy(false);
    if (!r.success) return toast(r.message, 'error');
    toast(DOC_QR_AR.saved);
    onSaved(r);
  };
  const off = !canWrite || !q.available || busy;
  return (
    <section className="la-card cps-qr" data-qr={q.qr ? 'on' : 'off'}>
      <h3>{DOC_QR_AR.admin_title}</h3>
      <p className="la-muted small">{DOC_QR_AR.admin_now(q.qr)} · {DOC_QR_AR.owner_pref(q.owner)}{q.admin ? ` · ${DOC_QR_AR.admin_by(q.admin.by, q.admin.at ? date(q.admin.at) : '')}` : ''}</p>
      {!q.available && <p className="la-muted small">{DOC_QR_AR.admin_unavailable}</p>}
      <div className="la-row" role="radiogroup" aria-label={DOC_QR_AR.admin_title}>
        {ADMIN_QR_CHOICES.map((k) => (
          <label key={k} className="row"><input type="radio" name={`cps-qr-${id}`} disabled={off} checked={choice === k} onChange={() => setChoice(k)} /> {DOC_QR_AR.admin_choices[k]}</label>
        ))}
      </div>
      {choice !== 'follow' && (
        <div className="la-row">
          <input aria-label={DOC_QR_AR.admin_reason} placeholder={DOC_QR_AR.admin_reason} maxLength={REASON_MAX} disabled={off} value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
      )}
      {canWrite && <div className="la-row"><button type="button" className="btn-sm primary" disabled={off || !dirty} onClick={save}>{busy ? 'لحظة…' : 'حفظ'}</button></div>}
    </section>
  );
}

function Sponsor({ d, canWrite, onSaved, onFailed }) {
  const { toast, confirm } = useUI();
  const c = d.capstone;
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState('');
  const act = async (kind) => {
    if (kind === 'waive' && !(await confirm('تُعتمد الوثيقة نهائيًا دون تأييد الراعي باسم الإدارة: تُمنح نقاط الاعتماد ويُبلَّغ المشارك، ولا تراجع عن ذلك. متابعة؟', { lines: [`السبب: ${reason.trim()}`], ok: 'اعتمد دون تأييد' }))) return;
    setBusy(kind);
    const r = await L('admin.capstone-sponsor', kind === 'waive' ? { participant_id: d.participant_id, waive: reason } : { participant_id: d.participant_id });
    setBusy('');
    // قرر غيرك للتو (409 stale): رسالة الخادم ثم إعادة تحميل الوثيقة لترى القرار القائم
    if (!r.success) { toast(r.message, 'error'); if (r.code === 'stale') onFailed?.(); return; }
    toast(kind === 'waive' ? 'اعتُمدت الوثيقة' : 'أُعيد إرسال الدعوة');
    onSaved(r);
  };
  return (
    <section className="la-card" data-testid="cps-sponsor" tabIndex={-1}>
      <h3>تأييد الراعي</h3>
      <p>{c.sponsor_name || 'الراعي'} {c.sponsor_email && <span className="la-muted" dir="ltr">{c.sponsor_email}</span>} · {c.sponsor_state ? <SponsorChip state={c.sponsor_state} /> : 'لم يُدعَ'}{c.sponsor_invited_at ? ` · دُعي ${date(c.sponsor_invited_at)}` : ''}</p>
      {canWrite && (
        <div className="la-row">
          <button className="btn-sm ghost" disabled={!!busy} onClick={() => act('invite')}>{busy === 'invite' ? 'لحظة…' : 'أعد الدعوة'}</button>
          <input aria-label="سبب الاعتماد دون تأييد" placeholder="سبب الاعتماد دون تأييد الراعي" value={reason} onChange={(e) => setReason(e.target.value)} />
          <button className="btn-sm primary" disabled={!!busy || reason.trim().length < 10} onClick={() => act('waive')}>اعتمد دون تأييد</button>
        </div>
      )}
    </section>
  );
}

// ما تغيّر منذ النسخة السابقة حين تعود الوثيقة (تصور تعديل الوثيقة، المرحلة 2): فصلًا بفصل، يحسبه الخادم عند العرض
export function VersionChanges({ changes }) {
  if (!changes) return null;
  return (
    <section className="la-card" aria-label="ما تغيّر منذ النسخة السابقة">
      <h2>ما تغيّر منذ النسخة السابقة</h2>
      <p className="la-muted">بين {date(changes.from.at)} و{date(changes.to.at)}</p>
      {!changes.chapters.length ? <p className="la-muted">لم يتغيّر شيء في الإجابات.</p> : changes.chapters.map((ch) => (
        <details key={ch.key}>
          <summary><b>{ch.title}</b> <span className="la-chip">{CHANGE_STATE_AR[ch.state]}</span></summary>
          <FieldChanges fields={ch.fields} />
        </details>
      ))}
    </section>
  );
}

// مسيرة الوثيقة (الوثيقة الحية، المرحلة الأولى): المحطات بتواريخها وأرقامها، ومقارنة أي نسختين (افتراضيًا خط الأساس مقابل
// الأحدث)، والنمو بُعدًا ببُعد، وتقييم خط الأساس وإعادة تحديده بسبب. في تبويب «النسخ والسجل» من صفحة المبادرة، ويُجلب عند أول فتح له
const LEVELS_N = Array.from({ length: RUBRIC_MAX }, (_, i) => i + 1);
// hidden: فصول مخفية في الوثيقة الحية (مسودة لم تُكشف) لا موضع لها فلا روابط إليها
export function DocJourney({ id, canWrite, hidden = [] }) {
  const { toast } = useUI();
  const [d, setD] = useState(null);
  const [pair, setPair] = useState({ from: '', to: '' });
  const [scores, setScores] = useState({});
  const [reset, setReset] = useState({ from: LIVE, reason: '' });
  const [busy, setBusy] = useState('');
  const take = (r) => { setD(r); if (r.compare) setPair({ from: r.compare.from.id, to: r.compare.to.id }); };
  const load = async (p = null) => {
    setBusy('load');
    const r = await L('admin.capstone-journey', { participant_id: id, ...(p || {}) });
    setBusy('');
    if (!r.success) return toast(r.message, 'error');
    take(r);
  };
  useEffect(() => { load(); }, [id]);
  const j = d?.journey;
  const rubric = d?.rubric || [];
  // ملف النسخة المحفوظة من لقطتها (المرحلة الرابعة): مسار الطباعة نفسه، بلا ملحق المراجع ولا ملحق ما ينقص
  const versionDoc = async (vid) => {
    const win = window.open('', '_blank');
    if (!win) return toast('اسمح بالنوافذ المنبثقة لعرض الوثيقة');
    setBusy(`doc:${vid}`);
    const r = await L('admin.capstone-saved-doc', { participant_id: id, version_id: vid });
    setBusy('');
    if (!r.success) { win.close(); return toast(r.message, 'error'); }
    await openDoc(r.doc, toast, 'working', null, { annex: false, appendix: false }, r.pdf, win);
  };
  const act = async (action, body, ok) => {
    setBusy(action);
    const r = await L(action, { participant_id: id, ...body });
    setBusy('');
    if (!r.success) return toast(r.message, 'error');
    toast(ok);
    // المسيرة الكاملة (أحداث البطاقة وعدد التعديلات) من admin.capstone-journey وحده، فتُعاد قراءتها بعد كل إجراء
    if (r.compare !== undefined) take({ ...d, ...r }); else load();
    setScores({}); setReset({ from: LIVE, reason: '' });
  };
  return (
    <section className="la-card" data-testid="doc-journey-admin" aria-labelledby="cap-log-h">
      <h2 id="cap-log-h">{JOURNEY_AR.staffTitle}</h2>
      {!d && busy === 'load' && <Spinner />}
      {/* المسيرة الفارغة سطر واحد (detail-view.js journeyEmptyAr)، وإلا سطر التعريف ثم المحطات */}
      {journeyEmptyAr(j, JOURNEY_AR) ? <p className="la-muted" data-testid="journey-empty">{journeyEmptyAr(j, JOURNEY_AR)}</p> : <p className="la-muted">{JOURNEY_AR.staffNote}</p>}
      {j && (!j.items.length ? (j.baseline ? <p className="la-muted">{JOURNEY_AR.empty}</p> : null) : (
        <ol data-testid="journey-items">{j.items.map((x, i) => (
          <li key={x.id || `${x.key}-${i}`} data-card-item={x.card_item ? x.key : undefined}><b>{x.pending ? 'الآن' : date(x.at)}</b> {x.label}{x.version ? <span className="la-muted"> · النسخة {x.version}</span> : null}
            {/* أحداث البطاقة (رؤية المبادرة، المرحلة 1): من قرر وبأي صفة، وكم انتظر بعد التسليم، وسبب الاعتماد نيابةً أو الإسناد */}
            {x.card_item && (x.role || x.by) ? <span className="la-muted"> · {[x.role, x.by].filter(Boolean).join(': ')}</span> : null}
            {x.card_item && x.waited_days != null ? <span className="la-muted" data-testid="journey-card-waited"> · {x.pending ? 'ينتظر منذ' : 'بعد'} {daysAr(x.waited_days)}</span> : null}
            {x.card_item && x.reason ? <span className="la-muted"> · {x.reason}</span> : null}
            {x.tags?.map((t) => <span key={t} className="la-chip"> {t}</span>)}
            {x.decision_item ? <span className="la-muted">{x.score != null ? ` · ${x.score} من 100` : ''}{x.by ? ` · ${x.by}` : ''}</span> : null}
            {x.version_item && x.reason ? <span className="la-muted"> · {x.reason}</span> : null}
            {x.version_item && <button type="button" className="btn-sm ghost" disabled={!!busy} onClick={() => versionDoc(x.id)} data-testid="journey-version-doc">{busy === `doc:${x.id}` ? 'لحظة…' : 'ملف النسخة'}</button>}</li>
        ))}</ol>
      ))}
      {/* كم مرة عُدّلت منذ خط الأساس (revisionsSinceBaseline): التقديمات والتحديثات المعتمدة بعده، غير إعادات المراجع */}
      {j?.revisions?.has_baseline && <p className="la-muted" data-testid="journey-revisions">عُدّلت الوثيقة منذ خط الأساس: {j.revisions.count === 0 ? 'لم تُعدَّل بعد' : countAr(j.revisions.count, 'مرة واحدة', 'مرتين', 'مرات', 'مرة')}</p>}
      {j && !j.baseline && j.items.length > 0 && <p className="la-muted">{JOURNEY_AR.baselineMissing}</p>}
      {j?.baseline && <p className="la-muted" data-testid="journey-baseline">خط الأساس الحالي: {ORIGIN_AR[j.baseline.origin] || ''} · {date(j.baseline.at)}{j.baseline.assessed_at ? ` · ${JOURNEY_AR.baselineAssessed} ${date(j.baseline.assessed_at)}` : ''}</p>}
      {j?.growth && (<>
        <h4>النمو منذ خط الأساس</h4>
        {j.growth.summary_ar && <p data-testid="journey-growth-summary">{j.growth.summary_ar}</p>}
        {!j.growth.same_standard && <p className="la-chip warn">{JOURNEY_AR.mismatch}</p>}
        <TableWrap><table className="la-table" data-testid="journey-growth"><thead><tr><th>البُعد</th><th>خط الأساس</th><th>آخر تقييم</th><th>الاتجاه</th></tr></thead><tbody>
          {j.growth.dims.map((g) => <tr key={g.key}><td>{g.title}</td><td>{g.from}</td><td>{g.to}</td><td>{TREND_AR[g.trend]}</td></tr>)}
        </tbody></table></TableWrap>
      </>)}
      {j?.options?.length > 1 && (<>
        <h4>{JOURNEY_AR.compare}</h4>
        <div className="la-row" data-testid="journey-compare">
          <label>{JOURNEY_AR.from} <select className="la-input" value={pair.from} onChange={(e) => setPair({ ...pair, from: e.target.value })}>{j.options.map((o) => <option key={o.id} value={o.id}>{o.label}{o.version ? ` (${o.version})` : ''}{o.at ? ` · ${date(o.at)}` : ''}</option>)}</select></label>
          <label>{JOURNEY_AR.to} <select className="la-input" value={pair.to} onChange={(e) => setPair({ ...pair, to: e.target.value })}>{j.options.map((o) => <option key={o.id} value={o.id}>{o.label}{o.version ? ` (${o.version})` : ''}{o.at ? ` · ${date(o.at)}` : ''}</option>)}</select></label>
          <button className="btn-sm ghost" disabled={!!busy || !pair.from || !pair.to || pair.from === pair.to} onClick={() => load(pair)}>{busy === 'load' ? 'لحظة…' : 'قارن'}</button>
        </div>
        {d.compare && (
          <div data-testid="journey-diff">
            <p className="la-muted">{d.compare.from.label} ({d.compare.from.at ? date(d.compare.from.at) : JOURNEY_AR.live}) ← {d.compare.to.label} ({d.compare.to.at ? date(d.compare.to.at) : JOURNEY_AR.live})</p>
            {d.compare.rubric_mismatch && <p className="la-chip warn">{JOURNEY_AR.mismatch}</p>}
            {!d.compare.chapters.length ? <p className="la-muted">{JOURNEY_AR.same}</p> : d.compare.chapters.map((ch) => (
              <details key={ch.key}>
                <summary><b>{ch.title}</b> <span className="la-chip">{CHANGE_STATE_AR[ch.state]}</span></summary>
                {/* الفصل والحقل روابط إلى موضعهما في «الوثيقة» الحية (openDocAt)، والمحذوف لا موضع له */}
                {ch.state !== 'removed' && !hidden.includes(ch.key) && <button type="button" className="la-link gap-jump small" data-testid="journey-chapter-jump" data-section={ch.key} onClick={() => openDocAt({ section: ch.key })}>{GAP_PANEL_AR.jump(ch.title, null)}</button>}
                <TableWrap><table className="la-table"><thead><tr><th>الحقل</th><th>التغيير</th></tr></thead><tbody>
                  {ch.fields.map((f) => <tr key={f.key}><td>{ch.state !== 'removed' && !hidden.includes(ch.key) && f.after != null ? <button type="button" className="la-link gap-jump" data-testid="journey-field-jump" data-section={ch.key} data-field={f.label} onClick={() => openDocAt({ section: ch.key, field: f.label })}>{f.label}</button> : f.label}</td><td><FieldDiff before={valueText(f.before)} after={valueText(f.after)} link="la-link" muted="la-muted" /></td></tr>)}
                </tbody></table></TableWrap>
              </details>
            ))}
          </div>
        )}
      </>)}
      {/* أدوات خط الأساس مطوية، ولا تظهر قبل وجوده: الإعادة قبل اعتماد البطاقة ممنوعة والخادم يرفضها 409 (قرار المالك 2026-12-06) */}
      {canWrite && canResetBaseline(j) && (
      <details data-testid="baseline-tools">
        <summary>{JOURNEY_AR.tools} ▾</summary>
      {rubric.length > 0 && (
        <fieldset data-testid="baseline-assess-admin">
          <legend>{JOURNEY_AR.baselineAssess}</legend>
          {rubric.map((r) => (
            <div key={r.key} className="la-row" role="radiogroup" aria-label={`خط الأساس: ${r.title}`}><span>{r.title}</span>
              {LEVELS_N.map((n) => <label key={n} title={r.anchors?.[n - 1]}><input type="radio" name={`bl-${r.key}`} checked={scores[r.key] === n} onChange={() => setScores({ ...scores, [r.key]: n })} /> {RUBRIC_LEVEL_NAMES_AR[n - 1]}</label>)}
            </div>
          ))}
          <button className="btn-sm primary" disabled={!!busy || rubric.some((r) => !scores[r.key])} onClick={() => act('admin.capstone-baseline-assess', { scores }, JOURNEY_AR.baselineAssessed)}>{busy === 'admin.capstone-baseline-assess' ? 'لحظة…' : 'احفظ تقييم خط الأساس'}</button>
        </fieldset>
      )}
      <fieldset data-testid="baseline-reset">
          <legend>{JOURNEY_AR.reset}</legend>
          <p className="la-muted">{JOURNEY_AR.resetNote}</p>
          <label>المصدر <select className="la-input" value={reset.from} onChange={(e) => setReset({ ...reset, from: e.target.value })}>{(j.options || []).map((o) => <option key={o.id} value={o.id}>{o.label}{o.version ? ` (${o.version})` : ''}{o.at ? ` · ${date(o.at)}` : ''}</option>)}{!(j.options || []).some((o) => o.id === LIVE) && <option value={LIVE}>{JOURNEY_AR.live}</option>}</select></label>
          <label>{JOURNEY_AR.resetReason}<input className="la-input" maxLength={2000} value={reset.reason} onChange={(e) => setReset({ ...reset, reason: e.target.value })} /></label>
          <button className="btn-sm ghost" disabled={!!busy || reset.reason.trim().length < BASELINE_REASON_MIN} onClick={() => act('admin.capstone-baseline-reset', reset, 'حُدّد خط أساس جديد، وبقي السابق مؤرشفًا.')}>{busy === 'admin.capstone-baseline-reset' ? 'لحظة…' : JOURNEY_AR.reset}</button>
      </fieldset>
      </details>
      )}
    </section>
  );
}

// طلب تحديث الجوهر بعد الاعتماد (تصور تعديل الوثيقة، المرحلة 4): سببه، والفرق بين المعتمد والمقترح فصلًا بفصل، والقرار.
// الإدارة تملك القرار في كل حال بسبب إلزامي يُنسب إليها. الدرجة لا تتغير بالقبول، والشهادة لا تُعاد تلقائيًا
// طلب تعديل البطاقة المعتمدة (طلبات إعادة الفتح، المرحلة ب): الإدارة ترى المعلّق وتتجاوز قرار الخبير بسبب مكتوب.
// لا يظهر شيء ما لم يكن طلب معلّق، فلا يتغير شكل الصفحة لغيره
export function CardReopenAdmin({ pid, canWrite, onSaved }) {
  const { toast } = useUI();
  const [d, setD] = useState(null);
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState('');
  useEffect(() => { let on = true; L('admin.card-request', { participant_id: pid }).then((r) => { if (on && r?.success) setD(r); }, () => null); return () => { on = false; }; }, [pid]);
  const req = d?.request?.status === 'pending' ? d.request : null;
  if (!req) return null;
  const act = async (decision) => {
    setBusy(decision);
    const r = await L('admin.card-reopen', { participant_id: pid, decision, reason, note });
    setBusy('');
    if (!r.success) return toast(r.message, 'error');
    toast(r.message);
    setD(null);
    onSaved?.();
  };
  return (
    <section className="la-card" aria-label="طلب تعديل البطاقة المعتمدة" data-testid="card-reopen-admin">
      <h3>طلب تعديل البطاقة المعتمدة</h3>
      <p>{req.reason} <span className="la-muted">· {date(req.created_at)}</span></p>
      <p className="la-muted">القرار لمن يحكم مبادرته، وللإدارة أن تتجاوز بسبب مكتوب. الفتح يعيد البطاقة إلى المشارك ونسختها المعتمدة محفوظة في الطلب.</p>
      {canWrite && (<>
        <label>سبب قرار الإدارة (إلزامي)<textarea className="la-input" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
        <label>ملاحظة للمشارك (إلزامية عند الإبقاء)<textarea className="la-input" rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></label>
        <div className="la-row">
          <button type="button" className="btn-sm" disabled={!!busy} onClick={() => act('approve')}>{busy === 'approve' ? 'لحظة…' : 'افتح البطاقة للتعديل'}</button>
          <button type="button" className="btn-sm ghost" disabled={!!busy} onClick={() => act('reject')}>{busy === 'reject' ? 'لحظة…' : 'أبقِها معتمدة'}</button>
        </div>
      </>)}
    </section>
  );
}

function CoreUpdate({ d, canWrite, onSaved }) {
  const { toast } = useUI();
  const u = d.core_update;
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState('');
  if (!u) return null;
  const act = async (decision) => {
    setBusy(decision);
    const r = await L('admin.capstone-update', { participant_id: d.participant_id, decision, reason, note });
    setBusy('');
    if (!r.success) return toast(r.message, 'error');
    toast(decision === 'accept' ? 'اعتُمد التحديث ببصمة جديدة.' : 'بقيت المعتمدة كما هي، وعادت فصول المشارك إلى نصها المعتمد.');
    onSaved(r);
  };
  return (
    <section className="la-card" aria-label="طلب تحديث الوثيقة المعتمدة" data-testid="core-update-admin">
      <h3>طلب تحديث الوثيقة المعتمدة</h3>
      <p>{u.reason} <span className="la-muted">· {date(u.at)}</span></p>
      {!u.sent && <p className="la-muted" data-testid="core-update-editing">لم يرسله المشارك للمراجعة بعد، وما زال يعدّل.</p>}
      <p className="la-muted">المعتمدة تبقى المنشورة حتى القرار. القبول يصدر بصمة جديدة وتبقى القديمة قابلة للتحقق نسخةً سابقة، ولا يغيّر الدرجة ولا الشهادة.</p>
      {!u.chapters.length ? <p className="la-muted">لم يتغيّر شيء في الإجابات بعد.</p> : u.chapters.map((ch) => (
        <details key={ch.key}>
          <summary><b>{ch.title}</b> <span className="la-chip">{CHANGE_STATE_AR[ch.state]}</span></summary>
          <TableWrap><table className="la-table"><thead><tr><th>الحقل</th><th>من المعتمد إلى المقترح</th></tr></thead><tbody>
            {ch.fields.map((f) => <tr key={f.key}><td>{f.label}</td><td><FieldDiff before={valueText(f.before)} after={valueText(f.after)} labels={{ before: FIELD_DIFF_AR.approved, after: FIELD_DIFF_AR.proposed }} link="la-link" muted="la-muted" /></td></tr>)}
          </tbody></table></TableWrap>
        </details>
      ))}
      {canWrite && (<>
        <label>ملاحظة للمشارك (اختيارية)<textarea className="la-input" rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></label>
        <label>سبب القرار (إلزامي)<input className="la-input" value={reason} onChange={(e) => setReason(e.target.value)} /></label>
        <div className="la-row">
          <button className="btn-sm primary" disabled={!!busy || reason.trim().length < 10} onClick={() => act('accept')}>{busy === 'accept' ? 'لحظة…' : 'اعتمد التحديث'}</button>
          <button className="btn-sm ghost" disabled={!!busy || reason.trim().length < 10} onClick={() => act('keep')}>{busy === 'keep' ? 'لحظة…' : 'أبقِ المعتمدة'}</button>
        </div>
      </>)}
    </section>
  );
}

// ملاحق ما بعد الاعتماد (تصور تعديل الوثيقة، المرحلة 3): خط زمني مؤرخ، الأحدث أولًا، لا يمس الدرجة ولا البصمة
export function AnnexTimeline({ annexes }) {
  if (!annexes) return null;
  return (
    <section className="la-card" aria-label={ANNEX_AR.timeline} data-testid="annex-timeline">
      <h3>{ANNEX_AR.timeline}</h3>
      <p className="la-muted">{ANNEX_AR.timelineNote}</p>
      {!annexes.items?.length ? <p className="la-muted">{ANNEX_AR.empty}</p> : (
        <ol>{annexes.items.map((x) => (
          <li key={x.id}><b>{date(x.at)}</b> <span className="la-chip">{ANNEX_KIND_AR[x.kind]}</span> {x.title}
            {x.evidence ? <span className="la-muted"> · أدلة {x.evidence}</span> : null}
            {x.narrative && <p className="la-muted" style={{ whiteSpace: 'pre-wrap' }}>{x.narrative}</p>}</li>
        ))}</ol>
      )}
    </section>
  );
}

// «تصدير المبادرات» الموحد من صفحة المبادرة (قرار المالك 2026-11-30): المبادرة وحدها، أو جهتها بكل دفعاتها
function InitiativeExport({ id, d, canWrite }) {
  const [open, setOpen] = useState(false);
  const m = d.doc?.meta || {};
  const row = { participant_id: id, full_name: m.participant?.name || '', organization: m.org?.name || '', initiative: m.initiative || '', doc_status: d.capstone?.status === 'approved' ? 'approved' : 'preview' };
  const targets = { initiative: { id, name: m.initiative || m.participant?.name || '', row }, ...(m.org?.id ? { organization: { id: m.org.id, name: m.org.name || '' } } : {}) };
  return (
    <>
      <button type="button" className="btn-sm ghost" onClick={() => setOpen(true)}>تنزيل المبادرات</button>
      {/* النافذة في body: لا تحبسها القائمة المنسدلة ولا تمريرها، وتبقى إن أُغلقت القائمة */}
      {open && createPortal(<UnifiedExport verb="تنزيل" start="initiative" canWrite={canWrite} targets={targets} onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}

// طابور صفحة المبادرة (المرحلة 2 من صفحة المبادرات): سياق القائمة من الرابط (ctxKey، الفلاتر وحدها)، والطابور ترتيب المجموعة
// المفلترة كلها من الخادم (admin.capstones بـids:1)، لا صفحة منها: فالتالي بعد آخر صف في صفحة هو أول صف في التي تليها.
// يُحفظ للجلسة بسياقه، ولا يُجلب إلا إن غاب (تبويب جديد أو رابط مشارك) أو تغير السياق أو قُرر بعد حفظه (stale)
const CAP_Q = 'capstones';
// فُتحت الصفحة بتنقل في الطابور (السابق/التالي/وانتقل للتالي): الزر المنقور زال مع الصفحة القديمة، فيُنقل التركيز لعنوانها وتُرفع لأعلى
let capNavFocus = false;
export function capPos(q, id) {
  const i = q?.ids?.indexOf(id) ?? -1;
  if (i < 0) return null;
  return { index: i + 1, total: q.ids.length, prev: q.ids[i - 1] || null, next: q.ids[i + 1] || null, label: q.label || '' };
}
// البذرة قبل الجلب من الطابور المحفوظ لهذا السياق وحده وغير المتقادم، وإلا لا موضع حتى يصل الجلب (لا موضع قائمة أخرى ولا تنقل فيها)
export function seedPos(q, id, ctxKey) {
  return q && q.ctx === ctxKey && !q.stale ? capPos(q, id) : null;
}
// بلا سياق في الرابط (?ctx= فارغ، كرابط منسوخ): آخر طابور محفوظ للجلسة إن كانت المبادرة فيه وغير متقادم، فلا يتعطل التنقل
export function fallbackPos(q, id) {
  return q && !q.stale ? capPos(q, id) : null;
}
export function useCapQueue(id, ctxKey) {
  const [st, setSt] = useState(() => ({ pos: ctxKey == null ? fallbackPos(readQueue(CAP_Q), id) : seedPos(readQueue(CAP_Q), id, ctxKey), left: null, loading: ctxKey != null }));
  const run = useCallback(async ({ force = false, decided = false } = {}) => {
    if (ctxKey == null) { setSt({ pos: fallbackPos(readQueue(CAP_Q), id), left: null, loading: false }); return; }
    const old = readQueue(CAP_Q);
    const mine = old && old.ctx === ctxKey ? old : null;
    let q = mine;
    if (force || !mine || mine.stale || !mine.ids.includes(id)) {
      const f = decodeState(ctxKey, CAP_KEYS);
      const r = await L('admin.capstones', { ...capQuery(f, ''), page: 1, per: 1, ids: 1 }).catch(() => null);
      if (r?.success && Array.isArray(r.ids)) {
        q = { ids: r.ids, truncated: !!r.ids_truncated, label: queueLabel(CAP_VIEWS, f.view) || queueLabel(CAP_PRESETS, f.view) };
        saveQueue(q.ids, q.label, { scope: CAP_Q, ctx: ctxKey });
      }
    }
    const pos = capPos(q, id);
    setSt({ pos, left: q && !pos ? (q.truncated ? { beyond: true } : { decided, next: nextAfter(mine?.ids, q.ids, id) }) : null, loading: false, failed: !q });
  }, [id, ctxKey]);
  useEffect(() => { run(); }, [run]);
  return { ...st, run };
}

const withId = (r, id) => (!r ? null : r.success ? { ...r, participant_id: id } : r);
/** المبادرة من الذاكرة الحديثة أو الخادم، بطلب واحد لكل مبادرة في الوقت نفسه */
export const fetchCap = (id, opts) => capDetailCache.fetch(String(id), () => L('admin.capstone', { participant_id: id }), opts);
function Detail({ id, canWrite, onBack, onPerson, ctxKey = null, onGo, onAnnounce = null, seed = null, row = null, wide = false, listBtn = null }) {
  const { toast } = useUI();
  const queue = useCapQueue(id, ctxKey);
  const go = useCallback((x) => onGo(x), [onGo]);
  useQueueKeys(queue.pos, go);
  // بعد أي قرار: الطابور المحفوظ قديم. «وانتقل للتالي» يفتح التالية (وتعيد جلبه)، وإلا يُجلب هنا فيظهر إن خرجت من القائمة
  const decided = (andNext = false) => {
    staleQueue(CAP_Q);
    if (andNext && queue.pos?.next) go(queue.pos.next);
    else queue.run({ force: true, decided: true });
  };
  // المحفوظ يُعرض فورًا ثم يُحدَّث في الخلفية (query-cache.js). أي setD بعد قرار أو حفظ كتابة: تُسقط القائمة ونسخة المبادرة المحفوظة
  const [d, setDRaw] = useState(() => withId(capDetailCache.peek(String(id)) || seed, id));
  const setD = useCallback((r) => { capWritten(id); if (r?.success) capDetailCache.set(String(id), r); setDRaw(withId(r, id)); }, [id]);
  const [blocked, setBlocked] = useState(null);   // ما ينقص لإصدار الوثيقة المؤسسية: قائمة لا تنبيه طويل
  // load بعد حفظ أو تعذّر: من الخادم دائمًا بعد إسقاط المحفوظ
  // رقم كل دمج جزئي: رد جلب بدأ قبل دمج لاحق قديم، فلا يكتب فوق الحالة المدموجة أو المتفائلة
  const applySeq = useRef(0);
  // keep: بعد قرار لم يصل، فتعذّر التجديد أيضًا لا يغلق ما كتبه المراجع
  const load = useCallback((o) => { capWritten(id); const s = applySeq.current; return fetchCap(id, { force: true }).then((r) => { if (s === applySeq.current && !(o?.keep && !r?.success && dRef.current?.success)) setDRaw(withId(r, id)); return r; }); }, [id]);
  // المرحلة د: دمج الجزء المتأثر وحده في النسخة المعروضة والمحفوظة، بلا إعادة جلب ولا إعادة تركيب (فلا يضيع التركيز ولا التمرير).
  // القائمة تبقى محفوظة معلَّمة قديمة: تظهر فورًا عند العودة ثم تُحدَّث من الخادم
  const dRef = useRef(d);
  dRef.current = d;
  const partial = useMemo(() => ({
    get: () => dRef.current,
    apply: (next) => {
      const v = withId(next, id);
      applySeq.current += 1;
      dRef.current = v;
      capDetailCache.invalidate((k) => k === String(id));
      if (v?.success) capDetailCache.set(String(id), v);
      capListStale();
      setDRaw(v);
    },
  }), [id]);
  const patchOr = useCallback((merge) => (r) => { const next = merge(dRef.current, r); if (next) partial.apply(next); else load(); }, [partial, load]);
  // عند كل فتح: المحفوظ ظاهر، ويُجدَّد من الخادم في الخلفية ما لم يكن عمره أقل من ثانيتين (جُلب للتو).
  // البذرة الفاشلة (رد خطأ لم يُحفظ) تُعاد محاولتها هنا. seed مقصود خارج الاعتماديات: تُقرأ عند تغير المبادرة وحدها
  // التنقل في الطابور (السابق والتالي) يعرض المحفوظ الحديث بلا طلب ثانٍ: المجاورة جُلبت مسبقًا، والمساحة لا تُعيد جلبها لأن الوقت مضى
  const viaNav = useRef(capNavFocus);
  useEffect(() => {
    if (viaNav.current ? capDetailCache.isFresh(String(id)) : capDetailCache.age(String(id)) < 2000) return undefined;
    let on = true;
    const s = applySeq.current;
    fetchCap(id, { force: true }).then((r) => { if (on && s === applySeq.current && (r?.success || !capDetailCache.peek(String(id)))) setDRaw(withId(r, id)); }, () => null);
    return () => { on = false; };
  }, [id]);
  // المبادرتان المجاورتان في الطابور تُجلبان مسبقًا بعد ظهور الحالية، فالسابق والتالي فوريان
  useEffect(() => {
    if (!d?.success) return;
    for (const x of [queue.pos?.next, queue.pos?.prev]) if (x && !capDetailCache.isFresh(String(x))) fetchCap(x).catch(() => null);
  }, [d?.success, queue.pos?.next, queue.pos?.prev]);
  const headRef = useRef(null);
  // المرحلة 6: الخطوة المفتوحة في مسار المبادرة، مرآتها ?step= في الرابط (مع ?ctx= القائم) فيُشارك الرابط مفتوحًا عليها
  const [step, setStepRaw] = useState(() => new URLSearchParams(readQuery()).get('step') || null);
  const [openReq, setOpenReq] = useState(null);
  // القسم المفتوح ومرآته ?tab= في الرابط. رابط فصل (?ch=) يفتح «الفصول». والأقسام كلها مركّبة، فلا يضيع ما كُتب بالتنقل بينها
  const tabNow = () => { const q = new URLSearchParams(readQuery()); const t = q.get('tab'); return CAP_TABS.some(([k]) => k === t) ? t : q.get('ch') ? 'chapters' : 'decision'; };
  const [tab, setTabRaw] = useState(tabNow);
  const setTab = useCallback((k) => { setTabRaw(k); const q = new URLSearchParams(readQuery()); q.set('tab', k); writeQuery(q.toString()); }, []);
  useEffect(() => { const on = () => setTabRaw(tabNow()); addEventListener('popstate', on); return () => removeEventListener('popstate', on); }, []);
  const seen = useRef(new Set()).current;
  seen.add(tab);
  const [host, setHost] = useState(null);
  // الفعل الذهبي واحد في الشاشة: القراءة حتى يكتمل التقييم، ثم القرار، وفي قسم «القرار» زر القرار نفسه
  const [ready, setReady] = useState(null);
  const toDecision = () => { setTab('decision'); requestAnimationFrame(() => { const b = document.querySelector('.cdz [data-testid="decision-send"], .cdz [data-testid="send-request"]'); b?.scrollIntoView?.({ block: 'center' }); b?.focus({ preventScroll: true }); }); };
  const wsCtx = useMemo(() => (wide ? { host, urlSync: true } : null), [wide, host]);
  const gap = useGapInspect(d?.success ? d : null, { onOpen: () => setTab('chapters') });
  const near = useMemo(() => (d?.success ? copiedFromExamples(d.doc, EXAMPLES) : []), [d]);
  const setStep = useCallback((k) => {
    setStepRaw(k);
    const q = new URLSearchParams(readQuery());
    if (k) q.set('step', k); else q.delete('step');
    writeQuery(q.toString());
  }, []);
  // الإجراء نقل تركيز إلى الموضع القائم (لوحة القرار، بطاقة القرار، تأييد الراعي) أو فتح القارئ نفسه، ولا يُكرر أي قرار
  const stepAct = useCallback((a) => {
    if (a.kind === 'chapters') { setTab('chapters'); setOpenReq({ key: a.chapter, n: Date.now() }); return; }
    setTab('decision');
    const sel = a.kind === 'card' ? '[data-testid="dec-card"]' : a.kind === 'sponsor' ? '[data-testid="cps-sponsor"]' : '[data-testid="decision-panel"]';
    requestAnimationFrame(() => {
      const el = document.querySelector(sel);
      el?.scrollIntoView?.({ block: 'start' });
      el?.focus({ preventScroll: true });
    });
  }, [setTab]);
  useEffect(() => {
    if (!d?.success || !capNavFocus) return;
    capNavFocus = false;
    scrollTo?.(0, 0);
    headRef.current?.focus({ preventScroll: true });
  }, [d]);
  // الموضع وحال التحميل يُعلنان من منطقة حية ثابتة في الأب، لا من شريط يُعاد تركيبه مع كل مبادرة فلا يُقرأ
  const said = ctxKey == null ? '' : queue.pos ? `${queue.pos.index} من ${queue.pos.total}` : queue.loading ? 'جارٍ تحميل القائمة للتنقل' : queue.failed ? 'تعذّر تحميل القائمة' : queue.left ? 'المبادرة ليست ضمن القائمة' : '';
  useEffect(() => { onAnnounce?.(said); }, [said, onAnnounce]);
  const nav = <QueueNav pos={queue.pos} onBack={onBack} onNav={go} skin={CAP_NAV} allLabel="المبادرات" backLabel="المبادرات" aria="التنقل بين مبادرات القائمة"
    outside={ctxKey == null ? '' : queue.loading ? 'جارٍ تحميل القائمة' : queue.failed ? 'تعذّر تحميل القائمة' : ''} />;
  if (!d) return <Stage id="cap-name" className="psn cpd" low busy title="المبادرات" nav={nav} say="لحظة…" />;
  if (!d.success) return <><Stage id="cap-name" className="psn cpd" low title="المبادرات" nav={nav} say="تعذّر فتح المبادرة" /><div className="stg-pg"><LoadError message={d.message} onRetry={() => { setDRaw(null); load(); }} /></div></>;
  const m = d.doc.meta;
  const c = d.capstone;
  // ملف العمل الكامل من قائمة التنزيل و«اقرأ الوثيقة كاملة» في «الفصول»: نداء واحد فلا يختلفان
  const openWorking = () => openTracked(DL_LABEL_AR.working, (win) => openDoc(d.doc, toast, 'working', null, undefined, d.pdf, win));
  const openStep = (d.path || []).find((x) => x.key === step) || null;
  const closeStep = () => { const k = openStep?.key; setStep(null); requestAnimationFrame(() => document.getElementById(`ist-step-${k}`)?.focus()); };
  // حالة تغيرت على الخادم رغم الخطأ تطوي نموذج القرار ومعه سطره، فتبقى رسالته في التنبيه
  const reviewFailed = async (r) => { const x = await load({ keep: !!r }); if (r && x?.success && x.capstone?.status !== 'submitted') toast(r.message, 'error'); };
  const review = c.status === 'submitted' && <Review d={d} canWrite={canWrite} onReady={setReady} hasNext={!!queue.pos?.next} onSaved={(r, andNext) => { setD({ ...r, participant_id: id }); decided(andNext); }} onFailed={reviewFailed} />;
  const panel = (key, children) => <div role="tabpanel" id={`cap-panel-${key}`} aria-labelledby={`cap-tab-${key}`} hidden={tab !== key} data-testid={`cap-${key}`}>{children}</div>;
  const strip = queue.left || openStep || blocked;
  return (<>
    <CapHead d={d} row={row} nav={nav} headRef={headRef} tab={tab} onTab={setTab} step={openStep?.key || null} onStep={(x) => (x.tab ? setTab('after') : setStep(openStep?.key === x.key ? null : x.key))}
      name={m.initiative || <Untitled name={m.participant?.name} />}
      act={ready?.label && tab !== 'decision' && <button type="button" className="stg-go" onClick={toDecision} data-testid="to-decision">{ready.label}</button>}
      act2={<button type="button" className={(tab === 'decision' ? ready?.send : ready?.label) ? 'stg-go2' : 'stg-go'} onClick={gap.inspect} data-testid="gap-inspect-btn">اقرأ الوثيقة</button>}
      links={<>
        {listBtn}
        <button type="button" onClick={() => { const q = readQueue(CAP_Q); openFromList(id, { ids: q?.ids?.includes(id) ? q.ids : [], label: q?.label || PERSON_QUEUE_AR.capstones }); onPerson(id); }}>ملف المشارك</button>
        {/* أدوات التنزيل كلها في قائمة واحدة تحت زرها داخل الشاشة (menuShift)، وخيارات الوثيقة النهائية قسم يتمدد فيها */}
        <DownloadMenu>{(closeMenu) => (<>
          <FinalDocExport participantId={id} approved={c.status === 'approved'} qr={d.qr_state} canWrite={canWrite} inline onStart={closeMenu} />
          <InitiativeExport id={id} d={d} canWrite={canWrite} />
          <button className="btn-sm ghost" onClick={() => { closeMenu(); openWorking(); }}>ملف العمل الكامل</button>
          <button className="btn-sm ghost" onClick={() => { closeMenu(); openTracked(DL_LABEL_AR.institutional, (win) => openDoc(d.doc, toast, 'institutional', setBlocked, undefined, d.pdf, win)); }}>الوثيقة المؤسسية</button>
          {/* تقرير الفجوات للإدارة (لوحة الفجوات م6): صفحة واحدة من حالة المعايير نفسها */}
          <GapReportButton d={d} onStart={closeMenu} />
        </>)}</DownloadMenu>
      </>} />
    {/* ما يخص الصفحة كلها فوق أقسامها: التنزيل الجاري، والخروج من القائمة، وتفاصيل الخطوة، وما ينقص الوثيقة المؤسسية */}
    <div className={`stg-pg cpd-strip${strip ? ' is-on' : ''}`}>
      <ExportProgress />
      {queue.left && (
        <section role="status" data-testid="cap-left">
          <p>{queue.left.beyond ? 'القائمة التي فُتحت منها أطول من حد التنقل، وهذه المبادرة بعده، فلا سابق لها ولا تالٍ هنا. ضيّق الفلاتر للتنقل بينها.' : queue.left.decided ? 'هذه المبادرة لم تعد ضمن القائمة التي فُتحت منها بعد القرار، فلا سابق لها فيها ولا تالٍ.' : 'هذه المبادرة ليست ضمن القائمة التي فُتحت منها، فلا سابق لها فيها ولا تالٍ.'}</p>
          <div className="stg-line-acts">
            {queue.left.next && <button type="button" className="stg-act" onClick={() => go(queue.left.next)}>التالية في القائمة</button>}
            <button type="button" className="stg-act quiet" onClick={onBack}>العودة للقائمة</button>
          </div>
        </section>
      )}
      {openStep && (
        <section id="ist-panel" role="region" aria-labelledby={`ist-step-${openStep.key}`} data-testid="ist-panel" data-step={openStep.key} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); closeStep(); } }}>
          <StepPanel step={openStep} d={d} canWrite={canWrite} sponsorMounted={c.status === 'accepted' && d.sponsor_endorsement === true} onAct={stepAct} onClose={closeStep} />
        </section>
      )}
      {blocked && (
        <section role="alert">
          <div className="stg-h"><b>لا تُصدر الوثيقة المؤسسية بعد: تنقصها إجابات عن</b><button type="button" className="stg-act quiet" onClick={() => setBlocked(null)}>إغلاق</button></div>
          <ol>{blocked.map((x) => <li key={x.n}><b>{x.title}</b>{x.add ? ` ${x.add}` : ''}</li>)}</ol>
          <p className="stg-note">ما ينقص بالتفصيل في ملحق «ملف العمل الكامل».</p>
        </section>
      )}
    </div>
    {gap.panel && <div className="stg-pg psn-pg cpd-doc" hidden={tab !== 'chapters'}>{gap.panel}</div>}
    {gap.dialog}
    <div className={`stg-pg psn-pg cpd-pg${tab === 'decision' || (tab === 'chapters' && wide) ? ' has-side' : ''}${tab === 'chapters' && wide ? ' is-read' : ''}`}>
      <div className="stg-main">
        {panel('decision', <>
          <DecisionPanel d={d} id={id} canWrite={canWrite} onReload={load} hasNext={!!queue.pos?.next} onDecided={decided}>{review}</DecisionPanel>
          {!d.decision_state && review}
          {c.status === 'returned' && <OpenChangeRequest r={d.change_request?.open} />}
          <CardReopenAdmin pid={id} canWrite={canWrite} />
          {c.status === 'accepted' && d.sponsor_endorsement === true && <Sponsor d={d} canWrite={canWrite} onSaved={(r) => setD({ ...r, participant_id: id })} onFailed={load} />}
          {d.pass && <PassPanel d={{ ...d, participant_id: id }} canWrite={canWrite} onSaved={(r) => setD({ ...r, participant_id: id })} />}
          {d.second && <SecondOpinionPanel key={id} d={{ ...d, participant_id: id }} canWrite={canWrite} onSaved={(r) => { setD({ ...r, participant_id: id }); decided(); }} />}
          <FinalScore d={d} />
        </>)}
        {panel('chapters', <>
          <WsCtx.Provider value={wsCtx}>
            <ExpertSpine doc={d.doc} sections={d.sections} checks={d.checks} canWrite={canWrite} onSaved={load} onPartial={partial} participantId={id} onReadFull={openWorking} openReq={openReq} active={tab === 'chapters'} tools={gap.toggle('stg-act quiet', 'الوثيقة وما ينقصها')} scores={d.review?.scores || d.doc?.review?.scores || null} />
          </WsCtx.Provider>
        </>)}
        {panel('checks', <CheckList d={d} near={near} />)}
        {panel('versions', <>
          <VersionChanges changes={d.changes} />
          {seen.has('versions') && <DocJourney key={id} id={id} canWrite={canWrite} hidden={(d.doc?.sections || []).filter((x) => x.draft_hidden).map((x) => x.key)} />}
        </>)}
        {panel('after', c.status !== 'approved' ? <p className="psn-lead">يبدأ هذا القسم باعتماد الوثيقة. يظهر فيه رمز التحقق منها، ومتابعة تنفيذها وأثرها، وتحديثاتها، وملاحقها.</p> : <>
          {d.core_update && <CoreUpdate d={{ ...d, participant_id: id }} canWrite={canWrite} onSaved={(r) => setD({ ...r, participant_id: id })} />}
          <TrackingPanel t={d.doc.tracking} />
          {d.qr_state && <QrDecision id={id} q={d.qr_state} canWrite={canWrite} onSaved={patchOr(mergeQr)} />}
          <AnnexTimeline annexes={d.annexes} />
        </>)}
      </div>
      <aside className="stg-side" aria-label="المبادرة في أرقام" hidden={tab !== 'decision'}><CapSide d={d} reviewer={row?.reviewer ? reviewerAr(row.reviewer) : ''} near={near.length} onTab={setTab} /></aside>
      {wide && (
        <aside className="stg-side cpd-reader" aria-label={CAP_WS_AR.reader} data-testid="ws-reader" hidden={tab !== 'chapters'}>
          <div ref={setHost} className="cps-ws-host" />
          <p className="stg-m cpd-pick">{CAP_WS_AR.pickChapter}</p>
        </aside>
      )}
    </div>
  </>);
}

// فحوص الاتساق: ما لم ينجح أولًا ورابطه إلى أول فصل يُصلح فيه (checkTarget)، ثم ما نجح. ثم الحقول القريبة جدًا من المثال المحلول
// (example-check.js): تنبيه لا يمنع
function CheckList({ d, near }) {
  const list = [...d.checks.filter((x) => !x.ok), ...d.checks.filter((x) => x.ok)];
  const by = [...near.reduce((m, x) => m.set(x.chapter, [...(m.get(x.chapter) || []), x]), new Map())];
  return (<>
    <h2>فحوص الاتساق</h2>
    <ul className="cpd-checks" data-testid="consistency-checks">{list.map((x) => {
      const t = !x.ok ? checkTarget(x.key, d.sections) : null;
      return <li key={x.key} className={x.ok ? 'ok' : 'no'}><b>{x.title}</b>{x.detail && <small>{x.detail}</small>}
        {x.ok ? <span>سليم</span> : t ? <button type="button" className="stg-act" data-testid="check-jump" data-section={t.section} onClick={() => openDocAt(t)} aria-label={`افتح موضع: ${x.title}`}>افتح موضعه</button> : <span className="stg-late">لم ينجح</span>}</li>;
    })}</ul>
    {near.length > 0 && (
      <section className="stg-sec" role="note" aria-labelledby="cap-near-h">
        <h2 id="cap-near-h">أجوبة قريبة من المثال المحلول <small>{near.length}</small></h2>
        <p className="stg-m">تطابق جواب المثال في أغلب كلماتها. اسأل المشارك عن واقع مبادرته فيها قبل التقييم.</p>
        <ul className="cpd-checks">{by.map(([ch, xs]) => (
          <li key={ch}><b>{ch}</b><small>{xs.map((x, i) => <span key={x.field} className="cpd-near">{i > 0 && <span className="cpd-sep">، </span>}{x.key ? <button type="button" className="la-link gap-jump" data-testid="near-field-jump" data-section={x.key} data-field={x.field} onClick={() => openDocAt({ section: x.key, field: x.field })}>{x.field}</button> : x.field}</span>)}<span className="cpd-sep">، </span>من مثال {xs[0].sector}</small></li>
        ))}</ul>
      </section>
    )}
  </>);
}

// التقييم الختامي (D05): مصدر واحد هو معادلة البرنامج نفسها، لا نتيجة موازية. مضغوط (قرار المالك 2026-12-06، detail-view.js finalCompact):
// سطر واحد قبل أي قياس، وإلا شريط بأوزان البيانات، والشرح خلف «كيف يُحسب؟»
function FinalScore({ d }) {
  const lead = d.leader;
  const c = d.capstone;
  const fv = finalCompact(lead, d.final_hidden);
  const how = () => (
    <details data-testid="final-how"><summary>{FINAL_VIEW_AR.how}</summary>
      <p className="stg-note">{METRIC_TIP_AR.final}</p>
      {lead?.partial && lead.partial_note && <p className="stg-note" role="note" data-testid="final-partial-note">{lead.partial_note}</p>}
      <p className="stg-note">{lead?.frozen ? 'اللقطة المرفوعة للاعتماد' : 'الحساب الحي بمعادلة البرنامج'}{lead?.config_version != null ? `، الإصدار ${lead.config_version}` : ''}. منه قرار الشهادة.</p>
      <TableWrap><table className="la-table"><tbody>
        {fv.segments.map((x) => <tr key={x.key}><td>{x.label}</td><td>{fmtPct(x.weight)}</td><td>{x.value ?? FINAL_VIEW_AR.unmeasured}</td></tr>)}
      </tbody></table></TableWrap>
    </details>
  );
  return (
    <section className="stg-sec cpd-final" aria-labelledby="cap-final-h">
      <h2 id="cap-final-h">التقييم الختامي {lead?.partial && <small className="cps-partial" title={lead.partial_note || undefined} data-testid="final-partial">{METRIC_TIP_AR.partial}</small>}</h2>
      {fv.mode === 'hidden' ? <p className="stg-m" data-testid="final-hidden">{METRIC_TIP_AR.hidden}</p>
        : fv.mode === 'missing' ? <p className="stg-m" data-testid="final-missing">لم يُحسب بعد، يُحسب بعد أول قياس</p>
        : fv.mode === 'pending' ? <><p className="stg-m" data-testid="final-pending">{FINAL_VIEW_AR.pending}</p>{how()}</> : <>
          <p className="cpd-big">{lead?.score ?? <Missing reason={CAP_MISSING.lead} />} <small>من 100</small></p>
          <div className="cps-final-bar" role="img" data-testid="final-bar" aria-label={fv.segments.map((x) => `${x.label} ${fmtPct(x.weight)}: ${x.value ?? FINAL_VIEW_AR.unmeasured}`).join('، ')}>
            {fv.segments.map((x) => <span key={x.key} className={x.measured ? 'ok' : 'off'} style={{ flexBasis: `${x.share}%` }} title={`${x.label} · ${fmtPct(x.weight)} · ${x.value ?? FINAL_VIEW_AR.unmeasured}`} />)}
          </div>
          {how()}
        </>}
      {c.review_note && c.status !== 'returned' && <><h3>خلاصة التقييم</h3><p>{c.review_note}</p></>}
      {c.sponsor_note && <><h3>ملاحظة الراعي</h3><p>{c.sponsor_note}</p></>}
      {c.sponsor_waived && <p className="stg-m">اعتُمدت دون تأييد الراعي: {c.sponsor_waived}</p>}
    </section>
  );
}

// العروض القديمة بحالة الوثيقة (CAP_PRESETS) والعروض والأعلام الجديدة (CAP_VIEWS) من مصدر واحد مع الخادم (capstone-views.js)
export { CAP_PRESETS, NO_REVIEWER_PRESET };
// المراجع كما يحسبه الخادم: اسمه، أو «المشرف الافتراضي» معه، أو «بلا مراجع». المجهول (تعذّر الحساب) فارغ
export const reviewerAr = (r) => (!r ? '' : r.state === 'none' ? REVIEWER_STATE_AR.none : r.state === 'fallback' ? `${r.name || REVIEWER_STATE_AR.fallback} (${REVIEWER_STATE_AR.fallback})` : r.name || REVIEWER_STATE_AR.assigned);
// رسالة القائمة الفارغة بحسب سببها: لا وثائق أصلًا، أو لا وثيقة في هذه الحالة، أو فلاتر أخرى تحجبها
export function capEmpty(state, total) {
  if (!total) return { title: 'لا وثائق بعد', hint: 'تظهر هنا وثيقة كل قائد حين يبدأ بناءها.' };
  const status = state.view === EXPIRED_PRESET.key ? EXPIRED_PRESET.label : state.view === NO_REVIEWER_VIEW ? NO_REVIEWER_PRESET.label : STATUS[state.view] || CAP_VIEWS.find((v) => v.key === state.view && v.key !== 'all')?.label;
  if (status && !isFiltered({ ...state, view: '' })) return { title: `لا وثائق في «${status}» الآن`, hint: 'اختر حالة أخرى من الأعلى، أو «الكل» لترى الوثائق بكل حالاتها.' };
  return { title: 'لا وثائق لهذه الفلاتر', hint: 'امسح البحث أو الفلاتر، أو اختر «الكل» لترى الوثائق بكل حالاتها.' };
}
const CAP_COLS = [
  { key: 'name', label: 'المبادرة', width: 34, get: (x) => x.initiative }, { key: 'lead', label: 'القائد', width: 26, get: (x) => x.full_name },
  { key: 'org', label: 'الجهة', width: 24, get: (x) => x.organization }, { key: 'scope', label: 'النوع', width: 10, get: (x) => SCOPE[x.scope] },
  { key: 'status', label: 'الحالة', width: 18, get: (x) => STATUS[x.status] }, { key: 'complete', label: FULLY_COMPLETE_AR, width: 10, get: (x) => (x.status === 'approved' ? (x.fully_complete ? 'نعم' : 'لا') : '') },
  { key: 'sponsor', label: 'الراعي', width: 16, get: (x) => SPONSOR[x.sponsor_state] },
  { key: 'reviewer', label: JOURNEY_COL_AR.reviewer, width: 22, get: (x) => reviewerAr(x.reviewer) },
  { key: 'decided', label: 'صفة آخر قرار', width: 18, get: (x) => (x.decided_by ? decidedByAr(x.decided_by, { returned: x.status === 'returned', obj: 'ها' }) : '') },
  // جاهزية التقديم (بعد القرار قيمتها عند التقديم) والاكتمال محوران منفصلان (قرار المالك 2026-12-09)
  { key: 'ready', label: `${READINESS_AR} %`, width: 14, get: (x) => x.readiness }, { key: 'completeness', label: `${COMPLETENESS_AR} %`, width: 10, get: (x) => x.completeness?.pct ?? null },
  { key: 'score', label: `${JOURNEY_COL_AR.score} (من 100)`, width: 10, get: (x) => x.score },
  { key: 'health', label: 'صحة التنفيذ', width: 16, get: (x) => x.tracking?.health_title }, { key: 'at', label: 'قُدّمت', width: 16, get: (x) => date(x.submitted_at) },
  { key: 'stage', label: 'المرحلة', width: 22, get: (x) => initiativeStageLabel(x.initiative_stage, x.card_state) },
  // حالة البطاقة لكل من له بطاقة في أي مرحلة (تصور البطاقة والوثيقة، المرحلة 3)
  { key: 'card', label: CARD_FILTER_AR.column, width: 16, get: (x) => CARD_STATE_AR[x.card_state] || '' }, { key: 'waited', label: JOURNEY_COL_AR.nextDays, width: 10, get: (x) => x.waited_days },
  { key: 'waiting', label: JOURNEY_COL_AR.next, width: 22, get: (x) => (x.waiting ? `${waitingAtAr(waitingAr(x.waiting))}${x.waiting.over ? ` (${OVER_SLA_AR})` : ''}` : '') },
  { key: 'decider', label: JOURNEY_COL_AR.decided, width: 24, get: (x) => lastDecisionAr(x) },
  // البريد من تنزيل الخادم للإدارة الكاتبة وحدها (contactFor)، ولا يُختار افتراضيًا
  { key: 'email', label: 'البريد', width: 26, get: (x) => x.email, contact: true, sensitive: true },
];
// أعمدة الجدول المعروض (المرحلة 17): fold للأعمدة التي تُطوى إن خلت، وget لفحص الخلو
// حالة البطاقة تبقى ظاهرة بعد بدء الوثيقة (المرحلة 3): في «الفصول» حيث تُلتبس «مسودة» الوثيقة بالبطاقة، وفيما بعدها ما لم تُعتمد
export const cardLineShown = (x) => !!CARD_STATE_AR[x?.card_state] && !['not_started', 'card'].includes(x.initiative_stage) && (x.initiative_stage === 'chapters' || x.card_state !== 'approved');
const CAP_TABLE = [
  { key: 'name', label: 'المبادرة', sort: true, cell: (x) => <span className="la-link">{x.initiative || <Untitled name={x.full_name} />}</span> },
  { key: 'lead', label: 'القائد', sort: true, ssort: 'name', cell: (x) => x.full_name },
  { key: 'org', label: 'الجهة', sort: true, cell: (x) => x.organization || <Missing reason={CAP_MISSING.org} /> },
  { key: 'scope', label: 'النوع', sort: true, fold: true, get: (x) => SCOPE[x.scope], cell: (x) => SCOPE[x.scope] || <Missing reason={CAP_MISSING.scope} /> },
  // مفردات موحدة (ملف الرحلة الموحد، المرحلة 1): حالة رئيسية واحدة تسمّي مجالها (primaryStateAr)، والشارات الثانوية بمجالها.
  // «مكتملة» لا تُعرض شارة هنا: عمود الاكتمال يحملها
  { key: 'status', label: 'الحالة', sort: true, cell: (x) => (<>
    {['not_started', 'card'].includes(x.initiative_stage) ? <span className="la-muted" data-stage={x.initiative_stage} data-card={x.card_state || undefined}>{initiativeStageLabel(x.initiative_stage, x.card_state)}</span>
      : <span data-testid="cap-primary"><StatusChip status={x.status} labels={{ [x.status]: primaryStateAr(x) }} tones={CAPSTONE_STATUS_TONE} /></span>}
    {cardLineShown(x) && !(x.status === 'draft' && x.card_state === 'approved') && <small className="la-muted" data-testid="cap-row-card" data-card={x.card_state}> {TERMS.card}: {CARD_STATE_AR[x.card_state]}</small>}
    {x.sponsor_state && x.status === 'accepted' ? (x.sponsor_state === 'expired' ? <> <SponsorChip state={x.sponsor_state} domain /></> : <small className="la-muted" data-testid="cap-sponsor"> {domainBadgeAr('sponsor', SPONSOR[x.sponsor_state])}</small>) : null}
    {x.tracking && <> <StatusChip status={x.tracking.health} labels={{ [x.tracking.health]: domainBadgeAr('tracking', x.tracking.health_title) }} tones={HEALTH_CHIP} /></>}
    {x.mail_skipped && <> <span className="la-chip bad" data-testid="cap-mail-skipped" title="تعذّر إرسال إشعار التقديم إلى مراجع">{domainBadgeAr('mail', 'لم يصل')}</span></>}
  </>) },
  { key: 'reviewer', label: JOURNEY_COL_AR.reviewer, sort: true, fold: true, get: (x) => reviewerAr(x.reviewer), cell: (x) => (x.reviewer?.state === 'none'
    ? <span className="la-chip warn" data-testid="cap-no-reviewer">{REVIEWER_STATE_AR.none}</span> : reviewerAr(x.reviewer) || <span className="la-muted">غير معروف الآن</span>) },
  // «قرره» (قرار المالك 2026-11-30، والاسم في المرحلة 4): آخر قبول أو إعادة بصفة فاعله، «الإدارة» صراحة حين قررت،
  // و«المستشار: فلان» باسمه من الخادم (decider_name)
  { key: 'decided', label: JOURNEY_COL_AR.decided, sort: true, fold: true, get: (x) => lastDecisionAr(x), cell: (x) => lastDecisionAr(x) || <span className="la-muted">لم يُقرر بعد</span> },
  // جاهزية التقديم: بعد القرار (مقيَّمة أو معتمدة) قيمتها المحفوظة «عند التقديم» لا رقم حي (readinessShown)
  // بعد القرار لا تُعرض قيمتها (المرحلة 1 من ملف الرحلة): «·» ومعها قيمتها «عند التقديم» في التلميح
  { key: 'ready', label: READINESS_AR, sort: true, cell: (x) => (!readinessShown(x.status) ? <span className="la-muted" data-testid="cap-ready-after" title={x.readiness != null ? `${fmtPct(x.readiness)} ${READINESS_AT_SUBMIT_AR}` : undefined}>·</span> : x.readiness != null ? fmtPct(x.readiness) : <Missing reason={CAP_MISSING.ready} />) },
  // الاكتمال (docCompleteness): ما كُتب من بنود الوثيقة، ومعه الختاميان متى فُتحا أو اعتُمدت
  { key: 'completeness', label: COMPLETENESS_AR, fold: true, get: (x) => x.completeness?.total || null, cell: (x) => (x.completeness?.total ? <span title={METRIC_TIP_AR.completeness}>{x.completeness.done} من {x.completeness.total}{x.status === 'approved' && closingLeftAr(x.completeness) ? <small className="la-muted" data-testid="cap-closing-left"> · {closingLeftAr(x.completeness)}</small> : x.status === 'approved' && x.fully_complete ? <small className="la-muted" data-testid="cap-row-complete"> · {FULLY_COMPLETE_AR}</small> : null}</span> : '') },
  { key: 'score', label: JOURNEY_COL_AR.score, sort: true, ssort: 'score', fold: true, get: (x) => x.score, cell: (x) => (x.score != null ? scoreOfAr(x.score) : <Missing reason={CAP_MISSING.score} />) },
  { key: 'at', label: 'سُلّمت', sort: true, ssort: 'at', fold: true, get: (x) => x.submitted_at, cell: (x) => (x.submitted_at ? date(x.submitted_at) : <Missing reason={CAP_MISSING.at} />) },
  // منذ متى ينتظر بحسب المرحلة (waitingSince في capstone-views.js)، من الخادم وحده
  // ومن ينتظره بمهلة طرفه في برنامجه (المرحلة 4، waiting من الخادم): أحمر حين يتجاوزها
  { key: 'waited', label: JOURNEY_COL_AR.next, ssort: 'waited', fold: true, get: (x) => x.waited_days, cell: (x) => (x.waiting
    ? <span className={x.waiting.over ? 'cps-over' : undefined} data-testid="cap-waiting" data-over={x.waiting.over ? '1' : undefined} title={x.waiting.over ? `${OVER_SLA_AR} (${daysAr(x.waiting.limit)})` : undefined}>{waitingAtAr(waitingAr(x.waiting))}{x.waiting.over && <> <small className="cps-over-tag">({OVER_SLA_AR})</small></>}</span>
    : x.waited_days != null ? demoDaysAr(x.waited_days) : '') },
  // العرض والتحميل من الصف (قرار المالك 2026-12-02): أي وثيقة بأي حالة، والتحميل بقائمة خيارات (وسم الحالة أو نظيفة، مؤسسية أو ملف العمل) ومسجل admin.docExport
  { key: 'doc', label: 'الوثيقة', cell: (x) => <RowDoc id={x.participant_id} name={x.initiative || x.full_name || ''} status={x.status} stage={x.initiative_stage} /> },
];
// عمود «التقدم» على الحاسوب (cap-progress.js): شريط صغير ثم قيم المحاور الظاهرة بخلاياها نفسها، بينها « · »
const progressCol = (parts) => ({ key: 'progress', label: PROGRESS_COL_AR, parts, cell: (x) => {
  const shown = readinessShown(x.status);
  const pct = progressPct(x, shown);
  // بعد القرار: قيمة الجاهزية «عند التقديم» تُقرأ ولا تُرى (لا «·» يتكرر مع الفاصل)
  const after = !shown && x.readiness != null && parts.some((p) => p.key === 'ready')
    ? <span data-part="ready" className="sr-only" data-testid="cap-ready-after" title={`${fmtPct(x.readiness)} ${READINESS_AT_SUBMIT_AR}`}>{fmtPct(x.readiness)} {READINESS_AT_SUBMIT_AR} </span> : null;
  const vis = parts.filter((p) => (p.key === 'ready' ? shown : p.key === 'completeness' ? !!x.completeness?.total : x.score != null));
  // الشريط من الاكتمال وعمود الاكتمال مطوي (فارغ في بقية الصفوف): يُكتب رقمه بجانب الشريط، فلا شريط بلا قيمة
  if (pct != null && !shown && x.completeness?.total && !vis.some((p) => p.key === 'completeness')) vis.push({ key: 'completeness', cell: (r) => `${r.completeness.done} من ${r.completeness.total}` });
  // الجاهزية الظاهرة بلا قيمة تبقى بسببها (Missing)، فلا تُترك الخلية فارغة
  return (<span className="cps-prog" title={PROGRESS_TIP_AR}>
    {pct != null && <span className="cps-prog-bar" aria-hidden="true"><i style={{ inlineSize: `${pct}%` }} /></span>}
    <span className="cps-prog-txt">{after}{vis.map((p, i) => <React.Fragment key={p.key}>{i > 0 && <span className="cps-prog-sep" aria-hidden="true"> · </span>}<span data-part={p.key}>{p.cell(x)}</span></React.Fragment>)}</span>
  </span>);
} });
// صلاحية الكتابة لخلايا الجدول (النسخة النظيفة في قائمة الصف بصلاحية نسخة المالك، قرار المالك 2026-12-09)
export const CapWriteCtx = React.createContext(false);
// خيارات «تحميل» في الصف (قرار المالك 2026-12-02): الإدارة ترى كل الحالات وتحمّل بوسم الحالة (للاطلاع) أو نسخة نظيفة بلا وسم ولا رمز،
// من الوثيقة المؤسسية أو ملف العمل الكامل. كلها من admin.doc-export نفسه (التدقيق والحالة والتذكرة)، والفرق في القالب والغلاف وحدهما
export const ROW_DL_KINDS = [
  { kind: 'institutional', label: 'الوثيقة المؤسسية', hint: 'نسخة الإرسال بلا ملاحق', preset: 'send', options: { annex: false, decision: false, appendix: false, qr: false } },
  { kind: 'working', label: 'ملف العمل الكامل', hint: 'بالملاحق وما ينقص', preset: 'full', options: { annex: true, decision: true, appendix: true, qr: false } },
];
// canWrite: النسخة النظيفة للمدير ذي الكتابة والمالك وحدهما، كنسخة المالك (docExportGuard يرفضها للقارئ في الخادم)
export const rowDlCopies = (status, canWrite = true) => [
  status === 'approved'
    ? { clean: false, label: 'النسخة المعتمدة', sub: 'بختم الاعتماد' }
    : { clean: false, label: 'بوسم الحالة (للاطلاع)', sub: `يظهر عليها: ${STATUS[status] || STATUS.draft}` },
  ...(canWrite ? [{ clean: true, label: 'نسخة نظيفة بلا وسم', sub: 'بلا ختم ولا علامة ولا رمز تحقق' }] : []),
];
// من لم يبدأ (بلا بطاقة ولا وثيقة) لا شيء يُعرض له ولا يُحمَّل: السبب مكتوب مكان الزرين (قرار المالك 2026-12-21)،
// فلا يخرج ملف فارغ بقالب المنصة ولا رفض «قبل اعتماد المسار»
export const ROW_NO_DOC_AR = 'لا وثيقة بعد';
export function RowDoc(props) {
  if (props.stage === 'not_started') return <span className="la-muted" data-testid="row-nodoc">{ROW_NO_DOC_AR}</span>;
  return <RowDocActions {...props} />;
}
function RowDocActions({ id, name, status }) {
  const { toast } = useUI();
  const canWrite = React.useContext(CapWriteCtx);
  const [busy, setBusy] = useState('');
  const [open, setOpen] = useState(false);
  const wrap = useRef(null);
  const trigger = useRef(null);
  const menu = useRef(null);
  const stop = (e) => { e.stopPropagation(); };
  const close = (focus = true) => { setOpen(false); if (focus) trigger.current?.focus(); };
  useEffect(() => {
    if (!open) return undefined;
    const out = (e) => { if (wrap.current && !wrap.current.contains(e.target) && !menu.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', out);
    return () => document.removeEventListener('mousedown', out);
  }, [open]);
  const show = async (e) => {
    stop(e);
    setBusy('view');
    const r = await L('admin.capstone', { participant_id: id });
    setBusy('');
    if (!r.success) return toast(r.message, 'error');
    openDoc(r.doc, toast, 'working', null, { annex: true }, r.pdf);
  };
  const get = async (k, clean) => {
    setOpen(false);
    const ios = isIOS();
    const win = ios ? window.open('', '_blank') : null;
    setBusy('pdf');
    const prog = exportProgress.start(name ? `${k.label}: ${name}` : k.label);
    let why = null;
    try {
      const r = await L('admin.doc-export', { participant_id: id, preset: k.preset, options: k.options, clean });
      if (!r.success) { win?.close(); setBusy(''); prog.fail(r.message); return toast(r.message, 'error'); }
      const [{ finalDocument, renderInitiative }, { downloadBest }, { stampByStage }] = await Promise.all([import('../../../src/lib/brand/institutional.js'), import('../../../src/lib/brand/pdf.js'), import('../../../src/lib/brand/stage-stamp.js')]);
      const body = k.kind === 'working' ? renderInitiative(r.doc, 'working', k.options) : finalDocument(r.doc, k.options);
      const out = stampByStage(body, r.stage, { clean });
      const how = await downloadBest(out.meta, out.body, { server: r.pdf, win, onProgress: prog.onProgress, onFallback: (x) => { why = x; } });
      prog.done(undefined, fallbackNote(how, why));
      toast(downloadDoneAr(how, why !== 'unconfigured', ios));
    } catch (err) {
      console.error(err);
      win?.close();
      prog.fail(downloadErrorAr(err));
      toast(downloadErrorAr(err));
    }
    setBusy('');
    trigger.current?.focus();
  };
  const nav = (e) => {
    stop(e);
    if (e.key === 'Escape') { e.preventDefault(); return close(); }
    // القائمة في body: يعود التركيز إلى زرها قبل أن يتحرك Tab، فيمضي إلى ما يجاوره في الصف لا إلى آخر الصفحة
    if (e.key === 'Tab') return close(true);
    const items = [...(menu.current?.querySelectorAll('[role=menuitem]') || [])];
    const i = items.indexOf(document.activeElement);
    const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: items.length - 1 }[e.key];
    if (to == null || !items.length) return;
    e.preventDefault();
    items[(to + items.length) % items.length].focus();
  };
  // الحاسوب: القائمة في body بموضع ثابت من زرها، فلا يقصّها تمرير الجدول ولا تحجز مساحة فوق ما تحته
  const [at, setAt] = useState(null);
  React.useLayoutEffect(() => {
    if (!open) { setAt(null); return undefined; }
    const place = () => {
      const b = trigger.current?.getBoundingClientRect();
      if (!b) return;
      const h = menu.current?.offsetHeight || 0;
      // لا تتجاوز حافة النافذة اليمنى حين يقرب الزر منها
      const w = menu.current?.offsetWidth || 0;
      const below = window.innerHeight - b.bottom - 6;
      const up = h && below < h && b.top - 6 > below;
      setAt({ position: 'fixed', top: up ? 'auto' : `${b.bottom + 6}px`, bottom: up ? `${window.innerHeight - b.top + 6}px` : 'auto',
        left: `${Math.max(8, Math.min(b.left, window.innerWidth - w - 8))}px`, right: 'auto', maxHeight: `${Math.max(160, (up ? b.top : window.innerHeight - b.bottom) - 18)}px`, overflowY: 'auto' });
    };
    place();
    const raf = requestAnimationFrame(place);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true); };
  }, [open]);
  const placed = !!at;
  useEffect(() => { if (open && placed) menu.current?.querySelector('[role=menuitem]')?.focus({ preventScroll: true }); }, [open, placed]);
  const copies = rowDlCopies(status, canWrite);
  // الجوال: لوح سفلي بستارة في body، فلا يقصّه الجدول المتمرر ولا عمود الوثيقة اللاصق
  const sheet = open && typeof window !== 'undefined' && window.matchMedia?.('(max-width: 640px)').matches;
  const list = open && (
    <div ref={menu} className="cps-dl-menu" role="menu" aria-label={`خيارات تنزيل وثيقة ${name}`} onKeyDown={nav} data-testid="row-dl-menu" style={sheet ? undefined : at || { position: 'fixed', visibility: 'hidden' }}>
      <p className="cps-dl-state">الحالة الآن: <CapChip status={status} /></p>
      {ROW_DL_KINDS.map((k) => (
        <div key={k.kind} role="group" aria-label={k.label} className="cps-dl-group">
          <p className="cps-dl-head" aria-hidden="true">{k.label} <small>{k.hint}</small></p>
          {copies.map((c) => (
            <button key={String(c.clean)} type="button" role="menuitem" className="cps-dl-item" data-testid={`row-dl-${k.kind}-${c.clean ? 'clean' : 'stamped'}`} onClick={() => get(k, c.clean)}>
              <span>{c.label}</span><small>{c.sub}</small>
            </button>
          ))}
        </div>
      ))}
    </div>
  );
  return (
    <span className="cps-rowdoc" ref={wrap} onClick={stop} onKeyDown={stop} role="group" aria-label={`وثيقة ${name}`}>
      <button type="button" className="cps-rowdoc-btn" disabled={!!busy} onClick={show} aria-label={`عرض وثيقة ${name}`} data-testid="row-view">{busy === 'view' ? 'لحظة…' : 'عرض'}</button>
      <button type="button" ref={trigger} className="cps-rowdoc-btn" disabled={!!busy} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((x) => !x)} aria-label={`تنزيل وثيقة ${name}`} data-testid="row-pdf">
        {busy === 'pdf' ? 'لحظة…' : <>تنزيل <span aria-hidden="true" className="cps-caret">▾</span></>}
      </button>
      {open && (sheet ? createPortal(<>
        <span className="cps-dl-scrim" aria-hidden="true" onMouseDown={stop} onClick={(e) => { stop(e); close(); }} />
        {list}
      </>, document.body) : createPortal(list, document.body))}
    </span>
  );
}
// «المراجع: فلان» أو «الإدارة»: decided_by الصفة، وdecider_name اسم المستشار حين يُعرف
export const deciderAr = (x) => {
  if (!x?.decided_by) return '';
  // المستشار هنا هو صاحب عمود «المراجع»، فيُسمّى باسم عموده
  const who = x.decided_by !== 'advisor' && DECIDER_AR[x.decided_by] ? DECIDER_AR[x.decided_by] : 'المراجع';
  return x.decided_by !== 'admin' && x.decider_name ? `${who}: ${x.decider_name}` : who;
};
// «آخر قرار»: الاسم والصفة (deciderAr) وتاريخه (المراجعة للمعادة والمقيَّمة، والاعتماد للمعتمدة)
export const lastDecisionAr = (x) => {
  const who = deciderAr(x);
  if (!who) return '';
  const at = x.status === 'approved' ? x.approved_at || x.reviewed_at : ['returned', 'accepted'].includes(x.status) ? x.reviewed_at : null;
  return at ? `${who} · ${date(at)}` : who;
};
// شرح المفردات الموحدة فوق الجدول (labels.js مصدرها)
export const VocabHelp = () => (
  <details className="cps-vocab" data-testid="cap-vocab"><summary>{JOURNEY_VOCAB_HELP_AR.title}</summary>
    <ul>{JOURNEY_VOCAB_HELP_AR.items.map((t) => <li key={t}>{t}</li>)}</ul>
  </details>
);
const CAP_SORTS = {
  name: (x) => x.initiative, lead: (x) => x.full_name, org: (x) => x.organization, scope: (x) => SCOPE[x.scope],
  status: (x) => STATUS[x.status], reviewer: (x) => reviewerAr(x.reviewer), decided: (x) => lastDecisionAr(x), ready: (x) => x.readiness, score: (x) => x.score, at: (x) => x.submitted_at,
};

// الترتيب الفعلي: ما اختاره المدير، وإلا الأقدم تسليمًا في طابور المراجعة
export const capSort = (f) => f.sort || (f.view === 'submitted' ? 'at' : TURN_WAITS.includes(f.view) ? '-waited' : '');
// الترتيب بالكلام لا بالأسهم، بمفاتيح الخادم نفسها (SERVER_SORTS). الأول ما يطبقه الخادم بلا اختيار (defaultSort)
export const CAP_SORT_AR = (ready, view = '') => [
  ['', TURN_WAITS.includes(view) ? 'الأطول انتظارًا أولًا' : view === 'submitted' ? 'الأقدم تسليمًا أولًا' : 'الأحدث تسليمًا أولًا'],
  ...[['-waited', 'الأطول انتظارًا أولًا'], ['waited', 'الأقصر انتظارًا أولًا'], ['-at', 'الأحدث تسليمًا أولًا'], ['at', 'الأقدم تسليمًا أولًا'], ['-score', 'الأعلى درجة أولًا'], ['score', 'الأدنى درجة أولًا'], ['name', 'بالاسم'], ['-name', 'بالاسم، عكسي'],
    ...(ready ? [['-ready', 'الأعلى جاهزية أولًا'], ['ready', 'الأدنى جاهزية أولًا']] : [])].filter(([k]) => k !== capSort({ view }) && !(k === '-at' && !capSort({ view }))),
];
const countNoun = (n) => (n >= 3 && n <= 10 ? 'مبادرات' : 'مبادرة');
// القائمة مقصوصة عند السقف (المرحلة 0): تنبيه صريح بأن العدادات والتصدير جزئية، حتى تنتقل الصفحات إلى الخادم
export const capExportCapped = (cap, total) => `الملف يضم أول ${cap} وثيقة من أصل ${total}؛ ضيّق الفلاتر لتنزيل الباقي`;
export function CapTruncated({ cap, total }) {
  return (
    <div className="la-err" role="status" data-testid="cap-truncated">
      تعرض القائمة أحدث {cap} وثيقة من أصل {total}، فالعدادات والبحث والتنزيل هنا جزئية. للوصول إلى وثيقة لا تظهر افتحها من ملف صاحبها.
    </div>
  );
}

// القائمة على الخادم (المرحلة 1أ): الصفحة والعدادات والترتيب من admin.capstones. view في الرابط يحمل المرحلة أو العلم
// (viewQuery)، فتبقى الروابط والعروض المحفوظة القديمة صالحة. الجاهزية فلترًا وترتيبًا (المرحلة 1ب) تظهر حين يقول الخادم
// ready_enabled (بعد التعبئة الأولى)، وقبلها يتجاهلها الخادم ولو وصلت في الرابط
export const CAP_PER = 50;
const CAP_KEYS = ['q', 'view', 'card', 'org', 'scope', 'cohort', 'reviewer', 'ready', 'waited', 'decided', 'sort', 'group', 'page'];
/** حالة الشاشة ← جسم admin.capstones. q بعد التأخير (debounced) */
// مفاتيح الترتيب التي يعرفها الخادم؛ الروابط القديمة تحمل مفاتيح المتصفح (lead) فتُترجم، وما لا يعرفه الخادم يُسقط
const SERVER_SORTS = new Set(['name', 'at', 'score', 'waited', 'ready']);
export function serverSort(v) {
  if (!v) return '';
  const desc = v.startsWith('-'); const k0 = desc ? v.slice(1) : v;
  const k = k0 === 'lead' ? 'name' : k0;
  return SERVER_SORTS.has(k) ? (desc ? '-' : '') + k : '';
}
export function capQuery(f, q = f.q) {
  const body = { ...viewQuery(f.view), page: Math.max(1, Number(f.page) || 1), per: CAP_PER };
  for (const k of ['card', 'org', 'scope', 'cohort', 'reviewer', 'ready', 'waited', 'decided']) if (f[k]) body[k] = f[k];
  if (GROUP_KEYS.includes(f.group)) body.group = f.group;
  const sort = serverSort(f.sort);
  if (sort) body.sort = sort;
  if ((q || '').trim()) body.q = q.trim();
  return body;
}
/** جسمان للفلاتر نفسها يختلفان في الصفحة وحدها؟ (طلب الصفوف وحدها rows_only) @param {string} a @param {string} b */
export function samePageless(a, b) {
  try { const { page: p1, ...x } = JSON.parse(a); const { page: p2, ...y } = JSON.parse(b); return p1 !== p2 && JSON.stringify(x) === JSON.stringify(y); } catch { return false; } // eslint-disable-line no-unused-vars
}
// رقاقة العرض المفعّل: المرحلة باسمها في الفلاتر («الوثيقة: معتمدة»)، أو التنبيه باسمه
const CAP_VIEW_CHIPS = [...INITIATIVE_STAGE_KEYS.map((k) => [k, stageFilterAr(k, INITIATIVE_STAGE_LABEL[k])]), ...CAP_FLAGS.map((x) => [x.key, x.label])];
// الرد بلا عدادات (رد قديم أو محاكاة {capstones} أو {items}): الوضع القديم في المتصفح كما كان
export const isServerList = (list) => !!(list?.success && list.counts && Array.isArray(list.rows));

export const ALL_SEL_LOCK_AR = 'محدد كل نتائج الفلتر؛ ألغِ التحديد من شريط الإجراءات لتختار صفوفًا بعينها';
// طبقة الهاتف (العلم وعرض الهاتف معًا، usePhoneUi): الجدول ذو الأعمدة الإحدى عشرة لا يتسع لشاشة الهاتف فتنضغط أعمدته
// وتخرج «عرض / تحميل» عن الشاشة، فيُعرض كل صف بطاقة من الأعمدة نفسها (CAP_TABLE بعد foldEmptyColumns، مصدر واحد):
// الاسم والحالة رأسها، والقائد والجهة والنوع سطر تحتها، والبقية أزواج «عنوان: قيمة»، وأزرار الوثيقة بعرض البطاقة.
// والترتيب الذي كان في رؤوس الأعمدة ينتقل إلى قائمة «ترتيب» بالمفاتيح نفسها، فلا يضيع شيء
const CARD_HEAD = ['name', 'status'];
const CARD_META = ['lead', 'org', 'scope'];
/** خيارات قائمة الترتيب على الهاتف من الأعمدة الظاهرة نفسها التي تحمل رؤوسها زر الترتيب. sortKey(c) مفتاح العمود أو null */
export function phoneSortOptions(cols, sortKey) {
  const out = [['', 'الترتيب الافتراضي']];
  for (const c of cols) {
    const k = sortKey(c);
    if (!k) continue;
    out.push([k, `${c.label}: تصاعدي`], [`-${k}`, `${c.label}: تنازلي`]);
  }
  return out;
}
export function CapCards({ rows, cols, busy, onRow }) {
  const by = Object.fromEntries(cols.map((c) => [c.key, c]));
  const facts = cols.filter((c) => !CARD_HEAD.includes(c.key) && !CARD_META.includes(c.key) && c.key !== 'doc');
  const meta = CARD_META.map((k) => by[k]).filter(Boolean);
  return (
    <ul className="cps-cards" aria-busy={busy || undefined} aria-label="وثائق المبادرات" data-testid="cap-cards">
      {rows.map((x) => (
        <li key={x.participant_id} className="cps-card la-click" data-row={x.participant_id} tabIndex={0} onClick={() => onRow(x.participant_id)} onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onRow(x.participant_id); } }}>
          <div className="cps-card-head">
            {by.name && <span className="cps-card-name" data-col="name">{by.name.cell(x)}</span>}
            {by.status && <span className="cps-card-status" data-col="status">{by.status.cell(x)}</span>}
          </div>
          {meta.length > 0 && <p className="cps-card-meta">{meta.map((c, i) => <React.Fragment key={c.key}>{i > 0 && <span aria-hidden="true"> · </span>}<span data-col={c.key}>{c.cell(x)}</span></React.Fragment>)}</p>}
          {facts.length > 0 && <dl className="cps-card-facts">{facts.map((c) => <div key={c.key} data-col={c.key}><dt>{c.label}</dt><dd>{c.cell(x)}</dd></div>)}</dl>}
          {by.doc && <div className="cps-card-doc" data-col="doc">{by.doc.cell(x)}</div>}
        </li>
      ))}
    </ul>
  );
}

export default function Capstones({ canWrite, capId, onOpen, onPerson }) {
  const { toast } = useUI();
  const phoneUi = usePhoneUi();
  // مساحة العمل (المرحلة هـ): على الحاسوب وحده والمبادرة مفتوحة. الهاتف والعرض الضيق بالتخطيط القائم كما هو
  const mode = useWsMode(phoneUi);
  const ws = !!capId && mode !== 'off';
  const [drawer, setDrawer] = useState(false);
  const [list, setList] = useState(null);
  const server = isServerList(list);
  // ملخص الخادم للمشهد (turnSummary): حضوره يعني أن الخادم يعرف «عند من الآن»
  const staged = server && !!list.summary;
  const [asTable, setAsTable] = useState(() => { try { return localStorage.getItem('mi_cap_table') === '1'; } catch { return false; } });
  useEffect(() => { try { if (asTable) localStorage.setItem('mi_cap_table', '1'); else localStorage.removeItem('mi_cap_table'); } catch { /* تخزين مغلق */ } }, [asTable]);
  const all = (list?.success && (list.rows || list.capstones || list.items)) || [];
  const counts = useMemo(() => (server ? viewCounts(list.counts) : presetCounts(all, CAP_PRESETS)), [list]);
  const presets = server ? CAP_VIEWS : CAP_PRESETS;
  // الافتراضي «بانتظار مراجعتك» ولو كان فارغًا (توحيد الفلاتر، الخطوة 5): لا تبديل آلي للعرض بعد الرد الأول ولا طلب ثانٍ له
  // صفحة مبادرة مفتوحة: سياق قائمتها في الرابط (?ctx=)، فلا تكتب الفلاتر فوقه، وتبدأ القائمة منه عند العودة (تبويب جديد أو رابط مشارك)
  const ctxKey = capId ? new URLSearchParams(readQuery()).get('ctx') : null;
  const [picked, setRaw, clearF, replaceF] = useFilters(CAP_KEYS, (capId && readCtx(readQuery(), CAP_KEYS)) || {}, { scope: 'capstones', defaults: { view: 'mine' }, hold: !!capId });
  // رد قديم لا يعرف «تنتظرك»: عرضه الافتراضي القديم «بانتظار المراجعة»
  const f = useMemo(() => (picked.view === 'mine' && list?.success && !list.summary ? { ...picked, view: 'submitted' } : picked), [picked, list]);
  // أي فلتر غير الصفحة يعيدها إلى الأولى
  const setF = (patch) => setRaw('page' in patch ? patch : { ...patch, page: '' });
  // كل تغيير في الفلاتر يُؤخَّر (150 م ث، والبحث 300) فلا يُرسل طلب لكل نقرة أو حرف، ويُرسل الأخير وحده
  const want = JSON.stringify(capQuery(f, f.q));
  const [body, setBody] = useState(want);
  const lastQ = useRef(f.q || '');
  useEffect(() => {
    if (want === body) return undefined;
    const ms = (f.q || '') !== lastQ.current ? 300 : 150;
    const t = setTimeout(() => { lastQ.current = f.q || ''; setBody(want); }, ms);
    return () => clearTimeout(t);
  }, [want]);
  const [busy, setBusy] = useState(false);
  // آخر طلب وحده يكتب النتيجة: رد متأخر لطلب أقدم (كتابة سريعة أو نقرتان على «التالي») يُهمل.
  // المحفوظ لهذه الفلاتر يُعرض فورًا، ويُجدَّد من الخادم في الخلفية إن قدُم (query-cache.js)
  const reqId = useRef(0);
  // الطلب السابق يُلغى (AbortController) حين تتغير الفلاتر، فلا يكمله المتصفح، ورده الملغى لا يُكتب ولا يُحفظ.
  // صفحة أخرى للفلاتر نفسها تطلب الصفوف وحدها (rows_only)، والعدادات والخيارات من الرد السابق
  const inflight = useRef(null);
  const listRef = useRef(null);
  listRef.current = list;
  const load = useCallback(async ({ force = false } = {}) => {
    const id = ++reqId.current;
    // كتابة منذ آخر قراءة (capWritten أو capListStale): المحفوظ يظهر، والجلب من الخادم بلا ذاكرته (fresh)
    const took = !force && takeListWritten();
    const fresh = force || took;
    let landed = false;
    const hit = force ? null : capListCache.peek(body);
    if (hit) setList(hit);
    if (hit && !fresh && capListCache.isFresh(body)) { setBusy(false); return; }
    if (inflight.current && inflight.current.key !== body) {
      inflight.current.ctl.abort();
      capListCache.invalidate((k) => k === inflight.current.key);
    }
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    inflight.current = ctl ? { key: body, ctl } : null;
    const prev = listRef.current;
    const reuse = isServerList(prev) && prev.query && samePageless(prev.query, body) ? prev : null;
    setBusy(true);
    try {
      const base = { ...JSON.parse(body), ...(fresh ? { fresh: 1 } : {}) };
      const req = { ...base, ...(reuse ? { rows_only: 1 } : {}) };
      const r = await capListCache.fetch(body, async () => {
        const opt = ctl ? { signal: ctl.signal } : {};
        let got = await L('admin.capstones', req, opt);
        // الصفوف وحدها: العدادات والخيارات من الرد السابق للفلاتر نفسها، ما دامت المجموعة لم تتغير بينهما.
        // تغيّر المجموع (كتابة من غيرنا أو انتهاء ذاكرة الخادم) يعني أن العدادات القديمة لا تطابقه: يُطلب الرد الكامل
        if (got?.success && got.rows_only && reuse && got.total !== reuse.total) got = await L('admin.capstones', base, opt);
        const full = got?.success && got.rows_only && reuse ? { ...got, counts: reuse.counts, facets: reuse.facets, ...(reuse.summary ? { summary: reuse.summary } : {}) } : got;
        return full?.success ? { ...full, query: body } : full;
      }, { force: fresh });
      if (r?.aborted) return;
      landed = !!r?.success;
      if (id === reqId.current) setList(r);
    } catch {
      if (id === reqId.current) setList({ success: false, message: 'تعذّر تحميل القائمة، حاول بعد قليل' });
    } finally {
      if (took && !landed) restoreListWritten();
      if (id === reqId.current) setBusy(false);
      if (inflight.current?.ctl === ctl) inflight.current = null;
    }
  }, [body]);
  // بعد إجراء جماعي أو اعتماد: المحفوظ قديم، فيُسقط ويُجلب من الخادم
  const reload = useCallback(() => { capWritten(); return load({ force: true }); }, [load]);
  useEffect(() => { if (!capId || ws) load(); }, [capId, ws, load]);
  // «تنزيل كل النتائج»: الفلاتر نفسها بلا صفحة، من الخادم بسقفه وسطر تدقيقه
  const fetchAll = useCallback(async () => {
    const { page, per, ...rest } = JSON.parse(body); // eslint-disable-line no-unused-vars
    const r = await L('admin.capstones-export', rest);
    if (!r.success) return r;
    if (r.truncated) toast(capExportCapped(r.cap, r.total));
    return r.rows;
  }, [body]);
  const facets = list?.facets || {};
  const fields = useMemo(() => (server ? [
    // المرحلة والتنبيه وحالة البطاقة تُختار من «مراحل المبادرات» وصف التنبيهات وحدهما، وتظهر هنا رقائق مفعّلة بزر إزالة
    ...(f.view && f.view !== 'all' ? [{ key: 'view', hidden: true, bare: true, options: CAP_VIEW_CHIPS }] : []),
    { key: 'card', hidden: true, bare: true, options: CARD_STATE_KEYS.map((k) => [k, cardFilterAr(k)]) },
    { key: 'org', label: 'الجهات', options: (facets.orgs || []).map((o) => [o.id, o.name || o.id]) },
    { key: 'scope', label: 'الأنواع', options: Object.entries(SCOPE) },
    { key: 'cohort', label: 'الدفعات', aria: 'الدفعة', options: (facets.cohorts || []).map((o) => [o.id, o.name || o.id]) },
    { key: 'reviewer', label: 'المراجعين', aria: 'المراجع', options: [...(facets.reviewers || []).map((o) => [o.id, o.name || o.id]), ['fallback', REVIEWER_STATE_AR.fallback], ['none', REVIEWER_STATE_AR.none]] },
    ...(list.ready_enabled ? [{ key: 'ready', label: 'الجاهزيات', aria: 'الجاهزية', options: Object.entries(READY_AR) }] : []),
    { key: 'waited', label: 'مدد الانتظار', aria: 'الانتظار', options: Object.entries(WAITED_AR) },
    { key: 'decided', label: 'القرارات', aria: 'القرار', options: Object.entries(DECIDED_AR) },
  ] : [
    { key: 'org', label: 'الجهات', get: (x) => x.organization || '', options: [...new Set(all.map((x) => x.organization).filter(Boolean))].sort().map((o) => [o, o]) },
    { key: 'scope', label: 'الأنواع', get: (x) => x.scope, options: Object.entries(SCOPE) },
  ]), [list, f.view]);
  // طابور «بانتظار المراجعة» بلا فرز مختار: الأقدم انتظارًا أولًا (المرحلة 0)، والخادم يطبق القاعدة نفسها (defaultSort)
  const sort = capSort(f);
  const rows = useMemo(() => (server ? all : sortRows(applyFilters(all, { fields, presets: CAP_PRESETS, text: (x) => [x.initiative, x.full_name, x.organization].join(' ') }, f), CAP_SORTS, sort)), [list, f, fields, sort]);
  // النوع والمعيار وسُلّمت تُطوى إن خلت في كل الصفوف المعروضة (foldEmptyColumns)، والتصدير كامل من CAP_COLS
  const cols = useMemo(() => foldEmptyColumns(CAP_TABLE, rows), [rows]);
  // الحاسوب: المحاور الثلاثة في عمود «التقدم»، والهاتف ببطاقاته وقائمة ترتيبه على الأعمدة كما هي
  const tcols = useMemo(() => mergeProgressCols(cols, progressCol), [cols]);
  const total = server ? list.total : all.length;
  const pages = server ? Math.max(1, Math.ceil(list.total / (list.per || CAP_PER))) : 1;
  // رابط بصفحة بعد الأخيرة (تغيرت النتائج): يُنقل إلى آخر صفحة بدل «لا نتائج»
  const pastEnd = server && !rows.length && list.total > 0 && (list.page || 1) > pages;
  useEffect(() => { if (pastEnd) setRaw({ page: String(pages) }); }, [pastEnd, pages]);
  const ctxQuery = ctxKey == null ? '' : new URLSearchParams({ ctx: ctxKey }).toString();
  const [said, setSaid] = useState('');
  // التحديد للإجراءات الجماعية (المرحلة 5): صفوف بعينها، أو «كل نتائج الفلتر» فتُرسل الفلاتر لا المعرّفات. تغيّر الفلاتر يمسحه
  // «كل نتائج الفلتر» يُرسل الفلاتر لا المعرّفات، فلا يُستثنى منه صف بعينه: مربعات الصفوف مقفلة فيه، والخروج بـ«إلغاء التحديد»
  // في شريط الإجراءات، فلا يتقلص التحديد بصمت إلى الصفحة الظاهرة
  const [sel, setSel] = useState({ all: false, ids: [] });
  useEffect(() => { setSel({ all: false, ids: [] }); }, [JSON.stringify({ ...JSON.parse(body), page: undefined })]);
  const picking = server && canWrite;
  const toggle = (pid) => setSel((s) => ({ all: false, ids: s.ids.includes(pid) ? s.ids.filter((x) => x !== pid) : [...s.ids, pid] }));
  const pageIds = rows.map((x) => x.participant_id);
  const pickPage = () => setSel((s) => (pageAll ? { all: false, ids: s.all ? [] : s.ids.filter((x) => !pageIds.includes(x)) } : { all: false, ids: [...new Set([...s.ids, ...pageIds])] }));
  const pageAll = pageIds.length > 0 && pageIds.every((x) => sel.all || sel.ids.includes(x));
  // التحديد يصل التصدير (تصور ZIP 2026-12-06، المرحلة 1): صفوف المحدد من كل الصفحات التي مرّ بها المدير (ذاكرة الصفوف المحمَّلة)،
  // و«تحديد كل نتائج الفلتر» يجلب النتائج كلها من الخادم بالفلاتر نفسها (fetchAll) لا الصفحة الظاهرة
  const seenRows = useRef(new Map());
  for (const r of rows) seenRows.current.set(r.participant_id, r);
  const selectedRows = sel.all ? [] : sel.ids.map((x) => seenRows.current.get(x)).filter(Boolean);
  const bulkFilters = (() => { const { page, per, ...rest } = JSON.parse(body); return rest; })(); // eslint-disable-line no-unused-vars
  const goCap = useCallback((x) => { capNavFocus = true; onOpen(x, ctxQuery); }, [ctxQuery, onOpen]);
  // السابق والتالي: المبادرة الظاهرة تبقى حتى تصل التالية (شريط تقدم رفيع لا دوّار صفحة كاملة)، والمحفوظة تظهر فورًا
  const [shownId, setShownId] = useState(capId || null);
  const [docSetup, setDocSetup] = useState(false);
  const seedRef = useRef(null);
  const waiting = !!(capId && shownId && shownId !== capId && !capDetailCache.peek(String(capId)));
  const viewId = waiting ? shownId : capId;
  useEffect(() => {
    if (!capId) { setShownId(null); seedRef.current = null; return undefined; }
    if (!waiting) { setShownId(capId); return undefined; }
    let on = true;
    // الرد الفاشل لا يُحفظ، فيُسلَّم للصفحة كما هو بدل طلب ثانٍ
    fetchCap(capId).then((r) => { seedRef.current = { id: capId, r }; }, () => null).finally(() => { if (on) setShownId(capId); });
    return () => { on = false; };
  }, [capId, waiting]);
  // العودة إلى القائمة: القائمة باقية (مخفية) فلا وميض، ويُستعاد موضع التمرير والصف المفتوح
  const listPos = useRef(null);
  useLayoutEffect(() => {
    if (capId || !listPos.current) return;
    const { y, row } = listPos.current;
    listPos.current = null;
    window.scrollTo?.(0, y);
    document.querySelector(`[data-row="${typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(row) : row}"]`)?.focus({ preventScroll: true });
  }, [capId]);
  // لوح القائمة يُغلق بـEsc قبل القارئ ويعود التركيز إلى زره، والصف المفتوح ظاهر فيه
  useEffect(() => {
    if (!drawer) return undefined;
    const k = (e) => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); setDrawer(false); document.querySelector('[data-testid="ws-list-toggle"]')?.focus(); } };
    document.addEventListener('keydown', k, true);
    return () => document.removeEventListener('keydown', k, true);
  }, [drawer]);
  useEffect(() => { if (!ws) setDrawer(false); }, [ws]);
  useEffect(() => {
    if (!ws || !capId) return;
    const el = document.querySelector(`[data-ws-row="${typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(String(capId)) : capId}"]`);
    if (drawer) el?.scrollIntoView?.({ block: 'nearest' });
  }, [ws, capId, list, drawer]);
  const detailEl = capId ? <><p className="sr-only" aria-live="polite" role="status">{said}</p>
    {waiting && <div className="cps-navbar" role="progressbar" aria-label="جارٍ تحميل المبادرة" data-testid="cap-nav-progress" />}
    {/* أثناء الانتظار: المبادرة السابقة ظاهرة لكنها خاملة (inert)، ومفاتيح الطابور معطلة (data-qbusy)، فلا يقع قرار على غير ما في الرابط */}
    <div aria-busy={waiting ? 'true' : undefined} inert={waiting ? '' : undefined} data-qbusy={waiting ? '' : undefined} style={{ display: 'contents' }}>
      <Detail key={viewId} id={viewId} seed={seedRef.current?.id === viewId ? seedRef.current.r : null} canWrite={canWrite} onBack={() => onOpen(null)} onPerson={onPerson} ctxKey={ctxKey} onGo={goCap} onAnnounce={setSaid} wide={ws} row={(list?.success && rows.find((x) => String(x.participant_id) === String(viewId))) || null}
        listBtn={ws && <button type="button" data-testid="ws-list-toggle" aria-expanded={drawer} aria-controls="cps-ws-list" onClick={() => setDrawer((v) => !v)}>قائمة المبادرات</button>} />
    </div></> : null;
  // قائمة المبادرات لوحًا فوق الصفحة: صفوف الصفحة نفسها بفلاترها، والفتح بسياقها فيبقى التنقل والطابور كما هما
  const pick = (pid) => { setDrawer(false); onOpen(pid, ctxParam(f)); };
  const wsRows = list?.success ? rows : [];
  const closeDrawer = () => { setDrawer(false); document.querySelector('[data-testid="ws-list-toggle"]')?.focus(); };
  // الغلاف نفسه في كل عرض: تغيير عرض النافذة لا يعيد تركيب الصفحة، فلا يضيع ما يُكتب ولا الفصل المفتوح
  const wsEl = detailEl && (
    <div className="cpd-ws" data-testid={ws ? 'cap-ws' : undefined}>
      {detailEl}
      {ws && drawer && <div className="cpd-scrim" onClick={closeDrawer} aria-hidden="true" />}
      {ws && <nav className="cpd-list" id="cps-ws-list" aria-label={CAP_WS_AR.list} data-testid="ws-list" hidden={!drawer}>
        <div className="stg-h"><h2>{CAP_WS_AR.list}</h2><button type="button" className="stg-act quiet" onClick={closeDrawer} aria-label={CAP_WS_AR.closeList}>إغلاق</button></div>
        {!list ? <Spinner /> : !list.success ? <div className="la-err">{list.message}</div> : (<>
          <ol aria-busy={busy || undefined}>{wsRows.map((x) => {
            const on = String(x.participant_id) === String(capId);
            return (
              <li key={x.participant_id}>
                <a href={`#/leaders/capstones/${encodeURIComponent(x.participant_id)}`} className={on ? 'on' : undefined} data-ws-row={x.participant_id} aria-current={on ? 'page' : undefined}
                  onClick={(e) => { e.preventDefault(); pick(x.participant_id); }}>
                  <b>{x.initiative || <Untitled name={x.full_name} />}</b>
                  <small>{[x.full_name, x.organization, STATUS[x.status]].filter(Boolean).join('، ')}</small>
                </a>
              </li>
            );
          })}</ol>
          <p className="stg-note">{CAP_WS_AR.shown(wsRows.length)}. {CAP_WS_AR.keys}</p>
        </>)}
      </nav>}
    </div>
  );
  if (capId && !list?.success) return <>{wsEl}{null}</>;
  // مفتاح ترتيب العمود: مفاتيح الخادم في القائمة على الخادم، ومفتاح العمود في القائمة القديمة. للرؤوس وقائمة الهاتف معًا
  const sortKey = (c) => (server ? (c.ssort || (c.key === 'ready' && list.ready_enabled ? 'ready' : null)) : (c.sort && c.key) || null);
  // فتح صف: سياق القائمة (الفلاتر) في الرابط. القائمة القديمة في المتصفح (رد بلا عدادات) تحفظ صفوفها الظاهرة طابورًا بسياقها
  const openRow = (pid, over = null) => {
    const qs = ctxParam(over || f);
    if (!server) saveQueue(rows.map((x) => x.participant_id), queueLabel(CAP_PRESETS, f.view), { scope: CAP_Q, ctx: new URLSearchParams(qs).get('ctx') });
    listPos.current = { y: window.scrollY || 0, row: pid };
    onOpen(pid, qs);
  };
  const progressEl = !capId && <ExportProgress />;
  const exportsEl = <><ExportButton scope="capstones" meta={{ kind: 'CAP', title: 'وثائق المبادرات', sheet: 'المبادرات', file: 'Capstones' }} columns={CAP_COLS} contact={canWrite} all={server ? rows : all} filtered={rows} noun="وثيقة" allLabel={server ? 'هذه الصفحة' : undefined}
          label={server ? 'تنزيل هذه الصفحة' : 'تنزيل Excel'} fetchAll={server ? fetchAll : null} fetchAllN={server ? total : 0} selected={selectedRows} selectedAll={server && sel.all} />
          {server && <DocsBundleButton filters={bulkFilters} selectedIds={sel.all ? [] : sel.ids} selectedAll={sel.all} total={total} canWrite={canWrite} />}</>;
  const bulkEl = <BulkBar actions={['remind', 'approve']} sel={sel} total={total} filters={bulkFilters} reviewers={facets.reviewers || []} canWrite={canWrite} onClear={() => setSel({ all: false, ids: [] })} onDone={() => { setSel({ all: false, ids: [] }); reload(); }} />;
  const tableEl = phoneUi ? (<>
        <label className="cps-cards-sort">ترتيب
          <select value={f.sort || ''} onChange={(e) => setF({ sort: e.target.value })} data-testid="cap-cards-sort">
            {phoneSortOptions(cols, sortKey).map(([v, l]) => <option key={v || 'default'} value={v}>{l}</option>)}
          </select>
        </label>
        <CapCards rows={rows} cols={cols} busy={busy} onRow={openRow} />
      </>) : (
        <TableWrap><table className="la-table cps-table" aria-busy={busy || undefined}>
          <thead><tr>{picking && <th className="cps-pick"><label className="cap-pick"><input type="checkbox" aria-label="تحديد صفوف هذه الصفحة" checked={sel.all || pageAll} disabled={sel.all} title={sel.all ? ALL_SEL_LOCK_AR : undefined} onChange={pickPage} /></label></th>}{tcols.map((c) => {
            const k = mergedSortKey(c, sortKey);
            return k ? <SortTh key={c.key} k={k} state={f} set={setF}>{c.label}</SortTh> : <th key={c.key}>{c.label}</th>;
          })}</tr></thead>
          <tbody>{rows.map((x, i) => (<React.Fragment key={x.participant_id}>
            {server && list.groups && x.group_key !== undefined && (i === 0 || rows[i - 1].group_key !== x.group_key) && (() => {
              const g = list.groups.find((y) => y.key === x.group_key);
              return <tr className="cps-group-row" data-group={x.group_key}><th scope="rowgroup" colSpan={tcols.length + (picking ? 1 : 0)}>{g?.label || '—'} <small className="la-muted">({countAr(g?.count ?? 0, 'مبادرة واحدة', 'مبادرتان', 'مبادرات', 'مبادرة')})</small></th></tr>;
            })()}
            <tr className="la-click" data-row={x.participant_id} tabIndex={0} onClick={() => openRow(x.participant_id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openRow(x.participant_id); } }}>
              {picking && <td className="cps-pick" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}><label className="cap-pick"><input type="checkbox" aria-label={`تحديد ${x.full_name || x.initiative || ''}`.trim()} data-testid="bulk-pick" checked={sel.all || sel.ids.includes(x.participant_id)} disabled={sel.all} title={sel.all ? ALL_SEL_LOCK_AR : undefined} onChange={() => toggle(x.participant_id)} /></label></td>}
              {tcols.map((c) => <td key={c.key} data-col={c.key}>{c.cell(x)}</td>)}
            </tr>
          </React.Fragment>))}</tbody>
        </table></TableWrap>
      );
  // التصميم المعتمد (2026-12-24): المشهد والتبويبات والأسطر حين يأتي ملخص الخادم. رد قديم بلا ملخص: الصفحة كما كانت
  if (staged || !list || !list.success) {
    const view = f.view || 'all';
    const setCap = (patch) => setF({ ...patch, ...('view' in patch ? { view: patch.view || 'all', card: '' } : {}), ...(patch.card ? { view: 'card' } : {}) });
    const counts9 = staged ? list.counts : null;
    const panelFields = staged ? [
      { key: 'view', label: 'المرحلة أو التنبيه', aria: 'المرحلة أو التنبيه', all: 'كل المراحل والتنبيهات', options: viewOptions(counts9) },
      { key: 'card', label: 'حالات البطاقة', aria: 'حالة البطاقة', options: CARD_STATE_KEYS.map((x) => [x, `${cardFilterAr(x)} (${counts9.cards?.[x] ?? 0})`]) },
      ...fields.filter((x) => !['view', 'card'].includes(x.key)).map((x) => ({ ...x, near: { org: 'الجهة', cohort: 'الدفعة', scope: 'النوع', reviewer: 'المراجع' }[x.key] })),
      { key: 'group', label: 'تجميع', aria: 'تجميع', all: 'بلا تجميع', options: GROUP_KEYS.map((x) => [x, `مجمّعة حسب ${GROUP_AR[x]}`]) },
    ] : [];
    const tabView = TURN_KEYS.includes(view) || view === 'all';
    return (<>{wsEl}{docSetup && <DocSetup canWrite={canWrite} onClose={() => setDocSetup(false)} />}
      <CapWriteCtx.Provider value={!!canWrite}><div hidden={!!capId} data-testid="cap-page">
        <CapStage list={list} view={view} readOnly={!canWrite} links={staged && <><button type="button" onClick={() => setDocSetup(true)}>إعداد الوثيقة</button>{exportsEl}</>} tabs={staged ? capTabs(list.summary.turns, counts9.turns, counts.all, view) : undefined}
          onTab={(k) => setF({ view: k, card: '' })} onLate={() => setF({ view: 'over_sla', card: '' })} onOldest={(id) => openRow(id, { view: 'mine' })} />
        <StagePage className={`cap-pg${asTable ? ' is-wide' : ''}`}>
          {progressEl}
          {!list ? null : !list.success ? <LoadError message={list.message} onRetry={() => load({ force: true })} /> : (<>
            {canWrite && <ApprovePending onDone={reload} />}
            {list.truncated && <CapTruncated cap={list.cap} total={list.total} />}
            <FilterBar calm scope="capstones" state={f} set={setCap} clear={() => { clearF(); setF({ view: tabView ? view : 'mine' }); }} replace={(s) => replaceF({ ...s, view: s.view || 'all' })} fields={panelFields} inline={['org', 'cohort', 'scope', 'reviewer', 'sort']}
              quiet={tabView ? ['view'] : []} sorts={CAP_SORT_AR(list.ready_enabled, view)} shown={list.total} total={list.total} noun={countNoun(list.total)} placeholder="ابحث بالمبادرة أو القائد أو الجهة"
              tools={!phoneUi && <button type="button" className="flt-link" aria-pressed={asTable} data-testid="cap-as-table" onClick={() => setAsTable(!asTable)}>{asTable ? 'اعرضها أسطرًا' : 'اعرضها جدولًا'}</button>} />
            {f.cohort && <PanelBar cohortId={f.cohort} sel={sel} canWrite={canWrite} onDone={reload} />}
            {picking && !asTable && rows.length > 0 && (
              <label className="cap-all"><input type="checkbox" aria-label="تحديد صفوف هذه الصفحة" checked={sel.all || pageAll} disabled={sel.all} title={sel.all ? ALL_SEL_LOCK_AR : undefined} onChange={pickPage} /><span>{sel.all ? `حُددت كل النتائج (${total})` : 'حدد الكل'}</span></label>
            )}
            {picking && total > rows.length && !sel.all && (sel.ids.length > 0 || asTable) && <button type="button" className="stg-act" data-testid="bulk-select-all" onClick={() => setSel({ all: true, ids: [] })}>حدد كل النتائج ({total})</button>}
            {!rows.length ? <Empty compact {...(view === 'mine' && !isFiltered({ ...f, view: '', sort: '', group: '' }) ? { title: 'لا مبادرة تنتظر قرارك الآن', hint: 'ما يتأخر عند المراجعين يصلك هنا وحده.' } : capEmpty(f, list.summary ? Object.values(list.summary.stages).reduce((a, n) => a + n, 0) : counts.all))} />
              : asTable ? tableEl : <CapRows rows={rows} groups={list.groups} busy={busy} onRow={openRow} picking={picking} picked={(id) => sel.all || sel.ids.includes(id)} locked={sel.all} lockedAr={ALL_SEL_LOCK_AR} onPick={toggle}
                titleOf={(x) => x.initiative || <Untitled name={x.full_name} />} doc={(x) => <RowDoc id={x.participant_id} name={x.initiative || x.full_name || ''} status={x.status} stage={x.initiative_stage} />} />}
            <Pager page={list.page || 1} pages={pages} busy={busy} onPage={(n) => setF({ page: String(n) })} />
            {picking && <div className={sel.all || sel.ids.length ? 'cap-bulk is-on' : 'cap-bulk'}>{bulkEl}</div>}
            <div className="cap-foot"><VocabHelp /><Rejected /></div>
          </>)}
        </StagePage>
      </div></CapWriteCtx.Provider></>);
  }
  return (<>{wsEl}
    {!capId && <Stage low plain title="المبادرات" say="وثائق المبادرات" />}
    <CapWriteCtx.Provider value={!!canWrite}><div hidden={!!capId} className="stg-pg cap-pg is-wide"><section className="la-card" hidden={!!capId}>
      <h3>وثائق المبادرات</h3>
      <p className="la-muted">{TERMS.card} لاختيار المبادرة ويعتمدها {TERMS.advisor}، و{TERMS.capstone} لبنائها: فصول يقرؤها {TERMS.advisor} ويكتب ملاحظاته عليها. هنا قرار الوثيقة كاملة: إعادة للتحسين مرة، أو قبول بالمعيار فتُعتمد.</p>
      {canWrite && list?.success && <ApprovePending onDone={reload} />}
      {list?.success && list.truncated && <CapTruncated cap={list.cap} total={list.total} />}
      {list?.success && <VocabHelp />}
      {/* القائمة باقية مركّبة خلف مساحة العمل: مؤشرها لا يُعرض والمبادرة مفتوحة، فمؤشر الصفحة واحد (مؤشر المبادرة) */}
      {progressEl}
      {list?.success && <FilterBar scope="capstones" state={f} set={setF} clear={clearF} replace={replaceF} fields={fields} presets={server ? [] : presets} counts={counts} collapseZero
        shown={server ? list.total : rows.length} total={server ? counts.all : all.length} noun="وثيقة" placeholder="ابحث بالمبادرة أو القائد أو الجهة"
        actions={exportsEl} />}
      {/* المرحلة من «مراحل المبادرات» وحدها، وأي تغيير فيها أو في التنبيه يرفع حالة البطاقة (تُختار من تفصيل «البطاقة» صراحة) */}
      {server && <StageBoard stages={list.counts.stages} cards={list.counts.cards} current={viewQuery(f.view).stage} card={f.card || ''}
        onPick={(k) => setF({ view: k, card: '' })} onPickCard={(c) => setF({ view: 'card', card: c })} />}
      {server && <CapFlags flags={CAP_FLAGS} counts={list.counts.flags} current={viewQuery(f.view).flag} onPick={(k) => setF({ view: k || 'all', card: '' })} />}
      {server && (
        <label className="la-row cps-group-pick">تجميع حسب{' '}
          <select value={GROUP_KEYS.includes(f.group) ? f.group : ''} onChange={(e) => setF({ group: e.target.value })} data-testid="cap-group">
            <option value="">بلا تجميع</option>
            {GROUP_KEYS.map((k) => <option key={k} value={k}>{GROUP_AR[k]}</option>)}
          </select>
        </label>
      )}
      {picking && rows.length > 0 && (
        <div className="la-row cps-select-all">
          {!sel.all && total > rows.length && <button type="button" className="btn-sm ghost" data-testid="bulk-select-all" onClick={() => setSel({ all: true, ids: [] })}>تحديد كل نتائج الفلتر ({total})</button>}
          {sel.all && <span className="la-muted">حُددت كل نتائج الفلتر ({total})</span>}
        </div>
      )}
      {/* «أسند مراجعًا» مخفي حتى يحدد المالك معناه: adminAssign يفتح طلب مستشار ولا يغيّر مراجع المبادرة (advisorOf)، والخادم يقبله */}
      {/* لجنة التحكيم: يظهر وحده حين تُصفّى القائمة بدفعة لجنتها مفعّلة */}
      {server && f.cohort && <PanelBar cohortId={f.cohort} sel={sel} canWrite={canWrite} onDone={reload} />}
      {picking && bulkEl}
      {!list ? <Spinner /> : !list.success ? <div className="la-err">{list.message}</div> : !rows.length ? <Empty compact {...capEmpty(f, server ? counts.all : all.length)} /> : tableEl}
      {server && <Pager page={list.page || 1} pages={pages} busy={busy} onPage={(n) => setF({ page: String(n) })} />}
      <Rejected />
    </section></div></CapWriteCtx.Provider></>
  );
}

// «اعتماد المقبولة المعلقة» (قرار المالك 2026-12-02): العدد من الخادم أولًا، ثم تأكيد صريح، ثم سطر تدقيق لكل وثيقة.
// تُستثنى الوثيقة دون العتبة ونافذة إعادة التقديم مفتوحة لها، وما في نافذة التظلم، فتُعتمد وحدها بعد انقضائها
export function ApprovePending({ onDone }) {
  const { toast, confirm } = useUI();
  const [n, setN] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { L('admin.capstone-approve-pending', { dry: true }).then((r) => setN(r?.success ? r : null)); }, []);
  if (!n || (!n.count && !n.appeal_window)) return null;
  // قرار المالك 2026-12-03: ما في نافذة التظلم مستثنى افتراضيًا، وللإدارة اعتماده بتأكيد صريح يذكر عدده
  // المعلقة للرأي الثاني (المرحلة الرابعة) بقرار الإدارة في صفحة كل وثيقة، لا بهذا الزر
  const others = (n.held || 0) - (n.appeal_window || 0) - (n.second || 0);
  const run = async (withWindow) => {
    const total = n.count + (withWindow ? n.appeal_window : 0);
    const lines = [
      ...(withWindow ? [`منها ${n.appeal_window} ما زالت نافذة التظلم مفتوحة لها، فتُعتمد قبل انقضائها`] : n.appeal_window ? [`تُستثنى ${n.appeal_window} ما زالت نافذة التظلم مفتوحة لها`] : []),
      ...(others > 0 ? [`تُستثنى ${others} دون العتبة في مهلة إعادة التقديم أو بتظلم مفتوح`] : []),
    ];
    if (!(await confirm(`تُعتمد ${total} من الوثائق المقبولة المعلقة بقرار المراجع، وتُمنح نقاط الاعتماد ويُبلَّغ أصحابها. متابعة؟`, { lines, ok: `اعتمد ${total}` }))) return;
    setBusy(true);
    const r = await L('admin.capstone-approve-pending', { dry: false, ...(withWindow ? { include_appeal_window: true } : {}) });
    setBusy(false);
    if (!r.success) return toast(r.message, 'error');
    toast(`اعتُمدت ${r.approved}`);
    setN(null); onDone?.();
  };
  return (
    <div className="la-row" data-testid="approve-pending">
      <span>مقبولة معلقة بانتظار الاعتماد: <b>{n.count}</b>{n.appeal_window ? <small className="la-muted"> · {n.appeal_window} في نافذة التظلم</small> : null}{others > 0 ? <small className="la-muted"> · {others} في مهلة إعادة التقديم أو التظلم</small> : null}{n.second ? <small className="la-muted"> · {n.second} بانتظار قرار الرأي الثاني</small> : null}</span>
      {n.count ? <button type="button" className="btn-sm primary" disabled={busy} onClick={() => run(false)}>{busy ? 'لحظة…' : 'اعتماد المقبولة المعلقة'}</button> : null}
      {n.appeal_window ? <button type="button" className="btn-sm" disabled={busy} data-testid="approve-pending-window" onClick={() => run(true)}>اعتماد مع ما في نافذة التظلم</button> : null}
    </div>
  );
}

// «قيم رُفضت للمراجعة»: ما ترفضه قواعد جودة الوثيقة (doc-quality.js) في الإجابات الحالية، لضبط القواعد ببيانات حقيقية.
// يُحسب عند الطلب على الخادم (admin.capstone-quality)، بلا أسماء ولا نصوص: القاعدة والفصل والحقل والعدد وعينة مقنّعة
function Rejected() {
  const [r, setR] = useState(null);
  const [busy, setBusy] = useState(false);
  const load = async () => { setBusy(true); setR(await L('admin.capstone-quality', {})); setBusy(false); };
  return (
    <details className="cps-rejected" onToggle={(e) => { if (e.currentTarget.open && !r && !busy) load(); }}>
      <summary><b>قيم رُفضت للمراجعة</b> <small className="la-muted">ما ترفضه قواعد الجودة في إجابات الفصول الآن، لضبطها ببيانات حقيقية</small></summary>
      {busy ? <Spinner /> : !r ? null : !r.success ? <div className="la-err">{r.message}</div> : !r.rows.length ? <p className="la-muted">لا قيم مرفوضة في {r.submissions} تسليمًا.</p> : (
        <>
          <p className="la-muted">{r.rules.map((x) => `${x.rule_ar}: ${x.count}`).join(' · ')} · من {r.submissions} تسليمًا{r.truncated ? ` · عيّنة من أحدث ${r.cap} من ${r.total}` : ''}</p>
          <TableWrap><table className="la-table">
            <thead><tr><th>القاعدة</th><th>الفصل</th><th>الحقل</th><th>العدد</th><th>عينة مقنّعة</th></tr></thead>
            <tbody>{r.rows.map((x) => (
              <tr key={`${x.rule}|${x.chapter_key}|${x.field_key}`}><td>{x.rule_ar}</td><td dir="ltr">{x.chapter_key}</td><td dir="ltr">{x.field_key}</td><td>{x.count}</td><td>{x.sample}</td></tr>
            ))}</tbody>
          </table></TableWrap>
          <button className="btn-sm ghost" onClick={load}>أعد الحساب</button>
        </>
      )}
    </details>
  );
}
