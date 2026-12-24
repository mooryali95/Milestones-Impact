// «برنامج جديد»: قالب واسم وعدد، ثم تُفتح لوحة السبرنتات على ما أُنشئ (admin.sprint-create).
// القالب المختار جاهز للنشر كما هو: يولد بنسخته الأولى. و«نسخة من برنامج» بالإجراء القائم نفسه (admin.program-save) بمراحله ومتطلباته كما هي
import React, { useState } from 'react';
import { L } from '../leaders.js';
import { useEscape, useGuardedClose } from '../ui.jsx';
import { SPRINT_MAX } from '../../../supabase/functions/leaders-api/sprint.js';
import { SPRINT_TEMPLATES } from '../../../supabase/functions/leaders-api/sprint-template.js';
import { PROGRAM_QUESTIONS, templateAdvice, weeksAr, weeksOf } from '../journey-advice.js';
import HelpChoose from './HelpChoose.jsx';
import '../sprint-board.css';

const COPY = 'copy';
export default function NewProgram({ programs, onCreated, onClose }) {
  const [tpl, setTpl] = useState(SPRINT_TEMPLATES[0].key);
  const [name, setName] = useState('');
  const [count, setCount] = useState(SPRINT_TEMPLATES[0].count);
  const [from, setFrom] = useState(() => (programs.find((p) => p.is_default) || programs[0])?.id || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const close = useGuardedClose(!!name.trim(), onClose);
  useEscape(close);
  const cards = [...SPRINT_TEMPLATES, ...(programs.length ? [{ key: COPY, title: 'نسخة من برنامج', note: 'مراحل برنامج قائم ومتطلباته كما هي، ثم تعدّل.' }] : [])];
  const pick = (t) => { setTpl(t.key); if (t.count) setCount(t.count); };
  const keys = (e) => {
    const to = { ArrowDown: 1, ArrowLeft: 1, ArrowUp: -1, ArrowRight: -1 }[e.key];
    if (!to) return;
    e.preventDefault();
    const i = (cards.findIndex((t) => t.key === tpl) + to + cards.length) % cards.length;
    pick(cards[i]);
    e.currentTarget.children[i].focus();
  };
  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (!name.trim()) { setError('اكتب اسم البرنامج'); document.getElementById('np-name')?.focus(); return; }
    setBusy(true); setError('');
    const copy = tpl === COPY;
    const r = await L(copy ? 'admin.program-save' : 'admin.sprint-create', copy ? { name: name.trim(), from } : { name: name.trim(), template: tpl, count });
    if (!r.success) { setBusy(false); setError(r.message || 'تعذّر إنشاء البرنامج'); return; }
    onCreated(r.program?.id, !copy);
  };
  return (
    <div className="mid-ov sb-ov" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <form className="sb-sheet wide" role="dialog" aria-modal="true" aria-labelledby="np-h" onSubmit={submit} data-testid="new-program">
        <header><h3 id="np-h">برنامج جديد</h3><button type="button" className="sb-x" aria-label="إغلاق" onClick={close}>×</button></header>
        <div className="sb-sheet-body sb-new-form">
          <label className="sb-f" htmlFor="np-name">اسم البرنامج<input id="np-name" type="text" value={name} maxLength={120} autoFocus autoComplete="off" onChange={(e) => setName(e.target.value)} /></label>
          <HelpChoose questions={PROGRAM_QUESTIONS} advise={templateAdvice} onUse={(x) => { setTpl(x.template); setCount(x.count); }} inUse={(x) => x.template === tpl && x.count === count} />
          <div className="sb-tpls" role="radiogroup" aria-label="القالب" onKeyDown={keys}>
            {cards.map((t) => (
              <button key={t.key} type="button" role="radio" aria-checked={tpl === t.key} tabIndex={tpl === t.key ? 0 : -1} className="sb-tpl" data-tpl={t.key} onClick={() => pick(t)}><b>{t.title}</b><small>{t.note}</small></button>
            ))}
          </div>
          {tpl === COPY ? (
            <label className="sb-f">البرنامج الأصل<select value={from} onChange={(e) => setFrom(e.target.value)}>{programs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          ) : (
            <div className="sb-step" role="group" aria-label="العدد"><span className="sb-k">عدد السبرنتات</span>
              <span className="sb-step-c"><button type="button" aria-label="أقل" disabled={count <= 1} onClick={() => setCount(count - 1)}>−</button><b aria-live="polite">{count}</b><button type="button" aria-label="أكثر" disabled={count >= SPRINT_MAX} onClick={() => setCount(count + 1)}>+</button></span>
              <span className="hc-note">مدة التأهيل {weeksAr(weeksOf(count))}، وتغيّرها لاحقًا من اللوحة.</span>
            </div>
          )}
          {error && <div className="la-err" role="alert">{error}</div>}
        </div>
        <footer><button className="btn-sm primary" disabled={busy}>{busy ? 'ينشئ…' : tpl === COPY ? 'أنشئ النسخة' : 'أنشئ وافتح اللوحة'}</button></footer>
      </form>
    </div>
  );
}
