// ════════════════════════════════════════════════════════════════
// التأكيد قبل القرارات في تطبيق القادة (تصور سهولة الاستخدام، المرحلة 0أ)
// ════════════════════════════════════════════════════════════════
// منقول من useUI().confirm في admin-app/src/ui.jsx بسلوكه: role="alertdialog"، حبس Tab داخلها، Esc يتراجع،
// التركيز الأول على «تراجع» فلا يُنفَّذ القرار بـEnter سهوًا، ويعود التركيز إلى ما فتحها، وزر الإجراء يحمل الفعل.
// لا window.confirm في leaders-app/src (اختبار confirm-dialog.test.jsx): أزراره بلغة المتصفح، ولا يُختبر شكله.
// await askConfirm(نص, { ok: 'الفعل', danger, lines: [سطر، أو { text, tone: 'warn' }...], title }) ← true إن أكّد، وfalse إن تراجع.
// ConfirmSheet هو اللوح نفسه، وعليه SignOutDialog بخياراته الثلاثة.
import React, { useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';

let seq = 0;

export function ConfirmSheet({ title, msg, lines, actions, cancel = 'تراجع', busy = false, onChoose, className = '', alert = true, focusFirst = false, children = null }) {
  const panel = useRef(null);
  const no = useRef(null);
  const id = useRef(`cf-${(seq += 1)}`).current;
  useEffect(() => {
    // التراجع أولًا في القرار؛ والخروج يبدأ بأسلم خياراته على جهاز مشترك (focusFirst)
    (focusFirst ? panel.current?.querySelector('button') : no.current)?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);
  const choose = (v) => { if (!busy) onChoose(v); };
  const keys = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); choose(null); return; }
    if (e.key !== 'Tab') return;
    const all = [...panel.current.querySelectorAll('button:not([disabled])')];
    const at = all.indexOf(document.activeElement);
    if (e.shiftKey && at <= 0) { e.preventDefault(); all[all.length - 1]?.focus(); }
    else if (!e.shiftKey && at === all.length - 1) { e.preventDefault(); all[0]?.focus(); }
  };
  return (
    <div className="acct-sheet-backdrop" onKeyDown={keys} onClick={(e) => { if (e.target === e.currentTarget) choose(null); }}>
      <div ref={panel} className={`acct-sheet confirm-sheet ${className}`.trim()} role={alert ? 'alertdialog' : 'dialog'} aria-modal="true"
        aria-labelledby={`${id}-t`} aria-describedby={msg ? `${id}-d` : undefined} data-testid="confirm-dialog">
        <span className="acct-sheet-grip" aria-hidden="true" />
        <h2 id={`${id}-t`}>{title}</h2>
        {msg && <p id={`${id}-d`} className="acct-sheet-now">{msg}</p>}
        {lines?.length > 0 && <ul className="confirm-lines small" data-testid="confirm-lines">{lines.map((x) => (typeof x === 'string' ? <li key={x}>{x}</li> : <li key={x.text} className={x.tone === 'warn' ? 'warn' : undefined}>{x.text}</li>))}</ul>}
        {children}
        <div className="acct-sheet-options">
          {actions.map((a) => (
            <button key={a.value} type="button" className={a.danger ? 'danger' : undefined} disabled={busy} onClick={() => choose(a.value)}>{a.label}</button>
          ))}
        </div>
        <button ref={no} type="button" className="acct-sheet-cancel" disabled={busy} onClick={() => choose(null)}>{cancel}</button>
      </div>
    </div>
  );
}

// رجوع الجهاز والسؤال مفتوح: جوابه «تراجع» ويُغلق، فلا يبقى فوق صفحة أُغلقت
const waiting = new Set();
export const dismissSheets = () => waiting.forEach((no) => no(null));

// يركّب اللوح خارج شجرة الشاشة، وينتظر الاختيار، ثم يزيله ويعيد التركيز إلى ما فتحه
export async function openSheet(render) {
  const back = document.activeElement;
  const host = document.createElement('div');
  // داخل أعلى <dialog> مفتوح إن وُجد (درج «استشارة» مثلًا): الدرج المشروط يجعل ما خارجه خاملًا، فيُركَّب اللوح فوقه لا تحته
  const top = [...document.querySelectorAll('dialog[open]')].pop();
  (top || document.body).appendChild(host);
  const root = createRoot(host);
  let no;
  const choice = await new Promise((resolve) => { no = resolve; waiting.add(no); root.render(render(resolve, (el) => root.render(el))); });
  waiting.delete(no);
  return {
    choice,
    close: () => { root.unmount(); host.remove(); if (back?.isConnected) back.focus?.(); },
  };
}

export async function askConfirm(msg, o = {}) {
  const { choice, close } = await openSheet((resolve) => (
    <ConfirmSheet title={o.title || msg} msg={o.title ? msg : undefined} lines={o.lines}
      actions={[{ label: o.ok || 'تأكيد', value: 'ok', danger: o.danger }]} cancel={o.cancel} onChoose={resolve} />
  ));
  close();
  return choice === 'ok';
}
