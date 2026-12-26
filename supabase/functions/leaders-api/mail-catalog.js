// ════════════════════════════════════════════════════════════════
// فهرس أنواع البريد (تصور طابور القرار، المرحلة ج «رحلة البريد»): المصدر الواحد لـ«أي بريد هذا»
// ════════════════════════════════════════════════════════════════
// وحدة نقية بلا قاعدة (vitest وDeno). تقرؤها الدالة عند كل إرسال: sendMail في core.ts يصنّف كل رسالة بـ mailTypeOf ويكتب
// نوعها في سجل البريد (leaders.mail_events.mail_type)، ومنه عدّ السبعة أيام. وتقرؤها لوحة الإدارة («رحلة البريد» في مركز
// البريد) لترسم كل نوع: متى يخرج، ولمن، وطبقته، ومفتاحه، وعيّنته من معرض القوالب (MAIL_GALLERY)، ورحلة المشارك مرحلةً مرحلة.
// لا نسخة ثانية لأي قرار هنا: المفتاح يُحسب من مصادره نفسها (سياسة البريد المركزية mailTopicPolicy، وفئات MAIL_CATEGORIES،
// وجدول «التوجيه» wanted، وإعداد طابور القرار)، والفهرس يسمّيها ويربطها فقط. حارس الاختبار يربطه بها: كل فئة وموضوع وحدث ونوع
// في الطابور وقالب في المعرض مما يذكره الفهرس موجود في مصدره، وكل قالب في المعرض له نوع واحد.
import { MAIL_CATEGORIES } from './labels.js';
import { DQ_KINDS, DQ_MODE_AR, dqSettings, dqWhenAr } from './decision-queue.js';
import { CHANNEL_AR, eventOf, wanted } from '../_shared/notify-routing.js';
import { ALERT_INDEX, alertChannel } from './participant-alerts.js';

// ── المراحل: رحلة المشارك كما يعيشها، وما يخرج من بريد في كل منها لكل جمهور ──
export const MAIL_STAGES = Object.freeze([
  { key: 'access', label: 'الدخول والتسجيل', hint: 'أول ما يصله: رمز الدخول وإكمال التسجيل.' },
  { key: 'admission', label: 'القبول والمسار', hint: 'تحديد المستوى، واعتماد المسار، والدفع.' },
  { key: 'qualification', label: 'التأهيل', hint: 'الجلسات، والنماذج وملاحظاتها، وطلبات التوجيه.' },
  { key: 'capstone', label: 'المبادرة', hint: 'بطاقة المبادرة ووثيقتها ومراجعتها وتأييد الراعي.' },
  { key: 'impact', label: 'الأثر والتقدير', hint: 'المقيّمون، وتقييم 360، وتأكيد الأثر.' },
  { key: 'closing', label: 'الختام', hint: 'الفصل الختامي، والقرار الختامي، والشهادة.' },
  { key: 'any', label: 'طوال الرحلة', hint: 'الأمان والخصوصية والتذكيرات.' },
]);
export const MAIL_STAGE_KEYS = Object.freeze(MAIL_STAGES.map((s) => s.key));

export const MAIL_AUDIENCE_AR = Object.freeze({ participant: 'المشارك', expert: 'الخبير', coordinator: 'مسؤول الجهة', ops: 'الإدارة', external: 'خارج المنصة' });
// الطبقة: كيف يخرج البريد من حيث الزمن
export const MAIL_LAYER_AR = Object.freeze({
  instant: 'فوري', grouped: 'طابور القرار', digest: 'ملخص دوري', scheduled: 'مهمة مجدولة', routed: 'عبر «قواعد التنبيهات»', platform: 'في المنصة وحدها',
});

