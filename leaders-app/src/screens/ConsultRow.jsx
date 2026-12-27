// «استشارة» سطرًا في صفحات الأسطر («ملفي» والرسائل): الزر العائم يغطي أزرارها وعلامات أسطرها، فيختفي على الهاتف حيث يوجد هذا السطر (calm.css)
import React from 'react';
import { CONSULT_TEXT } from '../../../supabase/functions/leaders-api/labels.js';
import { openConsult, useConsultNews, useConsultReady } from '../consult.js';
import { RowLink } from '../step.jsx';

export default function ConsultRow({ from }) {
  const on = useConsultReady(), news = useConsultNews();
  return on ? <RowLink title={CONSULT_TEXT.entry.button} value={news} aria-haspopup="dialog" data-consult-entry={from} onClick={() => openConsult()} /> : null;
}
