// ════════════════════════════════════════════════════════════════
// اسم المشارك عند من يحكم على العمل وحده (محكّم اللجنة، والرأي الثاني): منطق خالص بلا قاعدة ولا وقت
// ════════════════════════════════════════════════════════════════
// «مشارك 312»: رقم من بصمة أول نسخة أُسندت للمشارك في الدفعة، لا من اسمه ولا جهته ولا درجته ولا ترتيب تقديمه، فلا يدل على
// شيء. واحد لكل أعضاء اللجنة، وثابت: الإسنادات تُضاف ولا يُعاد ترتيبها، والتصادم يُحل لصالح الأقدم إسنادًا.
import { BLIND_AR } from './labels.js';

const BASE = 100, SPAN = 900;
/** بصمة 32 بت (FNV-1a) @param {string} text */
const hash = (text) => { let h = 0x811c9dc5; for (const c of String(text)) { h ^= c.codePointAt(0) || 0; h = Math.imul(h, 0x01000193) >>> 0; } return h; };

/**
 * رقم كل مشارك في مجموعة واحدة (إسنادات دفعة، أو طلبات خبير). seed: معرّف عشوائي للبند (النسخة أو الطلب)
 * @param {{ participant_id: string, seed?: string|null, created_at?: string|null, id?: string|null }[]} rows @returns {Map<string, number>}
 */
export function blindNumbers(rows) {
  const at = (/** @type {any} */ r) => { const t = Date.parse(r.created_at || ''); return Number.isFinite(t) ? t : 0; };
  const list = [...(rows || [])].filter((r) => r?.participant_id).sort((a, b) => at(a) - at(b) || String(a.id || '').localeCompare(String(b.id || '')));
  /** @type {Map<string, number>} */ const out = new Map();
  const used = new Set();
  for (const r of list) {
    if (out.has(r.participant_id)) continue;
    const h = hash(r.seed || r.id || r.participant_id);
    let n = BASE + (h % SPAN), step = 0;
    // امتلأت الخانات الثلاث: ألف بعد ألف
    while (used.has(n)) { step += 1; n = BASE + ((h + step) % SPAN) + 1000 * Math.floor(step / SPAN); }
    used.add(n);
    out.set(r.participant_id, n);
  }
  return out;
}

/** @param {number|null|undefined} n */
export const blindLabel = (n) => (n ? BLIND_AR.name(n) : BLIND_AR.unknown);
/** الرقم من الاسم المحايد، أو null @param {string|null|undefined} label */
export const blindNo = (label) => { const m = /(\d+)$/.exec(String(label || '')); return m ? Number(m[1]) : null; };