// ── الأنواع ──
// key: يُكتب في mail_events.mail_type (40 حرفًا على الأكثر)، فلا يتغير بعد نشره. match: قواعد التصنيف، تكفي إحداها، والقاعدة
// تطابق إن طابقت كل حقولها: kind نوع العدّ، category فئة الرسالة، topic موضوعها، ref وnote بادئة مرجع البريد ومرجع الإشعار،
// subject نمط عنوانها، bulk الجماعي. الأدق (حقول أكثر) يسبق الأعم، وعند التساوي ترتيب الفهرس. topics: مواضيع سياسة البريد
// المركزية التي تخصه، وevents: أحداث «التوجيه»، وdq: نوعه في طابور القرار، وgallery: قوالبه في المعرض.
/** @typedef {{ key: string, audience: string, stage: string | null, layer: string, label: string, when: string, match: Record<string, any>[], topics: string[], events: string[], gallery: string[], category?: string, dq?: string }} MailType */
/** @param {string} key @param {string} audience @param {string | null} stage @param {string} layer @param {string} label @param {string} when @param {Record<string, any>} [extra] @returns {Readonly<MailType>} */
const T = (key, audience, stage, layer, label, when, extra = {}) => Object.freeze({ key, audience, stage, layer, label, when, match: [], topics: [], events: [], gallery: [], ...extra });

// القنوات بأسمائها من جدول «التوجيه»
const channelsAr = (w) => ['email', 'slack', 'digest'].filter((c) => w[c]).map((c) => CHANNEL_AR[c]).join(' و') || CHANNEL_AR.log;
// ما يتبع الإعداد الحي يُبنى منه، فلا رقم ولا حال مكتوبة قد تتغير: افتراضه هنا، والعرض من liveWhen بالإعداد الساري
const END_PENDING_LEAD = 'حين تنتهي الدفعة ووثيقة المشارك لم تُقيَّم بعد.';
function endPendingWhen(dq, routing = null) {
  if (dqSettings(dq).admin_route !== true) return `${END_PENDING_LEAD} ونسخة الإدارة بريد مباشر إلى بريد التنبيه.`;
  return `${END_PENDING_LEAD} ونسخة الإدارة كما يقرر «قواعد التنبيهات»: ${channelsAr(wanted('capstone_end_pending', routing))}.`;
}
/** @param {any} t @param {{ dq?: any, routing?: any }} ctx */
export function liveWhen(t, ctx = {}) {
  if (t.key === 'decision-queue') return dqWhenAr(ctx.dq);
  if (t.key === 'capstone-end-pending') return endPendingWhen(ctx.dq, ctx.routing);
  return t.when;
}

// ما افتراضه المنصة وحدها (participant-alerts.js)، ومعه اطلاع الجهة الموقوف
const PLATFORM_TOPICS = [...Object.values(ALERT_INDEX).filter((a) => a.channel === 'platform').map((a) => a.key), 'org-access', 'broadcast-platform'];

