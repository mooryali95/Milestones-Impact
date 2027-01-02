// ════════════════════════════════════════════════════════════════
// شاشة المراجعة: منطق الطابور والحقول، خالص بلا React ولا خادم
// ════════════════════════════════════════════════════════════════
// البنود من صندوق «ينتظرني» نفسه (admin.inbox) بترتيبه، فلا قائمة ثانية. ما يُقرَّر هنا يبقى في الطابور معلَّمًا «تم»
// حتى تُغادر الشاشة، وما قرره غيرك يخرج منه.

import { INBOX_KINDS } from '../../supabase/functions/leaders-api/inbox.js';
import { readSessionDraft, writeSessionDraft } from './session-draft.js';

// المفتاح نوع البند ومعرّفه: وصفه قد يتغير بين تحديثين (متطوع شغر له مقعد) وهو البند نفسه. ومعرّف بنود لجنة التحكيم
// يتكرر (صف لكل محكّم)، فيميّزها وصفها
const REPEATED = new Set(['panel_overdue', 'panel_stuck', 'panel_below_quorum', 'panel_no_summary']);
export const keyOf = (i) => (REPEATED.has(i.kind) ? `${i.kind}|${i.id}|${i.sub || ''}` : `${i.kind}|${i.id}`);

/**
 * الطابور بعد كل تحديث للصندوق: الترتيب الأول ثابت، والجديد في آخره، وما خرج من الصندوق يسقط ما لم يُقرَّر هنا.
 * @param {any[]} before ما كان معروضًا
 * @param {any[]} items بنود الصندوق الآن
 * والمفتوح يبقى تحت يد من يقرؤه ولو خرج، فلا يحل محله شخص آخر والأزرار في مكانها. القرار فيه يرفضه الخادم (queue-guard.ts).
 * @param {Record<string, any>} log ما قُرّر هنا بمفتاحه
 * @param {string | null} open مفتاح البند المفتوح
 */
export function mergeQueue(before, items, log, open = null) {
  const now = new Map(items.map((i) => [keyOf(i), i]));
  const kept = before.filter((i) => now.has(keyOf(i)) || log[keyOf(i)] || keyOf(i) === open).map((i) => now.get(keyOf(i)) || i);
  const have = new Set(kept.map(keyOf));
  return [...kept, ...items.filter((i) => !have.has(keyOf(i)))];
}

/** سجل ما قُرّر هنا بعد تحديث الصندوق: يسقط منه ما عاد ينتظر بوقت غير الذي قُرّر فيه. لا تغيّر: السجل نفسه */
export function reopened(log, items) {
  const back = items.filter((i) => { const l = log[keyOf(i)]; return l?.state === 'done' && l.at !== undefined && l.at !== i.at; });
  if (!back.length) return log;
  const n = { ...log };
  for (const i of back) delete n[keyOf(i)];
  return n;
}

/** البند المفتوح التالي بعد key، ثم من أول القائمة. لا شيء بقي: null. closed: ما قُرِّر أو أُجِّل بمفتاحه */
export function nextOpen(queue, key, closed) {
  const at = Math.max(0, queue.findIndex((i) => keyOf(i) === key));
  return [...queue.slice(at + 1), ...queue.slice(0, at)].find((i) => !closed[keyOf(i)]) || null;
}

// ترتيب المرور على الأنواع: ترتيب الصندوق، والتظلّم والرأي الثاني قبل التقييم الختامي لأن اعتماده ينتظر حسمهما (docHoldAr)
const FIRST = ['capstone_appeal', 'capstone_second'];
export const WALK = Object.keys(INBOX_KINDS).filter((k) => !FIRST.includes(k)).flatMap((k) => (k === 'final' ? [...FIRST, k] : [k]));

/** الأنواع التي بقي فيها ما يُقرَّر، بأعدادها: ما بعد النوع المفتوح أولًا ثم من أول الترتيب، فلا يدور المرور بين نوعين ويفوت غيرهما */
export function kindsLeft(items, closed, kind = '') {
  const n = {};
  for (const i of items) if (!closed[keyOf(i)]) n[i.kind] = (n[i.kind] || 0) + 1;
  const here = WALK.indexOf(kind);
  return [...WALK.slice(here + 1), ...WALK.slice(0, Math.max(here, 0))].filter((k) => n[k] && k !== kind).map((k) => ({ kind: k, n: n[k] }));
}

