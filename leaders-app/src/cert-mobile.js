// الشهادة على الجوال (2026-12-01): قالبها صفحة A4 أفقية (297mm) تُكتب في نافذة بلا وسم viewport، فتظهر على 360px مصغّرة جدًا
// وأزرارها دقيقة. هنا، بعد كتابتها (writeCertificate في src/lib/brand/certificate.js، بلا تعديل عليه)، وعلى الشاشة الضيقة وحدها:
// عرض الجهاز مع إبقاء التكبير بالإصبعين، والصفحة بعرض الشاشة (zoom للشاشة لا للطباعة)، وأزرار بحجم لمس واضح، وتلميح سطر واحد.
// الطباعة وملف PDF يُبنيان من القالب نفسه (downloadCertificate يعيد توليده)، فلا يتأثران.
export const CERT_HINT_AR = 'الشهادة بعرض شاشتك: كبّرها بإصبعين لقراءة التفاصيل، أو أدر الهاتف أفقيًا.';
const PAGE_PX = 1123;   // 297mm بدقة 96 نقطة في البوصة
const GUTTER = 16;
export const isPhone = () => typeof window !== 'undefined' && window.innerWidth <= 760;

const CSS = `@media screen {
  .page { zoom: var(--cert-fit, 1); margin: 8px auto !important; }
  .toolbar { flex-wrap: wrap; padding: 8px; }
  .toolbar button { min-height: 44px; font-size: 14px; padding: 8px 14px; }
  [data-cert-hint] { margin: 8px 16px 0; text-align: center; font: 400 13px/1.6 "Noto Kufi Arabic", sans-serif; color: inherit; opacity: .8; }
}`;

export function fitCertificate(win, { narrow = false } = {}) {
  const doc = win?.document;
  if (!doc || !narrow) return;
  let meta = doc.querySelector('meta[name="viewport"]');
  if (!meta) { meta = doc.createElement('meta'); meta.name = 'viewport'; doc.head.appendChild(meta); }
  meta.content = 'width=device-width, initial-scale=1';
  const style = doc.createElement('style');
  style.setAttribute('data-cert-mobile', '');
  style.textContent = CSS;
  doc.head.appendChild(style);
  const bar = doc.querySelector('.toolbar');
  if (bar && !doc.querySelector('[data-cert-hint]')) {
    const hint = doc.createElement('p');
    hint.setAttribute('data-cert-hint', '');
    hint.textContent = CERT_HINT_AR;
    bar.after(hint);
  }
  // الصفحة الأعرض من الشاشة توسّع منفذ العرض نفسه (innerWidth) على متصفحات الهاتف، فالعرض من الشاشة بحسب وضعها، وinnerWidth سقفه
  const width = () => {
    const sc = win.screen || {};
    const land = !!win.matchMedia?.('(orientation: landscape)').matches;
    const dev = sc.width && sc.height ? (land ? Math.max(sc.width, sc.height) : Math.min(sc.width, sc.height)) : win.innerWidth;
    return Math.min(win.innerWidth, dev);
  };
  const fit = () => doc.documentElement.style.setProperty('--cert-fit', String(Math.min(1, (width() - GUTTER) / PAGE_PX).toFixed(4)));
  fit();
  win.addEventListener?.('resize', fit);
}
