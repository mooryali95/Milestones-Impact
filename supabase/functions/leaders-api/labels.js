// ════════════════════════════════════════════════════════════════
// قاموس المسميات: المصدر الوحيد لكل اسم يظهر في المنصة
// ════════════════════════════════════════════════════════════════
// يستورده الخادم وتطبيق المشارك ولوحة الإدارة ووثائق الطباعة. لا يُعرَّف أي
// من هذه الأسماء في ملف آخر؛ فحص tests/single-source يمنع النسخ.
// المفاتيح تطابق قيود قاعدة البيانات (leaders.dimensions وleaders.levels وقيود الحالة).

// ════ قاموس بوابات الفريق (بوابات الخبير والمشرف والجهة، 2026-12-21): المصدر الواحد لأسماء الأدوار والمصطلحات وأنواع البنود ════
// الأدوار: اسم واحد لكل دور في التطبيقين والخادم. advisorSelf ما يقرؤه المستشار عن نفسه في قائمته
export const ROLE_AR = Object.freeze({ advisor: 'مستشار الدفعة', advisorSelf: 'أنت مستشار الدفعة', supervisor: 'المشرف العام', org: 'مسؤول الجهة', orgAny: 'مسؤول جهة', orgs: 'مسؤولو الجهات', admin: 'الإدارة', expert: 'الخبير', participant: 'المشارك' });
// المصطلحات الثلاثة: «قرار» لما يحبس مشاركًا حتى يُحسم، و«تقدير» لمستوى المعيار، و«تقييم» للنجوم
export const TERM_AR = Object.freeze({ decision: 'قرار', score: 'تقدير', rating: 'تقييم', continuous: 'التقييم المستمر' });
// أنواع البنود: name في القوائم والشاشات، وshort شارة الصف، وmany شريحة الصندوق بعددها، وpending بند «ينتظرني» في الإدارة
// (وبلا pending يُقال name)، وrow سطره في «القائمة الكاملة» (وبلا row يُقال name). مفاتيحها أنواع INBOX_KINDS وOVERVIEW_KINDS وما ينفرد به صندوق الخبير
export const ITEM_KIND_AR = Object.freeze({
  model_gate: Object.freeze({ name: 'بطاقة المبادرة', short: 'بطاقة', many: 'بطاقات', pending: 'بطاقة مبادرة للاعتماد' }),
  capstone: Object.freeze({ name: 'وثيقة المبادرة', short: 'وثيقة', many: 'وثائق', pending: 'وثيقة مبادرة' }),
  final: Object.freeze({ name: 'التقييم الختامي', short: 'تقييم ختامي', many: 'تقييمات ختامية' }),
  model: Object.freeze({ name: 'نموذج للقراءة', short: 'نموذج', many: 'قراءة' }),
  core_update: Object.freeze({ name: 'تحديث وثيقة معتمدة', short: 'طلب تعديل', many: 'طلبات تعديل' }),
  card_reopen: Object.freeze({ name: 'طلب تعديل بطاقة معتمدة', short: 'طلب تعديل', many: 'طلبات تعديل' }),
  capstone_appeal: Object.freeze({ name: 'تظلّم من درجة وثيقة' }),
  capstone_second: Object.freeze({ name: 'رأي ثانٍ ينتظر قرارك' }),
  final_returned: Object.freeze({ name: 'تقييم ختامي معاد', short: 'طلب تعديل', many: 'طلبات تعديل' }),
  team: Object.freeze({ name: 'مبادرة من فريقي', short: 'فريقي', many: 'مبادرات فريقي' }),
  consultation: Object.freeze({ name: 'طلب استشارة', short: 'استشارة', many: 'استشارات' }),
  guidance: Object.freeze({ name: 'توجيه الزملاء', short: 'توجيه', many: 'طلبات الأقران' }),
  book_question: Object.freeze({ name: 'سؤال من الكتاب', short: 'سؤال', many: 'أسئلة من الكتاب' }),
  f360: Object.freeze({ name: 'قائمة مقيّمي 360', short: 'قائمة 360', many: 'قوائم 360' }),
  second: Object.freeze({ name: 'رأي ثانٍ', short: 'رأي ثانٍ', many: 'آراء ثانية' }),
  panel: Object.freeze({ name: 'بند تحكيم', short: 'تحكيم', many: 'بنود تحكيم' }),
  offer: Object.freeze({ name: 'عرض خدمة', short: 'عرض', many: 'عروض' }),
  rate: Object.freeze({ name: 'تقييم مشارك', short: 'تقييم', many: 'تقييمات' }),
  approval: Object.freeze({ name: 'اعتماد مسار', row: 'طلب انضمام' }),
  requirement: Object.freeze({ name: 'متطلب للمراجعة', row: 'متطلب في الرحلة' }),
  expert_application: Object.freeze({ name: 'طلب انضمام خبير' }),
  expert_unmatched: Object.freeze({ name: 'طلب خبير بلا مطابق' }),
  expert_unoffered: Object.freeze({ name: 'طلب خبير لم يُعرض على أحد' }),
  sponsor: Object.freeze({ name: 'طلب رعاية' }),
  payment_held: Object.freeze({ name: 'دفعة معلّقة', pending: 'دفعة وصلت ولم يُفتح بها شيء' }),
  erasure: Object.freeze({ name: 'طلب حذف بيانات' }),
  level_proof: Object.freeze({ name: 'إثبات مستوى' }),
  attendance_check: Object.freeze({ name: 'حضور لم يُسجَّل' }),
  coaching_confirm: Object.freeze({ name: 'جلسة تنتظر التأكيد' }),
  coaching_group_confirm: Object.freeze({ name: 'جلسة جماعية تنتظر تأكيد الحضور' }),
  rater_confirm: Object.freeze({ name: 'مقيّم ينتظر التأكيد' }),
  panel_volunteers_pending: Object.freeze({ name: 'متطوع للجنة التحكيم ينتظر القبول' }),
  panel_overdue: Object.freeze({ name: 'تحكيم متأخر عن موعده' }),
  panel_stuck: Object.freeze({ name: 'نتيجة لجنة لم يُقرَّر بعدها' }),
  panel_below_quorum: Object.freeze({ name: 'نتيجة لجنة مؤقتة دون المطلوب' }),
  panel_no_summary: Object.freeze({ name: 'نتيجة لجنة بلا ملخص' }),
});
/** اسم البند في سطره من «القائمة الكاملة» */
export const rowKindAr = (kind) => ITEM_KIND_AR[kind]?.row || ITEM_KIND_AR[kind]?.name || kind;
/** اسم النوع في صندوق الإدارة: صيغة «ينتظر» إن كانت له، وإلا اسمه */
export const pendingKindAr = (kind) => ITEM_KIND_AR[kind]?.pending || ITEM_KIND_AR[kind]?.name || kind;
/** اسم طابور النوع بالجمع: سطره في رئيسية الإدارة وعنوان شاشة المراجعة التي يفتحها، فالاسم المضغوط هو العنوان الذي يصل إليه */
export const QUEUE_KIND_AR = Object.freeze({
  approval: 'قبول المشاركين', requirement: 'متطلبات الرحلة', model: 'نماذج للقراءة', model_gate: 'بطاقات المبادرات', capstone: 'وثائق المبادرات',
  final: 'التقييمات الختامية', core_update: 'تعديل وثائق معتمدة', card_reopen: 'تعديل بطاقات معتمدة', capstone_appeal: 'تظلّمات من درجات الوثائق', capstone_second: 'آراء ثانية تنتظر قرارك', f360: 'قوائم مقيّمي 360',
  expert_application: 'انضمام خبراء', expert_unmatched: 'طلبات خبير بلا مطابق', expert_unoffered: 'طلبات خبير لم تُعرض على أحد',
  sponsor: 'طلبات الرعاية', payment_held: 'دفعات معلّقة', erasure: 'طلبات حذف البيانات', level_proof: 'إثبات المستوى', attendance_check: 'حضور لم يُسجَّل', coaching_confirm: 'جلسات تنتظر التأكيد', coaching_group_confirm: 'حضور الجلسات الجماعية',
  rater_confirm: 'مقيّمون ينتظرون التأكيد', panel_volunteers_pending: 'متطوعون للجنة التحكيم', panel_overdue: 'تحكيم تأخر عن موعده',
  panel_stuck: 'نتائج لجنة تنتظر القرار', panel_below_quorum: 'نتائج لجنة دون المطلوب', panel_no_summary: 'نتائج لجنة بلا ملخص',
});

export const DIMENSIONS = [
  { key: 'milestone', short: 'Milestone', en: 'Milestone · Execution', title: 'إدارة المشروعات' },
  { key: 'impact', short: 'Impact', en: 'Impact · Value', title: 'تحويل المشروع إلى أثر' },
  { key: 'leadership', short: 'Leadership', en: 'Leadership · People', title: 'تمكين القائد' },
];
// أسماء الأبعاد القصيرة بالعربية لشريط تقدم القياس (تدقيق الهاتف 2026-12-18): مؤشر تقدم لا تبويبات، فلا إنجليزية في مسار عربي
export const DIMENSION_SHORT_AR = Object.freeze({ milestone: 'المشروعات', impact: 'الأثر', leadership: 'القيادة' });
export const DIM_AR = Object.fromEntries(DIMENSIONS.map((d) => [d.key, d.title]));
export const DIM_SHORT = Object.fromEntries(DIMENSIONS.map((d) => [d.key, d.short]));
// رقم الإطار في رؤوس الأقسام والفهارس: رمز واحد للإطار في كل الشاشات (كان رأس القسم يعرض M وI وL والفهرس أرقامًا رومانية)
export const DIM_ROMAN = Object.freeze({ milestone: 'I', impact: 'II', leadership: 'III' });

export const LEVELS = [
  { key: 'beginner', title: 'تأسيسي', en: 'Foundation', step: 1 },
  { key: 'intermediate', title: 'متوسط', en: 'Intermediate', step: 2 },
  { key: 'advanced', title: 'احترافي', en: 'Professional', step: 3 },
];
export const LEVEL_AR = Object.fromEntries(LEVELS.map((l) => [l.key, l.title]));

// المرحلة 15: صياغة واحدة للمستوى الأدنى لمحتوى أو شرط («للمستوى المتوسط فأعلى»)، بدل «(من X)» و«X فأعلى» و«مطلوب من المستوى»
export function levelFrom(level) {
  const i = LEVELS.findIndex((l) => l.key === level);
  if (i <= 0) return 'للمستويات كلها';
  return `للمستوى ال${LEVELS[i].title}${i < LEVELS.length - 1 ? ' فأعلى' : ''}`;
}
// المرحلة 15: مبادرة لم يُكتب اسمها بعد (يُكتب خافتًا ومعه اسم المشارك)
export const NO_TITLE = 'لم تُسمَّ بعد';

export const TIER_AR = { knowledge: 'المعرفة', skill: 'المواقف', behavior: 'الممارسة' };

export const PARTICIPANT_STATUS = {
  registered: 'مسجّل', profiled: 'أكمل الملف', assessing: 'يجيب على القياس', pending_approval: 'بانتظار الاعتماد',
  placed: 'معتمد المستوى', enrolled: 'في البرنامج', completed: 'أنهى البرنامج', withdrawn: 'منسحب', suspended: 'موقوف',
};
// المستوى المبدئي (level-proof.js): يفتح الرحلة ولا يُقال عنه «معتمد» في شاشة ولا تصدير ولا تقرير. الصف يحمل level_provisional
// حين يكون مستواه مبدئيًا وحده، فلا يتغير شيء لغيره
export const PROVISIONAL_STATUS_AR = 'مستوى مبدئي';
export const PROVISIONAL_MARK_AR = 'مبدئي';
/** تسمية حالة المشارك كما تُعرض @param {{ status?: string, level_provisional?: boolean } | null | undefined} p @returns {string} */
export const participantStatusAr = (p) => (p?.level_provisional && p.status === 'placed' ? PROVISIONAL_STATUS_AR : PARTICIPANT_STATUS[p?.status] || '');
/** نص مستوى أو مسار ومعه علامته إن كان مبدئيًا @param {string} text @param {unknown} provisional */
export const markProvisional = (text, provisional) => (text && provisional ? `${text} (${PROVISIONAL_MARK_AR})` : text);
/** مكان المستوى والنتائج عند قارئ لم يحفظ قراءته بعد */
export const LEVEL_HIDDEN_AR = 'يظهر بعد قراءة دليله';
// نبرة كل حالة بجوار تسميتها (مصدر واحد): يقرؤها مكون StatusChip وحده، فلا تختار شاشة النبرة في السطر.
// '' محايدة · warn تنتظر فعلًا · ok منجزة · bad موقوفة
export const PARTICIPANT_STATUS_TONE = {
  registered: '', profiled: '', assessing: '', pending_approval: 'warn',
  placed: '', enrolled: '', completed: 'ok', withdrawn: '', suspended: 'bad',
};
// حالة نسخة البرنامج (المرحلة 11): شارة واحدة من versionState في admin-app/src/program-state.js، بتسميتها ونبرتها هنا
export const PROGRAM_VERSION_STATE = { archived: 'مؤرشف', no_reqs: 'بلا متطلبات', no_version: 'بلا نسخة', draft: 'مسودة معدلة', saved: 'محفوظ' };
export const PROGRAM_VERSION_STATE_TONE = { archived: '', no_reqs: 'warn', no_version: 'warn', draft: 'warn', saved: 'ok' };
// سطر حالة محرر الرحلة (المرحلة 19): مستوى ملاحظة الاتساق ونبرتها، وعبارة أن المسودة لا تمس الدفعة الجارية
export const JOURNEY_ISSUE_AR = { error: 'خطأ', warn: 'تنبيه' };
export const JOURNEY_ISSUE_TONE = { error: 'bad', warn: 'warn' };
export const JOURNEY_SAFE_AR = 'لا تمس الدفعة الجارية';
export const journeyIssuesAr = (n) => countAr(n, 'ملاحظة اتساق واحدة', 'ملاحظتا اتساق', 'ملاحظات اتساق', 'ملاحظة اتساق');
export const FUNNEL = [['registered', 'سجّل'], ['profiled', 'أكمل الملف'], ['assessed', 'أنهى القياس'], ['approved', 'اعتُمد مساره'], ['completed', 'أنهى البرنامج']];

export const REQ_STATUS = { pending: 'لم يُنجز', submitted: 'بانتظار المراجعة', done: 'منجز', returned: 'أُعيد للتعديل' };

export const PHASE_AR = { admission: 'القبول', qualification: 'التأهيل', impact: 'الأثر' };
// قواعد المرحلة (يضبطها الأدمن لكل مرحلة في كل برنامج). الفارغ = السلوك الأصلي:
// إلزامية، تُفتح بعد اكتمال ما قبلها، وتكتمل بمتطلباتها الإلزامية.
// نوع المرحلة (rules.mode) في واجهة الإدارة وحدها (تصور الرحلة والمسار 2026-11-27، 4.1 البند 4، قرار المالك 6.2):
// «إضافية» لا «اختيارية» حتى لا تتشارك المرحلة والنشاط كلمة. تسميات عرض للقيم المخزنة نفسها، فلا ترحيل ولا مساس بالنسخ
export const STAGE_MODE_AR = { required: 'أساسية', on_demand: 'عند الطلب', optional: 'إضافية' };
// مصطلحات محرر الرحلة في الإدارة (4.1): «نشاط» بدل «متطلب»، و«خدمة موازية» للمسار lane=service، و«يكتمل تلقائيًا».
// شاشات المشارك والبريد لا تقرأ هذه، فلا تتغير (4.1 البند 3)
export const ACTIVITY_AR = 'نشاط';
export const AUTO_DONE_AR = 'يكتمل تلقائيًا';
export const PARALLEL_SERVICE_AR = 'خدمة موازية';
export const PARALLEL_SERVICE_NOTE_AR = 'متاحة طوال الرحلة ولا تحجب ما بعدها';
export const TRACK_ONLY_AR = 'خاصة بالمسار';
// مفتاح الرموز الواحد في محرر الرحلة (4.2 البند 3 و4.3 البند 4): كل علامة بكلمتها، لا باللون أو الحد وحده
export const JOURNEY_KEY_AR = Object.freeze({
  title: 'مفتاح الرموز', required: 'إلزامي', optional: 'اختياري', auto: AUTO_DONE_AR, review: 'يحتاج مراجعة',
});
// طي المعالم المطابقة للافتراض (4.2 البند 2)
export const milestonesFoldedAr = (n) => countAr(n, 'مَعلم واحد يتبع نهاية مرحلته تلقائيًا', 'مَعلمان يتبعان نهايتي مرحلتيهما تلقائيًا', 'معالم تتبع نهايات المراحل تلقائيًا', 'مَعلمًا يتبع نهايات المراحل تلقائيًا');
export const STAGE_UNLOCK_AR = {
  previous: 'بعد اكتمال المراحل الإلزامية قبلها', with: 'تبدأ مع مرحلة أختارها', always: 'متاحة من البداية', stages: 'بعد اكتمال مراحل أختارها',
  day: 'بعد عدد أيام من بداية الدفعة', approval: 'حين يفتحها الأدمن أو الخبير',
  // للخدمة وحدها (الاستشارة خدمة، 2026-11-24): يكفي شرط واحد مما يختاره الأدمن
  any: 'حين يتحقق أي شرط أختاره (للخدمة)',
};
export const STAGE_COMPLETE_AR = { required: 'بإنجاز أنشطتها الإلزامية', any: 'بإنجاز أي نشاط فيها', approval: 'باعتماد الأدمن أو الخبير' };
export const STAGE_STATUS_AR = { done: 'مكتملة', active: 'الحالية', available: 'متاحة عند الحاجة', locked: 'مقفلة' };
// تدخل الأدمن لمشارك بعينه في مرحلة: يفتحها أو يعتمد اكتمالها أو يعفيه منها
// الخط الزمني «الرحلة في لمحة» (J1b): نوع كل نشاط بكلمة، ومن يكمله، وحال المرحلة في الدفعة
// أسماء أنواع النشاط، مصدر واحد للإدارة والمشارك وقوالب النشاط (4.1 البند 11): لا يتشارك نوعان اسمًا
export const ACTIVITY_KIND_AR = Object.freeze({
  workshop: 'جلسة جماعية', check: 'تدريب', meeting: 'لقاء', reading: 'قراءة واختبار', video: 'مقطع مرئي', coaching: 'توجيه فردي',
  curriculum: 'منهج المسار', upload: 'رفع ملف', form: 'نموذج', model: 'نموذج تطبيقي', capstone: 'وثيقة المبادرة',
  survey: 'استبانة', lab: 'أداة من المختبر', auto: 'آلي',
});
// «+ نشاط» في وضع البناء (المرحلة 22، 4.4): النوع العام «تأكيد إنجاز» يُعرض بين الأنواع باسم «مخصص»
export const ACTIVITY_CUSTOM_AR = 'مخصص';
// وضعا صفحة الرحلة (المرحلة 22، 4.3): عرض للجميع، وبناء لصاحب صلاحية الكتابة وحده
export const JOURNEY_MODE_AR = Object.freeze({ view: 'عرض', build: 'بناء' });
export const ACTIVITY_OWNER_AR = Object.freeze({
  participant: 'يكمله المشارك', admin: 'يكمله الأدمن بتسجيل الحضور', expert: 'يسجله المستشار', coach: 'يحجزه المشارك ويؤكده الخبير', system: 'يكتمل آليًا',
});
export const TIMELINE_STATUS_AR = Object.freeze({ done: 'انتهت', active: 'جارية', upcoming: 'قادمة' });
export const TIMELINE_AR = Object.freeze({
  title: 'الرحلة في لمحة', together: 'تسير معًا', program_undated: 'الموعد والرابط يُحددان في الدفعة', outside: 'خارج نافذة المرحلة',
  no_stages: 'لم تُبنَ الرحلة بعد. ابدأ بإضافة مرحلة من «+ مرحلة» تحت المحور الذي تبدأ به', no_activities: 'لا أنشطة بعد',
  no_dates: 'حدد تاريخ البداية لترى التواريخ', ended: 'انتهت الدفعة', table: 'عرض الرحلة جدولًا', required: 'إلزامي', optional: 'اختياري',
});
export const STAGE_OVERRIDE_AR = { open: 'فُتحت له', complete: 'اعتُمد اكتمالها', skip: 'أُعفي منها', include: 'أُضيفت لرحلته', exclude: 'أُزيلت من رحلته' };
// طريقة تنفيذ المرحلة، وطريقة انعقاد الجلسة (any: يختار المشارك عند الحجز)
export const MODE_AR = { in_person: 'حضوري', online: 'عن بعد', hybrid: 'مدمج', self: 'ذاتي عبر المنصة' };
export const SESSION_MODE_AR = { in_person: 'حضوري', online: 'عن بعد', any: 'حضوري أو عن بعد' };
export const VERIFY_AR = { qr: 'رمز QR يعرضه المدرب (في القاعة أو على الشاشة المشتركة)', join: 'الانضمام من التطبيق (للجلسات عن بعد)', manual: 'يسجله المدرب يدويًا', auto: 'آلي: يُحتسب لكل أعضاء الدفعة بانتهاء الجلسة' };
// حالة يوم التدريب الواحدة في «تدريبك» (nadwa-days.js، باني الرحلة v4 المرحلة 1)
export const DAY_STATE_AR = Object.freeze({ attended: 'حضرت', missed: 'فاتك', open: 'الآن', upcoming: 'قادم', undated: 'يُحدد موعده', cancelled: 'أُلغي' });
// كيف سُجل حضور المشارك في جلسة جماعية (قيد workshop_attendance.method)
export const ATTEND_METHOD_AR = Object.freeze({ qr: 'رمز QR', join: 'انضمام من التطبيق', manual: 'يدوي', hall: 'القاعة', remote: 'القاعة عن بعد', code: 'الأرقام الستة' });
// أسباب التسجيل اليدوي للحضور في ورقة الحضور (تصور تشغيل الدفعة 2026-11-19، 4.2): قائمة قصيرة، ومعها «سبب آخر» بنص حر
// بحد MARK_REASON_MAX (حد الخادم وقيد العمود workshop_attendance.note)
export const MARK_REASONS_AR = Object.freeze(['تعطل الرمز', 'بلا هاتف', 'سُجل لاحقًا']);
export const MARK_REASON_MAX = 300;
// عدد المسارات مشتق: كل تركيبة من مستوى لكل بُعد
export const TRACK_COUNT = LEVELS.length ** DIMENSIONS.length;

// اسم المسار من رمزه (المرحلة 9 من تصور تطبيق القادة): دالة واحدة للخلية والمرشح والتصدير ولوحة الجهة.
// titles: أسماء المسارات المعروضة من الخادم (displayTitles) إن وصلت، وإلا اسم مشتق من مستويات الأطر الثلاثة بترتيبها.
// الرمز لا يُعرض نصًا ظاهرًا بعدها، بل في title وsr-only وعمود ثانٍ في التصدير. رمز غير صالح يعود كما هو.
export function trackName(code, titles = null) {
  if (!code) return '';
  const t = titles?.[code];
  if (t) return t;
  const m = /^M([1-9])I([1-9])L([1-9])$/.exec(String(code));
  const lv = m && [m[1], m[2], m[3]].map((n) => LEVELS[Number(n) - 1]?.title);
  return lv && lv.every(Boolean) ? lv.join(' · ') : String(code);
}

// حالات العمل المسلَّم (نموذج تعليمي أو فصل): بصوت المشارك، وما تقوله الإدارة يختلف في المخاطَب فقط
// «بوابتان، والباقي ملاحظات» (قرار المالك 2026-11-23): التسليم يُحتسب فورًا، والمراجع يقرأ ويكتب ملاحظة أو يطلب تعديلًا.
// بطاقة المبادرة وحدها بوابة تنتظر الاعتماد (MODEL_GATE_STATUS)
// حال فصل وثيقة المبادرة كما يقرؤه فريق البرنامج في ملف المشارك (chapterState في capstone.js)
// مجموعة حالات واحدة للفصل (تدقيق لغة المبادرة #71): لم يبدأ، قيد العمل، مقدَّم، مقروء، يحتاج تعديلًا.
// صيغة المشارك (SUBMISSION_STATUS) وصيغة الإدارة (SUBMISSION_STATUS_ADMIN) مشتقتان منها، ولا تُكتب نسخة في شاشة.
export const CHAPTER_STATUS_AR = { empty: 'لم يبدأ', draft: 'قيد العمل', submitted: 'مقدَّم', reviewed: 'مقروء', returned: 'يحتاج تعديلًا' };
export const SUBMISSION_STATUS = { draft: CHAPTER_STATUS_AR.draft, submitted: 'مقدَّم، ويُحتسب في رحلتك', returned: 'يحتاج تعديلًا منك', reviewed: CHAPTER_STATUS_AR.reviewed };
// وهي نفسها حالة فصل وثيقة المبادرة في لوحة المراجعة
export const SUBMISSION_STATUS_ADMIN = { ...SUBMISSION_STATUS, draft: CHAPTER_STATUS_AR.draft, submitted: 'مقدَّم، للقراءة', returned: CHAPTER_STATUS_AR.returned, reviewed: CHAPTER_STATUS_AR.reviewed };
// فصول وثيقة المبادرة في شاشات الفريق: محتسب للقائد بضمير الغائب (لا «رحلتك»)
export const SUBMISSION_STATUS_STAFF_AR = Object.freeze({ submitted: 'مقدَّم، ويُحتسب للقائد' }); // القائد: TERMS.leader
// من يراجع نماذج المشارك: مستشاره الفعلي، وبلا مستشار فريق البرنامج (الإدارة). مصدر واحد للنص في الخادم والتطبيقين
export const REVIEWER_AR = Object.freeze({ advisor: 'المستشار', team: 'فريق البرنامج' });
// الفاعل الفعلي في قرار يخص المشارك (قرار المالك 2026-11-30): مصدر واحد لنص البريد والشاشة والسجل.
// المشارك يرى الدور وحده بلا اسم الخبير، وما فعلته الإدارة يُقال له «فريق البرنامج». السجل والتصدير وشاشات الإدارة
// تقول «الإدارة» صراحة («اعتمدته الإدارة»). kind: advisor | supervisor | admin، ويُشتق من نوع الفاعل في التدقيق (doerKind)
// deputy: نائب قائد فريق الدفعة المعتمد (فرق الخبراء، المرحلة 1). المشارك والراعي يرونه «المستشار» دائمًا، ولا تظهر
// كلمة «نائب» إلا في السجل والإدارة (DECIDER_AR)
export const DOER_KINDS = Object.freeze(['advisor', 'supervisor', 'admin', 'deputy']);
export const DOER_AR = Object.freeze({ advisor: REVIEWER_AR.advisor, supervisor: ROLE_AR.supervisor, admin: REVIEWER_AR.team, deputy: REVIEWER_AR.advisor });
export const DECIDER_AR = Object.freeze({ advisor: 'المستشار', supervisor: ROLE_AR.supervisor, admin: 'الإدارة', deputy: 'نائب قائد الفريق' });
/** من يُخاطَب المشارك عنه بصفة المستشار: المستشار ونائب قائد الفريق المعتمد */
export const isAdvisorKind = (v) => v === 'advisor' || v === 'deputy';
// فريق الدفعة (المرحلة 1): الدور الظاهر في الإدارة، وأسباب منع القرار في بوابة الخبير. المصدر الواحد للنص في الخادم والتطبيقين
export const TEAM_ROLE_AR = Object.freeze({ lead: 'قائد الفريق', group: 'خبير مجموعة', deputy: 'نائب', reviewer: 'عضو اطلاع' });
export const NOT_DECIDER_AR = Object.freeze({
  reviewer: 'أنت عضو اطلاع في فريق هذه الدفعة، والقرار لقائد الفريق',
  deputy: 'اعتماد القرار بانتظار موافقة الإدارة على دورك نائبًا',
  lead_group: 'المشارك في مجموعة لها خبيرها، والقرار له. أنت تطّلع على وثيقته بصفتك قائد الدفعة',
  group: 'المشارك في مجموعة لها خبيرها، والقرار لخبير المجموعة',
  fallback: 'القرار في هذه المبادرة للمشرف العام',
});
export const doerKind = (v) => (DOER_KINDS.includes(v) ? v : 'advisor');
/** الفاعل كما يقرؤه المشارك والراعي: الدور وحده، و«فريق البرنامج» للإدارة */
export const doerAr = (kind) => DOER_AR[doerKind(kind)];
/** من قرر في السجل والتصدير: «اعتمدته الإدارة»، «أعادها المستشار». obj ضمير المفعول (ه أو ها)، والفعل يؤنث للإدارة */
export const decidedByAr = (kind, { returned = false, obj = 'ه' } = {}) => {
  const k = doerKind(kind);
  return `${returned ? 'أعاد' : 'اعتمد'}${k === 'admin' ? 'ت' : ''}${obj} ${DECIDER_AR[k]}`;
};
// مراجع الوثيقة في لوحة الإدارة (reviewer.state من الخادم): عمود «المراجع» وعرض «بلا مراجع»
export const REVIEWER_STATE_AR = Object.freeze({ assigned: 'مستشار معيَّن', fallback: 'المشرف الافتراضي', none: 'بلا مراجع' });
export const NO_REVIEWER_VIEW = 'no_reviewer';
// النموذج البوابة (بطاقة المبادرة): حالته بانتظار الاعتماد لا «سُلّم»، والاعتماد قرار
export const MODEL_GATE_STATUS = Object.freeze({
  submitted: (who = 'advisor') => `بانتظار اعتماد ${REVIEWER_AR[who] || REVIEWER_AR.advisor}`,
  reviewed: 'اعتُمدت',
});
// حالة نموذج المشارك كما يراها: gate للبطاقة، reviewer من يراجعه (advisor أو team)
export function modelStatusAr(status, { gate = false, reviewer = 'advisor' } = {}) {
  if (gate && status === 'submitted') return MODEL_GATE_STATUS.submitted(reviewer);
  if (gate && status === 'reviewed') return MODEL_GATE_STATUS.reviewed;
  return SUBMISSION_STATUS[status] || '';
}
// جلسات التوجيه: COACH_STATUS بصوت المشارك، وCOACH_STATUS_ADMIN للإدارة وملف الخبير معًا (لا تُكتب نسخة ثالثة في شاشة)
export const COACH_STATUS = { booked: 'محجوزة', requested: 'اتصال فوري', attended: 'حضرت', no_show: 'لم تحضر', cancelled: 'أُلغيت' };
export const COACH_STATUS_ADMIN = { ...COACH_STATUS, attended: 'حضر', no_show: 'لم يحضر' };
// الجلسة الجماعية مع المستشار (تصور تشغيل الدفعة، المرحلة 5): حالة المدعو في ورقة حضورها، وأسباب تخطيه في المعاينة، وأسباب رفض التسجيل.
// مصدر واحد للخادم (coaching-groups.ts) ولوحة الإدارة وبوابة المستشار
export const GROUP_STATE_AR = Object.freeze({ booked: 'لم يُؤكَّد', attended: 'حضر', no_show: 'لم يحضر', excused: 'اعتذر' });
export const GROUP_SKIP_AR = Object.freeze({
  unknown: 'حساب غير موجود', demo: 'الحساب التجريبي لا يُدعى إلى جلسة', not_member: 'ليس من أعضاء هذه الدفعة', out: 'خارج البرنامج (منسحب أو موقوف)',
  no_service: 'لا خدمة استشارة له في برنامجه', already: 'مدعو إلى هذه الجلسة أصلًا', locked: 'الخدمة لم تُفتح له بعد (لم يُعتمد مساره)', unreadable: 'تعذّرت قراءة رحلته الآن',
});
export const GROUP_REFUSAL_AR = Object.freeze({
  not_member: 'ليس من مدعوي هذه الجلسة', too_early: 'يُسجَّل الحضور من قبل الموعد بساعة، لا قبلها', not_yours: 'أكّده غيرك، وتغييره للإدارة',
});
// حالة قراءة الباب كما يقيسها الخادم من وقت القراءة وتمريرها
export const READ_STATUS = { read: 'قرأته', skimmed: 'تصفّح سريع', partial: 'قراءة جزئية', unread: 'لم تقرأه' };
export const READ_STATUS_ADMIN = { ...READ_STATUS, read: 'قرأ', unread: 'لم يقرأ' };

// ── المصطلحات المعتمدة: اسم واحد لكل مفهوم في الواجهات والمحتوى ──
// المستشار يقيّم ويعتمد، والموجّه يرافق جلسات التوجيه، والمدرب يقود أيام التدريب، والخبير يقدّم الاستشارة.
// الصيغ المرفوضة يمنعها leaders-app/src/single-source.test.js في الكود.
export const TERMS = {
  coaching: 'التوجيه',            // لا «الكوتشينغ»
  community: 'مجتمع الممارسة',    // لا «مجتمع الأقران»
  handbook: 'كتاب القائد',        // لا «كتيب القائد» (قرار المالك 2026-11-16). ومصدره «الكتاب الأم»، ومنه الكتب الـ27
  capstone: 'وثيقة المبادرة',      // المشروع نفسه «المبادرة»، لا «مشروع التخرج» (تدقيق لغة المبادرة v2)
  capstoneEyebrow: 'المبادرة',
  framework: 'الإطار',            // milestone وimpact وleadership؛ «بُعد» لأبعاد معيار التقييم فقط
  submit: 'التقديم',              // تقديم الوثيقة إلى المستشار: لا «الإرسال» ولا «التسليم» (تقرير خبراء الوثيقة 2026-12-04، البند 8)
  resubmit: 'إعادة التقديم',      // «أرسل» للرسائل وحدها (التظلم وطلب التعديل)، و«أنهيت» للفصل
  // المسرد المعتمد (تقرير خبراء الوثيقة، المرحلة 4؛ اعتمده المالك 2026-12-05): كائن واحد باسم واحد
  initiative: 'المبادرة',          // المشروع الحقيقي نفسه في جهة القائد
  chapter: 'فصل',                  // جزء من وثيقة المبادرة، لا «ورقة عمل» ولا «نموذج» في سياق الوثيقة
  unit: 'وحدة',                    // مجموعة فصول
  card: 'بطاقة المبادرة',          // الفصل الأول، وبوابة
  model: 'نموذج تعليمي',           // عنصر في المكتبة خارج الوثيقة
  advisor: 'المستشار',             // يراجع الوثيقة ويقيّمها: «مستشارك» في كل ملاحظة مراجعة
  yourAdvisor: 'مستشارك',
  expert: 'الخبير',                 // للاستشارة وحدها: «اطلب استشارة خبير»
  leader: 'القائد',                 // صاحب المبادرة في شاشات الفريق والتصدير
};

// أسماء حالات وثيقة المبادرة: المصدر الواحد بصيغة المؤنث (تتبع «الوثيقة»)، يقرؤه جدول المراحل (capstone-stage.js)
// وSTATUS_TITLES في capstone.js وأعمدة الإدارة وتصديرها. صيغة محايدة بضمير الغائب تصلح للمشارك والفريق والتصدير معًا
// (DOC_STATUS_AR أدناه شيء آخر: سطر حالة الملف المطبوع)
export const DOC_STATE_AR = Object.freeze({
  draft: 'مسودة', submitted: 'قيد المراجعة', returned: 'مطلوب تحسينها', resubmitting: 'إعادة تقديم', accepted: 'مقيَّمة', approved: 'معتمدة',
});

