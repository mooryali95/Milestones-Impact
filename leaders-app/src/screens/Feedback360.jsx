// ════════════════════════════════════════════════════════════════
// تقييم 360 للتطوير: المشارك يقدّر نفسه، ويرشح مقيّميه بالمجموعات، ويتابع الأعداد، ثم يستلم تقريره من مستشاره
// ════════════════════════════════════════════════════════════════
// (تصور 2026-11-11، اعتمده المالك) للتطوير وحده: لا يدخل التقييم الختامي ولا الشهادة ولا ما تراه الجهة عنه.
// الحدود والسقوف والنافذة ومراسي السلم من الإعدادات العامة على الخادم (f360.mine يرسلها)، فلا رقم منها هنا.
// بعد فتح النافذة يرى أعدادًا لكل مجموعة لا من أرسل ومن لم يرسل (حماية المقيّم).
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { call } from '../api.js';
import { isFeatureOff } from '../features.js';
import { dimOf } from '../labels.js';
import { ErrorBox } from '../ui.jsx';
import { CYCLE_STATUS_AR, nominationCheck } from '../../../supabase/functions/leaders-api/feedback360.js';
import Report360 from '../../../src/lib/Report360.jsx';
import '../reading.css';
import EmailInput from '../../../shared/ui/EmailInput.jsx';
import { firstMissing, leftHintAr } from '../form-guide.js';
import { countAr } from '../../../supabase/functions/leaders-api/labels.js';
import { drafts, useUnsavedGuard } from '../unsaved.js';
import { ADVANCE_MS, AnswerRows, Choices, QuizHead } from '../Choices.jsx';
import { Row, RowLink, StepHead } from '../step.jsx';

const WAVE_AR = { t1: 'الموجة الأولى', t2: 'الموجة الثانية' };
const day = (d) => (d ? new Date(d).toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { weekday: 'long', day: 'numeric', month: 'long' }) : '');
const GROUP_HINT = {
  manager: 'يظهر تقديره باسم دوره، ويُعلَم بذلك.',
  peer: 'من يعمل معك في المستوى نفسه، ومنهم من يختلف معك.',
  report: 'من يعملون تحت إشرافك مباشرة.',
  stakeholder: 'جهة مستفيدة أو راعٍ أو عميل داخلي يرى أثر عملك.',
};

const ADD_ASK = { manager: 'من مديرك المباشر؟', peer: 'من تضيف من زملائك؟', report: 'من تضيف ممن يعملون تحت إشرافك؟', stakeholder: 'من تضيف من أصحاب المصلحة؟' };
const ABOUT = ['مرآة لممارستك من مديرك وزملائك وفريقك وأصحاب المصلحة، مقارنة بتقديرك لنفسك. يقرؤه معك مستشارك في جلسة توجيه، ثم تختار سلوكين أو ثلاثة تعمل عليها.',
  'للتطوير وحده: لا يدخل تقييمك الختامي ولا شهادتك، ولا تراه جهتك.'];

