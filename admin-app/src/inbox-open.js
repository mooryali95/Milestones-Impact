// فتح بند من «ينتظرني» في صفحته: مدخل واحد يستعمله الصندوق وشاشة المراجعة، فلا تختلف وجهة البند بينهما
import { formatRoute, navigate } from './route.js';
import { askOpen } from './screens/Erasure.jsx';
import { openFromList } from './review-queue.js';

/** @param {any} i بند admin.inbox. list: طابور المشاركين الذي يُرجع منه الملف إلى شاشته (openFromList) */
export function openInboxItem(i, list = null) {
  const to = { ctx: 'leaders', tab: i.to.tab, id: i.to.id || undefined };
  // طلب الحذف يفتح ملفه وورقة الطلب فوقه مباشرة
  if (i.kind === 'erasure' && i.to.id) askOpen(i.to.id);
  if (list && i.to.tab === 'participants' && i.to.id) openFromList(i.to.id, list);
  // وجهة بعرض مصفّى (طلب خبير بلا مطابق ← الخبراء بعرض «يحتاج تدخلًا»): العرض بعد «?» كفلاتر الشاشات
  if (i.to.query) window.location.hash = `${formatRoute(to)}?${i.to.query}`;
  else navigate(to);
}
