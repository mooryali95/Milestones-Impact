// ════════════════════════════════════════════════════════════════
// «أرسل تنبيهًا» (تصور التنبيهات، المرحلة ب): لمن، والنص، وكيف يصل، ثم معاينة، ثم الإرسال، وبجانبه السجل
// ════════════════════════════════════════════════════════════════
// المستلمون والمستثنون والبريد كما سيصل من الخادم (broadcast.ts). وأي تعديل بعد المعاينة يلغيها: لا يُرسل ما لم يُرَ.
// ومن صفحة دفعة أو مجموعة أو جهة يُفتح ومستلموه محددون (aim)، ومعه طريق العودة إليها (broadcast-seed.js).
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { dateTime, L } from '../leaders.js';
import { Empty, Spinner, useUI } from '../ui.jsx';
import { StagePage } from '../Stage.jsx';
import { clearSeed, keepIds, keptForm, seeded as handed } from '../broadcast-seed.js';
import { useSessionDraft } from '../session-draft.js';
import { searchMatcher } from '../../../supabase/functions/leaders-api/search-text.js';
import {
  BROADCAST_AUDIENCE, BROADCAST_BODY_MAX, BROADCAST_CHANNEL, BROADCAST_RESULT, BROADCAST_TARGET, BROADCAST_TITLE_MAX, cleanAudience, cleanMessageDraft,
} from '../../../supabase/functions/leaders-api/broadcast.js';
import { countAr } from '../../../supabase/functions/leaders-api/labels.js';
import { deliveryAr } from '../../../supabase/functions/leaders-api/mail-center.js';

// rid: مفتاح الإرسال، يبقى مع المسودة حتى يصل الرد، فإعادة الإرسال بعد انقطاع أو تحديث الصفحة لا ترسل مرتين
const EMPTY = { kind: 'people', id: '', channel: 'both', title: '', body: '', target: 'home', rid: '', sent: '' };
// بصمة ما أُرسل: يُعرف بها أن المكتوب تغيّر بعد المحاولة، ولا تُحفظ معها أسماء ولا معرّفات
const mark = (f) => { let h = 5381; for (const c of JSON.stringify(payload(f))) h = (h * 33 + c.codePointAt(0)) >>> 0; return h.toString(36); };
const SHOWN = 8;
const CHIPS = 12;
const POLL_MS = 4000;
const TONE = { queued: 'warn', bounced: 'bad', failed: 'bad' };
const payload = (f) => ({ audience: { kind: f.kind, id: f.id, ids: f.ids, ...(f.unread ? { unread_of: f.unread } : {}) }, channel: f.channel, title: f.title, body: f.body, target: f.target || null });

// سبب المنع تحت حقله نفسه، والحقل يشير إليه
const Miss = ({ err, at }) => (err?.at === at ? <small id={`bc-e-${at}`} className="la-err" role="alert">{err.text}</small> : null);
const missing = (err, at) => (err?.at === at ? { 'aria-invalid': true, 'aria-describedby': `bc-e-${at}` } : {});

function PeoplePicker({ people, ids, onChange, err }) {
  const [q, setQ] = useState('');
  const [allNames, setAllNames] = useState(false);
  const hits = useMemo(() => {
    if (!q.trim()) return [];
    const hit = searchMatcher(q);
    return people.filter((p) => !ids.includes(p.id) && hit(`${p.name} ${p.org || ''}`)).slice(0, SHOWN);
  }, [q, people, ids]);
  const byId = useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);
  const picked = ids.map((id) => byId.get(id)).filter(Boolean);
  // من جدول المشاركين قد يأتي موقوف أو مدموج: لا اسم له هنا، وتذكره المعاينة بسببه
  const unnamed = ids.length - picked.length;
  return (
    <div className="bc-people">
      {ids.length > 1 && (
        <div className="stg-h"><span aria-live="polite">المختارون <b>{ids.length}</b>{unnamed > 0 && <span className="stg-m">، منهم {unnamed} لا يصلهم والسبب في المعاينة</span>}</span>
          <button type="button" className="stg-act quiet" onClick={() => onChange([])}>أزل الكل</button></div>
      )}
      {picked.length > 0 && (
        <ul className="bc-picked" aria-label="المختارون">{(allNames ? picked : picked.slice(0, CHIPS)).map((p) => (
          <li key={p.id}><bdi>{p.name}</bdi>
            <button type="button" aria-label={`أزل ${p.name}`} onClick={() => onChange(ids.filter((x) => x !== p.id))}>×</button></li>
        ))}
        {!allNames && picked.length > CHIPS && <li><button type="button" className="bc-more" onClick={() => setAllNames(true)}>اعرض الباقين ({picked.length - CHIPS})</button></li>}</ul>
      )}
      <label className="bc-field"><span>ابحث بالاسم أو الجهة</span>
        <input id="bc-who" type="search" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" {...missing(err, 'who')} /><Miss err={err} at="who" /></label>
      {q.trim() && (hits.length ? (
        <ul className="bc-hits">{hits.map((p) => (
          <li key={p.id}><button type="button" onClick={() => { onChange([...ids, p.id]); setQ(''); }}>
            <bdi>{p.name}</bdi><small>{[p.org, p.test && 'حساب اختبار'].filter(Boolean).join('، ')}</small></button></li>
        ))}</ul>
      ) : <p className="stg-m">لا أحد بهذا الاسم.</p>)}
    </div>
  );
}