// ── ثلاثة محاور منفصلة لا تُدمج في رقم واحد (قرار المالك 2026-12-09) ──
// جاهزية التقديم بوابة ما قبل القرار، والاكتمال ما كُتب من بنود الوثيقة، و«مكتملة» المعتمدة التي اكتملت كل بنودها
export const READINESS_AR = 'جاهزية التقديم';
/** وسم الجاهزية بعد القرار (مقيَّمة أو معتمدة): قيمتها المحفوظة يوم التقديم لا رقم حي */
export const READINESS_AT_SUBMIT_AR = 'عند التقديم';
export const COMPLETENESS_AR = 'الاكتمال';
/** عمود «التقدم» في جدول المبادرات على الحاسوب: يجمع المحاور الثلاثة في خلية واحدة دون دمجها في رقم واحد */
export const PROGRESS_COL_AR = 'التقدم';
export const PROGRESS_TIP_AR = `${READINESS_AR} · ${COMPLETENESS_AR} · الدرجة`;
/** الحالة المشتقة بعد «معتمدة»: الاعتماد مع اكتمال كل البنود (fullyComplete في doc-summary.js) */
export const FULLY_COMPLETE_AR = 'مكتملة';
/** «قُدّمت»: التقديم فما بعده (capstoneSubmitted في capstone.js)، منفصلة عن «أتمّ» */
export const DOC_SUBMITTED_AR = 'قُدّمت';
// حالة بطاقة المبادرة (cardStateKey في capstone-stage.js من cardGate): اسم واحد لكل حالة في كل الشاشات والتصدير
// (تصور البطاقة والوثيقة، اعتمده المالك 2026-12-12). «البطاقة» لاختيار المبادرة واعتمادها، و«الوثيقة» لبنائها وتقييمها،
// ومن يعتمدها «المستشار» لا «الخبير» (الخبير للاستشارة وحدها، TERMS.expert)
// صف الجهة لبطاقة لم يرسلها المشارك بعد (coord_drafts مطفأ): بلا اسم المبادرة ولا هدفها
export const ORG_CARD_DRAFT_AR = 'البطاقة · مسودة';
// مكان الاسم حين تقول الحالة نفسها إن البطاقة مسودة، فلا تُكتب مرتين في الصف
export const ORG_CARD_UNNAMED_AR = 'لم يُرسل اسمها بعد';
// التذكير من بوابة الجهة بالمطابقة العربية: زر الإرسال ونتيجته، في «يحتاج تدخلك» وفي دفعات الجهة
export const ORG_REMIND_AR = Object.freeze({
  send: (n) => `أرسل ${n > 0 ? countAr(n, 'تذكيرًا واحدًا', 'تذكيرين', 'تذكيرات', 'تذكيرًا') : 'التذكير'}`,
  sent: (n) => (n > 0 ? `أُرسل ${countAr(n, 'تذكير واحد', 'تذكيران', 'تذكيرات', 'تذكيرًا')} باسم جهتك` : 'لم يُرسل تذكير'),
});
export const ORG_LATE_AR = (n) => countAr(n, 'مبادرة متأخرة عن مهلتها', 'مبادرتان متأخرتان عن مهلتهما', 'مبادرات متأخرة عن مهلتها', 'مبادرة متأخرة عن مهلتها');
export const CARD_STATE_AR = Object.freeze({ draft: 'مسودة', waiting: 'بانتظار الاعتماد', returned: 'معادة', approved: 'معتمدة' });
// ── مفردات الحالة الموحدة (ملف الرحلة الموحد، المرحلة 1، اعتمده المالك 2026-12-15): عرض وحده ──
// حالة رئيسية واحدة لكل صف تسمّي مجالها، مشتقة من DOC_STATE_AR وCARD_STATE_AR، والباقي شارات ثانوية يسبقها اسم مجالها
export const DOMAIN_AR = Object.freeze({ card: 'البطاقة', doc: 'الوثيقة', tracking: 'المتابعة', sponsor: 'الراعي', mail: 'الإشعار' });
/** شارة ثانوية «المجال: القيمة» @param {keyof typeof DOMAIN_AR} domain @param {string} value */
export const domainBadgeAr = (domain, value) => (value ? `${DOMAIN_AR[domain]}: ${value}` : '');
/**
 * الحالة الرئيسية الواحدة لصف المبادرة بعد بدء الوثيقة: «الوثيقة معتمدة»، «مقيَّمة، بانتظار الاعتماد»…
 * بدء الكتابة من initiative_stage (يرسله الخادم دائمًا): «chapters» فما بعدها بدأت، و«card»/«not_started» لم تبدأ،
 * وإن غابت المرحلة فمن completeness.done، وإن غاب الاثنان فلا يُجزم («مسودة» لا «لم تبدأ»)
 * @param {{ status?: string|null, card_state?: string|null, initiative_stage?: string|null, completeness?: { done?: number }|null }} x
 */
export function primaryStateAr(x) {
  const st = String(x?.status || 'draft');
  if (st === 'draft') {
    if (x?.card_state !== 'approved') return `${DOMAIN_AR.doc} ${DOC_STATE_AR.draft}`;
    const stage = x?.initiative_stage;
    const notStarted = stage ? stage === 'card' || stage === 'not_started' : x?.completeness ? !x.completeness.done : false;
    return `${DOMAIN_AR.card} ${CARD_STATE_AR.approved}، و${DOMAIN_AR.doc} ${notStarted ? 'لم تبدأ' : DOC_STATE_AR.draft}`;
  }
  if (st === 'submitted') return `${DOMAIN_AR.doc} بانتظار المراجع`;
  if (st === 'returned') return `${DOMAIN_AR.doc} معادة للمشارك`;
  if (st === 'resubmitting') return `${DOMAIN_AR.doc} أُعيد تقديمها، بانتظار المراجع`;
  if (st === 'accepted') return `${DOC_STATE_AR.accepted}، ${CARD_STATE_AR.waiting}`;
  if (st === 'approved') return `${DOMAIN_AR.doc} ${DOC_STATE_AR.approved}`;
  return DOC_STATE_AR[st] || '';
}
// أعمدة جدول المبادرات بالمفردات الموحدة
export const JOURNEY_COL_AR = Object.freeze({ reviewer: 'المراجع', decided: 'آخر قرار', score: 'الدرجة', next: 'الخطوة التالية', nextDays: 'الخطوة التالية (يوم)' });
/** «82 من 100» @param {unknown} score */
export const scoreOfAr = (score) => (score == null || score === '' ? '' : `${score} من 100`);
/** «عند المراجع» للخطوة التالية (الخلية والتصدير) @param {string} who */
export const waitingAtAr = (who) => (who ? `عند ${who}` : '');
/** «ينقص بندا الختام» للمعتمدة التي بقي ختاميّاها أو أحدهما @param {{ closing_left?: number }|null|undefined} c */
export const closingLeftAr = (c) => { const n = c?.closing_left || 0; return !n ? '' : n === 1 ? 'ينقص بند ختامي' : n === 2 ? 'ينقص بندا الختام' : `ينقص ${n} بنود ختامية`; };
// شرح المفردات فوق الجدول
export const JOURNEY_VOCAB_HELP_AR = Object.freeze({
  title: 'كيف تُقرأ الحالة',
  items: [
    'الحالة: حالة رئيسية واحدة تسمّي مجالها («البطاقة معتمدة، والوثيقة لم تبدأ»، «الوثيقة بانتظار المراجع»، «الوثيقة معتمدة»).',
    'الشارات الصغيرة بجوارها ثانوية، ويسبق كلًّا منها مجالها: «المتابعة: …»، «الراعي: …»، «الإشعار: لم يصل».',
    'المراجع: من تصله الوثيقة ليقرر. آخر قرار: من قرر وصفته وتاريخه.',
    'الدرجة من 100، والخطوة التالية: عند من الوثيقة ومنذ متى.',
    'جاهزية التقديم تهم قبل القرار وحده، ثم تظهر «·».',
  ],
});
// بريد قرار البطاقة للمشارك (reviewMail في core.ts، ويقرؤه admin.ts للعنوان): البطاقة مؤنثة، و«نموذج» محجوزة للمكتبة
export const CARD_MAIL_AR = Object.freeze({
  approvedSubject: 'اعتُمدت بطاقة مبادرتك',
  returnedSubject: 'ملاحظة على بطاقة مبادرتك',
  next: 'الخطوة التالية: ابدأ فصول وثيقة مبادرتك.',
  button: 'افتح مبادرتي',
});
// قائمة المبادرات للإدارة والخبير (capstone-views.js، المرحلة 3 من التصور نفسه): فلتر حالة البطاقة، والعرض الجاهز
// لمن اعتُمدت بطاقته ولم يقدّم وثيقته بعد (مرحلتا «البطاقة» و«الفصول»)، وعمود «بطاقة المبادرة» في التنزيلات
export const CARD_FILTER_AR = Object.freeze({
  field: 'حالات البطاقة',
  aria: 'حالة البطاقة',
  ready: 'بطاقة معتمدة ولم تُقدَّم الوثيقة',
  column: TERMS.card,
});
// توحيد فلاتر قائمة المبادرات (اعتمده المالك 2026-12-16): المرحلة من «مراحل المبادرات» وحدها، والأعلام صف تنبيهات منفصل
// عدّه على الصفحة كلها ضمن الفلاتر الأخرى، وحالة البطاقة من تفصيل «البطاقة» وحده. والحالات الملتبسة باسم مجالها
export const CAP_FILTERS_AR = Object.freeze({
  scope: 'ضمن الفلاتر الحالية',
  warnings: 'تنبيهات',
  warningsAria: 'تنبيهات المبادرات',
  stage: 'المرحلة',
  flag: 'تنبيه',
  clear: 'امسح الفلاتر',
  active: 'الفلاتر المفعّلة',
});
// مراحل الوثيقة التي يلتبس اسمها بحالة البطاقة («معتمدة»، «معادة» و«مطلوب تحسينها»): تُسبق بـ«الوثيقة:» في الفلاتر
export const DOC_STAGE_PREFIXED = Object.freeze(['submitted', 'returned', 'accepted', 'approved']);
/** اسم المرحلة في الفلاتر: «الوثيقة: معتمدة» لمراحل الوثيقة، وما سواها كما هو @param {string} key @param {string} label */
export const stageFilterAr = (key, label) => (DOC_STAGE_PREFIXED.includes(key) ? `${DOMAIN_AR.doc}: ${label}` : label);
/** حالة البطاقة في الفلاتر: «البطاقة: معادة» @param {string} key */
export const cardFilterAr = (key) => (CARD_STATE_AR[key] ? `${DOMAIN_AR.card}: ${CARD_STATE_AR[key]}` : '');
// ما يراه الخبير من البطاقة (المرحلة 4 من التصور نفسه): سطر «معتمدة في التاريخ من الصفة» في صفحة القرار وملف المشارك
// (من خطوة البطاقة في capstonePath)، وإشعار في صندوقه بلا بريد حين تعتمدها الإدارة نيابةً عنه
/** @param {{ date?: string, role?: string|null }} [x] date منسق من الواجهة، وrole صفة من اعتمدها (PATH_ROLE_AR) */
export const cardApprovedAr = ({ date = '', role = null } = {}) => `${TERMS.card} معتمدة${date ? ` في ${date}` : ''}${role ? ` من ${role}` : ''}`;
/** حالة البطاقة لما لم يُعتمد: «بطاقة المبادرة: بانتظار الاعتماد» @param {string} state مفتاح من CARD_STATE_AR */
export const cardStateLineAr = (state) => (CARD_STATE_AR[state] ? `${TERMS.card}: ${CARD_STATE_AR[state]}` : '');
export const CARD_ON_BEHALF_AR = Object.freeze({
  subject: (name) => `اعتمدت الإدارة ${TERMS.card} لـ${name || 'مشاركك'}`,
  body: (name) => `اعتمدت الإدارة ${TERMS.card} لـ${name || 'مشاركك'} نيابةً عنك، فلم تعد بين قراراتك. الخطوة التالية للمشارك بناء فصول وثيقته.`,
});
// لافتة المشارك بعد اعتماد البطاقة والوثيقة لم تُكتب بعد (Capstone.jsx، المرحلة 2 من التصور نفسه)
export const CARD_NEXT_AR = Object.freeze({
  title: 'بطاقتك معتمدة، ابدأ وثيقتك',
  line: 'اختيار مبادرتك معتمد. ابنِ فصول الوثيقة بالترتيب، وتحفظ متى شئت.',
  next: 'الفصل التالي',
  start: 'ابدأ',
});

// «ماذا تعني هذه الحالات؟» للمشارك: سطر واحد لكل إجراء بمن يبدؤه وأثره وموعده (تقرير خبراء الوثيقة، P6)
export const DOC_ACTIONS_GLOSSARY_AR = Object.freeze({
  title: 'ماذا تعني هذه الحالات؟',
  items: Object.freeze([
    ['returned', 'إعادة للتحسين', `يعيدها ${TERMS.yourAdvisor} بملاحظاته، فتعدّل الفصول ثم تعيد تقديمها قبل موعدها، وتُحتسب درجتها بعد ${TERMS.resubmit}.`],
    ['change', 'طلب تعديل', `يطلب ${TERMS.yourAdvisor} تعديل فصول محددة قبل موعد يذكره، وما سواها يبقى مقفلًا.`],
    ['resubmit', TERMS.resubmit, 'تطلبها أنت بعد التقييم لتحسّن درجتك، في جولات محدودة قبل موعدها.'],
    ['withdraw', 'السحب', `تسحب وثيقتك للتعديل ما دامت المراجعة لم تبدأ، ثم تقدّمها من جديد.`],
    ['update', 'اقتراح تحديث', 'بعد الاعتماد تقترح تحديث فصول الجوهر، وتبقى المعتمدة منشورة ودرجتها كما هي.'],
    ['appeal', 'التظلم', 'على الدرجة بعد القرار، في مهلته، ويُنظر فيه بلا أثر على حقك في إعادة التقديم.'],
  ]),
});

// مفردات رحلة الوثيقة للمشارك من مصدر واحد: الفعل، وعناوين «ما بقي»، وسطر التقدم، ووسم الفصل التام غير المُنهى.
// حارسها leaders-app/src/doc-single-source.test.js يمنع نسخها أو عودة «الإرسال» و«التسليم» لهذا الفعل.
export const DOC_TERMS_AR = Object.freeze({
  submit: TERMS.submit, resubmit: TERMS.resubmit,
  before: `قبل ${TERMS.submit}`,                 // عنوان بطاقة ما قبل التقديم
  required: `يلزم قبل ${TERMS.submit}`,          // مجموعة «يلزم» في «ما بقي على وثيقتك»
  ready: 'جاهزة للتقديم ✓',                      // سطر «قبل التقديم» حين لا يبقى شيء
  progress: 'أنجزت',                             // «أنجزت 3 من 8 فصول أساسية»: فعل التقدم الواحد في الرأس والخط
  unfinished: 'مكتمل، لم تُنهه',                  // فصل تامّ الحقول لم يضغط صاحبه «أنهيت الفصل»
  closing: 'فصل ختامي بعد التنفيذ',               // موضع الفصل الختامي بدل رقمه
  // المرحلة 2 من تقرير خبراء الوثيقة: القائمة الواحدة، وزر الإكمال الواحد، والإجراء الرئيس
  left: 'ما بقي على وثيقتك',                      // القائمة الواحدة: يلزم، ويحسّن، وبعد التنفيذ، وسبب المنع رأسها
  improve: 'يحسّن مبادرتك ولا يمنع',
  later: 'بعد التنفيذ',
  checks: 'فحوص الاتساق',
  finished: 'أنهيت', finish: 'أنهيت الفصل', finishUnit: 'أنهيت الوحدة',
  then: 'ثم التالي',                              // «أنهيت ثم التالي»: زر الإكمال الواحد في الفصل
  skip: 'تخطَّ الآن',                              // الانتقال بلا إنهاء: سهم ثانوي لا زر رئيس
  next: 'التالي',
  submitNow: 'قدّم الوثيقة',                      // الإجراء الرئيس حين تجهز الوثيقة
  continue: 'تابع', start: 'ابدأ', openNote: `افتح ملاحظة ${TERMS.yourAdvisor}`,
  readByAdvisor: `قرأه ${TERMS.yourAdvisor}`,       // فصل قُرئ بعد آخر تعديل ولا ملاحظة مفتوحة
  advisorNote: `ملاحظة من ${TERMS.yourAdvisor}`,
  written: 'مكتوب',                               // الملخص التنفيذي على الخط: لا «إنهاء» له، فيُكتب أو لا
});

// وسيلة التواصل العامة الوحيدة: البريد. لا رقم هاتف منشور.
export const CONTACT_EMAIL = 'mi@sunkvalue.com';
// رسالة واحدة لكل خطأ لا يستطيع المستخدم فعل شيء حياله (الخادم يحتفظ برمز HTTP ويسجّل السبب)
export const UNEXPECTED_ERROR = `حدث خطأ غير متوقع. حدّث الصفحة، وإن تكرر راسل ${CONTACT_EMAIL}.`;

// الخصوصية والشروط (D18): سجل النسخ مصدر واحد، أحدثها أولًا. النسخة النافذة أولها، وآخر نسخة جوهرية
// هي التي تُعاد عندها الموافقة. الجوهري بتعريف مكتوب (MATERIAL_CHANGE_AR) يقرره المالك أو مسؤول حماية البيانات
// الذي يسميه. كل تغيير في نص الوثائق يحتاج نسخة جديدة هنا، وبصمته في policy-digest.js (scripts/legal/policy-digest.mjs).
export const MATERIAL_CHANGE_AR = 'غرض جديد، أو فئة بيانات جديدة، أو معالج أو موقع معالجة أو نقل جديد، أو اطلاع جهة جديدة على بياناتك، أو إطالة مدة الاحتفاظ';
// إشعار التحديث (قرار المالك 2026-11-16، دائم لكل تحديث لاحق): تفاصيل التغيير في سجل التغييرات وحده.
// لا تُعرض في رحلة المشارك ولا يُرسل بها بريد. ولا يُنبَّه المشارك بأي تحديث إلا بطلب صريح من المالك لذلك التحديث
// (قرار المالك 2026-12-02)، فلا يُعلَّم تحديث material: true إلا بذلك الطلب، لأن material يطلب الموافقة عند الدخول.
// النسخة تاريخ وحده (قيد consent_events.version)، ونسخة ثانية في اليوم نفسه تأخذ تاريخ اليوم التالي.
export const POLICY_CHANGES = Object.freeze([
  // قرار المالك 2026-12-24 (الكتاب التفاعلي): ملاحظات المشارك وأسئلته من الكتاب بيانات جديدة تُحفظ. سطر واحد مجمل، وبلا تنبيه للمشارك (material: false)
  { version: '2026-12-24', material: false, items: Object.freeze([
    'كتابك: نحفظ ملاحظاتك عليه ولا تُعرض لغيرك، وأسئلتك منه يقرؤها خبيرك وفريق البرنامج.',
  ]) },
  // قرار المالك 2026-12-04 (الوثيقة الحية، المرحلة الثالثة): غرض معالجة جديد لنص وثيقة المبادرة، مقترح لمراجعها وحده. سطر واحد مجمل
  // بلا أسماء أدوات، ونسخة اليوم التالي لأن نسخة 12-04 مسجلة. بلا تنبيه للمشارك (material: false)
  { version: '2026-12-05', material: false, items: Object.freeze([
    'وثيقة مبادرتك: قد يُستعان بأداة آلية تقرأ نصها بلا اسمك ولا جهتك وتقترح على مراجعها قراءة له، والتقييم والقرار للمراجع وحده.',
  ]) },
  // قرارات المالك 2026-12-03 دفعة واحدة، ونسخة اليوم التالي لأن نسخة 12-03 مسجلة. بلا تنبيه للمشارك (material: false).
  // إدخال 2026-11-10 لا يُعدَّل لأن نصه داخل في بصمات نسخ مسجلة (policy-digest.mjs يبصم POLICY_CHANGES كله)، فيوضَّح هنا
  { version: '2026-12-04', material: false, items: Object.freeze([
    'جهتك: لا تطّلع على إجاباتك في القياس والتمارين، إلا ما يدخل في وثيقة مبادرتك. واطلاعها على مستوياتك ومسارك لا يتوقف على موافقة منك، بخلاف ما ورد في تحديث 10 نوفمبر.',
  ]) },
  // إتمام دفعة 2026-12-02: حذف ما بقي من «سحب موافقة اطلاع الجهة» من الحقوق، ونسخة اليوم التالي لأن نسخة 12-02 مسجلة. بلا تنبيه للمشارك
  { version: '2026-12-03', material: false, items: Object.freeze([
    'حقوقك: حُذفت عبارة سحب الموافقة على اطلاع الجهة، تبعًا لتحديث 2 ديسمبر.',
  ]) },
  // قرار المالك 2026-12-02: الجهة المرشِّحة تطّلع على بيانات مشاركة مشاركها بلا موافقة منفصلة منه.
  // material: false بقرار المالك: لا يُنبَّه المشارك بأي تحديث إلا بطلب صريح منه، فلا سطر دخول ولا شريط ولا بريد
  { version: '2026-12-02', material: false, items: Object.freeze([
    'جهتك: تطّلع الجهة التي رشّحتك على بيانات مشاركتك في البرنامج، ومنها تقدّمك ومستوياتك ونتائجك.',
  ]) },
  // جوهرية بقرار المالك 2026-11-29 (تصور صفحة القائد، القرار 7): غرض جديد هو النشر العام بقرار صاحب البيانات. التفاصيل هنا وحدها،
  // والمشارك يرى سطر الدخول الموحد. الموافقة على السياسة لا تفتح الصفحة: فتحها موافقة مستقلة بمفتاحها (public_on)
  { version: '2026-11-29', material: true, items: Object.freeze([
    'صفحة القائد: يمكنك بعد اعتماد مبادرتك نشر صفحة عامة اختيارية، تختار ما يظهر فيها وتوقفها متى شئت.',
    'جهتك: يطّلع منسق جهتك على وثيقة مبادرتك لمتابعتها.',
    'قياس الاستخدام: نقيس استخدام مواقعنا بإحصاءات مجمّعة لتحسينها وحمايتها، ونحتفظ بها مدة محدودة.',
  ]) },
  // غير جوهرية بقرار المالك 2026-11-25 (تصور PDF من الخادم، القرار 8): Cloudflare معالج مسمّى قائم (الاستضافة والحماية)، والوثيقة
  // نفسها التي تُطبع في متصفحك تُرسل إليه لحظة طلب تحميلها فيعيدها ملفًا ولا يحفظها. لا غرض ولا فئة بيانات ولا معالج ولا مدة جديدة،
  // فلا يُعلَن للمشارك ولا تُعاد الموافقة. النسخة تاريخ اليوم التالي لآخر نسخة (2026-11-26)
  { version: '2026-11-27', material: false, items: Object.freeze([
    'ملفات PDF: حين تطلب تحميل وثيقة من المنصة (وثيقة مبادرتك أو تقرير أو شهادة)، تُرسل الوثيقة نفسها إلى Cloudflare، معالجنا القائم للاستضافة، فيعيدها ملفًا نصه قابل للتحديد ولا يحفظ محتواها. وإن تعذّر ذلك يُبنى الملف في متصفحك كما كان.',
  ]) },
  // غير جوهرية (مراجعة المالك 2026-11-23): لا غرض ولا فئة بيانات ولا معالج ولا مدة جديدة. اختصار تفاصيل تقنية لا تلزم القارئ
  // (آليات الحماية والإخفاء وحقول السجلات)، وتسمية دول المعالجة خارج المملكة صراحة. فلا يُعلَن ولا تُعاد الموافقة
  { version: '2026-11-26', material: false, items: Object.freeze([
    'صياغة أوضح وأقصر: سمّينا دول المعالجة خارج المملكة، واختصرنا التفاصيل التقنية لآليات الحماية دون تغيير ما نجمعه أو من يعالجه أو مدد الحفظ.',
  ]) },
  // غير جوهرية (تصور تشغيل الدفعة 2026-11-19، المرحلة 5، القرار 14): لا غرض جديد ولا فئة بيانات ولا معالج ولا مدة. من يحضر الجلسة
  // الجماعية معك زملاء دفعتك الذين تحضر معهم الورش أصلًا، والمنصة لا تعرض لهم اسمك ولا عددكم، والمستشار يرى ما كان يراه من
  // جلسته (الاسم والحضور). الجديد أن حضورك جلسة استشارة يعرفه من حضرها معك، فيُكتب هنا للشفافية ولا يُعلَن ولا تُعاد الموافقة
  { version: '2026-11-25', material: false, items: Object.freeze([
    'الجلسات الجماعية مع المستشار: قد تُدعى إلى جلسة استشارة مع مشاركين آخرين من دفعتك، فيعرف من يحضرها معك أنك فيها كما في الورش. لا نعرض أسماء المدعوين ولا عددهم في رحلتك ولا في بريدك، ويرى المستشار أسماء مدعوي جلسته وحضورهم بلا بريد ولا جوال. جلساتك الفردية كما هي.',
  ]) },
  // غير جوهرية بقرار المالك 2026-11-18 (تصور التحديث بلا أثر، المرحلة 4): سجل تشغيل تقني لغرض قائم (تشغيل المنصة وأمنها)
  // بلا بيانات شخصية ولا معرّف لك ولا معالج جديد، وعنوان الشبكة ببصمته لا بنفسه ويُحذف بعد 30 يومًا، فلا يُعلَن ولا تُعاد الموافقة
  { version: '2026-11-24', material: false, items: Object.freeze([
    'أعطال الاتصال والعرض: حين يتعذر على جهازك الوصول إلى المنصة أو عرض صفحة، يحفظ جهازك سجلًا تقنيًا قصيرًا ويرسله بعد عودة الاتصال: نوع العطل واسم الطلب وعدد المحاولات ونسخة التطبيق ووقته، ونص الخطأ مختصرًا بلا بريد ولا أرقام. لا اسمك ولا بريدك ولا معرّف حسابك ولا ما كتبته. نحفظه 30 يومًا لنعرف الأعطال ونصلحها، ونحفظ معه بصمة من عنوان الشبكة لا العنوان نفسه لنحد من الإرسال المفرط.',
  ]) },
  // غير جوهرية: فئة البيانات (عنوان الشبكة ونوع الجهاز) قائمة وغرضها كما هو، وما يُضاف تقصير لمدة الاحتفاظ وتوضيح لموضع
  // قائم (الحضور)، وإيصال المسح بلا بيانات شخصية (تصور الحضور 2026-11-18، W1، الافتراض أ8)، فلا تُعاد الموافقة ولا يُعلَن
  { version: '2026-11-23', material: false, items: Object.freeze([
    'الحضور في الجلسات: يُحفظ مع تسجيل حضورك عنوان الشبكة ونوع الجهاز كما عند الدخول، ويُزالان بعد 90 يومًا ويبقى الحضور نفسه.',
    'مسح رمز الحضور قبل دخولك: نحفظه ربع ساعة بلا اسمك ولا بريدك حتى تدخل فيُسجَّل حضورك بلا مسح ثانٍ، ويُحذف أثره بعد يوم.',
  ]) },
  // جوهرية بتعريف MATERIAL_CHANGE_AR: غرض جديد (المساعد داخل الرحلة)، ومعالجة جديدة لدى Anthropic لبيانات من الرحلة،
  // واطلاع فريق المنصة على المحادثة لضمان الجودة (قرار المالك v8 والمرحلة G4b)، فتُعاد الموافقة
  { version: '2026-11-22', material: true, items: Object.freeze([
    '«التوجيه والإرشاد»: مساعد ذكي داخل رحلتك يجيب عن أسئلتك من كتابك، لمن فُتح لدفعته واختار استعماله. يعالج Anthropic في الولايات المتحدة سؤالك ونص الباب وسطرًا عن موضعك في الرحلة، ولا نرسل معه اسمك ولا بريدك إلا ما تكتبه أنت، ولا تُستعمل المحادثة لتدريب نماذجه.',
    'محادثتك معه تُحذف بعد مدة لا تتجاوز 90 يومًا، ويطّلع عليها فريق المنصة عند الحاجة لضمان الجودة، وكل اطلاع مسجَّل. حذفك لها يخفيها عنك فورًا وتبقى نسختها حتى تنقضي هذه المدة، ولا تدخل النسخ الاحتياطية. ولا يراها مستشارك ولا جهتك.',
    'قد يصير سؤال منها، بعد إزالة ما يدل عليك، حالةً في مجموعة اختبار دقة المساعد بلا اسمك ولا ربط بك.',
  ]) },
  // غير جوهرية: البيانات التي تصل قناة التشغيل لا تزيد (نوع وعدد ورابط، وبند الدفعة ومبلغها، بلا اسم ولا بريد)، والمعالج والموقع كما هما (قرار المالك
  // 2026-11-16 بتصور مركز الإشعارات، القسم 11)، فلا تُعاد الموافقة ولا يُعلَن للمشارك
  { version: '2026-11-21', material: false, items: Object.freeze([
    'قناة التشغيل الداخلية (Slack): تصلها مع تنبيهات التشغيل طلبات العمل (الرعاية والانضمام والتواصل والدفعات) وملخص يومي، بنوع الطلب وعدده ورابطه في لوحة الإدارة، ومع الدفعة والاسترداد بندها ومبلغها، ومع حدود مقاعد الجهة نسبتها وسبب انتظار قرار الرعاية، بلا اسم ولا بريد ولا نص رسالة ولا رمز.',
  ]) },
  // غير جوهرية: توضيح ما يجري عند تنفيذ طلب الحذف ومدة سجلات الدفع، بلا غرض ولا فئة بيانات جديدة (قرار المالك 2026-11-16 بتصور طلب الحذف)
  { version: '2026-11-20', material: false, items: Object.freeze([
    'طلب الحذف: نرد خلال 30 يومًا. عند التنفيذ تُلغى شهادتك ويُحذف رقم تحققها، وإن رفضنا طلبك نذكر السبب ولك أن تشتكي إلى سدايا.',
    'مدة الاحتفاظ: سجلات الدفع المكتملة عشر سنوات كما يلزم نظام الدفاتر التجارية، بلا اسم بعد حذف حسابك، وما لم يكتمل من الدفع يُحذف معه. وسجل موافقاتك يبقى بعد حذف حسابك بمعرّف بلا اسم ولا بريد.',
  ]) },
  // غير جوهرية: صياغة عامة وحدها، فلا تُعاد الموافقة (قرار المالك 2026-11-16 بمفاتيح الميزات)
  { version: '2026-11-19', material: false, items: Object.freeze([
    'الصياغة: صار وصف إجاباتك في أنشطة التعلم داخل المنصة عامًا «أنشطة التعلم التفاعلية» بدل تسمية كل نشاط. ما نجمعه منها وغرضه كما هو: للتعلم وحده، ولا يدخل تقييمك الختامي.',
  ]) },
  // غير جوهرية: درجة إقناع البريد لدى معالج قائم بالغرض نفسه، بلا فئة بيانات ولا معالج جديد (قرار المالك 2026-11-16)
  { version: '2026-11-18', material: false, items: Object.freeze([
    'قناة التشغيل الداخلية: يظهر بريدك فيها بأول ثلاثة أحرف منه بحد أقصى ونطاقه بدل حرفه الأول، ليميز الفريق الرسائل التي لم تصل. بلا نص رسالة ولا رمز.',
  ]) },
  // غير جوهرية: طريقة إعلان التحديث وحدها، فلا تُعاد الموافقة (قرار المالك 2026-11-16)
  { version: '2026-11-17', material: false, items: Object.freeze([
    'إعلان التحديثات: لا نرسل بريدًا بتفاصيل التحديث ولا نعرضها في رحلتك. كل تغيير مسجّل هنا، وعند التغيير الجوهري نطلب موافقتك عند دخولك.',
  ]) },
  // غير جوهرية: تسمية وحدها، فلا تُعاد الموافقة (قرار المالك 2026-11-16)
  { version: '2026-11-16', material: false, items: Object.freeze([
    'التسمية: صار اسم الكتاب الذي تقرؤه بحسب مسارك «كتاب القائد» في المنصة والوثائق. لا تغيير في بياناتك ولا في معالجتها.',
  ]) },
  // جوهرية بتعريف MATERIAL_CHANGE_AR: معالجان جديدان ونقل جديد إلى الولايات المتحدة، فتُعاد الموافقة
  { version: '2026-11-15', material: true, items: Object.freeze([
    'معالجان مسمّيان: Slack لقناة التشغيل الداخلية (تنبيهات الأعطال وحالة الرسائل ببريد مقنّع، بلا نص رسالة ولا رمز)، وAnthropic لمعالجة ما تكتبه في المساعد الآلي في الموقع إن استعملته، على خوادمه في الولايات المتحدة، ولا يرى بيانات رحلتك.',
  ]) },
  { version: '2026-11-10', material: false, items: Object.freeze([
    'ما تراه جهتك: مسارك مشتق من مستوياتك، فلا يصل جهتك إلا بموافقتك كالمستويات، وكذلك مستوى وثيقة مبادرتك ومسارها لدى جهتك وراعي مبادرتك.',
  ]) },
  { version: '2026-11-07', material: true, items: Object.freeze([
    'مكان البيانات: قاعدة البيانات والملفات لدى Supabase على خوادم AWS في مومباي بالهند، وصار لكل معالج مكانه في السياسة.',
    'النسخ الاحتياطية: نسخة يومية مشفّرة بمفتاح لا يملكه المعالج، لدى Cloudflare R2، تُحفظ اليومية 30 يومًا والشهرية سنة.',
    'سجل البريد: نسجل لكل رسالة نوعها ونطاق المستلم وحالتها بلا نصها ولا عنوانه الكامل، ويُحذف بعد 180 يومًا.',
    'المقيّمون: من تدعوه لتقدير أثرك يصله إشعار خصوصية، ونحفظ حالة التحقق منه بنطاق جهتك أو بتأكيد المنسق أو المستشار.',
    'مقاعد الجهة: إن سجلت برعاية جهة بلغ عقدها حده، يُخطَر منسقها بطلب مقعد بلا اسمك، ويقرر البرنامج أن يضيف مقعدًا أو تتابع بدفع فردي.',
    // يبقى كما نُشر ووافق عليه المشاركون ولو أُخفيت الميزتان: نص نسخة مسجلة لا يُحرَّر ولا تُعاد بصمتها (القرار الدائم
    // 2026-11-16)، والتغيير إلى الصياغة العامة مسجّل في بند 2026-11-18 أعلاه
    'القاعة وكاتون: إجاباتك فيهما للتعلم، ولا تدخل تقييمك الختامي.',
    'الشهادة: «شهادة إتمام بنجاح» من تقييم ختامي معتمد، تُعلَّق إن أُعيد فتحه وتُلغى إن استُردت رسوم البرنامج.',
  ]) },
  { version: '2026-11-06', material: true, items: Object.freeze(['أول نشر لسياسة الخصوصية وشروط برنامج القادة وسياسة الاسترداد.']) },
]);
export const POLICY_VERSION = POLICY_CHANGES[0].version;
export const POLICY_MATERIAL_VERSION = POLICY_CHANGES.find((c) => c.material).version;
// حالة موافقة صاحب الحساب: first لم يوافق قط، وrenew وافق قبل آخر نسخة جوهرية (يرى ما تغيّر منذ موافقته)،
// وnotice وافق بعدها وصدرت نسخة غير جوهرية (شريط بلا حجب)، وnull لا شيء. النسخ تواريخ ISO فتُقارن نصًا.
export function consentState(version, consentedAt) {
  if (!consentedAt) return { needed: 'first', notice: false, version: null, changes: [] };
  const v = String(version || '');
  const changes = POLICY_CHANGES.filter((c) => c.version > v).map((c) => ({ version: c.version, material: c.material, items: c.items }));
  const needed = v < POLICY_MATERIAL_VERSION ? 'renew' : null;
  return { needed, notice: !needed && v < POLICY_VERSION, version: v || null, changes };
}
// ما يعتمد على أغراض النسخة الجوهرية وحدها: يُحجب عمن لم يجدد موافقته، وتبقى رحلته بأساس العقد
export const CONSENT_GATED = Object.freeze(['rater.invite', 'sponsor.request', 'me.sponsor-code']);
// موعد اعتماد المسار المعلن (D04) بصيغته في الجملة بعد «خلال» و«تستغرق»: «يومي عمل». ووسم مرحلة الاعتماد
// في الرحلة يُعرض وحده فيُخزَّن مرفوعًا «يوما عمل» (20261110100000)، فلا تُبنى جملة من وسم المرحلة.
export const APPROVAL_SLA_AR = 'يومي عمل';
// إشعار خصوصية الراعي في صفحتي التأييد وتأكيد الأثر (تصور المرحلة 2، 2.1): سطر واحد يتبعه رابط «سياسة الخصوصية»، بلا رقم نسخة
// ولا تفاصيل تغيير (قاعدة CLAUDE.md). القبول بالإرسال يُسجَّل في consent_events بنوع sponsor
export const SPONSOR_PRIVACY_AR = 'نحفظ اسمك وبريدك وقرارك وملاحظتك لاعتماد هذه المبادرة وحده، وفق';
export const LEGAL_PATH = { index: '/legal', privacy: '/legal/privacy', terms: '/legal/terms', refund: '/legal/refund', changes: '/legal/changes' };
// تمييز العدد بالأرقام كما تكتبها الواجهة: 1 و2 بالاسم، و3–10 بالجمع، و11 فأكثر بالمفرد
export const countAr = (n, one, two, few, many) => (n === 1 ? one : n === 2 ? two : n >= 3 && n <= 10 ? `${n} ${few}` : `${n} ${many}`);
// عدد المشاركين بالمطابقة العربية في تأكيدات المنسق ورسائله (مراجعة قابلية الاستخدام 2026-11: «3 مشارك»)
// النقاط بالمعدود العربي (لا «10 نقطة»): زر الفصل ورسائل الحفظ وشارة التميز
// المرحلة 4 (التوطين L3): المعدودات المتكررة في شاشات الخبير والمشارك والإدارة من مصدر واحد، بدل «5 سنة» و«8 أداة» و«بـ4 يومًا».
// تقبل نصًا رقميًا (قيم الحقول) وتعيد '' لغير الرقم فلا يظهر «NaN سنة»
const numOr = (n) => (n === '' || n == null || !Number.isFinite(Number(n)) ? null : Number(n));
const counter = (one, two, few, many) => (n) => { const v = numOr(n); return v == null ? '' : countAr(v, one, two, few, many); };
export const daysCountAr = counter('يوم واحد', 'يومان', 'أيام', 'يومًا');
// المعدود بحالته: daysCountAr للمبتدأ والفاعل («أقصاها يومان»)، وdaysObjAr للنصب («متأخر يومين»، «يُحفظ يومين»)،
// وdaysGenAr بعد حرف الجر والظرف («بعد يومين»، «خلال يوم واحد»، «بيومين»)
export const daysObjAr = counter('يومًا واحدًا', 'يومين', 'أيام', 'يومًا');
export const daysGenAr = counter('يوم واحد', 'يومين', 'أيام', 'يومًا');
export const yearsAr = counter('سنة واحدة', 'سنتان', 'سنوات', 'سنة');
export const yearsExpAr = (n) => { const t = yearsAr(n); return t && `${numOr(n) === 0 ? 'أقل من سنة' : t} خبرة`; };
export const toolsAr = counter('أداة واحدة', 'أداتان', 'أدوات', 'أداة');
export const testsAr = counter('اختبار واحد', 'اختباران', 'اختبارات', 'اختبارًا');
export const milestonesAr = counter('مَعلم واحد', 'مَعلمان', 'معالم', 'مَعلمًا');
export const sourcesAr = counter('مصدر واحد', 'مصدران', 'مصادر', 'مصدرًا');
export const timesAr = counter('مرة واحدة', 'مرتان', 'مرات', 'مرة');
// في موضع النصب («سأل مرتين»)
export const timesObjAr = counter('مرة واحدة', 'مرتين', 'مرات', 'مرة');
export const messagesAr = counter('رسالة واحدة', 'رسالتان', 'رسائل', 'رسالة');
// «آخر N يومًا» لنوافذ التقارير (آخر 7 أيام، آخر يومين)
export const lastDaysAr = (n) => { const v = numOr(n); return v == null ? '' : v === 1 ? 'آخر يوم' : v === 2 ? 'آخر يومين' : `آخر ${daysCountAr(v)}`; };
// L2: اسم الدفعة قد يبدأ بـ«دفعة» فلا تُكرر البادئة («دفعة دفعة سفراء»)
export const cohortAr = (name) => { const t = String(name ?? '').trim(); return !t ? '' : /^(ال)?دفعة(\s|$)/.test(t) ? t : `دفعة ${t}`; };
export const pointsAr = (n) => countAr(Number(n) || 0, 'نقطة واحدة', 'نقطتان', 'نقاط', 'نقطة');
export const participantsAr = (n) => countAr(Number(n) || 0, 'مشارك واحد', 'مشاركَين', 'مشاركين', 'مشاركًا');
// حد الجلسات عند المشارك (T2): ما حجزه من حده بلا ادعاء حضور (booked وrequested تُعد)، بالمعدود العربي.
// avail: «متاحتين لك» في بطاقة النشاط، وبدونها «من جلستين» في سطر الخدمة
export function sessionsBookedAr(used, max, { avail = false } = {}) {
  const n = Number(used) || 0;
  if (n >= max) return max === 1 ? 'حجزت جلستك المتاحة' : `حجزت كل جلساتك المتاحة (${countAr(max, 'جلسة واحدة', 'جلستان', 'جلسات', 'جلسة')})`;
  const of = avail ? countAr(max, 'جلسة واحدة متاحة', 'جلستين متاحتين', 'جلسات متاحة', 'جلسة متاحة') : countAr(max, 'جلسة واحدة', 'جلستين', 'جلسات', 'جلسة');
  return n ? `حجزت ${n} من ${of}${avail ? ' لك' : ''}` : `لم تحجز بعد من ${of}${avail ? ' لك' : ''}`;
}

