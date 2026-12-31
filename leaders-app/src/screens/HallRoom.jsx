// ════════════════════════════════════════════════════════════════
// غرفة تحكم القاعة للخبير (/x/h/<الدفعة>): زر واحد لكل مرحلة، من جواله وهو أمام الحضور
// ════════════════════════════════════════════════════════════════
// ما يراه المشاركون في شاشة العرض المستقلة (HallDisplay.jsx، /x/s/<الدفعة>)، وهنا ما يحتاجه الخبير ليمضي: أين نحن، وكم أجاب، والزر.
// ما عدا ذلك مطوي في «المزيد». السؤال قبل ما لا رجوع فيه يُعرض هنا مكان الصفوف، والمؤقت فوقه يعد.
// المنطق وحراسه في shared/hall/useHall.js (لوحة الإدارة نفسها)، ونص كل مرحلة في hall-room.js
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import '../hall-room.css';
import HallView, { TEAM_AR, TEAM_COLOR, Q_AR, OPT_AR, CONF_AR } from '../../../shared/hall/HallView.jsx';
import { STEPS, roundsAr, useHall } from '../../../shared/hall/useHall.js';
import { timerLabel } from '../../../shared/hall/HallTimer.jsx';
import { HALL_STAGE_AR, hallWorkshopLabel, publicView } from '../../../supabase/functions/leaders-api/hall.js';
import { HALL_ROOM_AR as T, hallTransient, peopleFilters, roomStage, seatLine, splitChoices } from '../hall-room.js';
import { useAwake } from '../awake.js';
import { usePhone, useSheetHistory } from '../xp-sheet.js';
import { Row } from '../step.jsx';
import { Notice, useNotice } from '../ui.jsx';

const TEAMS = Object.keys(TEAM_AR).filter((t) => t !== 'persona');
const Fold = (p) => <Row className="stp-row hr-fold" {...p} />;
const short = (t, n) => (t && t.length > n ? `${t.slice(0, n)}…` : t || '');

// خيار واحد من عدة: معين يمتلئ، والأسهم من المتصفح (radio)
function Choices({ label, name, value, options, onPick }) {
  return (
    <fieldset className="hr-choices"><legend className="sr-only">{label}</legend>
      {options.map(([k, t, say]) => (
        <label key={k} className={k === value ? 'on' : undefined}><input type="radio" name={name} checked={k === value} onChange={() => onPick(k)} />
          <span><b>{t}</b>{say && <small>{say}</small>}</span></label>
      ))}
    </fieldset>
  );
}

// الشريط السفلي: الفعل الواحد، وبجانبه ما يؤخره
const Bar = ({ children }) => <div className="hr-bar"><div>{children}</div></div>;
// الزر الواحد يتبدّل فعله في مكانه (السؤال مكان ما فتحه، والعودة مكان الخطوة): نقرة ثانية سهوًا لا تقع على ما حلّ محله
const CALM_MS = 450;
const Calm = createContext(false);
const Go = React.forwardRef(function Go({ held = false, onClick, ...p }, ref) {
  const wait = useContext(Calm) || held;
  return <button ref={ref} type="button" className="btn gold hr-go" aria-disabled={wait || undefined} onClick={() => { if (!wait) onClick(); }} {...p} />;
});

function OpenForm({ v, busy, act, cohortId }) {
  const [form, setForm] = useState({ mode: 'live', topic: '', where: '' });
  const [need, setNeed] = useState(false);
  const box = useRef(null);
  const topics = v.topics || [], shops = v.workshops || [];
  const topic = form.topic || (topics.length === 1 ? topics[0].id : '');
  const auto = shops.some((w) => w.open) ? T.whereAuto : T.whereNone;
  const chosen = shops.find((w) => w.id === form.where);
  const go = () => {
    if (!topic) { setNeed(true); box.current?.focus(); return; }
    act('open', { cohort_id: cohortId, mode: form.mode, topic_id: topic, ...(form.where ? { workshop_session_id: form.where } : {}) });
  };
  return (
    <>
      <label className="hr-field"><span>{T.topic}</span>
        <select ref={box} className="input" aria-required="true" aria-invalid={(need && !topic) || undefined} aria-describedby={need && !topic ? 'hr-need' : undefined} value={topic} disabled={!topics.length} onChange={(e) => setForm({ ...form, topic: e.target.value })}>
          <option value="">{topics.length ? T.topicPick : T.topicNone}</option>
          {topics.map((t) => <option key={t.id} value={t.id}>{t.title_ar}</option>)}
        </select></label>
      {!topics.length ? <p className="hr-soft">{T.topicEmpty}</p> : need && !topic && <p id="hr-need" className="hr-bad" role="alert">{T.topicNeed}</p>}
      <h3 className="hr-h">{T.mode}</h3>
      <Choices label={T.mode} name="hr-mode" value={form.mode} options={T.modes} onPick={(mode) => setForm({ ...form, mode })} />
      {form.mode === 'live' && <Fold id="where" title={T.where} value={chosen ? chosen.title : auto}>
        <label className="hr-field"><span>{T.whereLabel}</span>
          <select className="input" value={form.where} onChange={(e) => setForm({ ...form, where: e.target.value })}>
            <option value="">{auto}</option>{shops.map((w) => <option key={w.id} value={w.id}>{hallWorkshopLabel(w)}</option>)}
          </select></label>
        <p className="hr-soft">{T.whereRule}</p></Fold>}
      <Bar><Go disabled={busy || !topics.length} onClick={go}>{T.open}</Go></Bar>
    </>
  );
}

