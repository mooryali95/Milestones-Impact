// ════════════════════════════════════════════════════════════════
// المنظومة: منطق تبويب الصورة الشاملة (محض، بلا واجهة)
// ════════════════════════════════════════════════════════════════
// الصفوف من public.eco_admin_overview (admin-api: eco-overview): صف لكل بريد وأين هو بين التطبيقات. لا شيء هنا يُخزَّن:
// العدّ والمصدر والاستحقاق تُشتق من الصفوف وقت العرض.
import { PARTICIPANT_STATUS } from '../../supabase/functions/leaders-api/labels.js';
import { ECO_ELIGIBLE } from '../../supabase/functions/leaders-api/eco.js';

export const APPS = [['leaders', 'القادة'], ['matrix', 'المصفوفة'], ['planner', 'المخطِّط'], ['sspdf', 'SSPDF']];
export const APP_AR = Object.fromEntries(APPS);
// الاستحقاق المجاني للأدوات (قرار المالك 2026-12-01): من اعتُمد مساره ودخل التأهيل، أي من حالته «معتمد المستوى» وما بعدها (eco.js)
export const ELIGIBLE = ECO_ELIGIBLE;
export const PLANNER_AR = { pending: 'معلّق', approved: 'معتمد', rejected: 'مرفوض' };
export const VIA_AR = { self: 'دخل بنفسه', invite: 'بدعوة' };

export const inApp = (p, app) => (app === 'sspdf' ? Number(p?.sspdf) > 0 : app === 'matrix' ? p?.matrix === true : !!p?.[app]);
export const appsOf = (p) => APPS.map(([k]) => k).filter((k) => inApp(p, k));
export const eligible = (p) => ELIGIBLE.includes(p?.leaders);
export const isMember = (p) => !!p?.member && !p.member.left_at;

// ما يُعرض في خانة التطبيق: حالته هناك بلفظها العربي
export function presence(p, app) {
  if (!inApp(p, app)) return null;
  if (app === 'leaders') return PARTICIPANT_STATUS[p.leaders] || p.leaders;
  if (app === 'planner') return PLANNER_AR[p.planner] || p.planner;
  if (app === 'sspdf') return p.sspdf === 1 ? 'مشروع واحد' : p.sspdf === 2 ? 'مشروعان' : `${p.sspdf} مشاريع`;
  return 'مسجّل';
}

// من أين أتى: مصدر عضويته إن انضم، وإلا أول تطبيق ظهر فيه بريده
export function origin(p) {
  if (p?.member) return { app: p.member.origin_app, at: p.member.joined_at, via: p.member.origin_via, joined: true };
  let best = null;
  for (const app of appsOf(p)) {
    const at = p[`${app}_at`];
    if (at && (!best || String(at) < String(best.at))) best = { app, at };
  }
  return best ? { ...best, via: null, joined: false } : null;
}

export function summarize(people = [], sspdf = null) {
  const per = Object.fromEntries(APPS.map(([k]) => [k, 0]));
  let many = 0, members = 0, entitled = 0;
  for (const p of people) {
    const apps = appsOf(p);
    for (const a of apps) per[a] += 1;
    if (apps.length > 1) many += 1;
    if (isMember(p)) members += 1;
    if (eligible(p)) entitled += 1;
  }
  return { total: people.length, per, many, members, entitled, projects: Number(sspdf?.projects) || 0 };
}

// عدادات العبور في آخر 30 يومًا (admin-api: eco-overview، الحقل crossings): لكل منصة ما صدر من تذاكر وما اكتمل دخولًا.
// «لم يكتمل» فرقهما: تذكرة صدرت ولم تُستبدل. ما رُفض قبل الإصدار لا يُعد هنا (سطره في سجل الدالة بلا هوية). null: لا قسم
export function crossingRows(crossings) {
  if (!crossings || typeof crossings !== 'object') return null;
  return APPS.filter(([k]) => crossings[k]).map(([k, label]) => {
    const issued = Number(crossings[k].issued) || 0, done = Math.min(issued, Number(crossings[k].done) || 0);
    return { key: k, label, issued, done, open: issued - done };
  });
}

export const VIEWS = [['all', 'الكل'], ['members', 'أعضاء المنظومة'], ['many', 'في أكثر من منصة'], ['entitled', 'مستحقون']];
export function filterPeople(people = [], { q = '', app = '', view = 'all' } = {}) {
  const needle = String(q).trim().toLowerCase();
  return people.filter((p) => {
    if (app && !inApp(p, app)) return false;
    if (view === 'members' && !isMember(p)) return false;
    if (view === 'many' && appsOf(p).length < 2) return false;
    if (view === 'entitled' && !eligible(p)) return false;
    if (needle && !`${p.name || ''} ${p.email || ''}`.toLowerCase().includes(needle)) return false;
    return true;
  });
}

// سجل المنتجات (admin-api: eco-apps): بوابة كل منتج بلفظها، وهل يصح فصله
export const GATE_AR = { home: 'مصدر الهوية', free: 'مجاني لكل عضو', program: 'مجاني مع البرنامج', subscription: 'باشتراك' };
export const canDisconnect = (a) => a?.gate !== 'home';
export const linksAr = (n) => (Number(n) === 0 ? 'لا أعضاء مربوطون' : Number(n) === 1 ? 'عضو واحد مربوط' : Number(n) === 2 ? 'عضوان مربوطان' : `${n} أعضاء مربوطون`);

// منح الأدوات (admin-api: eco-grants). تُمنح الأداة الموصولة التي يُعبر إليها بتذكرة وليست مجانية للجميع ولا مصدر الهوية:
// القاعدة نفسها التي تفرضها القاعدة (public.eco_grant_set)
export const grantable = (apps = []) => apps.filter((a) => a?.connected && a?.sso && a.gate !== 'home' && a.gate !== 'free');
export const GRANT_SOURCE_AR = { grant: 'منحة', paid: 'مدفوع' };
export const emailOk = (v) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(v || '').trim()) && String(v).trim().length <= 254;

// طلبات ترقية حد المشاريع (admin-api: eco-upgrades). الحد الافتراضي 5، والترقية المعتادة إلى 10 بقرار المالك
export const UPGRADE_DEFAULT = 10;
export const REQ_STATUS_AR = { pending: 'معلّق', granted: 'مُنح', declined: 'رُفض' };
export const pendingOf = (reqs = []) => reqs.filter((r) => r.status === 'pending');
export const usageAr = (r) => `${Number(r?.used) || 0} من ${Number(r?.limit) || 0}`;
// الحد المقترح للمنح: المعتاد، وإن كان الحساب عليه أو فوقه فخمسة فوق ما يستعمله
export const suggestLimit = (r) => Math.max(UPGRADE_DEFAULT, (Number(r?.used) || 0) + 5, (Number(r?.limit) || 0) + 5);
