// رسوم «قواعد التنبيهات» وأجزاؤها المشتركة بين تبويباتها. الحساب كله في notify-rules.js، وهنا رسمه وبديله المسموع.
import React, { useEffect, useRef, useState } from 'react';
import { FLOW_UNIT, flowText, hourAr, TIER_THE } from '../notify-rules.js';
import { CHANNELS } from '../../../supabase/functions/_shared/notify-routing.js';
import '../daily.css';
import '../notify-rules.css';

export const Chev = () => <i className="nt-ch" aria-hidden="true" />;

/** من كل درجة إلى قناتها: الخط من القاعدة، والرقم من أحداث المدة، والمتقطع تعديل لم يُحفظ */
export function Flow({ f, cap }) {
  const y = (i, n) => ((i + 0.5) / n) * 100;
  const path = (l) => {
    const [a, b] = [y(f.tiers.indexOf(l.tier), f.tiers.length), y(CHANNELS.indexOf(l.channel), CHANNELS.length)];
    return `M100 ${a}C50 ${a} 50 ${b} 0 ${b}`;
  };
  return (
    <div className="nt-fig">
      <div className="nt-flow" aria-hidden="true">
        <ul>{f.tiers.map((t) => <li key={t}>{TIER_THE[t]}</li>)}</ul>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          {f.lines.filter((l) => l.solid && !l.mark).map((l) => <path key={`${l.tier}-${l.channel}`} className={l.most ? 'is-most' : ''} d={path(l)} />)}
          {f.lines.filter((l) => l.mark).map((l) => <path key={`${l.tier}-${l.channel}-${l.mark}`} data-line={`${l.tier}-${l.channel}`} className={`is-${l.mark}`} d={path(l)} />)}
        </svg>
        <ul className="nt-to">
          {CHANNELS.map((c) => (
            <li key={c}>
              {f.now && <b data-impact={c}>{f.now[c]}</b>}
              <span>{FLOW_UNIT[c](f.now ? f.now[c] : 3)}{f.now && f.now[c] !== f.was[c] && <small data-was={c}>بدل {f.was[c]}</small>}</span>
            </li>
          ))}
        </ul>
      </div>
      <p className="sr-only" role="status" aria-live="polite" data-flow>{flowText(f)}</p>
      <p className="nt-cap">{cap}</p>
    </div>
  );
}

/** ثمانية عشر تنبيهًا: الطويل يصل بالبريد، والقصير في المنصة وحدها، والمفرغ موقوف */
export function Ticks({ s }) {
  const parts = [['email', 'بالبريد والمنصة'], ['platform', 'في المنصة وحدها'], ['off', 'موقوف']].filter(([k]) => s[k]);
  return (
    <div className="nt-fig" role="img" aria-label={`${parts.map(([k, l]) => `${l} ${s[k]}`).join('، ')}${s.edits ? `، منها ${s.edits} بتعديل لم يُحفظ` : ''}`}>
      <div className="nt-ticks">{s.ticks.map((t) => <i key={t.key} className={`is-${t.now}${t.edited ? ' is-edited' : ''}`} />)}</div>
      <p className="nt-legend">{parts.map(([k, l]) => <span key={k} style={{ '--n': s[k] }}>{l} <bdi>{s[k]}</bdi></span>)}</p>
    </div>
  );
}

/** ساعات الهدوء على 24 ساعة، من منتصف الليل يمينًا */
export function QuietDay({ day, from, to }) {
  if (!day) return <p className="nt-cap">لم تصل ساعات الهدوء</p>;
  const none = from === to;
  const near = !none && Math.abs(from - to) < 4;
  const marks = none ? [] : near ? [[Math.min(from, to), `${hourAr(from)} إلى ${hourAr(to)}`]] : [[from, hourAr(from)], [to, hourAr(to)]];
  if (!marks.some(([h]) => h < 4)) marks.unshift([0, hourAr(0), true]);
  const cap = none ? 'لا ساعات هدوء، فيخرج البريد في أي وقت' : `ما يتجمع في الهدوء يخرج من ${hourAr(to)}`;
  return (
    <div className="nt-fig" role="img" aria-label={none ? cap : `هدوء من ${hourAr(from)} إلى ${hourAr(to)}. ${cap}`}>
      <div className="nt-hours">{day.map((x) => <i key={x.h} className={`${x.quiet ? 'is-quiet' : ''}${x.edited ? ' is-edited' : ''}`} />)}</div>
      <div className="nt-marks">{marks.map(([h, text, dim]) => <span key={text} className={`${dim ? '' : 'on'}${h > (near ? 15 : 20) ? ' is-end' : ''}`} style={{ '--x': h }}>{text}</span>)}</div>
      <p className="nt-cap">{cap}</p>
    </div>
  );
}