// المطّلعون من الجهة: القوالب والصلاحيات بأسمائها، لوحة الإدارة وبطاقة «ماذا ترى جهتك»
export const VIEWER_TEMPLATE_AR = { executive: 'راعٍ تنفيذي', program: 'منسّق البرنامج', hr: 'الموارد البشرية', custom: 'مخصّص' };
export const VIEWER_PERM_AR = {
  list: ['قائمة المشاركين', 'الاسم والمسمى والمرحلة ونسبة الإنجاز'],
  activity: ['نشاط المشاركين', 'آخر دخول لكل مشارك'],
  // D18: المسار مشتق من المستويات الثلاثة، فيخرج معها وبالشرط نفسه (صلاحية المستويات وموافقة المشارك)
  scores: ['المستويات', 'المسار ومستوى كل بُعد: تأسيسي أو متوسط أو احترافي'],
  contact: ['التواصل', 'البريد والجوال'],
  export: ['التصدير', 'Excel وطباعة التقرير'],
};

// صلاحيات المطّلع التي لا تخص بيانات مشارك فردية، فلا تُذكر للمشارك في «ماذا ترى جهتك» (VIEWER_PERM_AR) وتُضبط في لوحة الإدارة
export const COORD_PERM_AR = {
  initiative_stats: ['إحصائيات المبادرات', 'أعداد مجمّعة لمبادرات الجهة بمراحلها، والمعتمدة والمكتملة، ونطاقات جاهزية التقديم، بلا أسماء ولا محتوى'],
};
// كتلة الإحصاء في بوابة الجهة ومعاينة الإدارة (orgInitiativeStats في capstone.ts)
export const INITIATIVE_STATS_AR = Object.freeze({
  title: 'إحصائيات المبادرات',
  note: 'أعداد مجمّعة لمشاركي جهتك، بلا أسماء ولا محتوى.',
  total: 'المشاركون',
  approved: 'معتمدة',
  complete: 'مكتملة بكل بنودها',
  bands: 'جاهزية التقديم لمن لم يقدّم بعد',
  avg: 'متوسط جاهزية التقديم',
  suppressed: (n) => `تُعرض النطاقات والمتوسط من ${n} مشاركين فأكثر`,
});

// الخبراء: الأدوار والحالات (المصدر الوحيد لأسمائها)
export const EXPERT_ROLE_AR = {
  coach: ['موجّه', 'جلسات التوجيه الفردية'],
  advisor: ['مستشار', 'تقييم النماذج ووثيقة المبادرة'],
  specialist: ['خبير موضوعي', 'ورش وجلسات تخصصية في بُعد'],
  assessor: ['مقيّم', 'تقييم المبادرة والعرض في ختام البرنامج'],
  mentor: ['مرشد', 'متابعة مشارك طوال رحلته'],
};
// اسم الدور وحده (الأول من الزوج) لكل من يعرضه: الخادم والبوابة. كان ملف المشارك يعرض الزوج ملتصقًا (links-expert-3)
export const expertRoleAr = (r) => EXPERT_ROLE_AR[r]?.[0] || r;
// الاستشارة يطلبها المشارك متى احتاجها: أدوارها ومواضعها في الرحلة
export const CONSULT_ROLES = ['coach', 'mentor', 'specialist', 'advisor'];
export const CONSULT_CONTEXT = { program: 'خلال البرنامج', capstone: 'أثناء بناء المبادرة', tracking: 'أثناء تنفيذ المبادرة' };
export const EXPERT_STATUS = {
  applied: 'طلب انضمام', invited: 'مدعو', active: 'نشط', paused: 'متوقف مؤقتًا', suspended: 'موقوف', rejected: 'لم يُقبل',
};
export const EXPERT_REQUEST_STATUS = {
  open: 'يبحث عن خبير', offered: 'معروض على خبير', accepted: 'قبِله الخبير', unmatched: 'لا خبير مطابق', cancelled: 'أُلغي', completed: 'اكتمل',
};
// حالة طلب الاستشارة كما يراها المشارك: محايدة صادقة، لا تقول إن الطلب لم يصل أحدًا (قرار المالك 2026-11-30).
// EXPERT_REQUEST_STATUS أعلاه للإدارة والخبراء وحدهم
export const PARTICIPANT_REQUEST_STATUS = { ...EXPERT_REQUEST_STATUS, open: 'قيد الإسناد', unmatched: 'لدى فريق البرنامج' };
export const PARTICIPANT_REQUEST_HINT = {
  open: 'يتولى فريق البرنامج إسناده إلى خبير. يصلك بريد حين يقبله.',
  offered: 'عُرض على خبير ليقبل. يصلك بريد حين يقبله.',
  moved: 'انتقل طلبك إلى خبير آخر من فريق البرنامج ليقبله. يصلك بريد حين يقبله.',
  accepted: 'يتواصل معك الخبير بمواعيد الجلسات. يغلق فريق البرنامج الطلب بعد أداء الخدمة، فتقيّم الخبير وتستطيع طلب هذا الدور من جديد.',
  unmatched: 'يتولاه فريق البرنامج ليسنده إلى خبير. ولك أن تطلبه من جديد أو تختار نوع دعم آخر.',
};
// «استشارة»: المدخل الواحد للعون في كل شاشة من رحلة المشارك (تصور 2026-12-10، المرحلة م1، ConsultLauncher.jsx).
// الطرق الثلاث هي القائمة نفسها (المساعد، طلب الخبير، أسئلة الفريق)، وحالات الطلب من PARTICIPANT_REQUEST_STATUS أعلاه.
// عنوان «التوجيه والإرشاد» (GUIDANCE_TEXT في guidance.js) باقٍ لقسم الرحلة ومداخله القائمة حتى المرحلة الثانية
export const CONSULT_TEXT = Object.freeze({
  name: 'استشارة',
  title: 'بماذا نعينك الآن؟',
  about: 'عن',
  change: 'تغيير',
  general: 'رحلتك كلها',
  pick: 'اختر طريقك',
  first: 'ثلاث طرق للعون: المساعد يجيب فورًا من كتابك، والخبير يقرأ سياقك ويرد أو يرتب جلسة، وفريقك يجيب من تجربته.',
  ai: { title: 'المساعد الذكي', lead: 'إجابة فورية من كتابك، مع المصدر', tag: 'فوري', spent_day: 'بلغت حد اليوم، فاطلب خبيرًا', spent_month: 'بلغت حد الشهر، فاطلب خبيرًا' },
  expert: { title: 'اطلب خبيرًا', lead: 'خبير يقرأ سياقك ويرد عليك', tag: 'جلسة أو رد', within: 'يرد عادة خلال' },
  team: { title: 'اسأل فريقك', lead: 'سؤال لزملاء دفعتك ومستشارها', tag: 'الدفعة' },
  follow: 'متابعاتك',
  all: 'عرض الكل',
  none: 'لا متابعات بعد. ما تطلبه من هنا تجد حالته في هذا المكان.',
  fresh: 'ردّ جديد',
  peer_item: 'سؤالك للفريق',
  back: 'كل الطرق',
  close: 'إغلاق',
  failed: 'تعذّر تحميل متابعاتك.',
  retry: 'أعد المحاولة',
  open_book: 'افتح كتابي',
  privacy: 'لا يصل شيء من مسودتك لأحد إلا بإرسالك أنت.',
  // م2 «توحيد المداخل»: المداخل القائمة في الشاشات تفتح المدخل الواحد بسياقها، وباسمه نفسه
  entry: {
    button: 'استشارة',
    ask: 'اسأل عن هذا',
    ask_hint: 'خبير في هذا الفصل يرد بعد قراءة وثيقتك، أو المساعد فورًا.',
    pointer: 'للاستشارة:',
    go: 'استشارة ←',
    tracking: 'تحتاج عونًا أثناء التنفيذ؟ يصل الخبير سياق متابعتك مع طلبك.',
    support: 'ما تحتاجه في التنفيذ',
    follow: 'متابعة التنفيذ',
  },
  need_hint: 'يصل الخبير اسم الفصل مع سؤالك، ويقرأ وثيقتك قبل أن يرد.',
});
// أسباب الإحالة إلى المشرف العام (orphan_reason، قيم مغلقة). للإدارة والمشرف العام وحدهما، ولا تُعرض للمشارك أبدًا
export const ORPHAN_REASON = {
  no_team: 'دفعة بلا فريق يخدم هذا الدور',
  team_exhausted: 'اعتذر فريق الدفعة كله',
  offer_expired: 'انقضت مهلة الخبير المختار',
  no_judge: 'بلا محكّم',
  org_cohort_no_judge: 'دفعة جهة قديمة بلا محكّم (محكّم الجهة يُنسخ على الدفعات الجديدة وحدها)',
};
// المشرف العام محكّمًا صريحًا أيضًا (قرار المالك 2026-11-30، م4): مسموح، وسطر إعلامي عند الحفظ بدل الرفض
export const SUPERVISOR_ALSO_JUDGE_AR = 'هذا الخبير هو المشرف العام أيضًا: من تحكّمهم هذه الدفعة أو المجموعة يصلونه بصفته محكّمًا، ومن بلا محكّم يصلونه بصفته المشرف العام.';
// شارة الإحالة في بوابة المشرف العام (م3) وسطر صفته في رأسها
export const REFERRED_AR = { badge: 'محال إليك', filter: 'المحال إليّ', all: 'الكل' };
// شارة الإحالة القصيرة في طابور الخبير (تصور لوحة الخبير، المرحلة 1): «وصلك: دفعته بلا محكّم» تقول لماذا وصله البند،
// فلا تُقرأ كأن الخبير نفسه بلا محكّم. السبب الطويل (ORPHAN_REASON) في title. السبب المجهول يبقى «محال إليك» وحده
export const REFERRED_WHY_AR = {
  no_team: 'دفعته بلا فريق لهذا الدور',
  team_exhausted: 'اعتذر فريق دفعته',
  offer_expired: 'انقضت مهلة خبيره',
  no_judge: 'دفعته بلا محكّم',
  org_cohort_no_judge: 'دفعته بلا محكّم',
};
export const referredBadgeAr = (reason) => (REFERRED_WHY_AR[reason] ? `وصلك: ${REFERRED_WHY_AR[reason]}` : REFERRED_AR.badge);
// لوحة الخبير: طابور «قرارات تنتظرك» وقسم «للقراءة» (تصور لوحة الخبير، المرحلة 1). نصوص الأفعال والعناوين من هنا وحدها،
// فلا يُكتب في الشاشة «اعتمد أو أعد» ولا غيره حرفيًا. المهل والأعمار من INBOX_KINDS وwaitingAr لا من هنا
export const XP_QUEUE_AR = Object.freeze({
  decisions: 'قرارات تنتظرك',
  // دفعة مختارة لم تصل بقية قراراتها: عددها معروف وصفوفها لم تُحمَّل
  cohortFailed: 'تعذّر تحميل بقية قرارات هذه الدفعة.',
  decisionsHint: 'ما يحبس مشاركيك حتى تقرر فيه. المتأخر عن مهلته أولًا، ثم الأقرب إلى مهلته.',
  reading: 'للقراءة',
  readingHint: 'لا تحبس أحدًا: محتسبة لأصحابها فور تسليمها، فاقرأها واكتب ملاحظتك حين يتسع وقتك.',
  // «للقراءة» سطرًا مطويًا على الهاتف: قيمته، وما يُفعل بها في مدخل الشرح
  readingValue: (n) => `${n}، لا تحبس أحدًا`,
  readingWhen: 'اقرأها واكتب ملاحظتك حين يتسع وقتك.',
  kinds: 'نوع القرار',
  kind: { gate: ITEM_KIND_AR.model_gate.short, doc: ITEM_KIND_AR.capstone.short, final: ITEM_KIND_AR.final.short, change: ITEM_KIND_AR.card_reopen.short, team: ITEM_KIND_AR.team.short },
  kindLong: { gate: ITEM_KIND_AR.model_gate.name, doc: ITEM_KIND_AR.capstone.name, final: ITEM_KIND_AR.final.name, change: ITEM_KIND_AR.card_reopen.short, team: ITEM_KIND_AR.team.name },
  // معنى كل نوع في تلميح شارته (تصور البطاقة والوثيقة، المرحلة 4): البطاقة للاختيار والوثيقة للبناء، وشارتاهما بلونين
  kindHint: { gate: 'اختيار المبادرة واعتمادها', doc: 'بناء المبادرة وتقييمها', final: 'القرار الختامي على المشارك', change: 'ما اعتُمد ويُطلب تعديله، وقراره في ملف المشارك', team: 'مبادرة من فريق دفعتك' },
  all: 'الكل',
  sort: 'الترتيب',
  presetsAria: 'عروض جاهزة',
  late: 'متأخر',
  search: 'ابحث بالاسم أو الجهة',
  review: 'راجع',
  view: 'اطّلع',
  approve: 'اعتمد',
  returnNote: 'أعد بملاحظة',
  approveWhy: 'اختر التقدير أولًا',
  read: 'اقرأ',
  readOne: 'قرأته',
  sendNote: 'أرسل الملاحظة',
  needsEdit: 'يحتاج تعديلًا',
  next: 'التالي ←',
  close: 'أغلق',
  cancel: 'إلغاء',
  done: 'تم ✓',
  moreActions: 'خيارات أخرى',
  openWindow: 'اقرأ في نافذة ↗',
  quick: 'قرار سريع هنا',
  cardText: 'نص البطاقة',
  rubric: `ال${TERM_AR.score}`,
  notePh: 'ملاحظاتك المكتوبة للمشارك',
  readNotePh: 'ملاحظتك للمشارك (تلزم لطلب التعديل، ويكفي «قرأته» بدونها)',
  emptyDecisions: 'لا قرار ينتظرك الآن.',
  emptyReading: 'لا شيء ينتظر القراءة الآن.',
  allDone: 'أنجزت ما عليك اليوم ✓',
  allDoneHint: 'لا قرار ينتظرك ولا تسليم للقراءة. يصلك بريد حين يُسلَّم جديد.',
  noMatch: 'لا شيء بهذا البحث.',
  byLabel: 'ترتيب القراءة',
  byParticipant: 'حسب المشارك',
  byModel: 'حسب النموذج',
  recent: 'آخر ما قُرئ',
  lastAt: 'آخر تسليم',
  bulk: 'إجراءات جماعية على مبادرات مشاركيك',
  submitted: 'سُلّمت',
  asked: 'طُلب',
  revised: (n) => `بعد تحسين ${n}`,
  more: (page, left) => `اعرض ${page} أخرى (بقي ${left})`,
  readAll: (n) => `علّمها كلها مقروءة (${n})`,
  progress: (i, n) => `${i} من ${n}`,
  of: (shown, total) => `يظهر ${shown} من ${total}`,
  // المرحلة 3 (الخادم): ترتيب الطابور الذي يقطع به الخادم صفحاته (queue-order.js)، والدفعة، وشارة حساب الاختبار
  order: 'ترتيب الطابور',
  orders: { late: 'المتأخر أولًا', due: 'الأقرب مهلة', oldest: 'الأقدم تسليمًا' },
  cohort: 'الدفعة',
  test: 'حساب اختبار',
  teamFailed: 'تعذّر تحميل مبادرات الفريق.',
  loading: 'جارٍ التحميل…',
  retry: 'أعد المحاولة',
  itemFailed: 'تعذّر عرض إجابات هذا التسليم.',
  // البحث يجري فيما حُمِّل من الطابور، فيُقال ذلك حين يبقى في الخادم ما لم يُحمَّل
  searchLoaded: (n) => `البحث فيما حُمِّل من الطابور (${n})، و«اعرض المزيد» يحمّل ما بعده.`,
  readMarked: (n, of, name) => (n === of ? `عُلّم ما سلّمه ${name} مقروءًا.` : `عُلّم ${n} من ${of} مقروءًا لـ${name}، والباقي قُرئ أو تغيّر قبل ذلك.`),
});
// مظهر لوحة الخبير بما يختاره الخبير (طلب المالك مع اعتماد التصور، 2026-12-09): الفاتح افتراضي بهوية البرنامج، والداكن مقصود من رموزها
export const XP_THEME_AR = Object.freeze({ label: 'المظهر', light: 'فاتح', dark: 'داكن', system: 'حسب الجهاز' });
// رأس «يومك» في لوحة الخبير (تصور لوحة الخبير، المرحلة 2؛ الصندوق الواحد 2026-12-13): ثلاثة مربعات عمل، «في صندوقك» يجمع القرارات والردود لا إحصاءات، وجملة واحدة تلخص اليوم.
// العدد والمهلة من الطابور نفسه (xp-queue.js من INBOX_KINDS)، والعمر من waitAgeAr، فلا رقم أيام هنا
export const XP_TODAY_AR = Object.freeze({
  // تعريفا الرقمين اللذين يظهران في «صندوقك» (ما معنى الأرقام؟)
  tiles: { inbox: 'في صندوقك', reading: 'للقراءة' },
  // late: عدد ما تجاوز مهلته، oldest: عمر أقدمه بالعربية («منذ 6 أيام»)
  lateLine: (late, oldest) => `${late === 1 ? 'قرار واحد تجاوز مهلته' : late === 2 ? 'قراران تجاوزا مهلتهما' : late <= 10 ? `${late} قرارات تجاوزت مهلتها` : `${late} قرارًا تجاوز مهلته`}${oldest ? `، ${late === 1 ? 'ينتظرك' : late === 2 ? 'أقدمهما' : 'أقدمها'} ${oldest}` : ''}.`,
  dueLine: (n) => `${n === 1 ? 'قرار واحد ينتظرك' : n === 2 ? 'قراران ينتظرانك' : n <= 10 ? `${n} قرارات تنتظرك` : `${n} قرارًا ينتظرك`}، ولا شيء متأخر عن مهلته.`,
  // الإجمالي حين يختلط بالقرارات رأي ثانٍ أو تحكيم أو رد أو تقدير: «بند» لا «قرار» (dueLine للقرارات وحدها)
  dueItemsLine: (n) => `${countAr(n, 'بند واحد ينتظرك', 'بندان ينتظرانك', 'بنود تنتظرك', 'بندًا ينتظرك')}، ولا شيء متأخر عن مهلته.`,
  asideLine: 'بقي عمل ينتظرك أدناه.',
  lightLine: 'لا قرار يحبس أحدًا الآن. ما بقي للقراءة والرد لا يستعجلك.',
  // المتأخر حين يكون فيه رأي ثانٍ أو تحكيم: «بند» لا «قرار»
  lateItemsLine: (late, oldest) => `${countAr(late, 'بند واحد تجاوز مهلته', 'بندان تجاوزا مهلتهما', 'بنود تجاوزت مهلتها', 'بندًا تجاوز مهلته')}${oldest ? `، أقدمها ${oldest}` : ''}.`,
  // خبير جديد بلا طلب ولا جلسة: لا يُقال له «أنجزت» ولم يبدأ
  newLine: 'لا عمل ينتظرك بعد. يبدأ عملك بأول طلب يصلك.',
  unknown: 'جارٍ العدّ',
  failed: 'تعذّر العدّ',
});
// أعداد الخبير وتعريف كل رقم بجانبه (تصور بريد الخبير وأرقامه، المرحلة 1): الأقسام من expert-counts.js، والمهل من جدوله
export const XP_COUNTS_AR = Object.freeze({
  counting: 'جارٍ العدّ',
  blocking: (n, late) => `${countAr(n, 'بند واحد يحبس مشاركًا', 'بندان يحبسان مشاركين', 'بنود تحبس مشاركين', 'بندًا يحبس مشاركين')}${late ? `، منها ${countAr(late, 'بند واحد تجاوز المهلة', 'بندان تجاوزا المهلة', 'بنود تجاوزت المهلة', 'بندًا تجاوز المهلة')}` : ''}`,
  reading: (n) => `${countAr(n, 'نموذج واحد', 'نموذجان', 'نماذج', 'نموذجًا')} للقراءة`,
  fyi: (n) => `${countAr(n, 'بند واحد', 'بندان', 'بنود', 'بندًا')} للعلم`,
  // gate وdoc: مهلتا البطاقة والوثيقة بالأيام من COUNT_KINDS
  blockingDef: (gate, doc) => `ما يحبس مشاركًا: بطاقة أو وثيقة أو تقييم ختامي أو طلب تعديل أو قائمة 360 تنتظر قرارًا. يتجاوز المهلة بعد ${daysGenAr(gate)} للبطاقة و${daysGenAr(doc)} للوثيقة.`,
  readingDef: 'النماذج للقراءة احتُسبت لأصحابها عند التسليم ولا تحبس أحدًا، فلا مهلة لها ولا تأخر.',
  // سطر المحكّم في نظرة المشرف: مشاركوه وما يحبسهم ومتأخره وما للقراءة، بمطابقة العدد
  judgeLine: (j) => [countAr(j.participants || 0, 'مشارك واحد', 'مشاركان', 'مشاركين', 'مشاركًا'), `${j.pending || 0} يحبس مشاركًا`, j.late ? `${j.late} تجاوز المهلة` : '', j.reading ? `${j.reading} للقراءة` : ''].filter(Boolean).join(' · '),
  fyiDef: 'للعلم: التوجيه والاستشارات المعروضة ومن تحت إشرافك، بلا قرار منك.',
});
// بوابة الخبير، البنود الأخيرة (اعتمدها المالك 2026-12-13): رابط قرار البطاقة، وما أعاده الخبير وينتظر المشارك،
// وملاحظة الإعادة السابقة بجانب البطاقة المعاد تسليمها، وتعريف الأرقام بجانبها
export const XP_CARD_LINK_AR = Object.freeze({
  loading: 'جارٍ فتح البطاقة',
  decided: 'قُرّرت هذه البطاقة',
  returnedNow: 'أُعيدت البطاقة للمشارك بملاحظتك.',
  approvedNow: 'اعتُمدت البطاقة.',
  decidedHint: (st) => (st === 'returned' ? 'أُعيدت للمشارك بملاحظة، وتعود إليك حين يعيد تسليمها.' : st === 'reviewed' ? 'اعتُمدت، فلا قرار ينتظرك فيها.' : 'لم تعد بانتظار قرار.'),
  forbidden: 'هذه البطاقة ليست لك',
  forbiddenHint: 'قرارها لمستشار المشارك أو للفريق. إن وصلك رابطها خطأً فراسل فريق البرنامج.',
  missing: 'لم نجد هذه البطاقة',
  missingHint: 'قد يكون الرابط ناقصًا أو قديمًا.',
  backTo: (from) => (from == null ? 'رجوع' : `إلى ${XP_VIEW_AR.tab[from]}`),
  file: 'افتح ملف المشارك',
  mailOpen: 'افتح قرار البطاقة',
  dailyOpen: 'افتح القرار',
});
export const XP_RETURNED_AR = Object.freeze({
  title: 'أعدتُها وتنتظر المشارك',
  hint: 'ما أعدته بملاحظة ولم يُعد تسليمه بعد. للاطلاع وحده، ولا يدخل في أعداد ما ينتظرك.',
  kind: Object.freeze({ card: ITEM_KIND_AR.model_gate.name, doc: ITEM_KIND_AR.capstone.name }),
  since: (d) => `أعدتها ${d}`,
  note: 'ملاحظتك',
  empty: 'لا شيء أعدته ينتظر المشارك الآن.',
  more: (n) => `و${countAr(n, 'بند آخر', 'بندان آخران', 'بنود أخرى', 'بندًا آخر')} أحدث.`,
});
export const XP_PREV_NOTE_AR = Object.freeze({
  title: 'أعاد التسليم بعد ملاحظة الإعادة',
  mine: (d) => `ملاحظتك عند الإعادة${d ? ` (${d})` : ''}`,
  other: (d) => `ملاحظة الإعادة السابقة${d ? ` (${d})` : ''}`,
  noDiff: 'لا تُحفظ النسخة السابقة من البطاقة، فقارن بالملاحظة.',
  changes: 'ما تغيّر منذ الإعادة',
  noChange: 'لم يتغيّر شيء في الإجابات.',
});
// تعريف الأرقام بجانبها في رأس اللوحة والصندوق، وتسمية من تجاوز موعد معلم من المشاركين
export const XP_DEFS_AR = Object.freeze({
  open: 'ما معنى الأرقام؟',
  inbox: 'في صندوقك: كل ما ينتظر قرارك أو ردك، والمتأخر ما تجاوز مهلة نوعه.',
});
export const latePeopleAr = (n) => countAr(n, 'مشارك واحد تجاوز موعد مَعلم في مساره', 'مشاركان تجاوزا موعد مَعلم في مسارهما', 'مشاركين تجاوزوا موعد مَعلم في مسارهم', 'مشاركًا تجاوزوا موعد مَعلم في مسارهم');
// البريد اليومي الواحد للخبير (تصور بريد الخبير وأرقامه، المرحلة 2، 2026-12-13): رأس بأعداد الأقسام الثلاثة من expert-counts،
// ثم الأقسام بترتيب ثابت. الرأس بصيغة المالك كما هي، وما سواه بتمييز العدد العربي (countAr)
// سطر إشعار البند الحابس حين يُعاد تسليمه داخل نافذة البريد الفوري (blocking-mail.js، core.ts coalesceBlockingNote)
export const BLOCKING_MAIL_AR = Object.freeze({ resubmitted: 'أعاد التسليم.' });

