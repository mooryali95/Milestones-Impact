// ════════════════════════════════════════════════════════════════
// خريطة الرحلة للجهة وللدفعة: كم يقف عند كل مرحلة، ومنذ متى، ومن تجاوز موعدها (قرار المالك 2026-11-11)
// ════════════════════════════════════════════════════════════════
// المصدر الواحد: رحلة كل مشارك كما يراها هو (journeyFor في participant.ts)، تُجمَّع هنا بلا حساب ثانٍ.
// دالة نقية بلا قاعدة، يختبرها journey-map.test.js، ويستدعيها coordinator.ts.
// الخصوصية: الأعداد والأسباب المجمّعة لكل منسق، والأسماء لمن له صلاحية «القائمة» (list)، وما ينقص كل شخص لمن له
// صلاحية «النشاط» (activity). لا درجات ولا مستويات هنا أبدًا.
import { addDays, daysBetween, MILESTONE_GRACE_DAYS } from './milestones.js';
import { renderJourneyText } from './journey.js';
import { cohortPlan, participantWindows, personalCohort, planService, planTrack, stageWindows, todayStage, todayStages, withGroups } from './stage-windows.js';
import { inProgram, instantAvailable, orgCohorts, surveyQuestions } from './logic.js';
import { ownerOf } from './journey-timeline.js';
import { stageRules } from './journey.js';
import { isSprint } from './sprint.js';
import { changeFacts, momentOf, REVIEW_WHY } from './cohort-changes.js';
import { countsItem, countedItems, countedSessions } from './optional.js';
import { effectiveDue } from './due-extensions.js';

// مهلة السماح نفسها التي في المعالم: من تجاوز مدة مرحلته بأكثر منها يُعدّ متأخرًا
export const STAGE_GRACE_DAYS = MILESTONE_GRACE_DAYS;
const isoDay = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);
// النوافذ من الملف المشترك (stage-windows.js) يقرؤه الخط الزمني أيضًا، فلا تُحسب مرتين. تُصدَّر من هنا كما كانت
export { stageWindows, todayStage, todayStages };

// ── جلسة التوجيه: هل يملك المشارك طريقًا إلى الحجز الآن؟ ──
// رابط حجز أو غرفة فورية متاحة الآن. من رحلة المشارك (book_url وinstant محسوبان على الخادم، وconfig لا يصله)، أو من إعداد البند في
// قراءات الخادم. وبلا أيٍّ منهما لا دليل، فيبقى على حاله القديم. المصدر الواحد لحالة البند (itemState) ولصاحب الدور (itemTurn)
const coachPath = (item, now) => {
  const a = item.activity || {};
  if (a.book_url || a.instant) return true;
  if ('book_url' in a) return false;
  return !item.config || !!(item.config.booking_url || instantAvailable(item.config, new Date(now).getTime()));
};
const liveSessions = (item) => (item.activity?.sessions || []).filter((s) => !['attended', 'no_show', 'cancelled'].includes(s.status));
/** جلسة توجيه لا طريق إلى حجزها ولا موعد قائم لها: يحدد فريق البرنامج موعدها، فلا يُطلب من المشارك حجزها @param {any} item */
export const unscheduledCoaching = (item, now = new Date()) => item?.activity?.type === 'coaching' && item.status !== 'done' && !!item.activity.can_book
  && !liveSessions(item).length && !coachPath(item, now);
export const COACH_UNSET_AR = 'يحدد فريق البرنامج موعدها ويصلك';
/** جلسة توجيه حُدد موعدها ولم يبق للمشارك ما يحجزه: ينتظر يومها، أيًا كان من حجزها @param {any} item */
export const bookedCoaching = (item, now = new Date()) => item?.activity?.type === 'coaching' && liveSessions(item).length > 0 && itemState(item, now) === 'event';
/** جلسة توجيه لا يفعل المشارك فيها شيئًا الآن (تنتظر موعدًا أو يومها أو تأكيد حضورها): لا تكون «خطوتك التالية» في شاشته ولا في تذكيره @param {any} item */
export const coachingHeld = (item, now = new Date()) => item?.activity?.type === 'coaching' && !['done', 'todo'].includes(itemState(item, now));

// ── ما المطلوب من المشارك في البند الآن؟ (السبرنتات) ──
// done أنجزه، review سلّمه وينتظر مستشاره، wait يكتمل من غيره (تقدير المدير، تسجيل الحضور)، event موعد قادم، todo بيده الآن
/** @returns {'done'|'review'|'wait'|'event'|'todo'} */
export function itemState(item, now = new Date()) {
  if (item.status === 'done') return 'done';
  if (item.status === 'returned' || item.activity?.status === 'returned') return 'todo';
  if (item.status === 'submitted' || (item.activity?.type === 'model' && item.activity.status === 'submitted')) return 'review';
  if (item.kind === 'capstone' && item.activity?.status === 'submitted' && !item.activity.sections) return 'review';
  // وثيقة قُيّمت تنتظر راعيها أو انتهاء مهلتها، ثم تُعتمد وحدها
  if (item.kind === 'capstone' && item.activity?.status === 'accepted') return 'wait';
  // بند ينتظر غيره (استبانة قبل الحضور، gateSurveys): يعرض سبب انتظاره بلا فعل
  if (item.waits) return 'wait';
  const a = item.activity;
  if (a?.type === 'workshop') {
    const list = (a.sessions || []).filter((s) => !s.attended && !s.optional);
    if (list.some((s) => s.open)) return 'todo';
    return !list.length || list.some((s) => !s.ends_at || new Date(s.ends_at).getTime() > new Date(now).getTime()) ? 'event' : 'wait';
  }
  if (a?.type === 'coaching') {
    if (a.can_book && coachPath(item, now)) return 'todo';
    // بلا رابط حجز ولا غرفة فورية ولا موعد: الدور على الفريق (كما تقول turnOf)، فلا تُحبس خطوته التالية عليها
    if (unscheduledCoaching(item, now)) return 'wait';
    // جلسة انتهت ولم يُؤكَّد حضورها بعد: تكتمل من غيره كالورشة، فلا يُحسب متأخرًا بها
    const left = liveSessions(item);
    return left.length && left.every((s) => s.awaiting) ? 'wait' : 'event';
  }
  if (item.auto || item.kind === 'meeting') return 'wait';
  return 'todo';
}
/** أنهى المشارك ما عليه؟ المكتمل، أو ما لم يبق فيه إلا ما ينتظر غيره. وجلسة توجيه حُدد موعدها كالتي تنتظر موعدًا: تحديد الفريق
 * موعدها لا يعيده إلى سبرنت سلّمه ولا يجعله متأخرًا. واليوم الحي على قاعدته: موعده القادم يبقي سبرنته جاريًا */
export function handedIn(stage, now = new Date()) {
  if (stage.status === 'done') return true;
  if (stage.status !== 'active') return false;
  const req = countedItems(stage.items);
  return req.length > 0 && req.every((i) => ['done', 'review', 'wait'].includes(itemState(i, now)) || bookedCoaching(i, now));
}