/** إلى أين بعد key: التالي من نوعه، ثم أول بند في النوع الذي يليه. انتهى كل شيء: null */
export function nextInWalk(queue, items, key, closed, kind) {
  const same = nextOpen(queue, key, closed);
  if (same) return same;
  const k = kindsLeft(items, closed, kind)[0]?.kind;
  return k ? items.find((i) => i.kind === k && !closed[keyOf(i)]) : null;
}

/** نافذة القائمة حول المفتوح، فلا تُرسم مئات الصفوف */
export function around(queue, key, size = 60) {
  const at = Math.max(0, queue.findIndex((i) => keyOf(i) === key));
  const from = Math.min(Math.max(0, at - 20), Math.max(0, queue.length - size));
  return { from, rows: queue.slice(from, from + size), after: Math.max(0, queue.length - from - size) };
}

/** أول حقل لم يستوفِ شرطه، بنصه: حد الخادم نفسه يُفحص قبل العدّ، فلا يعود الرفض بعد الانتقال إلى البند التالي */
export function fieldBlock(fields, values = {}) {
  for (const f of fields || []) {
    const v = String(values[f.name] ?? '').trim();
    if (!v && f.optional) continue;
    if (f.options) { if (!v) return { name: f.name, text: `اختر ${f.label}` }; continue; }
    const min = f.min || 1;
    if (v.length < min) return { name: f.name, text: min > 1 ? `${f.label}: ${min} أحرف على الأقل` : `اكتب ${f.label}` };
  }
  return null;
}

export const valuesOf = (fields, typed = {}) => Object.fromEntries((fields || []).map((f) => [f.name, typed[f.name] ?? f.value ?? '']));
// form.typed لكل قرار على حدة: سبب القبول للسجل لا ينتقل إلى سبب الرفض الذي يصل المشارك
/** ما كُتب كان على نسخة تغيّرت بعده @param {any} f @param {any} at وقت النسخة المقروءة */
export const formOld = (f, at) => formTouched(f) && f.at !== undefined && f.at !== (at ?? null);
export const formTouched = (f) => !!(f?.levels || f?.notes || Object.values(f?.typed || {}).some((t) => Object.values(t || {}).some((v) => String(v ?? '').trim())));

// ما كُتب ولم يُرسل: يبقى حين يفتح القارئ الملف الكامل أو يعيد تحميل الصفحة، في هذه النافذة وحدها ولصاحب الجلسة وحده،
// ويُمسح بعد الحفظ وعند الخروج (session-draft.js)
const KEY = 'review';
const drafts = { who: null, forms: {} };
export function draftsOf(who) { if (drafts.who !== who) { drafts.who = who; drafts.forms = readSessionDraft(KEY, who) || {}; } return drafts.forms; }
/** x: تعديل يُدمج، وnull يمسح (بعد الحفظ) */
export function saveDraft(k, x) {
  const n = { ...drafts.forms };
  if (x) n[k] = { ...n[k], ...x }; else delete n[k];
  drafts.forms = n;
  const worth = Object.fromEntries(Object.entries(n).filter(([, f]) => formTouched(f)));
  writeSessionDraft(KEY, Object.keys(worth).length ? worth : null, drafts.who);
  return n;
}
/** بعد الخروج: لا يبقى في الذاكرة ما كُتب */
export const dropDrafts = () => { drafts.who = null; drafts.forms = {}; };

// الوحيد الذي يُقرَّر خارج الطابور: غياب فات يومه يُحدَّد له بديل أو تُعتمد مرحلته من ملف صاحبه. وما له ورقة يوم يُسجَّل هنا
export const sheetOf = (i) => new URLSearchParams(i.to?.query || '').get('sheet');
export const openOnly = (i) => i.kind === 'attendance_check' && !sheetOf(i);
/** بند يُقرَّر في الطابور */
export const inQueue = (i) => !!INBOX_KINDS[i.kind] && !openOnly(i);

/** سؤال رابط الشاشة: نوع الطابور والبند المفتوح */
export const reviewQuery = (i) => new URLSearchParams({ kind: i.kind, ...(i.id ? { item: String(i.id) } : {}) }).toString();
export const readReview = (qs) => { const p = new URLSearchParams(qs || ''); return { kind: p.get('kind') || '', item: p.get('item') || '' }; };
