// ════════════════════════════════════════════════════════════════
// القاعة من جوال المشارك: الدخول، فريقي ومهمتي، والجملة، والخيارات الثمانية، ورفع اليد
// ════════════════════════════════════════════════════════════════
// التحديث بسؤال خفيف بفاصل يتبع حال القاعة (hallPoll.js). اختيارات الزملاء لا تظهر قبل الكشف.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import FirstOpen from '../FirstOpen.jsx';
import { call } from '../api.js';
import { ErrorBox } from '../ui.jsx';
import { pollPeriod, POLL_FAIL_LIMIT } from '../hallPoll.js';
import { TEAM_AR, Q_AR } from '../../../shared/hall/HallView.jsx';
import HallTeams from '../../../shared/hall/HallTeams.jsx';
import KatonAnswer, { signed } from '../KatonAnswer.jsx';
import { useHallTimer, timerLabel } from '../../../shared/hall/HallTimer.jsx';
import { HALL_ATTEND_SHARE, HALL_TEAM_TASK_AR, HALL_STAGE_AR } from '../../../supabase/functions/leaders-api/hall.js';
import { KATON_CONFIDENCE, KATON_STANCES, KATON_VERDICT_AR } from '../../../supabase/functions/leaders-api/katon.js';
import PeerRequests from './PeerRequests.jsx';
import { isFeatureOff } from '../features.js';
import { hallPending } from '../hall-pending.js';
import { Choices, QuizHead } from '../Choices.jsx';
import { Row, StepHead } from '../step.jsx';

const HALL_RETRY_MS = 800;

// قاعة نموذجية للمعاينة فقط (لا تتصل بالخادم): جولة بفرقها الأربعة وقائدها وشخصيتها الافتراضية
const PREVIEW_NAMES = ['سارة', 'خالد', 'نورة', 'فهد', 'ريم', 'عبدالله', 'هند', 'ماجد', 'لمى', 'سلطان', 'أمل', 'تركي'];
const PREVIEW_TEAMS = ['lead', 'support', 'support', 'support', 'guide', 'guide', 'guide', 'eval', 'eval', 'eval', 'support', 'guide'];
const PREVIEW = {
  session: { stage: 'round', round: 2 }, revealed: false, answered: 7, total: 12, topic: { title_ar: 'الأثر قبل المخرجات' },
  people: PREVIEW_NAMES.map((name, i) => ({ id: `p${i}`, name, team: i === 11 ? null : PREVIEW_TEAMS[i], persona: i === 11, leader: i === 0,
    joined: true, present: true, hand: i === 4, answered: i % 3 !== 0, choice: null, points: null })),
  teams: { support: { count: 4, present: 4 }, lead: { count: 1, present: 1 }, guide: { count: 3, present: 3 }, eval: { count: 3, present: 3 } },
};

// onHidden: أُخفيت القاعة من الإدارة والشاشة مفتوحة (رد hall_off): يتوقف السؤال الدوري ويعود المشارك إلى رحلته
// حضور جلسة حية في القاعة: يُذكر على الجهاز لتتقاعد بطاقة البداية (راحة عرض لا سجل حضور؛ السجل في الخادم)
const ATTENDED_KEY = 'mi_leaders_hall_attended';
function hallAttended(nowPresent) {
  try { if (nowPresent) localStorage.setItem(ATTENDED_KEY, '1'); return localStorage.getItem(ATTENDED_KEY) ? 1 : 0; } catch { return nowPresent ? 1 : 0; }
}

