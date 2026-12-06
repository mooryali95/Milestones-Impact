// المنظومة: قواعد محضة يشترك فيها الخادم والتطبيق (eco.ts، leaders-app/src/eco.js)
// الاستحقاق المجاني للأدوات (قرار المالك 2026-12-01): «من اكتمل ودخل التأهيل»، أي من اعتُمد مساره وهو داخل البرنامج.
// هذه قاعدة بوابة البرنامج نفسها في الخادم (approvalOf وinProgram في logic.js): تسكيناته الثلاثة معتمدة وليس منسحبًا ولا
// موقوفًا. يُشتق ولا يُخزَّن. (كان يُقرأ من الحالتين «في البرنامج» و«أنهى البرنامج» وحدهما، فلا يستحق أحد ممن اعتُمد مساره
// وبدأ تأهيله، وحالتهم «معتمد المستوى»: صُحّح في 2026-12-02 بعد تجربة المالك.)
// الحالات التي يبلغها المشارك بعد اعتماد مساره، للعرض في لوحة الإدارة حيث لا تُقرأ التسكينات
export const ECO_ELIGIBLE = ['placed', 'enrolled', 'completed'];
export const ecoEligible = (status) => ECO_ELIGIBLE.includes(status);
// الأدوات التي يصح أن يطلب المشارك ربطها من القادة: ما سواها يُسقط، والتكرار يُزال
export const ECO_LINKABLE = ['matrix', 'planner', 'sspdf'];
export const ecoLinks = (v) => (Array.isArray(v) ? [...new Set(v.filter((a) => ECO_LINKABLE.includes(a)))] : []);
// استحقاق أداة بحسب بوابتها: free لكل عضو، program لمن في البرنامج أو أنهاه، subscription لا يُمنح من هنا (يعبر صاحب الحساب القائم وحده)
export const ecoEntitled = (gate, eligible) => gate === 'free' || (gate === 'program' && eligible === true);
// تذكرة العبور: 32 بايت بترميز base64url بلا حشو
export const ECO_TICKET_RE = /^[A-Za-z0-9_-]{43}$/;
// ربط التذكرة بمتصفح الوجهة (المرحلة 5أ): الوجهة تولّد سرًّا (verifier) يبقى في متصفحها، وترسل بصمته (challenge) إلى المصدر
// فتصدر التذكرة مربوطة بها، ولا تُستبدل إلا بالسر نفسه. challenge: SHA-256 للسر بترميز base64url بلا حشو (43 حرفًا).
export const ECO_CHALLENGE_RE = /^[A-Za-z0-9_-]{43}$/;
export const ECO_VERIFIER_RE = /^[A-Za-z0-9._~-]{43,128}$/;
// ما تُحسب بصمة التذكرة منه: نصها وحده لغير المربوطة (كما كانت)، ونصها مع البصمة للمربوطة. بلا عمود جديد في القاعدة
export const ecoTicketKey = (raw, challenge) => (challenge ? raw + '.' + challenge : raw);
// إذن العبور الذي تبدؤه الوجهة (المرحلة 5أ): الخادم نفسه يفرضه، لا الواجهة وحدها. لا يُجاب عن عنوان مصدر ولا تُصدر تذكرة
// مربوطة إلا لوجهة مذكورة في قائمة الإذن (ECO_HOP في eco.ts). محض ويأخذ القائمة، فيُفحص بقائمة فارغة وبقائمة فيها وجهة.
export const ecoHopOpen = (hop, app) => hop instanceof Set && typeof app === 'string' && hop.has(app);

// رمز جلسة الدخول القادم من أداة (JWT): ثلاثة مقاطع base64url. يُفحص شكله قبل أن يُسأل عنه خادم الدخول
export const ECO_TOKEN_RE = /^[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}$/;

// أدوات المنظومة كما تراها أداة من داخلها: كل موصول سواها، ومع كل واحدة هل تُفتح لصاحب الحساب وهل يعبر إليها بتذكرة.
// المدفوع يبقى مدفوعًا والمجاني مجانيًا: القاعدة نفسها التي تعرضها صفحة المنظومة في القادة (leaders-app/src/eco.js · toolState).
// مصدر الهوية (القادة) يظهر رابطًا عاديًا: لا عبور إليه بتذكرة.
// granted: الأدوات الممنوحة للحساب من سجل المنح (eco_grants): الممنوحة مفتوحة له كالمستحقة بالبرنامج
export function ecoToolApps(apps, found, links, from, eligible, granted) {
  const has = (k) => found?.[k] === true || (Array.isArray(links) && links.includes(k));
  return (Array.isArray(apps) ? apps : []).filter((a) => a && a.key !== from).map((a) => {
    const open = a.gate === 'home' || a.gate === 'free' || (Array.isArray(granted) && granted.includes(a.key)) || (a.gate === 'subscription' ? has(a.key) : has(a.key) || eligible === true);
    return { key: a.key, name: a.name, about: a.about, url: a.url, latin: a.latin === true, gate: a.gate, open, cross: open && a.sso === true && a.gate !== 'home' };
  });
}

// إثبات هوية القادم من أداة إلى القادة (المرحلة 3 من علاج التباس الهوية، قرار المالك 2026-12-06): نص معتم قصير العمر
// يصدره الخادم لصاحب جلسة الأداة ويحمله رابط القادة بعد #. للمقارنة وتعبئة حقل البريد وحدهما: لا يُدخل أحدًا ولا يُخزَّن.
export const ECO_PROOF_RE = /^[A-Za-z0-9_-]{40,600}$/;
export const ECO_PROOF_TTL_MS = 10 * 60 * 1000;