export const EXPERT_DAILY_AR = Object.freeze({
  header: (b, k, l) => `يحبس مشاركًا وينتظرك ${b} · للقراءة ${k} · للعلم ${l}`,
  subject: (b) => (b > 0 ? `بريدك اليومي · ${countAr(b, 'بند واحد ينتظرك', 'بندان ينتظرانك', 'بنود تنتظرك', 'بندًا ينتظرك')}` : 'بريدك اليومي'),
  blockingTitle: 'يحبس مشاركًا وينتظرك',
  readingTitle: 'للقراءة',
  fyiTitle: 'للعلم',
  more: (n) => `و${countAr(n, 'بند آخر', 'بندان آخران', 'بنود أخرى', 'بندًا آخر')} في صندوقك.`,
  readingNote: 'التسليم يُحتسب للمشارك فور تسليمه، فاقرأ واكتب ملاحظتك أو اطلب تعديلًا حين تراه لازمًا.',
  supervised: 'تحت إشرافك بلا محكّم',
  guidance: 'توجيه الزملاء',
  book_question: 'أسئلة من الكتاب',
  consultation: 'طلبات الاستشارة',
  // إثبات المستوى: لا يوقف المشارك، فلا يدخل أعداد الرأس
  proofTitle: 'إثبات المستوى',
  proofs: (n) => `${countAr(n, 'مشارك واحد ينتظر', 'مشاركان ينتظران', 'مشاركين ينتظرون', 'مشاركًا ينتظرون')} قراءتك أو الحديث معك. الرحلة مستمرة.`,
  people: (n) => countAr(n, 'مشارك واحد', 'مشاركان', 'مشاركين', 'مشاركًا'),
  items: (n) => countAr(n, 'بند واحد', 'بندان', 'بنود', 'بندًا'),
  open: 'افتح صندوقك',
  footnote: 'يصلك هذا مرة في اليوم بما ينتظرك وما سُلّم منذ أمس، والأعداد نفسها التي في لوحتك.',
});
// الصندوق الواحد في لوحة الخبير (قرار المالك 2026-12-13): كل ما ينتظر الخبير مرة واحدة، بشرائح نوع بعددها من المصدر نفسه
// تعذّر فتح لوحة الخبير، وردّه على عرض طلب: نتيجته في موضعه
export const XP_FAIL_AR = Object.freeze({ retry: 'أعد المحاولة', contact: 'راسل إدارة البرنامج', out: 'خروج' });
export const XP_OFFER_AR = Object.freeze({
  accept: 'أقبل', decline: 'أعتذر', busy: 'لحظة…',
  accepted: (name) => `قبلت طلب ${name}. تجده في «مشاركوك».`, declined: 'سُجّل اعتذارك، وعُرض الطلب على خبير آخر.',
});
// من أي جهة ودفعة هذا البند (تصور صفحة الخبير، المرحلة 1): الجهة المسجلة للمشارك، ومن لا جهة له «أفراد»، وما لا تُذكر جهته عمدًا
// (رأي ثانٍ وتحكيم وعرض خدمة) «بنود مستقلة»
export const XP_SCOPE_AR = Object.freeze({
  individuals: 'أفراد',
  independent: 'بنود مستقلة',
  unknown: 'جهة غير معروفة',
  failed: 'تعذّرت التصفية بالدفعة الآن، فالمعروض من كل الدفعات.',
  retry: 'أعد المحاولة',
  cohort: 'الدفعة',
  all: 'كل الدفعات',
  outside: (n) => `${n === 1 ? 'بند مستقل واحد' : n === 2 ? 'بندان مستقلان' : n <= 10 ? `${n} بنود مستقلة` : `${n} بندًا مستقلًا`} خارج هذه الدفعة.`,
  empty: 'لا شيء ينتظرك في هذه الدفعة الآن.',
  clear: 'اعرض كل الدفعات',
  // المرشح نفسه حين يكون جهة لا دفعة (?by_org=، صف الجهات في شاشة البداية)
  emptyOrg: 'لا شيء ينتظرك من هذه الجهة الآن.',
  outsideOrg: (n) => `${n === 1 ? 'بند مستقل واحد' : n === 2 ? 'بندان مستقلان' : n <= 10 ? `${n} بنود مستقلة` : `${n} بندًا مستقلًا`} خارج هذه الجهة.`,
  clearOrg: 'اعرض كل الجهات',
  failedOrg: 'تعذّرت التصفية بالجهة الآن، فالمعروض من كل الجهات.',
});
// شاشة البداية في «صندوقك» (XpStage.jsx): جملة كبيرة وزر وصف الجهات. الأعداد حتى العشرة بالحروف
const TEN = ['', '', '', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة', 'عشرة'];
export const XP_STAGE_AR = Object.freeze({
  greet: (name) => `أهلًا ${name}`,
  start: 'ابدأ',
  // [ما ينتظر، والفعل]: قرارات وحدها، وإلا «بنود»
  waiting: (n, decisions = true) => {
    const [one, two, few, many] = decisions ? ['قرار واحد', 'قراران', 'قرارات', 'قرارًا'] : ['بند واحد', 'بندان', 'بنود', 'بندًا'];
    return n === 1 ? [one, 'ينتظرك اليوم'] : n === 2 ? [two, 'ينتظرانك اليوم'] : n <= 10 ? [`${TEN[n]} ${few}`, 'تنتظرك اليوم'] : [`${n} ${n % 100 >= 11 ? many : decisions ? 'قرار' : 'بند'}`, 'ينتظرك اليوم'];
  },
  count: (n) => countAr(n, 'بند واحد', 'بندان', 'بنود', 'بندًا'),
  done: 'اكتمل يومك',
  light: 'لا قرار ينتظرك',
  hello: 'مرحبًا بك',
  counting: 'صندوقك',
  failed: 'صندوقك',
  orgs: 'الجهات التي ينتظرك فيها عمل',
  allOrgs: 'كل الجهات',
});
export const XP_INBOX_AR = Object.freeze({
  section: 'صندوقك',
  hint: 'كل ما ينتظر قرارك أو ردك هنا مرة واحدة.',
  kinds: 'نوع العمل',
  all: 'الكل',
  sort: 'الترتيب',
  presetsAria: 'عروض جاهزة',
  kind: Object.freeze({ card: ITEM_KIND_AR.model_gate.many, doc: ITEM_KIND_AR.capstone.many, final: ITEM_KIND_AR.final.many, team: ITEM_KIND_AR.team.many, reading: ITEM_KIND_AR.model.many, change: ITEM_KIND_AR.card_reopen.many, f360: ITEM_KIND_AR.f360.many, second: ITEM_KIND_AR.second.many, panel: ITEM_KIND_AR.panel.many, peer: ITEM_KIND_AR.guidance.many, book: ITEM_KIND_AR.book_question.many, offer: ITEM_KIND_AR.offer.many, rate: ITEM_KIND_AR.rate.many }),
  changeTitle: 'طلبات تعديل وبنود في ملفات المشاركين',
  offerTitle: 'عروض الخدمة',
  offerSoonTitle: 'عروض تنتهي خلال 6 ساعات',
  overdue: 'متأخر',
  boundary: 'تعذّر عرض هذا القسم. بقية لوحتك تعمل.',
  rateTitle: 'قيّم مشاركيك',
  rated: (name) => `حُفظ ${TERM_AR.rating}ك لـ${name}.`,
  rubricTitle: 'معالم منجزة بلا تقييم بالمعيار',
  sprintTitle: 'مراجعة عدد رحلاتهم',
  open: 'افتح الملف',
  inInbox: (n) => `في صندوقك ${n}`,
});
// مرجع لوحة الخبير: مقاطع مطوية أسفل الصفحة، وحالتها في العنوان (?ref=)
// موثوقية بوابة الخبير (ملاحظات الخبير 11 و12 ديسمبر 2026: N1 وN2 وN3 وN11)
// عدّاد طلبات الأقران بالمعدود العربي، من القائمة المعروضة نفسها (peerQueueView)
export const peerPendingAr = counter('إجابة واحدة بانتظار تأكيدك', 'إجابتان بانتظار تأكيدك', 'إجابات بانتظار تأكيدك', 'إجابة بانتظار تأكيدك');
// حقل مطلوب لم يكتبه المشارك: يُقال صراحة بدل «·» (N3)
export const NOT_WRITTEN_AR = 'لم يُكتب';
// نتيجة قرار الوثيقة: نجاح صريح، أو حفظ لم يتأكد بعد مع تحقق من الحالة الفعلية بدل خطأ عارٍ (N1)
export const DECISION_SAVE_AR = Object.freeze({
  returned: 'أُعيدت الوثيقة للمشارك بملاحظتك.',
  accepted: 'اعتُمدت الوثيقة.',
  already: 'قرارك محفوظ من قبل، ولم يُكرَّر.',
  checking: 'لم يصل الرد في وقته. نتحقق من حفظ قرارك…',
  unsure: 'لم نتأكد بعد من حفظ قرارك. أرسله مرة أخرى بعد قليل، ولن يتكرر إن كان قد حُفظ.',
  // الخروج وقرار أُرسل ولم يصل رده
  leaveTitle: 'قرارك ما زال قيد التأكيد',
  leaveMsg: 'أرسلنا قرارك ولم يصلنا تأكيد حفظه بعد. ابقَ لحظات حتى يظهر، فقد لا يُحفظ إن خرجت الآن.',
  leaveGo: 'اخرج الآن',
  leaveStay: 'ابقَ حتى يُحفظ',
});
// سرعة القرار في بوابة الخبير (قرار المالك 2026-12-13): قوالب ملاحظة الإعادة، والتراجع عشر ثوانٍ قبل الإرسال، والاختصارات
// القوالب من الملاحظات المتكررة على البطاقات والوثائق؛ تُدرج في الملاحظة لتُحرَّر ولا تُرسل وحدها
export const RETURN_TEMPLATES_AR = Object.freeze([
  'معايير القبول غير مكتوبة: اكتب كيف نعرف أن المبادرة حققت هدفها.',
  'تاريخ البداية بعد تاريخ النهاية: صحّح الموعدين.',
  'اسم المبادرة طويل: اختصره في كلمات قليلة تدل عليها.',
  'عدد المستفيدين غير مذكور: اكتب عددهم التقريبي ومن هم.',
  'الراعي غير مسمّى: اكتب اسم الراعي ومنصبه.',
]);
export const NOTE_TEMPLATES_AR = Object.freeze({
  title: 'قوالب الملاحظة',
  hint: 'يُدرج القالب في الملاحظة لتحرّره، ولا يُرسل شيء حتى ترسل قرارك.',
  mine: 'قوالبك في هذا الجهاز',
  save: 'احفظ الملاحظة قالبًا',
  saved: 'حُفظت قالبًا في هذا الجهاز.',
  remove: 'احذف القالب',
  full: 'بلغت قوالبك حدها، فاحذف واحدًا أولًا.',
  inserted: 'أُدرج القالب في الملاحظة.',
});
export const UNDO_AR = Object.freeze({
  accept: 'تم الاعتماد',
  return: 'تمت الإعادة',
  request: 'طُلب التعديل',
  read: 'عُلّم مقروءًا',
  reassign: 'أُعيد الإسناد',
  undo: (n) => `تراجع (${n})`,
  now: 'أرسل الآن',
  undone: 'تراجعت عن القرار، ولم يُرسل شيء.',
  hint: 'يُرسل القرار بعد انتهاء العدّ، أو فور مغادرتك الصفحة.',
});
export const XP_KEYS_AR = Object.freeze({
  title: 'اختصارات لوحة المفاتيح',
  open: 'الاختصارات',
  close: 'أغلق',
  rows: Object.freeze([
    ['A', 'اعتمد'],
    ['R', 'انتقل إلى ملاحظة الإعادة'],
    ['J و K', 'البطاقة التالية والسابقة'],
    ['?', 'هذه القائمة'],
    ['Esc', 'أغلق'],
  ]),
});
// قسم «مشاركوك» حين يتعذر تحديثه وعنده قراءة سابقة: يبقى المعروض بسطر وزر، لا هيكل فارغ (N2)
export const XP_STALE_AR = Object.freeze({
  line: 'تعذّر التحديث، والمعروض من قبل قليل.',
  retry: 'أعد المحاولة',
  // صف مشارك تعذّرت قراءة رحلته وحده (degraded): يبقى في القائمة باسمه وبما ينتظرك منه
  row: 'تعذّرت قراءة رحلته الآن',
});
// «الإشراف» في بوابة الخبير (المراحل S1 إلى S3، قرار المالك 2026-12-21): صفحة المشرف العام ولوحة قراره وتذكير المراجع
export const XP_SUP_AR = Object.freeze({
  title: 'الإشراف',
  hint: `ما ينتظر قرارًا عند كل مراجع. ما تتخذه هنا يُسجَّل باسم «${ROLE_AR.supervisor}».`,
  loading: 'جارٍ تحميل ما ينتظر في نطاقك',
  retry: 'أعد المحاولة',
  you: 'أنت',
  noItems: 'لا بند',
  noJudge: 'بلا محكّم',
  noJudgeHint: (n) => (n ? `${countAr(n, 'مشارك واحد', 'مشاركان', 'مشاركين', 'مشاركًا')} بلا محكّم، والقرار عليك.` : 'لكل مشارك محكّمه.'),
  noJudgeEmpty: 'لا قرار ينتظر من بلا محكّم.',
  judges: 'المراجعون',
  cols: Object.freeze({ name: 'المراجع', open: 'ينتظر قراره', overdue: 'تجاوز المهلة', oldest: 'أقدم بند', load: 'مشاركوه', remind: 'التذكير' }),
  loadAr: (n) => countAr(n, 'مشارك واحد', 'مشاركان', 'مشاركين', 'مشاركًا'),
  filterBy: (name) => `اعرض بنود ${name}`,
  remind: 'ذكّره',
  reminding: 'لحظة…',
  remindedAt: (t) => `ذُكّر ${t}`,
  reminded: 'أُرسل التذكير إلى بريده.',
  remindOnce: 'مرة في اليوم',
  remindLimited: 'وصله تذكير خلال آخر 24 ساعة، والتذكير مرة في اليوم لكل مراجع.',
  remindNone: 'لا بند متأخرًا عند هذا المراجع الآن.',
  remindNoMail: 'لا بريد فعّالًا لهذا المراجع.',
  remindSubject: (n) => `تذكير من ${ROLE_AR.supervisor}: ${countAr(n, 'بند واحد تجاوز مهلته', 'بندان تجاوزا المهلة', 'بنود تجاوزت المهلة', 'بندًا تجاوز المهلة')}`,
  remindFootnote: `أرسله ${ROLE_AR.supervisor} لأن في صندوقك ما تجاوز مهلته. والأعداد نفسها التي في لوحتك.`,
  filters: 'تصفية البنود',
  more: 'تصفية أدق',
  all: 'الكل',
  kind: 'النوع', cohort: 'الدفعة', org: 'الجهة', judge: 'المراجع',
  unnamed: 'بلا اسم',
  clear: 'امسح التصفية',
  groups: Object.freeze({ blocking: 'يحبس المشارك', reading: 'للقراءة', fyi: 'للعلم' }),
  showAll: (n) => `اعرض الكل (${n})`,
  empty: 'لا شيء ينتظر في نطاقك الآن.',
  emptyFilter: 'لا بند بهذه التصفية.',
  holder: Object.freeze({ reviewer: (name) => `عند ${name || 'المراجع'}`, supervisor: 'عندك الآن', admin: `عند ${ROLE_AR.admin}` }),
  judgeIs: (name) => `المراجع: ${name}`,
  waits: (t) => `ينتظر ${t}`,
  open: 'افتح',
  openFor: (kind, name) => `افتح ${kind}: ${name}`,
  close: 'أغلق',
  reading: 'جارٍ تحميل المحتوى',
  deadline: 'المهلة',
  noDeadline: 'بلا مهلة',
  dueOn: (d) => `تنتهي ${d}`,
  history: 'التاريخ',
  historyNone: 'لا سجل سابق لهذا البند.',
  content: 'المحتوى',
  reason: 'سبب الطلب',
  cardText: ITEM_KIND_AR.model_gate.name,
  noCard: 'لا بطاقة محفوظة لهذا المشارك.',
  document: ITEM_KIND_AR.capstone.name,
  rendering: 'تُجهَّز الوثيقة',
  criteria: 'المعيار والفجوات',
  coreChange: 'ما يُطلب تغييره',
  final: ITEM_KIND_AR.final.name,
  finalScore: 'الدرجة',
  finalDecision: 'القرار المقترح',
  noValue: 'لم يُحدَّد',
  raters: 'المقيّمون المرشحون',
  ratersNone: 'لا مقيّمين في القائمة.',
  question: 'السؤال',
  answers: 'الإجابات',
  noAnswers: 'لا إجابة بعد.',
  fromExpert: 'إجابة خبير',
  fromPeer: 'إجابة زميل',
  consultRole: 'الدور المطلوب',
  offeredTo: 'معروضة على',
  offerNone: 'لم تُعرض على خبير بعد',
  actions: 'القرار',
  approve: 'اعتمد',
  returnNote: 'أعد بملاحظة',
  read: 'علّمه مقروءًا',
  reassign: 'أعد الإسناد',
  notePh: 'ملاحظتك للمشارك',
  noteNeed: 'اكتب ملاحظتك أولًا، خمسة أحرف على الأقل',
  toTeam: `تنتقل البطاقة إلى مراجعة ${ROLE_AR.admin} وتخرج من قائمة المراجع.`,
  toTeamConfirm: 'أكّد الإحالة',
  pick: 'اختر الخبير',
  pickNone: 'لا خبير آخر متاحًا لهذا النوع الآن.',
  pickNeed: 'اختر الخبير واكتب السبب أولًا',
  why: 'سبب التغيير',
  cancel: 'إلغاء',
  waitContext: 'القرار بعد ظهور المحتوى',
  viewOnly: 'القرار فيه لمراجعه. تستطيع تذكيره إن تجاوز المهلة.',
  independent: 'تقييمك لمبادرة هذا المشارك مستقل، فالقرار فيها لغيرك ولا تُعرض لك تقييمات غيرك.',
  viewOnlyFyi: 'للاطلاع، بلا قرار منك هنا.',
  acceptElsewhere: 'قبول الوثيقة بالمعيار عند مراجعها.',
  openDecision: 'افتح صفحة القرار',
  openFile: 'افتح ملف المشارك',
  done: Object.freeze({ approve: 'اعتمدته', return: 'أعدته بملاحظة', read: 'علّمته مقروءًا', reassign: 'أعدت إسناده' }),
  sending: 'يُرسل القرار',
  undoing: 'لم يُرسل بعد',
  failed: 'تعذّر حفظ القرار، حاول بعد قليل.',
  lost: (name, why) => `قرارك على بند ${name || 'مشارك'} لم يُحفظ. ${why}`,
  decided: 'قُرّر هذا البند أو تغيّر قبل قرارك. حدّث القائمة.',
  gone: 'قُرّر هذا البند أو لم يعد في نطاقك.',
  outOfScope: 'هذا البند خارج نطاق إشرافك',
  only: `هذا لـ${ROLE_AR.supervisor}`,
  notFound: 'البند غير موجود',
  busy: 'تعذّر ذلك الآن، حاول بعد قليل',
  // تاريخ البند من سجل التدقيق (HISTORY_ACTIONS في supervisor.ts)
  events: Object.freeze({
    'submission.returned': 'أُعيد بملاحظة', 'submission.reviewed': 'رُوجع', 'card.reassign': 'أُحيل إلى مراجعة الإدارة', 'supervisor.model_gate.reassign': 'أُحيل إلى مراجعة الإدارة',
    'capstone.submit': 'قُدّمت الوثيقة', 'capstone.return': 'أُعيدت الوثيقة', 'capstone.withdraw': 'سحبها المشارك', 'capstone.accept': 'قُبلت الوثيقة',
    'capstone.update-request': 'طُلب التحديث', 'capstone.update-send': 'أُرسل التحديث للقرار', 'capstone.update-keep': 'أُبقيت المعتمدة كما هي',
    'card.reopen-request': 'طُلب التعديل', 'card.reopen-cancel': 'سحب المشارك طلبه', 'card.reopen-approve': 'فُتحت البطاقة للتعديل', 'card.reopen-reject': 'أُبقيت البطاقة معتمدة',
    'final.submit': 'رُفع التقييم', 'final.return': 'أُعيد التقييم', 'final.withdraw': 'سُحب التقييم', 'final.reopen': 'أُعيد فتحه',
    'f360.submit': 'أُرسلت القائمة', 'f360.return': 'أُعيدت القائمة', 'book_question.ask': 'سُئل السؤال', 'book_question.follow': 'أُتبع بمتابعة', 'book_question.answer': 'وصله رد', 'peer.ask': 'سُئل السؤال',
    'expert-request.offered': 'عُرض على خبير', 'expert-request.declined': 'اعتذر الخبير', 'expert-request.expired': 'انقضت مهلة العرض', 'expert-request.unmatched': 'لا خبير مطابق', 'expert-request.reassign': 'أُعيد الإسناد',
  }),
});
// عروض بوابة الخبير في شريط واحد (?view= في xp-route.js)، ومفاتيحها XP_VIEWS. «الإشراف» للمشرف العام وحده
export const XP_VIEW_AR = Object.freeze({
  nav: 'أقسام بوابتك',
  tab: Object.freeze({ '': 'صندوقك', people: 'مشاركوك', sessions: 'الجلسات والحضور', supervision: 'الإشراف' }),
  waiting: (n) => `${countAr(n, 'بند واحد ينتظرك', 'بندان ينتظرانك', 'بنود تنتظرك', 'بندًا ينتظرك')}`,
  live: 'فيه عمل اليوم',
  today: 'عندك جلسة أو حضور اليوم.',
  todayOpen: 'افتح الجلسات والحضور',
  // ما يُقرَّر في «مشاركوك» ويُعدّ هنا: قوائم 360، والمقيّمون بانتظار تأكيد بريدهم
  f360: (n) => `${countAr(n, 'قائمة مقيّمين واحدة تنتظر', 'قائمتا مقيّمين تنتظران', 'قوائم مقيّمين تنتظر', 'قائمة مقيّمين تنتظر')} اعتمادك.`,
  raters: (n) => `${countAr(n, 'مقيّم واحد ينتظر', 'مقيّمان ينتظران', 'مقيّمين ينتظرون', 'مقيّمًا ينتظر')} تأكيد بريده.`,
  peopleOpen: 'افتح مشاركوك',
  follow: 'متابعة مشاركيك',
  lateNone: 'متأخرون عن موعد مَعلم',
  roster: 'كل المشاركين',
  upcoming: 'جلساتك القادمة',
  noUpcoming: 'لا جلسات قادمة.',
  join: 'رابط الجلسة',
  assignments: 'تكليفاتك',
  back: '→ صندوقك',
  // from: العرض الذي يعود إليه الرجوع فعلًا، وnull حين يعود إلى صفحة لا إلى عرض (ملف أو قرار)
  backTo: (from) => (from == null ? '→ رجوع' : `→ ${XP_VIEW_AR.tab[from]}`),
});
// مساحة القرار في بوابة الخبير: وثيقة المبادرة (/x/c) وبطاقتها (/x/g)، وما يليهما في الطابور
export const XP_WORK_AR = Object.freeze({
  tabs: Object.freeze([['doc', 'الوثيقة'], ['changes', 'ما تغيّر'], ['decide', 'القرار']]),
  tabsAria: 'أقسام صفحة القرار',
  title: 'قرار وثيقة المبادرة',
  queue: 'الطابور',
  queueWork: 'بطاقات ووثائق',
  queueAria: 'ما ينتظر قرارك',
  navAria: 'التنقل بين ما ينتظر قرارك',
  popup: 'افتحها في نافذة للطباعة ↗',
  notWaiting: 'هذه الوثيقة ليست بانتظار قرارك الآن، فلا قرار عليها هنا.',
  file: 'ملف المشارك',
  noChanges: 'لا نسخة سابقة تُقارن بها، فهذا أول تقديم لها.',
  submitted: (d) => `قُدّمت ${d}`,
  loading: 'لحظة…',
  rendering: 'تُجهَّز الوثيقة…',
  download: 'تحميل PDF',
  clean: 'تحميل نسخة نظيفة',
  downloadFailed: 'تعذّر التحميل',
  inspect: 'فحص ملء الشاشة',
  decision: 'القرار',
  next: 'التالي في الطابور ←',
  nextTitle: 'التالي في الطابور (])',
  prevKey: 'السابق (K)',
  nextKey: 'التالي (J)',
});
// قائمة الحساب في الترويسة: المظهر والأرقام والشهادة والكتاب
// لماذا الزر معطل: سطر مرئي مربوط بزره (DisabledWhy)، والحد نفسه يفرضه الخادم
export const XP_WHY_AR = Object.freeze({
  fix: 'التصحيح يحتاج ملاحظة (عشرة أحرف على الأقل)',
  reply: 'اكتب إجابتك (عشرة أحرف على الأقل)',
  back: 'اكتب ملاحظتك للمشارك أولًا',
  returned: 'الإعادة تحتاج سببًا (عشرة أحرف على الأقل)',
});
export const XP_ACCOUNT_AR = Object.freeze({ menu: 'حسابي', numbers: 'أرقامك', certificate: 'شهادة ساعات الخبرة', certWhy: 'تُتاح بعد أول جلسة منعقدة', book: 'الكتاب الأم' });
export const PORTAL_ROLE_AR = { expert: 'تعمل هنا بصفتك خبيرًا، وما تعتمده يُنسب إليك.', supervisor: 'تعمل هنا بصفتك المشرف العام: يصلك من بلا محكّم، وما تعتمده يُنسب إليك.' };
// نبرة شارتي حالة الخبير وطلب الإسناد (المرحلة 16): تُقرأ عبر StatusChip وحده، فلا تحدد الشاشة النبرة في سطرها
export const EXPERT_STATUS_TONE = { applied: 'warn', invited: '', active: 'ok', paused: '', suspended: 'bad', rejected: '' };
export const EXPERT_REQUEST_STATUS_TONE = { open: 'warn', offered: 'warn', accepted: 'ok', unmatched: 'bad', cancelled: '', completed: 'ok' };
// اكتمال لجنة الحوكمة في شريط اللجان (committees.js يعطي ready وgaps)
export const COMMITTEE_STATE = { ready: 'مكتملة', gaps: 'ناقصة' };
export const COMMITTEE_STATE_TONE = { ready: 'ok', gaps: 'warn' };
// نبرة شارات المبادرات (المرحلة 17): حالة الوثيقة (مفاتيح STATUS_TITLES في capstone.js) وحالة راعيها (SPONSOR_STATE_AR)
export const CAPSTONE_STATUS_TONE = { draft: '', submitted: 'warn', returned: '', accepted: 'warn', approved: 'ok' };
export const SPONSOR_STATE_TONE = { pending: '', expired: 'bad', endorsed: 'ok', declined: 'warn' };
// موقع الفصل من مستوى الوثيقة (CHAPTER_STANDING_AR): الباقي بقاعدة «لا فقد» ينبَّه عليه
export const CHAPTER_STANDING_TONE = { kept: 'warn' };
// جاهزية باب كتاب القائد في صفه (المرحلة 18): شارة واحدة بدل «بلا محتوى بعد» و«بلا اختبار» متفرقتين
export const CHAPTER_READY = { ready: 'جاهز', no_quiz: 'بلا اختبار', no_body: 'بلا محتوى' };
export const CHAPTER_READY_TONE = { ready: 'ok', no_quiz: 'warn', no_body: 'bad' };
export const chapterReady = (words, quiz) => (!words ? 'no_body' : !quiz ? 'no_quiz' : 'ready');
// ما تعنيه كل حالة للمشارك وما يحدث بعدها، كما يجري فعلًا على الخادم (experts.ts): الاعتذار ينقل الطلب للتالي،
// والمقبول يغلقه فريق البرنامج بعد الخدمة، و«لا خبير مطابق» يراه الفريق في قائمة الطلبات (p-capstone-4)
export const EXPERT_REQUEST_HINT = {
  open: 'نبحث عن خبير مطابق متاح.',
  offered: 'عُرض على الخبير ليقبل أو يعتذر، وإن اعتذر أو انقضت مهلته عرضناه على التالي الأنسب. يصلك بريد حين يقبله خبير.',
  accepted: 'يتواصل معك الخبير بمواعيد الجلسات. يغلق فريق البرنامج الطلب بعد أداء الخدمة، فتقيّم الخبير وتستطيع طلب هذا الدور من جديد.',
  unmatched: 'لم يقبله أحد من الخبراء المطابقين، أو لا خبير متاح الآن. يراه فريق البرنامج ليسنده إلى خبير حين يتوفر، ولك أن تطلبه من جديد أو تختار نوع دعم آخر.',
  cancelled: 'أغلقه فريق البرنامج. لك أن تطلبه من جديد إن كنت ما زلت تحتاجه.',
  completed: 'اكتملت الخدمة.',
};
// معايير التقييم (1 إلى 5): ما يسأله المشارك عن خبيره، وما يسأله الخبير عن المشارك
export const RATE_TO_EXPERT = { useful: 'أفادتني الجلسة فعلًا', clear: 'كان واضحًا ومحددًا', committed: 'التزم بالموعد والمتابعة' };
export const RATE_TO_PARTICIPANT = { ready: 'جاء مستعدًا', engaged: 'تفاعل بجدية', progress: 'يتقدّم في هدفه' };

// معيار المعلم الوصفي (تقييم مستمر): خمسة معايير بأربعة مستويات، يقيّم بها الأدمن أو الخبير المعلم حين يعتمد إنجازه
export const MILESTONE_RUBRIC = {
  understanding: { title: 'الفهم', levels: ['لم يتضح فهمه للمطلوب', 'فهم جزئي يحتاج توجيهًا', 'فهم واضح للمطلوب وأسبابه', 'فهم عميق يربطه بسياق جهته'] },
  structure: { title: 'الهيكلة', levels: ['بلا هيكل', 'هيكل ناقص أو غير مترابط', 'هيكل مكتمل ومترابط', 'هيكل محكم يسهل البناء عليه'] },
  execution: { title: 'التنفيذ', levels: ['لم يبدأ', 'بدأ ولم يكتمل', 'اكتمل كما خُطط', 'اكتمل وتجاوز المخطط'] },
  impact: { title: 'الأثر', levels: ['لا أثر ظاهر', 'أثر محتمل غير مقيس', 'أثر ظاهر بدليل', 'أثر مقيس يتبناه أصحاب المصلحة'] },
  presentation: { title: 'العرض', levels: ['غير واضح', 'واضح جزئيًا', 'واضح ومقنع', 'احترافي يصلح للراعي مباشرة'] },
};
// M3 (المرحلة 4): بند لا يناسب طبيعة المعلم (مثل «الأثر» في معلم الملف الشخصي) يُقيَّم «لا ينطبق» فيُستثنى من المتوسط ومن النسبة
export const RUBRIC_NA = 'na';
export const RUBRIC_NA_AR = 'لا ينطبق';
export const rubricScoresAr = (scores) => Object.entries(scores || {}).filter(([k]) => MILESTONE_RUBRIC[k])
  .map(([k, v]) => `${MILESTONE_RUBRIC[k].title} ${v === RUBRIC_NA ? RUBRIC_NA_AR : `${v}/4`}`).join('، ');
// مصادر التقييم المستمر
// «كاتون» في التقييم: أُعيد تصميمه على CBM الثلاثي (المرحلة ط، 2026-11-04) ويبقى خارج المؤشر المستمر حتى يراجع المالك
// المحتوى والجدول. ظهوره للمستخدمين صار مفتاحًا في الإعدادات العامة (features.katon، 2026-11-16) يقرؤه الخادم، وهذا الثابت
// للدرجة وحدها (continuous.js) ولإخفاء الواجهة حتى تقرأ المفتاح (المرحلة P3): إظهار كاتون لا يغيّر مؤشر أحد
export const KATON_ENABLED = false;

// مصادر المؤشر: جدارة تُقاس. تقدير الخبراء بعد الجلسات (جاء مستعدًا، تفاعل، يتقدم) انخراط لا جدارة،
// فيُعرض منفصلًا (ENGAGEMENT_AR) ولا يدخل المؤشر (الملحق 5 §3.2)
export const CONTINUOUS_SOURCE_AR = { quizzes: 'اختبارات الكتاب', models: 'النماذج التطبيقية', milestones: 'المعالم', lab: 'إتقان الأدوات في المختبر', katon: 'دقة التحليل في «كاتون»', peer: 'الإسهام المؤكَّد في طلبات الأقران' };
export const ENGAGEMENT_AR = 'الانخراط بتقدير الخبراء بعد الجلسات والاستشارات';
// السلّم الرباعي الواحد (D08): لكل ما يقيّمه إنسان من عمل المشارك، أي النماذج والتمارين ومعيار المعلم ومعيار الوثيقة.
// الأسماء والنسب وحد الاستيفاء والإصدار هنا وحدها، يقرؤها الخادم والواجهتان. «يُعاد للتطوير» حالة returned لا درجة.
// pct نسبة التقييم المستمر (continuous.js). درجة الوثيقة بمعادلتها الخطية (rubricScore في capstone.js: 25 و50 و75 و100)، وسلّمها
// المعروض مشتق منها (DOC_SCALE)، والأسماء هنا وحدها للجميع، والمراجع والإدارة يريان الأسماء نفسها (قرار المالك 2026-12-03)
// المراسي العامة مسودة يوقعها خبراء المحتوى قبل الإطلاق، ومراسي النماذج الـ22 قبل أول تسليم يُقيَّم.
export const RUBRIC_SCALE = Object.freeze({
  version: 1, pass: 3,
  levels: Object.freeze([
    { n: 1, key: 'below', ar: 'دون المطلوب', pct: 0, anchor_ar: 'لا يستوفي الحد الأدنى: عناصر جوهرية غائبة أو غير صحيحة' },
    { n: 2, key: 'acceptable', ar: 'مقبول', pct: 40, anchor_ar: 'يستوفي جزءًا: العناصر حاضرة وبعضها سطحي أو لا يرتبط بعمله' },
    { n: 3, key: 'proficient', ar: 'متقن', pct: 75, anchor_ar: 'يستوفي المطلوب: مكتمل ومرتبط بعمله الحقيقي وقابل للتطبيق' },
    { n: 4, key: 'distinguished', ar: 'متميز', pct: 100, anchor_ar: 'يتجاوز المطلوب: عميق ومسوَّغ بأدلة ويصلح مرجعًا لغيره' },
  ]),
});
// توحيد المقاييس قبل الجمع (الملحق 5 §3.1): خريطة صريحة «مستوى ← نسبة» من السلّم نفسه، لا تحويلًا خطيًا ضمنيًا
export const RUBRIC_PCT = Object.freeze(Object.fromEntries(RUBRIC_SCALE.levels.map((l) => [l.n, l.pct])));
export const RUBRIC_LEVEL_AR = Object.freeze(Object.fromEntries(RUBRIC_SCALE.levels.map((l) => [l.n, l.ar])));
// R66vs70 (المرحلة 4): السلّم مرتكز لا خطي، فيُعرض بجانب الدرجة لئلا يُقرأ 14/20 على أنه 70٪
export const rubricScaleAr = () => `السلّم: ${RUBRIC_SCALE.levels.map((l) => `${l.n} = ${l.pct}٪`).join('، ')}`;
// اسم الدرجة لتقدير نموذج مخزّن، من 1 إلى 4 وحدها: طُبّق تحويل السلّم الخماسي السابق (20261107150000) وقيد القاعدة 1..4،
// فما خارج السلّم بلا اسم
export const rubricLevelAr = (n) => RUBRIC_LEVEL_AR[Math.round(Number(n))] || null;
// تقييمات الخبراء للمشارك بعد الجلسات (expert_ratings.overall من 1 إلى 5) وحدها بخريطة خماسية، انخراطًا لا جدارة
export const EXPERT_RATING_PCT = Object.freeze({ 1: 0, 2: 25, 3: 50, 4: 75, 5: 100 });

// كيف يكتمل بند الرحلة (completionSource)
export const COMPLETION_AR = { auto: AUTO_DONE_AR, evidence: 'مرتبط بمكانه ودليله', manual: 'يدوي' };

// ── تقييم 360 (تصور 2026-11-11، اعتمده المالك) ──
// مجموعات المقيّمين: المدير يظهر باسم دوره (معلن له)، وغيره لا يظهر إلا مجمّعًا مع اثنين على الأقل من مجموعته
export const FEEDBACK_GROUP_AR = { self: 'أنت', manager: 'المدير المباشر', peer: 'الزملاء', report: 'أعضاء الفريق', stakeholder: 'أصحاب المصلحة', others: 'آخرون' };
// سؤال الصلة في أول نموذج المقيّم: وزن للجودة لا للحساب، ويعلّم المقيّم البعيد
export const CONTACT_FREQ_AR = { weekly: 'أسبوعيًا', monthly: 'شهريًا', less: 'أقل من ذلك' };
// وحدها بلا الخيارين قبلها (بطاقة المستشار)
export const contactAr = (k) => (k === 'less' ? 'أقل من مرة في الشهر' : CONTACT_FREQ_AR[k] || null);
// الأسئلة المفتوحة الثلاثة (اختيارية)، وحدها FEEDBACK_OPEN_MAX حرفًا لكل منها
export const FEEDBACK_OPEN_AR = {
  continue: 'ما الذي يفعله وتريده أن يستمر عليه؟',
  start: 'ما الذي لو بدأه أو زاد منه لصار أكثر أثرًا؟',
  stop: 'ما الذي لو قلّل منه لصار أكثر أثرًا؟',
};
export const FEEDBACK_OPEN_MAX = 600;
// سؤال خانة المدير المكتوب في قياس الأثر (pre وpost): واحد اختياري يقرؤه المستشار وحده مادةً لحديث الجلسة (managerItemsFor)
export const COACH_OPEN_AR = { k: 'coach', label: FEEDBACK_OPEN_AR.start, hint: 'اكتب ما رأيته في عمله، بلا أسماء ولا تفاصيل شخصية.' };

// ════════════════════════════════════════════════════════════════
// وثيقة المبادرة المطبوعة والمصدّرة (قرار المالك 2026-11-25). كتلة مستقلة
// ════════════════════════════════════════════════════════════════
// اسم النسخة المؤسسية وحجمها من مسار المشارك: document-forms.js (FORMS) عبر doc-form.js، ولا يُخزَّن إلا مجمّدًا في لقطة الاعتماد.
// «ملف العمل الكامل» نسخة العمل الداخلية للمشارك والخبير
export const WORKING_FILE_AR = 'ملف العمل الكامل';
// أسرة الحالات (المرحلة 23): ختم القارئ للنسخة غير المعتمدة، وحالتها في صف الغلاف، ووسم العمل الداخلي
export const DOC_LIVE_AR = 'مسودة للمراجعة';
export const DOC_PENDING_AR = 'قيد الاعتماد';
export const DOC_WORKING_AR = 'مسودة عمل';
export const DOC_APPROVED_AR = 'معتمدة';
// نسخة محفوظة عند محطة (الوثيقة الحية، المرحلة الرابعة): تُطبع من لقطتها وببصمتها، فلا تُقرأ على أنها المعتمدة ولا الحالية
export const DOC_SAVED_AR = Object.freeze({
  stamp: 'نسخة محفوظة',
  row: 'النسخة',
  fingerprint: 'البصمة',
  closing: (label, date) => `نسخة محفوظة عند محطة «${label}»${date ? ` بتاريخ ${date}` : ''}، تُعرض من لقطتها كما كانت يومها، فلا يغيّرها تعديل لاحق.`,
});
// المرحلة 28: ترويسة صفحات النسخة الحية، ونص علامتها المائية في كل صفحة (المعتمدة نظيفة بلا علامة)
export const DOC_LIVE_HEAD_AR = 'مسودة للمراجعة · غير معتمدة';
export const DOC_WATERMARK_AR = DOC_LIVE_AR;
// نصوص الوثيقة المطبوعة: المصدر الواحد لـ src/lib/brand (اختبار doc-text يمنع كتابتها حرفيًا هناك)
// «Milestone Impact» تُلفّ في bdi عند العرض (doc.js)
export const DOC_RIGHTS_AR = 'المنهجية والقالب ملكية فكرية لـ Milestone Impact، ومحتوى المبادرة ملك قائدها. لا تُنسخ هذه الوثيقة ولا تُنشر ولا تُشارك مع طرف ثالث إلا بإذن كتابي منه.';
// للتقارير غير المبادرة (reports.js): الوثيقة كلها ملك المنصة
export const REPORT_RIGHTS_AR = 'هذه الوثيقة ومحتواها ملكية فكرية لـ Milestone Impact. لا يجوز نسخها أو نشرها أو مشاركتها مع طرف ثالث دون إذن كتابي.';
export const CONFIDENTIAL_AR = 'ملك قائد المبادرة: يطّلع عليها مستشاره، ولا تُتداول إلا بإذنه.';
export const DOC_SIGN_AR = Object.freeze({ reviewerPending: 'بانتظار مراجعته', sponsorPending: 'بانتظار تأييده' });
// «صفحة القائد» العامة (تصور صفحة القائد، اعتمده المالك 2026-11-29): مغلقة افتراضيًا، يفتحها القائد بعد اعتماد وثيقة مبادرته
// ويختار ما يظهر. الحقول بالترتيب الذي تُعرض به للزائر، ولكل حقل مفتاح مستقل (public-profile.js publicView قائمتها البيضاء)
export const PUBLIC_PROFILE_AR = Object.freeze({
  name: 'صفحة القائد',
  fields: Object.freeze({
    bio: 'النبذة من ملفك',
    linkedin: 'رابط LinkedIn',
    initiative: 'اسم مبادرتك المعتمدة',
    initiative_summary: 'ملخص مبادرتك',
    impact: 'الأثر الذي أكّده الراعي (التاريخ وحده بلا أرقام)',
    competencies: 'أطر البرنامج (أسماء بلا درجات)',
    certificate: 'رابط التحقق من شهادتك',
    org: 'اسم جهتك',
  }),
  locked: 'تُتاح صفحتك العامة بعد اعتماد وثيقة مبادرتك',
  consent: 'بنشر صفحتك يراها كل من يملك رابطها، بالحقول التي اخترتها وحدها. تستطيع إيقافها في أي لحظة فتختفي فورًا.',
  off: 'صفحتك مغلقة ولا يراها أحد',
  on: 'صفحتك منشورة لمن يملك رابطها',
  hidden: 'أوقفت إدارة البرنامج صفحتك بعد مراجعتها. للاستفسار راسل',
  noindex: 'لا تظهر الصفحة في محركات البحث',
  unavailable: 'هذه الصفحة غير متاحة',
  sponsor: 'جهة راعية',
  confirmed: 'أكّده الراعي',
  leads: 'يقود الآن',
  verified: 'شهادة موثقة',
});
export const DOC_VERIFY_AR = Object.freeze({
  lead: 'امسح الرمز لترى بيانات الوثيقة المسجلة بهذه البصمة، وطابقها مع الغلاف.',
  note: 'تتغير البصمة بأي تعديل في المحتوى، والتحقق يثبت تسجيل البصمة لا محتوى ما في يدك.',
  // المرحلة 32: سطر الرمز في صفحة الاعتماد، وسطر المعتمدة التي لا تحمل بصمة مجمدة في snapshot.issued (فلا رمز لها)
  scan: 'امسح الرمز للتحقق من تسجيل هذه البصمة لدى Milestone Impact',
  unavailable: 'التحقق غير متاح لهذه النسخة',
  draft: 'تُبنى هذه المسودة من فصول المبادرة لحظة طلبها، فتعكس آخر ما كُتب، ولا تصلح للتحقق قبل الاعتماد.',
  // المرحلة 33: رد التحقق حين يُمنع الرمز، محايد بلا اسم المبادرة ولا الجهة (capstone.ts verifyDoc، Verify.jsx)
  // تقرير الأمن الأول: البصمة مسجلة لكن المحتوى لا يُعرض فلا يُطابَق، فلا يُدّعى صحة ما في يد القارئ
  withheld: 'هذه البصمة مسجلة لوثيقة معتمدة لدى Milestone Impact، ومحتواها محجوب بقرار صاحبها، فلا يمكن هنا مطابقة ما بين يديك',
  // تقرير الأمن الثاني: الخادم يبحث بالبصمة المطبوعة وحدها، فيثبت تسجيلها وبيانات غلافها لا أن ما بين يدي القارئ هو المعتمد
  registered: 'هذه البصمة مسجلة لوثيقة معتمدة لدى Milestone Impact بعنوانها وجهتها وتاريخ اعتمادها أدناه. التحقق يثبت تسجيل البصمة لا محتوى ما بين يديك، فطابقها مع غلاف ما بين يديك وتأكد أن محتواه يحمل البصمة نفسها',
});
// قرار رمز التحقق (المرحلة 33): مفتاح القائد في شاشة وثيقته (Capstone.jsx)، وخيارات الأدمن الثلاث (Capstones.jsx)
export const DOC_QR_AR = Object.freeze({
  owner_label: 'إظهار رمز التحقق في وثيقتي المعتمدة',
  owner_on: 'من يمسح الرمز يرى أن بصمة الوثيقة مسجلة، ومعها اسم المبادرة والجهة والبرنامج وتاريخ الاعتماد، بلا اسمك ولا بريدك ولا محتواها.',
  owner_off: 'لا يُطبع الرمز ولا الرابط، وتبقى البصمة والرقم المرجعي. ومن يتحقق بالبصمة يعرف أنها مسجلة لوثيقة معتمدة دون تفاصيلها.',
  forced: 'قرار فريق البرنامج',
  unavailable: 'يتاح هذا الخيار حين تُجمَّد بصمة وثيقتك المعتمدة.',
  saved: 'حُفظ اختيارك',
  admin_title: 'رمز التحقق في الوثيقة',
  admin_choices: Object.freeze({ follow: 'يتبع صاحبها', show: 'إظهار', withhold: 'منع' }),
  admin_reason: 'السبب (اختياري)',
  admin_now: (on) => (on ? 'الرمز يُطبع الآن' : 'الرمز محجوب الآن'),
  admin_by: (by, at) => `قرره ${by || 'فريق البرنامج'}${at ? ` في ${at}` : ''}`,
  owner_pref: (v) => (v === null ? 'لم يختر صاحبها، فالافتراض الإظهار' : v ? 'صاحبها اختار الإظهار' : 'صاحبها اختار المنع'),
  admin_unavailable: 'يتاح بعد اعتماد الوثيقة وتجميد بصمتها.',
});
export const docClosingLiveAr = (date) => `بُنيت هذه النسخة في ${date} من فصول المبادرة كما كانت لحظتها، وتتغير بتغيّرها.`;
export const docClosingApprovedAr = (date, fp) => `صدرت هذه النسخة المعتمدة في ${date}، ولا يغيّرها تعديل لاحق.${fp ? ` بصمتها ${fp}.` : ''}`;
// رسالة الحجب: عدد الأسئلة بلفظه العربي الصحيح، ثم عناوينها
const questionsAr = (n) => (n === 1 ? 'سؤال واحد' : n === 2 ? 'سؤالان' : n <= 10 ? `${n} أسئلة` : `${n} سؤالًا`);
export const docBlockedAr = (n, name, list) => `${n >= 3 && n <= 10 ? 'بقيت' : 'بقي'} ${questionsAr(n)} لتكتمل ${name}: ${list}. تجدها مفصلة في ملحق ملف العمل الكامل.`;
export const DOC_SUMMARY_AR = 'الخلاصة التنفيذية';
export const DOC_CHARTER_NOTE_AR = 'خلاصة القرار في صفحة: ما نبدأ به، وبكم، ومن يرعاه. به يُؤذن بالبدء.';
// صفحة القرار في النسخة المؤسسية (المرحلة 26): العنوان والوصف والخانات وسطر الخيارات والموعد
export const DOC_DECISION_AR = Object.freeze({
  eyebrow: 'ملخص القرار',          // عربية: لغة واحدة لكل عنصر فوق العنوان العربي (المرحلة 4)
  title: 'القرار المعروض عليكم',
  lead: 'ما نطلبه، ولماذا، وبأي كلفة. التفصيل في الأبواب التالية.',
  decision: 'القرار',
  issue: 'المسألة',
  recommend: 'ما نوصي به',
  resources: 'الموارد المطلوبة',
  benefits: 'ما تحققه المبادرة',
  risks: 'ما يهدد نجاحها',
  duration: 'المدة',
  funding: 'مصدر التمويل',
  noDecision: 'كلفة عدم القرار',
  choices: ['اعتماد', 'اعتماد بشروط', 'إرجاع'],
  signature: 'التوقيع والاسم',
  date: 'التاريخ',
  response: 'الاستجابة',
});
// وسم المبلغ بعد الاحتياطي في كل موضع من النسخة المؤسسية؛ الرقم الأساس في باب الخطة وحده
export const BUDGET_TOTAL_AR = 'إجمالي الميزانية (شاملًا الاحتياطي)';
export const BUDGET_PLAIN_AR = 'إجمالي الميزانية';
export const budgetTotalPctAr = (pct) => `إجمالي الميزانية (شاملًا احتياطي ${pct}%)`;
export const decisionSentenceAr = (initiative, sponsor) => `نوصي باعتماد ${initiative ? `مبادرة «${initiative}»` : 'المبادرة'}${sponsor ? ` برعاية ${sponsor}` : ''}.`;
export const decisionDeadlineAr = (date) => `يلزم القرار قبل ${date} ليبدأ التنفيذ في موعده.`;
export const fromToAr = (a, b) => [a && `من ${a}`, b && `إلى ${b}`].filter(Boolean).join(' ');
export const docDownloadAr = (name) => `تحميل ${name} PDF`;
export const WORKING_DOWNLOAD_AR = 'تحميل ملف العمل PDF';
// ── أبواب الميثاق وحالة العمل (المرحلة 29): فهرس سطر القرار، والافتراضات من سجل RAID، وفصل نجاح المشروع عن نجاح المنافع ──
export const DOC_DOORS_AR = Object.freeze({
  toc: 'في هذه الوثيقة',
  assumptions: 'الافتراضات',
  assumptionsNote: 'ما نبني عليه ولم يُثبت بعد، ومن يتحقق منه.',
  assumptionType: 'افتراض',
  project: 'نجاح المشروع',
  projectNote: 'النطاق والوقت والتكلفة: هل سُلّم ما وُعد به، في موعده، وبتكلفته.',
  benefits: 'نجاح المنافع',
  benefitsNote: 'ما يتغير للمستفيدين بعد التسليم، بخط أساسه ومستهدفه.',
  scope: 'النطاق',
  time: 'الوقت',
  cost: 'التكلفة',
  deliverables: (n) => `${n === 2 ? 'مخرجان' : `${n} ${n === 1 ? 'مخرج' : n <= 10 ? 'مخرجات' : 'مخرجًا'}`} بمعيار قبول`,
  owner: 'يتحقق منه',
});
// ── فئات البريد ومركز الرسائل (المصدر الواحد، اعتمده المالك 2026-11-25، وتوسيعه للخبراء والمنسقين 2026-11-25) ──
// كل sendMail في leaders-api يسمي فئته (اختبار mail-categories يمنع موضع إرسال بلا فئة). audience: لمن تُرسل الفئة
// (participant مشارك، expert خبير أو مستشار، coordinator منسق جهة، ops المالك والإدارة، external طرف بلا حساب).
// locked: بريد تشغيلي أو ضروري لا يُكتم ولا يحمل ترويسة إلغاء الاشتراك (رموز الدخول والموافقة والدفع والأمان للمشارك،
// والتكليف والدعوة والطلب المنتظر للخبير والمنسق، وتنبيهات التشغيل للإدارة، والطلب لمرة واحدة للطرف الخارجي).
// ما سواها يقرر صاحبها وصوله بالبريد، ويُحفظ في مركز رسائله وصل البريد أو كُتم. ملخصا الإدارة (اليومي ونبض الدفعة)
// يُضبطان من إعدادات الإدارة لا بإلغاء الاشتراك، فهما ops مقفلة.
export const MAIL_CATEGORIES = Object.freeze({
  essential: { audience: 'participant', label: 'رسائل الحساب الضرورية', hint: 'رموز الدخول والأمان والدفع والإيصالات والخصوصية. تصلك دائمًا.', locked: true },
  journey: { audience: 'participant', label: 'تحديثات رحلتك', hint: 'اعتماد مسارك وبنوده وملاحظات المستشار والنماذج والمبادرة والشهادة.' },
  sessions: { audience: 'participant', label: 'الجلسات والورش', hint: 'مواعيد الورش وجلسات التوجيه وتغييرها وتذكيرها.' },
  experts: { audience: 'participant', label: 'الخبراء والتقدير', hint: 'خبيرك المسند وطلبات التوجيه ومقيّموك وتقدير 360.' },
  reminders: { audience: 'participant', label: 'التذكيرات والمتابعة', hint: 'تذكيرات خطوتك التالية ومتابعة الأثر والمسار الذي ينتظرك.' },
  expert_work: { audience: 'expert', label: 'عملك في البرنامج', hint: 'الدعوة ورابط الدخول، والطلبات والعروض والاعتمادات التي تنتظرك، وورشك ومجموعاتك وتكليفاتك. تصلك دائمًا.', locked: true },
  // لجنة التحكيم (التصور 2026-12-06): الدعوة والترشيح والإسناد والاستحقاق والإغلاق وملخص الرئيس. عمل مطلوب فلا يُكتم
  panel: { audience: 'expert', label: 'لجنة التحكيم', hint: 'الدعوة والترشيح، والمبادرات المسندة إليك ومواعيدها، وملخص اللجنة. تصلك دائمًا.', locked: true },
  expert_digest: { audience: 'expert', label: 'الملخصات والإعلامات', hint: 'ملخص النماذج اليومي، وإعلام جاهزية تقرير 360.' },
  coord_work: { audience: 'coordinator', label: 'عمل الجهة', hint: 'دعوة البوابة، والاستحقاقات والمقاعد، وما ينتظر تأكيدك. تصلك دائمًا.', locked: true },
  coord_digest: { audience: 'coordinator', label: 'الملخص الأسبوعي', hint: 'ملخص جهتك الأسبوعي.' },
  ops: { audience: 'ops', label: 'تشغيل المنصة', hint: 'تنبيهات التشغيل والأمان والملخصات، تُضبط من إعدادات الإدارة.', locked: true },
  request: { audience: 'external', label: 'طلب لمرة واحدة', hint: 'طلب تقدير أو تأييد أو تأكيد أثر إلى من لا حساب له.', locked: true },
});
export const MAIL_AUDIENCES = Object.freeze(['participant', 'expert', 'coordinator', 'ops', 'external']);
export const mailAudience = (k) => MAIL_CATEGORIES[String(k || '')]?.audience || null;
// الفئات التي يختار صاحبها وصولها بالبريد لجمهور بعينه، بترتيب العرض في مركز الرسائل
export const mutableFor = (audience) => Object.freeze(Object.keys(MAIL_CATEGORIES).filter((k) => MAIL_CATEGORIES[k].audience === audience && !MAIL_CATEGORIES[k].locked));
export const isMutableFor = (audience, k) => mutableFor(audience).includes(String(k || ''));
// فئات جمهور بعينه (للعرض في التفضيلات)، مقفلها وقابلها للكتم
export const categoriesFor = (audience) => Object.entries(MAIL_CATEGORIES).filter(([, c]) => c.audience === audience)
  .map(([key, c]) => ({ key, label: c.label, hint: c.hint, locked: !!c.locked }));
// فئات المشارك القابلة للكتم (كما كانت): الرمز ثلاثي الأجزاء ومركز رسائل المشارك عليها وحدها
export const MUTABLE_MAIL_CATEGORIES = mutableFor('participant');
export const isMutableMailCategory = (k) => MUTABLE_MAIL_CATEGORIES.includes(String(k || ''));
export const MESSAGES_TEXT = Object.freeze({
  tab: 'الرسائل',
  title: 'مركز الرسائل',
  lead: 'كل ما أرسلناه إليك في مكان واحد، وما يصلك منه بالبريد بقرارك.',
  empty: 'لا رسائل بعد. ما نرسله إليك عن رحلتك يظهر هنا.',
  unread: 'غير مقروءة',
  markAll: 'علّم الكل مقروءًا',
  prefs: 'ما يصلك بالبريد',
  prefsLead: 'أوقف ما لا تريده بالبريد، ويبقى ظاهرًا هنا.',
  locked: 'تصل دائمًا',
  saved: 'حُفظ اختيارك',
  muted: 'لا تصلك بالبريد',
  loadError: 'تعذّر تحميل الرسائل، حاول بعد قليل.',
  mailFooter: 'اختر ما يصلك بالبريد من مركز الرسائل',
  unsubDone: 'أوقفنا هذه الرسائل بالبريد، وتبقى في مركز الرسائل.',
  // عناصر «ينتظرك» (صندوق الخبير): ما ينتظر فعلًا منه حتى يُنجز في موضعه
  waiting: 'ينتظرك',
  waitingLead: 'ما ينتظر ردك أو اعتمادك، ويخرج من هنا حين تنجزه.',
  until: 'حتى',
  overdue: 'فات موعده',
  resolved: 'أُنجز',
  // مركز الإشعارات المطوَّر (لجنة التحكيم، المرحلة الثالثة): ثلاثة أوجه وفعل مباشر وتعليم الإنجاز
  views: Object.freeze({ action: 'ينتظرك', all: 'الكل', done: 'المنجز' }),
  markDone: 'تم',
  markRead: 'علّم مقروءًا',
  doneEmpty: 'لا شيء منجز بعد.',
  actionEmpty: 'لا شيء ينتظرك الآن.',
  // مضمون الرسالة في المركز (message-brief.js): موجز وبقيته عند الطلب، وزر الرابط، وعدد المتكرر في اليوم
  readMore: 'اقرأ المزيد',
  readLess: 'أقل',
  openLink: 'افتح',
  repeats: 'مرات اليوم',
  // بطاقة «ما الجديد في رحلتك» الأسبوعية (journey-digest.js)
  digest: Object.freeze({ title: 'ما الجديد في رحلتك', lead: 'خلاصة الأسبوع داخل المنصة', more: 'التفاصيل في الرسائل أدناه', fresh: 'جديد', times: 'رسائل', others: 'وغيرها' }),
});
// المختبر: تعذّر الفحص الفوري للبطاقة لا يمر صامتًا
export const PASSKEY_ADDED_AR = 'أُضيف مفتاح لهذا الجهاز ✓';
export const LAB_CONSULT_AR = 'استشارة';
export const LAB_CHECK_LATER_AR = 'تعذّر فحص البطاقة الآن، ستُفحص عند الإرسال.';
// لوحة المبادرة المرئية (Visuals.jsx): إرشاد اللمس على الهاتف بدل المؤشر
export const VISUALS_AR = Object.freeze({ pointerHint: 'مرّر المؤشر على أي عنصر لتفاصيله، وانقره لتفتح فصله.', touchHint: 'المس أي عنصر لتفتح فصله.' });
// المشارك: عنصر «ينتظرك» يفتح الشاشة التي يُنجز فيها (تدقيق الهاتف، الجولة 2)
export const PARTICIPANT_MESSAGES_TEXT = Object.freeze({ waitingGo: 'افتحه' });
// نصوص المركز للخبير والمنسق فوق MESSAGES_TEXT (المكوّن نفسه MessageCenter)
export const STAFF_MESSAGES_TEXT = Object.freeze({
  expert: Object.freeze({
    lead: 'ما أرسلناه إليك عن عملك في البرنامج في مكان واحد، والملخصات تصلك بالبريد بقرارك.',
    empty: 'لا رسائل بعد. ما نرسله إليك عن عملك في البرنامج يظهر هنا.',
    open: 'الرسائل',
    waitingGo: 'افتحه في لوحتك',
  }),
  coordinator: Object.freeze({
    title: 'بريد الجهة',
    lead: 'اختر ما يصلك من بريد البرنامج. عمل الجهة يصلك دائمًا.',
    // بلا صندوق للمنسق الآن (قرار المالك 6): ما يُوقف بالبريد لا يظهر في مكان آخر
    prefsLead: 'أوقف ما لا تريده بالبريد.',
    mailFooter: 'اختر ما يصلك بالبريد من بوابة جهتك',
    unsubDone: 'أوقفنا هذه الرسائل بالبريد.',
    open: 'بريد الجهة',
  }),
});

// عناوين فصول بلغة التأسيسي (تخفيف وثيقة المبادرة للتأسيسي، المرحلة 3): الفصل نفسه بلا مصطلح لا يحتاجه المبتدئ.
// تقرؤها capstone.js (beginnerTitle) للوثيقة وخطها وصفحة الفصل
export const BEGINNER_CHAPTER_TITLES = Object.freeze({
  schedule: 'الجدول الزمني',
  raid: 'سجل المخاطر',
});

// الفصل الختامي المقفل للتأسيسي (closingLock في capstone.js): سبب رفض الحفظ في الخادم
export const CLOSING_LOCKED_AR = 'هذا الفصل يُكتب بعد التنفيذ، فيُفتح في آخر أسبوعين من برنامجك، ولا يُحفظ فيه شيء قبلها.';
// وبلا نهاية برنامج معروفة: يُفتح بعد اعتماد الوثيقة
export const CLOSING_LOCKED_APPROVAL_AR = 'هذا الفصل يُكتب بعد التنفيذ، فيُفتح بعد اعتماد وثيقتك، ولا يُحفظ فيه شيء قبلها.';
// جولات التحسين بعد ملاحظات المستشار (MAX_REVISIONS في capstone.js): سطر يراه المشارك قبل التقديم
export const revisionRoundAr = (/** @type {number} */ n) => (n === 1 ? 'لك جولة تحسين واحدة بعد ملاحظات المستشار.'
  : n === 2 ? 'لك جولتا تحسين بعد ملاحظات المستشار.' : `لك ${n} جولات تحسين بعد ملاحظات المستشار.`);
// وحين استُهلكت الجولات كلها: يقوله تأكيد التقديم بدل الجولة (Capstone.jsx submit)
export const REVISIONS_SPENT_AR = 'استهلكت جولات التحسين، فيقرر المستشار بعد هذا التقديم بحسب درجتها.';
// الشاشة المقفلة بعد التقديم (تصور تعديل الوثيقة، المرحلة 1): سطر محايد بلا أرقام نسخ ولا ذكر لغياب مستشار
export const CAPSTONE_UNDER_REVIEW_AR = 'وثيقتك عند مستشارك الآن، وستصلك ملاحظاته.';
export const CAPSTONE_APPROVED_LOCK_AR = 'اعتُمدت وثيقتك، فيبقى هذا الفصل كما اعتُمد.';
// سطر الفصل المقفل في صفحة الفصل (Models.jsx) بحسب حالة الوثيقة
export const chapterLockedAr = (/** @type {string} */ status) => (status === 'approved' ? CAPSTONE_APPROVED_LOCK_AR : CAPSTONE_UNDER_REVIEW_AR);
// سحب التقديم قبل بدء المراجعة (canWithdraw في capstone.js): لا يُحسب من جولات التحسين
export const CAPSTONE_WITHDRAW_AR = Object.freeze({
  button: 'سحب للتعديل',
  hint: 'لم تبدأ مراجعتها بعد، فلك أن تسحبها وتعدّل ثم تقدّمها من جديد، ولا يُحسب ذلك من جولات التحسين.',
  confirm: 'تعود الوثيقة إليك مسودة لتعدّلها ثم تقدّمها من جديد، ولا يُحسب ذلك من جولات التحسين. متابعة؟',
  done: 'سُحبت الوثيقة، فعدّل ما تريد ثم قدّمها من جديد.',
  closed: 'بدأت مراجعة وثيقتك، فلا تُسحب الآن، وستصلك الملاحظات.',
});

// ملحق المراجع (المرحلة 24): شرح موقع الفصل من مستواه في أسطورة الملحق، وعناوينه. عناوين المواقع نفسها في CHAPTER_STANDING_AR (capstone.js)
export const CHAPTER_STANDING_NOTE_AR = Object.freeze({
  required: 'يُحسب في الجاهزية.',
  optional: 'لا يُعد فراغه نقصًا.',
  kept: 'كتبه القائد قبل رفع مستوى الفصل، فيُحفظ ولا يُطلب.',
});
export const REVIEW_ANNEX_AR = Object.freeze({
  title: 'ملحق المراجع',
  internal: 'للمراجعة الداخلية، لا يُرسل للمشارك أو الراعي',
  failed: 'تعذّر بناء ملحق المراجع',
});

// ════════════════════════════════════════════════════════════════
// نسخة الإرسال (إصلاح الوثيقة 2026-11-27): وثيقة خارجية تُسلَّم لجهة، فلا تحمل أدوات العمل الداخلية
// ════════════════════════════════════════════════════════════════
// الختم الوحيد لنسخة إرسال غير معتمدة: على الغلاف وحده، بلا شارة ولا صندوق ولا علامة قطرية
export const DOC_SEND_STAMP_AR = 'نسخة أولية للاطلاع، غير معتمدة';
// ختم الحالة بثلاث طبقات (تصور الوثائق 2026-11-29 باعتماد المالك): المصدر الواحد لختم الغلاف وسطر الحالة في تذييل كل صفحة
// والعلامة المائية، في مساري التوليد معًا (pdf.js في المتصفح، وdoc.js لمولّد الخادم). رمز التحقق للمعتمدة وحدها لا يتغير.
// الختم بلون الهوية الداكن لا الذهبي، لأن الذهبي يوحي بالاعتماد
export const DOC_STAMP_INK = '#0B272F';
export const DOC_SEND_SUB_AR = 'غير معتمدة';
// العلامة المائية لنسخة الإرسال غير المعتمدة: كلمة واحدة خفيفة خلف المحتوى، ولا تظهر على الغلاف
export const DOC_SEND_WATERMARK_AR = 'للاطلاع';
// النسخة النظيفة (قرار المالك 2026-12-09): بلا وسم ولا ختم ذهبي ولا رمز تحقق، وفي تذييلها سطر واحد «نسخة عمل داخلية · رقمها»
export const DOC_CLEAN_LINE_AR = 'نسخة عمل داخلية';
export const DOC_STATUS_AR = Object.freeze({ approved: DOC_APPROVED_AR, send: DOC_SEND_STAMP_AR, live: DOC_LIVE_HEAD_AR, clean: DOC_CLEAN_LINE_AR });
/** سطر الحالة في تذييل كل صفحة: الحالة ثم رقم الوثيقة */
export const docStatusLineAr = (status, ref) => [DOC_STATUS_AR[status], ref].filter(Boolean).join(' · ');
// شارة الحالة في فهرس الكتاب المدمج وملف البيان والأسماء المنتظمة في التصدير الجماعي
export const DOC_EXPORT_STATUS_AR = Object.freeze({ approved: DOC_APPROVED_AR, preview: DOC_SEND_WATERMARK_AR });
// التصدير الموحد (قرار المالك 2026-11-30): تذييل «نسخة المالك» النظيفة بلا ختم ولا علامة ولا رمز تحقق، للمدير والمالك وحدهما
export const DOC_OWNER_FOOTER_AR = 'للاستخدام الداخلي';
export const DOC_BOOK_MIXED_AR = 'يتضمن وثائق غير معتمدة، مختومة بنسخة أولية للاطلاع';
// كتاب مبادرات الدفعة: تسميات الغلاف واسم الملف وحالة ما تعذر توليده (المصدر الواحد لـ cohort-export.js)
export const DOC_BOOK_AR = Object.freeze({
  cohort: 'الدفعة', program: 'برنامج القادة', community: 'مبادرة مجتمعية', failed: 'تعذر توليدها',
  file: 'مبادرات', volume: 'المجلد', part: 'الجزء',
});
// صفحة «قيد الإعداد» للجهة (institutional.js pendingReport): لاحقة اسم الملف وصف التاريخ
export const DOC_PREP_AR = Object.freeze({ tag: 'قيد الإعداد', date: 'تاريخ الإصدار' });
// تعذر بناء ملف PDF للمبادرة المشتركة برابط (SharedInitiative.jsx)
export const DOC_PDF_FAILED_AR = 'تعذر تجهيز ملف PDF الآن. حاول مرة أخرى بعد قليل.';
// تعذر فتح وثيقة في نافذة جديدة (بوابة الجهة)
export const DOC_OPEN_FAILED_AR = 'تعذر فتح الوثيقة الآن. حاول مرة أخرى بعد قليل.';
// تصدير الشهادات والتقارير والكتيب: المصدر الواحد للتسميات (certificate.js وJourney وExpertPortal وreports.js وprint.js وbook.js)
export const CERT_KIND_AR = Object.freeze({ completion_success: 'شهادة إتمام بنجاح', participation: 'شهادة مشاركة' });
export const certKindAr = (kind) => (kind === 'completion_success' ? CERT_KIND_AR.completion_success : CERT_KIND_AR.participation);
export const DOC_EXPORT_FAILED_AR = 'تعذر تجهيز الوثيقة الآن. حاول مرة أخرى بعد قليل.';
export const EXPERT_HOURS_AR = Object.freeze({
  kind: 'شهادة ساعات خبرة', ref: 'رقم الشهادة', file: 'شهادة-ساعات-خبرة',
  confidential: 'صادرة للخبير المذكور فيها', individual: 'جلسة فردية', group: 'جلسة جماعية',
});
export const REPORT_AR = Object.freeze({
  trackUnnamed: 'مسار غير مسمى', ref: 'رقم التقرير',
  plan: 'خطة التأثير', planFile: 'خطة-التأثير', analysis: 'التقرير التحليلي', analysisFile: 'التقرير-التحليلي',
  decision: 'تقرير القرار', outcomesFailed: 'تعذّر تحميل منافع المبادرات لحظة الإصدار، فلا تُقرأ هذه الطبقة من هذه النسخة.',
  print: 'طباعة أو حفظ PDF',
  noRows: 'لا توجد عمليات مجدولة بعد، فلا يوجد ما يُطبع.',
  popupBlocked: 'منع المتصفح فتح النافذة. اسمح بالنوافذ المنبثقة لهذا الموقع من شريط العنوان، ثم اضغط مرة أخرى.',
});
export const daysAr = (n) => countAr(Number(n) || 0, 'يوم واحد', 'يومان', 'أيام', 'يومًا');
export const BOOK_COUNT_AR = Object.freeze({
  chapters: (n) => countAr(n, 'باب واحد', 'بابان', 'أبواب', 'بابًا'),
  parts: (n) => countAr(n, 'جزء واحد', 'جزءان', 'أجزاء', 'جزءًا'),
  tools: (n) => countAr(n, 'أداة واحدة', 'أداتان', 'أدوات', 'أداة'),
});
// ملف كتاب القائد الجاهز (book-file.js وBookCopy.jsx، اعتمد المالك تصوره 2026-12-24)
// حقوق كتاب القائد: نص واحد لنسخته ملفًا ولصفحة الطباعة
export const BOOK_RIGHTS_AR = 'هذا المحتوى ملكية فكرية لـ Milestone Impact، ومرخص لصاحب النسخة للاستخدام الشخصي فقط، ولا يُنشر ولا يُشارك مع أي طرف آخر.';
export const BOOK_FILE_AR = Object.freeze({
  open: 'نزّل نسختك', title: 'نسختك من الكتاب',
  lead: 'بصورها ورسومها. ملف PDF تحتفظ به وتقرؤه بلا اتصال.', size4: 'مقاس الملف', onePart: 'اختر جزءًا واحدًا',
  phone: 'للقراءة على الهاتف', phoneNote: 'نص كبير وصفحة بعرض الشاشة',
  print: 'للطباعة والحاسوب', printNote: 'مقاس كتاب، وفهرس تضغطه فينقلك',
  what: 'ما الذي تنزّله؟', whole: 'الكتاب كاملًا',
  make: 'جهّز الملف', save: 'احفظ الملف أو شاركه', download: 'نزّل الملف', downloadAgain: 'نزّله مرة أخرى', again: 'حاول مرة أخرى', back: 'الكتاب',
  asking: 'نطلب نسختك…', preparing: 'نجمع أبوابك…', making: 'نجهّز الملف، وقد يستغرق نصف دقيقة…', receiving: 'يصل الملف…',
  ready: 'نسختك جاهزة', saved: 'نزل الملف على جهازك.',
  pages: (n) => countAr(n, 'صفحة واحدة', 'صفحتان', 'صفحات', 'صفحة'), size: (mb) => `${mb} ميجابايت`,
  rule: 'لك ثلاث نسخ جديدة في اليوم. إعادة المحاولة وتنزيل المقاس الآخر لا يُحسبان نسخة جديدة. يحمل الملف اسمك ورقم نسختك في كل صفحة.',
  failed: 'تعذّر تجهيز الملف الآن. إعادة المحاولة لا تُحسب نسخة جديدة.', offline: 'انقطع الاتصال قبل أن يصل الملف. إعادة المحاولة لا تُحسب نسخة جديدة.',
  printWindow: 'افتح صفحة الطباعة بدلًا منه',
  copyOf: (name) => `نسخة ${name}`, appendix: 'الملاحق', kit: 'عدّة القائد', toolPages: 'ملحق الأدوات',
});
// طباعة «إجابات القياس» (AnswersPanel.jsx): ترويسة الطباعة واسم الملف وسطر المرشح النشط
export const ANSWERS_PRINT_AR = Object.freeze({
  title: 'إجابات القياس', printed: 'تاريخ الطباعة', filtered: 'نسخة مصفّاة', dim: 'البعد',
  footer: 'وثيقة سرية للاستخدام الداخلي',
});
// ملفات التصدير الأخرى: اسم قائمة الدفعة، وملف «بياناتي»، وزر التقويم ونص وصف الحدث
// تاريخ اليوم YYYY-MM-DD بتوقيت الرياض لأسماء ملفات التصدير (المصدر الواحد، لا UTC)
export const riyadhDay = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(d));
export const ROSTER_FILE_AR = 'قائمة الدفعة';
// خريطة الدفعة (cohort-map.js): حالة المشارك وعناوين CSV قائمة الدفعة
export const NO_STAGE_AR = 'لم تبدأ بعد';
export const RISK_AR = Object.freeze({ ok: 'في موعده', late: 'متأخر', stuck: 'عالق' });
export const trackFallbackAr = (level) => (level ? `مسار ${level}` : '');
export const ROSTER_CSV_HEAD_AR = Object.freeze(['الاسم', 'الدفعة', 'المرحلة', 'الإنجاز ٪', 'الحالة', 'أيام التأخر', 'الدولة', 'جهة العمل', 'المسمى الوظيفي', 'المسار', 'آخر نشاط']);
export const MY_DATA_FILE_AR = 'بياناتي';
export const ADD_TO_CALENDAR_AR = 'أضف إلى تقويمي';
export const ICS_FILE_AR = 'جلسة';
export const ICS_REMOTE_AR = 'عن بعد';
export const icsDescriptionAr = (route) => `برنامج القادة من Milestone Impact. تفاصيل الجلسة ورابط الانضمام في رحلتك: ${route}`;
export const EXPORT_DAILY_LIMIT_AR = Object.freeze({
  left: (n) => `بقي لك ${n} خلال 24 ساعة`,
  none: 'بلغت الحد. تتاح نسخة جديدة بعد 24 ساعة من أول نسخة',
});
// ما تحويه نسخة الإرسال (قائمة سماح): كل قسم جديد مستبعد منها حتى يُضاف هنا صراحة
export const SEND_SECTIONS = Object.freeze(['cover', 'glance', 'summary', 'toc', 'charter', 'case', 'launch', 'chapters', 'cost', 'visuals', 'review', 'approval', 'tracking', 'closure', 'glossary']);
// نصوص الوثيقة المطبوعة الثابتة: المصدر الواحد لـ capstone.js
export const DOC_TEXT = Object.freeze({
  toc: Object.freeze({ eyebrow: 'الفهرس', title: 'المحتويات', front: 'القرار والتنفيذ' }),
  // عناوين المراحل في الوثيقة بصيغة اسمية رسمية؛ أسئلة anatomy.json تبقى في تطبيق المشارك وحده
  phaseTitles: Object.freeze({
    why: 'مسوّغات المبادرة وتحليل الوضع',
    value: 'المنافع وقياس الأثر',
    plan: 'نطاق العمل والجدول والتكلفة',
    lead: 'الحوكمة والمخاطر وإدارة التغيير',
    learn: 'الأثر المتحقق والتطوير',
    other: 'فصول أخرى',
  }),
  launch: Object.freeze({
    note: 'الأعمال المقررة خلال التسعين يومًا الأولى من تاريخ البدء.',
    from: 'من تاريخ البدء',
    none: 'لا أعمال مؤرخة في هذه المدة.',
    measure: 'القياس الأول',
    watch: 'المتابعة من اليوم الأول',
    operator: 'الجهة المتسلمة للتشغيل',
    missing: 'تُستكمل الخطة بـ',
  }),
  decisions: Object.freeze({ note: 'قرارات البوابات كما وثّقها سجل التدقيق، بالأدوار لا بالأسماء.' }),
  checks: Object.freeze({ note: 'نتائج التحقق من اتساق فصول الوثيقة.' }),
  visuals: Object.freeze({ note: 'لوحات مستمدة من فصول الوثيقة نفسها.' }),
  // الملخص التنفيذي (execSummary)
  summary: Object.freeze({
    eyebrow: 'لصاحب القرار',
    title: 'الملخص التنفيذي',
    recommend: 'التوصية',
    problem: 'المشكلة',
    value: 'المنافع المستهدفة',
    cost: 'التكلفة التقديرية',
    costTotal: 'التكلفة التقديرية شاملة الاحتياطي',
    envelope: 'الموازنة المتاحة',
    period: 'المدة',
    sponsor: 'الراعي',
    pending: (chapter) => `يُستكمل من فصل «${chapter}».`,
  }),
  // نسخة الإرسال المؤسسية: تسميات عربية رسمية بدل الوسوم اللاتينية وأسئلة المشارك
  send: Object.freeze({
    docNo: 'رقم الوثيقة',
    fingerprint: 'البصمة',
    recommend: (initiative, sponsor) => `يُوصى باعتماد ${initiative ? `مبادرة «${initiative}»` : 'المبادرة'}${sponsor ? ` برعاية ${sponsor}` : ''}.`,
    // تسميات حقول نظرية التغيير بصيغة اسمية مؤسسية (بدل تسميات نموذج المشارك)
    weakest: 'الافتراض الحرج',
    test: 'آلية التحقق المبكر',
    external: 'العوامل الخارجية',
    // نوع الوثيقة تحت عنوان الغلاف (بدل اسم الشكل ونطاق المرحلة)
    docType: 'وثيقة مبادرة',
    // رؤوس أعمدة بصيغة نموذج المشارك تُختصر في نسخة الإرسال (وكل قوس شارح في آخر الرأس يُحذف)
    headers: Object.freeze({ 'الافتراض الذي يجعل الانتقال صحيحًا': 'الافتراض' }),
    // حقل القيود: يُفصل منه «الافتراض الأكبر» حقلًا مستقلًا
    keyAssumption: 'الافتراض الأكبر',
    legendBase: 'خط الأساس',
    legendTarget: 'المستهدف',
    // صفحة الاعتماد في نسخة الإرسال غير المعتمدة: سطر عنوان وخانات توقيع فارغة بدل حالة العمل
    approveTitle: 'اعتماد الوثيقة',
    authority: 'صاحب الصلاحية',
    blanks: Object.freeze(['الاسم', 'التوقيع', 'التاريخ']),
    // بيان الحقوق المؤسسي في نسخة الإرسال (بلا ذكر المستشار)
    confidential: 'وثيقة مخصصة للجهة المعنية وأغراض اعتماد المبادرة.',
  }),
  sendClosing: 'وثيقة مبادرة أُعدّت في برنامج القادة، وتعكس محتواها في تاريخ إصدارها.',
  sendSubtitle: (scope) => `وثيقة المبادرة${scope ? ` (${scope})` : ''}`,
  // سطر الملخص التنفيذي في ملف العمل حين لم تُعتمد الوثيقة (لا حالة داخلية فيه)
  draftNotice: 'مسودة عمل لم تُعتمد بعد، وتُعتمد بعد مراجعة المستشار وتأييد الراعي.',
});
// سطر التوصية في الملخص التنفيذي، من الأجزاء الموجودة وحدها (لا شرطة مائلة ولا خانة فارغة)
export const docRecommendAr = ({ amount, operator, period, firstStep } = {}) => {
  if (amount) return `يُوصى باعتماد تمويل قدره ${amount}${operator ? ` وتكليف ${operator} بالتنفيذ` : ''}${period ? ` خلال المدة ${period}` : ''}.`;
  if (firstStep) return `يُوصى باعتماد المبادرة${operator ? ` وتكليف ${operator}` : ''} بالبدء في ${firstStep}.`;
  return null;
};
// رمز التحقق في لوح التصدير: سبب غيابه قبل الضغط، لكل حالة (qr_state.reason)
export const DOC_QR_EXPORT_AR = Object.freeze({
  draft: 'يُطبع رمز التحقق على الوثيقة المعتمدة دون غيرها، وهذه الوثيقة لم تُعتمد بعد. لإصدار نسخة برمز تحقق، تُعتمد الوثيقة أولًا.',
  unissued: 'اعتُمدت هذه الوثيقة قبل تفعيل خدمة التحقق، فلا يتوفر لها رمز.',
  withheld: 'رمز التحقق محجوب لهذه الوثيقة بقرار صاحبها أو فريق البرنامج.',
  summaryNone: 'دون رمز تحقق',
});

