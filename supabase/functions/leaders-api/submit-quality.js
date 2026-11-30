// ════════════════════════════════════════════════════════════════
// بوابة الجودة عند التسليم (H6/H7، المرحلة 4): منطق خالص للخادم والواجهتين
// ════════════════════════════════════════════════════════════════
// H7: الحقل الإلزامي لا يكتمل بما يقوم مقام الفراغ («لا يوجد»، «-») ولا بالعبث، وجدول الحقل الإلزامي لا يكتمل بصفوف
//     موضوعها كذلك. يمنعه الخادم عند التسليم (modelSave) بأسباب عربية من REASONS في doc-quality.js (مصدر واحد للأسباب).
//     الإلزام نفسه من fieldsFor وحدها (مصدر واحد): ما خففته «تعمّق إن شئت» (deepen) أو «لا فقد» (kept) أو ربطته البطاقة لا يُطلب هنا،
//     فلا يرى المشارك حقلًا اختياريًا ثم يُرفض تسليمه به. والقيمة بلا حروف وفيها رقم («5:1»، «#1»، «1/2») ليست عبثًا.
// H6: بقايا محادثة مساعد ذكي ملصوقة («شاركني صورة»، «As an AI»…) تحذير لا منع (قرار المالك معلق): تُعرض للمشارك قبل التسليم
//     ضمن تلميحات presubmit.js، وتُعلَّم للمستشار في القارئ. تُحسب لحظة القراءة من الإجابات نفسها، فلا عمود ولا ترحيل.
import { reasonOf, REASONS } from './doc-quality.js';
import { tableRows } from './logic.js';

// عبارات لا يكتبها مشارك عن مبادرته، ويكتبها مساعد المحادثة لمن يحاوره. متحفظة: كل نمط عبارة كاملة لا كلمة
export const AI_RESIDUE_PATTERNS = Object.freeze([
  /شارك(?:ني|نا)\s+(?:صورة|الصورة|الملف|النص)/,
  /بعد\s+لصق\s+(?:ال)?نص/,
  /(?:أرسل|ارسل|الصق)\s*(?:لي)?\s+(?:ال)?نص\s+(?:هنا|و)/,
  /كنموذج\s+(?:ذكاء|لغوي|لغة)/,
  /بصفتي\s+(?:نموذج|مساعد|ذكاء)/,
  /(?:أنا|انا)\s+(?:نموذج\s+لغوي|مساعد\s+ذكاء|ذكاء\s+اصطناعي)/,
  /يمكنني\s+مساعدتك/,
  /هل\s+(?:تريد|تودّ|تود|ترغب)\s+(?:أن|ان)\s+(?:أ|ا)(?:كتب|عدّ|عد|صيغ|ساعد)/,
  /إليك\s+(?:نسخة|صياغة|مسودة)\s+(?:مقترحة|محسّنة|محسنة|منقحة)/,
  /\bas an ai\b/i,
  /\bas a (?:large )?language model\b/i,
  /\bi(?:'m| am) (?:an ai|chatgpt|claude|gemini)\b/i,
  /\b(?:chatgpt|openai)\b/i,
  /\bcertainly!? here(?:'s| is)\b/i,
  /\bi hope this helps\b/i,
]);

export const AI_RESIDUE_HINT_AR = 'يبدو أن فيه نصًا من محادثة مع مساعد ذكي';
export const AI_RESIDUE_FLAG_AR = 'نص يبدو منسوخًا من محادثة مساعد ذكي';

const strings = (v) => (Array.isArray(v) ? v.flatMap(strings) : v && typeof v === 'object' ? Object.values(v).flatMap(strings) : typeof v === 'string' ? [v] : []);

/** أول عبارة من بقايا المحادثة في النص (مقتطف قصير)، أو null */
export function aiResidueIn(text) {
  const s = String(text ?? '');
  for (const re of AI_RESIDUE_PATTERNS) {
    const m = s.match(re);
    if (m) return m[0].slice(0, 60);
  }
  return null;
}

/** الحقول التي فيها بقايا محادثة: [{ key, label, match }] بترتيب الحقول. الجداول تُفحص خانة خانة */
export function residueOf(fields, answers) {
  const a = answers && typeof answers === 'object' ? answers : {};
  const out = [];
  for (const f of fields || []) {
    const hit = strings(a[f.key]).map(aiResidueIn).find(Boolean);
    if (hit) out.push({ key: f.key, label: f.label || f.key, match: hit });
  }
  return out;
}

// الحقل إلزامي عند التسليم كما تعيده fieldsFor (required غير false)، ولا يُطلب المربوط ولا المحفوظ بـ«لا فقد»
/** @param {any} f */
export function requiredAtSubmit(f) {
  // optional-exempt: حقل نموذج لا نشاط
  return !!f && !f.bind && !f.kept && f.required !== false;
}

// العبث مانع إلا لقيمة بلا حروف فيها رقم: نسبة أو ترتيب أو كسر جواب صحيح في خانة نصية
const blocks = (/** @type {string | null} */ r, /** @type {any} */ v) => r === 'placeholder' || (r === 'gibberish' && !(!/[ء-يa-z]/i.test(String(v ?? '')) && /[0-9٠-٩]/.test(String(v ?? ''))));

/**
 * ما يمنع التسليم جودةً، بأسباب عربية: [`${label}: ${سبب}`]. الفراغ التام يعدّه missingFields كما كان، فلا يُكرر هنا.
 * @param {any[]} fields @param {any} answers
 */
export function qualityBlockers(fields, answers) {
  const a = answers && typeof answers === 'object' ? answers : {};
  const out = [];
  for (const f of fields || []) {
    if (!requiredAtSubmit(f) || f.type === 'select') continue;
    const label = f.label || f.key;
    const v = a[f.key];
    if (f.type === 'table') {
      const rows = tableRows(v, f.key_col || 0);
      const good = rows.filter((r) => !blocks(reasonOf('text', r[f.key_col || 0]), r[f.key_col || 0])).length;
      const need = f.min_rows || 1;
      if (good < need && rows.length >= need) out.push(`${label}: ${REASONS.rows_invalid} (${need} صفوف صالحة على الأقل)`);
      continue;
    }
    const r = reasonOf(f.type === 'textarea' ? 'textarea' : 'text', v);
    if (blocks(r, v)) out.push(`${label}: ${REASONS[r]}`);
  }
  return out;
}
