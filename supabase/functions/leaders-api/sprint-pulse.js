// رأي المشارك بعد كل سبرنت: سؤالان بنقرة، اختياريان. الأسئلة وخلاصتها المجمَّعة في مكان واحد يقرؤه المشارك ولوحة البناء.
// أقل من خمسة لا يُعرض منهم شيء، فلا يُستدل برقم على صاحبه.
import { participantsAr } from './labels.js';

export const PULSE_MIN = 5;
export const PULSE_AR = Object.freeze({
  title: 'سؤالان عن', note: 'اختياريان، ولا يؤثران في تقييمك. يرى فريق البرنامج خلاصتهما بلا أسماء.', later: 'تخطَّ السؤالين', thanks: 'وصلنا رأيك، شكرًا لك.',
});
export const PULSE_ASKS = Object.freeze([
  { key: 'useful', ask: 'هل ستستعمل ما عملته فيه؟', options: ['نعم', 'بعضه', 'لا'] },
  { key: 'hours', ask: 'كم أخذ من وقتك؟', options: ['أقل من ساعتين', 'من 2 إلى 4 ساعات', 'من 4 إلى 6 ساعات', 'أكثر من 6 ساعات'] },
]);
/** @param {string} key @param {unknown} v */
export const pulseOk = (key, v) => Number.isInteger(v) && Number(v) >= 1 && Number(v) <= (PULSE_ASKS.find((a) => a.key === key)?.options.length || 0);

// العدد إلى أقرب خمسة أدنى، والرأي بثلاث درجات لا بنسبة: إجابة واحدة جديدة لا تُقرأ من تغيّر السطر
const band = (/** @type {number} */ n) => Math.floor(n / PULSE_MIN) * PULSE_MIN;
const SHARE_AR = Object.freeze({ most: 'أغلبهم', half: 'نحو نصفهم', few: 'قليل منهم' });

/** خلاصة كل سبرنت من صفوفه: من سيستعمل ما عمله أو بعضه، والوسيط من فئات الوقت. كل سؤال وحده بحده الأدنى
 * @param {{ stage_key: string, useful?: number | null, hours?: number | null }[]} rows
 * @returns {Record<string, { useful: { n: number, share: 'most' | 'half' | 'few' } | null, hours: { n: number, mid: number } | null }>} */
export function pulseSummary(rows) {
  /** @type {Record<string, { useful: number[], hours: number[] }>} */
  const by = {};
  for (const r of rows) for (const k of /** @type {const} */ (['useful', 'hours'])) if (pulseOk(k, r[k])) (by[r.stage_key] ||= { useful: [], hours: [] })[k].push(Number(r[k]));
  return Object.fromEntries(Object.entries(by).map(([key, v]) => {
    const h = v.hours.sort((a, b) => a - b), yes = v.useful.filter((x) => x <= 2).length / (v.useful.length || 1);
    return [key, {
      useful: v.useful.length >= PULSE_MIN ? { n: band(v.useful.length), share: yes > 0.6 ? 'most' : yes >= 0.4 ? 'half' : 'few' } : null,
      hours: h.length >= PULSE_MIN ? { n: band(h.length), mid: h[Math.floor((h.length - 1) / 2)] } : null,
    }];
  }).filter(([, v]) => /** @type {any} */ (v).useful || /** @type {any} */ (v).hours));
}
/** سطر اللوحة: «أغلبهم سيستعملون ما عملوه أو بعضه، والوقت الفعلي غالبًا من 2 إلى 4 ساعات (10 مشاركين فأكثر)». لكل سؤال عدده إن اختلفا @param {any} s */
export function pulseLine(s) {
  if (!s) return '';
  const n = (/** @type {any} */ x) => ` (${participantsAr(x.n)} فأكثر)`;
  const one = !s.useful || !s.hours || s.useful.n === s.hours.n;
  return [s.useful && `${SHARE_AR[/** @type {'most'} */ (s.useful.share)]} سيستعملون ما عملوه أو بعضه${one ? '' : n(s.useful)}`,
    s.hours && `الوقت الفعلي غالبًا ${PULSE_ASKS[1].options[s.hours.mid - 1]}${one ? '' : n(s.hours)}`].filter(Boolean).join('، و') + (one ? n(s.useful || s.hours) : '');
}
