// ════════════════════════════════════════════════════════════════
// استيراد المشاركين دفعة واحدة: المصدر الواحد لقراءة الجدول الملصوق والتحقق من صفوفه
// ════════════════════════════════════════════════════════════════
// تُستعمل في اللوحة (معاينة فورية) وفي الخادم (التحقق نفسه قبل الكتابة)، فلا يختلف ما يُعرض عمّا يُحفظ.
import { isEmail, normalizeEmail, normalizePhone } from './logic.js';

export const IMPORT_MAX = 300;
export const IMPORT_STATUS_AR = {
  ok: 'جاهز', invalid: 'ناقص أو غير صحيح', duplicate: 'مكرر في الجدول', exists: 'مسجل من قبل', created: 'أُضيف', failed: 'تعذّرت إضافته',
};
const PHONE_LIKE = /^[+\d٠-٩][\d٠-٩\s\-()]{6,}$/;

// نص ملصوق من Excel (أعمدة بعلامة جدولة) أو ملف CSV (فاصلة أو فاصلة منقوطة): الأعمدة تُعرف بمحتواها لا بترتيبها.
// الخلية التي فيها بريد هي البريد، والتي تشبه رقمًا هي الجوال، وأول ما سواهما الاسم، وثانيه المسمى الوظيفي.
// كل سطر فيه خلية غير فارغة على الأقل صف برقم سطره، ولو كان بريده معيبًا أو غائبًا: يظهر في المعاينة «ناقصًا» ولا يسقط بصمت.
// المستثنى: السطر الفارغ ولو كان فواصل وحدها (,,, أو ;; يكتبها Excel للصفوف الممسوحة) فلا يُعرض ولا يُحسب في الحد،
// وسطر العناوين: أول سطر فيه خلايا لا بريد فيها ولا «@» ولا رقم جوال.
// الخلية بين علامتي تنصيص على قاعدة RFC 4180: الفاصل والسطر الجديد داخلها من نصها، و"" فيها علامة تنصيص واحدة.
export function parseImport(text) {
  const rows = [];
  let first = true;
  csvRecords(String(text || '').replace(/\r/g, '')).forEach(({ line, cells: all }) => {
    const cells = all.map((c) => c.trim()).filter(Boolean);
    // قبل فحص العناوين، فلا يأخذ سطر فواصل فارغ في أول الجدول مكان سطر العناوين
    if (!cells.length) return;
    const email = cells.find((c) => isEmail(normalizeEmail(c))) || cells.find((c) => c.includes('@')) || '';
    const rest = cells.filter((c) => c !== email);
    const phone = rest.find((c) => PHONE_LIKE.test(c)) || '';
    const header = first && !email && !phone;
    first = false;
    if (header) return;
    const words = rest.filter((c) => c !== phone);
    rows.push({ line, full_name: words[0] || '', email, phone, job_title: words[1] || '' });
  });
  return rows;
}

const SEPS = ['\t', ';', ','];

// يقسم النص سجلات بخلاياها، ولكل سجل رقم سطر بدايته. فاصل السجل كما كان لكل سطر: الجدولة إن وُجدت خارج التنصيص،
// وإلا الفاصلة المنقوطة، وإلا الفاصلة؛ وما سواه من الفواصل حرف من نص الخلية.
// علامة التنصيص تفتح خلية إن جاءت في أولها (بعد مسافات) وإلا فهي حرف عادي، والعلامة التي تفتح ولا تُغلق حتى آخر النص
// تُقرأ حرفًا عاديًا فلا تبتلع ما بعدها من صفوف.
export function csvRecords(s) {
  const literal = new Set();
  for (;;) {
    const recs = [];
    let pieces = [], cur = '', atStart = true, quoted = -1, line = 1, startLine = 1;
    const endPiece = (delim) => { pieces.push({ text: cur, delim }); cur = ''; atStart = true; };
    for (let i = 0; i < s.length; i += 1) {
      const ch = s[i];
      if (quoted >= 0) {
        if (ch === '"' && s[i + 1] === '"') { cur += '"'; i += 1; }
        else if (ch === '"') quoted = -1;
        else { if (ch === '\n') line += 1; cur += ch; }
      } else if (ch === '"' && atStart && !literal.has(i)) { quoted = i; cur = ''; atStart = false; }
      else if (SEPS.includes(ch)) endPiece(ch);
      else if (ch === '\n') { endPiece(''); recs.push({ line: startLine, pieces }); pieces = []; line += 1; startLine = line; }
      else { cur += ch; if (ch !== ' ') atStart = false; }
    }
    if (quoted >= 0) { literal.add(quoted); continue; }
    endPiece('');
    recs.push({ line: startLine, pieces });
    return recs.map(({ line: l, pieces: ps }) => {
      const sep = SEPS.find((d) => ps.some((p) => p.delim === d)) || ',';
      const cells = [''];
      ps.forEach((p) => { cells[cells.length - 1] += p.text; if (p.delim === sep) cells.push(''); else cells[cells.length - 1] += p.delim; });
      return { line: l, cells };
    });
  }
}

