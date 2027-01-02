// ════════════════════════════════════════════════════════════════
// مسيرة وثيقة المبادرة (الوثيقة الحية، المرحلة الأولى، قرار المالك 2026-12-03): منطق خالص بلا قاعدة
// ════════════════════════════════════════════════════════════════
// المسيرة تُبنى عند العرض من مصدرين قائمين، ولا يُخزَّن منها شيء:
//   النسخ المسماة (capstone_versions): خط الأساس، والتقديم، وإعادة التقديم، والاعتماد، والتحديث.
//   القرارات (capstone_assessments): الإعادة والقبول وقرار التظلم وقرار التحديث وتقييم خط الأساس، كل منها على النسخة التي قُيّمت.
// القرار لا ينسخ الوثيقة: الوثيقة مقفلة عند المراجعة، فالقرار محطة على نسخة التقديم نفسها.
// المشارك يرى التواريخ وأسماء المحطات وحدها: لا أرقام نسخ، ولا رأي آلي، ولا رأي ثانٍ، ولا درجات. ونموه بأسماء المستويات وحدها
// وخلاصته بعدد الأبعاد في كل اتجاه، بلا نسب (تقرير النمو، المرحلة الرابعة).
// المستشار المسند والإدارة يرون الأرقام والوسوم ويقارنون أي نسختين.
import { chapterDiff } from './capstone-versions.js';
import { CARD_STATE_AR, ROLE_AR, RUBRIC_SCALE, TERMS } from './labels.js';
import { dateAr } from './capstone.js';
import { unitAr } from './count-ar.js';

export const BASELINE_ORIGINS = Object.freeze(['auto', 'reset', 'rebuilt']);
export const BASELINE_REASON_MIN = 10;
// النص الحي للوثيقة الآن: يُقارن به ولا يُحفظ
export const LIVE = 'live';

export const JOURNEY_AR = Object.freeze({
  title: 'مسيرة وثيقتك',
  staffTitle: 'مسيرة الوثيقة',
  note: 'محطات وثيقتك بتواريخها، من خط الأساس عند اعتماد بطاقتك إلى اليوم.',
  staffNote: 'النسخ المسماة عند المحطات وحدها، وكل قرار على النسخة التي قُيّمت. قارن أي نسختين.',
  empty: 'لا محطات بعد. تبدأ المسيرة حين تُعتمد بطاقة مبادرتك.',
  // «تطور وثيقتك» (تقرير خبراء الوثيقة، المرحلة 5، القيمة المنهجية 3): يُقاس من أول تقديم لا من خط الأساس المجمّد والفصول فارغة،
  // فلا يكون السهم الصاعد مضمونًا. خط الأساس ونموه باقيان للفريق (staffGrowth) كما كانا
  growth: 'تطور وثيقتك',
  growthNote: 'من أول تقديم لوثيقتك إلى آخر قرار عليها.',
  // بأسماء المستويات وحدها، بلا نسب ولا درجات
  growthCols: Object.freeze(['البُعد', 'عند أول تقييم', 'الآن', 'الاتجاه']),
  growthEmpty: 'يظهر تطور وثيقتك هنا بعد اعتمادها.',
  // للفريق: النمو من خط الأساس كما كان (المرحلة الرابعة)
  staffGrowth: 'النمو منذ خط الأساس',
  compare: 'قارن نسختين',
  from: 'من',
  to: 'إلى',
  live: 'النص الحالي',
  same: 'لم يتغيّر شيء في الإجابات بين النسختين.',
  mismatch: 'قُيّمت النسختان بمعيارين مختلفين، فاقرأ الفرق في المستويات بحذر.',
  rebuilt: 'معاد بناؤه',
  archived: 'مؤرشف',
  current: 'الحالي',
  baselineAssess: 'قيّم خط الأساس بالمعيار نفسه',
  baselineAssessed: 'قُيّم خط الأساس',
  baselineMissing: 'لا خط أساس بعد: يُثبَّت تلقائيًا عند أول تسليم.',
  reset: 'أعد تحديد خط الأساس',
  resetNote: 'ينشئ خط أساس جديدًا من النسخة المختارة أو من النص الحالي، ويبقى القديم مؤرشفًا. السبب إلزامي.',
  resetBlocked: 'لا يُعاد تحديد خط الأساس قبل وجوده: يُجمَّد تلقائيًا عند اعتماد البطاقة أو عند أول تسليم.',
  tools: 'أدوات خط الأساس',
  resetReason: `اكتب سبب إعادة التحديد (${BASELINE_REASON_MIN} أحرف على الأقل)`,
});

