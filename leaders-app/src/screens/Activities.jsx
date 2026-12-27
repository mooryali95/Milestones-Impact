// ════════════════════════════════════════════════════════════════
// الأنشطة الموثقة في بطاقة المتطلب: قراءة، فيديو، جلسات جماعية، جلسات فردية
// ════════════════════════════════════════════════════════════════
// لا زر «أنجزته» هنا: كل نشاط يكتمل بدليله. القراءة بوقتها الفعلي،
// والفيديو بما شوهد منه، والجلسة الجماعية بالتوثيق الذي اختاره المشرف، والفردية بتأكيد الموجّه.
import React, { useEffect, useRef, useState } from 'react';
import { PHONE_UI } from '../labels.js';
import Ico from '../Ico.jsx';
import { call } from '../api.js';
import { StepHead } from '../step.jsx';
import { ADD_TO_CALENDAR_AR, downloadIcs, ICS_ROUTE, icsFileName } from '../ics.js';
import { icsDescriptionAr } from '../../../supabase/functions/leaders-api/labels.js';

// صيغة الموعد من مصدرها الواحد، فلا تختلف القائمة هنا عن بطاقة «جلستك» في أعلى الرحلة
import { fmtDay, fmtTime } from '../journey-copy.js';
// مهلة تقويم الحجز المضمَّن قبل عرض رابط صفحة الحجز
export const BOOK_TIMEOUT_MS = 8000;
const mins = (s) => Math.max(1, Math.round((s || 0) / 60));

function Bar({ value, label }) {
  return (
    <div className="act-bar" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <i style={{ width: `${Math.min(100, value)}%` }} />
    </div>
  );
}

const READ_TONE = { read: 'ok', skimmed: 'warn' };
const READ_CHIP = Object.fromEntries(Object.entries(READ_STATUS).map(([k, t]) => [k, [READ_TONE[k] || '', t]]));

// الإطار يُذكر حين تتكرر عناوين الأبواب (القسم التمهيدي لكل إطار)، والتقدم الجزئي يظهر قبل اكتمال الباب
const DIM_TITLE = Object.fromEntries(DIMENSIONS.map((d) => [d.key, d.title]));
// قائمة الأبواب الطويلة تُطوى تحت عنوانها: العدد والشريط يكفيان للمتابعة، والتفصيل لمن يطلبه
const READ_FOLD = 8;
function ReadFold({ on, label, children }) {
  if (!on) return children;
  return <details className="pr-more"><summary>{label}</summary>{children}</details>;
}
function Reading({ a, onHandbook }) {
  const skimmed = a.chapters.some((c) => c.state === 'skimmed');
  // صيغة واحدة لكل الأبواب (التدقيق 2026-11-10، البند 7.13): بعض العناوين المخزنة تحمل اسم الإطار وبعضها لا، فيلتبس
  // «الباب الثاني» لأي إطار. حين تجمع القائمة أكثر من إطار يسبق كلَّ باب إطارُه، ويُحذف اسم الإطار إن كان في العنوان نفسه
  const mixed = new Set(a.chapters.map((c) => c.dimension)).size > 1;
  const label = (c) => {
    const dim = DIM_TITLE[c.dimension];
    const t = dim ? String(c.title).replace(new RegExp(`^\\s*${dim.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*[·:،-]\\s*`), '') : c.title;
    return { dim: mixed && dim ? dim : null, t };
  };
  return (
    <div className="act">
      <div className="row between"><b className="small">قرأت {a.count} من {countAr(a.total, 'باب واحد', 'بابين', 'أبواب', 'بابًا')}</b>
        {onHandbook && !a.done && <button className="btn sm gold" onClick={onHandbook}>افتح الكتاب</button>}</div>
      <Bar value={a.total ? (a.count / a.total) * 100 : 0} label="تقدم القراءة" />
      {a.optional > 0 && <p className="small muted">والمطلوب أبواب مسارك ومحوره. {countAr(a.optional, 'باب آخر متاح', 'بابان آخران متاحان', 'أبواب أخرى متاحة', 'بابًا آخر متاحًا')} لك اختياريًا في الكتاب.</p>}
      <ReadFold on={a.chapters.length > READ_FOLD} label={`أبواب القراءة: ${countAr(a.total, 'باب واحد', 'بابان', 'أبواب', 'بابًا')}`}>
      <ul className="act-list">
        {a.chapters.map((c) => {
          const [cls, t] = READ_CHIP[c.state];
          return (
            <li key={c.id} className="act-read">
              <span className="grow">{label(c).dim && <small className="muted">{label(c).dim} · </small>}{label(c).t}
                {c.state !== 'read' && c.pct > 0 && <span className="read-pct" style={{ '--p': `${Math.min(100, c.pct)}%` }} title={`قرأت ${Math.round(c.pct)}%`}><i /></span>}</span>
              {c.state !== 'read' && c.pct > 0 && <span className="chip">{Math.round(c.pct)}%</span>}
              {c.state === 'read' && a.quiz && !c.quiz && <span className="chip warn">بقي الاختبار</span>}
              <span className={`chip ${cls}`}>{t}</span>
            </li>
          );
        })}
      </ul>
      </ReadFold>
      {skimmed && <p className="h">الباب الذي تصفحته سريعًا لا يُحتسب. عد إليه واقرأه بتمعن.</p>}
    </div>
  );
}

