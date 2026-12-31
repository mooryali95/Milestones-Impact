// ════════════════════════════════════════════════════════════════
// الرسائل أسطرًا: للمشارك في كل شاشة (تصور «شكل يناسب كل صفحة»، المرحلة 4د)، وللخبير على الهاتف
// ════════════════════════════════════════════════════════════════
// ما ينتظره أولًا وزر فعله، ثم بقية الرسائل سطرًا سطرًا تُفتح في مكانها، ثم خلاصة الأسبوع وتفضيلات البريد مطويتين.
// كل رسالة مرة واحدة: ما ينتظره لا يتكرر في القائمة. البيانات والحفظ في MessageCenter.jsx.
// onDone (الخبير): «تم» لكل بند ينتظره، وما أُنجز في سطر وحده، وdelivery سطر بريد ما ينتظر قراره
import React, { useRef, useState } from 'react';
import { countAr, MAIL_CATEGORIES } from '../../../supabase/functions/leaders-api/labels.js';
import { groupMessages } from '../../../supabase/functions/_shared/message-brief.js';
import { Row, Said, StepHead } from '../step.jsx';
import ConsultRow from './ConsultRow.jsx';
import { contentOf, Count, MessageBody, metaLine, PrefList, when } from './message-parts.jsx';

const UNREAD = (n) => countAr(n, 'رسالة واحدة غير مقروءة', 'رسالتان غير مقروءتين', 'رسائل غير مقروءة', 'رسالة غير مقروءة');
const MUTED = (n) => (n ? `أوقفت ${countAr(n, 'نوعًا واحدًا', 'نوعين', 'أنواع', 'نوعًا')}` : 'كل الأنواع');
const FIRST = 10;   // الأقدم في زر تحتها
const FIRST_WAIT = 5;   // للخبير: ما ينتظره قد يطول، وبقيته في زر تحته
const MSGS = (n) => countAr(n, 'رسالة واحدة', 'رسالتان', 'رسائل', 'رسالة');

function Line({ m, T, onRead, off }) {
  const { body, action } = contentOf(m);
  const opens = !!(body || action);
  const read = () => { if (!m.read_at) onRead(m.ids); };
  const head = (
    <span className="msg-line">
      <span>{!m.read_at && <span className="sr-only">{T.unread}: </span>}<b>{m.title}</b><Count n={m.count} T={T} /></span>
      <small>{metaLine([MAIL_CATEGORIES[m.category]?.label, when(m.created_at), m.resolved_at && T.resolved, !opens && off(m) && T.muted])}</small>
    </span>
  );
  return (
    <li className={`msg-row${m.read_at ? '' : ' unread'}`} data-testid="msg-item" tabIndex={-1}>
      {opens ? (
        <details onToggle={(e) => { if (e.currentTarget.open) read(); }}>
          <summary>{head}</summary>
          <div className="stp-body">
            <MessageBody m={m} T={T} onOpen={read} full />
            {off(m) && <p className="small muted">{T.muted}</p>}
          </div>
        </details>
      ) : <div className="msg-flat">{head}{!m.read_at && <button type="button" className="link small" onClick={read}>{T.markRead}</button>}</div>}
    </li>
  );
}

const focusItem = (list, k) => requestAnimationFrame(() => { const li = list.current?.children[k]; (li?.querySelector('summary, a, button') || li)?.focus(); });

/** رسائل سطرًا سطرًا، والأقدم في زر تحتها */
function Lines({ items, T, onRead, off }) {
  const [all, setAll] = useState(false);
  const list = useRef(null);
  const older = items.slice(FIRST);
  const olderNew = older.filter((m) => !m.read_at).length;
  return (
    <>
      <ul role="list" ref={list}>{(all ? items : items.slice(0, FIRST)).map((m) => <Line key={m.id} m={m} T={T} onRead={onRead} off={off} />)}</ul>
      {!all && older.length > 0 && <button type="button" className="link msg-older" onClick={() => { setAll(true); focusItem(list, FIRST); }}>{olderNew === older.length ? `الأقدم: ${UNREAD(olderNew)}` : `الأقدم: ${MSGS(older.length)}${olderNew ? `، منها ${UNREAD(olderNew)}` : ''}`}</button>}
    </>
  );
}

