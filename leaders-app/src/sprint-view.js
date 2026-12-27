// ════════════════════════════════════════════════════════════════
// رحلة السبرنتات كما يراها المشارك: دوال صرفة، والرسم في screens/SprintHome.jsx
// ════════════════════════════════════════════════════════════════
// كل ما هنا من الرحلة المبنية على الخادم: رقم السبرنت وعدده واسم وحدته وسؤاله (stage.sprint)، وبنوده وتواريخه. لا عدد ولا اسم
// ولا «سبرنت» مثبت: الوحدة يسميها البرنامج. رحلة بلا سبرنتات لا تصل إلى أي دالة هنا (isSprintJourney).
//
// ثلاث قواعد تُقرأ في كل الشاشة:
//   • رقم واحد: «سبرنت 2 من 5». ولا يظهر العدد قبل أن تُفتح الرحلة، لأن ما يتلقاه لم يُحسب بعد. وapproved في الدوال: فُتحت الرحلة بمستوى معتمد أو مبدئي.
//   • الأقدم الذي بقي فيه عمل يقود، ولو فُتح ما بعده بتاريخه. وما بعده يُعرض مفتوحًا بلا لوم.
//   • الإتمام عند تسليم المشارك لا عند اعتماد غيره: ما ينتظر مستشاره لا يُطلب منه.
import { countAr, PHASE_AR } from '../../supabase/functions/leaders-api/labels.js';
import { bookedCoaching, COACH_UNSET_AR, handedIn, itemState, unscheduledCoaching } from '../../supabase/functions/leaders-api/journey-map.js';
import { dayAr, feminine, opensLine, riyadhDay } from './journey-copy.js';
import { provesAr } from './level-state.js';

const DAY = 864e5;
const plusDays = (iso, n) => new Date(new Date(`${iso}T00:00:00Z`).getTime() + n * DAY).toISOString().slice(0, 10);

export const isSprintJourney = (journey) => (journey || []).some((s) => !!s?.sprint);
const sprintsOf = (journey) => (journey || []).filter((s) => !!s?.sprint);
/** اسم الوحدة كما سمّاها البرنامج */
export const unitOf = (journey) => sprintsOf(journey)[0]?.sprint.unit || '';
const g = (unit, m, f) => (feminine(unit) ? f : m);
/** «سبرنت 2» */
export const sprintNo = (s) => `${s.sprint.unit} ${s.sprint.n}`;
/** «سبرنت 2 من 5»؛ وقبل الاعتماد لا رقم، لأن العدد لم يُحسب بعد */
export const sprintOf = (s, approved = true) => (approved ? `${sprintNo(s)} من ${s.sprint.of}` : '');
export const COUNT_LATER_AR = 'يتحدد العدد بعد اعتماد مسارك';

// ── الخطوات الخمس: نوع البند يحدد خطوته ──
export const STEPS = Object.freeze([
  { key: 'read', title: 'اقرأ', kinds: ['reading', 'video', 'curriculum'] },
  { key: 'attend', title: 'احضر', kinds: ['workshop', 'meeting'] },
  { key: 'practice', title: 'تدرّب', kinds: ['lab'] },
  { key: 'apply', title: 'طبّق', kinds: ['model', 'capstone', 'upload', 'check', 'form', 'survey'] },
  { key: 'review', title: 'راجع', kinds: ['coaching'] },
]);
const STEP_BY_KIND = new Map(STEPS.flatMap((s) => s.kinds.map((k) => [k, s.key])));
/** خطوة البند، والنوع غير المعروف عمل يُطبَّق */
export const stepOf = (item) => STEP_BY_KIND.get(item?.kind) || 'apply';