// H9 (قرار المالك 2026-11-29): الخبير يختار عند «يحتاج تعديلًا» تعليق الاحتساب حتى يُعاد التسليم (الافتراضي) أو إبقاءه محتسبًا.
// model_submissions.return_counts: false معلَّق، true محتسب. الصف بلا العمود (قبل الترحيل أو إعادة قديمة) محتسب كما كان.
// المصدر الواحد لمتطلب الرحلة (modelStatus) وللتقييم المستمر (continuousAssessment)
export const returnSuspended = (/** @type {any} */ s) => s?.status === 'returned' && s?.return_counts === false;
export const RETURN_COUNT_AR = Object.freeze({
  suspend: 'علّق احتسابه حتى يعيد تسليمه',
  keep: 'أبقِه محتسبًا له',
});

// تلميحات مقاييس صفحة المبادرة للإدارة (المرحلة 2.5): مصدر واحد للنص
export const METRIC_TIP_AR = Object.freeze({
  // جاهزية التقديم (قرار المالك 2026-12-09): نصفها اكتمال الفصول المطلوبة ونصفها فحوص الاتساق (readiness في capstone.js)، فليست نسبة اكتمال
  readiness: (min) => `جاهزية التقديم: نصفها اكتمال الفصول المطلوبة ونصفها فحوص الاتساق. التقديم يتطلب ${min}٪`,
  // الاكتمال (docCompleteness في doc-summary.js): الفصول المكتملة من المطلوبة، ومعها الختاميان متى فُتحا أو اعتُمدت الوثيقة
  completeness: 'الاكتمال: الفصول المكتملة من الفصول المطلوبة، ومعها الفصلان الختاميان متى فُتحا أو اعتُمدت الوثيقة. بلا فحوص اتساق',
  level: 'مستوى الوثيقة: أدنى مستوى بين فصولها المقروءة بمعيار المستوى، ومنه موقع كل فصل',
  final: 'التقييم الختامي: الحساب بمعادلة البرنامج من مكوّناته بأوزانها، ومنه قرار الشهادة',
  partial: 'جزئي',
  hidden: 'يظهر التقييم الختامي بعد تقديم الوثيقة (إعداد البرنامج)',
});

