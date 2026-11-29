// ════════════════════════════════════════════════════════════════
// صفحات القادة العامة: مراجعة النبذة بعد النشر، والإيقاف بسبب مسجّل (تصور صفحة القائد، اعتمده المالك 2026-11-29)
// ════════════════════════════════════════════════════════════════
// الإدارة لا تنشر صفحة نيابة عن قائد: تراجع ما نُشر وتوقفه أو تلغي إيقافها، وكل إجراء في السجل (public-profile.ts adminAct)
import React, { useCallback, useEffect, useState } from 'react';
import { date, L } from './leaders.js';
import { Empty, Spinner, useUI } from './ui.jsx';
import { SITES } from '../../supabase/functions/_shared/sites.js';

export default function PublicProfiles({ canWrite, onPerson }) {
  const { toast, prompt } = useUI();
  const [d, setD] = useState(null);
  const load = useCallback(async () => setD(await L('admin.public-profiles', {})), []);
  useEffect(() => { load(); }, [load]);
  const act = async (r, what) => {
    let reason;
    if (what === 'hide') { reason = await prompt(`سبب إيقاف صفحة ${r.name}؟ يراه القائد في ملفه.`, '', { danger: true, ok: 'أوقف الصفحة' }); if (!reason?.trim()) return; }
    const res = await L('admin.public-profile', { participant_id: r.participant_id, do: what, reason });
    toast(res.success ? 'حُفظ' : res.message);
    if (res.success) load();
  };
  const rows = d?.profiles || [];
  return (
    <section className="la-card">
      <h3>صفحات القادة العامة</h3>
      <small className="la-muted">المنشورة وحدها، وما لم يُراجَع أولًا. تُراجع النبذة بعد النشر، ولا تنشر الإدارة نيابة عن أحد.</small>
      {!d ? <Spinner /> : !d.success ? <div className="la-err">{d.message}</div> : !rows.length ? <Empty title="لا صفحات منشورة" hint="يفتح القائد صفحته بنفسه من ملفه بعد اعتماد وثيقة مبادرته." /> : (
        <div className="table-wrap"><table className="data-table">
          <thead><tr><th>القائد</th><th>النبذة</th><th>النشر</th><th>الحالة</th><th /></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.participant_id}>
              <td><button className="link" onClick={() => onPerson?.(r.participant_id)}>{r.name}</button></td>
              <td style={{ maxWidth: 360, whiteSpace: 'pre-line' }}>{r.bio || <span className="la-muted">لا تظهر</span>}</td>
              <td>{date(r.enabled_at)}</td>
              <td>{r.hidden_at ? <span className="la-chip bad" title={r.hidden_reason || ''}>موقوفة</span> : r.reviewed_at ? <span className="la-chip ok">روجعت</span> : <span className="la-chip warn">لم تُراجع</span>}</td>
              <td className="ce-act">
                <a className="btn-sm ghost" href={`${SITES.leaders}/p/${r.slug}`} target="_blank" rel="noopener noreferrer">عرض</a>
                {canWrite && !r.hidden_at && !r.reviewed_at && <button className="btn-sm ghost" onClick={() => act(r, 'review')}>روجعت</button>}
                {canWrite && (r.hidden_at ? <button className="btn-sm ghost" onClick={() => act(r, 'unhide')}>ألغِ الإيقاف</button>
                  : <button className="btn-sm danger" onClick={() => act(r, 'hide')}>أوقف</button>)}
              </td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
    </section>
  );
}
