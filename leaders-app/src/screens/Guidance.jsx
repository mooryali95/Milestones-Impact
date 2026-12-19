// ════════════════════════════════════════════════════════════════
// «التوجيه والإرشاد»: الاستشارة وأسئلة الفريق في مكان واحد (تصور 2026-11-16 v2، المرحلة G1)
// ════════════════════════════════════════════════════════════════
// اللوحة في الرحلة، وزرها في الكتاب والمبادرة يفتحها في لوحة جانبية بسياق مكانه.
// متى يُتاح التوجيه من guidance.js وحده (me.guidance من الخادم). قبل البداية تظهر بطاقة «ابدأ بالقراءة»،
// والاستشارة مع خبير وأسئلة الفريق متاحة دائمًا.
// G2: «اسأل المساعد» (GuideChat) يظهر حين يكون المساعد مفتوحًا (me.guidance.ai) وبوابة الخادم مفتوحة لهذا المشارك
// (guide.state). «لم تقنعني، أريد التأكد» يملأ طلب الاستشارة بالسؤال ويفتحه، والمشارك يرسله بنفسه: لا يصل شيء من
// محادثته لأحد دون فعله. والمحادثة له وحده، ويحذفها متى شاء.
import React, { useEffect, useId, useRef, useState } from 'react';
import { call } from '../api.js';
import { askConfirm } from '../ConfirmDialog.jsx';
import ChooseExpert from './ChooseExpert.jsx';
import PeerRequests from './PeerRequests.jsx';
import AskExpert from './AskExpert.jsx';
import { GUIDANCE_TEXT } from '../../../supabase/functions/leaders-api/guidance.js';
import { daysGenAr } from '../../../supabase/functions/leaders-api/labels.js';
import { bookTarget, cardParts, GUIDE_REPLY_AR, notEnoughAction, OPEN_BOOK, replyKind } from '../guide-reply.js';

const VERDICT_AR = { refused: 'خارج نطاق المساعد', unsure: 'لم يتأكد المساعد' };

