// ════════════════════════════════════════════════════════════════
// لوحة قرار المشرف العام (الإشراف، المرحلة S1): المحتوى الذي يُحكم عليه أولًا، ثم شريط قرار واحد
// ════════════════════════════════════════════════════════════════
// تُطلب القراءة عند الفتح (xp.overview-item): الخادم يحصرها في نطاق النظرة ويسجّل كل فتح. القرار لا يُتاح قبل ظهور المحتوى.
// العرض من مصادره القائمة: إجابات التسليم (ItemAnswers)، والسلّم (RubricRadios)، والوثيقة (DocFrame)، والمعيار والفجوات
// (FrameworkCriteria)، وما تغيّر (VersionChanges). القرار يعود إلى الصفحة (onDecide) فترسله بنافذة التراجع نفسها.
// في الحاسوب لوحة جانبية، وعلى الهاتف ملء الشاشة. الرجوع بزر المتصفح يغلقها لأن عنوانها في الصفحة (?item=)
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import DocFrame from '../DocFrame.jsx';
import { capstoneEmbedHtml } from '../capstone-render.js';
import { postDocScroll } from '../../../shared/ui/doc-scroll.js';
import NoteTemplates from '../../../shared/ui/NoteTemplates.jsx';
import { downloadErrorAr } from '../../../src/lib/brand/download-errors.js';
import { dateAr, dateTimeAr } from '../../../supabase/functions/leaders-api/capstone.js';
import { BOOK_NOTES_AR, cardApprovedAr, RUBRIC_ONE_AR, XP_QUEUE_AR, XP_SUP_AR as T } from '../../../supabase/functions/leaders-api/labels.js';
import { xpCall } from '../api.js';
import Scope from '../Scope.jsx';
import { DisabledWhy, Skel } from '../ui.jsx';
import { trapTab, usePhone } from '../xp-sheet.js';
import { FrameworkCriteria, reviewContext, VersionChanges } from './CapstoneReview.jsx';
import { ItemAnswers, RubricRadios, SegRadio } from './ExpertPortal.jsx';

const DAY = 864e5;
const NARROW_Q = '(max-width: 900px)';
const NOTE_MIN = 5;
/** نهاية مهلة البند، أو «بلا مهلة» */
export const dueText = (item) => (Number.isFinite(item?.sla) && item.at && item.bucket === 'blocking' ? T.dueOn(dateAr(new Date(Date.parse(item.at) + item.sla * DAY).toISOString())) : T.noDeadline);
/** من عنده البند الآن (سلّم الملكية): باسم المراجع، والاستشارة بلا اسم لأن مراجعها خبيرها. وما راجعه المشرف نفسه (me) عنده */
export const holderText = (item, me = null) => (item.owner === 'reviewer' && item.kind !== 'consultation' && me && item.judge_id === me ? T.holder.supervisor
  : item.owner === 'reviewer' ? T.holder.reviewer(item.kind === 'consultation' ? '' : item.judge) : T.holder[item.owner] || '');

// الوثيقة ومعيارها وما تغيّر: عمودان في الحاسوب، ومقطع واحد في كل مرة على الهاتف
function DocumentContent({ c, item }) {
  const narrow = usePhone(NARROW_Q);
  const [tab, setTab] = useState('doc');
  const [r, setR] = useState({ html: '', err: '' });
  useEffect(() => {
    let on = true;
    setR({ html: '', err: '' });
    capstoneEmbedHtml(c.doc, { keepReadiness: true, kind: 'reader', annex: true, empties: true })
      .then((x) => { if (on) setR({ html: x.blocked ? '' : x.html || '', err: x.blocked ? x.message || '' : '' }); },
        (e) => { console.error('supervisor doc render:', e); if (on) setR({ html: '', err: downloadErrorAr(e) }); });
    return () => { on = false; };
  }, [c.doc]);
  const x = useMemo(() => reviewContext({ success: true, ...c }), [c]);
  const jump = (t) => { if (narrow && tab !== 'doc') { setTab('doc'); setTimeout(() => postDocScroll(t), 80); return; } postDocScroll(t); };
  const diff = item.kind === 'core_update' ? c.core_update : c.changes;
  const hasSide = !!diff?.chapters || x.frameworks.length > 0 || !!c.card_note || !!c.card_approval || !!c.core_update;
  const show = (k) => !narrow || !hasSide || tab === k;
  return (
    <>
      {narrow && hasSide && <SegRadio label={T.content} testid="xs-doc-tabs" className="xpp-seg xs-doc-tabs" value={tab} options={[['doc', T.document], ['side', T.criteria]]} onChange={setTab} />}
      <div className={`xs-doc${hasSide ? '' : ' is-alone'}`}>
        <section aria-label={T.document} hidden={!show('doc')}>
          {r.err ? <p className="alert err small" role="alert">{r.err}</p> : r.html ? <DocFrame html={r.html} className="xd-frame" /> : <p className="small muted" role="status">{T.rendering}</p>}
        </section>
        {hasSide && (
          <aside className="stack" aria-label={T.criteria} hidden={!show('side')}>
            {c.card_note && <p className="alert warn small" role="note">{c.card_note}</p>}
            {c.card_approval && <p className="small muted">{cardApprovedAr({ date: c.card_approval.at ? dateAr(c.card_approval.at) : '', role: c.card_approval.by_role })}</p>}
            {c.core_update?.reason && <p className="small"><b>{T.reason}: </b>{c.core_update.reason}</p>}
            <VersionChanges changes={diff} onJump={r.html ? jump : null} {...(item.kind === 'core_update' ? { title: T.coreChange } : {})} />
            <FrameworkCriteria x={x} onJump={r.html ? jump : null} pending={RUBRIC_ONE_AR.notAssessed} />
          </aside>
        )}
      </div>
    </>
  );
}

