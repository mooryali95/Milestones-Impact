// ════════════════════════════════════════════════════════════════
// «مراحل المبادرات» (تصور صفحة المبادرات، المرحلة 4): عدّ كل مرحلة من الخادم (counts.stages) بترتيب الرحلة،
// والنقر يضع المرحلة في الرابط (view) فتُصفّى القائمة بها. المصدر الواحد للمراحل وأسمائها capstone-stage.js
// ════════════════════════════════════════════════════════════════
import React from 'react';
import { CARD_STATE_KEYS, INITIATIVE_STAGE_KEYS, INITIATIVE_STAGE_LABEL, stageCountRows } from '../../../supabase/functions/leaders-api/capstone-stage.js';
import { CAP_FILTERS_AR, CARD_FILTER_AR, cardFilterAr, stageFilterAr, TERMS } from '../../../supabase/functions/leaders-api/labels.js';

// cards: تفصيل «البطاقة» بحالة البطاقة من الخادم (counts.cards، قرار المالك 2026-12-09)، تحت عددها الكلي الذي لا يتغير
export const cardBreakdownAr = (cards) => (cards ? stageCountRows({}, cards).find((r) => r.key === 'card').sub : '');
// تفصيل البطاقة قابل للنقر (تصور البطاقة والوثيقة، المرحلة 3): كل حالة زر يصفّي القائمة بمرحلة «البطاقة» وحالتها (card)،
// والنقر على المختارة يرفع الفلتر. card: حالة البطاقة المختارة في الرابط، وonPickCard(k) يضعها ('' يرفعها)
export default function StageBoard({ stages, cards = null, current, card = '', onPick, onPickCard = null }) {
  if (!stages) return null;
  const sub = cardBreakdownAr(cards);
  const picks = cards ? CARD_STATE_KEYS.filter((c) => Number(cards[c]) > 0) : [];
  return (
    <nav className="cps-board" aria-label="مراحل المبادرات" data-testid="stage-board">
      <h4>مراحل المبادرات <small className="la-muted" data-testid="stage-board-scope">({CAP_FILTERS_AR.scope})</small></h4>
      <ol>
        {INITIATIVE_STAGE_KEYS.map((k) => {
          const on = current === k && !(k === 'card' && card);
          return (
            <li key={k}>
              <button type="button" className={`cps-board-step${on ? ' on' : ''}`} aria-pressed={on} data-stage={k} onClick={() => onPick(on ? 'all' : k)}>
                <b>{Number(stages[k]) || 0}</b> <span>{stageFilterAr(k, INITIATIVE_STAGE_LABEL[k])}</span>
                {k === 'card' && sub && !onPickCard && <small className="la-muted" data-testid="stage-card-states">({sub})</small>}
              </button>
              {k === 'card' && sub && onPickCard && (
                <span className="cps-board-cards" role="group" aria-label={`${CARD_FILTER_AR.aria}: ${TERMS.card}`} data-testid="stage-card-states">
                  {picks.map((c) => {
                    const sel = current === 'card' && card === c;
                    return (
                      <button key={c} type="button" className={`cps-board-card${sel ? ' on' : ''}`} aria-pressed={sel} data-card={c} onClick={() => onPickCard(sel ? '' : c)}>
                        {cardFilterAr(c)} <b>{Number(cards[c])}</b>
                      </button>
                    );
                  })}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

// صف التنبيهات (توحيد الفلاتر، الخطوة 1): الأعلام ليست مراحل، فلها صفها المنفصل تحت «مراحل المبادرات».
// عدّ كل علم على الصفحة كلها ضمن الفلاتر الأخرى (لا بالمرحلة المختارة، facetCounts)، ولا يُطوى العلم الصفري.
// flags: [{ key, label }]، counts: counts.flags من الخادم، current: العلم المختار، onPick(k) ('' يرفعه)
export function CapFlags({ flags, counts, current = '', onPick }) {
  if (!counts) return null;
  return (
    <div className="flt-row cps-flags" role="group" aria-label={CAP_FILTERS_AR.warningsAria} data-testid="cap-flags">
      <span className="cps-flags-title">{CAP_FILTERS_AR.warnings} <small className="la-muted">({CAP_FILTERS_AR.scope})</small></span>
      {flags.map((f) => {
        const on = current === f.key;
        const n = Number(counts[f.key]) || 0;
        return (
          <button key={f.key} type="button" className={`flt-preset cps-flag${on ? ' on' : ''}${n === 0 ? ' zero' : ''}`} aria-pressed={on} data-flag={f.key} onClick={() => onPick(on ? '' : f.key)}>
            {f.label}<b>{n}</b>
          </button>
        );
      })}
    </div>
  );
}
