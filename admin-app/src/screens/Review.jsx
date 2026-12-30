// ════════════════════════════════════════════════════════════════
// شاشة المراجعة: طابور نوع واحد من «ينتظرني» بجوار بنده المفتوح، وشريط قرار واحد
// ════════════════════════════════════════════════════════════════
// الطابور من مخزن الصندوق نفسه (pending.js)، والقراءة والقرارات من review-kinds.jsx بأفعال الخادم القائمة.
// القرار يبقى عشر ثوانٍ قابلًا للتراجع (undo-send.js) وتنتقل الشاشة فورًا إلى التالي. قرار ثانٍ أو مغادرة الشاشة أو الخروج
// يرسل ما قبله. والمتعذر يعود إلى الطابور بما كُتب فيه، ويُسمّى صاحبه في الشريط، أو في التنبيه العام إن غادر الشاشة.
// ما كُتب ولم يُرسل يبقى في الذاكرة (saveDraft)، فلا يضيع بفتح الملف الكامل والعودة.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import '../review-stage.css';
import { createUndoSend, flushOnLeave } from '../../../shared/ui/undo-send.js';
import { INBOX_LADDER_AR, QUEUE_KIND_AR, UNDO_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { ageAr, INBOX_KINDS } from '../../../supabase/functions/leaders-api/inbox.js';
import { HOME_AR } from '../BackHome.jsx';
import { docTitle } from '../PageHeader.jsx';
import { openInboxItem } from '../inbox-open.js';
import { session } from '../api.js';
import { L } from '../leaders.js';
import { confirmFirst } from '../identity.js';
import { loadInbox, refreshPending, useInbox } from '../pending.js';
import { around, draftsOf, fieldBlock, formTouched, keyOf, mergeQueue, nextOpen, OPEN_ONLY, readReview, reopened, reviewQuery, saveDraft, valuesOf } from '../review-flow.js';
import { REVIEW_KINDS } from '../review-kinds.jsx';
import { readQuery, useRoute, writeQuery } from '../route.js';
import { Spinner, useUI, useUnsavedGuard } from '../ui.jsx';

const whoami = () => session.load()?.user?.email || '';
const HOME = '#/leaders/overview';
const LIST_HREF = '#/leaders/waiting';

export default function Review({ canWrite }) {
  const [now, reload] = useInbox();
  const { toast } = useUI();
  // تحديث تعذّر لا يمحو الشاشة وما عليها: يبقى آخر صندوق صالح
  const good = useRef(null);
  if (now?.success) good.current = now;
  const box = now?.success ? now : good.current || now;
  // دخول جديد يفرغ المخزن المشترك: يُطلب من جديد، والشاشة وشريط التراجع باقيان
  useEffect(() => { if (!now) loadInbox(); }, [now]);
  const route = useRoute();
  const [at, setAt] = useState(() => readReview(readQuery()));
  const [curKey, setCurKey] = useState(null);
  // من أين دخل: من سطر في «القائمة الكاملة» (from=waiting) يعود إليها، ومن سواها إلى الرئيسية
  const [fromList] = useState(() => new URLSearchParams(readQuery()).get('from') === 'waiting');
  // تصفية القائمة التي جاء منها (list): يعود إليها كما تركها
  const [listQuery] = useState(() => new URLSearchParams(new URLSearchParams(readQuery()).get('list') || '').toString());
  const LIST_AR = fromList ? 'القائمة الكاملة' : HOME_AR;
  // يبقى في رابط كل بند، فلا يضيع طريق العودة بإعادة التحميل
  const back = fromList ? `&from=waiting${listQuery ? `&list=${encodeURIComponent(listQuery)}` : ''}` : '';
  // رابط آخر وصل الشاشة وهي مفتوحة (البحث، زر الرجوع): يفتح بنده
  useEffect(() => {
    const q = readReview(readQuery());
    if (q.kind !== at.kind || q.item !== at.item) { setAt(q); setCurKey(null); }
  }, [route]); // eslint-disable-line
  // log: ما قُرر هنا، بمفتاحه: { state: waiting | sending | done, text }. forms: ما كُتب لكل بند، يبقى بالتنقل ويعود بالتراجع
  const [log, setLog] = useState({});
  const [forms, setForms] = useState(() => draftsOf(whoami()));
  const [failed, setFailed] = useState([]);
  const items = box?.success ? box.items || [] : [];
  const counts = useMemo(() => items.reduce((c, i) => { if (!log[keyOf(i)]) c[i.kind] = (c[i.kind] || 0) + 1; return c; }, {}), [items, log]);
  const kind = INBOX_KINDS[at.kind] ? at.kind : items[0]?.kind || '';

  // الطابور: يثبت ترتيبه ما بقي النوع نفسه
  const held = useRef({ kind: '', list: [], open: null });
  const queue = useMemo(() => {
    const list = mergeQueue(held.current.kind === kind ? held.current.list : [], items.filter((i) => i.kind === kind), log, held.current.open);
    held.current = { ...held.current, kind, list };
    return list;
  }, [kind, items, log]);
  const cur = queue.find((i) => keyOf(i) === curKey && !log[curKey]) || queue.find((i) => i.id === at.item && !log[keyOf(i)]) || queue.find((i) => !log[keyOf(i)]) || null;
  const key = cur ? keyOf(cur) : null;
  held.current.open = key;
  useEffect(() => { if (cur) writeQuery(reviewQuery(cur) + back); }, [key]); // eslint-disable-line
  const go = (i) => { setCurKey(keyOf(i)); setAt({ kind: i.kind, item: String(i.id) }); window.scrollTo({ top: 0 }); };

  // قُرّر هنا ثم عاد ينتظر بتسليم أحدث (أُعيد فسُلِّم والشاشة مفتوحة): بند جديد لا «تم»
  useEffect(() => { setLog((o) => reopened(o, items)); }, [items]); // eslint-disable-line
  const live = useRef(true);
  const setForm = (k, x) => { const n = saveDraft(k, x); if (live.current) setForms(n); };
  const mark = (k, v) => setLog((o) => { const n = { ...o }; if (v) n[k] = v; else delete n[k]; return n; });

  // ── القرار المعلّق: واحد في كل وقت، والثاني يرسل الأول ──
  const [wait, setWait] = useState(null);
  const pend = useRef(null);
  // الدليل يفتح تبويبًا فوق الشاشة: إخفاؤها ليس مغادرة على الحاسوب. الهاتف قد يجمّد الصفحة المخفية فيُرسل فيه فورًا
  const own = useRef(false);
  useEffect(() => {
    live.current = true;
    const off = flushOnLeave(window, () => pend.current, () => own.current && window.matchMedia('(pointer: fine)').matches);
    const seen = () => { if (document.visibilityState === 'visible') own.current = false; };
    document.addEventListener('visibilitychange', seen);
    return () => { live.current = false; off(); document.removeEventListener('visibilitychange', seen); pend.current?.flush(); };
  }, []);
  const decide = (i, dec, values) => {
    pend.current?.flush();
    const k = keyOf(i), name = i.title || i.kind_ar, [action, body] = dec.request(values), by = whoami();
    const back = (message) => {
      if (!live.current) { toast(`لم يُحفظ قرار ${name}: ${message}`, 'error'); return; }
      mark(k, null);
      setFailed((f) => [...f.filter((x) => keyOf(x.i) !== k), { i, name, message }]);
    };
    const send = async ({ keepalive }) => {
      if (live.current) { setWait((w) => (w?.k === k ? null : w)); mark(k, { state: 'sending', text: dec.done }); }
      // دخل حساب آخر من نافذة أخرى: القرار لصاحبه وحده
      if (whoami() !== by) { back(whoami() ? 'تغيّر حساب الدخول، فلم يُرسل' : 'انتهت الجلسة قبل إرساله'); return { success: false }; }
      const r = await L(action, { ...body, queue: { kind: i.kind, id: i.id, at: i.at } }, { keepalive }).catch(() => null);
      const bad = !r?.success ? r?.message || 'تعذّر الاتصال، فلم يُؤكد الحفظ' : dec.fixed?.(r);
      if (bad) back(bad);
      else { dec.after?.(r); setForm(k, null); if (live.current) mark(k, { state: 'done', text: [dec.done, dec.note?.(r)].filter(Boolean).join('. '), at: i.at }); }
      refreshPending();
      return bad ? { success: false } : r;
    };
    const u = createUndoSend({ send, onTick: (left) => live.current && setWait({ k, i, name, text: dec.done, left }) });
    pend.current = u;
    setFailed((f) => f.filter((x) => keyOf(x.i) !== k));
    mark(k, { state: 'waiting', text: dec.done });
    u.start();
    const next = nextOpen(queue, k, { ...log, [k]: true });
    if (next) go(next); else window.scrollTo({ top: 0 });
  };
  const undo = () => { if (pend.current?.cancel()) { const { k, i } = wait; mark(k, null); setWait(null); go(i); } };

  // ما كُتب ولم يُرسل يبقى بالتنقل داخل اللوحة، ويُنبَّه المتصفح قبل إعادة التحميل وحدها
  useUnsavedGuard(Object.entries(forms).some(([k, f]) => !log[k] && formTouched(f) && items.some((i) => keyOf(i) === k)), () => {}, { back: false });
  const leave = () => { window.location.hash = fromList ? `${LIST_HREF}${listQuery ? `?${listQuery}` : ''}` : HOME; };

  const label = QUEUE_KIND_AR[kind] || INBOX_KINDS[kind]?.label || 'المراجعة';
  useEffect(() => { const old = document.title; document.title = docTitle(label); return () => { document.title = old; }; }, [label]);

  if (!box) return <div className="rvw rvw-solo"><Spinner /></div>;
  if (!box.success) return <Solo title="تعذّر تحميل ما ينتظرك" text={box.message} action="أعد المحاولة" onAction={reload} onBack={leave} back={LIST_AR} />;

  const pos = cur ? queue.findIndex((i) => keyOf(i) === key) + 1 : 0;
  const status = <Status waits={(i) => items.some((x) => keyOf(x) === keyOf(i))} wait={wait} failed={failed} onUndo={undo} onNow={() => pend.current?.flush()} onBack={(f) => { if (items.some((i) => keyOf(i) === keyOf(f.i))) go(f.i); setFailed((l) => l.filter((x) => x !== f)); }} />;
  // النوع التالي بعد المفتوح بترتيب الصندوق ثم من أوله، فلا يدور الانتقال بين نوعين ويفوت غيرهما
  const order = Object.keys(INBOX_KINDS), here = order.indexOf(kind);
  const other = [...order.slice(here + 1), ...order.slice(0, Math.max(here, 0))].find((k) => k !== kind && counts[k] > 0);
  const toOther = () => { setAt({ kind: other, item: '' }); writeQuery(`kind=${other}${back}`); window.scrollTo({ top: 0 }); };
  const list = around(queue, key);
  return (
    <div className="rvw">
      <aside className="rvw-queue">
        <button type="button" className="rvw-back" onClick={leave}><Chevron />{LIST_AR}</button>
        <h1>{label}</h1>
        {cur && <p className="rvw-pos">{pos} من {queue.length}</p>}
        <ol aria-label={label}>
          {list.rows.map((i) => {
            const k = keyOf(i), l = log[k];
            return (
              <li key={k}><button type="button" disabled={!!l} aria-current={k === key ? 'true' : undefined} onClick={() => go(i)}>
                <Gem full={!!l} />
                <span><b>{i.title || i.kind_ar}</b><small>{l ? l.text : <>{i.late && <em>متأخر</em>}{i.late && (i.sub || i.days != null) ? '، ' : ''}{i.sub || ageAr(i.days)}</>}</small></span>
              </button></li>
            );
          })}
        </ol>
        {list.after > 0 && <p className="rvw-note">وبعدها {list.after}</p>}
        {/* الانتقال إلى نوع آخر قبل أن تنتهي القائمة، والمتروك يبقى في مكانه */}
        {cur && other && <button type="button" className="rvw-next" onClick={toOther}><small>التالي</small><span>{QUEUE_KIND_AR[other] || INBOX_KINDS[other].label}</span><b>{counts[other]}</b></button>}
        {box.capped?.includes(kind) && <p className="rvw-note">{INBOX_LADDER_AR.capped([label])}</p>}
        {box.skipped?.length > 0 && <p className="rvw-note">تعذّرت قراءة: {box.skipped.map((k) => QUEUE_KIND_AR[k] || INBOX_KINDS[k]?.label || k).join('، ')}</p>}
      </aside>
      {cur ? <Item key={key} i={cur} canWrite={canWrite} form={forms[key] || {}} setForm={(x) => setForm(key, x)} status={status}
        onDecide={(dec, v) => decide(cur, dec, v)} onLater={nextOpen(queue, key, { ...log, [key]: true }) ? () => go(nextOpen(queue, key, { ...log, [key]: true })) : null}
        onOwnTab={() => { own.current = true; }} queueIds={queue.map((x) => x.to?.tab === 'participants' && x.to.id).filter(Boolean)} label={label} />
        : (
          <main className="rvw-end">
            <div><Gem full /><h2>{box.skipped?.includes(kind) ? `تعذّرت قراءة «${label}»` : queue.length ? 'انتهت القائمة' : 'لا شيء بانتظارك هنا'}</h2>
              {other ? <button type="button" className="rvw-main" onClick={toOther}>{QUEUE_KIND_AR[other] || INBOX_KINDS[other].label}، {counts[other]}</button>
                : <button type="button" className="rvw-main" onClick={leave}>ارجع إلى «{LIST_AR}»</button>}</div>
            <div className="rvw-bar">{status}</div>
          </main>
        )}
    </div>
  );
}

const Chevron = () => <svg viewBox="0 0 8 14" width="8" height="14" aria-hidden="true"><path d="M1 1l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg>;
const Gem = ({ full }) => <svg className={`rvw-gem${full ? ' full' : ''}`} viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M8 1l7 7-7 7-7-7z" /></svg>;

function Solo({ title, text, action, onAction, onBack, back }) {
  return <div className="rvw rvw-solo"><div role="alert"><h1>{title}</h1>{text && <p>{text}</p>}
    <p><button type="button" className="rvw-main" onClick={onAction}>{action}</button><button type="button" className="rvw-text" onClick={onBack}>ارجع إلى «{back}»</button></p></div></div>;
}

// مكان واحد لحال آخر قرار: التراجع ما دام معلّقًا، أو تعذّره باسم صاحبه
function Status({ waits, wait, failed, onUndo, onNow, onBack }) {
  return <>
    {failed.map((f) => (
      <div className="rvw-status bad" role="alert" key={keyOf(f.i)}><span>لم يُحفظ قرار {f.name}: {f.message}</span>
        <button type="button" className="rvw-text" onClick={() => onBack(f)}>{waits(f.i) ? 'ارجع إليه' : 'حسنًا'}</button></div>
    ))}
    {wait && (
      <div className="rvw-status" role="status" data-testid="undo-toast"><span>{wait.text}: {wait.name}</span>
        <span><button type="button" className="rvw-text" onClick={onUndo} data-testid="undo-btn">{UNDO_AR.undo(wait.left)}</button>
          <button type="button" className="rvw-text soft" onClick={onNow} data-testid="undo-now">{UNDO_AR.now}</button></span></div>
    )}
  </>;
}

function Item({ i, canWrite, form, setForm, status, onDecide, onLater, onOwnTab, queueIds, label }) {
  const kindOf = REVIEW_KINDS[i.kind];
  const [d, setD] = useState(null);
  const [opened, setOpened] = useState(false);
  const [err, setErr] = useState('');
  const head = useRef(null);
  const load = useCallback(() => { setD(null); if (kindOf) kindOf.load(i).then(setD, () => setD({ success: false, message: 'تعذّر الاتصال بالخادم' })); }, [i.kind, i.id]); // eslint-disable-line
  useEffect(() => { load(); head.current?.focus({ preventScroll: true }); }, [load]);
  const toPage = () => openInboxItem(i, { ids: queueIds, label });
  const ready = !!d?.success && !d.gone;
  const v = ready ? kindOf.view(d, i) : null;
  const own = OPEN_ONLY[i.kind];
  const title = v?.title || i.sub || i.title;
  // سطر واحد: صاحب البند ثم ما يعرّفه ثم عمره، بلا تكرار لما في العنوان
  const who = [i.title, ...(v?.who || [])].filter((x) => x && x !== title);
  return (
    <main className="rvw-item">
      <div className="rvw-body">
        <p className="rvw-who">{who.join('، ')}{who.length && i.days != null ? '، ' : ''}{i.days != null && <span>{ageAr(i.days)}{i.late && <em>، متأخر</em>}</span>}</p>
        <h2 ref={head} tabIndex={-1}>{title}</h2>
        {i.why_ar && <p className="rvw-why">{i.why_ar}</p>}
        {own ? <p className="rvw-lead">{own[1]}</p>
          : !d ? <Spinner />
            : !d.success ? <div role="alert" className="rvw-lead"><p>{d.message || 'تعذّر تحميل البند'}</p></div>
              : d.gone ? <p className="rvw-lead" role="status">لم يعد هذا البند ينتظر قرارك.</p>
                : <Read d={d} v={v} kindOf={kindOf} form={form} setForm={setForm} canWrite={canWrite} />}
        {!own && (i.to?.id || i.to?.query) && <p><button type="button" className="rvw-text" onClick={toPage}>{i.to.tab === 'participants' ? 'الملف الكامل' : 'الصفحة الكاملة'}</button></p>}
      </div>
      <Bar key={i.kind + i.id} i={i} d={ready ? d : null} canWrite={canWrite} form={form} setForm={setForm} status={status} onDecide={onDecide} onLater={onLater}
        opened={opened} err={err} setErr={setErr}
        onGate={async (gate) => {
          // النافذة تُفتح مع النقرة نفسها ثم توجَّه، وإلا حجبها المتصفح بعد انتظار الرابط
          if (await confirmFirst()) return;
          onOwnTab();
          const w = window.open('', '_blank');
          const r = await gate.run();
          if (!r?.success) { w?.close(); setErr(r?.message || 'تعذّر فتح الدليل'); return; }
          if (w) { w.opener = null; w.location.href = r.url; } else window.location.assign(r.url);
          setErr(''); setOpened(true);
        }}
        page={own ? [own[0], toPage] : d?.gone ? (onLater ? ['التالي', onLater] : null) : d && !d.success ? ['أعد المحاولة', load] : null} />
    </main>
  );
}

function Read({ d, v, kindOf, form, setForm, canWrite }) {
  const { Body } = kindOf;
  return <>
    {v.notes?.length > 0 && <ul className="rvw-notes">{v.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
    {v.facts?.length > 0 && <dl className="rvw-facts">{v.facts.map(([n, l]) => <div key={`${l}${n}`}><dd>{n}</dd><dt>{l}</dt></div>)}</dl>}
    {(v.blocks || []).map((b) => (
      <section key={b.h}><h2>{b.h}</h2>
        {b.list ? <p>{b.list.map((x, n) => <React.Fragment key={x}>{n > 0 && (b.ltr ? <br /> : '، ')}<bdi>{x}</bdi></React.Fragment>)}</p> : <p><bdi>{b.text}</bdi></p>}
        {b.href && /^https:\/\//.test(b.href) && <p><a className="rvw-text" href={b.href} target="_blank" rel="noopener noreferrer">صفحته المهنية</a></p>}
      </section>
    ))}
    {Body && <Body d={d} form={form} set={setForm} canWrite={canWrite} />}
  </>;
}

// شريط القرار: زر ذهبي واحد في كل حال. قرار له حقول يفتحها فوق الشريط، ويصير الذهبي زر إرسالها
function Bar({ i, d, canWrite, form, setForm, status, onDecide, onLater, opened, onGate, page, err, setErr }) {
  const list = d && canWrite !== false ? REVIEW_KINDS[i.kind].decisions(d, i, form) : [];
  const gate = d && canWrite !== false ? REVIEW_KINDS[i.kind].gate?.(d) : null;
  const open = list.find((x) => x.key === form.open && x.fields?.length);
  const values = open ? valuesOf(open.fields, form.typed?.[open.key]) : {};
  const panel = useRef(null);
  useEffect(() => { if (open) panel.current?.querySelector('textarea, select, input')?.focus(); }, [form.open]); // eslint-disable-line
  const press = (dec) => {
    const b = dec.block?.();
    if (b) {
      setErr(b.text || b);
      // الحقل الناقص في الجسم: يُفتح صفه ويُنقل إليه التركيز
      if (b.open) document.querySelector(b.open)?.click();
      if (b.focus) setTimeout(() => document.querySelector(b.focus)?.focus(), 0);
      return;
    }
    setErr('');
    if (dec.fields?.length) setForm({ open: dec.key }); else onDecide(dec, {});
  };
  const send = (e) => {
    e.preventDefault();
    const b = fieldBlock(open.fields, values);
    if (b) { setErr(b.text); panel.current?.querySelector(`[name="${b.name}"]`)?.focus(); return; }
    setErr(''); setForm({ open: null }); onDecide(open, values);
  };
  const [main, ...rest] = list;
  const locked = gate && !opened;
  const effect = open ? open.effect : locked ? 'اقرأ الدليل أولًا، ثم يظهر الاعتماد' : main?.effect;
  return (
    <form className="rvw-foot" onSubmit={send}>
      {status}
      {open && <div className="rvw-fields" ref={panel}>{open.fields.map((f) => <Field key={f.name} f={f} value={values[f.name]} onChange={(x) => setForm({ typed: { ...form.typed, [open.key]: { ...form.typed?.[open.key], [f.name]: x } } })} />)}</div>}
      {err && <p className="rvw-err" role="alert">{err}</p>}
      <div className="rvw-bar">
        {page ? <button type="button" className="rvw-main" onClick={page[1]}>{page[0]}</button>
          : open ? <><button type="submit" className="rvw-main">{open.send || open.label}</button><button type="button" className="rvw-text" onClick={() => { setErr(''); setForm({ open: null }); }}>إلغاء</button></>
            : <>
              {locked ? <button type="button" className="rvw-main" onClick={() => onGate(gate)}>{gate.label}</button>
                : main && <button type="button" className="rvw-main" onClick={() => press(main)}>{main.label}</button>}
              {rest.map((x) => <button key={x.key} type="button" className="rvw-text" onClick={() => press(x)}>{x.label}</button>)}
              {gate && opened && <button type="button" className="rvw-text" onClick={() => onGate(gate)}>{gate.again}</button>}
            </>}
        {!open && !d?.gone && !(page && page[1] === onLater) && onLater && <button type="button" className="rvw-text" onClick={onLater}>لاحقًا</button>}
        {d && canWrite === false ? <small>عرض فقط: القرار لمن له صلاحية الكتابة</small> : effect && <small>{effect}</small>}
      </div>
    </form>
  );
}

function Field({ f, value, onChange }) {
  const groups = f.options ? [...new Set(f.options.map((o) => o.group || ''))] : [];
  const opt = (o) => <option key={o.value} value={o.value} disabled={o.off}>{o.label}</option>;
  return (
    <label><span>{f.label}{f.hint && <small> {f.hint}</small>}</span>
      {f.options ? <select name={f.name} value={value} onChange={(e) => onChange(e.target.value)}><option value="">اختر…</option>
        {groups.map((g) => (g ? <optgroup key={g} label={g}>{f.options.filter((o) => o.group === g).map(opt)}</optgroup> : f.options.filter((o) => !o.group).map(opt)))}</select>
        : f.line ? <input name={f.name} dir="auto" value={value} maxLength={f.max} onChange={(e) => onChange(e.target.value)} />
          : <textarea name={f.name} dir="auto" rows={3} value={value} maxLength={f.max} onChange={(e) => onChange(e.target.value)} />}
    </label>
  );
}
