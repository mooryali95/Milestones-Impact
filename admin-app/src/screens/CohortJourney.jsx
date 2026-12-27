// ════════════════════════════════════════════════════════════════
// تبويب «الرحلة» في ملف الدفعة: محور واحد للرحلة كلها، ومكان تعديل خطتها لهذه الدفعة
// ════════════════════════════════════════════════════════════════
// جملة عن حال الدفعة، ثم محور كل مرحلة سطر فيه (JourneyAxis.jsx)، والمرحلة تُفتح في مكانها (JourneyStage.jsx) بقواعدها وأيام
// ورشها، وتحته المعالم وشبكة الأيام والخطة وسجلها وخريطة الرحلة. هنا الحالة والحفظ وحدهما.
// وضع التعديل على المحور نفسه: عداد المدة في آخر كل سطر، وطرف الشريط يُسحب، والمرحلة المفتوحة فيها تاريخاها ومع من تسير
// والإيقاف. كلها تكتب في مسودة واحدة (mergeEdit ثم planDraft)، والمحور معاينة حية لها، ثم «راجع واحفظ» تفتح نافذة الأثر من
// الخادم (admin.cohort-plan op=preview)، والحفظ والتراجع والسجل بالإجراء نفسه. هذا التبويب كاتب خطة الدفعة الوحيد (القرار 23).
// والسحب (D1): dropToEdit على مقياس المحور الخطي (dragScale)، وما يُرفض يُكتب سببه ولا تتغير المسودة. والعدادات بديل دائم.
// وأيام الورشة (W3): الإضافة والتحرير والإلغاء بنموذج «الحضور والجلسات» وadmin.workshop-save نفسيهما (مسار كتابة واحد).
// و«أضف ورشة» في الصدر يدخل وضع إضافة صريحًا: نقرة على يوم في سطر مرحلة (أو الأسهم ثم Enter) تفتح النموذج معبأً بالمرحلة
// والتاريخ بتوقيت الرياض، ثم تأكيد قبل الحفظ. والمرحلة بلا نشاط حضور يُقال سببها ويُعرض ما يمكن (المسار الموجّه).
// البيانات: admin.cohort-definition وadmin.milestones وadmin.cohort-journey وadmin.cohort-workshops للقراءة، وadmin.cohort-plan للخطة.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { L } from '../leaders.js';
import { Spinner, useEscape, useUI } from '../ui.jsx';
import { withRubricReason } from '../rubric-reason.js';
import Form from '../Form.jsx';
import { Attendance, inviteSession, QrScreen, sessionFields } from './Activities.jsx';
import { cancelResultAr, countingConfirm, countingField, countingValue, deleteConfirm, EACH_EFFECT_AR, leaveAsk, leaveConfirm, leaveKind, extraEffectAr, GUIDED_EFFECT_AR, mailConfirm, needsCountingPreview, OPTIONAL_EFFECT_AR, OUTSIDE_SAVE_AR, saveBody, savedAr, stageWorkshopReqs, workshopDays } from '../workshop-days.js';
import { ADD_MINUTES, addScale, outsideWindow, sessionTimes } from '../timeline-add.js';
import { dateTime, dayOnly, riyadhWhen as whenRiyadh } from '../dates.js';
import JourneyMap from '../../../shared/ui/JourneyMap.jsx';
import {
  blockedNotes, applyDrop, cohortTimeline, datesPatch, impactTail, endsOffer, dragGhostAr, dropToEdit, historyRows, mergeEdit, journeyHeader, journeyLanes, membersAr, planBody, planCohort, planDraft,
  planLock, suggestDays, unpinPatch,
} from '../cohort-journey.js';
import { dragScale, editLead, journeyLead, journeyMilestones, lateAr, milestoneFrom, openDefault, outsideLines } from '../cohort-journey-view.js';
import { planOffKeys } from '../../../supabase/functions/leaders-api/stage-windows.js';
import { outsideSessions, scalePos, timelineAxis } from '../../../supabase/functions/leaders-api/journey-timeline.js';
import { countAr } from '../../../supabase/functions/leaders-api/labels.js';
import { foldOffSprints, isSprint } from '../../../supabase/functions/leaders-api/sprint.js';
import JourneyAxis, { HereCount } from './JourneyAxis.jsx';
import { NoAttend, PlanStep, rulesOf, StageDays, StageFacts, StageOptions } from './JourneyStage.jsx';
import { ImpactDialog, NoAttendDialog } from './JourneyDialogs.jsx';
import JourneyWizard, { genSummaryAr } from './JourneyWizard.jsx';
import DaysGrid from './DaysGrid.jsx';
import '../cohort-journey.css';

export { GUIDED_HINT_AR, NO_ATTEND_AR } from './JourneyStage.jsx';
const GENERAL_EDIT_AR = 'جلسة عامة لكل دفعات البرنامج: ما تغيّره هنا أو تحذفه يسري على كل الدفعات.';

// الخريطة تُحسب من رحلة كل عضو على الخادم: تلقائيًا للدفعة الصغيرة، وللمفتوحة أو الكبيرة بطلب صريح (R0)
export const JOURNEY_AUTO_MAX = 300;

/** @param {{ c: any, canWrite?: boolean, on?: Record<string, any>, onSaved?: () => void }} props
 *  on: أزرار ملف الدفعة نفسها (edit وjourney)، فلا مدخل ثانٍ لأي إعداد. onSaved: بعد حفظ الخطة أو التراجع (تحديث قائمة الدفعات) */
