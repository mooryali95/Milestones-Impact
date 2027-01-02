// قاعدة المعدود العربي، في مكان واحد لكل الشاشات والبريد: يحرسها admin-app/src/count-rule.test.js.
// من 3 إلى 10 جمع، ومن 11 إلى 99 مفرد منصوب، والمئة وما بعدها يُحكم بآحادها وعشراتها: «108 أيام» و«111 يومًا» و«100 يوم» و«102 يوم».

// المفرد بعد المئة: التنوين يسقط عن المعدود وصفته المتصلة به وحدهما، وما بعدهما جملة أخرى («عملًا ينتظر قرارًا» ← «عمل ينتظر قرارًا»)
const bare = (many) => {
  const words = String(many).split(' ');
  for (let i = 0; i < words.length; i += 1) {
    if (words[i] === 'آخر') continue;
    if (/^(معًا|لاحقًا|تلقائيًا)$/.test(words[i]) || !/(ًا|ً)[،.]?$/.test(words[i])) break;
    words[i] = words[i].replace(/(ًا|ً)([،.]?)$/, '$2');
  }
  return words.join(' ');
};

/** المعدود وحده بعد رقمه: few جمعه وmany مفرده المنصوب. الكسر والصفر والمفرد بعد المئة وأخواتها يُشتق من many
 * @param {number} n @param {string} few @param {string} many */
export const unitAr = (n, few, many) => {
  const r = Math.abs(Number(n)) % 100;
  if (!Number.isInteger(r)) return bare(many);
  return r >= 3 && r <= 10 ? few : r >= 11 ? many : bare(many);
};
/** العدد ومعدوده، والواحد والاثنان بلا رقم
 * @param {number} n @param {string} one @param {string} two @param {string} few @param {string} many */
export const countAr = (n, one, two, few, many) => (Number(n) === 1 ? one : Number(n) === 2 ? two : `${n} ${unitAr(n, few, many)}`);

// الصيغ المتكررة: «Gen» بعد حرف الجر أو في موضع النصب، وبدونها في موضع الفاعل
export const peopleAr = (n) => countAr(Number(n) || 0, 'مشارك واحد', 'مشاركان', 'مشاركين', 'مشاركًا');
export const peopleGenAr = (n) => countAr(Number(n) || 0, 'مشارك واحد', 'مشاركَين', 'مشاركين', 'مشاركًا');
export const hoursGenAr = (n) => countAr(Number(n) || 0, 'ساعة واحدة', 'ساعتين', 'ساعات', 'ساعة');
export const seatsAr = (n) => countAr(Number(n) || 0, 'مقعد واحد', 'مقعدان', 'مقاعد', 'مقعدًا');
