// ════════════════════════════════════════════════════════════════
// تنبيهات المشارك: المصدر الواحد لـ«أي تنبيه يصل المشارك، وبأي قناة»
// ════════════════════════════════════════════════════════════════
// وحدة نقية بلا قاعدة (تصور التنبيهات، المرحلة أ، اعتمده المالك 2026-12-22). منها تُبنى سياسة البريد في core.ts
// (mailTopicPolicy)، ومجموعة الإعدادات participant_alerts (settings.js)، وجدول «تنبيهات المشارك» في «قواعد التوجيه»،
// وحال النوع في «رحلة البريد» (mail-catalog.js). موضوع جديد في الشفرة يُدرج هنا، وغير المدرج يُكتب في المنصة وحدها.
//
// القناة: email بريد ومعه إشعار في المنصة، platform إشعار في المنصة وحدها، off لا هذا ولا ذاك.
// allow: ما يُسمح به لكل تنبيه. ما ينتظر فعلًا من المشارك لا يوقف (لا off)، والمقفل قناة واحدة.
export const ALERT_CHANNEL_AR = Object.freeze({ email: 'المنصة والبريد', platform: 'المنصة وحدها', off: 'موقوف' });
export const ALERT_GROUP_AR = Object.freeze({ action: 'ينتظر فعلًا منه', person: 'يكتبها له فريقه', info: 'للاطلاع' });

const FREE = Object.freeze(['email', 'platform', 'off']);
const KEEP = Object.freeze(['email', 'platform']);
/** @typedef {{ key: string, group: string, label: string, when: string, channel: string, allow: readonly string[] }} Alert */
/** @returns {Readonly<Alert>} */
const A = (key, group, label, when, channel, allow) => Object.freeze({ key, group, label, when, channel, allow });

export const ALERTS = Object.freeze([
  A('nudge', 'action', 'تذكير بخطوته التالية', 'من الإدارة أو المرشد أو مسؤول الجهة أو التذكير الآلي.', 'email', Object.freeze(['email'])),
  A('review-returned', 'action', 'عمل أُعيد إليه بملاحظة', 'حين يعيد المستشار بندًا في رحلته أو يكتب عليه ملاحظة.', 'email', KEEP),
  A('model-returned', 'action', 'نموذج أُعيد إليه بملاحظة', 'حين يعيد المستشار نموذجًا أو يكتب عليه ملاحظة.', 'email', KEEP),
  A('capstone-notes', 'action', 'ملاحظات على وثيقة المبادرة', 'حين يكتب المستشار ملاحظاته على الوثيقة أو يعيدها.', 'email', KEEP),
  A('sponsor-declined', 'action', 'الراعي لم يؤيد المبادرة', 'حين يعتذر الراعي عن التأييد.', 'email', KEEP),
  A('commitment-check', 'action', 'مراجعة الالتزام بعد الورشة', 'بعد أسبوعين من التزامه.', 'platform', KEEP),
  A('observation', 'person', 'ملاحظة أو تنبيه في ملفه', 'حين تكتبها الإدارة أو المستشار وتُعلَّم «يراها المشارك».', 'email', KEEP),
  A('book-answer', 'person', 'رد خبيره على سؤاله من الكتاب', 'حين يجيب خبيره عن سؤال كتبه من مقطع في كتابه.', 'email', KEEP),
  A('share-note', 'person', 'تعليق على وثيقته المشتركة', 'حين يعلّق من شاركه وثيقته.', 'platform', FREE),
  A('system-notice', 'info', 'تنبيه تسجّله المنصة في ملفه', 'مَعلم تأخر، أو غياب عن جلسة، أو نموذج أُعيد أكثر من مرة، أو تغيّر حال الحساب.', 'platform', KEEP),
  A('review-approved', 'info', 'اعتماد عمل في رحلته', 'حين يعتمد المستشار بندًا بلا ملاحظة.', 'platform', FREE),
  A('model-approved', 'info', 'اعتماد نموذج', 'حين يعتمد المستشار نموذجًا بلا ملاحظة.', 'platform', FREE),
  A('stage-move', 'info', 'انتقاله إلى مرحلة أخرى', 'حين تنقله الإدارة بين المراحل.', 'platform', FREE),
  A('track-change', 'info', 'تغيير مساره', 'حين تغيّر الإدارة مساره.', 'platform', FREE),
  A('service-unlock', 'info', 'فتح خدمة له', 'حين تصير خدمة متاحة له.', 'platform', FREE),
  A('capstone-submitted', 'info', 'استلام وثيقة المبادرة', 'حين يقدّم وثيقته.', 'platform', FREE),
  A('capstone-approved', 'info', 'اعتماد وثيقة المبادرة', 'حين تُعتمد وثيقته.', 'platform', KEEP),
  A('sponsor-approved', 'info', 'تأييد الراعي للمبادرة', 'حين يؤيد الراعي مبادرته.', 'platform', FREE),
]);
export const ALERT_INDEX = Object.freeze(Object.fromEntries(ALERTS.map((a) => [a.key, a])));
const known = (k) => Object.hasOwn(ALERT_INDEX, k);