// قراءات السبرنت بند واحد: ما انطوى من سبرنت لا يتلقاه المشارك (folded_from) يندمج في «أبواب الكتاب» نفسها، فلا يظهر له صفان
// للكتاب ولا يُسأل «من أين جاء هذا؟». الإلزامي والاختياري لا يختلطان، لأن الاختياري خارج العد
function mergeReads(items) {
  const out = [];
  const at = new Map();
  for (const i of items) {
    const key = i.kind === 'reading' && i.activity?.type === 'reading' ? `r:${i.required !== false}` : null;
    if (!key || !at.has(key)) { if (key) at.set(key, out.length); out.push(i); continue; }
    const a = out[at.get(key)];
    const chapters = [...a.activity.chapters, ...i.activity.chapters.filter((c) => !a.activity.chapters.some((x) => x.id === c.id))];
    const done = a.status === 'done' && i.status === 'done';
    out[at.get(key)] = {
      ...a, status: done ? 'done' : 'pending', merged: [...(a.merged || [a.id]), i.id],
      activity: { ...a.activity, done, chapters, count: a.activity.count + i.activity.count, total: a.activity.total + i.activity.total, optional: (a.activity.optional || 0) + (i.activity.optional || 0) },
    };
  }
  return out;
}
/** بنود السبرنت كما تُعرض: القراءات مدمجة، والترتيب ترتيب الخطوات */
export function sprintItems(stage) {
  const items = mergeReads(stage?.items || []);
  return STEPS.flatMap((s) => items.filter((i) => stepOf(i) === s.key));
}
/** المعرّف المعروض لبند: القراءة المدمجة تحمل معرّف أولها */
export const shownItemId = (stage, id) => sprintItems(stage).find((i) => i.id === id || i.merged?.includes(id))?.id || id;

// ما المطلوب من المشارك في البند (itemState)، وهل أنهى ما عليه في السبرنت (handedIn): من journey-map.js، فيقف حيث يراه خبيره والتذكير
export { COACH_UNSET_AR, handedIn, itemState };
const required = (items) => items.filter((i) => i.required !== false);

// ── سطر كل خطوة: ما فيها بالاسم أو بالعدد ──
const chaptersAr = (n) => countAr(n, 'باب واحد', 'بابان', 'أبواب', 'بابًا');
const meetAr = (n) => countAr(n, 'جلسة واحدة', 'جلستان', 'جلسات', 'جلسة');
const names = (list, max = 3) => (list.length <= max ? list.join('، ') : `${list.slice(0, max - 1).join('، ')}، و${countAr(list.length - max + 1, 'واحد آخر', 'اثنان آخران', 'أخرى', 'أخرى')}`);
const sessionDay = (s, today) => (s?.starts_at ? dayAr(riyadhDay(s.starts_at), today) : '');
function stepLine(key, items, { now, advisor }) {
  if (key === 'read') {
    const reads = items.filter((i) => i.activity?.type === 'reading' && i.activity.total);
    const total = reads.reduce((n, i) => n + i.activity.total, 0);
    const count = reads.reduce((n, i) => n + i.activity.count, 0);
    const rest = items.filter((i) => !reads.includes(i)).map((i) => i.title_ar);
    const head = !total ? '' : count && count < total ? `قرأت ${count} من ${chaptersAr(total).replace('بابان', 'بابين')}` : `${chaptersAr(total)} من كتابك`;
    return [head, names(rest)].filter(Boolean).join('، ');
  }
  if (key === 'attend') {
    const all = items.flatMap((i) => i.activity?.sessions || []).filter((s) => s.starts_at).sort((a, b) => String(a.starts_at).localeCompare(String(b.starts_at)));
    const next = all.find((s) => !s.attended && new Date(s.ends_at || s.starts_at).getTime() > new Date(now).getTime());
    return [names(items.map((i) => i.title_ar)), sessionDay(next || (all.length === 1 ? all[0] : null), now)].filter(Boolean).join('، ');
  }
  if (key === 'review') {
    const need = items.reduce((n, i) => n + (i.activity?.total || 0), 0);
    const had = items.reduce((n, i) => n + Math.min(i.activity?.count || 0, i.activity?.total || 0), 0);
    const who = advisor ? ` مع ${advisor}` : ' مع مستشارك';
    if (!need) return names(items.map((i) => i.title_ar));
    return had && had < need ? `حضرت ${had} من ${meetAr(need).replace('جلستان', 'جلستين')}${who}` : `${meetAr(need)}${who}`;
  }
  return names(items.map((i) => i.title_ar));
}
/** خطوات السبرنت التي فيها بنود، بالترتيب الثابت
 * @returns {{ key: string, title: string, items: any[], line: string, state: 'done'|'review'|'now'|'next'|'optional', required: boolean }[]} */