function Preview({ p, busy, onSend, onBack }) {
  // النموذج أطول من الشاشة: التركيز ينقل النظر وقارئ الشاشة إلى المعاينة حين تظهر
  const head = useRef(null);
  useEffect(() => { head.current?.focus(); }, []);
  return (
    <section className="bc-preview stg-sec" aria-labelledby="bc-pv-h" data-testid="bc-preview">
      <h2 id="bc-pv-h" ref={head} tabIndex={-1}>قبل الإرسال</h2>
      <ul className="bc-sum">
        <li className="is-main">يصل إلى {p.count}</li>
        {p.skipped.length > 0 && <li className="is-warn">يُستثنى {p.skipped.length}</li>}
        {p.muted > 0 && <li>في المنصة وحدها {p.muted}: أوقفوا هذا البريد</li>}
        {p.bounced > 0 && <li className="is-warn">في المنصة وحدها {p.bounced}: بريدهم مرتد</li>}
      </ul>
      {p.later > 0 && <p className="bc-note" role="note">حصة البريد اليوم لا تتسع للكل: {p.later} من {p.mails} رسالة تنتظر في الصندوق وتخرج حين تتسع.</p>}
      {p.count > 0 && <details open={p.count <= SHOWN}><summary>المستلمون ({p.count})</summary><p className="bc-names">{p.names.map((n, i) => <React.Fragment key={i}>{i > 0 && '، '}<bdi>{n}</bdi></React.Fragment>)}</p></details>}
      {p.skipped.length > 0 && <details open={p.count === 0}><summary>لا يصلهم ({p.skipped.length})</summary>
        <ul className="bc-skip">{p.skipped.map((s, i) => <li key={i}><bdi>{s.name}</bdi> <small>{s.why}</small></li>)}</ul></details>}
      {p.html && <>
        <p className="stg-m">{p.mails > 0 ? 'البريد كما يصل أولهم:' : 'النص كما يصل أولهم في مركز رسائله، بلا بريد:'}</p>
        <iframe className="ml-frame bc-frame" title="معاينة التنبيه" srcDoc={p.html} sandbox="" />
      </>}
      <div className="stg-line-acts">
        <button type="button" className="stg-do" onClick={onSend} disabled={busy || !p.count}>{busy ? 'يُرسل…' : `أرسل إلى ${p.count}`}</button>
        <button type="button" className="stg-act quiet" onClick={onBack} disabled={busy}>عدّل</button>
      </div>
    </section>
  );
}

// مقروء عند الكل، أو عند بعضهم، أو لم يقرأه أحد بعد: من وصله في مركز رسائله وحده يُعدّ
const readAr = ({ read, reached }) => (read === 0 ? 'لم يُقرأ في المنصة بعد' : read === reached ? 'مقروء في المنصة عند الكل' : `مقروء في المنصة عند ${read} من ${reached}`);

