// ════════════════════════════════════════════════════════════════
// المجرى في رأس «مواضع التعثر»: من في القائمة يتفرعون عند كل محطة بعدد من توقف فيها
// ════════════════════════════════════════════════════════════════
// الرسم زينة للعين (aria-hidden)، والأعداد بأسمائها قائمة روابط تحته يقرؤها الجميع. على الهاتف ينزل المجرى وتصير القائمة أسطرًا.
// أصله مجموع محطاته، فإن زاد على المسجلين بحسابات الاختبار كُتب «في القائمة» وتحته كم منهم مسجل (flowCheck وflowGap).
import React from 'react';
import { PIPELINE, PIPELINE_AR } from '../../../supabase/functions/leaders-api/insight.js';
import { flowCheck, flowGap, registeredAr, STOP_AR, tallFlow, TALL, toneOf, WIDE, wideFlow } from '../insight-view.js';

const Paths = ({ paths }) => paths.map((p) => <path key={p.key} data-t={toneOf(p.key)} d={p.d} />);

/** stageHref: رابط أصحاب المحطة، وallHref: رابط الجميع، وonAll: ما يسبق فتحه */
export default function InsightFlow({ total, registered, stageHref, allHref, onAll }) {
  const { ok, sum } = flowCheck(total.stages, registered);
  const wide = ok ? wideFlow(total.stages) : null, tall = ok ? tallFlow(total.stages) : null;
  const gap = flowGap(sum, registered);
  // أربع خانات بجوار أربع تتلاصق بالمقاس المعتاد
  const big = PIPELINE.some((k) => total.stages[k] > 999);
  const same = !ok || sum === registered, count = same ? registered : sum;
  const people = count == null ? null : <><b>{count}</b> {same ? registeredAr(count) : 'في القائمة'}</>;
  return (
    <div className={`ins-flow${ok ? '' : ' is-bare'}${big ? ' is-big' : ''}`} data-testid="insight-flow">
      {ok && <div className={`ins-wide${wide.label.inside ? '' : ' is-beside'}`} style={{ '--n': String(count).length + (same ? 0 : 3) }} aria-hidden="true"><svg viewBox={`0 0 ${WIDE.w} ${WIDE.h}`} preserveAspectRatio="none"><Paths paths={wide.paths} /></svg></div>}
      {people && <p className="ins-src" data-metric={same ? 'registered' : undefined} style={wide ? { '--y': `${wide.label.y}px` } : undefined}>{count > 0 ? <a href={allHref} onClick={onAll}>{people}</a> : <span>{people}</span>}</p>}
      <div className="ins-stops">
        {ok && <svg className="ins-tall" viewBox={`0 0 ${TALL.w} ${tall.h}`} width={TALL.w} height={tall.h} aria-hidden="true"><Paths paths={tall.paths} /></svg>}
        <ol className="ins-outs" aria-label="كل محطة وعدد من فيها">
          {PIPELINE.map((k) => {
            const n = total.stages[k];
            const body = <><b>{n}</b> <span>{STOP_AR[k]}</span></>;
            return <li key={k} data-t={toneOf(k)} data-k={k} className={n ? undefined : 'is-zero'}>{n ? <a href={stageHref(k)} title={PIPELINE_AR[k]}>{body}</a> : <p>{body}</p>}</li>;
          })}
          <li className="ins-pct"><p><b>{total.approved_pct}٪</b> <span>اعتُمد مسارهم</span></p></li>
          <li className="ins-pct"><p><b>{total.active_pct}٪</b> <span>نشطون هذا الأسبوع</span></p></li>
        </ol>
      </div>
      {gap && <p className="ins-gap" role="note">{gap}</p>}
    </div>
  );
}
