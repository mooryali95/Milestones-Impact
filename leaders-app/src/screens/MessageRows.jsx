// ════════════════════════════════════════════════════════════════
// رسائل المشارك أسطرًا (تصور «شكل يناسب كل صفحة»، المرحلة 4د)
// ════════════════════════════════════════════════════════════════
// ما ينتظره أولًا وزر فعله، ثم بقية الرسائل سطرًا سطرًا تُفتح في مكانها، ثم خلاصة الأسبوع وتفضيلات البريد مطويتين.
// كل رسالة مرة واحدة: ما ينتظره لا يتكرر في القائمة. البيانات والحفظ في MessageCenter.jsx.
import React, { useRef, useState } from 'react';
import { countAr, MAIL_CATEGORIES } from '../../../supabase/functions/leaders-api/labels.js';
import { groupMessages } from '../../../supabase/functions/_shared/message-brief.js';
import { Row, Said, StepHead } from '../step.jsx';
import ConsultRow from './ConsultRow.jsx';
import { contentOf, Count, MessageBody, metaLine, PrefList, when } from './message-parts.jsx';

const UNREAD = (n) => countAr(n, 'رسالة واحدة غير مقروءة', 'رسالتان غير مقروءتين', 'رسائل غير مقروءة', 'رسالة غير مقروءة');
const MUTED = (n) => (n ? `أوقفت ${countAr(n, 'نوعًا واحدًا', 'نوعين', 'أنواع', 'نوعًا')}` : 'كل الأنواع');
const FIRST = 10;   // الأقدم في زر تحتها

function Line({ m, T, onRead }) {
  const { body, action } = contentOf(m);
  const opens = !!(body || action);
  const read = () => { if (!m.read_at) onRead(m.ids); };
  const head = (
    <span className="msg-line">
      <span>{!m.read_at && <span className="sr-only">{T.unread}: </span>}<b>{m.title}</b><Count n={m.count} T={T} /></span>
      <small>{metaLine([MAIL_CATEGORIES[m.category]?.label, when(m.created_at), m.resolved_at && T.resolved, !opens && !m.emailed && T.muted])}</small>
    </span>
  );
  return (
    <li className={`msg-row${m.read_at ? '' : ' unread'}`} data-testid="msg-item" tabIndex={-1}>
      {opens ? (
        <details onToggle={(e) => { if (e.currentTarget.open) read(); }}>
          <summary>{head}</summary>
          <div className="stp-body">
            <MessageBody m={m} T={T} onOpen={read} full />
            {!m.emailed && <p className="small muted">{T.muted}</p>}
          </div>
        </details>
      ) : <div className="msg-flat">{head}{!m.read_at && <button type="button" className="link small" onClick={read}>{T.markRead}</button>}</div>}
    </li>
  );
}

