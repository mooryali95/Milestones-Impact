// أجزاء الرسالة وتفضيلات البريد: مشتركة بين مركز الخبير والمنسق (MessageCenter.jsx) ورسائل المشارك (MessageRows.jsx)
import React, { useState } from 'react';
import { briefOf, cleanMessage } from '../../../supabase/functions/_shared/message-brief.js';

const safeHref = (h) => /^https:\/\//i.test(h || '');
/** مضمون الرسالة منظفًا (المصدر الواحد مع الخادم)، فالرسائل المخزنة قبل التنظيف تظهر نظيفة بلا ترحيل */
export function contentOf(m) {
  const { body, action } = cleanMessage(m.excerpt, { title: m.title });
  return { body, action: action && safeHref(action.href) ? action : null };
}
/** موجز بسطرين أو ثلاثة و«اقرأ المزيد» لبقيته، وزر الفعل إن حمل النص رابطًا.
 *  full: النص كله (السطر نفسه فُتح ليُقرأ). quiet: للرسالة زر فعل آخر، فرابطها يظهر مع بقية النص وحدها */
export function MessageBody({ m, T, onOpen, full = false, quiet = false }) {
  const [open, setOpen] = useState(false);
  const { body, action } = contentOf(m);
  const { brief, more } = briefOf(body);
  if (!body && !action) return null;
  const folded = !full && (more || (quiet && action));
  return (
    <div className="msgs-body">
      {body && <p className="small msgs-brief" style={{ whiteSpace: 'pre-line' }}>{open || full ? body : brief}</p>}
      <div className="row wrap msgs-acts">
        {folded && <button type="button" className="link small" aria-expanded={open} onClick={() => { setOpen(!open); if (!open) onOpen?.(); }}>{open ? T.readLess : T.readMore}</button>}
        {action && (!quiet || open) && <a className="btn ghost sm" href={action.href} onClick={() => onOpen?.()}>{action.label || T.openLink}</a>}
      </div>
    </div>
  );
}
export const Count = ({ n, T }) => (n > 1 ? <> <span className="la-chip msgs-count" aria-label={`${n} ${T.repeats}`}>×{n}</span></> : null);
export const when = (iso) => new Date(iso).toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' }).replace(/ (?=[صم]$)/, '\u00a0');   // «م» لا تنفرد بسطر
// سطر البيانات: الأجزاء الحاضرة وحدها بفاصل واحد، فلا فاصل فارغ لفئة غير معروفة
export const metaLine = (parts) => parts.filter(Boolean).join(' · ');

/** ما يصل بالبريد لكل فئة. aria-disabled لا disabled: المفتاح لا يفقد التركيز وهو يُحفظ (onToggle يتجاهل النقر الثاني) */
/** نتيجة الحفظ بجانب ما تغيّر نفسه، لا في رأس صفحة قد يكون فوق الشاشة. at: مفتاح موضعها */
export const Near = ({ note, at }) => <><span className="small msgs-near" role="status">{note?.at === at && !note.bad ? note.text : ''}</span><span className="small msgs-near bad" role="alert">{note?.at === at && note.bad ? note.text : ''}</span></>;

export function PrefList({ d, T, focus, busy, onToggle, near = undefined }) {
  return (
    <ul className="stack" role="list">
      {d.categories.map((c) => (
        <li key={c.key} className={`row between msgs-pref${focus === c.key ? ' focus' : ''}`}>
          <label className="grow" htmlFor={`pref-${c.key}`}>
            <b>{c.label}</b>
            <span className="small muted" style={{ display: 'block' }}>{c.hint}</span>
          </label>
          {near !== undefined && !c.locked && <Near note={near} at={c.key} />}
          {c.locked
            ? <span className="small muted" id={`pref-${c.key}`}>{T.locked}</span>
            : <input id={`pref-${c.key}`} type="checkbox" role="switch" checked={!d.muted.includes(c.key)} aria-disabled={busy || undefined} onChange={() => onToggle(c.key)}
                aria-describedby={`pref-${c.key}-s`} />}
          {!c.locked && <span id={`pref-${c.key}-s`} className="sr-only">{d.muted.includes(c.key) ? T.muted : ''}</span>}
        </li>
      ))}
    </ul>
  );
}
