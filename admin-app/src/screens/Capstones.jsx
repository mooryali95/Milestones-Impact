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
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DIM, L, date, dateOnly } from '../leaders.js';
import { CHAPTER_STANDING_AR, docScaleAr, PRIORITY_WEIGHT, SPONSOR_STATE_AR, STATUS_TITLES_ADMIN } from '../../../supabase/functions/leaders-api/capstone.js';
import { CAPSTONE_STATUS_TONE, CHAPTER_STANDING_TONE, DECIDER_AR, decidedByAr, DOC_QR_AR, DOC_QR_EXPORT_AR, LEVEL_AR, NO_REVIEWER_VIEW, NO_TITLE, REVIEWER_STATE_AR, RUBRIC_LEVEL_AR, SPONSOR_STATE_TONE, SUBMISSION_STATUS, SUBMISSION_STATUS_ADMIN } from '../../../supabase/functions/leaders-api/labels.js';
import { ADMIN_QR_CHOICES, REASON_MAX } from '../../../supabase/functions/leaders-api/doc-options.js';
import { CAP_PRESETS, CAP_VIEWS, DECIDED_AR, EXPIRED_PRESET, GROUP_AR, GROUP_KEYS, NO_REVIEWER_PRESET, OVER_SLA_AR, READY_AR, viewCounts, viewQuery, WAITED_AR, waitingAr } from '../../../supabase/functions/leaders-api/capstone-views.js';
import StageBoard from './StageBoard.jsx';
import { INITIATIVE_STAGE_LABEL } from '../../../supabase/functions/leaders-api/capstone-stage.js';
// حالة الفصل في صفحة الوثيقة: الفصول يقرؤها المستشار في كتاب القائد لا المالك، فالتقديم والقراءة بلسانه،
// و«أُعيد» بفعل الوثيقة نفسه (STATUS_TITLES_ADMIN.returned) فلا يختلف الفعلان في الصفحة الواحدة
export const SECTION_STATUS_AR = { ...SUBMISSION_STATUS_ADMIN, submitted: SUBMISSION_STATUS.submitted, reviewed: SUBMISSION_STATUS.reviewed, returned: STATUS_TITLES_ADMIN.returned };
import { DocLevelMeter, Empty, foldEmptyColumns, Missing, Pager, Spinner, StatusChip, useUI } from '../ui.jsx';
import { usePhoneUi } from '../mobile-ui.js';
import ExportButton from '../ExportButton.jsx';
import { demoDaysAr } from '../DemoLinks.jsx';
import { daysAr } from '../../../supabase/functions/leaders-api/journey.js';
import { downloadDoneAr, downloadErrorAr, isIOS } from '../../../src/lib/brand/download-errors.js';
import UnifiedExport from '../UnifiedExport.jsx';
import DecisionPanel from './DecisionPanel.jsx';
import QueueNav, { useQueueKeys } from '../QueueNav.jsx';
import InitiativeStepper from '../InitiativeStepper.jsx';
import BulkBar from '../BulkBar.jsx';
import { BULK_ACTION_AR, REVIEWER_DEFAULT_AR } from '../../../supabase/functions/leaders-api/capstone-bulk.js';
import { countAr, METRIC_TIP_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { approvalLineAr, returnsLeftAr } from '../../../supabase/functions/leaders-api/capstone-path.js';
import { ctxParam, nextAfter, queueLabel, readCtx, readQueue, saveQueue, staleQueue } from '../review-queue.js';
import { readQuery } from '../route.js';
import { decodeState } from '../filters.js';
import FilterBar, { SortTh, useFilters } from '../FilterBar.jsx';
import { applyFilters, isFiltered, presetCounts, sortRows } from '../filters.js';
import { HEALTH_CHIP, TrackingPanel } from './Outcomes.jsx';
import { CHECK_CHAPTERS } from '../../../supabase/functions/leaders-api/stuck.js';
import { changedSinceRead, chapterState, checksOn, closingLine, closingTitle, hasOpenNote, STATE_AR, unitsFor } from '../../../supabase/content/initiative-guide/v1/spine.js';
import { isClosingSection } from '../../../supabase/functions/leaders-api/capstone.js';
import { CHANGE_STATE_AR, valueText } from '../../../supabase/functions/leaders-api/capstone-versions.js';
import { AI_AR, AI_CONFIDENCE_AR, AI_REASON_MAX, aiFor, pinFirst, reasonsMissing } from '../../../supabase/functions/leaders-api/capstone-ai.js';
import { ANNEX_AR, ANNEX_KIND_AR } from '../../../supabase/functions/leaders-api/capstone-annexes.js';
import { BASELINE_REASON_MIN, JOURNEY_AR, LIVE, ORIGIN_AR, TREND_AR } from '../../../supabase/functions/leaders-api/capstone-journey.js';
import { RUBRIC_LEVEL_NAMES_AR, RUBRIC_MAX } from '../../../supabase/functions/leaders-api/capstone.js';
import { addDays, CHANGE_REQUEST_AR, DUE_DEFAULT_DAYS, DUE_MAX_DAYS } from '../../../supabase/functions/leaders-api/capstone-change-request.js';
import { SECOND_AR, SECOND_NOTE_MIN } from '../../../supabase/functions/leaders-api/capstone-second.js';
import TableWrap from '../TableWrap.jsx';

// خط الوثيقة عند الخبير («الوثيقة الحية»، 2026-11-25): الوحدات نفسها التي يراها المشارك، و«جديد» على ما تغيّر بعد قراءته،
// وملاحظة لكل فصل في مكانه. الملاحظة لا تقفل الفصل ولا تعيده (admin.ts reviewSubmissionBy)، ويراها المشارك سطرًا في أعلى فصله
export function ExpertSpine({ sections, checks, canWrite, onSaved }) {
  const { toast } = useUI();
  const [edit, setEdit] = useState(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const fresh = sections.filter(changedSinceRead).length;
  const save = async (x) => {
    setBusy(true);
    const r = await L('admin.review-submission', { id: x.sub_id, status: 'reviewed', feedback: text });
    setBusy(false);
    if (!r.success) return toast(r.message);
    toast(text.trim() ? 'حُفظت ملاحظتك على الفصل' : 'عُلّم الفصل مقروءًا');
    setEdit(null); onSaved();
  };
  return (
    <div className="xsp" data-expert-spine>
      <p className="la-muted">{fresh ? `${fresh} من الفصول تغيّرت منذ قراءتك الأخيرة.` : 'لا جديد منذ قراءتك الأخيرة.'} ملاحظتك على الفصل لا تقفله، ويرى المشارك «قرأه خبيرك» حين تقرؤه.</p>
      {(() => {
        // الفصلان الختاميان مجموعة منفصلة في آخر الخط، بلا ترقيم، كما يراها المشارك
        const all = unitsFor(sections);
        const core = all.filter((u) => !u.items.every(isClosingSection));
        const closing = all.flatMap((u) => u.items).filter(isClosingSection);
        return closing.length ? [...core, { key: 'closing', title: closingTitle(closing), line: closingLine(closing, true), items: closing, closing: true }] : core;
      })().map((u) => (
        <div key={u.key} className="xsp-unit" data-unit={u.key} data-closing-group={u.closing || undefined}>
          {(u.items.length > 1 || u.closing) && <b className="xsp-unit-t">{u.title}</b>}
          {u.line && <small className="la-muted">{u.line}</small>}
          <ol className="cps-secs" style={{ listStyle: 'none', paddingInlineStart: 0 }}>{u.items.map((x) => {
            const st = chapterState(x);
            const warn = checksOn(checks, x.key, CHECK_CHAPTERS);
            return (
              <li key={x.id} className={st === 'done' ? 'ok' : ''} data-chapter={x.key} data-state={st} data-standing={x.standing || undefined}>
                <span>{x.n ? `${x.n}. ` : ''}{x.title}<ChapterLevel s={x} />{changedSinceRead(x) && <span className="la-chip warn"> جديد</span>}{warn.length > 0 && <span className="la-chip bad" title={warn.map((w) => w.title).join('، ')}> فحص</span>}</span>
                <small>{x.optional ? 'اختياري' : STATE_AR[st]}{!x.complete && !x.optional && !isClosingSection(x) ? ` · ${x.missing} حقول ناقصة` : ''}</small>
                {hasOpenNote(x) && edit !== x.id && <small className="xsp-note">ملاحظتك: {x.note}</small>}
                {canWrite && x.sub_id && x.status && x.status !== 'draft' && edit !== x.id && <button type="button" className="la-link" onClick={() => { setEdit(x.id); setText(x.note || ''); }}>{x.note ? 'عدّل الملاحظة' : 'ملاحظة أو قرأته'}</button>}
                {edit === x.id && (
                  <div className="xsp-edit">
                    <textarea className="la-input" rows={3} maxLength={4000} placeholder="ملاحظتك للمشارك على هذا الفصل (اختيارية)" value={text} onChange={(e) => setText(e.target.value)} />
                    <div className="la-row"><button type="button" className="btn-sm" disabled={busy} onClick={() => save(x)}>{text.trim() ? 'احفظ الملاحظة' : 'قرأته'}</button><button type="button" className="btn-sm ghost" onClick={() => setEdit(null)}>إلغاء</button></div>
                  </div>
                )}
              </li>
            );
          })}</ol>
        </div>
      ))}
    </div>
  );
}

const STATUS = STATUS_TITLES_ADMIN;
// الشارات بـStatusChip والنبرة من labels (المرحلة 17)، فلا نبرة في سطر الشاشة
const CapChip = ({ status }) => <StatusChip status={status} labels={STATUS} tones={CAPSTONE_STATUS_TONE} />;
const SponsorChip = ({ state }) => <StatusChip status={state} labels={SPONSOR} tones={SPONSOR_STATE_TONE} />;
const HealthChip = ({ t }) => (t ? <StatusChip status={t.health} labels={{ [t.health]: t.health_title }} tones={HEALTH_CHIP} /> : null);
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
  if (r.blocked) { win?.close(); return onBlocked ? onBlocked(r.missing) : toast(r.message); }
  // pdf: تذكرة admin.capstone المربوطة ببصمة الوثيقة، فيأخذ «تحميل PDF» في نافذتها المسار المتجهي
  if (!writeDocument(win, r.meta, r.body, pdf ? { pdf: async () => pdf } : {})) toast('اسمح بالنوافذ المنبثقة لعرض الوثيقة');
}

// تحميل الوثيقة النهائية PDF (المرحلة 21): زر أساسي ولوح صغير. «نسخة للإرسال» (الافتراض) بلا ملحق المراجع ولا صفحة القرار ولا ملحق
// ما ينقص، أو «نسخة كاملة»، ومفاتيح ثلاثة للتعديل اليدوي. الخيارات لكل تنزيل ولا تُحفظ. الوثيقة من الخادم لحظة الطلب مع تذكرة
// مربوطة ببصمتها، ويُسجَّل التنزيل admin.docExport. الملف عبر downloadBest فيطابق ما يُرى، وبلا نسبة الجاهزية
const EXPORT_SWITCHES = [['decision', 'صفحة القرار'], ['annex', 'ملحق المراجع'], ['appendix', 'ملحق ما ينقص'], ['qr', 'رمز التحقق']];
// qr: حالة الرمز من الخادم (qrStateFor): { qr, available, reason }. المفتاح يُفعَّل للمعتمدة ذات البصمة المجمّدة غير المحجوبة وحدها،
// وسبب تعطيله سطر ظاهر تحته قبل التحميل (DOC_QR_EXPORT_AR)، لا تلميح title
export function FinalDocExport({ participantId, approved = false, qr = null }) {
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
    try {
      const r = await L('admin.doc-export', { participant_id: participantId, preset, options, clean });
      if (!r.success) { win?.close(); setBusy(''); return toast(r.message); }
      const [{ finalDocument }, { downloadBest }, { stampByStage }] = await Promise.all([import('../../../src/lib/brand/institutional.js'), import('../../../src/lib/brand/pdf.js'), import('../../../src/lib/brand/stage-stamp.js')]);
      const out = stampByStage(finalDocument(r.doc, clean ? { ...options, qr: false } : options), r.stage, { clean });
      const how = await downloadBest(out.meta, out.body, { server: r.pdf, onProgress: setBusy, win });
      setOpen(false);
      toast(downloadDoneAr(how, !!r.pdf, ios));
    } catch (e) {
      console.error(e);
      win?.close();
      toast(downloadErrorAr(e));
    }
    setBusy('');
  };
  return (
    <span className="cps-export" ref={wrap}>
      <button type="button" ref={trigger} className="btn-sm primary" aria-expanded={open} onClick={() => setOpen((x) => !x)}>تحميل الوثيقة النهائية PDF</button>
      {open && (
        <div ref={panel} className="la-card cps-export-panel" role="group" onKeyDown={(e) => { if (e.key === 'Escape' && !busy) { e.stopPropagation(); close(); } }} aria-label="خيارات الوثيقة النهائية">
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
          <label className="row"><input type="checkbox" role="switch" checked={clean} onChange={(e) => setClean(e.target.checked)} data-testid="cps-clean" /> نسخة نظيفة بلا ختم ولا رمز تحقق</label>
          {options && reason && <p className="la-muted small" id={`cps-qr-why-${participantId}`}>{DOC_QR_EXPORT_AR[reason]}</p>}
          {options && <p className="la-muted small" aria-live="polite">{mod.exportSummary(options, { approved, available })}</p>}
          <div className="la-row">
            <button type="button" className="btn-sm primary" disabled={!options || !!busy} onClick={download}>{busy || 'تحميل'}</button>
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
      {crit && <small className="la-muted cps-crit-line">{(s.criteria || []).map((r) => r.anchor).join(' · ')}</small>}
    </span>
  );
}

// طلب التعديل (الوثيقة الحية، المرحلة الثانية): القرار الثالث بعد القبول والإعادة، بنطاق وفصول وملاحظة لكل فصل وموعد.
// خلاصتك للمشارك سببه، والخادم يتحقق من كل شيء (cleanChangeRequest)
const todayIso = () => new Date().toISOString().slice(0, 10);
const emptyRequest = () => ({ scope: 'chapters', chapters: [], chapter_notes: {}, due_date: addDays(todayIso(), DUE_DEFAULT_DAYS) });
export function ChangeRequestFields({ chapters, value: q, onChange }) {
  const set = (x) => onChange({ ...q, ...x });
  const toggle = (k) => set({ chapters: q.chapters.includes(k) ? q.chapters.filter((x) => x !== k) : [...q.chapters, k] });
  const shown = q.scope === 'whole' ? [] : chapters.filter((ch) => q.chapters.includes(ch.key));
  return (
    <fieldset className="cps-request" data-testid="change-request-fields">
      <legend>{CHANGE_REQUEST_AR.scope}</legend>
      <div className="la-row" role="radiogroup" aria-label={CHANGE_REQUEST_AR.scope}>
        {['chapters', 'whole'].map((k) => <label key={k}><input type="radio" name="cr-scope" checked={q.scope === k} onChange={() => set({ scope: k })} /> {CHANGE_REQUEST_AR[k]}</label>)}
      </div>
      {q.scope === 'chapters' && <div className="la-row">{chapters.map((ch) => (
        <label key={ch.key}><input type="checkbox" checked={q.chapters.includes(ch.key)} onChange={() => toggle(ch.key)} /> {ch.title}</label>
      ))}</div>}
      {shown.map((ch) => (
        <label key={ch.key} className="cps-note">{ch.title}: {CHANGE_REQUEST_AR.chapterNote}
          <textarea rows={2} maxLength={1500} value={q.chapter_notes[ch.key] || ''} onChange={(e) => set({ chapter_notes: { ...q.chapter_notes, [ch.key]: e.target.value } })} />
        </label>
      ))}
      <label className="cps-note">{CHANGE_REQUEST_AR.due}
        <input type="date" min={addDays(todayIso(), 1)} max={addDays(todayIso(), DUE_MAX_DAYS)} value={q.due_date} onChange={(e) => set({ due_date: e.target.value })} data-testid="change-request-due" />
      </label>
    </fieldset>
  );
}

// طلب التعديل المفتوح على الوثيقة المعادة: نطاقه وموعده ومصدره، وملاحظة كل فصل كما تصل المشارك
export function OpenChangeRequest({ r }) {
  if (!r) return null;
  return (
    <section className="la-card" aria-label={CHANGE_REQUEST_AR.staffOpen} data-testid="open-change-request">
      <h3>{CHANGE_REQUEST_AR.staffOpen} <small className="la-muted">· {r.source === 'admin' ? 'من الإدارة' : 'من الخبير'}{r.by ? ` · ${r.by}` : ''}{r.at ? ` · ${date(r.at)}` : ''}</small></h3>
      <div className="la-row">
        <span className="la-chip">{r.scope === 'whole' ? CHANGE_REQUEST_AR.whole : CHANGE_REQUEST_AR.chapters}</span>
        <span className={`la-chip${r.overdue ? ' warn' : ''}`}>{CHANGE_REQUEST_AR.due}: {dateOnly(r.due_date)}{r.overdue ? ` · ${CHANGE_REQUEST_AR.overdue}` : ''}</span>
      </div>
      {r.reason && <p style={{ whiteSpace: 'pre-wrap' }}>{r.reason}</p>}
      {!!r.chapters?.length && <ul>{r.chapters.map((ch) => <li key={ch.key}><b>{ch.title}</b>{ch.note ? `: ${ch.note}` : ''}</li>)}</ul>}
    </section>
  );
}

// الرأي الآلي المقترح لبعد واحد (الوثيقة الحية، المرحلة الثالثة): بعد اختيار المستوى ومطويًا، وسطر سبب لاختلاف بمستويين أو أكثر.
// لا يراه المشارك ولا يدخل الدرجة، والقرار للخبير والإدارة
function AiCriterion({ panel, k, level, first, reason, onReason }) {
  const x = aiFor(panel, k, level, first);
  if (!x) return null;
  return (
    <div className="stack" data-testid="ai-criterion">
      <details>
        <summary className="la-muted small">{AI_AR.title}{x.chip && <span className="la-chip warn">{x.chip}</span>}</summary>
        <p className="small">{AI_AR.level}: <b>{x.level_ar}</b> · {AI_AR.confidence}: {AI_CONFIDENCE_AR[x.confidence] || ''}</p>
        {x.evidence.length ? <><b className="small">{AI_AR.evidence}</b><ul className="small">{x.evidence.map((e, i) => <li key={i} className="la-muted">«{e}»</li>)}</ul></> : <p className="la-muted small">{AI_AR.noEvidence}</p>}
        {!!x.gaps.length && <><b className="small">{AI_AR.gaps}</b><ul className="small">{x.gaps.map((g, i) => <li key={i}>{g}</li>)}</ul></>}
        <p className="la-muted small">{AI_AR.note}</p>
      </details>
      {x.needsReason && <input maxLength={AI_REASON_MAX} placeholder={AI_AR.reason} aria-label={AI_AR.reason} value={reason || ''} onChange={(e) => onReason(e.target.value)} data-testid="ai-reason" />}
    </div>
  );
}

function Review({ d, canWrite, onSaved, onFailed, hasNext = false }) {
  const { toast, confirm } = useUI();
  const c = d.capstone;
  const [scores, setScores] = useState(() => c.scores || {});
  const [notes, setNotes] = useState(() => c.notes || {});
  const [note, setNote] = useState(c.review_note || '');
  // أسباب الاختلاف عن الرأي الآلي بمستويين أو أكثر، لكل بعد (المرحلة الثالثة)
  const [reasons, setReasons] = useState({});
  // اختيارك لكل بعد لحظة ظهر لك الرأي الآلي: يُثبَّت مرة ويُرسل مع القرار (ai_first)، فتُقاس المعايرة عليه لا على ما عدّلته بعد رؤيته
  const [first, setFirst] = useState({});
  useEffect(() => { setFirst((f) => pinFirst(d.ai, scores, f)); }, [d.ai, scores]);
  const noReason = reasonsMissing(d.ai, scores, reasons, first);
  const [waive, setWaive] = useState('');
  const [busy, setBusy] = useState('');
  // نوع الإعادة من الخادم (returnKind): جولة ما بعد إعادة الراعي لا تُحسب، وبعد الاستنفاد إعادة استثنائية بسبب مكتوب
  // تعذّر التحقق من جولة الراعي (return_kind_unknown): لا يُفترض الاستنفاد، والخادم يحسم النوع عند الإعادة
  const kind = d.return_kind || (d.return_kind_unknown ? 'unknown' : ((c.revisions || 0) < d.max_revisions ? 'counted' : 'exhausted'));
  const canReturn = kind !== 'exhausted';
  const [exWhy, setExWhy] = useState('');
  const exShort = exWhy.trim().length < 10;
  // طلب التعديل مفعّل في برنامج المشارك (change_requests): يُفتح نموذجه بالزر الثالث
  const canRequest = canReturn && d.change_request?.enabled === true;
  const [req, setReq] = useState(null);
  const reqReady = !!req && !!note.trim() && !!req.due_date && (req.scope === 'whole' || req.chapters.length > 0);
  // بلا بريد صحيح للراعي لا يُطلب تأييد: المبادرة قد تكون افتراضية والراعي توضيح لا شرط (قرار المالك 2026-11-14)،
  // فالقبول اعتماد مباشر يسجّل الخادم سببه الثابت، ولا يُطلب من المستشار سبب لكل وثيقة
  // تأييد الراعي مطفأ (قرار المالك 2026-12-02، الافتراض): القبول اعتماد بقرار المراجع وحده، بلا بريد راعٍ ولا سبب
  const endorse = d.sponsor_endorsement === true;
  const noSponsor = !endorse || !d.sponsor_email;
  // سبب الاعتماد دون تأييد راعٍ له بريد، بحد الخادم نفسه (عشرة أحرف، capstone.ts)؛ وكان وجود أي سبب يلغي التأكيد فيُعتمد نهائيًا بنقرة
  const why = noSponsor ? '' : waive.trim();
  const waiveShort = !!why && why.length < 10;
  // ملخص القرار في نافذة التأكيد: الدرجات المعطاة من أبعاد المعيار، وما يصل المشارك
  const summary = () => {
    const given = d.rubric.filter((r) => scores[r.key]);
    return { lines: [`الدرجات: ${given.length} من ${d.rubric.length} أبعاد${given.length ? ` (${given.map((r) => `${r.title} ${scores[r.key]}`).join('، ')})` : ''}`,
      note.trim() ? 'خلاصتك تصل المشارك من فريق البرنامج.' : { text: 'لم تكتب خلاصة للمشارك.', tone: 'warn' }] };
  };
  const send = async (decision, exceptional = false, andNext = false) => {
    if (busy) return;   // لا إرسال ثانٍ وطلب القرار جارٍ
    if (decision === 'request' && !(await confirm(kind === 'sponsor_round' ? CHANGE_REQUEST_AR.confirmSponsor : CHANGE_REQUEST_AR.confirm, summary()))) return;
    if (decision === 'return' && !(await confirm(exceptional ? 'إعادة استثنائية بعد استنفاد التحسين المتاح، ويُسجَّل سببها في سجل التدقيق. متابعة؟'
      : kind === 'sponsor_round' ? 'تُعاد الوثيقة للمشارك بعد ملاحظات الراعي، ولا تُحسب من التحسين المتاح. متابعة؟'
      : 'تُعاد الوثيقة للمشارك ليحسّنها، وهذا التحسين الوحيد المتاح له. متابعة؟', summary()))) return;
    if (decision === 'accept' && !(await confirm(!endorse
      ? 'تُعتمد الوثيقة بقبولك ودرجتها: تُمنح نقاط الاعتماد ويُبلَّغ المشارك. والوثيقة دون العتبة في الصيغة المركّبة تبقى «مقيَّمة» حتى تنقضي مهلة إعادة التقديم ثم تُعتمد. متابعة؟'
      : noSponsor
      ? 'تُعتمد الوثيقة نهائيًا بقبولك، فلا راعٍ فعلي لها: تُمنح نقاط الاعتماد ويُبلَّغ المشارك بالبريد، ولا يُتراجع عن ذلك. متابعة؟'
      : why
      ? 'تُعتمد الوثيقة نهائيًا دون تأييد الراعي: تُمنح نقاط الاعتماد ويُبلَّغ المشارك بالبريد، ولا يُتراجع عن ذلك. متابعة؟'
      : 'تُقبل الوثيقة ويُرسل طلب التأييد إلى راعيها. متابعة؟', summary()))) return;
    setBusy(decision);
    const r = await L('admin.capstone-review', { participant_id: d.participant_id, decision, scores, notes, note, waive_sponsor: decision === 'accept' ? why : '', ...(decision === 'accept' ? { ai_reasons: reasons, ai_first: first } : {}), ...(decision === 'request' ? req : {}), ...(exceptional ? { exceptional: true, exceptional_reason: exWhy.trim() } : {}) });
    setBusy('');
    // أي خطأ يعيد تحميل الوثيقة، فلا تبقى الشاشة على حالة تغيّرت على الخادم. ومنه 409 stale: قرر غيرك للتو، فتظهر رسالة الخادم ثم القرار القائم
    if (!r.success) { toast(r.message); onFailed(); return; }
    toast(r.warning || (decision === 'request' ? CHANGE_REQUEST_AR.sent : decision === 'return' ? 'أُعيدت للمشارك' : r.capstone?.status === 'accepted' && !endorse ? 'قُيّمت الوثيقة، وتُعتمد بعد مهلة إعادة التقديم' : why || noSponsor ? 'اعتُمدت الوثيقة' : 'قُبلت وأُرسل طلب التأييد'));
    onSaved(r, andNext);   // تحديث العدّادات من L نفسه (CHANGES_PENDING)، وandNext: فتح التالية في الطابور (المرحلة 2)
  };
  return (
    <section className="la-card cps-review">
      <h3>تقييمك بالمعيار <small className="la-muted">{d.priority ? <>· أبعاد {DIM[d.priority]} وزنها ×{PRIORITY_WEIGHT}</> : '· المستويات الثلاثة متساوية، فكل الأبعاد بوزن واحد'}</small></h3>
      {/* البطاقة مسلَّمة لم تُراجَع والوثيقة عندك (دفعة لا تشترط اعتماد البطاقة): النص من الخادم (CARD_PENDING_REVIEWER_AR) */}
      {d.card_note && <p className="la-warn" role="note" data-card-pending>{d.card_note}</p>}
      {endorse && d.sponsor_self && <p className="la-warn" role="note">بريد الراعي في بطاقة المبادرة هو بريد المشارك نفسه، فلا يُرسل له طلب تأييد. القبول يعتمدها دون تأييد، أو أعدها له ليكتب بريد راعيها.</p>}
      {endorse && !!d.sponsor_warnings?.length && <p className="la-muted small" role="note">تنبيه عن بريد الراعي (لا يمنع القبول): {d.sponsor_warnings.join('، ')}. تأكد أنه صاحب قرار يعرف المبادرة قبل أن يُدعى.</p>}
      {/* سلّم الوثيقة من معادلة درجتها (rubricScore) فلا يفترقان: capstone.js docScaleAr */}
      <p className="la-muted small" data-testid="doc-scale">{docScaleAr()}</p>
      {d.ai?.status === 'ready' && <p className="la-muted small" data-testid="ai-hint">{AI_AR.hidden}</p>}
      {(d.ai?.status === 'pending' || d.ai?.status === 'failed') && <p className="la-muted small" data-testid="ai-status">{d.ai.status === 'pending' ? AI_AR.pending : AI_AR.failed}</p>}
      <fieldset disabled={!canWrite || !!busy} data-qbusy={busy ? '' : undefined}>
        {d.rubric.map((r) => (
          <div key={r.key} className="cps-crit">
            <div className="la-row between"><b>{r.title}</b><span className="la-row">{r.level && <span className="la-chip" title="مراسي هذا البعد مكتوبة لمستوى المشارك في إطاره، فالدرجة تُقرأ نسبةً إلى مستواه">مراسي مستوى {LEVEL_AR[r.level]}</span>}{r.dimension === d.priority && <span className="la-chip warn">الوزن ×{PRIORITY_WEIGHT}</span>}</span></div>
            <div className="cps-anchors" role="radiogroup" aria-label={r.title}>
              {r.anchors.map((a, i) => (
                <button key={i} type="button" role="radio" aria-checked={scores[r.key] === i + 1} className={scores[r.key] === i + 1 ? 'on' : ''}
                  onClick={() => setScores({ ...scores, [r.key]: i + 1 })}><b>{i + 1}. {RUBRIC_LEVEL_AR[i + 1]}</b><span>{a}</span></button>
              ))}
            </div>
            <AiCriterion panel={d.ai} k={r.key} level={scores[r.key]} first={first[r.key]} reason={reasons[r.key]} onReason={(v) => setReasons({ ...reasons, [r.key]: v })} />
            <textarea rows={2} placeholder="ملاحظتك على هذا البعد (تصل المشارك)" value={notes[r.key] || ''} onChange={(e) => setNotes({ ...notes, [r.key]: e.target.value })} />
          </div>
        ))}
        <label className="cps-note">خلاصتك للمشارك<textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} /></label>
        {!endorse && <p className="la-muted" role="note">قبولك يعتمد الوثيقة بدرجتها، فالاعتماد للمستشار أو الخبير وحده.</p>}
        {endorse && noSponsor && <p className="la-muted" role="note">لا راعٍ فعلي في بطاقة المبادرة (الراعي توضيح لدوره، والمبادرة قد تكون افتراضية)، فقبولك يعتمد الوثيقة مباشرة.</p>}
        {!noSponsor && <label className="cps-note">اعتماد دون تأييد الراعي (اختياري، بسبب مكتوب)<input value={waive} placeholder="مثال: الراعي في إجازة طويلة، والجهة أكدت الرعاية بخطاب" onChange={(e) => setWaive(e.target.value)} /></label>}
        <div className="la-row">
          <button className="btn-sm primary" disabled={waiveShort || noReason.length > 0} title={noReason.length ? AI_AR.reasonRequired : waiveShort ? 'اكتب سبب الاعتماد دون تأييد (عشرة أحرف على الأقل)' : undefined} onClick={() => send('accept')}>{busy === 'accept' ? 'لحظة…' : !endorse ? 'قبول واعتماد' : noSponsor ? 'قبول واعتماد دون راعٍ' : why ? 'قبول واعتماد' : 'قبول وطلب تأييد الراعي'}</button>
          {canReturn && <button className="btn-sm ghost" onClick={() => send('return')}>{busy === 'return' ? 'لحظة…' : 'إعادة للتحسين'}</button>}
          {canRequest && <button className="btn-sm ghost" aria-expanded={!!req} data-testid="decision-request" onClick={() => setReq(req ? null : emptyRequest())}>{CHANGE_REQUEST_AR.action}</button>}
          {/* القرار ثم التالية في الطابور (المرحلة 2): القرار نفسه بتأكيده، ثم تُفتح التالية بدل البقاء هنا */}
          {hasNext && <button className="btn-sm" data-testid="accept-next" disabled={waiveShort || noReason.length > 0 || !!busy} onClick={() => send('accept', false, true)}>{busy ? 'لحظة…' : !endorse || noSponsor || why ? 'قبول واعتماد ثم التالية' : 'قبول وطلب التأييد ثم التالية'}</button>}
          {hasNext && canReturn && <button className="btn-sm ghost" data-testid="return-next" disabled={!!busy} onClick={() => send('return', false, true)}>{busy ? 'لحظة…' : 'إعادة للتحسين ثم التالية'}</button>}
          {!canReturn && <small className="la-muted">استُنفد التحسين المتاح، فالقرار قبول بالمعيار، إلا إعادة استثنائية بسبب مكتوب.</small>}
        </div>
        {canRequest && req && (
          <div className="stack">
            <ChangeRequestFields chapters={d.change_request.chapters || []} value={req} onChange={setReq} />
            {!note.trim() && <small className="la-muted">{CHANGE_REQUEST_AR.reasonRequired}: خلاصتك للمشارك أعلاه.</small>}
            <button className="btn-sm primary" disabled={!reqReady} data-testid="send-request" onClick={() => send('request')}>{busy === 'request' ? 'لحظة…' : CHANGE_REQUEST_AR.send}</button>
          </div>
        )}
        {!canReturn && (
          <div className="la-row">
            <label className="cps-note">سبب الإعادة الاستثنائية (يُسجَّل في سجل التدقيق)<input value={exWhy} placeholder="مثال: تغيّر نطاق المبادرة بقرار الجهة بعد التقييم" onChange={(e) => setExWhy(e.target.value)} /></label>
            <button className="btn-sm ghost" disabled={exShort} title={exShort ? 'اكتب السبب (عشرة أحرف على الأقل)' : undefined} onClick={() => send('return', true)}>{busy === 'return' ? 'لحظة…' : 'إعادة استثنائية'}</button>
          </div>
        )}
      </fieldset>
    </section>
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
    if (!r.success) return toast(r.message);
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
    if (!r.success) return toast(r.message);
    toast(ok);
    if (whole) { setLocal(null); onSaved(r); } else setLocal(r.second || null);
  };
  const fromSecond = () => setScores({ ...(d.capstone?.scores || {}), ...(s.opinion?.scores || {}) });
  const decide = async () => {
    if (!(await confirm(mode === 'adjust' ? 'تُعدَّل درجات الوثيقة بما اخترت، ثم تُعتمد ما لم يبقَ سبب إبقاء آخر. متابعة؟' : 'يُثبَّت تقييم المراجع الأول، ثم تُعتمد الوثيقة ما لم يبقَ سبب إبقاء آخر. متابعة؟'))) return;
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
    if (!r.success) return toast(r.message);
    toast(DOC_QR_AR.saved);
    onSaved();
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
    if (kind === 'waive' && !(await confirm('تُعتمد الوثيقة نهائيًا دون تأييد الراعي باسم الإدارة: تُمنح نقاط الاعتماد ويُبلَّغ المشارك، ولا تراجع عن ذلك. متابعة؟', { lines: [`السبب: ${reason.trim()}`] }))) return;
    setBusy(kind);
    const r = await L('admin.capstone-sponsor', kind === 'waive' ? { participant_id: d.participant_id, waive: reason } : { participant_id: d.participant_id });
    setBusy('');
    // قرر غيرك للتو (409 stale): رسالة الخادم ثم إعادة تحميل الوثيقة لترى القرار القائم
    if (!r.success) { toast(r.message); if (r.code === 'stale') onFailed?.(); return; }
    toast(kind === 'waive' ? 'اعتُمدت الوثيقة' : 'أُعيد إرسال الدعوة');
    onSaved(r);
  };
  return (
    <section className="la-card">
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
      <h3>ما تغيّر منذ النسخة السابقة</h3>
      <p className="la-muted">بين {date(changes.from.at)} و{date(changes.to.at)}</p>
      {!changes.chapters.length ? <p className="la-muted">لم يتغيّر شيء في الإجابات.</p> : changes.chapters.map((ch) => (
        <details key={ch.key}>
          <summary><b>{ch.title}</b> <span className="la-chip">{CHANGE_STATE_AR[ch.state]}</span></summary>
          <TableWrap><table className="la-table"><thead><tr><th>الحقل</th><th>قبل</th><th>بعد</th></tr></thead><tbody>
            {ch.fields.map((f) => <tr key={f.key}><td>{f.label}</td><td style={{ whiteSpace: 'pre-wrap' }}>{valueText(f.before)}</td><td style={{ whiteSpace: 'pre-wrap' }}>{valueText(f.after)}</td></tr>)}
          </tbody></table></TableWrap>
        </details>
      ))}
    </section>
  );
}

// مسيرة الوثيقة (الوثيقة الحية، المرحلة الأولى): المحطات بتواريخها وأرقامها، ومقارنة أي نسختين (افتراضيًا خط الأساس مقابل
// الأحدث)، والنمو بُعدًا ببُعد، وتقييم خط الأساس وإعادة تحديده بسبب. لا شاشة جديدة: قسم مطوي في صفحة المبادرة يُجلب عند فتحه
const LEVELS_N = Array.from({ length: RUBRIC_MAX }, (_, i) => i + 1);
export function DocJourney({ id, canWrite }) {
  const { toast } = useUI();
  const [open, setOpen] = useState(false);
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
    if (!r.success) return toast(r.message);
    take(r);
  };
  useEffect(() => { if (open) load(); }, [open, id]);
  const j = d?.journey;
  const rubric = d?.rubric || [];
  // ملف النسخة المحفوظة من لقطتها (المرحلة الرابعة): مسار الطباعة نفسه، بلا ملحق المراجع ولا ملحق ما ينقص
  const versionDoc = async (vid) => {
    const win = window.open('', '_blank');
    if (!win) return toast('اسمح بالنوافذ المنبثقة لعرض الوثيقة');
    setBusy(`doc:${vid}`);
    const r = await L('admin.capstone-saved-doc', { participant_id: id, version_id: vid });
    setBusy('');
    if (!r.success) { win.close(); return toast(r.message); }
    await openDoc(r.doc, toast, 'working', null, { annex: false, appendix: false }, r.pdf, win);
  };
  const act = async (action, body, ok) => {
    setBusy(action);
    const r = await L(action, { participant_id: id, ...body });
    setBusy('');
    if (!r.success) return toast(r.message);
    toast(ok);
    if (r.compare !== undefined) take({ ...d, ...r }); else setD({ ...d, journey: r.journey });
    setScores({}); setReset({ from: LIVE, reason: '' });
  };
  return (
    <details className="la-card" data-testid="doc-journey-admin" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary><h3 style={{ display: 'inline' }}>{JOURNEY_AR.staffTitle}</h3></summary>
      <p className="la-muted">{JOURNEY_AR.staffNote}</p>
      {!d && busy === 'load' && <Spinner />}
      {j && (!j.items.length ? <p className="la-muted">{JOURNEY_AR.empty}</p> : (
        <ol data-testid="journey-items">{j.items.map((x, i) => (
          <li key={x.id || i}><b>{date(x.at)}</b> {x.label}{x.version ? <span className="la-muted"> · النسخة {x.version}</span> : null}
            {x.tags?.map((t) => <span key={t} className="la-chip"> {t}</span>)}
            {x.decision_item ? <span className="la-muted">{x.score != null ? ` · ${x.score} من 100` : ''}{x.by ? ` · ${x.by}` : ''}</span> : null}
            {x.version_item && x.reason ? <span className="la-muted"> · {x.reason}</span> : null}
            {x.version_item && <button type="button" className="btn-sm ghost" disabled={!!busy} onClick={() => versionDoc(x.id)} data-testid="journey-version-doc">{busy === `doc:${x.id}` ? 'لحظة…' : 'ملف النسخة'}</button>}</li>
        ))}</ol>
      ))}
      {j && !j.baseline && <p className="la-muted">{JOURNEY_AR.baselineMissing}</p>}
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
                <TableWrap><table className="la-table"><thead><tr><th>الحقل</th><th>قبل</th><th>بعد</th></tr></thead><tbody>
                  {ch.fields.map((f) => <tr key={f.key}><td>{f.label}</td><td style={{ whiteSpace: 'pre-wrap' }}>{valueText(f.before)}</td><td style={{ whiteSpace: 'pre-wrap' }}>{valueText(f.after)}</td></tr>)}
                </tbody></table></TableWrap>
              </details>
            ))}
          </div>
        )}
      </>)}
      {canWrite && j?.baseline && rubric.length > 0 && (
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
      {canWrite && j && (
        <fieldset data-testid="baseline-reset">
          <legend>{JOURNEY_AR.reset}</legend>
          <p className="la-muted">{JOURNEY_AR.resetNote}</p>
          <label>المصدر <select className="la-input" value={reset.from} onChange={(e) => setReset({ ...reset, from: e.target.value })}>{(j.options || []).map((o) => <option key={o.id} value={o.id}>{o.label}{o.version ? ` (${o.version})` : ''}{o.at ? ` · ${date(o.at)}` : ''}</option>)}{!(j.options || []).some((o) => o.id === LIVE) && <option value={LIVE}>{JOURNEY_AR.live}</option>}</select></label>
          <label>{JOURNEY_AR.resetReason}<input className="la-input" maxLength={2000} value={reset.reason} onChange={(e) => setReset({ ...reset, reason: e.target.value })} /></label>
          <button className="btn-sm ghost" disabled={!!busy || reset.reason.trim().length < BASELINE_REASON_MIN} onClick={() => act('admin.capstone-baseline-reset', reset, 'حُدّد خط أساس جديد، وبقي السابق مؤرشفًا.')}>{busy === 'admin.capstone-baseline-reset' ? 'لحظة…' : JOURNEY_AR.reset}</button>
        </fieldset>
      )}
    </details>
  );
}

