# قواعد الهوية — Milestone Impact

المرجع: حزمة الهوية الرسمية (مهارة `milestone-impact-brand`). القيم الرقمية مصدرها الوحيد `../tokens/brand.json`.

## الاسم
- الاسم الأساسي دائمًا **Milestone Impact** بالإنجليزية، حتى في التخطيطات العربية.
- **مَعلَم** علامة مرافقة مختصرة، لا تحل محل الاسم الإنجليزي ولا تظهر وحدها توقيعًا.
- المنطوق: ميلستون إمباكت. الاختصار `MI` للأيقونة فقط.
- «معلم الأثر» اسم متقاعد وممنوع في أي أصل أو بيانات وصفية.

## الأطروحة
- «من النية… إلى الأثر».
- المرتكزات: القرارات · الاتجاه · الأثر.
- سلسلة الأثر: القرار ← العملية ← المخرج ← النتيجة ← الأثر.

## اللوحة (لا لون خارجها)
| الاسم | المعرّف | القيمة | الدور |
|---|---|---|---|
| جرافيت أزرق مخضر عميق | `graphite` | `#0B272F` | الأرضية الأساسية |
| ذهبي تنفيذي | `gold` | `#A97A2E` | تمييز، 5% من المساحة كحد أقصى |
| ذهبي فاتح | `gold-light` | `#D9A85A` | تمييز ثانوي، العلامة العربية |
| ضبابي | `mist` | `#F7F8F6` (طباعة `#F4F1EC`) | نص على داكن، أرضية فاتحة |
| حبري | `ink` | `#07131A` | أعمق درجة |
| أردوازي | `slate` | `#2C4148` | بطاقات وأسطح |
| خافت | `muted` | `#9AA9AD` | تسميات وتعليقات |

- النسبة الملزمة: 75% أرضية · 20% محايد · **5% ذهبي**. الذهبي تمييز لا خلفية، ولا يملأ لوحًا كاملًا.
- قيم الطباعة الرباعية: الجرافيت `88 60 50 60` · الذهبي `30 50 100 15` · الضبابي `4 3 6 0` · الحبري `90 70 60 75`.
- الأنساق: داكن · حبري · فاتح · رملي (+ أحادي أسود وأبيض في العلامات الفرعية).
- **النسق الرملي مؤقت:** لم يُعرَّف له لون في اللوحة الأم بعد، وملفاته الحالية بالأردوازي والخافت إلى أن يعتمد المالك تعريفه (انظر `../CHANGELOG.md`).

## الطباعة
- خط الشعار: `Ara Hamah 1982`، متجه فقط، لا يُكتب ولا يُعاد رسمه.
- اللاتيني: `Inter` أو `Noto Sans` بوزن 250–400.
- العربي: `Noto Kufi Arabic` بوزن عرض 200.
- العناوين: تتبع `-0.025em`، حجم `clamp(46px, 8.2vw, 128px)`، بلا أوزان ثقيلة؛ التسلسل بالحجم والمسافة واللون.
- التسميات: 10–11px، أحرف كبيرة، تتبع `0.30em`. ارتفاع السطر 1.65.
- **العربية: لا تباعد حروف إطلاقًا.**

## الهندسة
- نصف القطر 2px، لا بطاقات مستديرة. خيط شعري 1px.
- شبكة 12 عمودًا، أقصى عرض 1240px، مزراب 24px جوال / 48px حاسوب.
- **المعيَّن (المربع المدار 45°) = نقطة قرار**، وهو المعلم البصري الوحيد للعلامة.
- شفافية الأنماط 0.04–0.08 فقط.

## الشعار
- المسافة الآمنة: لا تقل عن ارتفاع المعيَّن من كل جهة.
- أصغر عرض: 120px شاشة · 25mm طباعة.
- لا تدوير، ولا تشويه نسب، ولا إعادة رسم للمعيَّن، ولا تدرج أو ظل أو توهج، ولا شعار فوق صورة مزدحمة، ولا خلفية ذهبية كاملة، ولا لون خارج اللوحة.
- الطباعة من SVG أو ملفات متجهة، لا PNG.

## الحركة
- تخفيف `cubic-bezier(0.22, 1, 0.36, 1)`، مدة 900–2400ms، احترام `prefers-reduced-motion`. ممنوع الارتداد والبارالاكس والجسيمات.

## النبرة
تقريرية، مبنية على الدليل، بلغة قاعة مجلس، بلا صيغ تفضيل.

## الممنوعات
تدرجات · ظلال · توهج · ضبابية · ثلاثي الأبعاد · كولاج صور · حزم أيقونات جاهزة · إيموجي · بطاقات مستديرة الحواف · أوزان عريضة للعناوين الكبيرة · الذهبي لوحًا ممتلئًا · اسم «معلم الأثر».

---

# Identity rules — English

Numeric values: single source `../tokens/brand.json`.

## Name
- Primary name is always **Milestone Impact** (English), even in Arabic layouts.
- The Arabic short mark is a companion only, never a standalone signature. Monogram MI for icons only.
- The retired Arabic name listed above is forbidden everywhere, including metadata.

## Thesis
From intention to impact. Pillars: Decisions · Direction · Impact. Chain: Decision → Process → Output → Outcome → Impact.

## Palette (nothing outside it)
Deep Teal Graphite `#0B272F` (primary ground) · Executive Gold `#A97A2E` (accent, max 5%) · Gold Light `#D9A85A` (secondary accent) · Mist `#F7F8F6`, print `#F4F1EC` (light ground, text on dark) · Ink `#07131A` (deepest) · Slate `#2C4148` (surfaces) · Muted `#9AA9AD` (labels).
Ratio 75% ground / 20% neutral / 5% gold. Gold is an accent, never a filled panel or background.
CMYK: Graphite `88 60 50 60` · Gold `30 50 100 15` · Mist `4 3 6 0` · Ink `90 70 60 75`.
Variants: dark, ink, light, sand (+ mono black/white for sub-brands). **Sand is provisional**: the master palette defines no Sand colour yet; current sand files use Slate and Muted until the owner defines it.

## Typography
Logo: Ara Hamah 1982, vector outlines only. Latin: Inter / Noto Sans 250–400. Arabic: Noto Kufi Arabic, display weight 200. Display tracking -0.025em, size clamp(46px, 8.2vw, 128px), no heavy weights. Labels 10–11px uppercase, tracking 0.30em. Line height 1.65. Never letter-space Arabic.

## Geometry
Radius 2px, hairline 1px, 12-column grid, max width 1240px, gutter 24/48px. The rotated square (diamond) means a decision point and is the brand's only visual milestone. Pattern opacity 0.04–0.08.

## Logo
Clear space at least the diamond's height on every side. Minimum width 120px screen, 25mm print. No rotation, distortion, redrawing, gradients, shadows, glow, busy photo backgrounds, full gold backgrounds or off-palette colours. Print from vectors, never PNG.

## Motion
Easing cubic-bezier(0.22, 1, 0.36, 1), 900–2400ms, respect prefers-reduced-motion. No bounce, parallax or particles.

## Voice
Declarative, evidence-based, boardroom register, no superlatives.

## Forbidden
Gradients, shadows, glow, blur, 3D, photo collage, stock icon packs, emoji, rounded cards, heavy display weights, gold as a filled panel, the retired name.
