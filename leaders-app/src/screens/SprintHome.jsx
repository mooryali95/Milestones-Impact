// ════════════════════════════════════════════════════════════════
// رئيسية رحلة السبرنتات: الرأس، وهذا الأسبوع، والخطوات الخمس، وخريطة الرحلة، ولحظة الإتمام
// ════════════════════════════════════════════════════════════════
// الحساب كله في sprint-view.js والبنود نفسها يرسمها Requirement في Journey.jsx، فلا قاعدة هنا ولا زر ثانٍ للفعل نفسه:
// الفعل الأساسي في شريط الخطوة التالية وحده. الذهبي لمعنى واحد: «أنت هنا».
import React, { useEffect, useRef, useState } from 'react';
import { PULSE_AR, PULSE_ASKS } from '../../../supabase/functions/leaders-api/sprint-pulse.js';
import AgreedStep from './AgreedStep.jsx';
import { call } from '../api.js';
import MyCalendar from './MyCalendar.jsx';
import { dayAr, fmtWhen, stageDates } from '../journey-copy.js';
import { closingDay, pulseId, pulseTarget, readTarget, timeLeft, shownItemId, sprintItems, stepOf, unitOf, COUNT_LATER_AR, afterThis, applyNow, completionMoment, momentId, opensLine, sprintMap, nextIn, sprintNo, sprintNow, sprintOf, sprintSteps, stepAction, unseenDay, waitingOn, weekLine } from '../sprint-view.js';

const STATE_AR = { done: 'تم', now: 'الآن', review: 'ينتظر غيرك', optional: 'اختياري', next: '' };
const NODE_AR = { done: 'مكتمل', current: 'أنت هنا', open: 'مفتوح', next: 'لم يُفتح بعد' };

/** صف المعينات: موضع السبرنت بين سبرنتاته. زينة للعين، والموضع مكتوب بجانبه */
function Diamonds({ nodes }) {
  return <div className="spr-dia" aria-hidden="true">{nodes.map((n) => <i key={n.key} data-state={n.state} />)}</div>;
}

/** الرأس. here من sprintNow، وفي لحظة الإتمام يحل محله SprintMoment */
export function SprintHero({ journey, here, now, firstName, fin }) {
  const nodes = sprintMap(journey, { approved: here.kind !== 'before', now }).filter((n) => n.kind === 'sprint');
  const unit = unitOf(journey);
  const lead = here.lead;
  const first = journey.find((s) => s.sprint);
  return (
    <section className="hero spr-hero" data-tour="journey-hero" data-kind={here.kind}>
      {here.kind === 'before' ? (
        <>
          <p className="eyebrow">رحلتك القيادية</p>
          <h1>{fin.title || `شكرًا ${firstName}، نتيجتك قيد المراجعة`}</h1>
          <p className="spr-ask">تبدأ رحلتك بـ«{first.title_ar}»، ثم {unit} بعد {unit}. {COUNT_LATER_AR}.</p>
        </>
      ) : here.kind === 'sprint' ? (
        <>
          <div className="spr-top"><p className="eyebrow" data-testid="sprint-no">{sprintOf(lead)}</p><Diamonds nodes={nodes} /></div>
          <h1>{lead.title_ar}</h1>
          {lead.sprint.ask && <p className="spr-ask">{lead.sprint.ask}</p>}
          <SprintBar steps={sprintSteps(lead, { now })} />
        </>
      ) : (
        <>
          <div className="spr-top"><p className="eyebrow">{here.kind === 'stage' ? 'أنت الآن في' : 'رحلتك القيادية'}</p><Diamonds nodes={nodes} /></div>
          <h1>{here.kind === 'stage' ? lead.title_ar : fin.title || `${firstName}، رحلتك مكتملة`}</h1>
          <p className="spr-ask">{here.kind === 'stage' ? [stageDates(lead, now)?.range, lead.description_ar].filter(Boolean).join('، ') : fin.line || 'أكملت الرحلة كاملة.'}</p>
        </>
      )}
    </section>
  );
}

/** الخطوات الخمس شريطًا: المنجزة ممتلئة، والحالية ذهبية. حالتها مكتوبة لقارئ الشاشة */
function SprintBar({ steps }) {
  return (
    <ol className="spr-bar" aria-label="خطواتك">
      {steps.map((s) => <li key={s.key} data-state={s.state}><i aria-hidden="true" />{s.title}<span className="sr">{STATE_AR[s.state] ? `: ${STATE_AR[s.state]}` : ''}</span></li>)}
    </ol>
  );
}

