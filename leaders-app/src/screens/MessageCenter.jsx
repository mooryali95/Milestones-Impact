// ════════════════════════════════════════════════════════════════
// مركز الرسائل المشترك: صندوق ما أرسلناه (وصل بالبريد أو كُتم) وما يصل بالبريد لكل فئة، للمشارك والخبير والمنسق
// ════════════════════════════════════════════════════════════════
// المكوّن واحد والبيانات من إجراءات صاحبه (messages.ts): المشارك me.messages، والخبير xp.messages، والمنسق
// coord.mail-prefs (تفضيلات وحدها، inbox=false). الخادم يحدد صاحب المركز من الجلسة، فلا معرّف يُرسل من هنا.
// الفئات ونصوصها من MAIL_CATEGORIES وMESSAGES_TEXT في labels.js. رابط ذيل البريد يفتحه: ?tab=messages&prefs=<الفئة>
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MAIL_CATEGORIES, MESSAGES_TEXT } from '../../../supabase/functions/leaders-api/labels.js';
import { DQ_UI } from '../../../supabase/functions/leaders-api/decision-queue.js';
import { groupMessages } from '../../../supabase/functions/_shared/message-brief.js';
import { Empty, ErrorBox, Notice, Skel, useNotice } from '../ui.jsx';
import { Count, MessageBody, metaLine, Near, PrefList, when } from './message-parts.jsx';
import MessageRows from './MessageRows.jsx';
import { Row } from '../step.jsx';
import { usePhone } from '../xp-sheet.js';

export { metaLine };
const HOURS = Array.from({ length: 24 }, (_, h) => h);
// ردّ منقوص لا يُسقط المركز: كل قائمة يقرؤها العرض تبدأ فارغة إن غابت
export const withDefaults = (r) => ({
  ...r, items: r.items || [], muted: r.muted || [], categories: r.categories || [], unread: r.unread || 0,
  ...(r.delivery ? { delivery: { ...r.delivery, modes: r.delivery.modes || [], digests: r.delivery.digests || [] } } : {}),
});
const hourAr = (h) => `${String(h).padStart(2, '0')}:00`;

// كيف يصل بريد ما ينتظر القرار (طابور القرار، المرحلة ب): للخبير الذي فُعّل له الطابور وحده (delivery.active من الخادم).
// الخيارات وأسماؤها من الخادم (deliveryView)، والحفظ بالإجراء نفسه (xp.mail-prefs بالحقل delivery)
// row: داخل سطر يحمل العنوان (الهاتف)
function Delivery({ v, busy, onSave, note, row = false }) {
  return (
    <section id="delivery" className={`${row ? '' : 'card '}stack msgs-delivery`} aria-labelledby={row ? undefined : 'dq-h'} data-testid="decision-delivery">
      {!row && <h2 id="dq-h">{DQ_UI.title}</h2>}
      <p className="small muted">{DQ_UI.lead}</p>
      <fieldset className="stack" disabled={busy}>
        <legend><b>{DQ_UI.mode}</b> <Near note={note} at="mode" /></legend>
        {v.modes.map((m) => (
          <label key={m.key} className="row msgs-pref">
            <input type="radio" name="dq-mode" value={m.key} checked={v.mode === m.key} onChange={() => onSave({ mode: m.key })} />
            <span className="grow"><b>{m.label}</b>{m.hint && <span className="small muted" style={{ display: 'block' }}>{m.hint}</span>}</span>
          </label>
        ))}
      </fieldset>
      <fieldset className="stack" disabled={busy}>
        <legend><b>{DQ_UI.quiet}</b> <Near note={note} at="quiet" /></legend>
        <p className="small muted">{DQ_UI.quietLead}</p>
        <div className="row wrap">
          <label className="row">{DQ_UI.from}
            <select value={v.quiet_from} onChange={(e) => onSave({ quiet_from: Number(e.target.value) })} aria-label={`${DQ_UI.quiet}: ${DQ_UI.from}`}>
              {HOURS.map((h) => <option key={h} value={h} dir="ltr">{hourAr(h)}</option>)}
            </select></label>
          <label className="row">{DQ_UI.to}
            <select value={v.quiet_to} onChange={(e) => onSave({ quiet_to: Number(e.target.value) })} aria-label={`${DQ_UI.quiet}: ${DQ_UI.to}`}>
              {HOURS.map((h) => <option key={h} value={h} dir="ltr">{hourAr(h)}</option>)}
            </select></label>
          {v.quiet_from === v.quiet_to && <span className="small muted">{DQ_UI.none}</span>}
        </div>
      </fieldset>
      <fieldset className="stack" disabled={busy}>
        <legend><b>{DQ_UI.digest}</b> <Near note={note} at="digest" /></legend>
        <p className="small muted">{DQ_UI.digestLead}</p>
        <div className="row wrap">
          {v.digests.map((x) => (
            <label key={x.key} className="row">
              <input type="radio" name="dq-digest" value={x.key} checked={v.digest === x.key} onChange={() => onSave({ digest: x.key })} /> {x.label}
            </label>
          ))}
        </div>
      </fieldset>
    </section>
  );
}
/**
 * @param {{ call: (action: string, body?: object) => Promise<any>, actions: { list: string, read?: string, prefs: string },
 *   inbox?: boolean, text?: Partial<typeof MESSAGES_TEXT>, onBack?: () => void, backLabel?: string, onUnread?: (n: number) => void, focus?: string,
 *   actionAnchor?: (ref: string) => string | null, onAction?: (anchor: string) => void }} props
 * actionAnchor: موضع إنجاز عنصر «ينتظرك» بمرجعه (قسم في لوحة صاحبه)، وonAction يفتحه فيها بلا إعادة تحميل
 * actions.done (الخبير، لجنة التحكيم المرحلة الثالثة): مركز الإشعارات بثلاثة أوجه (ينتظرك/الكل/المنجز)، وفعل مباشر لكل عنصر،
 * و«تم» يغلقه (resolved_at). بلاه (المشارك) رسائله أسطر (MessageRows.jsx)، وكذلك الخبير على الهاتف: ما ينتظره أولًا وإعداداه سطران
 */