// تنفيذ واحد يستعمله «التوجيه والإرشاد» والمبادرة (Assistant.jsx): البوابة والحدود والمحادثة نفسها من الخادم.
// initialText: سياق يكتبه المشارك أو يعدّله قبل الإرسال (اسم الحقل مثلًا)، ولا يُرسل شيء من مسودته
export function GuideChat({ context = 'program', chapterId = null, onConfirm, initialText = '', autoFocus = false, note = null }) {
  const [d, setD] = useState(null);
  const [text, setText] = useState(initialText);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [helped, setHelped] = useState({});   // «هل أجاب هذا؟» لكل رد في هذه الجلسة، لا يُحفظ
  const hid = useId();
  const box = useRef(null);
  const load = () => call('guide.state').then(setD);
  useEffect(() => { load(); }, []);
  const ready = !!(d?.success && d.gate?.ok);
  // التركيز في نهاية السؤال المملوء، ليكمل المشارك بعد اسم الحقل
  useEffect(() => {
    const t = box.current;
    if (!ready || !autoFocus || !t) return;
    t.focus();
    t.setSelectionRange?.(t.value.length, t.value.length);
  }, [ready, autoFocus]);
  if (!d?.success || !d.gate?.ok) return null;
  const msgs = d.messages || [];
  // سؤال إلى الخادم. extra: card_id لاختيار «هل تقصد» أو skip_bank لتجاوز البنك، وechoed: السؤال ظاهر من قبل فلا يُكرر.
  // replace: رسالة «هل تقصد» يحل محلها ما يليها
  const send = async (q, extra = {}, { echoed = false, replace = null } = {}) => {
    if (!q || busy) return false;
    setBusy(true); setErr('');
    const r = await call('guide.ask', { text: q, context, chapter_id: chapterId, ...extra });
    setBusy(false);
    if (!r.success) { setErr(r.message); return false; }
    const x = r.reply;
    const reply = { id: x.id || `a${Date.now()}`, role: 'assistant', body: x.text, verdict: x.verdict, sources: x.sources, question: q, source: x.source, ref: x.ref || null, model: !!x.model, suggest: x.suggest || null };
    setD((o) => ({ ...o, left: r.left, messages: [...o.messages.filter((m) => m.id !== replace), ...(echoed ? [] : [{ id: `q${Date.now()}`, role: 'user', body: q }]), reply] }));
    return true;
  };
  const ask = async (e) => {
    e.preventDefault();
    if (await send(text.trim())) setText('');
  };
  const openRef = (ev, ref) => {
    window.dispatchEvent(new CustomEvent(OPEN_BOOK, { detail: bookTarget(ref) }));
    ev.currentTarget.closest('dialog')?.close?.();
  };
  const consult = (m, i) => {
    // يُسجَّل الضغط عددًا لمتابعة المستشار (G3)، ولا يُنقل شيء من المحادثة
    if (Number.isInteger(m.id)) call('guide.confirm', { message_id: m.id });
    onConfirm?.(questionOf(i));
  };
  const clear = async () => {
    if (!(await askConfirm(`تختفي محادثتك من صفحتك الآن. وتبقى نسخة منها لدى فريق المنصة لضمان الجودة، ثم تُحذف نهائيًا بعد ${daysGenAr(d.retention_days)} من كتابتها. متابعة؟`, { ok: 'امسح المحادثة', danger: true }))) return;
    const r = await call('guide.clear');
    if (r.success) load(); else setErr(r.message);
  };
  // السؤال الذي سبق الرد: لزر «أريد التأكد»
  const questionOf = (i) => msgs[i].question || [...msgs.slice(0, i)].reverse().find((m) => m.role === 'user')?.body || '';
  return (
    <section className="gd-chat stack" aria-labelledby={hid}>
      <div className="row between">
        <h3 id={hid}>اسأل المساعد <small className="muted">مساعد ذكي</small></h3>
        <span className="small muted" data-guide-left>بقي لك {d.left.day} اليوم و{d.left.month} هذا الشهر</span>
      </div>
      <p className="small muted">يجيب من كتابك ويخطئ أحيانًا. إن لم تقنعك إجابته فاضغط «أريد التأكد» لتطلب استشارة خبير. محادثتك خاصة بك، ويطّلع عليها فريق المنصة لضمان الجودة عند الحاجة، وتُحذف بعد {daysGenAr(d.retention_days)}.</p>
      {note && <p className="small gd-note" data-guide-note>{note(d)}</p>}
      {msgs.length > 0 && (
        <ol className="gd-log" aria-label="محادثتك مع المساعد" aria-live="polite">
          {msgs.map((m, i) => (
            <li key={m.id} className={`gd-msg ${m.role}`} data-verdict={m.verdict || undefined}>
              {m.role === 'assistant' && VERDICT_AR[m.verdict] && <span className="chip warn">{VERDICT_AR[m.verdict]}</span>}
              {replyKind(m) === 'card' ? (() => {
                const c = cardParts(m);
                return (
                  <>
                    <p>{c.body}</p>
                    <button type="button" className="link small" data-guide-source onClick={(ev) => openRef(ev, m.ref)}>{c.line}</button>
                    {helped[m.id] ? (helped[m.id] === 'yes' && <small className="muted" data-guide-helped>{GUIDE_REPLY_AR.thanks}</small>) : (
                      <div className="row" role="group" aria-label={GUIDE_REPLY_AR.helped} data-guide-helped>
                        <span className="small muted">{GUIDE_REPLY_AR.helped}</span>
                        <button type="button" className="btn ghost sm" onClick={() => setHelped((h) => ({ ...h, [m.id]: 'yes' }))}>{GUIDE_REPLY_AR.yes}</button>
                        <button type="button" className="btn ghost sm" disabled={busy} onClick={() => {
                          setHelped((h) => ({ ...h, [m.id]: 'no' }));
                          if (notEnoughAction(m, d.left) === 'model') send(m.question || questionOf(i), { skip_bank: true }, { echoed: true });
                          else consult(m, i);
                        }}>{GUIDE_REPLY_AR.no}</button>
                      </div>
                    )}
                  </>
                );
              })() : <p>{m.body}</p>}
              {replyKind(m) === 'suggest' && (
                <div className="row" role="group" aria-label={m.body} data-guide-suggest>
                  <button type="button" className="btn gold sm" disabled={busy} onClick={() => send(m.question, { card_id: m.suggest.card_id }, { echoed: true, replace: m.id })}>{GUIDE_REPLY_AR.pick}</button>
                  <button type="button" className="btn ghost sm" disabled={busy} onClick={() => send(m.question, { skip_bank: true }, { echoed: true, replace: m.id })}>{GUIDE_REPLY_AR.other}</button>
                </div>
              )}
              {replyKind(m) === 'plain' && m.role === 'assistant' && m.sources?.length > 0 && <small className="muted">المصدر: {m.sources.map((t) => `«${t}»`).join('، ')}</small>}
              {/* طريق الاستشارة باقٍ على جواب البطاقة بعد «هل أجاب هذا؟» (نعم أو بعد رد النموذج)، فلا ينغلق باب الخبير */}
              {((replyKind(m) === 'plain' && m.role === 'assistant' && m.verdict !== 'refused') || (replyKind(m) === 'card' && helped[m.id])) && (
                <button type="button" className="link small" onClick={() => consult(m, i)}>لم تقنعني، أريد التأكد</button>
              )}
            </li>
          ))}
        </ol>
      )}
      <form className="stack gd-ask" onSubmit={ask}>
        <label className="field"><span>سؤالك</span>
          <textarea ref={box} className="input" rows={3} onFocus={(e) => { const f = e.currentTarget.form; setTimeout(() => f?.querySelector('button')?.scrollIntoView?.({ block: 'nearest' }), 250); }} maxLength={1200} value={text} onChange={(e) => setText(e.target.value)} placeholder="مثلًا: كيف أطبق فكرة هذا الباب على مشروعي؟" /></label>
        {err && <div className="alert err" role="alert">{err}</div>}
        <div className="row between">
          <button className="btn gold sm" disabled={busy || !text.trim() || d.left.day === 0 || d.left.month === 0}>{busy ? 'يفكر…' : 'اسأل'}</button>
          {msgs.length > 0 && <button type="button" className="link small" onClick={clear}>احذف محادثتي</button>}
        </div>
      </form>
    </section>
  );
}

