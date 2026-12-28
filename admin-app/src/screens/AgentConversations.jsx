// ════════════════════════════════════════════════════════════════
// لسان «المحادثات» في مساعد الموقع: أسطر المحادثات بتصفيتها وصفحاتها، ونص المحادثة بنافذته
// ════════════════════════════════════════════════════════════════
// الاسم والبريد لمن طلب التواصل وحده، وغيره «زائر» بمعرّف قصير. وفتح النص يُسجَّل في الخادم، والنافذة تقول ذلك أولًا.
import React, { useCallback, useEffect, useState } from 'react';
import { countAr } from '../../../supabase/functions/leaders-api/labels.js';
import { convSummary, short, systemLine, usd } from '../agent-admin.js';
import { normConversations, normTranscript } from '../agent-data.js';
import { convMeta, convStatus, dayOf, localeAr, modelCalls, pageAr, withList } from '../agent-view.js';
import { Dlg } from '../Daily.jsx';
import { dateTime, riyadhTime } from '../dates.js';
import { Pager, Spinner } from '../ui.jsx';
import { A, Mail, ReadError } from './AgentParts.jsx';

const dayInput = (ms) => new Date(ms + 3 * 36e5).toISOString().slice(0, 10);
// المدة نفسها التي يُعدّ بها رقم اللسان وأرقام «الحالة»: اليوم وما قبله حتى ثلاثين
export const monthFilter = (now = Date.now()) => ({ from: dayInput(now - 29 * 864e5), to: dayInput(now), who: 'all', page: 1 });
export const readConversations = (f, who = f.who, page = f.page) => A('admin.agent-conversations', { from: `${f.from}T00:00:00+03:00`, to: `${f.to}T23:59:59+03:00`, who, page }, withList(normConversations, 'rows', 'وصل الرد بلا محادثات'));
const WHO = [['all', 'الكل'], ['contact', 'طلبوا التواصل'], ['visitor', 'زوار']];

export function Transcript({ id, onClose }) {
  const [d, setD] = useState(null);
  const read = useCallback(() => { setD(null); A('admin.agent-transcript', { id }, normTranscript).then(setD); }, [id]);
  useEffect(() => { read(); }, [read]);
  return (
    <Dlg wide className="ags-dlg" title={<>محادثة <bdi>#{short(id)}</bdi></>} sub="فتح المحادثة يُسجَّل في سجل التدقيق." onClose={onClose} foot={<button type="button" className="dy-txt" onClick={onClose}>إغلاق</button>}>
      {!d ? <Spinner /> : !d.success ? <ReadError message={d.message} onRetry={read} /> : !d.messages.length ? <p className="ags-nil">لا رسائل في هذه المحادثة.</p> : (
        <ol className="ags-msgs">
          {d.messages.map((m, i) => (m.role === 'system' ? <li key={i} className="is-system">{systemLine(m.body)}</li> : (
            <li key={i} className={`is-${m.role}`}>
              <b>{m.role === 'visitor' ? 'الزائر' : m.role === 'canned' ? 'جواب جاهز' : 'المساعد'}</b>
              <div>
                <p>{m.body}</p>
                {m.role === 'agent' && m.tokens && <small>دخل {m.tokens.input}، من الذاكرة {m.tokens.cache_read}، خرج {m.tokens.output}، {usd(m.cost_micros)}</small>}
                {m.role === 'canned' && <small>بلا تكلفة</small>}
              </div>
            </li>
          )))}
        </ol>
      )}
    </Dlg>
  );
}

// brief: صف «الحالة» بلا بريد ولا تكلفة. وإلا فكل ما في السجل
export function ConvRows({ rows, onOpen, brief = false, label }) {
  return (
    <ul className={`stg-rows ags-conv${brief ? '' : ' is-full'}`} aria-label={label}>
      {rows.map((r) => (
        <li key={r.id}>
          <p className="stg-n">
            <button type="button" className="stg-open" onClick={() => onOpen(r.id)}>{r.contact ? r.name : r.label}{!r.contact && <> <bdi className={brief ? 'sr-only' : 'ags-id'}>#{r.short_id}</bdi></>}{!brief && r.contact && r.email && <> <Mail className="ags-mail">{r.email}</Mail></>}</button>
            <small title={r.product || undefined}>{pageAr(r.product)}{!brief && `، ${localeAr(r.locale)}`}</small>
          </p>
          <p>{convStatus(r.status)}<small>{convMeta(r)}</small></p>
          {!brief && <p>{usd(r.cost_micros)}<small>{modelCalls(r.model_calls)}</small></p>}
          <p className="ags-at" title={dateTime(r.created_at)}>{dayOf(r.created_at)}{!brief && <small>{riyadhTime(r.created_at)}</small>}</p>
        </li>
      ))}
    </ul>
  );
}

export default function ConversationsTab({ f, setF, onOpen }) {
  const [d, setD] = useState(null);
  const [contacts, setContacts] = useState(null);
  const [again, setAgain] = useState(0);
  const badRange = !!f.from && !!f.to && f.from > f.to;
  const noDate = !f.from || !f.to;
  useEffect(() => {
    if (badRange || noDate) return undefined;
    let live = true;
    setD(null); setContacts(null);
    readConversations(f).then(async (r) => {
      if (!live) return;
      setD(r);
      if (!r.success || f.who !== 'all') return;
      const c = await readConversations(f, 'contact', 1);
      if (live && c.success) setContacts(c.total);
    });
    return () => { live = false; };
  }, [f, again, badRange, noDate]);
  const pages = d?.success ? Math.max(1, Math.ceil(d.total / d.per_page)) : 1;
  const lead = !d?.success || badRange || noDate ? 'المحادثات' : f.who === 'all' ? convSummary({ total: d.total, contacts }).text
    : d.total ? `${countAr(d.total, 'محادثة واحدة', 'محادثتان', 'محادثات', 'محادثة')} ${f.who === 'contact' ? 'لمن طلب التواصل' : 'لزوار بلا تواصل'}` : 'لا محادثات في المدة';
  return (
    <>
      <div role="status"><h2 className="ags-lead">{lead}</h2></div>
      <div className="ags-filters" role="group" aria-label="فلاتر المحادثات">
        <div className="ags-pick" role="radiogroup" aria-label="نوع المحادثة">
          {WHO.map(([k, t]) => <button key={k} type="button" role="radio" aria-checked={f.who === k} onClick={() => setF({ ...f, who: k, page: 1 })}>{t}</button>)}
        </div>
        <label>من<input type="date" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value, page: 1 })} /></label>
        <label>إلى<input type="date" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value, page: 1 })} /></label>
      </div>
      {badRange ? <p className="ags-err" role="alert">تاريخ «من» بعد تاريخ «إلى». صحّح المدة.</p> : noDate ? <p className="ags-err" role="alert">اختر تاريخي المدة.</p> : !d ? <Spinner /> : !d.success ? <ReadError message={d.message} onRetry={() => setAgain((n) => n + 1)} />
        : !d.rows.length ? <p className="ags-nil">غيّر المدة أو نوع المحادثة.</p> : (
          <>
            <ConvRows rows={d.rows} onOpen={onOpen} label="المحادثات" />
            <Pager page={f.page} pages={pages} onPage={(page) => setF({ ...f, page })} />
          </>
        )}
    </>
  );
}
