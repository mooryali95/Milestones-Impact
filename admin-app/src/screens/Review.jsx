// ════════════════════════════════════════════════════════════════
// طابور القرار: كل ما في «ينتظرني» يمر من هنا بعدّاد واحد، والبند المفتوح، وشريط قرار ثابت في أسفل الشاشة
// ════════════════════════════════════════════════════════════════
// الطابور من مخزن الصندوق نفسه (pending.js)، والقراءة والقرارات من review-kinds.jsx وreview-panels.jsx بأفعال الخادم القائمة.
// يمر بأنواع البنود نوعًا بعد نوع: ينتهي النوع فينتقل إلى الذي يليه، و«لاحقًا» يؤجل البند إلى آخر المرور.
// القرار القصير يبقى عشر ثوانٍ قابلًا للتراجع (undo-send.js) وتنتقل الشاشة فورًا إلى التالي. قرار ثانٍ أو مغادرة الشاشة أو الخروج
// يرسل ما قبله. والمتعذر يعود إلى الطابور بما كُتب فيه، ويُسمّى صاحبه في الشريط، أو في التنبيه العام إن غادر الشاشة.
// وما لا رجعة فيه (الدفع) يُسأل قبله ولا تراجع بعده. والقرار يحمل النسخة التي قُرئت، فلا يُعتمد ما لم يُقرأ.
// ما كُتب ولم يُرسل يبقى في هذه النافذة (saveDraft)، فلا يضيع بإعادة التحميل ولا بفتح الملف الكامل والعودة.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import '../review-stage.css';
import { createUndoSend, flushOnLeave } from '../../../shared/ui/undo-send.js';
import { countAr } from '../../../supabase/functions/leaders-api/count-ar.js';
import { INBOX_LADDER_AR, QUEUE_KIND_AR, UNDO_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { ageAr, INBOX_KINDS } from '../../../supabase/functions/leaders-api/inbox.js';
import { HOME_AR } from '../BackHome.jsx';
import { docTitle } from '../PageHeader.jsx';
import { openInboxItem } from '../inbox-open.js';
import { session } from '../api.js';
import { L } from '../leaders.js';
import { confirmFirst } from '../identity.js';
import { loadInbox, refreshPending, useInbox } from '../pending.js';
import { around, draftsOf, fieldBlock, formOld, formTouched, keyOf, kindsLeft, mergeQueue, nextInWalk, openOnly, readReview, reopened, reviewQuery, saveDraft, valuesOf } from '../review-flow.js';
import { REVIEW_KINDS } from '../review-kinds.jsx';
import { DecisionBar, useDockHeight } from '../DecisionBar.jsx';
import PastReturns from '../PastReturns.jsx';
import { createQueryCache } from '../query-cache.js';
import { OLD_DRAFT_AR } from '../session-draft.js';
import DocFrame from '../../../shared/ui/DocFrame.jsx';
import { useDocHtml } from '../GapInspect.jsx';
import { readQuery, useRoute, writeQuery } from '../route.js';
import { Spinner, useUI, useUnsavedGuard, useWide } from '../ui.jsx';

const whoami = () => session.load()?.user?.email || '';
const HOME = '#/leaders/overview';
const LIST_HREF = '#/leaders/waiting';
const kindAr = (k) => QUEUE_KIND_AR[k] || INBOX_KINDS[k]?.label || k;
const whoOf = (i) => String(i.participant_id || (i.to?.tab === 'participants' && i.to.id) || i.id);
// النقرة الثانية من نقر مزدوج تقع على زر البند التالي قبل قراءته: تُهمل
const once = (f) => (e) => { if (e.detail > 1) return; f(); };
const decisionsAr = (n) => countAr(n, 'قرار واحد', 'قراران', 'قرارات', 'قرارًا');
// ما قُرئ من البنود: التالي يُقرأ قبل الوصول إليه (preload). المفتاح يحمل وقت البند، فنسخة أحدث تُقرأ من جديد
const readings = createQueryCache({ ttl: 45_000, max: 8 });
const readKey = (i) => `${keyOf(i)}|${i.at || ''}`;
const readItem = (i, opts) => { const kind = REVIEW_KINDS[i.kind]; return kind.preload ? readings.fetch(readKey(i), () => kind.load(i, opts), opts) : kind.load(i, opts); };

export default function Review({ canWrite }) {
  const [now, reload] = useInbox();
  const { toast, confirm } = useUI();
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
  // later: ما أُجّل في هذا المرور بمفتاحه. يبقى في العدد ولا يمر به الانتقال حتى يعود إليه
  const [later, setLater] = useState({});
  const closed = useMemo(() => ({ ...later, ...log }), [later, log]);
  const items = box?.success ? box.items || [] : [];
  const left = items.filter((i) => !log[keyOf(i)]).length;
  const kind = INBOX_KINDS[at.kind] ? at.kind : items[0]?.kind || '';

  // الطابور: يثبت ترتيبه ما بقي النوع نفسه
  const held = useRef({ kind: '', list: [], open: null });
  const queue = useMemo(() => {
    const list = mergeQueue(held.current.kind === kind ? held.current.list : [], items.filter((i) => i.kind === kind), log, held.current.open);
    held.current = { ...held.current, kind, list };
    return list;
  }, [kind, items, log]);
  const cur = queue.find((i) => keyOf(i) === curKey && !log[curKey]) || queue.find((i) => i.id === at.item && !log[keyOf(i)]) || queue.find((i) => !closed[keyOf(i)]) || null;
  const key = cur ? keyOf(cur) : null;
  held.current.open = key;
  useEffect(() => { if (cur) writeQuery(reviewQuery(cur) + back); }, [key]); // eslint-disable-line
  const go = (i) => { setCurKey(keyOf(i)); setAt({ kind: i.kind, item: String(i.id) }); window.scrollTo({ top: 0 }); };

  // إلى التالي بعد k: من نوعه، ثم أول النوع الذي يليه. لا شيء: شاشة النهاية
  const onward = (k, shut) => { const next = nextInWalk(queue, items, k, shut, kind); if (next) go(next); else { setCurKey(null); setAt((a) => ({ ...a, item: '' })); window.scrollTo({ top: 0 }); } };
  const following = key ? nextInWalk(queue, items, key, { ...closed, [key]: true }, kind) : null;
  const skip = () => { const o = { ...later, [key]: true }; setLater(o); onward(key, { ...log, ...o }); };
  useEffect(() => { if (following && REVIEW_KINDS[following.kind]?.preload) readItem(following).catch(() => null); }, [following && readKey(following)]); // eslint-disable-line

  // قُرّر هنا ثم عاد ينتظر بتسليم أحدث (أُعيد فسُلِّم والشاشة مفتوحة): بند جديد لا «تم»
  useEffect(() => { setLog((o) => reopened(o, items)); }, [items]); // eslint-disable-line
  const live = useRef(true);
  const setForm = (k, x) => { const n = saveDraft(k, x); if (live.current) setForms(n); };
  const mark = (k, v) => setLog((o) => { const n = { ...o }; if (v) n[k] = v; else delete n[k]; return n; });

  // ── القرار المعلّق: واحد في كل وقت، والثاني يرسل الأول ──
  const [wait, setWait] = useState(null);
  const [last, setLast] = useState(null);   // آخر ما حُسم بلا تراجع: سطر يقول إنه تم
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
  // حُسم بلوحته، أو بقرار لا رجعة فيه: أُرسل وتم، فيُعلَّم وتنتقل الشاشة
  const settle = (i, text) => {
    const k = keyOf(i);
    setForm(k, null); setLast({ i, text });
    mark(k, { state: 'done', text, at: i.at });
    // ما قُرئ من بنود الشخص نفسه قديم الآن: حسم تظلّمه يفتح تقييمه الختامي
    const his = items.filter((x) => whoOf(x) === whoOf(i)).map((x) => `${keyOf(x)}|`);
    readings.invalidate((x) => x.startsWith(`${k}|`) || his.some((p) => x.startsWith(p)));
    refreshPending();
    // انتقل إلى بند آخر والحفظ جارٍ: يبقى حيث هو
    if (held.current.open === k) onward(k, { ...closed, [k]: true });
  };
  // ورقة حضور حُفظت: قد يبقى فيها من لم يُسجَّل، فيُسأل الصندوق أما زال البند ينتظر
  const recheck = async (i, text) => {
    const r = await loadInbox(true);
    if (!live.current) return;
    if (r?.success && !(r.items || []).some((x) => keyOf(x) === keyOf(i))) settle(i, text); else toast(`${text}، وما زال البند ينتظر`);
  };
  /** ما لا رجعة فيه: سؤال ثم إرسال فوري بلا مهلة. يعيد نص التعذّر ليبقى بجوار الأزرار */
  const direct = async (i, dec, values) => {
    pend.current?.flush();
    if (!(await confirm(dec.ask, { ok: dec.ok }))) return undefined;
    const k = keyOf(i), name = i.title || i.kind_ar, [action, body] = dec.request(values);
    setFailed((f) => f.filter((x) => keyOf(x.i) !== k));
    const r = await L(action, body).catch(() => null);
    if (!r?.success) {
      const text = r?.message || 'تعذّر الاتصال، فلم يُؤكد الحفظ. اقرأ البند من جديد قبل أن تعيد';
      refreshPending();
      if (live.current && held.current.open === k) return { text, read: !r || r.code === 'stale_seen' };
      // ترك البند والطلب جارٍ: يُقال التعذّر حيث هو الآن، باسم صاحبه
      if (live.current) setFailed((f) => [...f.filter((x) => keyOf(x.i) !== k), { i, name, message: text }]); else toast(`لم يُحفظ قرار ${name}: ${text}`, 'error');
      return undefined;
    }
    if (live.current) settle(i, dec.done); else { setForm(keyOf(i), null); refreshPending(); }
    return undefined;
  };
  const decide = (i, dec, values) => {
    pend.current?.flush();
    setLast(null);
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
      readings.invalidate((x) => x.startsWith(`${k}|`));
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
    onward(k, { ...closed, [k]: true });
  };
  const undo = () => { if (pend.current?.cancel()) { const { k, i } = wait; mark(k, null); setWait(null); go(i); } };

  // ما كُتب ولم يُرسل يبقى بالتنقل داخل اللوحة، ويُنبَّه المتصفح قبل إعادة التحميل وحدها
  useUnsavedGuard(Object.entries(forms).some(([k, f]) => !log[k] && formTouched(f) && items.some((i) => keyOf(i) === k)), () => {}, { back: false });
  const leave = () => { window.location.hash = fromList ? `${LIST_HREF}${listQuery ? `?${listQuery}` : ''}` : HOME; };

  const label = kind ? kindAr(kind) : 'المراجعة';
  useEffect(() => { const old = document.title; document.title = docTitle(label); return () => { document.title = old; }; }, [label]);

  if (!box) return <div className="rvw rvw-solo"><Spinner /></div>;
  if (!box.success) return <Solo title="تعذّر تحميل ما ينتظرك" text={box.message} action="أعد المحاولة" onAction={reload} onBack={leave} back={LIST_AR} />;

  const status = <Status waits={(i) => items.some((x) => keyOf(x) === keyOf(i))} wait={wait} last={last} failed={failed} onUndo={undo} onNow={() => pend.current?.flush()} onBack={(f) => { if (items.some((i) => keyOf(i) === keyOf(f.i))) go(f.i); setFailed((l) => l.filter((x) => x !== f)); }} />;
  // بقية الأنواع بأعدادها، والمؤجل منها. وعند النهاية: إلى نوع بقي فيه ما لم يُؤجَّل، ثم إلى المؤجل
  const kinds = kindsLeft(items, log, kind), other = kindsLeft(items, closed, kind)[0];
  // نوع كل ما بقي فيه مؤجَّل: اختياره عودة إليه
  const toKind = (k) => {
    const rest = items.filter((i) => i.kind === k && !log[keyOf(i)]);
    if (rest.every((i) => later[keyOf(i)])) setLater((o) => { const n = { ...o }; for (const i of rest) delete n[keyOf(i)]; return n; });
    setCurKey(null); setAt({ kind: k, item: '' }); writeQuery(`kind=${k}${back}`); window.scrollTo({ top: 0 });
  };
  const put = items.filter((i) => later[keyOf(i)] && !log[keyOf(i)]);
  const resume = () => { setLater({}); go(put[0]); };
  const many = box.capped?.length > 0 || box.skipped?.length > 0;
  const list = around(queue, key), here = queue.filter((i) => !log[keyOf(i)]).length;
  return (
    <div className={`rvw${cur && REVIEW_KINDS[cur.kind].doc ? ' has-doc' : ''}`}>
      <aside className="rvw-queue">
        <button type="button" className="rvw-back" onClick={leave}><Chevron />{LIST_AR}</button>
        {left > 0 && <p className="rvw-left" data-testid="review-left" aria-label={`${decisionsAr(left)}${many ? ' أو أكثر' : ''} بانتظارك`}><b>{left}{many && '+'}</b><span>بانتظار قرارك</span></p>}
        <h1>{label}{here > 0 && <small>{here}</small>}</h1>
        <ol aria-label={label}>
          {list.rows.map((i) => {
            const k = keyOf(i), l = log[k];
            return (
              <li key={k}><button type="button" disabled={!!l} aria-current={k === key ? 'true' : undefined} onClick={() => go(i)}>
                <Gem full={!!l} half={k === key} />
                <span><b>{i.title || i.kind_ar}</b><small>{l ? l.text : later[k] && k !== key ? 'أجّلته' : <>{i.late && <em>متأخر</em>}{i.late && (i.sub || i.days != null) ? '، ' : ''}{i.sub || ageAr(i.days)}</>}</small></span>
              </button></li>
            );
          })}
        </ol>
        {list.after > 0 && <p className="rvw-note">وبعدها {list.after}</p>}
        {/* الانتقال إلى نوع آخر قبل أن تنتهي القائمة، والمتروك يبقى في مكانه */}
        {cur && kinds.length > 0 && <ul className="rvw-kinds" aria-label="بقية ما ينتظرك">{kinds.map((x, n) => <li key={x.kind}><button type="button" className="rvw-next" onClick={() => toKind(x.kind)}>{n === 0 && <small>التالي</small>}<span>{kindAr(x.kind)}</span><b>{x.n}</b></button></li>)}</ul>}
        {box.capped?.includes(kind) && <p className="rvw-note">{INBOX_LADDER_AR.capped([label])}</p>}
        {box.skipped?.length > 0 && <p className="rvw-note">تعذّرت قراءة: {box.skipped.map(kindAr).join('، ')}</p>}
      </aside>
      {cur ? <Item key={key} i={cur} canWrite={canWrite} form={forms[key] || {}} setForm={(x) => setForm(key, x)} status={status}
        onDecide={(dec, v) => decide(cur, dec, v)} onDirect={(dec, v) => direct(cur, dec, v)} onSettle={(text) => settle(cur, text)} onRecheck={(text) => recheck(cur, text)}
        onLater={following || put.length ? skip : null} onNext={following || put.length ? () => { mark(key, { state: 'done', text: 'لم يعد ينتظر', at: cur.at }); onward(key, { ...closed, [key]: true }); } : null}
        onOwnTab={() => { own.current = true; }} queueIds={queue.map((x) => x.to?.tab === 'participants' && x.to.id).filter(Boolean)} label={label} />
        : (
          <main className="rvw-end">
            <div><Gem full={!put.length} half={put.length > 0} /><h2>{box.skipped?.includes(kind) ? `تعذّرت قراءة «${label}»` : !other && put.length ? `انتهى المرور، وبقي ${decisionsAr(put.length)} ${put.length === 1 ? 'أجّلته' : put.length === 2 ? 'أجّلتهما' : 'أجّلتها'}` : queue.length ? 'انتهت القائمة' : 'لا شيء بانتظارك هنا'}</h2>
              {other ? <button type="button" className="rvw-main" onClick={() => toKind(other.kind)}>{kindAr(other.kind)}، {other.n}</button>
                : put.length ? <button type="button" className="rvw-main" onClick={resume}>ارجع إلى ما أجّلته</button>
                  : <button type="button" className="rvw-main" onClick={leave}>ارجع إلى «{LIST_AR}»</button>}
              {!other && put.length > 0 && <button type="button" className="rvw-text" onClick={leave}>{LIST_AR}</button>}</div>
            <div className="rvw-bar">{status}</div>
          </main>
        )}
    </div>
  );
}

const Chevron = () => <svg viewBox="0 0 8 14" width="8" height="14" aria-hidden="true"><path d="M1 1l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg>;
// ممتلئ: تم. نصف: المفتوح الآن. فارغ: لم يبدأ
const Gem = ({ full, half }) => <svg className={`rvw-gem${full ? ' full' : half ? ' half' : ''}`} viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M8 1l7 7-7 7-7-7z" />{!full && half && <path className="in" d="M8 1l7 7-7 7z" />}</svg>;

function Solo({ title, text, action, onAction, onBack, back }) {
  return <div className="rvw rvw-solo"><div role="alert"><h1>{title}</h1>{text && <p>{text}</p>}
    <p><button type="button" className="rvw-main" onClick={onAction}>{action}</button><button type="button" className="rvw-text" onClick={onBack}>ارجع إلى «{back}»</button></p></div></div>;
}

// مكان واحد لحال آخر قرار: التراجع ما دام معلّقًا، أو تعذّره باسم صاحبه
function Status({ waits, wait, last, failed, onUndo, onNow, onBack }) {
  return <>
    {failed.map((f) => (
      <div className="rvw-status bad" role="alert" key={keyOf(f.i)}><span>لم يُحفظ قرار {f.name}: {f.message}</span>
        <button type="button" className="rvw-text" onClick={() => onBack(f)}>{waits(f.i) ? 'ارجع إليه' : 'حسنًا'}</button></div>
    ))}
    {!wait && last && <p className="rvw-status" role="status" data-testid="review-done"><span>{last.text}: {last.i.title || last.i.kind_ar}</span></p>}
    {wait && (
      <div className="rvw-status" role="status" data-testid="undo-toast"><span>{wait.text}: {wait.name}</span>
        <span><button type="button" className="rvw-text" onClick={onUndo} data-testid="undo-btn">{UNDO_AR.undo(wait.left)}</button>
          <button type="button" className="rvw-text soft" onClick={onNow} data-testid="undo-now">{UNDO_AR.now}</button></span></div>
    )}
  </>;
}

// القراءة التي أمامك: البند كما وصل وقت قراءته. read: ما وصل بعدها أحدث، فلا قرار حتى يُقرأ
function Item({ i, canWrite, form, setForm, status, onDecide, onDirect, onSettle, onRecheck, onLater, onNext, onOwnTab, queueIds, label }) {
  const kindOf = REVIEW_KINDS[i.kind];
  const ready0 = kindOf.preload && readings.isFresh(readKey(i)) ? readings.peek(readKey(i)) : null;
  const [st, setSt] = useState({ d: ready0?.success && !ready0.gone ? ready0 : null, at: i.at, turn: 0 });
  const [opened, setOpened] = useState(false);
  const [err, setErr] = useState('');
  const [slot, setSlot] = useState(null);
  const [side, setSide] = useState('act');   // الهاتف: القرار أو الوثيقة، وكلاهما مركّب
  const head = useRef(null);
  const live = useRef(true);
  const fresh = useRef(i);
  fresh.current = i;
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  // keep: تحديث واللوحة مفتوحة، فلا تُمحى ولا ما كُتب فيها
  const load = useCallback(async (keep = false) => {
    const x = fresh.current;
    if (!keep) setSt((s) => ({ ...s, d: null }));
    readings.invalidate((k) => k.startsWith(`${keyOf(x)}|`));
    const d = await readItem(x, { force: true }).catch(() => ({ success: false, message: 'تعذّر الاتصال بالخادم' }));
    if (live.current) { setSt((s) => (keep && !d?.success && s.d?.success ? s : { d: d || { success: false }, at: x.at, turn: keep ? s.turn : s.turn + 1 })); setOpened(false); setErr(''); }
    return d;
  }, []);
  useEffect(() => {
    head.current?.focus({ preventScroll: true });
    if (st.d) return;
    readItem(i).then((d) => live.current && setSt((s) => ({ ...s, d: d || { success: false } })), () => live.current && setSt((s) => ({ ...s, d: { success: false, message: 'تعذّر الاتصال بالخادم' } })));
  }, []); // eslint-disable-line
  const { d } = st;
  const toPage = () => openInboxItem(i, { ids: queueIds, label });
  const ready = !!d?.success && !d.gone;
  const own = openOnly(i);
  // وصلت نسخة أحدث والبند مفتوح (أُعيد تسليمه): تُقرأ أولًا. partial: يُحسم جزءًا جزءًا، فحفظ جزء منه يغيّر وقته
  const newer = ready && !own && !kindOf.partial && (i.at || null) !== (st.at || null);
  const v = ready ? kindOf.view(d, i) : null;
  const title = v?.title || i.sub || i.title;
  // سطر واحد: صاحب البند ثم ما يعرّفه ثم عمره، بلا تكرار لما في العنوان
  const who = [...new Set([i.title, ...(v?.who || [])])].filter((x) => x && x !== title);
  const doc = ready ? kindOf.doc?.(d) : null;
  const { Panel, past } = kindOf;
  const write = (x) => setForm({ ...x, at: st.at ?? null });
  const again = ['اقرأ النسخة الجديدة', () => load()];
  const page = own ? ['افتح ملفه', toPage] : d?.gone ? (onNext ? ['التالي', onNext] : null) : d && !d.success ? ['أعد المحاولة', () => load()] : newer ? again : null;
  const body = (
    <div className="rvw-body" data-side={side}>
      <p className="rvw-who">{who.join('، ')}{who.length > 0 && i.days != null ? '، ' : ''}{i.days != null && <span>{ageAr(i.days)}{i.late && <em>، متأخر</em>}</span>}</p>
      <h2 ref={head} tabIndex={-1}>{title}</h2>
      {i.why_ar && <p className="rvw-why">{i.why_ar}</p>}
      {own ? <p className="rvw-lead">فاته اليوم. يُحدَّد له يوم بديل أو تُعتمد مرحلته من ملفه.</p>
        : !d ? <Spinner />
          : !d.success ? <div role="alert" className="rvw-lead"><p>{d.message || 'تعذّر تحميل البند'}</p></div>
            : d.gone ? <p className="rvw-lead" role="status">لم يعد هذا البند ينتظر قرارك.</p>
              : <>
                {newer && <p className="rvw-notes" role="alert">وصلت نسخة أحدث من هذا البند بعد أن قرأته.</p>}
                {!newer && formOld(form, st.at) && <p className="rvw-notes" role="note">{OLD_DRAFT_AR}</p>}
                {past && <PastReturns list={past(d)} />}
                <Read key={st.turn} d={d} v={v} i={i} kindOf={kindOf} form={form} setForm={write} canWrite={canWrite} />
                {/* زر في الشريط قد يفتح حقلًا في القرار: يظهر ولو كانت الوثيقة أمامه على الهاتف */}
                {Panel && <div className="stg-pg cpd-pg rvw-panel" inert={newer ? '' : undefined} onClickCapture={(e) => { if (slot?.contains(e.target)) setSide('act'); }}>
                  <DecisionBar value={slot}><Panel key={st.turn} i={i} d={d} canWrite={canWrite !== false && !newer} settle={onSettle} reload={() => load(true)} recheck={onRecheck} next={onLater} /></DecisionBar></div>}
              </>}
      {!own && (i.to?.id || i.to?.query) && <p><button type="button" className="rvw-text" onClick={toPage}>{i.to.tab === 'participants' ? 'الملف الكامل' : 'الصفحة الكاملة'}</button></p>}
    </div>
  );
  const dock = useDockHeight();
  const foot = Panel && !page ? (
    <div className="rvw-foot" ref={dock}>
      {status}
      <div className="rvw-bar"><span className="rvw-slot stg-body" ref={setSlot} />
        {onLater && <button type="button" className="rvw-text" onClick={onLater}>لاحقًا</button>}
        {ready && canWrite === false && <small>عرض فقط: القرار لمن له صلاحية الكتابة</small>}</div>
    </div>
  ) : (
    <Bar i={i} d={ready && !Panel ? d : null} canWrite={canWrite} form={form} setForm={write} status={status} onDecide={onDecide} onLater={onLater}
      onDirect={async (dec, x) => { const bad = await onDirect(dec, x); if (!bad || !live.current) return; setErr(bad.text); if (bad.read) { await load(true); if (live.current) setErr(bad.text); } }}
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
      page={page} gone={!!d?.gone} />
  );
  return (
    <main className="rvw-item" data-side={side}>
      {doc && <div className="rvw-sides" role="group" aria-label="القرار والوثيقة">{[['act', 'القرار'], ['doc', 'الوثيقة']].map(([k, t]) => <button key={k} type="button" aria-pressed={side === k} onClick={() => { setSide(k); window.scrollTo({ top: 0 }); }}>{t}</button>)}</div>}
      {kindOf.doc ? <div className="rvw-split">{body}{doc ? <Doc doc={doc} /> : <div className="rvw-doc">{!d && <Spinner />}</div>}</div> : body}
      {foot}
    </main>
  );
}

// الوثيقة كما كتبها صاحبها، بجوار القرار
function Doc({ doc }) {
  const { html, err } = useDocHtml(doc, true);
  // بجوار القرار يتمرر في عموده، ووحده على الشاشة الضيقة بطوله الكامل
  const wide = useWide('(min-width: 1200px)');
  return <section className="rvw-doc" aria-label="وثيقة المبادرة">{err ? <p role="alert" className="rvw-lead">{err}</p> : html ? <DocFrame html={html} title="وثيقة المبادرة" jump={false} fit={!wide} key={wide} /> : <Spinner />}</section>;
}

function Read({ d, v, kindOf, form, setForm, canWrite }) {
  const { Body, Lead } = kindOf;
  return <>
    {Lead && <Lead d={d} />}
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
function Bar({ i, d, canWrite, form, setForm, status, onDecide, onDirect, onLater, opened, onGate, page, gone, err, setErr }) {
  const [busy, setBusy] = useState(false);
  const give = async (dec, x) => { if (!dec.direct) { onDecide(dec, x); return; } setBusy(true); await onDirect(dec, x); setBusy(false); };
  const list = d && canWrite !== false ? REVIEW_KINDS[i.kind].decisions(d, i, form) : [];
  const gate = d && canWrite !== false ? REVIEW_KINDS[i.kind].gate?.(d) : null;
  const open = list.find((x) => x.key === form.open && x.fields?.length);
  const values = open ? valuesOf(open.fields, form.typed?.[open.key]) : {};
  const panel = useRef(null), dock = useDockHeight();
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
    if (dec.fields?.length) setForm({ open: dec.key }); else give(dec, {});
  };
  const send = (e) => {
    e.preventDefault();
    const b = fieldBlock(open.fields, values);
    if (b) { setErr(b.text); panel.current?.querySelector(`[name="${b.name}"]`)?.focus(); return; }
    setErr(''); if (!open.direct) setForm({ open: null }); give(open, values);
  };
  const [main, ...rest] = list;
  const locked = gate && !opened;
  const effect = open ? open.effect : locked ? 'اقرأ الدليل أولًا، ثم يظهر الاعتماد' : main?.effect;
  return (
    <form className="rvw-foot" ref={dock} onSubmit={send}>
      {status}
      {open && <div className="rvw-fields" ref={panel}>{open.fields.map((f) => <Field key={f.name} f={f} value={values[f.name]} onChange={(x) => setForm({ typed: { ...form.typed, [open.key]: { ...form.typed?.[open.key], [f.name]: x } } })} />)}</div>}
      {err && <p className="rvw-err" role="alert">{err}</p>}
      <div className="rvw-bar">
        {page ? <button type="button" className="rvw-main" onClick={page[1]}>{page[0]}</button>
          : open ? <><button type="submit" className="rvw-main" disabled={busy}>{open.send || open.label}</button><button type="button" className="rvw-text" onClick={() => { setErr(''); setForm({ open: null }); }}>إلغاء</button></>
            : <>
              {locked ? <button type="button" className="rvw-main" onClick={() => onGate(gate)}>{gate.label}</button>
                : main && <button type="button" className="rvw-main" disabled={busy} onClick={once(() => press(main))}>{main.label}</button>}
              {rest.map((x) => <button key={x.key} type="button" className="rvw-text" disabled={busy} onClick={once(() => press(x))}>{x.label}</button>)}
              {gate && opened && <button type="button" className="rvw-text" onClick={() => onGate(gate)}>{gate.again}</button>}
            </>}
        {!open && !gone && onLater && <button type="button" className="rvw-text" onClick={onLater}>لاحقًا</button>}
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