// البنود الآلية التي يُعرف صاحبها من رمزها. T-360 وE-360 (تقدير المدير والزملاء) والتقرير النهائي R-ISSUE (خبير أو لجنة أو
// إدارة) وأي رمز آلي آخر: غير محدد
const AUTO_TURN = Object.freeze({ 'P-INFO': 'participant', 'P-CV': 'participant', 'A-DONE': 'participant', 'E-POST': 'participant', 'P-PROJECT': 'participant', 'AP-OK': 'admin' });
/** بيد المشارك الآن: ما يعمله هو، ومنه بند آلي لا يكتمل إلا منه (ملفه وقياسه). handedIn لا يقرأ هذا: موضعه ونسبته كما كانا */
export const inHand = (item, now = new Date()) => { const s = itemState(item, now); return s === 'todo' || (s === 'wait' && !!item.auto && !item.activity?.locked && AUTO_TURN[item.code] === 'participant'); };

// ── الخطوة التالية: قاعدة واحدة يقرؤها زر الرئيسية والتذكير والمساعد ──
// لا يُعرض على المشارك إلا ما له فعل يفعله الآن. الحضور يسجّله فريق البرنامج أو رمز القاعة وقت الجلسة، فليس خطوة في زر ولا بريد
/** له فعل مفتوح الآن في صفحة البند نفسه @param {any} item */
export const canDo = (item, now = new Date()) => {
  const a = item?.activity;
  if (!item || !inHand(item, now) || a?.type === 'workshop' || a?.locked || a?.na || a?.unavailable) return false;
  return !(item.kind === 'survey' && item.config && item.status !== 'returned' && !surveyQuestions(item.config).length);
};
const activeRequired = (journey) => (journey || []).filter((s) => s.status === 'active' && (s.stage_mode || 'required') === 'required');
/** ما يُطلب من المشارك في مرحلته: ما يُعد فيها، ومرحلة بنودها كلها اختيارية بنودها كلها */
const askedItems = (stage) => { const c = countedItems(stage.items); return c.length ? c : stage.items || []; };
/** خطوته التالية: ما أُعيد إليه أولًا، ثم أول ما يستطيعه مما يُعد. الاختياري لا يسبق مطلوبًا ولا يحل محل انتظار
 * @param {any[]} journey @returns {{ stage: any, item: any } | null} */
export function nextStep(journey, now = new Date()) {
  const active = activeRequired(journey);
  for (const stage of active) { const item = (stage.items || []).find((i) => i.status === 'returned'); if (item) return { stage, item }; }
  for (const stage of active) { const item = askedItems(stage).find((i) => !i.auto && i.kind !== 'meeting' && canDo(i, now)); if (item) return { stage, item }; }
  return null;
}
/** بند يكتمل آليًا ولا يكمله إلا المشارك (inHand)، كالقياس البعدي: خطوته حين لا يبقى غيره @param {any[]} journey */
export const ownStep = (journey, now = new Date()) => activeRequired(journey)
  .flatMap((stage) => countedItems(stage.items).filter((i) => i.status === 'pending' && i.auto && inHand(i, now)).map((item) => ({ stage, item })))[0] || null;

/** رأيه في أيام التدريب: استبانة اختيارية لم تُرسل، فُتحت بعد أيامها (gateSurveys). سطر وحده في الرئيسية لا خطوة ولا تذكير،
 * ويبقى بعد اكتمال مرحلته. رحلة السبرنتات تعرضها في ختام سبرنتها @param {any[]} journey */
export function openOpinion(journey) {
  for (const s of journey || []) {
    if (s.sprint || s.status === 'locked' || !(s.items || []).some((i) => i.kind === 'workshop' && countsItem(i))) continue;
    // optional-exempt: الاستبانة الاختيارية وحدها، والإلزامية خطوة في nextStep
    const item = s.items.find((i) => i.kind === 'survey' && !i.required && i.status === 'pending' && !i.waits && surveyQuestions(i.config).length);
    if (item) return { stage: s, item };
  }
  return null;
}

// ── حضور لم يُسجَّل: من أنجز ما عليه ولا يوم قادم له ──
const dayEnd = (s) => (s.undated || !s.ends_at ? NaN : new Date(s.ends_at).getTime());
/** أيام بند حضور ناقص لا يوم قادم له فيها، ولماذا نقص. null: مكتمل، أو له يوم قادم أو جارٍ
 * unrecorded يوم مضى بلا حضور مسجل، undated يوم بلا موعد، short حضر كل ما أُقيم والمطلوب أكثر، none لا يوم في دفعته
 * @param {any} item @returns {{ kind: 'unrecorded'|'undated'|'short'|'none', days: any[], count: number, total: number } | null} */
export function attendanceGap(item, now = new Date()) {
  const a = item?.activity;
  if (!a || (a.type !== 'workshop' && item.kind !== 'workshop') || item.status === 'done' || a.done) return null;
  const at = new Date(now).getTime();
  const all = countedSessions(a.sessions);
  // دفعة أيامها بمجموعات: يوم حضره مع مجموعة أخرى محضور، فلا يُسأل عن نظيره
  const seen = new Set(all.filter((s) => s.attended && s.day_key).map((s) => s.day_key));
  const left = all.filter((s) => !s.attended && !(s.day_key && seen.has(s.day_key)));
  if (left.some((s) => s.open || dayEnd(s) + 1800e3 > at)) return null;
  const past = left.filter((s) => Number.isFinite(dayEnd(s)));
  const kind = past.length ? 'unrecorded' : left.length ? 'undated' : all.length ? 'short' : 'none';
  return { kind, days: kind === 'undated' ? left : past, count: a.count || 0, total: a.total || 0 };
}
/** ما يوقف مشاركًا لا خطوة بيده: حضور ينتظر تسجيل فريق البرنامج. رحلة السبرنتات لها جملتها (sprint-view.js)
 * only: لم يبق في المرحلة غيره. clear: أنجز فيها ما عليه. asks: بقيت له دعوة يرسلها @param {any[]} journey */
export function attendanceHold(journey, now = new Date()) {
  if ((journey || []).some((s) => s.sprint) || nextStep(journey, now) || ownStep(journey, now)) return null;
  const active = activeRequired(journey), asks = active.some((s) => countedItems(s.items).some((i) => i.asks));
  for (const stage of active) {
    for (const item of countedItems(stage.items)) {
      const gap = attendanceGap(item, now);
      if (!gap) continue;
      const rest = countedItems(stage.items).filter((i) => i !== item);
      const open = rest.filter((i) => i.status !== 'done');
      return { stage, item, ...gap, only: !open.length, waits: open.length > 0 && open.every((i) => i.waits), asks, clear: rest.length > open.length && !open.some((i) => i.asks) };
    }
  }
  return null;
}
/** سبب الحضور الناقص كما تقرؤه الإدارة */
export const GAP_AR = Object.freeze({ unrecorded: 'حضوره لم يُسجَّل ولا يوم قادم له', undated: 'أيام تدريبه بلا موعد', short: 'المطلوب أكثر من الأيام المقامة', none: 'لا أيام تدريب في دفعته' });