// ── الفيديو: يُحتسب ما شوهد فعلًا ──
let ytReady = null;
function loadYouTube() {
  if (ytReady) return ytReady;
  ytReady = new Promise((res) => {
    if (window.YT?.Player) return res(window.YT);
    window.onYouTubeIframeAPIReady = () => res(window.YT);
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    document.head.appendChild(s);
  });
  return ytReady;
}

// ping: من يستقبل المقاطع المشاهدة؛ الافتراضي فيديو المتطلب
function Player({ item, onProgress, ping }) {
  const a = item.activity;
  const host = useRef(null);
  const video = useRef(null);
  useEffect(() => {
    let player = null, last = null, pending = [], timer = 0, pinger = 0, alive = true;
    const now = () => (player ? player.getCurrentTime() : video.current?.currentTime) || 0;
    const playing = () => (player ? player.getPlayerState?.() === 1 : video.current && !video.current.paused && !video.current.ended);
    const duration = () => (player ? player.getDuration?.() : video.current?.duration) || 0;
    // كل ثانية: إن كان التشغيل مستمرًا والصفحة ظاهرة يُضاف المقطع منذ القراءة السابقة.
    // القفز إلى الأمام لا يضيف شيئًا، فالمقطع يبدأ من موضع القفز.
    timer = setInterval(() => {
      if (!playing() || document.hidden) { last = null; return; }
      const t = now();
      if (last != null && t > last && t - last <= 2.5) pending.push([last, t]);
      last = t;
    }, 1000);
    const flush = async () => {
      if (!pending.length) return;
      const ranges = pending; pending = [];
      const r = ping ? await ping(ranges, duration()) : await call('video.ping', { requirement_id: item.id, duration: duration(), ranges });
      if (alive && r.success) onProgress(ping ? r.item : r.video);
    };
    pinger = setInterval(flush, 10000);
    if (a.source?.type === 'youtube') {
      loadYouTube().then((YT) => {
        if (!alive || !host.current) return;
        player = new YT.Player(host.current, { videoId: a.source.id, playerVars: { rel: 0, modestbranding: 1, playsinline: 1 } });
      });
    }
    return () => { alive = false; clearInterval(timer); clearInterval(pinger); flush(); player?.destroy?.(); };
  }, [item.id, a.source?.type, a.source?.id]);
  if (!a.source) return <p className="h">لم يُضبط رابط الفيديو بعد.</p>;
  return (
    <div className="act-video">
      {a.source.type === 'youtube'
        ? <div ref={host} />
        : <video ref={video} src={a.source.url} controls controlsList="nodownload" playsInline disablePictureInPicture />}
    </div>
  );
}

function Video({ item, open, onRefresh }) {
  const [a, setA] = useState(item.activity);
  const [show, setShow] = useState(false);
  useEffect(() => setA(item.activity), [item.activity]);
  const onProgress = (v) => {
    setA((x) => ({ ...x, ...v }));
    if (v.done && !a.done) onRefresh();
  };
  return (
    <div className="act">
      <div className="row between">
        <b className="small">{a.title || 'الفيديو'} · شاهدت {a.pct}%{a.duration ? ` من ${mins(a.duration)} دقيقة` : ''}</b>
        {open && <button className="btn sm" onClick={() => { if (show) onRefresh(); setShow(!show); }}>{show ? 'أغلق' : a.pct ? 'تابع المشاهدة' : 'شاهد'}</button>}
      </div>
      <Bar value={a.pct} label="نسبة المشاهدة" />
      {!a.done && <p className="h">يكتمل حين تشاهد {a.min_pct}% منه. التقديم السريع لا يُحتسب.</p>}
      {show && <Player item={{ ...item, activity: a }} onProgress={onProgress} />}
    </div>
  );
}

