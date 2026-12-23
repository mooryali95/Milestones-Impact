// بوابة الجولة التجريبية: متى تُعرض، ومفاتيح جلستها، وتنبيها الحساب. تُحمَّل مع الفتح لأن App يسألها في كل رسم،
// والجولة نفسها ونصوصها (LiveTour.jsx وtour-steps.js) قطعة تُحمَّل لحساب العرض وحده، فلا يحملها مشارك في رحلته
import React from 'react';

export const KEY = 'mi_demo_step';
export const DEMO_PENDING = 'mi_demo_pending';
export const PRESENTER = 'mi_tour_presenter';
// إغلاق الجولة بزر «×» يبقى في هذا التبويب، وتُستأنف من أدوات شريط التجربة (DemoBar.jsx) بالحدث TOUR_RESUME
export const OFF = 'mi_tour_off';
export const TOUR_RESUME = 'mi-tour-resume';
export const TOUR_CLOSED = 'mi-tour-closed';
export const tourClosed = () => store.get(OFF) === '1';
export const store = {
  get(k) { try { return sessionStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { sessionStorage.setItem(k, v); } catch { /* وضع خاص */ } },
  del(k) { try { sessionStorage.removeItem(k); } catch { /* وضع خاص */ } },
};

// رابط العرض: /#demo=<جلسة> يُحفظ ولا يُدخل تلقائيًا، فيبدأ العرض من شاشة الدخول
export function captureDemoLink() {
  const m = location.hash.match(/^#demo=([A-Za-z0-9_-]{20,})$/);
  if (!m) return false;
  store.set(DEMO_PENDING, m[1]);
  store.set(KEY, '0');
  history.replaceState(null, '', location.pathname);
  return true;
}
export const demoPending = () => !!store.get(DEMO_PENDING);
export const dropDemoLink = () => { store.del(DEMO_PENDING); store.del(KEY); };

// متى تُعرض الجولة (2026-11-22): لحساب العرض، أو قبل الدخول برابط عرض. الحساب الحقيقي الداخل لا تُعرض له الجولة
// ولو بقي رابط عرض في الجلسة، لأن أفعالها (طرح سؤال أقران) تُكتب في حسابه؛ يُعرض له تنبيه بدلها ('conflict')
export function tourMode(me, demo) {
  if (me?.participant?.is_demo) return 'tour';
  if (!me) return demo ? 'tour' : null;
  return demo ? 'conflict' : null;
}

// التنبيه حين يُفتح رابط عرض والجهاز داخل بحساب حقيقي: لا جولة فوق الحساب، بل خياران صريحان
export function DemoConflict({ onSignOut, onDismiss }) {
  return (
    <aside className="tour" role="region" aria-label="رابط العرض">
      <div className="tour-body">
        <h2>رابط عرض مفتوح وأنت داخل بحسابك</h2>
        <p>الجولة التجريبية لا تعمل على حسابك الحقيقي حتى لا يُكتب فيه شيء. اخرج ثم افتح العرض، أو تجاهل الرابط.</p>
      </div>
      <div className="tour-actions">
        <button type="button" className="btn" onClick={onSignOut}>اخرج وافتح العرض</button>
        <button type="button" className="btn ghost" onClick={onDismiss}>تجاهل الرابط</button>
      </div>
    </aside>
  );
}

// القادم من أداة بحساب غير الحساب الداخل هنا (eco-from.js): بالقالب نفسه، والبقاء هو الزر الأول والافتراضي
export function EcoFromConflict({ text, mine, email, onStay, onSwitch }) {
  return (
    <aside className="tour" role="region" aria-label={text.title}>
      <div className="tour-body">
        <h2>{text.title}</h2>
        <p>{text.here} <bdi dir="ltr">{mine}</bdi>، {text.there} <bdi dir="ltr">{email}</bdi>. {text.hint}</p>
      </div>
      <div className="tour-actions">
        <button type="button" className="btn" onClick={onStay}>{text.stay}</button>
        <button type="button" className="btn ghost" onClick={onSwitch}>{text.go}</button>
      </div>
    </aside>
  );
}
