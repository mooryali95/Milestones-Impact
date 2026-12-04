// ════════════════════════════════════════════════════════════════
// المنظومة في تطبيق القادة: منطق البوابة وصفحتها (محض، بلا واجهة)
// ════════════════════════════════════════════════════════════════
// الحال من الخادم (leaders-api: eco.state): عضو أم لا، وأين وُجد حسابه، وما رُبط، وهل يستحق الأدوات. لا شيء هنا يُخزَّن
// إلا تفضيل الوضع الفاتح أو الداكن لصفحة المنظومة وعلامة أن مشهد الدخول عُرض، على هذا الجهاز وحده.
import { SITES } from '../../supabase/functions/_shared/sites.js';

// أدوات المنظومة بترتيب عرضها. gate: home التطبيق نفسه، free لكل عضو، program مجانًا لمن في البرنامج أو أنهاه، subscription بعضوية المصفوفة
export const ECO_TOOLS = [
  { key: 'leaders', name: 'القادة', about: 'برنامجك ومبادرتك وشهادتك.', gate: 'home' },
  { key: 'planner', name: 'المخطِّط', about: 'جدولة المشروع والمسار الحرج والموارد.', gate: 'program', url: SITES.planner },
  { key: 'sspdf', name: 'SSPDF', about: 'قرار محفظة الخدمات بالمعايير والمخاطر.', gate: 'program', url: SITES.sspdf, latin: true },
  { key: 'matrix', name: 'مصفوفة التأثير', about: 'من الهوية الحالية إلى الهوية الاعتبارية الجديدة، في أربع مراحل.', gate: 'subscription', url: SITES.matrix },
];
// أدوات المنظومة من سجلها على الخادم (eco_apps) متى أتت مع الحال: منتج يُضاف أو يُفصل هناك يظهر هنا بلا تحديث للتطبيق.
// قبل ترحيل السجل تبقى القائمة المبنية أعلاه
export const toolsOf = (s) => (Array.isArray(s?.apps) && s.apps.length ? s.apps : ECO_TOOLS);
export const toolName = (k, s) => toolsOf(s).find((t) => t.key === k)?.name || k;

// حسابات وُجدت بالبريد نفسه في أدوات أخرى ولم تُربط بعد: تُعرض عليه ليؤكد ربطها عند الانضمام
export const foundApps = (s) => toolsOf(s).map((t) => t.key).filter((k) => s?.found?.[k] === true && !(s?.links || []).includes(k));
const has = (s, k) => (s?.links || []).includes(k);

// سطور الحال تحت اسم الأداة: جدول واحد بنص الأدوات نفسه (SSPDF/src/lib/ecoHub.js · ECO_NOTE)، فيقرأ العضو الجملة نفسها أينما فتح اللوحة
export const ECO_NOTE = { here: 'أنت هنا', open: 'مفتوح لك', matrix: 'بعضوية المصفوفة', later: 'يُفتح لك عند اعتماد مسارك' };
// حال أداة للعضو: open مفتوحة له الآن، وإلا فليست له بعد. note سطر واحد تحت اسمها
export function toolState(tool, s) {
  if (tool.gate === 'home') return { open: true, note: ECO_NOTE.open, here: true };
  const linked = has(s, tool.key);
  // ممنوحة له من سجل المنح (eco_grants): مفتوحة كالمستحقة بالبرنامج
  if (Array.isArray(s?.granted) && s.granted.includes(tool.key)) return { open: true, note: ECO_NOTE.open };
  if (tool.gate === 'subscription') return linked ? { open: true, note: ECO_NOTE.open } : { open: false, note: ECO_NOTE.matrix };
  if (tool.gate === 'free' || linked || s?.eligible) return { open: true, note: ECO_NOTE.open };
  return { open: false, note: ECO_NOTE.later };
}

export function ledger(s) {
  const tools = toolsOf(s);
  const states = tools.map((t) => toolState(t, s));
  return { linked: (s?.links || []).filter((k) => tools.some((t) => t.key === k)).length, open: states.filter((x) => x.open).length, total: tools.length };
}