export const MAIL_TYPES = Object.freeze([
  // ── المشارك ──
  T('code', 'participant', 'access', 'instant', 'رمز الدخول', 'حين يطلب رمز الدخول أو يبدأ التسجيل. لمسؤول الجهة والخبير رمزهما كذلك.',
    { match: [{ kind: 'code' }], gallery: ['signin', 'register', 'coord-signin'] }),
  T('account-security', 'participant', 'any', 'instant', 'أمان الحساب', 'دخول من جهاز جديد، أو إضافة مفتاح مرور، أو بوابة أخرى غير بوابته.',
    { category: 'essential', match: [{ category: 'essential', subject: /جهاز|دخول جديد|مفتاح مرور|بوابتك/ }], gallery: ['passkey-added', 'new-device'] }),
  T('privacy-erasure', 'participant', 'any', 'instant', 'حذف البيانات', 'حين يطلب حذف بياناته، وعند تنفيذه أو رده أو سحبه.',
    { category: 'essential', match: [{ category: 'essential', subject: /حذف/ }], gallery: ['erase-request', 'erase-done', 'erase-declined', 'erase-withdrawn'] }),
  T('payment', 'participant', 'admission', 'instant', 'الدفع والاسترداد', 'حين يصل دفعه، أو يُسترد، أو لا يكتمل.',
    { category: 'essential', match: [{ category: 'essential', subject: /دفع|استرداد|استرد/ }], gallery: ['pay-receipt', 'pay-refund', 'pay-refund-partial', 'pay-abandon'] }),
  T('essential-other', 'participant', 'any', 'instant', 'رسائل الحساب الأخرى', 'ما سوى ذلك من رسائل الحساب الضرورية.',
    { category: 'essential', match: [{ category: 'essential' }], gallery: ['org-access'] }),
  T('track-approved', 'participant', 'admission', 'instant', 'اعتماد المستوى والمسار', 'حين تعتمد الإدارة مستواه أو مساره، ومعه رابط الدفع إن لزم.',
    { category: 'journey', match: [{ category: 'journey', subject: /^اعتُمد (مسارك|مستواك)/ }], gallery: ['approved', 'approved-pay'] }),
  T('level-confirmed', 'participant', 'qualification', 'instant', 'ثبوت المستوى', 'حين يثبت مستواه في الأطر الثلاثة بعد أن بدأ رحلته بمستوى مبدئي، مرة واحدة.',
    { category: 'journey', topics: ['level-confirmed'], match: [{ topic: 'level-confirmed' }, { category: 'journey', subject: /^ثبت مستواك/ }], gallery: ['level-confirmed'] }),
  T('retake', 'participant', 'admission', 'instant', 'إعادة قياس المستوى', 'حين تطلب الإدارة منه إعادة قياس تحديد المستوى.',
    { category: 'journey', match: [{ category: 'journey', subject: /إعادة قياس/ }], gallery: ['retake'] }),
  T('work-review', 'participant', 'qualification', 'instant', 'ملاحظات العمل والنماذج', 'حين يعيد المستشار عملًا أو نموذجًا بملاحظة. الاعتماد وحده يُكتب في المنصة بلا بريد.',
    { category: 'journey', topics: ['review-returned', 'model-returned'], match: [{ topic: 'review-returned' }, { topic: 'model-returned' }, { category: 'journey', subject: /رحلتك|نموذجك/ }], gallery: ['review-ok', 'review-returned'] }),
  T('closing', 'participant', 'closing', 'instant', 'الختام والشهادة', 'فتح الفصل الختامي، والقرار الختامي، وتأكيد الاسم، وصدور الشهادة.',
    { category: 'journey', match: [{ category: 'journey', subject: /شهاد|الختام|ختامي|اجتزت/ }], gallery: ['certificate', 'final-extend', 'final-fail'] }),
  T('capstone-participant', 'participant', 'capstone', 'instant', 'وثيقة المبادرة للمشارك', 'ملاحظات المستشار أو الراعي على وثيقته، وقرار تحديثها أو تظلمه.',
    { category: 'journey', topics: ['capstone-notes', 'sponsor-declined'], match: [{ topic: 'capstone-notes' }, { topic: 'sponsor-declined' }, { category: 'journey', subject: /مبادرت|تظلمك/ }] }),
  T('journey-other', 'participant', 'qualification', 'instant', 'تحديثات الرحلة الأخرى', 'ما سوى ذلك من تحديثات رحلته التي تُرسل بالبريد.',
    { category: 'journey', match: [{ category: 'journey' }] }),
  T('sessions', 'participant', 'qualification', 'instant', 'الجلسات والورش', 'دعوة الجلسة وتغييرها وإلغاؤها وتذكيرها، والجلسة الجماعية مع المستشار.',
    { category: 'sessions', match: [{ category: 'sessions' }],
      gallery: ['workshop-invite', 'workshop-invite-trainer', 'workshop-change', 'workshop-cancel', 'workshop-cancel-stale', 'workshop-undate', 'group-session-invite', 'group-session-change', 'group-session-cancel', 'group-session-removed', 'workshop-day', 'workshop-hour', 'session-invite', 'session-cancel', 'session-reminder'] }),
  T('f360-participant', 'participant', 'impact', 'instant', 'تقييم 360 للمشارك', 'حين يعيد المستشار قائمة مقيّميه، أو يصير تقريره متاحًا.',
    { category: 'experts', match: [{ category: 'experts', subject: /360|تقرير|قائمة/ }], gallery: ['f360-returned', 'f360-released'] }),
  T('participant-experts', 'participant', 'qualification', 'instant', 'الخبراء والمقيّمون', 'خبيره المسند، ورسائل الخبير وجلساته، ورده على سؤال من الكتاب، ومقيّم لم يُعتمد.',
    { category: 'experts', topics: ['book-answer'], match: [{ topic: 'book-answer' }, { category: 'experts' }] }),
  T('reminders', 'participant', 'any', 'scheduled', 'التذكيرات والمتابعة', 'تذكير خطوته التالية، وإكمال التسجيل والقياس، والمسار الذي ينتظره، ومتابعة الأثر.',
    { category: 'reminders', topics: ['nudge'], match: [{ topic: 'nudge' }, { category: 'reminders' }], gallery: ['reminder', 'stuck', 'pay-reminder'] }),
  T('observation', 'participant', 'any', 'instant', 'ملاحظة أو تنبيه في ملفه', 'حين تكتب الإدارة أو المستشار ملاحظة وتُعلَّم «يراها المشارك».',
    { category: 'journey', topics: ['observation'], match: [{ topic: 'observation' }], gallery: ['observation'] }),
  T('broadcast', 'participant', 'any', 'instant', 'تنبيه من الإدارة', 'حين ترسله الإدارة من «أرسل تنبيهًا» إلى شخص أو دفعة أو مجموعة أو جهة.',
    { category: 'journey', topics: ['broadcast'], match: [{ topic: 'broadcast' }], gallery: ['broadcast'] }),
  T('platform-only', 'participant', 'qualification', 'platform', 'إعلامات للاطلاع', 'الاعتمادات والانتقالات والإتاحات وما شابهها: تُكتب في مركز رسائله، ولا يخرج منها بريد إلا ما فُعّل بريده في «قواعد التنبيهات».',
    { topics: PLATFORM_TOPICS, match: PLATFORM_TOPICS.map((topic) => ({ topic })) }),

  // ── خارج المنصة: من لا حساب له ──
  T('rater-request', 'external', 'impact', 'instant', 'طلب التقدير للمقيّم', 'حين يُعتمد مقيّم، وتذكيره قبل إغلاق تقييم 360.',
    { category: 'request', match: [{ category: 'request', ref: 'rater:' }, { category: 'request', subject: /تقدير|تقديرك/ }], gallery: ['rater', 'f360-invite', 'f360-reminder'] }),
  T('sponsor-request', 'external', 'capstone', 'instant', 'طلب تأييد الراعي', 'حين يرسل المشارك وثيقته للراعي، وتذكيره قبل انتهاء الطلب.',
    { category: 'request', match: [{ category: 'request', subject: /تأييد/ }] }),
  T('agreement-confirm', 'external', 'qualification', 'instant', 'تأكيد اتفاق التعلم', 'حين يرسل المشارك اتفاق تعلمه لمديره ليؤكده.',
    { category: 'request', topics: ['agreement-confirm'], match: [{ topic: 'agreement-confirm' }] }),
  T('impact-confirm', 'external', 'impact', 'instant', 'تأكيد الأثر', 'حين يطلب المشارك من الراعي تأكيد أثر مبادرته.',
    { category: 'request', match: [{ category: 'request' }] }),

  // ── الخبير: ما ينتظر قراره (طابور القرار) ──
  T('decision-queue', 'expert', null, 'grouped', 'بريد «بانتظار قرارك» المجمّع', dqWhenAr(null),
    { category: 'expert_work', match: [{ ref: 'decision-queue:' }], gallery: ['decision-queue'] }),
  T('card-review', 'expert', 'capstone', 'grouped', 'بطاقة مبادرة بانتظار الاعتماد', 'حين يسلّم المشارك بطاقة مبادرته، وهو ينتظر اعتمادها.',
    { category: 'expert_work', dq: 'card', events: ['card_team_review'], match: [{ note: 'model:' }], gallery: ['card-gate'] }),
  T('capstone-end-pending', 'expert', 'closing', 'grouped', 'وثيقة معلّقة بعد انتهاء الدفعة', endPendingWhen(null),
    { category: 'expert_work', dq: 'capstone', events: ['capstone_end_pending'], match: [{ note: 'capstone:', subject: /معلّقة بعد انتهاء الدفعة/ }], gallery: ['end-pending'] }),
  T('capstone-review', 'expert', 'capstone', 'grouped', 'وثيقة مبادرة بانتظار المراجعة', 'حين يقدّم المشارك وثيقته أو يعيدها بعد تحسينها، أو يطلب تحديث وثيقة معتمدة.',
    { category: 'expert_work', dq: 'capstone', events: ['capstone_team_review', 'capstone_update_team_review'], match: [{ note: 'capstone:' }], gallery: ['capstone-reviewer'] }),
  T('peer-request', 'expert', 'qualification', 'grouped', 'طلب توجيه', 'حين يطلب المشارك توجيه مستشاره.',
    { category: 'expert_work', dq: 'peer', match: [{ note: 'peer:' }] }),
  T('f360-list', 'expert', 'impact', 'grouped', 'قائمة مقيّمي 360', 'حين يرسل المشارك قائمة مقيّميه لاعتمادها.',
    { category: 'expert_work', dq: 'f360', match: [{ note: 'f360:' }], gallery: ['f360-list'] }),
  T('rater-confirm', 'expert', 'impact', 'grouped', 'مقيّم بانتظار التأكيد', 'حين يضيف المشارك مقيّمًا يحتاج تأكيد مستشاره.',
    { category: 'expert_work', dq: 'rater', match: [{ note: 'rater-confirm:' }] }),
  T('panel-assigned', 'expert', 'capstone', 'grouped', 'تحكيم مبادرة في لجنة التحكيم', 'حين تُسند إليه مبادرة للتحكيم. يجتمع ما أُسند في بريد واحد مرة في اليوم.',
    { category: 'expert_work', dq: 'panel', match: [{ note: 'panel:a:' }] }),
  T('expert-offer', 'expert', 'qualification', 'instant', 'عرض خدمة على الخبير', 'حين يُعرض عليه طلب خدمة، وتذكيره قبل انتهاء مهلته. يبقى فوريًا لأن مهلته ساعات ورابطه لمرة واحدة.',
    { category: 'expert_work', match: [{ note: 'offer:' }] }),

  // ── الخبير: للاطلاع ──
  T('expert-digest', 'expert', 'qualification', 'digest', 'ملخص النماذج اليومي', 'الثامنة صباحًا بما سُلّم منذ أمس، ومعه سطر بعدد ما ينتظر قراره. لمن في الطابور أن يجعله أسبوعيًا أو يوقفه.',
    { category: 'expert_digest', match: [{ ref: 'model-digest:', category: 'expert_digest' }], gallery: ['model-digest'] }),
  T('supervisor-digest', 'expert', null, 'digest', 'ملخص المشرف', 'يوميًا لمن يشرف على مشاركين بلا مستشار.',
    { category: 'expert_digest', match: [{ ref: 'fallback-digest:' }] }),
  T('expert-digest-other', 'expert', 'impact', 'instant', 'إعلامات الخبير', 'جاهزية تقرير 360 وما شابهها مما يقرؤه الخبير للاطلاع.',
    { category: 'expert_digest', match: [{ category: 'expert_digest' }], gallery: ['f360-ready'] }),
  T('expert-sessions', 'expert', 'qualification', 'instant', 'ورش الخبير وجلساته', 'تكليفه مدربًا لورشة أو مستشارًا لجلسة جماعية، وموعد جلسته الفردية وتذكيرها، وتغيير موعدها أو إلغاؤها.',
    { category: 'expert_work', match: [{ category: 'expert_work', bulk: true }],
      gallery: ['workshop-invite-to-trainer', 'workshop-change-trainer', 'workshop-undate-trainer', 'workshop-release-trainer', 'workshop-cancel-trainer', 'workshop-restore-trainer', 'group-session-expert', 'session-invite-expert', 'session-cancel-expert', 'session-reminder-expert'] }),
  T('expert-network', 'expert', null, 'instant', 'شبكة الخبراء والتكليف', 'دعوته إلى الشبكة أو مراجعة الكتاب الأم، واعتماده، وتكليفه في فريق دفعة.',
    { category: 'expert_work', match: [{ category: 'expert_work', ref: 'cohort:' }, { category: 'expert_work', ref: 'org:' }, { category: 'expert_work', subject: /شبكة|الكتاب الأم|انضمامك/ }], gallery: ['team-assigned'] }),
  T('final-sign', 'expert', 'closing', 'instant', 'تقييم ختامي ينتظر توقيعك', 'حين يُرفع تقييم ختامي بسياسة «الجميع»: إشعار لكل موقّع مطلوب، وتذكير واحد قبل انقضاء مهلة الغياب بيومين. فوري لأن المهلة تُعدّ من الإشعار.',
    { category: 'expert_work', match: [{ ref: 'final-sign' }] }),
  T('expert-work-other', 'expert', 'qualification', 'instant', 'عمل الخبير الآخر', 'ما سوى ذلك من عمله: اتصال فوري من مشارك، وطلب رأي ثانٍ.',
    { category: 'expert_work', match: [{ category: 'expert_work' }] }),

  // ── مسؤول الجهة ──
  T('coord-work', 'coordinator', null, 'instant', 'عمل الجهة', 'دعوة البوابة، والاستحقاقات والمقاعد، وما ينتظر تأكيده.',
    { category: 'coord_work', match: [{ category: 'coord_work' }], gallery: ['coord-invite'] }),
  T('coord-weekly', 'coordinator', null, 'digest', 'ملخص الجهة الأسبوعي', 'أسبوعيًا بمؤشرات جهته.',
    { category: 'coord_digest', match: [{ category: 'coord_digest' }], gallery: ['coord-weekly'] }),

  // ── الإدارة ──
  T('admin-initiative', 'ops', 'capstone', 'routed', 'المبادرة بلا مستشار', 'حين تصل بطاقة أو وثيقة لمشارك بلا مستشار، أو تبقى وثيقة معلّقة بعد انتهاء الدفعة.',
    { category: 'ops', events: ['card_team_review', 'capstone_team_review', 'capstone_update_team_review', 'capstone_end_pending'], match: [] }),
  T('admin-digest', 'ops', null, 'digest', 'الملخص اليومي للإدارة', 'التاسعة صباحًا بما وُجّه إلى الملخص من «قواعد التنبيهات»، ومنه سطر الوثائق المعلّقة.',
    { category: 'ops', match: [{ ref: 'digest:' }] }),
  T('admin-model-digest', 'ops', 'qualification', 'digest', 'ملخص النماذج لفريق البرنامج', 'يوميًا بما سلّمه مشاركون بلا مستشار.',
    { category: 'ops', match: [{ ref: 'model-digest:', category: 'ops' }] }),
  T('cohort-weekly', 'ops', null, 'scheduled', 'ملخص الدفعة الأسبوعي', 'أسبوعيًا لكل دفعة جارية.',
    { category: 'ops', events: ['cohort_weekly'], match: [{ ref: 'cohort-weekly:' }], gallery: ['cohort-weekly'] }),
  T('admin-weekly-health', 'ops', null, 'scheduled', 'تقرير الأسبوع للإدارة', 'أسبوعيًا بحال المنصة وما يحتاج تدخلًا.',
    { category: 'ops', match: [{ category: 'ops', subject: /^تقرير الأسبوع/ }], gallery: ['health'] }),
  T('admin-notice', 'ops', null, 'routed', 'إشعارات الإدارة', 'الدفعات والطلبات وما يمر بـ«قواعد التنبيهات» فيصل بريدًا بحسب صفه.',
    { category: 'ops', match: [{ category: 'ops' }], gallery: ['pay-owner', 'pay-owner-over', 'erase-owner'] }),
  T('ops-alert', 'ops', null, 'instant', 'تنبيهات التشغيل والأمان', 'عطل تشغيلي، أو تغيير مفتاح أو توجيه، أو تعذّر Slack.',
    { match: [{ kind: 'alert' }], gallery: ['ops-alert', 'agent-key'] }),
]);
export const MAIL_TYPE_INDEX = Object.freeze(Object.fromEntries(MAIL_TYPES.map((t) => [t.key, t])));
// النسخة التجريبية من المعرض: تُعدّ بنوعها فلا تدخل عدّ أي نوع حقيقي
export const TEST_MAIL_TYPE = 'test';

