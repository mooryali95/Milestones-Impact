// ════════════════════════════════════════════════════════════════
// الإعدادات العامة: مخزن واحد لكل قيمة يضبطها المالك من اللوحة (leaders.app_settings)
// ════════════════════════════════════════════════════════════════
// قاعدة المالك (2026-11-11): كل قيمة يضبطها المالك (حدود تقييم 360 ومهله وتذكيراته وسلمه، وحدود زمن
// الإجابة في مراجعة القياس) إعداد ديناميكي بقيمة افتراضية معقولة يحررها المدير من اللوحة، ومصدره هنا وحده.
// دالة نقية بلا قاعدة ولا Deno: الخادم يقرأ بها المخزن (settings.ts)، واللوحة ترسم محررها من SETTINGS نفسه،
// والوحدات المستهلكة (answer-review.js وfeedback360.js) تأخذ قيمها الافتراضية من DEFAULTS هنا.
// كل مجموعة صف واحد في المخزن (key = اسم المجموعة، value = ما حُرِّر منها). ما لم يُحرَّر يبقى على افتراضيه.

import { VISIBILITY, VISIBILITY_KEYS, visibilityLabel } from './visibility.js';
import { DEFAULT_PRESET, DIGEST_HOUR_RIYADH, PRESETS, rowError } from '../_shared/notify-routing.js';
import { cleanRanges } from './blackout.js';
import { DQ_DEFAULTS, DQ_MODES } from './decision-queue.js';
import { alertRowError, compactAlerts } from './participant-alerts.js';
import { NEVER_LOGGED_MAX, NUDGE_GAP_DAYS } from './nudge.js';

const int = (d, min, max, label_ar, hint_ar = '') => ({ type: 'int', default: d, min, max, label_ar, hint_ar });
const num = (d, min, max, step, label_ar, hint_ar = '') => ({ type: 'number', default: d, min, max, step, label_ar, hint_ar });

