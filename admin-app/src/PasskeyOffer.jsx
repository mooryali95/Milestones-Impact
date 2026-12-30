// بعد الدخول لمن لا مفتاح مرور له: سطر واحد يعرض إنشاءه، ومن أغلقه على هذا الجهاز لا يعود إليه
import React, { useState } from 'react';
import { passkeySupported } from './passkey.js';
import { addPasskey } from './passkey-add.js';
import { useUI } from './ui.jsx';

const KEY = 'mi_admin_no_key_offer';
const closedBefore = () => { try { return !!localStorage.getItem(KEY); } catch { return false; } };

export default function PasskeyOffer({ show, onDone }) {
  const { toast } = useUI();
  const [closed, setClosed] = useState(closedBefore);
  const [busy, setBusy] = useState(false);
  if (!show || closed || !passkeySupported()) return null;
  const close = () => { try { localStorage.setItem(KEY, '1'); } catch { /* التخزين محجوب */ } setClosed(true); };
  const create = async () => {
    setBusy(true);
    const r = await addPasskey();
    setBusy(false);
    if (r.ok) { toast('مفتاحك جاهز. ادخل به في المرة التالية'); onDone(); } else if (!r.cancelled) toast(r.message || 'تعذّر حفظ المفتاح', 'error');
  };
  return (
    <div className="ro-banner pk-offer" role="status">
      <span className="ro-banner-text">أنشئ مفتاح مرور لهذا الجهاز، فتدخل ببصمتك بلا رمز.</span>
      <button type="button" className="btn-sm primary" disabled={busy} onClick={create}>{busy ? 'لحظة…' : 'أنشئ المفتاح'}</button>
      <button type="button" className="pk-offer-no" onClick={close}>ليس الآن</button>
    </div>
  );
}