import { DAY_STATE_AR } from '../../../supabase/functions/leaders-api/nadwa-days.js';
import { COACH_STATUS, countAr, DIMENSIONS, fmtPct, PROGRESS_TERMS_AR, READ_STATUS, SESSION_MODE_AR, sessionsBookedAr, SUBMISSION_STATUS } from '../../../supabase/functions/leaders-api/labels.js';
import { readinessShown } from '../../../supabase/functions/leaders-api/doc-summary.js';
import { capstoneStage } from '../../../supabase/functions/leaders-api/capstone-stage.js';
import { linkPending, SESSION_LINK_LATER_AR, SESSION_TBD_AR } from '../../../supabase/functions/leaders-api/logic.js';
import { RETRYABLE, sentence } from '../checkin.js';
import CheckinSheet from './CheckinSheet.jsx';
import { CommitmentAsk } from './Commitments.jsx';
import { OPTIONAL_PARTICIPANT_AR } from '../../../supabase/functions/leaders-api/optional.js';
const MODE_CHIP = SESSION_MODE_AR;
const VERIFY_HINT = {
  qr: 'امسح رمز الحضور الذي يعرضه المدرب في الجلسة بكاميرا جوالك.',
  join: 'انضم إلى الجلسة من هنا، ويُسجل حضورك عند الانضمام.',
  manual: 'يسجل المدرب حضورك في الجلسة.',
  auto: 'يُحتسب حضورك تلقائيًا بانتهاء الجلسة.',
};
const JOIN_LATER_HINT = 'يظهر زر الانضمام هنا حين يُضاف رابط الجلسة، ويُسجل حضورك عند الانضمام.';
// رقاقة الجلسة: حضرت، أو انتهت بلا حضور، أو جارية الآن، أو قادمة (كانت الجارية تُوسم «قادمة»)
// والجلسة غير المؤرخة (J1): «يُحدد لاحقًا»، لا «قادمة» ولا تاريخ 1970
function SessionChip({ s }) {
  const now = Date.now();
  if (s.attended) return <span className="chip ok">حضرت ✓</span>;
  if (s.undated || !s.starts_at) return <span className="chip">{SESSION_TBD_AR}</span>;
  if (Date.parse(s.ends_at) < now) return <span className="chip bad">لم يُسجل حضور</span>;
  if (Date.parse(s.starts_at) <= now) return <span className="chip gold">جارية الآن</span>;
  return <span className="chip">قادمة</span>;
}

// «سجّل حضوري»: جلسة حضورية جارية تُوثَّق بالرمز ولم يُسجَّل حضورها. الزر يفتح الماسح داخل التطبيق ومعه الأرقام الستة
// والبديل اليدوي (CheckinSheet، W2). وبعد التسجيل تُحدَّث الرحلة (onDone) فيختفي الزر ويظهر «حضرت»
export function CheckinHelp({ session, onDone }) {
  const [shown, setShown] = useState(false);
  if (!session?.open || session.attended || session.mode === 'online' || session.verify !== 'qr') return null;
  return (
    <div className="checkin-help">
      <button type="button" className="btn sm" aria-haspopup="dialog" onClick={() => setShown(true)}>سجّل حضوري</button>
      {shown && <CheckinSheet session={session} onClose={(done) => { setShown(false); if (done) onDone?.(); }} />}
    </div>
  );
}

