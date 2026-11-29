// ════════════════════════════════════════════════════════════════
// وثيقة المبادرة عند مستشار المشارك (R2، القسم 11): قراءتها، ومراجعتها بالقرار نفسه الذي تتخذه الإدارة
// ════════════════════════════════════════════════════════════════
// الخادم (xp.capstone-review) يتحقق أن الخبير المستشار الفعلي، ويحسم نوع الإعادة المتاحة، ودرجة القبول تغذي مكون المشروع.
import React, { useState } from 'react';
import { xpCall } from '../api.js';
import { POPUP_BLOCKED } from '../ui.jsx';
import { RUBRIC, RUBRIC_MAX } from '../../../supabase/functions/leaders-api/capstone.js';

// الوثيقة تُفتح في نافذة متزامنة مع النقرة حتى لا يحجبها المتصفح، ثم تُملأ بعد رد الخادم (كما في صفحة المبادرة).
// النافذة المحجوبة أو الخطأ أثناء الملء كانا يمضيان بلا أثر (R3): يعيد نص الخطأ للعرض، أو '' عند النجاح
export async function openInitiative(pid) {
  const win = window.open('', '_blank');
  if (!win) return POPUP_BLOCKED;
  try {
    const r = await xpCall('xp.capstone-doc', { participant_id: pid });
    if (!r.success) { win.close(); return r.message || 'تعذّر فتح الوثيقة الآن، حاول بعد قليل'; }
    const { openCapstoneDoc } = await import('./Capstone.jsx');
    // الخبير مراجع: ملحق المراجع بخيار صريح (المرحلة 21)، والخادم لا يضع الحقل إلا بعد فحص النطاق
    const ok = await openCapstoneDoc(r.doc, win, { keepReadiness: true, kind: 'reader', annex: true, pdf: r.pdf });
    return ok === false ? POPUP_BLOCKED : '';
  } catch (e) {
    try { win.close(); } catch { /* أُغلقت */ }
    console.error('open initiative:', e);
    return 'تعذّر عرض الوثيقة الآن، حاول بعد قليل';
  }
}

const SCALE = Array.from({ length: RUBRIC_MAX }, (_, i) => i + 1);

export function CapstoneReviewForm({ pid, onDone, onClose }) {
  const [decision, setDecision] = useState('accept');
  const [scores, setScores] = useState({});
  const [note, setNote] = useState('');
  const [why, setWhy] = useState('');
  const [exceptional, setExceptional] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const missing = RUBRIC.filter((r) => !scores[r.key]).map((r) => r.title);
  const ready = decision === 'accept' ? !missing.length : !!note.trim() && (!exceptional || why.trim().length >= 10);
  const send = async () => {
    setBusy(true); setErr('');
    const body = decision === 'accept'
      ? { participant_id: pid, decision, scores, note }
      : { participant_id: pid, decision, note, ...(exceptional ? { exceptional: true, exceptional_reason: why } : {}) };
    const r = await xpCall('xp.capstone-review', body);
    setBusy(false);
    if (!r.success) { setErr(r.message); if (r.code === 'revisions') setExceptional(true); return; }
    onDone?.(r.warning || (decision === 'accept' ? 'قُبلت الوثيقة بمعيارك، وتُحتسب درجتها في مكون المشروع.' : 'أُعيدت الوثيقة للمشارك بملاحظتك.'));
  };
  return (
    <div className="stack" style={{ gap: 8 }} aria-label="مراجعة وثيقة المبادرة">
      <div className="row" role="radiogroup" aria-label="القرار">
        <button type="button" role="radio" aria-checked={decision === 'accept'} className={`btn sm ${decision === 'accept' ? '' : 'ghost'}`} onClick={() => setDecision('accept')}>اقبلها بالمعيار</button>
        <button type="button" role="radio" aria-checked={decision === 'return'} className={`btn sm ${decision === 'return' ? '' : 'ghost'}`} onClick={() => setDecision('return')}>أعدها للتحسين</button>
      </div>
      {decision === 'accept' && (
        <ul className="ca-list">{RUBRIC.map((r) => (
          <li key={r.key}><span>{r.title} <small className="muted">(إلزامي)</small></span>
            <span className="row" role="radiogroup" aria-label={r.title}>{SCALE.map((n) => (
              <button key={n} type="button" role="radio" aria-checked={scores[r.key] === n} className={`btn sm ${scores[r.key] === n ? '' : 'ghost'}`} title={r.anchors?.[n - 1]} onClick={() => setScores({ ...scores, [r.key]: n })}>{n}</button>
            ))}</span></li>
        ))}</ul>
      )}
      <textarea className="input" rows={3} maxLength={3000} placeholder={decision === 'accept' ? 'ملاحظتك للمشارك (اختيارية)' : 'ما الذي يحسّنه المشارك (إلزامي)'} value={note} onChange={(e) => setNote(e.target.value)} />
      {decision === 'return' && exceptional && <input className="input" maxLength={500} placeholder="سبب الإعادة الاستثنائية (عشرة أحرف على الأقل)" value={why} onChange={(e) => setWhy(e.target.value)} />}
      {decision === 'accept' && missing.length > 0 && <p className="small muted">قيّم كل الأبعاد قبل القبول: {missing.join('، ')}</p>}
      {err && <p className="alert error small" role="alert">{err}</p>}
      <div className="row">
        <button className="btn sm" disabled={busy || !ready} onClick={send}>{decision === 'accept' ? 'اقبل الوثيقة' : 'أعدها بملاحظتك'}</button>
        <button type="button" className="link small" onClick={onClose}>إلغاء</button>
      </div>
    </div>
  );
}
