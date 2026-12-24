// ════════════════════════════════════════════════════════════════
// نبض الدفعات في البرامج والدفعات: أقرب جلسة لكل دفعة جارية وما ينتظر قرارًا فيها
// ════════════════════════════════════════════════════════════════
// المصدر واحد، رد admin.today (today-desk.js في الخادم) نفسه. كان جدولًا مستقلًا يكرر أسماء الدفعات وجاهزيتها، فصار سطرين
// في عمود كل دفعة (التصميم المعتمد 2026-12-24). الدفعة المتعثرة سطر في «انتبه إلى» في الرئيسية من الرد نفسه: رابط لا نسخة
import React, { useEffect, useState } from 'react';
import { L } from '../leaders.js';
import { countAr } from '../../../supabase/functions/leaders-api/labels.js';
import { weekTime } from '../dates.js';

export function useToday() {
  const [t, setT] = useState(null);
  useEffect(() => {
    let live = true;
    L('admin.today', {}).then((r) => live && setT(r), (e) => live && setT({ success: false, message: e?.message }));
    return () => { live = false; };
  }, []);
  return t;
}

/** سطرا الدفعة الجارية: موعدها التالي، وما ينتظر قرارًا. دفعة ليست في النبض (قادمة أو مفتوحة على الدوام): لا سطر */
export default function CohortPulse({ t, id }) {
  const r = t?.success && (t.pulse || []).find((x) => x.id === id);
  if (!r) return null;
  const next = r.next_at ? `أقرب جلسة ${weekTime(r.next_at)}` : r.handbook ? 'جلساتها بصيغة الكتاب' : t.unchecked?.includes('cohort_no_session') ? 'لم تُقرأ جلساتها' : 'لا جلسة مؤرخة';
  const plus = t.waiting_partial ? '+' : '';
  return (
    <>
      <small>{next}</small>
      {r.waiting == null ? <small>لم يُقرأ ما ينتظر قرارًا</small> : r.waiting > 0 && <small className="pg-warn">{plus ? `${r.waiting}+ تنتظر قرارًا` : countAr(r.waiting, 'عمل واحد ينتظر قرارًا', 'عملان ينتظران قرارًا', 'أعمال تنتظر قرارًا', 'عملًا ينتظر قرارًا')}</small>}
    </>
  );
}

/** تعذّر القراءة سطر خافت، والدفعات المتعثرة رابط إلى موضعها الواحد في الرئيسية */
export function PulseNote({ t }) {
  if (t && !t.success) return <p className="stg-note" role="status">تعذّرت قراءة نبض الدفعات الجارية الآن.</p>;
  if (!(t?.alerts || []).some((a) => a.target?.tab === 'programs')) return null;
  return <a className="stg-act" href="#/leaders/overview">دفعات تحتاج انتباهك في الرئيسية</a>;
}
