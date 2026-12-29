// ════════════════════════════════════════════════════════════════
// صندوق «ينتظرني»: كل ما ينتظر قرار الإدارة في قائمة واحدة بعمره (منطق خالص بلا قاعدة)
// ════════════════════════════════════════════════════════════════
// كان ما ينتظر القرار موزعًا: اعتمادات ومتطلبات في النظرة العامة، ومشاريع التخرج في تبويبها، وطلبات الخبراء وطلبات
// الرعاية وطلبات الحذف وتأكيد الجلسات كل في شاشته (تحليل لوحة الإدارة 2026-11-13). هنا تُجمع بنوعها وعمرها ووجهتها.
// لا يخزّن شيئًا: كل بند من جدوله، والعمر من تاريخه هو. الأقدم أولًا، فما طال انتظاره يُرى أولًا.
import { daysLeft, urgency } from './erasure.js';
import { OPEN_UNOFFERED_HOURS } from './logic.js';
import { pendingKindAr, QUEUE_KIND_AR } from './labels.js';
import { workingDaysSince } from './working-days.js';
import { GRADE_SLA_DAYS } from './grade-wait.js';

export const INBOX_KINDS = {
  approval: { label: pendingKindAr('approval'), tab: 'participants', sla: 2 },
  requirement: { label: pendingKindAr('requirement'), tab: 'participants', sla: 5 },
  // النماذج: ما ينتظر القراءة (ملاحظات لا اعتماد)، وبطاقة المبادرة وحدها بوابة تنتظر الاعتماد («بوابتان، والباقي ملاحظات»،
  // model-review.js readingList)، فتُعدّ كل منهما وحدها كقائمة «للقراءة» في الكتيب. والقراءة
  // محتسبة عند التسليم فلا مهلة لها ولا تأخر (expert-counts.js)
  model: { label: pendingKindAr('model'), tab: 'handbook', sla: null },
  model_gate: { label: pendingKindAr('model_gate'), tab: 'handbook', sla: 3 },
  capstone: { label: pendingKindAr('capstone'), tab: 'capstones', sla: 7 },
  // بقية ما يُراجَع (سلّم الملكية، ownership.js): يظهر في «ينتظرني» حين يصل الإدارة، وقبلها في «عند غيرك» (inbox-ladder.js).
  // مهلها مهل expert-counts.js (null بلا مهلة). page: وجهته صفحة تبويبه حيث يُقرَّر، لا ملف المشارك
  final: { label: pendingKindAr('final'), tab: 'participants', sla: null },
  core_update: { label: pendingKindAr('core_update'), tab: 'capstones', sla: 7, page: true },
  card_reopen: { label: pendingKindAr('card_reopen'), tab: 'capstones', sla: 3, page: true },
  // قرار الإدارة على درجة وثيقة قُيّمت (grade-wait.js): التظلّم المفتوح، والرأي الثاني حين يصل دوره إليها. لا يقررهما
  // خبير فلا يدخلان السلّم. ومهلتهما قبل ما يُوعد به المشارك (APPEAL_REPLY_DAYS)، فيُنبَّه الفريق قبل أن يتأخر عليه
  // at: ما يفتحه في صفحة المبادرة نفسها، موضع القرار على الدرجة
  capstone_appeal: { label: pendingKindAr('capstone_appeal'), tab: 'capstones', sla: GRADE_SLA_DAYS, working: true, page: true, at: 'at=grade' },
  capstone_second: { label: pendingKindAr('capstone_second'), tab: 'capstones', sla: GRADE_SLA_DAYS, working: true, page: true, at: 'at=grade' },
  f360: { label: pendingKindAr('f360'), tab: 'f360', sla: 2, page: true },
  expert_application: { label: pendingKindAr('expert_application'), tab: 'experts', sla: 7 },
  // query: عرض مصفّى في شاشة الوجهة. الطلب بلا خبير يُرى ويُعالج في طلبات الإسناد بعرض «يحتاج تدخلًا»، لا في ملف المشارك
  expert_unmatched: { label: pendingKindAr('expert_unmatched'), tab: 'experts', sla: 3, query: 'view=attention' },
  // طلب خبير بقي مفتوحًا بلا عرض بعد OPEN_UNOFFERED_HOURS: مر عليه المرور الدوري ولم يفلح في عرضه (المرحلة ج1). وقته
  // منذ توقف (updated_at)، ووجهته العرض نفسه «يحتاج تدخلًا» حيث يُسند بـ«غيّر الخبير». sla صفر: متأخر متى مضى عليه يوم
  expert_unoffered: { label: pendingKindAr('expert_unoffered'), tab: 'experts', sla: 0, query: 'view=attention' },
  // badge: تبويب العدّاد حين يختلف عن وجهة البند. طلب الرعاية يُقرَّر في «المدفوعات» (طلبات الرعاية)، وهي في مجموعة «الإعداد»
  // المطوية فلا يُرى عدّادها، والطلب شأن جهة: عدّاده على «الجهات» (ملاحظة المالك 2026-11-24)، من البند نفسه لا عدّ ثانٍ
  // working: المهلة بأيام العمل، وهي وعد المشارك نفسه في صفحته («خلال يومي عمل»)، فلا يتأخر عنده قبل أن يتأخر هنا
  sponsor: { label: pendingKindAr('sponsor'), tab: 'payments', badge: 'orgs', sla: 2, working: true },
  // دفعة وصل مالها ولم تطابق المطلوب فلم يُفتح بها شيء: صاحبها دفع وينتظر، فمتأخرة متى مضى عليها يوم. تُقرَّر من صفحة العملية (file)
  payment_held: { label: pendingKindAr('payment_held'), tab: 'payments', sla: 0, page: true, file: true },
  // urgency: «قريب» و«متأخر» بأيام المهلة على تقويم الرياض (erasure.js)، كالشريط والبطاقة وسطر البند نفسه، لا بأيام UTC
  // منذ الطلب: قرب منتصف ليل الرياض كانا يختلفان يومًا (تصور طلب الحذف 4.7)
  erasure: { label: pendingKindAr('erasure'), tab: 'participants', sla: 30, urgency: (at, now) => urgency(daysLeft(at, now)) },
  // إثبات المستوى (level-proofs.ts): المشارك في رحلته بمستوى مبدئي ولا يتوقف. عند مستشاره أولًا، ويصل الإدارة حين لا مستشار
  // له، أو تتجاوز القراءة مهلتها عند المستشار، أو يعترض فيحسم غير من قرر
  level_proof: { label: pendingKindAr('level_proof'), tab: 'proofs', sla: 3, working: true, page: true },
  // حضور يوم انقضى ولم يُسجَّل، ولا يوم قادم لصاحبه (attendance-care.ts): سطره يفتح ورقة اليوم، ومن فاته يوم فعلًا يُفتح ملفه
  attendance_check: { label: pendingKindAr('attendance_check'), tab: 'activities', sla: 2 },
  coaching_confirm: { label: pendingKindAr('coaching_confirm'), tab: 'activities', sla: 2 },
  // الجلسة الجماعية مع المستشار (المرحلة 5، القرار 9): بند واحد للجلسة لا لكل مدعو، يظهر بعد يومين من نهايتها بلا تأكيد.
  // وقته نهاية الجلسة، فهو متأخر من ظهوره (sla = يوما المهلة)
  coaching_group_confirm: { label: pendingKindAr('coaching_group_confirm'), tab: 'activities', sla: 2, query: 'sub=groups' },
  // مقيّم بلا مؤكِّد (لا مستشار ولا منسق) أو تجاوز مهلة مؤكِّده: يُؤكَّد من طابور «قياس الأثر» (adminAwaitingRaters)
  rater_confirm: { label: pendingKindAr('rater_confirm'), tab: 'impact', sla: 2, query: 'view=raters' },
  // لجنة التحكيم (التصور 2026-12-06، المرحلة الثانية): ما ينتظر الإدارة فيها. قبل الترحيل أو بلا لجنة مفعّلة: لا بنود.
  // المتطوع يُقبل من «لجنة التحكيم» في نافذة الدفعة؛ عدّاده على «المبادرات» مع بقية بنود اللجنة. والباقي عن مبادرة فوجهته صفحتها
  panel_volunteers_pending: { label: pendingKindAr('panel_volunteers_pending'), tab: 'capstones', sla: 3, query: 'view=submitted' },
  panel_overdue: { label: pendingKindAr('panel_overdue'), tab: 'capstones', sla: 0 },
  panel_stuck: { label: pendingKindAr('panel_stuck'), tab: 'capstones', sla: 2 },
  panel_below_quorum: { label: pendingKindAr('panel_below_quorum'), tab: 'capstones', sla: 3 },
  panel_no_summary: { label: pendingKindAr('panel_no_summary'), tab: 'capstones', sla: 2 },
};
const DAY = 864e5;
// late: تجاوز مهلة نوعه. soon: للنوع الذي له مهلة نظامية (urgency) وحده
function toneOf(def, at, days, now) {
  if (def.urgency && at) { const u = def.urgency(at, now); return { late: u === 'late', soon: u === 'soon' }; }
  if (def.working) return { late: !!at && workingDaysSince(at, now) > def.sla, soon: false };
  return { late: days != null && def.sla != null && days > def.sla, soon: false };
}
const daysSince = (iso, now) => (iso ? Math.max(0, Math.floor((now - Date.parse(iso)) / DAY)) : null);

