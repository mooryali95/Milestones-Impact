// ════════════════════════════════════════════════════════════════
// المنظومة في تطبيق القادة: منطق البوابة وصفحتها (محض، بلا واجهة)
// ════════════════════════════════════════════════════════════════
// الحال من الخادم (leaders-api: eco.state): عضو أم لا، وأين وُجد حسابه، وما رُبط، وهل يستحق الأدوات. لا شيء هنا يُخزَّن
// إلا تفضيل الوضع الفاتح أو الداكن لصفحة المنظومة وعلامة أن مشهد الدخول عُرض، على هذا الجهاز وحده.
import { SITES } from '../../supabase/functions/_shared/sites.js';

// أدوات المنظومة بترتيب عرضها. gate: home التطبيق نفسه، free لكل عضو، program مجانًا لمن في البرنامج أو أنهاه، subscription باشتراك
export const ECO_TOOLS = [
  { key: 'leaders', name: 'القادة', about: 'برنامجك ومبادرتك وشهادتك.', gate: 'home' },
  { key: 'planner', name: 'المخطِّط', about: 'جدولة المشروع والمسار الحرج والموارد.', gate: 'program', url: SITES.planner },
  { key: 'sspdf', name: 'SSPDF', about: 'قرار محفظة الخدمات بالمعايير والمخاطر.', gate: 'program', url: SITES.sspdf, latin: true },
  { key: 'matrix', name: 'مصفوفة التأثير', about: 'من الهوية الحالية إلى الهوية الاعتبارية الجديدة، في أربع مراحل.', gate: 'subscription', url: SITES.matrix },
];
export const ECO_LINKABLE = ['matrix', 'planner', 'sspdf'];
// أدوات المنظومة من سجلها على الخادم (eco_apps) متى أتت مع الحال: منتج يُضاف أو يُفصل هناك يظهر هنا بلا تحديث للتطبيق.
// قبل ترحيل السجل تبقى القائمة المبنية أعلاه
export const toolsOf = (s) => (Array.isArray(s?.apps) && s.apps.length ? s.apps : ECO_TOOLS);
export const toolName = (k, s) => toolsOf(s).find((t) => t.key === k)?.name || k;

// حسابات وُجدت بالبريد نفسه في أدوات أخرى ولم تُربط بعد: تُعرض عليه ليؤكد ربطها عند الانضمام
export const foundApps = (s) => toolsOf(s).map((t) => t.key).filter((k) => s?.found?.[k] === true && !(s?.links || []).includes(k));
const has = (s, k) => (s?.links || []).includes(k);

// حال أداة للعضو: open مفتوحة له الآن، وlocked ليست له بعد. note سطر واحد تحت اسمها
export function toolState(tool, s) {
  if (tool.gate === 'home') return { open: true, note: 'مرتبط بملفك', here: true };
  const linked = has(s, tool.key);
  if (tool.gate === 'subscription') return linked ? { open: true, note: 'مرتبط بملفك' } : { open: false, note: 'باشتراك' };
  if (tool.gate === 'free') return { open: true, note: linked ? 'مرتبط بملفك' : 'مفتوح لكل عضو' };
  if (linked) return { open: true, note: 'مرتبط بملفك' };
  return s?.eligible ? { open: true, note: 'مفتوح لك مع البرنامج' } : { open: false, note: 'يُفتح لك عند اعتماد مسارك' };
}

export function ledger(s) {
  const tools = toolsOf(s);
  const states = tools.map((t) => toolState(t, s));
  return { linked: (s?.links || []).filter((k) => tools.some((t) => t.key === k)).length, open: states.filter((x) => x.open).length, total: tools.length };
}

// صفوف لوحة الأدوات بمواصفة الأدوات (SSPDF/src/lib/ecoHub.js · hubRows): الأداة الحالية أولًا («أنت هنا»، لا تُضغط)،
// ثم الأدوات الأخرى بترتيب السجل، والمصفوفة صف هادئ أخير. لكل صف حاله (toolState) كما هي
export const ECO_HERE_NOTE = 'أنت هنا';
export function hubRows(s) {
  const all = toolsOf(s).map((t) => ({ ...t, ...toolState(t, s) }));
  const rest = all.filter((t) => !t.here), quiet = (t) => t.key === 'matrix';
  // سجل لا يذكر القادة: صف «أنت هنا» يبقى أولًا باسمه
  const here = all.find((t) => t.here) || { key: 'leaders', name: 'القادة', gate: 'home', open: true, here: true };
  // الاسم اللاتيني يُعزل اتجاهه (<bdi>): بعلامة السجل، أو متى كان الاسم كله لاتينيًّا
  const iso = (t) => ({ ...t, latin: t.latin === true || /^[\x20-\x7E]+$/.test(String(t.name || '')) });
  return [{ ...here, note: ECO_HERE_NOTE }, ...rest.filter((t) => !quiet(t)), ...rest.filter(quiet).map((t) => ({ ...t, quiet: true }))].map(iso);
}

// معيّن بمركز ونصف قطر، لقص الانتقال
// خروج صفحة المنظومة بلا حركة العودة (تخفيف الحركة، أو لا معيّن يُعاد إليه): خفوت قصير ثم تُزال، بمدة خروج لوحة الأدوات
export const ECO_EXIT_MS = 160;
export const diamond = (x, y, r) => `polygon(${x}px ${y - r}px, ${x + r}px ${y}px, ${x}px ${y + r}px, ${x - r}px ${y}px)`;

const THEME_KEY = 'mi_eco_theme';
export const savedTheme = () => { try { const v = localStorage.getItem(THEME_KEY); return v === 'dark' || v === 'light' ? v : null; } catch { return null; } };
export const saveTheme = (v) => { try { localStorage.setItem(THEME_KEY, v); } catch { /* يكفي الوضع في هذه الجلسة */ } };

// مشهد الدخول: كاملًا في أول مرة على هذا الجهاز، وبعدها التسلسل نفسه مضغوطًا بمعامل واحد على مدده وتأخيراته كلها.
// «أول مرة» علامة على الجهاز وحده، بلا حقل في الخادم. تعذّر التخزين يعيد المشهد كاملًا ولا يضر
export const SCENE_FULL_MS = 6190;
export const SCENE_SHORT_MS = 2000;
export const sceneScale = (first) => (first ? 1 : SCENE_SHORT_MS / SCENE_FULL_MS);
const SCENE_KEY = 'mi_eco_scene_seen';
export const sceneSeen = () => { try { return localStorage.getItem(SCENE_KEY) === '1'; } catch { return false; } };
export const markSceneSeen = () => { try { localStorage.setItem(SCENE_KEY, '1'); } catch { /* يُعرض كاملًا في المرة القادمة */ } };