// مسرد مصطلحات التقدم (تصور توحيد التقدم 2026-12): لكل طبقة سؤال واحد ومصدر واحد، ولا تُدمج في نسبة كلية
export const PROGRESS_TERMS_AR = Object.freeze({
  journey: 'إنجاز رحلتك',               // journeyProgress في me.progress
  stages: 'أنجزت X من N مراحل',          // stageTally نصًا لا نسبة
  chapters: 'فصولك',                     // spineSummary عدًّا
  readiness: `جاهزية ${TERMS.submit}`,     // readiness() بوابة تقديم فقط، لا تقيس جودة المحتوى
  score: 'درجة وثيقتك',                  // درجة المعيار
  continuous: 'مؤشر أدائك المستمر',       // continuous.index
  milestones: 'معالمك',                  // عدًّا للمشارك
  pass: 'طريقك إلى الشهادة',
});

// نص الوثيقة المعادة للمشارك: إرجاع للتحسين لا حكم
export const DOC_RETURNED_AR = `أُعيدت لتحسينها، وتُحتسب درجتها بعد ${TERMS.resubmit}.`;
// حد المعيار (P-04): لا تُجتاز الوثيقة بالدرجة وحدها إن كان أي معيار في القرار الرسمي بالمستوى الأول. خلف علم الدفعة (pass.js passFloorOf)
/** سبب الرسوب بالحد للمشارك، بعنوان المعيار (أو العناوين بفاصلة عربية) @param {string[]} titles */
export const PASS_FLOOR_AR = (titles) => {
  const t = (Array.isArray(titles) ? titles : []).filter(Boolean);
  return t.length ? `لم تُجتز الوثيقة بالدرجة وحدها: ${t.length > 1 ? 'المعايير' : 'معيار'} ${t.map((x) => `«${x}»`).join('، ')} بالمستوى الأول` : 'لم تُجتز الوثيقة بالدرجة وحدها: معيار بالمستوى الأول';
};
// القاعدة كما يعرفها المشارك قبل التقديم («طريقك إلى الشهادة» وصفحة المعايير)
export const PASS_FLOOR_RULE_AR = 'لا تُجتاز الوثيقة إن كان أي معيار بالمستوى الأول';
// تنبيه المقرِّر قبل الإرسال (الإدارة والخبير)، لا يمنع الحفظ
export const PASS_FLOOR_DECIDER_AR = 'في القرار معيار بالمستوى الأول، فلا تُجتاز الوثيقة بالدرجة. وتُعرض على الرأي الثاني';

// صيغة النسبة الواحدة للمشارك: عدد صحيح وعلامة ٪
export const fmtPct = (n) => (n == null || Number.isNaN(Number(n)) ? '' : `${Math.round(Number(n))}٪`);
// صيغة العدد والمبلغ الواحدة (NUM-1): فواصل الآلاف وأرقام لاتينية بمحلية التواريخ نفسها. model-review.js يعيد تصديرها
const NUM_FMT = new Intl.NumberFormat('ar-SA-u-nu-latn', { maximumFractionDigits: 2 });
export function fmtNum(v) {
  if (v === null || v === undefined || v === '') return '';
  const raw = typeof v === 'number' ? v : Number(String(v).replace(/[,\s٬]/g, '').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))));
  return Number.isFinite(raw) ? NUM_FMT.format(raw) : String(v);
}

// التحكيم والرأي الثاني يحكمان على العمل لا على صاحبه (قرار المالك): ما يراه المحكّم مكان الاسم والجهة وأسماء
// الفريق. الرقم من blind-name.js: ثابت للبند عند كل اللجنة، ولا يدل على ترتيب ولا على جودة
// تقييم المستقل قبل إرساله (الرأي الثاني والتحكيم): يبقى في الصفحة إن تنقّل الخبير، والإغلاق يسأل قبل حذفه
export const BLIND_KEPT_AR = Object.freeze({
  back: 'هذا ما قيّمته قبل أن تنتقل، ولم يُرسل بعد.',
  closeTitle: 'لم ترسل تقييمك', closeMsg: 'إن أغلقته الآن حُذف ما لم ترسله منه.', closeGo: 'أغلقه واحذفه', closeStay: 'عد إلى التقييم',
  outMsg: 'عندك رأي ثانٍ أو تحكيم قيّمت فيه ولم ترسله. إن خرجت الآن حُذف.', outGo: 'اخرج واحذفه',
});
export const BLIND_AR = Object.freeze({
  unknown: 'مشارك',
  name: (/** @type {number} */ n) => `مشارك ${n}`,
  owner: (/** @type {number} */ n) => `عضو ${n}`,
  hidden: 'محجوب في التحكيم',
  note: 'اسم المشارك وجهته محجوبان عنك، فتقيّم العمل وحده.',
  busy: 'تعذّر تحميل المبادرات الآن، حاول بعد قليل',
  // رابط باسم صاحب الوثيقة لمن يحكم عليها: تُفتح من قائمته وحدها
  fromList: 'هذه الوثيقة بين يديك للتحكيم، فافتحها من «تحكيمي» أو من قائمتك.',
});
// ── لجنة التحكيم (التصور المعتمد 2026-12-06، المرحلة الثالثة): نصوص المحكّم والموجز والإشعارات ──
// المصطلحات الموحدة: لجنة التحكيم، مقعد، محكّم، رئيس اللجنة، ملخص اللجنة، الدعوة، قائمة الانتظار.
// الموجز قالب ثابت هنا، والإدارة تحرر «ملاحظة الدفعة» وحدها (cohort_panels.brief_note).
export const PANEL_AR = Object.freeze({
  independentLocked: 'تقييمك لهذه الوثيقة مستقل، فتُفتح مسيرتها ونسخها لك بعد انتهاء التحكيم.',
  tab: 'تحكيمي',
  title: 'لجنة التحكيم',
  lead: 'المبادرات المسندة إليك للتحكيم، كلٌّ بموعده. تقييمك مستقل، ولا ترى تقييمات زملائك.',
  progress: (/** @type {number} */ done, /** @type {number} */ total, /** @type {number} */ soon, /** @type {number} */ late) =>
    [`سلّمت ${done} من ${total}`, soon ? `${soon} تستحق خلال 3 أيام` : '', late ? `${late} فات موعدها` : ''].filter(Boolean).join(' · '),
  seats: (/** @type {number} */ left, /** @type {number} */ all) => `بقي ${left} من ${all} مقاعد`,
  load: (/** @type {number} */ n) => `نحو ${n} مبادرات لكل محكّم`,
  days: (/** @type {number} */ n) => `${n} أيام لكل مبادرة`,
  closes: (/** @type {string} */ d) => `تُغلق ${d}`,
  callTitle: (/** @type {string} */ c) => `لجنة تحكيم «${c}»`,
  callState: Object.freeze({ open: 'الدعوة مفتوحة', full: 'المقاعد ممتلئة، والتطوع يضعك في قائمة الانتظار', closed: 'الدعوة مغلقة' }),
  member: Object.freeze({ invited: 'رُشّحت للجنة', volunteered: 'تطوعت، وينتظر قبول فريق البرنامج', accepted: 'أنت محكّم في اللجنة', declined: 'لست في اللجنة' }),
  waiting: 'في قائمة الانتظار',
  ops: Object.freeze({ volunteer: 'أرغب بالتحكيم', withdraw: 'اسحب تطوعي', accept_invite: 'أقبل الترشيح', decline: 'أعتذر', brief: 'اقرأ المهام', ack: 'قرأت الموجز وأقر به' }),
  brief: Object.freeze({
    title: 'موجز مهام المحكّم',
    lines: Object.freeze([
      'دورك: تقيّم كل مبادرة مسندة إليك تقييمًا مستقلًا بمعيار المبادرة نفسه، دون الرجوع إلى زملائك.',
      'ما يُقيَّم: وثيقة المبادرة بمعاييرها القائمة، كل معيار بمستوياته الموصوفة.',
      'العدد والمهلة: يظهر لكل مبادرة موعدها، ويستغرق تقييم المبادرة الواحدة نحو 30 إلى 45 دقيقة.',
      'التضارب والتنحّي: الاسم والجهة محجوبان عنك. إن عرفت قائد المبادرة من نصها وكانت لك صلة به أو بجهته فأعد البند بسبب «تضارب».',
      'السرية: بيانات المشارك وتقييمات الزملاء سرية، ولا تُنقل خارج المنصة.',
      'إن لم تستطع الإكمال: أعد البند، فيُسند إلى غيرك ولا يتأخر المشارك.',
      'ما يراه المشارك: النتيجة وملخص اللجنة، دون أسماء المحكّمين ولا درجاتهم.',
      'رئيس اللجنة: يكتب بعد الإغلاق ملخصًا موجزًا للمشارك، وهو النص الوحيد الذي يصله.',
    ]),
    note: 'ملاحظة الدفعة',
  }),
  states: Object.freeze({ open: 'بانتظار تقييمك', submitted: 'سلّمت', released: 'أُعيد', closed: 'أُغلق' }),
  release: Object.freeze({ cannot: 'لا أستطيع', conflict: 'تضارب' }),
  releaseLead: 'أعد البند إن لم تستطع إكماله أو كان لك تضارب، فيُسند إلى غيرك.',
  coi: 'أقر بأن أقيّم العمل وحده، وأن أعيد البند إن عرفت صاحبه وكان لي تضارب معه أو مع جهته',
  coiNeeded: 'أقر بعدم التضارب أولًا',
  // إقرار الموجز يسبق تسليم أي تقييم للجنة (يفرضه الخادم في xp.panel-submit)، ولا يمس مسار المراجعة العادي
  briefNeeded: 'اقرأ موجز مهام المحكّم وأقر به قبل تسليم تقييمك',
  open: 'قيّم',
  view: 'اعرض',
  submit: 'سلّم تقييمي',
  sent: 'سُلّم تقييمك. شكرًا لك.',
  noteLabel: 'ملاحظتك لفريق البرنامج (لا تصل المشارك)',
  independent: 'تقييمك مستقل: لا ترى تقييمات زملائك ولا المتوسط، ولا يراها أحد منهم.',
  summary: 'ملخص اللجنة',
  summaryLead: 'أنت رئيس اللجنة: اكتب للمشارك ملخصًا موجزًا لما رأته اللجنة. هو النص الوحيد الذي يصله، بلا أسماء ولا درجات أفراد.',
  summarySave: 'احفظ الملخص',
  summarySaved: 'حُفظ ملخص اللجنة',
  summaryShort: 'الملخص قصير: 20 حرفًا على الأقل',
  // محكّم فقط: رأس صفحته بما بقي عليه، وحين يسلّم كل بنوده
  left: (/** @type {number} */ n, /** @type {string} */ due) => `${countAr(n, 'بقيت لك مبادرة واحدة', 'بقيت لك مبادرتان', 'مبادرات بقيت لك', 'مبادرة بقيت لك')}${due ? `، وأقرب موعد ${due}` : ''}.`,
  // سطر المحكّم: «مبادرات» لما لم يسلّم تقييمه وحده، ولكل ما عداه جملته (panelParts في xp-inbox.js)
  leftAll: (/** @type {{ open?: number, invites?: number, acks?: number, summaries?: number }} */ p, /** @type {string} */ due) => [
    p.open ? PANEL_AR.left(p.open, due) : '',
    p.invites ? `${countAr(p.invites, 'ترشيح واحد ينتظر', 'ترشيحان ينتظران', 'ترشيحات تنتظر', 'ترشيحًا ينتظر')} ردك.` : '',
    p.acks ? 'اقرأ موجز مهام المحكّم وأقر به.' : '',
    p.summaries ? `${countAr(p.summaries, 'ملخص واحد مطلوب', 'ملخصان مطلوبان', 'ملخصات مطلوبة', 'ملخصًا مطلوبًا')} منك رئيسًا للجنة.` : '',
  ].filter(Boolean).join(' '),
  allDone: 'سلّمت كل ما أُسند إليك. شكرًا لك.',
  scoresNeeded: 'قدّر كل المعايير أولًا',
  notChair: 'الملخص لرئيس اللجنة وحده',
  notClosed: 'يُكتب الملخص بعد إغلاق التحكيم',
  notYours: 'هذا البند ليس مسندًا إليك',
  notOpen: 'هذا البند لم يعد مفتوحًا لك',
  empty: 'لا مبادرات مسندة إليك الآن.',
  filters: Object.freeze({ all: 'الكل', cohort: 'الدفعة', org: 'الجهة', status: 'الحالة', due: 'الاستحقاق', late: 'فات موعدها', soon: 'قريبة', sortDue: 'بالاستحقاق', sortName: 'بالرقم' }),
  // الإشعارات: عنصر واحد لكل إسناد يُحدَّث في مكانه (panel-notes.ts)
  notes: Object.freeze({
    invited: { title: () => 'رُشّحت للجنة التحكيم', body: () => 'رشّحك فريق البرنامج محكّمًا في لجنة التحكيم. اقبل الترشيح أو اعتذر من لوحتك.' },
    accepted: { title: () => 'قُبلت في لجنة التحكيم', body: () => 'أنت محكّم في اللجنة. اقرأ الموجز وأقر به من لوحتك.' },
    declined: { title: () => 'لست في لجنة التحكيم', body: () => 'انتهت عضويتك في اللجنة، وما سلّمته يبقى.' },
    assigned: { title: (/** @type {string} */ n) => `أُسند إليك تحكيم مبادرة ${n}`.trim(), body: () => 'قيّمها من «تحكيمي» في لوحتك قبل موعدها.' },
    due_soon: { title: (/** @type {string} */ n) => `يستحق خلال 48 ساعة: تحكيم مبادرة ${n}`.trim(), body: () => 'بقي أقل من يومين على موعد تقييمك.' },
    late: { title: (/** @type {string} */ n) => `فات موعد تحكيم مبادرة ${n}`.trim(), body: () => 'سلّم تقييمك أو أعد البند فيُسند إلى غيرك.' },
    submitted: { title: (/** @type {string} */ n) => `سلّمت تحكيم مبادرة ${n}`.trim(), body: () => 'سُجّل تقييمك.' },
    released: { title: (/** @type {string} */ n) => `أُعيد بند مبادرة ${n}`.trim(), body: () => 'لم يعد البند مسندًا إليك.' },
    closed: { title: (/** @type {string} */ n) => `أُغلق تحكيم مبادرة ${n}`.trim(), body: () => 'أُغلق التحكيم على هذه المبادرة.' },
    summary: { title: (/** @type {string} */ n) => `مطلوب ملخص اللجنة: مبادرة ${n}`.trim(), body: () => 'أُغلق التحكيم. اكتب ملخص اللجنة للمشارك من «تحكيمي».' },
    summary_done: { title: (/** @type {string} */ n) => `كتبت ملخص اللجنة: مبادرة ${n}`.trim(), body: () => 'حُفظ ملخص اللجنة للمشارك.' },
    call: { title: (/** @type {string} */ n) => `فُتحت دعوة لجنة التحكيم ${n}`.trim(), body: () => 'تطوّع من «تحكيمي» في لوحتك ما بقيت مقاعد.' },
    seat_open: { title: () => 'شغر مقعد في لجنة التحكيم', body: () => 'أنت الأول في قائمة الانتظار، وأُبلغ فريق البرنامج ليقرر قبولك.' },
  }),
});

// لجنة التحكيم للمشارك (المرحلة الرابعة): حالة واحدة بلا هوية محكّم ولا عدد
export const PANEL_PARTICIPANT_AR = Object.freeze({
  pending: 'قيد تحكيم اللجنة',
  closed: 'صدر تقييم لجنة التحكيم لمبادرتك',
  score: (n) => `${n} من 100 بمعيار التقييم`,
  summary: 'خلاصة اللجنة',
  how: 'وقد تحكّم وثيقةَ مبادرتك لجنةٌ من خبراء البرنامج، فتصلك درجتها المجمّعة وخلاصتها وحدهما.',
});
// نتيجة اللجنة استشارية والقرار بيد المقرِّر (T-04، ت2 وت7): الوسم نفسه للمشارك وللإدارة في لوحة اللجنة
export const PANEL_ADVISORY_AR = Object.freeze({
  tag: 'استشارية',
  participant: 'تقييم اللجنة استشاري، والقرار في وثيقتك يصدره فريق البرنامج.',
  admin: 'استشارية: لا تكتب القرار ولا الدرجة ولا الاجتياز، والقرار في مراجعة الوثيقة.',
});

// فحوص بطاقة المبادرة عند الإرسال للاعتماد (N5 إلى N9، اعتمدها المالك 2026-12-12): نصوص card-checks.js وحدها
export const CARD_CHECKS_AR = Object.freeze({
  summary: 'راجع البطاقة قبل إرسالها للاعتماد',
  sendRequired: 'مطلوب للإرسال',
  needed: 'اكتب هذا قبل الإرسال للاعتماد، ويُحفظ ما كتبته مسودة حتى ذلك الحين.',
  startAfterEnd: 'البداية بعد النهاية. اجعل البداية قبل النهاية أو معها.',
  dueAfterEnd: (row) => `موعد المخرج في الصف ${row} بعد نهاية المبادرة. قدّمه أو مدّد النهاية.`,
  noAcceptance: (row) => `المخرج في الصف ${row} بلا معيار قبول. اكتب كيف يُعرف أنه اكتمل.`,
  nameTooLong: (max) => `الاسم أطول من ${max} حرفًا. اختصره إلى اسم قصير، واترك وصف المشكلة لحقلها.`,
  nameCounter: (n, max) => `${n} من ${max} حرفًا`,
  nameExample: 'مثال لاسم قصير: «تسريع صرف مستحقات الموردين»',
  sponsorOr: 'سمِّ راعيًا واحدًا بمسماه الوظيفي، لا «فلان أو فلان».',
  weekDates: (from, to) => (to && to !== from ? `من ${from} إلى ${to}` : `يبدأ ${from}`),
  unchangedTitle: 'ملاحظة الخبير على هذه البطاقة',
  unchangedAsk: 'لم تغيّر شيئًا منذ ملاحظة الخبير، أترسلها كما هي؟',
  unchangedSend: 'أرسلها كما هي',
  unchangedBack: 'أعود للتعديل',
});

// ── القائمة الجانبية الموحدة في لوحة الإدارة (تصور الرئيسية والقائمة، المرحلة 1، اعتمده المالك 2026-12-22): ──
// قائمة واحدة لكل الأقسام والسياقات. المفاتيح والترتيب في admin-app/src/leaders-tabs.js، وهنا الأسماء وحدها
export const ADMIN_NAV_AR = Object.freeze({
  now: 'العمل اليومي',
  follow: 'المتابعة',
  more: 'كل الأقسام',
  content: 'المحتوى',
  ops: 'التشغيل',
  platforms: 'المنصات الأخرى',
  analytics: 'الأثر والتحليل',
  analyticsOpen: 'افتح الأثر والتحليل',
});

// ── جدول التقدم الموحد (تصور جدول التقدم، المرحلة 1، اعتمده المالك 2026-12-13): نصوص الشاشة والتصفيات والأعمدة ──
// القيم نفسها من مصادرها (cohort-roster.js وcapstone-stage.js وcapstone.js وdoc-summary.js)، وهنا أسماؤها وحدها
export const PROGRESS_TABLE_AR = Object.freeze({
  title: 'تقدم الدفعات',
  cohort: 'الدفعة',
  pickCohort: 'اختر دفعة لعرض تقدم أعضائها',
  empty: 'لا أعضاء في هذه الدفعة',
  noMatch: 'لا أحد بهذه التصفية',
  uncounted: 'لم يُحسب بعد',
  more: 'اعرض المزيد',
  export: 'تصدير',
  exporting: 'جارٍ التصدير',
  rowsNoun: 'صف',
  clear: 'امسح التصفية',
  all: 'الكل',
  sort: 'الترتيب',
  presetsAria: 'عروض جاهزة',
  yes: 'نعم',
  no: 'لا',
  none: 'لم تبدأ',
  shown: (n, total) => `${n} من ${total}`,
  presets: Object.freeze({
    card_ok: 'بطاقة معتمدة',
    doc_ok: 'وثيقة معتمدة',
    card_ok_doc_not: 'بطاقة معتمدة ووثيقة لم تُعتمد',
    late: 'متأخر في الرحلة',
    ready_unsent: 'جاهز ولم يرسل',
    complete_waiting: 'وثيقة مكتملة بانتظار الاعتماد',
    idle: 'بلا نشاط منذ 14 يومًا',
  }),
  cols: Object.freeze({
    name: 'الاسم', org: 'الجهة', track: 'المسار', state: 'حالة الرحلة', progress: 'تقدم الرحلة %', late: 'متأخر', days: 'أيام في المرحلة',
    card: 'حالة البطاقة', doc: 'حالة الوثيقة', ready: 'الجاهزية', readiness: 'الجاهزية %', reason: 'سبب عدم الجاهزية', completeness: 'اكتمال الوثيقة',
    seen: 'آخر نشاط', email: 'البريد', phone: 'الجوال',
  }),
  ready: Object.freeze({ yes: 'جاهزة', no: 'غير جاهزة', after: 'بعد التقديم' }),
  checks: Object.freeze({
    open: (who) => `الفحوص المفتوحة لـ ${who}`, loading: 'جارٍ حساب الفحوص', required: 'ما يمنع الإرسال', improve: 'فحوص لم تُعالج', none: 'لا فحوص مفتوحة الآن',
  }),
  sorts: Object.freeze({ name: 'الاسم', '-progress': 'الأكثر تقدمًا', progress: 'الأقل تقدمًا', '-days': 'الأطول مكوثًا', seen: 'الأقدم نشاطًا' }),
  // تصميم الجدول (اعتمده المالك 2026-12-13): شريط الملخص بأعداد العروض الجاهزة، ومنتقي الأعمدة، والكثافة، وبطاقات الهاتف
  summaryAria: 'ملخص الدفعة، والنقر على عدد يطبق عرضه',
  summary: Object.freeze({
    card_ok: 'بطاقة معتمدة', doc_ok: 'وثيقة معتمدة', card_ok_doc_not: 'بطاقة معتمدة والوثيقة لا', late: 'متأخر', ready_unsent: 'جاهز ولم يرسل', complete_waiting: 'وثيقة بانتظار الاعتماد', idle: 'بلا نشاط 14 يومًا',
  }),
  columns: 'الأعمدة',
  columnsAria: 'إظهار الأعمدة وإخفاؤها',
  columnsHint: 'الاسم ظاهر دائمًا، والاختيار محفوظ لك على هذا الجهاز.',
  density: Object.freeze({ aria: 'كثافة الجدول', compact: 'مضغوط', comfy: 'مريح' }),
  lateChip: 'متأخر',
  cardsAria: 'أعضاء الدفعة',
  // الهاتف: التصفية خلف زر واحد بعدد ما فُعِّل منها
  filterBtn: 'تصفية',
  filterCount: (n) => (n ? `تصفية (${n})` : 'تصفية'),
  filtersAria: 'خيارات التصفية والترتيب',
});

// قاموس الأرقام الموحد (metrics.js، تصور لوحة الإدارة 2026-12-14 المرحلة 1): اسم كل رقم وتعريفه بسطر، نص واحد في كل الشاشات
export const METRIC_AR = Object.freeze({
  registered: { name: 'المسجلون', def: 'كل مشارك مسجل بأي حالة، بلا حسابات الاختبار والعرض والحساب المدموج في غيره.' },
  approved: { name: 'معتمدون', def: 'من اعتُمد مستواه فقُبل في البرنامج، بدأ أو لم يبدأ، وأكمل أو لم يكمل، بلا الموقوفين والمنسحبين. من مستواه مبدئي لا يُعد هنا حتى يثبت.' },
  started: { name: 'بدؤوا', def: 'من فُتح له البرنامج بمستوى معتمد أو مبدئي وله إلحاق في دفعة بدأت، أو أتم البرنامج.' },
  in_program: { name: 'في البرنامج', def: 'من فُتح لهم البرنامج بمستوى معتمد أو مبدئي ولم تُسجَّل لهم حالة «أنهى البرنامج» ولم ينسحبوا ولم يوقفوا، بدأت دفعتهم أو لم تبدأ. هو مرشح «في البرنامج» في المشاركين.' },
  awaiting_approval: { name: 'بانتظار اعتماد القبول', def: 'أنهوا القياس القبلي وينتظرون اعتماد مستواهم من الإدارة.' },
  awaiting_admin: { name: 'بانتظار قرار إداري', def: 'بانتظار اعتماد القبول، ومعهم من فُتح له البرنامج ولم تبدأ دفعته بعد (ينتظر إلحاقًا أو بدء دفعة). يحوي «بانتظار اعتماد القبول».' },
});
export const METRICS_GLOSSARY_AR = Object.freeze({
  title: 'تعريفات الأرقام',
  intro: 'كل رقم من هذه يُحسب في الخادم في مكان واحد بالتعريف نفسه، فيظهر بالقيمة نفسها في «الرئيسية» و«مواضع التعثر» و«الأثر والتحليل». السكان في كلها من يُعدّون في الأرقام.',
  open: 'تعريفات الأرقام',
  info: (name) => `تعريف «${name}»`,
});