// ── التصنيف ──
// قاعدة الفئة وحدها احتياط النوع: تأتي بعد كل قاعدة أدق أيًّا كان ترتيبها
// والموضوع أدقها كلها: يعلنه المرسل صراحة، فلا يسبقه تخمين من العنوان
const fieldsOf = (m) => (m.topic ? 9 : Object.keys(m).length === 1 && m.category ? 0 : Object.keys(m).length);
// القواعد مرتبة: الأدق أولًا، ثم ترتيب الفهرس
const RULES = MAIL_TYPES.flatMap((t, i) => t.match.map((m) => ({ type: t.key, m, i }))).sort((a, b) => fieldsOf(b.m) - fieldsOf(a.m) || a.i - b.i);
const starts = (v, p) => typeof v === 'string' && v.startsWith(p);
function hit(m, x) {
  if (m.kind && x.kind !== m.kind) return false;
  if (m.category && x.category !== m.category) return false;
  if (m.topic && x.topic !== m.topic) return false;
  if (m.ref && !starts(x.ref, m.ref)) return false;
  if (m.note && !starts(x.noteRef ?? x.ref, m.note)) return false;
  if (m.bulk && x.kind !== 'bulk') return false;
  if (m.subject && !m.subject.test(String(x.subject || ''))) return false;
  return true;
}
/**
 * نوع الرسالة من سياقها كما يمرره sendMail: { kind, category, topic, ref, noteRef, subject }. null لما لا يعرفه الفهرس.
 * @param {{ kind?: string, category?: string | null, topic?: string | null, ref?: string | null, noteRef?: string | null, subject?: string | null }} x
 */
