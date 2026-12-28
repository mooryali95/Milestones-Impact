# مجلد الهوية — Milestone Impact

مرجع واحد قابل لإعادة الاستخدام لهوية Milestone Impact وعلاماتها الفرعية.

## من يستعمله
- **تطبيق القادة** (`leaders-app/src/BrandMark.jsx`) يستورد ملفات `sub-brands/pm-leaders/svg/` مباشرة عند البناء، بلا نسخ: الشعار الأفقي في شاشة الدخول والرمز في الترويسة.
- **منصة مصفوفة التأثير** ولوحة الإدارة (`shared/brand/ImpactMatrixMark.jsx`) تستوردان ملفات `sub-brands/impact-matrix/svg/` بالطريقة نفسها، وأيقونات `public/` في جذر المستودع مولدة من `sub-brands/impact-matrix/icon/`.
- **SSPDF** (`SSPDF/src/components/Brand.jsx`): نسخة ملفيه في `SSPDF/src/assets/brand/` وأيقوناته يكتبها `scripts/brand/render-sub-brands.mjs`، ويحرس تطابقها الاختبار.
- **المخطِّط** في مستودعه (`Planner`): `icons/` من `sub-brands/project-planner/icon/`، والمسارات في `src/brandMark.js`.
- **صفحة المنصات** (`scripts/site/build-platforms.mjs`) تقرأ رموز العلامات الأربع من هنا.
- أيقونات `leaders-app/public/` ملفات لا بد أن تكون في `public/`، فهي مولدة من هنا لا مرسومة يدويًا. عند تغيير الأيقونة يُعاد توليدها:
  `convert icon/app-icon-1024.png -resize 180x180 -strip apple-touch-icon.png` (و`192` و`512`؛ و`icon-maskable-512.png` نسخة `512` لأن الرمز داخل المنطقة الآمنة 80%).
  `favicon.svg` هناك هو المعيَّن الذهبي وحده من `svg/pm-leaders-symbol-*.svg` (تبسيط معتمد من المالك لمقاس 16 بكسل).

## المحتوى
| المسار | ما فيه |
|---|---|
| `identity/rules.md` | قواعد الهوية كاملة |
| `tokens/brand.json` | التوكنز: الألوان، الخطوط، المسافات، المقاسات الدنيا (المصدر الواحد للقيم) |
| `tokens/brand.css` | متغيرات الأنماط بالبادئة `--brand-` مطابقة لـ`brand.json` |
| `master-logo/` | إشارة إلى الشعار الأم في `home/assets/brand/` (ملفات `01_LOGO` يضيفها المالك) |
| `sub-brands/pm-leaders/` | العلامة الفرعية `pm-leaders`: `svg/` `png/` `icon/` |
| `sub-brands/impact-matrix/` | العلامة الفرعية `impact-matrix`: `svg/` `png/` `icon/` |
| `sub-brands/project-planner/` | العلامة الفرعية `project-planner` (المخطِّط): `svg/` `png/` `icon/` |
| `sub-brands/sspdf/` | العلامة الفرعية `sspdf`: `svg/` `png/` `icon/` |
| `sub-brands/usage-rules.*` | دليل استخدام العلامات (`pdf` و`png` و`html`) |
| `fonts/` | خطا `Noto Kufi Arabic` و`Inter` مع رخصة `OFL` |
| `CHANGELOG.md` | النسخ والقرارات المعلقة |

## أي ملف أستخدم؟
- **الويب:** الملفات المتجهة من `svg/`، والمتغيرات من `tokens/brand.css`.
- **الطباعة:** الملفات المتجهة دائمًا، ولا الصور النقطية أبدًا.
- **أيقونة التطبيق:** `icon/app-icon-1024.png` و`app-icon-512.png`.
- **أيقونة المتصفح:** `icon/favicon.svg` مع `favicon-32.png` و`favicon-16.png`.
- **عروض ومستندات نقطية:** الصور من `png/`.

## قواعد سريعة
- اللوحة وحدها، والذهبي 5% كحد أقصى وتمييزًا لا خلفية.
- المعيَّن = نقطة قرار. لا تدوير ولا تشويه ولا إعادة رسم.
- نصف القطر 2px، ولا أوزان ثقيلة في العناوين، ولا تباعد حروف في العربية.
- مسافة آمنة بارتفاع المعيَّن، وأصغر عرض 120px / 25mm.