// أسماء المحطات: للنسخ بنوعها، وللقرارات بقرارها
export const MILESTONE_AR = Object.freeze({
  baseline: 'خط الأساس',
  submit: TERMS.submit,
  resubmit: TERMS.resubmit,
  approve: 'الاعتماد',
  update: 'تحديث معتمد',
  update_kept: 'مقترح تحديث لم يُعتمد',
  return: 'أُعيدت للتحسين',
  accept: 'قُيّمت بالمعيار',
  rescore: 'قرار التظلم: أُعيد التقييم',
  uphold: 'قرار التظلم: بقي التقييم',
  update_accept: 'قُبل التحديث',
  update_keep: 'أُبقيت المعتمدة',
  baseline_assess: 'قُيّم خط الأساس',
  // طلب التعديل بنطاق وموعد (المرحلة الثانية): القرار، ثم التقديم الذي يغلقه
  request: 'طُلب تعديل',
  request_closed: 'إغلاق طلب التعديل',
  // الرأي الآلي المقترح (المرحلة الثالثة): محطة للفريق وحده بلا مستوياته، ولا يراه المشارك (HUMAN أدناه)
  suggest: 'رأي آلي مقترح',
  // الرأي الثاني والقرار النهائي بعده (المرحلة الرابعة): الرأي للفريق وحده (HUMAN أدناه)، والتثبيت لا يغيّر شيئًا فلا يراه المشارك
  opinion: 'رأي ثانٍ',
  final_keep: 'ثُبّت التقييم',
  final_adjust: 'عُدّل التقييم',
});
export const ORIGIN_AR = Object.freeze({ auto: 'تلقائي', reset: 'أعادت الإدارة تحديده', rebuilt: 'معاد بناؤه' });

const LEVELS = RUBRIC_SCALE.levels.map((l) => l.ar);
const levelAr = (n) => LEVELS[Math.round(Number(n)) - 1] || null;
const time = (x) => Date.parse(x || '') || 0;
const byTime = (a, b) => time(a.at) - time(b.at) || (a.order ?? 0) - (b.order ?? 0);
// قرارات الحكم البشري: الرأي الآلي والرأي الثاني للإدارة والمستشار وحدهما (المرحلتان الثالثة والرابعة)
const HUMAN = new Set(['expert', 'appeal']);
// القرارات التي تحمل حكمًا بالمعيار على الوثيقة (منها «آخر تقييم» في النمو)
const SCORED = new Set(['accept', 'rescore', 'uphold', 'update_accept', 'final_keep', 'final_adjust']);
// قرارات لا يراها المشارك محطةً: تقييم خط الأساس عمل داخلي يصله أثره في نموه، والتثبيت لا يغيّر شيئًا
const PARTICIPANT_HIDDEN = new Set(['baseline_assess', 'final_keep']);

/** خط الأساس الحالي: آخر نسخة baseline رقمًا. ما قبله مؤرشف @param {any[]} versions */
export function currentBaseline(versions) {
  return (versions || []).filter((v) => v.kind === 'baseline').sort((a, b) => b.version - a.version)[0] || null;
}

/** اسم محطة النسخة: التقديم الأول «التقديم»، وما بعده «إعادة التقديم» (TERMS)، والمقترح المرفوض باسمه */
function versionKey(v, firstSubmit, closing) {
  if (v.kind === 'submit' && closing?.has(v.id)) return 'request_closed';
  if (v.kind === 'submit') return v.id === firstSubmit ? 'submit' : 'resubmit';
  if (v.kind === 'update' && v.outcome === 'kept') return 'update_kept';
  return v.kind;
}