export function mailTypeOf(x = {}) {
  for (const r of RULES) if (hit(r.m, x)) return r.type;
  return null;
}
// بريد الإدارة الذي يمر بحدث «التوجيه» (ownerNotice): نوعه من الحدث، وإلا «إشعارات الإدارة»
export const mailTypeOfEvent = (event) => {
  const k = eventOf(event).key;
  return MAIL_TYPES.find((t) => t.audience === 'ops' && t.layer === 'routed' && t.events.includes(k))?.key ?? 'admin-notice';
};

// ── المفتاح: ما يحكم خروج النوع الآن، من مصدره نفسه ──
// ctx: { topicPolicy: (topic) => 'send'|'platform'|'off' (mailTopicPolicy في core.ts بما عدّلته الإدارة)، dq: إعداد decision_queue، routing: إعداد التوجيه }
// where: أين يُغيَّر: routing (قسم «التوجيه»)، messages (مركز رسائل صاحبه)، null لا مفتاح
function dqLine(dq) {
  const n = dq.experts?.length || 0;
  if (dq.enabled) return { state: 'on', label: `مجمّع للجميع (${DQ_MODE_AR[dq.default_mode] || DQ_MODE_AR.grouped} افتراضًا)، ومن اختار «${DQ_MODE_AR.instant}» يصله فورًا` };
  if (n) return { state: 'partial', label: `مجمّع لخبراء التجربة (${n})، وفوري لكل عنصر لغيرهم` };
  return { state: 'off', label: `${DQ_MODE_AR.instant}: طابور القرار مطفأ` };
}
/** @param {any} t @param {{ topicPolicy?: (t: string) => string, dq?: any, routing?: any }} ctx */
export function switchOf(t, ctx = {}) {
  const dq = dqSettings(ctx.dq);
  const policy = ctx.topicPolicy || ((k) => (alertChannel(k) === 'email' ? 'send' : alertChannel(k)));
  const sent = t.topics.filter((x) => policy(x) === 'send');
  if (t.layer === 'platform') {
    return sent.length ? { state: 'partial', label: `بريد لـ: ${sent.map((x) => ALERT_INDEX[x]?.label || x).join('، ')}. وما عداها في مركز رسائله وحده`, where: 'routing' }
      : { state: 'off', label: 'لا بريد: في مركز رسائل صاحبه وحده', where: 'routing' };
  }
  if (t.key === 'decision-queue') {
    const d = dqLine(dq);
    return { state: d.state === 'off' ? 'off' : d.state, label: d.state === 'off' ? 'مطفأ: كل عنصر يصل ببريده الفوري كما كان' : d.label, where: 'routing' };
  }
  if (t.audience === 'ops' && t.events.length) {
    const lines = t.events.map((e) => `${eventOf(e).label}: ${channelsAr(wanted(e, ctx.routing))}`);
    if (t.key === 'admin-initiative' && dq.admin_route !== true) return { state: 'on', label: 'بريد مباشر إلى بريد التنبيه كما كان، ومروره بـ«قواعد التنبيهات» مطفأ', where: 'routing' };
    const off = t.events.every((e) => !Object.values(wanted(e, ctx.routing)).some(Boolean));
    return { state: off ? 'off' : 'on', label: lines.join('؛ '), where: 'routing' };
  }
  if (t.dq) {
    const d = dqLine(dq);
    return { state: 'on', label: d.label, where: 'routing' };
  }
  // نوع كل رسائله من مواضيع مضبوطة: أُطفئ بريدها كلها أو بعضها من «تنبيهات المشارك»
  const only = t.topics.length > 0 && t.match.every((m) => m.topic);
  if (only && !sent.length) return { state: 'off', label: 'لا بريد: في مركز رسائل صاحبه وحده', where: 'routing' };
  if (sent.length < t.topics.length) return { state: 'partial', label: `بلا بريد: ${t.topics.filter((x) => !sent.includes(x)).map((x) => ALERT_INDEX[x]?.label || x).join('، ')}`, where: 'routing' };
  if (t.key === 'expert-digest') return { state: 'on', label: 'يومي، ويكتمه الخبير من رسائله، ولمن في الطابور أن يجعله أسبوعيًا', where: 'messages' };
  const cat = t.category ? MAIL_CATEGORIES[t.category] : null;
  if (cat && !cat.locked) return { state: 'on', label: 'يصل، ويكتمه صاحبه من مركز رسائله', where: 'messages' };
  if (t.audience === 'ops') return { state: 'on', label: 'يصل بريد التنبيه دائمًا', where: null };
  return { state: 'on', label: 'يصل دائمًا', where: null };
}

