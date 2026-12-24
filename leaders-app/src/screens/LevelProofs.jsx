// صفحة قراءة إثبات المستوى للمستشار (/x/l/<مشارك>): المكوّن المشترك نفسه في لوحة الإدارة (shared/ui/ProofReading.jsx) بأفعال الخبير.
// الخادم يرد من ليس مشاركه بـ404، ولا يرسل نتيجة قياسه قبل حفظ القراءة.
import React, { useCallback, useState } from 'react';
import ProofReading from '../../../shared/ui/ProofReading.jsx';
import { PROOF_AR } from '../../../shared/ui/proof-reading.js';
import { xpCall } from '../api.js';
import { askConfirm } from '../ConfirmDialog.jsx';
import { useUnsavedGuard } from '../unsaved.js';

const ACTIONS = { read: 'xp.proof-read', talk: 'xp.proof-talk' };

export default function LevelProofs({ id, onBack, backLabel }) {
  const [dirty, setDirty] = useState(false);
  useUnsavedGuard(dirty);
  const load = useCallback(() => xpCall('xp.proof', { participant_id: id }), [id]);
  const back = async () => { if (!dirty || await askConfirm('في الصفحة قراءة لم تُحفظ. الخروج يتركها.', { ok: 'اخرج بلا حفظ', cancel: 'ابقَ', danger: true })) onBack(); };
  return (
    <div className="page wide stack xpf" data-testid="xp-proof-page">
      <button type="button" className="link small" onClick={back}>{backLabel}</button>
      <p className="eyebrow">{PROOF_AR.title}</p>
      <ProofReading load={load} call={(kind, body) => xpCall(ACTIONS[kind], body)} role="expert" heading="h1" onDirty={setDirty} />
    </div>
  );
}