export default function MessageRows({ T, d, waiting, due, actionAnchor, onAction, onRead, onToggle, onDone = null, delivery = null, busy, note, prefNote, prefsRef, focus, onBack, backLabel }) {
  const [allNow, setAllNow] = useState(false);
  const title = useRef(null);
  const waitList = useRef(null);
  const waitHead = useRef(null);
  const ids = new Set(waiting.map((m) => m.id));
  const every = groupMessages(waiting);
  const now = onDone && !allNow ? every.slice(0, FIRST_WAIT) : every;
  const rest = groupMessages(d.items.filter((m) => !ids.has(m.id) && !(onDone && m.resolved_at)));
  const done = onDone ? groupMessages(d.items.filter((m) => m.resolved_at)) : [];
  const doneNew = done.filter((m) => !m.read_at).length;
  // بريد الخبير قد يكون مؤجلًا إلى رسالته المجمّعة، فلا يُقال «لا تصلك بالبريد» إلا لما أوقف نوعه
  const off = (m) => !m.emailed && (!onDone || d.muted.includes(m.category));
  const DG = T.digest;
  // البند يخرج من مكانه، فالتركيز إلى عنوان ما بقي بلا قفزة في الصفحة
  const finish = (m) => { onDone(m.ids || [m.id]); requestAnimationFrame(() => (waitHead.current || title.current)?.focus({ preventScroll: true })); };
  return (
    <div className={`page stp msgs${onDone ? ' msgs-xp' : ''}`}>
      <StepHead main title={T.tab} titleRef={title}>
        {d.unread > 0 && <p className="msg-count">{UNREAD(d.unread)}. <button type="button" className="link" onClick={() => { onRead(null); title.current?.focus(); }}>{T.markAll}</button></p>}
      </StepHead>
      {note}
      {now.length > 0 && (
        <section className="stp-now msg-wait" aria-labelledby="msgs-wait-h">
          <h2 id="msgs-wait-h" ref={waitHead} tabIndex={onDone ? -1 : undefined}>{T.waiting}{onDone && every.length > 1 && ` (${every.length})`}</h2>
          <ul role="list" ref={waitList}>
            {now.map((m, k) => {
              const anchor = actionAnchor?.(m.ref);
              const read = () => { if (!m.read_at) onRead(m.ids); };
              return (
                <li key={m.id} className={m.read_at ? undefined : 'unread'} data-testid="msg-wait">
                  <h3>{!m.read_at && <span className="sr-only">{T.unread}: </span>}{m.title}<Count n={m.count} T={T} /></h3>
                  <p className={`stp-note${Date.parse(m.action_until) < Date.now() ? ' bad' : ''}`}>{due(m.action_until)}</p>
                  <MessageBody m={m} T={T} onOpen={read} quiet={!!(anchor && T.waitingGo)} />
                  {((anchor && T.waitingGo) || onDone) && (
                    <div className={`stp-do${onDone ? ' msg-do' : ''}`}>
                      {anchor && T.waitingGo && <a className={`btn ${k ? 'ghost' : 'gold'}`} href={`${location.pathname}#${anchor}`} aria-label={`${T.waitingGo}: ${m.title}`}
                        onClick={(e) => { read(); if (onAction) { e.preventDefault(); onAction(anchor); } }}>{T.waitingGo}</a>}
                      {onDone && <button type="button" className="btn ghost" aria-label={`${T.markDone}: ${m.title}`} onClick={() => finish(m)}>{T.markDone}</button>}
                    </div>
                  )}
                  <p className="small muted">{metaLine([MAIL_CATEGORIES[m.category]?.label, `وصلتك ${when(m.created_at)}`, off(m) && T.muted])}{!onDone && !m.read_at && <> <button type="button" className="link" onClick={read}>{T.markRead}</button></>}</p>
                </li>
              );
            })}
          </ul>
          {every.length > now.length && <button type="button" className="link msg-older" onClick={() => { setAllNow(true); focusItem(waitList, FIRST_WAIT); }}>{`بقية ما ينتظرك: ${MSGS(every.length - now.length)}`}</button>}
        </section>
      )}
      {onDone && !now.length && d.items.length > 0 && <p className="stp-now muted">{T.actionEmpty}</p>}
      {rest.length > 0 ? (
        <section className="msg-rest" aria-labelledby="msgs-h">
          <h2 id="msgs-h" className={now.length ? undefined : 'sr-only'}>{now.length || done.length ? 'بقية الرسائل' : 'كل الرسائل'}</h2>
          <Lines items={rest} T={T} onRead={onRead} off={off} />
        </section>
      ) : !now.length && !(onDone && d.items.length) && <p className="stp-now muted">{T.empty}</p>}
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
        {done.length > 0 && <Row id="done" title={T.views.done} value={!doneNew ? String(done.length) : doneNew === done.length ? UNREAD(doneNew) : `${done.length}، منها ${UNREAD(doneNew)}`}><Lines items={done} T={T} onRead={onRead} off={off} /></Row>}
        {delivery}
        <div ref={prefsRef} id="prefs">
          <Row id="prefs" title={T.prefs} open={!!focus} value={MUTED(d.categories.filter((c) => !c.locked && d.muted.includes(c.key)).length)}>
            <p className="small muted">{T.prefsLead}</p>
            <PrefList d={d} T={T} focus={focus} busy={busy} onToggle={onToggle} near={onDone ? prefNote : undefined} />
            {!onDone && <Said note={prefNote} />}
          </Row>
        </div>
        {!onDone && <ConsultRow from="messages" />}
      </div>
      {onBack && <div className="e-side"><button type="button" className="link" onClick={onBack}>{backLabel}</button></div>}
    </div>
  );
}
