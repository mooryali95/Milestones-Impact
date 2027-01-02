// ════════════════════════════════════════════════════════════════
// قرار الإدارة على درجة وثيقة قُيّمت: التظلّم، والرأي الثاني (تصور اعتمده المالك 2026-12-29)
// ════════════════════════════════════════════════════════════════
// ما ينتظر القرار (d.grade_wait من الخادم) يتصدر قسم «القرار»، وما لا ينتظر يبقى في موضعه تحته. والدرجات بشريط التقييم
// نفسه (DecisionStage Levels). ومن أعطى الدرجة أو كتب الرأي الثاني لا يحسمها: القاعدة في الخادم، والشاشة تقولها قبل الكتابة.
import React, { useEffect, useState } from 'react';
import { date, dateOnly, L as rawL } from '../leaders.js';
import { useUI } from '../ui.jsx';
import TableWrap from '../TableWrap.jsx';
import { useRadioKeys } from '../../../shared/ui/RubricLevels.jsx';
import { Acts, useInQueue } from '../DecisionBar.jsx';
import { Levels } from '../DecisionStage.jsx';
import { capAwareL } from '../query-cache.js';
import { OLD_DRAFT_AR, useSessionDraft } from '../session-draft.js';
import { RUBRIC_LEVEL_NAMES_AR } from '../../../supabase/functions/leaders-api/capstone.js';
import { SECOND_AR, SECOND_NOTE_MIN } from '../../../supabase/functions/leaders-api/capstone-second.js';
import { OVER_SLA_AR } from '../../../supabase/functions/leaders-api/capstone-views.js';
import { workDaysAr } from '../../../supabase/functions/leaders-api/capstone-stage.js';
import { APPEAL_REPLY_DAYS, sameDeciderAr } from '../../../supabase/functions/leaders-api/grade-wait.js';
import { daysAr } from '../../../supabase/functions/leaders-api/journey.js';

const L = capAwareL(rawL);
/** ما يُضغط من بقية الأقسام ليصل إلى موضع القرار على الدرجة */
export const GRADE_GO_AR = Object.freeze({ appeal: 'احسم التظلّم', second: 'احسم الرأي الثاني' });
export const GRADE_SEL = '[data-grade="now"]';
const APPEAL_NOTE_MIN = 10;   // adminAppeal في الخادم

const Waited = ({ w }) => (!w?.waiting ? null : (
  <span className={w.waiting.over ? 'stg-late' : 'stg-m'} data-testid="grade-waited">{w.waited_days > 0 ? `منذ ${w.waited_days === 2 ? 'يومين' : daysAr(w.waited_days)}` : 'وصل اليوم'}{w.waiting.over && `، ${OVER_SLA_AR}`}</span>
));

/** خياران بلا إطار: المختار بخط تحته */
function Pick({ label, value, options, onPick }) {
  // الأسهم بين الخيارين، فلا يأخذها التنقل بين المبادرات. وإعادة ضغط المختار لا تفعل شيئًا
  const keys = useRadioKeys(options.length, options.findIndex(([k]) => k === value), (i) => { if (options[i][0] !== value) onPick(options[i][0]); });
  return (
    <div className="dz-seg" role="radiogroup" aria-label={label} onKeyDown={keys}>
      {options.map(([k, t]) => <button key={k} type="button" role="radio" aria-checked={value === k} tabIndex={value === k ? 0 : -1} className={value === k ? 'on' : undefined} onClick={() => { if (value !== k) onPick(k); }}>{t}</button>)}
    </div>
  );
}

/** أبعاد المعيار بشريط الدرجات، ووصف المختار تحت اسمه */
function Scores({ rubric, scores, onPick }) {
  return (
    <ol className="cdz-list">
      {rubric.map((r) => (
        <li key={r.key}>
          <div className="cdz-t"><h3>{r.title}</h3><p aria-live="polite">{scores[r.key] ? r.anchors?.[scores[r.key] - 1] : 'لم يُقيَّم بعد'}</p></div>
          <Levels r={r.anchors?.length ? r : { ...r, anchors: RUBRIC_LEVEL_NAMES_AR.map(() => '') }} value={scores[r.key] || null} nameOf={(n) => `${r.title}: ${RUBRIC_LEVEL_NAMES_AR[n - 1]}`} onPick={(n) => onPick(r.key, n)} />
        </li>
      ))}
    </ol>
  );
}