export const SETTINGS = {
  // الميزات قيد البناء (تصور مفاتيح الميزات، اعتمده المالك 2026-11-16): ما يُطفأ هنا يختفي عن كل من ليس مديرًا ويرفضه الخادم
  // (features.js)، ويبقى للمدير يبنيه. مطفأة افتراضيًا: مخزن غائب أو تالف لا يُظهر ميزة. لا يُحذف بها بيان، فإظهارها يعيد ما كان.
  // ومفتاح 360 هو feedback360.enabled نفسه، فلكل ميزة مفتاح واحد. ولا يمس المفتاح الدرجة: وزن كاتون مستقل (final.js وcontinuous.js)
  features: {
    title_ar: 'الميزات قيد البناء',
    note_ar: 'ما يُطفأ هنا يختفي عن المشاركين والخبراء ومسؤولي الجهات والمقيّمين والبريد، ويبقى للمدير يعمل عليه. لا يُحذف أي بيان.',
    fields: {
      hall: { type: 'bool', default: false, label_ar: 'القاعة الحية ظاهرة للمستخدمين', hint_ar: 'مطفأة: لا يدخلها مشارك ولا يفتحها خبير ولا مدير، وتخلو منها رسائل الورش (الحضور برمز QR)، وتتوقف معها إجابة جمل «كاتون» داخلها.' },
      tools: { type: 'bool', default: false, label_ar: 'صفحات الأدوات ظاهرة للمشاركين', hint_ar: 'شرح الأداة من الحقل في وثيقة المبادرة، وملحق الأدوات للدفعات المفعّل لها. لا يُفعَّل قبل نشر أداة واحدة على الأقل بشروط النشر الثلاثة.' },
      katon: { type: 'bool', default: false, label_ar: 'كاتون ظاهر للمستخدمين', hint_ar: 'شاشة «كاتون» المستقلة. الإجابة داخل القاعة يحكمها مفتاح القاعة، ووزن كاتون في التقييم لا يتغير بهذا المفتاح.' },
    },
  },
  // حلقة الالتزام بعد الورشة (تصور المرحلة 3 §5.2): مفعّلة افتراضيًا، وإطفاؤها خطة التراجع (§7). لا تمس الرحلة ولا التقدم
  commitments: {
    title_ar: 'الالتزام بعد الورشة',
    note_ar: 'سؤال واحد بعد تسجيل الحضور عن شيء يطبقه المشارك خلال أسبوعين، ثم تذكير واحد بمراجعته. لا يحبس مرحلة ولا يدخل نسبة التقدم.',
    fields: {
      enabled: { type: 'bool', default: true, label_ar: 'سؤال الالتزام بعد الورشة ظاهر للمشاركين', hint_ar: 'مطفأ: يختفي السؤال والمراجعة وتذكيرها، ويبقى ما كُتب ونقاطه.' },
    },
  },
  // الصيغة القصيرة للقياس البعدي (تصور طول القياس البعدي، 2026-11-26): مطفأة، ولا تُشغل إلا بعد ربط تقييم المدير (القرار 6)
  post_form: {
    title_ar: 'الصيغة القصيرة للقياس البعدي',
    note_ar: 'النواة وحدها إلزامية، والفرق يُحسب على ما قُدّم في القياسين. تُشغل بعد تعليم النواة وربط تقييم المدير.',
    fields: {
      short: { type: 'bool', default: false, label_ar: 'القياس البعدي بالصيغة القصيرة', hint_ar: 'مطفأ: يُقدم البعدي كاملًا كما هو. مُشغل: النواة وحدها، ومكتسبات المستوى «لم تُقس» لمن لم يجب الممتدة.' },
    },
  },
  feedback360: {
    title_ar: 'تقييم 360 للتطوير',
    note_ar: 'للتطوير وحده: لا يدخل التقييم الختامي ولا الشهادة ولا ما تراه الجهة عن الفرد. حدود الأعداد وفرق الفجوة ومراسي السلم تُثبَّت مع كل دورة عند بدئها، فتغييرها يسري على الدورات الجديدة وحدها.',
    fields: {
      // مفتاح 360 الواحد (مفاتيح الميزات 2026-11-16، الخيار أ): يُعرض في «الميزات قيد البناء» بجانب القاعة وكاتون، ويُخزَّن هنا
      enabled: { type: 'bool', default: false, label_ar: 'تقييم 360 ظاهر للمستخدمين', hint_ar: 'مطفأ: يختفي 360 عن المشاركين والمستشارين ومسؤولي الجهات والمقيّمين وبريدهم، وتتجمد الدورات الجارية بلا بريد ولا إرسال، ويبقى للمدير. مُظهَر: يبدأ منه المشارك موجته وتستأنف الدورات من حالها.' },
      min_group: int(3, 3, 10, 'حد الإخفاء لكل مجموعة', 'أقل عدد مرسلين لتظهر المجموعة وحدها (الزملاء، الفريق، أصحاب المصلحة). المدير مستثنى ويظهر باسم دوره.'),
      min_others: int(3, 3, 20, 'أقل عدد لإصدار التقرير', 'من غير المدير. دونه لا يصدر تقرير ويُقال للمشارك ذلك بصدق.'),
      max_peer: int(6, 3, 12, 'أعلى عدد للزملاء'),
      max_report: int(6, 3, 12, 'أعلى عدد لأعضاء الفريق'),
      max_stakeholder: int(3, 3, 8, 'أعلى عدد لأصحاب المصلحة'),
      window_days: int(14, 5, 60, 'نافذة التقدير بالأيام', 'من اعتماد المستشار للقائمة إلى الإغلاق.'),
      remind_days: { type: 'days', default: [5, 10], min: 1, max: 59, label_ar: 'أيام التذكير', hint_ar: 'أيام من فتح النافذة يُذكَّر فيها من لم يرسل، مفصولة بفاصلة. كل يوم أقل من النافذة.' },
      round_gap_days: int(90, 30, 365, 'أقل مدة بين الموجتين بالأيام', 'السلوك يحتاج 3 إلى 6 أشهر ليظهر تغيره.'),
      gap_points: num(0.5, 0.2, 2, 0.1, 'فرق القوة الخفية والنقطة العمياء', 'على سلم 1 إلى 5: الفرق بين تقديرك وتقدير الآخرين الذي يُعد لافتًا.'),
      org_min: int(5, 3, 50, 'أقل عدد مشاركين لمتوسطات الجهة', 'تحته لا يرى مسؤول الجهة إلا نسبة الاستجابة. ولا تتحدث المتوسطات إلا بتقارير جديدة من خمسة مشاركين.'),
      scale_labels: { type: 'labels', count: 5, default: ['نادرًا أو أبدًا', 'في أقل من نصف المرات', 'في نحو نصف المرات', 'في أغلب المرات', 'في كل المرات تقريبًا'], label_ar: 'مراسي السلم من 1 إلى 5', hint_ar: 'تظهر للمقيّم في النموذج وفي مفتاح التقرير. «لا أستطيع الحكم» ثابت.' },
    },
  },
  answer_review: {
    title_ar: 'زمن الإجابة في مراجعة القياس',
    note_ar: 'مؤشر مراجعة بصري لا يدخل أي قرار آلي ولا احتساب المستوى.',
    fields: {
      idle_seconds: int(300, 30, 3600, 'حد الانقطاع بالثواني', 'فاصل أطول منه بين إجابتين لا يُحسب زمنًا.'),
      fast_ratio: num(0.3, 0.05, 0.9, 0.05, 'نسبة «سريع» من وسيط القسم', 'إجابة أسرع من هذه النسبة من وسيط قسمها تُعلَّم «سريع».'),
      fast_min_sample: int(3, 2, 20, 'أقل عدد أزمنة لحساب وسيط القسم'),
      fast_floor_choice: num(3, 0.5, 30, 0.5, 'أدنى زمن معقول لسؤال الاختيار بالثواني'),
      fast_floor_likert: num(1.5, 0.5, 30, 0.5, 'أدنى زمن معقول لعبارة التقدير بالثواني'),
      // مؤشر الجهد على مستوى المشارك (مراجعة 2026-11-13): حد قراءة مطلق لا نسبةً إلى وسيط المشارك نفسه،
      // فمن استعجل في كل القياس يُعلَّم. استشاري للمستشار قبل الاعتماد، ولا يدخل الدرجة
      effort_floor_choice: num(5, 1, 60, 0.5, 'حد القراءة لسؤال الاختيار بالثواني', 'إجابة أسرع منه تُعدّ «دون زمن القراءة» في مؤشر الجهد.'),
      effort_floor_likert: num(2, 0.5, 30, 0.5, 'حد القراءة لعبارة التقدير بالثواني'),
      pace_streak: int(4, 2, 12, 'عدد الإجابات السريعة المتتالية قبل تنبيه المشارك', 'أثناء القياس: بعد هذا العدد من إجابات أسرع من حد القراءة يظهر للمشارك تنبيه لطيف «خذ وقتك»، مرتين على الأكثر.'),
      effort_low_share: num(0.25, 0.05, 0.9, 0.05, 'نسبة الإجابات دون زمن القراءة التي تعني جهدًا منخفضًا', 'عندها يُنبَّه المستشار إلى إعادة القياس قبل الاعتماد. نصفها يعني «يُراجع».'),
    },
  },
  // التوجيه والإرشاد (تصور 2026-11-16 v2، قرار المالك): السقوف والحفظ تُضبط هنا وحدها، ويقرؤها خادم المحادثة
  // من المرحلة G2. سقف الإنفاق ضابط مالي، فحفظ المجموعة للمدير الأعلى والمالك وحدهما (super)
  guidance: {
    title_ar: 'التوجيه والإرشاد (المساعد الذكي داخل الرحلة)',
    note_ar: 'المحادثة تلتزم بهذه القيم: الحدان لكل مشارك، والسقف اليومي لكل المشاركين معًا، ومدة الحفظ ثم الحذف الآلي. الحفظ للمدير الأعلى والمالك.',
    super: true,
    fields: {
      enabled: { type: 'bool', default: false, label_ar: 'المساعد الذكي مفعّل للمشاركين', hint_ar: 'لا يعمل لأحد قبل نسخة السياسة الجوهرية واجتياز تقييم الدقة (المرحلة G4) ولو فُعّل هنا. ومع التفعيل يبقى لمن بدأ القراءة أو المبادرة، ولجهة تسمح به.' },
      // وضع التشغيل (تصور 2026-11-30، قرار المالك): مطفأ افتراضيًا حتى يُصلح خطأ 400 وتنجح بوابة التقييم.
      // مطفأ = لا استدعاء للواجهة: الرفض والنزول اللائق (ثم البنك المحلي من المرحلة 2) وحدها
      model_mode: { type: 'bool', default: false, label_ar: 'النموذج يجيب ما لم يُحسم من المصدر', hint_ar: 'مطفأ: لا يُستدعى أي نموذج، ويرى المشارك ردًا ثابتًا يحيله إلى كتابه والاستشارة بلا احتساب من حده. يُشغَّل بعد نجاح تقييم الدقة.' },
      daily_spend_usd: num(5, 0, 200, 0.5, 'سقف الإنفاق اليومي بالدولار', 'لكل مشاركي التوجيه معًا، منفصل عن سقف مساعد الموقع العام. عند بلوغه يتوقف المساعد إلى اليوم التالي ويبقى «اطلب استشارة». صفر يوقفه.'),
      monthly_questions: int(30, 1, 300, 'أسئلة الشهر لكل مشارك', 'يرى المشارك ما بقي له. عند بلوغه يُعرض «اطلب استشارة».'),
      daily_questions: int(8, 1, 50, 'أسئلة اليوم لكل مشارك'),
      // الحد الأعلى 90 التزام منشور في السياسة (2026-11-22): لا تُرفع المدة من اللوحة فوق ما وُعد به المشارك
      retention_days: int(90, 7, 90, 'مدة حفظ المحادثة بالأيام', 'ثم تُحذف آليًا، ولا تتجاوز 90 يومًا كما في سياسة الخصوصية. وللمشارك أن يحذفها متى شاء.'),
      // المرحلة ج من تقوية المساعد (2026-11-22): إيقاف آلي عند الانحراف، يفحصه المجدول كل ساعة على آخر 24 ساعة (guide-watch.ts)
      auto_pause: { type: 'bool', default: true, label_ar: 'إيقاف آلي عند الانحراف', hint_ar: 'إن تجاوزت ردود آخر 24 ساعة أحد الحدّين أدناه يُطفأ المساعد ويصلك تنبيه بالسبب، وتعيد تشغيله أنت بعد المعالجة.' },
      watch_min_replies: int(20, 5, 500, 'أقل عدد ردود قبل الحكم', 'لا يُحكم على ساعات قليلة الردود، فلا يوقفه رد أو ردان.'),
      watch_max_unsure_pct: int(40, 10, 95, 'أعلى نسبة «لم أتأكد» مقبولة (٪)'),
      watch_max_guard_pct: int(15, 1, 80, 'أعلى نسبة ردود حجبها الفحص أو محاولات تلاعب (٪)'),
      extra_rules: { type: 'text', default: '', max: 3000, label_ar: 'توجيهات إضافية للمساعد', hint_ar: 'تُضاف إلى قواعده الثابتة ولا تلغيها، مثل مصطلح يُستعمل أو خطأ تكرر. كل تعديل يُسقط نجاح تقييم الدقة حتى يُشغَّل من جديد.' },
    },
  },
  // مركز الإشعارات (تصور 2026-11-16، المرحلة 4): أين يصل كل إشعار للإدارة. الفهرس والقرار في _shared/notify-routing.js،
  // وهنا ما يحفظه المالك: الإعداد الجاهز، والصفوف المعدلة عنه وحدها، وساعة الملخص. يُحرَّر من قسم «التوجيه» في مركز البريد
  // لا من الإعدادات العامة (panel)، وحفظه للمالك وحده (owner) ويرسل بريدًا أمنيًا للملاك (settings.ts)
  notifications: {
    title_ar: 'توجيه إشعارات الإدارة',
    note_ar: 'أين يصل كل إشعار: البريد أو Slack أو الملخص اليومي. الصفوف المقفلة بريدها دائم.',
    owner: true,
    panel: 'mailcenter',
    fields: {
      preset: { type: 'choice', default: DEFAULT_PRESET, options: Object.keys(PRESETS), label_ar: 'الإعداد الجاهز' },
      rows: { type: 'routing', default: {}, label_ar: 'الصفوف المعدلة عن الإعداد الجاهز' },
      digest_hour: int(DIGEST_HOUR_RIYADH, 0, 23, 'ساعة الملخص اليومي بتوقيت الرياض'),
    },
  },
  // تنبيهات المشارك (تصور التنبيهات، المرحلة أ، اعتمده المالك 2026-12-22): قناة كل تنبيه، وحدود التذكير. الفهرس وافتراضه
  // وما يُسمح به في participant-alerts.js، وهنا ما عُدِّل عنه وحده. تُحرَّر من «قواعد التوجيه»، وحفظها للمدير الأعلى والمالك (super)
  participant_alerts: {
    title_ar: 'تنبيهات المشارك',
    note_ar: 'أي تنبيه يصل المشارك وبأي قناة، وحدود التذكير. رسائل الدخول والأمان والدفع والشهادة تصل دائمًا ولا تُضبط هنا.',
    super: true,
    panel: 'mailcenter',
    fields: {
      rows: { type: 'alerts', default: {}, label_ar: 'التنبيهات المعدلة عن الافتراضي' },
      auto_enabled: { type: 'bool', default: true, label_ar: 'التذكير الآلي الأسبوعي مفعّل', hint_ar: 'يصل من غاب أسبوعًا بخطوته التالية. إطفاؤه لا يمس التذكير اليدوي.' },
      gap_days: int(NUDGE_GAP_DAYS, 1, 30, 'أقل مدة بين تذكيرين بالأيام', 'للشخص الواحد. التذكير الآلي لا يحجب تذكير الإدارة.'),
      never_max: int(NEVER_LOGGED_MAX, 0, 5, 'أقصى تذكير آلي لمن لم يدخل قط', 'بريده لم يُتحقق منه، والتكرار إليه يضر سمعة النطاق. صفر يوقفه عنه.'),
      day_max: int(2, 1, 10, 'أقصى رسائل بريد للشخص في اليوم', 'ما زاد يصله في المنصة وحدها. لا يشمل الدخول والأمان والدفع والشهادة ومواعيد الجلسات.'),
    },
  },
  // البريد المجمّع لما ينتظر القرار (تصور طابور القرار، اعتمده المالك 2026-12-04): المصدر الواحد صندوق «ينتظرك»، والبريد
  // مشتق منه بالعدد (decision-queue.js). مطفأ للجميع افتراضيًا، ويُفعَّل لخبراء بأعيانهم أولًا (المالك أولًا). افتراضيات الخبير
  // هنا، ولكل خبير تفضيله فوقها (participant_mail_prefs.delivery). يُحرَّر من «التوجيه» في مركز البريد (panel)، وحفظه للمالك
  decision_queue: {
    title_ar: 'البريد المجمّع لما ينتظر القرار',
    note_ar: 'رسالة واحدة بعدد ما ينتظر قرار الخبير بدل رسالة لكل عنصر. ما ينتظر يبقى في «ينتظرك» كما هو، والفوري لكل عنصر خيار للخبير.',
    owner: true,
    panel: 'mailcenter',
    fields: {
      enabled: { type: 'bool', default: DQ_DEFAULTS.enabled, label_ar: 'مفعّل لكل الخبراء', hint_ar: 'مطفأ: يعمل لخبراء التجربة وحدهم، ويصل غيرهم بريد لكل عنصر كما كان.' },
      experts: { type: 'experts', default: [], max: 200, label_ar: 'خبراء التجربة', hint_ar: 'يعمل لهم والمفتاح العام مطفأ.' },
      default_mode: { type: 'choice', default: DQ_DEFAULTS.default_mode, options: [...DQ_MODES], label_ar: 'طريقة الوصول الافتراضية', hint_ar: 'ولكل خبير أن يختار غيرها من لوحته.' },
      window_hours: int(DQ_DEFAULTS.window_hours, 1, 12, 'أقصر فاصل بين رسالتين بالساعات'),
      card_window_hours: int(DQ_DEFAULTS.card_window_hours, 1, 6, 'فاصل بطاقة المبادرة بالساعات', 'أقصر لأن المشارك ينتظر اعتمادها.'),
      daily_cap: int(DQ_DEFAULTS.daily_cap, 1, 8, 'أقصى عدد رسائل في اليوم لكل خبير'),
      quiet_from: int(DQ_DEFAULTS.quiet_from, 0, 23, 'بداية ساعات الهدوء بتوقيت الرياض', 'لا يُرسل فيها شيء، ويخرج ما تجمع في الصباح.'),
      quiet_to: int(DQ_DEFAULTS.quiet_to, 0, 23, 'نهاية ساعات الهدوء بتوقيت الرياض'),
      admin_route: { type: 'bool', default: DQ_DEFAULTS.admin_route, label_ar: 'بريد الإدارة عن المبادرة عبر قواعد التنبيهات', hint_ar: 'الوثيقة والبطاقة بلا مستشار، والوثيقة المعلّقة بعد انتهاء الدفعة: تصل كما يقرر جدول التوجيه بدل بريد مباشر لكل منها.' },
    },
  },
  // الرؤية (visibility.js): الحقول تُولَّد من المفاتيح نفسها، فلا يُكتب مفتاح مرتين
  // طلبات الخبراء (قرار المالك 2026-11-22): مهلة الرد على عرض الطلب قبل انتقاله للتالي، والتذكير في منتصفها
  experts: {
    title_ar: 'طلبات الخبراء',
    note_ar: 'مهلة الخبير ليقبل عرض الطلب أو يعتذر، ثم يُعرض على التالي. يصله تذكير في منتصفها، ويصلك تنبيه إن انقضت بلا رد.',
    fields: {
      offer_hours: int(48, 12, 168, 'مهلة رد الخبير بالساعات', 'يُكتب الرقم نفسه في بريد العرض.'),
    },
  },
  // الأيام المحجوبة (تصور السبرنتات 5.6، blackout.js): فارغة حتى يحفظها المدير، والاقتراح زر في المحرر لا قيمة افتراضية
  blackout: {
    title_ar: 'الأيام المحجوبة',
    note_ar: 'رمضان والعيدان وما تضيفه: لا يوم حضور فيها ولا نهاية سبرنت، ويُمد السبرنت بقدر ما وقع منها داخله. تسري على ما تولّده بعد حفظها، ولا تحرك رحلة محفوظة.',
    fields: {
      ranges: { type: 'ranges', default: [], label_ar: 'الفترات', hint_ar: 'الاقتراح بتقويم أم القرى، والإعلان الرسمي قد يقدّم يومًا أو يؤخره: راجعه ثم احفظ.' },
    },
  },
  // المشرف الافتراضي (الميزة 2، باعتماد المالك 2026-11-30): المستوى الثالث بعد خبير المجموعة ومستشار الدفعة
  // (effectiveAdvisorId في logic.js). معرّف صف خبير لا بريد، فلا يُكتب بريد أحد في الكود. يُختار من المعتمدين في الرحلة
  // (settings.ts يرفض غيرهم)، وتغييره يُسجَّل ويُشعَر به القديم والجديد
  fallback_advisor: {
    title_ar: 'المشرف الافتراضي',
    note_ar: 'يتولى كل مشارك لا محكّم له في مجموعته ولا في دفعته، بصلاحيات المحكّم كاملة (يراجع ويعتمد ومنها بطاقة المبادرة). يصله ملخص يومي بمن تحت إشرافه، ويختفي دوره عن المشارك فور تعيين محكّم له.',
    fields: {
      expert_id: { type: 'expert', default: '', label_ar: 'الخبير', hint_ar: 'من الخبراء المعتمدين في الرحلة. فراغه يترك من بلا محكّم بلا أحد، ويظهر تنبيه أحمر في صحة المنصة.' },
    },
  },
  visibility: {
    title_ar: 'الرؤية: ما يراه المستشار والخبير والمشارك',
    note_ar: 'الافتراضي لكل الدفعات. لكل دفعة أن تستثني مفتاحًا من نموذجها. وسرية مقيّمي 360 ليست مفتاحًا.',
    fields: Object.fromEntries(VISIBILITY_KEYS.map((k) => [k, { type: 'bool', default: VISIBILITY[k].default, label_ar: visibilityLabel(k), hint_ar: VISIBILITY[k].hint_ar }])),
  },
};

