// معاينة الأداة كمشارك بأي مستوى: بلا محاولة ولا تصحيح. السقالة كما يراها المشارك بمستواه، واللوحة تُجرَّب محليًا
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { L } from '../leaders.js';
import { LoadError, Spinner, useBackClose } from '../ui.jsx';
import { Stage, StagePage } from '../Stage.jsx';
import { toolSub } from '../lab-view.js';
import LabBoard, { BOARD_LEVEL_AR, scaffoldText } from '../../../shared/lab/LabBoard.jsx';

const LEVELS = Object.entries({ beginner: BOARD_LEVEL_AR.beginner, intermediate: BOARD_LEVEL_AR.intermediate, advanced: BOARD_LEVEL_AR.advanced });

/** رأس صفحة أداة: يصل التمرير والتركيز إلى اسمها، والرجوع إلى زرها في القائمة (Lab.jsx)، وزر رجوع الهاتف يغلقها */
export function ToolStage({ item, lead, sub, act, act2, onClose }) {
  const head = useRef(null);
  useBackClose(onClose);
  useLayoutEffect(() => { window.scrollTo?.({ top: 0 }); head.current?.focus({ preventScroll: true }); }, []);
  return <Stage low className="lx" title="مختبر القائد" back={{ label: 'مختبر القائد', onClick: onClose }} headRef={head} say={<><span className="sr-only">{lead}: </span>{item.title_ar}</>} sub={sub} act={act} act2={act2} />;
}

function Steps({ steps, vals, setVals }) {
  if (!steps.length) return <p className="stg-m">لا خطوات في هذه الأداة</p>;
  return (
    <ol className="lx-steps">
      {steps.map((st, i) => (
        <li key={i} className={st.skip ? 'is-skip' : undefined}>
          <h2>{st.title_ar || st.prompt_ar}</h2>
          {st.skip && <p className="stg-m">لا تظهر لهذا المستوى</p>}
          {!st.skip && st.title_ar && st.prompt_ar && <p>{st.prompt_ar}</p>}
          {!st.skip && st.type === 'board' && (
            <>
              <p className="stg-m">السقالة: {scaffoldText(st.scaffold, true)}</p>
              <LabBoard step={st} value={vals[i]} onChange={(v) => setVals((x) => ({ ...x, [i]: v }))} />
            </>
          )}
        </li>
      ))}
    </ol>
  );
}

export default function LabPreview({ item, onClose, onOther }) {
  const [level, setLevel] = useState('beginner');
  const [d, setD] = useState(null);
  const [vals, setVals] = useState({});
  const [again, setAgain] = useState(0);
  const pick = useRef(null);
  useEffect(() => {
    let live = true;
    setD(null); setVals({});
    L('admin.lab-preview', { id: item.id, level }).then((r) => { if (live) setD(r); });
    return () => { live = false; };
  }, [item.id, level, again]);
  const keys = (e) => {
    const i = LEVELS.findIndex(([k]) => k === level), to = { ArrowLeft: i + 1, ArrowDown: i + 1, ArrowRight: i - 1, ArrowUp: i - 1 }[e.key];
    if (to == null) return;
    e.preventDefault();
    const n = (to + LEVELS.length) % LEVELS.length;
    setLevel(LEVELS[n][0]);
    pick.current.children[n].focus();
  };
  const steps = d?.spec?.steps;
  return (
    <section aria-label={`معاينة ${item.title_ar}`}>
      <ToolStage item={item} lead="معاينة كمشارك" sub={['كما يراها المشارك، بلا محاولة تُسجّل', toolSub(item)].filter(Boolean).join('. ')} onClose={onClose}
        act2={<button type="button" className="stg-go2" onClick={onOther}>حلّل البطاقات</button>} />
      <StagePage className="lx-pg lx-view">
        <div className="lx-lv"><span id="lx-lv-h">مستوى المشارك</span>
          <div role="radiogroup" aria-labelledby="lx-lv-h" ref={pick} onKeyDown={keys}>
            {LEVELS.map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={level === k} tabIndex={level === k ? 0 : -1} onClick={() => setLevel(k)}>{l}</button>)}
          </div>
        </div>
        {!d ? <Spinner /> : !d.success ? <LoadError message={d.message} onRetry={() => setAgain((n) => n + 1)} />
          : !Array.isArray(steps) ? <LoadError message="لم تصل خطوات الأداة" onRetry={() => setAgain((n) => n + 1)} /> : <Steps steps={steps} vals={vals} setVals={setVals} />}
      </StagePage>
    </section>
  );
}
