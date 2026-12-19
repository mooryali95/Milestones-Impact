// ════════════════════════════════════════════════════════════════
// مركز الرسائل المشترك: صندوق ما أرسلناه (وصل بالبريد أو كُتم) وما يصل بالبريد لكل فئة، للمشارك والخبير والمنسق
// ════════════════════════════════════════════════════════════════
// المكوّن واحد والبيانات من إجراءات صاحبه (messages.ts): المشارك me.messages، والخبير xp.messages، والمنسق
// coord.mail-prefs (تفضيلات وحدها، inbox=false). الخادم يحدد صاحب المركز من الجلسة، فلا معرّف يُرسل من هنا.
// الفئات ونصوصها من MAIL_CATEGORIES وMESSAGES_TEXT في labels.js. رابط ذيل البريد يفتحه: ?tab=messages&prefs=<الفئة>
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MAIL_CATEGORIES, MESSAGES_TEXT } from '../../../supabase/functions/leaders-api/labels.js';
import { DQ_UI } from '../../../supabase/functions/leaders-api/decision-queue.js';
import { briefOf, cleanMessage, groupMessages } from '../../../supabase/functions/_shared/message-brief.js';
import { Empty, ErrorBox, Notice, Skel, useNotice } from '../ui.jsx';

const DG = MESSAGES_TEXT.digest;
const HOURS = Array.from({ length: 24 }, (_, h) => h);
// ردّ منقوص لا يُسقط المركز: كل قائمة يقرؤها العرض تبدأ فارغة إن غابت
export const withDefaults = (r) => ({
  ...r, items: r.items || [], muted: r.muted || [], categories: r.categories || [], unread: r.unread || 0,
  ...(r.delivery ? { delivery: { ...r.delivery, modes: r.delivery.modes || [], digests: r.delivery.digests || [] } } : {}),
});
const hourAr = (h) => `${String(h).padStart(2, '0')}:00`;

// كيف يصل بريد ما ينتظر القرار (طابور القرار، المرحلة ب): للخبير الذي فُعّل له الطابور وحده (delivery.active من الخادم).
// الخيارات وأسماؤها من الخادم (deliveryView)، والحفظ بالإجراء نفسه (xp.mail-prefs بالحقل delivery)
function Delivery({ v, busy, onSave }) {
  return (
    <section id="delivery" className="card stack msgs-delivery" aria-labelledby="dq-h" data-testid="decision-delivery">
      <h2 id="dq-h">{DQ_UI.title}</h2>
      <p className="small muted">{DQ_UI.lead}</p>
      <fieldset className="stack" disabled={busy}>
        <legend><b>{DQ_UI.mode}</b></legend>
        {v.modes.map((m) => (
          <label key={m.key} className="row msgs-pref">
            <input type="radio" name="dq-mode" value={m.key} checked={v.mode === m.key} onChange={() => onSave({ mode: m.key })} />
            <span className="grow"><b>{m.label}</b>{m.hint && <span className="small muted" style={{ display: 'block' }}>{m.hint}</span>}</span>
          </label>
        ))}
      </fieldset>
      <fieldset className="stack" disabled={busy}>
        <legend><b>{DQ_UI.quiet}</b></legend>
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
        <legend><b>{DQ_UI.digest}</b></legend>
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
// مضمون الرسالة كما يُعرض في كل مركز: موجز بسطرين أو ثلاثة و«اقرأ المزيد» لبقيته، وزر الفعل إن حمل النص رابطًا.
// التنظيف من cleanMessage (المصدر الواحد مع الخادم)، فالرسائل المخزنة قبل التنظيف تظهر نظيفة بلا ترحيل
const safeHref = (h) => /^https:\/\//i.test(h || '');
function MessageBody({ m, T, onOpen }) {
  const [open, setOpen] = useState(false);
  const { body, action } = cleanMessage(m.excerpt, { title: m.title });
  const { brief, more } = briefOf(body);
  if (!body && !(action && safeHref(action.href))) return null;
  return (
    <div className="msgs-body">
      {body && <p className="small msgs-brief" style={{ whiteSpace: 'pre-line' }}>{open ? body : brief}</p>}
      <div className="row wrap msgs-acts">
        {more && <button type="button" className="link small" aria-expanded={open} onClick={() => { setOpen(!open); if (!open) onOpen?.(); }}>{open ? T.readLess : T.readMore}</button>}
        {action && safeHref(action.href) && <a className="btn ghost sm" href={action.href} onClick={() => onOpen?.()}>{action.label || T.openLink}</a>}
      </div>
    </div>
  );
}
const Count = ({ n, T }) => (n > 1 ? <> <span className="la-chip msgs-count" aria-label={`${n} ${T.repeats}`}>×{n}</span></> : null);

const when = (iso) => new Date(iso).toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });

/**
 * @param {{ call: (action: string, body?: object) => Promise<any>, actions: { list: string, read?: string, prefs: string },
 *   inbox?: boolean, text?: Partial<typeof MESSAGES_TEXT>, onBack?: () => void, backLabel?: string, onUnread?: (n: number) => void, focus?: string,
 *   actionAnchor?: (ref: string) => string | null, onAction?: (anchor: string) => void }} props
 * actionAnchor: موضع إنجاز عنصر «ينتظرك» بمرجعه (قسم في لوحة صاحبه)، وonAction يفتحه فيها بلا إعادة تحميل
 * actions.done (الخبير، لجنة التحكيم المرحلة الثالثة): مركز الإشعارات بثلاثة أوجه (ينتظرك/الكل/المنجز)، وفعل مباشر لكل عنصر،
 * و«تم» يغلقه (resolved_at). بلاه (المشارك) يبقى المركز كما كان
 */
// سطر البيانات: الأجزاء الحاضرة وحدها بفاصل واحد، فلا فاصل فارغ لفئة غير معروفة
export const metaLine = (parts) => parts.filter(Boolean).join(' · ');

export default function MessageCenter({ call, actions, inbox = true, text, onBack, backLabel = 'رجوع', onUnread, focus: initialFocus, actionAnchor, onAction }) {
  const T = { ...MESSAGES_TEXT, ...(text || {}) };
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, say] = useNotice();
  const prefsRef = useRef(null);
  const [view, setView] = useState('action');
  const [focus] = useState(() => { if (initialFocus != null) return initialFocus; try { return new URLSearchParams(location.search).get('prefs') || ''; } catch { return ''; } });

  const load = useCallback(async () => {
    setErr('');
    const r = await call(actions.list);
    if (!r.success) { setErr(r.message || T.loadError); return; }
    setD(withDefaults(r)); onUnread?.(r.unread);
  }, [onUnread, call, actions.list]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (d && focus) prefsRef.current?.scrollIntoView?.({ block: 'start' }); }, [d, focus]);

  const read = async (ids) => {
    const r = await call(actions.read, ids ? { ids } : { all: true });
    if (!r.success) { say(r.message, true); return; }
    const at = new Date().toISOString();
    setD((x) => {
      const items = x.items.map((i) => (!i.read_at && (!ids || ids.includes(i.id)) ? { ...i, read_at: at } : i));
      const unread = ids ? Math.max(0, x.unread - items.filter((i, k) => i.read_at && !x.items[k].read_at).length) : 0;
      onUnread?.(unread);
      return { ...x, items, unread };
    });
  };
  const toggle = async (key) => {
    const muted = d.muted.includes(key) ? d.muted.filter((k) => k !== key) : [...d.muted, key];
    setBusy(true);
    const r = await call(actions.prefs, { muted });
    setBusy(false);
    if (!r.success) { say(r.message, true); return; }
    setD((x) => ({ ...x, muted: r.muted }));
    say(T.saved);
  };

  // يظهر الاختيار فورًا ويعود إلى ما كان إن رفضه الخادم
  const saveDelivery = async (patch) => {
    const before = d.delivery;
    setD((x) => ({ ...x, delivery: { ...x.delivery, ...patch } }));
    setBusy(true);
    const r = await call(actions.prefs, { delivery: patch });
    setBusy(false);
    if (!r.success) { setD((x) => ({ ...x, delivery: before })); say(r.message, true); return; }
    if (r.delivery) setD((x) => ({ ...x, delivery: r.delivery }));
    say(DQ_UI.saved);
  };

  // «ينتظرك»: ما له مهلة ولم يُغلق بعد، الأقرب مهلةً أولًا (المرحلة 2ج)
  const waiting = (d?.items || []).filter((i) => i.action_until && !i.resolved_at).sort((a, b) => String(a.action_until).localeCompare(String(b.action_until)));
  const due = (iso) => (Date.parse(iso) < Date.now() ? T.overdue : `${T.until} ${when(iso)}`);
  const centre = inbox && !!actions.done;
  // «تم»: يُغلق فورًا ويعود إن رفضه الخادم
  // البند المجمَّع (groupMessages) يحمل معرّفات صفوفه كلها: «تم» يغلقها جميعًا، وإلا عاد ما بقي منها بعد التحميل.
  // «ينتظرك» مرتب بالمهلة الأقرب، فممثل المجموعة صاحب أقرب مهلة فيها
  const markDone = async (ids) => {
    const set = new Set(ids);
    const before = d.items;
    const at = new Date().toISOString();
    setD((x) => ({ ...x, items: x.items.map((i) => (set.has(i.id) ? { ...i, resolved_at: at, read_at: i.read_at || at } : i)) }));
    const r = await call(actions.done, { ids: [...set] });
    if (!r.success) { setD((x) => ({ ...x, items: before })); say(r.message, true); }
  };
  const doneItems = (d?.items || []).filter((i) => i.resolved_at);
  const viewItems = groupMessages(view === 'action' ? waiting : view === 'done' ? doneItems : d?.items || []);
  const allItems = groupMessages(d?.items || []);

  if (err && !d) return <div className="page narrow stack"><h1>{T.title}</h1><ErrorBox message={err} onRetry={load} />{onBack && <button type="button" className="link small" onClick={onBack}>{backLabel}</button>}</div>;
  if (!d) return (
    <div className="page narrow stack" aria-busy="true" aria-label="جارٍ التحميل">
      <Skel h={28} w="40%" />{[0, 1, 2].map((i) => <div key={i} className="card"><Skel h={16} w="60%" /><Skel h={12} style={{ marginTop: 8 }} /></div>)}
    </div>
  );
  return (
    <div className="page narrow stack msgs">
      <header className="stack">
        <h1>{T.title}</h1>
        <p className="muted">{T.lead}</p>
      </header>
      <Notice note={note} onClose={() => say(null)} />
      {inbox && d.digest?.lines?.length > 0 && (
        <section className="card stack msgs-digest" aria-labelledby="msgs-digest-h" data-testid="journey-digest">
          <h2 id="msgs-digest-h">{DG.title}{d.digest.fresh && <span className="la-chip" style={{ marginInlineStart: 8 }}>{DG.fresh}</span>}</h2>
          <p className="small muted">{DG.lead}</p>
          <ul className="stack" role="list">
            {d.digest.lines.map((l) => (
              <li key={l.title} className="row between">
                <span className="grow">{l.unread > 0 ? <b>{l.title}</b> : l.title}{l.unread > 0 && <span className="sr-only"> ({DG.fresh})</span>}</span>
                {l.count > 1 && <span className="la-chip" aria-label={`${l.count} ${DG.times}`}>{l.count}</span>}
              </li>
            ))}
            {d.digest.more > 0 && <li className="small muted">{DG.others} ({d.digest.more})</li>}
          </ul>
          <button type="button" className="link small" onClick={() => { const h = document.getElementById('msgs-h'); h?.scrollIntoView({ block: 'start' }); h?.focus(); }}>{DG.more}</button>
        </section>
      )}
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
      {inbox && !centre && waiting.length > 0 && (
        <section className="card stack msgs-waiting" aria-labelledby="msgs-wait-h">
          <h2 id="msgs-wait-h">{T.waiting} <span className="la-chip">{waiting.length}</span></h2>
          <p className="small muted">{T.waitingLead}</p>
          <ul className="stack" role="list">
            {waiting.map((m) => {
              const anchor = actionAnchor?.(m.ref);
              return (
              <li key={m.id} className="row between msgs-wait-item">
                <span className="grow"><b>{m.title}</b>
                  {anchor && T.waitingGo && <> · <a className="link small" href={`${location.pathname}#${anchor}`}
                    onClick={(e) => { if (onAction) { e.preventDefault(); onAction(anchor); } }}>{T.waitingGo}</a></>}</span>
                <span className={`small${Date.parse(m.action_until) < Date.now() ? ' bad' : ' muted'}`}>{due(m.action_until)}</span>
              </li>
              );
            })}
          </ul>
        </section>
      )}
      {inbox && !centre && (
      <section className="card stack" aria-labelledby="msgs-h">
        <div className="row between">
          <h2 id="msgs-h" tabIndex={-1}>{T.tab}{d.unread > 0 && <span className="la-chip" style={{ marginInlineStart: 8 }}>{d.unread} {T.unread}</span>}</h2>
          {d.unread > 0 && <button type="button" className="link small" onClick={() => read(null)}>{T.markAll}</button>}
        </div>
        {allItems.length === 0 ? <Empty title={T.empty} /> : (
          <ul className="msgs-list" role="list">
            {allItems.map((m) => (
              <li key={m.id} className={`msgs-item${m.read_at ? '' : ' unread'}`} data-testid="msg-item">
                <div className="msgs-head">
                  {!m.read_at && <span className="sr-only">{T.unread}: </span>}
                  <b>{m.title}</b><Count n={m.count} T={T} />
                  <span className="small muted"> · {metaLine([MAIL_CATEGORIES[m.category]?.label, when(m.created_at), !m.emailed && T.muted, m.resolved_at && T.resolved])}</span>
                </div>
                <MessageBody m={m} T={T} onOpen={() => { if (!m.read_at) read(m.ids); }} />
                {!m.read_at && <button type="button" className="link small" onClick={() => read(m.ids)}>{T.markRead}</button>}
              </li>
            ))}
          </ul>
        )}
      </section>
      )}
      {d.delivery?.active && <Delivery v={d.delivery} busy={busy} onSave={saveDelivery} />}
      <section ref={prefsRef} id="prefs" className="card stack" aria-labelledby="prefs-h">
        <h2 id="prefs-h">{T.prefs}</h2>
        <p className="small muted">{T.prefsLead}</p>
        <ul className="stack" role="list">
          {d.categories.map((c) => (
            <li key={c.key} className={`row between msgs-pref${focus === c.key ? ' focus' : ''}`}>
              <label className="grow" htmlFor={`pref-${c.key}`}>
                <b>{c.label}</b>
                <span className="small muted" style={{ display: 'block' }}>{c.hint}</span>
              </label>
              {c.locked
                ? <span className="small muted" id={`pref-${c.key}`}>{T.locked}</span>
                : <input id={`pref-${c.key}`} type="checkbox" role="switch" checked={!d.muted.includes(c.key)} disabled={busy} onChange={() => toggle(c.key)}
                    aria-describedby={`pref-${c.key}-s`} />}
              {!c.locked && <span id={`pref-${c.key}-s`} className="sr-only">{d.muted.includes(c.key) ? T.muted : ''}</span>}
            </li>
          ))}
        </ul>
      </section>
      {onBack && <button type="button" className="link small" onClick={onBack}>{backLabel}</button>}
    </div>
  );
}
