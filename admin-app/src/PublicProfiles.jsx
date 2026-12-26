// ════════════════════════════════════════════════════════════════
// صفحات القادة العامة: مراجعة النبذة بعد النشر، والإيقاف بسبب مسجّل (تصور صفحة القائد، اعتمده المالك 2026-11-29)
// ════════════════════════════════════════════════════════════════
// الإدارة لا تنشر صفحة نيابة عن قائد: تراجع ما نُشر وتوقفه أو تلغي إيقافها، وكل إجراء في السجل (public-profile.ts adminAct)
import React from 'react';
import { date, L } from './leaders.js';
import { Empty, LoadError, Spinner, useUI } from './ui.jsx';
import { SITES } from '../../supabase/functions/_shared/sites.js';

// القراءة من الصفحة (Certificates.jsx)، فيعرف رأسها كم صفحة لم تُراجع
export default function PublicProfiles({ d, reload, canWrite, onPerson }) {
  const { toast, prompt } = useUI();
  const act = async (r, what) => {
    let reason;
    if (what === 'hide') { reason = await prompt(`سبب إيقاف صفحة ${r.name}؟ يراه القائد في ملفه.`, '', { danger: true, ok: 'أوقف الصفحة', no: 'أبقِها منشورة', need: 'اكتب السبب أولًا' }); if (!reason?.trim()) return; }
    const res = await L('admin.public-profile', { participant_id: r.participant_id, do: what, reason });
    toast(res.success ? 'حُفظ' : res.message, !res.success && 'error');
    if (res.success) reload();
  };
  const rows = d?.profiles || [];
  return (
    <section aria-labelledby="pp-h">
      <h2 id="pp-h">صفحات القادة العامة</h2>
      <p className="stg-m">المنشورة وحدها، وما لم يُراجَع أولًا. تُراجع النبذة بعد النشر، ولا تنشر الإدارة نيابة عن أحد.</p>
      {!d ? <Spinner /> : !d.success ? <LoadError message={d.message} onRetry={reload} /> : !rows.length ? <Empty title="لا صفحات منشورة" hint="يفتح القائد صفحته بنفسه من ملفه بعد اعتماد وثيقة مبادرته." /> : (
        <ul className="stg-rows crx-pages">{rows.map((r) => (
          <li key={r.participant_id}>
            <div className="stg-n"><button type="button" className="stg-open" onClick={() => onPerson?.(r.participant_id)}>{r.name}</button><small>نُشرت {date(r.enabled_at)}</small></div>
            <p className="crx-bio">{r.bio || <span className="stg-m">النبذة لا تظهر</span>}</p>
            <p className={r.hidden_at || !r.reviewed_at ? 'stg-late' : 'stg-m'}>{r.hidden_at ? `موقوفة${r.hidden_reason ? `: ${r.hidden_reason}` : ''}` : r.reviewed_at ? 'روجعت' : 'لم تُراجع'}</p>
            <div className="crx-acts">
              {canWrite && !r.hidden_at && !r.reviewed_at && <button type="button" className="stg-act" onClick={() => act(r, 'review')}>روجعت</button>}
              <a className="stg-act quiet" href={`${SITES.leaders}/p/${r.slug}`} target="_blank" rel="noopener noreferrer">اعرضها</a>
              {canWrite && (r.hidden_at ? <button type="button" className="stg-act" onClick={() => act(r, 'unhide')}>ألغِ الإيقاف</button>
                : <button type="button" className="stg-act quiet" onClick={() => act(r, 'hide')}>أوقفها</button>)}
            </div>
          </li>
        ))}</ul>
      )}
    </section>
  );
}