export const SETTING_GROUPS = Object.keys(SETTINGS);
// القيم الافتراضية لكل مجموعة: المصدر الواحد لما تستعمله الوحدات قبل قراءة المخزن أو عند تعذّره
export const DEFAULTS = Object.fromEntries(SETTING_GROUPS.map((g) => [g, Object.fromEntries(Object.entries(SETTINGS[g].fields).map(([k, f]) => [k, f.default]))]));

// قيمة حقل واحد بعد التحقق: { ok, value } أو { ok: false, error }
export function cleanField(f, v) {
  const bad = (error) => ({ ok: false, error });
  if (f.type === 'bool') return typeof v === 'boolean' ? { ok: true, value: v } : bad('نعم أو لا');
  if (f.type === 'int' || f.type === 'number') {
    const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
    if (typeof n !== 'number' || !Number.isFinite(n)) return bad('رقم مطلوب');
    if (f.type === 'int' && !Number.isInteger(n)) return bad('عدد صحيح مطلوب');
    if (n < f.min || n > f.max) return bad(`بين ${f.min} و${f.max}`);
    return { ok: true, value: n };
  }
  if (f.type === 'days') {
    const list = Array.isArray(v) ? v : String(v ?? '').split(/[,،\s]+/).filter(Boolean);
    const ns = list.map(Number);
    if (!ns.length || ns.length > 5 || ns.some((n) => !Number.isInteger(n) || n < f.min || n > f.max)) return bad(`من يوم إلى خمسة أيام، كل منها بين ${f.min} و${f.max}`);
    return { ok: true, value: [...new Set(ns)].sort((a, b) => a - b) };
  }
  if (f.type === 'labels') {
    if (!Array.isArray(v) || v.length !== f.count) return bad(`${f.count} مراسٍ`);
    const out = v.map((x) => String(x ?? '').trim().slice(0, 60));
    if (out.some((x) => !x)) return bad('لا مرساة فارغة');
    return { ok: true, value: out };
  }
  // نص حر بحد أقصى (H4: توجيهات المالك للمساعد): يُقص طرفاه، والفراغ مسموح (لا توجيهات)
  if (f.type === 'text') {
    if (typeof v !== 'string') return bad('نص مطلوب');
    const t = v.replace(/\r/g, '').trim();
    return t.length > f.max ? bad(`لا يزيد على ${f.max} حرفًا`) : { ok: true, value: t };
  }
  // صف خبير بمعرّفه، أو فراغ (غير مضبوط). الاعتماد في الرحلة يتحقق منه الخادم (settings.ts) لأنه يحتاج القاعدة
  if (f.type === 'expert') {
    const t = typeof v === 'string' ? v.trim() : v == null ? '' : null;
    if (t === null || (t && !/^[0-9a-f-]{36}$/i.test(t))) return bad('اختر خبيرًا من القائمة');
    return { ok: true, value: t };
  }
  // قائمة خبراء بمعرّفاتهم بلا تكرار (خبراء تجربة ميزة)، والفراغ مسموح
  if (f.type === 'experts') {
    if (!Array.isArray(v)) return bad('قائمة خبراء مطلوبة');
    const ids = [...new Set(v.map((x) => String(x ?? '').trim()).filter(Boolean))];
    if (ids.some((x) => !/^[0-9a-f-]{36}$/i.test(x))) return bad('اختر خبيرًا من القائمة');
    return ids.length > f.max ? bad(`لا تزيد على ${f.max}`) : { ok: true, value: ids };
  }
  // فترات بتاريخين (الأيام المحجوبة)، والفراغ مسموح
  if (f.type === 'ranges') { const r = cleanRanges(v); return r.error ? bad(r.error) : { ok: true, value: r.value }; }
  if (f.type === 'choice') return f.options.includes(v) ? { ok: true, value: v } : bad('اختيار غير معروف');
  // صفوف التوجيه: لكل حدث معروف قنواته الثلاث، والصف المقفل لا يُطفأ بريده (rowError في notify-routing.js)
  if (f.type === 'routing') {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return bad('صفوف غير صالحة');
    const out = {};
    for (const [k, row] of Object.entries(v)) {
      const err = rowError(k, row);
      if (err) return bad(err);
      out[k] = { email: row.email === true, slack: row.slack === true, digest: row.digest === true };
    }
    return { ok: true, value: out };
  }
  // قنوات تنبيهات المشارك: لكل تنبيه معروف قناة مسموحة له، ويُخزَّن ما خالف افتراضه وحده (participant-alerts.js)
  if (f.type === 'alerts') {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return bad('صفوف غير صالحة');
    for (const [k, x] of Object.entries(v)) { const err = alertRowError(k, x); if (err) return bad(err); }
    return { ok: true, value: compactAlerts(v) };
  }
  return bad('نوع غير معروف');
}

