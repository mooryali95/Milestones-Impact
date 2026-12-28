// ════════════════════════════════════════════════════════════════
// تحديد المستوى: سؤال واحد في الشاشة، ثلاثة أقسام، حفظ تلقائي
// ════════════════════════════════════════════════════════════════
// مبادئ EAST في التصميم:
//   سهل:      نقرة واحدة تحفظ وتنتقل، لا زر "التالي"، أرقام لوحة المفاتيح
//   جذاب:     فواصل احتفاء بين الأقسام، لغة مخاطبة لا لغة امتحان
//   اجتماعي:  "لا إجابة خاطئة في الممارسة" يخفض قلق التقييم
//   في وقته:  يُستأنف من آخر سؤال، والتقدم يبدأ من خطوة منجزة لا من الصفر
// القياس البعدي (kind="post") بالشاشة نفسها، مع تقديرين لعبارات الممارسة
// (الآن وقبل البرنامج) وقسم أخير عن انتقال التعلم.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { PACE_CALM_HIDE, PACE_TEXT, PACE_TITLE, paceTracker } from '../../../supabase/functions/leaders-api/pace.js';
import { call } from '../api.js';
import { useUnsavedFlag } from '../../../shared/ui/unsaved-registry.js';
import { ErrorBox } from '../ui.jsx';
import { CalmFacade } from '../calm.jsx';
import { RowLink, StepHead } from '../step.jsx';
import { ADVANCE_MS, Choices } from '../Choices.jsx';
import { DIMENSIONS, dimOf, SECTION_SHORT_AR } from '../labels.js';
import { countAr } from '../../../supabase/functions/leaders-api/labels.js';
import { BEHAVIOR_NA_MESSAGE, BEHAVIOR_NA_RULE, behaviorNaCounts, behaviorNaExcess, isBehaviorNa, MAX_BEHAVIOR_NA } from '../../../supabase/functions/leaders-api/logic.js';
import { quizPosition } from '../participant-next.js';
import { opensProvisional } from '../level-state.js';

const BREAK_LINES = {
  milestone: { title: 'أنهيت ثلث الطريق', next: 'القسم التالي عن تحويل مشروعاتك إلى أثر يُقاس.' },
  impact: { title: 'بقي قسم واحد فقط', next: 'الأخير عن قيادتك للتنفيذ وفريقك.' },
};
const POST_BREAK_LINES = {
  ...BREAK_LINES,
  impact: { title: 'بقي إطار واحد', next: 'الأخير عن قيادتك للتنفيذ وفريقك.' },
  leadership: { title: 'أنهيت الأطر الثلاثة', next: 'بقيت عبارات قصيرة عن تجربتك في البرنامج وبيئة عملك.' },
};
const TRANSFER = { key: 'transfer', short: 'التجربة', title: 'تجربتك في البرنامج' };
// القسم الذي يظهر فيه السؤال: إطاره، أو قسم انتقال التعلم في القياس البعدي
const secOf = (q) => (q?.tier === 'transfer' ? 'transfer' : q?.dimension);
const secTitle = (k) => (k === 'transfer' ? TRANSFER.title : dimOf(k).title);