export function sprintSteps(stage, { now = new Date(), advisor = '' } = {}) {
  const items = sprintItems(stage);
  const next = stage.status === 'active' ? sprintNext(stage, now) : null;
  return STEPS.map((s) => {
    const mine = items.filter((i) => stepOf(i) === s.key);
    if (!mine.length) return null;
    const req = required(mine);
    const states = req.map((i) => itemState(i, now));
    const state = !req.length ? (mine.every((i) => i.status === 'done') ? 'done' : 'optional')
      : states.every((x) => x === 'done') ? 'done'
        : next && stepOf(next) === s.key ? 'now'
          : states.every((x) => x === 'done' || x === 'review' || x === 'wait') ? 'review' : 'next';
    return { key: s.key, title: s.title, items: mine, line: stepLine(s.key, mine, { now, advisor }), state, required: req.length > 0 };
  }).filter(Boolean);
}

// ── الخطوة التالية ──
/** بند واحد: المعاد أولًا، ثم جلسة مفتوحة الآن، ثم أول إلزامي بيد المشارك بترتيب الخطوات */
export function sprintNext(stage, now = new Date()) {
  const todo = required(sprintItems(stage)).filter((i) => itemState(i, now) === 'todo' && !i.activity?.locked);
  return todo.find((i) => i.status === 'returned' || i.activity?.status === 'returned')
    || todo.find((i) => i.activity?.type === 'workshop') || todo[0] || null;
}
/** وجهة القراءة: أبواب هذا البند وحدها، ومن أيها يبدأ: ما بدأه ولم يتمه، ثم أول ما لم يُقرأ
 * @returns {{ ids: string[], start: string, from: string, via: 'sprint' }|null} */
export function readTarget(stage, item) {
  const list = item?.activity?.chapters || [];
  const left = list.filter((c) => c.state !== 'read' || (item.activity.quiz && !c.quiz));
  const start = left.find((c) => c.pct > 0) || left[0] || list[0];
  return start && stage ? { ids: list.map((c) => String(c.id)), start: String(start.id), from: stage.title_ar, via: 'sprint' } : null;
}
// ── الزمن الباقي ──
// تقدير لا وعد: يُقرَّب إلى خمس دقائق دون الساعة وإلى نصف ساعة فوقها. الجلسات واليوم الحي لها مواعيدها فلا تدخله
/** «25 دقيقة»، «ساعة ونصف»، «3 ساعات ونصف» بعد «نحو» @param {number} min */
export function aboutAr(min) {
  if (min < 58) return `${countAr(Math.max(5, Math.round(min / 5) * 5), 'دقيقة', 'دقيقتين', 'دقائق', 'دقيقة')}`;
  const half = Math.round(min / 30);
  const h = Math.floor(half / 2);
  return `${countAr(h, 'ساعة', 'ساعتين', 'ساعات', 'ساعة')}${half % 2 ? ' ونصف' : ''}`;
}
/** ما بقي على المشارك في السبرنت قراءة وكتابة. time من الخادم (sprint.time): دقائق كل باب وفصل على مساره
 * @param {any} stage @param {{ read?: Record<string, number>, write?: Record<string, number> }|null|undefined} time */
