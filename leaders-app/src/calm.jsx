// ════════════════════════════════════════════════════════════════
// العرض الهادئ: مكوّنات الشاشة ذات السؤال الواحد (تصور «شكل يناسب كل صفحة»، المرحلة 1)
// ════════════════════════════════════════════════════════════════
// شاشة واحدة: صورة، ثم كلام قصير، ثم سؤال، ثم زر واحد ورابط صغير بجانبه. لا بطاقات ولا إطارات (calm.css).
// أول من يستعملها وحدة الممارسة في المختبر (screens/CalmLab.jsx)، ثم رحلتي والوثيقة والفصول.
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import './calm.css';

// زر الشاشة التالية يقف مكان زر هذه الشاشة، فالنقرة المزدوجة كانت تقفز عن شاشة لا رجوع إليها (النتيجة مثلًا)
const HOLD_MS = 350;
/** إطار الشاشة. at: مفتاح الشاشة، فتغيّره ينقل التركيز إلى ما يحمل data-calm-focus ويعيد القارئ إلى أعلاها.
 *  nav: شاشة دخول يبقى معها شريط التنقل. note: رسالة فوق الزر تبقى ظاهرة مهما طال الكلام. head: سطر فوق الكلام (الموضع والحفظ)، وtail: ما يقف فوق الزر كالتراجع. busy: طلب جارٍ، فالزر لا يعمل ويبقى التركيز عليه */
export function CalmScreen({ at, look, picture, children, note, action, side, head = null, tail = null, nav = false }) {
  const root = useRef(null);
  const [held, setHeld] = useState(true);
  useLayoutEffect(() => {
    setHeld(true);
    const t = setTimeout(() => setHeld(false), HOLD_MS);
    return () => clearTimeout(t);
  }, [at]);
  const press = (b) => ({ disabled: !!b.disabled || held, 'data-held': held && !b.disabled ? '' : undefined, 'aria-disabled': b.busy || undefined, onClick: b.busy ? undefined : b.onClick });
  useEffect(() => {
    window.scrollTo({ top: 0 });
    root.current?.querySelector('[data-calm-focus]')?.focus({ preventScroll: true });
  }, [at]);
  return (
    <div className="calm" data-look={look} data-nav={nav || undefined} ref={root}>
      {picture && <div className="calm-pic">{picture}</div>}
      {head}
      <div className="calm-in" key={at}>{children}</div>
      <div className="calm-foot">
        {tail}
        {note && <p className="calm-note" role="alert">{note}</p>}
        {action && <button type="button" className={`btn ${action.quiet ? 'ghost' : 'gold'} calm-go`} {...(action.attrs || {})} {...press(action)}>{action.label}</button>}
        {side && <button type="button" className="calm-side" {...press(side)}>{side.label}</button>}
      </div>
    </div>
  );
}

/** رأس شاشات الكتابة: خط التقدم، والرجوع، وحال الحفظ، والموضع. state: حال الحفظ للاختبار ولما يقرؤها */
export function WriteTop({ back, frac, where = null, note = null, state = undefined }) {
  return (
    <div className="wr-top">
      <div className="wr-bar" aria-hidden="true"><i style={{ width: `${frac * 100}%` }} /></div>
      <div className="wr-in">
        <button type="button" className="wr-back" onClick={back.go}>→ {back.label}</button>
        {note && <small className="wr-save" data-testid={state ? 'save-state' : undefined} data-state={state}>{note}</small>}
      </div>
      {where && <p className="wr-at" data-testid="step-at">{where}</p>}
    </div>
  );
}

/** عنوان الشاشة أو سؤالها: يستقبل التركيز عند الانتقال فيقرؤه قارئ الشاشة */
export const CalmHead = ({ as: Tag = 'h2', id, children }) => <Tag id={id} tabIndex={-1} data-calm-focus>{children}</Tag>;

