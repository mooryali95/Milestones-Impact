// رأس «يومك» في لوحة الخبير (تصور لوحة الخبير، المرحلة 2): منطق خالص بلا واجهة ولا خادم.
// ثلاثة مربعات عمل (في صندوقك ومتأخره، وللقراءة، ومواعيد) وجملة واحدة تلخص اليوم.
// • القرارات والمتأخر من الطابور نفسه (decisionQueue في xp-queue.js، والمهلة من INBOX_KINDS): المصدر الواحد، لا عتبات هنا.
// • «للقراءة» من readingList نفسها التي يعرضها القسم. الأعداد أعداد ما حُمِّل (سقف الخادم يقوله سطر القطع في القسم).
import { readingList } from '../../supabase/functions/leaders-api/model-review.js';
import { XP_QUEUE_AR, XP_TODAY_AR } from '../../supabase/functions/leaders-api/labels.js';
import { decisionQueue } from './xp-queue.js';
import { showReviews } from './xp-team.js';
import { waitAgeAr } from './xp-triage.js';

/**
 * عدّ «راجع» من حمولة xp.reviews كما يعرضها القسم: { decisions, late, oldest, reading }، وnull ما دامت لم تصل أو تعذّرت.
 * @param {any} d حمولة xp.reviews
 * @param {{ finals?: boolean }} [o] finals: التقييمات الختامية نائبًا داخل الطابور (حين تُفتح ملفات المشاركين)
 */
export function reviewTally(d, { finals = true } = {}, now = Date.now()) {
  if (!d?.success) return null;
  if (!showReviews(d)) return { decisions: 0, late: 0, oldest: null, reading: 0 };
  const fin = finals ? d.team_finals || [] : [];
  // تحديثات الوثائق المعتمدة المرسلة للقرار (core_update) من إجمالي الخادم: البند نفسه في «ينتظرني»، فلا يختلف العدّادان
  // وطلبات تعديل البطاقة المعتمدة بإجماليها ومتأخرها بمهلة البطاقة (المرحلة 2 من أعداد الخبير). وقوائم 360 بانتظار الاعتماد
  // تدخل المتأخر وحده هنا (رأس اللوحة يأخذ متأخره من هذه الدالة)، وعددها في الصندوق (inboxTally) لأن قسم «راجع» لا يسردها
  const fin0 = (k) => (Number.isFinite(d[k]) ? d[k] : 0);
  const cuN = fin0('core_updates_counted') + fin0('card_reopens_counted');
  const cuLate = fin0('core_updates_late_counted') + fin0('card_reopens_late_counted') + fin0('f360_late_counted');
  if (!d.advisor) {
    const mine = (d.team_items || []).filter((c) => c.can_decide).length;
    const q = decisionQueue({ finals: fin }, now).filter((r) => !r.test);
    return { decisions: q.length + mine + cuN, late: cuLate, oldest: null, reading: 0 };
  }
  const { groups, gates } = readingList(d.items || [], undefined, 'oldest');
  const q = decisionQueue({ gates, caps: d.capstones || [], finals: fin }, now);
  const late = q.filter((r) => r.age.late > 0);
  const loadedRead = groups.reduce((n, g) => n + g.items.length, 0);
  // العدّاد الصادق الواحد (المرحلة 3، البند 8): من إجماليات الخادم بلا حساب الاختبار (counted)، لا من المحمّل، فيتفق المربع ورأس
  // القسم وسطر القطع ولو قُطعت القائمة. وبلا إجماليات (حمولة أقدم) يُعدّ المحمّل كما كان
  const has = (k) => Number.isFinite(d[k]);
  const finN = decisionQueue({ finals: fin }, now).filter((r) => !r.test);
  const decisions = (has('gates_counted') && has('capstones_counted') ? d.gates_counted + d.capstones_counted + finN.length : q.length) + cuN;
  const lateN = (has('gates_late_counted') && has('capstones_late_counted') ? d.gates_late_counted + d.capstones_late_counted + finN.filter((r) => r.age.late > 0).length : late.length) + cuLate;
  // عمر أقدم المتأخر من المحمّل: صادق ما دام كل المتأخر محمّلًا (الترتيب الافتراضي يحمّله أولًا)، وإلا يُسكت عنه
  const loadedLate = late.filter((r) => !r.test).length;
  return {
    decisions,
    late: lateN,
    oldest: late.length && loadedLate >= lateN ? Math.max(...late.map((r) => r.age.days || 0)) : null,
    reading: has('read_counted') ? d.read_counted : loadedRead,
  };
}