export function timeLeft(stage, time, now = new Date()) {
  if (!time || !stage) return '';
  const todo = required(sprintItems(stage)).filter((i) => itemState(i, now) === 'todo');
  const sum = (list) => list.reduce((n, m) => n + (Number(m) || 0), 0);
  const read = sum(todo.filter((i) => i.activity?.type === 'reading').flatMap((i) => i.activity.chapters.filter((c) => c.state !== 'read').map((c) => time.read?.[c.id])));
  const write = sum(todo.filter((i) => i.activity?.type === 'model').map((i) => time.write?.[i.activity.model_key]));
  const parts = [read && `القراءة نحو ${aboutAr(read)}`, write && `الكتابة نحو ${aboutAr(write)}`].filter(Boolean);
  return parts.length ? `بقي لك في «${stage.title_ar}»: ${parts.join('، و')}، عدا الجلسات.` : '';
}
/** @param {any} a نشاط جلسات فيه جلسة مفتوحة الآن */
const dayActionAr = (a, now) => {
  const live = (a.sessions || []).filter((s) => !s.attended && (s.open || (Date.parse(s.starts_at) <= now && Date.parse(s.ends_at) > now)));
  if (live.some((s) => s.can_join)) return 'انضم إلى جلستك';
  return live.some((s) => s.mode !== 'online' && s.open) && a.verify === 'qr' ? 'سجّل حضورك' : 'اعرض جلستك';
};
/** زر الخطوة: فعل واحد بلغة ما يحدث بعد الضغط، ووجهته. target: الكتاب، أو النموذج، أو المختبر، أو البند في صفحته */
export function stepAction(item, now = new Date()) {
  const a = item.activity || {};
  const t = item.title_ar;
  if (item.status === 'returned' || a.status === 'returned') return { label: `عدّل «${t}»`, target: a.type === 'model' && a.model_key ? 'model' : 'item' };
  if (a.type === 'reading' || a.type === 'curriculum') return { label: a.count || (a.chapters || []).some((c) => c.pct > 0) ? 'أكمل القراءة' : 'ابدأ القراءة', target: a.type === 'reading' ? 'book' : 'item' };
  // ما في صف الجلسة نفسها: رمز القاعة، أو رابط الانضمام، وإلا فالحضور يسجّله المدرب ولا يُقال «سجّل»
  if (a.type === 'workshop') return { label: dayActionAr(a, now), target: 'item' };
  if (a.type === 'coaching') return { label: 'احجز جلستك', target: 'item' };
  if (a.type === 'lab') return { label: `افتح «${t}»`, target: a.item_id ? 'lab' : 'item' };
  if (a.type === 'model') return { label: `اكتب «${t}»`, target: a.model_key ? 'model' : 'item' };
  if (item.kind === 'upload') return { label: `ارفع «${t}»`, target: 'item' };
  return { label: `ابدأ «${t}»`, target: 'item' };
}

/** جلسة مفتوحة الآن لم يُسجَّل حضورها (itemState يعيد todo للورشة المفتوحة وحدها) */
const inSession = (stage, now) => (stage.items || []).find((i) => i.required !== false && i.activity?.type === 'workshop' && itemState(i, now) === 'todo') || null;
/** الخطوة التالية للشاشة كلها: من السبرنت الذي يقود، فإن لم يبق فيه إلا موعد قادم فمما فُتح معه */
export function nextIn(here, now = new Date()) {
  // من في القاعة الآن يسجل حضوره أولًا، ولو بقي عليه عمل من سبرنت أقدم
  for (const stage of [here.lead, ...here.others]) {
    const item = stage?.sprint && stage.status === 'active' ? inSession(stage, now) : null;
    if (item) return { stage, item };
  }
  for (const stage of [here.lead, ...here.others]) {
    const item = stage?.sprint && stage.status === 'active' ? sprintNext(stage, now) : null;
    if (item) return { stage, item };
  }
  return null;
}
/** يوم جلسة التوجيه المحجوزة: أقرب ما لم ينته منها */
const bookedDay = (item, now) => sessionDay((item.activity.sessions || []).filter((s) => s.status === 'booked' && !s.awaiting && s.starts_at).sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))[0], now);
/** ما بقي من جلسات التوجيه في سبرنت سلّمه: من يحدد موعدها، أو يومها. فارغ إن لم يبق شيء */
function sessionLeft(stage, now) {
  const items = stage.status === 'active' ? required(sprintItems(stage)) : [];
  if (items.some((i) => unscheduledCoaching(i, now))) return 'سلّمت ما عليك، وجلستك يحدد الفريق موعدها';
  const booked = items.find((i) => bookedCoaching(i, now));
  return booked ? ['سلّمت ما عليك، وجلستك', bookedDay(booked, now) || 'محجوزة'].join(' ') : '';
}
/** ما ينتظر غير المشارك في السبرنت: عند مستشاره، أو يكتمل من مديره أو من سجل الحضور. booked جلسة توجيه محجوزة بيومها */
export const waitingOn = (stage, now = new Date()) => {
  // جلسة توجيه بلا موعد ولا رابط: يُقال من يحدد موعدها، فالمشارك لا يملك حجزها
  const req = required(sprintItems(stage)).map((i) => [itemState(i, now), unscheduledCoaching(i, now) ? `${i.title_ar} (${COACH_UNSET_AR})` : i.title_ar, i.activity?.type === 'workshop']);
  // يوم حي انقضى بلا حضور مسجَّل: قد يكون غاب، فلا يُقال إن غيره يكمله
  const booked = required(sprintItems(stage)).filter((i) => bookedCoaching(i, now)).map((i) => [i.title_ar, bookedDay(i, now)].filter(Boolean).join('، '));
  return { booked, review: req.filter(([s]) => s === 'review').map(([, t]) => t), wait: req.filter(([s, , day]) => s === 'wait' && !day).map(([, t]) => t), day: req.filter(([s, , day]) => s === 'wait' && day).map(([, t]) => t) };
};

