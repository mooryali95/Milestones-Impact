// قوالب ملاحظة الإعادة (سرعة القرار في بوابة الخبير): القائمة الثابتة من labels.js، وقوالب الخبير في جهازه وحده (localStorage)
// القالب يُدرج في الملاحظة نصًا يُحرَّر، ولا يُرسل شيء به وحده
export const TPL_KEY = 'mi_xp_note_templates';
export const TPL_MAX = 8;
export const TPL_LEN = 400;

const store = () => { try { return globalThis.localStorage || null; } catch { return null; } };

export function readMine(s = store()) {
  try {
    const v = JSON.parse(s?.getItem(TPL_KEY) || '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x.trim()).slice(0, TPL_MAX) : [];
  } catch { return []; }
}

function writeMine(list, s = store()) {
  try { s?.setItem(TPL_KEY, JSON.stringify(list)); return true; } catch { return false; }
}

/** يحفظ نص الملاحظة قالبًا: { ok, list, full } */
export function saveMine(text, s = store()) {
  const t = String(text || '').trim().slice(0, TPL_LEN);
  const list = readMine(s);
  if (!t) return { ok: false, list };
  if (list.includes(t)) return { ok: true, list };
  if (list.length >= TPL_MAX) return { ok: false, list, full: true };
  const next = [...list, t];
  return { ok: writeMine(next, s), list: next };
}

export function removeMine(text, s = store()) {
  const next = readMine(s).filter((x) => x !== text);
  writeMine(next, s);
  return next;
}

/** يُدرج القالب في الملاحظة: سطر جديد بعد ما كُتب، ولا يتكرر قالب مدرج، وفي حد طول الحقل */
export function insertTemplate(note, tpl, max = 4000) {
  const cur = String(note || '');
  const t = String(tpl || '').trim();
  if (!t || cur.includes(t)) return cur;
  const out = cur.trim() ? `${cur.replace(/\s+$/, '')}\n${t}` : t;
  return out.slice(0, max);
}
