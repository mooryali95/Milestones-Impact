// ════════════════════════════════════════════════════════════════
// نص الرسالة داخل المنصة (مراكز الرسائل لكل الأدوار): المصدر الواحد لقواعد تنظيف نص البريد
// ════════════════════════════════════════════════════════════════
// البريد يحمل ترويسة العلامة والتحية والتوقيع والتذييل والروابط الخام؛ المركز يعرض مضمون الرسالة وحده.
// يقرؤها الخادم عند كتابة المقتطف (mail.ts messageBrief) والواجهة عند العرض (للرسائل المخزنة قبلها)، فالقاعدة واحدة.
// دوال صافية بلا اعتماد: تعمل في Deno والمتصفح.
import { MESSAGES_TEXT, STAFF_MESSAGES_TEXT } from '../leaders-api/labels.js';

// حدود منطقة المضمون في قالب البريد (mailShell): تعليقات HTML لا تظهر في أي برنامج بريد
export const MAIL_BODY_OPEN = '<!--mi:body-->';
export const MAIL_BODY_CLOSE = '<!--/mi:body-->';

const FOOTERS = [MESSAGES_TEXT.mailFooter, STAFF_MESSAGES_TEXT.coordinator.mailFooter];
// أسطر الإطار: الشعار والعلامة اللاتينية الكبيرة (عين القالب)، والتوقيع، والبريد، والحقوق، والتذييل القانوني وإيقاف البريد
const FRAME = [
  /^◆?\s*milestone\s+impact\s*$/i,
  /^[A-Z][A-Z0-9 &·•.\-]{2,40}$/,
  /^من النية\s*(…|\.{2,3})\s*إلى الأثر$/,
  /mailto:/i,
  /^[\w.+-]+@[\w-]+(\.[\w-]+)+$/,
  /©/,
  /جميع الحقوق محفوظة/,
  /^إن لم تطلب هذه الرسالة/,
  /إلغاء الاشتراك|unsubscribe/i,
];
// التحية وحدها سطرًا («أهلًا فلان») لا تحمل مضمونًا
const GREETING = /^(أهلًا|أهلا|مرحبًا|مرحبا|السلام عليكم)([\s،,]+[^\n]{0,40})?[\s،,!.]*$/;
const URL = /https?:\/\/[^\s<>"']+/i;
const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();

/**
 * ينظف نص رسالة (نص البريد العادي أو مقتطف مخزن) من الإطار، ويفصل أول رابط فعلًا مستقلًا.
 * @param {string} text
 * @param {{ title?: string }} [o] العنوان: سطر يكرره (عنوان البريد الكبير) لا يُعاد
 * @returns {{ body: string, action: { label: string, href: string } | null }}
 */
export function cleanMessage(text, { title = '' } = {}) {
  const t = norm(title);
  let action = null;
  const out = [];
  for (const raw of String(text || '').split('\n')) {
    let line = norm(raw);
    if (!line) continue;
    if (FRAME.some((r) => r.test(line)) || FOOTERS.some((f) => f && line.includes(f))) continue;
    if (GREETING.test(line)) continue;
    if (t && line === t) continue;
    const u = line.match(URL);
    if (u) {
      // «التسمية: الرابط» سطر فعل: يصير زرًا لا نصًا. رابط داخل جملة يُحذف وتبقى الجملة
      const label = norm(line.slice(0, u.index).replace(/[:：\s]+$/, ''));
      const rest = norm(line.slice(u.index + u[0].length));
      if (!action) action = { label: label || '', href: u[0].replace(/[).،,]+$/, '') };
      if (!rest) continue;
      line = norm(`${label} ${rest}`);
      if (!line) continue;
    }
    out.push(line);
  }
  return { body: out.join('\n'), action };
}

// أول سطرين أو ثلاثة: يُقص عند حد كلمة (max حرفًا)، والباقي خلف «اقرأ المزيد»
export const BRIEF_MAX = 240;
export function briefOf(body, max = BRIEF_MAX) {
  const t = String(body || '').trim();
  const lines = t.split('\n');
  let head = lines.slice(0, 3).join('\n');
  if (head.length > max) {
    const cut = head.slice(0, max - 1);
    const at = Math.max(cut.lastIndexOf(' '), cut.lastIndexOf('\n'));
    head = `${(at > max * 0.6 ? cut.slice(0, at) : cut).replace(/[\s،,.:؛-]+$/u, '')}…`;
  }
  return { brief: head, more: head !== t };
}

// منطقة المضمون من HTML البريد إن وُسمت، وإلا الصفحة كلها (والتنظيف يتولى الإطار)
export function bodyRegion(html) {
  const s = String(html || '');
  const a = s.indexOf(MAIL_BODY_OPEN);
  const b = s.indexOf(MAIL_BODY_CLOSE, a + 1);
  return a >= 0 && b > a ? s.slice(a + MAIL_BODY_OPEN.length, b) : s;
}

const dayOf = (iso) => { const d = new Date(iso); return Number.isNaN(+d) ? '' : `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };
/**
 * يجمع المتكرر عند العرض وحده: الفئة والمرجع والعنوان نفسها في اليوم نفسه عنصر واحد بعدد (الأحدث يمثله).
 * @template {{ id: string, category?: string, ref?: string|null, title?: string, created_at: string, read_at?: string|null }} M
 * @param {M[]} items مرتبة الأحدث أولًا
 * @returns {(M & { count: number, ids: string[] })[]}
 */
export function groupMessages(items) {
  const by = new Map();
  const out = [];
  for (const m of items || []) {
    const k = `${m.category || ''}|${m.ref || ''}|${norm(m.title)}|${dayOf(m.created_at)}`;
    const g = by.get(k);
    if (g) {
      g.count += 1; g.ids.push(m.id);
      if (!m.read_at) g.read_at = null;
      continue;
    }
    const n = { ...m, count: 1, ids: [m.id] };
    by.set(k, n); out.push(n);
  }
  return out;
}
