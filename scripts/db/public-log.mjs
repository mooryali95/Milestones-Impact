// ما يُطبع من القاعدة الحية في سجل Actions يقرؤه أي أحد (المستودع علني). طبقة ثانية بعد حارس الملفات (verify-exposure.mjs):
// تحجب القيمة التي تشبه بيانات شخص قبل طباعتها وتقول أين كانت، ولا تطبعها أبدًا. منطق نقي يختبره scripts/ops/verify-output.test.js.
//   redact(text)               البريد والهاتف وعنوان الشبكة، في أي نص
//   redactError(text, sql)     وخطأ Postgres: قيم الصف في DETAIL وCONTEXT وQUERY، والقيمة المقتبسة، وكل كلمة عربية ليست في نص الأمر نفسه
//   redactDetail(text, sql, …) وناتج فحص verify: كلمة ليست من نص الفحص تُحجب، إلا إن كان ناتجه يحمل نص محتوى معروف المصدر
export const HIDDEN = '[محجوب]';

const latinDigits = (s) => s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0));
// البريد ولو مقنَّعًا (abc…@host.com)
const EMAIL = /[^\s@<>()"'،=:|]*@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu;
const IP = /(?<![\d.])\d{1,3}(?:\.\d{1,3}){3}(?![\d.])|(?<![0-9a-f:])(?:[0-9a-f]{1,4}:){4,7}[0-9a-f]{1,4}(?![0-9a-f:])|(?<![0-9a-f:])(?:[0-9a-f]{1,4}:){2,6}(?::[0-9a-f]{1,4})+(?![0-9a-f:])/gi;
// رقم دولي (+ أو 00) أو سعودي أو بصفر بادئ، بفواصل أو بدونها. لا يمس الطابع الزمني في أسماء الترحيلات ولا المعرّفات ولا التواريخ
const PHONE = /(?<![\p{L}\p{N}_.+-])(?:(?:\+|00)[\s-]?[1-9](?:[\s().-]?\d){7,14}|966(?:[\s-]?\d){8,9}|05(?:[\s-]?\d){8}|0[1-9]\d{7,9}|5\d{8})(?![\p{L}\p{N}_-])/gu;

/** يحجب ما يشبه بريدًا أو هاتفًا أو عنوان شبكة. يعيد { text, hidden } */
export function redact(text) {
  let hidden = 0;
  const hide = () => { hidden++; return HIDDEN; };
  let s = String(text ?? '');
  if (/[٠-٩۰-۹]/.test(s)) s = latinDigits(s);
  s = s.replace(EMAIL, hide).replace(IP, hide).replace(PHONE, hide);
  return { text: s, hidden };
}

// كلمات النصوص والأسماء المكتوبة في الأمر نفسه: علنية سلفًا في المستودع
const words = (s) => String(s || '').match(/[\p{L}\p{M}]+/gu) || [];
const vocabulary = (sql) => new Set(words(String(sql || '').replace(/^\s*--.*$/gm, '')).map((w) => w.toLowerCase()));
const ARABIC_RUN = /\p{Script=Arabic}[\p{Script=Arabic}\p{M}ـ]*(?: \p{Script=Arabic}[\p{Script=Arabic}\p{M}ـ]*)*/gu;   // التطويل (ـ) ليس من Script=Arabic

// كلمة عربية ليست في نص الأمر تُحجب مع ما يليها من مثلها
function hideUnknownArabic(text, vocab) {
  let hidden = 0;
  const out = text.replace(ARABIC_RUN, (run) => run.split(' ').map((w) => ((words(w).every((x) => vocab.has(x.toLowerCase()))) ? w : null))
    .reduce((acc, w) => { if (w === null) { if (acc.at(-1) !== HIDDEN) { acc.push(HIDDEN); hidden++; } } else acc.push(w); return acc; }, []).join(' '));
  return { text: out, hidden };
}
// اسم لاتيني: كلمة بحرف كبير، أو كلمتان متتاليتان، ليست في نص الأمر. والرمز (snake_case وC-MEET وM2I3L2) ليس كلمة مجردة
function hideUnknownLatin(text, vocab) {
  let hidden = 0;
  const known = (w) => vocab.has(w.toLowerCase());
  const out = text.replace(/(?<![\p{L}\p{N}_.:/-])[A-Za-z][a-zA-Z'’]*(?: [A-Za-z][a-zA-Z'’]*)*(?![\p{L}\p{N}_.:/-])/gu, (run) => {
    const list = run.split(' ');
    const unknown = list.filter((w) => !known(w));
    if (!unknown.length || (unknown.length === 1 && !/^[A-Z]/.test(unknown[0]))) return run;
    hidden++;
    return list.map((w) => (known(w) ? w : HIDDEN)).filter((w, i, a) => w !== HIDDEN || a[i - 1] !== HIDDEN).join(' ');
  });
  return { text: out, hidden };
}

