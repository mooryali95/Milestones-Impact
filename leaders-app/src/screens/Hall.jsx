// ════════════════════════════════════════════════════════════════
// القاعة من جوال المشارك: الدخول، فريقي ومهمتي، والجملة، والخيارات الثمانية، ورفع اليد
// ════════════════════════════════════════════════════════════════
// التحديث بسؤال خفيف بفاصل يتبع حال القاعة (hallPoll.js). اختيارات الزملاء لا تظهر قبل الكشف.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import FirstOpen from '../FirstOpen.jsx';
import { call } from '../api.js';
import { ErrorBox } from '../ui.jsx';
import { pollPeriod, POLL_FAIL_LIMIT } from '../hallPoll.js';
import { TEAM_AR, TEAM_COLOR, Q_AR } from '../../../shared/hall/HallView.jsx';
import HallTeams from '../../../shared/hall/HallTeams.jsx';
import KatonAnswer from '../KatonAnswer.jsx';
import { useHallTimer, timerLabel } from '../../../shared/hall/HallTimer.jsx';
import { HALL_ATTEND_SHARE, HALL_TEAM_TASK_AR, HALL_STAGE_AR } from '../../../supabase/functions/leaders-api/hall.js';
import PeerRequests from './PeerRequests.jsx';
import { isFeatureOff } from '../features.js';
import { hallPending } from '../hall-pending.js';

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

  // فشل أول تحميل يُعرض بإعادة محاولة لا دوّارة بلا نهاية
  if (!v) return <div className="page">{err ? <ErrorBox message={err} onRetry={() => { setErr(''); load(true); }} /> : <div className="spinner" aria-label="جارٍ التحميل" />}</div>;
  if (!v.session) {
    return (
      <div className="page stack">
        <h1>القاعة</h1>
        <div className="card"><p className="muted">لا قاعة مفتوحة لدفعتك الآن. حين يفتحها الخبير تجدها هنا.</p></div>
        <section className="card stack hall-preview" data-tour="hall" aria-label="معاينة القاعة">
          <div><p className="eyebrow">معاينة</p><h2 className="as-h3">هكذا تبدو القاعة حين تُفتح</h2>
            <p className="muted small">بعد التدريب يُقسَّم الحضور إلى أربعة فرق: الدعم والقيادة والتوجيه والتقييم، ولكل جولة قائد يتبدّل (التاج)، وشخصية افتراضية كراعي المشروع. ترفع يدك من جوالك، ولا تظهر اختيارات زملائك قبل الكشف.</p></div>
          <HallTeams view={PREVIEW} />
        </section>
        <button className="btn ghost" onClick={onBack}>رحلتي</button>
      </div>
    );
  }
  const me = v.people.find((p) => p.id === v.me);
  const s = v.sentence, st = v.session.stage;
  const live = v.session.mode === 'live';
  const timeUp = live && left === 0;
  const canAnswer = s && !v.revealed && (st === 'round' || !live) && !timeUp;

  return (
    <div className="page wide stack hall-page" data-tour="hall">
      <FirstOpen id="hall" icon="hall" title="القاعة حيّة داخل المنصة" me={{ sessionsAttended: hallAttended(live && me?.present) }} lines={[
        'حين يفتح الخبير جلسة تجد فريقك ودورك والجولة الحالية هنا دون أن تحدّث الصفحة.',
        'إجاباتك في الجولات للتعلم، ولا تدخل تقييمك المستمر ولا الختامي.',
        'سؤال لم تجد إجابته؟ اطرحه على أقرانك من «طلبات التوجيه» ويؤكد الخبير الإجابة.',
      ]} />
      <div className="row between">
        <div><p className="eyebrow">{live ? 'القاعة الحية' : 'المسار الذاتي'} · {v.cohort.name}</p><h1>{v.topic?.title_ar || 'القاعة'}</h1></div>
        <span className="chip gold">{HALL_STAGE_AR[st]}{live && (st === 'round' || st === 'reveal') ? ` · الجولة ${v.session.round}` : ''}</span>
      </div>

      {!v.inside ? (
        <section className="card stack hall-door">
          <p>القاعة مفتوحة. ادخل لتظهر لزملائك وللخبير، وتعرف فريقك ومهمتك.</p>
          <button className="btn" disabled={busy} onClick={() => act('hall.join')}>ادخل القاعة</button>
        </section>
      ) : (
        <>
          <section className="card stack hall-me" style={{ borderInlineStartColor: me?.team ? TEAM_COLOR[me.persona ? 'persona' : me.team] : undefined }}>
            <div className="row between">
              <div>
                <b>{me?.persona ? `تتقمّص: ${v.session.persona_ar || 'الشخصية الافتراضية'}` : me?.team ? TEAM_AR[me.team] : st === 'enter' ? 'أنت في القاعة. تبدأ الجلسة حين يفتحها الخبير' : st === 'train' ? 'التدريب أولًا للجميع' : 'بانتظار التقسيم'}</b>
                {me?.leader && <span className="chip gold"> ♔ قائد الجولة</span>}
                {me?.team && <p className="small muted">{(s?.tasks || {})[me.team] || HALL_TEAM_TASK_AR[me.team]}</p>}
                {me?.table && !me.persona && (
                  <p className="hall-table"><b>طاولة {me.table}</b>
                    <span className="small muted"> · معك: {v.people.filter((p) => p.table === me.table && p.id !== me.id && !p.persona).map((p) => p.name).join('، ') || 'لا أحد بعد'}</span></p>
                )}
              </div>
              <span className="row">
                <button className={`btn sm ${me?.hand ? '' : 'ghost'}`} disabled={busy} onClick={() => act('hall.hand', { raised: !me?.hand })} aria-pressed={!!me?.hand}>✋ {me?.hand ? 'أنزل يدك' : 'ارفع يدك'}</button>
                {me?.hand && !ask && <button className="link small" onClick={() => setAsk({ source: 'free', text: '', label: 'ما رفعت يدك لأجله' })}>اكتبه طلب توجيه</button>}
              </span>
            </div>
            {st === 'split' && v.session.split_method === 'choose' && (
              <div className="hall-pick">{Object.keys(HALL_TEAM_TASK_AR).map((t) => (
                <button key={t} className={`btn sm ${me?.team === t ? '' : 'ghost'}`} disabled={busy} onClick={() => act('hall.pick', { team: t })}>{TEAM_AR[t]}</button>
              ))}<p className="small muted">اختر فريقك. يستطيع الخبير نقلك لاحقًا.</p></div>
            )}
          </section>

          {s && (st === 'round' || st === 'reveal' || !live) && (
            <section className="card stack">
              <div className="row between">
                <span className="chip">{Q_AR[s.question]}</span>
                {left != null && !v.revealed && <b className={`hall-clock${left <= 10 ? ' soon' : ''}${left === 0 ? ' over' : ''}`} role="timer" aria-label={left > 0 ? `بقي ${left} ثانية للإجابة` : 'انتهى وقت الإجابة'}>{timerLabel(left)}</b>}
              </div>
              <p className="kt-text">{s.text_ar}</p>
              {/* حكم بثقة مدرَّجة ووسوم موقف (CBM الثلاثي)؛ me.choice هو الحكم وme.confidence درجته */}
              <KatonAnswer key={`${s.id}:${rejected}`} compact mine={me?.answered ? { verdict: me.choice, confidence: me.confidence, stances: me.stances || [], note: me.note || '' } : null} disabled={!canAnswer || busy}
                onAnswer={(a) => act('katon.answer', { sentence_id: s.id, ...a })} onAsk={(text) => setAsk({ source: 'sentence', ref_id: s.id, text, label: `جملة «${Q_AR[s.question]}»` })} />
              {v.revealed && (
                <div className="banner"><span className="ico">{me?.points > 0 ? '✓' : '•'}</span>
                  <div className="grow">المفتاح: <b>{s.key === 'true' ? 'صحيحة' : s.key === 'false' ? 'خاطئة' : 'رأي'}</b>{me?.points != null ? ` · نقاطك ${me.points > 0 ? '+' : ''}${me.points}` : ''}{s.explain_ar ? `. ${s.explain_ar}` : ''}</div></div>
              )}
              <p className="hall-receipt" role="status" aria-live="polite">
                {!v.revealed && receipt?.sentence_id === s.id && receipt.state === 'pending' ? <span className="warn">لم تصل إجابتك بعد. محفوظة على جهازك ونعيد إرسالها تلقائيًا.</span>
                  : !v.revealed && me?.answered ? <span className="ok">✓ استُلمت إجابتك. {timeUp ? 'انتهى الوقت، بانتظار كشف المفتاح.' : left != null ? 'تستطيع تعديلها حتى ينتهي الوقت.' : 'تستطيع تعديلها حتى يُكشف المفتاح.'}</span>
                    : timeUp && !v.revealed ? <span className="muted">انتهى وقت الإجابة. بانتظار كشف المفتاح.</span> : null}
              </p>
              {!v.revealed && <p className="small muted">أجاب {v.answered} من {v.total}. اختيارات زملائك تظهر بعد الكشف.</p>}
              {/* إغلاق القاعة الحية يكتب الحضور لمن أجاب عن هذه النسبة من الجولات المكشوفة (hall.ts close) */}
              {live && <p className="small muted">يُسجَّل حضورك في اليوم التدريبي حين تجيب عن {Math.round(HALL_ATTEND_SHARE * 100)}% من الجولات على الأقل.</p>}
            </section>
          )}
        </>
      )}
      {(err || pollErr) && <ErrorBox message={err || pollErr} />}
      {/* سجل النشاط: طلبات التوجيه في الدفعة؛ في المسار الذاتي دائمًا، وفي الحية حين يُرفع طلب */}
      {v.inside && (ask || !live) && <PeerRequests preset={ask} onDone={() => setAsk(null)} />}
      <details className="hall-mini" open={!v.inside}>
        <summary>الفرق والحضور</summary>
        <HallTeams view={v} me={v.me} />
      </details>
    </div>
  );
}
