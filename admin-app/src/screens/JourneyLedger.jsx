// سجل الرحلة في تبويب «الرحلة» (ملف الرحلة الموحد، المرحلة 3): خط زمني واحد، الأحدث أولًا، لأحداث البطاقة والوثيقة وكتاب القائد
// والمراحل، بفاعل كل حدث وصفته ولحظته بتوقيت المشاهد (وتلميح بتوقيت الرياض). عرض لما يرسله admin.participant في journey_ledger (journey-ledger.js)؛
// لا يقرأ شيئًا ولا يكتب. «فتح» ينقل إلى صفحة المبادرة نفسها في «المبادرات»، أو إلى تبويب «التعلم» لنماذج كتاب القائد. مسيرة الوثيقة في «المبادرات» باقية كما هي.
import React, { useState } from 'react';
import Moment from '../Moment.jsx';
import { navigate } from '../route.js';
import { JOURNEY_LEDGER_AR as T } from '../../../supabase/functions/leaders-api/labels.js';
import { filterLedger, LEDGER_DOMAINS, ledgerWho } from '../../../supabase/functions/leaders-api/journey-ledger.js';

export const LEDGER_ICON = { card: '◆', doc: '▤', book: '❏', stage: '▸', milestone: '★' };

export default function JourneyLedger({ list, participantId, onTab }) {
  const [domain, setDomain] = useState('all');
  if (!Array.isArray(list)) return null;
  const shown = filterLedger(list, domain);
  return (
    <section className="la-card jl" aria-labelledby="jl-h" data-testid="journey-ledger">
      <h3 id="jl-h">{T.title}</h3>
      <div className="jl-chips" role="group" aria-label={T.title}>
        {LEDGER_DOMAINS.map((d) => (
          <button key={d} type="button" className={`btn-sm${domain === d ? ' primary' : ' ghost'}`} aria-pressed={domain === d} data-domain={d} onClick={() => setDomain(d)}>{T.domain[d]}</button>
        ))}
      </div>
      {!shown.length ? <p className="la-muted small">{T.empty}</p> : (
        <ol className="jl-list">
          {shown.map((e, i) => (
            <li key={`${e.at}-${e.kind}-${i}`} className="jl-row" data-domain={e.domain} data-kind={e.kind}>
              <span className="jl-ic" aria-hidden="true">{LEDGER_ICON[e.domain] || '•'}</span>
              <span className="jl-t">
                <span>{e.text}{e.tags?.map((t) => <small key={t} className="la-chip">{t}</small>)}</span>
                <small className="la-muted">{ledgerWho(e.who)}{ledgerWho(e.who) && e.at ? ' · ' : ''}<Moment at={e.at} /></small>
                {e.note && <small className="la-muted jl-note">{e.note}</small>}
              </span>
              {e.link === 'capstone' && participantId && (
                <button type="button" className="btn-sm ghost" onClick={() => { navigate({ ctx: 'leaders', tab: 'capstones', id: participantId }); window.scrollTo({ top: 0 }); }}>{T.open}</button>
              )}
              {e.link === 'learning' && onTab && (
                <button type="button" className="btn-sm ghost" onClick={() => onTab('learning')}>{T.open}</button>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
