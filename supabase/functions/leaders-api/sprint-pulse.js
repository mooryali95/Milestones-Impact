// رأي المشارك بعد كل سبرنت: سؤالان بنقرة، اختياريان. الأسئلة وخلاصتها المجمَّعة في مكان واحد يقرؤه المشارك ولوحة البناء.
// أقل من خمسة لا يُعرض منهم شيء، فلا يُستدل برقم على صاحبه.
import { participantsAr } from './labels.js';

export const PULSE_MIN = 5;
export const PULSE_AR = Object.freeze({
  title: 'سؤالان عن', note: 'لا يؤثران في تقييمك. يراهما فريق البرنامج مجموعة بلا أسماء.', later: 'ليس الآن', thanks: 'وصلنا رأيك، شكرًا لك.',
});
export const PULSE_ASKS = Object.freeze([
  { key: 'useful', ask: 'هل ستستعمل ما عملته فيه؟', options: ['نعم', 'بعضه', 'لا'] },
  { key: 'hours', ask: 'كم أخذ من وقتك؟', options: ['أقل من ساعتين', 'من 2 إلى 4 ساعات', 'من 4 إلى 6 ساعات', 'أكثر من 6 ساعات'] },
]);
/** @param {string} key @param {unknown} v */
export const pulseOk = (key, v) => Number.isInteger(v) && Number(v) >= 1 && Number(v) <= (PULSE_ASKS.find((a) => a.key === key)?.options.length || 0);

/** خلاصة كل سبرنت من صفوفه: نسبة من سيستعمل ما بناه، والوسيط من فئات الوقت. كل سؤال وحده بحده الأدنى
 * @param {{ stage_key: string, useful?: number | null, hours?: number | null }[]} rows
 * @returns {Record<string, { useful: { n: number, pct: number } | null, hours: { n: number, mid: number } | null }>} */
export function pulseSummary(rows) {
  /** @type {Record<string, { useful: number[], hours: number[] }>} */
  const by = {};
  for (const r of rows) for (const k of /** @type {const} */ (['useful', 'hours'])) if (pulseOk(k, r[k])) (by[r.stage_key] ||= { useful: [], hours: [] })[k].push(Number(r[k]));
  return Object.fromEntries(Object.entries(by).map(([key, v]) => {
    const h = v.hours.sort((a, b) => a - b);
    return [key, {
      useful: v.useful.length >= PULSE_MIN ? { n: v.useful.length, pct: Math.round((v.useful.filter((x) => x === 1).length / v.useful.length) * 100) } : null,
      hours: h.length >= PULSE_MIN ? { n: h.length, mid: h[Math.floor((h.length - 1) / 2)] } : null,
    }];
  }).filter(([, v]) => /** @type {any} */ (v).useful || /** @type {any} */ (v).hours));
}
/** سطر اللوحة: «80% سيستعملون ما بنوه، ووقته غالبًا من 2 إلى 4 ساعات (12 إجابة)» @param {any} s */
export function pulseLine(s) {
  if (!s) return '';
  const n = Math.max(s.useful?.n || 0, s.hours?.n || 0);
  return `${[s.useful && `${s.useful.pct}% سيستعملون ما عملوه`, s.hours && `الوقت الفعلي غالبًا ${PULSE_ASKS[1].options[s.hours.mid - 1]}`].filter(Boolean).join('، و')} (${participantsAr(n)})`;
}