// onCopy وonRest لمن يرسل وحده. onRest: لا يظهر قبل اكتمال الإرسال، ولا لما قرأه الجميع
function LogRow({ x, busy, onCopy, onRest }) {
  const [d, setD] = useState(null);
  const open = async (e) => { if (e.currentTarget.open && !d) setD(await L('admin.broadcast-log', { id: x.id })); };
  const one = d?.items?.[0];
  return (
    <li className="bc-row">
      <p className="stg-n"><bdi>{x.title}</bdi><small>إلى <bdi>{x.who}</bdi>، {BROADCAST_CHANNEL[x.channel]?.label}</small><small>{dateTime(x.created_at)}، أرسله <bdi>{x.sent_by}</bdi></small></p>
      <div className="bc-tally">
        {Object.entries(BROADCAST_RESULT).filter(([k]) => x.tally[k] > 0).map(([k, l]) => <span key={k} className={TONE[k] ? `is-${TONE[k]}` : ''}>{l} {x.tally[k]}</span>)}
        {Object.entries(x.delivery || {}).map(([k, n]) => { const [l, tone] = deliveryAr(k); return <span key={`d-${k}`} data-delivery={k} className={tone === 'bad' || tone === 'warn' ? `is-${tone}` : ''}>{l} {n}</span>; })}
        {x.tally.pending > 0 && <span>قيد الإرسال {x.tally.pending}</span>}
      </div>
      {x.finished_at && x.reached > 0 && <p className="bc-read">{readAr(x)}</p>}
      {onCopy && (
        <div className="bc-acts">
          {x.finished_at && x.reached > x.read && <button type="button" className="stg-act" disabled={busy} onClick={() => onRest(x)}>أرسله لمن لم يقرأه</button>}
          <button type="button" className="stg-act quiet" disabled={busy} onClick={() => onCopy(x)}>انسخه إلى تنبيه جديد</button>
        </div>
      )}
      <details onToggle={open}><summary>النص والمستلمون</summary>
        <p className="bc-body"><bdi>{x.body}</bdi></p>
        {!d ? <Spinner /> : !d.success ? <p className="la-err" role="alert">{d.message}</p>
          : <ul className="bc-skip">{(one?.people || []).map((p, i) => <li key={i}><bdi>{p.name}</bdi> <small>{BROADCAST_RESULT[p.result] || 'قيد الإرسال'}{p.delivery ? `، ${p.delivery[0]}` : ''}</small></li>)}</ul>}
      </details>
    </li>
  );
}