function Submission({ s, reason = '' }) {
  return (
    <section className="stack" aria-label={T.content}>
      {reason && <p className="small"><b>{T.reason}: </b>{reason}</p>}
      {s ? <div className="xpp-fields"><ItemAnswers x={{ ...s, learning_models: { fields: s.fields } }} /></div> : <p className="small muted">{T.noCard}</p>}
    </section>
  );
}

function Content({ c, item }) {
  if (c.type === 'submission') return <Submission s={c.submission} reason={c.reason} />;
  if (c.type === 'document') return <DocumentContent c={c} item={item} />;
  // المحكّم المستقل لا يرى تقييم غيره، وسببه في شريط القرار
  if (c.type === 'final' && c.blind) return null;
  if (c.type === 'final') return <dl className="xs-facts"><div><dt>{T.finalScore}</dt><dd>{c.score ?? T.noValue}</dd></div><div><dt>{T.finalDecision}</dt><dd>{c.decision_ar || T.noValue}</dd></div></dl>;
  if (c.type === 'raters') {
    return (
      <section className="stack" aria-label={T.raters}><h3 className="as-h4">{T.raters}</h3>
        {c.raters.length ? <ul className="plain xs-list">{c.raters.map((x) => <li key={x.id}><b><bdi>{x.full_name}</bdi></b> <small className="muted">{x.relation_ar}</small>{(x.flags_ar || []).map((f) => <span key={f} className="chip warn">{f}</span>)}</li>)}</ul> : <p className="small muted">{T.ratersNone}</p>}
      </section>
    );
  }
  if (c.type === 'guidance') {
    return (
      <section className="stack" aria-label={T.question}><h3 className="as-h4">{T.question}</h3><p className="xs-text">{c.text}</p>
        <h3 className="as-h4">{T.answers}</h3>
        {c.answers.length ? <ul className="plain xs-list">{c.answers.map((a) => <li key={a.id}><small className="muted">{a.expert ? T.fromExpert : T.fromPeer}</small><p className="xs-text">{a.text}</p></li>)}</ul> : <p className="small muted">{T.noAnswers}</p>}
      </section>
    );
  }
  if (c.type === 'book_question') {
    return (
      <section className="stack" aria-label={T.question}><h3 className="as-h4">{BOOK_NOTES_AR.xp.from(c.chapter)}</h3><p className="xs-text">«{c.quote}»</p>
        {c.thread.map((m, i) => <div key={m.id}><h3 className="as-h4">{m.staff ? T.fromExpert : i ? BOOK_NOTES_AR.xp.followed : T.question}</h3><p className="xs-text">{m.text}</p></div>)}
      </section>
    );
  }
  return <dl className="xs-facts"><div><dt>{T.consultRole}</dt><dd>{c.role_ar}</dd></div><div><dt>{T.offeredTo}</dt><dd>{c.expert ? <bdi>{c.expert}</bdi> : T.offerNone}</dd></div>{c.expires_at && <div><dt>{T.deadline}</dt><dd>{T.dueOn(dateTimeAr(c.expires_at))}</dd></div>}</dl>;
}