/**
 * المسيرة بترتيب زمني. audience: participant يرى التاريخ واسم المحطة وحدهما، وstaff يرى معهما المعرّف والرقم والوسم والدرجة.
 * requests: طلبات التعديل، ونسخة التقديم التي أغلقت طلبًا محطتها «إغلاق طلب التعديل» (المرحلة الثانية)
 * @param {{ versions: any[], assessments: any[], requests?: any[] }} src @param {'participant'|'staff'} audience
 */
export function journeyItems({ versions = [], assessments = [], requests = [] }, audience = 'participant') {
  const staff = audience === 'staff';
  const closing = new Set((requests || []).filter((r) => r.status === 'closed' && r.close_version_id).map((r) => r.close_version_id));
  const vs = [...versions].sort((a, b) => a.version - b.version);
  const firstSubmit = vs.find((v) => v.kind === 'submit')?.id || null;
  const base = currentBaseline(vs);
  // المشارك يرى خط أساسه الحالي وحده: المؤرشف بعد إعادة التحديد للفريق
  const items = vs.filter((v) => staff || v.kind !== 'baseline' || v.id === base?.id).map((v) => {
    const key = versionKey(v, firstSubmit, closing);
    // الخط المعاد بناؤه يأخذ تاريخ النسخة التي بُني منها، فيسبقها حين يتساويان
    const item = { at: v.created_at || null, key, label: MILESTONE_AR[key], order: v.kind === 'baseline' ? -1 : v.version };
    if (!staff) return item;
    const tags = [];
    if (v.kind === 'baseline' && v.origin === 'rebuilt') tags.push(JOURNEY_AR.rebuilt);
    if (v.kind === 'baseline' && base && v.id !== base.id) tags.push(JOURNEY_AR.archived);
    return { ...item, id: v.id, version: v.version, kind: v.kind, origin: v.origin || null, reason: v.reason || null, by: v.created_by || null, tags, version_item: true };
  });
  for (const a of assessments) {
    if (!staff && !HUMAN.has(a.kind)) continue;
    const key = a.decision === 'baseline' ? 'baseline_assess' : a.decision;
    if (!MILESTONE_AR[key]) continue;
    const v = vs.find((x) => x.id === a.version_id);
    // بعد نسخته في الترتيب حين يتساوى الوقت
    const item = { at: a.created_at || null, key, label: MILESTONE_AR[key], order: (v?.version ?? 0) + 0.5 };
    // تقييم خط الأساس عمل داخلي للمراجع: يصل المشارك أثره في نموه، لا محطة في مسيرته
    if (!staff) { if (!PARTICIPANT_HIDDEN.has(key)) items.push(item); continue; }
    items.push({ ...item, id: a.id, kind: a.kind, version_id: a.version_id || null, score: a.score ?? null, by: a.author || null, role: a.author_role || null, decision_item: true });
  }
  return items.sort(byTime).map(({ order: _o, ...x }) => x);
}

