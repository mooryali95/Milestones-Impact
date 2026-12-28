// موضوع في بنك «كاتون»: عدد جمله، وما ينقصه مكتوبًا، وفعله الظاهر، وجمله تحته حين تُفتح
import React from 'react';
import { KATON_KEY_AR, KATON_QUESTION_AR } from '../../../supabase/functions/leaders-api/logic.js';
import { gap, sentencesOf, stancesLine, topicLine, verdictsLine } from '../katon-view.js';

function Sentences({ t, stances, canWrite, boxRef, onSent }) {
  const list = sentencesOf(t);
  return (
    <div className="kt-sents" ref={boxRef} tabIndex={-1} role="group" aria-label={`جمل «${t.title_ar}»`}>
      {list.length ? (
        <ol>
          {list.map((s) => {
            const judged = s.answers > 0 && verdictsLine(s.distribution), marks = s.answers > 0 && stancesLine(s.distribution, stances);
            return (
              <li key={s.id}>
                <p className="stg-m">{KATON_QUESTION_AR[s.question]} <span className={s.key === 'false' ? 'is-false' : s.key === 'true' ? 'is-true' : undefined}>{KATON_KEY_AR[s.key]}</span></p>
                <div>
                  <p className="kt-w">{s.text_ar}</p>
                  {judged && <p className="stg-m">{judged}</p>}
                  {marks && <p className="stg-m">مواقفهم: {marks}</p>}
                </div>
                {canWrite && <button type="button" className="stg-act quiet" aria-label={`تحرير الجملة: ${s.text_ar}`} onClick={() => onSent(t, s)}>تحرير</button>}
              </li>
            );
          })}
        </ol>
      ) : <p className="stg-m">لا جمل في هذا الموضوع بعد.</p>}
      {canWrite && <button type="button" className="stg-act" onClick={() => onSent(t)}>أضف جملة</button>}
    </div>
  );
}

export default function KatonTopic({ t, open, stances, canWrite, boxRef, onToggle, onEdit, onPublish, onComplete, onSent }) {
  const live = t.status === 'published', off = t.status === 'archived', lack = gap(t);
  const name = `kt-n-${t.id}`, sub = topicLine(t);
  // ما يمنعه نقص جمله: زر واحد يفتحها ويخفيها، لا زران للشيء نفسه
  // أزرار الصفوف بأسمائها القصيرة، واسم الموضوع وصفًا لها فلا تتشابه على قارئ الشاشة
  const act = (label, onClick, quiet, more) => <button type="button" className={`stg-act${quiet ? ' quiet' : ''}`} aria-describedby={name} onClick={onClick} {...more}>{label}</button>;
  return (
    <li data-topic={t.id}>
      <p className="stg-v kt-num"><span className="kt-lab">الجمل </span>{sentencesOf(t).length}</p>
      <div className="kt-t">
        <h2 className="stg-n" id={name}>{t.title_ar}</h2>
        {sub && <p className="stg-m">{sub}</p>}
        {t.issues?.length > 0 && <ul className="kt-lack" aria-label="ما ينقصه قبل النشر">{t.issues.map((i) => <li key={i}>{i}</li>)}</ul>}
      </div>
      <div className="kt-acts">
        {!(canWrite && !live && lack) && act(open ? 'إخفاء الجمل' : 'الجمل', onToggle, true, { 'aria-expanded': open })}
        {canWrite && act('تحرير', () => onEdit(t), true)}
        {canWrite && live && act('إيقاف', () => onPublish(t, 'draft'), true)}
        {canWrite && !live && (lack ? act(open ? 'إخفاء الجمل' : lack === 'short' ? 'أكمل الجمل' : 'عدّل الجمل', open ? onToggle : () => onComplete(t), off || open, { 'aria-expanded': open }) : act('نشر', () => onPublish(t, 'published'), off))}
        {canWrite && off && act('أعده مسودة', () => onPublish(t, 'draft'))}
      </div>
      {open && <Sentences t={t} stances={stances} canWrite={canWrite} boxRef={boxRef} onSent={onSent} />}
    </li>
  );
}