export default function MessageRows({ T, d, waiting, due, actionAnchor, onAction, onRead, onToggle, busy, note, prefNote, prefsRef, focus, onBack, backLabel }) {
  const [all, setAll] = useState(false);
  const title = useRef(null);
  const list = useRef(null);
  const ids = new Set(waiting.map((m) => m.id));
  const now = groupMessages(waiting);
  const rest = groupMessages(d.items.filter((m) => !ids.has(m.id)));
  const shown = all ? rest : rest.slice(0, FIRST);
  const older = rest.slice(FIRST);
  const olderNew = older.filter((m) => !m.read_at).length;
  const DG = T.digest;
  const showAll = () => { setAll(true); requestAnimationFrame(() => { const li = list.current?.children[FIRST]; (li?.querySelector('summary, button') || li)?.focus(); }); };
  return (
    <div className="page stp msgs">
      <StepHead main title={T.tab} titleRef={title}>
        {d.unread > 0 && <p className="msg-count">{UNREAD(d.unread)}. <button type="button" className="link" onClick={() => { onRead(null); title.current?.focus(); }}>{T.markAll}</button></p>}
      </StepHead>
      {note}
      {now.length > 0 && (
        <section className="stp-now msg-wait" aria-labelledby="msgs-wait-h">
          <h2 id="msgs-wait-h">{T.waiting}</h2>
          <ul role="list">
            {now.map((m, k) => {
              const anchor = actionAnchor?.(m.ref);
              const read = () => { if (!m.read_at) onRead(m.ids); };
              return (
                <li key={m.id} className={m.read_at ? undefined : 'unread'} data-testid="msg-wait">
                  <h3>{!m.read_at && <span className="sr-only">{T.unread}: </span>}{m.title}<Count n={m.count} T={T} /></h3>
                  <p className={`stp-note${Date.parse(m.action_until) < Date.now() ? ' bad' : ''}`}>{due(m.action_until)}</p>
                  <MessageBody m={m} T={T} onOpen={read} quiet={!!(anchor && T.waitingGo)} />
                  {anchor && T.waitingGo && <div className="stp-do"><a className={`btn ${k ? 'ghost' : 'gold'}`} href={`${location.pathname}#${anchor}`} aria-label={`${T.waitingGo}: ${m.title}`}
                    onClick={(e) => { read(); if (onAction) { e.preventDefault(); onAction(anchor); } }}>{T.waitingGo}</a></div>}
                  <p className="small muted">{metaLine([MAIL_CATEGORIES[m.category]?.label, `وصلتك ${when(m.created_at)}`, !m.emailed && T.muted])}{!m.read_at && <> <button type="button" className="link" onClick={read}>{T.markRead}</button></>}</p>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {rest.length > 0 ? (
        <section className="msg-rest" aria-labelledby="msgs-h">
          <h2 id="msgs-h" className={now.length ? undefined : 'sr-only'}>{now.length ? 'بقية الرسائل' : 'كل الرسائل'}</h2>
          <ul role="list" ref={list}>{shown.map((m) => <Line key={m.id} m={m} T={T} onRead={onRead} />)}</ul>
          {!all && older.length > 0 && <button type="button" className="link msg-older" onClick={showAll}>{olderNew === older.length ? `الأقدم: ${UNREAD(olderNew)}` : `الأقدم: ${countAr(older.length, 'رسالة واحدة', 'رسالتان', 'رسائل', 'رسالة')}${olderNew ? `، منها ${UNREAD(olderNew)}` : ''}`}</button>}
        </section>
      ) : !now.length && <p className="stp-now muted">{T.empty}</p>}
      <div className="stp-rows">
        {d.digest?.lines?.length > 0 && (
          <Row id="digest" title={DG.title} value={d.digest.fresh ? DG.fresh : null} data-testid="journey-digest">
            <p className="small muted">{DG.lead}</p>
            <ul className="msg-digest" role="list">
              {d.digest.lines.map((l) => (
                <li key={l.title}>
                  <span>{l.unread > 0 ? <b>{l.title}</b> : l.title}{l.unread > 0 && <span className="sr-only"> ({DG.fresh})</span>}</span>
                  {l.count > 1 && <small aria-label={`${l.count} ${DG.times}`}>×{l.count}</small>}
                </li>
              ))}
              {d.digest.more > 0 && <li className="small muted">{DG.others} ({d.digest.more})</li>}
            </ul>
          </Row>
        )}
        <div ref={prefsRef} id="prefs">
          <Row id="prefs" title={T.prefs} open={!!focus} value={MUTED(d.categories.filter((c) => !c.locked && d.muted.includes(c.key)).length)}>
            <p className="small muted">{T.prefsLead}</p>
            <PrefList d={d} T={T} focus={focus} busy={busy} onToggle={onToggle} />
            <Said note={prefNote} />
          </Row>
        </div>
        <ConsultRow from="messages" />
      </div>
      {onBack && <div className="e-side"><button type="button" className="link" onClick={onBack}>{backLabel}</button></div>}
    </div>
  );
}