// ── أحداث البطاقة في مسيرة المبادرة للفريق (رؤية المبادرة، المرحلة 1، قرار المالك 2026-12-12) ──
// تُقرأ ولا تُخزَّن: التسليم الأخير من صف البطاقة (model_submissions)، والقرارات من سجل التدقيق (submission.review)،
// والاعتماد نيابةً والإسناد إلى الفريق من قيودهما (card.approve-on-behalf، card.reassign). لكل قرار كم انتظر بعد التسليم.
export const CARD_ITEM_AR = Object.freeze({
  card_submit: 'تسليم بطاقة المبادرة',
  card_approved: 'اعتماد بطاقة المبادرة',
  card_returned: 'إعادة بطاقة المبادرة',
  card_reassign: 'إسناد بطاقة المبادرة إلى فريق البرنامج',
  // بمفردات حالة البطاقة الواحدة (CARD_STATE_AR.waiting في labels.js، تصور البطاقة والوثيقة)
  card_waiting: `بطاقة المبادرة ${CARD_STATE_AR.waiting}`,
  on_behalf: 'نيابةً عن المستشار',
});
export const CARD_AUDIT_ACTIONS = Object.freeze(['submission.review', 'card.approve-on-behalf', 'card.reassign']);
export const ACTOR_AR = Object.freeze({ admin: 'الإدارة', expert: 'المستشار', system: 'النظام', coordinator: ROLE_AR.org });
const daysBetween = (a, b) => {
  const x = Date.parse(a || ''), y = Date.parse(b || '');
  return Number.isFinite(x) && Number.isFinite(y) && y >= x ? Math.floor((y - x) / 864e5) : null;
};
/**
 * @param {{ status?: string|null, submitted_at?: string|null, reviewed_at?: string|null } | null} card
 * @param {{ action: string, actor_type?: string|null, actor?: string|null, after?: any, created_at?: string|null }[]} audits
 * @param {number} [now]
 */
export function cardItems(card, audits = [], now = Date.now()) {
  if (!card) return [];
  const items = [];
  const sub = card.status && card.status !== 'draft' ? card.submitted_at || null : null;
  if (sub) items.push({ at: sub, key: 'card_submit', label: CARD_ITEM_AR.card_submit, card_item: true });
  const rows = [...(audits || [])].sort((a, b) => time(a.created_at) - time(b.created_at));
  const behalf = rows.filter((r) => r.action === 'card.approve-on-behalf');
  for (const r of rows) {
    if (r.action === 'card.reassign') {
      items.push({ at: r.created_at || null, key: 'card_reassign', label: CARD_ITEM_AR.card_reassign, by: r.actor || null, role: ACTOR_AR[r.actor_type] || null, reason: r.after?.reason || null, card_item: true });
      continue;
    }
    if (r.action !== 'submission.review') continue;
    const st = r.after?.status;
    if (st !== 'reviewed' && st !== 'returned') continue;
    const key = st === 'reviewed' ? 'card_approved' : 'card_returned';
    // الاعتماد نيابةً قيد مستقل يُكتب بعد القرار مباشرة: يُلحق بأقرب اعتماد من الإدارة خلال دقيقة
    const b = key === 'card_approved' ? behalf.find((x) => Math.abs(time(x.created_at) - time(r.created_at)) <= 60e3) : null;
    // كم انتظر: من التسليم الأخير حين يسبق القرار، والتسليمات الأقدم لا يحفظها صف البطاقة
    const waited = sub && time(sub) <= time(r.created_at) ? daysBetween(sub, r.created_at) : null;
    items.push({ at: r.created_at || null, key, label: CARD_ITEM_AR[key], by: r.actor || null, role: ACTOR_AR[r.actor_type] || null,
      reason: b?.after?.reason || null, tags: b ? [CARD_ITEM_AR.on_behalf] : [], waited_days: waited, card_item: true });
  }
  if (card.status === 'submitted' && sub) items.push({ at: null, key: 'card_waiting', label: CARD_ITEM_AR.card_waiting, waited_days: daysBetween(sub, new Date(now).toISOString()), pending: true, card_item: true });
  return items;
}
/** المسيرة كاملة: أحداث البطاقة قبل محطات الوثيقة بترتيب زمني، والمعلّق آخرًا @param {any[]} docItems @param {any[]} cards */
export function mergeJourney(docItems = [], cards = []) {
  const dated = [...cards.filter((x) => !x.pending), ...docItems].sort((a, b) => time(a.at) - time(b.at));
  return [...dated, ...cards.filter((x) => x.pending)];
}
/** كم مرة عُدّلت الوثيقة منذ خط الأساس الحالي: نسخ التقديم والتحديث المعتمد بعده (المقترح المرفوض لا يُعدّ) (إعادات المراجع في capstones.revisions شيء آخر) @param {any[]} versions */
export function revisionsSinceBaseline(versions = []) {
  const base = currentBaseline(versions || []);
  const after = (versions || []).filter((v) => (v.kind === 'submit' || (v.kind === 'update' && v.outcome !== 'kept')) && (!base || v.version > base.version));
  return { count: after.length, since: base?.created_at || null, has_baseline: !!base };
}