// userId: صاحب الجلسة، فالإجابة المعلقة على الجهاز تُحفظ وتُقرأ تحت مفتاحه وحده (hall-pending.js)
export default function Hall({ onBack, onHidden, userId = null }) {
  const [v, setV] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [ask, setAsk] = useState(null);   // اليد المرفوعة أو ملاحظة الجملة تصير طلب توجيه (المرحلة 8)
  const ver = useRef(0);
  // الإجابة لا تضيع: ما تعذّر إرساله (شبكة أو خادم مشغول) يُحفظ على الجهاز ويُعاد مع كل تحديث حتى يُستلم
  const [receipt, setReceipt] = useState(null);   // { sentence_id, state: 'sent' | 'pending' }
  // إجابة رفضها الخادم (كُشفت، أو تبدلت الجملة، أو انتهى الوقت) لا تبقى على الشاشة كأنها حُفظت: يُعاد رسم الإجابة من آخر ما استلمه
  const [rejected, setRejected] = useState(0);
  const saved = hallPending(userId);
  const [again, setAgain] = useState(null);       // الجملة التي أكّد إجابته السابقة عنها
  // تُقرأ مرة قبل أول تحميل، فالتحميل الأول يعيد إرسالها
  const pending = useRef(undefined);
  if (pending.current === undefined) pending.current = saved.get();
  const send = useCallback(async (payload) => {
    const r = await call('katon.answer', payload);
    if (r.success) { pending.current = null; saved.clear(); setReceipt({ sentence_id: payload.sentence_id, state: 'sent' }); return r; }
    if (r.code === 'network' || r.code === 'busy') {
      pending.current = payload; saved.set(payload);
      setReceipt({ sentence_id: payload.sentence_id, state: 'pending' });
    } else { pending.current = null; saved.clear(); setReceipt(null); }
    return r;
  }, [userId]);
  const fails = useRef(0);
  const [pollErr, setPollErr] = useState('');
  const gone = useRef(false);
  // تحميل واحد في كل لحظة: السؤال الدوري لا يبدأ وتحميل سابق لم يعد (لا تُرسل الإجابة المعلقة مرتين ولا يرجع رقم النسخة)،
  // والتحميل المفروض (بعد إجراء أو إعادة محاولة) يُعاد مرة بعد انتهاء الجاري فلا يضيع
  const inflight = useRef(false);
  const queued = useRef(false);
  const loadOnce = useCallback(async (force) => {
    const r = await call('hall.state', { since: force ? 0 : ver.current });
    // رفض نهائي لا عارض: لا إعادة محاولة ولا رسالة خطأ
    if (isFeatureOff(r)) { gone.current = true; (onHidden || onBack)?.(); return; }
    // أول تحميل يعرض خطأه فورًا (لا شيء على الشاشة غيره)، والسؤال الدوري لا يعرضه إلا إن توالى
    if (!r.success) { fails.current += 1; if (force || fails.current >= POLL_FAIL_LIMIT) (force ? setErr : setPollErr)(r.message); return; }
    fails.current = 0; setPollErr('');
    if (pending.current) {
      const sent = await send(pending.current);
      if (sent.success) { const again = await call('hall.state', { since: 0 }); if (again.success && !again.unchanged) { ver.current = again.session?.version || 0; setV(again); } return; }
    }
    if (r.unchanged) return;
    ver.current = r.session?.version || 0;
    setV(r);
  }, [send, onHidden, onBack]);
  const load = useCallback(async (force) => {
    if (gone.current) return;
    if (inflight.current) { if (force) queued.current = true; return; }
    inflight.current = true;
    try { await loadOnce(force); } finally { inflight.current = false; }
    if (queued.current && !gone.current) { queued.current = false; await load(true); }
  }, [loadOnce]);
  const period = pollPeriod(v);
  const left = useHallTimer(v);
  useEffect(() => { load(true); }, [load]);
  useEffect(() => { const t = setInterval(() => { if (!document.hidden) load(); }, period); return () => clearInterval(t); }, [load, period]);

  const act = async (action, body) => {
    setBusy(true); setErr('');
    let r = action === 'katon.answer' ? await send(body) : await call(action, body);
    // الدخول ورفع اليد واختيار الفريق كتابات لا يضر تكرارها: إخفاق عابر من الشبكة أو البوابة يُعاد مرة قبل أن يراه المشارك
    if (!r.success && action !== 'katon.answer' && (r.code === 'network' || r.code === 'busy')) { await new Promise((ok) => setTimeout(ok, HALL_RETRY_MS)); r = await call(action, body); }
    setBusy(false);
    if (!r.success) {
      if (!(action === 'katon.answer' && pending.current)) setErr(r.message);
      if (action === 'katon.answer' && !pending.current) { setRejected((n) => n + 1); load(true); }
      return;
    }
    if (action === 'katon.answer') { load(true); return; }
    ver.current = r.session?.version || 0; setV(r);
  };

  // تبدلت المرحلة أو الجملة من عند الخبير: من ضاع تركيزه مع ما زال يصل إلى العنوان الجديد، ومن يكتب لا يُنتزع من حقله
  const title = useRef(null);
  const scene = !v?.session ? null : [v.inside, v.session.stage, v.session.round, v.sentence?.id, v.revealed].join('|');
  const seen = useRef(null);
  useEffect(() => {
    const lost = !document.activeElement || document.activeElement === document.body;
    if (seen.current && scene && seen.current !== scene && lost) { window.scrollTo({ top: 0 }); title.current?.focus({ preventScroll: true }); }
    seen.current = scene;
  }, [scene]);

  // فشل أول تحميل يُعرض بإعادة محاولة لا دوّارة بلا نهاية
  if (!v) return <div className="page stp quiz">{err ? <ErrorBox message={err} onRetry={() => { setErr(''); load(true); }} /> : <div className="spinner" aria-label="جارٍ التحميل" />}</div>;
  if (!v.session) {
    return (
      <div className="page stp quiz">
        <StepHead main title="القاعة" />
        <div className="stp-now"><p>لا قاعة مفتوحة لدفعتك الآن. حين يفتحها الخبير تجدها هنا.</p></div>
        <section className="stp-rows hall-preview" data-tour="hall" aria-label="معاينة القاعة">
          <Row id="preview" title="هكذا تبدو القاعة حين تُفتح" value="معاينة">
            <p className="muted">بعد التدريب يُقسَّم الحضور إلى أربعة فرق: الدعم والقيادة والتوجيه والتقييم، ولكل جولة قائد يتبدّل (التاج)، وشخصية افتراضية كراعي المشروع. ترفع يدك من جوالك، ولا تظهر اختيارات زملائك قبل الكشف.</p>
            <HallTeams view={PREVIEW} />
          </Row>
        </section>
        <div className="e-side"><button type="button" className="link" onClick={onBack}>رحلتي</button></div>
      </div>
    );
  }
  const me = v.people.find((p) => p.id === v.me);
  const s = v.sentence, st = v.session.stage;
  const live = v.session.mode === 'live';
  // أجاب عن الجملة قبل فتح القاعة: لا تُحسب في الجولة حتى يؤكدها أو يعدّلها
  const before = !me?.answered && (me?.before?.verdict || me?.before?.stances?.length) ? me.before : null;
  const timeUp = live && left === 0;
  const canAnswer = s && !v.revealed && (st === 'round' || !live) && !timeUp;

  // الجملة حاضرة: سؤال واحد، والخروج في رأسه، وما سواه أسطر تحته كي لا تدفع الجملة أسفل الشاشة والوقت يجري
  const asking = v.inside && s && (st === 'round' || st === 'reveal' || !live);
  const place = `${live ? 'القاعة الحية' : 'المسار الذاتي'} · ${v.cohort.name}`;
  const topic = v.topic?.title_ar || 'القاعة';
  const team = me?.persona ? `تتقمّص: ${v.session.persona_ar || 'الشخصية الافتراضية'}` : me?.team ? TEAM_AR[me.team] : null;
  const table = me?.table && !me.persona ? `طاولة ${me.table}` : null;
  const mates = table && <p className="hall-table">معك: {v.people.filter((p) => p.table === me.table && p.id !== me.id && !p.persona).map((p) => p.name).join('، ') || 'لا أحد بعد'}</p>;
  const task = me?.team && <p>{(s?.tasks || {})[me.team] || HALL_TEAM_TASK_AR[me.team]}</p>;
  const lead = me?.leader ? '♔ قائد الجولة' : null;
  const state = st === 'enter' ? 'أنت في القاعة. تبدأ الجلسة حين يفتحها الخبير' : st === 'train' ? 'التدريب أولًا للجميع' : 'بانتظار التقسيم';
  const picking = v.inside && !asking && st === 'split' && v.session.split_method === 'choose';
  const problem = (err || pollErr) && <ErrorBox message={err || pollErr} />;
  // طلبات التوجيه في الدفعة؛ في المسار الذاتي دائمًا، وفي الحية حين يُرفع طلب
  const requests = v.inside && (ask || !live) && <PeerRequests preset={ask} onDone={() => setAsk(null)} />;
  const hand = v.inside && (
    <div className="hall-hand">
      <button type="button" className="link" aria-disabled={busy || undefined} onClick={() => { if (!busy) act('hall.hand', { raised: !me?.hand }); }} aria-pressed={!!me?.hand}>✋ {me?.hand ? 'أنزل يدك' : 'ارفع يدك'}</button>
      {me?.hand && !ask && <button type="button" className="link" onClick={() => setAsk({ source: 'free', text: '', label: 'ما رفعت يدك لأجله' })}>اكتبه طلب توجيه</button>}
    </div>
  );
  const rows = (
    <div className="stp-rows">
      {asking && <Row className="stp-row hall-me" id="team" title={[team || state, table].filter(Boolean).join(' · ')} value={lead}>{task}{mates}</Row>}
      <Row className="stp-row hall-mini" id="people" title="الفرق والحضور" value={v.revealed ? 'اختيارات زملائك' : `${v.people.filter((p) => p.present).length} حاضرون`} open={!v.inside}>
        <HallTeams view={v} me={v.me} />
      </Row>
      <FirstOpen id="hall" icon="hall" title="القاعة حيّة داخل المنصة" me={{ sessionsAttended: hallAttended(live && me?.present) }} lines={[
        'حين يفتح الخبير جلسة تجد فريقك ودورك والجولة الحالية هنا دون أن تحدّث الصفحة.',
        'إجاباتك في الجولات للتعلم، ولا تدخل تقييمك المستمر ولا الختامي.',
        'سؤال لم تجد إجابته؟ اطرحه على أقرانك من «طلبات التوجيه» ويؤكد الخبير الإجابة.',
      ]} />
    </div>
  );

  const keyAr = s && (s.key === 'true' ? 'صحيحة' : s.key === 'false' ? 'خاطئة' : 'رأي');
  const round = live ? `الجولة ${v.session.round}` : topic;
  // يُسمع ولا يُرى: التبدل يأتي من الخبير لا من نقرة المشارك
  const news = !v.inside ? '' : asking ? (v.revealed ? `كُشف المفتاح: ${keyAr}.${me?.points != null ? ` نقاطك ${signed(me.points)}` : ''}` : live ? `بدأت ${round}` : '') : picking && team ? `أنت في ${team}` : HALL_STAGE_AR[st];
  const choose = picking && !me?.team;

  let body, tail;
  if (asking) {
    body = (
      <React.Fragment key="round">
        <QuizHead pos={round} note={v.revealed ? 'الكشف' : Q_AR[s.question]} end={<button type="button" className="link" onClick={onBack}>رحلتي</button>}>
          {left != null && !v.revealed && <b className={`hall-clock${left <= 10 ? ' soon' : ''}${left === 0 ? ' over' : ''}`} role="timer" aria-label={left > 0 ? `بقي ${left} ثانية للإجابة` : 'انتهى وقت الإجابة'}>{timerLabel(left)}</b>}
        </QuizHead>
        {live && <p className="q-help">{topic}</p>}
        <h1 className="q-text" ref={title} tabIndex={-1}>{s.text_ar}</h1>
        {v.revealed ? (
          <div className="stp-now">
            <p className="stp-line">المفتاح: <b>{keyAr}</b>{me?.points != null ? <> · نقاطك <b>{signed(me.points)}</b></> : ''}</p>
            {s.explain_ar && <p>{s.explain_ar}</p>}
            <p className="muted">{before ? 'أجبت عن هذه الجملة قبل الجلسة ولم تؤكّد إجابتك، فلم تُحسب في هذه الجولة.' : mineAr(me)}</p>
          </div>
        ) : (
          <>
          {before && canAnswer && receipt?.state !== 'pending' && (
            <div className="hall-again">
              <p>أجبت عن هذه الجملة قبل الجلسة. أكّد إجابتك لتُحسب في هذه الجولة، أو عدّلها.</p>
              <button type="button" className="btn gold" aria-disabled={busy || undefined} onClick={() => { if (busy) return; setAgain(s.id); act('katon.answer', { sentence_id: s.id, verdict: before.verdict, confidence: before.confidence, stances: before.stances || [], note: before.note || null }); }}>أكّد إجابتي</button>
            </div>
          )}
          {me?.answered && again === s.id && <p className="hall-again ok">✓ حُسبت إجابتك في هذه الجولة.</p>}
          {/* حكم بثقة مدرَّجة ووسوم موقف (CBM الثلاثي)؛ me.choice هو الحكم وme.confidence درجته */}
          <KatonAnswer key={`${s.id}:${rejected}`} mine={me?.answered ? { verdict: me.choice, confidence: me.confidence, stances: me.stances || [], note: me.note || '' } : before} stale={!!before} points={v.points} disabled={!canAnswer} busy={busy}
            onAnswer={(a) => act('katon.answer', { sentence_id: s.id, ...a })} onAsk={(text) => setAsk({ source: 'sentence', ref_id: s.id, text, label: `جملة «${Q_AR[s.question]}»` })} />
          </>
        )}
        <p className="hall-receipt" role="status" aria-live="polite">
          {!v.revealed && receipt?.sentence_id === s.id && receipt.state === 'pending' ? <span className="warn">لم تصل إجابتك بعد. محفوظة على جهازك ونعيد إرسالها تلقائيًا.</span>
            : !v.revealed && me?.answered ? <span className="ok">✓ استُلمت إجابتك. {timeUp ? 'انتهى الوقت، بانتظار كشف المفتاح.' : left != null ? 'تستطيع تعديلها حتى ينتهي الوقت.' : 'تستطيع تعديلها حتى يُكشف المفتاح.'}</span>
              : timeUp && !v.revealed ? <span className="muted">{before ? 'انتهى وقت الإجابة ولم تؤكّد إجابتك السابقة، فلم تُحسب في هذه الجولة.' : 'انتهى وقت الإجابة. بانتظار كشف المفتاح.'}</span> : null}
        </p>
      </React.Fragment>
    );
    tail = (
      <React.Fragment key="round">
        {!v.revealed && <p className="q-help">أجاب {v.answered} من {v.total}. اختيارات زملائك تظهر بعد الكشف.</p>}
        {/* إغلاق القاعة الحية يكتب الحضور لمن أجاب عن هذه النسبة من الجولات المكشوفة (hall.ts close) */}
        {live && <p className="q-help">يُسجَّل حضورك في اليوم التدريبي حين تجيب عن {Math.round(HALL_ATTEND_SHARE * 100)}% من الجولات على الأقل.</p>}
        {hand}
      </React.Fragment>
    );
  } else if (!v.inside) {
    body = (
      <React.Fragment key="door">
        <StepHead main titleRef={title} name={place} title={topic} />
        <div className="stp-now"><p>القاعة مفتوحة. ادخل لتظهر لزملائك وللخبير، وتعرف فريقك ومهمتك.</p></div>
      </React.Fragment>
    );
    tail = <div className="stp-do" key="door"><button type="button" className="btn gold" aria-disabled={busy || undefined} onClick={() => { if (!busy) act('hall.join'); }}>ادخل القاعة</button></div>;
  } else {
    body = (
      <React.Fragment key="wait">
        <div className="hall-me">
          <StepHead main titleRef={title} name={[topic, HALL_STAGE_AR[st]].join(' · ')} title={choose ? 'اختر فريقك' : team || state} />
          {/* الخيارات في مكانها بعد الاختيار: مهمة الفريق تحتها فلا تنزلق من تحت الإصبع */}
          {picking && (
            <>
              <p className="q-help">يستطيع الخبير نقلك لاحقًا.</p>
              <Choices label="اختر فريقك" options={Object.keys(HALL_TEAM_TASK_AR).map((t) => ({ k: t, label: TEAM_AR[t], sub: HALL_TEAM_TASK_AR[t] }))} value={me?.team || null} onPick={(t) => act('hall.pick', { team: t })} busy={busy} />
            </>
          )}
          {(task || mates || lead) && <div className="stp-now">{lead && <p>{lead}</p>}{!picking && task}{table && <p className="hall-table"><b>{table}</b></p>}{mates}</div>}
        </div>
      </React.Fragment>
    );
    tail = hand;
  }
  // ترتيب ثابت في كل مرحلة: طلب التوجيه الذي يكتبه يبقى في مكانه حين يبدّل الخبير المرحلة
  return (
    <div className="page stp quiz hall-page" data-tour="hall" data-run={asking ? 'q' : undefined}>
      <p className="sr-only" role="status" data-testid="hall-news">{news}</p>
      {body}
      {problem}
      {requests}
      {tail}
      {rows}
    </div>
  );
}

const mineAr = (me) => [
  me?.choice && me.choice !== 'none' && KATON_VERDICT_AR[me.choice] ? `حكمك: ${KATON_VERDICT_AR[me.choice]}${KATON_CONFIDENCE[me.confidence] ? ` (${KATON_CONFIDENCE[me.confidence].ar})` : ''}` : 'لم تحكم على الجملة',
  me?.stances?.length && `موقفك: ${me.stances.map((k) => KATON_STANCES.find((x) => x.key === k)?.ar).filter(Boolean).join('، ')}`,
].filter(Boolean).join(' · ');
