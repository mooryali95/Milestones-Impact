// ════════════════════════════════════════════════════════════════
// وثائق Milestone Impact: محرك تقارير الطباعة بالهوية (الوضع الفاتح)
// ════════════════════════════════════════════════════════════════
// كل تقرير في المنصات يُبنى من هنا فيخرج بهوية واحدة: أرضية Mist،
// نص Graphite، والذهب خطًا وماسةً وختمًا فقط (≈5%). A4 بهامش 18 مم،
// ترويسة بالشعار ونقش الماس الخافت، وتذييل بحقوق النشر على كل صفحة.
// المرجع: Milestone-Impact-Brand-Brief (الألوان، الخطوط الخفيفة، الماسة، الختم مرة واحدة).
// كل نص يدخل الوثيقة يمر عبر esc(): النافذة ترث نطاق التطبيق.
import { pdfServer } from './pdf-source.js';
import { orgLogoHtml, refreshLogos, primeLogos, logosPending, logoInfo, logoIsLight } from './logo.js';
import { DOC_LIVE_HEAD_AR, DOC_WATERMARK_AR, DOC_SEND_WATERMARK_AR, DOC_STAMP_INK, REPORT_RIGHTS_AR } from '../../../supabase/functions/leaders-api/labels.js';
import LOGO_SRC from '../../assets/brand/milestone-impact.svg?raw';
import LEADERS_SRC from '../../../brand/sub-brands/pm-leaders/svg/pm-leaders-horizontal-light.svg?raw';
import LEADERS_DARK_SRC from '../../../brand/sub-brands/pm-leaders/svg/pm-leaders-horizontal-mono-white.svg?raw';
import LOGO_INV_SRC from '../../assets/brand/milestone-impact-inverted.svg?raw';

// الشعار من الملف الأصلي كما هو، دون إعلان XML لأنه يُضمَّن داخل HTML
const LOGO = LOGO_SRC.replace(/<\?xml[^>]*>\s*/, '');
// هوية القادة (قرار المالك 2026-12-12): رمز «إدارة المشروعات للقادة» أولًا وشعار المنظومة الأم Milestone آخرًا (العلامة المؤيَّدة)،
// كما في ترويسة التطبيق (BrandMark.jsx). تُنزع خلفية الملف ليجلس على الورق
const clean = (s) => s.replace(/<\?xml[^>]*>\s*/, '').replace(/^(<svg\b[^>]*>)<rect\b[^>]*\/>/, '$1');
const LEADERS_DARK = clean(LEADERS_DARK_SRC);
const LOGO_INV = clean(LOGO_INV_SRC);
export const LEADERS = LEADERS_SRC.replace(/<\?xml[^>]*>\s*/, '').replace(/^(<svg\b[^>]*>)<rect\b[^>]*\/>/, '$1');

export const C = {
  graphite: '#0B272F', gold: '#94702E', goldText: '#8A6424', goldLight: '#D9A85A', mist: '#F7F8F6',
  paper: '#FFFFFF', slate: '#2C4148', muted: '#5F7176', line: '#DCE2E1', faint: '#EEF1F0',
};

// ── الصفحة (المرحلة 27): مصدر واحد لهوامش A4 يحكم @page في الطباعة ومولّد الخادم، ويشتق منه pdf.js (PAGE) هوامش ملفه المرسوم ──
// مقاس التسليم 25 × 20.05 سم عرضيًا (قرار المالك 2026-12-12) لكل مخرجات المنصة. الهامش الجانبي أوسع فيبقى السطر بطول القراءة المريح
export const PAGE_MM = Object.freeze({ w: 250, h: 200.5, top: 18, side: 30, bottom: 18 });
/** مم إلى بكسل بدقة 96 (A4 = 794×1123) */
export const mmPx = (mm) => Math.round((mm * 96) / 25.4);
// السلم الطباعي للصفحات الداخلية: لا وزن دون 400 في الطباعة
// المرحلة 4: سبع درجات فقط (TYPE_STEPS)، وكل حجم خط في doc.js وinstitutional.js وcapstone.js مربوط بها (type-scale.test.js)
export const TYPE_SCALE = Object.freeze({ footer: 7.5, caption: 8.5, small: 9, body: 10.5, h3: 12, chapter: 18, door: 22, display: 30, doorNo: 36, cover: 40, leading: 1.7, workLeading: 1.75, chapterWeight: 600, h3Weight: 500, label: 8.5, labelWeight: 600, table: 9, footerColor: '#5F7176' });
export const TYPE_STEPS = Object.freeze([TYPE_SCALE.footer, TYPE_SCALE.caption, TYPE_SCALE.small, TYPE_SCALE.body, TYPE_SCALE.h3, TYPE_SCALE.chapter, TYPE_SCALE.door, TYPE_SCALE.display, TYPE_SCALE.doorNo, TYPE_SCALE.cover]);
const TS = TYPE_SCALE;
// المرحلة 28: العلامة المائية للنسخة الحية في كل صفحة (المعتمدة نظيفة): زاوية 30 درجة، 54pt، لون #0B272F، شفافية 0.045.
// مصدر واحد للطباعة ومولّد الخادم (عنصر ثابت يتكرر في كل صفحة مطبوعة) ولطبقة jsPDF في pdf.js
export const WATERMARK = Object.freeze({ text: DOC_WATERMARK_AR, angle: 30, size: 54, color: '#0B272F', opacity: 0.045 });
export const isLiveDoc = (meta) => meta?.live === true;
// الختم الذهبي في الإغلاق يعني الاعتماد وحده (2026-12-09): meta.seal === false يضع الشعار مكانه في كل نسخة قبل الاعتماد وفي النظيفة
export const hasSeal = (meta) => !isLiveDoc(meta) && meta?.seal !== false;
// تصور الوثائق 2026-11-29: علامة «للاطلاع» لنسخة الإرسال غير المعتمدة بشرط مستقل (meta.watermark) عن الحية، أكبر وأخف، وبلا غلاف
export const SEND_WATERMARK = Object.freeze({ text: DOC_SEND_WATERMARK_AR, angle: 30, size: 100, color: DOC_STAMP_INK, opacity: 0.06, cover: false });
/** مواصفة العلامة المائية للوثيقة، أو null للنظيفة (المعتمدة) */
// watermarkText: نص الحالة من المصدر الواحد (stage-stamp.js) بدل «مسودة للمراجعة» لكل ما لم يُعتمد
// قرار المالك 2026-12-12: لا علامة مائية في أي نسخة؛ الحالة في ختم الغلاف وسطر التذييل وحدهما. تبقى المواصفات للمراجع القديمة
export const watermarkOf = () => null;
// ختم الحية في الاعتماد: حلقة رمادية منقطة بلا ذهب، وعلامة Milestone الصغيرة في الإغلاق
export const LIVE_RING = () => `<svg class="ring" width="64" height="64" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="29" fill="none" stroke="#8A948F" stroke-width="1" stroke-dasharray="2 3"/></svg>`;

// M6 (المرحلة 4): علامات الاتجاه المخفية التي تصل من نص ملصوق أو من قالب (U+200E/F، U+202A–E، U+2066–9) تظهر مربعات
// في بعض خطوط PDF، فتُنزع من نص المشارك الحر عند التصدير. لا تُطبَّق على عزل LTR الذي يولده القالب نفسه (business-case.js ltr)
export const stripBidi = (v) => String(v ?? '').replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '');
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (n) => (typeof n === 'number' ? n.toLocaleString('en-US') : esc(n));
// خلية رقمية في الجدول (المرحلة 5): عدد، أو نص أرقام بفواصل ونسبة أو عملة، فلا تلتف ولا تنكسر («480,00» ثم «0»)
const NUMERIC = /^[+\-−]?[\d٠-٩][\d٠-٩,.٬٫\s]*(%|٪)?(\s*(ريال|ر\.س|SAR))?$/;
const isNumeric = (v) => typeof v === 'number' || (typeof v === 'string' && NUMERIC.test(v.trim()));
// المرحلة 5: صيغة تاريخ بشرية واحدة في الوثائق (27 نوفمبر 2026) بأرقام لاتينية وتوقيت الرياض، وISO في البصمة وحدها
// اليوم YYYY-MM-DD بتوقيت الرياض: المصدر الواحد لتاريخ أسماء الملفات، فيطابق التاريخ المطبوع داخل الوثيقة
export const isoDay = (d) => { const t = new Date(d); return Number.isNaN(t.getTime()) ? '' : new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(t); };
export const humanDate = (d) => { const t = new Date(d); return Number.isNaN(t.getTime()) ? '' : t.toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { timeZone: 'Asia/Riyadh', year: 'numeric', month: 'long', day: 'numeric' }); };
export const today = () => humanDate(new Date());