/**
 * عرض «رحلة البريد»: كل نوع بمفتاحه الحي وعدد سبعة أيامه وعيّناته، والمراحل بأنواعها لكل جمهور.
 * counts: { [type]: { sent, lost } } أو null قبل الترحيل. gallery: [{ key, label }] من المعرض نفسه.
 * @param {{ counts?: Record<string, { sent: number, lost: number }> | null, gallery?: { key: string, label: string }[], ctx?: any }} o
 */
export function journeyView({ counts = null, gallery = [], ctx = {} } = {}) {
  const g = Object.fromEntries(gallery.map((x) => [x.key, x]));
  const types = MAIL_TYPES.map((t) => {
    const cat = t.category ? MAIL_CATEGORIES[t.category] : null;
    const c = counts ? counts[t.key] || { sent: 0, lost: 0 } : null;
    return {
      key: t.key, label: t.label, when: liveWhen(t, ctx), audience: t.audience, audience_ar: MAIL_AUDIENCE_AR[t.audience],
      stage: t.stage, layer: t.layer, layer_ar: MAIL_LAYER_AR[t.layer], category_ar: cat?.label ?? null,
      dq: t.dq ? DQ_KINDS[t.dq].label : null, switch: switchOf(t, ctx),
      sent7: c ? c.sent : null, lost7: c ? c.lost : null,
      samples: t.gallery.filter((k) => g[k]).map((k) => ({ key: k, label: g[k].label })),
    };
  });
  const stages = MAIL_STAGES.map((s) => ({ ...s, lanes: Object.fromEntries(Object.keys(MAIL_AUDIENCE_AR).map((a) => [a, types.filter((t) => t.stage === s.key && t.audience === a).map((t) => t.key)])) }));
  const other = counts ? Object.entries(counts).filter(([k]) => !MAIL_TYPE_INDEX[k] && k !== TEST_MAIL_TYPE).reduce((n, [, v]) => n + v.sent, 0) : null;
  return { types, stages, unclassified7: other, counts_ready: !!counts };
}

/** عدّ صفوف السجل { mail_type, status } لكل نوع: المرسل، وما لم يخرج (حُجب أو رُفض). بلا نوع: «__none» */
export function tallyTypes(rows = []) {
  /** @type {Record<string, { sent: number, lost: number }>} */
  const out = {};
  for (const r of rows) {
    const k = r.mail_type || '__none';
    const c = (out[k] ||= { sent: 0, lost: 0 });
    if (r.status === 'sent') c.sent++; else c.lost++;
  }
  return out;
}