/**
 * يبني قائمة الصندوق من صفوف مصادرها.
 * @param {Record<string, any[]>} src صفوف لكل نوع: { id, participant_id?, title, sub?, org?, at }
 * @param {number} [now]
 */
export function inboxOf(src, now = Date.now()) {
  const items = [];
  for (const [kind, def] of Object.entries(INBOX_KINDS)) {
    for (const r of src?.[kind] || []) {
      const days = daysSince(r.at, now);
      items.push({
        // participant_id: صاحب البند إن كان عن مشارك، يعدّ به نبض الدفعات في «مكتب اليوم» ما ينتظر من أعضاء كل دفعة
        kind, kind_ar: def.label, id: r.id, participant_id: r.participant_id || null, title: r.title || '', sub: r.sub || '', at: r.at || null, days,
        ...toneOf(def, r.at, days, now),
        // org: جهة صاحب البند إن عُرفت، تُعرض تحت اسمه في «القائمة الكاملة». إضافة: قارئ أقدم لا يعرفها لا يتأثر
        ...(r.org ? { org: r.org } : {}),
        // promoted: متطوع رُقّي من قائمة الانتظار لشغور مقعد، يتقدم الصندوق كله حتى يُقرَّر فيه (panelInboxSrc)
        ...(r.promoted ? { top: true } : {}),
        // لماذا وصل البند الإدارة في سلّم الملكية (inbox-ladder.js)
        ...(r.why_ar ? { why_ar: r.why_ar } : {}),
        // الوجهة: عرض نوعها المصفّى إن كان له عرض، وإلا ملف المشارك حين يكون البند عن مشارك، وإلا تبويب نوعه بمعرّفه إن كان له صفحة
        to: r.query || def.query ? { tab: def.tab, id: null, query: r.query || def.query }
          : r.participant_id && !def.page ? { tab: 'participants', id: r.participant_id } : { tab: def.tab, id: def.tab === 'proofs' ? r.participant_id || null : def.file || ['capstones', 'experts'].includes(def.tab) ? r.id : null, ...(def.at ? { query: def.at } : {}) },
      });
    }
  }
  items.sort((x, y) => Number(!!y.top) - Number(!!x.top) || String(x.at || '9').localeCompare(String(y.at || '9')));
  const counts = Object.fromEntries(Object.keys(INBOX_KINDS).map((k) => [k, items.filter((i) => i.kind === k).length]));
  return { items, counts, by_tab: byTabOf(items), total: items.length, late: items.filter((i) => i.late).length, soon: items.filter((i) => i.soon).length };
}

