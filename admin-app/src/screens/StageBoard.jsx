// ════════════════════════════════════════════════════════════════
// «مراحل المبادرات» (تصور صفحة المبادرات، المرحلة 4): عدّ كل مرحلة من الخادم (counts.stages) بترتيب الرحلة،
// والنقر يضع المرحلة في الرابط (view) فتُصفّى القائمة بها. المصدر الواحد للمراحل وأسمائها capstone-stage.js
// ════════════════════════════════════════════════════════════════
import React from 'react';
import { INITIATIVE_STAGE_KEYS, INITIATIVE_STAGE_LABEL, stageCountRows } from '../../../supabase/functions/leaders-api/capstone-stage.js';

// cards: تفصيل «البطاقة» بحالة البطاقة من الخادم (counts.cards، قرار المالك 2026-12-09)، تحت عددها الكلي الذي لا يتغير
export const cardBreakdownAr = (cards) => (cards ? stageCountRows({}, cards).find((r) => r.key === 'card').sub : '');
export default function StageBoard({ stages, cards = null, current, onPick }) {
  if (!stages) return null;
  return (
    <nav className="cps-board" aria-label="مراحل المبادرات" data-testid="stage-board">
      <h4>مراحل المبادرات</h4>
      <ol>
        {INITIATIVE_STAGE_KEYS.map((k) => {
          const on = current === k;
          return (
            <li key={k}>
              <button type="button" className={`cps-board-step${on ? ' on' : ''}`} aria-pressed={on} data-stage={k} onClick={() => onPick(on ? 'all' : k)}>
                <b>{Number(stages[k]) || 0}</b> <span>{INITIATIVE_STAGE_LABEL[k]}</span>
                {k === 'card' && cardBreakdownAr(cards) && <small className="la-muted" data-testid="stage-card-states">({cardBreakdownAr(cards)})</small>}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