// رموز الأدوات (قرار المالك 2026-12-03): لكل أداة رمز من هوية المعيّن الأم، يُرسم داخل معيّنها في شبكة الأدوات. جدول واحد بالنص نفسه
// في الأدوات (SSPDF/src/lib/ecoHub.js · ECO_GLYPH، والمخطِّط)، ويحرس تطابقه eco-glyph.test.js ببصمته. القيمة مسارات SVG في إطار 24×24
// بخط 1.9 ونهايات مستديرة. ثابت محلي وحده: لا يدخله نص من الخادم، ومفتاح لا يعرفه الجدول يأخذ المعيّن البسيط (ECO_GLYPH_ANY)
export const ECO_GLYPH = {
  leaders: '<path d="M5 17l7-7 7 7"/><path d="M12 3.2l2.3 2.3-2.3 2.3-2.3-2.3z" fill="currentColor" stroke="none"/>',
  planner: '<path d="M4 7h9"/><path d="M9 12h11"/><path d="M6 17h7"/>',
  sspdf: '<path d="M12 20v-6"/><path d="M12 14L6.5 8.5"/><path d="M12 14l5.5-5.5"/><path d="M17.5 3.6l2.4 2.4-2.4 2.4-2.4-2.4z" fill="currentColor" stroke="none"/><path d="M6.5 4.4l1.8 1.8-1.8 1.8-1.8-1.8z" stroke-width="1.5"/>',
  matrix: '<path d="M12 2.8l3 3-3 3-3-3z"/><path d="M5.8 9l3 3-3 3-3-3z"/><path d="M18.2 9l3 3-3 3-3-3z"/><path d="M12 15.2l3 3-3 3-3-3z" fill="currentColor"/>',
};
export const ECO_GLYPH_ANY = '<path d="M12 6l6 6-6 6-6-6z"/>';
// مسارات الرمز سمات جاهزة لعناصر <path> في React (stroke-width تصير strokeWidth): تُقرأ من الثابت المحلي وحده، بلا حقن نص
const camel = (k) => k.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
export const glyphPaths = (key) => [...(Object.prototype.hasOwnProperty.call(ECO_GLYPH, key) ? ECO_GLYPH[key] : ECO_GLYPH_ANY).matchAll(/<path ([^>]*?)\/>/g)]
  .map((m) => Object.fromEntries([...m[1].matchAll(/([a-z-]+)="([^"]*)"/g)].map((a) => [camel(a[1]), a[2]])));

// صفوف لوحة الأدوات بمواصفة الأدوات (SSPDF/src/lib/ecoHub.js · hubRows): الأداة الحالية أولًا («أنت هنا»، لا تُضغط)،
// ثم الأدوات الأخرى بترتيب السجل، والمصفوفة صف هادئ أخير. لكل صف حاله (toolState) كما هي
export const ECO_HERE_NOTE = ECO_NOTE.here;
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

// مشهد الدخول: تسلسل واحد مدده وتأخيراته مكتوبة في EcoGate.jsx على طول أصلي (SCENE_BASE_MS)، وتُضرب كلها في معامل واحد:
// نحو 3.2 ثانية في أول مرة على هذا الجهاز، وبعدها نحو 700 مللي ثانية فلا يُرى منه إلا انفتاح المعيّن (قرار المالك 2026-12-03).
// «أول مرة» علامة على الجهاز وحده، بلا حقل في الخادم. تعذّر التخزين يعيد مدة أول مرة ولا يضر
export const SCENE_BASE_MS = 6190;
export const SCENE_FULL_MS = 3200;
export const SCENE_SHORT_MS = 700;
export const sceneScale = (first) => (first ? SCENE_FULL_MS : SCENE_SHORT_MS) / SCENE_BASE_MS;
const SCENE_KEY = 'mi_eco_scene_seen';
export const sceneSeen = () => { try { return localStorage.getItem(SCENE_KEY) === '1'; } catch { return false; } };
export const markSceneSeen = () => { try { localStorage.setItem(SCENE_KEY, '1'); } catch { /* يُعرض كاملًا في المرة القادمة */ } };