// تبويب عدّاد النوع: badge إن كان له، وإلا تبويب وجهته
export const badgeTabOf = (kind) => INBOX_KINDS[kind]?.badge || INBOX_KINDS[kind]?.tab;

// «العدّ الواحد»: عدّاد كل تبويب في اللوحة من بنود الصندوق نفسه، بتبويب نوعه في INBOX_KINDS (لا جدول ثانٍ)،
// ومعه عدد المتأخر عن مهلته ليحمرّ العدّاد. التبويب بلا بند لا يظهر. الأنواع المتعذرة (skipped) تعالجها الواجهة.
export function byTabOf(items) {
  const out = {};
  for (const i of items || []) {
    const tab = badgeTabOf(i.kind);
    if (!tab) continue;
    const t = (out[tab] ||= { n: 0, late: 0 });
    t.n += 1;
    if (i.late) t.late += 1;
  }
  return out;
}
// تبويبات الأنواع المتعذرة: عدّادها غير معروف، لا صفر
export const tabsOfKinds = (kinds) => [...new Set((kinds || []).map(badgeTabOf).filter(Boolean))];
// حد ظهور الطلب المفتوح بلا عرض في الصندوق (ISO): ما توقف قبله. مصدره OPEN_UNOFFERED_HOURS وحده
export const unofferedBefore = (now = Date.now()) => new Date(now - OPEN_UNOFFERED_HOURS * 36e5).toISOString();
const oldest = (items) => items.reduce((best, i) => (!best || (i.days ?? -1) > (best.days ?? -1) ? i : best), null);
/** ما يُبدأ به: أقدم المتأخر، وإن لم يتأخر شيء فأقدم ما ينتظر. بند بلا مهلة (نموذج للقراءة) لا يسبق قرارًا تأخر */
export function firstOf(items) {
  const late = (items || []).filter((i) => i.late);
  return oldest(late.length ? late : items || []);
}

