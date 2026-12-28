// علامة SSPDF: الملف الرسمي كما هو (assets/brand، نسخة brand/sub-brands/sspdf)، يُنزع منه مستطيل الخلفية ليأخذ لون السطح
import symbolLight from "../assets/brand/sspdf-symbol-light.svg?raw";
import verticalLight from "../assets/brand/sspdf-vertical-light.svg?raw";

const plain = (svg, viewBox) => svg
  .replace(/<rect [^>]*\/>/, "")
  .replace(/ width="\d+" height="\d+"/, "")
  .replace(/viewBox="[^"]*"/, `viewBox="${viewBox}" focusable="false" aria-hidden="true"`);
const box = verticalLight.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
const SYMBOL = plain(symbolLight, "25 28 46 46");
// الشعار العمودي بلا مسافته الآمنة: يحفظها هامش العنصر
const VERTICAL = plain(verticalLight, `14 28 ${box[1] - 28} ${box[2] - 42}`);

// الترويسة: الرمز أولًا ثم الاسم مكتوبًا، كترتيب الشعار الأفقي
export const SspdfMark = () => (
  <span className="sspdf-mark">
    <span className="sspdf-sym" aria-hidden="true" dangerouslySetInnerHTML={{ __html: SYMBOL }} />
    <span className="sspdf-word">SSPDF</span>
  </span>
);

// شاشة الدخول والتحميل: الشعار الرسمي كاملًا
export const SspdfLogo = () => (
  <span className="sspdf-logo" role="img" aria-label="SSPDF، من Milestone Impact" dangerouslySetInnerHTML={{ __html: VERTICAL }} />
);
