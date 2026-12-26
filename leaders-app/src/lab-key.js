// ════════════════════════════════════════════════════════════════
// مفتاح إعادة جلب المختبر: ما يغيّر جواب lab.list للمشارك نفسه
// ════════════════════════════════════════════════════════════════
// الخادم يرد lab.list بحسب الحق في البرنامج (بوابة الدفع: دفع أو رعاية أو رمز جهة)، وربط الجهة
// (منح الجهة في lab_grants)، وفتح الرحلة بمستوى معتمد أو مبدئي (labVisible)، وحالة المشارك (المنسحب خارجه).
// كان الجلب مربوطًا بمعرّف المشارك وحده، فلا يظهر المختبر بعد الدفع أو إدخال رمز الجهة حتى إعادة التحميل.
// المفتاح نص ثابت من هذه الحقول وحدها: يتغير بتغيرها فقط، فلا حلقة جلب مع كل رد «me».
import { hasAccess } from './gates.js';
import { openedOf } from './level-state.js';

export function labKey(me) {
  const id = me?.participant?.id;
  if (!id) return '';
  const p = me.participant;
  return [
    id,
    hasAccess(me, 'program') ? 1 : 0,
    p.organization_linked ? 1 : 0,
    p.organization_name || '',
    openedOf(me.profile) ? 1 : 0,
    p.status || '',
  ].join('|');
}