// صف نتائج الدفعة وقائمة التعثر وطابور الخبراء في النظرة العامة (تصور لوحة الإدارة 2026-12-14، المراحل 2 و3 و4). الحساب في
// scorecard.js وexpert-counts.js، وهنا النص وحده
export const SCORECARD_AR = Object.freeze({
  title: 'نتائج الدفعات',
  aria: 'نتائج الدفعات، صف لكل دفعة',
  cols: Object.freeze({ cohort: 'الدفعة', stage: 'المرحلة', completion: 'في موعدهم', initiatives: 'المبادرات', impact: 'فرق الأثر (قبلي وبعدي)', rater: 'تقدير المقيّمين (360)', attendance: 'الحضور', stuck: 'المتوقفون' }),
  defs: Object.freeze({
    stage: 'المرحلة التي يقف فيها أكثر أعضاء الدفعة الآن، من خط «أين توقفوا» نفسه.',
    completion: 'نسبة من لم يتأخر عن المراحل المستحقة حتى اليوم، من آخر لقطة يومية للدفعة.',
    initiatives: 'المبادرات المقدَّمة (أُرسلت مرة على الأقل) ثم المعتمدة منها.',
    impact: 'متوسط الفرق في المؤشر الكلي بين القياس القبلي والبعدي لمن أتم الاثنين.',
    rater: 'متوسط الفرق في تقدير المقيّمين (المدير والزملاء) قبل البرنامج وبعده، حيث وُجد.',
    attendance: 'الحاضرون من المتوقعين في جلسات الدفعة التي انعقدت.',
    stuck: 'من توقف قبل الاعتماد أو ينتظر قرارًا، كما في قائمة المتوقفين.',
  }),
  unmeasured: 'لم يُقس بعد',
  none: 'لا جلسات بعد',
  noSnap: 'لا لقطة بعد', inMap: 'في خريطة الرحلة',
  of: (a, b) => `${a} من ${b}`,
  initiatives: (sub, ok) => `${sub} مقدَّمة · ${ok} معتمدة`,
  points: (d) => `${d > 0 ? '+' : ''}${d} ${COORD_COHORTS_AR.pointUnit(d)}`,
  n: (n) => `من ${n}`,
  empty: 'لا دفعات جارية بعد.',
  failed: 'تعذّرت قراءة نتائج الدفعات',
});
export const STUCK_REASON_AR = Object.freeze({
  profile: 'لم يكمل ملفه',
  assessment_todo: 'لم يبدأ القياس',
  assessment_doing: 'بدأ القياس ولم يكمله',
  approval: 'قبوله ينتظر الإدارة',
  capstone: 'مبادرته تنتظر رد الخبير',
});
export const STUCK_NEXT_AR = Object.freeze({
  profile: 'يكمل ملفه الشخصي',
  assessment_todo: 'يبدأ قياس تحديد المستوى',
  assessment_doing: 'يكمل قياس تحديد المستوى',
  approval: 'اعتماد مستواه من شاشة المراجعة',
  capstone: 'رد المراجع على المبادرة',
});
export const STUCK_OWNER_AR = Object.freeze({ participant: ROLE_AR.participant, admin: ROLE_AR.admin, expert: ROLE_AR.expert });
export const STUCK_AR = Object.freeze({
  title: 'المتوقفون',
  loading: 'نقرأ المتوقفين',
  tabs: 'على من الخطوة التالية',
  allOwners: 'الكل',
  onThem: 'الخطوة عليهم',
  /** سطر المشهد: a الخطوة عليهم، وb عند غيرهم. الكل من صنف واحد: لا سطر */
  turn: (a, b) => (!a || !b ? '' : a + b === 2 ? 'الخطوة التالية على أحدهما، والآخر ينتظر غيره'
    : `الخطوة التالية على ${a === 1 ? 'واحد' : a} منهم، ${b === 1 ? 'وواحد ينتظر غيره' : b === 2 ? 'و2 ينتظران غيرهما' : `و${b} ينتظرون غيرهم`}`),
  next: (t) => `التالي: ${t}`,
  stage: 'السبب',
  allStages: 'كل الأسباب',
  cohort: 'الدفعة',
  allCohorts: 'كل الدفعات',
  pick: (name) => `اختر ${name}`,
  pickAll: (n) => `حدد الكل (${n})`,
  /** من لا يُذكَّر: عند من خطوته (تبويبه، ومكان الفعل في سطره) */
  heldBy: Object.freeze({ admin: 'عند الإدارة', expert: 'عند الخبير' }),
  remind: (n) => (n ? `ذكّر المحددين (${n})` : 'ذكّر المحددين'),
  remindOne: 'ذكّر',
  remindNames: (names) => `ذكّر ${names.join(' و')}`,
  remindAll: (n) => `ذكّر${['', 'ه', 'هما', ' الثلاثة', ' الأربعة', ' الخمسة', ' الستة', ' السبعة', ' الثمانية', ' التسعة', ' العشرة'][n] || `هم (${n})`}`,
  remindStage: 'ذكّر كل أصحاب هذا السبب',
  sent: (n, k) => `أُرسل ${n}${k ? `، وتُخطّي ${k} (ذُكّروا مؤخرًا أو لا تذكير يناسبهم)` : ''}.`,
  onlyParticipant: 'التذكير لما عليه المشارك وحده؛ ما على الإدارة يُقرَّر مما ينتظرك في الرئيسية، وما على الخبير من طابوره.',
  sentOne: 'أُرسل التذكير',
  skippedOne: 'لم يُرسل: سبق تذكير قريب، أو لا تذكير يناسب هذه الحال',
  empty: 'لا أحد متوقف الآن',
  /** لا نتيجة مع تصفية: يُسمّى ما صُفّي به */
  emptyFor: (cohort, reason) => (cohort && reason ? 'لا أحد توقف لهذا السبب في هذه الدفعة.' : cohort ? 'لا أحد توقف في هذه الدفعة.' : 'لا أحد توقف لهذا السبب.'),
  emptyOwner: 'لا أحد في هذا الاختيار.',
  /** القائمة أقصر من العدد (حد الخادم) */
  partial: (n) => `تظهر هنا أقدم ${n} حالة وحدها.`,
  showAll: 'اعرض الكل',
  review: 'راجع',
  reviewOf: (name) => `راجع قبول ${name}`,
  sendFailed: 'لم يُرسل التذكير',
  more: (n) => (n === 1 ? 'اعرض الباقي' : n === 2 ? 'اعرض اثنين آخرين' : `اعرض ${n} آخرين`),
  days: (d) => (d == null ? 'غير معروف' : d === 0 ? 'اليوم' : d === 1 ? 'يوم' : d === 2 ? 'يومان' : d <= 10 ? `${d} أيام` : `${d} يومًا`),
});
// دفعات الجهة في بوابتها (?view=impact) وقائمة من توقف فيها («اليوم»): أعمدة الصف وأسباب التعثر من SCORECARD_AR وSTUCK_AR أعلاه
// بالكلمات نفسها، وهنا ما يخص صفحة الجهة وحدها
export const COORD_COHORTS_AR = Object.freeze({
  title: 'نتائج دفعات جهتك',
  hint: 'بالأرقام نفسها التي تراها إدارة البرنامج.',
  empty: 'لا دفعات جارية بعد.',
  defsTitle: 'ما معنى الأرقام؟',
  stuckDef: 'من توقف من مشاركي جهتك في الدفعة، كما في قائمة «نظرة عامة».',
  members: (n) => countAr(n, 'عضو واحد', 'عضوان', 'أعضاء', 'عضوًا'),
  // العمود والمؤشر والقائمة باسم واحد «المتوقفون»
  stuck: 'المتوقفون',
  initiatives: (sub, ok) => `مقدَّمة ${sub} · معتمدة ${ok}`,
  pointUnit: (d) => (Number.isInteger(d) && Math.abs(d) >= 3 && Math.abs(d) <= 10 ? 'نقاط' : 'نقطة'),
  measured: (n) => `(قيس ${countAr(n, 'مشارك واحد', 'مشاركان', 'مشاركين', 'مشاركًا')})`,
  suppressed: (min) => `يظهر الفرق حين يُقاس ${countAr(min, 'مشارك واحد', 'مشاركان', 'مشاركين', 'مشاركًا')}`,
  // التذكير
  remind: (n) => (n ? `ذكّر ${countAr(n, 'مشاركًا واحدًا', 'مشاركين اثنين', 'مشاركين', 'مشاركًا')}` : 'ذكّرهم'),
  remindHint: (n) => (n === 1 ? 'يصله بريد باسم جهتك فيه خطوته التالية.' : n === 2 ? 'يصلهما بريد باسم جهتك فيه خطوتهما التالية.' : 'يصلهم بريد باسم جهتك فيه خطوتهم التالية.'),
  confirm: (n, scope) => `يُذكَّر حتى ${countAr(n, 'مشارك واحد', 'مشاركين اثنين', 'مشاركين', 'مشاركًا')} ${scope ? `في ${scope}` : 'من مشاركي جهتك'}. لا يُذكَّر أحد ذُكّر قريبًا.`,
  send: (n) => ORG_REMIND_AR.send(n),
  cancel: 'إلغاء',
  sending: 'يُرسل…',
  left: (n) => `بقي من حد جهتك اليوم ${n}.`,
  done: (sent, matched) => `${ORG_REMIND_AR.sent(sent)}${matched > sent ? `، وتُخطّي ${matched - sent} (ذُكّروا قريبًا أو لا خطوة تناسبهم)` : ''}.`,
  off: 'التذكير من بوابة جهتك موقوف بقرار إدارة البرنامج. للتواصل معها استخدم بريد البرنامج أسفل الصفحة.',
  noLeft: 'بلغت جهتك حد التذكير اليوم، ويتجدد بعد 24 ساعة.',
  nobody: 'لا أحد ممن اخترت عليه خطوة يُذكَّر بها الآن.',
  failed: 'تعذّرت قراءة من توقف',
  retry: 'حاول مرة أخرى',
  loading: 'جارٍ العدّ',
});
// سبب تعثر يخص قائمة الجهة وحدها (withIdle في scorecard.js): من لم يدخل منذ أسبوعين وليس عليه سبب آخر
export const ORG_STUCK_REASON_AR = Object.freeze({ ...STUCK_REASON_AR, idle: 'توقف عن الدخول' });
export const ORG_STUCK_NEXT_AR = Object.freeze({ ...STUCK_NEXT_AR, approval: 'تعتمد الإدارة مستواه', idle: 'يعود إلى خطوته الحالية في رحلته' });
// لوحة الجهة بعروضها (?view= في org-route.js): «اليوم» و«المشاركون» و«المبادرات» و«الأثر والتقارير»
export const ORG_VIEW_AR = Object.freeze({
  nav: 'أقسام لوحة الجهة',
  tab: Object.freeze({ '': 'نظرة عامة', people: 'المشاركون', initiatives: 'المبادرات', impact: 'الأثر والتقارير' }),
  // شريط الهاتف السفلي: الاسم القصير، والمقروء هو الكامل
  tabShort: Object.freeze({ '': 'نظرة', people: 'المشاركون', initiatives: 'المبادرات', impact: 'الأثر' }),
  program: 'برنامج القادة',
  role: 'مسؤول الجهة',
  seatsLabel: 'المقاعد',
  copyJoin: 'انسخ رابط التسجيل',
  // لوحة «أين وصلت كل دفعة»: معيّن لكل مشارك تحت مرحلته
  board: Object.freeze({
    title: 'أين وصلت كل دفعة', finished: 'أنهوا الرحلة', now: 'الموعد الآن', moving: 'يتقدم', stuck: 'متوقف', done: 'أنهى الرحلة', stage: 'المرحلة',
    more: (n) => `و${n} غيرهم`, full: 'تفاصيل المراحل ومواعيدها',
    cell: (n) => countAr(n, 'مشارك واحد', 'مشاركان', 'مشاركين', 'مشاركًا'),
  }),
  brief: Object.freeze({
    impact: 'الأثر على المشاركين', impactMore: 'التفاصيل', impactNote: (n) => `نقاط القياس قبل البرنامج وبعده، قيس ${countAr(n, 'مشارك واحد', 'مشاركان', 'مشاركين', 'مشاركًا')}`,
    before: 'قبل', after: 'بعد', reliable: (a, n) => `تحسن موثوق: ${a} من ${n}`,
    initiatives: 'المبادرات', all: 'الكل', review: 'قيد المراجعة', late: 'تجاوزت المهلة', cost: 'كلفة المعتمد', benefits: 'تحقق المنافع', none: 'لم يُقَس بعد', sar: 'ريال',
    /** سطر الأثر على الهاتف: ما ارتفع وما انخفض بأسماء المحاور، لا بأرقام بلا أسماء @param {{ name: string, diff: number }[]} rows */
    impactSay: (rows) => {
      const say = (verb, xs) => (xs.length ? [`${verb} ${xs.length === 3 ? 'في المحاور الثلاثة' : `في ${xs.map((x) => x.name).join(' و')}`}`] : []);
      const parts = [...say('ارتفع', rows.filter((x) => x.diff > 0)), ...say('انخفض', rows.filter((x) => x.diff < 0))];
      return parts.length ? parts.join('، و') : rows.length ? 'لم يتغير' : '';
    },
    lateSay: (n) => countAr(n, 'واحدة تجاوزت المهلة', 'اثنتان تجاوزتا المهلة', 'مبادرات تجاوزت المهلة', 'مبادرة تجاوزت المهلة'),
    reviewSay: (n) => countAr(n, 'واحدة قيد المراجعة', 'اثنتان قيد المراجعة', 'مبادرات قيد المراجعة', 'مبادرة قيد المراجعة'),
    totalSay: (n) => countAr(n, 'مبادرة واحدة', 'مبادرتان', 'مبادرات', 'مبادرة'),
  }),
  // «المشاركون»: حال كل واحد في السطر، ومرشّحه
  state: Object.freeze({ title: 'الحالة', '': 'الكل', stuck: 'متوقفون', moving: 'يتقدمون', done: 'أنهوا الرحلة' }),
  stateOne: Object.freeze({ moving: 'يتقدم', done: 'أنهى الرحلة' }),
  prev: 'المشارك السابق',
  nextOne: 'المشارك التالي',
  waitsOn: Object.freeze({ admin: 'عند إدارة البرنامج', expert: 'عند الخبير' }),
  // تذكير واحد: خطوتان، فالبريد لا يُسترد
  one: Object.freeze({ ask: 'ذكّر', sure: 'أكّد الإرسال', busy: 'يُرسل…', done: 'وصله التذكير', skipped: 'ذُكّر قريبًا', aria: (name) => `ذكّر ${name}`, sureAria: (name) => `أكّد إرسال التذكير إلى ${name}` }),
  allDocs: 'كل الوثائق',
  // آخر دخول بالأيام، والتاريخ كاملًا في تلميحه
  ago: (iso, now = Date.now()) => { const n = Math.floor((now - Date.parse(iso)) / 864e5); return !(n >= 1) ? 'اليوم' : n === 1 ? 'أمس' : `قبل ${countAr(n, 'يوم', 'يومين', 'أيام', 'يومًا')}`; },
  close: 'إغلاق',
  // «المبادرات»: الأعمدة كما يقرؤها مسؤول الجهة
  ini: Object.freeze({ name: 'المبادرة', status: 'الحالة', cost: 'التكلفة', benefits: 'تحقق المنافع', doc: 'الوثيقة', download: 'تحميل', noCost: 'لم تُدخل بعد', noBenefits: 'لم يُقَس بعد',
    all: 'الكل', late: 'تجاوزت المهلة', lateOne: 'تجاوزت المهلة', costAll: (x) => `كلفة المبادرات المعتمدة ${x} ريال.`, title: 'أين وصلت المبادرات',
    follow: 'بعد الاعتماد', reporting: (n, of) => `${n} من ${of}`, reportingL: 'تتابع تنفيذها', onTime: 'معالم في موعدها', verified: 'مراجعات أثر أكّدها الرعاة' }),
  imp: Object.freeze({ title: 'تحسّن المشاركين في المحاور الثلاثة', download: 'تنزيل', cohort: 'الدفعة' }),
  eyebrow: 'لوحة الجهة',
  hello: (name) => `أهلًا${name ? ` ${name}` : ''}`,
  cohort: 'الدفعة',
  allCohorts: 'كل الدفعات',
  cohortOption: (name, n) => `${name} (${n})`,
  // «لكل الجهة» على ما لا يُفصل للدفعة، حفاظًا على خصوصية المجموعات الصغيرة
  whole: 'لكل الجهة، لا للدفعة المختارة',
  kpi: Object.freeze({
    active: 'دخلوا هذا الأسبوع',
    stuck: 'متوقفون',
    approved: 'مبادرات معتمدة',
    progress: 'متوسط الإنجاز',
    of: (n) => `من ${n}`,
  }),
  aria: 'أهم الأرقام',
  backFrom: 'رجوع إلى لوحة الجهة',
  guide: 'الدليل', backTo: 'لوحة الجهة',
  // «اليوم»
  stuckTitle: 'من توقف ولماذا',
  stuckHint: 'كل من توقف من مشاركيك مرة واحدة، بسبب توقفه ومن عليه الخطوة التالية.',
  reason: 'السبب',
  groups: Object.freeze({ participant: 'الخطوة على المشارك', admin: 'ينتظرون إدارة البرنامج', expert: 'ينتظرون رد الخبير' }),
  // الهاتف: من خطوته على غيره سطر يُفتح بعدد كل جهة، وتذكير سبب واحد سطر، وأسبوع بلا طلب ولا متوقف جملة واحدة
  others: 'ينتظرون غيرك',
  othersOf: Object.freeze({ admin: 'إدارة البرنامج', expert: 'الخبير' }),
  oneReason: 'ذكّر سببًا واحدًا',
  calm: 'لا شيء مطلوب من جهتك الآن، ولا أحد متوقف.',
  since: (days) => (days == null ? '' : days === 0 ? 'منذ اليوم' : `منذ ${countAr(days, 'يوم', 'يومين', 'أيام', 'يومًا')}`),
  next: 'التالي',
  more: (n) => `اعرض الباقي (${n})`,
  capped: (shown, total) => `يظهر هنا أقدم ${shown} من ${total}.`,
  noneStuck: 'لا أحد متوقف الآن.',
  seats: (n) => countAr(n, 'مشارك واحد بانتظار قرار الرعاية', 'مشاركان بانتظار قرار الرعاية', 'مشاركين بانتظار قرار الرعاية', 'مشاركًا بانتظار قرار الرعاية'),
  seatsHint: 'بلغ العقد مقاعده أو خرجوا عن مدته؛ تواصل مع إدارة البرنامج لإضافة مقاعد.',
  mail: 'راسل إدارة البرنامج',
  maps: 'أين يقف مشاركوك في الرحلة',
  impactTable: 'جدول أثر البرنامج',
  f360Table: 'جدول تقييم 360',
  // راعٍ تنفيذي: الأرقام المجمّعة وحدها (permissions.list === false)
  sponsorTitle: 'ما حققته مبادرات جهتك',
  sponsorOpen: 'افتح الأثر والتقارير',
  sponsorNone: 'لا نتائج مقيسة لمبادرات جهتك بعد، وتظهر هنا حين يبدأ قياس منافعها.',
  aggregateNote: 'صلاحيتك أرقام مجمّعة عن مشاركي جهتك، بلا أسماء.',
  // «المبادرات» و«الأثر والتقارير»
  noInitiatives: 'لا مبادرات بعد. تظهر هنا حين يبدأ مشاركوك بطاقات مبادراتهم.',
  noInitiativesCohort: 'لا مبادرات في هذه الدفعة بعد.',
  indicators: 'المؤشرات',
  reports: 'التقارير',
  reportHint: 'تقرير مطبوع بأرقام هذه الصفحة وكل المشاركين في النطاق المختار.',
  reportNone: 'يُتاح تقرير الأثر حين يكتمل القياسان لعدد كافٍ من مشاركيك.',
  report: 'تقرير الجهة',
  reportCohort: 'تقرير الدفعة',
  impactReport: 'تقرير الأثر PDF',
  tracksNone: 'يظهر هنا مسار مشاركيك متى تحددت مستوياتهم.',
  // جهة بلا مشاركين أو بلا دفعة
  startTitle: 'ابدأ بدعوة موظفيك',
  startLead: 'لم ينضم أحد من جهتك بعد. شارك رابط التسجيل مع من رشحتهم، ويظهر كل من يسجل هنا فورًا.',
  startLeadNoLink: 'لم ينضم أحد من جهتك بعد. شارك رابط الدعوة الذي أرسلته لك إدارة البرنامج.',
  linkLabel: 'رابط تسجيل موظفيكم',
  copy: 'انسخ الرابط',
  copied: 'نُسخ الرابط',
  copyFailed: 'تعذّر النسخ. حدد الرابط وانسخه يدويًا.',
  startSteps: Object.freeze(['يسجل الموظف من الرابط ويكمل ملفه.', 'يجيب عن القياس المبدئي، وتعتمد إدارة البرنامج مستواه.', 'تتابع من هنا من توقف وأين وصل كل واحد، وتذكّره بخطوته.']),
  startNext: 'ماذا يحدث بعد ذلك',
  seatsFree: (n) => `لجهتك ${countAr(n, 'مقعد واحد', 'مقعدان', 'مقاعد', 'مقعدًا')}.`,
  seatsOf: (used, n) => `شُغل ${used} من ${countAr(n, 'مقعد واحد', 'مقعدين', 'مقاعد', 'مقعدًا')}.`,
  noCohortTitle: 'لا دفعة لجهتك بعد',
  noCohort: 'مشاركوك مسجلون، وتنشئ إدارة البرنامج دفعة جهتك وجدولها. تظهر نتائج الدفعة هنا بعد إنشائها.',
});
// صندوق الإدارة وسلّم الملكية (inbox-ladder.js، قرار المالك 2026-12-21): قسم «عند غيرك» ولماذا وصل البند الإدارة
export const INBOX_LADDER_AR = Object.freeze({
  title: 'عند غيرك',
  hint: 'لا تُعدّ فيما ينتظرك حتى تصل الإدارة، ولك أن تفتحها وتقرر فيها الآن.',
  by: Object.freeze({ reviewer: (n) => `عند المراجعين ${n}`, supervisor: (n) => `عند ${ROLE_AR.supervisor} ${n}` }),
  holder: Object.freeze({ reviewer: (name) => `عند ${name || 'المراجع'}`, supervisor: () => `عند ${ROLE_AR.supervisor}` }),
  overdue: 'تجاوز مهلته',
  /** @param {number | null} days أيام حتى يصل الإدارة، وnull لما لا يصعد بالمدة */
  reaches: (days) => (days == null ? 'بلا مهلة، فلا يصعد' : days <= 1 ? 'يصل الإدارة خلال يوم' : `يصل الإدارة بعد ${daysGenAr(days)}`),
  why: Object.freeze({ team: 'أُحيل إلى الإدارة', late: 'تجاوز ضعف مهلته', nobody: 'لا مشرف يغطيه', edited: `أعدّه أو عدّله ${ROLE_AR.supervisor}`, unread: 'تعذّر تحديد مراجعه' }),
  showAll: (n) => `اعرض الكل (${n})`,
  /** @param {string[]} kinds أنواع بلغت حد قراءتها */
  capped: (kinds) => `بلغ حد القراءة، فعدده أقل من الحقيقة: ${kinds.join('، ')}.`,
  kinds: 'نوع البند عند غيرك',
});
export const BACKLOG_AR = Object.freeze({
  title: 'طابور الخبراء',
  cols: Object.freeze({ expert: ROLE_AR.expert, open: `ينتظر ${TERM_AR.decision}ه`, oldest: 'أقدم بند', overdue: 'تجاوز المهلة' }),
  empty: 'لا شيء ينتظر الخبراء الآن.',
  failed: 'تعذّرت قراءة طابور الخبراء',
  def: `البنود التي تحبس مشاركًا وتنتظر قرار الخبير (${ITEM_KIND_AR.model_gate.name} و${ITEM_KIND_AR.capstone.name} و${ITEM_KIND_AR.final.name} وغيرها)، بعدّ نظرة المشرف نفسها، الأقدم أولًا.`,
});

// مقاعد الجهة ورعايتها في لوحة الإدارة (admin-app org-sponsor-view.js وOrgs.jsx): العقد المنتهي، والمقعد بالإلحاق ورعايته معلقة،
// وزر حسم طلبات الرعاية. الإلحاق في دفعة الجهة لا يعني قبول الرعاية: القرار صريح من الإدارة
export const ORG_SEATS_AR = Object.freeze({
  closedRoom: (n) => `${n} ${n === 1 ? 'مقعد لا يُمنح' : 'مقاعد لا تُمنح'} إلا بتمديد العقد أو استثناء`,
  full: 'لا مقاعد متاحة',
  /** «العقد ينتهي اليوم»، «العقد ينتهي بعد 12 يومًا» */
  ending: (left) => `العقد ينتهي ${left === 0 ? 'اليوم' : left === 1 ? 'غدًا' : left === 2 ? 'بعد يومين' : left <= 10 ? `بعد ${left} أيام` : `بعد ${left} يومًا`}`,
  endingNext: 'بعد نهايته ينتظر كل تسجيل جديد قرارك. مدّد العقد من ملف الجهة إن كان مستمرًا.',
  holdingPending: 'يشغل مقعدًا بإلحاقه في دفعة الجهة، ورعايته بانتظار القرار',
  holdingPendingCount: (n) => `منها ${n} ${n === 1 ? 'يشغل مقعدًا بإلحاقه في دفعة الجهة ورعايته' : 'يشغلون مقاعد بإلحاقهم في دفعة الجهة ورعايتهم'} بانتظار القرار`,
  awaitingDecision: 'بانتظار قرار الرعاية',
  decideRequests: (n) => `احسم طلبات الرعاية (${n})`,
});

// ملف الرحلة الموحد، المرحلة 2 (تصور 2026-12، اعتمده المالك): حالة كل بند ومرحلة في تبويب «الرحلة»، ومن اعتمدها أو
// تدخّل فيها وصفته ومتى. الحساب في journey-who.js، وهنا الكلمات وحدها. لا بريد يُعرض: الاسم والصفة فقط
export const JOURNEY_WHO_AR = Object.freeze({
  state: Object.freeze({ done: 'منجز', missing: 'ناقص', approved: 'معتمد', returned: 'معاد', submitted: 'بانتظار المراجعة' }),
  verb: Object.freeze({ approved: 'اعتمده', override: 'اعتمده يدويًا', returned: 'أعاده', missing: 'ألغى اعتماده', stage: 'اعتمدها' }),
  override: Object.freeze({ open: 'فتحها له', complete: 'اعتمد اكتمالها', skip: 'أعفاه منها', include: 'أضافها لرحلته', exclude: 'أزالها من رحلته' }),
  team: 'فريق البرنامج',
  /** «اعتمده فلان (الصفة) في 3 ديسمبر 2026» */
  by: (verb, who, date) => `${verb} ${who?.name || 'فريق البرنامج'}${who?.role ? ` (${who.role})` : ''}${date ? ` في ${date}` : ''}`,
  missing: (titles) => `ناقص: ${titles.join('، ')}`,
  reason: (t) => `السبب: ${t}`,
});

// ── سجل الرحلة في ملف المشارك للإدارة (ملف الرحلة الموحد، المرحلة 3، journey-ledger.js) ──
export const JOURNEY_LEDGER_AR = Object.freeze({
  title: 'سجل الرحلة',
  empty: 'لا أحداث في هذا الباب بعد',
  domain: Object.freeze({ all: 'الكل', card: 'البطاقة', doc: 'الوثيقة', book: 'كتاب القائد', stage: 'المراحل' }),
  open: 'فتح',
  actor: Object.freeze({ participant: 'المشارك', sponsor: 'راعي المبادرة', system: 'النظام' }),
  card: Object.freeze({ submit: 'سلّم بطاقة المبادرة', approved: 'اعتُمدت بطاقة المبادرة', returned: 'أُعيدت بطاقة المبادرة للتحسين', reassign: 'أُسندت مراجعة البطاقة إلى الفريق' }),
  doc: Object.freeze({
    submit: 'قدّم وثيقة المبادرة', resubmit: 'أعاد تقديم الوثيقة', return: 'أُعيدت الوثيقة للتحسين', accept: 'قُيّمت الوثيقة بالمعيار',
    approve: 'اعتُمدت الوثيقة', baseline: 'ثُبّت خط الأساس للوثيقة', baseline_assess: 'قُيّم خط الأساس', update: 'اعتُمد تحديث للوثيقة',
    update_kept: 'مقترح تحديث لم يُعتمد', 'sponsor-endorse': 'أيّد الراعي المبادرة', 'sponsor-decline': 'أعاد الراعي الوثيقة بملاحظات',
  }),
  docOther: (label) => `الوثيقة: ${label}`,
  version: (n) => `النسخة ${n}`,
  book: Object.freeze({
    untitled: 'نموذج من كتاب القائد', submitted: (t) => `سلّم «${t}»`, reviewed: (t) => `اعتُمد «${t}»`, returned: (t) => `أُعيد «${t}» للتحسين`,
  }),
  stage: Object.freeze({
    req: Object.freeze({ approved: (t) => `اعتُمد بند «${t}»`, returned: (t) => `أُعيد بند «${t}»`, missing: (t) => `أُلغي اعتماد بند «${t}»` }),
    override: (action, stage) => `${({ open: 'فُتحت له مرحلة', complete: 'اعتُمد اكتمال مرحلة', skip: 'أُعفي من مرحلة', include: 'أُضيفت لرحلته', exclude: 'أُزيلت من رحلته' })[action] || 'تدخّل في مرحلة'} «${stage}»`,
  }),
  milestone: Object.freeze({ assessment: 'سلّم القياس المبدئي', placement: 'اعتُمد مستواه', opened: 'بدأ رحلته بمستوى مبدئي', confirmed: 'ثبت مستواه في الأطر الثلاثة' }),
});

// لحظة حدث وقع تُعرض بتوقيت المشاهد، وهذا تلميحها بتوقيت الرياض إن اختلفت منطقته (admin-app/src/dates.js localMoment)
export const LOCAL_MOMENT_AR = Object.freeze({ riyadh: 'بتوقيت الرياض:' });

// وصف القائمة التي فُتح منها ملف المشارك في شريط التنقل (المرحلة 4 من ملف الرحلة الموحد، admin-app/src/review-queue.js openFromList)
export const PERSON_QUEUE_AR = Object.freeze({
  progress: 'تقدم الدفعات',
  stuck: (cohort) => (cohort ? `المتوقفون · ${cohort}` : 'المتوقفون'),
  pending: 'بانتظار الاعتماد',
  requests: 'طلبات الخبراء',
  track: (name) => (name ? `مسار ${name}` : 'أعضاء المسار'),
  changes: 'سجل التغييرات',
  capstones: 'المبادرات',
});

// مؤشر تقدم التنزيل في صفحة المبادرة (src/lib/brand/export-progress.js): سطر واحد يبقى بعد إغلاق القائمة، بنسبة حقيقية حين
// يُبنى الملف في المتصفح، وبشريط غير محدد ونص المرحلة حين يولّده الخادم (لا رقم مختلق)
export const EXPORT_PROGRESS_AR = Object.freeze({
  region: 'تقدم التنزيل',
  prepare: 'يُجهَّز الملف…',
  server: 'يُولَّد الملف على الخادم…',
  receive: 'يُستلم الملف…',
  browser: 'يُبنى الملف في المتصفح…',
  page: (n, of) => `صفحة ${n} من ${of}…`,
  open: 'تُفتح الوثيقة…',
  done: 'اكتمل التنزيل.',
  opened: 'فُتحت الوثيقة.',
  failed: 'تعذّر التنزيل.',
  pct: (n) => `${n}٪`,
  close: 'إخفاء',
  // البديل المصور ظاهر دائمًا (لا يُخفى أن الملف مرسوم): نصه غير قابل للبحث، وسبب تعذّر الخادم في السجل
  fallback: 'بُني الملف في المتصفح نسخةً مصورة لتعذّر مولّد الخادم الآن، فنصه غير قابل للبحث. أعد التحميل لاحقًا لنسخة نصية.',
  fallbackOff: 'بُني الملف في المتصفح نسخةً مصورة (مولّد الخادم غير مهيأ)، فنصه غير قابل للبحث.',
});

// اسم التنزيل في مؤشر التقدم الواحد (ExportProgress) في صفحة المبادرة
export const DL_LABEL_AR = Object.freeze({ final: 'الوثيقة النهائية', working: 'ملف العمل الكامل', institutional: 'الوثيقة المؤسسية' });

// ── تحكم الإدارة من تبويب «الرحلة» في ملف المشارك (ملف الرحلة الموحد، المرحلة 6، journey-controls.js) ──
export const JOURNEY_CONTROLS_AR = Object.freeze({
  title: 'التحكم في رحلته',
  hint: 'كل إجراء هنا بسبب مكتوب يُحفظ في السجل ولا يصل المشارك.',
  empty: 'لا شيء مفتوح يقبل التحكم الآن. المراحل تُفتح وتُعتمد ويُعفى منها من قائمة كل مرحلة، والنقل من «نقل إلى مرحلة».',
  reasonLabel: 'السبب (عشرة أحرف على الأقل)',
  reason: 'اكتب السبب (عشرة أحرف على الأقل)',
  badDate: 'اختر تاريخًا صحيحًا',
  past: 'الموعد الجديد بعد اليوم',
  notLater: 'الموعد الجديد بعد الموعد الحالي: التمديد لا يُرجع الموعد',
  tooFar: (n) => `لا يتجاوز التمديد ${n} يومًا من اليوم`,
  advisors: 'الخبراء',
  advisorAccepted: 'قبل الطلب. يُلغى من «طلبات الخبراء» أولًا ثم يُغيَّر',
  changeAdvisor: 'غيّر الخبير',
  card: 'بطاقة المبادرة بانتظار المراجعة',
  cardReassign: 'أسند مراجعتها إلى الفريق',
  judges: 'محكّمو اللجنة',
  releaseJudge: 'أعده إلى المجمع',
  assignJudge: 'أسند محكّمًا',
  dues: 'المواعيد',
  extend: 'مدّد الموعد',
  newDate: 'الموعد الجديد',
  kind: Object.freeze({ second: 'الرأي الثاني', panel: 'تحكيم اللجنة' }),
  status: Object.freeze({ open: 'بلا عرض', offered: 'معروض', unmatched: 'بلا مطابق', accepted: 'مقبول' }),
  noExpert: 'بلا خبير',
  dueOn: (d) => `موعده ${d}`,
  allowAdvisor: 'أسنده رغم أنه مرشده (تجاوز يُسجَّل بسببه)',
  done: 'حُفظ وسُجّل',
  ledger: Object.freeze({
    extend: (kind) => `مُدّد موعد ${({ change: 'طلب تعديل الوثيقة', second: 'الرأي الثاني', panel: 'تحكيم اللجنة' })[kind] || 'بند'}`,
    judge: (op) => (op === 'release' ? 'أُعيد محكّم إلى المجمع' : 'أُسند محكّم'),
    cardReassign: 'أُسندت مراجعة بطاقته إلى الفريق',
    advisor: 'غُيّر خبيره',
  }),
});

// ملف الرحلة الموحد، المرحلة 5 (journey-scope.js): صفة الفاعل بدل اسمه لمن لا يرى أسماء الفريق (الخبير لغيره، والمنسق للجميع)
export const JOURNEY_SCOPE_AR = Object.freeze({
  admin: 'الإدارة',
  team: 'فريق البرنامج',
  expert: (role) => role || 'فريق البرنامج',
  ledgerTitle: 'سجل الرحلة',
  ledgerShow: 'عرض سجل الرحلة',
  ledgerHide: 'إخفاء سجل الرحلة',
  ledgerLoading: 'جارٍ تحميل سجل الرحلة…',
});

// تمديد موعد المرحلة لمشارك واحد وتمديد طلب تعديل الوثيقة من «التحكم في رحلته» (20261215100000، due-extensions.js)
export const JOURNEY_DUE_EXT_AR = Object.freeze({
  kind: Object.freeze({ stage: 'المرحلة', change: 'طلب تعديل الوثيقة' }),
  extendStage: 'مدّد موعد المرحلة',
  extended: (d) => `ممدّد له إلى ${d}`,
  notStage: 'المرحلة ليست جارية له بموعد، فلا موعد يُمدّ',
  pending: 'تمديد موعد المرحلة يحتاج ترحيلًا لم يُطبَّق بعد على القاعدة',
  changeLocked: 'تمديد طلب التعديل يحتاج ترحيلًا لم يُطبَّق بعد على القاعدة',
  ledgerStage: (title) => `مُدّد موعد مرحلة «${title}»`,
});

