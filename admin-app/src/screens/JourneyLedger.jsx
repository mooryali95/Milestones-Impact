// سجل الرحلة في تبويب «الرحلة» (ملف الرحلة الموحد، المرحلة 3): غلاف رقيق فوق العرض المشترك (shared/ui/JourneyLedgerList.jsx، المرحلة 5)
// يضيف روابط الإدارة: «فتح» ينقل إلى صفحة المبادرة نفسها في «المبادرات»، أو إلى تبويب «التعلم» لنماذج كتاب القائد. لا يقرأ ولا يكتب.
import React from 'react';
import Moment from '../Moment.jsx';
import { navigate } from '../route.js';
import { JOURNEY_LEDGER_AR as T } from '../../../supabase/functions/leaders-api/labels.js';
import { LEDGER_DOMAINS } from '../../../supabase/functions/leaders-api/journey-ledger.js';
import JourneyLedgerList, { LEDGER_ICON } from '../../../shared/ui/JourneyLedgerList.jsx';

export { LEDGER_ICON };

export default function JourneyLedger({ list, participantId, onTab }) {
  const action = (e) => {
    if (e.link === 'capstone' && participantId) return <button type="button" className="btn-sm ghost" onClick={() => { navigate({ ctx: 'leaders', tab: 'capstones', id: participantId }); window.scrollTo({ top: 0 }); }}>{T.open}</button>;
    if (e.link === 'learning' && onTab) return <button type="button" className="btn-sm ghost" onClick={() => onTab('learning')}>{T.open}</button>;
    return null;
  };
  return <JourneyLedgerList list={list} domains={LEDGER_DOMAINS} className="la-card" headingId="jl-h" Moment={Moment} renderAction={action} />;
}
