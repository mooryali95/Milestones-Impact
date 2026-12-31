// ════════════════════════════════════════════════════════════════
// «خطوة واحدة»: شكل الصفحات التي يدخلها المستخدم ليعرف ما عليه (تصور «شكل يناسب كل صفحة»، المرحلة 2)
// ════════════════════════════════════════════════════════════════
// جملة تقول الحال، وخطوة، وزر واحد، وما سواها أسطر تُفتح. لا يُحذف شيء: ما كان بطاقة صار سطرًا يفتح البطاقة نفسها.
// الأنماط في calm.css (.stp)، وصورة النوافذ من calm.jsx.
import React from 'react';
import './calm.css';

/** رأس الصفحة. name: اسم ما في الصفحة (h1)، وnote: حاله بجانبه. title: الخطوة أو الحال بخط كبير.
 *  main: العنوان الكبير هو عنوان الصفحة (h1)، حين لا اسم فوقه.
 *  titleRef: لمن ينقل التركيز إلى العنوان بعد تبدل الشاشة */
export function StepHead({ picture, name, note, title, titleId, titleRef, main = false, children, ...rest }) {
  const Title = main ? 'h1' : 'h2';
  return (
    <header className="stp-head" {...rest}>
      {picture && <div className="stp-pic">{picture}</div>}
      {(name || note) && <div className="stp-name">{name}{note}</div>}
      <Title id={titleId} ref={titleRef} tabIndex={titleRef ? -1 : undefined} className="stp-title">{title}</Title>
      {children}
    </header>
  );
}

/** سطر يُفتح في مكانه. value: قيمته ظاهرة وهو مطوي. open: يفتحه ابتداءً (خطأ أو نقص يلزم).
 *  اسم السطر عنوان لقارئ الشاشة (h2)، وما في داخل سطر آخر h={3} */
export function Row({ id, title, value = null, open, h = 2, children, ...rest }) {
  const H = `h${h}`;
  return (
    <details className="stp-row" data-row={id} open={open || undefined} {...rest}>
      <summary><H className="stp-rt">{title}</H>{value ? <small>{value}</small> : null}</summary>
      <div className="stp-body">{children}</div>
    </details>
  );
}

/** سطر ينقل إلى مكان آخر أو يفعل فعلًا واحدًا */
export function RowLink({ title, value = null, ...rest }) {
  return <button type="button" className="stp-row stp-go" {...rest}><span>{title}</span>{value ? <small>{value}</small> : null}</button>;
}

/** يفتح السطر الذي فيه العنصر ومن فوقه من الأسطر */
export function openFolds(el) {
  for (let d = el?.closest('details:not([open])'); d; d = d.parentElement?.closest('details:not([open])')) d.open = true;
}

/** يفتح السطر ومن فوقه من الأسطر ثم يصل إلى العنصر، فلا يُمرَّر إلى ما هو مطوي */
export function revealIn(target, { focus = null, block = 'start' } = {}) {
  const el = typeof target === 'string' ? document.querySelector(target) : target;
  if (!el) return null;
  openFolds(el);
  el.scrollIntoView?.({ behavior: 'smooth', block });
  (focus ? document.querySelector(focus) : null)?.focus?.({ preventScroll: true });
  return el;
}

/** نتيجة فعل بجانب زره: المنطقة قائمة قبل نصها فتُعلن، والخطأ فوري */
export function Said({ note }) {
  return <><p className="stp-note" role="status">{note?.bad ? '' : note?.text}</p><p className="stp-note bad" role="alert">{note?.bad ? note.text : ''}</p></>;
}