// قارئ الفصول ومتابعتها في صفحة المبادرة (المرحلتان 4 و5، 2026-12-15): نصوص القارئ والقراءة والملاحظة من مصدر واحد.
// «علّمه مقروءًا» يكتب وقت القراءة وحده (mark_read في reviewSubmissionBy)، والملاحظة فعل منفصل لا يُستبدل بلا تأكيد
export const CHAPTER_READ_AR = Object.freeze({
  onlyChapter: 'القراءة وحدها والملاحظة وحدها لفصول وثيقة المبادرة، لا للبطاقة ولا للنماذج',
  read: 'اقرأ', readFull: 'اقرأ الوثيقة كاملة', close: 'أغلق القارئ',
  prev: 'السابق', next: 'التالي', nextUnread: 'التالي غير المقروء', noUnread: 'لا فصل غير مقروء',
  keysHint: 'التنقل: ← أو J للتالي، → أو K للسابق',
  counter: (n, m) => `قرأت ${n} من ${m}`,
  notStarted: 'لم يبدأ', missing: (n) => `${n} حقول ناقصة`, empty: 'لا إجابات في هذا الفصل بعد',
  loading: 'جارٍ تحضير الفصل…', failed: 'تعذّر عرض الفصل هنا، فافتح الوثيقة كاملة',
  markRead: 'علّمه مقروءًا', marked: 'عُلّم الفصل مقروءًا',
  note: 'ملاحظة', editNote: 'عدّل الملاحظة', saveNote: 'احفظ الملاحظة', cancel: 'إلغاء', saved: 'حُفظت ملاحظتك على الفصل',
  deleteNote: 'احذف الملاحظة', deleted: 'حُذفت الملاحظة',
  placeholder: 'ملاحظتك للمشارك على هذا الفصل',
  emptyText: 'اكتب الملاحظة أولًا، أو احذف الملاحظة القائمة بزرها',
  replaceAsk: (who) => `تحل الملاحظة الجديدة محل «${who}»، ولا تبقى السابقة عند المشارك. أتحفظ؟`,
  deleteAsk: (who) => `تُحذف «${who}» من فصل المشارك. أتحذفها؟`,
  yours: 'ملاحظتك', expert: (name) => (name ? `ملاحظة الخبير ${name}` : 'ملاحظة الخبير'), admin: 'ملاحظة الإدارة', team: 'الملاحظة على الفصل',
  at: (who, when) => (when ? `${who} في ${when}` : who),
  changedAt: (when) => `تغيّر بعد قراءتك${when ? ` في ${when}` : ''}`,
  since: (v, when) => `ما تغيّر منذ آخر نسخة مسلّمة قبل قراءتك${v ? ` (النسخة ${v}${when ? `، ${when}` : ''})` : ''}`,
  sinceNote: 'تقريبي: ما عُدّل بين تلك النسخة وقراءتك يظهر هنا تغييرًا أيضًا',
  sinceNone: 'لا نسخة مسلّمة قبل قراءتك يُقارن بها، فيظهر وقت التغيير وحده',
  sinceSame: 'لا فرق في حقول هذا الفصل عن تلك النسخة',
  sinceShow: 'اعرض ما تغيّر',
  // مسودات المشارك في قارئ الإدارة (تصور صفحة المبادرة، المرحلة ب، 2026-12-16): للقراءة وحدها، بلا ملاحظة ولا «قرأت»
  draft: 'مسودة لم تُرسل',
  draftChip: 'مسودة',
  draftEdited: 'آخر تعديل',
  draftReadOnly: 'للقراءة وحدها: لا ملاحظة ولا قراءة ولا تقييم على ما لم يُرسله المشارك',
  phases: (submitted, drafts) => `${submitted} مُرسلة${drafts ? ` · ${drafts} مسودة` : ''}`,
});

// سلسلة ملاحظات الفصل (صفحة المبادرة، المرحلة 7، قرار المالك 2026-12-15: المشارك يرد). الفريق يظهر للمشارك بصفته وحدها (doerAr)
export const CHAPTER_THREAD_AR = Object.freeze({
  title: 'الملاحظات',
  open: 'مفتوحة',
  resolved: 'تمت',
  resolve: 'علّمها «تمت»',
  reopen: 'أعد فتحها',
  reply: 'رد',
  replyPlaceholder: 'اكتب ردك على الملاحظة',
  send: 'أرسل',
  sending: 'لحظة…',
  you: 'أنت',
  participant: 'المشارك',
  tooLong: 'الرد أطول من المسموح (2000 حرف)',
  empty: 'اكتب ردك أولًا',
  closed: 'هذه الملاحظة تمت، فلا رد عليها',
  locked: 'وثيقتك عند المراجعة الآن، فلا رد حتى تعود إليك',
  unavailable: 'الرد على الملاحظات غير متاح الآن، حاول لاحقًا',
  notFound: 'الملاحظة غير موجودة',
  rateLimited: 'أرسلت ردودًا كثيرة في وقت قصير، انتظر قليلًا ثم أعد المحاولة',
  cancel: 'إلغاء',
  newNote: 'ملاحظة جديدة',
  awaiting: 'رد المشارك ينتظرك',
  // محايد: الملاحظة قد تكون من فريق البرنامج لا من المستشار
  notifySubject: (name) => `رد ${name || 'مشاركك'} على ملاحظة في فصل من وثيقة مبادرته`,
  notifyBody: (name, title) => `رد ${name || 'مشاركك'} على ملاحظة في فصل «${title || 'من وثيقة المبادرة'}». تجد الرد تحت الملاحظة حين تفتح تسليم هذا الفصل في المراجعات.`,
});

// الكتاب التفاعلي (اعتماد المالك 2026-12-24): التمييز والملاحظة وسؤال الخبير من موضعه، وصفحة الخبير «أسئلة من الكتاب»
export const BOOK_NOTES_AR = Object.freeze({
  menu: 'ما الذي تريده من هذا المقطع؟',
  mark: 'ميّز', unmark: 'أزل التمييز', note: 'اكتب ملاحظة', noteShort: 'ملاحظة', ask: 'اسأل خبيرك',
  hint: 'اضغط أي فقرة لتميّزها أو تكتب عليها أو تسأل خبيرك عنها.',
  noteTitle: 'ملاحظتك', notePh: 'اكتب ما تريد أن تتذكره من هذا المقطع', notePrivate: 'لك وحدك، لا يراها أحد غيرك.',
  save: 'احفظ الملاحظة', remove: 'احذفها', removeAsk: 'تُحذف هذه الملاحظة ولا تعود. متابعة؟',
  askTitle: 'سؤالك لخبيرك', askPh: 'اكتب سؤالك', send: 'أرسل السؤال', keep: 'احفظه لي فقط', whoReads: 'يقرؤه خبيرك مع هذا المقطع، ويتابعه فريق البرنامج.',
  starters: Object.freeze(['أعطني مثالًا من واقع عملي', 'كيف أطبق هذا في مبادرتي؟']),
  replied: 'رد خبيرك وصل', waitingTitle: 'سؤالك عند خبيرك', closedTitle: 'سؤالك وجوابه', yourQuestion: 'سؤالك', yourFollow: 'متابعتك', expert: 'خبيرك', byExpert: (name) => (name ? `${name}، خبيرك` : 'خبيرك'),
  gotIt: 'وصلني الجواب', follow: 'اسأل متابعة', followPh: 'ما الذي بقي غير واضح؟', sendFollow: 'أرسل المتابعة', session: 'اطلب جلسة', close: 'أغلق', askAgain: 'اسأل سؤالًا جديدًا', edit: 'عدّلها',
  title: 'ملاحظاتي', intro: 'كل ما ميّزته وكتبته وسألت عنه في كتابك', find: 'ابحث فيها', findPh: 'كلمة من ملاحظاتك', file: 'نزّلها ملفًا', filing: 'نجهّز الملف…',
  filter: Object.freeze({ all: 'الكل', ask: 'أسئلتي', note: 'ملاحظات', mark: 'مميّز' }),
  state: Object.freeze({ new: 'رد جديد', open: 'بانتظار الرد', answered: 'أجابك خبيرك', closed: 'وصلك الجواب', mine: 'لك وحدك' }),
  openPlace: 'افتح موضعه في الكتاب', lost: 'تغيّر نص هذا الموضع في الكتاب، وبقي ما كتبته كما هو.', goneChapter: 'هذا الباب لم يعد في كتابك، وبقي ما كتبته كما هو.',
  none: 'لم تكتب في كتابك بعد', noneHint: 'افتح أي باب واضغط فقرة: تميّزها، أو تكتب عليها، أو تسأل خبيرك عنها.', noneFound: 'لا شيء بهذه الكلمة.', pick: 'اختر واحدة لتقرأها كاملة.', back: 'كتابي',
  marked: 'مُيّز المقطع', unmarked: 'أُزيل التمييز', saved: 'حُفظت ملاحظتك', removed: 'حُذفت', sent: 'وصل سؤالك إلى خبيرك', closedOk: 'أُغلق السؤال، ويبقى جوابه في ملاحظاتك',
  mailSubject: 'وصل رد خبيرك على سؤالك من الكتاب', mailText: (name, title) => `أجاب ${name || 'خبيرك'} عن سؤالك في باب «${title}». تجد الجواب بجانب المقطع في كتابك.`, mailButton: 'اقرأ الجواب',
  xpSubject: (name) => `سؤال من الكتاب: ${name || 'أحد مشاركيك'}`, xpText: (name, title) => `سأل ${name || 'أحد مشاركيك'} عن مقطع في باب «${title}»، وينتظر جوابك.`, xpButton: 'افتح السؤال',
  error: Object.freeze({
    empty: 'اكتب النص أولًا', tooLong: 'النص أطول من المسموح', anchor: 'اختر المقطع من الكتاب مرة أخرى', unavailable: 'الملاحظات والأسئلة غير متاحة الآن', busy: 'تعذّر الحفظ الآن، حاول بعد قليل',
    notFound: 'لم نجد هذا البند', closed: 'هذا السؤال مغلق. اسأل سؤالًا جديدًا من موضعه', waiting: 'سؤالك عند خبيرك. تكتب متابعتك بعد أن يصلك رده',
    tooManyOpen: 'لديك عشرة أسئلة تنتظر الرد. أرسل الجديد بعد أن يصلك رد على أحدها', rate: 'أرسلت رسائل كثيرة في وقت قصير، انتظر قليلًا', cap: 'بلغت الحد الأعلى من الملاحظات. احذف ما لا تحتاجه منها',
    noExpert: 'لم يُعيَّن خبيرك بعد. احفظ سؤالك لك، وأرسله حين يُعيَّن', chapter: 'هذا الباب ليس في كتابك',
  }),
  // صفحة الخبير
  xp: Object.freeze({
    title: 'أسئلة من الكتاب', waiting: 'بانتظار ردك', answered: 'أجبت', none: 'لا أسئلة تنتظر ردك', noneAnswered: 'لم تجب عن سؤال بعد',
    lead: (n, since) => `${countAr(n, 'سؤال واحد ينتظر', 'سؤالان ينتظران', 'أسئلة تنتظر', 'سؤالًا تنتظر')} ردك${since ? `، ${n > 1 ? 'أقدمها ' : ''}${since}` : ''}`,
    from: (chapter) => `من باب ${chapter}`, question: 'السؤال', followed: 'متابعته', you: 'ردك', other: 'رد خبير آخر', replyPh: 'اكتب ردك', send: 'أرسل الرد', whole: 'اقرأ الموضع كاملًا', fold: 'أخفِ الموضع', more: 'أضف إلى ردك', loading: 'نفتح الموضع…', noPlace: 'تغيّر هذا الموضع في الكتاب. المقطع الذي سُئل عنه محفوظ كما هو.',
    all: (n) => `اعرضها كلها (${n})`, loadFailed: 'تعذّر عرض أسئلة الكتاب.', leave: 'في الصفحة رد لم يُرسل. الخروج يتركه.', leaveOk: 'اخرج بلا إرسال', stay: 'ابقَ',
    invite: 'ادعُ إلى جلسة', inviteText: 'أقترح أن نناقش هذا في جلسة قصيرة. اطلب موعدها من زر «اطلب جلسة» تحت هذا الرد.', sent: 'وصل ردك إلى صاحب السؤال', open: 'اقرأ ورد', closed: 'أغلق صاحب السؤال هذا السؤال', pick: 'اختر سؤالًا لتقرأه وترد عليه.',
  }),
});

// المرحلة 6 من صفحة المبادرة: خطوات «مسار المبادرة» تفاعلية. اللوح يعرض التفاصيل ويقود إلى الإجراء القائم في الصفحة نفسها، ولا يكرره
export const STEP_PANEL_AR = Object.freeze({
  close: 'أغلق التفاصيل',
  who: 'من',
  when: 'متى',
  method: 'الطريقة',
  note: 'ملاحظة',
  waiting: 'ينتظر الفعل من',
  waitingDays: (n) => (n === 0 ? 'منذ اليوم' : n === 1 ? 'منذ يوم' : n === 2 ? 'منذ يومين' : `منذ ${n} ${n <= 10 ? 'أيام' : 'يومًا'}`),
  sla: (s) => `المدة المعتادة: ${s}`,
  cardStatus: 'حال البطاقة',
  cardDecided: 'القرار',
  cardDecidedAt: 'تاريخ القرار',
  cardSubmittedAt: 'سُلّمت',
  over: 'تجاوزت المهلة',
  expires: 'تنتهي مهلة الرابط',
  cardWindowOpen: 'تأخرت عند المستشار أكثر من يومي عمل، فإعادة إسنادها لفريق البرنامج متاحة في لوحة القرار.',
  cardWindowClosed: 'إعادة الإسناد لفريق البرنامج تُتاح بعد تأخرها يومي عمل عند المستشار.',
  chaptersK: 'الفصول المطلوبة',
  chapters: (done, total) => `مكتمل ${done} من ${total}`,
  unreadK: 'تغيّر بعد آخر قراءة',
  unread: (n) => `${n}`,
  versionsK: 'فصول تغيّرت منذ النسخة السابقة',
  versions: (n) => `${n}`,
  scoreK: 'التقييم',
  score: (n) => `${n} من 100`,
  sponsorState: 'حال الراعي',
  invited: 'دُعي',
  noDetail: 'لا تفاصيل أخرى لهذه الخطوة بعد.',
  viewOnly: 'صلاحيتك عرض فقط، فلا تظهر لك أزرار القرار.',
  act: Object.freeze({
    card: 'افتح البطاقة للقرار',
    chapters: 'اقرأ أول فصل غير مقروء',
    chaptersAny: 'اقرأ الفصول',
    decision: 'إلى لوحة القرار',
    sponsor: 'إلى تأييد الراعي',
  }),
});

// صحة المنصة (ops-health.js): عدد من يمسهم عطل المشرف الافتراضي، و«ردود بلا مستلم» في 30 يومًا
export const FALLBACK_ALARM_AR = Object.freeze({
  affects: (n) => `، ويمس ${countAr(n, 'مشاركًا واحدًا', 'مشاركَين', 'مشاركين', 'مشاركًا')}`,
  unrouted: (n) => `${countAr(n, 'رد واحد', 'ردّان', 'ردود', 'ردًا')} بلا مستلم في آخر 30 يومًا: ردود مشاركين على ملاحظات الفصول لم يصل إشعارها أحدًا`,
  unroutedHint: 'عيّن مستشارًا لدفعاتهم أو اضبط المشرف الافتراضي، وراجع ملاحظات الفصول المفتوحة من ملف المشارك',
});

// ── النسخة والدفعة: كيف يصل تعديل البرنامج إلى دفعة قائمة (نص واحد لكل شاشة)، ولماذا تبقى دفعة على نسختها عند النشر ──
export const VERSION_FLOW_AR = Object.freeze({
  draft: 'ما تحرره هنا مسودة. عند نشر نسخة تنتقل إليها كل دفعة غير مثبّتة تلقائيًا إن كان التعديل آمنًا، ومنها الجارية. وما فيه خلاف، أو يغيّر سبرنتات دفعة بدأت أو معالمها أو قواعد تقييمها، ينتظر مراجعتك من ملفها.',
  cohort: 'عند نشر نسخة أحدث تنتقل إليها الدفعة تلقائيًا إن كان التعديل آمنًا، وما فيه خلاف ينتظر مراجعتك. ولإبقائها على نسختها فعّل «ثبّت هذه الدفعة» من ملفها.',
  marks: 'المعالم جزء من نسخة البرنامج: تعديلها لا يصل دفعة قائمة حتى تنشر نسخة.',
  rules: 'قواعد التقييم جزء من نسخة البرنامج: لا تصل دفعة قائمة حتى تنشر نسخة، والدفعة التي بدأت لا تنتقل إليها إلا بقرار المدير الأعلى وسبب مكتوب. أما من يعتمد التقييم فيسري فورًا.',
  rulesCohort: (name, n) => `هذه مسودة البرنامج، ودفعة «${name}» على قواعد نسختها${n ? ` (النسخة ${n})` : ''}.`,
  rulesSaved: 'تصل الدفعات حين تنشر نسخة من البرنامج',
});
export const VERSION_LOCK_AR = Object.freeze({
  title: 'ثبّت هذه الدفعة',
  on: 'مثبّتة: لا تنتقل إلى نسخة أحدث إلا إذا رقّيتها من هنا.',
  off: 'تتلقى التحديث الآمن تلقائيًا عند نشر نسخة، وما فيه خلاف ينتظر مراجعتك.',
  lock: 'ثبّتها على نسختها', unlock: 'ألغِ تثبيت الدفعة',
  askLock: (name) => `تثبيت «${name}» على نسختها؟ لن تنتقل إلى نسخة أحدث إلا إذا رقّيتها من ملفها.`,
  askUnlock: (name) => `إلغاء تثبيت «${name}»؟ ستتلقى التحديث الآمن تلقائيًا عند نشر نسخة.`,
  locked: 'ثُبّتت الدفعة على نسختها', unlocked: 'تتلقى الدفعة التحديث الآمن من جديد',
  chip: 'مثبّتة',
  notReady: 'يلزم تطبيق ترحيل القاعدة قبل تثبيت الدفعة',
});
export const VERSION_HOLD_AR = Object.freeze({
  locked: 'ثبّتها المدير على نسختها: لا تنتقل إلا من ملفها',
  rules: 'بدأت، والتعديل يغيّر قواعد التقييم: لا تنتقل إلا بقرار المدير الأعلى وسبب مكتوب من ملفها',
  marks: 'بدأت، والتعديل يغيّر معالمها أو مواعيدها أو أوزانها: راجع أثره ثم رقِّها من ملفها',
  rulesSuper: (name) => `قواعد التقييم تتغير على دفعة بدأت${name ? ` (${name})` : ''}، فهذا قرار المدير الأعلى وحده بسبب مكتوب`,
  rulesReason: (min) => `اكتب سبب تغيير قواعد التقييم على دفعة بدأت (${min} أحرف على الأقل)`,
  ask: (min) => `التعديل يغيّر قواعد التقييم على دفعة بدأت. اكتب السبب (${min} أحرف على الأقل)، ويُحفظ في السجل:`,
  askShort: ' السبب أقصر من المطلوب.', askOk: 'تابع بالسبب', askCancelled: 'لم يتغير شيء: يلزم سبب مكتوب.',
});

// ── المعيار مصدرًا واحدًا (الخيار أ، 2026-12-16): القفل بعد أول تقييم، ومعاينة المحرر، وصندوق معيار الفصل في القارئ ──
export const RUBRIC_ONE_AR = Object.freeze({
  locked: 'مقفل بعد أول تقييم',
  lockedHint: (min) => `قُيِّم عضو في الدفعة، فلا يتغير المعيار إلا بسبب مكتوب (${min} أحرف على الأقل) يُحفظ في السجل مع بصمتي المعيار قبله وبعده`,
  ask: (min) => `المعيار مقفل بعد أول تقييم. اكتب سبب التغيير (${min} أحرف على الأقل)، ويُحفظ في السجل:`,
  askShort: ' السبب أقصر من المطلوب.',
  askOk: 'احفظ بالسبب',
  askCancelled: 'لم يُحفظ: يلزم سبب مكتوب لتغيير المعيار المقفل.',
  general: 'عام',
  dimRequired: 'اختر الإطار',
  previewTitle: 'أثر التعديل قبل الحفظ',
  previewNone: 'لا يتغير شيء في المعيار',
  added: 'يُضاف', removed: 'يُحذف', changed: 'يتغير',
  chaptersOf: (dim) => `فصول ${dim}`,
  weightsTitle: 'أوزان الدرجة',
  noPriority: 'بلا أولوية',
  priorityOf: (dim) => `أولوية ${dim} (×2)`,
  readerBox: 'معيار هذا الفصل لمستواه',
  feedsInto: (dim) => `يدخل في: بُعد ${dim} من التقييم الختامي`,
  current: (n, max) => `الدرجة الحالية ${n} من ${max}`,
  notAssessed: 'لم يُقيَّم بعد',
  // الخبير لا يرى درجات سابقة قبل حفظ قراره (قرار المالك: تقييم مستقل)، فسطر حالته الصادق هذا لا «لم يُقيَّم»
  afterSave: 'تقييمك يظهر بعد الحفظ',
  // الترقية التلقائية لا تغيّر معيار دفعة مقفلة: تبقى للمدير بمعاينته وسببه
  lockedHeld: 'المعيار مقفل بعد أول تقييم: رقِّها من ملفها بسبب مكتوب',
  // درجة قرار رسمي بمعيار سابق لا تُنسب إلى معيار تغيّر بعده
  priorRubric: 'قُيِّم بمعيار سابق',
});

// مساحة عمل المبادرة على الحاسوب (صفحة المبادرة، المرحلة هـ): ثلاث مناطق، القائمة والمبادرة وقارئ الفصل
export const CAP_WS_AR = Object.freeze({
  list: 'قائمة المبادرات', initiative: 'المبادرة المفتوحة', reader: 'قارئ الفصل',
  openList: 'المبادرات', closeList: 'أغلق المبادرات',
  shown: (n) => `${n} في هذه الصفحة`, pickChapter: 'اختر فصلًا من «الفصول» لقراءته هنا',
  keys: 'J أو ← للتالية، K أو → للسابقة، Esc يغلق القارئ',
});

// حالة معيار التقييم في لوحة الفجوات (تصور لوحة الفجوات، المرحلة 2): مصدر الكلمات الواحد لـ criterionStatus (capstone.js).
// البنية تثبت الفجوة ولا تثبت الجودة، فاكتمال البنية وحده «مستوفى شكليًا» لا «مكتمل»
export const CRITERION_STATUS_AR = Object.freeze({
  complete: 'مكتمل', partial: 'جزئي', gap: 'فجوة', formal: 'مستوفى شكليًا، يحتاج حكمًا',
  unassessed: 'لم يُقيَّم', draft_hidden: 'مسودة غير معروضة',
});
export const CRITERION_BASIS_AR = Object.freeze({
  score: 'درجة التقييم', own: 'تقييمك', ai: 'تقدير آلي', structure: 'البنية وحدها', none: 'لا إشارة بعد', draft: 'فصول لم تُسلَّم',
});
// لوحة حالة الفصول في صفحة المبادرة للإدارة (تصور لوحة الفجوات، المرحلة 1): الخلاصة والشارة وما ينقص نصًا لا تلميحًا
// لوحة الفجوات (تصور لوحة الفجوات م4-م6): الخبير والإدارة والتقرير الإداري بكلمات واحدة. الحالة بأيقونة ونص، لا بلون وحده
export const GAP_PANEL_AR = Object.freeze({
  title: 'المعايير والفجوات',
  // عنوان إطار الوثيقة (DocFrame) لقارئ الشاشة، وأسطر رأس تقرير الفجوات
  frameTitle: 'وثيقة المبادرة',
  reportRows: Object.freeze({ initiative: 'المبادرة', leader: 'القائد', org: 'الجهة', date: 'التاريخ' }),
  tally: (t) => [`${t.complete || 0} مكتمل`, `${t.partial || 0} جزئي`, `${t.gap || 0} فجوة`, `${t.unassessed || 0} لم يُقيَّم`,
    ...(t.formal ? [`${t.formal} مستوفى شكليًا`] : []), ...(t.draft_hidden ? [`${t.draft_hidden} مسودة`] : [])].join(' · '),
  gapsOnly: 'الفجوات فقط',
  noGaps: 'لا فجوة ظاهرة في المعايير.',
  basis: (b) => `الأساس: ${b}`,
  jump: (sec, field) => `انتقل إلى ${field ? `«${field}» في ` : ''}${sec}`,
  icon: Object.freeze({ complete: '✓', partial: '◐', gap: '✕', formal: '◇', unassessed: '○', draft_hidden: '✎' }),
  levels: 'المستويات',
  ownNow: (n, m) => `تقييمك الحالي: ${n} من ${m}`,
  jumpCheck: (sec) => `انتقل إلى فصل ${sec} لإصلاح الفحص`,
  // طي متابعة الفصل في لوحة الفصول حين تكون قفزتا العنوان والشارة خارجه (لا عنصر تفاعلي داخل summary)
  follow: 'المتابعة',
  howToRead: 'كيف تُقرأ الحالة',
  docView: 'الوثيقة',
  docHide: 'أخفِ الوثيقة',
  inspect: 'فحص',
  inspectTitle: 'فحص الوثيقة: الوثيقة والفجوات',
  inspectClose: 'أغلق الفحص',
  rendering: 'تُجهَّز الوثيقة…',
  // الوثيقة بجوار نموذج المستقل (رأي ثانٍ، لجنة): تبويبان في الجوال
  splitTabs: [['doc', 'الوثيقة'], ['form', 'التقييم']],
  noCriteria: 'لا معيار مرتبط بفصول هذه الوثيقة بعد.',
  report: 'تقرير الفجوات (صفحة واحدة)',
  reportTitle: 'تقرير الفجوات',
  reportEyebrow: 'للإدارة · صفحة واحدة',
  reportSub: 'كل إطار ومعاييره وحالتها وما ينقصها، من مصدر الحالة نفسه الذي يراه الخبير',
  reportCols: Object.freeze(['المعيار', 'الحالة', 'الأساس', 'الفجوات']),
  reportNone: '—',
  reportAt: (d) => `أُعدّ في ${d}`,
});
export const CHAPTER_BOARD_AR = Object.freeze({
  done: (n, m) => `${n} من ${m} مكتملة`, writing: (n) => `${n} قيد الكتابة`, empty: (n) => `${n} لم يبدأ`,
  note: (n) => `${n} فيه ملاحظة`, check: (n) => `${n} فيه فحص`, missing: (n) => `${n} حقول ناقصة إجمالًا`,
  missingOf: (names) => `ينقصه: ${names}`, checkLine: 'فحص', optional: 'اختياري',
});

// «كيف تُقرأ» في صفحات الإدارة (admin-app/src/HowToRead.jsx): الأدلة والشروح الطويلة مطوية في إفصاح واحد لكل صفحة
export const HOW_TO_READ_AR = Object.freeze({
  summary: 'كيف تُقرأ',
  levelCard: 'الرقم الكبير مؤشر البُعد من 100، ويُحسب من الممارسة والمواقف والمعرفة. العلامتان على الخط حدّا المستوى المتوسط ثم الاحترافي',
  lab: 'المختبر قسم مستقل في تطبيق القادة: أدوات عمل ومواقف محاكاة تُصحح فورًا وتمنح نقاطًا عند الإتقان. يراه من تفتحه له هنا، جهةً أو شخصًا، كله أو أداة منه. والأداة التي تجعلها «لكل المعتمدين» تظهر أيضًا لكل من اعتُمد مستواه في إطارها.',
});

// ── العدد والمعدود للوحدة بأي اسم ──
// «سبرنت» و«دورة» وأي اسم يكتبه المدير: المفرد كما هو، والمؤنث بتاء مربوطة، فلا يُكتب جمع لا يُعرف
export const unitFem = (u) => /ة$/.test(String(u || '').trim());
const PLURAL = { 'سبرنت': 'سبرنتات', 'دورة': 'دورات', 'محطة': 'محطات', 'وحدة': 'وحدات', 'مرحلة': 'مراحل', 'جولة': 'جولات' };
export const unitPlural = (u) => PLURAL[u] || (unitFem(u) ? u.replace(/ة$/, 'ات') : u);
export function unitCount(n, u) {
  const f = unitFem(u);
  if (n === 1) return `${u} ${f ? 'واحدة' : 'واحد'}`;
  if (n === 2) return f ? `${u.replace(/ة$/, 'ت')}ان` : `${u}ان`;
  return n <= 10 ? `${n} ${unitPlural(u)}` : `${n} ${u}`;
}

// ── النقل إلى دفعة جهة ليس منها (تصور ربط الدفعة بالجهة): سؤال واحد لكل المحددين، في رد الخادم (programs.ts) ونافذة اللوحة ──
/** @typedef {{ name?: string, cohort?: string, joining?: number, total?: number, none?: number, from?: { name: string, n: number }[], need?: number, room?: number, sponsored?: number, requests?: number, term?: string|null }} OrgMove */
/** @param {OrgMove} [o] */
export function orgMoveQuestion(o = {}) {
  const n = Number(o.joining) || 0, all = Number(o.total) || n;
  const who = n === 1 && all === 1 ? 'والمشارك ليس منها. تنتقل جهته إليها مع الدفعة؟'
    : n === 1 ? `وواحد من ${all} ليس منها. تنتقل جهته إليها مع الدفعة؟`
      : n === 2 && all === 2 ? 'والمشاركان ليسا منها. تنتقل جهتهما إليها مع الدفعة؟'
      : `و${n === all ? participantsAr(n) : `${n} من ${all}`} ليسوا منها. تنتقل جهتهم إليها مع الدفعة؟`;
  return `دفعة «${o.cohort || ''}» لجهة «${o.name || ''}»، ${who}`;
}
/** ما يحدث معه، ولا يُذكر إلا ما ينطبق @param {OrgMove} [o] @returns {string[]} */
export function orgMoveLines(o = {}) {
  const one = Number(o.joining) === 1, to = `«${o.name || ''}»`;
  const from = [...(o.from || []).map((x) => `${x.n} من «${x.name}»`), ...(o.none ? [`${o.none} بلا جهة`] : [])];
  return [
    from.length ? `${one ? 'جهته' : 'جهتهم'} الآن: ${from.join('، ')}.` : '',
    `${one ? 'يراه' : 'يراهم'} مسؤول ${to} وما ${one ? 'أنجزه' : 'أنجزوه'}${o.from?.length ? `، ولا ${one ? 'يراه' : 'يراهم'} مسؤول ${one ? 'جهته السابقة' : 'جهاتهم السابقة'}` : ''}.`,
    o.need ? `المقاعد: المطلوب ${o.need} والمتاح في عقد ${to} ${o.room}.` : '',
    o.sponsored ? `تُسحب رعاية الجهة السابقة عن ${participantsAr(o.sponsored)}.` : '',
    o.requests ? 'يُغلق طلب الرعاية المعلق السابق، بلا بريد.' : '',
    o.term ? `عقد ${to} ${o.term === 'before' ? 'لم يبدأ' : 'انتهت مدته'}: ${one ? 'رعايته تنتظر' : 'رعايتهم تنتظر'} قرارك في الطلبات.` : '',
  ].filter(Boolean);
}

export const heldAr = (n) => (n === 1 ? 'رعايته تنتظر قرارك في الطلبات' : `رعاية ${participantsAr(n)} تنتظر قرارك في الطلبات`);
/** نتيجة النقل إلى دفعة، ومعه جهة من لم يكن منها @param {{ enrolled?: number, joined_org?: number }} r @param {string} cohort */
export function enrollResult(r, cohort) {
  const n = Number(r.enrolled) || 0, j = Number(r.joined_org) || 0;
  return `نُقل ${participantsAr(n)} إلى دفعة «${cohort}»${!j ? '' : j < n ? `، وانتقلت معها جهة ${participantsAr(j)}` : n === 1 ? ' ومعه جهته' : ' ومعهم جهتهم'}`;
}

/** نتيجة نقل الجهة كما وقعت: من دخل دفعتها ومن بقي ولماذا
 * @param {{ moved?: number, organization?: string|null, result?: { joined: number, stayed: number, held?: number, reasons: Record<string, number> } }} [r]
 * @param {Record<string, string>} [reasons] @returns {{ text: string, lines: string[] }} */
export function orgResult(r = {}, reasons = {}) {
  const n = Number(r.moved) || 0;
  // خادم سابق لا يسمي الجهة: العدد وحده
  if (r.organization === undefined) return { text: `نُقل ${participantsAr(n)}.`, lines: [] };
  if (!r.organization) return { text: `فُك ارتباط ${participantsAr(n)} ${n === 1 ? 'بجهته' : 'بجهاتهم'}.`, lines: [] };
  const { joined = 0, stayed = 0, held = 0, reasons: why = {} } = r.result || {};
  const head = `نُقلت جهة ${participantsAr(n)} إلى «${r.organization}».`;
  const waits = held ? [heldAr(held)] : [];
  if (n === 1) return { text: joined ? `${head} دخل دفعتها.` : stayed ? `${head} لم يدخل دفعتها:` : head, lines: [...Object.keys(why).map((k) => reasons[k] || k), ...waits] };
  const text = [head, joined ? `في دفعتها الآن ${joined}${stayed ? '،' : '.'}` : '', stayed ? `${joined ? 'وبقي' : 'لم يدخل دفعتها'} ${stayed}${joined ? ' خارجها' : ''}:` : ''].filter(Boolean).join(' ');
  return { text, lines: [...Object.entries(why).map(([k, x]) => (stayed === 1 ? reasons[k] || k : `${x}: ${reasons[k] || k}`)), ...waits] };
}

// ── الانتقال إلى برنامج جديد بعد إنهاء السابق (initiative-archive.ts، ونافذة النقل في اللوحة cohort-guard.js) ──
export const INITIATIVE_MOVE_AR = Object.freeze({
  finished: (n) => (n === 1 ? 'مشارك واحد من المنقولين اعتُمد تقييمه الختامي في برنامجه السابق وله مبادرة. نتيجته باقية، وشهادته إن صدرت.'
    : `${participantsAr(n)} من المنقولين اعتُمد تقييمهم الختامي في برنامجهم السابق ولهم مبادرات. نتائجهم باقية، وما صدر من شهاداتهم.`),
  choose: 'حدد: مبادرة جديدة أم الوثيقة نفسها.',
  fresh: 'مبادرة جديدة في البرنامج الجديد (موصى به)',
  freshHelp: 'تُؤرشف السابقة كاملة، ويظهر اسمها ودرجتها في ملفه، وتبقى في أثر جهته إن كانت معتمدة. أزل التحديد لتستمر الوثيقة نفسها.',
  ok: 'انقلهم',
  failed: (n) => `تم النقل، ولم تكتمل أرشفة المبادرة السابقة لـ${participantsAr(n)}. لم يُفقد منها شيء، وأُبلغ فريق التشغيل.`,
  restarted: 'بدأ برنامجًا جديدًا',
  statusFailed: (n) => `تم النقل، وبقيت حالة ${participantsAr(n)} «أنهى البرنامج». غيّرها إلى «في البرنامج» من ملفه.`,
  previous: 'مبادرات سابقة',
  previousTag: 'سابقة',
  untitled: 'بلا اسم',
  approvedOn: (d) => `اعتُمدت ${d}`,
  notApproved: 'لم تُعتمد وثيقتها',
  score: (s) => `الدرجة ${s}`,
});
// ── أكثر من شهادة للمشارك (برنامج بعد برنامج) ──
export const CERTS_AR = Object.freeze({ others: 'شهاداتك الأخرى', show: 'اعرضها' });
