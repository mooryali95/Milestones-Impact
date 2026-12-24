// قطع صفحة المدفوعات المرسومة: خط الشهر المتراكم، وشريط ما وصل من المطلوب. الأرقام من payments-view.js وحده
import React, { useState } from 'react';
import { amountAr, amountOf, heldGap, monthAr } from './payments-view.js';

// خط بدرجات: كل يوم درجة بعرضه، من اليمين إلى اليسار. x وy نسبتان من الإطار (y=0 أعلاه)
function steps(line, days, top) {
  const y = (c) => (100 - (c / top) * 100).toFixed(2);
  const x = (d) => (100 - (d / days) * 100).toFixed(2);
  return line.reduce((s, c, i) => `${s}${i ? `V${y(c)}` : `M100 100V${y(c)}`}H${x(i + 1)}`, '');
}
/** الشهر الجاري خطًا ممتلئًا، والسابق متقطعًا للمقارنة. المرور عليه يقرأ اليوم */
export function MonthLine({ m }) {
  const [day, setDay] = useState(null);
  const top = Math.max(m.total, m.beforeTotal, 1) * 1.16;
  const at = (d) => `${(d / m.days) * 100}%`;
  const now = m.cur.length;
  const move = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    setDay(Math.min(m.days, Math.max(1, Math.ceil(((r.right - e.clientX) / r.width) * m.days))));
  };
  const cur = day != null && day <= now ? m.cur[day - 1] : null;
  const old = day != null ? m.before[Math.min(day, m.before.length) - 1] : null;
  const high = (c) => `${(c / top) * 100}%`;
  return (
    <figure className="pm" role="img" aria-label={`إيراد ${monthAr(m.key)} حتى اليوم ${amountAr(m.total)}، و${monthAr(m.prev)} كله ${amountAr(m.beforeTotal)}`}>
      <div className="pm-plot" onPointerMove={move} onPointerDown={move} onPointerLeave={() => setDay(null)}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <defs><linearGradient id="pm-f" x1="0" y1="0" x2="0" y2="1"><stop className="pm-f0" offset="0" /><stop className="pm-f1" offset="1" /></linearGradient></defs>
          {m.beforeTotal > 0 && <path className="pm-old" d={steps(m.before, m.days, top)} />}
          <path className="pm-fill" d={`${steps(m.cur, m.days, top)}V100Z`} />
          <path className="pm-now" d={steps(m.cur, m.days, top)} />
        </svg>
        {day == null && <span className="pm-tag is-now" style={{ ...(now > 4 ? { insetInlineEnd: at(m.days - now) } : { insetInlineStart: at(now) }), bottom: high(m.total) }}>اليوم</span>}
        {day == null && m.beforeTotal > 0 && now <= m.days - 6 && <span className="pm-tag is-old" style={{ bottom: high(m.beforeTotal) }}>{monthAr(m.prev)}</span>}
        {day != null && <i className="pm-x" style={{ insetInlineStart: at(day) }} />}
        {day != null && (
          <p className={`pm-tip${day > m.days / 2 ? ' is-end' : ''}`} style={day > m.days / 2 ? { insetInlineEnd: at(m.days - day) } : { insetInlineStart: at(day) }}>
            <small>حتى يوم {day}</small>
            {cur != null && <span><b>{amountOf(cur)}</b> {monthAr(m.key)}</span>}
            {m.beforeTotal > 0 && <span><b>{amountOf(old)}</b> {monthAr(m.prev)}</span>}
          </p>
        )}
      </div>
      <div className="pm-axis" aria-hidden="true">{[1, 10, 20, m.days].map((d) => <span key={d} style={{ insetInlineStart: at(d === 1 ? 0 : d) }}>{d}</span>)}</div>
    </figure>
  );
}

/** شريط الدفعة المعلّقة: ما وصل ممتلئ والناقص مخطط. وما لا يُقاس بالمطلوب (عملة أو منتج آخر) مخطط كله */
export function HeldBar({ p }) {
  const g = heldGap(p);
  return <div className="hb" aria-hidden="true"><i style={{ width: `${g ? g.pct : 0}%` }} /></div>;
}