/** زمن أبوابه وفصوله على مساره: طلب واحد بعد رسم الشاشة، وتعذّره لا يغيّر إلا غياب السطر */
function useTime() {
  const [time, setTime] = useState(null);
  useEffect(() => {
    let on = true;
    call('sprint.time').then((r) => { if (on && r?.success) setTime(r.time || null); }).catch(() => {});
    return () => { on = false; };
  }, []);
  return time;
}

/** هذا الأسبوع: خطوة واحدة، وموعدك إن كان لك موعد، وما بعدها. session عقدة جاهزة (NextSession) فيبقى تسجيل الحضور والتقويم كما هما */
export function SprintWeek({ journey, here, next, now, advisor, session, agreed, onShow, onDoc, onBook }) {
  const { lead, others, waiting } = here;
  const left = timeLeft(next?.stage, useTime(), now);
  const step = next ? sprintSteps(next.stage, { now, advisor }).find((s) => s.key === stepOf(next.item)) : null;
  const wait = waiting ? waitingOn(lead, now) : null;
  const after = afterThis(journey, lead, now);
  const locked = lead.status === 'locked';
  const apply = next ? null : applyNow(journey, here, now);
  return (
    <section className="spr-week" aria-labelledby="spr-week-h" data-tour="next-step" data-testid="sprint-week">
      <h2 id="spr-week-h" className="spr-ey">{apply ? `نافذة التطبيق، حتى ${dayAr(apply.to, now)}` : waiting ? (locked ? 'ما ينتظرك' : 'سلّمت ما عليك') : weekLine(lead, now)}</h2>
      {next ? (
        <div className="spr-next" data-testid="sprint-next">
          <b>{step.title}</b>
          <p>{step.key === 'read' ? step.line : next.item.title_ar}{next.stage !== lead ? `، من «${next.stage.title_ar}»` : ''}</p>
          {next.item.status === 'returned' && next.item.note && <p className="spr-note">ملاحظة مستشارك: {next.item.note}</p>}
          {left && <p className="spr-time" data-testid="sprint-time">{left}</p>}
        </div>
      ) : waiting ? (
        <div className="spr-next" data-testid="sprint-waiting">
          {apply && <b>ابدأ تنفيذ خطتك في عملك</b>}
          {apply && <p data-testid="sprint-apply">نفّذ أول خطوة من خطتك مع فريقك{onBook ? '، والتقِ مستشارك مرة' : ''}، قبل «{apply.next.title_ar}».</p>}
          {wait.review.length > 0 && <p>عند مستشارك: {wait.review.join('، ')}. ملاحظاته تصلك هنا.</p>}
          {wait.wait.length > 0 && <p>يكتمل من غيرك: {wait.wait.join('، ')}.</p>}
          {wait.day.length > 0 && <p data-testid="sprint-unseen">{unseenDay(wait.day)}</p>}
          {wait.booked.length > 0 && <p data-testid="sprint-booked">موعدك القادم: {wait.booked.join('، ثم ')}.</p>}
          {!apply && !wait.booked.length && !wait.review.length && !wait.wait.length && !wait.day.length && <p>{locked ? `${opensLine(lead, now)}.` : 'لا شيء مطلوب منك الآن.'}</p>}
          {apply && <div className="row">{onDoc && <button type="button" className="btn ghost sm" onClick={onDoc}>افتح خطتك</button>}{onBook && <button type="button" className="btn ghost sm" onClick={onBook}>اطلب جلسة مع مستشارك</button>}</div>}
        </div>
      ) : <div className="spr-next"><b>موعدك القادم</b><p>لا شيء تكتبه أو تقرؤه حتى ذلك اليوم.</p></div>}
      <AgreedStep step={agreed} />
      {session}
      {others.length > 0 ? (
        <p className="spr-after" data-testid="sprint-also">ومفتوح لك أيضًا: {others.map((s, i) => <React.Fragment key={s.key}>{i ? '، ' : ''}<button type="button" className="link" onClick={() => onShow(s.key)}>{sprintNo(s)}، {s.title_ar}</button></React.Fragment>)}</p>
      ) : after && !locked && <p className="spr-after" data-testid="sprint-after">بعدها: {after.title}{after.when ? `، ${after.when}` : ''}</p>}
    </section>
  );
}