// طلب تحديث الجوهر بعد الاعتماد (تصور تعديل الوثيقة، المرحلة 4): سببه، والفرق بين المعتمد والمقترح فصلًا بفصل، والقرار.
// الإدارة تملك القرار في كل حال بسبب إلزامي يُنسب إليها. الدرجة لا تتغير بالقبول، والشهادة لا تُعاد تلقائيًا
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
    if (!r.success) return toast(r.message);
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
          <TableWrap><table className="la-table"><thead><tr><th>الحقل</th><th>المعتمد</th><th>المقترح</th></tr></thead><tbody>
            {ch.fields.map((f) => <tr key={f.key}><td>{f.label}</td><td style={{ whiteSpace: 'pre-wrap' }}>{valueText(f.before)}</td><td style={{ whiteSpace: 'pre-wrap' }}>{valueText(f.after)}</td></tr>)}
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
      <button type="button" className="btn-sm ghost" onClick={() => setOpen(true)}>تصدير المبادرات</button>
      {open && <UnifiedExport start="initiative" canWrite={canWrite} targets={targets} onClose={() => setOpen(false)} />}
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
export function useCapQueue(id, ctxKey) {
  const [st, setSt] = useState(() => ({ pos: ctxKey == null ? null : seedPos(readQueue(CAP_Q), id, ctxKey), left: null, loading: ctxKey != null }));
  const run = useCallback(async ({ force = false, decided = false } = {}) => {
    if (ctxKey == null) { setSt({ pos: null, left: null, loading: false }); return; }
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

// المراجعون المتاحون للإسناد: المعتمدون للرحلة وحدهم (admin.capstone-reviewer-options)، يُجلبون مرة حين يُحتاجون
export function useReviewerOptions(on = true) {
  const [list, setList] = useState([]);
  useEffect(() => {
    if (!on) return undefined;
    let live = true;
    L('admin.capstone-reviewer-options', {}).then((r) => { if (live && r?.success) setList(r.experts || []); }).catch(() => {});
    return () => { live = false; };
  }, [on]);
  return list;
}

// مراجع المبادرة في صفحتها (قرار المالك 2026-12-04): الفعلي ومصدره، والافتراضي حين يغلبه المُسنَد، وإسناد أو إعادة بالدالة نفسها
export function ReviewerPanel({ id, r, started, canWrite, onSaved, call = L, options = null }) {
  const { toast } = useUI();
  const fetched = useReviewerOptions(canWrite && started && !options);
  const opts = options || fetched;
  const [pick, setPick] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async (expertId) => {
    setBusy(true);
    const res = await call('admin.capstone-reviewer', { participant_id: id, expert_id: expertId }).catch((e) => ({ success: false, message: e?.message }));
    setBusy(false);
    if (!res?.success) return toast(res?.message || 'تعذّر حفظ المراجع');
    toast(expertId ? 'أُسند المراجع' : 'أُعيدت إلى المراجع الافتراضي');
    setPick('');
    onSaved?.(res);
  };
  const override = r?.state === 'assigned_override';
  return (
    <section className="la-card" data-testid="cap-reviewer">
      <h3>مراجع المبادرة</h3>
      <p>{!r ? <span className="la-muted">غير معروف الآن</span> : reviewerAr(r)}
        {r && <span className="la-muted small"> · {override ? 'مُسنَد لهذه المبادرة' : 'المراجع الافتراضي (المجموعة أو الدفعة)'}</span>}</p>
      {override && r.default && <p className="la-muted small" data-testid="cap-reviewer-default">المراجع الافتراضي: {reviewerAr(r.default) || 'غير معروف الآن'}</p>}
      {canWrite && !started && <p className="la-muted small">يُسند المراجع بعد أن يبدأ المشارك وثيقة مبادرته.</p>}
      {canWrite && started && (
        <div className="la-row">
          <select aria-label="المراجع" value={pick} onChange={(e) => setPick(e.target.value)} disabled={busy} data-testid="cap-reviewer-pick">
            <option value="">اختر المراجع</option>
            {opts.map((o) => <option key={o.id} value={o.id}>{o.name || o.id}</option>)}
          </select>
          <button type="button" className="btn-sm" disabled={busy || !pick} onClick={() => save(pick)} data-testid="cap-reviewer-save">{BULK_ACTION_AR.assign_reviewer}</button>
          {override && <button type="button" className="btn-sm ghost" disabled={busy} onClick={() => save(null)} data-testid="cap-reviewer-clear">{REVIEWER_DEFAULT_AR}</button>}
        </div>
      )}
    </section>
  );
}

function Detail({ id, canWrite, onBack, onPerson, ctxKey = null, onGo, onAnnounce = null }) {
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
  const [d, setD] = useState(null);
  const [blocked, setBlocked] = useState(null);   // ما ينقص لإصدار الوثيقة المؤسسية: قائمة لا تنبيه طويل
  const load = useCallback(() => L('admin.capstone', { participant_id: id }).then((r) => setD(r.success ? { ...r, participant_id: id } : r)), [id]);
  useEffect(() => { load(); }, [load]);
  const headRef = useRef(null);
  useEffect(() => {
    if (!d?.success || !capNavFocus) return;
    capNavFocus = false;
    scrollTo?.(0, 0);
    headRef.current?.focus({ preventScroll: true });
  }, [d]);
  // الموضع وحال التحميل يُعلنان من منطقة حية ثابتة في الأب، لا من شريط يُعاد تركيبه مع كل مبادرة فلا يُقرأ
  const said = ctxKey == null ? '' : queue.pos ? `${queue.pos.index} من ${queue.pos.total}` : queue.loading ? 'جارٍ تحميل القائمة للتنقل' : queue.failed ? 'تعذّر تحميل القائمة' : queue.left ? 'المبادرة ليست ضمن القائمة' : '';
  useEffect(() => { onAnnounce?.(said); }, [said, onAnnounce]);
  if (!d) return <Spinner />;
  if (!d.success) return <div className="la-err" role="alert">{d.message}</div>;
  const m = d.doc.meta;
  const c = d.capstone;
  const lead = d.leader;
  return (
    <div className="cps">
      <QueueNav pos={queue.pos} onBack={onBack} onNav={go} allLabel={ctxKey == null ? '→ كل المبادرات' : '→ القائمة'} aria="التنقل بين مبادرات القائمة"
        outside={ctxKey == null ? 'فُتحت المبادرة من خارج قائمة، فافتحها من قائمة المبادرات للتنقل بينها بالسابق والتالي.' : queue.loading ? 'جارٍ تحميل القائمة للتنقل…' : queue.failed ? 'تعذّر تحميل القائمة التي فُتحت منها، فلا تنقل الآن.' : ''} />
      {queue.left && (
        <section className="la-card" role="status" data-testid="cap-left">
          <p>{queue.left.beyond ? 'القائمة التي فُتحت منها أطول من حد التنقل، وهذه المبادرة بعده، فلا سابق لها ولا تالٍ هنا. ضيّق الفلاتر للتنقل بينها.' : queue.left.decided ? 'هذه المبادرة لم تعد ضمن القائمة التي فُتحت منها بعد القرار، فلا سابق لها فيها ولا تالٍ.' : 'هذه المبادرة ليست ضمن القائمة التي فُتحت منها، فلا سابق لها فيها ولا تالٍ.'}</p>
          <div className="la-row">
            {queue.left.next && <button type="button" className="btn-sm" onClick={() => go(queue.left.next)}>التالية في القائمة</button>}
            <button type="button" className="btn-sm ghost" onClick={onBack}>العودة للقائمة</button>
          </div>
        </section>
      )}
      <section className="la-card cps-head">
        <div>
          <small className="la-muted">{m.participant?.name} · {m.org?.name || <Missing reason={CAP_MISSING.org} />} · {m.scope_title || <Missing reason={CAP_MISSING.scope} />} · {m.track?.title || ''}</small>
          <h2 ref={headRef} tabIndex={-1}>{m.initiative || <Untitled name={m.participant?.name} />}</h2>
          <div className="la-row">
            <CapChip status={c.status} />
            <span className="la-chip" title={METRIC_TIP_AR.readiness(d.ready_min)} data-testid="cap-ready">الجاهزية {d.readiness}%</span>
            {c.revisions > 0 && <span className="la-chip">تحسين {c.revisions}</span>}
            {d.returns_left && <span className="la-chip" data-testid="cap-returns-left">{returnsLeftAr(d.returns_left)}</span>}
            {c.score != null && <span className="la-chip ok">المعيار {c.score} من 100</span>}
          </div>
        </div>
        <div className="la-row">
          <FinalDocExport participantId={id} approved={c.status === 'approved'} qr={d.qr_state} />
          <InitiativeExport id={id} d={d} canWrite={canWrite} />
          <button className="btn-sm ghost" onClick={() => openDoc(d.doc, toast, 'working', null, undefined, d.pdf)}>ملف العمل الكامل</button>
          <button className="btn-sm ghost" onClick={() => openDoc(d.doc, toast, 'institutional', setBlocked, undefined, d.pdf)}>الوثيقة المؤسسية</button>
          <button className="btn-sm ghost" onClick={() => onPerson(id)}>ملف المشارك</button>
        </div>
      </section>
      {Array.isArray(d.path) && d.path.length > 0 && (
        <section className="la-card cps-path" aria-labelledby="cps-path-h">
          <h3 id="cps-path-h">مسار المبادرة</h3>
          <InitiativeStepper path={d.path} />
          {d.approval && <p className="cps-approval" data-testid="cap-approval">{approvalLineAr(d.approval, d.approval.at ? date(d.approval.at) : '')}</p>}
        </section>
      )}
      {blocked && (
        <section className="la-card" role="alert">
          <div className="la-row"><b>لا تُصدر الوثيقة المؤسسية بعد: تنقصها إجابات عن</b><button className="btn-sm ghost" onClick={() => setBlocked(null)}>إغلاق</button></div>
          <ol>{blocked.map((x) => <li key={x.n}><b>{x.title}</b>{x.add ? ` ${x.add}` : ''}</li>)}</ol>
          <p className="la-muted">ما ينقص بالتفصيل في ملحق «ملف العمل الكامل».</p>
        </section>
      )}

      {/* لوحة القرار (تدقيق نقاط القرار 2026-11-30): المرحلة ومن ينتظر والمتاح، ونموذج المراجعة داخلها حين تُرسل الوثيقة */}
      <DecisionPanel d={d} id={id} canWrite={canWrite} onReload={load} hasNext={!!queue.pos?.next} onDecided={decided}>
        {c.status === 'submitted' && <VersionChanges changes={d.changes} />}
        {c.status === 'submitted' && <Review d={d} canWrite={canWrite} hasNext={!!queue.pos?.next} onSaved={(r, andNext) => { setD({ ...r, participant_id: id }); decided(andNext); }} onFailed={load} />}
      </DecisionPanel>
      {!d.decision_state && c.status === 'submitted' && <VersionChanges changes={d.changes} />}
      {!d.decision_state && c.status === 'submitted' && <Review d={d} canWrite={canWrite} hasNext={!!queue.pos?.next} onSaved={(r, andNext) => { setD({ ...r, participant_id: id }); decided(andNext); }} onFailed={load} />}
      {c.status === 'returned' && <OpenChangeRequest r={d.change_request?.open} />}
      {/* مسيرة الوثيقة وخط أساسها (الوثيقة الحية، المرحلة الأولى): بعد لوحة القرار، مطوية حتى تُفتح */}
      <DocJourney key={id} id={id} canWrite={canWrite} />

      {/* حقول قريبة جدًا من المثال المحلول: تنبيه للمستشار لا يمنع (مرافق بناء المبادرة 4ب، example-check.js) */}
      {(() => {
        const near = copiedFromExamples(d.doc, EXAMPLES);
        return near.length ? (
          <section className="la-card" role="note">
            <h3>قريبة من المثال المحلول</h3>
            <p className="la-muted">هذه الحقول تطابق جواب المثال المحلول في أغلب كلماتها. اسأل المشارك عن واقع مبادرته فيها قبل التقييم.</p>
            <ul>{near.map((x) => <li key={`${x.chapter}-${x.field}`}><b>{x.chapter}:</b> {x.field} <span className="la-muted">(مثال {x.sector})</span></li>)}</ul>
          </section>
        ) : null;
      })()}

      <div className="la-grid2">
        <section className="la-card">
          <h3>الفصول <DocLevelMeter level={d.doc?.review_levels?.level} /></h3>
          <p className="la-muted small">{METRIC_TIP_AR.level}</p>
          <ExpertSpine sections={d.sections} checks={d.checks} canWrite={canWrite} onSaved={load} />
          <h3>فحوص الاتساق</h3>
          <ul className="cps-checks">{d.checks.map((x) => <li key={x.key} className={x.ok ? 'ok' : 'no'}>{x.title}{x.detail && <small>{x.detail}</small>}</li>)}</ul>
        </section>
        <section className="la-card">
          {/* D05: مصدر واحد هو التقييم الختامي (معادلة البرنامج نفسها)، لا نتيجة موازية */}
          <h3>التقييم الختامي {lead?.partial && <span className="la-chip warn cps-partial" title={lead.partial_note || undefined} data-testid="final-partial">{METRIC_TIP_AR.partial}</span>}</h3>
          <p className="la-muted small">{METRIC_TIP_AR.final}</p>
          {lead?.partial && lead.partial_note && <p className="la-muted small" role="note" data-testid="final-partial-note">{lead.partial_note}</p>}
          {d.final_hidden ? <p className="la-muted" data-testid="final-hidden">{METRIC_TIP_AR.hidden}</p> : <>
          <p className="la-muted">{lead?.frozen ? 'اللقطة المرفوعة للاعتماد' : 'الحساب الحي بمعادلة البرنامج'}{lead?.config_version != null ? ` · الإصدار ${lead.config_version}` : ''}. منه قرار الشهادة.</p>
          <p className="cps-big">{lead?.score ?? <Missing reason={CAP_MISSING.lead} />}<small> من 100</small></p>
          <TableWrap><table className="la-table"><tbody>
            {(lead?.components || []).map((x) => <tr key={x.key}><td>{x.label}</td><td>{x.weight}%</td><td>{x.value ?? 'لم يُقس'}</td></tr>)}
          </tbody></table></TableWrap></>}
          {c.review_note && <><h3>خلاصتك</h3><p>{c.review_note}</p></>}
          {c.sponsor_note && <><h3>ملاحظة الراعي</h3><p>{c.sponsor_note}</p></>}
          {c.sponsor_waived && <p className="la-muted">اعتُمدت دون تأييد الراعي: {c.sponsor_waived}</p>}
        </section>
      </div>

      {d.pass && <PassPanel d={{ ...d, participant_id: id }} canWrite={canWrite} onSaved={(r) => setD({ ...r, participant_id: id })} />}
      {d.reviewer !== undefined && <ReviewerPanel id={id} r={d.reviewer} started={!!c?.status} canWrite={canWrite} onSaved={load} />}
      {d.second && <SecondOpinionPanel key={id} d={{ ...d, participant_id: id }} canWrite={canWrite} onSaved={(r) => { setD({ ...r, participant_id: id }); decided(); }} />}
      {c.status === 'approved' && d.qr_state && <QrDecision id={id} q={d.qr_state} canWrite={canWrite} onSaved={load} />}
      {c.status === 'approved' && <TrackingPanel t={d.doc.tracking} />}
      {c.status === 'approved' && <CoreUpdate d={{ ...d, participant_id: id }} canWrite={canWrite} onSaved={(r) => setD({ ...r, participant_id: id })} />}
      {c.status === 'approved' && <AnnexTimeline annexes={d.annexes} />}
      {c.status === 'accepted' && d.sponsor_endorsement === true && <Sponsor d={d} canWrite={canWrite} onSaved={(r) => setD({ ...r, participant_id: id })} onFailed={load} />}
    </div>
  );
}

// العروض القديمة بحالة الوثيقة (CAP_PRESETS) والعروض والأعلام الجديدة (CAP_VIEWS) من مصدر واحد مع الخادم (capstone-views.js)
export { CAP_PRESETS, NO_REVIEWER_PRESET };
// المراجع كما يحسبه الخادم: اسمه، أو «المشرف الافتراضي» معه، أو «بلا مراجع». المجهول (تعذّر الحساب) فارغ
// assigned_override: مراجع مُسنَد لهذه المبادرة بعينها (capstones.reviewer_expert_id) يغلب المستشار الافتراضي: «مُسنَد: الاسم»
export const reviewerAr = (r) => (!r ? '' : r.state === 'none' ? REVIEWER_STATE_AR.none : r.state === 'fallback' ? `${r.name || REVIEWER_STATE_AR.fallback} (${REVIEWER_STATE_AR.fallback})`
  : r.state === 'assigned_override' ? `${REVIEWER_STATE_AR.assigned_override}: ${r.name || '—'}` : r.name || REVIEWER_STATE_AR.assigned);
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
  { key: 'status', label: 'الحالة', width: 18, get: (x) => STATUS[x.status] }, { key: 'sponsor', label: 'الراعي', width: 16, get: (x) => SPONSOR[x.sponsor_state] },
  { key: 'reviewer', label: 'المراجع', width: 22, get: (x) => reviewerAr(x.reviewer) },
  { key: 'decided', label: 'من قرر', width: 18, get: (x) => (x.decided_by ? decidedByAr(x.decided_by, { returned: x.status === 'returned', obj: 'ها' }) : '') },
  { key: 'ready', label: 'الجاهزية %', width: 12, get: (x) => x.readiness }, { key: 'score', label: 'المعيار', width: 10, get: (x) => x.score },
  { key: 'health', label: 'صحة التنفيذ', width: 16, get: (x) => x.tracking?.health_title }, { key: 'at', label: 'قُدّمت', width: 16, get: (x) => date(x.submitted_at) },
  { key: 'stage', label: 'المرحلة', width: 16, get: (x) => INITIATIVE_STAGE_LABEL[x.initiative_stage] || '' }, { key: 'waited', label: 'ينتظر (يوم)', width: 10, get: (x) => x.waited_days },
  { key: 'waiting', label: 'ينتظر', width: 22, get: (x) => (x.waiting ? `${waitingAr(x.waiting)}${x.waiting.over ? ` (${OVER_SLA_AR})` : ''}` : '') },
  { key: 'decider', label: 'قرره', width: 24, get: (x) => deciderAr(x) },
  // البريد من تنزيل الخادم للإدارة الكاتبة وحدها (contactFor)، ولا يُختار افتراضيًا
  { key: 'email', label: 'البريد', width: 26, get: (x) => x.email, contact: true, sensitive: true },
];
// أعمدة الجدول المعروض (المرحلة 17): fold للأعمدة التي تُطوى إن خلت، وget لفحص الخلو
const CAP_TABLE = [
  { key: 'name', label: 'المبادرة', sort: true, cell: (x) => <span className="la-link">{x.initiative || <Untitled name={x.full_name} />}</span> },
  { key: 'lead', label: 'القائد', sort: true, ssort: 'name', cell: (x) => x.full_name },
  { key: 'org', label: 'الجهة', sort: true, cell: (x) => x.organization || <Missing reason={CAP_MISSING.org} /> },
  { key: 'scope', label: 'النوع', sort: true, fold: true, get: (x) => SCOPE[x.scope], cell: (x) => SCOPE[x.scope] || <Missing reason={CAP_MISSING.scope} /> },
  { key: 'status', label: 'الحالة', sort: true, cell: (x) => (<>
    {['not_started', 'card'].includes(x.initiative_stage) ? <span className="la-muted" data-stage={x.initiative_stage}>{INITIATIVE_STAGE_LABEL[x.initiative_stage]}</span> : <CapChip status={x.status} />}
    {x.sponsor_state && x.status === 'accepted' ? (x.sponsor_state === 'expired' ? <> <SponsorChip state={x.sponsor_state} /></> : <small className="la-muted"> {SPONSOR[x.sponsor_state]}</small>) : null}
    {x.tracking && <> <HealthChip t={x.tracking} /></>}
    {x.mail_skipped && <> <span className="la-chip bad" data-testid="cap-mail-skipped" title="تعذّر إرسال إشعار التقديم إلى مراجع">لم يصل الإشعار</span></>}
  </>) },
  { key: 'reviewer', label: 'المراجع', sort: true, fold: true, get: (x) => reviewerAr(x.reviewer), cell: (x) => (x.reviewer?.state === 'none'
    ? <span className="la-chip warn" data-testid="cap-no-reviewer">{REVIEWER_STATE_AR.none}</span> : reviewerAr(x.reviewer) || <span className="la-muted">غير معروف الآن</span>) },
  // «قرره» (قرار المالك 2026-11-30، والاسم في المرحلة 4): آخر قبول أو إعادة بصفة فاعله، «الإدارة» صراحة حين قررت،
  // و«المستشار: فلان» باسمه من الخادم (decider_name)
  { key: 'decided', label: 'قرره', sort: true, fold: true, get: (x) => deciderAr(x), cell: (x) => deciderAr(x) || <span className="la-muted">لم يُقرر بعد</span> },
  { key: 'ready', label: 'الجاهزية', sort: true, cell: (x) => (x.readiness != null ? `${x.readiness}%` : <Missing reason={CAP_MISSING.ready} />) },
  { key: 'score', label: 'المعيار', sort: true, ssort: 'score', fold: true, get: (x) => x.score, cell: (x) => x.score ?? <Missing reason={CAP_MISSING.score} /> },
  { key: 'at', label: 'سُلّمت', sort: true, ssort: 'at', fold: true, get: (x) => x.submitted_at, cell: (x) => (x.submitted_at ? date(x.submitted_at) : <Missing reason={CAP_MISSING.at} />) },
  // منذ متى ينتظر بحسب المرحلة (waitingSince في capstone-views.js)، من الخادم وحده
  // ومن ينتظره بمهلة طرفه في برنامجه (المرحلة 4، waiting من الخادم): أحمر حين يتجاوزها
  { key: 'waited', label: 'ينتظر', ssort: 'waited', fold: true, get: (x) => x.waited_days, cell: (x) => (x.waiting
    ? <span className={x.waiting.over ? 'cps-over' : undefined} data-testid="cap-waiting" data-over={x.waiting.over ? '1' : undefined} title={x.waiting.over ? `${OVER_SLA_AR} (${daysAr(x.waiting.limit)})` : undefined}>{waitingAr(x.waiting)}{x.waiting.over && <> <small className="cps-over-tag">({OVER_SLA_AR})</small></>}</span>
    : x.waited_days != null ? demoDaysAr(x.waited_days) : '') },
  // العرض والتحميل من الصف (قرار المالك 2026-12-02): أي وثيقة بأي حالة، والتحميل بقائمة خيارات (وسم الحالة أو نظيفة، مؤسسية أو ملف العمل) ومسجل admin.docExport
  { key: 'doc', label: 'الوثيقة', cell: (x) => <RowDoc id={x.participant_id} name={x.initiative || x.full_name || ''} status={x.status} /> },
];
// خيارات «تحميل» في الصف (قرار المالك 2026-12-02): الإدارة ترى كل الحالات وتحمّل بوسم الحالة (للاطلاع) أو نسخة نظيفة بلا وسم ولا رمز،
// من الوثيقة المؤسسية أو ملف العمل الكامل. كلها من admin.doc-export نفسه (التدقيق والحالة والتذكرة)، والفرق في القالب والغلاف وحدهما
export const ROW_DL_KINDS = [
  { kind: 'institutional', label: 'الوثيقة المؤسسية', hint: 'نسخة الإرسال بلا ملاحق', preset: 'send', options: { annex: false, decision: false, appendix: false, qr: false } },
  { kind: 'working', label: 'ملف العمل الكامل', hint: 'بالملاحق وما ينقص', preset: 'full', options: { annex: true, decision: true, appendix: true, qr: false } },
];
export const rowDlCopies = (status) => [
  status === 'approved'
    ? { clean: false, label: 'النسخة المعتمدة', sub: 'بختم الاعتماد' }
    : { clean: false, label: 'بوسم الحالة (للاطلاع)', sub: `يظهر عليها: ${STATUS[status] || STATUS.draft}` },
  { clean: true, label: 'نسخة نظيفة بلا وسم', sub: 'بلا ختم ولا علامة ولا رمز تحقق' },
];
function RowDoc({ id, name, status }) {
  const { toast } = useUI();
  const [busy, setBusy] = useState('');
  const [open, setOpen] = useState(false);
  const wrap = useRef(null);
  const trigger = useRef(null);
  const menu = useRef(null);
  const stop = (e) => { e.stopPropagation(); };
  const close = (focus = true) => { setOpen(false); if (focus) trigger.current?.focus(); };
  useEffect(() => {
    if (!open) return undefined;
    menu.current?.querySelector('[role=menuitem]')?.focus({ preventScroll: true });
    const out = (e) => { if (wrap.current && !wrap.current.contains(e.target) && !menu.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', out);
    return () => document.removeEventListener('mousedown', out);
  }, [open]);
  const show = async (e) => {
    stop(e);
    setBusy('view');
    const r = await L('admin.capstone', { participant_id: id });
    setBusy('');
    if (!r.success) return toast(r.message);
    openDoc(r.doc, toast, 'working', null, { annex: true }, r.pdf);
  };
  const get = async (k, clean) => {
    setOpen(false);
    const ios = isIOS();
    const win = ios ? window.open('', '_blank') : null;
    setBusy('pdf');
    try {
      const r = await L('admin.doc-export', { participant_id: id, preset: k.preset, options: k.options, clean });
      if (!r.success) { win?.close(); setBusy(''); return toast(r.message); }
      const [{ finalDocument, renderInitiative }, { downloadBest }, { stampByStage }] = await Promise.all([import('../../../src/lib/brand/institutional.js'), import('../../../src/lib/brand/pdf.js'), import('../../../src/lib/brand/stage-stamp.js')]);
      const body = k.kind === 'working' ? renderInitiative(r.doc, 'working', k.options) : finalDocument(r.doc, k.options);
      const out = stampByStage(body, r.stage, { clean });
      const how = await downloadBest(out.meta, out.body, { server: r.pdf, win });
      toast(downloadDoneAr(how, !!r.pdf, ios));
    } catch (err) {
      console.error(err);
      win?.close();
      toast(downloadErrorAr(err));
    }
    setBusy('');
    trigger.current?.focus();
  };
  const nav = (e) => {
    stop(e);
    if (e.key === 'Escape') { e.preventDefault(); return close(); }
    if (e.key === 'Tab') return close(false);
    const items = [...(menu.current?.querySelectorAll('[role=menuitem]') || [])];
    const i = items.indexOf(document.activeElement);
    const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: items.length - 1 }[e.key];
    if (to == null || !items.length) return;
    e.preventDefault();
    items[(to + items.length) % items.length].focus();
  };
  const copies = rowDlCopies(status);
  // الجوال: لوح سفلي بستارة في body، فلا يقصّه الجدول المتمرر ولا عمود الوثيقة اللاصق
  const sheet = open && typeof window !== 'undefined' && window.matchMedia?.('(max-width: 640px)').matches;
  const list = open && (
    <div ref={menu} className="cps-dl-menu" role="menu" aria-label={`خيارات تحميل وثيقة ${name}`} onKeyDown={nav} data-testid="row-dl-menu">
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
      <button type="button" ref={trigger} className="cps-rowdoc-btn" disabled={!!busy} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((x) => !x)} aria-label={`تحميل وثيقة ${name}`} data-testid="row-pdf">
        {busy === 'pdf' ? 'لحظة…' : <>تحميل <span aria-hidden="true" className="cps-caret">▾</span></>}
      </button>
      {open && (sheet ? createPortal(<>
        <span className="cps-dl-scrim" aria-hidden="true" onMouseDown={stop} onClick={(e) => { stop(e); close(); }} />
        {list}
      </>, document.body) : list)}
    </span>
  );
}
// «المستشار: فلان» أو «الإدارة»: decided_by الصفة، وdecider_name اسم المستشار حين يُعرف
export const deciderAr = (x) => {
  if (!x?.decided_by) return '';
  const who = DECIDER_AR[x.decided_by] || DECIDER_AR.advisor;
  return x.decided_by !== 'admin' && x.decider_name ? `${who}: ${x.decider_name}` : who;
};
const CAP_SORTS = {
  name: (x) => x.initiative, lead: (x) => x.full_name, org: (x) => x.organization, scope: (x) => SCOPE[x.scope],
  status: (x) => STATUS[x.status], reviewer: (x) => reviewerAr(x.reviewer), decided: (x) => DECIDER_AR[x.decided_by], ready: (x) => x.readiness, score: (x) => x.score, at: (x) => x.submitted_at,
};

// الترتيب الفعلي: ما اختاره المدير، وإلا الأقدم تسليمًا في طابور المراجعة
export const capSort = (f) => f.sort || (f.view === 'submitted' ? 'at' : '');
// القائمة مقصوصة عند السقف (المرحلة 0): تنبيه صريح بأن العدادات والتصدير جزئية، حتى تنتقل الصفحات إلى الخادم
export const capExportCapped = (cap, total) => `الملف يضم أول ${cap} وثيقة من أصل ${total}؛ ضيّق الفلاتر لتنزيل الباقي`;
export function CapTruncated({ cap, total }) {
  return (
    <div className="la-err" role="status" data-testid="cap-truncated">
      تعرض القائمة أحدث {cap} وثيقة من أصل {total}، فالعدادات والبحث والتصدير هنا جزئية. للوصول إلى وثيقة لا تظهر افتحها من ملف صاحبها.
    </div>
  );
}

// القائمة على الخادم (المرحلة 1أ): الصفحة والعدادات والترتيب من admin.capstones. view في الرابط يحمل المرحلة أو العلم
// (viewQuery)، فتبقى الروابط والعروض المحفوظة القديمة صالحة. الجاهزية فلترًا وترتيبًا (المرحلة 1ب) تظهر حين يقول الخادم
// ready_enabled (بعد التعبئة الأولى)، وقبلها يتجاهلها الخادم ولو وصلت في الرابط
export const CAP_PER = 50;
const CAP_KEYS = ['q', 'view', 'org', 'scope', 'cohort', 'reviewer', 'ready', 'waited', 'decided', 'sort', 'group', 'page'];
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
  for (const k of ['org', 'scope', 'cohort', 'reviewer', 'ready', 'waited', 'decided']) if (f[k]) body[k] = f[k];
  if (GROUP_KEYS.includes(f.group)) body.group = f.group;
  const sort = serverSort(f.sort);
  if (sort) body.sort = sort;
  if ((q || '').trim()) body.q = q.trim();
  return body;
}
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
  const [list, setList] = useState(null);
  const server = isServerList(list);
  const all = (list?.success && (list.rows || list.capstones || list.items)) || [];
  const counts = useMemo(() => (server ? viewCounts(list.counts) : presetCounts(all, CAP_PRESETS)), [list]);
  const presets = server ? CAP_VIEWS : CAP_PRESETS;
  // الافتراضي «بانتظار مراجعتك»، وإن كان فارغًا والعرض آليًا اختارت firstNonEmpty أول عرض فيه وثائق (الدالة نفسها في الخبراء)
  // صفحة مبادرة مفتوحة: سياق قائمتها في الرابط (?ctx=)، فلا تكتب الفلاتر فوقه، وتبدأ القائمة منه عند العودة (تبويب جديد أو رابط مشارك)
  const ctxKey = capId ? new URLSearchParams(readQuery()).get('ctx') : null;
  const [f, setRaw, clearF, replaceF, picked] = useFilters(CAP_KEYS, (capId && readCtx(readQuery(), CAP_KEYS)) || {}, { scope: 'capstones', defaults: { view: 'submitted' }, autoView: { presets, counts: list?.success ? counts : {} }, hold: !!capId });
  // أي فلتر غير الصفحة يعيدها إلى الأولى
  const setF = (patch) => setRaw('page' in patch ? patch : { ...patch, page: '' });
  const [q, setQ] = useState(f.q || '');
  useEffect(() => { const t = setTimeout(() => setQ(f.q || ''), 300); return () => clearTimeout(t); }, [f.q]);
  const body = JSON.stringify(capQuery(f, q));
  const [busy, setBusy] = useState(false);
  // آخر طلب وحده يكتب النتيجة: رد متأخر لطلب أقدم (كتابة سريعة أو نقرتان على «التالي») يُهمل
  const reqId = useRef(0);
  const load = useCallback(async () => {
    const id = ++reqId.current;
    setBusy(true);
    try {
      const r = await L('admin.capstones', JSON.parse(body));
      if (id === reqId.current) setList(r);
    } catch {
      if (id === reqId.current) setList({ success: false, message: 'تعذّر تحميل القائمة، حاول بعد قليل' });
    } finally {
      if (id === reqId.current) setBusy(false);
    }
  }, [body]);
  useEffect(() => { if (!capId) load(); }, [capId, load]);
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
    { key: 'org', label: 'الجهات', options: (facets.orgs || []).map((o) => [o.id, o.name || o.id]) },
    { key: 'scope', label: 'الأنواع', options: Object.entries(SCOPE) },
    { key: 'cohort', label: 'الدفعات', aria: 'الدفعة', options: (facets.cohorts || []).map((o) => [o.id, o.name || o.id]) },
    { key: 'reviewer', label: 'المراجعين', aria: 'المراجع', options: [...(facets.reviewers || []).map((o) => [o.id, o.name || o.id]), ['assigned_override', REVIEWER_STATE_AR.assigned_override], ['fallback', REVIEWER_STATE_AR.fallback], ['none', REVIEWER_STATE_AR.none]] },
    ...(list.ready_enabled ? [{ key: 'ready', label: 'الجاهزيات', aria: 'الجاهزية', options: Object.entries(READY_AR) }] : []),
    { key: 'waited', label: 'مدد الانتظار', aria: 'الانتظار', options: Object.entries(WAITED_AR) },
    { key: 'decided', label: 'القرارات', aria: 'القرار', options: Object.entries(DECIDED_AR) },
  ] : [
    { key: 'org', label: 'الجهات', get: (x) => x.organization || '', options: [...new Set(all.map((x) => x.organization).filter(Boolean))].sort().map((o) => [o, o]) },
    { key: 'scope', label: 'الأنواع', get: (x) => x.scope, options: Object.entries(SCOPE) },
  ]), [list]);
  // طابور «بانتظار المراجعة» بلا فرز مختار: الأقدم انتظارًا أولًا (المرحلة 0)، والخادم يطبق القاعدة نفسها (defaultSort)
  const sort = capSort(f);
  const rows = useMemo(() => (server ? all : sortRows(applyFilters(all, { fields, presets: CAP_PRESETS, text: (x) => [x.initiative, x.full_name, x.organization].join(' ') }, f), CAP_SORTS, sort)), [list, f, fields, sort]);
  // النوع والمعيار وسُلّمت تُطوى إن خلت في كل الصفوف المعروضة (foldEmptyColumns)، والتصدير كامل من CAP_COLS
  const cols = useMemo(() => foldEmptyColumns(CAP_TABLE, rows), [rows]);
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
  const reviewerOpts = useReviewerOptions(picking);
  const toggle = (pid) => setSel((s) => ({ all: false, ids: s.ids.includes(pid) ? s.ids.filter((x) => x !== pid) : [...s.ids, pid] }));
  const pageIds = rows.map((x) => x.participant_id);
  const pageAll = pageIds.length > 0 && pageIds.every((x) => sel.all || sel.ids.includes(x));
  const bulkFilters = (() => { const { page, per, ...rest } = JSON.parse(body); return rest; })(); // eslint-disable-line no-unused-vars
  const goCap = useCallback((x) => { capNavFocus = true; onOpen(x, ctxQuery); }, [ctxQuery, onOpen]);
  if (capId) return <><p className="sr-only" aria-live="polite" role="status">{said}</p><Detail key={capId} id={capId} canWrite={canWrite} onBack={() => onOpen(null)} onPerson={onPerson} ctxKey={ctxKey} onGo={goCap} onAnnounce={setSaid} /></>;
  // مفتاح ترتيب العمود: مفاتيح الخادم في القائمة على الخادم، ومفتاح العمود في القائمة القديمة. للرؤوس وقائمة الهاتف معًا
  const sortKey = (c) => (server ? (c.ssort || (c.key === 'ready' && list.ready_enabled ? 'ready' : null)) : (c.sort && c.key) || null);
  // فتح صف: سياق القائمة (الفلاتر) في الرابط. القائمة القديمة في المتصفح (رد بلا عدادات) تحفظ صفوفها الظاهرة طابورًا بسياقها
  const openRow = (pid) => {
    const qs = ctxParam(f);
    if (!server) saveQueue(rows.map((x) => x.participant_id), queueLabel(CAP_PRESETS, f.view), { scope: CAP_Q, ctx: new URLSearchParams(qs).get('ctx') });
    onOpen(pid, qs);
  };
  return (
    <section className="la-card">
      <h3>وثائق المبادرات</h3>
      <p className="la-muted">فصول كل وثيقة نماذج تعليمية يقرؤها المستشار ويكتب ملاحظاته عليها في «كتاب القائد». هنا قرار الوثيقة كاملة: إعادة للتحسين مرة، أو قبول بالمعيار فتُعتمد.</p>
      {canWrite && list?.success && <ApprovePending onDone={load} />}
      {list?.success && list.truncated && <CapTruncated cap={list.cap} total={list.total} />}
      {list?.success && <FilterBar scope="capstones" state={f} set={setF} clear={clearF} replace={replaceF} fields={fields} presets={presets} counts={counts} collapseZero auto={picked}
        shown={server ? list.total : rows.length} total={server ? counts.all : all.length} noun="وثيقة" placeholder="ابحث بالمبادرة أو القائد أو الجهة"
        actions={<ExportButton scope="capstones" meta={{ kind: 'CAP', title: 'وثائق المبادرات', sheet: 'المبادرات', file: 'Capstones' }} columns={CAP_COLS} contact={canWrite} all={server ? rows : all} filtered={rows} noun="وثيقة" allLabel={server ? 'هذه الصفحة' : undefined}
          label={server ? 'تصدير هذه الصفحة' : 'تصدير Excel'} fetchAll={server ? fetchAll : null} fetchAllN={server ? total : 0} />} />}
      {server && <StageBoard stages={list.counts.stages} current={viewQuery(f.view).stage} onPick={(k) => setF({ view: k })} />}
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
      {/* «أسند مراجعًا» (قرار المالك 2026-12-04): يكتب مراجع المبادرة المُسنَد، والمنتقي من المعتمدين للرحلة وحدهم */}
      {picking && <BulkBar actions={['remind', 'assign_reviewer', 'approve']} sel={sel} total={total} filters={bulkFilters} reviewers={reviewerOpts} canWrite={canWrite} onClear={() => setSel({ all: false, ids: [] })} onDone={() => { setSel({ all: false, ids: [] }); load(); }} />}
      {!list ? <Spinner /> : !list.success ? <div className="la-err">{list.message}</div> : !rows.length ? <Empty compact {...capEmpty(f, server ? counts.all : all.length)} /> : phoneUi ? (<>
        <label className="cps-cards-sort">ترتيب
          <select value={f.sort || ''} onChange={(e) => setF({ sort: e.target.value })} data-testid="cap-cards-sort">
            {phoneSortOptions(cols, sortKey).map(([v, l]) => <option key={v || 'default'} value={v}>{l}</option>)}
          </select>
        </label>
        <CapCards rows={rows} cols={cols} busy={busy} onRow={openRow} />
      </>) : (
        <TableWrap><table className="la-table cps-table" aria-busy={busy || undefined}>
          <thead><tr>{picking && <th className="cps-pick"><input type="checkbox" aria-label="تحديد صفوف هذه الصفحة" checked={sel.all || pageAll} disabled={sel.all} title={sel.all ? ALL_SEL_LOCK_AR : undefined} onChange={() => setSel((s) => (pageAll ? { all: false, ids: s.all ? [] : s.ids.filter((x) => !pageIds.includes(x)) } : { all: false, ids: [...new Set([...s.ids, ...pageIds])] }))} /></th>}{cols.map((c) => {
            const k = sortKey(c);
            return k ? <SortTh key={c.key} k={k} state={f} set={setF}>{c.label}</SortTh> : <th key={c.key}>{c.label}</th>;
          })}</tr></thead>
          <tbody>{rows.map((x, i) => (<React.Fragment key={x.participant_id}>
            {server && list.groups && x.group_key !== undefined && (i === 0 || rows[i - 1].group_key !== x.group_key) && (() => {
              const g = list.groups.find((y) => y.key === x.group_key);
              return <tr className="cps-group-row" data-group={x.group_key}><th scope="rowgroup" colSpan={cols.length + (picking ? 1 : 0)}>{g?.label || '—'} <small className="la-muted">({countAr(g?.count ?? 0, 'مبادرة واحدة', 'مبادرتان', 'مبادرات', 'مبادرة')})</small></th></tr>;
            })()}
            <tr className="la-click" data-row={x.participant_id} tabIndex={0} onClick={() => openRow(x.participant_id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openRow(x.participant_id); } }}>
              {picking && <td className="cps-pick" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}><input type="checkbox" aria-label={`تحديد ${x.full_name || x.initiative || ''}`.trim()} data-testid="bulk-pick" checked={sel.all || sel.ids.includes(x.participant_id)} disabled={sel.all} title={sel.all ? ALL_SEL_LOCK_AR : undefined} onChange={() => toggle(x.participant_id)} /></td>}
              {cols.map((c) => <td key={c.key} data-col={c.key}>{c.cell(x)}</td>)}
            </tr>
          </React.Fragment>))}</tbody>
        </table></TableWrap>
      )}
      {server && <Pager page={list.page || 1} pages={pages} busy={busy} onPage={(n) => setF({ page: String(n) })} />}
      <Rejected />
    </section>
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
    if (!(await confirm(`تُعتمد ${total} من الوثائق المقبولة المعلقة بقرار المستشار، وتُمنح نقاط الاعتماد ويُبلَّغ أصحابها. متابعة؟`, { lines }))) return;
    setBusy(true);
    const r = await L('admin.capstone-approve-pending', { dry: false, ...(withWindow ? { include_appeal_window: true } : {}) });
    setBusy(false);
    if (!r.success) return toast(r.message);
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
