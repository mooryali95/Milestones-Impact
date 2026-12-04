// حاوية الجدول الموحدة: على الحاسوب لا صندوق لها (display: contents) فلا يتغير شيء، وفي طبقة الهاتف
// هي التي تتمرر أفقيًا فيبقى الجدول جدولًا لقارئ الشاشة (Safari يُسقط دلالته مع display: block على الجدول)
export default function TableWrap({ children }) {
  return <div className="la-tscroll">{children}</div>;
}