/** @param {string[]} days */
export const unseenDay = (days) => (days.length ? `لم يُسجَّل حضورك بعد في: ${days.join('، ')}. إن لم تحضر فتواصل مع منسقك لترتيب البديل.` : '');

/** حضر جلسة فيها اليوم ولم تنته، أو (rest) انتهت في يومها */
const attendedOn = (stage, now, rest) => (stage.items || []).some((i) => i.activity?.type === 'workshop' && (i.activity.sessions || []).some((s) => s.attended && s.starts_at && s.ends_at
  && riyadhDay(new Date(s.starts_at)) === riyadhDay(now) && (rest || new Date(s.ends_at).getTime() > new Date(now).getTime())));

// ── أين المشارك من رحلته؟ ──
/** kind: before قبل الاعتماد، sprint في سبرنت، stage في مرحلة بعد السبرنتات (الختام، الأثر)، end لا شيء جارٍ
 * lead السبرنت الذي يقود، وothers ما فُتح معه، وwaiting: سلّم ما عليه فيه وينتظر ما بعده */
export function sprintNow(journey, { approved = true, now = new Date() } = {}) {
  const list = sprintsOf(journey);
  if (!approved) return { kind: 'before', lead: null, others: [], waiting: false };
  const active = list.filter((s) => s.status === 'active');
  const lead = active.find((s) => !handedIn(s, now)) || null;
  const hall = (journey || []).find((s) => !s.sprint && s.status === 'active' && s.lane !== 'service' && s.lane !== 'track' && inSession(s, now));
  // سجّل حضوره فاكتملت مرحلته بيومها: تبقى بطاقته ما دامت الجلسة جارية، وبقية يومها إن لم يبق عليه عمل في سبرنت
  const here = hall || (journey || []).find((s) => !s.sprint && ['active', 'done'].includes(s.status) && s.lane !== 'service' && s.lane !== 'track' && attendedOn(s, now, !lead));
  if (here) return { kind: 'stage', lead: here, others: [], waiting: false };
  if (lead) return { kind: 'sprint', lead, others: active.filter((s) => s !== lead && !handedIn(s, now)), waiting: false };
  const after = (journey || []).find((s) => !s.sprint && s.status === 'active' && s.lane !== 'service' && s.lane !== 'track' && (s.stage_mode || 'required') === 'required');
  if (after) return { kind: 'stage', lead: after, others: [], waiting: false };
  // سلّم كل ما فُتح له: يبقى في آخر ما سلّمه حتى يُفتح ما بعده
  const last = active.at(-1) || list.filter((s) => s.status === 'done').at(-1) || null;
  const more = (journey || []).some((s) => s.status === 'locked' && s.lane !== 'service' && s.lane !== 'track');
  if (last && (active.length || more)) return { kind: 'sprint', lead: last, others: [], waiting: true };
  const first = list.find((s) => s.status === 'locked');
  return !last && first ? { kind: 'sprint', lead: first, others: [], waiting: true } : { kind: 'end', lead: null, others: [], waiting: false };
}

/** «هذا الأسبوع، حتى الخميس 7 يناير»: خميس هذا الأسبوع أو آخر يوم في السبرنت إن سبقه. بلا نافذة أو بعد انتهائها بلا موعد ولا لوم */
export function weekLine(stage, now = new Date()) {
  const today = riyadhDay(now);
  const w = stage?.window;
  if (!w?.to || today > w.to || today < w.from) return 'هذا الأسبوع';
  const thursday = plusDays(today, (4 - new Date(`${today}T00:00:00Z`).getUTCDay() + 7) % 7);
  return `هذا الأسبوع، حتى ${dayAr(thursday < w.to ? thursday : w.to, now)}`;
}