/** اختيار واحد من أعمدة بخط فوقها، وهو أزرار اختيار حقيقية بأسهمها */
export function Columns({ name, label, options, value, disabled, onChange, note }) {
  return (
    <div className="nt-cols" role="radiogroup" aria-label={label}>
      {options.map(([k, title, hint]) => (
        <label key={k}>
          <input type="radio" name={name} value={k} checked={value === k} disabled={disabled} onChange={() => onChange(k)} />
          <b>{title}</b>{note === k && <small> (الافتراضي)</small>}
          <span>{hint}</span>
        </label>
      ))}
    </div>
  );
}

export const Switch = ({ label, hint, name, children, ...p }) => (
  <div className="nt-sw-row">
    <label>
      <span className="nt-t">{label}{hint && <small>{hint}</small>}</span>
      <input type="checkbox" className="nt-sw" aria-label={name} {...p} />
    </label>
    {children}
  </div>
);

export const Hour = ({ label, value, disabled, onChange, big = false }) => (
  <span className={`nt-sel${big ? ' is-big' : ''}`}>
    <select aria-label={label} value={value ?? ''} disabled={disabled} onChange={(e) => onChange(Number(e.target.value))}>
      {!Number.isInteger(value) && <option value="">لم تصل</option>}
      {Array.from({ length: 24 }, (_, h) => <option key={h} value={h} dir="ltr">{hourAr(h)}</option>)}
    </select><Chev />
  </span>
);

export const Updated = ({ u, at }) => <p className="stg-m nt-last">{u?.at ? <>آخر تعديل {at(u.at)}{u.by && <>، <bdi>{u.by}</bdi></>}</> : 'لم يُعدّل بعد'}</p>;

// الحفظ في الرأس بجوار أثره. من نزل عنه يجده في شريط أسفل الشاشة، فلا يغادر ظانًا أنه حفظ. ويُراقَب صف الحفظ لا زره:
// على الحاسوب يغيب زر الرأس ما دام الشريط ظاهرًا (daily.css)، فيبقى ذهب واحد في الشاشة
export function SaveDock({ say, save, busy }) {
  const [away, setAway] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    const row = box.current?.closest('[data-rules]')?.querySelector('.stg-acts');
    if (!row || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver(([x]) => setAway(!x.isIntersecting));
    io.observe(row);
    return () => io.disconnect();
  }, []);
  return <div ref={box}>{away && <div className="dy-dock nt-dock" role="region" aria-label="تعديل لم يُحفظ"><span>{say}</span><button className="stg-go" {...save} disabled={busy}>{busy ? 'لحظة…' : save.children}</button></div>}</div>;
}

/** أول حقل مرفوض يأخذ التركيز: الحفظ في الرأس، والخطأ قد يكون أسفل الشاشة */
export function useFirstError(errors) {
  const form = useRef(null);
  useEffect(() => {
    if (!Object.keys(errors).length) return;
    const field = form.current?.querySelector('[aria-invalid="true"]');
    // خطأ يخص القيم معًا لا حقل له، فيُنقل النظر إلى نصه أعلى الورقة
    if (field) field.focus(); else form.current?.querySelector('.la-err')?.scrollIntoView({ block: 'center' });
  }, [errors]);
  return form;
}

// ما يُكتب أثناء الحفظ كان يُمحى حين يعود، فاللوحة خاملة حتى يعود
export const Panel = ({ tab, busy = false, children }) => <div inert={busy ? '' : undefined} role="tabpanel" id={`nt-panel-${tab}`} aria-labelledby={`nt-tab-${tab}`}>{children}</div>;
export const NotReady = ({ ready, whole = true, text = 'مخزن الإعدادات لم يُرحَّل بعد، فلا يُحفظ تعديل.' }) => (ready && whole ? null : <p className="nt-note" role="status">{ready ? 'لم تصل كل القيم المحفوظة، فلا يُحفظ تعديل حتى تُقرأ.' : text}</p>);