// مواضيع خارج الجدول لأنها ليست من تنبيهات المشارك التي تُضبط: تأكيد الاتفاق رسالة لمديره، واطلاع الجهة موقوف بقرار المالك 2026-12-01
// وتنبيه الإدارة قناته يختارها كاتبه عند كل إرسال (broadcast.js)، فلا تُضبط من الجدول
// وثبوت المستوى رسالة واحدة في الرحلة كلها (level-proofs.ts)
export const FIXED_TOPICS = Object.freeze({ 'level-confirmed': 'email', 'agreement-confirm': 'email', 'org-access': 'off', broadcast: 'email', 'broadcast-platform': 'platform' });

/** قناة التنبيه الآن: المحفوظ إن كان مسموحًا، وإلا افتراضه. غير المدرج في المنصة وحدها @param {string} key @param {any} rows */
export function alertChannel(key, rows = null) {
  if (Object.hasOwn(FIXED_TOPICS, key)) return FIXED_TOPICS[key];
  if (!known(key)) return 'platform';
  const a = ALERT_INDEX[key];
  const v = rows && typeof rows === 'object' && Object.hasOwn(rows, key) ? rows[key] : null;
  return a.allow.includes(v) ? v : a.channel;
}

/** تحقق صف قبل حفظه: سبب الرفض أو null */
export function alertRowError(key, v) {
  if (!known(key)) return 'تنبيه غير معروف';
  const a = ALERT_INDEX[key];
  if (a.allow.includes(v)) return null;
  if (!Object.hasOwn(ALERT_CHANNEL_AR, v)) return `«${a.label}»: قناة غير معروفة`;
  return a.allow.length === 1 ? `«${a.label}» مقفل: ${ALERT_CHANNEL_AR[a.channel]} دائمًا` : `«${a.label}» لا يقبل «${ALERT_CHANNEL_AR[v]}»`;
}

/** ما خالف الافتراضي وحده: ما يُخزَّن، فافتراضٌ يتغير في الشفرة يصل من لم يعدّله */
export const compactAlerts = (rows = {}) => Object.fromEntries(Object.entries(rows).filter(([k, v]) => known(k) && !alertRowError(k, v) && v !== ALERT_INDEX[k].channel));

/** كم رسالة تزيد في المدة لو طُبقت المسودة بدل المحفوظ. counts: كم مرة كُتب كل تنبيه بلا بريد في المدة */
export const addedMail = (counts, saved, draft) => ALERTS.reduce((n, a) => n + (alertChannel(a.key, draft) === 'email' && alertChannel(a.key, saved) !== 'email' ? counts?.[a.key] || 0 : 0), 0);
