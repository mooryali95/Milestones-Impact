// ════════════════════════════════════════════════════════════════
// سياسة خاصة بهذه المبادرة (تصور قرار الشهادة، المرحلة 2هـ، القسم د)
// ════════════════════════════════════════════════════════════════
// في ملف المشارك: يعرض المصدر الفعلي لسياسة الاعتماد (مبادرة/دفعة/برنامج)، ويحدد المدير الكاتب استثناءً بالحقول نفسها
// بسبب مكتوب إلزامي، أو يزيله فتعود الوراثة. يُثبَّت بعد أول توقيع، والخادم هو المرجع (admin.initiative-approval-policy)
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { L } from '../leaders.js';
import { ActionError, Spinner, useUI } from '../ui.jsx';
import { INITIATIVE_REASON_MIN, initiativeLockAr, initiativePolicyAr, MIN_EVALUATIONS_MAX, minEvaluationsAr, POLICY_OPTIONS, SEPARATION_OPTIONS } from '../team.js';

const SIGNER_OPTIONS = POLICY_OPTIONS.filter(([k]) => k !== 'program');

export function InitiativePolicyCard({ participantId, canWrite }) {
  const { toast, confirm } = useUI();
  const [v, setV] = useState(null);
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');        // رد الخادم
  const [noReason, setNoReason] = useState(false);
  const why = useRef(null);
  const load = useCallback(async () => { setV(await L('admin.initiative-approval-policy', { participant_id: participantId })); setForm(null); }, [participantId]);
  useEffect(() => { load(); }, [load]);
  if (!v) return <Spinner />;
  // بطاقة مساندة: تعذّر قراءتها (أو الحساب التجريبي) لا يُعرض خطأً فوق الملف، وبلا وثيقة مبادرة لا استثناء يُحدَّد فلا تُعرض
  if (!v.success || !v.has_doc) return null;
  const lock = initiativeLockAr(v);
  const ov = v.override;
  const open = () => { setErr(''); setNoReason(false); setForm({ signers: ov?.signers || 'any', separation: ov?.separation || 'warn', min_evaluations: ov?.min_evaluations || 0, reason: '' }); };
  const save = async (signers) => {
    const reason = form.reason.trim();
    if (reason.length < INITIATIVE_REASON_MIN) { setNoReason(true); why.current?.focus(); return; }
    const what = signers === 'inherit' ? 'إزالة السياسة الخاصة والعودة لسياسة الدفعة أو البرنامج' : `سياسة خاصة بهذه المبادرة: ${SIGNER_OPTIONS.find(([k]) => k === signers)?.[1]}`;
    if (!(await confirm(`${what}. تسري على التقييم الختامي الذي يُرفع بعد الحفظ، وتُثبَّت بعد أول توقيع. حفظ؟`, { ok: 'احفظ' }))) return;
    setBusy(true); setErr('');
    const body = signers === 'inherit' ? { signers, reason } : { signers, separation: form.separation, min_evaluations: Number(form.min_evaluations), reason };
    const r = await L('admin.initiative-approval-policy', { participant_id: participantId, ...body });
    setBusy(false);
    if (r.success) toast('حُفظت سياسة الاعتماد لهذه المبادرة'); else setErr(r.message || 'تعذّر الاتصال، حاول مرة أخرى');
    if (r.success || r.code === 'override_frozen') load();
  };
  return (
    <section className="la-card stack" aria-labelledby="ip-h" data-testid="initiative-policy">
      <h3 id="ip-h">من يعتمد قرار الشهادة</h3>
      <small className="la-muted" data-testid="initiative-policy-source">{initiativePolicyAr(v)}</small>
      {ov && <small className="la-muted">سبب السياسة الخاصة: {v.reason}</small>}
      {lock && <small className="la-muted" role="status">{lock}</small>}
      {canWrite && !lock && !form && (
        <div className="la-row"><button type="button" className="btn-sm ghost" onClick={open}>{ov ? 'عدّل السياسة الخاصة' : 'سياسة خاصة بهذه المبادرة'}</button></div>
      )}
      {canWrite && !lock && form && (
        <div className="ip-form" data-testid="initiative-policy-form">
          <div className="ct-radios" role="radiogroup" aria-labelledby="ip-signers-h">
            <b id="ip-signers-h">من يوقّع الشهادة</b>
            {SIGNER_OPTIONS.map(([k, t, hint]) => (
              <label key={k}><input type="radio" name="ip-signers" value={k} checked={form.signers === k} disabled={busy} onChange={() => setForm({ ...form, signers: k })} /> {t} <small className="la-muted">{hint}</small></label>
            ))}
          </div>
          <div className="ct-radios" role="radiogroup" aria-labelledby="ip-sep-h">
            <b id="ip-sep-h">هل يعتمد من قيّم؟</b>
            {SEPARATION_OPTIONS.map(([k, t, hint]) => (
              <label key={k}><input type="radio" name="ip-separation" value={k} checked={form.separation === k} disabled={busy} onChange={() => setForm({ ...form, separation: k })} /> {t} <small className="la-muted">{hint}</small></label>
            ))}
          </div>
          <label className="field">
            <span>الحد الأدنى للتقييمات المستقلة <small className="la-muted">{minEvaluationsAr(Number(form.min_evaluations))}</small></span>
            <select value={form.min_evaluations} disabled={busy} onChange={(e) => setForm({ ...form, min_evaluations: Number(e.target.value) })}>
              {Array.from({ length: MIN_EVALUATIONS_MAX + 1 }, (_, n) => <option key={n} value={n}>{n === 0 ? 'بلا حد' : n}</option>)}
            </select>
          </label>
          <label className="field">
            <span>السبب <small className="la-muted">إلزامي، {INITIATIVE_REASON_MIN} أحرف على الأقل، ويُسجَّل</small></span>
            <textarea rows={2} maxLength={500} ref={why} value={form.reason} disabled={busy} aria-required="true" aria-invalid={noReason || undefined} aria-describedby={noReason ? 'ip-why' : undefined}
              onChange={(e) => { setNoReason(false); setErr(''); setForm({ ...form, reason: e.target.value }); }} />
          </label>
          {noReason && <small className="la-err" id="ip-why" role="alert">اكتب السبب في {INITIATIVE_REASON_MIN} أحرف على الأقل، ثم احفظ.</small>}
          <div className="la-row">
            <button type="button" className="btn-sm primary" disabled={busy} onClick={() => save(form.signers)}>احفظ</button>
            {ov && <button type="button" className="btn-sm ghost" disabled={busy} onClick={() => save('inherit')}>أزل السياسة الخاصة</button>}
            <button type="button" className="btn-sm ghost" disabled={busy} onClick={() => setForm(null)}>إلغاء</button>
          </div>
        </div>
      )}
      <ActionError message={err} />
    </section>
  );
}
