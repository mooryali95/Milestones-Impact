// قرينة المفردات في الخيارات: هل يُعرف المفتاح من كلمات الخيارات وحدها، دون قراءة السؤال؟ مقياس صافٍ بلا شبكة ولا عشوائية.
// عدّاد كلمات بسيط يتعلم من مفاتيح بقية البنك (بلا الفقرة وشقيقاتها: الصيغة ب والتوأم) أي الكلمات تكثر في المفتاح وأيها في
// المشتتات، ثم يختار. التخمين 25%. نسبة عالية تعني أن للمفتاح لغة تخصه يلتقطها من يحسن أداء الاختبارات بلا معرفة.
// لا يقدّر درجة إنسان (المشارك لا يملك المفاتيح)، ويكشف وجود النمط ويقارن نسختين من البنك (تدقيق 2026-12-24).
import { isChoice, keyIndex } from './lengths.mjs';

const MARKS = /[\u064B-\u0652\u0640]/g;
export const words = (s) => [...new Set(String(s).replace(MARKS, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
  .split(/[^\u0621-\u064AA-Za-z0-9]+/).filter(Boolean)
  .map((w) => w.replace(/^(?:و|ف)?(?:ال|لل|بال)(?=.{3,})/, '')).filter((w) => w.length > 1))];
// الفقرة وشقيقاتها موقف واحد: M-S5 وM-S5B وM-S5T
export const family = (code) => String(code).replace(/[BT]$/, '');

/** فقرات الاختيار بلا تكرار بين الأداتين: النص نفسه في المبدئي والبعدي فقرة واحدة */
export const uniqueChoices = (items) => [...new Map(items.filter(isChoice).map((q) => [q.code, q])).values()];

/** حصة ما يصيبه العدّاد من المفاتيح لكل جانب، وما أصابه من الفقرات */
export function wordCounter(items) {
  const qs = uniqueChoices(items);
  const bags = qs.map((q) => ({ q, fam: family(q.code), k: keyIndex(q), w: q.options.map((o) => words(o.label)) }));
  const total = { key: new Map(), other: new Map(), nk: 0, no: 0 };
  const add = (t, b, sign) => b.w.forEach((ws, i) => {
    const m = i === b.k ? t.key : t.other;
    if (i === b.k) t.nk += sign; else t.no += sign;
    for (const w of ws) m.set(w, (m.get(w) || 0) + sign);
  });
  for (const b of bags) add(total, b, 1);
  const hits = [];
  for (const b of bags) {
    const kin = bags.filter((x) => x.fam === b.fam);
    for (const x of kin) add(total, x, -1);
    const weight = (w) => Math.log(((total.key.get(w) || 0) + 0.5) / (total.nk + 1)) - Math.log(((total.other.get(w) || 0) + 0.5) / (total.no + 1));
    const known = (w) => (total.key.get(w) || 0) + (total.other.get(w) || 0) > 0;
    const s = b.w.map((ws) => ws.filter(known).reduce((a, w) => a + weight(w), 0));
    const best = s.indexOf(Math.max(...s));
    if (best === b.k) hits.push(b.q.code);
    for (const x of kin) add(total, x, 1);
  }
  const share = (t) => { const of = qs.filter((q) => !t || q.tier === t); return Math.round((100 * of.filter((q) => hits.includes(q.code)).length) / of.length); };
  return { all: share(null), knowledge: share('knowledge'), skill: share('skill'), n: qs.length, hits };
}

// كلمات تدين الخيار بنفسها، فيسقط قبل أن يُقرأ السؤال
export const SELF_BLAME = /(فور[اً]+|كما هو|كما هي|الاكتفاء|يُكتفى|تجاهل|لأنه|لأن |حفاظ[اً]+ على|حتى لا|تأجيل)/;
/** فقرات تحمل مشتتاتها الثلاثة كلها كلمة تدينها، ومفتاحها بلا مثلها */
export const selfBlamed = (items) => uniqueChoices(items).filter((q) => {
  const k = keyIndex(q);
  return !SELF_BLAME.test(q.options[k].label) && q.options.every((o, i) => i === k || SELF_BLAME.test(o.label));
}).map((q) => q.code);
