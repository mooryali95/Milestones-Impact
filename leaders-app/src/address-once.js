// قيمة يحملها رابط البريد في العنوان (سؤال، أو دعوة) وتُمسح منه: تُقرأ أثناء الرسم بلا أثر، ويُمسح العنوان بعد أن يثبت الرسم.
// المسح أثناء الرسم يضيّعها: شاشة ملفها كسول قد يُلغي React رسمها الأول ويعيده من أوله، فيجد العنوان ممسوحًا ولا يبقى ما قُرئ
import { useEffect, useState } from 'react';

/** @template T @param {() => T} read قراءة خالصة لا تغيّر العنوان @param {() => void} drop يمسحها منه @returns {T} */
export function useAddressOnce(read, drop) {
  const [value] = useState(read);
  useEffect(() => { drop(); }, []);
  return value;
}
