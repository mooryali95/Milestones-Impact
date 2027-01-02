// تحليل بطاقات لوحات الأداة: الأضعف أولًا، ومكانها، وأكثر مكان وُضعت فيه خطأً، ومتوسط درجة التلميح
import React, { useCallback, useEffect, useState } from 'react';
import { L } from '../leaders.js';
import { LoadError, Spinner } from '../ui.jsx';
import { StagePage } from '../Stage.jsx';
import { answersGenAr, byWeakest, cardsSay, cueSay, toolSub } from '../lab-view.js';
import { timesObjAr } from '../../../supabase/functions/leaders-api/labels.js';
import { ToolStage } from './LabPreview.jsx';

const SHOWN = 10;

function Card({ c, spot, attempts }) {
  const known = c.right_pct != null;
  return (
    <li>
      {known ? <p className="stg-v"><span className="sr-only">صوابها </span>{c.right_pct}<span className="lx-pc">٪</span></p> : <p className="stg-m lx-blank">لم تُوضع بعد</p>}
      <div>
        <p className="stg-n">{c.code && <><bdi dir="ltr">{c.code}</bdi> </>}{c.label}</p>
        <p className="stg-m">مكانها: {spot(c)}</p>
      </div>
      <div className="lx-hint">
        {known && <i aria-hidden="true" className={c.right_pct < 50 ? 'is-low' : undefined} style={{ '--v': `${c.right_pct}%` }} />}
        {(known || c.avg_hint > 0) && <p className="stg-m">{[known && c.n !== attempts && `من ${answersGenAr(c.n)}`, c.avg_hint > 0 ? `متوسط درجة التلميح ${c.avg_hint}` : c.avg_hint === 0 && 'بلا تلميح'].filter(Boolean).join('، ')}</p>}
      </div>
      <div>{c.top_wrong && <><p>{spot(c.top_wrong)}</p><p className="stg-m">أكثر خطأ، {timesObjAr(c.top_wrong.n)}</p></>}</div>
    </li>
  );
}

function Board({ b }) {
  const [all, setAll] = useState(false);
  const names = (list) => Object.fromEntries((list || []).map((x) => [x.id, x.label]));
  const row = names(b.rows), col = names(b.cols);
  const spot = (c) => [col[c.col], row[c.row]].filter(Boolean).join('، ');
  const cards = byWeakest(Array.isArray(b.cards) ? b.cards : []);
  const weakest = cards.filter((c) => c.right_pct != null).slice(0, SHOWN);
  const shown = all ? cards : weakest;
  return (
    <section className="lx-board" aria-label={b.title || undefined}>
      {!b.attempts ? <><h2>{b.title}</h2><p className="stg-m">لم يُجب أحد عن هذه اللوحة بعد.</p></> : (
        <>
          <div className="lx-lead"><h2>{cardsSay(cards)}</h2><p className="stg-m">{[b.title, `النسبة لمن أصاب، من ${answersGenAr(b.attempts)}`].filter(Boolean).join('. ')}</p></div>
          {shown.length > 0 && <ul className="stg-rows lx-cards">{shown.map((c) => <Card key={c.id} c={c} spot={spot} attempts={b.attempts} />)}</ul>}
          {cards.length > weakest.length && <button type="button" className="stg-act" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'الأضعف وحدها' : `كل البطاقات، وعددها ${cards.length}`}</button>}
        </>
      )}
    </section>
  );
}

export default function LabCards({ item, onClose, onOther }) {
  const [d, setD] = useState(null);
  const load = useCallback(() => { setD(null); L('admin.lab-cards', { id: item.id }).then(setD); }, [item.id]);
  useEffect(() => { load(); }, [load]);
  const cues = Array.isArray(item.length_cues) ? item.length_cues : [];
  const boards = d?.boards;
  return (
    <section aria-label={`تحليل بطاقات ${item.title_ar}`}>
      <ToolStage item={item} lead="تحليل البطاقات" sub={toolSub(item)} onClose={onClose} act={<button type="button" className="stg-go" onClick={onOther}>عاينها كمشارك</button>} />
      <StagePage className="lx-pg">
        {!d ? <Spinner /> : !d.success ? <LoadError message={d.message} onRetry={load} /> : !Array.isArray(boards) ? <LoadError message="لم يصل تحليل البطاقات" onRetry={load} />
          : !boards.length ? <p className="stg-m">لا لوحة في هذه الأداة، فلا بطاقات تُحلَّل.</p> : <>
            {boards.map((b) => <Board key={b.step} b={b} />)}
            <p className="stg-note">بلا الحساب التجريبي وحسابات الاختبار</p>
          </>}
        {cues.length > 0 && (
          <section className="stg-sec lx-cues" aria-labelledby="lx-cues-h">
            <h2 id="lx-cues-h">{cueSay(cues.length)}</h2>
            <p className="stg-m">الخيار الصحيح أطول بكثير من بقية الخيارات، فيُعرف قبل قراءته.</p>
            <ul className="stg-rows">{cues.map((c) => <li key={c.step}><p>الخطوة {c.step}</p><p className="stg-n">{c.prompt}</p></li>)}</ul>
          </section>
        )}
      </StagePage>
    </section>
  );
}
