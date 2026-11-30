// ════════════════════════════════════════════════════════════════
// قارئ إجابات النموذج المسلّم: مصدر واحد لـ«للقراءة» في البوابة ولملف المشارك (M4)
// ════════════════════════════════════════════════════════════════
// الحقول بتعريفها من النموذج، والجدول جدول بأعمدته (readerTable، H8) والمبالغ بفواصل (fmtNum). لا قص صامت:
// النص الطويل يظهر كاملًا، وما لا إجابة له «·».
import React from 'react';
import { readerTable } from '../../../supabase/functions/leaders-api/model-review.js';
import { columnKind } from '../../../supabase/functions/leaders-api/doc-quality.js';

const showVal = (v) => (Array.isArray(v) ? `جدول (${v.length} صفوف)` : v && typeof v === 'object' ? Object.values(v).filter(Boolean).join(' · ') : String(v ?? ''));

export function AnswerVal({ field, value }) {
  const t = readerTable(field, value, columnKind);
  if (!t) return showVal(value) || '·';
  if (!t.rows.length) return '·';
  return (
    <div className="mtable-wrap"><table className="mtable">
      <thead><tr><th>#</th>{t.head.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
      <tbody>{t.rows.map((r, ri) => <tr key={ri}><td className="mt-n">{ri + 1}</td>{r.map((c, ci) => <td key={ci}>{c || '·'}</td>)}</tr>)}</tbody>
    </table></div>
  );
}

/** الإجابات كاملة بترتيب حقول النموذج */
export function ModelAnswers({ fields = [], answers = {} }) {
  if (!fields.length) return <p className="muted small">لا حقول معرّفة لهذا النموذج.</p>;
  return <dl className="adv-answers">{fields.map((fl) => <React.Fragment key={fl.key}><dt>{fl.label || fl.key}</dt><dd><AnswerVal field={fl} value={answers?.[fl.key]} /></dd></React.Fragment>)}</dl>;
}