// رقم وثيقة قابل للتتبع: MI-<نوع>-<تاريخ>-<أربعة رموز>
export function docId(kind) {
  const d = new Date();
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const r = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `MI-${kind}-${ymd}-${r}`;
}

// ── عناصر الهوية ──
const diamond = (size = 8, fill = C.gold) => `<svg class="dm" width="${size}" height="${size}" viewBox="0 0 10 10" aria-hidden="true"><rect x="1.5" y="1.5" width="7" height="7" transform="rotate(45 5 5)" fill="${fill}"/></svg>`;
const LATTICE = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='40' height='40'><path d='M0 20 20 0 40 20 20 40Z' fill='none' stroke='${C.graphite}' stroke-width='.6' opacity='.07'/></svg>`)}")`;

export const SEAL = (label = 'MILESTONE IMPACT') => `<svg class="seal" width="128" height="128" viewBox="0 0 120 120" style="width:34mm;height:34mm" aria-hidden="true">
  <circle cx="60" cy="60" r="56" fill="none" stroke="${C.gold}" stroke-width=".8"/>
  <circle cx="60" cy="60" r="49" fill="none" stroke="${C.gold}" stroke-width=".5" stroke-dasharray="1.5 2.5"/>
  <circle cx="60" cy="60" r="31" fill="none" stroke="${C.gold}" stroke-width=".5"/>
  <defs><path id="sealArc" d="M60 60 m-41 0 a41 41 0 1 1 82 0 a41 41 0 1 1 -82 0"/></defs>
  <text font-family="'Noto Sans', 'Noto Kufi Arabic', sans-serif" font-size="6.4" letter-spacing="2.2" fill="${C.gold}"><textPath href="#sealArc" startOffset="0">${esc(label)} · FROM INTENTION TO IMPACT ·</textPath></text>
  <rect x="51" y="51" width="18" height="18" transform="rotate(45 60 60)" fill="${C.gold}"/>
</svg>`;

// ── مكونات المحتوى ──
// القسم القصير لا ينقسم بين صفحتين فلا يبقى عنوانه وحيدًا أسفل الصفحة؛ والجدول الطويل (أكثر من 15 صفًا) ينقسم بصفوفه
// والنص الطويل (نحو نصف صفحة فأكثر) لا يُعلَّم قصيرًا، فلا يمحو break-inside: avoid كل مواضع الكسر في مساحة كبيرة
// القسم القصير لا ينقسم. الحد بنسبة ارتفاع المتن في الصفحة العرضية (154 مم من 251)، فلا تقفز أقسام كبيرة وتترك أسفل الصفحة فارغًا
const short = (body) => (body.match(/<tr/g) || []).length <= 9 && String(body).replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').length < 800;
export const section = (en, ar, body, note) => `<section class="sec${short(body) ? ' keep' : ''}">
  <header><span class="eyebrow">${esc(en)}</span><h2>${esc(ar)}</h2>${note ? `<p class="note">${esc(note)}</p>` : ''}</header>
  ${body}
</section>`;

// مؤشرات: [{ value, label, hint? }]
export const kpis = (items) => `<div class="kpis">${items.map((k) => `<div class="kpi"><b>${num(k.value)}</b><span>${esc(k.label)}</span>${k.hint ? `<small>${esc(k.hint)}</small>` : ''}</div>`).join('')}</div>`;

// سلسلة الأثر: مراحل متتابعة بعقد ماسية وأعداد
export const chain = (steps) => `<div class="chain">${steps.map((s, i) => `<div class="node${s.value ? ' on' : ''}">
  <span class="n">${num(s.value ?? '')}</span>${diamond(12, s.value ? C.gold : C.line)}<span class="l">${esc(s.label)}</span>${s.en ? `<span class="e">${esc(s.en)}</span>` : ''}
</div>${i < steps.length - 1 ? '<i class="link"></i>' : ''}`).join('')}</div>`;

// أشرطة أفقية رفيعة تنتهي بماسة: [{ label, value }]، والنسبة من total
export const bars = (rows, total, { ltr = false } = {}) => (rows.length ? `<div class="bars">${rows.map((r) => {
  const pct = Math.max(0, Math.min(100, (r.value / Math.max(1, total)) * 100));
  return `<div class="bar"><span class="bl"${ltr ? ' dir="ltr"' : ''}>${esc(r.label)}</span><span class="bt"><i style="width:${pct.toFixed(1)}%"></i>${diamond(7)}</span><b>${num(r.value)}</b></div>`;
}).join('')}</div>` : '<p class="muted">لا بيانات بعد.</p>');

