// ════════════════════════════════════════════════════════════════
// المنظومة: منطق تبويبي «المخطِّط» و«SSPDF» (محض، بلا واجهة)
// ════════════════════════════════════════════════════════════════
// الصفوف من public.eco_admin_tool (admin-api: eco-tool): أعداد وحالات من جداول الأداة نفسها. لا اسم مشروع ولا محتوى خطة.
import { countAr } from '../../supabase/functions/leaders-api/labels.js';
import { PLANNER_AR } from './ecosystem.js';

export const TOOLS = {
  planner: { title: 'المخطِّط', desc: 'حسابات المخطِّط وحالتها وعدد مشاريع كل حساب. تُقرأ من بيانات المخطِّط مباشرة، بلا محتوى الخطط.' },
  sspdf: { title: 'SSPDF', desc: 'أعضاء SSPDF ومشاريعه بحالتها وعدد أعضائها. تُقرأ من بيانات SSPDF مباشرة، بلا أسماء المشاريع ولا تقييماتها.' },
};
export const PLANNER_ROLE_AR = { owner: 'مالك', admin: 'مدير', member: 'عضو' };
export const SSPDF_STATUS_AR = { draft: 'مسودة', evaluating: 'قيد التقييم', decided: 'حُسم', archived: 'مؤرشف' };

export const projectsAr = (n) => (Number(n) ? countAr(Number(n), 'مشروع واحد', 'مشروعان', 'مشاريع', 'مشروعًا') : 'لا مشاريع');
export const membersAr = (n) => (Number(n) ? countAr(Number(n), 'عضو واحد', 'عضوان', 'أعضاء', 'عضوًا') : 'لا أعضاء');

// أرقام الرأس لكل أداة، من مجاميع الدالة
export function facts(app, totals) {
  const t = totals || {};
  const n = (k) => Number(t[k]) || 0;
  if (app === 'planner') return [[n('accounts'), 'حسابات'], [n('approved'), 'معتمدة'], [n('pending'), 'معلّقة'], [n('projects'), 'مشاريع'], [n('shares'), 'مشاركات']];
  return [[n('accounts'), 'أعضاء'], [n('projects'), 'مشاريع'], [n('memberships'), 'عضويات'], [n('linked'), 'ربطوا دخولهم']];
}

// حالة الحساب في خانته: المخطِّط بحالة الاعتماد ودوره، وSSPDF بعدد ما يديره
export function accountState(app, p) {
  if (app === 'planner') return [PLANNER_AR[p.status] || p.status, PLANNER_ROLE_AR[p.role] || p.role].filter(Boolean).join(' · ');
  const a = Number(p.admin_of) || 0;
  return a ? `يدير ${projectsAr(a)}` : 'عضو';
}

export function filterAccounts(people = [], q = '') {
  const needle = String(q).trim().toLowerCase();
  return needle ? people.filter((p) => String(p.email || '').toLowerCase().includes(needle)) : people;
}
