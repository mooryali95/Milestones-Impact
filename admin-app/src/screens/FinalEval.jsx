// ════════════════════════════════════════════════════════════════
// التقييم الختامي: درجة آلية مشروحة، تعديل بتعليل، قرار، اعتماد
// ════════════════════════════════════════════════════════════════
// • FinalEvalCard: في ملف المشارك. كل رقم بسببه ومصدره، وكل تعديل بتعليل، والاعتماد بحسب طريقة البرنامج.
//   بعد الرفع تُعرض لقطة الحساب بإصدار معادلتها لا حسابًا حيًا؛ والقرارات التي تلزمها ملاحظات تطلبها.
// • FinalConfig: إعداد البرنامج (الأوزان، طريقة القياس النهائي، قواعد التغطية، حدود القرار، الاعتماد واللجنة).
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { dateTime as when, L, withRunningReason } from '../leaders.js';
import { Acts, useInQueue } from '../DecisionBar.jsx';
import { ActionError, Spinner, useEscape, useGuardedClose, useUI } from '../ui.jsx';
import { useSessionDraft } from '../session-draft.js';
import { VERSION_FLOW_AR, CONTINUOUS_SOURCE_AR, KATON_ENABLED, METRIC_TIP_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { FINAL_APPROVAL_AR, FINAL_COMPONENT_AR, FINAL_DECISION_AR, FINAL_MEASURE_AR, FINAL_STATUS_AR, finalApproveConfirm, finalConfig, finalFlowAr, NOTES_REQUIRED, scoreRangeError, voteNoticeAr } from '../../../supabase/functions/leaders-api/logic.js';

const DEC_CHIP = { pass: 'ok', pass_notes: 'ok', extend: 'warn', fail: 'bad' };

// نص الخادم حين لا تقييم (final.ts: Fail('لا تقييم', 404))
const FINAL_NONE_AR = 'لا تقييم';
const NO_ADJUST = Object.freeze({ components: {} });
const FINAL_LEAD = { 'admin.final-eval-save': 'لم يُحفظ', 'admin.final-eval-vote': 'لم يُسجَّل القرار', 'admin.final-eval-reopen': 'لم يُفتح' };
// سطر يُقرأ أولًا، و«عدّل» يفتح حقوله تحته. ما عُدّل أو لزم تعديله (must) يفتح ويبقى مفتوحًا ولو أُفرغ، فلا يختفي الحقل أثناء الكتابة. الفتح يصل بالتركيز إلى حقله
function EditRow({ name, sub, value, note, extra, must = false, locked, edit = 'عدّل', of, children }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useEffect(() => { if (must) setOpen(true); }, [must]);
  const show = !locked && (open || must);
  return (
    <li className="fe-row">
      <div className="fe-n"><b>{name}</b>{sub && <small>{sub}</small>}</div>
      <div className="fe-v">{value}</div>
      <div className="fe-w">{note}</div>
      <div className="fe-x">{extra}</div>
      {!locked && !must && <button type="button" className="stg-act" aria-expanded={open} aria-label={`${edit}: ${of || name}`}
        onClick={() => { setOpen(!open); if (!open) setTimeout(() => box.current?.querySelector('input, select, textarea')?.focus(), 0); }}>{edit}</button>}
      {show && <div className="fe-form" ref={box}>{children}</div>}
    </li>
  );
}

// gold: التقييم الختامي هو أول ما ينتظر المدير ولا فعل ذهبيًا في رأس الملف، ففعله هنا الذهبي
// start: ما قُرئ قبل فتحها، فلا يُقرأ مرتين. onSettled(r, ما تم): الطابور ينتقل بعد الصوت، ويعيد true إن أخذه
export function FinalEvalCard({ participantId, canWrite, gold = false, start = null, onSettled = null }) {
  const { toast, prompt, confirm } = useUI();
  const [d, setD] = useState(start);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);   // { lead, message }: ما لم يتم، يبقى بجوار الأزرار حتى المحاولة التالية أو تغيير المكتوب
  const queued = useInQueue();
  const live0 = useRef(true);
  useEffect(() => { live0.current = true; return () => { live0.current = false; }; }, []);
  const typedWhy = useRef({});   // سبب كُتب ولم يُحفظ: يعود في النافذة بعد التعذّر
  const load = useCallback(async () => {
    const r = await L('admin.final-eval', { participant_id: participantId });
    setD({ ...r, of: participantId });
    return r;
  }, [participantId]);
  // التعديلات مسودة باسم المشارك ما دام التقييم مسودة: الانتقال إلى تبويب آخر أو تعذّر الرفع لا يمحوها. والمرفوع والمعتمد من الخادم وحده
  const saved = d?.record?.adjust || NO_ADJUST;
  const drafting = !!d?.live && canWrite && d.of === participantId && !['pending', 'approved'].includes(d.record?.status);
  // المسودة تحمل المحفوظ الذي بُنيت عليه (base): إن حُفظ غيره بعدها ظهر المحفوظ، وتُستعاد المسودة باختيار صريح لا بصمت
  const base = JSON.stringify(saved);
  const [draft, setDraft, { clear, restored, on }] = useSessionDraft(drafting ? `final.${participantId}` : null, { base, adj: saved });
  const older = drafting && on && draft.base !== base;
  const adj = older ? saved : draft.adj;
  const setAdj = (v) => { setErr(null); setDraft({ base, adj: v }); };
  useEffect(() => { if (!start || start.of !== participantId) load(); }, [load]); // eslint-disable-line
  if (!d) return <Spinner />;
  // «لا تقييم» أو الحساب التجريبي (لا يُقيَّم ختاميًا) حالة فارغة لا خطأ: سطر رمادي محايد. وما سواها خطأ برسالة دائمًا
  if (!d.success && (d.code === 'demo' || d.message === FINAL_NONE_AR)) return <p className="la-empty-note" role="status" data-testid="final-eval-empty">{d.code === 'demo' ? d.message : 'لا تقييم ختامي لهذا المشارك بعد.'}</p>;
  if (!d.success) return <div className="la-err" role="alert">{d.message || 'تعذّرت قراءة التقييم الختامي الآن. أعد فتح الصفحة بعد قليل.'}</div>;

  const rec = d.record, live = d.live, status = rec?.status || 'draft';
  // أطفأ البرنامج عرض الختامي قبل تقديم الوثيقة (show_final_before_submit، قرار المالك 3): الحالة وحدها بلا درجة
  if (!live) return (
    <section className="fe stg-sec" aria-label="التقييم الختامي">
      <Head program={d.program?.name} status={status} />
      <p className="la-empty-note" role="status" data-testid="final-eval-hidden">{METRIC_TIP_AR.hidden}</p>
    </section>
  );
  const locked = !canWrite || status === 'approved' || status === 'pending' || older;   // older: يختار أولًا بين المحفوظ ومسودته
  const setComp = (k, f, v) => setAdj({ ...adj, components: { ...adj.components, [k]: { ...(adj.components?.[k] || {}), [f]: v } } });
  const clearComp = (k) => { const c = { ...adj.components }; delete c[k]; setAdj({ ...adj, components: c }); };
  // ok نص النجاح، أو دالة تبنيه من رد الخادم (حال التقييم الفعلية بعد الصوت)
  const run = async (action, body, ok) => {
    setBusy(true); setErr(null);
    const r = await L(action, { participant_id: participantId, ...body });
    setBusy(false);
    // 2د: من قيّم في دفعة فصلها «تنبيه» يؤكد صراحة ثم يُعاد الصوت نفسه بتأكيده
    if (!r.success && r.code === 'self_approve_confirm' && !body.confirm_self && live0.current) { if (await confirm(r.message, { ok: 'أؤكد الاعتماد' })) run(action, { ...body, confirm_self: true }, ok); return; }
    if (!r.success && !live0.current) { toast(`لم يُحفظ التقييم الختامي: ${r.message || 'تعذّر الاتصال'}`, 'error'); return; }   // ترك البند والطلب جارٍ
    if (!r.success) { setErr({ lead: FINAL_LEAD[action], message: r.message || 'تعذّر الاتصال، حاول مرة أخرى' }); if (r.code === 'stale' || r.code === 'stale_seen') load(); return; }   // سبقه غيره بقرار: يرى القرار الحالي
    const said = r.notice || (typeof ok === 'function' ? ok(r) : ok);
    // notice: حال الشهادة حين يكتمل الاعتماد (صدرت، أو تنتظر الاسم، أو حُجبت، أو تعذّرت)
    if (action === 'admin.final-eval-save') clear({ base: JSON.stringify(adj), adj });
    typedWhy.current = {};
    if (onSettled?.(r, said)) return;   // الطابور قال ما تم وانتقل
    toast(said);
    const n = await load();
    if (n.success && action === 'admin.final-eval-save') clear();
  };
  // الرفع الذي قُرئ نفسه يعود مع الصوت
  const seen = rec?.submitted_at ? { seen: rec.submitted_at } : {};
  const voteApprove = async () => {
    if (d.admin_reason) {   // سياسة الدفعة: المدير يعتمد خارجها بسبب مكتوب (قرار 8)
      const note = await prompt('سبب اعتماد المدير خارج سياسة الدفعة:', typedWhy.current.approve || '');
      if (!note) return;
      typedWhy.current.approve = note;
      if (note.trim().length < 10) { toast('اكتب سبب اعتماد المدير خارج سياسة الدفعة'); return; }   // ADMIN_REASON_MIN في الخادم
      run('admin.final-eval-vote', { vote: 'approve', note, ...seen }, (r) => voteNoticeAr('approve', r.status, r.approval));
      return;
    }
    if (await confirm(finalApproveConfirm(live, d.approval), { ok: 'اعتمد' })) run('admin.final-eval-vote', { vote: 'approve', ...seen }, (r) => voteNoticeAr('approve', r.status, r.approval));
  };
  const voteReturn = async () => {
    const note = await prompt('سبب الإعادة (يصل لمن رفع التقييم):', typedWhy.current.return || '');
    if (note) typedWhy.current.return = note;
    if (note) run('admin.final-eval-vote', { vote: 'return', note, ...seen }, (r) => voteNoticeAr('return', r.status, r.approval));
  };
  const withdraw = async () => {
    if (!(await confirm('يعود التقييم مسودة وتسقط الأصوات المسجلة عليه، فتعدّله ثم ترفعه للاعتماد من جديد. متابعة؟', { ok: 'اسحبه للتعديل' }))) return;
    run('admin.final-eval-save', { adjust: saved }, 'سُحب التقييم وعاد مسودة');
  };
  const reopen = async () => {
    const note = await prompt('سبب إعادة فتح التقييم المعتمد:', '');
    if (note) run('admin.final-eval-reopen', { note }, 'أُعيد فتحه مسودة');
  };
  const effectiveDecision = adj.decision?.value || live.suggested;
  const notesRequired = NOTES_REQUIRED.includes(effectiveDecision);

  const main = gold ? 'stg-go' : 'stg-act';
  const compVal = (x) => (x == null ? 'لا درجة' : `${x}٪`);
  // ما يغيّر قراءة الدرجة يظهر، وكيف حُسبت يُطوى تحته
  const warns = [
    d.doc_hold && <span data-testid="final-doc-hold">{d.doc_hold}.</span>,
    live.project_pending && <span data-testid="final-pending">معلّقة: وثيقة المبادرة {live.project_pending.state === 'review' ? 'بانتظار تقييم المستشار' : `في مهلة إعادة الإرسال${live.project_pending.until_ar ? ` حتى ${live.project_pending.until_ar}` : ''}`}. {live.project_pending.reason}</span>,
    live.partial && <span data-testid="final-partial">{METRIC_TIP_AR.partial}{live.partial_note && <>: <span data-testid="final-partial-note">{live.partial_note}</span></>}</span>,
    live.missing?.length > 0 && <>لم يكتمل: {live.missing.join('، ')}</>,
    live.zeroed?.length > 0 && <>انتهت الدفعة فحُسب صفرًا: {live.zeroed.join('، ')}</>,
    live.blockers?.length > 0 && <>{live.blockers.join('، ')}. الحد الأدنى إن احتُسب الغائب صفرًا {live.floor_score != null ? `${live.floor_score}٪` : 'غير محسوب'}</>,
    live.fail_blocked && <>«لم يجتز» يحتاج تغطية {live.config.fail_min_coverage}٪ ودليلًا حاضرًا من المشروع أو القياس النهائي، فاقتُرح التمديد</>,
    live.floor_capped && <>المشروع دون أرضيته {live.config.project_floor}٪، فاقتُرح «{FINAL_DECISION_AR.pass_notes}»</>,
    live.large_adjust && <>تعديل كبير: فرق الدرجة عن الآلية يتجاوز الحد، ويحتاج توقيعين</>,
    live.near_cut && <>قريب من الحد: على بعد {live.near_cut.gap} من حد «{FINAL_DECISION_AR[live.near_cut.key]}» ({live.near_cut.cut})، والفرق داخل هامش الخطأ، فراجع الأدلة قبل القرار</>,
  ].filter(Boolean);
  const suggestedAr = live.suggested ? FINAL_DECISION_AR[live.suggested] : live.project_pending ? 'لا يُقترح والوثيقة معلّقة' : 'لا يُقترح قبل اكتمال الأدلة';
  // المعتمد وما ينتظر الاعتماد قرارهما قرار ولو وافق المقترح
  const differs = live.decision && live.decision !== live.suggested;
  const decided = live.decision && (differs || ['pending', 'approved'].includes(status));

  const how = (
    <details className="la-more" data-testid="how-final">
      <summary>كيف حُسبت</summary>
      <p>الدرجة الآلية {compVal(live.auto_score)} من مكوّنات تغطي {live.coverage}٪ من الأوزان{live.score_adjusted && live.score != null ? `، وبعد تعديل الخبير ${live.score}٪` : ''}.</p>
      <p>{finalFlowAr()}</p>
      {d.frozen && <p>لقطة الرفع بإصدار المعادلة {live.config_version}{d.current_version !== live.config_version ? `، والإعداد الحالي ${d.current_version}` : ''}.</p>}
    </details>
  );
  return (
    <section className="fe stg-sec" aria-label="التقييم الختامي">
      {!queued && <Head program={d.program.name} status={status} />}
      <p className="fe-score">{!live.project_pending && <b>{compVal(live.score)}</b>}
        <span>{decided ? <>القرار: <strong className={`is-${DEC_CHIP[live.decision]}`}>{FINAL_DECISION_AR[live.decision]}</strong>{differs && <>، والمقترح: {suggestedAr}</>}</> : <>القرار المقترح: <strong className={live.suggested ? `is-${DEC_CHIP[live.suggested]}` : undefined}>{suggestedAr}</strong></>}</span></p>
      {warns.length > 0 && <ul className="fe-warns">{warns.map((w, i) => <li key={i} role="note">{w}</li>)}</ul>}

      <ul className="fe-rows">
        {live.components.map((c) => {
          const a = adj.components?.[c.key];
          const shown = c.adjusted ? c.value : c.auto;
          return (
            <EditRow key={c.key} name={c.label} locked={locked} must={a?.value !== undefined}
              sub={c.zeroed ? 'صفر معلن' : c.pending ? 'معلّقة' : ''}
              value={shown == null ? <span className="is-none">{compVal(null)}</span> : `${shown}٪`}
              note={<>وزنه {c.weight}{c.share > 0 && c.share !== Number(c.weight) && `، وفعليًا ${c.share}٪`}</>}
              extra={c.adjusted ? <>عُدّلت من {compVal(c.auto)}: «{c.adjust_reason}»</> : <span title={`المصدر: ${c.source}`}>{c.reason}{c.source && !String(c.reason).includes(c.source) && `، المصدر: ${c.source}`}</span>}>
              <label><span>القيمة المعدلة</span>
                <input type="number" min="0" max="100" aria-label={`قيمة معدلة لـ${c.label}`} value={a?.value ?? ''} placeholder="بلا تعديل" onChange={(e) => (e.target.value === '' ? clearComp(c.key) : setComp(c.key, 'value', e.target.value))} /></label>
              {a?.value !== undefined && <label className="is-wide"><span>لماذا؟ (إلزامي)</span><input aria-label={`تعليل تعديل ${c.label}`} value={a?.reason || ''} onChange={(e) => setComp(c.key, 'reason', e.target.value)} /></label>}
              {scoreRangeError(a?.value, `«${c.label}»`) && <small className="is-err" role="alert">{scoreRangeError(a?.value, `«${c.label}»`)}</small>}
            </EditRow>
          );
        })}
        {!locked && <>
          <EditRow name="الدرجة النهائية" must={!!adj.score} value={adj.score?.value ? `${adj.score.value}٪` : compVal(live.formula_score ?? live.score)} extra={adj.score ? '' : 'كما حُسبت'}>
            <label><span>الدرجة النهائية</span>
              <input type="number" min="0" max="100" aria-describedby="fin-score-hint" value={adj.score?.value ?? ''} placeholder={live.formula_score ?? ''} onChange={(e) => setAdj({ ...adj, score: e.target.value === '' ? undefined : { ...(adj.score || {}), value: e.target.value } })} />
              <small id="fin-score-hint">اختيارية، وتحل محل المحسوبة. فرق فوق {live.config.large_adjust}، بها أو بالمكوّنات، يحتاج توقيعين.</small></label>
            {adj.score && <label className="is-wide"><span>تعليل الدرجة</span><input value={adj.score.reason || ''} onChange={(e) => setAdj({ ...adj, score: { ...adj.score, reason: e.target.value } })} /></label>}
            {scoreRangeError(adj.score?.value, 'الدرجة النهائية') && <small className="is-err" role="alert">{scoreRangeError(adj.score?.value, 'الدرجة النهائية')}</small>}
          </EditRow>
          <EditRow name="القرار" must={!!adj.decision} value={<span className="is-word">{adj.decision ? FINAL_DECISION_AR[adj.decision.value] : live.suggested ? FINAL_DECISION_AR[live.suggested] : 'لا مقترح'}</span>} extra={adj.decision ? '' : 'كما اقتُرح'}>
            <label><span>القرار</span>
              <select value={adj.decision?.value || ''} onChange={(e) => setAdj({ ...adj, decision: e.target.value ? { ...(adj.decision || {}), value: e.target.value } : undefined })}>
                <option value="">المقترح{live.suggested ? ` (${FINAL_DECISION_AR[live.suggested]})` : ''}</option>
                {Object.entries(FINAL_DECISION_AR).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
              </select></label>
            {adj.decision && <label className="is-wide"><span>تعليل القرار{adj.decision.value !== live.suggested ? ' (إلزامي: يخالف المقترح)' : ''}</span><input value={adj.decision.reason || ''} onChange={(e) => setAdj({ ...adj, decision: { ...adj.decision, reason: e.target.value } })} /></label>}
          </EditRow>
          <EditRow name="ملاحظات تصل المشارك" must={notesRequired || !!adj.notes_to_participant} edit="اكتب" extra={notesRequired || adj.notes_to_participant ? '' : 'اختيارية'}>
            <label className="is-wide"><span>ملاحظات تصل المشارك{notesRequired ? ' (إلزامية لهذا القرار: ما الذي ينقصه وكيف يستكمله)' : ' (اختيارية)'}</span>
              <textarea rows={2} maxLength={2000} value={adj.notes_to_participant || ''} aria-required={notesRequired} onChange={(e) => setAdj({ ...adj, notes_to_participant: e.target.value })} /></label>
          </EditRow>
        </>}
      </ul>
      {locked && live.notes_to_participant && <p className="stg-m">ملاحظات للمشارك: «{live.notes_to_participant}»</p>}

      {older && <p className="stg-m" role="status" data-testid="final-older">حُفظ التقييم بعد مسودتك، والظاهر آخر ما حُفظ. <button type="button" className="stg-act" onClick={() => setAdj(draft.adj)}>استعمل مسودتي</button> <button type="button" className="stg-act quiet" onClick={() => clear()}>احذف مسودتي</button></p>}
      {restored && !older && !err && <p className="stg-m" role="status">استعدنا مسودتك. <button type="button" className="stg-act" onClick={() => clear()}>ارجع إلى المحفوظ</button></p>}
      {queued && how}
      <Acts className="fe-acts">
        {canWrite && !older && (status === 'draft' || status === 'returned') && <>
          <button type="button" className={main} disabled={busy || !!d.doc_hold} title={d.doc_hold || ''} onClick={() => run('admin.final-eval-save', { adjust: adj, submit: true }, 'رُفع للاعتماد')}>ارفع للاعتماد</button>
          <button type="button" className="stg-act" disabled={busy} onClick={() => run('admin.final-eval-save', { adjust: adj }, 'حُفظت المسودة')}>حفظ مسودة</button>
        </>}
        {canWrite && status === 'pending' && <>
          <button type="button" className={main} disabled={busy || !!d.vote_block || !!d.doc_hold} title={d.vote_block || d.doc_hold || ''} onClick={voteApprove}>اعتمد</button>
          <button type="button" className="stg-act" disabled={busy || !!d.vote_block} onClick={voteReturn}>أعِد للمراجعة</button>
          {d.can_withdraw && <button type="button" className="stg-act quiet" disabled={busy} onClick={withdraw}>اسحب للتعديل</button>}
          <span className="stg-m">{FINAL_APPROVAL_AR[live.config.approval]}{d.approval.large_adjust ? '، ومعه توقيع ثانٍ للتعديل الكبير' : ''}: {d.approval.yes} من {d.approval.need}</span>
          {d.vote_block && <span className="stg-m">{d.vote_block}</span>}
        </>}
        {canWrite && status === 'approved' && <button type="button" className="stg-act" onClick={reopen}>إعادة فتح</button>}
        {!queued && how}
      </Acts>
      <ActionError lead={err?.lead} message={err?.message} />
      {(rec?.votes || []).length > 0 && (
        <ul className="fe-votes">{rec.votes.map((v) => (
          <li key={v.by}><b>{v.vote === 'approve' ? 'اعتماد' : 'إعادة'}</b> من {v.by}<small>{when(v.at)}{v.note && `: «${v.note}»`}</small></li>
        ))}</ul>
      )}
      {rec?.submitted_by && <p className="stg-m">الرفع من {rec.submitted_by} في {when(rec.submitted_at)}{rec.decided_at ? `، والاعتماد في ${when(rec.decided_at)}` : ''}</p>}
    </section>
  );
}

const Head = ({ program, status }) => (
  <div className="stg-h">
    <h2>التقييم الختامي</h2>
    <span className="stg-m">{program}، <span className={{ approved: 'is-ok', pending: 'is-warn', returned: 'is-bad' }[status]}>{FINAL_STATUS_AR[status]}</span></span>
  </div>
);

// إعداد التقييم الختامي للبرنامج
export function FinalConfig({ program, onClose }) {
  const { toast, prompt } = useUI();
  const [c, setC] = useState(() => finalConfig(program.final_eval));
  const [busy, setBusy] = useState(false);
  const close = useGuardedClose(JSON.stringify(c) !== JSON.stringify(finalConfig(program.final_eval)), () => onClose());
  useEscape(close);
  const total = Object.values(c.weights).reduce((a, b) => a + Number(b || 0), 0);
  const save = async () => {
    setBusy(true);
    // أثناء دفعة جارية يقبل الخادم الحفظ من المدير العام بتعليل مكتوب؛ المساعد يسأله عنه ويعيد الإرسال
    const r = await withRunningReason((extra) => L('admin.final-eval-config', { program_id: program.id, config: c, ...extra }), prompt);
    setBusy(false);
    if (r.cancelled) return;
    if (!r.success) return toast(r.message, 'error');
    // أعضاء اللجنة كما قرأهم الخادم فعلًا، فلا يُظن الاعتماد مقصورًا على من لم يُحفظ
    const members = r.config?.approval !== 'expert' && r.config?.committee?.length ? `، أعضاء فريق الاعتماد: ${r.config.committee.join('، ')}` : r.config?.approval !== 'expert' ? '، والاعتماد لأي حساب إدارة' : '';
    toast(`حُفظ إعداد التقييم الختامي (الإصدار ${r.config?.version ?? ''})${members}${r.draft ? `. ${VERSION_FLOW_AR.rulesSaved}` : ''}`); onClose(true);
  };
  const w = (k, v) => setC({ ...c, weights: { ...c.weights, [k]: v } });
  const t = (k, v) => setC({ ...c, thresholds: { ...c.thresholds, [k]: v } });
  const m = (k, v) => setC({ ...c, measure: { ...c.measure, [k]: v } });
  const g = (k, v) => setC({ ...c, measure: { ...c.measure, gain_scores: { ...c.measure.gain_scores, [k]: v } } });
  return (
    <div className="mid-ov" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="la-form mi-form dy-form" role="dialog" aria-modal="true" aria-label="إعداد التقييم الختامي">
        <h3>التقييم الختامي: «{program.name}» <small className="la-muted">· إصدار المعادلة {c.version}{c.effective_from ? ` منذ ${when(c.effective_from)}` : ''}</small></h3>
        <p className="la-muted">الأوزان نسبية (المجموع {total}). قبل انتهاء الدفعة يُعاد توزيع وزن المكوّن الغائب؛ وبعدها يُحسب المشروع والقياس الغائبان صفرًا بإعلان. كل حفظ يرفع الإصدار، والتقييمات المرفوعة تبقى بلقطة إصدارها.</p>
        <p className="la-note" role="note">{VERSION_FLOW_AR.rules}</p>
        {/* فُتح من ملف دفعة: ما هنا مسودة البرنامج، وقواعد الدفعة قواعد نسختها */}
        {program.forCohort?.program_version_id && <p className="la-note" role="note" data-testid="final-cohort-note">{VERSION_FLOW_AR.rulesCohort(program.forCohort.name, program.versions?.find((x) => x.id === program.forCohort.program_version_id)?.number)}</p>}
        {Object.entries(FINAL_COMPONENT_AR).map(([k, l]) => (
          <label key={k} className="field"><span>{l}</span><input type="number" min="0" max="100" value={c.weights[k]} onChange={(e) => w(k, e.target.value)} /></label>
        ))}
        <h4>القياس النهائي</h4>
        <label className="field"><span>كيف يُحوَّل القياس البعدي إلى درجة</span>
          <select value={c.measure.mode} onChange={(e) => m('mode', e.target.value)}>{Object.entries(FINAL_MEASURE_AR).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        {c.measure.mode === 'gain' && <div className="la-row">
          <label className="field"><span>صاعد</span><input type="number" min="0" max="100" value={c.measure.gain_scores.up} onChange={(e) => g('up', e.target.value)} /></label>
          <label className="field"><span>مستقر</span><input type="number" min="0" max="100" value={c.measure.gain_scores.flat} onChange={(e) => g('flat', e.target.value)} /></label>
          <label className="field"><span>هابط</span><input type="number" min="0" max="100" value={c.measure.gain_scores.down} onChange={(e) => g('down', e.target.value)} /></label>
        </div>}
        {c.measure.mode !== 'level' && <label className="field"><span>محك الإتقان على الاختبار الموضوعي (٪){c.measure.mode === 'gain' ? '؛ من بلغه قبل البرنامج وبقي عليه يُحسب صاعدًا' : ''}</span><input type="number" min="1" max="100" value={c.measure.mastery_cut} onChange={(e) => m('mastery_cut', e.target.value)} /></label>}
        <h4>مصادر التقييم المستمر</h4>
        <p className="la-muted">وزن نسبي لكل مصدر داخل «التقييم المستمر» (0 يستبعده). تقدير الخبراء بعد الجلسات انخراط يُعرض منفصلًا ولا يدخل المؤشر.</p>
        {Object.entries(CONTINUOUS_SOURCE_AR).filter(([k]) => KATON_ENABLED || k !== 'katon').map(([k, l]) => (
          <label key={k} className="field"><span>{l}</span><input type="number" min="0" max="10" value={c.sources[k]} onChange={(e) => setC({ ...c, sources: { ...c.sources, [k]: e.target.value } })} /></label>
        ))}
        <div className="la-row">
          <label className="field"><span>أقل عدد أحداث يدخل بها المصدر المؤشر</span><input type="number" min="1" max="20" value={c.min_events} onChange={(e) => setC({ ...c, min_events: e.target.value })} /></label>
          <label className="field"><span>أقل عدد أسئلة للاختبارات</span><input type="number" min="1" max="100" value={c.min_quiz_items} onChange={(e) => setC({ ...c, min_quiz_items: e.target.value })} /></label>
        </div>
        <h4>حدود القرار</h4>
        <label className="field"><span>اجتاز من</span><input type="number" value={c.thresholds.pass} onChange={(e) => t('pass', e.target.value)} /></label>
        <label className="field"><span>اجتاز بملاحظات من</span><input type="number" value={c.thresholds.pass_notes} onChange={(e) => t('pass_notes', e.target.value)} /></label>
        <label className="field"><span>يُمدَّد من (وما دونه: لم يجتز)</span><input type="number" value={c.thresholds.extend} onChange={(e) => t('extend', e.target.value)} /></label>
        <label className="field"><span>حد الأدلة لأي قرار نهائي ورفعه (٪، لا يقل عن 80)</span><input type="number" min="80" max="100" value={c.min_coverage} onChange={(e) => setC({ ...c, min_coverage: e.target.value })} /></label>
        <label className="field"><span>خصم التأخير عن كل مَعلم متأخر (٪ من مَعلم، صفر يجمّده)</span><input type="number" min="0" max="100" value={c.late_penalty ?? ''} onChange={(e) => setC({ ...c, late_penalty: e.target.value })} /></label>
        <label className="field"><span>أقل تغطية لاقتراح «لم يجتز» (٪)، مع دليل حاضر من المشروع أو القياس</span><input type="number" value={c.fail_min_coverage} onChange={(e) => setC({ ...c, fail_min_coverage: e.target.value })} /></label>
        <h4>الاعتماد</h4>
        <label className="field"><span>طريقة الاعتماد</span>
          <select value={c.approval} onChange={(e) => setC({ ...c, approval: e.target.value })}>{Object.entries(FINAL_APPROVAL_AR).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        {c.approval !== 'expert' && <>
          <label className="field"><span>عدد أعضاء فريق اعتماد التقييم النهائي</span><input type="number" min="2" max="9" value={c.committee_size} onChange={(e) => setC({ ...c, committee_size: e.target.value })} /></label>
          <label className="field"><span>أعضاء فريق اعتماد التقييم النهائي بالبريد (فارغ = أي حساب إدارة)</span><textarea rows={2} value={Array.isArray(c.committee) ? c.committee.join(', ') : c.committee || ''} onChange={(e) => setC({ ...c, committee: e.target.value })} /></label>
        </>}
        <label className="field"><span>فرق تعديل الدرجة الذي يحتاج توقيعين</span><input type="number" min="1" max="100" value={c.large_adjust} onChange={(e) => setC({ ...c, large_adjust: e.target.value })} /></label>
        <label className="field"><span>هامش «قريب من الحد» بالنقاط (معلومة للخبير؛ صفر يعطّله)</span><input type="number" min="0" max="20" value={c.near_cut} onChange={(e) => setC({ ...c, near_cut: e.target.value })} /></label>
        <label className="field"><span>أرضية مكوّن المشروع (٪): دونها يُقترح «اجتاز بملاحظات» بدل «اجتاز». صفر يعطّلها، وتفعيلها قرار لجنة القياس</span><input type="number" min="0" max="100" value={c.project_floor} onChange={(e) => setC({ ...c, project_floor: e.target.value })} /></label>
        <div className="la-row"><button className="btn-sm primary" disabled={busy} onClick={save}>حفظ</button><button className="btn-sm ghost" onClick={close}>إلغاء</button></div>
      </div>
    </div>
  );
}
