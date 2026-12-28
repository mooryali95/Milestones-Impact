// قطع مشتركة بين ألسنة مساعد الموقع: قناة القراءة الواحدة، ووقت الحدث، ورسم الإنفاق، وخطأ القراءة بفعله
import React from 'react';
import { L } from '../leaders.js';
import { dateTime } from '../dates.js';
import { agoAr } from '../../../supabase/functions/leaders-api/ops-health.js';
import { normAction } from '../agent-data.js';
import { chartSay, missingDays, money, spendChart } from '../agent-view.js';
import { Stage, StagePage } from '../Stage.jsx';

// كل رد يمر بموحّده (agent-data.js) قبل أن يُرسم: شكل واحد مضمون، فلا يكسر الشاشة صف ناقص أو قديم من الإنتاج
export const A = (action, body, norm = normAction) => L(action, body).then(norm, () => norm(null));
export const when = (iso) => (iso ? agoAr(iso) || dateTime(iso) : null);

export function ReadError({ message, onRetry }) {
  return <p className="ags-err" role="alert">{message || 'تعذّرت القراءة'} <button type="button" className="stg-act" onClick={onRetry}>أعد المحاولة</button></p>;
}

/** إنفاق 30 يومًا أعمدة تحت خط السقف. split: يفصل جزء التقييم من كل عمود بمفتاحه */
export function SpendBars({ u, cap, split = false }) {
  const c = spendChart(u.days, cap);
  if (!c) return null;
  const eva = split && c.hasEval;
  return (
    <div className="ags-bars" role="img" aria-label={chartSay(c, u.spent, cap)}>
      <div className="ags-plot">
        {c.capAt != null && <span className="ags-cap" style={{ '--at': `${c.capAt}%` }}><b>السقف اليومي {money(cap)} دولار</b></span>}
        <ol>{c.bars.map((b, i) => <li key={b.day} title={b.title} className={`${i === c.bars.length - 1 ? 'is-now' : ''}${b.h == null ? ' is-lost' : ''}`} style={{ '--v': `${b.h ?? 0}%` }}>{eva && b.eval > 0 && <i style={{ '--e': `${b.h ? (b.eval / b.h) * 100 : 0}%` }} />}</li>)}</ol>
      </div>
      <p className="ags-ends"><span>قبل 30 يومًا</span>{eva && <span className="ags-key">منه التقييم</span>}{c.missing > 0 && <span>{missingDays(c)}</span>}<b>{u.spent == null ? 'اليوم لم يصل' : `اليوم ${money(u.spent)}`}</b></p>
    </div>
  );
}

// بريد طويل يُكسر قبل @ لا وسط الكلمة
export function Mail({ children, className }) {
  const [name, ...host] = String(children || '').split('@');
  return <bdi className={className}>{name}{host.length > 0 && <><wbr />@{host.join('@')}</>}</bdi>;
}

/** أرقام كبيرة وأسماؤها تحتها */
export function BigNums({ items }) {
  return <dl className="ags-nums">{items.map((x) => <div key={x.label}><dt>{x.label}{x.note && <small>{x.note}</small>}</dt><dd>{x.value}{x.unit && <span>{x.unit}</span>}</dd></div>)}</dl>;
}

// المشهد بتنقله من أول رسم، والأسطر هيكل حتى يصل الرد
export function StageLoading({ nav, title, say }) {
  return (
    <>
      <Stage title={title} nav={nav} busy className="ags" say={say} />
      <StagePage className="ags-pg"><ul className="stg-rows" aria-hidden="true">{[0, 1, 2, 3].map((i) => <li key={i}><span className="sk" /></li>)}</ul></StagePage>
    </>
  );
}