/** لا شيء بيده الآن في رحلة السبرنتات: كل ما فُتح له سُلّم أو ينتظر موعدًا أو مراجعًا. لغيرها false (تبقى قاعدة المعالم) @param {any[]} journey */
export function nothingAtHand(journey, now = new Date()) {
  const list = journey || [];
  return list.some((s) => s.sprint) && !list.some((s) => s.status === 'active' && countedItems(s.items).some((i) => inHand(i, now)));
}

// موضع المشارك: المرحلة النشطة، وإلا أول مرحلة إلزامية لم تكتمل (مقفلة بانتظار اعتماد مثلًا). -1: أنهى الرحلة
// المسار المستمر (T1) يسير بجانب الرحلة فليس موضعًا: لا يُعد «مرحلة حالية» ولا «المرحلة X من Y»
// وفي رحلة السبرنتات قد يُفتح سبرنتان معًا (الثاني بتاريخه): الموضع أقدم ما بقي فيه عمل بيد المشارك، فلا يُحسب واقفًا عند ما سلّمه
// وينتظر مستشاره، ولا يُذكَّر به. وإن سلّم كل ما فُتح له فآخره
export function positionOf(journey, now = new Date()) {
  // والخدمة (T2) لمن يريد: ليست موضعًا ولا تنقص من أحد
  const seq = (s) => s.lane !== 'track' && s.lane !== 'service' && !planTrack(s) && !planService(s);
  const active = journey.findIndex((s) => s.status === 'active' && seq(s));
  if (active >= 0 && journey[active].sprint && handedIn(journey[active], now)) {
    const open = journey.map((s, i) => (s.status === 'active' && seq(s) ? i : -1)).filter((i) => i >= 0);
    return open.find((i) => !journey[i].sprint || !handedIn(journey[i], now)) ?? open.at(-1);
  }
  if (active >= 0) return active;
  return journey.findIndex((s) => s.status !== 'done' && (s.stage_mode || 'required') === 'required' && seq(s));
}
/** مسارات الرحلة المستمرة (T1) بترتيبها @param {any[]} journey */
export const journeyTracks = (journey) => (journey || []).filter((s) => s.lane === 'track' || planTrack(s));
/** خدمات الرحلة (T2) بترتيبها @param {any[]} journey */
export const journeyServices = (journey) => (journey || []).filter((s) => s.lane === 'service' || planService(s));
/** هل استفاد المشارك من الخدمة: جلسة محجوزة أو حاضرة في أحد بنودها (الملغاة لا تُعد)، أو بند منها مكتمل
 * @param {any} st مرحلة الخدمة في رحلته */
// optional-exempt: هل استُعملت الخدمة (T2)، سؤال استعمال لا عدّ تقدم: الخدمة لمن يريد وخارج النسبة أصلًا
export const serviceUsed = (st) => (st?.items || []).some((it) => it.status === 'done' || (it.activity?.sessions || []).some((x) => x.status !== 'cancelled' && x.status !== 'no_show'));

// مجموعة «تسير معًا» التي فيها المرحلة idx من رحلة المشارك (withGroups على قواعد رحلته نفسها، بعد خطة دفعته)،
// ومرحلة لا تسير مع غيرها مجموعة وحدها
export function groupAt(journey, idx) {
  const list = journey || [];
  const s = list[idx];
  if (!s) return [];
  return withGroups(list).find((g) => g.includes(s)) || [s];
}

/**
 * المرحلة الحالية للمشارك (R3b، التوازي 2): قيمة واحدة تقرؤها الخريطة والتذكير وشاشة الرحلة، فلا يختلف ما يراه المشارك
 * عما يُعدّ عليه في الخريطة. الموضع (stage) من positionOf كما كان، والجارية معه (stages) مراحل مجموعته «تسير معًا»
 * النشطة الآن بترتيب الرحلة، أولها الموضع أو ما يسبقه في المجموعة. start: فهرس أول المجموعة، ومنه يوم الدخول.
 * بلا توازٍ: stages مرحلة واحدة هي الموضع، فلا يتغير شيء لبرنامج بلا «تسير مع»
 * @param {any[]} journey @returns {{ idx: number, start: number, stage: any, stages: any[], group: any[], together: boolean }}
 */
export function currentStages(journey, now = new Date()) {
  const list = journey || [];
  const idx = positionOf(list, now);
  if (idx < 0) return { idx: -1, start: -1, stage: null, stages: [], group: [], together: false };
  const stage = list[idx];
  const group = groupAt(list, idx);
  const stages = group.filter((s) => s === stage || s.status === 'active');
  return { idx, start: list.indexOf(group[0]), stage, stages, group, together: stages.length > 1 };
}

