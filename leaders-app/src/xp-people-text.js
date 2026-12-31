// نصوص «مشاركوك» و«الجلسات والحضور» وطلبات الأقران و«تصفية» على الهاتف. خارج labels.js: تصل مع شاشة الخبير لا مع أول فتح للمنصة
import { cohortAr, countAr, daysObjAr, fmtPct, LEVEL_HIDDEN_AR, riyadhDay, ROLE_AR, TERM_AR, timesObjAr } from '../../supabase/functions/leaders-api/labels.js';
import { orgLabel } from '../../supabase/functions/leaders-api/person-scope.js';

export const XP_PEOPLE_AR = Object.freeze({
  await: 'تنتظر اعتمادك',
  follow: 'تحتاج متابعتك',
  reports: 'تقارير 360',
  list360: (n) => `قائمة 360، ${countAr(n, 'اسم واحد', 'اسمان', 'أسماء', 'اسمًا')}`,
  waiting: (n) => `بانتظارك ${n}`,
  filter: 'تصفية',
  filtered: (what) => `تصفية: ${what}`,
  only: (what) => `المعروض: ${what}.`,
  oneOrg: 'جهة واحدة',
  oneCohort: 'دفعة واحدة',
  map: 'خريطة الدفعة',
  roster: 'كشف الدفعة',
  help: 'ما معنى الأرقام؟',
  // [المصطلح، شرحه]
  defs: Object.freeze([
    ['بانتظارك', 'إجراءات عند هذا المشارك لا يحسمها غيرك.'],
    ['بلا تقدم', 'مضى أسبوع أو أكثر على آخر مَعلم أنجزه.'],
    ['عالق أو متأخر', 'تجاوز مَعلم في مساره موعده، والأيام منذ ذلك الموعد.'],
    ['أنجز', 'نسبة ما أتمّه من رحلته.'],
    ['مبدئي', 'مستوى لم يُعتمد بعد.'],
  ]),
});
export const XP_DAY_AR = Object.freeze({
  today: 'اليوم',
  next: 'ورش الدفعة',
  others: 'ورش أخرى',
  upcoming: 'القادمة',
  none: 'لا جلسات لك الآن. تظهر هنا حين تُحدَّد.',
  help: 'كيف يُسجَّل الحضور؟',
  assignments: (n) => countAr(n, 'دفعة واحدة', 'دفعتان', 'دفعات', 'دفعة'),
  groups: (n) => countAr(n, 'جلسة واحدة', 'جلستان', 'جلسات', 'جلسة'),
});
// ملف المشارك على الهاتف: سطر لكل قسم بقيمته
export const XP_FILE_AR = Object.freeze({
  at: (stage, pct) => [stage ? `في ${stage}` : '', pct != null ? `أنجز ${fmtPct(pct)}` : ''].filter(Boolean).join('، '),
  journey: 'رحلته',
  doc: 'وثيقته',
  contact: 'بريده وجواله',
  mail: 'بريده',
  hidden: 'محجوب',
  none: 'لا شيء بعد',
  unmeasured: 'بلا قياس بعد',
  milestones: (m) => `المنجز ${m?.done ?? 0} من ${m?.total ?? 0}`,
  models: (list = []) => { const w = list.filter((m) => m.status === 'submitted').length; return w ? countAr(w, 'واحد ينتظر التقييم', 'اثنان ينتظران التقييم', 'تنتظر التقييم', 'ينتظر التقييم') : list.length || 'لا شيء بعد'; },
  levelHidden: `مستواه ${LEVEL_HIDDEN_AR}`,
  journeyCut: 'تظهر بقية رحلته بعد قراءة دليله.',
  trend: (v, dir) => [v, { up: 'يتحسن', down: 'يتراجع', flat: 'مستقر' }[dir]].filter(Boolean).join('، '),
  requests: (n) => countAr(n, 'طلب واحد', 'طلبان', 'طلبات', 'طلبًا'),
  asked: (n) => `سأل ${timesObjAr(n)}`,
  applied: (n, all) => `طبّق ${n} من ${all}`,
  phases: (list = []) => (list.includes('pre') && list.includes('post') ? 'قبل البرنامج وبعده' : list.includes('post') ? 'بعد البرنامج' : 'قبل البرنامج'),
  nudges: (n) => countAr(n, 'تذكير واحد', 'تذكيران', 'تذكيرات', 'تذكيرًا'),
  notes: (n) => (n ? countAr(n, 'ملاحظة واحدة', 'ملاحظتان', 'ملاحظات', 'ملاحظة') : null),
});
// رسائل الخبير على الهاتف (MessageCenter.jsx)
export const XP_MSGS_AR = Object.freeze({ deliveryRow: 'بريد ما ينتظر قرارك' });

