// قوالب ملاحظة الإعادة: تُدرج في الحقل لتُحرَّر، وقوالب الخبير تُحفظ في جهازه (note-templates.js)
import React, { useState } from 'react';
import { NOTE_TEMPLATES_AR as T, RETURN_TEMPLATES_AR } from '../../supabase/functions/leaders-api/labels.js';
import { insertTemplate, readMine, removeMine, saveMine } from './note-templates.js';

export default function NoteTemplates({ value, onChange, max = 4000, linkClass = 'link small', muted = 'muted' }) {
  const [mine, setMine] = useState(() => readMine());
  const [say, setSay] = useState('');
  const put = (t) => { onChange(insertTemplate(value, t, max)); setSay(T.inserted); };
  const save = () => { const r = saveMine(value); setMine(r.list); setSay(r.full ? T.full : r.ok ? T.saved : ''); };
  return (
    <details className="note-tpl" data-testid="note-templates">
      <summary className="small">{T.title}</summary>
      <p className={`${muted} small`}>{T.hint}</p>
      <ul className="note-tpl-list">
        {RETURN_TEMPLATES_AR.map((t) => <li key={t}><button type="button" className={linkClass} onClick={() => put(t)} data-testid="note-tpl">{t}</button></li>)}
      </ul>
      {mine.length > 0 && <>
        <p className={`${muted} small`}>{T.mine}</p>
        <ul className="note-tpl-list">
          {mine.map((t) => <li key={t}><button type="button" className={linkClass} onClick={() => put(t)} data-testid="note-tpl-mine">{t}</button> <button type="button" className={linkClass} aria-label={`${T.remove}: ${t}`} onClick={() => setMine(removeMine(t))}>×</button></li>)}
        </ul>
      </>}
      {String(value || '').trim() && <button type="button" className={linkClass} onClick={save} data-testid="note-tpl-save">{T.save}</button>}
      <span className={`${muted} small`} role="status">{say}</span>
    </details>
  );
}
