// ════════════════════════════════════════════════════════════════
// قارئ إجابات النموذج المسلّم: مصدر واحد لـ«للقراءة» في البوابة ولملف المشارك (M4)
// ════════════════════════════════════════════════════════════════
// الحقول بتعريفها من النموذج، والجدول جدول بأعمدته (readerTable، H8) والمبالغ بفواصل (fmtNum). لا قص صامت:
// النص الطويل يظهر كاملًا، وما لا إجابة له «لم يُكتب» صراحة (NOT_WRITTEN_AR، ملاحظة الخبير N3) لا «·»، والحقل الاختياري
// يُقال إنه اختياري لم يُكتب، فلا يبدو للخبير نقصًا (البند 2 من ملاحظات المالك على لوحة الخبير، 2026-12-11).
// والحقول تصل من الخادم كما سُئل عنها المشارك نفسه (fieldsAsAsked)، فلا يظهر حقل لم يُسأل عنه.
import React from 'react';
import { readerTable } from '../../../supabase/functions/leaders-api/model-review.js';
import { columnKind } from '../../../supabase/functions/leaders-api/doc-quality.js';
import { NOT_WRITTEN_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { cardWeekDatesAr, isSendRequired } from '../../../supabase/functions/leaders-api/card-checks.js';

const showVal = (v) => (Array.isArray(v) ? `جدول (${v.length} صفوف)` : v && typeof v === 'object' ? Object.values(v).filter(Boolean).join(' · ') : String(v ?? ''));

// اختياري في تعريفه (required: false)، أو «تعمّق إن شئت» للتأسيسي (deepen_after). المطلوب الفارغ «لم يُكتب» بصوت خافت
export const OPTIONAL_EMPTY_AR = 'اختياري، لم يُكتب';
// والمطلوب للإرسال في البطاقة (isSendRequired، N6) ليس اختياريًا للخبير وإن كُتب مسودة اختياريًا
export const isOptionalField = (f) => !!f && !isSendRequired(f) && (f.required === false || f.deepen === true || typeof f.deepen_after === 'string');
const notWritten = <span className="muted">{NOT_WRITTEN_AR}</span>;
const empty = (field) => (isOptionalField(field) ? <span className="muted">{OPTIONAL_EMPTY_AR}</span> : notWritten);

// التاريخ الحقيقي بجانب الأسبوع من بداية الدفعة (N8)، خافتًا، ولا شيء بلا بداية معروفة
const WeekDate = ({ v, start }) => { const t = start ? cardWeekDatesAr(v, start) : null; return t ? <small className="muted" data-testid="answer-week-date"> ({t})</small> : null; };
const DATE_KEYS = ['start', 'end'];
// عمود التاريخ في الجدول بموضعه الظاهر (cols_view كما يرسمه readerTable)
const dateCol = (f, ci) => { const view = Array.isArray(f?.cols_view) ? f.cols_view : (f?.columns || []).map((_, i) => i); return columnKind(f?.columns?.[view[ci]]) === 'date'; };

export function AnswerVal({ field, value, cohortStart = null }) {
  const t = readerTable(field, value, columnKind);
  if (!t) {
    const txt = showVal(value);
    if (!txt) return empty(field);
    return cohortStart && DATE_KEYS.includes(field?.key) ? <>{txt}<WeekDate v={txt} start={cohortStart} /></> : txt;
  }
  if (!t.rows.length) return empty(field);
  return (
    <div className="mtable-wrap"><table className="mtable">
      <thead><tr><th>#</th>{t.head.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
      <tbody>{t.rows.map((r, ri) => <tr key={ri}><td className="mt-n">{ri + 1}</td>{r.map((c, ci) => <td key={ci}>{c || notWritten}{c && cohortStart && dateCol(field, ci) && <WeekDate v={c} start={cohortStart} />}</td>)}</tr>)}</tbody>
    </table></div>
  );
}

/** الإجابات كاملة بترتيب حقول النموذج */
export function ModelAnswers({ fields = [], answers = {}, cohortStart = null }) {
  if (!fields.length) return <p className="muted small">لا حقول معرّفة لهذا النموذج.</p>;
  return <dl className="adv-answers">{fields.map((fl) => <React.Fragment key={fl.key}><dt>{fl.label || fl.key}</dt><dd><AnswerVal field={fl} value={answers?.[fl.key]} cohortStart={cohortStart} /></dd></React.Fragment>)}</dl>;
}