// قواعد بين الحقول في المجموعة الواحدة، بعد تحقق كل حقل
function crossCheck(group, v) {
  if (group === 'feedback360') {
    if (v.remind_days.some((d) => d >= v.window_days)) return 'أيام التذكير يجب أن تقع داخل نافذة التقدير';
    if (v.min_others < v.min_group) return 'أقل عدد لإصدار التقرير لا يقل عن حد الإخفاء';
    if (v.min_others > v.max_peer + v.max_report + v.max_stakeholder) return 'أقل عدد لإصدار التقرير لا يزيد على مجموع سقوف المجموعات';
  }
  if (group === 'guidance' && v.daily_questions > v.monthly_questions) return 'أسئلة اليوم لا تزيد على أسئلة الشهر';
  if (group === 'decision_queue' && v.card_window_hours > v.window_hours) return 'فاصل بطاقة المبادرة لا يزيد على الفاصل العام';
  return null;
}

// تحقق تعديل الإدارة لمجموعة: يعيد القيمة المكتملة (المحرَّر فوق الافتراضي) أو أخطاء كل حقل
/** @returns {{ ok: boolean, value?: any, errors?: Record<string, string> }} */
export function cleanGroup(group, input, current = null) {
  const def = SETTINGS[group];
  if (!def) return { ok: false, errors: { _: 'مجموعة غير معروفة' } };
  const base = { ...DEFAULTS[group], ...(current || {}) };
  const errors = {};
  for (const [k, v] of Object.entries(input || {})) {
    if (!def.fields[k]) { errors[k] = 'حقل غير معروف'; continue; }
    const r = cleanField(def.fields[k], v);
    if (r.ok) base[k] = r.value; else errors[k] = r.error;
  }
  if (Object.keys(errors).length) return { ok: false, errors };
  const cross = crossCheck(group, base);
  if (cross) return { ok: false, errors: { _: cross } };
  return { ok: true, value: base };
}

// صفوف المخزن إلى قيم كاملة: كل حقل محرَّر صالح يُقرأ، وما سواه (غائب أو تالف) يبقى على افتراضيه
export function resolveSettings(rows = []) {
  const out = structuredClone(DEFAULTS);
  for (const r of rows || []) {
    const def = SETTINGS[r?.key];
    if (!def || !r.value || typeof r.value !== 'object') continue;
    for (const [k, v] of Object.entries(r.value)) {
      if (!def.fields[k]) continue;
      const c = cleanField(def.fields[k], v);
      if (c.ok) out[r.key][k] = c.value;
    }
    if (crossCheck(r.key, out[r.key])) out[r.key] = { ...DEFAULTS[r.key] };
  }
  return out;
}