const shortOpens = (stage, now) => {
  const date = stage.lock?.date || stage.opens_on || stage.window?.from;
  return date && date > riyadhDay(now) ? dayAr(date, now) : '';
};

/** ما بعد هذا السبرنت: سطر «بعدها» @returns {{ stage: any, title: string, when: string }|null} */
export function afterThis(journey, stage, now = new Date()) {
  const at = (journey || []).findIndex((s) => s.key === stage?.key);
  const next = at < 0 ? null : journey.slice(at + 1).find((s) => s.status !== 'done' && s.lane !== 'service' && s.lane !== 'track');
  if (!next) return null;
  const when = next.status !== 'locked' ? g(next.sprint?.unit, 'مفتوح لك الآن', 'مفتوحة لك الآن') : shortOpens(next, now);
  return { stage: next, title: next.sprint ? `${sprintNo(next)}، ${next.title_ar}` : next.title_ar, when };
}

// ── يوم الختام ──
/** المرحلة التي تقود بعد السبرنتات وفيها جلسة حضور: موعد واحد وفعل واحد. الجارية أولًا، ثم أقرب قادمة لم تُحضر، ثم آخر ما مضى
 * @returns {{ item: any, session: any, state: 'open'|'before'|'after'|'undated', attended: boolean }|null} */
export function closingDay(here, now = new Date()) {
  if (here?.kind !== 'stage') return null;
  const all = (here.lead?.items || []).filter((i) => i.activity?.type === 'workshop')
    .flatMap((item) => (item.activity.sessions || []).map((s) => ({ item, session: { ...s, verify: item.activity.verify } })));
  if (!all.length) return null;
  const t = new Date(now).getTime();
  const dated = all.filter((x) => x.session.starts_at && x.session.ends_at).sort((a, b) => String(a.session.starts_at).localeCompare(String(b.session.starts_at)));
  const left = dated.filter((x) => new Date(x.session.ends_at).getTime() > t);
  const x = left.find((v) => v.session.open) || left.find((v) => !v.session.attended) || left[0] || all.find((v) => !dated.includes(v) && !v.session.attended) || dated.at(-1) || all[0];
  const state = !dated.includes(x) ? 'undated' : !left.includes(x) ? 'after' : x.session.open ? 'open' : 'before';
  return { ...x, state, attended: !!x.session.attended || x.item.status === 'done' };
}

// ── نافذة التطبيق ──
// من تنتهي سبرنتاته قبل يوم الختام بأسبوع فأكثر: يبدأ تنفيذ خطته ويلتقي مستشاره. مشتقة من تاريخين في رحلته هو، فلا مرحلة ولا بيان يُخزَّن
export const APPLY_DAYS_MIN = 7;
/** @returns {{ from: string, to: string, days: number, last: any, next: any }|null} */
export function applyWindow(journey) {
  const main = (journey || []).filter((s) => s.lane !== 'service' && s.lane !== 'track');
  const at = main.findLastIndex((s) => !!s.sprint);
  const last = main[at];
  const next = at < 0 ? null : main[at + 1];
  const end = last?.window?.to, opens = next && (next.window?.from || next.opens_on || next.lock?.date);
  if (!end || !opens) return null;
  const from = plusDays(end, 1), to = plusDays(opens, -1);
  const days = Math.round((Date.parse(to) - Date.parse(from)) / DAY) + 1;
  return days >= APPLY_DAYS_MIN ? { from, to, days, last, next } : null;
}
/** النافذة وقد دخلها: سلّم ما عليه في سبرنتاته كلها ولم يحن ما بعده، ولو بقي في سبرنت سابق ما يكتمل من غيره. من أنهى قبل موعده يدخلها مبكرًا */
export function applyNow(journey, here, now = new Date()) {
  const w = here?.kind === 'sprint' && here.waiting ? applyWindow(journey) : null;
  return w && sprintsOf(journey).every((s) => handedIn(s, now)) && w.last.status !== 'locked' && riyadhDay(now) <= w.to ? w : null;
}

