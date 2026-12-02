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
