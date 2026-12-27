// بنك المحتوى: الرف وجملة الصدر ووصف المادة بكلمات. حساب بلا واجهة، والمواد من admin.catalog
import { DIM, DIMS, LVL } from './leaders.js';
import { CONTENT_KIND, trackLevels } from './methodology.js';
import { countAr } from '../../supabase/functions/leaders-api/labels.js';

export const itemsAr = (n) => countAr(n, 'مادة واحدة', 'مادتان', 'مواد', 'مادة');
// كما تقرؤهما contentApplies وcurriculumStatus: الحقل الذي لم يصل ليس إيقافًا ولا اختيارًا
export const isOff = (c) => c.active === false;
export const isOpt = (c) => c.required === false;
export const minutesOf = (c) => (Number(c.minutes) > 0 ? Number(c.minutes) : null);

/** الأقسام الأربعة بترتيبها: للجميع ثم الأطر، ومواد كل قسم بترتيب البنك */
export function shelfOf(items) {
  return [[null, 'للجميع'], ...DIMS.map((d) => [d, DIM[d]])].map(([dim, label]) => {
    const list = items.filter((x) => (x.dimension || null) === dim).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
    return { dim, label, list, off: list.filter(isOff).length };
  });
}

// الارتفاع خطي حتى الساعة. مادة أطول تملأ العمود وتُقطع من أعلاه، فلا تسوّي بقية الرف بالأرض. وأقل مقياس 20 دقيقة
// كي لا تبدو مادة من ثلاث دقائق طويلة حين تكون وحدها
export const CUT_AT = 60;
const LOW = 20;
export function barsOf(items) {
  const top = Math.min(CUT_AT, Math.max(LOW, ...items.map((c) => minutesOf(c) || 0)));
  return (c) => {
    const m = minutesOf(c);
    return { h: m ? Math.min(100, Math.max(8, Math.round((m / top) * 100))) : 3, cut: !!m && m > CUT_AT };
  };
}
/** مفتاح الرف: يذكر ما فيه وحده */
export function shelfKey(items) {
  const has = (f) => items.some(f);
  return ['كل عمود مادة وارتفاعه مدتها', has((c) => isOpt(c) && !isOff(c)) && 'والباهت اختياري', has(isOff) && 'والمفرغ موقوف',
    has((c) => !minutesOf(c)) && 'والخط الرفيع بلا مدة', has((c) => minutesOf(c) > CUT_AT) && 'والمقطوع أعلاه أطول من ساعة'].filter(Boolean).join('، ');
}
const offAr = (n, off) => (!off ? '' : off < n ? `، الموقوف منها ${off}` : n === 1 ? ' موقوفة' : '، كلها موقوفة');
const groupAr = (g) => `${g.label}: ${g.list.length ? itemsAr(g.list.length) + offAr(g.list.length, g.off) : 'فارغ'}`;
/** الرف نصًا لقارئ الشاشة */
export const shelfAr = (groups) => groups.map(groupAr).join('. ');

const all = (dims, last) => dims.map((g) => g.label).join(' و') + last;
/** جملة الصدر وسطرها: الإطار الفارغ أولًا، والذي مواده كلها موقوفة يُقال كذلك ولا يُدّعى فراغه */
export function bankLine(items, groups = shelfOf(items)) {
  const n = items.length, off = items.filter(isOff).length;
  if (!n) return { say: 'لا مواد في البنك بعد', sub: 'المادة تُضاف مرة واحدة، فتظهر لكل مسار يناسبها' };
  const head = itemsAr(n), paused = off ? `${itemsAr(off)}${off === 2 ? ' موقوفتان' : ' موقوفة'}` : null;
  if (off === n) return { say: n === 1 ? 'مادة واحدة، وهي موقوفة' : n === 2 ? 'مادتان، وكلتاهما موقوفة' : `${head}، وكلها موقوفة`, sub: 'لا يصل المشاركين منها شيء' };
  const dims = groups.filter((g) => g.dim);
  const bare = dims.filter((g) => !g.list.length), still = dims.filter((g) => g.list.length && g.off === g.list.length);
  const stillAr = !still.length ? null : still.length === 1 && still[0].off === 1 ? `مادة ${still[0].label} الوحيدة موقوفة` : `مواد ${all(still, ' كلها موقوفة')}`;
  // ما حُصر في مسارات أو استُثنيت منه مسارات ليس للجميع وإن كان في قسمهم
  const wide = items.every((c) => !c.track_keys?.length && !c.exclude_tracks?.length);
  if (bare.length === dims.length) return { say: `${head}${wide ? ' للجميع' : ''}، ولا مادة لأي إطار`, sub: paused };
  if (bare.length) return { say: `${head}، و${all(bare, bare.length === 1 ? ' بلا مادة واحدة' : ' بلا مادة')}`, sub: stillAr || paused };
  if (still.length) return { say: `${head}، و${stillAr}`, sub: paused };
  return { say: `${head}، وفي كل إطار مادة تعمل`, sub: paused };
}