export const unquote = (t) => String(t || '').replace(/^«([^«»]*)»$/, '$1');
const SAY = /([\u0621-\u064A]+): «([^»]+)»[.؟!]?\s*/g;
/** «المدير: «…»» في أول الجملة يصير متكلمًا وكلامه، وما عداه سرد @returns {{ who?: string, text: string }[]} */
export function speechOf(text) {
  const src = String(text || '');
  const out = [];
  let from = 0;
  for (const m of src.matchAll(SAY)) {
    const before = src.slice(from, m.index).trim();
    if (before && !/[.؟!»]$/.test(before)) continue;
    if (before) out.push({ text: before });
    out.push({ who: m[1], text: /[.؟!]$/.test(m[2]) ? m[2] : `${m[2]}.` });
    from = m.index + m[0].length;
  }
  const rest = src.slice(from).trim();
  if (rest) out.push({ text: rest });
  return out;
}
export function CalmSpeech({ text }) {
  const list = speechOf(text);
  if (!list.length) return null;
  return <div className="calm-scene">{list.map((x, i) => <p key={i}>{x.who && <b>{x.who}</b>}{x.text}</p>)}</div>;
}

/** سطر باسم صغير فوقه: «ردك» و«الأصوب» و«هكذا أجابت مدرسة». clip: تذكير بأوله إن طال */
export const CalmSaid = ({ by, best = false, clip = false, focus = false, children }) => (
  <p className={`calm-said${best ? ' best' : ''}${clip ? ' calm-clip' : ''}`} {...(focus ? { tabIndex: -1, 'data-calm-focus': true } : {})}><small>{by}</small>{children}</p>
);

/** خيارات بلا إطارات: معيّن صغير يمتلئ. labelledby: معرّف السؤال */
export function CalmChoice({ name, options, value, onChange, labelledby }) {
  return (
    <div className="calm-opts" role="radiogroup" aria-labelledby={labelledby}>
      {options.map((o) => (
        <label key={o.id}><input type="radio" name={name} value={o.id} checked={value === o.id} onChange={() => onChange(o.id)} /><span>{unquote(o.label)}</span></label>
      ))}
    </div>
  );
}

// واجهة مبنى ليلًا: نافذة تضيء بعد كل خطوة، فتقوم مقام العداد، والرقم مكتوب لقارئ الشاشة. ألوانها في calm.css
const W = 900;
/** next: النافذة التالية تضيء خافتة. full: ما يقوله قارئ الشاشة حين تكتمل */
export function CalmFacade({ n, total, wide = false, next = false, full = 'اكتملت القرارات' }) {
  const gap = 796 / Math.max(1, total);
  const k = Math.min(1, gap / 88.5);
  return (
    <svg className="calm-facade" role="img" aria-label={n >= total ? full : `أنجزت ${n} من ${total}`}
      viewBox={wide ? '30 30 840 330' : '40 140 820 132'} preserveAspectRatio={wide ? 'xMidYMax meet' : 'xMidYMid meet'}>
      <path className="f-sky" d="M-900 0h2700v420H-900z" />
      <circle className="f-moon" cx="170" cy="62" r="24" /><circle className="f-sky" cx="181" cy="55" r="22" />
      <path className="f-ground" d="M-900 320h2700v100H-900z" />
      <path className="f-wall" d="M50 128h800v200H50z" /><path className="f-shade" d="M50 128h260v200H50z" />
      <path className="f-trim" d="M34 110h832v20H34zM50 268h800v5H50z" />
      <path className="f-dark" d="M34 126h832v5H34zM406 328v-38h88v38z" />
      <path className="f-trim" d="M448 290h4v38h-4zM380 328h140v8H380zM364 336h172v8H364z" />
      {Array.from({ length: total }, (_, i) => (
        <g key={i} className={i < n ? 'on' : next && i === n ? 'next' : undefined} transform={`translate(${W - 52 - gap * (i + 0.5)} 0) scale(${k} 1)`}>
          <path className="f-halo" d="M-34 250v-62a34 40 0 0 1 68 0v62z" /><path className="f-glass" d="M-23 246v-56a23 28 0 0 1 46 0v56z" />
          <path className="f-bar" d="M0 162v84M-23 204h46" /><path className="f-trim" d="M-29 247h58v7h-58z" />
        </g>
      ))}
    </svg>
  );
}