// رأي الطلب القائم وحده يبدأ منه المدير: رأي طلب حُسم أو أُلغي كان على درجة قبل القائمة
const liveOpinion = (s) => (s?.request?.status === 'submitted' ? s.opinion?.scores || null : null);
// الدرجة التي قُرئت تعود مع القرار، فلا يُحسم على ما تغيّر بعد القراءة (queue-guard.ts)
const seenOf = (d) => (d.grade_seen ? { seen: d.grade_seen } : {});
// ما كُتب في القرار يبقى في هذه النافذة حتى يُحفظ، ومعه الدرجة التي كُتب عليها: تغيّرت بعده فيُقال
function useGradeDraft(key, start, seen) {
  const [v, set, { clear, on }] = useSessionDraft(key, { mode: start, note: '', edits: {} });
  const put = (x) => set((was) => ({ ...was, ...(typeof x === 'function' ? x(was) : x), seen: seen || null }));
  return { ...v, clear, old: on && !!v.seen && !!seen && v.seen !== seen, setNote: (note) => put({ note }), setMode: (mode) => put({ mode }), setEdits: (f) => put((was) => ({ edits: f(was.edits) })) };
}
const unrated = (rubric, scores) => (rubric || []).filter((r) => !scores[r.key]).length;

// درجة الوثيقة المستقلة والتظلّم منها: يُبقي المدير الدرجة أو يعيد التقييم بالمعيار نفسه، بتعليل يصل المشارك. القرار منسوب لمن
// اتخذه في سجل التدقيق، والدرجة قبله محفوظة مع التظلّم. now: هو ما ينتظر القرار الآن، فيتصدر القسم
export function PassPanel({ d, canWrite, onSaved, now = false, onReady = null, onStale = null }) {
  const { toast, confirm } = useUI();
  const queued = useInQueue();
  const p = d.pass;
  const draft = useGradeDraft(`grade.appeal.${d.participant_id}`, 'uphold', d.grade_seen);
  const { note, mode, edits, setNote, setMode, setEdits } = draft;
  // الرأي الثاني إن وصل بداية إعادة التقييم، فلا يُعاد إدخاله
  const opinion = liveOpinion(d.second);
  const scores = { ...(d.capstone?.scores || {}), ...(opinion || {}), ...edits };
  const [busy, setBusy] = useState(false);
  const open = p?.appeal?.status === 'open';
  const same = open ? d.grade_same?.state || null : null;
  const sameAr = same && sameDeciderAr('appeal', d.grade_same.part);
  const left = mode === 'rescore' ? unrated(d.rubric, scores) : 0;
  const can = canWrite && open && same !== 'blocked' && note.trim().length >= APPEAL_NOTE_MIN && !left;
  useEffect(() => { if (now) onReady?.({ label: canWrite && same !== 'blocked' ? GRADE_GO_AR.appeal : null, send: can }); }, [now, onReady, canWrite, same, can]);
  useEffect(() => () => { if (now) onReady?.(null); }, [now, onReady]);
  if (!p?.score_line && !p?.appeal && !p?.resubmit?.used) return null;
  const decide = async (confirmSame = false) => {
    setBusy(true);
    const r = await L('admin.capstone-appeal', { participant_id: d.participant_id, decision: mode, note, ...(mode === 'rescore' ? { scores } : {}), ...seenOf(d), ...(confirmSame ? { confirm_same: true } : {}) });
    setBusy(false);
    if (!r.success && r.code === 'same_person_confirm' && !confirmSame) { if (await confirm(r.message, { ok: 'أحسمه أنا' })) decide(true); return; }
    if (!r.success) { toast(r.message, 'error'); if (r.code === 'stale_seen') onStale?.(); return; }
    const done = r.capstone?.status === 'approved' && d.capstone?.status !== 'approved' ? 'سُجّل قرار التظلّم وأُبلغ المشارك، واعتُمدت الوثيقة' : 'سُجّل قرار التظلّم وأُبلغ المشارك';
    if (!queued) toast(done);
    draft.clear();
    onSaved(r, done);
  };
  const facts = [
    p.appeal && !open && <>التظلّم: {p.appeal.status === 'rescored' ? 'أُعيد التقييم' : 'بقيت الدرجة'}{p.appeal.previous_score != null ? `، وكانت ${p.appeal.previous_score}` : ''}.</>,
    p.resubmit?.used && <>استخدم المشارك إعادة التقديم الواحدة{p.resubmit.until ? `، ومهلتها ${dateOnly(p.resubmit.until)}` : ''}.</>,
    p.attested_at && <>أقرّ المشارك بأصالة الوثيقة عند تقديمها.</>,
  ].filter(Boolean);
  return (
    <section className={`cdz cgd${now ? ' is-now' : ' stg-sec'}`} data-testid="pass-panel" data-grade={now ? 'now' : undefined} tabIndex={now ? -1 : undefined} aria-label={open ? 'التظلّم من الدرجة' : 'درجة الوثيقة'}>
      <div className="stg-h"><h2>{open ? 'التظلّم من الدرجة' : 'درجة الوثيقة'}</h2>{open && <Waited w={d.grade_wait} />}</div>
      {p.score_line && <p className="cpd-big">{d.capstone?.score} <small>من 100{p.threshold != null && `، والعتبة ${p.threshold}${p.below ? '، وهي دونها' : ''}`}</small></p>}
      {open && <blockquote className="cgd-why"><b>سبب المشارك</b><p>{p.appeal.reason}</p></blockquote>}
      {facts.map((x, i) => <p key={i} className="stg-m">{x}</p>)}
      {open && same === 'blocked' && <p className="cgd-stop" role="note" data-testid="appeal-same">{sameAr.blocked}.</p>}
      {open && same !== 'blocked' && (
        <fieldset disabled={!canWrite || busy} data-testid="appeal-decide">
          <legend className="sr-only">قرار التظلّم</legend>
          {same === 'alone' && <p className="stg-note" role="note" data-testid="appeal-alone">{sameAr.alone}.</p>}
          {draft.old && <p className="stg-note" role="note">{OLD_DRAFT_AR}</p>}
          <Pick label="قرار التظلّم" value={mode} onPick={setMode} options={[['uphold', 'أبقِ الدرجة'], ['rescore', 'أعد التقييم']]} />
          {mode === 'rescore' && <>
            {d.capstone?.status === 'approved' && <p className="stg-note" role="note">الوثيقة معتمدة. تتغيّر درجتها وحدها، ويبقى محتواها كما اعتُمد.</p>}
            {opinion && <p className="stg-note">بدأت الدرجات من رأي الخبير الثاني.</p>}
            <Scores rubric={d.rubric || []} scores={scores} onPick={(k, n) => setEdits((s) => ({ ...s, [k]: n }))} />
          </>}
          <label className="cdz-field">تعليل القرار، ويصل المشارك
            <textarea className="la-input" rows={3} maxLength={1500} value={note} onChange={(e) => setNote(e.target.value)} data-testid="appeal-note" /></label>
          <Acts className="cdz-acts">
            <p>{left ? 'أكمل درجات الأبعاد' : note.trim().length < APPEAL_NOTE_MIN ? 'اكتب تعليلًا من عشرة أحرف على الأقل' : `وُعد المشارك بالقرار خلال ${workDaysAr(APPEAL_REPLY_DAYS)}`}</p>
            <button type="button" className={now && can ? 'stg-go' : 'stg-do'} disabled={!can || busy} onClick={() => decide()} data-testid="appeal-decide-go">{busy ? 'لحظة…' : 'سجّل القرار'}</button>
          </Acts>
        </fieldset>
      )}
    </section>
  );
}

