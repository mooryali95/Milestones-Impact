// علامة «نص يبدو منسوخًا من محادثة مساعد ذكي» في قارئ المستشار (H6، submit-quality.js): تحذير يقرأ الإجابات نفسها، لا منع
import React from 'react';
import { AI_RESIDUE_FLAG_AR, residueOf } from '../../supabase/functions/leaders-api/submit-quality.js';

export default function ResidueFlag({ fields, answers }) {
  const hits = residueOf(fields, answers);
  if (!hits.length) return null;
  return (
    <p className="alert warn small" role="note" data-testid="ai-residue">
      <b>{AI_RESIDUE_FLAG_AR}:</b> {hits.map((h) => `«${h.label}» («${h.match}»)`).join('، ')}. اقرأه بعناية، واطلب إعادة صياغته إن لزم.
    </p>
  );
}