export function GuidancePanel({ guidance, context = 'program', chapterId = null, consultTitle = 'اطلب استشارة', note = '', dimension = '', onHandbook = null, peers = true, headingId = 'gd-h' }) {
  // «أريد التأكد»: يفتح طلب الاستشارة مملوءًا بالسؤال، والإرسال بيد المشارك
  const [confirm, setConfirm] = useState(null);
  const consultRef = useRef(null);
  const onConfirm = (q) => {
    setConfirm({ note: `سألت المساعد الذكي: «${q}» وأريد التأكد من خبير.`, at: Date.now() });
    setTimeout(() => consultRef.current?.scrollIntoView?.({ block: 'center', behavior: 'smooth' }), 50);
  };
  return (
    <section className="card stack gd" aria-labelledby={headingId} data-guidance={guidance ? (guidance.ready ? 'ready' : 'start') : 'unknown'}>
      <div className="gd-head">
        <h2 id={headingId} className="as-h3">{GUIDANCE_TEXT.title}</h2>
        <p className="small muted">{GUIDANCE_TEXT.lead}</p>
      </div>
      {guidance && !guidance.ready && (
        <div className="banner mist gd-start" role="status">
          <div className="grow">
            <b>{GUIDANCE_TEXT.start}</b>
            <p className="small muted">{GUIDANCE_TEXT.start_hint}</p>
          </div>
          {onHandbook && <button type="button" className="btn gold sm" onClick={onHandbook}>افتح كتابي</button>}
        </div>
      )}
      {guidance?.ai && guidance.ready && <GuideChat context={context} chapterId={chapterId} onConfirm={onConfirm} />}
      <div ref={consultRef}>
        <ChooseExpert key={confirm?.at || 'cx'} context={context} title={consultTitle} note={confirm?.note || note} dimension={dimension} open={!!confirm} />
      </div>
      {peers && <PeerRequests compact />}
    </section>
  );
}

