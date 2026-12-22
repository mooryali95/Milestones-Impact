// سطر «الجهة · الدفعة» لصاحب البند (person-scope.js)، واحد في كل قائمة ورأس: صغير تحت الاسم، ولا يُرسم إن لم يُعرف
import React from 'react';
import { scopeLine } from '../../supabase/functions/leaders-api/person-scope.js';

export default function Scope({ x, was = '', cohortWas = '' }) {
  const t = scopeLine(x, was, cohortWas);
  return t ? <small className="muted xpp-scope" data-testid="xp-scope">{t}</small> : null;
}