/** التقدير الذاتي: عبارة في كل شاشة، ثم مراجعة، ثم حفظ دفعة واحدة (الخادم لا يقبله ناقصًا). a وsetA في الشاشة الأم، فالخروج لا يضيعه */
function SelfRun({ items, a, setA, cycle, onSaved, onExit }) {
  const missing = () => items.indexOf(firstMissing(items, (q) => a[q.id] != null));
  // موضع العبارة، أو items.length: المراجعة
  const [at, setAt] = useState(() => { const i = missing(); return i < 0 ? items.length : i; });
  const [seen, setSeen] = useState(at === items.length);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [hint, setHint] = useState(false);
  const timer = useRef(null);
  const title = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => { window.scrollTo({ top: 0 }); title.current?.focus({ preventScroll: true }); }, [at]);
  const left = items.filter((q) => a[q.id] == null).length;
  // والحفظ جارٍ لا تعديل ولا خروج: الرد يحل محل ما هنا
  const go = (i) => { if (busy) return; clearTimeout(timer.current); if (i >= items.length) setSeen(true); setAt(i); };
  const forward = () => { setHint(false); go(seen ? items.length : at + 1); };
  const save = async () => {
    if (busy) return;
    if (left > 0) { setHint(true); go(missing()); return; }
    setHint(false);
    setBusy(true); setError('');
    const r = await call('f360.self', { cycle_id: cycle.id, answers: a });
    setBusy(false);
    if (r.success) onSaved(r); else setError(r.message);
  };
  const exit = <button type="button" className="link" aria-disabled={busy || undefined} onClick={() => { if (!busy) onExit(); }}>اخرج</button>;
  const label = (q) => q.options.find((o) => o.k === a[q.id])?.label || 'لم تُجب';
  if (at >= items.length) {
    return (
      <div className="page stp quiz" data-run="review">
        <QuizHead pos="تقديرك لنفسك" end={exit} frac={1} />
        <div className="stp-head"><h1 className="stp-title" ref={title} tabIndex={-1}>{left ? `بقي ${countAr(left, 'سؤال واحد', 'سؤالان', 'أسئلة', 'سؤالًا')}` : `أجبت عن ${countAr(items.length, 'عبارة واحدة', 'عبارتين', 'عبارات', 'عبارة')}`}</h1></div>
        <div className="stp-rows"><AnswerRows onOpen={(i) => go(i)} rows={items.map((q, i) => ({ id: i, text: q.text, value: label(q) }))} /></div>
        {error && <div className="alert err" role="alert">{error}</div>}
        <div className="stp-do"><button type="button" className="btn gold" aria-disabled={busy || left > 0} onClick={save}>{busy ? 'جارٍ الحفظ…' : left ? `بقي ${left}` : cycle.self_done ? 'حدّث تقديري' : 'احفظ تقديري'}</button></div>
        <div className="e-side"><button type="button" className="link" onClick={() => go(items.length - 1)}>السابق</button></div>
      </div>
    );
  }
  const q = items[at];
  return (
    <div className="page stp quiz" data-run="q">
      <QuizHead pos={`${at + 1} من ${items.length}`} note={dimOf(q.dimension).title} end={exit} frac={at / items.length} />
      <div key={q.id}>
        <h1 className="q-text" id="f360-q" ref={title} tabIndex={-1}>{q.text}</h1>
        {at === 0 && <p className="q-help">العبارات نفسها التي يقدّرها مقيّموك، كما تمارسها في الأشهر الثلاثة الأخيرة. التقرير يضع تقديرك بجوار تقديرهم.</p>}
        {hint && left > 0 && <p className="small muted" role="status">{leftHintAr(left)}</p>}
        <p className="retro-label">في الأشهر الثلاثة الأخيرة</p>
        <Choices className="likert" labelledby="f360-q" options={q.options} value={a[q.id] ?? null}
          onPick={(k) => { setA({ ...a, [q.id]: k }); clearTimeout(timer.current); timer.current = setTimeout(forward, ADVANCE_MS); }} />
      </div>
      <div className="quiz-nav">
        <button type="button" className="link small" disabled={at === 0} onClick={() => go(at - 1)}>السابق</button>
        <span />
        {a[q.id] != null ? <button type="button" className="link small" onClick={forward}>التالي</button> : <span />}
      </div>
    </div>
  );
}