## تسمية الملفات
`<العلامة>-<التخطيط>-<النسق>.<الامتداد>`
- التخطيط: `horizontal` · `vertical` · `symbol`
- النسق: `dark` · `ink` · `light` · `sand` · `mono-black` · `mono-white`
- **النسق `sand` مؤقت** حتى يعتمد المالك تعريف اللون الرملي (انظر `CHANGELOG.md`).

## إضافة علامة فرعية جديدة (قواعد العائلة)
1. ترث اللوحة والخطوط والمعيَّن من الهوية الأم بلا لون أو خط جديد.
2. تتميز برمزها وحده (ترتيب المعيَّنات أو موضع الذهبي)، والذهبي لا يتجاوز 5%.
3. نص مخطوط في الملفات المتجهة (بلا `<text>`)، وبألوان اللوحة وحدها، بلا تدرج ولا مرشح.
4. الطقم كاملًا: 3 تخطيطات × 6 أنساق بالصيغتين `svg` و`png`، وأيقونات `icon/`.
   يولّدها كلها `scripts/brand/build-sub-brands.py` ثم `render-sub-brands.mjs` من رمز العلامة واسمها.
5. مجلد `sub-brands/<الاسم>/`، وإضافة الاسم إلى `tests/brand/brand.test.js`، وإدخال في `CHANGELOG.md`.

## النسخ
ترقيم دلالي: تغيير قاعدة أو لون = نسخة رئيسية، وإضافة علامة أو أصل = نسخة فرعية. كل تغيير يُسجل في `CHANGELOG.md`.
اختبار `tests/brand/brand.test.js` يتحقق من وجود الملفات، وخلو الملفات المتجهة من النص والتدرج والمرشحات، وألوان اللوحة، وتطابق `brand.css` مع `brand.json`، وغياب الاسم المتقاعد.

---

# Brand folder — English

A single reusable reference for the Milestone Impact identity and its sub-brands. The leaders app imports `sub-brands/pm-leaders/svg/` directly at build time (`leaders-app/src/BrandMark.jsx`); its `public/` icons are generated from `sub-brands/pm-leaders/icon/` (see the Arabic section for the commands; the favicon is the single gold diamond, owner-approved for 16px). The Impact Matrix app and the admin matrix section import `sub-brands/impact-matrix/svg/` the same way (`shared/brand/ImpactMatrixMark.jsx`); the root `public/` icons are generated from `sub-brands/impact-matrix/icon/`.

## Contents
- `identity/rules.md` — full rules. `tokens/brand.json` — single source of values; `tokens/brand.css` — `--brand-*` variables mirroring it.
- `master-logo/` — points to the master logo in `home/assets/brand/`; the full `01_LOGO` package is to be added by the owner.
- `sub-brands/pm-leaders/`, `sub-brands/impact-matrix/`, `sub-brands/project-planner/`, `sub-brands/sspdf/` — `svg/`, `png/`, `icon/`. `sub-brands/usage-rules.{pdf,png,html}` — usage guide.
- `fonts/` — Noto Kufi Arabic and Inter (SIL OFL 1.1, licence files included). `CHANGELOG.md`.

## Which file
Web: SVG + `brand.css`. Print: SVG only, never PNG. App icon: `icon/app-icon-1024.png` / `-512.png`. Browser: `icon/favicon.svg` + 32/16 PNG. Raster docs: `png/`.

## Quick rules
Palette only; gold max 5% and never a background. Diamond = decision point, never rotated or redrawn. Radius 2px, no heavy display weights, never letter-space Arabic. Clear space = diamond height; min width 120px / 25mm.

## Naming
`<brand>-<layout>-<variant>.<ext>`; layouts `horizontal|vertical|symbol`; variants `dark|ink|light|sand|mono-black|mono-white`. `sand` is provisional until the owner defines the Sand colour.

## Adding a sub-brand
Inherit palette, fonts and diamond; differ only by the symbol; outlined SVG with palette colours; full set (3 layouts x 6 variants, SVG+PNG, icons); add to the test and CHANGELOG.

## Versioning
Semantic: rule/colour change = major, new sub-brand or asset = minor. Record every change in CHANGELOG.md.

## Note on existing tokens
The apps use `shared/css/mi-tokens.css` (`--mi-*`). It is not duplicated or changed here; its values differ from the master palette in places (listed in CHANGELOG as pending).
