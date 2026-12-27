// ════════════════════════════════════════════════════════════════
// أجزاء شاشة الحكم المشتركة: القياس والمقيّم وتقييم 360 والقاعة وكاتون (تصور «شكل يناسب كل صفحة»، المرحلة 4ج)
// ════════════════════════════════════════════════════════════════
// عرض وتنقل تركيز وحدهما: لا حفظ ولا مؤقت هنا. الأنماط في entry.css (.quiz)، والخيار سطر أمامه معيّن يمتلئ.
import React from 'react';
import { Row, RowLink } from './step.jsx';

/** مهلة الانتقال بعد الاختيار: يرى ما اختاره قبل أن تتبدل الشاشة */
export const ADVANCE_MS = 280;

/** الأسهم داخل مجموعة الاختيار: أسفل ويسار (التالي في الاتجاه من اليمين) تتقدم، وأعلى ويمين ترجع، وHome وEnd للطرفين */
export function radioKeys(e) {
  const step = { ArrowDown: 1, ArrowLeft: 1, ArrowUp: -1, ArrowRight: -1 }[e.key];
  const btns = [...e.currentTarget.querySelectorAll('[role="radio"]')];
  const at = btns.indexOf(document.activeElement);
  if (at < 0 || !btns.length) return;
  const to = e.key === 'Home' ? 0 : e.key === 'End' ? btns.length - 1 : step ? (at + step + btns.length) % btns.length : -1;
  if (to < 0) return;
  e.preventDefault();
  btns[to].focus();
}

/** نمط مجموعة الاختيار (WCAG 4.1.2، تقييم سفراء H6): الأسهم تنقل التركيز بين الخيارات وTab يدخل المجموعة مرة،
 *  والاختيار بالمسافة أو Enter لأن الاختيار يحفظ أو ينقل فلا يُختار بمجرد المرور.
 *  options: [{ k, label, sub }]. label أو labelledby: اسم المجموعة. keys: رقم لوحة المفاتيح في آخر السطر.
 *  busy: طلب جارٍ، فلا اختيار ويبقى التركيز على الخيار */
export function Choices({ options, value = null, onPick, label, labelledby, keys = false, disabled = false, busy = false, className = '' }) {
  const none = !options.some((o) => o.k === value);
  return (
    <div className={`options${className ? ` ${className}` : ''}`} role="radiogroup" aria-label={label} aria-labelledby={labelledby} onKeyDown={radioKeys}>
      {options.map((o, i) => (
        <button key={o.k} type="button" className={`opt${value === o.k ? ' on' : ''}`} role="radio" aria-checked={value === o.k}
          tabIndex={(none ? i === 0 : value === o.k) ? 0 : -1} disabled={disabled} aria-disabled={busy || undefined} onClick={() => { if (!busy) onPick(o.k); }}>
          {keys && <span className="key">{i + 1}</span>}
          <span>{o.label}{o.sub ? <small>{o.sub}</small> : null}</span>
        </button>
      ))}
    </div>
  );
}

/** رأس السؤال: موضعه، وما في الطرف الآخر (الخروج أو اسم من يُقدَّر)، وخط التقدم */
export function QuizHead({ pos, note = null, end = null, frac = null, children = null, ...rest }) {
  return (
    <>
      <div className="quiz-head small" {...rest}>
        <span className="quiz-pos" data-testid="quiz-pos"><b>{pos}</b>{note ? ` · ${note}` : ''}</span>
        {children}
        {end}
      </div>
      {frac != null && <div className="onb-bar" aria-hidden="true"><i style={{ width: `${Math.round(frac * 100)}%` }} /></div>}
    </>
  );
}

/** إجاباته في المراجعة: سطر لكل عبارة بقيمتها، يفتحها للتعديل ثم يعود. rows: [{ id, text, value }] */
export function AnswerRows({ rows, onOpen, open }) {
  return (
    <Row id="answers" title="إجاباتك" value="راجعها أو عدّلها" open={open}>
      <div>{rows.map((r) => <RowLink key={r.id} title={r.text} value={r.value} onClick={() => onOpen(r.id)} />)}</div>
    </Row>
  );
}
