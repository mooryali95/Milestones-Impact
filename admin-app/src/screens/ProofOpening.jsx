// «كيف تبدأ الرحلة»: خيار يُضبط نادرًا، فمكانه العمود الرملي بجوار قائمة «إثبات المستوى». يحكم من يسلّم قياسه بعد الحفظ
// وحده، فلا يمس رحلة قائمة
import React, { useCallback, useEffect, useState } from 'react';
import { date, L } from '../leaders.js';
import { LoadError, Spinner, useUI } from '../ui.jsx';

export const OPENING_AR = Object.freeze({
  title: 'كيف تبدأ الرحلة',
  approval: ['بعد اعتماد المستوى', 'يسلّم قياسه، ثم ينتظر اعتمادكم فتبدأ رحلته.'],
  provisional: ['فورًا بمستوى مبدئي', 'يسلّم قياسه فتبدأ رحلته، ويثبت مستواه من إجاباته عن مبادرته.'],
  who: { approval: 'يسري على من يسلّم قياسه من الآن في كل الدفعات، فينتظر اعتمادكم قبل أن تبدأ رحلته. من بدأ بمستوى مبدئي يكمل كما هو.',
    provisional: 'يسري على من يسلّم قياسه من الآن في كل الدفعات، فتبدأ رحلته في الحال. من سلّم قبل ذلك وينتظر الاعتماد يبقى كما هو.' },
  notReady: 'البداية بمستوى مبدئي غير متاحة بعد: ينقصها تحديث لقاعدة البيانات.',
});

export default function ProofOpening({ canWrite, onSaved }) {
  const { toast, confirm } = useUI();
  const [d, setD] = useState(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => setD(await L('admin.level-opening')), []);
  useEffect(() => { load(); }, [load]);
  const pick = async (mode) => {
    if (busy || mode === d.mode || !(await confirm(`${OPENING_AR.title}: ${OPENING_AR[mode][0]}؟ ${OPENING_AR.who[mode]}`, { ok: 'غيّرها' }))) return;
    setBusy(true);
    const r = await L('admin.level-opening-save', { mode });
    setBusy(false);
    toast(r.success ? 'حُفظ' : r.message, !r.success && 'error');
    if (r.success) { load(); onSaved(); }
  };
  return (
    <section aria-labelledby="lp-mode-h" data-testid="opening-switch">
      <h2 id="lp-mode-h">{OPENING_AR.title}</h2>
      {!d ? <Spinner /> : !d.success ? <LoadError message={d.message} onRetry={load} /> : <>
        <fieldset className="lp-mode" disabled={!canWrite || busy} aria-labelledby="lp-mode-h">
          {['approval', 'provisional'].map((m) => (
            <label key={m}>
              <input type="radio" name="lp-mode" value={m} checked={d.mode === m} disabled={m === 'provisional' && !d.ready && d.mode !== m} onChange={() => pick(m)} />
              <span><b>{OPENING_AR[m][0]}</b><small>{OPENING_AR[m][1]}</small></span>
            </label>
          ))}
        </fieldset>
        {!d.ready && <p className="stg-note">{OPENING_AR.notReady}</p>}
        {d.updated_at && <p className="stg-note">آخر تغيير {date(d.updated_at)}، ويسري على من يسلّم قياسه بعده</p>}
      </>}
    </section>
  );
}
