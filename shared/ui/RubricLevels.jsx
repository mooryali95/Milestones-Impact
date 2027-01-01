// مستويات بُعد واحد بوصفها ظاهرًا، ومجموعة الاختيار بالأسهم: مكوّن واحد لنموذج القرار (المستشار والإدارة) والرأي الثاني وتقييم خط الأساس
// والتقييم الذاتي للمشارك (تقرير خبراء الوثيقة، المرحلة 5). خارج DecisionForm.jsx فلا تحمل صفحة المشارك نموذج القرار كله
import React from 'react';
import { RUBRIC_LEVEL_AR } from '../../supabase/functions/leaders-api/labels.js';
import { arrowStep } from '../../supabase/functions/leaders-api/decision-form.js';

const rtlOf = (el) => { try { return getComputedStyle(el).direction !== 'ltr'; } catch { return true; } };

// مجموعة اختيار بالأسهم (roving tabindex): محطة تبويب واحدة، والأسهم باتجاه الصفحة تنقل وتختار كما في أزرار الراديو الأصلية
export function useRadioKeys(count, index, choose) {
  return (e) => {
    const step = arrowStep(e.key, rtlOf(e.currentTarget));
    if (!step) return;
    e.preventDefault();
    const at = index < 0 ? 0 : index;
    const to = step === 'first' ? 0 : step === 'last' ? count - 1 : (at + step + count) % count;
    choose(to);
    const btn = e.currentTarget.querySelectorAll('[role="radio"]')[to];
    btn?.focus();
  };
}

// مستويات بُعد واحد بوصفها ظاهرًا: بطاقة لكل مستوى، والمختار مميز، والأسهم تنقل بينها (onPick(المستوى، 'keys')). يُصدَّر للرأي الثاني وتقييم خط الأساس
export function RubricLevels({ r, value, onPick, disabled }) {
  const anchors = r.anchors || [];
  const keys = useRadioKeys(anchors.length, value ? value - 1 : -1, (i) => onPick(i + 1, 'keys'));
  return (
    <div className="dz-levels" role="radiogroup" aria-label={r.title} onKeyDown={keys} data-testid="rubric-levels">
      {anchors.map((a, i) => {
        const on = value === i + 1;
        return (
          <button key={i} type="button" role="radio" aria-checked={on} disabled={disabled} tabIndex={on || (!value && i === 0) ? 0 : -1} className={on ? 'on' : ''} onClick={() => onPick(i + 1)}>
            <b>{i + 1}. {RUBRIC_LEVEL_AR[i + 1] || ''}</b><span>{a}</span>
          </button>
        );
      })}
    </div>
  );
}