/**
 * سطر لكل نوع ينتظر: ما فيه متأخر أولًا، ثم الأكثر. plus: نوع بلغ حد قراءته، فعدده «على الأقل»
 * @param {any} d رد admin.inbox
 */
export function kindRows(d) {
  if (!d?.success) return [];
  const items = d.items || [];
  return Object.keys(INBOX_KINDS).map((kind) => {
    const mine = items.filter((i) => i.kind === kind);
    const late = mine.filter((i) => i.late);
    return { kind, label: QUEUE_KIND_AR[kind] || INBOX_KINDS[kind].label, n: d.counts?.[kind] ?? mine.length, plus: (d.capped || []).includes(kind),
      late: late.length, days: firstOf(mine)?.days ?? null, one: mine.length === 1 ? mine[0] : null };
  }).filter((r) => r.n > 0).sort((a, b) => Number(b.late > 0) - Number(a.late > 0) || b.n - a.n);
}
/** رابط الأنواع التي لم تظهر: عددها، وكم نوعًا منها فيه متأخر فلا يختفي التأخر خلف الرابط */
export function moreKindsAr(rows) {
  const n = rows.length, late = rows.filter((r) => r.late > 0).length;
  if (n === 1) return late ? 'ونوع آخر متأخر' : 'ونوع آخر';
  const head = n === 2 ? 'ونوعان آخران' : n <= 10 ? `و${n} أنواع أخرى` : `و${n} نوعًا آخر`;
  return !late ? head : `${head}، ${late === n ? (n === 2 ? 'كلاهما متأخر' : 'كلها متأخرة') : late === 1 ? 'منها واحد متأخر' : late === 2 ? 'منها اثنان متأخران' : `منها ${late} متأخرة`}`;
}
export const kindLateAr = (r) => (r.n === 1 ? 'متأخر' : r.late === r.n ? 'كلها متأخرة' : r.late === 1 ? 'واحدة متأخرة' : r.late === 2 ? 'اثنتان متأخرتان' : `${r.late} متأخرة`);
/** عمر ما يُبدأ به: أقدم المتأخر، وإلا أقدم ما ينتظر */
export const oldestDays = (items) => firstOf(items)?.days ?? null;
/** «قرار واحد ينتظرك»، «قراران ينتظرانك»، «5 قرارات تنتظرك»، «30 قرارًا ينتظرك». plus: العدد «على الأقل» */
export function waitingAr(n, plus = '') {
  if (!plus && n === 1) return 'قرار واحد ينتظرك';
  if (!plus && n === 2) return 'قراران ينتظرانك';
  const r = n % 100;
  return `${n}${plus} ${r >= 3 && r <= 10 ? 'قرارات تنتظرك' : r >= 11 ? 'قرارًا ينتظرك' : 'قرار ينتظرك'}`;
}
export const lateAr = (late, n) => (n === 1 ? 'تأخر عن مهلته' : late === n ? 'كلها تأخرت' : late === 1 ? 'واحد منها تأخر' : late === 2 ? 'اثنان منها تأخرا' : `${late} منها تأخرت`);
export const ageAr = (days) => (days == null ? '' : days === 0 ? 'اليوم' : days === 1 ? 'منذ يوم' : days === 2 ? 'منذ يومين' : days <= 10 ? `منذ ${days} أيام` : `منذ ${days} يومًا`);

// «اعتمد الجاهزين» من الصندوق: المنتظرون الأقدم أولًا (ترتيب الصندوق) حتى حد الطلب الواحد
export const approvalIdsOf = (items, max) => (items || []).filter((i) => i.kind === 'approval').map((i) => i.id).slice(0, max);
// سطر المعاينة تحت الزر: «7 جاهزون، 5 تحتاج نظرك»
export function readyLineAr(ready, held) {
  const r = ready === 1 ? 'واحد جاهز' : `${ready} جاهزون`;
  const h = held === 1 ? 'واحد يحتاج نظرك' : `${held} تحتاج نظرك`;
  return [ready > 0 && r, held > 0 && h].filter(Boolean).join('، ') || 'لا أحد جاهز الآن';
}