// ضبط الفراغات (2026-11-27): يكمل الباب في الصفحة نفسها إن بقي منها هذا القدر على الأقل (نحو ثلث مساحة المتن). مصدر واحد للحالة والنسخة المؤسسية
// ثلث ارتفاع المتن: الباب الذي يبدأ تحته ينتقل إلى الصفحة التالية، وما فوقه يبدأ في مكانه (مقاس التسليم 2026-12-12)
export const SOFT_KEEP_MM = Math.round((PAGE_MM.h - PAGE_MM.top - PAGE_MM.bottom) / 3);
// كلمة مفردة في خلية (شهري، ربعي، عالٍ...) لا تنكسر بين سطرين (قرار المالك 2026-11-27)
export const oneWord = (v) => !isRaw(v) && /^\S{1,16}$/.test(String(v ?? '').trim());
// جدول: cols [{ label, align?, ltr?, width? }]، rows مصفوفة قيم (نص أو { html })
export const table = (cols, rows, empty = 'لا بيانات') => `<table class="tbl"><thead><tr>${cols.map((c) => `<th${c.width ? ` style="width:${c.width}"` : ''}>${esc(c.label)}</th>`).join('')}</tr></thead>
<tbody>${rows.length ? rows.map((r) => `<tr>${r.map((v, i) => `<td${isNumeric(v) ? ' class="num"' : oneWord(v) || cols[i]?.nowrap ? ' class="w1"' : ''}${cols[i]?.ltr ? ' dir="ltr"' : ''}${cols[i]?.align ? ` style="text-align:${cols[i].align}"` : ''}>${isRaw(v) ? v.html : num(v)}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${cols.length}" class="muted c">${esc(empty)}</td></tr>`}</tbody></table>`;

export const progress = (pct) => `<span class="pg"><i style="width:${Math.max(0, Math.min(100, pct))}%"></i></span><span class="pgn">${num(Math.round(pct))}%</span>`;
// علامة HTML الخام رمز لا يُزوَّر (المرحلة 21): كائن قادم من القاعدة أو JSON يحمل html لا يمر خامًا، بل يُهرَّب نصًا
const RAW = Symbol('raw');
export const raw = (html) => ({ [RAW]: true, html: String(html ?? '') });
export const isRaw = (v) => !!(v && typeof v === 'object' && v[RAW] === true);
// خلاصة مميّزة بشريط ذهبي: عنوان ونص
export const callout = (title, text) => `<div class="callout"><b>${esc(title)}</b><p>${esc(text)}</p></div>`;
// قائمة نقاط بمعين ذهبي
export const points = (items, empty = 'لا شيء') => (items.length ? `<ul class="points">${items.map((t) => `<li>${isRaw(t) ? t.html : esc(t)}</li>`).join('')}</ul>` : `<p class="muted">${esc(empty)}</p>`);

// ── الغلاف المشترك (الوثيقة المؤسسية) ──
// brand: { name, logo, color }. شعار الجهة أعلى الغلاف، و«بإعداد Milestone Impact» أصغر، ولون الجهة خط تمييز وحده.
// بلا شعار يُكتب اسمها نصًا؛ بلا جهة «مبادرة مجتمعية». اللون يُقبل بصيغة #RGB أو #RRGGBB وحدها فلا يُحقن في النمط
// نص آمن داخل سلسلة CSS (ترويسة الصفحة)
const cssStr = (v) => String(v ?? '').replace(/[\\"\n\r<>]/g, ' ');
export const brandColor = (c) => (/^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(String(c || '')) ? c : null);
// الشعار مضمّن (data:) أو من أصل المنصة نفسها وحده (المرحلة 21): رابط https خارجي يُرفض، فلا يجلب قارئ الوثيقة أو مولّد PDF
// شيئًا من خارجها ولا يُتتبع من يفتحها. بلا شعار صالح يُكتب اسم الجهة نصًا
export const safeLogo = (u) => (/^(data:image\/(png|jpe?g|webp|svg\+xml);base64,|\/(?!\/))/i.test(String(u || '')) ? u : null);
// ── التباين: لون الجهة أو الدفعة يقود العناصر البنيوية (أرقام الأبواب وخطوطها) بعد فحص آلي، وإلا لون الهوية ──
// WCAG 2.x: النسبة بين الإضاءتين النسبيتين. الأرقام الكبيرة والخطوط نص كبير أو عناصر غير نصية، فالحد 3:1 على الأبيض
const lum = (hex) => {
  let h = String(hex).replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrastRatio = (a, b = '#FFFFFF') => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
export const ACCENT_MIN_CONTRAST = 3;
/** أول لون صالح يجتاز فحص التباين على الأبيض من المرشحين بالترتيب (الجهة ثم الدفعة)، وإلا لون الهوية الذهبي */
export function structuralAccent(...candidates) {
  for (const c of candidates) if (brandColor(c) && contrastRatio(c) >= ACCENT_MIN_CONTRAST) return { color: brandColor(c), source: c };
  return { color: C.gold, source: null };
}

// ── قواعد التشارك (قرار المالك 2026-11-25): الجهة في الصدارة، والبرنامج (هوية الدفعة) سطر توقيع صغير، وMilestone علامة خافتة.
// شعار الجهة بفئة أبعاده (logo.js): عريض 14 مم بعرض أقصى 64 مم، مربع 20 مم، طويل 24 مم بعرض أقصى 20 مم، داخل لوحة 4×5 مم. شعار الدفعة 9 مم. علامة Milestone 9 مم
function coBrand(b, id, kindLabel, ctl, refLabel) {
  const plogo = safeLogo(b.programLogo);
  const program = b.program || plogo ? `<div class="prog">${plogo ? `<img src="${esc(plogo)}" alt="${esc(b.program || '')}">` : ''}${b.program ? `<span>${esc(b.program)}</span>` : ''}</div>` : '';
  // نسخة الإرسال: الرقم المرجعي بتسمية عربية (refLabel) بلا لاحقة
  const ref = ctl || !id ? '' : refLabel
    ? `<div class="ref ar" style="margin-top:4mm;text-align:start;letter-spacing:0;text-transform:none;font-family:'Noto Kufi Arabic',sans-serif">${esc(refLabel)}<b><bdi dir="ltr">${esc(id)}</bdi></b>${esc(kindLabel || '')}</div>`
    : `<div class="ref" style="margin-top:4mm;text-align:start;direction:ltr">Document<b>${esc(id)}</b>${esc(kindLabel || '')}</div>`;
  return `${coverTop(b)}${program}${ref}`;
}

// غلاف النسخة بلا علامات وصفحة اعتمادها: شعار الجهة أو اسمها وحده، بلا «بإعداد» وعلامة المنصة وبلا رقم مرجعي
export function bareLockup(b) {
  const logo = safeLogo(b.logo);
  return `<div class="top">${logo ? orgLogoHtml(logo, { escape: esc, alt: b.name || '', base: 'org plate', light: b.logoLight ?? null }) : `<div class="org"><span class="nm">${esc(b.name || 'مبادرة مجتمعية')}</span></div>`}</div>`;
}

// العلامة المشتركة (الغلاف وصفحة الاعتماد): شعار الجهة بفئة أبعاده، فاصل ذهبي بارتفاعه، ثم «بإعداد» فوق علامة المنصة.
// الفئة والفاتح وسقف الحدة من logo.js (orgLogoHtml): من قياس الصورة المحمّلة إن سبق (primeLogos في writeDocument)، وإلا من الترويسة وSVG
// رأس الغلاف (تصور مقاس التسليم 2026-12-12): رمز القادة وحده في الواجهة أعلى اليمين، وشعار الجهة في شريط البيانات،
// وMilestone شعارًا خلفيًا عند أقصى اليسار (coverMark في documentHtml)، بلا «بإعداد»
function coverTop() {
  return `<div class="top"><div class="ld">${LEADERS}</div></div>`;
}
export function coverOrg(b) {
  const logo = safeLogo(b?.logo);
  return logo ? `<div class="cv-org">${orgLogoHtml(logo, { escape: esc, alt: b.name || '', base: 'org plate', light: b.logoLight ?? null })}</div>` : '';
}

export function lockup(b) {
  const logo = safeLogo(b.logo);
  const org = logo ? orgLogoHtml(logo, { escape: esc, alt: b.name || '', base: 'org plate', light: b.logoLight ?? null })
    : `<div class="org"><span class="nm">${esc(b.name || 'مبادرة مجتمعية')}</span></div>`;
  return `<div class="top"><div class="ld">${LEADERS}</div>${org}<i class="dv"></i><div class="by">${LOGO}</div></div>`;
}

// ── المرحلة 25: خط لون الجهة أسفل الغلاف (1.6 مم موحدًا). يمر بـ structuralAccent، وإن لم يجتزه يُرسم بلون الجهة الخام
// فلا تُطمس الهوية، ويُضاف تحته حد جرافيتي 0.3 مم إن قل تباينه عن 1.5:1 على mist فلا يختفي. لا يمس أي نص
export const ACCENT_GUARD_MIN = 1.5;
export function coverAccent(color) {
  const raw = brandColor(color);
  if (!raw) return null;
  const passes = Boolean(structuralAccent(raw).source);
  return { color: raw, passes, guard: !passes && contrastRatio(raw, C.mist) < ACCENT_GUARD_MIN };
}
// شريط الضبط الوثائقي: رمز · إصدار · تاريخ ISO · حالة لاتينية، والأجزاء تُنقّى فلا يدخلها إلا [A-Z0-9-.]
export const controlStrip = (parts) => parts.map((x) => String(x ?? '').toUpperCase().replace(/[^A-Z0-9.\-]/g, '')).filter(Boolean).join(' · ');

// ── الوثيقة ──
// meta: { kind: 'ORG'|'PLAN'|..., eyebrow, title, subtitle?, for?, rows: [[label, value]], confidential?: نص, pageAr?: ترقيم الصفحات بالعربية,
//         selfFonts?: خطوط المنصة المستضافة ذاتيًا (/fonts/fonts.css): سياسة CSP في تطبيقي القادة والإدارة تمنع Google Fonts,
//         pdfName?: اسم ملف PDF الجاهز، فيظهر في الشريط زر «تحميل PDF» (pdf.js) }
// opts.pdf: الوثيقة تُرسم لتصدير PDF (pdf.js): بلا شريط ولا ظل ولا هامش حول الورقة
// opts.embed: الوثيقة داخل صفحة (رابط المشاركة): بلا شريط، والصفحة المضيفة تحمل أزرارها
export function documentHtml(meta, body, opts = {}) {
  const id = meta.id || docId(meta.kind || 'DOC');
  const year = new Date().getFullYear();
  const accent = meta.brand ? coverAccent(meta.brand.color) : null;
  const T = TYPE_SCALE;
  const rows = (meta.rows || []).slice(0, meta.brand ? (meta.control ? 3 : 6) : 4);
  const conf = meta.confidential || 'سري: مخصص للجهة المعنية فقط';
  const wm = watermarkOf(meta);
  // meta.chrome === false (النسخة بلا علامات، unified-export.js): المحتوى وحده، بلا هوامش الصفحات (أرقام ومرجع وترويسة وسطر حالة)
  // ولا رقم مرجعي ولا علامة المنصة على الغلاف ولا خاتمة ولا ختم ولا حقوق ولا ترويسة PDF. وبلا العلم يبقى الناتج كما هو حرفيًا
  const bare = meta.chrome === false;
  // opts.print: الوثيقة نفسها لمولّد PDF على الخادم (workers/pdf-render): بلا شريط، وbase لخطوط المنصة وصورها
  return refreshLogos(`<!doctype html><html lang="ar" dir="rtl"${opts.pdf ? ' class="pdf"' : opts.embed ? ' class="embed"' : opts.print ? ' class="print"' : ''}><head><meta charset="utf-8">
<meta name="color-scheme" content="light"><meta name="darkreader-lock">
${opts.base ? `<base href="${esc(opts.base)}">` : ''}
<title>${esc(meta.title)}${bare ? '' : ' · Milestone Impact'}</title>
${meta.selfFonts ? '<link rel="stylesheet" href="/fonts/fonts.css">' : `<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Noto+Kufi+Arabic:wght@300;400;500;600&family=Noto+Sans:wght@300;400;600&display=swap" rel="stylesheet">`}
<style>
@page { size: ${PAGE_MM.w}mm ${PAGE_MM.h}mm; margin: ${PAGE_MM.top}mm ${PAGE_MM.side}mm ${PAGE_MM.bottom}mm;${bare ? ' }' : `
  ${meta.brand ? `@bottom-right { content: "${cssStr(meta.footer || id)}"; font: 400 ${T.footer}pt "Noto Sans", "Noto Kufi Arabic", sans-serif; letter-spacing: .08em; color: ${T.footerColor}; }` : `@bottom-right { content: "MILESTONE IMPACT  ·  DECISIONS  ·  DIRECTION  ·  IMPACT"; font: 400 ${T.footer}pt "Noto Sans", "Noto Kufi Arabic", sans-serif; letter-spacing: .25em; color: ${T.footerColor}; }`}
  ${meta.brand ? `@top-right { content: ${marginMark(LEADERS, 7.5)}; vertical-align: middle; border-bottom: 0.25pt solid rgba(217,168,90,.6); } @top-center { ${isLiveDoc(meta) ? `content: "${cssStr(DOC_LIVE_HEAD_AR)}";` : `content: "${cssStr(meta.title)}"; content: string(chapter);`} vertical-align: middle; text-align: center; font: 500 ${TS.footer}pt "Noto Kufi Arabic", sans-serif; color: rgba(11,39,47,.72); border-bottom: 0.25pt solid rgba(217,168,90,.6); } @top-left { content: ${marginMark(LOGO, 4.5)}; vertical-align: middle; border-bottom: 0.25pt solid rgba(217,168,90,.6); }` : ''}
  ${meta.statusLine ? `@bottom-center { content: "${cssStr(meta.statusLine)}"; font: 400 ${T.footer}pt "Noto Kufi Arabic", sans-serif; color: ${T.footerColor}; }` : ''}
  ${meta.noPageNo ? '' : `@bottom-left { ${meta.pageAr ? `content: "صفحة " counter(page) " من " counter(pages); font: 400 ${T.footer}pt "Noto Kufi Arabic", sans-serif; letter-spacing: 0;` : `content: "PAGE " counter(page) " OF " counter(pages); font: 400 ${T.footer}pt "Noto Sans", "Noto Kufi Arabic", sans-serif; letter-spacing: .2em;`} color: ${T.footerColor}; }`} }`}
/* الترويسة باسم الباب الحالي (string set) */
body { string-set: chapter "${cssStr(meta.title)}"; }
.sec > header h2, .in-open h2 { string-set: chapter content(text); }
${meta.brand ? '' : `/* المرحلة 5: لا تذييل على الصفحة الأولى */
@page :first { @bottom-right { content: none; } @bottom-left { content: none; } }`}
${meta.brand ? `/* الغلاف صفحة كاملة بلا هامش ولا ترويسة (الطباعة ومولّد الخادم)، والمحتوى يبدأ الصفحة الثانية */
@page :first { margin: 0; @top-right { content: none; } @top-left { content: none; } @bottom-right { content: none; } @bottom-left { content: none; } }
/* هوية القادة عربية أولًا: لا وسم لاتيني فوق عناوين الأقسام (تقارير البرنامج) */
.sec > header .eyebrow, .chain .node .e { display: none; }
@media print { html:not(.pdf) .mast.co { height: ${PAGE_MM.h - 0.5}mm; overflow: hidden; display: flex; flex-direction: column; padding: 12mm 22mm 10mm; break-after: page; margin: 0; }
  html:not(.pdf) .mast.co .eyebrow { margin-top: auto; } html:not(.pdf) .mast.co .meta { margin-top: auto; }
  html:not(.pdf) .mast.co .accent { bottom: 0; } }` : ''}
${wm ? `/* العلامة المائية: عنصر ثابت يتكرر في كل صفحة مطبوعة، ولا يُرسم في ملف pdf.js لأنه يضيفها طبقة بـ jsPDF */
.wm { display: none; }
@media print { html:not(.pdf) .wm { display: flex; position: fixed; inset: 0; align-items: center; justify-content: center; pointer-events: none; z-index: 9; }
  html:not(.pdf) .wm span { transform: rotate(-${wm.angle}deg); font: 500 ${wm.size}pt "Noto Kufi Arabic", sans-serif; color: ${wm.color}; opacity: ${wm.opacity}; white-space: nowrap; } }` : ''}
/* ختم الغلاف لنسخة الإرسال غير المعتمدة: إطار مزدوج رفيع بلون الهوية الداكن، زوايا قائمة بلا ميل، أعلى الغلاف موضع رمز التحقق في المعتمدة */
.mast > .stamp.ink { position: absolute; top: 16mm; inset-inline-start: auto; inset-inline-end: 22mm; z-index: 2; color: ${DOC_STAMP_INK}; text-align: center; line-height: 1.5; padding: 2.2mm 6mm; border: 0.5pt solid rgba(11,39,47,.75); outline: 0.25pt solid rgba(11,39,47,.75); outline-offset: -1.6mm; clip-path: polygon(1.5mm 0, calc(100% - 1.5mm) 0, 100% 1.5mm, 100% calc(100% - 1.5mm), calc(100% - 1.5mm) 100%, 1.5mm 100%, 0 calc(100% - 1.5mm), 0 1.5mm); font-size: ${TS.small}pt; font-weight: 500; letter-spacing: 0; background: rgba(255,255,255,.55); }
/* ختم النسخة الأولية (2026-12-12): خرطوشة بخطين رفيعين وزوايا مشطوفة بحبر جرافيتي هادئ، والسطر الثاني بالذهبي */
.mast > .stamp.ink small { display: block; font-size: ${TS.footer}pt; font-weight: 400; color: ${C.gold}; margin-top: .4mm; }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
/* الوثيقة فاتحة فقط (المرحلة 22): الإعلان في الجذر والرأس، ووسم قفل Dark Reader لأن الإعلان وحده لا يوقف الإضافة */
:root { color-scheme: light; }
html { background: ${C.faint}; background-color: ${C.faint}; }
body { margin: 0; font-family: "Noto Kufi Arabic", "Noto Sans", system-ui, sans-serif; font-weight: 400; color: ${C.graphite}; font-size: ${T.body}pt; line-height: ${T.leading}; }
.sheet { max-width: ${PAGE_MM.w}mm; margin: 0 auto; background: ${C.paper}; background-color: ${C.paper}; padding: 0 0 14mm; }
@media screen { .sheet { margin: 12mm auto; box-shadow: 0 0 0 1px ${C.line}; } .sheet > *:not(.mast) { padding-inline: ${PAGE_MM.side}mm; } }
html.pdf .sheet > *:not(.mast) { padding-inline: ${PAGE_MM.side}mm; }
@media print { html { background: none; } .sheet { max-width: none; padding: 0; } .toolbar { display: none !important; } }
html.pdf { background: ${C.paper}; } html.pdf .toolbar { display: none !important; }
html.pdf .sheet { margin: 0; box-shadow: none; max-width: ${PAGE_MM.w}mm; width: ${PAGE_MM.w}mm; padding-bottom: 0; }
html.print { background: ${C.paper}; } html.print .toolbar { display: none !important; }
html.embed { background: transparent; } html.embed .toolbar { display: none !important; }
html.embed .sheet { margin: 0 auto; box-shadow: 0 0 0 1px ${C.line}; }
@media screen and (max-width: 700px) { html.embed .sheet > *:not(.mast) { padding-inline: 6mm; } html.embed .mast { padding: 8mm 6mm; } html.embed .mast .meta { grid-template-columns: repeat(2, 1fr); } }
p, li { orphans: 3; widows: 3; text-wrap: pretty; }
h2, h3, h4 { break-after: avoid; break-inside: avoid; }
figure, .callout, .kpis, .bar, .tbl thead { break-inside: avoid; }
.tbl thead { display: table-header-group; }
h3 { font-size: ${T.h3}pt; font-weight: ${T.h3Weight}; }
.toolbar { position: sticky; top: 0; z-index: 5; display: none; gap: 8px; justify-content: center; padding: 10px; background: ${C.graphite}; }
@media screen { .toolbar { display: flex; } }
.toolbar button { font: 400 ${TS.small}pt "Noto Kufi Arabic", sans-serif; border: 1px solid ${C.gold}; background: transparent; color: ${C.mist}; padding: 7px 16px; border-radius: 2px; cursor: pointer; letter-spacing: 0; }
.toolbar button.pri { background: ${C.goldLight}; color: ${C.graphite}; }
.mast { position: relative; background: ${C.mist} ${LATTICE}; background-color: ${C.mist}; color: ${C.graphite}; border-bottom: 1px solid ${C.gold}; padding: 12mm 18mm 10mm; }
.mast .top { display: flex; justify-content: space-between; align-items: flex-start; direction: ltr; }
.mast .logo svg { height: 46px; width: auto; display: block; }
.mast .ref { text-align: right; font: 300 ${TS.footer}pt "Noto Sans", "Noto Kufi Arabic", sans-serif; letter-spacing: .3em; text-transform: uppercase; color: ${C.muted}; line-height: 2; }
.mast .ref b { display: block; font-weight: 400; letter-spacing: .12em; color: ${C.graphite}; }
.mast .eyebrow { margin-top: 10mm; }
.mast h1 { font-weight: 500; color: ${C.graphite}; font-size: ${TS.display}pt; line-height: 1.25; margin: 2mm 0 1mm; letter-spacing: 0; }
.mast .sub { color: ${C.slate}; font-size: ${TS.h3}pt; margin: 0; }
.mast .meta { display: grid; grid-template-columns: repeat(4, 1fr); gap: 0; margin-top: 8mm; border-top: 1px solid ${C.line}; }
.mast .meta div { padding: 3mm 0 0; border-inline-start: 1px solid ${C.line}; padding-inline-start: 4mm; }
.mast .meta div:first-child { border-inline-start: 0; padding-inline-start: 0; }
.mast .meta span { display: block; font-size: ${TS.footer}pt; color: ${C.muted}; }
.mast .meta b { font-weight: 400; font-size: ${TS.small}pt; color: ${C.graphite}; }
.thesis { display: flex; align-items: center; gap: 3mm; margin: 7mm 0 0; color: ${C.goldText}; font-size: ${TS.small}pt; }
.thesis::before, .thesis::after { content: ''; flex: 1; height: 1px; background: ${C.gold}; opacity: .45; }
.eyebrow { display: block; font: 400 ${TS.footer}pt "Noto Sans", "Noto Kufi Arabic", sans-serif; letter-spacing: .12em; text-transform: uppercase; color: ${C.goldText}; opacity: .7; }
/* وسم عربي: خط المنصة العربي بلا تباعد أحرف ولا تحويل حالة، فلا ينكسر وصل الحروف */
.eyebrow.ar { font-family: "Noto Kufi Arabic", sans-serif; letter-spacing: 0; text-transform: none; }
.sec { margin-top: 9mm; break-inside: auto; }
.sec.keep { break-inside: avoid; }
.tbl tr { break-inside: avoid; }
.sec > header { border-top: 1px solid ${C.line}; padding-top: 4mm; margin-bottom: 4mm; break-after: avoid; break-inside: avoid; }
.sec > header + * { break-before: avoid; }
.sec h2 { font-weight: ${T.chapterWeight}; font-size: ${T.chapter}pt; margin: 1mm 0 0; }
.sec .note { margin: 1mm 0 0; color: ${C.muted}; font-size: ${TS.caption}pt; }
.kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(30mm, 1fr)); border-top: 1px solid ${C.gold}; border-bottom: 1px solid ${C.line}; }
.kpi { padding: 4mm 4mm 4mm 0; border-inline-start: 1px solid ${C.line}; padding-inline-start: 4mm; break-inside: avoid; }
.kpi:first-child { border-inline-start: 0; padding-inline-start: 0; }
.kpi b { display: block; font: 400 ${TS.chapter}pt/1.1 "Noto Sans", "Noto Kufi Arabic", sans-serif; color: ${C.graphite}; }
.kpi span { display: block; font-size: ${T.label}pt; font-weight: ${T.labelWeight}; color: ${C.slate}; }
.kpi small { color: ${C.muted}; font-size: ${TS.footer}pt; }
.chain { display: flex; align-items: flex-start; margin: 2mm 0; break-inside: avoid; }
.chain .node { text-align: center; width: 24mm; flex: none; display: grid; justify-items: center; gap: 1mm; }
.chain .n { font: 400 ${TS.h3}pt/1 "Noto Sans", "Noto Kufi Arabic", sans-serif; min-height: 15pt; }
.chain .l { font-size: ${TS.caption}pt; } .chain .e { font: 400 ${TS.footer}pt "Noto Sans", "Noto Kufi Arabic", sans-serif; letter-spacing: .2em; text-transform: uppercase; color: ${C.muted}; }
.chain .node:not(.on) .n, .chain .node:not(.on) .l { color: ${C.muted}; }
.chain .link { flex: 1; height: 1px; background: ${C.gold}; opacity: .45; margin-top: calc(15pt + 1mm + 6px); }
.bars { display: grid; gap: 2.4mm; }
.bar { display: grid; grid-template-columns: 42mm 1fr 12mm; align-items: center; gap: 3mm; break-inside: avoid; }
.bar .bl { font-size: ${TS.small}pt; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bar .bt { position: relative; height: 1px; background: ${C.line}; display: flex; align-items: center; }
.bar .bt i { display: block; height: 2px; background: ${C.graphite}; }
.bar .bt .dm { margin-inline-start: -4px; }
.bar b { font: 400 ${TS.body}pt "Noto Sans", "Noto Kufi Arabic", sans-serif; text-align: left; }
.tbl { width: 100%; border-collapse: collapse; font-size: ${T.table}pt; }
.tbl thead { display: table-header-group; }
.tbl th { text-align: right; font-weight: 400; font-size: ${TS.caption}pt; color: ${C.muted}; padding: 2mm 1.5mm; border-bottom: 1px solid ${C.graphite}; white-space: nowrap; }
.tbl td { padding: 2.2mm 1.5mm; border-bottom: 1px solid ${C.line}; vertical-align: top; }
.tbl tr { break-inside: avoid; }
.tbl td.c { text-align: center; padding: 6mm; }
.tbl td.w1 { white-space: nowrap; }
.tbl td.num { white-space: nowrap; font-variant-numeric: tabular-nums; min-width: 22mm; }
.tbl td:has(.pg) { white-space: nowrap; }
.pg { display: inline-block; width: 16mm; height: 2px; background: ${C.line}; vertical-align: middle; margin-inline-end: 2mm; }
.pg i { display: block; height: 100%; background: ${C.gold}; }
.pgn { font: 400 ${TS.caption}pt "Noto Sans", "Noto Kufi Arabic", sans-serif; }
.callout { border-right: 0.6mm solid ${C.gold}; background: ${C.mist}; padding: 4mm 5mm; border-radius: 2px; }
.callout b { display: block; font-weight: 400; font-size: ${TS.h3}pt; color: ${C.graphite}; margin-bottom: 1.5mm; }
.callout p { margin: 0; font-size: ${TS.body}pt; line-height: 1.9; color: ${C.slate}; }
.points { list-style: none; margin: 0; padding: 0; display: grid; gap: 2.2mm; }
.points li { position: relative; padding-right: 5mm; text-align: justify; text-justify: inter-word; box-sizing: border-box; width: 100%; font-size: ${TS.body}pt; line-height: 1.8; color: ${C.slate}; }
.points li::before { content: ''; position: absolute; right: 0; top: 2.2mm; width: 2.55mm; height: 2.55mm; background: ${C.gold}; clip-path: polygon(50% 0, 100% 50%, 50% 100%, 0 50%); }
.tag { display: inline-block; border: 1px solid ${C.line}; padding: 0 2mm; border-radius: 2px; font-size: ${TS.footer}pt; color: ${C.slate}; white-space: nowrap; }
.tag.gold { border-color: ${C.gold}; color: ${C.gold}; }
.mono { font-family: "Noto Sans", monospace; font-size: ${TS.caption}pt; letter-spacing: .05em; }
.muted { color: ${C.muted}; }
.close { break-before: avoid; display: flex; align-items: center; justify-content: space-between; gap: 8mm; margin-top: 12mm; padding-top: 6mm; border-top: 1px solid ${C.gold}; break-inside: avoid; }
.close p { margin: 0; font-size: ${TS.caption}pt; color: ${C.slate}; max-width: 120mm; }
.close .sig { font-size: ${TS.small}pt; } .close .sig b { font-weight: 400; display: block; }
.rights { margin-top: 8mm; font-size: ${TS.footer}pt; color: ${C.muted}; line-height: 1.7; border-top: 1px solid ${C.line}; padding-top: 3mm; word-break: keep-all; overflow-wrap: normal; }
.rights .rt-meta { display: block; white-space: nowrap; margin-top: 1mm; font-variant-numeric: tabular-nums; letter-spacing: 0; }
.rights b { font-weight: 400; color: ${C.slate}; }
/* إشعار الحقوق لا ينفصل عن الخاتمة والختم (لا صفحة أخيرة يتيمة بسطرين)، وفي الملف خاتمة أقصر وختم أصغر يتسعان معه */
.close + .rights { break-before: avoid; }
html.pdf .close { margin-top: 6mm; padding-top: 4mm; }
html.pdf .close .seal { width: 26mm !important; height: 26mm !important; }
html.pdf .rights { margin-top: 4mm; }
.dm { display: inline-block; vertical-align: middle; }
.mast .stamp { display: inline-block; border: 1px solid ${C.gold}; color: ${C.goldText}; padding: .5mm 3mm; border-radius: 2px; font-size: ${TS.small}pt; font-weight: 500; letter-spacing: 0; background: ${C.paper}; line-height: 1.6; }
.mast > .stamp { position: absolute; top: 6mm; inset-inline-end: 18mm; }
.mast .ctlrow { display: flex; align-items: center; justify-content: space-between; gap: 4mm; margin-top: 3mm; flex-wrap: wrap; }
.mast .ctl { font: 400 ${TS.footer}pt "Noto Sans", "Noto Kufi Arabic", sans-serif; letter-spacing: .14em; color: ${C.muted}; direction: ltr; unicode-bidi: isolate; }
.mast .ctl-dt { font-size: ${TS.footer}pt; color: ${C.muted}; margin-inline-end: auto; }
.mast .ctl-dt::before { content: '·'; margin-inline-end: 2mm; }
.mast .vm.cover { margin-top: 4mm; border-top: 0; padding-top: 0; }
.mast .vm.cover .qr { width: 18mm; height: 18mm; }
.mast.co .top { direction: rtl; align-items: center; justify-content: flex-start; }
.mast.co .org { display: flex; align-items: center; }
.mast.co .org.plate { background: ${C.paper}; background-color: ${C.paper}; margin: 0; padding: 4mm 5mm; border: 0.25mm solid ${C.line}; border-radius: 0; box-shadow: none; }
.mast.co .org.plate.light { background: ${C.graphite}; background-color: ${C.graphite}; }
.mast.co .org img { display: block; width: auto; object-fit: contain; }
.mast.co .org.w img { height: 14mm; max-width: 64mm; }
.mast.co .org.s img { height: 20mm; max-width: 60mm; }
.mast.co .org.t img { height: 24mm; max-width: 20mm; }
.mast.co .dv { display: block; width: 0.3mm; align-self: stretch; margin: 0 6mm; background: ${C.gold}; }
.mast.co .org.w + .dv { align-self: center; height: 14mm; } .mast.co .org.s + .dv { align-self: center; height: 20mm; } .mast.co .org.t + .dv { align-self: center; height: 24mm; }
.mast.co .prog { display: flex; align-items: center; gap: 2.5mm; margin-top: 6mm; direction: rtl; font-size: ${TS.small}pt; font-weight: 400; color: ${C.slate}; }
.mast.co .prog img { max-height: 9mm; max-width: 40mm; object-fit: contain; display: block; }
.mast.co .meta { grid-template-columns: repeat(var(--n, 3), 1fr); row-gap: 4mm; }
.mast.co .meta div:first-child { border-inline-start: 0; padding-inline-start: 0; }
.mast.co .org .nm { font-weight: 500; font-size: ${TS.h3}pt; line-height: 1.4; color: ${C.graphite}; display: block; }
.mast.co .by { display: flex; flex-direction: column; align-items: flex-start; gap: 1mm; direction: rtl; color: ${C.muted}; }
.mast.co .by span { font-size: ${TS.footer}pt; line-height: 1; }
.mast.co .by svg { height: 9mm; width: auto; display: block; }
.mast .accent { position: absolute; inset-inline: 0; bottom: -1px; height: 1.6mm; }
/* الغلاف العرضي: خط ذهبي رفيع بدل شريط لون الجهة (مراجعة التصميم 2026-12-12) */
.mast.co .accent { background: ${C.gold} !important; height: .6mm; box-shadow: none; }
.mast .accent.guard { box-shadow: 0 .3mm 0 ${C.graphite}; }
.mast.co { padding: 14mm 18mm 12mm; }
.mast.co .eyebrow { margin-top: 14mm; }
.mast.co h1 { font-size: ${TS.display}pt; font-weight: 500; line-height: 1.25; margin: 3mm 0 0; text-wrap: balance; max-width: 150mm; }
.mast.co .rule { display: block; width: 16mm; height: .6mm; background: ${C.gold}; margin: 4mm 0 3mm; }
.mast.co .sub { font-size: ${TS.h3}pt; color: ${C.slate}; }
.mast.co .meta { margin-top: 12mm; }
.mast.co .meta b { font-size: ${TS.body}pt; font-weight: 500; }
.mast.co { border-bottom: 0; }
.close .thesis { margin: 0 0 3mm; flex-basis: 100%; }
.close { flex-wrap: wrap; }
.close .mi-mark svg { height: 9mm; width: auto; display: block; }
/* ملف PDF: الغلاف صفحة كاملة وحده (إلى حافة الورقة بلا تذييل، المرحلة 5: FIRST_H = PAGE.h في pdf.js)، والعنوان في ثلثه الأوسط،
   وبيانات الوثيقة وخط لون الجهة في أسفله؛ فتبدأ «نظرة عامة» كاملة في الصفحة الثانية ولا تنقسم مع الغلاف */
/* الغلاف الختامي */
@page back { margin: 0; @top-right { content: none; } @top-left { content: none; } @top-center { content: none; } @bottom-right { content: none; } @bottom-left { content: none; } @bottom-center { content: none; } }
.back { page: back; break-before: page; break-inside: avoid; position: relative; overflow: hidden; background: ${C.graphite}; background-color: ${C.graphite}; color: ${C.mist}; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 18mm 30mm 14mm; min-height: ${PAGE_MM.h - 0.5}mm; height: ${PAGE_MM.h - 0.5}mm; }
html.pdf .back { min-height: ${mmPx(PAGE_MM.h - PAGE_MM.top - PAGE_MM.bottom) - 4}px; height: ${mmPx(PAGE_MM.h - PAGE_MM.top - PAGE_MM.bottom) - 4}px; padding: 6mm 30mm 4mm; }
@media screen { html:not(.pdf) .back { height: auto; min-height: 150mm; margin-top: 12mm; } }
.back .bk-bg { position: absolute; right: -55mm; top: 50%; transform: translateY(-50%); width: 140mm; opacity: .07; pointer-events: none; }
.back .bk-bg svg { width: 100%; height: auto; display: block; }
.back .bk-bg svg path { fill: ${C.goldLight} !important; }
.back > *:not(.bk-bg) { position: relative; z-index: 1; }
.back .bk-mid { margin-top: auto; max-width: 160mm; display: flex; flex-direction: column; align-items: center; }
.back .bk-thesis { margin: 0; font-size: ${TS.display}pt; font-weight: 500; line-height: 1.4; color: ${C.mist}; }
.back .bk-rule { display: block; width: 24mm; height: .5mm; background: ${C.goldLight}; margin: 5mm auto; }
.back .bk-text { margin: 0; font-family: 'MI Naskh', "Noto Kufi Arabic", serif; font-size: ${TS.body}pt; line-height: 1.8; color: rgba(247,248,246,.8); }
.back .bk-seal { margin-top: 6mm; display: flex; justify-content: center; }
.back .bk-seal svg { width: 26mm !important; height: 26mm !important; }
.back .bk-mid + .bk-rights { margin-top: auto; }
.back .bk-ld { display: flex; justify-content: center; margin-bottom: 9mm; }
.back .bk-ld svg { height: 20mm; width: auto; display: block; }
.back .bk-mi { padding-inline-start: 7mm; border-inline-start: 0.25pt solid rgba(217,168,90,.55); }
.back .bk-mi svg { height: 7mm; width: auto; display: block; }
.back .bk-rights { margin-top: 6mm; font-size: ${TS.footer}pt; line-height: 1.7; color: rgba(247,248,246,.75); max-width: 190mm; }
.back .bk-rights b { font-weight: 500; color: ${C.mist}; }
.back .bk-rights .rt-meta { display: block; margin-top: 1mm; }
/* الغلاف الفاخر (تصور مقاس التسليم، مراجعة خبير التصميم 2026-12-12): رمز القادة 16 مم أعلى اليمين، والعنوان في المركز البصري
   (45% من الارتفاع) على محور الصفحة، وشعار Milestone خلفية جرافيتية بشفافية 4.5% تقصّها حافة اليسار، والجهة في شريط البيانات */
.mast.co { overflow: hidden; }
.mast.co .top .ld svg { height: 16mm; }
.mast.co .top .ld { border: 0; margin: 0; padding: 0; }
.mast.co .mi-bg { position: absolute; left: -38mm; top: 50%; transform: translateY(-58%); width: 150mm; opacity: .045; pointer-events: none; z-index: 0; }
.mast.co .mi-bg svg { width: 100%; height: auto; display: block; }
.mast.co .mi-bg svg path { fill: ${C.graphite} !important; }
.mast.co > *:not(.mi-bg):not(.stamp):not(.accent) { position: relative; z-index: 1; }
.mast.co .eyebrow, .mast.co h1, .mast.co .sub { text-align: center; margin-inline: auto; }
.mast.co h1 { font-size: ${TS.cover}pt; line-height: 1.35; font-weight: 700; max-width: 170mm; }
.mast.co h1.long { font-size: ${TS.doorNo}pt; }
.mast.co .rule { width: 24mm; margin: 5mm auto 4mm; }
/* شعار الجهة (قرار المالك 2026-12-12): إن وُجد يرافق شعار Milestone عند أقصى اليسار، في وسط الغلاف رأسيًا، على رقعة بخط شعري
   وفاصل ذهبي، فيقرأ الشعاران معًا. والعنوان يضيق إلى 150 مم فلا يلامسه */
.mast.co .cv-org { position: absolute !important; left: 16mm; top: 66%; transform: translateY(-50%); z-index: 1; display: flex; flex-direction: column; align-items: center; gap: 3mm; }
.mast.co .cv-org .org.plate { padding: 3mm 4mm; border: 0.25pt solid ${C.line}; background: rgba(255,255,255,.85); }
.mast.co .cv-org img { height: auto !important; max-height: 15mm !important; max-width: 46mm !important; width: auto !important; object-fit: contain; }
.mast.co .cv-org .org.plate { overflow: visible; }
.mast.co:has(.cv-org) h1 { max-width: 150mm; }
/* الغلاف العرضي: صفحة واحدة بارتفاع الورقة، هوامشه أضيق رأسيًا، والعنوان بعرض أوسع */
.top .ld svg { height: 11mm; width: auto; display: block; }
.top .ld { margin-inline-end: 6mm; padding-inline-end: 6mm; border-inline-end: 1px solid ${C.line}; }
html.pdf .mast.co h1 { max-width: 190mm; }
html.pdf .mast.co .meta { margin-top: 6mm; }
html.pdf .mast.co { height: ${mmPx(PAGE_MM.h)}px; overflow: hidden; min-height: ${mmPx(PAGE_MM.h)}px; display: flex; flex-direction: column; padding: 12mm 22mm 10mm; break-inside: avoid; break-after: page; }
html.pdf .mast.co .eyebrow { margin-top: auto; }
html.pdf .mast.co .meta { margin-top: auto; }
html.pdf .mast.co .accent { bottom: 0; }
</style></head><body>
<div class="toolbar">${meta.pdfName ? '<button class="pri" data-act="pdf">تحميل PDF</button><button data-act="print">طباعة</button>' : '<button class="pri" data-act="print">طباعة أو حفظ PDF</button>'}<button data-act="close">إغلاق</button></div>
<article class="sheet">
  <header class="mast${meta.brand ? ' co' : ''}">
    ${meta.coverStamp && meta.stamp ? `<span class="stamp ink" role="note">${esc(meta.stamp)}${meta.stampSub ? `<small>${esc(meta.stampSub)}</small>` : ''}</span>` : meta.stamp && !(meta.brand && meta.control) ? `<span class="stamp">${esc(meta.stamp)}</span>` : ''}
    ${bare ? (meta.brand ? bareLockup(meta.brand) : '') : meta.brand ? coBrand(meta.brand, meta.noRef ? '' : id, meta.kindLabel, meta.control, meta.refLabel) : `<div class="top"><div class="logo">${LOGO}</div><div class="ref">Document<b>${esc(id)}</b>${esc(meta.kindLabel || '')}</div></div>`}
    ${accent ? `<i class="accent${accent.guard ? ' guard' : ''}" style="background:${accent.color}"></i>` : ''}
    ${bare && !meta.eyebrow ? '' : `<span class="eyebrow${/[\u0600-\u06FF]/.test(meta.eyebrow || '') ? ' ar' : ''}">${esc(meta.eyebrow || 'Milestone Impact · Report')}</span>`}
    <h1${meta.brand && String(meta.title || '').length > 38 ? ' class="long"' : ''}>${esc(meta.title)}</h1>${meta.brand ? '<i class="rule" aria-hidden="true"></i>' : ''}
    ${meta.subtitle ? `<p class="sub">${esc(meta.subtitle)}</p>` : ''}
    ${meta.brand && !bare ? `<div class="mi-bg" aria-hidden="true">${LOGO}</div>` : ''}
    ${meta.brand && !bare ? coverOrg(meta.brand) : ''}
    ${rows.length ? `<div class="meta"${meta.brand ? ` style="--n:${rows.length}"` : ''}>${rows.map(([l, v]) => `<div><span>${esc(l)}</span><b>${esc(v)}</b></div>`).join('')}</div>` : ''}
    ${meta.brand && meta.control ? `<div class="ctlrow"><bdi class="ctl" dir="ltr"${meta.controlLabel ? ` role="note" aria-label="${esc(meta.controlLabel)}"` : ''}>${esc(meta.control)}</bdi>${meta.controlDate ? `<span class="ctl-dt">${esc(meta.controlDate)}</span>` : ''}${meta.stamp && !meta.coverStamp ? `<span class="stamp">${esc(meta.stamp)}</span>` : ''}</div>` : ''}
    ${meta.brand && meta.coverMark ? meta.coverMark : ''}
  </header>
  ${body}${bare ? '' : meta.brand ? backCover(meta, id, year, conf) : `
  <div class="close">
    <p class="thesis">من النية… إلى الأثر</p>
    <p>${esc(meta.closing || 'أُعدّت هذه الوثيقة آليًا من بيانات المنصة لحظة إصدارها، وتعكس الحالة في ذلك التاريخ.').replace(/[A-Z0-9]{4}(?:-[A-Z0-9]{4})+/g, (f) => `<bdi dir="ltr" style="white-space:nowrap;unicode-bidi:isolate">${f}</bdi>`)}</p>
    ${isLiveDoc(meta) || meta.seal === false ? `<span class="mi-mark" aria-hidden="true">${LOGO}</span>` : SEAL()}
  </div>
  <footer class="rights">
    <b>جميع الحقوق محفوظة <bdi dir="ltr">© ${year} Milestone Impact</bdi>.</b>
    ${esc(meta.rights || REPORT_RIGHTS_AR).replace('Milestone Impact', '<bdi dir="ltr">Milestone Impact</bdi>')} ${esc(conf.replace(/\.$/, ''))}.
    <span class="rt-meta">${meta.noRef ? '' : `<bdi dir="ltr">${esc(id)}</bdi> · `}<bdi>${esc(today())}</bdi></span>
  </footer>`}
</article>
${wm && !opts.pdf ? `<div class="wm" aria-hidden="true"><span>${esc(wm.text)}</span></div>` : ''}
${opts.pdf && !bare ? runningHead(meta) : ''}
</body></html>`);
}

// شعار في هامش الصفحة المطبوعة (@page): صورة data بأبعاد مم صريحة، لأن صناديق الهامش لا تقبل تحجيمًا بـ CSS
// lift: مساحة شفافة أسفل الشعار بنسبة ارتفاعه، فيقع خط أساس النص المجاور على مركزه البصري لا على حافته السفلى
function marginMark(svg, hmm, lift = 0) {
  const vb = svg.match(/viewBox="([\d.-]+)\s+([\d.-]+)\s+([\d.]+)\s+([\d.]+)"/);
  const vw = vb ? Number(vb[3]) : 3, vh = vb ? Number(vb[4]) : 1;
  const w = (hmm * vw) / vh, H = hmm * (1 + lift);
  const sized = svg.replace(/^<svg\b([^>]*)>/, (m, a) => `<svg${a.replace(/\s(width|height|viewBox)="[^"]*"/g, '')} viewBox="${vb ? `${vb[1]} ${vb[2]}` : '0 0'} ${vw} ${(vh * (1 + lift)).toFixed(2)}" width="${w.toFixed(1)}mm" height="${H.toFixed(2)}mm">`);
  return `url("data:image/svg+xml;utf8,${encodeURIComponent(sized)}")`;
}

// الغلاف الختامي (تصور مقاس التسليم، مراجعة خبير التصميم 2026-12-12): أرضية جرافيتية تملأ الصفحة، ورمز Milestone مرآة الغلاف عند
// أقصى اليمين بالذهبي الفاتح شفافًا، وفي الوسط «من النية… إلى الأثر» وخط ذهبي ونص الختام، ثم الختم للمعتمدة وحدها، ثم رمز القادة
// فشعار Milestone بالترتيب المؤيَّد، والحقوق أسفلها. صفحة كاملة في الطباعة (@page back بلا هوامش) وفي ملف pdf.js (أرضية الصفحة)
function backCover(meta, id, year, conf) {
  const closing = esc(meta.closing || 'أُعدّت هذه الوثيقة آليًا من بيانات المنصة لحظة إصدارها، وتعكس الحالة في ذلك التاريخ.')
    .replace(/[A-Z0-9]{4}(?:-[A-Z0-9]{4})+/g, (f) => `<bdi dir="ltr" style="white-space:nowrap;unicode-bidi:isolate">${f}</bdi>`);
  return `
  <section class="back" data-back>
    <div class="bk-bg" aria-hidden="true">${LOGO_INV}</div>
    <div class="bk-mid">
      <div class="bk-ld">${LEADERS_DARK}</div>
      <p class="bk-thesis">من النية… إلى الأثر</p>
      <i class="bk-rule" aria-hidden="true"></i>
      <p class="bk-text">${closing}</p>
      ${hasSeal(meta) ? `<div class="bk-seal">${SEAL()}</div>` : ''}
    </div>
    <footer class="bk-rights">
      <b><bdi dir="ltr">© ${year} Milestone Impact</bdi> · جميع الحقوق محفوظة</b>
      <span class="rt-meta">${esc(conf.replace(/\.$/, '').split(/[،,]/)[0])} · ${meta.noRef ? '' : `<bdi dir="ltr">${esc(id)}</bdi> · `}<bdi>${esc(today())}</bdi></span>
    </footer>
  </section>`;
}

// ترويسة صفحات ملف PDF بعد الغلاف (pdf.js يرسمها مرة ويكررها): شعار الجهة أو اسمها ولونها في جهة، واسم الباب الحالي في الأخرى
// يكتبه pdf.js لكل صفحة (chapterAt) كما تفعل string(chapter) في الطباعة. الوثيقة بلا جهة تأخذ علامة Milestone Impact مكان الجهة.
// خارج .sheet فلا تدخل في حساب الصفحات، وتُرسم بالخطوط والصور نفسها
function runningHead(meta) {
  // تصور مقاس التسليم 2026-12-12: رمز القادة يمينًا وبجانبه الباب (يكتبه pdf.js)، وMilestone أقصى اليسار، وخط ذهبي رفيع تحتهما
  const color = C.goldLight;
  return `<div id="pdf-head" style="position:absolute;top:0;left:0;width:${mmPx(PAGE_MM.w)}px;height:${mmPx(PAGE_MM.top)}px;background:#fff;direction:rtl;display:flex;align-items:center;gap:10px;padding:14px ${mmPx(PAGE_MM.side)}px 0;font:400 ${TYPE_SCALE.footer}pt 'Noto Kufi Arabic',sans-serif;color:${C.muted}">
<span class="ph-ld" style="display:flex;align-items:center">${LEADERS}</span><span style="display:flex;align-items:center;direction:ltr;margin-right:auto" class="ph-mi">${LOGO}</span>
<i style="position:absolute;bottom:12px;left:${mmPx(PAGE_MM.side)}px;right:${mmPx(PAGE_MM.side)}px;height:1px;background:${color};opacity:.6"></i>
</div><style>#pdf-head .ph-org img{height:6mm;max-width:40mm;object-fit:contain;display:block}#pdf-head .ph-logo{display:flex;align-items:center}#pdf-head .ph-logo.light{background:${C.graphite};padding:1mm 1.5mm}#pdf-head b{font-weight:400;color:${C.graphite}}#pdf-head .ph-mi svg{height:4mm;width:auto;display:block}#pdf-head .ph-ld svg{height:8mm;width:auto;display:block}#pdf-head .ph-mi svg{height:4.5mm !important}</style>`;
}

// يفتح الوثيقة في نافذة مستقلة بشريط «طباعة أو حفظ PDF». يعيد false إن حُجبت النافذة.
// الأزرار تُربط من هنا لا بسكربت داخل الوثيقة: سياسة CSP في المنصات تمنع السكربت المضمّن.
export const openDocument = (meta, body) => writeDocument(window.open('', '_blank'), meta, body);

// يكتب الوثيقة في نافذة مفتوحة سلفًا: تُفتح النافذة عند النقر مباشرة ثم تُملأ
// بعد تحميل المحرك، وإلا عدّها المتصفح نافذة منبثقة غير مطلوبة وحجبها.
// opts.pdf: مصدر تذكرة لهذه الوثيقة وحدها بدل مصدر التطبيق
// view: للقراءة وحدها، بلا أزرار ما يخرج من النافذة (جلسة الاطلاع في الإدارة). ومنه certificate.js
export const readingOnly = (d) => d.querySelectorAll('[data-act="pdf"],[data-act="print"],[data-act="linkedin"]').forEach((b) => b.remove());
export function writeDocument(win, meta, body, opts = {}) {
  if (!win) return false;
  // الشعار يُقاس من الصورة نفسها مرة ثم تُكتب الوثيقة بفئته ولوحته (ينتظر أول مرة فقط)
  const first = documentHtml(meta, body);
  if (logosPending(first)) primeLogos(first).then(() => fill(win, meta, body, opts, documentHtml(meta, body)));
  else fill(win, meta, body, opts, first);
  return true;
}

function fill(win, meta, body, opts, html) {
  win.document.open();
  win.document.write(html);
  win.document.close();
  if (opts.view) readingOnly(win.document);
  win.document.querySelector('[data-act="print"]')?.addEventListener('click', () => win.print());
  // «تحميل PDF»: من الخادم حين تتاح تذكرة، وإلا يُبنى في نافذة المنصة (pdf.js downloadBest)، ويُحفظ من النافذة نفسها، والزر يعرض تقدمه
  const pdfBtn = win.document.querySelector('[data-act="pdf"]');
  pdfBtn?.addEventListener('click', async () => {
    if (pdfBtn.disabled) return;
    pdfBtn.disabled = true;
    const label = pdfBtn.textContent;
    try {
      // مصدر التذكرة يسجله كل تطبيق عند إقلاعه (pdf-source.js)، فيكسب كل مستعمل لـwriteDocument الملف المتجهي بلا تغيير في شاشته
      const [{ downloadBest }, server] = await Promise.all([import('./pdf.js'), pdfServer(opts.pdf)]);
      await downloadBest(meta, body, { server, onProgress: (t) => { pdfBtn.textContent = t; } });
      pdfBtn.textContent = 'حُفظ الملف';
    } catch (e) {
      console.error(e);
      pdfBtn.textContent = 'تعذّر التحميل، استعمل «طباعة»';
    } finally {
      setTimeout(() => { pdfBtn.textContent = label; pdfBtn.disabled = false; }, 2500);
    }
  });
  win.document.querySelector('[data-act="close"]')?.addEventListener('click', () => win.close());
}