// «الإشراف» على الهاتف
export const XP_SUP_PHONE_AR = Object.freeze({
  filter: 'تصفية',
  shown: (n) => `المعروض ${n}`,
  help: 'ما معنى هذه الأقسام؟',
  free: 'بلا بنود تنتظرهم',
  asRole: `ما تتخذه هنا يُسجَّل باسم «${ROLE_AR.supervisor}».`,
  judge: (j, oldest, mine = false) => {
    if (!j.pending) return countAr(j.participants || 0, 'مشارك واحد', 'مشاركان', 'مشاركين', 'مشاركًا');
    const n = countAr(j.pending, 'بند واحد', 'بندان', 'بنود', 'بندًا');
    return `ينتظر ${mine ? 'قرارك' : 'قراره'} ${n}${oldest ? `، ${j.pending === 1 ? '' : j.pending === 2 ? 'أقدمهما ' : 'أقدمها '}${oldest}` : ''}`;
  },
  late: (n) => countAr(n, 'واحد تجاوز المهلة', 'اثنان تجاوزا المهلة', 'تجاوزت المهلة', 'تجاوز المهلة'),
});
export const XP_PEER_AR = Object.freeze({
  own: 'أجب أنت أو أغلق الطلب',
  sendFix: 'أرسل التصحيح',
});

/** ما يشترك فيه كل من في القائمة (الجهة والدفعة ودوره): يُقال مرة تحت العنوان، ولا يُعاد في كل صف
 *  @returns {{ line: string, org: boolean, cohort: boolean, role: boolean }} */
export function sharedScope(items = []) {
  const one = (f) => { const v = items.length ? f(items[0]) : ''; return v && items.every((x) => f(x) === v) ? v : ''; };
  const org = one((x) => orgLabel(x) || ''), cohort = one((x) => (x.cohort ? cohortAr(x.cohort) : '')), role = one((x) => (x.advisor ? ROLE_AR.advisorSelf : x.role_ar || ''));
  const line = [org, cohort, role].filter(Boolean).join('، ');
  return { line: line && `${line}.`, org: !!org, cohort: !!cohort, role: !!role };
}

/** سطر المشارك على الهاتف: ما لا يشترك فيه الجميع، ثم مرحلته وما أنجزه ومستواه */
export function personLine(x, shared = {}) {
  const at = x.stage ? (x.sprint ? `${x.sprint.unit} ${x.sprint.n}${x.sprint.of ? ` من ${x.sprint.of}` : ''}: ${x.stage}` : `في ${x.stage}`) : '';
  const level = x.level_ar ? `مستواه ${x.level_ar}${x.approved ? '' : ' (مبدئي)'}` : x.level_hidden ? `مستواه ${LEVEL_HIDDEN_AR}` : 'بلا قياس بعد';
  return [shared.org ? '' : orgLabel(x), shared.cohort || !x.cohort ? '' : cohortAr(x.cohort), shared.role ? '' : x.advisor ? ROLE_AR.advisorSelf : x.role_ar,
    at, x.progress != null ? `أنجز ${fmtPct(x.progress)}` : '', level, x.continuous != null ? `${TERM_AR.continuous} ${fmtPct(x.continuous)}` : ''].filter(Boolean).join('، ');
}

/** «تحتاج متابعتك» على الهاتف: المتأخر ثم من بلا تقدم، وكل مشارك مرة بأسبابه كلها */
export function followList({ idle = [], late = [] } = {}, ageAr = (d) => `منذ ${daysObjAr(d)}`) {
  const m = new Map();
  const add = (x, why) => { const at = m.get(x.participant_id); if (at) { if (!at.why.includes(why)) at.why.push(why); at.mentor ||= x.mentor; } else m.set(x.participant_id, { ...x, why: [why] }); };
  for (const x of late) add(x, `«${x.title}» متأخر ${daysObjAr(x.days)}`);
  for (const x of idle) add(x, `بلا تقدم ${ageAr(x.days)}`);
  return [...m.values()];
}

/** جلسة من يومنا (بتوقيت الرياض) أو قائمة الآن، لا كل ما في نافذة نصف اليوم: جلسة صباح الغد ليست «اليوم» */
export function isToday(s, now = Date.now()) {
  const a = Date.parse(s?.starts_at), b = Date.parse(s?.ends_at);
  if (!Number.isFinite(a)) return !!s?.open;
  return riyadhDay(new Date(a)) === riyadhDay(new Date(now)) || (a <= now && b > now);
}