/** آخر قرار بشري رسمي يحمل درجات (الحكم الحالي في السجل) @param {any[]} assessments */
export function latestScored(assessments) {
  // T-04 (ت2 وت7): الحكم من مسار القرار وحده. صفوف اللجنة (نتيجتها وتجاوزها وملخصها) استشارية لا تُقرأ حكمًا،
  // ولا تقييم المحكّم الفرد (author_role panel)، فلا تتقدم نتيجة اللجنة على قرار لاحق ولا تحل محل قرار غائب
  return [...(assessments || [])].filter((a) => HUMAN.has(a.kind) && a.kind !== 'panel' && a.author_role !== 'panel' && SCORED.has(a.decision) && a.scores && Object.keys(a.scores).length)
    .sort((a, b) => time(b.created_at) - time(a.created_at))[0] || null;
}
/** آخر تقييم لخط الأساس الحالي @param {any[]} assessments @param {any} base */
export function baselineAssessment(assessments, base) {
  if (!base) return null;
  return [...(assessments || [])].filter((a) => a.decision === 'baseline' && a.version_id === base.id && a.scores)
    .sort((a, b) => time(b.created_at) - time(a.created_at))[0] || null;
}

/**
 * النمو من خط الأساس إلى آخر تقييم، بُعدًا ببُعد بأسماء المستويات. null حين يغيب أحد الطرفين.
 * المشارك: الاسمان والاتجاه وحدها. الفريق: ومعها الرقمان وعلامة اختلاف المعيار.
 * @param {{ versions: any[], assessments: any[] }} src @param {'participant'|'staff'} audience
 */
export function growthView({ versions = [], assessments = [] }, audience = 'participant', anchor = 'baseline') {
  const to = latestScored(assessments);
  // خط الأساس تلقائي (أول تسليم)، وتقييمه بيد الفريق اختياري: بلا تقييم له يُرسى النمو على أول حكم على أول تسليم،
  // بشرط المعيار نفسه (بصمته) ونوع المقيّم نفسه (بشري، firstSubmitAssessment)، وإلا لا نمو بدل مقارنة غير صالحة
  let from = anchor === 'first_submit' ? firstSubmitAssessment(versions, assessments) : baselineAssessment(assessments, currentBaseline(versions));
  let fellBack = false;
  if (!from && anchor === 'baseline') {
    const f = firstSubmitAssessment(versions, assessments);
    if (f && to && f.rubric_fingerprint && f.rubric_fingerprint === to.rubric_fingerprint) { from = f; fellBack = true; }
  }
  // من أول تقديم: حكم واحد فقط لا «تطور» فيه، فلا جدول اتجاهات
  if (!from || !to || ((anchor === 'first_submit' || fellBack) && from.id === to.id)) return null;
  const titles = new Map([...(from.rubric || []), ...(to.rubric || [])].map((r) => [r.key, r.title]));
  const keys = (to.rubric?.length ? to.rubric.map((r) => r.key) : Object.keys(to.scores)).filter((k) => from.scores?.[k] && to.scores?.[k]);
  if (!keys.length) return null;
  const dims = keys.map((k) => {
    const a = Math.round(Number(from.scores[k])), b = Math.round(Number(to.scores[k]));
    const row = { key: k, title: titles.get(k) || k, from: levelAr(a), to: levelAr(b), trend: b > a ? 'up' : b < a ? 'down' : 'same' };
    return audience === 'staff' ? { ...row, from_n: a, to_n: b } : row;
  });
  const summary = { up: dims.filter((d) => d.trend === 'up').length, same: dims.filter((d) => d.trend === 'same').length, down: dims.filter((d) => d.trend === 'down').length };
  return { dims, summary, summary_ar: growthSummaryAr(summary, audience), ...(audience === 'staff' ? { same_standard: from.rubric_fingerprint === to.rubric_fingerprint, from_at: from.created_at, to_at: to.created_at } : {}) };
}
// أول تقييم بالمعيار على وثيقة قُدّمت: أقدم حكم بشري يحمل درجات على نسخة لا تسبق أول تقديم (ومنه تقييم خط أساس جُمّد
// عند أول تقديم لمن لم تُعتمد بطاقته قبله). نافذة خمس دقائق لخط الأساس المعاد بناؤه لحظة التقديم نفسه
const FIRST_SUBMIT_SLACK_MS = 5 * 60 * 1000;
/** @param {any[]} versions @param {any[]} assessments */
export function firstSubmitAssessment(versions, assessments) {
  const first = [...(versions || [])].filter((v) => v.kind === 'submit').sort((a, b) => a.version - b.version)[0];
  if (!first) return null;
  const since = time(first.created_at) - FIRST_SUBMIT_SLACK_MS;
  const at = new Map((versions || []).map((v) => [v.id, time(v.created_at)]));
  return [...(assessments || [])].filter((a) => HUMAN.has(a.kind) && (SCORED.has(a.decision) || a.decision === 'baseline') && a.scores && Object.keys(a.scores).length
    && (at.get(a.version_id) ?? 0) >= since)
    // الحكم على أقدم نسخة أولًا (خط أساس معاد بناؤه من أول تقديم قُيّم لاحقًا يسبق قبولًا على إعادة التقديم)، ثم الأقدم حكمًا
    .sort((a, b) => (at.get(a.version_id) ?? 0) - (at.get(b.version_id) ?? 0) || time(a.created_at) - time(b.created_at))[0] || null;
}