const CLOSE_AR = { open: 'يومك الآن', before: 'موعدك', undated: 'موعدك', after: 'انتهى اليوم' };
/** يوم الختام: موعده ومكانه وفعل واحد، يصير «ادخل القاعة» بعد تسجيل الحضور. checkin(جلسة) زر التسجيل نفسه في الأنشطة */
export function SprintClosing({ day, journey, stage, now, checkin, onHall, onDoc, onDetails, rate, agreed }) {
  const { session: s, state, attended } = day;
  const after = afterThis(journey, stage, now);
  const scan = state === 'open' && !attended && s.mode !== 'online' && s.verify === 'qr';
  return (
    <section className="spr-week" aria-labelledby="spr-close-h" data-tour="next-step" data-testid="sprint-closing" data-state={state}>
      <h2 id="spr-close-h" className="spr-ey">{CLOSE_AR[state]}</h2>
      <div className="spr-next">
        <b>{state === 'undated' ? 'سيُعلن الموعد هنا' : fmtWhen(s.starts_at)}</b>
        {(s.mode === 'online' || s.location) && <p>{s.mode === 'online' ? 'عن بعد' : s.location}</p>}
        {attended ? <p data-testid="closing-attended">سُجّل حضورك.</p> : state === 'after' && <p>{unseenDay([stage.title_ar])}</p>}
        <div className="row">
          {scan ? checkin(s) : state === 'open' && attended && onHall ? <button type="button" className="btn" onClick={onHall}>ادخل القاعة</button>
            : state === 'open' && !attended && <button type="button" className="btn" onClick={onDetails}>{s.can_join ? 'انضم إلى الجلسة' : 'تفاصيل الحضور'}</button>}
          {onDoc && <button type="button" className="btn ghost" onClick={onDoc}>افتح وثيقتك</button>}
          {attended && rate && <button type="button" className="btn ghost" onClick={rate.open}>{rate.title}</button>}
        </div>
      </div>
      <AgreedStep step={agreed} />
      {after && <p className="spr-after" data-testid="sprint-after">بعدها: {after.title}{after.when ? `، ${after.when}` : ''}</p>}
    </section>
  );
}

/** ما فتحه المشارك من الخطوات وأي سبرنت يعرض. show(مفتاح، بند): يعرض سبرنته وخطوته، فيجد «اذهب إلى خطوتي» البند في الصفحة */
export function useSprintPanel(journey, store, lead) {
  const [picked, setPicked] = useState(null);
  const [, bump] = useState(0);
  const stage = journey.find((s) => s.key === picked && s.sprint) || (lead?.sprint ? lead : null);
  const id = (key, step) => `step:${key}:${step}`;
  return {
    stage,
    isOpen: (step) => store.get(id(stage.key, step)) ?? false,
    toggle: (step) => { store.set(id(stage.key, step), !(store.get(id(stage.key, step)) ?? false)); bump((n) => n + 1); },
    pick: (key) => setPicked(key === lead?.key ? null : key),
    /** @returns {string|null} معرّف البند كما يُعرض */
    show(key, itemId) {
      const st = journey.find((s) => s.key === key);
      setPicked(key === lead?.key ? null : key);
      if (!itemId || !st) return null;
      const shown = shownItemId(st, itemId);
      const item = sprintItems(st).find((i) => i.id === shown);
      if (item) store.set(id(key, stepOf(item)), true);
      bump((n) => n + 1);
      return shown;
    },
  };
}

