// ════════════════════════════════════════════════════════════════
// الأيام المحجوبة (تصور السبرنتات 5.6): رمضان والعيدان وما يضيفه المدير، في مكان واحد
// ════════════════════════════════════════════════════════════════
// القائمة إعداد عام (settings.js: blackout.ranges) يحفظه المدير، وفارغة ما لم يحفظها. ما فيها لا يقع فيه يوم حضور ولا نهاية سبرنت،
// ويُمد السبرنت بقدر ما وقع منها داخله فلا تنقص أيام عمله. ولا تتحرك خطة محفوظة بتغيير القائمة: تسري على ما يُولَّد بعدها.
// دوال نقية يقرؤها التوزيع (cohort-plan.js) والأيام (nadwa-days.js) والمعالج، فلا تختلف المعاينة عن المحفوظ.
export const BLACKOUT_MAX = 24;
export const BLACKOUT_DAYS_MAX = 60;
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const DAY = 864e5;
const ms = (iso) => Date.parse(`${iso}T00:00:00Z`);
const isoOf = (t) => new Date(t).toISOString().slice(0, 10);
const real = (v) => typeof v === 'string' && ISO.test(v) && !Number.isNaN(ms(v)) && isoOf(ms(v)) === v;
/** @typedef {{ title: string, from: string, to: string }} Range */

/** تنظيف القائمة مرتبةً، أو { error } بسطرها @param {any} v @returns {{ value?: Range[], error?: string }} */
export function cleanRanges(v) {
  if (!Array.isArray(v)) return { error: 'قائمة فترات مطلوبة' };
  if (v.length > BLACKOUT_MAX) return { error: `لا تزيد على ${BLACKOUT_MAX} فترة` };
  const out = [];
  for (const x of v) {
    const title = String(x?.title ?? '').trim().slice(0, 60);
    if (!title) return { error: 'اكتب اسم كل فترة' };
    if (!real(x?.from) || !real(x?.to)) return { error: `حدد بداية «${title}» ونهايتها` };
    if (x.to < x.from) return { error: `نهاية «${title}» قبل بدايتها` };
    if ((ms(x.to) - ms(x.from)) / DAY + 1 > BLACKOUT_DAYS_MAX) return { error: `«${title}» أطول من ${BLACKOUT_DAYS_MAX} يومًا` };
    out.push({ title, from: x.from, to: x.to });
  }
  return { value: out.sort((a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to)) };
}
/** الفترة التي يقع فيها اليوم، أو null @param {string | null | undefined} iso @param {Range[] | null | undefined} ranges */
export const blockedAt = (iso, ranges) => (iso ? (ranges || []).find((r) => iso >= r.from && iso <= r.to) || null : null);
/** ما يتقاطع مع المدة من الفترات @param {Range[] | null | undefined} ranges @param {string} from @param {string} to @returns {Range[]} */
export const rangesIn = (ranges, from, to) => (ranges || []).filter((r) => r.from <= to && r.to >= from);
/** عدد الأيام المحجوبة بين تاريخين شاملين، بلا عد يوم مرتين @param {string} from @param {string} to @param {Range[] | null | undefined} ranges */
export function blockedDays(from, to, ranges) {
  let n = 0, seen = '';
  for (const r of [...rangesIn(ranges, from, to)].sort((a, b) => a.from.localeCompare(b.from))) {
    const a = [r.from, from, seen ? isoOf(ms(seen) + DAY) : from].sort().pop() || from, b = r.to < to ? r.to : to;
    if (b >= a) { n += (ms(b) - ms(a)) / DAY + 1; seen = b; }
  }
  return n;
}
/** أيام العمل بين تاريخين (بلا الأول ومع الثاني)، وسالبة إن سبق الثاني @param {string} a @param {string} b @param {Range[] | null | undefined} ranges */
export function freeBetween(a, b, ranges) {
  if (b < a) return -freeBetween(b, a, ranges);
  return b === a ? 0 : (ms(b) - ms(a)) / DAY - blockedDays(isoOf(ms(a) + DAY), b, ranges);
}
/** آخر يوم من n أيام عمل تبدأ من from @param {string} from @param {number} n @param {Range[] | null | undefined} ranges */
export function freeEnd(from, n, ranges) {
  let d = from, left = Math.max(1, n);
  for (let i = 0; i < 2000; i++) {
    if (!blockedAt(d, ranges)) left -= 1;
    if (left <= 0) break;
    d = isoOf(ms(d) + DAY);
  }
  return d;
}

// ── اقتراح رمضان والعيدين بتقويم أم القرى ──
// رمضان كله، والفطر من 1 إلى 4 شوال، والأضحى من 9 إلى 12 ذي الحجة. اقتراح يعدّله المدير ويحفظه، فالإعلان الرسمي قد يقدّم يومًا أو يؤخره
const HIJRI = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { year: 'numeric', month: 'numeric', day: 'numeric', timeZone: 'UTC' });
/** @param {number} t */
const hijri = (t) => { const p = Object.fromEntries(HIJRI.formatToParts(new Date(t)).map((x) => [x.type, x.value])); return { y: parseInt(p.year || p.relatedYear, 10), m: Number(p.month), d: Number(p.day) }; };
/** @param {string} from @param {string} to @returns {Range[]} */
export function hijriBreaks(from, to) {
  /** @type {Map<string, Range>} */
  const out = new Map();
  for (let t = ms(from) - 35 * DAY; t <= ms(to) + 35 * DAY; t += DAY) {
    const h = hijri(t);
    const name = h.m === 9 ? 'رمضان' : h.m === 10 && h.d <= 4 ? 'عيد الفطر' : h.m === 12 && h.d >= 9 && h.d <= 12 ? 'عيد الأضحى' : null;
    if (!name) continue;
    const k = `${name} ${h.y}`, d = isoOf(t), x = out.get(k);
    if (x) x.to = d; else out.set(k, { title: k, from: d, to: d });
  }
  return [...out.values()].filter((r) => r.from <= to && r.to >= from).sort((a, b) => a.from.localeCompare(b.from));
}

// ── التاريخ الهجري نصًا (رابط التقويم) ──
const HIJRI_MONTHS = ['محرم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة', 'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'];
/** «12 رجب 1448هـ» بتقويم أم القرى @param {string} iso */
export const hijriAr = (iso) => { const h = hijri(ms(iso)); return `${h.d} ${HIJRI_MONTHS[h.m - 1]} ${h.y}هـ`; };
/** أول يوم من كل شهر هجري بين تاريخين @param {string} from @param {string} to @returns {{ date: string, title: string }[]} */
export function hijriMonths(from, to) {
  const out = [];
  for (let t = ms(from); t <= ms(to); t += DAY) {
    const h = hijri(t);
    if (h.d === 1) out.push({ date: isoOf(t), title: `${HIJRI_MONTHS[h.m - 1]} ${h.y}هـ` });
  }
  return out;
}