const SECTION = String.raw`(?=(?:\\n|\n)\s*(?:DETAIL|HINT|CONTEXT|WHERE|QUERY|LINE \d+):|$)`;
// سطر الأمر كما يصل: قد يكون داخل JSON، وتقصّه Postgres من طرفيه بثلاث نقاط
const sentLine = (line, sql) => {
  const s = line.trim().replace(/^\.\.\.|\.\.\.$/g, '');
  return !!s && (sql.includes(s) || sql.includes(s.replace(/\\(["\\])/g, '$1').replace(/\\t/g, '\t')));
};
/**
 * رد خطأ من القاعدة قبل طباعته: رمز الخطأ والرسالة واسم القيد والعمود تبقى، وقيم الصف تُحجب (DETAIL كله إلا أسماء أعمدة المفتاح،
 * وسطر COPY وسطر JSON والأمر الديناميكي في CONTEXT، وQUERY كله، وسطر LINE ليس من الأمر المرسل، والقيمة المقتبسة بعد النقطتين، والاسم
 * اللاتيني في رسالة raise). sql = الأمر المرسل: كلماته علنية سلفًا في المستودع.
 * يُستدعى قبل قص الرد، فلا يبقى طرف قيمة لا يُعرف شكلها
 */
export function redactError(text, sql = '') {
  const vocab = vocabulary(sql).add('محجوب');
  // أمر ديناميكي فاشل: معرّف مقتبس في الرسالة ليس من الأمر المرسل قد يكون قيمة رُكّبت فيه
  const dynamic = /QUERY:/.test(String(text ?? ''));
  const s = String(text ?? '')
    .replace(/^[\s\S]*?(?=(?:\\n|\n)\s*(?:LINE \d+|QUERY|DETAIL|HINT|CONTEXT):|(?:\\n|\n)LINE \d+:|$)/, (msg) => (dynamic
      ? msg.replace(/((?:column|relation|function|schema|type|role|operator|constraint) \\?")((?:(?!\\?")[\s\S])+)(\\?")/g, (m, a, name, z) => (String(sql).includes(name) ? m : `${a}${HIDDEN}${z}`)) : msg))
    // الأمر الديناميكي الفاشل يحمل قيم الصفوف: QUERY نصه، وLINE سطره، وnear كلمة منه
    .replace(/(QUERY:)([\s\S]*?)(?=(?:\\n|\n)\s*CONTEXT:|$)/g, `$1 ${HIDDEN}`)
    .replace(new RegExp(String.raw`(LINE \d+: )([\s\S]*?)(?=(?:\\n|\n)[ \t]*\^|(?:\\n|\n)\s*(?:DETAIL|HINT|QUERY|CONTEXT):|$)`, 'g'), (m, label, line) => (sentLine(line, String(sql)) ? m : `${label}${HIDDEN}`))
    .replace(/( at or near \\?")((?:(?!\\?")[\s\S])*)(\\?")/g, (m, a, token, z) => (!/[\p{L}\p{N}]/u.test(token) || (String(sql).includes(token) && words(token).every((w) => vocab.has(w.toLowerCase()))) ? m : `${a}${HIDDEN}${z}`))
    .replace(/(JSON data, line \d+:)([\s\S]*?)(?=(?:\\n|\n)\s*(?:PL\/pgSQL|SQL (?:statement|expression|function)|COPY |(?:HINT|QUERY|LINE \d+):)|$)/g, `$1 ${HIDDEN}`)
    .replace(new RegExp(String.raw`(\bP0001: )([\s\S]*?)${SECTION}`, 'g'), (_, code, msg) => `${code}${hideUnknownLatin(msg, vocab).text}`)
    // القيمة قد تحمل سطورًا وأقواسًا: يُحجب القسم حتى القسم التالي أو آخر الرد
    .replace(new RegExp(String.raw`(DETAIL:|\\?"details?\\?"\s*:)([\s\S]*?)${SECTION}`, 'g'), (_, label, body) => {
      const key = /Key \((.*?)\)=\(/.exec(body);
      const tail = /\) (already exists|is not present in table|is still referenced from table|conflicts with existing key)(?: \\?"[\w.]+\\?")?/.exec(body);
      return `${label} ${key ? `Key (${key[1]})=(${HIDDEN})${tail ? ` ${tail[1]}` : ''}` : HIDDEN}`;
    })
    .replace(new RegExp(String.raw`(COPY [\w".\\]+, line \d+)([\s\S]*?)${SECTION}`, 'g'), `$1: ${HIDDEN}`)
    .replace(new RegExp(String.raw`(SQL (?:statement|expression) )([\s\S]*?)(?=(?:\\n|\n)PL/pgSQL|(?:\\n|\n)\s*(?:HINT|QUERY|LINE \d+):|$)`, 'g'), `$1${HIDDEN}`)
    // invalid input syntax for type uuid: "..." وvalue "..." is out of range. أسماء الجداول والأعمدة لا يسبقها «: » ولا value
    .replace(/((?<!")(?:: |\bvalue )\\?")(?:(?!\\?")[\s\S])*(\\?")/g, `$1${HIDDEN}$2`);
  return hideUnknownArabic(redact(s).text, vocab).text;
}

/**
 * ناتج فحص verify قبل طباعته. content = ناتجه يحمل نصًا من جدول محتوى (outputColumns)، فلا تُقارن كلماته بنص الفحص،
 * ويبقى حجب البريد والهاتف وعنوان الشبكة. غيره لا تظهر فيه كلمة ليست من الفحص نفسه إلا رمزًا
 */
export function redactDetail(text, sql, { content = false } = {}) {
  const a = redact(text);
  if (content) return a;
  const vocab = vocabulary(sql).add('محجوب');
  const b = hideUnknownArabic(a.text, vocab);
  const c = hideUnknownLatin(b.text, vocab);
  return { text: c.text, hidden: a.hidden + b.hidden + c.hidden };
}