/** إضافة مقيّم إلى مجموعة معروفة: البريد والاسم، ويبقى فيها حتى يكتفي أو تكتمل */
function AddRater({ g, data, cycle, onChange, onBack }) {
  const cap = data.settings.caps[g];
  const [f, setF] = useState({ email: '', full_name: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [added, setAdded] = useState('');
  const title = useRef(null);
  const box = useRef(null);
  useEffect(() => { window.scrollTo({ top: 0 }); title.current?.focus({ preventScroll: true }); }, [g]);
  const add = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setError(''); setAdded('');
    const r = await call('f360.nominate', { cycle_id: cycle.id, ...f, relation: g });
    setBusy(false);
    if (!r.success) { setError(r.message); return; }
    onChange(r);
    const n = (r.cycles || []).find((c) => c.id === cycle.id)?.nominees?.filter((x) => x.relation === g).length || 0;
    // البريد لاتيني وبعده رقم: يُعزل كي لا يختلط ترتيبهما في السطر العربي
    const who = `أُضيف \u2068${f.full_name.trim() || f.email.trim()}\u2069`;
    if (n >= cap) { onBack(g === 'manager' ? `${who} مديرًا مباشرًا.` : `${who}، واكتملت مجموعة ${data.groups[g]}.`); return; }
    setAdded(`${who}، والعدد الآن ${n} من ${cap}`);
    setF({ email: '', full_name: '' });
    box.current?.querySelector('input')?.focus();
  };
  return (
    <div className="page stp quiz" data-run="add">
      <QuizHead pos={data.groups[g]} note={`${cycle.nominees.filter((n) => n.relation === g).length} من ${cap}`} end={<button type="button" className="link" aria-disabled={busy || undefined} onClick={() => { if (!busy) onBack(); }}>عد إلى القائمة</button>} />
      <h1 className="q-text" ref={title} tabIndex={-1}>{ADD_ASK[g] || `من تضيف إلى ${data.groups[g]}؟`}</h1>
      <p className="q-help">{GROUP_HINT[g]}</p>
      <form className="q-form" onSubmit={add} ref={box}>
        <label className="field"><span>البريد</span>
          <EmailInput className="input ltr" type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
        <label className="field"><span>الاسم <em>(اختياري)</em></span>
          <input className="input" value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} /></label>
        {error && <div className="alert err" role="alert">{error}</div>}
        <p className="q-done" role="status">{added}</p>
        <div className="stp-do"><button className="btn gold" aria-disabled={busy || undefined}>أضف إلى القائمة</button></div>
      </form>
    </div>
  );
}

const byGroup = (cycle, g) => cycle.nominees.filter((n) => n.relation === g);
const named = (n) => <span><b>{n.full_name || n.email}</b> <span className="small muted ltr">{n.full_name ? n.email : ''}</span>{n.verification_ar ? <span className="small muted"> · {n.verification_ar}</span> : null}</span>;