function Workshop({ item, open, setToast, onRefresh }) {
  const a = item.activity;
  const [busy, setBusy] = useState('');
  // القادمة: لم تنتهِ بعد، أو لم يُحدد موعدها
  const upcoming = a.sessions.filter((s) => !s.attended && (!s.ends_at || new Date(s.ends_at) > new Date()));
  // رمز QR يشرحه نص البند نفسه غالبًا (help_ar فوق النشاط)، فلا يُكرر تحته؛ وهو للجلسة الحضورية وحدها
  const qrAsIs = a.verify === 'qr' && (item.help_ar || !upcoming.some((s) => s.mode === 'in_person'));
  // الانضمام ولا رابط بعد لأي جلسة قادمة: لا «انضم من هنا» بلا زر، بل متى يظهر الزر
  const joinLater = a.verify === 'join' && upcoming.length > 0 && upcoming.every((s) => s.link_later);
  const hint = qrAsIs ? null : joinLater ? JOIN_LATER_HINT : VERIFY_HINT[a.verify];
  const join = async (s) => {
    const win = window.open('', '_blank');   // متزامنة مع النقرة حتى لا يحجبها المتصفح
    setBusy(s.id);
    const r = await call('workshop.join', { session_id: s.id });
    setBusy('');
    if (!r.success) { win?.close(); return setToast(r.message); }
    if (win) win.location.href = r.join_url; else location.href = r.join_url;
    if (r.recorded) setToast('سُجل حضورك');
  };
  return (
    <div className="act">
      {/* نشاط ورشه اختيارية كلها (a.total صفر) أو نشاط اختياري في البرنامج: لا عدّاد ولا شريط، بل ما يعنيه للمشارك */}
      <div className="row between"><b className="small">{!a.sessions.length ? 'لم تُجدول بعد' : a.total ? `حضرت ${a.count} من ${a.total}` : 'ورش اختيارية: احضر ما يفيدك منها'}</b></div>
      {a.sessions.length > 0 && a.total > 0 && <Bar value={(a.count / a.total) * 100} label="الحضور" />}
      {a.by_day && a.days?.length > 0 ? <TrainingDays days={a.days} sessions={a.sessions} open={open} busy={busy} join={join} verify={a.verify} onRefresh={onRefresh} />
      : a.sessions.length > 0 ? (
        <ul className="act-list">
          {a.sessions.map((s) => (
            <li key={s.id} className="act-session">
              <span className="grow"><b>{s.title}</b><span className="small muted">{s.starts_at ? ` · ${fmtDay(s.starts_at)}، ${fmtTime(s.starts_at)}` : ''}{s.location ? ` · ${s.location}` : ''}{s.trainer ? ` · مع ${s.trainer}` : ''}{linkPending(s) ? ` · ${SESSION_LINK_LATER_AR}` : ''}</span></span>
              <span className="chip">{MODE_CHIP[s.mode]}</span>
              {(s.optional || item.required === false) && <span className="chip opt" data-testid="session-optional">{OPTIONAL_PARTICIPANT_AR}</span>}
              {!s.attended && <AddToCalendar id={s.id} title={s.title} start={s.starts_at} end={s.ends_at} location={s.location} />}
              {open && s.can_join && !s.attended && <button className="btn sm" disabled={busy === s.id} onClick={() => join(s)}>انضم الآن</button>}
              <SessionChip s={s} />
              {open && <CheckinHelp session={{ ...s, verify: a.verify }} onDone={onRefresh} />}
            </li>
          ))}
        </ul>
      ) : <p className="h">ستظهر هنا مواعيد الجلسات وطريقتها حين تُجدول.</p>}
      {upcoming.length > 0 && hint && <p className="h">{hint}</p>}
    </div>
  );
}

// «تدريبك» (باني الرحلة v4، المرحلة 1): أيام مجموعة المشارك وحدها، لكل يوم حالة واحدة وهدفه، والإجراء لليوم المفتوح أو القادم
function TrainingDays({ days, sessions, open, busy, join, verify, onRefresh }) {
  const byId = new Map(sessions.map((s) => [s.id, s]));
  return (
    <ol className="act-list training-days" data-testid="training-days" aria-label="تدريبك">
      {days.map((d) => {
        const s = byId.get(d.id);
        return (
          <li key={d.id} className={`act-session day-${d.state}`} data-testid="training-day">
            <span className="grow">
              <b>{d.key}</b><span className="small muted">{d.starts_at ? ` · ${fmtDay(d.starts_at)}، ${fmtTime(d.starts_at)}` : ''}{s?.location ? ` · ${s.location}` : ''}{s?.trainer ? ` · مع ${s.trainer}` : ''}</span>
              {d.goal && <span className="small day-goal" style={{ display: 'block' }}>هدف اليوم: {d.goal}</span>}
            </span>
            <span className={`chip day-state ${d.state}`} data-testid="day-state">{d.moved && d.starts_at ? `نُقل إلى ${fmtDay(d.starts_at)}، ${fmtTime(d.starts_at)}` : DAY_STATE_AR[d.state]}</span>
            {s && d.state === 'upcoming' && <AddToCalendar id={s.id} title={s.title} start={s.starts_at} end={s.ends_at} location={s.location} sequence={d.moved ? Math.floor(Date.now() / 1000) : undefined} />}
            {d.state === 'cancelled' && d.starts_at && Date.parse(d.starts_at) > Date.now() && <RemoveFromCalendar id={d.id} title={d.title} start={d.starts_at} end={d.ends_at} />}
            {s && open && d.state === 'open' && s.can_join && <button className="btn sm" disabled={busy === s.id} onClick={() => join(s)}>انضم الآن</button>}
            {s && open && d.state === 'open' && <CheckinHelp session={{ ...s, verify }} onDone={onRefresh} />}
          </li>
        );
      })}
    </ol>
  );
}

