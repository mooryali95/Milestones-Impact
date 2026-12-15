// سجل الرحلة المشترك (ملف الرحلة الموحد، المرحلة 5): خط زمني واحد، الأحدث أولًا، بأبواب يحددها الخادم لكل جمهور (journey-scope.js).
// عرض لما يصل في journey_ledger أو ledger، لا يقرأ ولا يكتب. renderAction اختياري لزر «فتح» (الإدارة: صفحة المبادرة،
// والخبير: تبديل التبويب)؛ صفحة الجهة بلا روابط. اللحظة بتوقيت المشاهد وتلميح بتوقيت الرياض (local-moment.js)
import React, { useState } from 'react';
import { JOURNEY_LEDGER_AR as T } from '../../supabase/functions/leaders-api/labels.js';
import { filterLedger, LEDGER_DOMAINS, ledgerWho } from '../../supabase/functions/leaders-api/journey-ledger.js';
import { localMoment } from './local-moment.js';

export const LEDGER_ICON = { card: '◆', doc: '▤', book: '❏', stage: '▸', milestone: '★' };

export function LedgerMoment({ at }) {
  const m = localMoment(at);
  if (!m) return null;
  return <time dateTime={m.iso} title={m.riyadh || undefined} aria-label={m.riyadh ? `${m.text} (${m.riyadh})` : undefined}>{m.text}</time>;
}

/** الأبواب الظاهرة: «الكل» ثم ما في السجل فعلًا (المعالم تحت «المراحل») */
export const ledgerDomains = (list) => LEDGER_DOMAINS.filter((d) => d === 'all' || (list || []).some((e) => e.domain === d || (d === 'stage' && e.domain === 'milestone')));

export default function JourneyLedgerList({ list, domains: fixed = null, title = T.title, renderAction, chips = true, className = '', testId = 'journey-ledger', headingId, btn = { on: 'btn-sm primary', off: 'btn-sm ghost' }, muted = 'la-muted', chip = 'la-chip', Moment = LedgerMoment }) {
  const [domain, setDomain] = useState('all');
  if (!Array.isArray(list)) return null;
  const domains = fixed || ledgerDomains(list);
  const shown = filterLedger(list, domains.includes(domain) ? domain : 'all');
  const hid = headingId || `${testId}-h`;
  return (
    <section className={`jl ${className}`.trim()} aria-labelledby={hid} data-testid={testId}>
      <h3 id={hid}>{title}</h3>
      {chips && (fixed || domains.length > 2) && (
        <div className="jl-chips" role="group" aria-label={title}>
          {domains.map((d) => (
            <button key={d} type="button" className={domain === d ? btn.on : btn.off} aria-pressed={domain === d} data-domain={d} onClick={() => setDomain(d)}>{T.domain[d]}</button>
          ))}
        </div>
      )}
      {!shown.length ? <p className={`${muted} small`}>{T.empty}</p> : (
        <ol className="jl-list">
          {shown.map((e, i) => (
            <li key={`${e.at}-${e.kind}-${i}`} className="jl-row" data-domain={e.domain} data-kind={e.kind}>
              <span className="jl-ic" aria-hidden="true">{LEDGER_ICON[e.domain] || '•'}</span>
              <span className="jl-t">
                <span>{e.text}{e.tags?.map((t) => <small key={t} className={chip}>{t}</small>)}</span>
                <small className={muted}>{ledgerWho(e.who)}{ledgerWho(e.who) && e.at ? ' · ' : ''}<Moment at={e.at} /></small>
                {e.note && <small className={`${muted} jl-note`}>{e.note}</small>}
              </span>
              {renderAction ? renderAction(e) : null}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