/** added: ما أُضيف قبل العودة إلى هنا. unsaved: تعديل على تقديره المحفوظ لم يُحفظ، والإرسال يغلقه */
function Nominees({ data, cycle, onChange, onAdd, onSelf, lastGroup, titleRef, about, added, unsaved, onDiscard }) {
  const s = data.settings;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // المنطقة الحية تُرسم خالية ثم يصلها النص، فيُعلن
  const [done, setDone] = useState('');
  useEffect(() => { setDone(added); }, [added]);
  const check = nominationCheck(cycle.nominees, s, { selfDone: cycle.self_done });
  const sendRef = useRef(null);
  const run = async (action, body) => {
    if (busy) return false;
    setBusy(true); setError(''); setDone('');
    const r = await call(action, body);
    setBusy(false);
    if (r.success) onChange(r); else setError(r.message);
    return r.success;
  };
  const remove = async (n) => {
    if (!await run('f360.remove', { id: n.id })) return;
    setDone(`حُذف \u2068${n.full_name || n.email}\u2069`);
    // السطر زال وزره معه: التركيز إلى رأس مجموعته
    requestAnimationFrame(() => document.querySelector(`[data-row="f360-${n.relation}"] summary`)?.focus());
  };
  return (
    <>
      <StepHead main titleRef={titleRef} title="من يقيّمك؟" />
      <p className="q-done" role="status">{done}</p>
      <div className="stp-now">
        {cycle.return_note && <p role="status"><b>أعاد مستشارك القائمة بملاحظة:</b> {cycle.return_note}</p>}
        <p>رشّح من رأى عملك في الأشهر الثلاثة الأخيرة، ومنهم من يختلف معك. يعتمد مستشارك القائمة قبل أن تصلهم الدعوة.</p>
        <p className="muted">لا يصدر التقرير بأقل من {s.min_others} من غير مديرك، ولا تظهر مجموعة وحدها بأقل من {s.min_group}.</p>
      </div>
      <div className="stp-rows">
        {/* وعد المدير («يظهر باسم دوره») نص سرية، فسطره مفتوح ابتداءً */}
        {Object.entries(data.groups).map(([g, title]) => (
          <Row key={g} id={`f360-${g}`} title={title} value={`${byGroup(cycle, g).length} من ${s.caps[g]}`} open={g === 'manager' || g === lastGroup}>
            <p className="muted">{GROUP_HINT[g]}</p>
            {byGroup(cycle, g).length > 0 && (
              <ul className="q-people">
                {byGroup(cycle, g).map((n) => <li key={n.id}>{named(n)}<button type="button" className="link" aria-disabled={busy || undefined} onClick={() => remove(n)} aria-label={`حذف ${n.full_name || n.email}`}>حذف</button></li>)}
              </ul>
            )}
            {byGroup(cycle, g).length < s.caps[g] && <button type="button" className="link q-add" aria-disabled={busy || undefined} onClick={() => { if (!busy) onAdd(g); }}>{g === 'manager' ? 'أضف مديرك المباشر' : `أضف إلى ${title}`}</button>}
          </Row>
        ))}
        <RowLink title="تقديرك لنفسك" value={unsaved ? 'تعديل لم يُحفظ' : cycle.self_done ? 'تم · عدّل' : 'لم يكتمل'} aria-disabled={busy || undefined} onClick={() => { if (!busy) onSelf(); }} />
        {about}
      </div>
      {error && <div className="alert err" role="alert">{error}</div>}
      <div className="stp-do">
        {check.ok && unsaved && <p className="stp-note" role="status">عدّلت تقديرك لنفسك ولم تحفظه. افتحه واحفظه، أو <button type="button" className="link" onClick={() => { onDiscard(); setDone('بقي تقديرك المحفوظ كما هو.'); requestAnimationFrame(() => sendRef.current?.focus()); }}>أبقِ المحفوظ</button></p>}
        {!check.ok && <p className="stp-note" role="status">{check.reason === 'too_few' ? `أضف ${check.need} على الأقل من غير مديرك.` : check.reason === 'self' ? 'أكمل تقديرك الذاتي أولًا.' : 'تجاوزت حد إحدى المجموعات.'}</p>}
        <button type="button" className="btn gold" ref={sendRef} disabled={!check.ok || unsaved} aria-disabled={busy || undefined} onClick={() => run('f360.submit', { cycle_id: cycle.id })}>أرسل القائمة إلى مستشاري</button>
      </div>
    </>
  );
}

// بعد فتح النافذة: أعداد لكل مجموعة، لا أسماء
function Counts({ data, cycle, titleRef }) {
  const closed = cycle.status === 'closed';
  return (
    <section aria-labelledby="f360-counts">
      <div className="stp-head">
        <div className="stp-name">تقييم 360 للتطوير · {WAVE_AR[cycle.wave]}</div>
        <h1 className="stp-title" id="f360-counts" ref={titleRef} tabIndex={-1}>{closed ? 'أُغلقت النافذة' : 'التقديرات حتى الآن'}</h1>
      </div>
      {closed && <div className="stp-now"><p role="status">يسلّمك مستشارك تقريرك في جلسة توجيه، فتقرؤه معه أول مرة.</p></div>}
      <ul className="q-people">
        {Object.entries(data.groups).filter(([g]) => cycle.counts[g].invited > 0).map(([g, t]) => (
          <li key={g}><span>{t}</span><b>{g === 'manager' ? (cycle.counts[g].submitted ? 'أرسل ✓' : 'لم يرسل بعد') : `${cycle.counts[g].submitted} من ${cycle.counts[g].invited}`}</b></li>
        ))}
      </ul>
      {!closed && <p className="q-help">تُغلق النافذة {day(cycle.closes_at)}، ويصل التذكير من لم يرسل دون أن نخبرك من هو.</p>}
    </section>
  );
}