// ── الخريطة ──
const phaseState = (list) => (list.every((s) => s.status === 'done') ? 'done' : list.some((s) => s.status === 'active') ? 'current' : 'next');
/** عقد الرحلة: القبول عقدة واحدة، ثم كل سبرنت، ثم ما بعد السبرنتات في التأهيل (يوم الختام)، ثم الأثر عقدة واحدة.
 * state: done | current (أنت هنا) | open (مفتوح مع الحالي) | next (لم يُفتح)
 * @returns {{ key: string, kind: 'phase'|'sprint'|'stage'|'apply'|'later', title: string, no: string, sub: string, state: string, stage: string|null }[]} */
export function sprintMap(journey, { approved = true, provisional = false, now = new Date() } = {}) {
  const here = sprintNow(journey, { approved, now });
  const apply = approved ? applyWindow(journey) : null, applying = applyNow(journey, here, now);
  const main = (journey || []).filter((s) => s.lane !== 'service' && s.lane !== 'track');
  const phase = (s) => s.phase || 'qualification';
  const out = [];
  const adm = main.filter((s) => phase(s) === 'admission');
  if (adm.length) {
    const st = phaseState(adm);
    out.push({ key: 'admission', kind: 'phase', title: PHASE_AR.admission, no: '', state: st === 'next' ? 'current' : st, sub: approved && provisional ? provesAr(journey) : approved ? 'اعتُمد مسارك' : 'مستشارك يراجع نتيجتك', stage: adm.find((s) => s.status !== 'done')?.key || adm.at(-1).key });
  }
  let later = false;
  for (const s of main.filter((x) => phase(x) === 'qualification')) {
    if (!s.sprint && !approved && !later) {
      later = true;
      out.push({ key: 'later', kind: 'later', title: COUNT_LATER_AR, no: '', state: 'next', sub: '', stage: null });
    }
    const current = here.lead?.key === s.key;
    const finished = (s.status === 'done' && !(current && !s.sprint)) || (s.sprint && !current && handedIn(s, now));
    const state = finished ? 'done' : current && s.status !== 'locked' ? 'current' : s.status === 'active' ? 'open' : 'next';
    // سلّمه وبقيت جلسته: يُقال ما بقي بدل «مكتمل» (held)
    const left = s.sprint && (finished || (current && here.waiting)) ? sessionLeft(s, now) : '';
    const sub = left || (state === 'done' ? s.sprint?.ask || ''
      : state === 'current' ? (here.waiting ? 'سلّمت ما عليك' : 'أنت هنا')
        : state === 'open' ? g(s.sprint?.unit, 'مفتوح لك الآن', 'مفتوحة لك الآن')
          : shortOpens(s, now) || (s.sprint ? s.sprint.ask || '' : ''));
    out.push({ key: s.key, kind: s.sprint ? 'sprint' : 'stage', title: s.title_ar, no: s.sprint && approved ? sprintNo(s) : '', state: applying && current ? 'done' : state, sub: applying && current ? left || s.sprint?.ask || '' : sub, stage: s.key, ...(left ? { held: true } : {}) });
    if (apply?.last.key === s.key) {
      const past = riyadhDay(now) > apply.to || apply.next.status !== 'locked';
      // من مضت عنه ولم يُنهِ سبرنتاته لم يدخلها، فلا تُعرض له منجزة
      if (!past || sprintsOf(journey).every((x) => handedIn(x, now))) out.push({ key: 'apply', kind: 'apply', title: 'نافذة التطبيق', no: '', state: past ? 'done' : applying ? 'current' : 'next', sub: `${dayAr(apply.from, now)} إلى ${dayAr(apply.to, now)}`, stage: null });
    }
  }
  const imp = main.filter((s) => phase(s) === 'impact');
  if (imp.length) out.push({ key: 'impact', kind: 'phase', title: PHASE_AR.impact, no: '', state: phaseState(imp), sub: names(imp.map((s) => s.title_ar)), stage: (imp.find((s) => s.status !== 'done') || imp.at(-1)).key });
  return out;
}

