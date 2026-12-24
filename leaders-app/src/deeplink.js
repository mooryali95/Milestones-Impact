// ════════════════════════════════════════════════════════════════
// رابط يفتح قسمًا بعينه في منصة المشارك: /?tab=profile
// ════════════════════════════════════════════════════════════════
// يرسله بريد الأمان (أجهزتك) في core.ts، أما إشعار مشاركة الجهة فمطفأ وبطاقته مخفية. يُقرأ مرة عند الإقلاع
// ويُحذف من العنوان، والقسم غير المتاح بعد يقع على الرحلة بحراس العرض نفسها في App.jsx.
// وتكتبه إعادة التحميل بعد فشل ملف قسم (reload-view.js) فيعود المشارك إلى القسم نفسه، ومنه كاتون و360 بمفتاحيهما
export const TABS = ['profile', 'handbook', 'capstone', 'hall', 'impact', 'lab', 'katon', 'f360', 'messages', 'proof', 'assessment'];

/** @returns {{ view: string, search: string } | null} القسم وما بقي من العنوان، أو null حين لا رابط قسم */
export function tabFromSearch(search) {
  const q = new URLSearchParams(search);
  if (!q.has('tab')) return null;
  const t = q.get('tab');
  q.delete('tab');
  const rest = q.toString();
  return { view: TABS.includes(t) ? t : 'home', search: rest ? `?${rest}` : '' };
}