// شريط القرار الواحد: أزرار البند، ومن اختار يظهر حقله فوقها في الشريط نفسه. «علّمه مقروءًا» وحده بلا خطوة، وتراجعه في الصف
function ActionBar({ item, ready, mine, blind, onDecide, onDecision, onFile, step, setStep }) {
  const [rating, setRating] = useState(0);
  const [note, setNote] = useState('');
  const [pick, setPick] = useState('');
  const [opts, setOpts] = useState(null);
  const field = useRef(null);
  const loadOpts = () => { setOpts(null); xpCall('xp.overview-reassign-options', { id: item.id }).then(setOpts); };
  useEffect(() => { field.current?.querySelector('textarea, select, [role="radio"][tabindex="0"], button')?.focus(); if (step === 'reassign' && item.kind === 'consultation') loadOpts(); }, [step]);
  const has = (a) => item.actions.includes(a);
  const consult = step === 'reassign' && item.kind === 'consultation';
  const list = (opts?.options || []).filter((o) => !o.current);
  const card = item.kind === 'model_gate';
  const why = step === 'approve' ? (card && !rating ? XP_QUEUE_AR.approveWhy : '')
    : step === 'return' ? (note.trim().length < NOTE_MIN ? T.noteNeed : '')
    : consult ? (opts?.success && !list.length ? T.pickNone : !pick || note.trim().length < NOTE_MIN ? T.pickNeed : '') : '';
  const send = () => onDecide(step, { ...(note.trim() ? { note: note.trim() } : {}), ...(step === 'approve' && rating ? { rating } : {}), ...(consult ? { expert_id: pick } : {}) });
  const wait = ready ? null : T.waitContext;
  if (step) {
    return (
      <div className="xs-bar" data-testid="xs-bar" data-step={step}>
        <div className="xs-step" ref={field}>
          {step === 'approve' && card && <><b className="small">{XP_QUEUE_AR.rubric}</b><RubricRadios value={rating} onChange={setRating} /></>}
          {step === 'reassign' && card && <p className="small">{T.toTeam}</p>}
          {consult && !opts && <p className="small muted" role="status">{XP_QUEUE_AR.loading}</p>}
          {consult && opts && !opts.success && <p className="small alert err" role="alert">{opts.message} <button type="button" className="link small" onClick={loadOpts}>{T.retry}</button></p>}
          {consult && opts?.success && <label className="stack small">{T.pick}
            <select value={pick} onChange={(e) => setPick(e.target.value)} data-testid="xs-pick"><option value="">{T.pick}</option>{list.map((o) => <option key={o.id} value={o.id}>{o.full_name}{o.why ? ` (${o.why})` : ''}</option>)}</select></label>}
          {(step === 'return' || step === 'approve' && card || consult) && <textarea className="input" rows={3} maxLength={3000} aria-label={consult ? T.why : T.notePh} placeholder={consult ? T.why : T.notePh} value={note} onChange={(e) => setNote(e.target.value)} data-testid="xs-note" />}
          {step === 'return' && <NoteTemplates value={note} onChange={setNote} max={3000} />}
        </div>
        <div className="xs-acts">
          <DisabledWhy why={why || null} text={why} id="xs-why"><button type="button" className="btn gold" disabled={!!why} onClick={send} data-testid="xs-confirm">{step === 'approve' ? T.approve : step === 'return' ? T.returnNote : card ? T.toTeamConfirm : T.reassign}</button></DisabledWhy>
          <button type="button" className="btn ghost" onClick={() => setStep('')}>{T.cancel}</button>
        </div>
      </div>
    );
  }
  const goDoc = mine && (item.kind === 'capstone' || item.kind === 'core_update');
  const goFile = mine && ['final', 'card_reopen', 'guidance'].includes(item.kind);
  const btn = (a, cls, on) => has(a) && <button type="button" className={cls} disabled={!!wait} aria-describedby={wait ? 'xs-wait' : undefined} onClick={on} data-testid={`xs-${a}`}>{a === 'return' ? T.returnNote : T[a]}</button>;
  const say = wait || (blind ? T.independent : goDoc || goFile ? '' : item.kind === 'capstone' ? T.acceptElsewhere : item.actions.length ? '' : item.bucket === 'blocking' ? T.viewOnly : T.viewOnlyFyi);
  return (
    <div className="xs-bar" data-testid="xs-bar">
      {say && <p id={wait ? 'xs-wait' : undefined} className="small muted">{say}</p>}
      <div className="xs-acts">
        {goDoc && <button type="button" className="btn gold" onClick={() => onDecision(item.participant_id)} data-testid="xs-open-decision">{T.openDecision}</button>}
        {goFile && <button type="button" className="btn gold" onClick={() => onFile(item.participant_id)} data-testid="xs-open-file">{T.openFile}</button>}
        {btn('approve', 'btn gold', () => (card ? setStep('approve') : onDecide('approve', {})))}
        {btn('read', 'btn gold', () => onDecide('read', {}))}
        {btn('return', 'btn ghost', () => setStep('return'))}
        {btn('reassign', 'btn ghost', () => setStep('reassign'))}
      </div>
    </div>
  );
}

