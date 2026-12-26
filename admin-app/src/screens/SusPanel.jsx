// ════════════════════════════════════════════════════════════════
// نتائج استبيان سهولة الاستخدام SUS لكل دور، وما بقي لبوابة م4
// ════════════════════════════════════════════════════════════════
// لا تظهر قبل تطبيق ترحيلها (admin.sus يرد ready: false)، وتعذّر القراءة يُقال.
import React, { useCallback, useEffect, useState } from 'react';
import { L, date } from '../leaders.js';
import { ActionError } from '../ui.jsx';

export default function SusPanel() {
  const [d, setD] = useState(null);
  const load = useCallback(() => L('admin.sus').catch(() => ({ success: false })).then(setD), []);
  useEffect(() => { load(); }, [load]);
  if (d && !d.success) return <ActionError lead="" message="تعذّرت قراءة نتائج سهولة الاستخدام" onRetry={load} />;
  if (!d?.ready) return null;
  const s = d.summary;
  return (
    <section className="stg-sec" aria-labelledby="sus-h">
      <h2 id="sus-h">سهولة الاستخدام (SUS)</h2>
      <p className="stg-m">يُعرض الاستبيان لكل مستخدم بعد أسبوع من أول استعمال. البوابة: {s.min_n} مجيبين على الأقل في كل دور، ومتوسط فوق {s.target}.</p>
      <ul className="stg-rows im-said" role="list">{s.roles.map((r) => (
        <li key={r.role}><b className="stg-v">{r.mean ?? '·'}</b>
          <p className="stg-n">{r.role_ar}<small>{r.n ? `أجاب ${r.n}${r.median != null ? `، والوسيط ${r.median}` : ''}، ` : 'لم يُجب أحد بعد، '}{r.met ? 'البوابة مجتازة' : r.n < s.min_n ? `بقي ${s.min_n - r.n}` : 'دون الهدف'}</small></p></li>
      ))}</ul>
      {d.comments.length > 0 && (
        <details className="im-how"><summary>ملاحظات المجيبين ({d.comments.length})</summary>
          <ul className="im-quotes">{d.comments.map((c, i) => <li key={i}>«{c.comment}»<small>{s.roles.find((r) => r.role === c.role)?.role_ar}، {date(c.at)}</small></li>)}</ul>
        </details>
      )}
    </section>
  );
}