function Split({ v, busy, onSplit, onStay, onBack }) {
  const all = splitChoices(v);
  const [k, setK] = useState(all[0].k);
  const cur = all.find((x) => x.k === k) || all[0];
  return (
    <>
      <h2 className="hr-big is-text" tabIndex={-1} data-hr-head>{T.splitHow}</h2>
      <Choices label={T.splitHow} name="hr-split" value={cur.k} options={all.map((x) => [x.k, x.name, x.say])} onPick={setK} />
      <p className="hr-soft">{T.splitRule}</p>
      <Bar><Go disabled={busy} onClick={() => (cur.k === 'stay' ? onStay() : onSplit(cur.k))}>{cur.go}</Go>
        <button type="button" className="hr-side" onClick={onBack}>{T.wait}</button></Bar>
    </>
  );
}

function Person({ p, v, can, busy, act }) {
  const [role, setRole] = useState(null);
  const sid = v.session.id;
  const send = (body, ok) => act('assign', { session_id: sid, participant_id: p.id, ...body }, ok);
  const verdict = p.choice ? `حكمه: ${OPT_AR[p.choice]}${p.confidence ? ` (${CONF_AR[p.confidence]})` : ''}` : '';
  return (
    <div className="hr-person">
      {(p.title || p.org) && <p className="hr-soft">{[p.title, p.org].filter(Boolean).join('، ')}</p>}
      {(verdict || p.stances?.length > 0 || p.note) && <p>{[verdict, p.stances?.length ? `موقفه: ${p.stances.map((k) => OPT_AR[k]).join('، ')}` : '', p.note ? `«${p.note}»` : ''].filter(Boolean).join('. ')}</p>}
      {can && <>
        <div className="hr-seg" role="group" aria-label={T.inTeam}>{TEAMS.map((t) => <button key={t} type="button" aria-pressed={p.team === t} disabled={busy} onClick={() => p.team !== t && send({ team: t })}>{TEAM_AR[t]}</button>)}</div>
        <div className="hr-acts">
          {!p.leader && <button type="button" className="link" disabled={busy} onClick={() => send({ leader: true }, 'صار قائد الجولة')}>{T.leader}</button>}
          {p.persona ? <button type="button" className="link" disabled={busy} onClick={() => send({ persona: false })}>{T.personaEnd}</button>
            : <button type="button" className="link" aria-expanded={role != null} onClick={() => setRole(role == null ? v.session.persona_ar || 'راعي المشروع' : null)}>{T.persona}</button>}
        </div>
        {role != null && !p.persona && (
          <form onSubmit={async (e) => { e.preventDefault(); if (role.trim() && await send({ persona: true, persona_ar: role.trim() }, 'أُسندت الشخصية')) setRole(null); }}>
            <label className="hr-field"><span>{T.personaAsk}</span><input className="input" autoFocus maxLength={200} value={role} onChange={(e) => setRole(e.target.value)} /></label>
            <button className="btn ghost" disabled={busy || !role.trim()}>{T.personaOk}</button>
          </form>
        )}
      </>}
    </div>
  );
}