// ── لحظة الإتمام ──
/** آخر سبرنت سلّم المشارك ما عليه فيه ولم يبدأ بعده، فاللحظة لما حدث قريبًا لا لتاريخ قديم. فتح المنصة من جهاز آخر لا يعيد ما مضى
 * @returns {{ stage: any, title: string, facts: string[], note: string, next: ReturnType<typeof afterThis>, nextLine: string }|null} */
export function completionMoment(journey, { approved = true, now = new Date() } = {}) {
  if (!approved) return null;
  const list = sprintsOf(journey);
  const at = list.findLastIndex((s) => handedIn(s, now));
  if (at < 0) return null;
  const stage = list[at];
  const begun = (s) => (s.items || []).some((i) => !i.auto && (i.status !== 'pending' || i.activity?.count > 0));
  const rest = journey.slice(journey.findIndex((s) => s.key === stage.key) + 1).filter((s) => s.lane !== 'service' && s.lane !== 'track');
  if (rest.some((s) => s.status === 'done' || begun(s))) return null;
  // ما قبله لم يكتمل: لا تهنئة فوق عمل باقٍ، وهو ما يقود الشاشة
  if (list.slice(0, at).some((s) => !handedIn(s, now))) return null;
  const items = sprintItems(stage);
  const reads = items.filter((i) => i.activity?.type === 'reading').reduce((n, i) => n + (i.activity.count || 0), 0);
  const docs = items.filter((i) => ['done', 'review'].includes(itemState(i, now)) && i.activity?.type === 'model').length;
  const met = items.filter((i) => i.activity?.type === 'coaching' || i.activity?.type === 'workshop').reduce((n, i) => n + (i.activity.count || 0), 0);
  // ما سُلّم ولم يُراجع بعد، ولو اكتمل البند بتسليمه (accept: submitted)
  const review = items.some((i) => itemState(i, now) === 'review' || (i.activity?.type === 'model' && i.activity.status === 'submitted'));
  const next = afterThis(journey, stage, now);
  const day = unseenDay(waitingOn(stage, now).day);
  const apply = applyWindow(journey);
  return {
    stage, next,
    // جلسة توجيه لم تُعقد أو لم يُؤكَّد حضورها بعد: سلّم ما عليه، ولم يتم السبرنت
    title: day || items.some((i) => i.required !== false && i.activity?.type === 'coaching' && i.status !== 'done') ? `سلّمت ما عليك في «${stage.title_ar}»` : `أتممت «${stage.title_ar}»`,
    facts: [reads && `قرأت ${countAr(reads, 'بابًا واحدًا', 'بابين', 'أبواب', 'بابًا')}`, docs && `سلّمت ${countAr(docs, 'عملًا واحدًا', 'عملين', 'أعمال', 'عملًا')} من مبادرتك`, met && `حضرت ${countAr(met, 'جلسة واحدة', 'جلستين', 'جلسات', 'جلسة')}`].filter(Boolean),
    note: [day, review ? `ملاحظات مستشارك تصلك هنا${next?.stage.sprint ? '، ولا تؤخر ما بعدها' : ''}.` : '', apply?.last.key === stage.key && apply.next.status === 'locked' ? `أمامك نافذة تطبيق حتى ${dayAr(apply.to, now)}: ابدأ تنفيذ خطتك في عملك.` : ''].filter(Boolean).join(' '),
    nextLine: !next ? '' : next.stage.status !== 'locked' ? next.when : next.stage.sprint ? opensLine(next.stage, now) : next.when ? `يوم ${next.when}` : '',
  };
}
export const momentId = (stage) => `moment:${stage.key}`;

// ── سؤالا ما بعد السبرنت ──
// عن آخر سبرنت سلّمه، وفي ثلاثة أسابيع من نهايته: من يعود بعد شهر لا يُسأل عما نسيه
export const PULSE_DAYS = 21;
export const pulseId = (stage) => `pulse:${stage.key}`;
export function pulseTarget(journey, { approved = true, now = new Date() } = {}) {
  const s = approved ? sprintsOf(journey).findLast((x) => handedIn(x, now)) : null;
  return s && !(s.window?.to && plusDays(s.window.to, PULSE_DAYS) < riyadhDay(now)) ? s : null;
}
export { opensLine };
