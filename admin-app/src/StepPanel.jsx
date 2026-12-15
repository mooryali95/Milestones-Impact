// لوح خطوة «مسار المبادرة» (المرحلة 6): التفاصيل من stepDetails، والإجراء نقلُ تركيز إلى الموضع القائم في الصفحة، لا نسخة منه
import React from 'react';
import Moment from './Moment.jsx';
import { STEP_PANEL_AR } from '../../supabase/functions/leaders-api/labels.js';
import { stepDetails } from './initiative-step.js';

export default function StepPanel({ step, d, canWrite, sponsorMounted = false, onAct, onClose }) {
  const x = stepDetails(step, d, { canWrite, sponsorMounted });
  const empty = !x.who && !x.at && !x.method && !x.note && !x.facts.length && !x.waiting && !x.message;
  return (
    <div className="ist-pane">
      <div className="la-row ist-pane-head">
        <b>{step.label}</b>
        <button type="button" className="btn-sm ghost" data-testid="ist-close" onClick={onClose}>{STEP_PANEL_AR.close}</button>
      </div>
      <dl className="ist-facts">
        {x.who && <><dt>{STEP_PANEL_AR.who}</dt><dd><bdi>{x.who}</bdi></dd></>}
        {x.at && <><dt>{STEP_PANEL_AR.when}</dt><dd><Moment at={x.at} /></dd></>}
        {x.method && <><dt>{STEP_PANEL_AR.method}</dt><dd>{x.method}</dd></>}
        {x.note && <><dt>{STEP_PANEL_AR.note}</dt><dd>{x.note}</dd></>}
        {x.facts.filter((f) => f.at || f.v).map((f) => <React.Fragment key={f.k}><dt>{f.k}</dt><dd>{f.at ? <Moment at={f.at} /> : f.v}</dd></React.Fragment>)}
        {x.waiting && <><dt>{STEP_PANEL_AR.waiting}</dt><dd data-testid="ist-waiting">{x.waiting.party}{x.waiting.days != null ? ` · ${STEP_PANEL_AR.waitingDays(x.waiting.days)}` : ''}{x.waiting.sla ? ` · ${STEP_PANEL_AR.sla(x.waiting.sla)}` : ''}{x.waiting.over ? <> · <b className="la-warn" data-testid="ist-over">{STEP_PANEL_AR.over}</b></> : null}</dd></>}
      </dl>
      {x.message && <p className="small" data-testid="ist-message">{x.message}</p>}
      {empty && <p className="la-muted small">{STEP_PANEL_AR.noDetail}</p>}
      {x.actions.length > 0 && (
        <div className="la-row ist-acts">
          {x.actions.map((a) => <button key={a.kind} type="button" className="btn-sm" data-testid={`ist-act-${a.kind}`} onClick={() => onAct(a)}>{a.label}</button>)}
        </div>
      )}
      {!canWrite && <p className="la-muted small" data-testid="ist-viewonly">{STEP_PANEL_AR.viewOnly}</p>}
    </div>
  );
}
