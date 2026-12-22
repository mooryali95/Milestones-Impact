import React, { Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import ErrorBoundary from './ErrorBoundary.jsx';
import { captureAttribution } from './attribution.js';
import { installPreloadRecovery } from '../../shared/ui/lazy-retry.js';
import { viewHref } from './reload-view.js';
import { installTelemetry } from './telemetry.js';
import { adoptWaitingIfAlone, buildFromScripts, installAppUpdate } from '../../shared/ui/app-update.js';
import UpdateBar from '../../shared/ui/UpdateBar.jsx';
import UpdateRefusal from './UpdateRefusal.jsx';
import { trackTopbarHeight } from './topbar-height.js';
import { installLatinDigits } from '../../shared/ui/latin-digits.js';
import { installArabicValidity } from '../../shared/ui/arabic-validity.js';
import { setPdfTicketSource } from '../../src/lib/brand/pdf-source.js';
import { pdfTicket } from './api.js';
import { consumeEcoAsk, stashEcoAsk } from './eco-ask.js';
import { stashEcoTopic } from './eco-topic.js';
import { stashEcoFrom } from './eco-from.js';
import { ecoPhase } from './eco-frame.js';
import '../../shared/css/brand.css';
import '../../shared/css/ui-tokens.css';
import '../../shared/css/scale-tokens.css';
import '../../shared/css/status.css';
import '../../shared/css/lab-board.css';
import '../../shared/css/journey-map.css';
import '../../shared/css/presenter-qr.css';
import '../../shared/css/attendance-sheet.css';
import '../../shared/css/decision-form.css';
import '../../shared/css/gap-panel.css';
import '../../shared/css/field-diff.css';
import '../../shared/css/update-bar.css';
import '../../shared/css/motion-tokens.css';
import '../../shared/css/master-glint.css';
import './styles.css';
import './sprint.css';
import '../../shared/css/app-motion.css';

// طلب العبور من أداة في المنظومة (#eco-ask=) يُلتقط ويُمسح من العنوان هنا قبل أي شيء وقبل أول رسم، ويُرسم إطار العبور
// لصاحب الجلسة الذي بدأ العبور من لوحته. إصدار التذكرة والتوجيه يجريان مع الإقلاع المعتاد، وتعذّر الإصدار يفتح الإطار ثم يُقال سببه (eco-ask.js، المرحلة 5ب)
// وطور تنفس المعيّن يؤخذ من الساعة هنا، قبل أي رسم (eco-frame.js · ecoPhase)
ecoPhase(document.documentElement);
if (stashEcoAsk(window)) consumeEcoAsk();
// إثبات هوية القادم من أداة (#eco-from=) يُمسح من العنوان هنا قبل أول رسم، ويُسأل عنه بعد الإقلاع (eco-from.js)
stashEcoFrom(window);
// موضوع مبادرة مقترح يحمله العضو من منصة أخرى (#eco-topic=): يُمسح من العنوان هنا ويُعرض في الميثاق (eco-topic.js)
stashEcoTopic(window);
captureAttribution();
// الرصد من جهة العميل (المرحلة 4): أخطاء الصفحة وفشل القطع، وإرسال ما بقي في الطابور بعد عودة الاتصال
installTelemetry(window);
// تحديث بالدعوة لا بالكسر (المرحلة 5): version.json يُفحص عند الرجوع إلى التبويب وعند التنقل وكل 20 دقيقة، وعند الاختلاف شريط
// «تحديث جديد متاح» تحت الترويسة وثابت عند التمرير (styles.css)، و«حدّث» يفتح القسم نفسه (shared/ui/app-update.js).
// ورسالة رفض الخادم update_required تبقى أسفل الشاشة بزر «حدّث» (UpdateRefusal.jsx)
installAppUpdate(window);
// الشاشات الثقيلة تُحمَّل كسولًا (lazy في App.jsx)؛ هذا ما يظهر أثناء جلب قطعتها
const Loading = () => <div className="center-load"><div className="spinner" aria-label="جارٍ التحميل" /></div>;
installLatinDigits();
installArabicValidity();
// زر «تحميل PDF» في كل وثيقة writeDocument يطلب تذكرة الخادم بجلسة الصفحة (المرحلة 3أ)، وإلا يبني المتصفح الملف
setPdfTicketSource(() => pdfTicket());
createRoot(document.getElementById('root')).render(<ErrorBoundary><UpdateBar to={viewHref} /><Suspense fallback={<Loading />}><App /></Suspense><UpdateRefusal to={viewHref} /></ErrorBoundary>);
trackTopbarHeight(window);
// بعد كل نشر تتغير أسماء القطع المهشّرة؛ تبويب مفتوح قبل النشر يفشل تحميلها المسبق، فيُعاد تحميله مرة واحدة
// في الدقيقة على الأكثر (لا حلقة إن تكرر الفشل لوكيل أو انقطاع)، وإلى القسم الذي طلبه المشارك (reload-view.js)
installPreloadRecovery(window, { to: viewHref });

// التثبيت والعمل دون اتصال في النسخة المنشورة فقط، فلا يخزّن خادم التطوير شيئًا
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  // بصمة البناء من اسم قطعة الدخول المهشّرة: تتغير مع كل نشر فيتجدد مخزن عامل الخدمة (sw.js)، وهي نفسها في version.json
  const build = buildFromScripts(document);
  // العامل الجديد لا يستولي على التبويبات وحده: ينتظر «حدّث» (SKIP_WAITING)، أو يُفعَّل إن كانت هذه الصفحة الجديدة وحدها مفتوحة
  window.addEventListener('load', () => navigator.serviceWorker.register(`/sw.js?v=${build}`).then(adoptWaitingIfAlone).catch(() => {}));
}
