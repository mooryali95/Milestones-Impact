// إجراءات المستشار الجماعية على مبادرات مشاركيه (تصور صفحة المبادرات، المرحلة 5، قرار المالك 4): اعتماد المقبولة وتذكير من يكتب.
// القائمة من xp.capstones (نطاقه من جلسته)، والتنفيذ من xp.capstones-bulk: معاينة ثم تأكيد بالأسماء والمستثنى، ثم دفعات من 50 بمؤشر،
// ثم ما تعذّر و«أعد المحاولة للفاشلة». الخادم يعيد فحص أنه مستشار كل مشارك قبل الفعل. القواعد والنصوص من capstone-bulk.js
import React, { useEffect, useState } from 'react';
import { xpCall } from '../api.js';
import { askConfirm } from '../ConfirmDialog.jsx';
import { BULK_ACTION_AR, BULK_DONE_AR, BULK_SKIP_AR, bulkConfirmAr, runBulk } from '../../../supabase/functions/leaders-api/capstone-bulk.js';
import { roleBadgeAr, rowDecides } from '../xp-team.js';
import { XP_QUEUE_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { radioKeys, rovingTab } from '../radio-keys.js';

const TABS = [
  { key: 'accepted', label: 'مقبولة بانتظار الاعتماد', action: 'approve' },
  { key: 'chapters', label: 'قيد الكتابة', action: 'remind' },
];

export default function XpBulk({ onChanged }) {
  // يُفتح بطلب الخبير وحده: اللوحة تبقى في رحلة واحدة (xp.dashboard) ولا تُقرأ القائمة إلا حين تُطلب
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState('accepted');
  const [d, setD] = useState(null);
  const [sel, setSel] = useState([]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(null);
  const [result, setResult] = useState(null);
  const [note, setNote] = useState(null);
  const load = () => xpCall('xp.capstones', { page: 1, per: 100, stage: tab }).then(setD, () => setD({ success: false }));
  useEffect(() => { if (!open) return; setD(null); setSel([]); setResult(null); load(); }, [tab, open]);
  const rows = d?.success ? d.rows || [] : [];
  const counts = d?.counts?.stages || {};
  if (!open) return <button type="button" className="link small" data-testid="xp-bulk-open" onClick={() => setOpen(true)}>{XP_QUEUE_AR.bulk}</button>;
  if (d && !d.success) return <p className="small muted" role="status">{d.message || 'تعذّر تحميل المبادرات الآن'}</p>;
  if (!d) return <p className="small muted" role="status">لحظة…</p>;
  const action = TABS.find((t) => t.key === tab).action;
  const tabKeys = TABS.map((t) => t.key);
  const onTabKey = radioKeys(tabKeys, tab, setTab);
  const go = async (ids) => {
    const body = { op: action, ids };
    setBusy(true); setNote(null); setResult(null);
    const dry = await xpCall('xp.capstones-bulk', { ...body, dry: true }).catch((e) => ({ success: false, message: e?.message }));
    setBusy(false);
    if (!dry?.success) return setNote(dry?.message || 'تعذّرت المعاينة');
    if (!dry.eligible) return setNote(`لا شيء يُنفَّذ: ${(dry.skipped || []).length} مستثناة`);
    const lines = [
      ...(dry.names || []).slice(0, 15),
      ...(dry.skipped || []).slice(0, 10).map((s) => `يُستثنى ${s.name || '—'}: ${BULK_SKIP_AR[s.reason] || s.reason}`),
    ];
    if (!(await askConfirm(`${bulkConfirmAr(action, dry)}. متابعة؟`, { ok: BULK_ACTION_AR[action], lines }))) return;
    setBusy(true); setProgress({ done: 0, total: dry.eligible });
    const r = await runBulk((b) => xpCall('xp.capstones-bulk', b), body, (p) => setProgress({ ...p, total: p.total ?? dry.eligible }));
    setBusy(false); setProgress(null); setSel([]);
    setResult({ action, ...r });
    if (!r.success) setNote(r.message);
    load(); onChanged?.();
  };
  // فرق الخبراء (المرحلة 1): ما يطّلع عليه ولا يقرّر فيه يُعرض بشارة دوره بلا تحديد، فلا اعتماد ولا تذكير له. الخادم يرفض على كل حال
  const pickable = rows.filter(rowDecides);
  const all = pickable.length > 0 && pickable.every((x) => sel.includes(x.participant_id));
  return (
    <div className="stack" style={{ gap: 6 }} data-testid="xp-bulk">
      <div className="row between"><b className="small">إجراءات على مبادرات مشاركيك</b><button type="button" className="link small" onClick={() => setOpen(false)}>إغلاق</button></div>
      <div className="seg-opts" role="radiogroup" aria-label="المبادرات">
        {TABS.map((t) => <button key={t.key} type="button" role="radio" aria-checked={tab === t.key} tabIndex={rovingTab(tabKeys, tab, t.key)} className={tab === t.key ? 'on' : ''} onClick={() => setTab(t.key)} onKeyDown={onTabKey}>{t.label}{counts[t.key] ? ` · ${counts[t.key]}` : ''}</button>)}
      </div>
      {note && <p className="small muted" role="status">{note}</p>}
      {rows.length > 0 && (
        <>
          {pickable.length > 0 && <label className="row small"><input type="checkbox" checked={all} onChange={() => setSel(all ? [] : pickable.map((x) => x.participant_id))} /> تحديد الكل ({pickable.length})</label>}
          <ul className="stack" style={{ gap: 2, listStyle: 'none', padding: 0 }}>
            {rows.map((x) => (
              <li key={x.participant_id}>{rowDecides(x)
                ? <label className="row small"><input type="checkbox" data-testid="xp-bulk-pick" checked={sel.includes(x.participant_id)} onChange={() => setSel((s) => (s.includes(x.participant_id) ? s.filter((y) => y !== x.participant_id) : [...s, x.participant_id]))} /> <bdi>{x.full_name}</bdi>{x.initiative ? <span className="muted"> · {x.initiative}</span> : null}{roleBadgeAr(x) ? <span className="chip"> {roleBadgeAr(x)}</span> : null}</label>
                : <span className="row small" data-testid="xp-bulk-read"><bdi>{x.full_name}</bdi>{x.initiative ? <span className="muted"> · {x.initiative}</span> : null} <span className="chip">{roleBadgeAr(x) || 'للاطلاع'}</span></span>}</li>
            ))}
          </ul>
          {sel.length > 0 && (
            <div className="row" data-testid="xp-bulk-bar">
              <b className="small">{sel.length} محددة</b>
              <button type="button" className="btn sm" disabled={busy} onClick={() => go(sel)}>{BULK_ACTION_AR[action]}</button>
              <button type="button" className="link small" disabled={busy} onClick={() => setSel([])}>إلغاء التحديد</button>
            </div>
          )}
        </>
      )}
      {!rows.length && <p className="small muted">لا شيء هنا الآن.</p>}
      {progress && <p className="small" role="status" aria-live="polite" data-testid="xp-bulk-progress"><progress max={progress.total || 1} value={progress.done} /> {progress.done} من {progress.total}</p>}
      {result && !progress && (
        <div className="stack small" role="status" data-testid="xp-bulk-result">
          <span>{BULK_DONE_AR[result.action]} {result.done}{result.failed.length ? `، وتعذّر ${result.failed.length}` : ''}</span>
          {result.failed.length > 0 && <ul>{result.failed.map((f) => <li key={f.id}><bdi>{f.name || '—'}</bdi>: {f.error}</li>)}</ul>}
          {result.failed.some((f) => f.code !== 403) && <button type="button" className="btn ghost sm" disabled={busy} onClick={() => go(result.failed.filter((f) => f.code !== 403).map((f) => f.id))}>أعد المحاولة للفاشلة</button>}
        </div>
      )}
    </div>
  );
}