function People({ v, can, busy, act, start, status, onBack }) {
  const [only, setOnly] = useState(start);
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(null);
  const filters = peopleFilters(v, only);
  const term = q.trim();
  const found = (filters.find((f) => f[0] === only) || filters.at(-1))[2];
  // المفتوح يبقى مكانه ولو خرج من التصفية بفعل صاحبه (نُقل إلى فريق)، فلا يختفي ما يُعمل عليه
  const rows = (v.people || []).filter((p) => (found.includes(p) || p.id === sel) && (!term || p.name.includes(term)));
  return (
    <>
      <h2 className="hr-big is-text" tabIndex={-1} data-hr-head>{T.people}</h2>
      {status && <p className="hr-soft">{status}</p>}
      {TEAMS.some((t) => v.teams?.[t]?.count) && <p className="hr-soft">{T.teams}: {TEAMS.filter((t) => v.teams?.[t]?.count).map((t) => `${TEAM_AR[t].replace(/^فريق /, '')} ${v.teams[t].present} من ${v.teams[t].count}`).join('، ')}</p>}
      <div className="hr-seg" role="group" aria-label="تصفية المشاركين">{filters.map(([k, l, p]) => <button key={k} type="button" aria-pressed={only === k} onClick={() => { setOnly(k); setSel(null); }}>{l} {p.length}</button>)}</div>
      <input className="input hr-find" type="search" aria-label={T.find} placeholder={T.find} value={q} onChange={(e) => setQ(e.target.value)} />
      <ul className="hr-list">{rows.map((p) => (
        <li key={p.id}><button type="button" className="hr-who" aria-expanded={sel === p.id} onClick={() => setSel(sel === p.id ? null : p.id)}>
          <i style={p.team ? { background: TEAM_COLOR[p.team] } : undefined} aria-hidden="true" /><span><b>{p.name}</b><small>{seatLine(p, TEAM_AR, v.session.persona_ar)}</small></span></button>
          {sel === p.id && <Person key={p.id} p={p} v={v} can={can} busy={busy} act={act} />}</li>
      ))}</ul>
      {!rows.length && <p className="hr-soft">{T.nobody}</p>}
      <Bar><Go onClick={onBack}>{T.back}</Go></Bar>
    </>
  );
}

const ScreenLink = ({ href }) => <a className="link hr-link" href={href} target="_blank" rel="noopener">{T.screenOpen}</a>;

function More({ v, h, can, busy, screen, onSplit }) {
  const list = v.sentences || [], s = v.session, a = s.mode === 'live' && v.attendance;
  const chosen = h.picked || v.sentence?.id || '';
  return (
    <Fold id="more" title={T.more}>
      {can && list.length > 0 && <Fold id="sentences" h={3} title={T.sentences}>
        <label className="hr-field"><span>{T.sentencePick}</span>
          <select className="input" value={chosen} onChange={(e) => h.setPick(e.target.value)} disabled={busy}>
            {!chosen && <option value="">{T.sentences}</option>}
            {list.map((x) => <option key={x.id} value={x.id}>{x.sort}. {Q_AR[x.question]}{x.text_ar ? `: ${short(x.text_ar, 60)}` : ''}</option>)}
          </select></label>
        {h.picked && h.picked !== v.sentence?.id && <button type="button" className="btn ghost" disabled={busy} aria-disabled={h.held || undefined} onClick={h.show}>{T.sentenceShow}</button>}
      </Fold>}
      {can && s.mode === 'live' && <Fold id="stages" h={3} title={T.stages} value={HALL_STAGE_AR[s.stage]}>
        <div className="hr-seg" role="group" aria-label={T.stages}>{STEPS.map((k) => <button key={k} type="button" aria-pressed={s.stage === k} disabled={busy || (k === 'reveal' && !v.sentence)} onClick={() => h.goStage(k)}>{HALL_STAGE_AR[k]}</button>)}</div>
      </Fold>}
      <Fold id="screen" h={3} title={T.screen}><p className="hr-soft">{T.screenHow}</p><ScreenLink href={screen} /></Fold>
      {a && <Fold id="attend" h={3} title={T.where} value={a.workshop && a.rounds ? `${a.eligible} من ${a.total}` : null}>
        <p className="hr-soft">{!a.workshop ? 'لم تُربط القاعة بجلسة ورشة، فلن يُكتب منها حضور.' : !a.rounds ? `الحضور يُكتب في «${a.workshop.title}» عند الإغلاق، لمن يجيب عن 60% من الجولات المكشوفة.`
          : `لو أُغلقت الآن: حضور ${a.eligible} من ${a.total} في «${a.workshop.title}» (أجابوا عن ${roundsAr(a.need)} على الأقل، والمكشوف ${a.rounds}).`}</p></Fold>}
      {s.code && <p className="hr-code">{T.code} <b dir="ltr">{s.code}</b></p>}
      {can && <div className="hr-acts">{(s.mode === 'self' || (s.stage !== 'enter' && s.stage !== 'train')) && <button type="button" className="link" disabled={busy} onClick={onSplit}>{T.resplit}</button>}
        <button type="button" className="link" disabled={busy} onClick={h.close}>{T.close}</button></div>}
    </Fold>
  );
}

