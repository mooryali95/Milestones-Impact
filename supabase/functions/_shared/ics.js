// ════════════════════════════════════════════════════════════════
// كتابة ملفات التقويم (iCalendar، RFC 5545 وRFC 7986): المصدر الواحد
// ════════════════════════════════════════════════════════════════
// يستعمله ملف الجلسة في البريد (_shared/mail.ts)، وزر «أضف إلى تقويمي» (leaders-app/src/ics.js)، ورابط الاشتراك
// (leaders-api/calendar-feed.js). دوال نقية بلا اعتماد خارجي، ويتحقق الاختبار من ناتجها بقارئ مستقل (ical.js من Mozilla).

// نطاق معرّف الحدث. واحد في كل ما يصدر من المنصة: التقويم يعرف الجلسة بمعرّفها، فاختلافه يضيفها مرتين
export const ICS_DOMAIN = 'sunkvalue.com';
export const ICS_PRODID = '-//Milestone Impact//Leaders//AR';

/** لحظة بتوقيت UTC: 20261102T150000Z @param {string | number | Date} v */
export const icsStamp = (v) => new Date(v).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
/** يوم كامل: 20261102 @param {string} iso */
export const icsDay = (iso) => iso.slice(0, 10).replace(/-/g, '');
/** النص مهرّبًا: الشرطة المائلة والسطر والفاصلة والفاصلة المنقوطة. ومحارف التحكم تُحذف فلا تكسر سطرًا @param {unknown} s */
export const icsText = (s) => String(s ?? '').replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n')
  // eslint-disable-next-line no-control-regex
  .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').replace(/([,;])/g, '\\$1');

// السطر الأطول من 75 بايتًا يُطوى (CRLF ثم مسافة) بلا قطع حرف متعدد البايتات، كما يوجب RFC 5545 (3.1)
const LINE_MAX = 75;
const enc = new TextEncoder();
/** @param {string} line */
export function icsFold(line) {
  if (enc.encode(line).length <= LINE_MAX) return line;
  const out = [];
  let cur = '', size = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    // السطر التابع يبدأ بمسافة تُحسب من حده
    if (size + n > LINE_MAX) { out.push(cur); cur = ' '; size = 1; }
    cur += ch; size += n;
  }
  out.push(cur);
  return out.join('\r\n');
}
/** الملف من سطوره: الفارغ يسقط، والطويل يُطوى، وكل سطر ينتهي بـCRLF @param {(string | null | undefined | false)[]} lines */
export const icsFile = (lines) => lines.filter(Boolean).map((l) => icsFold(/** @type {string} */ (l))).join('\r\n') + '\r\n';

/** رقم تسلسل الحدث من آخر لحظة تغيّر فيها، وبلا لحظة من الساعة @param {...unknown} times */
export const icsSequence = (...times) => {
  const at = Math.max(0, ...times.map((t) => Date.parse(String(t || '')) || 0));
  return Math.floor((at || Date.now()) / 1000);
};