export default function Feedback360({ onBack }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [startErr, setStartErr] = useState('');
  const [view, setView] = useState(null);       // null: ما تقتضيه الحال، أو self، أو list، أو { add: المجموعة }
  const [group, setGroup] = useState(null);     // آخر مجموعة أضاف إليها، فتبقى مفتوحة حين يعود
  const [mine, setMine] = useState(null);       // تقديره لنفسه كما اختاره هنا، ولم يُحفظ بعد
  const load = useCallback(async () => {
    setError('');
    const r = await call('f360.mine');
    // أُخفي 360 والشاشة مفتوحة: يعود المشارك إلى ملفه بلا رسالة خطأ (مفاتيح الميزات)
    if (isFeatureOff(r) || (r.success && r.enabled === false && !r.cycles)) { onBack?.(); return; }
    if (r.success) setData(r); else setError(r.message);
  }, [onBack]);
  useEffect(() => { load(); }, [load]);
  const cycles = data?.cycles || [];
  const cycle = cycles.filter((c) => c.status !== 'cancelled').at(-1) || null;
  // ما اختاره ولم يحفظه يعود إن غادر الشاشة ورجع إليها في هذا التبويب (unsaved.js)، والدورة صاحبة المفتاح
  const key = cycle?.status === 'nominating' ? `f360-self:${cycle.id}` : null;
  useEffect(() => { if (key) setMine(drafts.take(key)); }, [key]);
  const answers = mine || data?.self_answers || {};
  const dirty = !!key && !!mine && JSON.stringify(Object.entries(mine).sort()) !== JSON.stringify(Object.entries(data?.self_answers || {}).sort());
  useUnsavedGuard(dirty, () => drafts.save(key, mine));
  const nominating = cycle?.status === 'nominating';
  const list = nominating && (view === 'list' || cycle.self_done);
  // تبدلت الشاشة: من أعلاها، والتركيز إلى عنوانها. والسؤال والإضافة ينقلانه بنفسيهما، وأول فتح لا يُمس
  const screen = !data ? null : nominating && view === 'self' ? 'self' : nominating && view?.add ? 'add' : list ? 'list' : nominating || !cycle ? 'intro' : cycle.status;
  const shown = useRef(null);
  const title = useRef(null);
  const [added, setAdded] = useState('');
  useEffect(() => {
    if (shown.current && screen && shown.current !== screen && title.current) { window.scrollTo({ top: 0 }); title.current.focus({ preventScroll: true }); }
    shown.current = screen;
  }, [screen]);
  if (error) return <div className="page stp quiz"><ErrorBox message={error} onRetry={load} /></div>;
  if (!data) return <div className="center-load"><div className="spinner" aria-label="جارٍ التحميل" /></div>;
  const start = async () => {
    setBusy(true); setStartErr('');
    const r = await call('f360.start');
    setBusy(false);
    if (r.success) { setData(r); setView('self'); } else setStartErr(r.message);
  };
  const canStart = data.enabled && (!cycle || ['closed', 'released'].includes(cycle.status)) && !!data.next?.ok;
  const wave2 = data.next?.wave === 't2';
  const startText = wave2 ? 'حان وقت الموجة الثانية: المقيّمون أنفسهم مرشحون سلفًا، فتقيس التغير.' : 'ابدأ بتقديرك لنفسك، ثم رشّح مقيّميك.';
  const startLabel = wave2 ? 'ابدأ الموجة الثانية' : 'ابدأ تقييم 360';
  const startFail = startErr && <div className="alert err" role="alert">{startErr}</div>;
  const again = canStart && (
    <>
      <div className="stp-now"><p>{startText}</p></div>
      {startFail}
      <div className="stp-do"><button type="button" className="btn gold" disabled={busy} onClick={start}>{startLabel}</button></div>
    </>
  );
  // سُلّم التقرير: الصفحة تقريره وخطته وحدهما، وما قبلهما انتهى وقته
  if (cycle?.status === 'released') {
    return (
      <div className="page narrow stack my360">
        <div className="row"><button className="link small" onClick={onBack}>→ ملفي</button></div>
        <div><p className="small muted">تقييم 360 للتطوير · {WAVE_AR[cycle.wave]}</p><h1 id="f360-report">تقريرك</h1></div>
        <Report360Section cycle={cycle} />
        {canStart && (
          <div className="card stack">
            <p className="small muted">{startText}</p>
            {startFail}
            <div className="row"><button className="btn ghost sm" disabled={busy} onClick={start}>{startLabel}</button></div>
          </div>
        )}
      </div>
    );
  }
  if (nominating && view === 'self') {
    return <SelfRun items={data.self_items} a={answers} setA={setMine} cycle={cycle} onExit={() => setView(null)}
      onSaved={(r) => { setData(r); setMine(null); setView('list'); }} />;
  }
  if (nominating && view?.add) return <AddRater g={view.add} data={data} cycle={cycle} onChange={setData} onBack={(said = '') => { setGroup(view.add); setAdded(said); setView('list'); }} />;
  const said = nominating ? data.self_items.filter((q) => answers[q.id] != null).length : 0;
  const about = <Row id="about" title="عن هذا التقييم">{ABOUT.map((x) => <p key={x}>{x}</p>)}</Row>;
  return (
    <div className="page stp quiz">
      <p className="stp-back"><button type="button" className="link" onClick={list && !cycle.self_done ? () => setView(null) : onBack}>{list && !cycle.self_done ? '→ تقييم 360' : '→ ملفي'}</button></p>
      {(!cycle || (nominating && !list)) && (
        <>
          <StepHead main titleRef={title} name={`تقييم 360 للتطوير${cycle ? ` · ${WAVE_AR[cycle.wave]}` : ''}`} title="كيف يراك من يعمل معك؟" />
          {!data.enabled && !cycle ? <div className="stp-now"><p>تقييم 360 غير متاح بعد في برنامجك.</p></div>
            : <div className="stp-now">{ABOUT.map((x) => <p key={x}>{x}</p>)}</div>}
          {again}
          {nominating && (
            <>
              <div className="stp-do"><button type="button" className="btn gold" onClick={() => setView('self')}>{said ? `تابع (${said} من ${data.self_items.length})` : 'ابدأ تقديرك لنفسك'}</button></div>
              <div className="stp-rows"><RowLink title="من يقيّمك" value={cycle.nominees.length ? countAr(cycle.nominees.length, 'مرشح واحد', 'مرشحان', 'مرشحين', 'مرشحًا') : 'لم تضف أحدًا'} onClick={() => setView('list')} /></div>
            </>
          )}
        </>
      )}
      {list && <Nominees data={data} cycle={cycle} onChange={setData} onAdd={(g) => { setAdded(''); setView({ add: g }); }} onSelf={() => { setAdded(''); setView('self'); }} lastGroup={group}
        titleRef={title} about={about} added={added} unsaved={dirty && cycle.self_done} onDiscard={() => setMine(null)} />}
      {cycle?.status === 'approval' && (
        <>
          <StepHead main titleRef={title} name={CYCLE_STATUS_AR.approval} title="قائمتك عند مستشارك" />
          <div className="stp-now"><p role="status">أرسلت القائمة، وهي بانتظار اعتماد مستشارك. تصل الدعوات بعد اعتماده.</p></div>
          <div className="stp-rows">
            <Row id="sent" title="من رشّحتهم" value={cycle.nominees.length}>
              {Object.entries(data.groups).filter(([g]) => byGroup(cycle, g).length).map(([g, t]) => <div key={g}><b>{t}</b><ul className="q-people">{byGroup(cycle, g).map((n) => <li key={n.id}>{named(n)}</li>)}</ul></div>)}
            </Row>
            {about}
          </div>
        </>
      )}
      {cycle && ['open', 'closed'].includes(cycle.status) && <><Counts data={data} cycle={cycle} titleRef={title} />{again}<div className="stp-rows">{about}</div></>}
    </div>
  );
}


