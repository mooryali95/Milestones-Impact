// ════════════════════════════════════════════════════════════════
// حجب التواصل عن الإدارة للقراءة فقط (قرار المالك 2026-12-01): مصدر واحد لـleaders-api وadmin-api
// ════════════════════════════════════════════════════════════════
// «الإدارة للقراءة فقط لا تصلها أعمدة التواصل»: البريد والجوال وما في حكمهما يُفرَّغ في الرد على الخادم لكل
// حساب لا يكتب، في كل نقطة قراءة، لا في كل شاشة على حدة. الكاتب يرى الرد كما هو.
// المفتاح يُعرف باسمه: email وphone وmobile وwhatsapp وجموعها، وما ينتهي بها (contact_email، manager_email،
// to_email، sponsor_email ...). ويُستثنى بريد فريق الإدارة نفسه (admin_email، by_email، actor_email، user_email ...)
// فهو هوية من فعل الشيء لا تواصل مع مشارك. والقيمة تُفرَّغ ولا يُحذف المفتاح، فلا يتغير شكل الرد على الواجهة.

const CONTACT_KEY = /^(?:[a-z0-9]+_)*(?:email|emails|phone|phones|mobile|whatsapp)$/i;
const STAFF_KEY = /^(?:admin|by|actor|author|reviewer|decided_by|granted_by|created_by|user|viewer|sender|from)_/i;

/** هل هذا المفتاح من مفاتيح التواصل المحجوبة عن القارئ */
export const isContactKey = (k) => CONTACT_KEY.test(String(k)) && !STAFF_KEY.test(String(k));

const plainObject = (v) => {
  if (!v || typeof v !== 'object') return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
};

/** نسخة من الرد بلا تواصل: الكائنات العادية والمصفوفات بعمقها، وغيرها (نص، تاريخ، ملف ثنائي، Response) كما هو */
export function maskContact(v) {
  if (Array.isArray(v)) return v.map(maskContact);
  if (!plainObject(v)) return v;
  const out = {};
  for (const [k, x] of Object.entries(v)) out[k] = isContactKey(k) ? (Array.isArray(x) ? [] : x == null ? x : null) : maskContact(x);
  return out;
}

/** الرد لدور الحساب: الكاتب (admin أو super_admin) يراه كما هو، وغيره بلا تواصل */
export const contactForRole = (role, v) => (role === 'admin' || role === 'super_admin' ? v : maskContact(v));