/** جملة اليوم: المتأخر أولًا بعدده وعمر أقدمه، ثم ما ينتظر، ثم ما لا يستعجل، ثم «أنجزت» */
// decisionsOnly: كل ما في decisions قرارات (inboxTally)، وإلا تقول الجملة «بنود» لا «قرارات»
// brief: على الهاتف لا يُقال إلا ما يغيّر العمل: المتأخر والتعذّر والاكتمال، فالعدد قاله العنوان
// failed: تعذّرت قراءة عدد (لا «جارٍ العدّ» إلى الأبد)، وlateMixed: في المتأخر رأي ثانٍ أو تحكيم فيُقال «بند» لا «قرار»
export function todayLine({ decisions = null, late = 0, oldest = null, reading = 0, replies = 0, aside = 0, decisionsOnly = true, lateMixed = false, failed = false, brief = false } = {}) {
  if (failed) return { text: XP_TODAY_AR.failed, done: false, tone: 'bad', failed: true };
  if (decisions == null) return { text: XP_TODAY_AR.unknown, done: false, tone: '' };
  if (late > 0) return { text: (lateMixed ? XP_TODAY_AR.lateItemsLine : XP_TODAY_AR.lateLine)(late, oldest != null ? waitAgeAr(oldest) : ''), done: false, tone: 'bad' };
  if (decisions > 0) return { text: brief ? '' : (decisionsOnly ? XP_TODAY_AR.dueLine : XP_TODAY_AR.dueItemsLine)(decisions), done: false, tone: '' };
  // ما ينتظره خارج أعداد الصندوق، في سطره تحت الرأس
  if (aside > 0) return { text: XP_TODAY_AR.asideLine, done: false, tone: '' };
  if (reading + replies > 0) return { text: brief ? '' : XP_TODAY_AR.lightLine, done: false, tone: '' };
  return { text: brief ? XP_QUEUE_AR.allDoneHint : XP_QUEUE_AR.allDone, done: true, tone: 'ok' };
}

/** أين يقفز مربع «ردود»: أول قسم فيه رد منتظر بترتيب الصفحة */
export function repliesAnchor({ offers = 0, peers = 0, rate = 0 } = {}) {
  if (offers) return 'xp-offers';
  if (peers) return 'xp-peer';
  if (rate) return 'xp-rate';
  return null;
}

// يوم جلسة حضورية: رمزها مفتوح، أو تبدأ خلال اثنتي عشرة ساعة أو بدأت قبلها، أو انتهت منذ أقل منها. حينها يُفتح مقطع
// «القاعة والحضور» المطوي في المرجع وحده (ما لم يختر الخبير مقاطعه)، فلا يبحث المدرب عن الرمز والورقة في قاعة الجلسة
const LIVE_WINDOW = 12 * 36e5;
export function sessionLive(s, now = Date.now()) {
  if (!s) return false;
  if (s.open) return true;
  const start = Date.parse(s.starts_at), end = Date.parse(s.ends_at);
  if (Number.isFinite(start) && Math.abs(start - now) < LIVE_WINDOW) return true;
  return Number.isFinite(start) && Number.isFinite(end) && start <= now && end + LIVE_WINDOW > now;
}

// «جلساتك» عمل لا مرجع حين يكون فيها ما ينتظر الخبير الآن: جلسة فردية أو جماعية في نافذة اليوم (sessionLive)، أو جماعية
// انتهت ولم يُسجَّل حضورها (awaiting من الخادم). حينها يُفتح مقطع «جلساتك» المطوي وحده ما لم يختر الخبير مقاطعه
export function sessionsActionable({ sessions = [], groups = [] } = {}, now = Date.now()) {
  const live = (s) => sessionLive({ starts_at: s.starts_at, ends_at: s.ends_at }, now);
  if ((Array.isArray(groups) ? groups : []).some((g) => g.awaiting || live(g))) return true;
  return (Array.isArray(sessions) ? sessions : []).some((s) => s.status === 'booked' && live(s));
}

// القاعة الحية مفتوحة لدفعته (رد xp.hall بجلسة قائمة): عمل الساعة، فيُفتح مقطع «القاعة والحضور» كما في يوم الجلسة
export const hallActive = (r) => !!(r?.success && r.session);