/** item: صف القائمة. onDecide(قرار، حقوله)، وonGone حين يرد الخادم أن البند قُرّر أو خرج من النطاق */
export default function SupervisorDecision({ item, onClose, onDecide, onDecision, onFile, onGone }) {
  const [r, setR] = useState(null);
  const [n, setN] = useState(0);
  const [step, setStep] = useState('');
  const box = useRef(null);
  const head = useRef(null);
  const key = `${item.kind}:${item.id}`;
  useEffect(() => {
    let on = true;
    setR(null); setStep('');
    xpCall('xp.overview-item', { kind: item.kind, id: item.id }).then((x) => { if (on) setR(x || {}); }, () => { if (on) setR({ success: false, message: T.busy }); });
    return () => { on = false; };
  }, [key, n]);
  useEffect(() => { head.current?.focus({ preventScroll: true }); }, [key]);
  // حوار مشروط: الصفحة خلفه خاملة ما دام مفتوحًا
  useEffect(() => {
    const root = document.getElementById('root');
    root?.setAttribute('inert', '');
    document.documentElement.classList.add('xs-open');
    return () => { root?.removeAttribute('inert'); document.documentElement.classList.remove('xs-open'); };
  }, []);
  const x = r?.item || item;
  const gone = r && !r.success && ['decided', 'out_of_scope', 'not_found'].includes(r.code);
  return createPortal(
    <div className="xpp xs-back" onMouseDown={(e) => { if (e.target === e.currentTarget && !step) onClose(); }}>
      <section ref={box} className={`xs-panel${r?.content?.type === 'document' ? ' is-wide' : ''}`} role="dialog" aria-modal="true" aria-labelledby="xs-title" data-testid="xs-panel"
        onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); if (step) setStep(''); else onClose(); } else trapTab(e, e.currentTarget); }}>
        <header className="xs-head">
          <div>
            <h2 className="as-h3" id="xs-title" ref={head} tabIndex={-1}><bdi>{x.participant}</bdi></h2>
            <Scope x={x} was={x.org} />
            <p className="small muted">{x.kind_ar}{x.sub && x.sub !== x.kind_ar ? ` · ${x.sub}` : ''}</p>
          </div>
          <button type="button" className="btn ghost sm" onClick={onClose} data-testid="xs-close">{T.close}</button>
        </header>
        <div className="xs-body">
          <dl className="xs-facts" data-testid="xs-facts">
            <div><dt>{T.deadline}</dt><dd>{dueText(x)}{x.late > 0 && <span className="chip warn">{x.late_ar}</span>}</dd></div>
            <div><dt>{T.judge}</dt><dd>{x.unreviewed ? T.noJudge : <bdi>{x.judge}</bdi>}</dd></div>
          </dl>
          {!r ? <div aria-busy="true" role="status"><span className="sr-only">{T.reading}</span><Skel h={12} /><Skel h={12} w="80%" style={{ marginTop: 6 }} /><Skel h={12} w="60%" style={{ marginTop: 6 }} /></div>
            : !r.success ? <div className="alert err small" role="alert" data-testid="xs-error">{gone ? T.gone : r.message || T.busy} {gone ? <button type="button" className="link small" onClick={onGone}>{T.close}</button> : <button type="button" className="link small" onClick={() => setN((k) => k + 1)}>{T.retry}</button>}</div>
            : <Content c={r.content} item={x} />}
          {r?.success && !r.blind && (
            <details className="xs-history" open={r.history.length > 0 && r.content.type !== 'document'} data-testid="xs-history">
              <summary>{T.history}</summary>
              {r.history.length ? <ol className="plain xs-list">{r.history.map((h, i) => <li key={`${h.at}${i}`}><span>{T.events[h.what] || h.what}</span> <small className="muted">{dateTimeAr(h.at)}</small></li>)}</ol> : <p className="small muted">{T.historyNone}</p>}
            </details>
          )}
        </div>
        {!gone && <ActionBar key={key} item={x} ready={!!r?.success} mine={!!r?.mine} blind={!!r?.blind} onDecide={onDecide} onDecision={onDecision} onFile={onFile} step={step} setStep={setStep} />}
      </section>
    </div>, document.body);
}