// التقرير بعد التسليم، ثم خطة التطوير: سلوكان أو ثلاثة وما سيفعله في كل منها
function Report360Section({ cycle }) {
  const [r, setR] = useState(null);
  useEffect(() => { call('f360.report', { cycle_id: cycle.id }).then(setR); }, [cycle.id]);
  if (!r) return <div className="card"><p className="muted small" role="status">جارٍ تحميل تقريرك…</p></div>;
  if (!r.success) return <div className="card"><div className="alert err" role="alert">{r.message}</div></div>;
  return (
    <>
      <section aria-labelledby="f360-report"><Report360 data={r} audience="participant" /></section>
      {r.report.releasable && <Plan cycle={cycle} initial={r.cycle?.plan} />}
    </>
  );
}

function Plan({ cycle, initial }) {
  const blank = { behavior: '', action: '' };
  const [items, setItems] = useState(initial?.items?.length ? initial.items : [blank, blank]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const set = (i, k, v) => setItems(items.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const save = async () => {
    setBusy(true); setMsg('');
    const r = await call('f360.plan', { cycle_id: cycle.id, items });
    setBusy(false);
    setMsg(r.success ? 'حُفظت خطتك.' : r.message);
  };
  return (
    <section className="stack" aria-labelledby="f360-plan">
      <h2 id="f360-plan">خطتك</h2>
      <p className="muted">اختر سلوكين أو ثلاثة من التقرير، واكتب ما ستفعله في كل منها.</p>
      {items.map((x, i) => (
        <div key={i} className="grid2">
          <label className="field"><span>السلوك {i + 1}</span><input className="input" maxLength={300} value={x.behavior} onChange={(e) => set(i, 'behavior', e.target.value)} /></label>
          <label className="field"><span>ما سأفعله</span><input className="input" maxLength={500} value={x.action} onChange={(e) => set(i, 'action', e.target.value)} /></label>
        </div>
      ))}
      <div className="row">
        {items.length < 3 && <button className="link small" onClick={() => setItems([...items, blank])}>أضف سلوكًا ثالثًا</button>}
        <button className="btn gold" disabled={busy || !items.some((x) => x.behavior.trim())} onClick={save}>احفظ خطتي</button>
      </div>
      {msg && <div className="alert" role="status">{msg}</div>}
    </section>
  );
}

// مدخل «ملفي»: يظهر حين يكون التقييم مفعّلًا أو للمشارك دورة، ولا يظهر غير ذلك
export function Feedback360Entry({ onOpen }) {
  const [d, setD] = useState(null);
  useEffect(() => { call('f360.mine').then((r) => setD(r?.success ? r : null)); }, []);
  if (!d || (!d.enabled && !d.cycles?.length)) return null;
  const c = (d.cycles || []).filter((x) => x.status !== 'cancelled').at(-1);
  return (
    <div className="page narrow" style={{ paddingTop: 0 }}>
      <section className="card stack" aria-labelledby="f360-entry">
        <h2 className="as-h3" id="f360-entry">تقييم 360 للتطوير</h2>
        <p className="small muted">كيف يراك مديرك وزملاؤك وفريقك، مقارنة بتقديرك لنفسك. للتطوير وحده، ويسلّمك مستشارك تقريره في جلسة توجيه.</p>
        {c && <p className="small"><span className="chip">{CYCLE_STATUS_AR[c.status]}</span></p>}
        <div className="row"><button className="btn sm" onClick={onOpen}>{c ? 'افتح تقييم 360' : 'ابدأ تقييم 360'}</button></div>
      </section>
    </div>
  );
}
