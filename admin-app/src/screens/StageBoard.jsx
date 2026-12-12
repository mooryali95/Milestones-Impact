// ════════════════════════════════════════════════════════════════
// «مراحل المبادرات» (تصور صفحة المبادرات، المرحلة 4): عدّ كل مرحلة من الخادم (counts.stages) بترتيب الرحلة،
// والنقر يضع المرحلة في الرابط (view) فتُصفّى القائمة بها. المصدر الواحد للمراحل وأسمائها capstone-stage.js
// ════════════════════════════════════════════════════════════════
import React from 'react';
import { CARD_STATE_KEYS, INITIATIVE_STAGE_KEYS, INITIATIVE_STAGE_LABEL, stageCountRows } from '../../../supabase/functions/leaders-api/capstone-stage.js';
import { CARD_FILTER_AR, CARD_STATE_AR, TERMS } from '../../../supabase/functions/leaders-api/labels.js';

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
      <h4>مراحل المبادرات</h4>
      <ol>
        {INITIATIVE_STAGE_KEYS.map((k) => {
          const on = current === k && !(k === 'card' && card);
          return (
            <li key={k}>
              <button type="button" className={`cps-board-step${on ? ' on' : ''}`} aria-pressed={on} data-stage={k} onClick={() => onPick(on ? 'all' : k)}>
                <b>{Number(stages[k]) || 0}</b> <span>{INITIATIVE_STAGE_LABEL[k]}</span>
                {k === 'card' && sub && !onPickCard && <small className="la-muted" data-testid="stage-card-states">({sub})</small>}
              </button>
              {k === 'card' && sub && onPickCard && (
                <span className="cps-board-cards" role="group" aria-label={`${CARD_FILTER_AR.aria}: ${TERMS.card}`} data-testid="stage-card-states">
                  {picks.map((c) => {
                    const sel = current === 'card' && card === c;
                    return (
                      <button key={c} type="button" className={`cps-board-card${sel ? ' on' : ''}`} aria-pressed={sel} data-card={c} onClick={() => onPickCard(sel ? '' : c)}>
                        {CARD_STATE_AR[c]} <b>{Number(cards[c])}</b>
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
