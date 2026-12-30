// خريطة الدفعة عند الخبير (H14، تصور المرحلة 4): مراحل × دول أو جهات عمل، والخلية عدد ملوّن بأسوأ خطر فيها،
// والنقر يفتح قائمة من فيها. المنطق كله في cohort-map.js (مصدر واحد مع الخادم)، وهنا العرض وحده.
// تقرأ عناصر «مشاركوك» نفسها (xp.participants) فلا طلب إضافي، والمعدودون وحدهم (لا حساب اختبار ولا عرض)
import React, { useState } from 'react';
import { cellPeople, cohortMatrix, cohortsOf, COLUMN_BY_AR, countedIn, CSV_HEAD_AR, RISK_AR, riskOf, rosterCsvRows } from '../../../supabase/functions/leaders-api/cohort-map.js';
import { csv } from '../coord.js';
import { daysObjAr, participantsAr, riyadhDay, ROSTER_FILE_AR } from '../../../supabase/functions/leaders-api/labels.js';

const TONE = { ok: 'ok', late: 'warn', stuck: 'bad' };
const dayAr = (iso) => (iso ? new Date(iso).toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'short', timeZone: 'Asia/Riyadh' }) : 'لا نشاط مسجل');

// اسم الملف: «قائمة الدفعة - <الدفعة> - YYYY-MM-DD» فلا تتشابه لقطتان من يومين
export const rosterFileName = (name, d = new Date()) => [ROSTER_FILE_AR, name, riyadhDay(d)].filter(Boolean).join(' - ').replace(/[\\/:*?"<>|]+/g, '-');
export function downloadRosterCsv(items, name = '') {
  const url = URL.createObjectURL(new Blob([csv(CSV_HEAD_AR, rosterCsvRows(items))], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url; a.download = `${rosterFileName(name)}.csv`; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// head: عنوانها هنا، وعلى الهاتف في السطر الذي يفتحها
export default function CohortMap({ items = [], onOpen, head = true }) {
  const cohorts = cohortsOf(countedIn(items));
  const [cid, setCid] = useState('');
  const [by, setBy] = useState('country');
  const [pick, setPick] = useState(null);
  const pool = countedIn(items, cohorts.some((c) => c.id === cid) ? cid : '');
  if (!countedIn(items).length) return null;
  const m = cohortMatrix(pool, by);
  const people = pick ? cellPeople(pool, by, pick.row, pick.col) : [];
  const choose = (row, col, label) => setPick(pick && pick.row === row && pick.col === col ? null : { row, col, label });
  return (
    <section className="card stack" aria-labelledby="xp-map">
      <div className="row between wrap">
        {head && <h2 className="as-h3" id="xp-map">خريطة الدفعة <small className="muted">· <bdi>{m.total}</bdi></small></h2>}
        <button className="btn ghost sm" onClick={() => downloadRosterCsv(pool, cohorts.find((c) => c.id === cid)?.name || '')}>صدّر CSV</button>
      </div>
      <div className="row wrap xpp-find">
        {cohorts.length > 1 && <select className="input" aria-label="الدفعة" value={cid} onChange={(e) => { setCid(e.target.value); setPick(null); }}>
          <option value="">كل دفعاتك</option>{cohorts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>}
        <span className="row" role="group" aria-label="الأعمدة">
          {Object.entries(COLUMN_BY_AR).map(([k, l]) => <button key={k} className={`btn sm${by === k ? '' : ' ghost'}`} aria-pressed={by === k} onClick={() => { setBy(k); setPick(null); }}>{l}</button>)}
        </span>
      </div>
      <p className="small muted">{Object.entries(RISK_AR).map(([k, l]) => <span key={k} className={`chip ${TONE[k]}`}>{l}</span>)} لون الخلية أسوأ حال فيها؛ اضغطها لترى من فيها.</p>
      <div className="mtable-wrap">
        <table className="mtable" aria-labelledby="xp-map">
          <thead><tr><th scope="col">المرحلة</th>{m.cols.map((c) => <th key={c.key} scope="col">{c.label} <small className="muted">(<bdi>{c.n}</bdi>)</small></th>)}</tr></thead>
          <tbody>{m.rows.map((r) => (
            <tr key={r.key}><th scope="row">{r.label} <small className="muted">(<bdi>{r.n}</bdi>)</small></th>
              {m.cols.map((c) => {
                const cell = m.cells[`${r.key}|${c.key}`];
                if (!cell) return <td key={c.key} className="muted">·</td>;
                const on = pick && pick.row === r.key && pick.col === c.key;
                return (
                  <td key={c.key}>
                    <button className={`chip ${TONE[cell.risk]}`} aria-pressed={!!on} onClick={() => choose(r.key, c.key, `${r.label} · ${c.label}`)}
                      aria-label={`${r.label}، ${c.label}: المشاركون ${cell.n}${cell.stuck ? `، العالقون منهم ${cell.stuck}` : ''}${cell.late ? `، المتأخرون منهم ${cell.late}` : ''}`}>{cell.n}</button>
                  </td>
                );
              })}
            </tr>
          ))}</tbody>
        </table>
      </div>
      {pick && (
        <div className="stack" aria-live="polite">
          <p className="xpp-group" role="heading" aria-level={3}><b>{pick.label}</b> <small className="muted">· <bdi>{participantsAr(people.length)}</bdi></small></p>
          {people.map((x) => (
            <div key={x.id} className="xpp-person row between">
              <span><b>{x.name}</b> <small className="muted">· {RISK_AR[riskOf(x)]}{x.stuck_days > 0 ? ` ${daysObjAr(x.stuck_days)}` : ''} · آخر نشاط {dayAr(x.last_activity_at)}</small></span>
              <button className="btn ghost sm" onClick={() => onOpen?.(x.id)}>افتح الملف</button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