export default function MessageCenter({ call, actions, inbox = true, text, onBack, backLabel = 'رجوع', onUnread, focus: initialFocus, actionAnchor, onAction }) {
  const T = { ...MESSAGES_TEXT, ...(text || {}) };
  const [d, setD] = useState(null);
  const last = useRef(null);
  last.current = d;
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, say] = useNotice();
  const [reveal, setReveal] = useState(false);   // رفض «تم» وحده يُمرَّر إليه: البند قد يكون أسفل الشاشة
  const [prefNote, setPrefNote] = useState(null);
  const prefsRef = useRef(null);
  const landed = useRef(false);
  const [view, setView] = useState('action');
  const [focus] = useState(() => { if (initialFocus != null) return initialFocus; try { return new URLSearchParams(location.search).get('prefs') || ''; } catch { return ''; } });

  const centre = inbox && !!actions.done;
  const phone = usePhone();
  const rows = inbox && (!centre || phone);
  const load = useCallback(async () => {
    setErr('');
    const r = await call(actions.list);
    if (!r.success) { setErr(r.message || T.loadError); return; }
    setD(withDefaults(r)); onUnread?.(r.unread);
  }, [onUnread, call, actions.list]);
  useEffect(() => { load(); }, [load]);
  // رابط البريد ينزل إلى التفضيلات مرة واحدة: قراءة رسالة أو تبديل فئة بعدها لا يسحب الصفحة
  useEffect(() => { if (d && focus && !landed.current) { landed.current = true; prefsRef.current?.scrollIntoView?.({ block: 'start' }); } }, [d, focus]);

  const read = async (ids) => {
    const r = await call(actions.read, ids ? { ids } : { all: true });
    if (!r.success) { setReveal(false); say(r.message, true); return; }
    // «افتحه» يغادر الصفحة قبل وصول الرد: العدد يصل الترويسة ولو أُغلق المركز، فلا يُحسب داخل setD
    const at = new Date().toISOString(), x = last.current;
    const items = x.items.map((i) => (!i.read_at && (!ids || ids.includes(i.id)) ? { ...i, read_at: at } : i));
    const unread = ids ? Math.max(0, x.unread - items.filter((i, k) => i.read_at && !x.items[k].read_at).length) : 0;
    last.current = { ...x, items, unread };
    setD(last.current);
    onUnread?.(unread);
  };
  const toggle = async (key) => {
    if (busy) return;
    const muted = d.muted.includes(key) ? d.muted.filter((k) => k !== key) : [...d.muted, key];
    setBusy(true); setPrefNote(null);
    const r = await call(actions.prefs, { muted });
    setBusy(false);
    // النتيجة بجانب المفتاح نفسه لا في رأس الصفحة
    const tell = (text, bad) => setPrefNote({ text, bad, at: key });
    if (!r.success) { tell(r.message, true); return; }
    setD((x) => ({ ...x, muted: r.muted }));
    tell(T.saved);
  };

  // يظهر الاختيار فورًا ويعود إلى ما كان إن رفضه الخادم
  const saveDelivery = async (patch) => {
    const before = d.delivery;
    setD((x) => ({ ...x, delivery: { ...x.delivery, ...patch } }));
    const at = 'mode' in patch ? 'mode' : 'digest' in patch ? 'digest' : 'quiet';
    setBusy(true); setPrefNote(null);
    const r = await call(actions.prefs, { delivery: patch });
    setBusy(false);
    if (!r.success) { setD((x) => ({ ...x, delivery: before })); setPrefNote({ text: r.message, bad: true, at }); return; }
    if (r.delivery) setD((x) => ({ ...x, delivery: r.delivery }));
    setPrefNote({ text: DQ_UI.saved, at });
  };

  // «ينتظرك»: ما له مهلة ولم يُغلق بعد، الأقرب مهلةً أولًا (المرحلة 2ج)
  const waiting = (d?.items || []).filter((i) => i.action_until && !i.resolved_at).sort((a, b) => String(a.action_until).localeCompare(String(b.action_until)));
  const due = (iso) => (Date.parse(iso) < Date.now() ? T.overdue : `${T.until} ${when(iso)}`);
  // «تم»: يُغلق فورًا ويعود إن رفضه الخادم
  // البند المجمَّع (groupMessages) يحمل معرّفات صفوفه كلها: «تم» يغلقها جميعًا، وإلا عاد ما بقي منها بعد التحميل.
  // «ينتظرك» مرتب بالمهلة الأقرب، فممثل المجموعة صاحب أقرب مهلة فيها
  const markDone = async (ids) => {
    const set = new Set(ids);
    const was = new Map(last.current.items.filter((i) => set.has(i.id)).map((i) => [i.id, i]));
    const fresh = [...was.values()].filter((i) => !i.read_at).length;
    const at = new Date().toISOString();
    // ما قُرئ بالإغلاق يخرج من عدد غير المقروء هنا وفي الترويسة، ويعود معه إن رُفض
    const put = (change, by) => {
      const x = last.current;
      last.current = { ...x, items: x.items.map((i) => (set.has(i.id) ? change(i) : i)), unread: Math.max(0, x.unread + by) };
      setD(last.current);
      if (by) onUnread?.(last.current.unread);
    };
    put((i) => ({ ...i, resolved_at: at, read_at: i.read_at || at }), -fresh);
    const r = await call(actions.done, { ids: [...set] });
    if (!r.success) { put((i) => was.get(i.id), fresh); setReveal(true); say(r.message, true); }
  };
  const doneItems = (d?.items || []).filter((i) => i.resolved_at);
  const viewItems = groupMessages(view === 'action' ? waiting : view === 'done' ? doneItems : d?.items || []);

  if (err && !d) return <div className={rows ? 'page stp' : 'page narrow stack'}><h1>{rows ? T.tab : T.title}</h1><ErrorBox message={err} onRetry={load} />{onBack && <button type="button" className="link small" onClick={onBack}>{backLabel}</button>}</div>;
  if (!d) return (
    <div className="page narrow stack" aria-busy="true" aria-label="جارٍ التحميل">
      <Skel h={28} w="40%" />{[0, 1, 2].map((i) => <div key={i} className="card"><Skel h={16} w="60%" /><Skel h={12} style={{ marginTop: 8 }} /></div>)}
    </div>
  );
  if (rows) return (
    <MessageRows T={T} d={d} waiting={waiting} due={due} actionAnchor={actionAnchor} onAction={onAction} onRead={read} onToggle={toggle} busy={busy}
      onDone={centre ? markDone : null}
      delivery={centre && d.delivery?.active ? (
        <Row id="delivery" title={T.deliveryRow || DQ_UI.title} value={d.delivery.modes.find((m) => m.key === d.delivery.mode)?.label}>
          <Delivery v={d.delivery} busy={busy} onSave={saveDelivery} note={prefNote} row />
        </Row>
      ) : null}
      note={<Notice note={note} onClose={() => say(null)} reveal={centre && reveal} />} prefNote={prefNote} prefsRef={prefsRef} focus={focus} onBack={onBack} backLabel={backLabel} />
  );
  return (
    <div className="page narrow stack msgs">
      <header className="stack">
        <h1>{T.title}</h1>
        <p className="muted">{T.lead}</p>
      </header>
      <Notice note={note} onClose={() => say(null)} />
      {centre && (
        <section className="card stack msgs-centre" aria-labelledby="msgs-h" data-testid="notify-centre">
          <div className="row between wrap">
            <h2 id="msgs-h" tabIndex={-1}>{T.tab}{d.unread > 0 && <span className="la-chip" style={{ marginInlineStart: 8 }}>{d.unread} {T.unread}</span>}</h2>
            {d.unread > 0 && <button type="button" className="link small" onClick={() => read(null)}>{T.markAll}</button>}
          </div>
          <div className="row wrap msgs-views" role="tablist" aria-label={T.tab}>
            {['action', 'all', 'done'].map((k) => (
              <button key={k} type="button" role="tab" aria-selected={view === k} className={`btn sm${view === k ? '' : ' ghost'}`} onClick={() => setView(k)}>
                {T.views[k]}{k === 'action' && waiting.length > 0 && <span className="la-chip" style={{ marginInlineStart: 6 }}>{waiting.length}</span>}
              </button>
            ))}
          </div>
          {viewItems.length === 0 ? <Empty title={view === 'action' ? T.actionEmpty : view === 'done' ? T.doneEmpty : T.empty} /> : (
            <ul className="msgs-list" role="list">
              {viewItems.map((m) => {
                const anchor = actionAnchor?.(m.ref);
                const pending = m.action_until && !m.resolved_at;
                return (
                  <li key={m.id} className={`msgs-item${m.read_at ? '' : ' unread'}`} data-testid="notify-item">
                    <div className="row between wrap">
                      <span className="grow">{!m.read_at && <span className="sr-only">{T.unread}: </span>}<b>{m.title}</b><Count n={m.count} T={T} />
                        <span className="small muted"> · {metaLine([MAIL_CATEGORIES[m.category]?.label, when(m.created_at), m.resolved_at && T.resolved])}</span></span>
                      {pending && <span className={`small${Date.parse(m.action_until) < Date.now() ? ' bad' : ' muted'}`}>{due(m.action_until)}</span>}
                    </div>
                    <MessageBody m={m} T={T} onOpen={() => { if (!m.read_at) read(m.ids); }} />
                    {pending && (
                      <div className="row">
                        {anchor && T.waitingGo && <a className="btn sm" href={`${location.pathname}#${anchor}`} onClick={(e) => { if (!m.read_at) read(m.ids); if (onAction) { e.preventDefault(); onAction(anchor); } }}>{T.waitingGo}</a>}
                        <button type="button" className="btn ghost sm" onClick={() => markDone(m.ids || [m.id])}>{T.markDone}</button>
                      </div>
                    )}
                    {!pending && !m.read_at && <button type="button" className="link small" onClick={() => read(m.ids)}>{T.markRead}</button>}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
      {d.delivery?.active && <Delivery v={d.delivery} busy={busy} onSave={saveDelivery} note={prefNote} />}
      <section ref={prefsRef} id="prefs" className="card stack" aria-labelledby="prefs-h">
        <h2 id="prefs-h">{T.prefs}</h2>
        <p className="small muted">{T.prefsLead}</p>
        <PrefList d={d} T={T} focus={focus} busy={busy} onToggle={toggle} near={prefNote} />
      </section>
      {onBack && <button type="button" className="link small" onClick={onBack}>{backLabel}</button>}
    </div>
  );
}