/** خطوات السبرنت المعروض: صف لكل خطوة فيها بنود، يُفتح على بنودها. children(بند، مفتوح؟) يرسم البند نفسه */
export function SprintSteps({ panel, lead, now, advisor, group, children }) {
  const s = panel.stage;
  if (!s) return null;
  const locked = s.status === 'locked';
  const dates = stageDates(s, now);
  const mine = s.key === lead?.key;
  return (
    <section className="spr-steps" id={`stage-${s.key}`} aria-labelledby="spr-steps-h" data-testid="sprint-steps">
      <header>
        <h2 id="spr-steps-h" tabIndex={-1}>{mine ? 'خطواتك في' : `${sprintNo(s)}،`} «{s.title_ar}»</h2>
        {dates && <span className="spr-dates">{dates.range}</span>}
      </header>
      {!mine && s.sprint.ask && <p className="spr-line">{s.sprint.ask}</p>}
      {locked && <p className="spr-line" data-testid="sprint-opens">{opensLine(s, now)}.</p>}
      {s.work_mode === 'groups' && group?.name && <p className="spr-line">تعمل فيه مع <b>{group.name}</b>{group.expert ? <>، ويتابعكم <b>{group.expert}</b></> : ''}.</p>}
      <ul className="spr-rows">
        {sprintSteps(s, { now, advisor }).map((x) => {
          const open = panel.isOpen(x.key);
          return (
            <li key={x.key} data-state={x.state} data-step={x.key}>
              <button type="button" aria-expanded={open} aria-controls={`spr-p-${x.key}`} onClick={() => panel.toggle(x.key)}>
                <i aria-hidden="true" />
                <span className="spr-t"><b>{x.title}</b><small>{x.line}</small></span>
                {STATE_AR[x.state] && <em>{STATE_AR[x.state]}</em>}
                <span className="chev" aria-hidden="true" />
              </button>
              <div id={`spr-p-${x.key}`} hidden={!open}>{open && <ul className="checklist">{x.items.map((i) => children(i, !locked))}</ul>}</div>
            </li>
          );
        })}
      </ul>
      {s.outcome_ar && <p className="spr-line spr-out">تخرج منه بـ: {s.outcome_ar}</p>}
      {!mine && lead?.sprint && <button type="button" className="link spr-back" onClick={() => panel.pick(lead.key)}>عد إلى «{lead.title_ar}»</button>}
    </section>
  );
}

/** خريطة الرحلة كاملة. السبرنت يفتح خطواته هنا، وما سواه يفتح مرحلته. قبل الاعتماد لا يُفتح شيء، فما تحته لم يُحسب بعد */
export function SprintMap({ journey, approved, provisional = false, now, shown, onSprint, onStage, calendar = false }) {
  const nodes = sprintMap(journey, { approved, provisional, now });
  return (
    <section className="spr-map" aria-labelledby="spr-map-h" data-testid="sprint-map">
      <h2 id="spr-map-h">رحلتك كاملة</h2>
      <ol>
        {nodes.map((n) => {
          const body = <><b>{n.title}</b>{n.no && <small className="spr-no">{n.no}</small>}{n.sub && <small className={n.state === 'current' ? 'spr-here' : undefined}>{n.sub}</small>}{n.sub !== NODE_AR[n.state] && n.kind !== 'later' && !(n.held && n.state === 'done') && <span className="sr"> ({NODE_AR[n.state]})</span>}</>;
          const go = n.kind === 'later' || n.kind === 'apply' || !approved ? null : n.kind === 'sprint' ? () => onSprint(n.key) : () => onStage(n.stage);
          return (
            <li key={n.key} data-state={n.kind === 'later' ? 'later' : n.state} aria-current={n.state === 'current' ? 'step' : undefined} data-node={n.key}>
              <i aria-hidden="true" />
              {go ? <button type="button" aria-pressed={n.kind === 'sprint' ? n.key === shown : undefined} onClick={go}>{body}</button> : <div>{body}</div>}
            </li>
          );
        })}
      </ol>
      {calendar && approved && <MyCalendar fold />}
    </section>
  );
}

/** لحظة الإتمام: خط يُرسم ثم معيّن يمتلئ، وما أُنجز، وما يُفتح بعده. تظهر مرة، ويأخذ عنوانها التركيز إن حدثت والمشارك في الصفحة */
export function SprintMoment({ moment, live, onLook, onClose }) {
  const h = useRef(null);
  useEffect(() => { if (live) { h.current?.focus({ preventScroll: true }); h.current?.scrollIntoView({ block: 'center' }); } }, [live, moment.stage.key]);
  const { next, nextLine } = moment;
  return (
    <section className="hero spr-hero spr-moment" data-tour="journey-hero" data-testid="sprint-moment" aria-labelledby="spr-mo-h">
      <div className="spr-draw" aria-hidden="true"><i /></div>
      <h1 id="spr-mo-h" ref={h} tabIndex={-1}>{moment.title}</h1>
      {moment.facts.length > 0 && <p className="spr-ask">{moment.facts.join('، و')}.</p>}
      {moment.note && <p className="spr-ask">{moment.note}</p>}
      {next && (
        <div className="spr-then">
          <p className="eyebrow">{next.stage.sprint ? sprintNo(next.stage) : 'التالي'}</p>
          <b>{next.stage.title_ar}</b>
          {next.stage.sprint?.ask && <p>{next.stage.sprint.ask}</p>}
          {nextLine && <p data-testid="moment-opens">{nextLine}</p>}
        </div>
      )}
      <div className="row">
        {next && <button type="button" className="btn" onClick={onLook}>ألقِ نظرة على ما بعده</button>}
        <button type="button" className="btn ghost" onClick={onClose}>عد إلى رحلتي</button>
      </div>
    </section>
  );
}

