// ════════════════════════════════════════════════════════════════
// «جهّز حسابًا مطابقًا» (تصور «اعرض كما يراه» 2026-11-30، المرحلة 2): من صف المشارك ومن البحث الشامل
// ════════════════════════════════════════════════════════════════
// يسأل عن السبب (يُسجل في سطر demo.match باسم المدير)، ثم يطلب admin.demo-match فيُنسخ إلى حساب دفعة المشارك التجريبي
// المستوى والمرحلة والفتح وحدها، ثم يفتح ذلك الحساب. لا يُنسخ اسم ولا إجابة ولا نص (demoMatchPlan في demo-stage.js).
import { L } from './leaders.js';
import { DEMO_MATCH_AR, DEMO_MATCH_HINT_AR, DEMO_MATCH_REASON_AR } from '../../supabase/functions/leaders-api/demo-stage.js';

export { DEMO_MATCH_AR, DEMO_MATCH_HINT_AR };
export const DEMO_MATCH_ASK_AR = `${DEMO_MATCH_HINT_AR}. يُعاد حساب دفعته التجريبي إلى البداية ثم يُضبط مثله. ${DEMO_MATCH_REASON_AR}:`;

/** @param {{ id: string, prompt: Function, toast: Function, open?: Function }} x */
export async function demoMatch({ id, prompt, toast, open = (u) => window.open(u, '_blank') }) {
  const reason = String((await prompt(DEMO_MATCH_ASK_AR, '')) || '').trim();
  if (!reason) return null;
  const r = await L('admin.demo-match', { participant_id: id, reason }).catch((e) => ({ success: false, message: e?.message }));
  if (!r?.success) { toast(r?.message || 'تعذّر تجهيز الحساب'); return r; }
  const o = await L('admin.demo-open', r.cohort?.id ? { cohort_id: r.cohort.id } : {}).catch((e) => ({ success: false, message: e?.message }));
  if (!o?.success) { toast(o?.message || 'جُهّز الحساب وتعذّر فتحه'); return r; }
  toast(r.level ? `جُهّز الحساب التجريبي: ${r.level}` : 'جُهّز الحساب التجريبي');
  if (!open(o.url)) location.href = o.url;
  return r;
}