// ── «أين هو» عند الخبير ومنسق الجهة (التوازي 2 خارج الخريطة، بعد R3b) ──
// القيمة نفسها التي يراها المشارك في رحلته (currentStages)، فلا يسمي الخبير أو المنسق مرحلة واحدة لمن يسير في مرحلتين معًا.
// المسار المستمر (T1) والخدمة (T2) ليسا موضعًا: يُذكران بجانبه لا مكانه
const isSide = (s) => s.lane === 'track' || s.lane === 'service' || planTrack(s) || planService(s);
const andAr = (list) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join('، ')} و${list.at(-1)}`);
/** @param {any[]} journey رحلة المشارك كما يراها (journeyFor)
 * @returns {{ stage: string | null, stages: string[], together: boolean, tracks: string[], label: string }} */
export function stageNow(journey) {
  const list = journey || [];
  const cur = currentStages(list);
  const stages = cur.stages.map((s) => s.title_ar);
  const tracks = journeyTracks(list).filter((s) => s.status === 'active').map((s) => s.title_ar);
  const stage = !stages.length ? null : stages.length === 1 ? stages[0] : `${andAr(stages)} معًا`;
  const label = !stages.length ? '' : stages.length === 1 ? `المرحلة الحالية: ${stages[0]}`
    : `${stages.length === 2 ? 'المرحلتان الحاليتان تسيران' : 'المراحل الحالية تسير'} معًا: ${andAr(stages)}`;
  return { stage, stages, together: cur.together, tracks, label };
}
/** الرحلة كتلًا بترتيبها كما يراها المشارك: مرحلة وحدها، أو مراحل «تسير معًا» كتلة واحدة، ثم المسارات المستمرة والخدمات
 * @param {any[]} journey @returns {{ blocks: { key: string, together: boolean, stages: any[] }[], tracks: any[], services: any[] }} */
export function journeyBlocks(journey) {
  const list = journey || [];
  const blocks = withGroups(list.filter((s) => !isSide(s))).map((g) => ({ key: g[0].key, together: g.length > 1, stages: g }));
  return { blocks, tracks: journeyTracks(list), services: journeyServices(list).map((s) => ({ ...s, used: serviceUsed(s) })) };
}

// متى دخل مرحلته: أحدث تاريخ إتمام معروف لما قبلها (بنود الرحلة، وإتمام الملف والقياس والاعتماد)، وإلا تسجيله.
// المراحل التي «تسير معًا» دخلها معًا: ما قبل أول مجموعتها وحده يُحسب، فإتمام مرحلة تسير معها لا يجعله «دخل للتو» (R3b)
// at: من أين تُقرأ لحظة البند. الافتراضي تاريخ إتمامه في صفه كما كان، و«المتابعة» تمرر momentOf (اللحظة المعلَّمة من جدول
// البند نفسه، cohort-changes.js) لسطر «دخلوا مرحلة» وحده
export function stageEntry(journey, idx, dates = [], at = (it) => it.completed_at) {
  let best = null;
  const take = (d) => { if (d && (!best || String(d) > String(best))) best = d; };
  const group = groupAt(journey, idx);
  const start = group.length ? journey.indexOf(group[0]) : idx;
  for (const s of journey.slice(0, Math.max(0, start))) for (const it of s.items || []) take(at(it));
  if (start > 0) dates.forEach(take);
  return best;
}

const datedStage = (cohort, w, plan, days) => !!w && !cohort?.is_default && (days > 0 || plan?.source === 'pinned');
/** آخر يوم في موعد مرحلة: نهاية نافذتها (أو دخوله ومدتها بلا تاريخ)، والتمديد له بدلها إن كان أبعد (effectiveDue)، ثم المهلة. null بلا موعد.
 * تقرؤه الخريطة وصفحة الموظف عند جهته، فلا يتأخر في واحدة دون الأخرى
 * @param {{ cohort: any, window?: any, plan?: any, days?: number, entry: any, ext?: any }} o */
export function lastDayOf({ cohort, window: w, plan, days = Number(plan?.days) || 0, entry, ext = null }) {
  if (datedStage(cohort, w, plan, days)) return addDays(effectiveDue(w.to, ext), STAGE_GRACE_DAYS);
  return days > 0 ? addDays(effectiveDue(addDays(isoDay(entry), days), ext), STAGE_GRACE_DAYS) : null;
}

// البند الذي يقف عنده في مرحلته: أول بند يُعد لم يكتمل. الاختياري لا يوقف أحدًا فلا يُسمى «ما ينقصه» ولا يُنسب إليه دور
// (optional.js). يقرؤه «ما ينقصه» و«على من الدور» معًا
// وفي السبرنت ما بيده الآن قبل ما سلّمه وينتظر مراجعته، فلا يُذكَّر بما سلّمه وبعده عمل
const needItem = (stage, skip = null) => {
  const left = countedItems(stage?.items).filter((x) => x.status !== 'done' && !skip?.(x));
  return (stage?.sprint && left.find((x) => itemState(x) === 'todo')) || left[0] || null;
};
// ما ينقصه الآن: أول بند إلزامي لم يكتمل في مرحلته، بنصه كما يراه المشارك
// skip: بنود يتخطاها التذكير (coachingHeld)، والمتابعة لا تمررها فتبقى تسمي ما ينتظره وعلى من الدور
/** @param {any} stage @param {((item: any) => boolean) | null} [skip] */
export function needsOf(stage, skip = null) {
  if (!stage) return null;
  if (stage.status === 'locked') return stage.lock_reason || 'بانتظار فتح المرحلة';
  const it = needItem(stage, skip);
  return it ? renderJourneyText(it.title_ar, { reqs: stage.items }) : null;
}

// ── «على من الدور» (تصور تشغيل الدفعة 2026-11-19، المرحلة 1) ──
// يُبنى فوق needsOf: البند نفسه الذي يسميه «ما ينقصه»، وحالته كما في رحلة المشارك. قاعدة الصدق: ما لا يُستنتج من حالة
// البند يبقى none («غير محدد») بلا تخمين. لا حالة هنا تدل على الجهة (الدفع والرعاية خارج الرحلة)، فلا قيمة «على الجهة».
//   participant  عليه: بند يكمله المشارك بنفسه ولم يسلّمه، أو جلسة توجيه لم يحجزها
//   admin        عليك: تسليم ينتظر المراجعة، اعتماد المسار، مرحلة يفتحها الفريق أو يعتمد اكتمالها، جلسة توجيه انتهت بلا
//                تأكيد حضور، ونشاط حضور بلا جلسة قادمة له
//   expert       على الخبير: لقاء يسجله المستشار (kind: meeting)
//   schedule     على موعد: مرحلة تُفتح بتاريخ، أو جلسة قادمة لم تُعقد بعد
//   none         غير محدد
export const TURNS = Object.freeze(['participant', 'admin', 'expert', 'schedule', 'none']);
export const TURN_AR = Object.freeze({ participant: 'عليه', admin: 'عليك', expert: 'على الخبير', schedule: 'على موعد', none: 'غير محدد' });
const turn = (t, why = null) => ({ turn: t, why });
const timeOf = (d) => (d ? new Date(d).getTime() : NaN);
function itemTurn(it, stage, now) {
  // استبانة تنتظر أول حضور (gateSurveys): دورها دور بند الحضور في مرحلتها
  if (it.waits) {
    const attend = (stage.items || []).filter((x) => x.kind === 'workshop' && x !== it && countsItem(x));
    const open = attend.find((x) => x.status !== 'done') || attend[0];
    return open ? itemTurn(open, stage, now) : turn('none');
  }
  const act = it.activity || null;
  // محتوى يُفتح بعد اعتماد المسار (منهج، نموذج، فصول الوثيقة): لا يُعرف من البند أسلّم القياس أم لا
  if (act?.locked) return turn('none');
  const owner = ownerOf(it);
  if (owner === 'system') return AUTO_TURN[it.code] ? turn(AUTO_TURN[it.code], AUTO_TURN[it.code] === 'admin' ? 'اعتماد المسار' : null) : turn('none');
  if (it.kind === 'workshop') {
    if (!act) return turn('none');
    const gap = attendanceGap(it, new Date(now));
    return gap ? turn('admin', GAP_AR[gap.kind]) : turn('schedule', 'جلسة قادمة');
  }
  if (it.kind === 'coaching') {
    if (!act) return turn('none');
    const live = liveSessions(it);
    if (live.some((x) => x.awaiting)) return turn('admin', 'جلسة تنتظر تأكيد الحضور');
    if (live.length) return turn('schedule', 'جلسة محجوزة');
    if (!act.can_book) return turn('none');
    // بلا رابط حجز ولا اتصال فوري لا يملك المشارك ما يفعله: الدور على الفريق ليحدد الموعد، ومهلته مهلة البند (sla في الطابور)
    if (!coachPath(it, now)) return turn('admin', 'جلسة بلا رابط حجز تنتظر موعدًا');
    return turn('participant', 'لم يحجز جلسته');
  }
  if (owner === 'expert') return turn('expert', 'لقاء يسجله المستشار');
  if (it.kind === 'model') return act?.status === 'submitted' ? turn('admin', REVIEW_WHY) : act ? turn('participant') : turn('none');
  if (it.kind === 'capstone') {
    if (!act) return turn('none');
    if (act.sections) return turn('participant');
    if (act.status === 'submitted') return turn('admin', REVIEW_WHY);
    return !act.status || act.status === 'draft' || act.status === 'returned' ? turn('participant') : turn('none');
  }
  // قراءة ومشاهدة ومنهج وأداة مختبر واستبانة وبند يدوي (رفع، نموذج، تدريب): عليه، إلا ما سلّمه وينتظر المراجعة
  if (it.status === 'submitted') return turn('admin', REVIEW_WHY);
  return turn('participant');
}
/** على من الدور في مرحلة المشارك الحالية @param {any} stage مرحلة من رحلته @param {any} [today]
 * @returns {{ turn: 'participant'|'admin'|'expert'|'schedule'|'none', why: string|null }} */
export function turnOf(stage, today = new Date()) {
  if (!stage) return turn('none');
  const r = stageRules(stage);
  if (stage.status === 'locked') {
    if (r.unlock === 'approval') return turn('admin', 'مرحلة يفتحها الفريق');
    if (r.unlock === 'day') return turn('schedule', 'موعد فتح المرحلة');
    return turn('none');
  }
  // مرحلة تكتمل باعتماد الفريق واكتملت بنودها الإلزامية: الدور على الإدارة ولو بقي فيها بند اختياري
  if (r.complete === 'approval' && !countedItems(stage.items).some((x) => x.status !== 'done')) return turn('admin', 'اعتماد اكتمال المرحلة');
  const it = needItem(stage);
  return it ? itemTurn(it, stage, new Date(today).getTime()) : turn('none');
}

/** التوازي والمسار المستمر في الخريطة كما يرسمهما الخط وتبويب «الرحلة» (withGroups على قواعد التعريف بعد خطة الدفعة):
 * together لكل مرحلة في مجموعة «تسير معًا» مفتاح أولها، وtracks مفاتيح المسارات. يضيفه مستدعيا journeyMap (لوحة الجهة وملف
 * الدفعة) في journey_map.lanes بجانب مخرجها، فلا يتغير مخرج journeyMap نفسه (journey-legacy) ولا يُحسب التوازي في الواجهة
 * @param {any[]} stages مراحل التعريف الظاهرة بترتيبها @returns {{ together: Record<string, string>, tracks: string[] }} */
export function mapLanes(stages) {
  const together = {};
  for (const g of withGroups(stages || [])) if (g.length > 1) for (const x of g) together[x.key] = g[0].key;
  return { together, tracks: (stages || []).filter((s) => planTrack(s)).map((s) => s.key) };
}

// people: [{ id, name, status, created_at, journey, milestones, dates }]
// المنسحب والموقوف خارج الرحلة (inProgram): لا يُعدّ فيها ولا يقف عند مرحلة ولا يتأخر عنها
// off: مراحل موقوفة لهذه الدفعة (R2b، stages_off من تعريفها): خارج الحساب، وتُرجع في مكانها بعلامة off وأعداد صفرية
// roster (تبويب «المتابعة» في ملف الدفعة، تصور تشغيل الدفعة 2026-11-19): صف لكل عضو في members من الحلقة نفسها التي
// تعدّ الخريطة، فعدد «هنا» في كل مرحلة هو عدد الصفوف التي فيها مفتاحها دائمًا (rosterAgrees). بدونه لا يتغير المخرج حرفًا
/** @param {{ stages: any[], people: any[], cohort?: any, program?: any, today?: any, list?: boolean, activity?: boolean, off?: any[], roster?: boolean, planner?: ((stages: any[], cohort: any) => any) | null }} o
 * planner: مخطط تواريخ بديل لمراحل لا تحمل خطتها وحدها (محطات الجهة في org-journey.js)، وإلا خطة الدفعة */
export function journeyMap({ stages, people: all, cohort = null, program = null, today = new Date(), list = false, activity = false, off = [], roster = false, planner = null }) {
  const people = all.filter((p) => inProgram(p.status));
  const keys = stages.map((s) => s.key);
  // خطة الدفعة (cohortPlan): النوافذ والمدة الفعلية لكل مرحلة (مدة الدفعة الخاصة أو مدة النسخة)، فلا تُقرأ duration_days خامًا
  // ومن انضم متأخرًا نوافذه كما يراها في رحلته (participantWindows): السبرنت ويوم الختام في موعدهما المشترك
  const planFor = planner || ((list, c) => (c === cohort ? cohortPlan(list, c) : { ...cohortPlan(list, c), windows: participantWindows(list, cohort || {}, c) }));
  const cohortPlanned = planFor(stages, cohort || {});
  // خطة كل مشارك من يوم انضمامه إن انضم بعد بداية الدفعة (personalCohort)، فتأخره من موعده هو. تُحسب مرة لكل يوم انضمام.
  // صفوف الخريطة (out) ونوافذها بعد الحلقة على خطة الدفعة نفسها
  const plans = new Map();
  const planOf = (p) => {
    const c = personalCohort(cohort || {}, p.joined_at || p.created_at || null);
    const k = c?.starts_on || '';
    if (c === cohort || !k) return cohortPlanned;
    if (!plans.has(k)) plans.set(k, planFor(stages, c));
    return plans.get(k);
  };
  let plan = cohortPlanned;
  let windows = plan.windows;
  const daysOf = (s) => plan.byKey[s.key]?.days ?? (Number(s.duration_days) || 0);
  const t = isoDay(today);
  const acc = Object.fromEntries(stages.map((s) => [s.key, { here: 0, done: 0, late: 0, used: 0, of: 0, rows: [], reasons: new Map() }]));
  const ms = new Map();
  let finished = 0;
  // من تأخر في أي مرحلة جارية له يُعدّ مرة واحدة في الإجمالي، ومن يقف في مراحل تسير معًا يُعدّ مرة واحدة في محوره
  const latePeople = new Set();
  const herePhase = new Map();
  // من يقف في مرحلتين تسيران معًا يُعدّ في مجموعتهما مرة واحدة (here_by_group بمفتاح أول المجموعة)، فمجموع ما تعرضه
  // الخريطة لكل محور يساوي عدد من فيه (here_by_phase) ولا يتكرر الشخص
  const togetherOf = mapLanes(stages).together;
  const hereGroup = new Map(), lateGroup = new Map();
  const members = [];
  const titleOf = (k) => stages[keys.indexOf(k)]?.title_ar || k;
  // لحظة انقضاء مهلة مرحلة مؤرخة على جدول الدفعة (غداة نهاية نافذتها والمهلة)، أو null لما لا موعد له
  // وتمديد المرحلة لهذا المشارك (due_ext من بند رحلته، participant_due_extensions) يُقدَّم إن كان أبعد (effectiveDue)
  const dueOf = (k, ext = null) => {
    const s = stages[keys.indexOf(k)], w = s && windows[s.key];
    return w && !cohort?.is_default && (daysOf(s) > 0 || plan.byKey[s.key]?.source === 'pinned') ? `${addDays(effectiveDue(w.to, ext), STAGE_GRACE_DAYS + 1)}T00:00:00.000Z` : null;
  };
  for (const p of people) {
    plan = planOf(p);
    windows = plan.windows;
    const mem = roster ? { id: p.id, name: p.name, status: p.status, state: 'ontime', stage_keys: [], track_keys: [], late_keys: [], stage: null, tracks: [], days: null, late: false,
      needs: null, turn: 'none', why: null, turns: [], stuck: [], progress: p.progress ?? null, services: [] } : null;
    const j = (p.journey || []).filter((s) => keys.includes(s.key));
    // المرحلة الحالية (currentStages): الموضع ومعه ما يسير معه نشطًا، فيُعدّ «هنا» في كل منها كما يراها في رحلته
    const cur = currentStages(j, new Date(today));
    const key = cur.stage ? cur.stage.key : null;
    if (!key) finished += 1;
    const startPos = key ? keys.indexOf(j[cur.start].key) : keys.length;
    // المسار المستمر (T1) يُعد بحالته عليه لا بموضعه: «هنا» ما دام جاريًا، و«تجاوزه» إن اكتمل
    const trackKeys = new Set(journeyTracks(j).map((s) => s.key));
    // والخدمة (T2): مؤشر استخدام لا حالة. «استفاد N من M» بدل «هنا» و«تجاوزها»
    const serviceKeys = new Set(journeyServices(j).map((s) => s.key));
    for (const st of j.filter((x) => serviceKeys.has(x.key))) {
      acc[st.key].of += 1;
      const used = serviceUsed(st);
      if (used) acc[st.key].used += 1;
      if (mem) mem.services.push({ key: st.key, used });
    }
    // سبرنت لا يتلقاه المشارك (rules.sprint.for) ليس مما تجاوزه: يُعد لمن يتلقاه وحده
    const gets = new Set(j.map((s) => s.key));
    for (const s of stages) if (isSprint(s) && gets.has(s.key)) acc[s.key].of += 1;
    for (let i = 0; i < startPos; i++) if ((!isSprint(stages[i]) || gets.has(keys[i])) && !trackKeys.has(keys[i]) && !serviceKeys.has(keys[i])) acc[keys[i]].done += 1;
    for (const st of j.filter((x) => trackKeys.has(x.key))) {
      if (st.status === 'done') acc[st.key].done += 1;
      else if (st.status === 'active') { acc[st.key].here += 1; if (mem) { mem.track_keys.push(st.key); mem.tracks.push(titleOf(st.key)); } }
    }
    if (key) {
      const hereKeys = new Set(cur.stages.map((s) => s.key));
      // باقي مجموعته: ما سبق موضعه منها تجاوزه (كما كان كل ما قبل الموضع)، وما بعده يُعدّ متجاوزًا إن اكتمل
      for (const g of cur.group) if (!hereKeys.has(g.key) && (j.indexOf(g) < cur.idx || g.status === 'done')) acc[g.key].done += 1;
      const entry = stageEntry(j, cur.idx, p.dates || []) || p.created_at || null;
      const days = entry ? Math.max(0, daysBetween(isoDay(entry), t)) : 0;
      const phases = new Set();
      // لحظة دخوله موضعه بلحظات البنود المعلَّمة من جداولها (momentOf)، لسطر «دخلوا مرحلة» و«صاروا متأخرين» في «منذ آخر زيارة».
      // أول مرحلة ليست دخولًا. وأيام المكوث والتأخر نفسه يبقيان على حسابهما كما في لوحة الجهة
      const enteredAt = mem && cur.start > 0 ? stageEntry(j, cur.idx, p.dates || [], momentOf) : null;
      // في أول مرحلة: لحظة انضمامه، فمن انضم ومهلتها منقضية صار متأخرًا لحظة انضم لا قبل أن يكون عضوًا
      const sinceHere = enteredAt || (cur.start > 0 ? null : p.joined_at || p.created_at || null);
      const lateFrom = [];
      const lateHere = new Set();
      for (const st of cur.stages) {
        const s = stages[keys.indexOf(st.key)];
        const a = acc[st.key];
        a.here += 1;
        phases.add(s.phase || 'qualification');
        const d = daysOf(s);
        // «متأخر» من نافذة الدفعة (R0 «تاريخ واحد»): من تجاوز اليوم نهاية نافذة مرحلته بعد مهلة السماح، أيًا كان يوم دخوله.
        // نافذة بلا مدة ولا جدول مكتوب لا تُعدّ موعدًا. وبلا بداية للدفعة (الدفعة المفتوحة) يبقى الحساب من دخوله بالمدة
        // والدفعة المفتوحة (is_default) مددها نسبية من الدخول ولو كان لها starts_on (القرار 21)، فتبقى على الحساب بالمدة
        const dated = datedStage(cohort, windows[s.key], plan.byKey[s.key], d);
        const lastDay = lastDayOf({ cohort, window: windows[s.key], plan: plan.byKey[s.key], days: d, entry: entry || t, ext: st.due_ext });
        const late = lastDay ? t > lastDay : false;
        if (late) { a.late += 1; latePeople.add(p.id); lateHere.add(st.key); }
        // متى بدأ تأخره في هذه المرحلة: غداة انقضاء المهلة (بيوم UTC كما يُحسب التأخر)، أو لحظة دخوله إن دخلها وموعدها منقضٍ
        if (late && mem) {
          const due = `${addDays(lastDay, 1)}T00:00:00.000Z`;
          lateFrom.push(dated && sinceHere && timeOf(sinceHere) > timeOf(due) ? lateChain(j, cur.start, sinceHere, p, dueOf) : due);
        }
        const needs = needsOf(st);
        if (needs) a.reasons.set(needs, (a.reasons.get(needs) || 0) + 1);
        a.rows.push({ id: p.id, name: p.name, days, late, needs: activity ? needs : null });
        if (mem) {
          mem.stage_keys.push(st.key);
          if (late) mem.late_keys.push(st.key);
          mem.stuck.push({ key: st.key, title: titleOf(st.key), needs: activity ? needs : null, ...turnOf(st, today) });
        }
      }
      for (const ph of phases) herePhase.set(ph, (herePhase.get(ph) || 0) + 1);
      const heads = new Set(cur.stages.map((x) => togetherOf[x.key]).filter(Boolean));
      for (const h of heads) {
        hereGroup.set(h, (hereGroup.get(h) || 0) + 1);
        if (cur.stages.some((x) => togetherOf[x.key] === h && lateHere.has(x.key))) lateGroup.set(h, (lateGroup.get(h) || 0) + 1);
      }
      if (mem) {
        // الصف يحمل موضعه (أول ما في stuck من مرحلة الموضع نفسها)، ومن يسير في مرحلتين معًا تُسمى مرحلتاه ودور كل منهما
        const at = mem.stuck.find((x) => x.key === key) || mem.stuck[0];
        const titles = mem.stuck.map((x) => x.title);
        // «منذ» في الصف من لحظة دخوله المعلَّمة إن عُرفت، فلا يقول الصف «منذ 26 يومًا» لمن يقول الشريط إنه دخل أمس. التأخر وأعداد
        // الخريطة على حسابها كما هي
        Object.assign(mem, { days: enteredAt ? Math.max(0, daysBetween(isoDay(enteredAt), t)) : days, late: mem.late_keys.length > 0, needs: at?.needs ?? null, turn: at?.turn || 'none', why: at?.why || null,
          stage: titles.length < 2 ? titles[0] || null : `${andAr(titles)} معًا`,
          state: mem.late_keys.length ? 'late' : phases.has('admission') ? 'onboarding' : 'ontime',
          entered_at: enteredAt, late_since: lateFrom.length ? lateFrom.sort((x, y) => timeOf(x) - timeOf(y))[0] : null });
        // سبرنت سلّمه ومضى عنه وبقيت فيه جلسة لم يُحدد موعدها: الدور فيها على الفريق، فتبقى في «ينتظرونني» حتى تُحجز.
        // وموضعه وأعداد الخريطة كما هي
        const now = new Date(today);
        for (const st of j.filter((x) => x.sprint && x.status === 'active' && !hereKeys.has(x.key))) {
          const it = countedItems(st.items).find((x) => unscheduledCoaching(x, now));
          if (it) mem.stuck.push({ key: st.key, title: titleOf(st.key), needs: activity ? renderJourneyText(it.title_ar, { reqs: st.items }) : null, ...itemTurn(it, st, now.getTime()) });
        }
        mem.turns = [...new Set(mem.stuck.map((x) => x.turn))];
      }
    } else if (mem) mem.state = 'finished';
    if (mem) { Object.assign(mem, memberActivity(j, today), changeFacts(j, { now: new Date(today).getTime() }), { joined_at: p.joined_at || p.created_at || null }); members.push(mem); }
    for (const m of p.milestones || []) {
      const x = ms.get(m.id) || { id: m.id, title: m.title_ar, due: m.due || null, done: 0, late: 0, sort: m.sort ?? 0 };
      if (m.done) x.done += 1;
      if (m.status === 'late') x.late += 1;
      if (!x.due && m.due) x.due = m.due;
      ms.set(m.id, x);
    }
  }
  plan = cohortPlanned;
  windows = plan.windows;
  const out = stages.map((s) => {
    const a = acc[s.key];
    const row = { key: s.key, title: s.title_ar, phase: s.phase || 'qualification', duration_days: daysOf(s),
      here: a.here, done: a.done, late: a.late, window: windows[s.key] || null, ...(isSprint(s) ? { of: a.of } : {}) };

    // الأسماء لصلاحية «القائمة» وحدها، الأطول مكوثًا أولًا. وبدونها أسباب مجمّعة بلا أسماء (أكثرها أولًا)
    if (list) row.people = a.rows.sort((x, y) => y.days - x.days || String(x.name).localeCompare(String(y.name), 'ar'));
    else row.reasons = [...a.reasons].map(([text, count]) => ({ text, count })).sort((x, y) => y.count - x.count).slice(0, 5);
    // الخدمة (T2): مؤشر الاستخدام وحده، فلا تُرسم حالة ولا عنق زجاجة. برنامج بلا خدمة لا يتغير صفه
    if (planService(s)) return { ...row, service: true, used: a.used, of: a.of, usage_ar: `استفاد ${a.used} من ${a.of}` };
    return row;
  });
  // الموقوفة في مكانها بترتيب المراحل، بلا أعداد ولا نافذة، فلا تُحسب في عنق الزجاجة ولا في «تجاوزوها»
  const sortOf = (s) => Number(s.sort ?? 0);
  for (const s of (off || []).filter((x) => x && !keys.includes(x.key))) {
    const row = { key: s.key, title: s.title_ar || s.key, phase: s.phase || 'qualification', duration_days: 0, here: 0, done: 0, late: 0, window: null, off: true };
    if (list) row.people = []; else row.reasons = [];
    // الخدمة الموقوفة (T2) تبقى في «الخدمات» بعلامة off، لا محطة موقوفة على المسار
    if (planService(s)) Object.assign(row, { service: true, used: 0, of: 0, usage_ar: '' });
    const at = stages.findIndex((x) => sortOf(x) > sortOf(s));
    const idx = at < 0 ? out.length : out.findIndex((x) => x.key === stages[at].key);
    out.splice(idx < 0 ? out.length : idx, 0, row);
  }
  if (roster) {
    // «لم يحضر آخر ورشة»: آخر جلسة انتهت بين جلسات الأعضاء كلهم، ومن كانت من جلساته ولم يحضرها
    const last = members.flatMap((x) => x.sessions).filter((x) => x.ended).sort((a, b) => String(b.ends_at).localeCompare(String(a.ends_at)))[0] || null;
    for (const x of members) {
      x.missed_last = !!last && x.sessions.some((y) => y.id === last.id && !y.attended);
      delete x.sessions;
    }
    // المنسحب والموقوف خارج الرحلة: صف بلا مرحلة ولا تأخر، فلا يدخل عدًّا في الخريطة
    for (const p of all.filter((x) => !inProgram(x.status))) {
      members.push({ id: p.id, name: p.name, status: p.status, state: 'out', stage_keys: [], track_keys: [], late_keys: [], stage: null, tracks: [], days: null, late: false,
        needs: null, turn: 'none', why: null, turns: [], stuck: [], progress: p.progress ?? null, services: [], attendance: null, consult: null, missed_last: false,
        entered_at: null, late_since: null, done_at: [], waiting: [], finished_at: null, ws: [], joined_at: p.joined_at || p.created_at || null });
    }
  }
  const peak = out.reduce((b, s) => (s.here > (b?.here || 0) || (s.here === b?.here && s.late > b.late) ? s : b), null);
  return {
    program: program ? { name: program.name } : null,
    // موقع الدفعة على جدولها اليوم: today_stage قيمة واحدة (أول الجارية)، وtoday_stages كل ما يسير اليوم معًا (R3b)
    cohort: cohort ? { name: cohort.name, starts_on: cohort.starts_on || null, is_default: !!cohort.is_default, today_stage: todayStage(stages, windows, today), today_stages: todayStages(stages, windows, today) } : null,
    totals: { total: people.length, finished, late: latePeople.size, not_started: 0 },
    // من يقف الآن في كل محور، كل شخص مرة واحدة ولو وقف في مرحلتين تسيران معًا
    here_by_phase: Object.fromEntries(herePhase),
    // برنامج بلا مراحل متوازية لا يتغير مخرجه حرفًا (لقطة المتتابع)
    ...(Object.keys(togetherOf).length ? { here_by_group: Object.fromEntries(hereGroup), late_by_group: Object.fromEntries(lateGroup) } : {}),
    bottleneck: peak && peak.here > 0 ? { stage: peak.key } : null,
    stages: out,
    milestones: [...ms.values()].sort((a, b) => String(a.due || '9999').localeCompare(String(b.due || '9999')) || a.sort - b.sort)
      .map(({ sort, ...m }) => m),
    ...(roster ? { members } : {}),
  };
}

// «صار متأخرًا» لمن دخل مرحلة وموعدها منقضٍ: إن كان متأخرًا في ما قبلها حين غادره فتأخره متصل، وبدايته بداية ذاك (وهكذا
// رجوعًا)، فلا يُعدّ «متأخرًا جديدًا» من انتقل وهو متأخر. وإن لم يكن متأخرًا قبلها فبداية تأخره لحظة دخوله
function lateChain(journey, start, entered, p, dueOf) {
  let since = entered, at = start;
  while (at > 0) {
    // ما قبل مجموعته من المراحل المتتابعة (لا مسار مستمر ولا خدمة)
    let prev = at - 1;
    while (prev >= 0 && isSide(journey[prev])) prev -= 1;
    if (prev < 0) break;
    const group = groupAt(journey, prev);
    const first = journey.indexOf(group[0]);
    const due = group.map((s) => dueOf(s.key, s.due_ext)).filter(Boolean).sort()[0] || null;
    if (!due || timeOf(due) >= timeOf(since)) break;
    const prevEntry = (first > 0 ? stageEntry(journey, prev, p.dates || [], momentOf) : null) || p.joined_at || p.created_at || null;
    since = prevEntry && timeOf(prevEntry) > timeOf(due) ? prevEntry : due;
    if (since === due || first <= 0) break;
    at = first;
  }
  return since;
}

// حضور العضو واستشارته من بنود رحلته نفسها (activity من evidenceFor)، بلا قراءة ثانية:
// attendance «حضر 2 من 3» من جلسات الحضور التي بدأت (وما حضره منها)، وconsult «استفاد 1 من 2» حضر ومحجوز من الحد (coachingStatus)
function memberActivity(journey, today) {
  const now = new Date(today).getTime();
  const sessions = [];
  let coach = null;
  for (const st of journey) for (const it of st.items || []) {
    const act = it.activity;
    if (!act) continue;
    // الاختياري خارج «حضر 2 من 3» و«لم يحضروا آخر ورشة»: نشاط الحضور الاختياري كله، والورشة الاختيارية وحدها (optional.js).
    // و«استفاد N من M» عدّاد رصيد الخدمة لا عدّ تقدم، فيبقى لكل نشاط توجيه كما كان
    if (it.kind === 'workshop' && countsItem(it)) {
      for (const x of countedSessions(act.sessions)) {
        const started = !x.undated && timeOf(x.starts_at) <= now;
        if (started || x.attended) sessions.push({ id: x.id, ends_at: x.ends_at || null, attended: !!x.attended, ended: !x.undated && timeOf(x.ends_at) <= now });
      }
    }
    if (it.kind === 'coaching') {
      const open = (act.sessions || []).filter((x) => x.status === 'booked' || x.status === 'requested').length;
      coach = { used: (coach?.used || 0) + (act.used ?? (Number(act.count) || 0) + open - (Number(act.off) || 0)), max: (coach?.max || 0) + (act.max ?? (Number(act.total) || 0)) };
    }
  }
  const hasWorkshop = journey.some((st) => (st.items || []).some((it) => it.kind === 'workshop' && it.activity && countsItem(it)));
  return { attendance: hasWorkshop ? { count: sessions.filter((x) => x.attended).length, total: sessions.length } : null, consult: coach, sessions };
}

/** هل تطابق صفوف الأعضاء أعداد الخريطة: «هنا» و«متأخر» لكل مرحلة، واستخدام كل خدمة، والإجماليات. يقرؤها الاختبار، والخادم يسجل
 * الاختلاف إن وقع (لا يقع ما دام الاثنان من حلقة واحدة) @param {any} map مخرج journeyMap بـroster @returns {string[]} الاختلافات */
export function rosterAgrees(map) {
  const rows = map?.members || [];
  const inside = rows.filter((x) => x.state !== 'out');
  const bad = [];
  for (const s of map?.stages || []) {
    if (s.off) continue;
    if (s.service) {
      const mine = inside.flatMap((x) => x.services.filter((y) => y.key === s.key));
      if (mine.length !== s.of || mine.filter((y) => y.used).length !== s.used) bad.push(`${s.key}: خدمة`);
      continue;
    }
    const here = inside.filter((x) => x.stage_keys.includes(s.key) || x.track_keys.includes(s.key)).length;
    const late = inside.filter((x) => x.late_keys.includes(s.key)).length;
    if (here !== s.here) bad.push(`${s.key}: هنا ${s.here} والصفوف ${here}`);
    if (late !== s.late) bad.push(`${s.key}: متأخر ${s.late} والصفوف ${late}`);
  }
  const t = map?.totals || {};
  if (inside.length !== t.total) bad.push(`الإجمالي ${t.total} والصفوف ${inside.length}`);
  if (inside.filter((x) => x.state === 'finished').length !== t.finished) bad.push('أنهوا الرحلة');
  if (inside.filter((x) => x.late).length !== t.late) bad.push('المتأخرون');
  return bad;
}

// خريطة المنسق لكل دفعة حالية للجهة (تصور المرحلة 4، م5): orgCohorts (مفتوحة أو جارية، ومعها الاستقبال)، والأعضاء بإلحاقهم
// القائم لا بجهتهم، والدفعة بلا أعضاء من الجهة لا خريطة لها، ومن إلحاقه في دفعة غير حالية يظهر في خريطة دفعته بعدها. الأكبر عددًا أولًا فهي الافتراضية في المحوّل (القرار 6)
/** @param {{ cohorts?: any[], orgId?: string|null, ids?: string[], enrollments?: any[] }} w */
export function orgMapCohorts({ cohorts = [], orgId = null, ids = [], enrollments = [] } = {}) {
  const mine = new Set(ids || []);
  const of = new Map();
  for (const e of enrollments || []) if (e.status !== 'withdrawn' && mine.has(e.participant_id)) of.set(e.participant_id, e.cohort_id);
  const current = orgCohorts(cohorts, orgId);
  const groups = current
    .map((cohort, order) => ({ cohort, order, ids: (ids || []).filter((id) => of.get(id) === cohort.id) }))
    .filter((x) => x.ids.length)
    .sort((a, b) => b.ids.length - a.ids.length || a.order - b.order)
    .map(({ cohort, ids: m }) => ({ cohort, ids: m }));
  // لا يسقط عضو من خرائط منسقه: من إلحاقه في دفعة غير حالية (مغلقة للجهة أو العامة) يظهر في خريطة دفعته بعد الحالية
  const shown = new Set(current.map((c) => c.id));
  const byId = new Map((cohorts || []).map((c) => [c.id, c]));
  const rest = new Map();
  for (const id of ids || []) {
    const cid = of.get(id);
    if (!cid || shown.has(cid) || !byId.has(cid)) continue;
    if (!rest.has(cid)) rest.set(cid, []);
    rest.get(cid).push(id);
  }
  return [...groups, ...[...rest].map(([cid, m]) => ({ cohort: byId.get(cid), ids: m })).sort((a, b) => b.ids.length - a.ids.length)];
}