// الرأي الثاني عند الاستثناء (الوثيقة الحية، المرحلة الرابعة): المحفزات، وإسناد خبير غير المراجع الأول، والمقارنة بُعدًا ببُعد
// بين المراجع الأول والرأي الآلي والرأي الثاني، والقرار النهائي للإدارة. لا يراه المشارك، والقرار برأي ثانٍ أو دونه
export function SecondOpinionPanel({ d, canWrite, onSaved, onReload = null, now = false, onReady = null, onStale = null }) {
  const { toast, confirm } = useUI();
  const queued = useInQueue();
  const sp = d.second;
  const [expert, setExpert] = useState('');
  const [due, setDue] = useState(() => sp?.due_default || '');
  const draft = useGradeDraft(`grade.second.${d.participant_id}`, 'keep', d.grade_seen);
  const { note, mode, edits, setNote, setMode, setEdits } = draft;
  const [busy, setBusy] = useState('');
  const [local, setLocal] = useState(null);
  const s = local || sp;
  // تُقرأ من الصفحة في كل عرض: اللوحة تبقى مركّبة بين جولتين، ودرجات جولة سابقة لا تُرسل قرارًا على ما بعدها
  const scores = { ...(d.capstone?.scores || {}), ...(liveOpinion(s) || {}), ...edits };
  const left = mode === 'adjust' ? unrated(d.rubric, scores) : 0;
  // في التظلّم المفتوح القرار واحد، وموضعه قرار التظلّم: يحسم الرأي الثاني معه في الخادم
  const waits = !!s?.can_decide && !s.appeal_open;
  const same = waits ? d.grade_same?.state || null : null;
  const sameAr = same && sameDeciderAr('second', d.grade_same.part);
  const decides = canWrite && waits && same !== 'blocked';
  const can = decides && note.trim().length >= SECOND_NOTE_MIN && !left;
  useEffect(() => { if (now) onReady?.({ label: decides ? GRADE_GO_AR.second : null, send: can }); }, [now, onReady, decides, can]);
  useEffect(() => () => { if (now) onReady?.(null); }, [now, onReady]);
  if (!s || (!s.eligible && !s.request && !s.last && !s.decided)) return null;
  // الإسناد والإلغاء يعيدان اللوحة، ثم تُقرأ الصفحة لأن من ينتظره القرار تغيّر (grade_wait). والقرار يعيد صفحة الوثيقة كلها (adminGet) لأن الحالة والدرجة قد تتغيران
  const call = async (action, body, ok, whole = false) => {
    setBusy(action);
    const r = await L(action, { participant_id: d.participant_id, ...body });
    setBusy('');
    if (!r.success && r.code === 'same_person_confirm' && !body.confirm_same) { if (await confirm(r.message, { ok: 'أحسمه أنا' })) return call(action, { ...body, confirm_same: true }, ok, whole); return undefined; }
    if (!r.success) { toast(r.message, 'error'); if (r.code === 'stale_seen') onStale?.(); return undefined; }
    if (!queued || !whole) toast(ok);
    if (whole) { setLocal(null); draft.clear(); onSaved(r, ok); return undefined; }
    setLocal(r.second || null);
    if ((await onReload?.())?.success) setLocal(null);
    return undefined;
  };
  const decide = async () => {
    if (!(await confirm(mode === 'adjust' ? 'تُعدَّل درجات الوثيقة بما اخترت، ثم تُعتمد ما لم يبقَ سبب إبقاء آخر. متابعة؟' : 'يُثبَّت تقييم المراجع الأول، ثم تُعتمد الوثيقة ما لم يبقَ سبب إبقاء آخر. متابعة؟', { ok: mode === 'adjust' ? 'عدّل الدرجات' : 'ثبّت التقييم' }))) return;
    call('admin.capstone-second-decide', { decision: mode, note, ...(mode === 'adjust' ? { scores } : {}), ...seenOf(d) }, SECOND_AR.decided, true);
  };
  const lvl = (n) => (n ? RUBRIC_LEVEL_NAMES_AR[n - 1] : SECOND_AR.calNone);
  return (
    <section className={`cdz cgd${now ? ' is-now' : ' stg-sec'}`} data-testid="second-opinion" data-grade={now ? 'now' : undefined} tabIndex={now ? -1 : undefined} aria-label={SECOND_AR.title}>
      <div className="stg-h"><h2>{SECOND_AR.title}</h2>{now && <Waited w={d.grade_wait} />}</div>
      <p className="stg-m">{SECOND_AR.note}</p>
      {s.triggers?.length > 0 && <p className="cgd-line" data-testid="second-triggers">{SECOND_AR.eligible}: {s.triggers.map((t) => t.label).join('، ')}.{s.pending && <span className="stg-m"> {SECOND_AR.held}.</span>}</p>}
      {s.request && <p className="cgd-line" data-testid="second-request">{s.request.status === 'submitted' ? SECOND_AR.submitted : SECOND_AR.waiting}: <b>{s.request.expert?.name || ''}</b>
        {s.request.due_date ? <span className="stg-m">، {SECOND_AR.due} {dateOnly(s.request.due_date)}</span> : null}
        {canWrite && s.request.status === 'open' && <> <button type="button" className="stg-act quiet" disabled={!!busy} onClick={() => call('admin.capstone-second-cancel', {}, SECOND_AR.cancelled)}>{SECOND_AR.cancel}</button></>}</p>}
      {s.decided && <p className="stg-m" data-testid="second-decided">{SECOND_AR.decide}: {s.decided.outcome === 'adjust' ? SECOND_AR.adjusted : SECOND_AR.kept}{s.decided.at ? `، ${date(s.decided.at)}` : ''}{s.decided.note ? `. ${s.decided.note}` : ''}</p>}
      {canWrite && s.can_request && (
        <fieldset disabled={!!busy} data-testid="second-assign">
          <legend className="sr-only">{SECOND_AR.request}</legend>
          {!s.experts?.length ? <p className="stg-m">{SECOND_AR.noExperts}</p> : <div className="cgd-assign">
            <label>{SECOND_AR.expert}<select className="la-input" value={expert} onChange={(e) => setExpert(e.target.value)} data-testid="second-expert">
              <option value="">{SECOND_AR.pickExpert}</option>
              {s.experts.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select></label>
            <label>{SECOND_AR.due}<input className="la-input" type="date" value={due} onChange={(e) => setDue(e.target.value)} /></label>
            <button type="button" className="stg-act" disabled={!expert} onClick={() => call('admin.capstone-second-request', { expert_id: expert, due_date: due }, SECOND_AR.requested)}>{busy === 'admin.capstone-second-request' ? 'لحظة…' : SECOND_AR.request}</button>
          </div>}
        </fieldset>
      )}
      {s.compare?.length > 0 && (s.opinion || s.compare.some((r) => r.ai)) && (<>
        <h3 className="cgd-h3">{SECOND_AR.compare}</h3>
        <TableWrap><table className="la-table" data-testid="second-compare"><thead><tr><th>البُعد</th><th>{SECOND_AR.first}</th><th>{SECOND_AR.ai}</th><th>{SECOND_AR.second}</th></tr></thead><tbody>
          {s.compare.map((r) => <tr key={r.key}><td>{r.title}</td><td>{lvl(r.first)}</td><td>{lvl(r.ai)}{r.ai_wide ? <small className="stg-late">{SECOND_AR.gap}</small> : null}</td><td>{lvl(r.second)}{r.wide ? <small className="stg-late">{SECOND_AR.gap}</small> : null}</td></tr>)}
        </tbody></table></TableWrap>
        {s.opinion?.note && <blockquote className="cgd-why"><b>{SECOND_AR.second}</b><p>{s.opinion.note}</p></blockquote>}
      </>)}
      {canWrite && s.can_decide && s.appeal_open && <p className="stg-note" role="note" data-testid="second-by-appeal">قرار التظلّم يحسم الرأي الثاني معه.</p>}
      {same === 'blocked' && <p className="cgd-stop" role="note" data-testid="second-same">{sameAr.blocked}.</p>}
      {decides && (
        <fieldset disabled={!!busy} data-testid="second-decide">
          <legend className="cgd-h3">{SECOND_AR.decide}</legend>
          {same === 'alone' && <p className="stg-note" role="note" data-testid="second-alone">{sameAr.alone}.</p>}
          {!s.opinion && <p className="stg-note">{SECOND_AR.decideWithout}</p>}
          {draft.old && <p className="stg-note" role="note">{OLD_DRAFT_AR}</p>}
          <Pick label={SECOND_AR.decide} value={mode} onPick={setMode} options={[['keep', SECOND_AR.keep], ['adjust', SECOND_AR.adjust]]} />
          {mode === 'adjust' && <Scores rubric={d.rubric || []} scores={scores} onPick={(k, n) => setEdits((x) => ({ ...x, [k]: n }))} />}
          <label className="cdz-field">سبب القرار
            <textarea className="la-input" rows={3} maxLength={1500} value={note} onChange={(e) => setNote(e.target.value)} data-testid="second-note" /></label>
          <Acts className="cdz-acts">
            <p>{left ? 'أكمل درجات الأبعاد' : note.trim().length < SECOND_NOTE_MIN ? 'اكتب سببًا من عشرة أحرف على الأقل' : ''}</p>
            <button type="button" className={now && can ? 'stg-go' : 'stg-do'} disabled={!can || !!busy} onClick={decide} data-testid="second-decide-go">{busy === 'admin.capstone-second-decide' ? 'لحظة…' : 'سجّل القرار'}</button>
          </Acts>
        </fieldset>
      )}
    </section>
  );
}