// زر «أضف إلى تقويمي» لجلسة لم تبدأ بعد
function AddToCalendar({ id, title, start, end, location, url, sequence }) {
  if (!start || new Date(start) < new Date()) return null;
  const ev = { uid: id, title, start, end, location, url: url || ICS_ROUTE, sequence, description: icsDescriptionAr(ICS_ROUTE) };
  return <button type="button" className="link small" aria-label={PHONE_UI.addToCal(title)} onClick={() => downloadIcs(ev, icsFileName(title, start))}>{ADD_TO_CALENDAR_AR}</button>;
}

// يوم أُلغي بعد أن أضافه المشارك إلى تقويمه: ملف إلغاء بالمعرّف نفسه يزيله منه
function RemoveFromCalendar({ id, title, start, end }) {
  return <button type="button" className="link small" onClick={() => downloadIcs({ uid: id, title, start, end, cancelled: true }, 'milestone-impact-cancel.ics')}>احذفه من تقويمي</button>;
}

const COACH_TONE = { attended: 'ok', no_show: 'bad' };

function Coaching({ item, open, onRefresh, setToast }) {
  const a = item.activity;
  const [book, setBook] = useState(false);
  const [framed, setFramed] = useState(false);
  // تقويم الحجز المضمَّن لا يُترك على «جارٍ التحميل» بلا نهاية: بعد 8 ثوانٍ رابط صفحة الحجز نفسها (تدقيق الهاتف 2026-12-18)
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!book || framed) { setSlow(false); return undefined; }
    const t = setTimeout(() => setSlow(true), BOOK_TIMEOUT_MS);
    return () => clearTimeout(t);
  }, [book, framed]);
  const [busy, setBusy] = useState(false);
  const instant = async () => {
    const win = window.open('', '_blank');   // متزامنة مع النقرة حتى لا يحجبها المتصفح
    setBusy(true);
    const r = await call('coaching.instant', { requirement_id: item.id });
    setBusy(false);
    if (!r.success) { win?.close(); return setToast(r.message); }
    if (win) win.location.href = r.join_url; else location.href = r.join_url;
    onRefresh();
  };
  const closeBooking = () => {
    setBook(false);
    // تأكيد الحجز يصل من منصة المواعيد خلال ثوانٍ
    onRefresh();
    setTimeout(onRefresh, 6000);
  };
  const soon = (s) => s.join_url && s.status !== 'attended' && s.starts_at
    && Date.now() > new Date(s.starts_at).getTime() - 15 * 6e4 && Date.now() < new Date(s.ends_at).getTime();
  // شارة الطريقة أعلى النشاط: طريقة النشاط نفسه (ما يحجزه المشارك)، ما دامت تصدق على كل جلساته. الجلسة الجماعية لها
  // طريقتها (حضورية في نشاط عن بعد مثلًا): تحملها شارتها في صفها، وإن خالفت طريقة النشاط فلا شارة عامة تقول غيرها
  const actMode = SESSION_MODE_AR[a.mode] ? a.mode : 'online';
  const modeOf = (s) => (s.group && SESSION_MODE_AR[s.mode] ? s.mode : actMode);
  const modes = new Set([...(a.can_book || !a.sessions.length ? [actMode] : []), ...a.sessions.map(modeOf)]);
  return (
    <div className="act">
      <div className="row between"><b className="small">حضرت {a.count} من {a.total} {a.total === 1 ? 'جلسة' : 'جلسات'}</b>
        {modes.size === 1 && <span className="chip" data-testid="coaching-mode">{SESSION_MODE_AR[[...modes][0]]}</span>}</div>
      {a.location && <p className="h">المكان: {a.location}</p>}
      <Bar value={(a.count / a.total) * 100} label="الجلسات" />
      {a.sessions.length > 0 && (
        <ul className="act-list">
          {a.sessions.map((s) => {
            const [cls, t] = s.awaiting && s.status === 'booked' ? ['warn', 'بانتظار تأكيد الموجّه'] : [COACH_TONE[s.status] || '', COACH_STATUS[s.status] || s.status];
            return (
              <li key={s.id} className="act-session">
                {/* الجلسة الجماعية مع المستشار (المرحلة 5): علامتها ومستشارها ومكانها، بلا أسماء بقية المدعوين */}
                <span className="grow">{s.group && <><b className="act-group" data-testid="group-session">جلسة جماعية{s.with ? ` مع ${s.with}` : ''}</b>{' · '}</>}{s.starts_at ? <>{fmtDay(s.starts_at)}، {fmtTime(s.starts_at)}</> : 'جلسة'}
                  {s.group && (s.location || s.off) && <small className="muted act-group-sub">{[s.location ? `المكان: ${s.location}` : '', s.off ? 'لا تُحسب من رصيدك' : ''].filter(Boolean).join(' · ')}</small>}</span>
                {s.group && SESSION_MODE_AR[s.mode] && <span className="chip" data-testid="group-mode">{SESSION_MODE_AR[s.mode]}</span>}
                {soon(s) && <a className="btn sm" href={s.join_url} target="_blank" rel="noopener noreferrer">انضم الآن</a>}
                {s.status === 'booked' && <AddToCalendar id={s.id} title={s.group ? `${s.title || 'جلسة جماعية'}: برنامج القادة` : 'جلسة توجيه: برنامج القادة'} start={s.starts_at} end={s.ends_at} location={s.group ? s.location : a.location} url={s.join_url} />}
                <span className={`chip ${cls}`}>{t}</span>
              </li>
            );
          })}
        </ul>
      )}
      {open && a.can_book && (
        <div className="actions row">
          {a.book_url && <button className="btn sm" onClick={() => (book ? closeBooking() : setBook(true))}>{book ? 'أنهيت الحجز' : 'احجز موعدًا'}</button>}
          {a.instant && <button className="btn sm gold" disabled={busy} onClick={instant}><span className="live-dot" aria-hidden="true" />الموجّه متاح الآن، اتصل فورًا</button>}
        </div>
      )}
      {open && a.can_book && !a.book_url && !a.instant && <p className="h">يحدد فريق البرنامج موعد جلستك ويصلك رابطها.</p>}
      {/* حد الجلسات (T2): عند بلوغه يُخفى زر الحجز ويُقال لماذا */}
      {a.max != null && (
        <p className="h" data-testid="sessions-max">{a.at_max ? `${sessionsBookedAr(a.max, a.max)}، فلا حجز جديد.` : `${sessionsBookedAr(a.used, a.max, { avail: true })}.`}</p>
      )}
      {book && (
        <div className="act-book">
          <p className="small muted">لا يظهر التقويم؟ <a href={a.book_url} target="_blank" rel="noopener noreferrer">افتحه في نافذة جديدة</a>، ثم عد واضغط «أنهيت الحجز».</p>
          <div className={`act-frame${framed ? ' ready' : ''}`}>
            {!framed && !slow && <div className="act-frame-wait" role="status"><span className="spinner" aria-hidden="true" /> جارٍ تحميل التقويم…</div>}
            {!framed && slow && <div className="act-frame-wait" role="status" data-testid="book-slow">{PHONE_UI.bookSlow} <a className="btn sm" href={a.book_url} target="_blank" rel="noopener noreferrer">{PHONE_UI.bookFallback}</a></div>}
            <iframe src={a.book_url} title="حجز موعد" loading="lazy" onLoad={() => setFramed(true)} />
          </div>
        </div>
      )}
    </div>
  );
}