/**
 * تطور الوثيقة من أول تقديم (المرحلة 5): التواريخ، وجولات التحسين، وعدد الفصول التي تغيّرت بين أول تقديم وآخر نسخة،
 * ومعها اتجاه المستويات إن وُجد حكمان. للمشارك بلا أرقام نسخ ولا درجات. null قبل أي تقديم.
 * changed: عدد فصول chapterDiff بين لقطتي أول تقديم وآخر نسخة (يحسبه الخادم من اللقطتين)، null إن تعذّر
 * @param {{ versions: any[], assessments: any[], changed?: number|null, approvedAt?: string|null }} src
 */
export function evolutionView({ versions = [], assessments = [], changed = null, approvedAt = null }) {
  const subs = [...(versions || [])].filter((v) => v.kind === 'submit').sort((a, b) => a.version - b.version);
  if (!subs.length) return null;
  const rounds = subs.length - 1;
  const first_at = subs[0].created_at || null;
  const levels = growthView({ versions, assessments }, 'participant', 'first_submit');
  return { first_at, approved_at: approvedAt || null, rounds, changed: Number.isFinite(changed) ? changed : null, levels, line_ar: evolutionLineAr({ first_at, rounds, changed, approvedAt }) };
}
/** سطر التطور: «قدّمتها أول مرة في …، ثم حسّنتها مرة واحدة، وتغيّر فيها فصلان، واعتُمدت في …» */
export function evolutionLineAr({ first_at, rounds = 0, changed = null, approvedAt = null }) {
  if (!first_at) return '';
  const parts = [`قدّمتها أول مرة في ${dayAr(first_at)}`];
  parts.push(rounds > 0 ? `ثم حسّنتها ${rounds === 1 ? 'مرة واحدة' : rounds === 2 ? 'مرتين' : `${rounds} ${unitAr(rounds, 'مرات', 'مرة')}`}` : 'ولم تُعد للتحسين');
  if (Number.isFinite(changed) && changed > 0) parts.push(`وتغيّر فيها ${changed === 1 ? 'فصل واحد' : changed === 2 ? 'فصلان' : `${changed} ${unitAr(changed, 'فصول', 'فصلًا')}`}`);
  if (approvedAt) parts.push(`واعتُمدت في ${dayAr(approvedAt)}`);
  return `${parts.join('، ')}.`;
}
const dayAr = (v) => dateAr(String(v || '').slice(0, 10));

