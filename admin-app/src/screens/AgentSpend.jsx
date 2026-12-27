// لسان «الإنفاق» في مساعد الموقع: اليوم من سقفه، والثلاثون يومًا بقيمها، ووفر الذاكرة، وملاحظة الفوترة، وسقف التوجيه
import React, { useState } from 'react';
import { pct, ringLevel, usd } from '../agent-admin.js';
import { missingDays, money, spendChart } from '../agent-view.js';
import { dayOnly } from '../dates.js';
import TableWrap from '../TableWrap.jsx';
import { Spinner } from '../ui.jsx';
import { GuidanceCap } from './AppSettings.jsx';
import { BigNums, ReadError } from './AgentParts.jsx';

const WEEK = 7;

export function SpendSide({ u }) {
  const c = u?.success ? u.cache : null;
  return (
    <>
      {c && (
        <section>
          <h2>ما خفّف التكلفة</h2>
          <dl className="stg-dl">
            <div><dt>وفّرته الذاكرة المؤقتة</dt><dd>{usd(c.saved_micros)}</dd></div>
            <div><dt>ما قُرئ منها</dt><dd>{pct(c.hit_ratio)}</dd></div>
            <div><dt>الأجوبة الجاهزة من الردود</dt><dd>{pct(u.canned_share)}</dd></div>
          </dl>
        </section>
      )}
      <section className={c ? 'stg-sec' : ''}>
        <h2>الفاتورة</h2>
        <p>الأرقام من سجل الخادم، وقد تزيد قليلًا على فاتورة Anthropic لأن الاستدعاء المنقطع يُحسب بأسوأ تكلفته.</p>
      </section>
      <section className="stg-sec ags-guide"><h2>التوجيه والإرشاد</h2><GuidanceCap /></section>
    </>
  );
}

export default function SpendTab({ u, cap, reload }) {
  const [all, setAll] = useState(false);
  if (!u) return <Spinner />;
  if (!u.success) return <ReadError message={u.message} onRetry={reload} />;
  const c = spendChart(u.days, cap);
  const r = u.spent != null && cap != null ? ringLevel(u.spent, cap) : null;
  const days = [...u.days].reverse();
  return (
    <>
      <h2 className={`ags-lead${r && r.level !== 'green' ? ' is-late' : ''}`}>
        {u.spent == null ? 'إنفاق اليوم لم يصل' : `اليوم ${money(u.spent)}${cap == null ? ' دولار، والسقف لم يصل' : ` من ${money(cap)} دولار، ${r.word}`}`}
      </h2>
      {!c ? <p className="ags-nil">لم تصل أرقام الأيام الثلاثين.</p> : (
        <>
          <BigNums items={[
            r && { label: 'من سقف اليوم', value: Math.round(r.ratio * 100), unit: '%' },
            { label: 'دولار في 30 يومًا', value: money(c.total), note: missingDays(c) },
            c.peak && { label: 'دولار في أعلى يوم', value: money(c.peak.micros), note: dayOnly(c.peak.day) },
            u.eval_micros != null && { label: 'دولار للتقييم منها', value: money(u.eval_micros) },
          ].filter(Boolean)} />
          <section className="stg-sec">
            <div className="stg-h"><h2>القيم اليومية</h2><button type="button" className="stg-act" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'آخر أسبوع فقط' : 'كل الأيام الثلاثين'}</button></div>
            <TableWrap><table className="ags-tbl">
              <thead><tr><th scope="col">اليوم</th><th scope="col">الإنفاق</th><th scope="col">منه التقييم</th></tr></thead>
              <tbody>{(all ? days : days.slice(0, WEEK)).map((d) => <tr key={d.day}><th scope="row">{dayOnly(d.day)}</th><td>{d.micros == null ? 'لم يصل' : usd(d.micros)}</td><td>{d.micros == null ? '' : d.eval_micros ? usd(d.eval_micros) : 'لا شيء'}</td></tr>)}</tbody>
            </table></TableWrap>
          </section>
        </>
      )}
    </>
  );
}