// ما ينتظر المشارك في أسئلة الفريق: ردود على طلباته لم يحسمها، وطلبات زملائه المفتوحة له (من peer.list نفسه).
// طلب زميل أجاب عنه المشارك أو لا يحق له الجواب عنه (can_answer: false من الخادم) لا ينتظره، فلا يُعد
export const pendingPeers = (d) => (d?.success && Array.isArray(d.items)
  ? d.items.filter((x) => (x.mine ? x.status === 'answered' : x.status === 'open' && x.can_answer !== false)).length
  : 0);

// درج «التوجيه والإرشاد» بعنصر <dialog> الأصلي (حبس التركيز وEsc وإعادة التركيز من المتصفح نفسه)، وورقة سفلية تحت 600px.
// يستعمله زر الكتاب والمبادرة أدناه، والمدخل الواحد «استشارة» (ConsultLauncher.jsx): درج واحد لا نسختان.
// المحتوى يُرسم والدرج مفتوح وحده، فلا يجلب شيئًا وهو مغلق. النقر على الخلفية يغلقه كـEsc.
export function GuideDrawer({ open, onClose, className = '', children, ...aria }) {
  const ref = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const d = ref.current;
    if (!d) return undefined;
    if (open && !d.open) d.showModal?.();
    if (!open && d.open) d.close?.();
    const done = () => closeRef.current?.();
    d.addEventListener('close', done);
    return () => d.removeEventListener('close', done);
  }, [open]);
  return (
    <dialog ref={ref} className={`gd-drawer${className ? ` ${className}` : ''}`} {...aria} onClick={(e) => { if (e.target === ref.current) closeRef.current?.(); }}>
      {open && children}
    </dialog>
  );
}

// زر في الكتاب والمبادرة: لوحة جانبية (GuideDrawer أعلاه). badge: عدّاد ما ينتظر في أسئلة الفريق بجانب الزر.
// focus: سياق فصل أو فحص من المبادرة (بطاقة التعثر)، فيُفتح الدرج نفسه على «اسأل خبيرًا» معبأً بدل نافذة ثانية في الصفحة.
export function GuidanceButton({ className = 'link small book-act', badge = false, open: openProp, onOpenChange, focus = null, ...panel }) {
  const [openSelf, setOpenSelf] = useState(false);
  const [count, setCount] = useState(0);
  // «إغلاق» في نموذج الخبير يعود إلى لوحة التوجيه العامة داخل الدرج نفسه، وكل فتح جديد يبدأ من النموذج
  const [back, setBack] = useState(false);
  const controlled = typeof openProp === 'boolean';
  const open = controlled ? openProp : openSelf;
  const setOpen = (o) => { if (!controlled) setOpenSelf(o); onOpenChange?.(o); };
  useEffect(() => { if (open) setBack(false); }, [open, focus]);
  useEffect(() => { if (badge) call('peer.list').then((d) => setCount(pendingPeers(d))).catch(() => {}); }, [badge, open]);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)} aria-haspopup="dialog" data-guidance-button>
        {GUIDANCE_TEXT.title}
        {badge && count > 0 && <> <span className="chip gold" data-guidance-badge aria-hidden="true">{count}</span><span className="sr-only">{`${count} ينتظر في أسئلة الفريق`}</span></>}
      </button>
      <GuideDrawer open={open} onClose={() => setOpen(false)} aria-label={focus && !back ? `اسأل خبيرًا عن «${focus.chapterTitle || ''}»` : GUIDANCE_TEXT.title}>
        <div className="gd-drawer-body">
          <button type="button" className="btn ghost sm gd-close" onClick={() => setOpen(false)}>إغلاق ✕</button>
          {focus && !back ? <AskExpert {...focus} onClose={() => setBack(true)} /> : <GuidancePanel {...panel} headingId="gd-drawer-h" />}
        </div>
      </GuideDrawer>
    </>
  );
}
