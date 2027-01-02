// قرار الدفعة المعلّقة: ما يُقال قبله وبعده وما يُرسل معه. لصفحة العملية (PaymentFile) وطابور القرار (review-kinds) معًا
import { amountAr, heldGap, heldSay } from './payments-view.js';
import { acceptBlock, heldReasons } from '../../supabase/functions/leaders-api/payments-ledger.js';

/** @param {any} d رد admin.payment لعملية معلّقة */
export function heldDecision(d) {
  const p = d.payment, cur = p.currency || 'USD';
  const name = d.participant?.full_name || p.customer_name || p.email;
  const gap = heldGap(p);
  return {
    cur, name, gap, say: heldSay(p, d.item_ar), reasons: heldReasons(p.note, cur), block: acceptBlock(p),
    opens: `يُفتح ${d.item_ar} الآن، ${gap ? `وتُسجّل ${amountAr(gap.paid, cur)} إيرادًا` : 'وتدخل الإيراد بالمبلغ الذي دُفع فعلًا'}`,
    accept: { ask: `قبول العملية وفتح «${d.item_ar}» لـ${name}؟ تدخل الإيراد بالمبلغ الذي دُفع فعلًا.`, ok: 'اقبلها وافتح', done: `قُبلت العملية وفُتح «${d.item_ar}»` },
    close: { ask: `إغلاق العملية بلا فتح «${d.item_ar}» لـ${name}؟ لا يُسترد المبلغ من هنا، والاسترداد من Creem.`, ok: 'أغلقها', done: 'أُغلقت العملية بلا فتح' },
  };
}
/** الملاحظة تُحفظ مع القرار نفسه إن كُتب فيها جديد، والعملية كما قُرئت تعود معه */
export const heldBody = (d, decision, note = '') => ({ id: d.payment.id, decision, ...(d.held_seen && { seen: d.held_seen }),
  ...(note.trim() && note.trim() !== (d.payment.admin_note || '').trim() && { note: note.trim() }) });