// invite: دعوة المدير بعد القياس البعدي ظاهرة (مفتاح 360). تُذكر في نص الإرسال حين تظهر وحدها
// lead: ما يُقال فوق المقدمة وحدها (موضعه في البداية، والرعاية)، فلا يتكرر فوق كل سؤال
export default function Assessment({ kind = 'baseline', me = null, invite = false, lead = null, onSubmitted, onBack }) {
  const post = kind === 'post';
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [answers, setAnswers] = useState({});
  const [before, setBefore] = useState({});
  const [idx, setIdx] = useState(0);
  const [mode, setMode] = useState('intro');   // intro | q | break | review
  const [saving, setSaving] = useState(0);
  // إجابات لم يحفظها الخادم (فحص الجاهزية p-entry-4): تبقى حتى تُحفظ ولا تمحوها إجابة سؤال آخر، ولا تُعد في «أجبت»
  // ولا في المراجعة، فلا يُرسل القياس قبلها. تُعاد وحدها حين يعود الاتصال، وبعد كل حفظ ناجح، وعند بلوغ المراجعة
  const [pending, setPending] = useState({});
  // إجابات لم تُحفظ بعد تمنع إعادة التحميل التلقائية للتحديث (shared/ui/unsaved-registry.js، المرحلة 5)
  useUnsavedFlag(Object.keys(pending).length > 0 || saving > 0);
  const pendingRef = useRef({});
  pendingRef.current = pending;
  const seq = useRef({});
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const timer = useRef(null);
  // التركيز ينتقل إلى نص السؤال الجديد (أو عنوان الفاصل والمراجعة)، فلا يضيع إلى أول الصفحة حين تُستبدل الشاشة
  const focusRef = useRef(null);
  // حد «لا ينطبق» في الممارسة يفرضه الخادم على المبدئي وحده (assessmentSubmit)، فتعرضه الشاشة قبل الإرسال لا بعده:
  // naBlock سؤال رُدّ فيه اختيار زائد، وreturnTo وجهة التقدم بعد تصحيح: المراجعة إن جاء منها، أو السؤال الذي أرسله إلى العبارة الأخرى
  const naLimit = !post;
  const [naBlock, setNaBlock] = useState(null);
  // تنبيه وقائي (pace.js): إجابات متتالية أسرع من زمن القراءة، بحدود يمررها الخادم. لطيف وغير حاجب
  const [paceNote, setPaceNote] = useState(false);
  const pace = useRef(null);
  const [returnTo, setReturnTo] = useState(null);
  // التقدير الرجعي خطوتان في السؤال نفسه: «الآن»، ثم يُطوى في سطر ويظهر «قبل البرنامج» مكانه. nowOpen: خيارات «الآن» معروضة
  // لما أُجيب (لحظة الاختيار، أو بعد «غيّر»). وland: أين ينتقل التركيز حين يزول الزر الذي نُقر
  const [nowOpen, setNowOpen] = useState(false);
  const [land, setLand] = useState(null);
  const pairRef = useRef(null);
  // مؤقت منقضٍ (بالدقائق) منذ بدء الإجابة في هذه الجلسة: يُعرض لا يُفرض
  const [startedAt, setStartedAt] = useState(null);
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (mode !== 'q') return undefined;
    const t0 = startedAt || Date.now();
    if (!startedAt) setStartedAt(t0);
    const tick = () => setElapsed(Math.floor((Date.now() - t0) / 60000));
    tick();
    const t = setInterval(tick, 30000);
    return () => clearInterval(t);
  }, [mode, startedAt]);

  useEffect(() => {
    (async () => {
      const res = await call('assessment.get', { kind });
      if (!res.success) return setError(res.message);
      setData(res);
      setAnswers(res.answers || {});
      setBefore(res.before || {});
      const first = res.questions.findIndex((q) => !isComplete(q, res.answers || {}, res.before || {}));
      setIdx(first === -1 ? res.questions.length - 1 : first);
    })();
    return () => clearTimeout(timer.current);
  }, [kind, attempt]);
  useEffect(() => { if (mode !== 'intro') focusRef.current?.focus(); }, [idx, mode]);
  useEffect(() => { setNowOpen(false); }, [idx, mode]);
  useEffect(() => { if (land) pairRef.current?.querySelector(land.at === 'now' ? '[data-pair="now"] [tabindex="0"]' : '[data-pair="before"]')?.focus(); }, [land]);

  const qs = data?.questions || [];
  const q = qs[idx];
  // المجاب ما حفظه الخادم: إجابة لم تُحفظ تُعرض مختارة ولا تُعد
  const saved = (x) => isComplete(x, answers, before) && !pending[x.id];
  const answered = qs.filter(saved).length;
  const resumed = answered > 0;

  // retry: إعادة إرسال ما لم يُحفظ، فلا تستدعي إعادة غيرها. ورد قديم لسؤال أُجيب بعده من جديد يُهمل (seq)
  const save = useCallback(async (question, k, b = null, retry = false) => {
    const n = (seq.current[question.id] || 0) + 1;
    seq.current[question.id] = n;
    setSaving((x) => x + 1);
    const res = await call('assessment.answer', { assessment_id: data.assessment.id, question_id: question.id, k, ...(question.retro ? { before: b } : {}) });
    setSaving((x) => x - 1);
    if (seq.current[question.id] !== n) return;
    if (!res.success) { setPending((p) => ({ ...p, [question.id]: { question, k, b, message: res.message } })); return; }
    setPending(({ [question.id]: _done, ...rest }) => rest);
    if (!retry) {
      for (const p of Object.values(pendingRef.current)) if (p.question.id !== question.id) save(p.question, p.k, p.b, true);
    }
  }, [data]);
  const retryAll = useCallback(() => {
    for (const p of Object.values(pendingRef.current)) save(p.question, p.k, p.b, true);
  }, [save]);
  useEffect(() => {
    window.addEventListener('online', retryAll);
    return () => window.removeEventListener('online', retryAll);
  }, [retryAll]);
  useEffect(() => { if (mode === 'review') retryAll(); }, [mode, retryAll]);

  const goNext = useCallback((from) => {
    const next = from + 1;
    if (next >= qs.length) return setMode('review');
    if (secOf(qs[next]) !== secOf(qs[from])) { setIdx(next); return setMode('break'); }
    setIdx(next);
  }, [qs]);

  // يتقدم تلقائيًا حين يكتمل السؤال: تقدير واحد، أو تقديران في القياس الرجعي
  const record = useCallback((k, b) => {
    if (!q) return;
    setAnswers((a) => ({ ...a, [q.id]: k }));
    if (q.retro) setBefore((x) => ({ ...x, [q.id]: b }));
    setError('');
    if (k == null) return;
    // أول إجابة عن السؤال وحدها تُحسب في الإيقاع؛ تعديل إجابة سابقة ليس استعجالًا
    if (answers[q.id] == null && pace.current) {
      if (pace.current.answered(q.kind, Date.now())) setPaceNote(true);
      else if (pace.current.calm >= PACE_CALM_HIDE) setPaceNote(false);
    }
    // الإجابة الجديدة تحل محل ما لم يُحفظ لهذا السؤال وحده؛ وإن فشل حفظها عادت إلى القائمة
    setPending(({ [q.id]: _old, ...rest }) => rest);
    save(q, k, b);
    clearTimeout(timer.current);
    if (!isComplete(q, { [q.id]: k }, { [q.id]: b })) {
      // «قبل البرنامج» يظهر مكان «الآن»، فالمهلة تمنع نقرة مزدوجة من أن تختار الاثنين
      timer.current = setTimeout(() => { setNowOpen(false); setLand({ at: 'before' }); }, ADVANCE_MS);
      return;
    }
    const at = idx;
    timer.current = setTimeout(() => {
      // عودة رقمية إلى سؤال آخر فقط؛ إن كانت إلى السؤال نفسه (تنقّل يدوي بعدها) فالتقدم الطبيعي (مراجعة الجولة أ)
      if (returnTo === 'review') setMode('review');
      else if (returnTo != null && returnTo !== at) { setReturnTo(null); setIdx(returnTo); }
      else { setReturnTo(null); goNext(at); }
    }, ADVANCE_MS);
  }, [q, idx, save, goNext, returnTo, answers]);
  const choose = useCallback((k) => {
    // «لا ينطبق» زائد في القسم لا يُحفظ: يبقى السؤال وتحته القاعدة وطريق إلى العبارة الأخرى
    if (naLimit && isBehaviorNa(q, k) && behaviorNaCounts(qs, { ...answers, [q.id]: k })[q.dimension] > MAX_BEHAVIOR_NA) {
      clearTimeout(timer.current);
      return setNaBlock(q.id);
    }
    setNaBlock(null);
    if (q?.retro) setNowOpen(true);
    // «لا ينطبق» لا قبل له: ما اختير قبله لا يُحفظ معه، ومن عاد إلى تقدير يُسأل عن «قبل» من جديد
    record(k, q?.retro && !isNa(q, k) ? before[q.id] ?? null : null);
  }, [record, q, before, naLimit, qs, answers]);
  useEffect(() => { setNaBlock(null); if (mode === 'review') setReturnTo(null); }, [idx, mode]);
  useEffect(() => {
    if (!data || data.assessment?.kind !== 'baseline') return;
    if (!pace.current) pace.current = paceTracker(data.pace);
    if (mode === 'q') pace.current.shown(Date.now());
  }, [idx, mode, data]);
  const chooseBefore = useCallback((b) => record(answers[q.id] ?? null, b), [record, q, answers]);

  useEffect(() => {
    if (mode !== 'q' || !q) return undefined;
    const onKey = (e) => {
      if (e.repeat) return;
      const n = Number(e.key);
      if (!(n >= 1 && n <= q.options.length)) return;
      if (q.retro && !nowOpen && answers[q.id] != null && !isNa(q, answers[q.id])) {
        const opts = q.options.filter((o) => !o.na);
        if (n <= opts.length) chooseBefore(opts[n - 1].k);
      } else choose(q.options[n - 1].k);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, q, choose, chooseBefore, answers, nowOpen]);

  const submit = async () => {
    setBusy(true); setError('');
    const res = await call('assessment.submit', { assessment_id: data.assessment.id });
    if (res.success) { setBusy(false); return onSubmitted(res); }
    // تجاوز لم تره هذه الشاشة (من جلسة أخرى مثلًا): الإجابات من الخادم، ثم إلى أول عبارة سمّاها
    const at = res.code === 'too_many_na' ? qs.findIndex((x) => x.id === res.question_ids?.[0]) : -1;
    if (at >= 0) {
      const fresh = await call('assessment.get', { kind });
      if (fresh.success) { setAnswers(fresh.answers || {}); setBefore(fresh.before || {}); }
      setBusy(false); setIdx(at); setReturnTo('review'); return setMode('q');
    }
    // الخادم يرى سؤالًا بلا إجابة لا تراه الشاشة: الإجابات من الخادم، ثم إلى أول سؤال ناقص ورسالته فوقه
    if (res.code === 'incomplete') {
      const fresh = await call('assessment.get', { kind });
      if (fresh.success) {
        const a = fresh.answers || {};
        const bf = fresh.before || {};
        setAnswers(a); setBefore(bf); setPending({});
        const first = qs.findIndex((x) => !isComplete(x, a, bf));
        if (first >= 0) { setBusy(false); setError(res.message); setIdx(first); return setMode('q'); }
      }
    }
    setBusy(false);
    setError(res.message);
  };

  // فشل التحميل: إعادة المحاولة من الشاشة نفسها، فالتطبيق المثبت على الهاتف بلا زر تحديث (فحص الجاهزية p-entry-5)
  if (error && !data) {
    return (
      <>{lead}<div className="page narrow stack">
        <ErrorBox message={error} onRetry={() => { setError(''); setAttempt((n) => n + 1); }} />
        {onBack && <div className="row"><button className="btn ghost" onClick={onBack}>→ رحلتي</button></div>}
      </div></>
    );
  }
  if (!data) return <>{lead}<div className="center-load"><div className="spinner" /></div></>;

  const SECTIONS = qs.some((x) => x.tier === 'transfer') ? [...DIMENSIONS, TRANSFER] : DIMENSIONS;
  const secIndex = q ? SECTIONS.findIndex((d) => d.key === secOf(q)) : SECTIONS.length - 1;
  const sectionState = (i) => {
    const inSec = qs.filter((x) => secOf(x) === SECTIONS[i].key);
    if (inSec.every(saved) && (mode === 'review' || i < secIndex)) return 'done';
    return i === secIndex && mode !== 'review' ? 'on' : '';
  };
  const sectionPct = (i) => {
    const inSec = qs.filter((x) => secOf(x) === SECTIONS[i].key);
    return inSec.length ? Math.round((inSec.filter(saved).length / inSec.length) * 100) : 0;
  };
  const unsaved = Object.values(pending);
  // عداد «سؤال x من N» والوقت الباقي تقديرًا (المرحلة 1 من تصور سهولة الاستخدام)
  const pos = quizPosition(idx, qs.length, data.assessment.est_minutes);
  const unsavedAr = countAr(unsaved.length, 'إجابة واحدة', 'إجابتان', 'إجابات', 'إجابة');
  const DONE = SECTIONS.filter((_, i) => sectionState(i) === 'done').length;
  // مؤشر تقدم واحد: شريط الأقسام يمتلئ بنسبة ما أُجيب في كل قسم، والموضع والوقت الباقي فوقه في سطر. الخروج هنا، فلا شريط تنقل أثناء الأسئلة
  const header = (
    <>
      {(mode === 'q' || onBack) && (
        <div className="quiz-head small">
          {mode === 'q' ? <span className="quiz-pos" data-testid="quiz-pos"><b>{pos.pos}</b>{pos.left ? ` · ${pos.left}` : ''}</span> : <span />}
          {onBack && <button type="button" className="link" onClick={onBack}>اخرج</button>}
        </div>
      )}
      <div className="sections" role="progressbar" aria-label={mode === 'q' ? `تقدمك في القياس، قسم ${secTitle(secOf(q))}` : 'تقدمك في القياس'} aria-valuemin={0} aria-valuemax={qs.length} aria-valuenow={answered} aria-valuetext={`أجبت ${answered} من ${qs.length}`}>
        {SECTIONS.map((d, i) => <div key={d.key} className={sectionState(i)}><i style={{ width: `${sectionPct(i)}%` }} /><span>{SECTION_SHORT_AR[d.key] || d.title}</span></div>)}
      </div>
    </>
  );

  if (mode === 'intro') {
    const title = resumed ? 'نكمل من حيث توقفت' : post ? 'لنرَ ما تغيّر فعلًا' : 'لنحدد نقطة انطلاقك';
    return (
      <>
        {lead}
        <div className="page stp quiz" data-tour="assessment">
          {/* طلب إعادة من الإدارة (retake.js): النص نفسه الذي في البريد، ويبقى حتى يُسلَّم القياس الجديد. وهو عنوان الصفحة حينها */}
          {data.retake && (
            <div className="retake-card" role="alert">
              <h1 className="stp-title">{data.retake.title}</h1>
              <p>{data.retake.text}</p>
            </div>
          )}
          {data.retake ? null : <StepHead main title={title} />}
          <div className="stp-now">
            <p>{data.assessment.intro || 'أسئلة قصيرة في الأطر الثلاثة. نتيجتها تحدد مسارك في كل إطار على حدة، فتبدأ من حيث أنت فعلًا.'}</p>
            {naLimit && qs.some((x) => x.tier === 'behavior' && x.options.some((o) => o.na)) && <p>في عبارات الممارسة، {BEHAVIOR_NA_MESSAGE}، وأجب عن البقية بأقرب تكرار لما تفعله.</p>}
            {/* الزمن تقدير متوسط لا وعد: لا حد زمني */}
            <p className="quiz-time muted">{data.assessment.est_minutes ? `نحو ${data.assessment.est_minutes} دقيقة في المتوسط بلا حد زمني، ` : ''}{countAr(qs.length, 'سؤال واحد', 'سؤالان', 'أسئلة', 'سؤالًا')}. تُحفظ إجاباتك أولًا بأول، وإن خرجت تعود إلى أول سؤال لم تُجب عنه.</p>
          </div>
          <div className="stp-do"><button type="button" className="btn gold" onClick={() => setMode('q')}>{resumed ? `تابع (${answered} من ${qs.length})` : 'ابدأ'}</button></div>
          {onBack && <div className="e-side"><button type="button" className="link" onClick={onBack}>لاحقًا</button></div>}
        </div>
      </>
    );
  }

  if (mode === 'break') {
    const prev = secOf(qs[idx - 1]);
    const line = (post ? POST_BREAK_LINES : BREAK_LINES)[prev] || { title: 'أحسنت', next: '' };
    return (
      <div className="page stp quiz" data-run="break">
        {header}
        <div className="stp-pic"><CalmFacade wide n={DONE} next total={SECTIONS.length} /></div>
        <div className="stp-head">
          <h1 className="stp-title" ref={focusRef} tabIndex={-1}>{line.title}</h1>
          <p>أكملت قسم {secTitle(prev)}. {line.next}</p>
        </div>
        <div className="stp-do"><button type="button" className="btn gold" onClick={() => setMode('q')}>واصل إلى {secTitle(secOf(q))}</button></div>
      </div>
    );
  }

  if (mode === 'review') {
    const missing = qs.filter((x) => !isComplete(x, answers, before));
    // تجاوز حد «لا ينطبق» يُعرض هنا بموضعه، لا رفضًا بعد «أرسل»
    const naOver = naLimit && !missing.length ? behaviorNaExcess(qs, answers) : [];
    const naSecs = [...new Set(naOver.map((id) => secTitle(secOf(qs.find((x) => x.id === id)))))];
    // ما لم يحفظه الخادم يُسمّى هنا ولا يُرسل القياس قبله: كانت المراجعة تقول «أنهيت» ويرد الخادم «بقي سؤال»
    const unsavedNow = !missing.length && unsaved.length > 0;
    return (
      <div className="page stp quiz" data-run="review">
        {header}
        <div className="stp-pic"><CalmFacade wide n={DONE} total={SECTIONS.length} full="أجبت عن الأقسام كلها" /></div>
        <div className="stp-head">
          <h1 className="stp-title" ref={focusRef} tabIndex={-1}>{missing.length ? `بقي ${countAr(missing.length, 'سؤال واحد', 'سؤالان', 'أسئلة', 'سؤالًا')}` : unsavedNow ? `لم تُحفظ ${unsavedAr} بعد` : naOver.length ? 'راجع «لا ينطبق» قبل الإرسال' : 'أنهيت الأسئلة كلها'}</h1>
          <p>{missing.length
            ? 'أجب عنها لتظهر نتيجتك.'
            : unsavedNow ? 'تعذّر حفظها بسبب الاتصال، وتُعاد المحاولة حين يعود. يُفتح الإرسال بعد حفظها.'
            : naOver.length ? `${BEHAVIOR_NA_MESSAGE}، واخترته في أكثر من عبارة في قسم ${naSecs.join(' وقسم ')}. غيّر ما زاد إلى أقرب تكرار لما تفعله.`
            : post ? `أرسل إجاباتك لترى ما تغيّر بين بداية رحلتك ونهايتها${invite ? '، ثم ادعُ مديرك ليقدّر التغير من موقعه' : ''}.`
              : opensProvisional(me) ? 'أرسل إجاباتك لتظهر نتيجتك المبدئية في الأطر الثلاثة فورًا، ويثبت مستواك بعدها من عملك.'
              : 'أرسل إجاباتك لتظهر نتيجتك المبدئية في الأطر الثلاثة فورًا، ثم يراجعها المستشار ويعتمد مسارك.'}</p>
          {elapsed > 0 && <p className="small muted">مضى في هذه الجلسة نحو {countAr(elapsed, 'دقيقة', 'دقيقتين', 'دقائق', 'دقيقة')}.</p>}
        </div>
        {error && <div className="alert err" role="alert">{error}</div>}
        <div className="stp-do">
          {missing.length
            ? <button type="button" className="btn gold" onClick={() => { setIdx(qs.indexOf(missing[0])); setMode('q'); }}>أكمل الناقص</button>
            : unsavedNow ? <button type="button" className="btn gold" disabled={saving > 0} onClick={retryAll}>{saving > 0 ? 'جارٍ الحفظ…' : 'أعد حفظها'}</button>
            : naOver.length ? <button type="button" className="btn gold" onClick={() => { setIdx(qs.findIndex((x) => x.id === naOver[0])); setReturnTo('review'); setMode('q'); }}>اذهب إلى العبارة</button>
            : <button type="button" className="btn gold" disabled={busy || saving > 0} onClick={submit}>{busy ? 'جارٍ الإرسال…' : saving > 0 ? 'جارٍ حفظ آخر إجابة…' : post ? 'أرسل واعرض ما تغيّر' : 'أرسل واعرض نتيجتي'}</button>}
        </div>
        <div className="e-side"><button type="button" className="link" onClick={() => { setIdx(qs.length - 1); setMode('q'); }}>راجع إجاباتي</button></div>
      </div>
    );
  }

  const likert = q.kind === 'likert';
  const retroOpen = q.retro && answers[q.id] != null && !isNa(q, answers[q.id]);
  // تنبيه الحد: اختيار زائد لم يُقبل، أو «لا ينطبق» محفوظ هنا وفي عبارة أخرى من القسم (قبل هذا الإصلاح أو من جلسة أخرى)
  const naNote = naLimit && q.tier === 'behavior' && (naBlock === q.id || (isBehaviorNa(q, answers[q.id]) && behaviorNaCounts(qs, answers)[q.dimension] > MAX_BEHAVIOR_NA));
  const naOther = naNote ? qs.findIndex((x) => x.id !== q.id && x.dimension === q.dimension && isBehaviorNa(x, answers[x.id])) : -1;
  return (
    <div className="page stp quiz" data-run="q">
      {header}
      <div key={q.id}>
        <h1 className="q-text" ref={focusRef} tabIndex={-1}>{q.text}</h1>
        {q.help && <p className="q-help">{q.help}</p>}
        {q.tier === 'behavior' && qs[idx - 1]?.tier !== 'behavior' && <p className="q-help">لا إجابة صحيحة هنا: اختر ما تفعله فعلًا{naLimit ? `، و${BEHAVIOR_NA_RULE}` : ''}.</p>}
        {/* فوق الخيارات لا تحتها (H5): يُرى قبل الإجابة التالية، ويُخفى بعد إجابتين بزمن طبيعي */}
        {paceNote && (
          <div className="alert info pace-note" role="status">
            <b>{PACE_TITLE}.</b> {PACE_TEXT}{' '}
            <button className="link" onClick={() => setPaceNote(false)}>فهمت</button>
          </div>
        )}
        <div ref={pairRef}>
          {retroOpen && !nowOpen ? (
            <>
              <RowLink title={`الآن، في الأشهر الثلاثة الأخيرة: ${labelOf(q, answers[q.id])}`} value="غيّر" onClick={() => { clearTimeout(timer.current); setNowOpen(true); setLand({ at: 'now' }); }} />
              <p className="retro-label" data-pair="before" tabIndex={-1}>قبل بدء البرنامج، كما تراه اليوم</p>
              <Choices className="likert retro" label={`${q.text}: قبل البرنامج`} options={q.options.filter((o) => !o.na)} value={before[q.id] ?? null} onPick={chooseBefore} keys />
            </>
          ) : (
            <div data-pair="now">
              {q.retro && <p className="retro-label">الآن، في الأشهر الثلاثة الأخيرة</p>}
              <Choices className={likert ? 'likert' : ''} label={q.retro ? `${q.text}: الآن` : q.text} options={q.options} value={answers[q.id] ?? null} onPick={choose} keys />
              {retroOpen && before[q.id] != null && <p className="q-help">قبل بدء البرنامج، كما تراه اليوم: {labelOf(q, before[q.id])}</p>}
            </div>
          )}
        </div>
        {naNote && (
          <div className="alert info" role="alert">
            {BEHAVIOR_NA_RULE}، وفي هذا القسم عبارة أخرى اخترته فيها. اختر هنا أقرب تكرار لما تفعله، أو غيّر إجابتك هناك.
            {naOther >= 0 && <> <button className="link" onClick={() => { setReturnTo((r) => (r === 'review' ? r : idx)); setIdx(naOther); }}>اذهب إليها</button></>}
          </div>
        )}
        {error && <div className="alert err" role="alert">{error}</div>}
        {unsaved.length > 0 && (
          <div className="alert err" role="alert">
            لم تُحفظ {unsavedAr} بعد. {unsaved[unsaved.length - 1].message}{' '}
            <button className="link" disabled={saving > 0} onClick={retryAll}>أعد المحاولة</button>
          </div>
        )}
        <div className="quiz-nav">
          <button className="link small" disabled={idx === 0} onClick={() => { clearTimeout(timer.current); setReturnTo((r) => (r === 'review' ? r : null)); setIdx(idx - 1); }}>السابق</button>
          <span className="saving" role="status">{saving > 0 ? 'جارٍ الحفظ…' : answered && !unsaved.length ? 'محفوظ ✓' : ''}</span>
          {isComplete(q, answers, before)
            ? <button className="link small" onClick={() => { clearTimeout(timer.current); setReturnTo((r) => (r === 'review' ? r : null)); goNext(idx); }}>التالي</button>
            : <span />}
        </div>
      </div>
    </div>
  );
}

// "لا ينطبق" في الآن يُغني عن تقدير ما قبل البرنامج
const labelOf = (q, k) => q.options.find((o) => o.k === k)?.label || '';
const isNa = (q, k) => !!q.options.find((o) => o.k === k)?.na;
function isComplete(q, answers, before) {
  if (answers[q.id] == null) return false;
  if (!q.retro || isNa(q, answers[q.id])) return true;
  return before[q.id] != null;
}