/** المدة رقمًا ووحدته، والواحدة والاثنتان كلمة وحدها */
export function minutesParts(c) {
  const n = minutesOf(c);
  if (!n) return { unit: 'بلا مدة' };
  return n === 1 ? { unit: 'دقيقة واحدة' } : n === 2 ? { unit: 'دقيقتان' } : { n, unit: countAr(n, '', '', 'دقائق', 'دقيقة').replace(/^\d+ /, '') };
}
export const minutesAr = (c) => { const p = minutesParts(c); return p.n ? `${p.n} ${p.unit}` : p.unit; };
// «ملف (PDF أو عرض)» في النموذج يشرح ما يُرفع، والصف يكفيه الاسم
export const kindAr = (k) => (CONTENT_KIND[k] || 'مادة').replace(/\s*\(.*$/, '');

/** اسم المسار، ومن لا اسم له بمستوياته الثلاثة لا برمزه */
export function trackName(key, tracks) {
  const t = (tracks || []).find((x) => x.key === key)?.title_ar;
  if (t) return t;
  const lv = trackLevels(key), names = DIMS.map((d) => LVL[lv[d]]).filter(Boolean);
  return names.length === DIMS.length ? `مسار بلا اسم (${names.join('، ')})` : 'مسار بلا اسم';
}
// أسماء المسارات تبدأ بكلمة «مسار»، والجملة تقولها قبلها
const quoted = (keys, tracks, max) => {
  const rest = keys.length > max + 1 ? keys.length - max : 0;
  return (rest ? keys.slice(0, max) : keys).map((k) => `«${trackName(k, tracks).replace(/^مسار (?!بلا اسم)/, '')}»`).join(' و') + (rest ? ` و${countAr(rest, 'مسار واحد', 'مساران', 'مسارات', 'مسارًا')} غيرها` : '');
};
/** لمن المادة داخل قسمها، بترتيب contentApplies: المسارات المسماة تتقدم على الوسم، ثم المستوى، ثم المستثنى. فارغ: لكل أهل قسمها. max: كم اسمًا يُكتب قبل «غيرها» */
export function audienceParts(c, tracks, max = Infinity) {
  const only = c.track_keys || [], not = c.exclude_tracks || [], out = [];
  if (only.length) out.push(`${only.length === 1 ? 'لمسار' : 'لمسارات'} ${quoted(only, tracks, max)}${only.length === 1 ? ' وحده' : only.length > max + 1 ? '' : ' وحدها'}`);
  else if (c.dimension && c.only_level) out.push(`لل${LVL[c.only_level]} وحده`);
  else if (c.dimension && c.min_level) out.push(c.min_level === 'advanced' ? `لل${LVL.advanced} وحده` : `من ال${LVL[c.min_level]} فأعلى`);
  if (not.length) out.push(`${not.length === 1 ? 'عدا مسار' : 'عدا مسارات'} ${quoted(not, tracks, max)}`);
  return out;
}

/** أبواب الكتاب مجمعة بإطارها كما رتبها الخادم */
export function chaptersBy(chapters) {
  const out = [];
  for (const c of chapters) {
    const at = out.find((g) => g.dim === c.dimension);
    if (at) at.list.push(c); else out.push({ dim: c.dimension, label: DIM[c.dimension] || '', list: [c] });
  }
  return out;
}
