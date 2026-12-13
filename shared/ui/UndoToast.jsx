// شريط «تم الاعتماد · تراجع (10)» للقرار المؤجَّل (undo-send.js): التراجع يلغيه قبل أن يُرسل، و«أرسل الآن» يختصر الانتظار
import React from 'react';
import { UNDO_AR } from '../../supabase/functions/leaders-api/labels.js';

export default function UndoToast({ kind, left, onUndo, onNow, linkClass = 'link small' }) {
  return (
    <div className="undo-toast" role="status" aria-live="polite" data-testid="undo-toast">
      <span><b>{UNDO_AR[kind] || UNDO_AR.accept}</b> · <button type="button" className={linkClass} onClick={onUndo} data-testid="undo-btn">{UNDO_AR.undo(left)}</button></span>
      <button type="button" className={linkClass} onClick={onNow} data-testid="undo-now">{UNDO_AR.now}</button>
      <small className="muted">{UNDO_AR.hint}</small>
    </div>
  );
}
