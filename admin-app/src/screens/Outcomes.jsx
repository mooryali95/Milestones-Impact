// ════════════════════════════════════════════════════════════════
// أثر المبادرات: المستوى الرابع في قياس الأثر (نتائج الجهة)
// ════════════════════════════════════════════════════════════════
// بجانب قياس كفاءات القائد قبل البرنامج وبعده: مبادرات التخرج المعتمدة،
// وتنفيذها، وما تحقق من منافعها بأرقام يؤكدها رعاتها. الأرقام كلها من
// ملخص المتابعة على الخادم، فلا حساب هنا.
import React, { useCallback, useEffect, useState } from 'react';
import { L, date } from '../leaders.js';
import { Empty, LoadError } from '../ui.jsx';
import { Loading } from './ImpactStage.jsx';
import { CHECKPOINT_STATUS_AR } from '../../../supabase/functions/leaders-api/tracking.js';
import { INITIATIVE_MOVE_AR } from '../../../supabase/functions/leaders-api/labels.js';
import TableWrap from '../TableWrap.jsx';

export const HEALTH_CHIP = { green: 'ok', amber: 'warn', red: 'bad', stale: 'warn', pending: '', closed: 'ok' };
const pct = (v) => (v == null ? '·' : `${v}%`);

// متابعة مبادرة واحدة، في صفحة الوثيقة عند المستشار
export function TrackingPanel({ t }) {
  if (!t?.summary) return null;
  const s = t.summary;
  const last = t.updates?.[0];
  return (
    <section className="la-card">
      <div className="la-row between"><h3>متابعة التنفيذ والأثر</h3><span className={`la-chip ${HEALTH_CHIP[s.health] || ''}`}>{s.health_title}</span></div>
      <p className="la-muted">اليوم {s.day} من الاعتماد · {s.updates} تحديث · آخره {last ? date(last.updated_at) : 'لم يصل بعد'}</p>
      <div className="stats-grid">
        <div className="stat-card"><div className="stat-label">معالم في موعدها</div><div className="stat-value">{pct(s.milestones.on_time)}</div></div>
        <div className="stat-card"><div className="stat-label">تحققت</div><div className="stat-value">{s.milestones.done} / {s.milestones.total}</div></div>
        <div className="stat-card"><div className="stat-label">تحقق المنافع</div><div className="stat-value">{pct(s.benefits.realization)}</div></div>
        <div className="stat-card"><div className="stat-label">منافع مقيسة</div><div className="stat-value">{s.benefits.measured} / {s.benefits.total}</div></div>
      </div>
      <TableWrap><table className="la-table">
        <thead><tr><th>المنفعة</th><th>خط الأساس</th><th>المستهدف</th><th>الفعلي</th><th>التحقق</th></tr></thead>
        <tbody>{t.state.benefits.map((b) => <tr key={b.key}><td>{b.title}</td><td>{b.baseline || '·'}</td><td>{b.target || '·'}</td><td>{b.value ?? '·'}</td><td>{b.realization == null ? '·' : `${Math.round(b.realization * 100)}%`}</td></tr>)}</tbody>
      </table></TableWrap>
      <TableWrap><table className="la-table">
        <thead><tr><th>المَعلم</th><th>المستهدف</th><th>الحالة</th><th>ملاحظة</th></tr></thead>
        <tbody>{t.state.milestones.map((m) => <tr key={m.key}><td>{m.title}</td><td>{m.due || '·'}</td><td>{t.statuses[m.status] || 'لم يُحدَّث'}{m.actual ? ` · ${m.actual}` : ''}</td><td>{m.note || ''}</td></tr>)}</tbody>
      </table></TableWrap>
      <p>{s.checkpoints.map((c) => <span key={c.key} className="la-chip">{c.title}: {c.verify_title || CHECKPOINT_STATUS_AR[c.status]}</span>)}</p>
      {last?.blockers && <p><b>ما يعيقه:</b> {last.blockers}</p>}
      {last?.support && <p><b>ما يحتاجه:</b> {last.support}</p>}
    </section>
  );
}

// المحفظة: كل المبادرات المعتمدة أو مبادرات جهة واحدة (تبويب «المبادرات» في الأثر والتحليل)
export default function Outcomes({ org, onOpen }) {
  const [r, setR] = useState(null);
  const load = useCallback(() => {
    let live = true;
    setR(null);
    L('admin.outcomes', org ? { organization_id: org } : {}).catch((e) => ({ success: false, message: e?.message })).then((x) => live && setR(x));
    return () => { live = false; };
  }, [org]);
  useEffect(() => load(), [load]);
  if (!r) return <Loading />;
  if (!r.success) return <LoadError message={r.message} onRetry={load} />;
  const t = r.totals || {};
  if (!t.approved) return <Empty title="لا مبادرات معتمدة بعد" hint="تظهر هنا المبادرات بعد اعتمادها، وتنفيذها، وما تحقق من منافعها." />;
  return (
    <section aria-label="أثر المبادرات">
      <h2>أثر المبادرات</h2>
      <p className="stg-m im-lead">مبادرات التخرج المعتمدة وتنفيذها بعد البرنامج. الخطة من الوثيقة المعتمدة، والفعلي من تحديثات القادة الشهرية، ويؤكد الرعاة أرقام مراجعتي اليوم 90 و180.</p>
      <dl className="im-nums">
        <div><dt>مبادرات معتمدة</dt><dd>{t.approved}</dd></div>
        <div><dt>تتابع تنفيذها</dt><dd>{t.reporting}</dd></div>
        <div><dt>معالم في موعدها</dt><dd>{pct(t.on_time)}</dd></div>
        <div><dt>تحقق المنافع</dt><dd>{pct(t.realization)}</dd></div>
        <div><dt>مراجعات أكّدها الرعاة</dt><dd>{t.verified}</dd></div>
      </dl>
      <p className="im-health">{Object.entries(t.health || {}).map(([k, n]) => <span key={k} data-tone={HEALTH_CHIP[k] || undefined}>{r.health[k]} <b>{n}</b></span>)}</p>
      <ul className="stg-rows im-inis" role="list" aria-label="المبادرات المعتمدة">{r.initiatives.map((x) => {
        const s = x.summary;
        return (
          <li key={x.archive_id || x.participant_id}>
            <p className="stg-n"><button type="button" className="stg-open" onClick={() => onOpen(x.participant_id)}>{x.initiative || 'بلا اسم'}</button>
              <small>{x.full_name}{x.organization && `، ${x.organization}`}{x.archive_id && `، ${INITIATIVE_MOVE_AR.previousTag}`}</small></p>
            <p className="im-hl" data-tone={(s && HEALTH_CHIP[s.health]) || undefined}>{s ? s.health_title : 'لا متابعة مسجلة'}{s?.day != null && <small>اليوم {s.day} من الاعتماد</small>}</p>
            {s && <p className="im-pc"><b>{pct(s.milestones.on_time)}</b><small>في موعدها</small></p>}
            {s && <p className="im-pc"><b>{pct(s.benefits.realization)}</b><small>تحقق المنافع</small></p>}
          </li>
        );
      })}</ul>
    </section>
  );
}
