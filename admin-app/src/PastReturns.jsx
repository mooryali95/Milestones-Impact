// «لماذا أُعيد من قبل»: سبب الإعادة بنصه واسم من أعاد ووقته، قبل أن يُقرَّر في النسخة الجديدة. المصدر past-returns.ts
import React from 'react';
import './past-returns.css';
import { date } from './leaders.js';

const Row = ({ x }) => <><p className="pr-why">{x.reason || 'أُعيد بلا سبب مكتوب'}</p><p className="pr-by">{x.by}{x.at && `، ${date(x.at)}`}{x.version != null && `، النسخة ${x.version}`}</p></>;

/** @param {{ list?: any[] | null }} p الأحدث أولًا. null: تعذّرت القراءة، فلا يُقال «لم يُعد» */
export default function PastReturns({ list }) {
  if (list === undefined || list?.length === 0) return null;
  if (!list) return <p className="pr pr-by" role="note" data-testid="past-returns">تعذّرت قراءة أسباب الإعادة السابقة.</p>;
  const [last, ...older] = list;
  return (
    <section className="pr" aria-label="أُعيد من قبل" data-testid="past-returns">
      <h3>أُعيد من قبل</h3>
      <Row x={last} />
      {older.length > 0 && <details><summary>وقبلها {older.length}</summary>{older.map((x, i) => <Row key={`${x.at}${i}`} x={x} />)}</details>}
    </section>
  );
}