/** رأيه بعد السبرنت: سؤالان بنقرة، اختياريان. لا يُسأل من أجاب ولا من أجّل، ولا يحجب شيئًا */
export function SprintPulse({ journey, approved, store, now }) {
  const stage = pulseTarget(journey, { approved, now });
  const key = stage && store.get(pulseId(stage)) !== true ? stage.key : null;
  const [d, setD] = useState(null);
  const [closed, setClosed] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let on = true;
    setD(null);
    if (key) call('sprint.pulse', { stage_key: key }).then((r) => { if (on && r?.success && r.ready) setD({ key, answers: r.answers, done: PULSE_ASKS.every((a) => r.answers[a.key]) }); }).catch(() => {});
    return () => { on = false; };
  }, [key]);
  if (!key || !d || d.key !== key || d.done || closed === key) return null;
  const all = PULSE_ASKS.every((a) => d.answers[a.key]);
  const pick = async (k, v) => {
    const was = d.answers[k];
    if (was === v) return;
    setError(''); setD((x) => ({ ...x, answers: { ...x.answers, [k]: v } }));
    const r = await call('sprint.pulse-save', { stage_key: key, [k]: v });
    if (!r?.success) { setD((x) => ({ ...x, answers: { ...x.answers, [k]: was } })); setError(r?.message || 'لم يُحفظ. حاول مرة أخرى.'); }
  };
  return (
    <section className="spr-pulse" aria-labelledby="spr-pu-h" data-testid="sprint-pulse">
      <h2 id="spr-pu-h">{PULSE_AR.title} «{stage.title_ar}»</h2>
      {PULSE_ASKS.map((a) => (
        <div key={a.key} role="group" aria-labelledby={`spr-pu-${a.key}`}>
          <p id={`spr-pu-${a.key}`}>{a.ask}</p>
          <div className="row">{a.options.map((o, i) => <button key={o} type="button" className="btn ghost sm" aria-pressed={d.answers[a.key] === i + 1} onClick={() => pick(a.key, i + 1)}>{o}</button>)}</div>
        </div>
      ))}
      <p className="spr-line" role="status">{error || (all ? PULSE_AR.thanks : PULSE_AR.note)}</p>
      {!all && <button type="button" className="link" onClick={() => { store.set(pulseId(stage), true); setClosed(key); document.getElementById('spr-steps-h')?.focus(); }}>{PULSE_AR.later}</button>}
    </section>
  );
}

/** عدّة رحلة السبرنتات لشاشة الرحلة: تُحمَّل في قطعتها حين تكون الرحلة سبرنتات وحدها، فلا يحملها من رحلته مراحل (bundle-budget.test.js) */
const KIT = { closingDay, completionMoment, nextIn, readTarget, sprintNow, stepAction, unitOf, SprintClosing, SprintHero, SprintMap, SprintMoment, SprintPulse, SprintSteps, SprintWeek, useMoment, useSprintPanel };
export default function SprintKit({ children }) { return children(KIT); }

/** ظهرت اللحظة وأغلقها؟ يُتذكر على جهازه (journey-folds.js). live: اكتمل السبرنت وهو في الصفحة لا قبل فتحها */
export function useMoment(moment, store) {
  const [closed, setClosed] = useState(null);
  const at = useRef(moment?.stage.key || null);
  const key = moment?.stage.key || null;
  const shown = !!key && closed !== key && store.get(momentId(moment.stage)) !== true;
  return { shown, data: moment, live: shown && key !== at.current, close: () => { store.set(momentId(moment.stage), true); setClosed(key); } };
}