export default function CohortJourney({ c, canWrite = false, on = {}, onSaved = () => {}, src, onDirty }) {
  const { toast, confirm, prompt } = useUI();
  const [d, setD] = useState(null);
  const [retry, setRetry] = useState(0);
  // خريطة الناس من قراءة ملف الدفعة نفسها (useCohortMap في CohortPage.jsx)
  const { want, ask, r: map, reload: reloadMap } = src;
  // خطة الدفعة كما قرأها التبويب أو حفظها، والمسودة في وضع التحرير ({ days, follow })، ونافذة الأثر، وسطر «حُفظ. تراجع»
  const [cp, setCp] = useState(null);
  const [edit, setEdit] = useState(null);
  const [review, setReview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [savedNote, setSavedNote] = useState(false);
  const [history, setHistory] = useState(null);
  const [saveOpts, setSaveOpts] = useState({ notify: false, reenable: 'exempt' });
  // أيام الورشة (W3): جلسات متطلبات الحضور لهذه الدفعة من admin.cohort-workshops، ونموذج اليوم وشاشتا الرمز والحضور
  const [ws, setWs] = useState(null);
  const [wsRetry, setWsRetry] = useState(0);
  const [dayForm, setDayForm] = useState(null);
  const [qr, setQr] = useState(null);
  const [att, setAtt] = useState(null);
  // ورشة من الخط (المرحلة 4): وضع الإضافة الصريح، ونافذة المرحلة بلا نشاط حضور
  const [addMode, setAddMode] = useState(false);
  const [noAttend, setNoAttend] = useState(null);
  // «ابنِ الرحلة آليًا» (مولد الرحلة): المعالج مفتوح أو لا
  const [gen, setGen] = useState(false);
  const [showMap, setShowMap] = useState(false);

  useEffect(() => {
    let live = true;
    setD(null); setEdit(null); setSavedNote(false); setHistory(null);
    Promise.all([L('admin.cohort-definition', { cohort_id: c.id }), L('admin.milestones', { program_id: c.program_id, cohort_id: c.id })]).then(([def, ms]) => {
      if (!live) return;
      // فشل قراءة المعالم يُقال صراحة، فلا يُخلط بـ«برنامج بلا معالم»
      const msBad = !ms || ms.success === false;
      setCp(def?.cohort_plan || null);
      setD(def?.success === false ? { error: def.message || 'تعذّرت قراءة رحلة الدفعة' }
        : { def, milestones: msBad ? [] : ms.milestones || [], msError: msBad ? ms?.message || 'تعذّرت قراءة معالم البرنامج' : '' });
    });
    return () => { live = false; };
  }, [c.id, c.program_id, retry]);

  // متطلبات الحضور بجلسات في تعريف الدفعة: تُقرأ أيامها مرة، ثم بعد كل حفظ يوم دون إعادة رسم التبويب
  const wsReqs = useMemo(() => (d?.def?.requirements || []).filter((r) => r.kind === 'workshop' && r.id && r.active !== false && !r.hidden).map((r) => r.id).join(','), [d]);
  useEffect(() => { setWs(null); }, [c.id]);
  useEffect(() => {
    let live = true;
    // بلا متطلب حضور بعد تُقرأ كذلك (بقائمة فارغة): منها خبراء الدفعة وهل رُحّل وسم الورشة الاختيارية، للمسار الموجّه
    L('admin.cohort-workshops', { cohort_id: c.id, requirement_ids: wsReqs ? wsReqs.split(',') : [] }).then((r) => { if (live) setWs(r || { success: false }); });
    return () => { live = false; };
  }, [c.id, wsReqs, wsRetry]);
  // الخط يرسم الأيام من القراءة نفسها، فيظهر اليوم الجديد نقطة على شريط مرحلته فور حفظه
  const wsList = ws?.success && Array.isArray(ws.sessions) ? ws.sessions : null;
  const defShown = useMemo(() => (d?.def && wsList ? { ...d.def, sessions: wsList } : d?.def), [d, wsList]);
  const cohort = useMemo(() => planCohort(c, cp), [c, cp]);
  const draft = useMemo(() => (d?.def ? planDraft({ def: d.def, cohort, edit }) : null), [d, cohort, edit]);
  // مسودة فيها تعديل: صفحة الدفعة تسأل قبل أن تُغادر، وتنسى بعد الحفظ أو الإلغاء أو إغلاق التبويب
  const unsaved = !!(edit && draft?.edits);
  useEffect(() => { onDirty?.(unsaved); }, [unsaved, onDirty]);
  useEffect(() => () => onDirty?.(false), [onDirty]);
  // المعاينة الحية: الخط والبطاقات من المسودة نفسها، فيُرى أثر كل نقرة قبل الحفظ
  const shown = draft ? draft.cohort : cohort;
  const jm = map?.success ? map.journey_map : null;
  const model = useMemo(() => (defShown ? cohortTimeline(defShown, shown, new Date()) : null), [defShown, shown]);
  const lanes = useMemo(() => (model ? journeyLanes(model, { def: d.def, cohort: shown, milestones: d.milestones, map: jm }) : null), [model, d, shown, jm]);
  const head = model ? journeyHeader(model, shown) : null;
  // خط الخطة المحفوظة، لتقول جملة التعديل كم تحركت النهاية
  const savedModel = useMemo(() => (edit && defShown ? cohortTimeline(defShown, cohort, new Date()) : null), [!edit, defShown, cohort]); // eslint-disable-line
  const outside = useMemo(() => outsideSessions(model), [model]);
  const shut = useMemo(() => (defShown ? blockedNotes({ stages: defShown.stages, sessions: defShown.sessions, cohort: shown, blocked: defShown.blocked, today: new Date().toISOString().slice(0, 10) }) : []), [defShown, shown]);
  // المحور الزمني الكامل من نموذج الخط نفسه (نوافذه ومواعيده)، فيتبع المسودة كما يتبعها
  const axis = useMemo(() => timelineAxis(model), [model]);
  const mapFailed = want && map && !map.success;
  const lock = planLock(cohort);
  const ends = d?.def ? endsOffer({ def: d.def, cohort: shown, canWrite, lock }) : null;
  const tail = model ? impactTail(model, d?.def, shown) : '';
  const stageOf = (k) => (d?.def?.stages || []).find((x) => x.key === k);
  // السبرنت الموقوف لا يسقط محتواه: إلى أين ينطوي، بقاعدة الطي نفسها على المسودة المعروضة
  const foldOf = (k) => {
    if (!isSprint(stageOf(k))) return '';
    const to = foldOffSprints(d.def.stages || [], [{ id: k, kind: 'reading', stage_key: k }], planOffKeys(shown?.schedule || {})).find((r) => r.folded_from)?.stage_key;
    return to ? `لا تاريخ له في هذه الدفعة، وما بعده يبدأ في مكانه. قراءته ووثائقه وأدلته تنتقل إلى «${stageOf(to)?.title_ar || to}»، وما أنجزه المشارك محفوظ.` : '';
  };
  const hasSprints = (d?.def?.stages || []).some((s) => s.active !== false && isSprint(s));
  // العدادات والسحب يدمجان بالدالة نفسها (mergeEdit): الإيقاف والنهاية ما يطابق المحفوظ منهما لا يبقى تعديلًا، وتغيير
  // المرجع يعيد إزاحته إلى قاعدته (planEdit)، وnull يعيد قاعدة البرنامج
  const put = (patch) => setEdit((e) => mergeEdit(e, patch, cohort.schedule || {}));
  const onDays = (k, v) => put({ days: { [k]: v } });
  const onOff = (k, v) => put({ off: { [k]: v } });
  const onWith = (k, v) => put({ with: { [k]: v } });
  const onOffset = (k, v) => put({ offset: { [k]: v } });
  const onUntil = (k, v) => put({ until: { [k]: v } });
  // التواريخ المباشرة: تُحل إلى تعديل (datesPatch) ثم تُفحص بالمسودة نفسها كما يُفحص السحب (applyDrop)، فالمرفوض لا يغيّرها
  const onDates = (k, start, end) => {
    const res = datesPatch({ def: d.def, draft, key: k, start, end });
    if (res.reject) return { reject: res.reject };
    const check = applyDrop({ def: d.def, cohort, edit, patch: res.patch });
    if (check.reject) return { reject: check.reject };
    setEdit(check.edit);
    return {};
  };
  const onUnpin = (k) => put(unpinPatch(k));
  // وحدة العداد للصفحة كلها: أيام أو أسابيع
  const [unit, setUnit] = useState('days');
  const planCtl = edit && draft ? { rows: draft.rows, unit, onDays, onOff, onWith, onOffset, onUntil, onDates, onUnpin, stageOf } : null;
  // «عدّل التاريخين» في بطاقة خارج وضع التحرير: يدخله، ثم يوضع التركيز في حقل بداية تلك المرحلة بعد أن يُرسم
  const [focusDates, setFocusDates] = useState(null);
  const editDates = canWrite && !lock ? (k) => { setEdit((e) => e || { days: {}, off: {}, with: {}, offset: {}, until: {} }); setFocusDates(k); } : null;
  useEffect(() => {
    if (!focusDates || !edit) return;
    const el = document.getElementById(`cj-dates-${focusDates}-from`);
    if (el) { el.scrollIntoView({ block: 'center' }); el.focus({ preventScroll: true }); }
    setFocusDates(null);
  }, [focusDates, edit]);

  // ── السحب في الخط (D1): لمن يكتب في وضع التحرير وحده، والخطة غير مقفلة. الحركة تُحسب من مقياس الخط عند الالتقاط ──
  const [drag, setDrag] = useState(null);
  const [dragNote, setDragNote] = useState(null);
  const [dragLive, setDragLive] = useState('');
  const scaleDrag = useMemo(() => dragScale(model), [model]);
  const canDrag = !!(edit && draft && canWrite && !lock && scaleDrag);
  useEffect(() => { if (!canDrag) setDrag(null); }, [canDrag]);
  // خارج وضع التحرير لا يبقى سبب رفض ولا سطر قديم: الدخول التالي يبدأ بالتلميح الافتراضي (وهو وصف كل مقبض)
  useEffect(() => { if (!edit) { setDragNote(null); setDragLive(''); } }, [edit]);
  const titleAt = (k) => [...(model?.stages || []), ...(model?.tracks || [])].find((x) => x.key === k)?.title || stageOf(k)?.title_ar || k;
  // الحركة إلى تعديل، ثم فحصه بالمسودة نفسها، ثم الشبح بتواريخه: ما يُرفض يُرسم أحمر بسببه
  const evalDrag = (g) => {
    const res = dropToEdit({ scale: scaleDrag, draft, key: g.key, kind: g.kind, shift: g.shift || 0, pct: g.kbd ? null : g.pct ?? 0, over: g.over || null,
      snap: g.kbd ? 'exact' : 'near', stage: stageOf(g.key), title: titleAt });
    const check = res.patch ? applyDrop({ def: d.def, cohort, edit, patch: res.patch }) : null;
    const reject = res.reject || check?.reject || null;
    const sp = scaleDrag.spans[g.key];
    const [a, b] = res.ghost || sp;
    const at = scalePos(scaleDrag.slots, a);
    const label = reject ? reject.msg : dragGhostAr((check?.draft || draft).rows[g.key], titleAt(g.key));
    return { ...g, res, check, reject, ghost: { at, width: Math.max(1, scalePos(scaleDrag.slots, Math.max(a, b)) - at), label, bad: !!reject } };
  };
  // committed: لوحة المفاتيح كتبت جزءًا من الحركة في المسودة قبل أن تنتقل من البداية إلى المدة أو العكس، وorig ما كانت عليه عند الالتقاط
  const finishDrag = (g) => {
    setDrag(null);
    if (!g) return;
    if (g.reject) {
      if (g.committed) setEdit(g.orig);
      setDragNote({ ...g.reject, key: g.key });
      // السبب في التنبيه (role=alert) وحده، فلا يُقرأ مرتين
      setDragLive('لم يتغير شيء.');
      return;
    }
    setDragNote(null);
    if (g.check?.edit) setEdit(g.check.edit);
    if (g.check?.edit || g.committed) setDragLive(`${g.ghost.label}. التعديل في المسودة، واحفظه بـ«راجع واحفظ».`);
    else setDragLive('لم يتغير شيء.');
  };
  const cancelDrag = () => {
    const g = dragRef.current;
    setDrag(null);
    if (g?.committed) { setEdit(g.orig); setDragLive('أُلغي السحب، وعادت المسودة كما كانت قبل الالتقاط.'); } else setDragLive('أُلغي السحب، ولم يتغير شيء.');
  };
  // لوحة المفاتيح: الحركة بما تحرك فعلًا بعد الحدود (applied)، فالسهم المعاكس يعيدها من أول ضغطة
  const kbdEval = (g) => { const n = evalDrag(g); const a = n.res?.applied; return a == null ? n : { ...n, shift: a }; };
  const bars = canDrag ? Object.fromEntries([...model.stages, ...(model.tracks || [])].filter((x) => draft.rows[x.key] && !draft.rows[x.key].off)
    .map((x) => [x.key, { edge_ar: draft.rows[x.key].track ? 'اسحب الطرف لتغيير نهايته (يلتصق بنهاية الطور والرحلة)' : 'اسحب الطرف لتغيير المدة' }])) : null;
  const dragRef = useRef(null);
  dragRef.current = drag;
  // بعد أن تُكتب الحركة السابقة في المسودة تتجدد المسودة والمقياس، فتُحسب الحركة الجديدة عليهما
  useEffect(() => {
    const g = dragRef.current;
    if (!g?.kbd || !g.rebase || !canDrag) return;
    const n = kbdEval({ ...g, rebase: false });
    setDrag(n);
    setDragLive(`الحركة السابقة في المسودة. ${n.ghost.label}`);
  }, [draft]); // eslint-disable-line
  const editable = canDrag ? {
    bars, drag, hintId: 'cj-drag-hint', live: dragLive,
    onStart: ({ key, kind }) => { setDragNote(null); setDrag(evalDrag({ key, kind, pct: 0 })); },
    onMove: ({ pct, over }) => { const g = dragRef.current; if (g && !g.kbd) setDrag(evalDrag({ ...g, pct, over })); },
    onEnd: ({ pct, over }) => { const g = dragRef.current; if (g && !g.kbd) finishDrag(evalDrag({ ...g, pct, over })); },
    onCancel: cancelDrag,
    // لوحة المفاتيح (WCAG 2.5.7): نقرة المقبض تلتقط وتُفلت (Enter ومسافة، ونقرة قارئ الشاشة في وضع التصفح، وهي click لا keydown)،
    // والأسهم يومًا وShift أسبوعًا، وAlt للمدة، وEsc يلغي. RTL: اليسار لاحق
    onToggle: (key) => {
      const g = dragRef.current;
      if (g?.kbd && g.key === key) { finishDrag(g); return; }
      setDragNote(null);
      setDrag(evalDrag({ key, kind: 'move', shift: 0, kbd: true, orig: edit }));
      setDragLive(`التقطت «${titleAt(key)}». الأسهم تحرك بدايتها يومًا وShift أسبوعًا، وAlt مع الأسهم يغير المدة، والحركتان تجتمعان، وEnter يُفلت، وEsc يلغي.`);
    },
    // التركيز يغادر المقبض الملتقط (Tab أو نقرة في غيره أو «راجع واحفظ»): يُلغى الالتقاط، فلا يبقى شبح لا يطابق المسودة
    onBlur: (key) => { const g = dragRef.current; if (g?.kbd && g.key === key) cancelDrag(); },
    onKey: (key, e) => {
      const g = dragRef.current;
      const picked = g?.kbd && g.key === key;
      if (!picked) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancelDrag(); return; }
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      const rtl = getComputedStyle(e.currentTarget).direction === 'rtl';
      const later = rtl ? e.key === 'ArrowLeft' : e.key === 'ArrowRight';
      const step = (later ? 1 : -1) * (e.shiftKey ? 7 : 1);
      const kind = e.altKey ? 'end' : 'move';
      if (g.kind !== kind && g.shift && g.check?.edit) {
        // من البداية إلى المدة أو العكس: الحركة السابقة تُكتب في المسودة أولًا، والجديدة تُحسب عليها بعد أن تتجدد (أثر rebase)
        setEdit(g.check.edit);
        setDrag({ ...g, kind, shift: step, rebase: true, committed: true, check: null, res: null, reject: null });
        return;
      }
      const dropped = g.kind !== kind && g.shift && g.reject ? g.reject.msg : '';
      const n = kbdEval({ ...g, kind, shift: (g.kind === kind ? g.shift || 0 : 0) + step });
      setDrag(n);
      setDragLive(dropped ? `لم تُحسب الحركة السابقة: ${String(dropped).replace(/[.،\s]+$/, '')}. ${n.ghost.label}` : n.ghost.label);
    },
  } : null;
  // المراحل المفتوحة في المحور: أول مرة ما يحتاج النظر الآن، ثم ما يختاره المدير
  const [open, setOpen] = useState(null);
  const [editDays, setEditDays] = useState([]);
  useEffect(() => { setOpen(null); setEditDays([]); }, [c.id]);
  const openNow = open || (lanes ? openDefault(lanes, (k) => stageWorkshopReqs(d.def, k).length > 0) : []);
  const toggle = (k) => setOpen(openNow.includes(k) ? openNow.filter((x) => x !== k) : [...openNow, k]);
  // القفز إلى مرحلة من تنبيه: تُفتح، ثم يصلها التركيز بإبراز قصير، فالتركيز البرمجي بعد نقرة الفأرة لا يُظهر :focus-visible
  const [jump, setJump] = useState(null);
  const flashT = useRef(0);
  useEffect(() => () => clearTimeout(flashT.current), []);
  const toCard = (k) => { if (!openNow.includes(k)) setOpen([...openNow, k]); if (edit) setEditDays((x) => (x.includes(k) ? x : [...x, k])); setJump(k); };
  useEffect(() => {
    if (!jump) return;
    const el = document.getElementById(`cj-stage-${jump}`);
    setJump(null);
    if (!el) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    el.scrollIntoView?.({ block: 'start', behavior: reduce ? 'auto' : 'smooth' });
    el.focus({ preventScroll: true });
    document.querySelectorAll('.jx .is-flash').forEach((x) => x.classList.remove('is-flash'));
    el.classList.add('is-flash');
    clearTimeout(flashT.current);
    flashT.current = window.setTimeout(() => el.classList.remove('is-flash'), 1600);
  }, [jump]);

  // ── أيام الورشة: النموذج والتحقق من «الحضور والجلسات» نفسه (sessionFields)، والحفظ بـadmin.workshop-save وحده ──
  const capacity = !!ws?.capacity_ready;
  const wsError = ws && !ws.success ? `${ws.message || 'تعذّرت قراءة الأيام'}، فلا تظهر الأعداد والسعة` : '';
  const daysOf = (st) => (d?.def ? workshopDays({ def: d.def, stage: st, sessions: wsList, model, cohortId: c.id }) : null);
  const savedDay = (msg) => (r) => { if (r?.success) { toast(savedAr(msg, r)); setWsRetry((n) => n + 1); } return r; };
  const dayRow = (r) => ({ title_ar: r.raw.title_ar, mode: r.raw.mode || 'in_person', location_ar: r.raw.location_ar || null, join_url: r.raw.join_url || null, starts_at: r.raw.starts_at || null, ends_at: r.raw.ends_at || null });
  // مدرب الجلسة من خبراء هذه الدفعة (admin.cohort-workshops): الحقل بعد وصول قراءتها. والجلسة العامة بلا مدرب
  const trainers = ws?.success ? ws.trainers || [] : null;
  // وسم الورشة أول النموذج: اختيار صريح بلا قيمة مسبقة، و«اختيارية» معطلة قبل ترحيل عمودها (optional_ready)
  // الجلسة العامة (لكل الدفعات) لا يتغير وسمها من بطاقة دفعة: أثره على دفعات البرنامج كلها
  const optionalReady = ws?.success ? ws.optional_ready !== false : true;
  const fieldsFor = (original = null, general = false) => [...(general ? [] : [countingField({ ready: optionalReady })]), ...sessionFields([], null, { capacity, trainersOf: trainers && !general ? () => trainers : null, mail: general ? null : { original, cohortId: c.id } })];
  const defReq = (id) => (d?.def?.requirements || []).find((r) => r.id === id) || null;
  // بعد أول ورشة في مرحلة بلا نشاط حضور: التعريف تغيّر (نشاط جديد ونسخة جديدة)، فيُعاد بلا إعادة رسم التبويب
  const reloadDef = () => L('admin.cohort-definition', { cohort_id: c.id }).then((def) => { if (def?.success !== false) { setCp(def?.cohort_plan || null); setD((x) => (x && !x.error ? { ...x, def } : x)); } });
  // يوم جديد في مرحلة: من زر البطاقة (بلا موعد مقترح)، أو من الخط الزمني (picked: اليوم تحت المؤشر، from: 'axis' أو 'board').
  // النموذج نفسه والحفظ نفسه. من الخط: تأكيد دائم قبل الحفظ يسمي المرحلة والموعد وهل تخرج دعوة
  // guided: مرحلة بلا نشاط حضور (days فارغ): الحفظ بمفتاح المرحلة، والخادم ينشئ نشاط «ورش إضافية» بنسخته
  const openAdd = (days, st, picked = null) => {
    const guided = !days;
    if (guided) days = { reqs: [], rows: [] };
    const reqOf = (v) => days.reqs.find((r) => r.id === v.requirement_id) || days.reqs[0] || null;
    // بند حضور واحد في المرحلة يكفي، وأكثر من واحد يُسأل «لأي نشاط؟» (ب5.4)
    const pick = days.reqs.length > 1 ? [{ name: 'requirement_id', label: 'لأي نشاط؟', type: 'select', options: Object.fromEntries(days.reqs.map((r) => [r.id, r.title])) }] : [];
    const times = picked?.date ? sessionTimes(picked.date, Number(defReq(days.reqs[0]?.id)?.config?.minutes) || ADD_MINUTES) : { starts_at: null, ends_at: null };
    const fromLine = !!picked;
    const base = guided ? { cohort_id: c.id, stage_key: st.key } : { cohort_id: c.id };
    const bodyOf = (v) => saveBody(guided ? v : { ...v, requirement_id: v.requirement_id || days.reqs[0].id }, base);
    setDayForm({
      title: fromLine || guided ? `ورشة في «${st.title}»${picked?.date ? `، ${picked.label}` : ''}` : `يوم أو ورشة في «${st.title}»`,
      fields: [...pick, ...fieldsFor()],
      // الوسم بلا قيمة مسبقة: يختاره المدير
      values: { active: true, mode: 'in_person', counting: '', ...(guided ? { title_ar: 'ورشة' } : { requirement_id: days.reqs[0].id, title_ar: `اليوم ${days.rows.length + 1}` }), invite: true, ...times },
      saveLabel: fromLine ? 'أضف الورشة' : 'حفظ',
      // سطر الأثر قبل الحفظ (القرار 6)، والموعد بتوقيت الرياض، و«خارج نافذة المرحلة» بيوم الرياض كما يحسبه الخط بعد الحفظ
      notes: (v) => [
        guided ? { text: GUIDED_EFFECT_AR } : null,
        // ما يعنيه الوسم المختار في هذا النشاط بعينه (القرار 6 باقٍ للإلزامية في نشاط بعدد أيام من البرنامج)
        v.counting === 'optional' ? { text: OPTIONAL_EFFECT_AR }
          : v.counting === 'mandatory' ? { text: guided || reqOf(v)?.each ? EACH_EFFECT_AR : extraEffectAr(reqOf(v)) } : null,
        v.starts_at && fromLine ? { text: `الموعد بتوقيت الرياض: ${whenRiyadh(v.starts_at)}. عدّله من حقلي البدء والانتهاء.` } : null,
        v.starts_at && outsideWindow(model, st.key, new Date(v.starts_at).getTime()) ? { text: OUTSIDE_SAVE_AR, tone: 'warn' } : null,
      ],
      confirmSave: (out) => {
        const when = out.starts_at ? `${whenRiyadh(out.starts_at)} بتوقيت الرياض` : 'بلا موعد بعد (يُحدد لاحقًا)';
        const line = { text: `تُضاف «${out.title_ar || 'الورشة'}» إلى «${st.title}»، ${when}، وتظهر للمشاركين في رحلتهم. ${out.invite === true ? 'وتُرسل دعوتها بالبريد إلى أعضاء الدفعة الآن، ومعها ملف تقويم.' : 'لا يُرسل بريد الآن.'} متابعة؟`,
          ok: out.invite === true ? 'أضف وأرسل الدعوة' : 'أضف الورشة' };
        // المعاينة من الخادم حين ترفع الورشة المطلوب (إلزامية في نشاط ورش إضافية أو في مرحلة بلا نشاط حضور): أثرها بالأرقام قبل الحفظ
        return countingConfirm(L, bodyOf(out), { base: fromLine || guided ? line : mailConfirm(out), preview: needsCountingPreview({ counting: out.counting, req: defReq(out.requirement_id || days.reqs[0]?.id), guided }), counting: out.counting, title: out.title_ar });
      },
      onSave: (v) => withRubricReason((more) => L('admin.workshop-save', { ...bodyOf(v), ...more }), prompt).then(savedDay(fromLine || guided ? 'أُضيفت الورشة وتظهر للمشاركين في رحلتهم' : 'أُضيف اليوم ويظهر للمشاركين في رحلتهم')).then((r) => { if (r?.success && guided) reloadDef(); return r; }),
    });
  };
  // أيام خرجت عن تاريخي سبرنتها (بعد تعديل مدة أو بداية): تُنقل كلها إلى نوافذها بكاتب الأيام نفسه، بمعاينة وتأكيد
  const refit = async () => {
    const w = cohort.identity?.template?.inputs?.advanced?.weekdays;
    const body = { cohort_id: c.id, scope: 'sprints', ...(Array.isArray(w) && w.length ? { weekdays: w } : {}) };
    setBusy(true);
    const pv = await L('admin.days-generate', { ...body, preview: true });
    setBusy(false);
    if (!pv?.success) { toast(pv?.message || 'تعذّرت المعاينة', 'error'); return; }
    if (!(pv.days || []).some((x) => x.op !== 'keep')) { toast('هذه الأيام لا تُنقل آليًا: بدأت، أو فيها حضور، أو لا مجموعة لها، أو لا تتسع لها المدة. عدّلها من بطاقاتها'); return; }
    if (!(await confirm(`سيحدث: ${pv.summary}.`, { ok: 'احفظ', lines: ['ما بدأ أو فيه حضور يبقى كما هو، ولا يُحذف يوم أبدًا. لا يُرسل بريد.'] }))) return;
    let extra = {};
    if (pv.conflicts?.length) {
      const why = await prompt('يتعارض موعد مع جلسة أخرى أو أيام محجوبة. اكتب سببًا للمضي من 3 أحرف فأكثر، يُحفظ في السجل', '');
      if (why == null) return;
      extra = { override_reason: why };
    }
    setBusy(true);
    const r = await L('admin.days-generate', { ...body, ...extra });
    setBusy(false);
    toast(r?.success ? `حُفظت الأيام: ${r.summary}` : r?.message || 'تعذّر حفظ الأيام', !r?.success && 'error');
    if (r?.success) setWsRetry((n) => n + 1);
  };
  const dayAct = {
    sprintOf: (k) => isSprint(stageOf(k)),
    canWrite, error: wsError, retry: () => setWsRetry((n) => n + 1),
    add: (days, st) => openAdd(days, st),
    noAttend: (st) => setNoAttend({ stage: { key: st.key, title: st.title }, picked: null }),
    guided: (st) => openAdd(null, { key: st.key, title: st.title }),
    // الجلسة العامة يسري تحريرها وحذفها على كل دفعات البرنامج، فيُقال ذلك في العنوان وتحت أول حقل كما يقوله الإلغاء
    edit: (r) => setDayForm({
      title: r.general ? `تحرير «${r.title}» (جلسة عامة لكل الدفعات)` : `تحرير «${r.title}»`,
      fields: r.general ? fieldsFor(r.raw, true).map((f, i) => (i ? f : { ...f, help: GENERAL_EDIT_AR })) : fieldsFor(r.raw),
      // «أبلغ المدعوين بالتغيير» يظهر معلَّمًا حين يتغير موعد جلسة مدعوة أو مكانها، وتأكيد الحفظ يسأل قبل أن يخرج بريد
      values: { ...r.raw, notify_change: true, counting: countingValue(r.raw) },
      // تغيير الوسم لاحقًا: معاينة أثره بالأرقام من الخادم، ثم تأكيد، ثم الحفظ بالتأكيد نفسه
      // إلغاء اليوم أو إعادته من مربع «مفعّلة»: السؤال نفسه بعدد من يُبلَّغ من الخادم (leaveConfirm)، وإلا تأكيد الوسم والبريد كما كان
      confirmSave: (out) => (leaveKind(r.raw, out) ? leaveConfirm(L, saveBody(out, { id: r.id }), { title: out.title_ar, counting: out.counting })
        : countingConfirm(L, saveBody(out, { id: r.id }), { base: mailConfirm(out), preview: needsCountingPreview({ original: r.raw, counting: out.counting }), counting: out.counting, title: out.title_ar, changed: true })),
      onSave: (v) => L('admin.workshop-save', saveBody(v, { id: r.id })).then(savedDay(v.counting_confirm ? 'حُفظ اليوم بوسمه الجديد' : 'حُفظ اليوم')),
      confirmDelete: () => deleteConfirm(L, r.id, r.title),
      onDelete: r.attended ? undefined : (o = {}) => L('admin.workshop-delete', { id: r.id, ...(o.notify_cancel === false ? { notify_cancel: false } : {}) }).then((res) => { if (res?.success) { toast(['حُذف اليوم', cancelResultAr(res.cancel)].filter(Boolean).join('، ')); setWsRetry((n) => n + 1); } return res; }),
    }),
    // الإلغاء: قبل التأكيد يُقرأ من الخادم كم مشاركًا يُبلَّغ ومن يُسحب اكتماله، وللمدير ألا يبلّغ (قرار المالك 2026-11-22)
    cancel: async (r) => {
      const row = { ...dayRow(r), active: false, id: r.id };
      const pv = await L('admin.workshop-save', { row, preview: true });
      if (!pv.success) { toast(pv.message || 'تعذّرت معاينة الإلغاء، فلم يُلغَ شيء', 'error'); return; }
      // خادم أقدم من اللوحة لحظة النشر لا يعيد المعاينة: لا بريد منه، فيُقال ذلك
      const ask = leaveAsk(pv.leave || { kind: 'cancel', notify: null, skipped: null }, r.title);
      const all = r.general ? '\nوهو جلسة عامة، فيُلغى لكل دفعات البرنامج.' : '';
      const yes = await confirm(`${ask.text}${all}`, { danger: true, ok: ask.ok, lines: ask.lines, check: ask.check || null });
      if (!yes) return;
      const res = await L('admin.workshop-save', { row, ...(ask.check && yes.checked === false ? { notify_cancel: false } : {}) });
      if (!res.success) toast(res.message, 'error'); else savedDay('أُلغي اليوم')(res);
    },
    // الإعادة: يوم أُعلن ثم أُلغي يسأل قبلها هل يُدعى أعضاؤه من جديد (بالعدد)، وغيره يعود بنقرته كما كان
    restore: async (r) => {
      const row = { ...dayRow(r), active: true, id: r.id };
      let again = false;
      if (r.raw.invited_at) {
        const pv = await L('admin.workshop-save', { row, preview: true });
        if (!pv.success) { toast(pv.message || 'تعذّرت معاينة الإعادة، فلم يتغير شيء', 'error'); return; }
        const ask = leaveAsk(pv.leave, r.title);
        if (ask) {
          const yes = await confirm(ask.text, { ok: ask.ok, lines: ask.lines, check: ask.check });
          if (!yes) return;
          again = yes.checked === true;
        }
      }
      const res = await L('admin.workshop-save', { row, ...(again ? { reinvite: true } : {}) });
      if (!res.success) toast(res.message, 'error'); else savedDay('أُعيد اليوم ويظهر للمشاركين')(res);
    },
    invite: async (r) => { if (await inviteSession(r.raw, { confirm, toast })) setWsRetry((n) => n + 1); },
    qr: (r) => setQr(r.id),
    attendance: (r) => setAtt(r.id),
  };

  // ── ورشة من الخط (المرحلة 4): وضع إضافة صريح لمن يكتب خارج وضع تحرير الخطة. النقرة تسلّم المرحلة واليوم، والوضع ينتهي بها
  // (نقرة واحدة لكل دخول)، ثم النموذج فالتأكيد فالحفظ. المرحلة بلا نشاط حضور تفتح نافذتها بدل النموذج ──
  const canAdd = canWrite && !edit && !!d?.def && !!model && !model.empty;
  useEffect(() => { if (!canAdd) setAddMode(false); }, [canAdd]);
  // Esc ينهي وضع الإضافة أينما كان التركيز، وبترتيب النوافذ نفسه: نموذج مفتوح فوقه يُغلق أولًا
  useEscape(() => setAddMode(false), addMode);
  const scaleAdd = useMemo(() => (canAdd ? addScale(model, axis) : null), [canAdd, model, axis]);
  const addStages = useMemo(() => (scaleAdd ? [...model.stages, ...(model.tracks || [])].map((x) => ({ key: x.key, title: x.title, ok: stageWorkshopReqs(d.def, x.key).length > 0 })) : []), [scaleAdd, model, d]);
  const pickDay = (key, info) => {
    const st = addStages.find((x) => x.key === key);
    if (!st) return;
    setAddMode(false);
    const picked = scaleAdd.dated ? info : { ...info, date: null };
    if (!st.ok) { setNoAttend({ stage: st, picked }); return; }
    openAdd(daysOf(st), st, picked);
  };
  const addBase = scaleAdd ? { on: addMode, onToggle: () => setAddMode((x) => !x), can: Object.fromEntries(addStages.map((x) => [x.key, x.ok])), range: scaleAdd.range, startDay: scaleAdd.startDay, onPick: pickDay } : null;
  const addAxis = addBase ? { ...addBase, dayAt: scaleAdd.axis.dayAt, day: scaleAdd.axis.day } : null;

  // راجع واحفظ: الأثر من الخادم وحده (planImpact على رحلة كل عضو)، ثم الحفظ بما بُنيت عليه المسودة
  const openReview = async () => {
    const mine = { r: null };
    setReview(mine);
    setSaveOpts({ notify: false, reenable: 'exempt' });
    const r = await L('admin.cohort-plan', planBody(cohort, edit, 'preview'));
    // أُغلقت النافذة قبل وصول الأثر: لا تعود من نفسها
    setReview((x) => (x === mine ? { r } : x));
  };
  const applySaved = (r, msg) => {
    // ما يعيده الحفظ من أعمدة الدفعة (الخطة ونهايتها، وما كتبه مولد الرحلة) فوق ما قُرئ
    const { id: _id, ...cols } = r.cohort;
    setCp((x) => ({ ...(x || {}), ...cols }));
    setEdit(null); setReview(null); setHistory(null);
    toast(msg);
    // يعيد قراءة الدفعة، فتُقرأ خريطة الناس معها مرة واحدة (useCohortMap)
    onSaved();
  };
  const save = async () => {
    setBusy(true);
    const r = await L('admin.cohort-plan', planBody(cohort, edit, 'save', saveOpts));
    setBusy(false);
    if (!r.success) { setReview((x) => ({ ...x, r: { ...(x?.r || {}), success: false, message: r.message } })); return; }
    if (r.unchanged) { setEdit(null); setReview(null); toast('لا تغيير في الخطة'); return; }
    setSavedNote(true);
    const extra = [r.exempted ? `وأُعفي ${r.exempted} من مرحلة تجاوزوها` : '', r.notified ? `وأُبلغ ${r.notified} بالمواعيد الجديدة` : saveOpts.notify && r.notified === null ? 'وتعذّر إبلاغ المشاركين، فأبلغهم من ملفاتهم' : ''].filter(Boolean).join('، ');
    applySaved(r, `حُفظت خطة الدفعة. التواريخ والمعالم تتبعها الآن${extra ? `، ${extra}` : ''}`);
  };
  const undo = async () => {
    setBusy(true);
    const r = await L('admin.cohort-plan', { cohort_id: c.id, op: 'undo', ...(cohort.updated_at ? { base_updated_at: cohort.updated_at } : {}) });
    setBusy(false);
    if (!r.success) { toast(r.message, 'error'); return; }
    setSavedNote(false);
    applySaved(r, 'تراجعت الخطة إلى ما كانت عليه قبل آخر حفظ');
  };
  const loadHistory = async () => {
    const mine = { loading: true };
    setHistory(mine);
    const r = await L('admin.cohort-plan', { cohort_id: c.id, op: 'history' });
    setHistory((x) => (x !== mine ? x : r.success ? { rows: historyRows(r.history), can_undo: !!r.can_undo } : { error: r.message || 'تعذّرت قراءة سجل الخطة' }));
  };
  const suggest = () => {
    const sug = suggestDays((d.def.stages || []).filter((x) => x.active !== false).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0)), cohort.starts_on, cohort.ends_on, draft?.schedule || cohort.schedule, d.def.blocked || []);
    setEdit((e) => ({ ...(e || {}), days: { ...(e?.days || {}), ...sug } }));
  };

  if (!d) return <div className="cj"><Spinner /></div>;
  if (d.error) return <div className="cj"><p className="load-err" role="alert">{d.error}. <button type="button" className="btn-sm" onClick={() => setRetry((n) => n + 1)}>أعد المحاولة</button></p></div>;

  const version = d.def.version;
  const editing = !!edit;
  const startEdit = () => { setAddMode(false); setEdit({ days: {}, off: {}, with: {}, offset: {}, until: {} }); };
  const lead = editing ? editLead({ draft, model, saved: savedModel }) : journeyLead(model, shown, { impact: !!tail });
  const needStart = head.kind === 'undated' && canWrite && on.edit;
  const hasEnds = ends && !(tail && ends.code === 'over_end');
  const rowsOf = (list) => list.flatMap((g) => g.stages);
  const groupOf = new Map(lanes.phases.flatMap((p) => p.groups.flatMap((g) => g.stages.map((s) => [s.key, g]))));
  const groups = [
    ...lanes.phases.map((p) => ({ key: p.key, title: p.title, zone: 'stages', rows: rowsOf(p.groups) })),
    ...(lanes.tracks?.length ? [{ key: 'tracks', title: 'مسارات مستمرة', note: 'تسير بجانب المراحل، فلا تؤخر ما بعدها', testid: 'cj-tracks', zone: 'tracks', rows: lanes.tracks }] : []),
    ...(lanes.services?.length ? [{ key: 'services', title: 'الخدمات', note: 'يطلبها من يريد حتى نهاية الرحلة', testid: 'cj-services', zone: 'services', rows: lanes.services }] : []),
  ];
  const milestones = journeyMilestones(lanes);
  // الخدمة ليست مرحلة، فإيقافها يُقال باسمها لا في عدد المراحل الموقوفة
  const offServices = (lanes.services || []).filter((x) => x.off).length;
  const offStages = draft.off - offServices;
  const planAr = lock ? lock.msg : `${version ? `النسخة ${version.number} (${version.label})` : 'البرنامج كما هو الآن'}، ${draft.changed || draft.off ? [
    draft.changed ? `${countAr(draft.changed, 'مرحلة واحدة', 'مرحلتان', 'مراحل', 'مرحلة')} بمدة خاصة بهذه الدفعة` : '',
    offStages ? `${countAr(offStages, 'مرحلة واحدة موقوفة', 'مرحلتان موقوفتان', 'مراحل موقوفة', 'مرحلة موقوفة')} لهذه الدفعة` : '',
    offServices ? `${countAr(offServices, 'خدمة واحدة موقوفة', 'خدمتان موقوفتان', 'خدمات موقوفة', 'خدمة موقوفة')} لهذه الدفعة` : '',
  ].filter(Boolean).join('، و') + '، والباقي من البرنامج' : 'وكل المدد من البرنامج'}.`;
  const panel = (s) => {
    const row = draft.rows[s.key];
    const days = s.off || s.lane === 'service' ? null : daysOf(s);
    if (planCtl && row) {
      const shownDays = editDays.includes(s.key);
      const rules = [s.due_ar, s.rule_ar].filter(Boolean);
      return <>
        <StageOptions s={s} row={row} plan={planCtl} foldOf={foldOf} rules={rules.map((t) => <p key={t} className="jx-hint-s">{t}</p>)} />
        {days && !row.off && <button type="button" className="stg-act quiet jx-days-open" aria-expanded={shownDays} onClick={() => setEditDays((x) => (shownDays ? x.filter((k) => k !== s.key) : [...x, s.key]))}>{shownDays ? `أخفِ ${days.head_ar}` : `اعرض ${days.head_ar}`}</button>}
        {days && !row.off && shownDays && <StageDays s={s} days={days} act={dayAct} />}
      </>;
    }
    return <>
      <StageFacts s={s} row={row} group={groupOf.get(s.key)} lead={lead.stage === s.key} acts={model.activities.filter((a) => a.stage === s.key && a.kind !== 'workshop')} hasDays={!!days} foldOf={foldOf} onJourney={on.journey} onEditDates={editDates} />
      {days ? <StageDays s={s} days={days} act={dayAct} /> : canWrite && !s.off && s.lane !== 'service' && <NoAttend s={s} act={dayAct} />}
    </>;
  };
  return (
    <div className={`cj${editing ? ' is-editing' : ''}`}>
      <section className="jx-lead" aria-label={editing ? 'حفظ الخطة' : 'رحلة الدفعة'}>
        {/* منطقة الإعلان الوحيدة في وضع التعديل: سطر واحد لكل تغيير بدل إعلان لكل مرحلة تزاح تواريخها */}
        <div className="jx-say">
          <div aria-live={editing ? 'polite' : undefined}><h2>{lead.line}</h2>{lead.small && <p className={lead.bad ? 'is-bad' : undefined}>{lead.small}</p>}</div>
          {hasEnds && <button type="button" className="stg-act jx-ends" data-testid="cj-ends" onClick={() => put({ ends_on: ends.end })}>{ends.label}</button>}
        </div>
        <div className="jx-lead-a">
          {editing ? <>
            <button type="button" className="stg-act quiet" onClick={() => setEdit(null)}>ألغِ التعديل</button>
            <button type="button" className="stg-go" disabled={!draft.edits || draft.errors.length > 0} onClick={openReview}>راجع واحفظ</button>
          </> : <>
            {addAxis && <button type="button" className="stg-act" aria-pressed={addMode} data-testid="ja-add" onClick={addAxis.onToggle}>{addMode ? 'أنهِ الإضافة' : 'أضف ورشة'}</button>}
            {!lock && !model.empty && <button type="button" className={canWrite && !needStart ? 'stg-go' : 'stg-act'} onClick={startEdit}>عدّل المدد</button>}
            {needStart && <button type="button" className="stg-go" onClick={on.edit}>حدّد تاريخ البداية</button>}
          </>}
        </div>
      </section>

      {addMode && <p className="jx-note" role="note" data-testid="ja-add-hint">اختر يومًا في سطر المرحلة: النقرة تفتح نموذج الورشة بمرحلتها وتاريخها، ولا يُحفظ شيء قبل تأكيدك.<span className="jx-kbd"> بلوحة المفاتيح: انتقل إلى السطر، وغيّر اليوم بالأسهم، وافتح النموذج بمفتاح Enter، وأنهِ بمفتاح Esc.</span></p>}
      {savedNote && canWrite && !editing && <p className="jx-note" role="status">حُفظ. <button type="button" className="stg-act" disabled={busy} onClick={undo}>تراجع</button></p>}
      {tail && <p className="jx-note" role="note" data-testid="cj-impact-tail">{tail}</p>}
      {head.gap_ar && <p className="jx-note is-warn" role="note" data-testid="chain-gap">{head.gap_ar}</p>}
      {draft.ends && (
        <p className="jx-note" role="note" data-testid="cj-ends-draft">في المسودة: نهاية الدفعة {dayOnly(draft.ends.after)} بدل {draft.ends.before ? dayOnly(draft.ends.before) : 'بلا تاريخ'}. <button type="button" className="stg-act" onClick={() => put({ ends_on: draft.ends.before })}>أبقِ النهاية كما كانت</button></p>
      )}
      {/* أيام ورش خارج نافذة مرحلتها (4.2 د): من علامة الخط نفسه، تنبيه لا منع، والنقر يفتح المرحلة */}
      {outside.length > 0 && (
        <div className="jx-note is-warn" role="note" data-testid="cj-outside">
          <p>{outside.length === 1 ? (isSprint(stageOf(outside[0].stage)) ? `يوم حضور خارج تاريخي «${outside[0].stage_title}»` : 'يوم ورشة خارج نافذة مرحلته') : `${countAr(outside.length, 'يوم', 'يومان', 'أيام', 'يومًا')} ورش خارج نافذة مراحلها`}. الحضور يُحسب، وراجع الموعد أو مدة المرحلة.</p>
          <ul>{outsideLines(outside).map((x) => <li key={x.key}><button type="button" className="stg-act" onClick={() => toCard(x.stage)}>{x.text}</button></li>)}</ul>
          {hasSprints && canWrite && !editing && outside.some((x) => isSprint(stageOf(x.stage))) && <button type="button" className="stg-act" disabled={busy} onClick={refit} data-testid="cj-refit">انقلها داخل تواريخها</button>}
        </div>
      )}
      {/* الأيام المحجوبة: ما حُفظ قبلها أو وُضع باليد يبقى مكانه ويُقال */}
      {shut.length > 0 && (
        <div className="jx-note is-warn" role="note" data-testid="cj-blocked"><p>في الأيام المحجوبة:</p>
          <ul>{shut.map((x) => <li key={x.key}>{x.stage ? <button type="button" className="stg-act" onClick={() => toCard(x.stage)}>{x.text}</button> : x.text}</li>)}</ul>
        </div>
      )}
      {mapFailed && <p className="load-err" role="note">تعذّرت قراءة أعداد المشاركين، فلا تظهر على المحور. <button type="button" className="btn-sm" onClick={reloadMap}>أعد المحاولة</button></p>}
      {dragNote && (
        <p className="jx-note is-bad" role="alert" data-testid="cj-drag-note">{String(dragNote.msg).replace(/[.،\s]+$/, '')}. لم تتغير المسودة.
          {dragNote.program && on.journey && <> <button type="button" className="stg-act" onClick={() => on.journey()}>غيّرها في البرنامج</button></>}
          {' '}<button type="button" className="stg-act" onClick={() => {
            // التركيز إلى طرف الشريط المرفوض قبل أن يختفي الزر، فلا يسقط إلى أول الصفحة
            if (dragNote.key) document.querySelector(`[data-grip="${CSS.escape(dragNote.key)}"]`)?.focus?.();
            setDragNote(null);
          }}>حسنًا</button></p>
      )}

      {!model.empty && (
        <JourneyAxis key={c.id} groups={groups} axis={axis} model={model} open={openNow} onToggle={toggle} panel={panel} editing={editing} edit={editable} add={addAxis}
          lenAr={(s) => (editing || addAxis?.on ? '' : `${s.label}${draft.rows[s.key]?.source === 'cohort' ? '، معدّلة' : ''}`)}
          endLabel={editing ? `المدة ${unit === 'weeks' ? 'بالأسابيع' : 'بالأيام'}` : jm ? 'هنا الآن' : ''}
          end={(s) => (planCtl ? <PlanStep s={s} row={draft.rows[s.key]} plan={planCtl} /> : <HereCount s={s} onPeople={on.follow} />)} />
      )}
      {editing && (
        <div className="jx-foot">
          {cohort.starts_on && cohort.ends_on && <button type="button" className="stg-act" onClick={suggest}>اقترح مددًا تملأ الدفعة</button>}
          <button type="button" className="stg-act quiet" onClick={() => setUnit((u) => (u === 'weeks' ? 'days' : 'weeks'))}>{unit === 'weeks' ? 'اعرضها بالأيام' : 'اعرضها بالأسابيع'}</button>
        </div>
      )}

      <div className="jx-cols">
        <section aria-labelledby="cj-ms-h">
          <h2 id="cj-ms-h">المعالم</h2>
          {d.msError ? <p className="load-err" role="alert">{d.msError}. <button type="button" className="btn-sm" onClick={() => setRetry((n) => n + 1)}>أعد المحاولة</button></p>
            : !milestones.length ? <p className="stg-m">لا معالم في برنامج هذه الدفعة.</p> : (
              <dl className="stg-dl">{milestones.map((m) => (
                <div key={m.id} className={m.excluded ? 'is-off' : undefined}>
                  <dt>{m.title}{milestoneFrom(m) && <small>{milestoneFrom(m)}</small>}</dt>
                  <dd title={m.source_ar || undefined}>{m.due ? dayOnly(m.due) : m.due_ar}{m.late > 0 && <small className="is-bad">{lateAr(m.late)}</small>}</dd>
                </div>
              ))}</dl>
            )}
        </section>
        {/* شبكة الأيام: أيام التدريب لكل مجموعة، والحفظ يحدّث المحور أعلاه */}
        {!c.is_default && <DaysGrid c={c} canWrite={canWrite} onChanged={() => setWsRetry((n) => n + 1)} />}
        <section aria-labelledby="cj-plan-h">
          <h2 id="cj-plan-h">الخطة</h2>
          <p className="stg-m">{planAr}</p>
          {draft.pinned > 0 && !lock && (
            <div role="note" data-testid="cj-pinned">
              <p className="stg-m">{countAr(draft.pinned, 'مرحلة واحدة مثبتة', 'مرحلتان مثبتتان', 'مراحل مثبتة', 'مرحلة مثبتة')} بتاريخ من الجدول السابق، فلا تتبع المدد ولا تتحرك بتغيير ما قبلها.</p>
              <button type="button" className="stg-act" disabled={!!edit?.follow} onClick={() => setEdit((e) => ({ ...(e || { days: {} }), follow: true }))}>حرّر التواريخ لتتبع المدد</button>
              {edit?.follow && draft.anchored.length > 0 && <p className="stg-m">بقيت بداية {draft.anchored.map((k) => `«${stageOf(k)?.title_ar || k}»`).join(' و')} مثبتة، لأن بينها وبين ما قبلها فجوة أو تداخلًا، فلا يتحرك تاريخ بالتحرير.</p>}
            </div>
          )}
          <div className="stg-line-acts">
            {!editing && !lock && canWrite && !cohort.is_default && <button type="button" className="stg-act" onClick={() => setGen(true)} data-testid="cj-gen-open">ابنِ الرحلة آليًا</button>}
            <button type="button" className="stg-act quiet" aria-expanded={!!history} onClick={() => (history ? setHistory(null) : loadHistory())}>سجل الخطة</button>
          </div>
          {history && (
            <div className="jx-log" data-testid="cj-history">
              {history.loading ? <Spinner /> : history.error ? <p className="load-err" role="alert">{history.error}</p>
                : !history.rows.length ? <p className="stg-m">لم تُحفظ خطة لهذه الدفعة بعد.</p>
                  : <ol>{history.rows.map((h) => <li key={h.id}>{h.text}<small>{dateTime(h.at)}{h.by ? `، ${h.by}` : ''}</small></li>)}</ol>}
              {history.can_undo && canWrite && !lock && <button type="button" className="stg-act" disabled={busy} onClick={undo}>تراجع عن آخر حفظ</button>}
            </div>
          )}
        </section>
      </div>

      {/* خريطة الرحلة (R0): المكوّن نفسه الذي في صفحة الجهة وبوابتها، ومنها أعداد المشاركين على المحور */}
      <section className="jx-map" aria-labelledby="cj-h">
        <div className="stg-h"><h2 id="cj-h">خريطة الرحلة</h2>
          {(!showMap || !want) ? <button type="button" className="stg-act" onClick={() => { setShowMap(true); if (!want) ask(); }}>اعرض خريطة الرحلة</button>
            : <button type="button" className="stg-act quiet" onClick={() => setShowMap(false)}>أخفِ خريطة الرحلة</button>}</div>
        {!want ? <p className="stg-m">{c.is_default ? 'الدفعة المفتوحة تضم كل من ليس في دفعة، ' : `في الدفعة ${membersAr(Number(c.members) || 0)}، `}وتُحسب الأعداد من رحلة كل عضو، فلا تُقرأ إلا بطلب.</p>
          : !showMap ? <p className="stg-m">كم في كل مرحلة، ومن تأخر، ومن أنهى.</p>
            : !map ? <Spinner /> : !map.success ? <p className="load-err" role="alert">{map.message || 'تعذّرت قراءة خريطة الرحلة'}. <button type="button" className="btn-sm" onClick={reloadMap}>أعد المحاولة</button></p>
              : !jm?.stages?.length ? <p className="stg-m">لا مراحل معرّفة لبرنامج هذه الدفعة بعد.</p>
                : <>
                  {!jm.totals?.total && <p className="stg-m">لا أعضاء في الرحلة بعد، فالأعداد كلها صفر.</p>}
                  {jm.cohort?.starts_on && !jm.cohort?.is_default && <p className="stg-m">«متأخر» هنا من تجاوز اليوم موعد نهاية مرحلته على جدول الدفعة بعد مهلة ثلاثة أيام، أيًا كان يوم دخوله إليها.</p>}
                  <JourneyMap map={jm} embedded onPeople={on.follow} />
                </>}
      </section>

      {dayForm && <Form className="dy-form" {...dayForm} onClose={() => setDayForm(null)} />}
      {noAttend && (
        <NoAttendDialog stage={noAttend.stage} picked={noAttend.picked} others={addStages.filter((x) => x.ok)} onClose={() => setNoAttend(null)}
          onHere={() => { const { stage, picked } = noAttend; setNoAttend(null); openAdd(null, stage, picked?.label ? picked : null); }}
          onStage={(o) => { const p = noAttend.picked; setNoAttend(null); openAdd(daysOf(o), o, p || { date: null, label: '' }); }} />
      )}
      {qr && <QrScreen id={qr} onClose={() => { setQr(null); setWsRetry((n) => n + 1); }} onSheet={canWrite ? () => { setAtt(qr); setQr(null); } : null} />}
      {att && <Attendance id={att} cohortId={c.id} canWrite={canWrite} onClose={() => { setAtt(null); setWsRetry((n) => n + 1); }} />}
      {gen && <JourneyWizard def={d.def} cohort={cohort} onClose={() => setGen(false)}
        onSaved={(r) => { setGen(false); setSavedNote(true); applySaved(r, `بُنيت الرحلة${r.days_groups ? ' وأيامها في شبكة الأيام' : ''}: ${genSummaryAr(r.generated_summary) || 'راجعها وعدّل ما تشاء من هذا التبويب'}`); }} />}
      {review && <ImpactDialog r={review.r} busy={busy} canSave={canWrite && !lock} lock={lock} onSave={save} onClose={() => setReview(null)} opts={saveOpts} setOpts={setSaveOpts} />}
    </div>
  );
}
