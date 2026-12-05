// ════════════════════════════════════════════════════════════════
// مكوّن المقارنة الواحد على مستوى الكلمة (تقرير خبراء الوثيقة، المرحلة 4)
// ════════════════════════════════════════════════════════════════
// بدل فقرتي «قبل:» و«بعد:» النصيتين: سطر واحد بالمحذوف مشطوبًا على أحمر خفيف والمضاف مسطّرًا على ذهبي خفيف، كما في
// اقتراحات المستندات ومراجعة الشفرة. والنصان كاملان خلف زر لمن يريدهما. يخدم الخبير (ما تغيّر، ومقارنة النسخ، وطلب تحديث
// الجوهر) والإدارة (الجداول نفسها) بالمنطق نفسه في word-diff.js، ولا يحسب شيئًا غير الفرق على نص valueText.
import React, { useMemo, useState } from 'react';
import { diffCounts, diffCountsAr, FIELD_DIFF_AR as T, wordDiff } from '../../supabase/functions/leaders-api/word-diff.js';

/**
 * @param {{ before: string, after: string, labels?: { before?: string, after?: string }, link?: string, muted?: string }} p
 *   before وafter نصان (valueText). labels: «قبل/بعد» أو «المعتمد/المقترح». link وmuted أصناف التطبيق (القادة أو الإدارة)
 */
export default function FieldDiff({ before, after, labels = {}, link = 'link small', muted = 'muted' }) {
  const [both, setBoth] = useState(false);
  const a = String(before ?? ''); const b = String(after ?? '');
  const parts = useMemo(() => wordDiff(a, b), [a, b]);
  const n = diffCounts(parts);
  const lb = { before: labels.before || T.before, after: labels.after || T.after };
  return (
    <div className="fd" data-testid="field-diff">
      {both ? (
        <div className="fd-both">
          <p><b className={`fd-k ${muted}`}>{lb.before}</b> <span className="fd-txt">{a || T.empty}</span></p>
          <p><b className={`fd-k ${muted}`}>{lb.after}</b> <span className="fd-txt">{b || T.empty}</span></p>
        </div>
      ) : (
        <p className="fd-line fd-txt">
          {!a && !b ? <span className={muted}>{T.empty}</span> : parts.map((x, i) => (x.t === 'same' ? <span key={i}>{x.s}</span>
            : x.t === 'del' ? <del key={i}><span className="sr-only">{T.del}: </span>{x.s}</del>
              : <ins key={i}><span className="sr-only">{T.ins}: </span>{x.s}</ins>))}
        </p>
      )}
      <p className={`fd-foot ${muted}`}>
        <span>{diffCountsAr(n)}</span>
        {' · '}<button type="button" className={link} aria-pressed={both} onClick={() => setBoth((v) => !v)}>{both ? T.redline : T.both}</button>
      </p>
    </div>
  );
}
