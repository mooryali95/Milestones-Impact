// تقرير فرد للدعم الفني: يُحمَّل عند الطلب فيُسجَّل كل فتح على الخادم (admin.f360-report)، ومعه الملاحظات
// بمعرّف صاحبها لا اسمه لحجب ما يكشفه أو يسيء. التركيز وحبسه من useModalFocus (ui.jsx)، وEsc من useEscape
import React, { useCallback, useEffect, useState } from 'react';
import { L } from '../leaders.js';
import { useEscape, useUI } from '../ui.jsx';
import { Report360Panel } from '../../../src/lib/Report360.jsx';
import { FEEDBACK_OPEN_AR } from '../../../supabase/functions/leaders-api/labels.js';

// عرض التقرير مشترك ويفترض حقوله كلها، فالناقص يُقال هنا ولا يُسقط الشاشة
const whole = (r) => !!r?.response && (!r.releasable || [r.dims, r.items, r.columns, r.scale].every(Array.isArray) && !!r.comments);

export default function Feedback360Report({ c, onClose }) {
  const { toast } = useUI();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(() => L('admin.f360-report', { cycle_id: c.id }).then((r) => (!r.success ? setError(r.message) : whole(r.report) ? setData(r) : setError('لم يصل التقرير.'))), [c.id]);
  useEffect(() => { load(); }, [load]);
  useEscape(onClose);
  const hide = async (n) => {
    const r = await L('admin.f360-comment', { rater_id: n.rater_id, hidden: !n.hidden });
    toast(r.success ? (r.hidden ? 'حُجبت الملاحظة' : 'أُظهرت الملاحظة') : r.message, !r.success && 'error');
    if (r.success) load();
  };
  return (
    <Report360Panel title={`تقرير 360: ${c.participant || 'مشارك'}`} data={data} error={error} onClose={onClose}>
      {data?.notes?.length > 0 && (
        <section className="f3-notes" aria-label="مراجعة الملاحظات">
          <h3>مراجعة الملاحظات</h3>
          <p>احجب ملاحظة تكشف صاحبها أو تسيء. الحجب يُسجَّل، ويسري على ما يراه المشارك والمستشار.</p>
          <ul>
            {data.notes.map((n, i) => (
              <li key={n.rater_id} className={n.hidden ? 'is-hidden' : undefined}>
                <div>{Object.entries(n.open || {}).map(([k, t]) => <p key={k}><small>{FEEDBACK_OPEN_AR[k]}</small>{t}</p>)}{n.hidden && <small>محجوبة</small>}</div>
                <button type="button" aria-label={`${n.hidden ? 'أظهر' : 'احجب'} الملاحظة ${i + 1}`} onClick={() => hide(n)}>{n.hidden ? 'أظهر' : 'احجب'}</button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Report360Panel>
  );
}