/** cohort: { id, name }. screen: عنوان شاشة العرض. onExit: عودة إلى «الجلسات والحضور» (backLabel) */
export default function HallRoom({ cohort, call, screen, onExit, backLabel }) {
  const [note, say] = useNotice();
  const [page, setPage] = useState(null);       // 'split' أو 'people:<تصفية>'
  const [ask, setAsk] = useState(null);         // { text, ok, done }
  const [ended, setEnded] = useState(null);     // [نص، خطأ؟]
  const [face, setFace] = useState('');
  const wide = usePhone('(min-width: 960px)');
  const root = useRef(null);
  // المؤقت يعدّ فوق السؤال، فلا يُكتب فيه وقت يتجمّد
  const confirm = useCallback((text, { ok }) => new Promise((done) => setAsk({ text: text.replace(/ متابعة؟$/, '').replace(/، وبقي من الوقت [^.]*/, ''), ok, done, from: document.activeElement })), []);
  const from = useRef(null);
  const answer = (yes) => { from.current = yes ? null : ask.from; setAsk(null); ask.done(yes); };
  // تراجع: التركيز يعود إلى ما ضُغط، أو إلى الزر الواحد حين أُعيد رسمه بعد السؤال
  const closed = useRef(false);
  const h = useHall({ cohortId: cohort.id, call, toast: say, confirm, oneButton: true,
    onActed: (key) => { if (key === 'split' || key === 'step') setPage(null); if (key === 'open') { closed.current = false; setEnded(null); } if (key !== 'assign') window.scrollTo?.(0, 0); },
    onClosed: (text, bad) => { closed.current = true; setPage(null); setEnded([text, bad]); } });
  const { v, busy, held, left } = h;
  useEffect(() => { if (!ask && from.current) { (from.current.isConnected ? from.current : h.main.current)?.focus?.({ preventScroll: true }); from.current = null; } }, [ask]);
  const sid = v?.session?.id || '';
  useAwake(!!sid);
  const shown = `${page || ''}|${!!ask}|${!!ended}|${sid}`;
  useEffect(() => { const t = setTimeout(() => setFace(shown), CALM_MS); return () => clearTimeout(t); }, [shown]);
  // أُغلقت من جهاز آخر: يُقال ذلك، ولا يُعرض نموذج فتح قاعة كأنها لم تكن. وسؤال مفتوح عن قاعة لم تعد قائمة يُلغى
  const had = useRef('');
  useEffect(() => {
    if (had.current && !sid && !closed.current) { setPage(null); setEnded([T.endedElse, false]); }
    if (had.current !== sid && ask) answer(false);
    had.current = sid;
  }, [sid]);
  // زر الرجوع في الهاتف من صفحة داخل الغرفة يعود إلى الغرفة، لا إلى «الجلسات»
  useSheetHistory(!!page, () => setPage(null));
  const inner = useRef(false);
  useEffect(() => { if (page || ended) { window.scrollTo?.(0, 0); root.current?.querySelector('[data-hr-head]')?.focus({ preventScroll: true }); }
    // عاد إلى الغرفة وما ضغطه زال: التركيز على الزر الواحد
    else if (inner.current && document.activeElement === document.body) h.main.current?.focus({ preventScroll: true });
    inner.current = !!page; }, [page, ended]);
  const back = <button type="button" className="link hr-exit" onClick={onExit}>{backLabel}</button>;
  const frame = (title, body, side = null) => (
    <Calm.Provider value={face !== shown}><section ref={root} className={`page hr${side ? ' has-side' : ''}`} aria-label={T.title} data-stage={v?.session?.stage || 'none'}>
      <div className="hr-main">
        <div className="hr-top"><h1 className="hr-title" id="hr-title">{title}</h1>{!page && back}</div>
        <Notice note={note} onClose={() => say(null)} />
        {h.lost && v && <p className="hr-bad" role="status">{hallTransient(h.lost.code) ? T.lost : <>{h.lost.message} <a className="link" href={location.pathname}>{T.again}</a></>}</p>}
        {body}
      </div>
      {side}
    </section></Calm.Provider>
  );
  if (ended) return frame(cohort.name || T.title, <><h2 className="hr-big is-text" tabIndex={-1} data-hr-head>{T.ended}</h2><p className={ended[1] ? 'hr-bad' : undefined} role={ended[1] ? 'alert' : 'status'}>{ended[0]}</p>
    <Bar><Go onClick={onExit}>{backLabel}</Go></Bar></>);
  if (!v) return frame(cohort.name || T.title, h.lost ? null : <p className="hr-soft" role="status">جارٍ التحميل…</p>);
  const can = v.can_control !== false;
  if (!v.session) return frame(cohort.name || T.title, <><h2 className="hr-big is-text">{can ? T.opening : T.none}</h2>{can ? <OpenForm v={v} busy={busy} act={h.act} cohortId={cohort.id} /> : <p className="hr-soft">{T.noControl}</p>}</>);

  const st = roomStage(v, left, timerLabel(left));
  const people = (k) => setPage(`people:${k}`);
  const go = { train: () => h.goStage('train'), split: () => setPage('split'), round: () => (v.sentence || v.session.mode === 'live' ? h.act('step', { session_id: sid, stage: 'round' }) : h.act('step', { session_id: sid, sentence_id: v.sentences[0].id, stage: 'round' })), reveal: () => h.reveal('اكشف الآن'), next: h.next, close: h.close };
  const view = wide && <aside className="hr-view" aria-label={T.seen}><p className="hr-soft">{T.seen}</p><HallView view={publicView(v)} timer={timerLabel(left)} /><ScreenLink href={screen} /></aside>;
  const asked = ask && (
    <div className="hr-ask" role="alertdialog" aria-labelledby="hr-ask" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); answer(false); } }}>
      <p id="hr-ask">{ask.text}</p>
      <Bar><Go onClick={() => answer(true)}>{ask.ok}</Go><button type="button" className="hr-side" autoFocus onClick={() => answer(false)}>{T.wait}</button></Bar>
    </div>
  );
  if (page === 'split' && can) return frame(st.title, <>{asked}<div hidden={!!ask}><Split v={v} busy={busy} onSplit={(k) => (k === 'keep' ? h.keep() : h.doSplit(k))} onStay={() => (v.session.stage === 'split' ? setPage(null) : h.goStage('split'))} onBack={() => setPage(null)} /></div></>, view);
  if (page?.startsWith('people')) return frame(st.title, <People v={v} can={can} busy={busy} act={h.act} start={page.slice(7)} status={st.clock ? `${st.clock}، ${st.say}` : ''} onBack={() => setPage(null)} />, view);
  return frame(st.title, <>
    {st.big != null ? <p className="hr-big"><b>{st.big}</b> <span>{st.unit}</span></p> : <p className={`hr-big${st.clock ? '' : ' is-text'}${st.soon ? ' is-soon' : ''}`} {...(st.clock ? { role: 'timer', 'aria-label': 'وقت الإجابة', dir: 'ltr' } : {})}>{st.clock || st.head}</p>}
    {st.say && <p className="hr-say">{st.say}</p>}
    {st.text && <p className={`hr-text${v.revealed ? ' is-why' : ''}`}>{st.text}</p>}
    {st.note && <p className="hr-soft">{st.note}</p>}
    {/* ما تحت السؤال يُخفى ولا يُزال: «تراجع» يعود إلى المفتوح والمختار كما كانا */}
    {asked}
    <div hidden={!!ask}>
      {!can && <p className="hr-soft">{T.noControl} {T.seeOnly}</p>}
      <div className="hr-rows">
        {can && st.own && <Fold id="own" title={T.only} value={st.own.line}>{st.own.by.map((x) => <p key={x}>{x}</p>)}<p className="hr-soft">{T.onlyRule}</p></Fold>}
        {st.rows.map(([k, n]) => <button key={k} type="button" className="hr-row" onClick={() => people(k)}><span>{{ hand: T.hands, away: T.away, out: T.out, free: T.free }[k]}</span><small>{n}</small></button>)}
        <button type="button" className="hr-row" onClick={() => people('all')}><span>{T.people}</span><small>{(v.people || []).length}</small></button>
        <More v={v} h={h} can={can} busy={busy} screen={screen} onSplit={() => setPage('split')} />
      </div>
      {can && <Bar><Go ref={h.main} disabled={busy} held={held} onClick={() => go[st.go[0]]()}>{st.go[1]}</Go>
        {st.plus && <button type="button" className="hr-side" disabled={busy} onClick={() => h.act('step', { session_id: sid, extend: 30 }, T.plused)}>{T.plus}</button>}</Bar>}
    </div>
  </>, view);
}