// الحد في المرة الواحدة: رسالة واحدة تعرضها اللوحة قبل الإرسال، ويرفض بها الخادم ما تجاوزه
export const importLimitIssue = (n) => (n > IMPORT_MAX ? `في الجدول ${n} صفًا، والحد ${IMPORT_MAX} صفًا في المرة الواحدة. قسّمه دفعات.` : '');

// يتحقق من الصفوف ويوحّد صيغها. existing: مجموعة عناوين مسجلة من قبل (فارغة في المعاينة قبل سؤال الخادم).
export function checkImport(rows, existing = new Set()) {
  const seen = new Set();
  return (Array.isArray(rows) ? rows : []).slice(0, IMPORT_MAX).map((r) => {
    // رقم السطر في الجدول الملصوق، ليجد المدير الصف المعيب فيصححه
    const line = Number.isInteger(r?.line) && r.line > 0 ? r.line : null;
    const full_name = String(r?.full_name || '').trim().slice(0, 120);
    const email = normalizeEmail(r?.email);
    const rawPhone = String(r?.phone || '').trim();
    const phone = rawPhone ? normalizePhone(rawPhone) : null;
    const job_title = String(r?.job_title || '').trim().slice(0, 120) || null;
    const base = { line, full_name, email, phone, job_title };
    if (!email) return { ...base, status: 'invalid', reason: 'البريد مطلوب' };
    if (!isEmail(email)) return { ...base, status: 'invalid', reason: 'البريد غير صحيح' };
    if (full_name.length < 3) return { ...base, status: 'invalid', reason: 'الاسم مطلوب (3 أحرف على الأقل)' };
    if (rawPhone && !phone) return { ...base, status: 'invalid', reason: 'رقم الجوال غير صحيح' };
    if (seen.has(email)) return { ...base, status: 'duplicate', reason: 'البريد مكرر في الجدول' };
    seen.add(email);
    if (existing.has(email)) return { ...base, status: 'exists', reason: 'مسجل من قبل، ولم يُغيَّر' };
    return { ...base, status: 'ok' };
  });
}

export const importCounts = (checked) => checked.reduce((n, r) => ({ ...n, [r.status]: (n[r.status] || 0) + 1 }), {});

// ملف CSV من Excel العربي قد يُحفظ بترميز Windows عربي (1256) لا UTF-8، فيُقرأ بالقراءة العادية رموزًا مشوهة تمر معاينةً.
// يُقرأ UTF-8 صارمًا أولًا، فإن لم يصح قُرئ بترميز 1256 مع تنبيه يطلب مراجعة الأسماء، وإن تعذّر ذلك أيضًا رسالة تقول ما يُفعل.
export const IMPORT_ENCODING_NOTE = 'قُرئ الملف بترميز Windows العربي لأنه ليس UTF-8. راجع الأسماء في المعاينة، وإن ظهرت مشوهة فاحفظه من Excel بصيغة «CSV UTF-8» واختره من جديد.';
export const IMPORT_ENCODING_ERROR = 'تعذّرت قراءة ترميز الملف. احفظه من Excel بصيغة «CSV UTF-8» واختره من جديد، أو الصق الصفوف مباشرة.';
export function decodeImportFile(bytes) {
  try { return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes), encoding: 'utf-8' }; } catch { /* ليس UTF-8 */ }
  try { return { text: new TextDecoder('windows-1256').decode(bytes), encoding: 'windows-1256', note: IMPORT_ENCODING_NOTE }; } catch { /* المتصفح لا يعرف الترميز */ }
  return { text: '', encoding: null, error: IMPORT_ENCODING_ERROR };
}
