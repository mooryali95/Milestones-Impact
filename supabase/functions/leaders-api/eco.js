// المنظومة: قواعد محضة يشترك فيها الخادم والتطبيق (eco.ts، leaders-app/src/eco.js)
// الاستحقاق المجاني للأدوات (قرار المالك 2026-12-01): من حالته «في البرنامج» أو «أنهى البرنامج». يُشتق ولا يُخزَّن
export const ECO_ELIGIBLE = ['enrolled', 'completed'];
export const ecoEligible = (status) => ECO_ELIGIBLE.includes(status);
// الأدوات التي يصح أن يطلب المشارك ربطها من القادة: ما سواها يُسقط، والتكرار يُزال
export const ECO_LINKABLE = ['matrix', 'planner', 'sspdf'];
export const ecoLinks = (v) => (Array.isArray(v) ? [...new Set(v.filter((a) => ECO_LINKABLE.includes(a)))] : []);
// استحقاق أداة بحسب بوابتها: free لكل عضو، program لمن في البرنامج أو أنهاه، subscription لا يُمنح من هنا (يعبر صاحب الحساب القائم وحده)
export const ecoEntitled = (gate, status) => gate === 'free' || (gate === 'program' && ecoEligible(status));
// تذكرة العبور: 32 بايت بترميز base64url بلا حشو
export const ECO_TICKET_RE = /^[A-Za-z0-9_-]{43}$/;