export const TREND_AR = Object.freeze({ up: 'تقدّم', same: 'ثبت', down: 'تراجع' });

/** عدد الأبعاد بالعربية: بُعد واحد، بُعدين، 3 أبعاد، 11 بُعدًا @param {number} n */
export function dimsAr(n) {
  if (n === 1) return 'بُعد واحد';
  if (n === 2) return 'بُعدين';
  return `${n} ${unitAr(n, 'أبعاد', 'بُعدًا')}`;
}
/**
 * خلاصة النمو في سطر بأسماء الاتجاهات وعدد الأبعاد وحدها، بلا نسب ولا درجات. للمشارك بصوته، وللفريق بصيغة الغائب
 * @param {{ up: number, same: number, down: number }} s @param {'participant'|'staff'} audience
 */
export function growthSummaryAr(s, audience = 'participant') {
  const me = audience !== 'staff';
  const parts = [
    s.up ? `${me ? 'تقدّمت' : 'تقدّم'} في ${dimsAr(s.up)}` : null,
    s.same ? `${me ? 'وثبتّ' : 'وثبت'} في ${dimsAr(s.same)}` : null,
    s.down ? `${me ? 'وتراجعت' : 'وتراجع'} في ${dimsAr(s.down)}` : null,
  ].filter(Boolean);
  if (!parts.length) return '';
  const first = parts[0].replace(/^و/, '');
  return `${[first, ...parts.slice(1)].join('، ')}.`;
}

/** خيارات المقارنة للفريق: كل نسخة باسم محطتها وتاريخها ورقمها، والنص الحالي آخرها حين يُطلب */
export function compareOptions(versions, withLive = false) {
  const items = journeyItems({ versions, assessments: [] }, 'staff');
  return [...items.map((x) => ({ id: x.id, label: x.label, at: x.at, version: x.version, tags: x.tags })), ...(withLive ? [{ id: LIVE, label: JOURNEY_AR.live, at: null, version: null, tags: [] }] : [])];
}

/** الطرفان الافتراضيان: خط الأساس الحالي مقابل آخر نسخة غيره، أو مقابل النص الحالي إن لم تكن غيره */
export function defaultPair(versions) {
  const base = currentBaseline(versions);
  const last = [...(versions || [])].filter((v) => v.kind !== 'baseline').sort((a, b) => b.version - a.version)[0] || null;
  if (base) return { from: base.id, to: last ? last.id : LIVE };
  const vs = [...(versions || [])].sort((a, b) => a.version - b.version);
  return vs.length >= 2 ? { from: vs[0].id, to: vs[vs.length - 1].id } : vs.length === 1 ? { from: vs[0].id, to: LIVE } : null;
}

/** بصمة المعيار الذي قُيّمت به نسخة: آخر تقييم بشري عليها يحمل درجات (منها تقييم خط الأساس) */
function standardOfVersion(assessments, id) {
  return [...(assessments || [])].filter((a) => a.version_id === id && HUMAN.has(a.kind) && a.scores)
    .sort((a, b) => time(b.created_at) - time(a.created_at))[0]?.rubric_fingerprint || null;
}

/**
 * مقارنة نسختين بأي ترتيب. a وb: { id, label, at, snapshot }. التغيير فصلًا بفصل من chapterDiff نفسه،
 * وعلامة حين قُيّمت النسختان بمعيارين مختلفين (لا يُعاد حساب حكم قديم)
 */
export function compareView(a, b, assessments = []) {
  const fa = standardOfVersion(assessments, a.id), fb = standardOfVersion(assessments, b.id);
  return {
    from: { id: a.id, label: a.label, at: a.at || null }, to: { id: b.id, label: b.label, at: b.at || null },
    chapters: chapterDiff(a.snapshot, b.snapshot),
    rubric_mismatch: !!(fa && fb && fa !== fb),
  };
}