// ── منهج المسار: مواد البنك التي تخص مسار المشارك ──
const CONTENT_ICON = { video: '▶', file: <Ico name="doc" />, link: <Ico name="link" /> };
function Curriculum({ item, open, onRefresh }) {
  const [a, setA] = useState(item.activity);
  const [play, setPlay] = useState(null);
  useEffect(() => setA(item.activity), [item.activity]);
  if (a.locked) return <div className="act"><p className="h">يُفتح منهج مسارك بعد اعتماد مسارك.</p></div>;
  if (!a.items.length) return <div className="act"><p className="h">لا مواد إضافية لمسارك في هذه المرحلة.</p></div>;
  const patch = (id, v) => setA((x) => {
    const items = x.items.map((i) => (i.id === id ? { ...i, ...v } : i));
    const need = items.filter((i) => i.required);
    return { ...x, items, count: need.filter((i) => i.done).length };
  });
  const opened = (i) => {
    if (i.done) return;
    call('content.open', { item_id: i.id }).then((r) => { if (r.success) { patch(i.id, { done: true, pct: 100, started: true }); onRefresh(); } });
  };
  const progress = (i) => (v) => { patch(i.id, v); if (v.done && !i.done) onRefresh(); };
  return (
    <div className="act">
      <b className="small">أنجزت {a.count} من {a.total} من مواد مسارك</b>
      <Bar value={a.total ? Math.round((a.count / a.total) * 100) : 100} label="منهج المسار" />
      <ul className="act-list">
        {a.items.map((i) => (
          <li key={i.id} className="act-item">
            <span aria-hidden="true">{i.done ? '✓' : CONTENT_ICON[i.kind]}</span>
            <span className="grow">
              {i.title}{!i.required && <small className="muted"> · اختياري</small>}
              {i.minutes ? <small className="muted"> · {i.minutes} دقيقة</small> : null}
              {i.kind === 'video' && i.started && !i.done ? <small className="muted"> · شاهدت {i.pct}%</small> : null}
              {i.description && <small className="muted block">{i.description}</small>}
            </span>
            {open && (i.kind === 'video'
              ? <button className="btn sm" onClick={() => setPlay(play === i.id ? null : i.id)}>{play === i.id ? 'أغلق' : i.done ? 'شاهد مرة أخرى' : i.started ? 'تابع' : 'شاهد'}</button>
              : <a className="btn sm" href={i.url} target="_blank" rel="noopener noreferrer" onClick={() => opened(i)}>{i.kind === 'file' ? 'افتح الملف' : 'افتح'}</a>)}
            {play === i.id && (
              <div className="act-item-player">
                <Player item={{ id: i.id, activity: { source: i.source } }} onProgress={progress(i)}
                  ping={(ranges, duration) => call('content.ping', { item_id: i.id, ranges, duration })} />
                {!i.done && <p className="h">يكتمل حين تشاهد {i.min_pct}% منه. التقديم السريع لا يُحتسب.</p>}
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

// متطلب «نموذج» أو «مشروع التخرج»: العمل نفسه في وثيقة المبادرة، والرحلة تعرض حالته
const MODEL_STATUS = SUBMISSION_STATUS;
// اسم حالة الوثيقة من الجدول الواحد (capstoneStage)، كما في صفحة المبادرة
const capStatusAr = (status) => capstoneStage({ status: status || 'draft' }).label;
function ModelLink({ a, onCapstone }) {
  if (a.na) return <p className="h">لا يخص مستواك أو نطاق عملك، فيُحتسب لك.</p>;
  if (a.locked) return <p className="h">يُفتح بعد اعتماد مسارك.</p>;
  if (a.sections) return (
    <div className="act-model">
      <p className="h">يكتمل حين تحفظ هذه الفصول في وثيقة مبادرتك ({a.saved} من {a.sections.length}):</p>
      <ul className="act-sections">{a.sections.map((x) => <li key={x.key}>{x.saved ? '✓' : '○'} {x.title}</li>)}</ul>
      {onCapstone && !a.done && <button className="btn sm" onClick={onCapstone}>افتح وثيقة مبادرتك</button>}
    </div>
  );
  const label = a.type === 'capstone'
    ? `${capStatusAr(a.status)}${a.readiness != null && readinessShown(a.status) ? ` · ${PROGRESS_TERMS_AR.readiness} ${fmtPct(a.readiness)}` : ''}`
    : `${a.title ? `«${a.title}» · ` : ''}${MODEL_STATUS[a.status] || 'لم يبدأ'}${!a.done && a.status === 'submitted' && a.accept === 'reviewed' ? ' · يكتمل بتقييم المستشار' : ''}`;
  return (
    <div className="act-model row between">
      <span className="h">{label}</span>
      {/* النموذج يُفتح بعينه في «كتابي ← النماذج» (تقييم سفراء T1)، ونموذج الوثيقة يُحال منه إلى «مبادرتي» */}
      {onCapstone && !a.done && <button className="btn sm" onClick={() => onCapstone(a.type === 'model' && a.model_key ? { model_key: a.model_key } : undefined)}>{a.type === 'capstone' ? 'افتح وثيقة مبادرتك' : 'افتح النموذج'}</button>}
    </div>
  );
}

// متطلب «أداة من المختبر»: يكتمل من محاولاتك في الأداة نفسها، وزر يفتحها في المختبر
const LAB_ACCEPT_HINT = {
  mastery: (a) => `يكتمل حين تبلغ ${a.mastery}% في أفضل محاولة.`,
  finished: () => 'يكتمل بإنهاء محاولة واحدة.',
  spaced: () => 'يكتمل بمحاولة ثانية بعد أسبوعين على الأقل من محاولتك الأولى.',
};
function LabLink({ a, onLab }) {
  if (a.unavailable) return <p className="h">تعذر التحقق من محاولاتك في هذه الأداة الآن، فلم يُحتسب المتطلب بعد. أعد فتح الصفحة بعد قليل.</p>;
  if (a.na) return <p className="h">هذه الأداة غير متاحة الآن، فيُحتسب لك.</p>;
  const state = a.best == null ? 'لم تبدأ بعد' : `أفضل نتيجة ${a.best}%${a.accept === 'mastery' ? `، والإتقان ${a.mastery}%` : ''}`;
  return (
    <div className="act-model row between">
      <span className="h">{state}. {a.done ? '' : (LAB_ACCEPT_HINT[a.accept] || LAB_ACCEPT_HINT.mastery)(a)}</span>
      {onLab && a.item_id && <button className={`btn sm${a.done ? ' ghost' : ''}`} onClick={() => onLab(a.item_id)}>{a.done ? 'أعد المحاولة' : 'افتح في المختبر'}</button>}
    </div>
  );
}

export default function Activity({ item, open, onUpdate, onHandbook, onCapstone, onLabItem, setToast }) {
  const refresh = async () => { const r = await call('me'); if (r.success) onUpdate(r); };
  const a = item.activity;
  if (!a) return null;
  if (a.type === 'reading') return <Reading a={a} onHandbook={open ? onHandbook : null} />;
  if (a.type === 'video') return <Video item={item} open={open} onRefresh={refresh} />;
  if (a.type === 'workshop') return <Workshop item={item} open={open} setToast={setToast} onRefresh={refresh} />;
  if (a.type === 'curriculum') return <Curriculum item={item} open={open} onRefresh={refresh} />;
  if (a.type === 'coaching') return <Coaching item={item} open={open} onRefresh={refresh} setToast={setToast} />;
  if (a.type === 'model' || a.type === 'capstone') return <ModelLink a={a} onCapstone={open ? onCapstone : null} />;
  if (a.type === 'lab') return <LabLink a={a} onLab={open ? onLabItem : null} />;
  return null;
}

// ── شاشة تسجيل الحضور بعد مسح رمز QR ──
// بالرمز نفسه لمن مسح وهو داخل، أو بإيصال المسح لمن مسح قبل دخوله (checkin.js)
export function CheckIn({ token, receipt, onDone }) {
  const [state, setState] = useState({ busy: true });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    setState({ busy: true });
    call('workshop.checkin', receipt ? { r: receipt } : { t: token }).then((r) => setState(r.success ? { ok: r } : { error: r.message, retry: RETRYABLE.has(r.code) }));
  }, [token, receipt, attempt]);
  return (
    <div className="page stp checkin-page">
      <section>
        {state.busy && <div className="center-load"><div className="spinner" aria-label="جارٍ التسجيل" /></div>}
        {state.ok && <>
          <StepHead main title={state.ok.already ? 'حضورك مسجل مسبقًا' : 'سُجل حضورك'}>
            <p>{state.ok.session.title}{state.ok.session.location ? ` · ${state.ok.session.location}` : ''}</p>
            <p className="small muted">{fmtTime(state.ok.at)}</p>
          </StepHead>
          {!state.ok.simulated && <CommitmentAsk sessionId={state.ok.session.id} />}
        </>}
        {state.error && (
          <StepHead main title="لم يُسجل الحضور">
            {state.retry
              ? <p>{sentence(state.error)}{receipt ? ' مسحك محفوظ في جهازك، فأعد المحاولة دون مسح جديد.' : ''}</p>
              : <p>{sentence(state.error)} ويمكنك أن تطلب من المدرب تسجيل حضورك.</p>}
          </StepHead>
        )}
        {!state.busy && (
          <div className="e-acts">
            {state.retry && <button className="btn gold" onClick={() => setAttempt((n) => n + 1)}>أعد المحاولة</button>}
            <button className={state.retry ? 'btn ghost' : 'btn gold'} onClick={() => onDone({ keep: !!(state.retry && receipt) })}>→ رحلتي</button>
          </div>
        )}
      </section>
    </div>
  );
}