export default function Broadcast({ canWrite }) {
  const { toast, confirm } = useUI();
  const [opt, setOpt] = useState(null);
  const [log, setLog] = useState(null);
  // ما كُتب يبقى حتى يُرسل: النص والقناة في مسودة الجلسة، والأشخاص في الذاكرة وحدها (broadcast-seed.js)
  const [text, setText, draft] = useSessionDraft('broadcast', EMPTY);
  // ما سلّمته الصفحة التي جاء منها، وإلا ما تركه في نموذج لم يُرسل
  const [from] = useState(() => { const s = handed(); return s.ids.length || s.aim ? { ...s, fresh: true } : keptForm(); });
  const [ids, setIds] = useState(from.ids);
  // مستلمون محددون باسمهم: دفعة أو مجموعة أو جهة، أو من لم يقرأ تنبيهًا سابقًا (unread)
  const [aim, setAim] = useState(from.aim);
  const [back] = useState(from.back);
  const f = { ...text, ids, unread: aim?.unread || '' };
  const [pv, setPv] = useState(null);
  const [err, setErr] = useState(null);   // { at: الحقل، أو فارغ لرد الخادم, text }
  const [busy, setBusy] = useState(false);
  const form = useRef(null);
  // ما في النموذج الآن: معاينة طُلبت لغيره لا تُعرض، فلا يُرسل ما لم يُرَ
  const now = useRef('');
  now.current = JSON.stringify(payload(f));
  const whom = useRef(null);
  const aimAt = (a) => setText((o) => ({ ...o, kind: a.kind, id: a.id || '' }));
  useEffect(() => { clearSeed(); if (aim) aimAt(aim); else if (from.fresh) aimAt({ kind: 'people' }); }, []); // eslint-disable-line
  useEffect(() => { keepIds(ids, { aim, back: aim || ids.length ? back : null }); }, [ids, aim, back]);
  const loadLog = useCallback(() => L('admin.broadcast-log').then(setLog), []);
  const loadOpt = useCallback(() => { setOpt(null); L('admin.broadcast-options').then(setOpt); }, []);
  useEffect(() => { loadLog(); if (canWrite) loadOpt(); }, [loadLog, loadOpt, canWrite]);
  // ما زال يُرسل: يُقرأ السجل حتى يكتمل. ما انقطع تكمله المهمة الساعية، فلا يُسأل عنه بلا نهاية
  const sending = !!log?.items?.some((x) => !x.finished_at && Date.now() - Date.parse(x.created_at) < 5 * 60_000);
  useEffect(() => { if (!sending) return undefined; const t = setTimeout(loadLog, POLL_MS); return () => clearTimeout(t); }, [sending, log, loadLog]);
  const set = ({ ids: people, ...x }) => { if (people) setIds(people); if (Object.keys(x).length) setText((o) => ({ ...o, ...x })); setPv(null); setErr(null); };
  const reset = () => { draft.clear(); setAim(null); setIds([]); setPv(null); setErr(null); };
  // «ابدأ من جديد» يمسح المكتوب، ولا ينسى من جاء ليراسلهم
  const restart = () => { const a = aim, picked = back ? ids : []; reset(); if (a && !a.unread) { setAim(a); aimAt(a); } else if (picked.length) { setIds(picked); aimAt({ kind: 'people' }); } };
  // «غيّر المستلمين»: تُفتح القائمة على ما كان محددًا، والتركيز ينتقل إليها لأن زره يغيب
  const change = () => { setAim(null); set({}); whom.current = true; };
  useEffect(() => { if (whom.current && !aim) { whom.current = null; document.getElementById('bc-who')?.focus(); } }, [aim]);
  // نص تنبيه سابق في النموذج: يُسأل قبل أن يحل محل ما كُتب ولم يُرسل، وبمفتاح إرسال جديد
  const reuse = async (x, to) => {
    const wrote = (f.title.trim() || f.body.trim()) && (f.title !== x.title || f.body !== x.body);
    if (wrote && !(await confirm('في النموذج تنبيه لم يُرسل. يحل محله نص هذا التنبيه؟', { ok: 'ضع نصه' }))) return;
    if (to) { setAim(to); setIds([]); } else if (aim?.unread) setAim(null);
    set({ title: x.title, body: x.body, target: x.target || '', channel: x.channel, rid: '', sent: '', ...(to ? { kind: to.kind, id: '' } : {}) });
    // بعد أن يُغلق السؤال ويعيد التركيز إلى زره
    setTimeout(() => { form.current?.scrollIntoView?.({ block: 'start' }); form.current?.focus({ preventScroll: true }); }, 0);
  };
  const rest = (x) => reuse(x, {
    kind: 'people', unread: x.id, label: `من لم يقرأ «${x.title}»`,
    note: `${countAr(x.reached - x.read, 'واحد', 'اثنان', 'أشخاص', 'شخصًا')} حتى الآن${x.channel === 'both' ? '، وقد يكون بعضهم قرأه في بريده' : ''}. أسماؤهم في المعاينة.`,
  });

  const look = async () => {
    const who = cleanAudience(payload(f).audience).error, title = cleanMessageDraft({ ...f, body: '.' }).error, body = cleanMessageDraft(f).error;
    if (who || title || body) {
      const at = who ? 'who' : title ? 'title' : 'body';
      setErr({ at, text: who || title || body });
      document.getElementById(`bc-${at}`)?.focus();
      return;
    }
    const asked = now.current;
    setBusy(true);
    const r = await L('admin.broadcast-preview', payload(f));
    setBusy(false);
    if (now.current !== asked) return;
    if (r.success) { setErr(null); setPv(r); } else setErr({ text: r.message });
  };
  const send = async () => {
    setBusy(true);
    const rid = f.rid || crypto.randomUUID(), sum = mark(f);
    if (!f.rid) setText((o) => ({ ...o, rid, sent: sum }));
    const r = await L('admin.broadcast-send', { ...payload(f), expect: pv.count, request_id: rid });
    setBusy(false);
    if (!r.success) { setErr({ text: r.message }); if (r.code === 'changed') setPv(null); return; }
    // المحاولة السابقة وصلت وانقطع ردها، ثم عُدّل النص: ما خرج هو الأول، والنص الجديد يبقى لمن أراد إرساله
    if (r.repeated && f.rid && f.sent !== sum) {
      setText((o) => ({ ...o, rid: '', sent: '' })); setPv(null); loadLog();
      setErr({ text: 'أُرسل هذا التنبيه في المحاولة السابقة بنصه الأول، وتجده في «ما أُرسل». لإرسال النص الجديد راجعه ثم أرسل.' });
      return;
    }
    toast(`يُرسل الآن إلى ${r.count}، ونتيجته في السجل`);
    reset();
    loadLog();
  };
  const list = { cohort: opt?.cohorts, group: opt?.groups, org: opt?.orgs }[f.kind];

  const sent = (
      <section aria-labelledby="bc-log-h">
        <h2 id="bc-log-h">ما أُرسل</h2>
        {!log ? <Spinner /> : !log.success ? <p className="la-err" role="alert">{log.message}</p>
          : !log.items.length ? <Empty>لم يُرسل تنبيه بعد.</Empty>
            : <ul className="bc-log">{log.items.map((x) => <LogRow key={x.id} x={x} busy={busy} onCopy={canWrite ? (y) => reuse(y) : null} onRest={rest} />)}</ul>}
      </section>
  );
  return (
    <div className="bc" data-section="broadcast">
    <StagePage className="ml-pg" side={canWrite ? sent : null} sideLabel="ما أُرسل">
      {back && <p className="bc-back"><a className="stg-act quiet" href={back.href}>عُد إلى {back.label}</a></p>}
      {canWrite && log?.ready === false && <p className="la-err" role="alert">الإرسال ينتظر تطبيق ترحيل سجله في قاعدة البيانات.</p>}
      {canWrite && (!opt ? <Spinner /> : !opt.success ? <p className="la-err" role="alert">{opt.message} <button type="button" className="stg-act" onClick={loadOpt}>حاول مرة أخرى</button></p> : (
        <section className="bc-form" aria-label="تنبيه جديد" ref={form} tabIndex={-1}>
          {draft.restored && (f.title || f.body) && <p className="stg-m" role="status">استعدنا مسودتك. <button type="button" className="stg-act" onClick={restart}>ابدأ من جديد</button></p>}
          {aim ? (
            <div className="bc-aim"><p>إلى <b><bdi>{aim.label}</bdi></b><small>{aim.note}</small></p>
              <button type="button" className="stg-act quiet" onClick={change}>غيّر المستلمين</button></div>
          ) : <fieldset className="bc-set"><legend>لمن؟</legend>
            <div className="bc-kinds">{Object.entries(BROADCAST_AUDIENCE).map(([k, l]) => (
              <label key={k} className="bc-radio"><input type="radio" name="bc-kind" checked={f.kind === k} onChange={() => set({ kind: k, id: '', ids: [] })} /> {l}</label>
            ))}</div>
            {f.kind === 'people' ? <PeoplePicker people={opt.people} ids={f.ids} err={err} onChange={(next) => set({ ids: next })} /> : (
              <label className="bc-field"><span>اختر {BROADCAST_AUDIENCE[f.kind]}</span>
                <select id="bc-who" value={f.id} {...missing(err, 'who')} onChange={(e) => set({ id: e.target.value })}>
                  <option value="">{list?.length ? 'اختر من القائمة' : 'لا شيء في القائمة'}</option>
                  {(list || []).map((x) => <option key={x.id} value={x.id}>{x.cohort ? `${x.name}، ${x.cohort}` : x.name}</option>)}
                </select><Miss err={err} at="who" /></label>
            )}
          </fieldset>}
          <label className="bc-field"><span>العنوان</span>
            <input id="bc-title" value={f.title} maxLength={BROADCAST_TITLE_MAX} {...missing(err, 'title')} onChange={(e) => set({ title: e.target.value })} /><Miss err={err} at="title" /></label>
          <label className="bc-field"><span>النص <small>{f.body.length} من {BROADCAST_BODY_MAX}</small></span>
            <textarea id="bc-body" rows={5} value={f.body} maxLength={BROADCAST_BODY_MAX} {...missing(err, 'body')} onChange={(e) => set({ body: e.target.value })} /><Miss err={err} at="body" /></label>
          <fieldset className="bc-set"><legend>كيف يصل؟</legend>
            <div className="bc-kinds">{Object.entries(BROADCAST_CHANNEL).map(([k, c]) => (
              <label key={k} className="bc-radio"><input type="radio" name="bc-channel" checked={f.channel === k} aria-describedby={f.channel === k ? 'bc-how' : undefined} onChange={() => set({ channel: k })} /> {c.label}</label>
            ))}</div>
            <p className="stg-m" id="bc-how">{BROADCAST_CHANNEL[f.channel].hint}</p>
          </fieldset>
          <label className="bc-field"><span>زر يفتح في المنصة</span>
            <select value={f.target} onChange={(e) => set({ target: e.target.value })}>
              <option value="">بلا زر</option>
              {Object.entries(BROADCAST_TARGET).map(([k, t]) => <option key={k} value={k}>{t.label}</option>)}
            </select></label>
          {err && !err.at && <p className="la-err" role="alert">{err.text}</p>}
          {!pv && <div><button type="button" className="stg-do" onClick={look} disabled={busy || log?.ready === false}>{busy ? 'تُحضَّر…' : 'عاين قبل الإرسال'}</button></div>}
        </section>
      ))}
      {pv && <Preview p={pv} busy={busy} onSend={send} onBack={() => setPv(null)} />}
      {!canWrite && sent}
    </StagePage>
    </div>
  );
}
