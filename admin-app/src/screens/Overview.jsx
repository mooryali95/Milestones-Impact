// ════════════════════════════════════════════════════════════════
// رئيسية الإدارة: كم قرارًا ينتظرني، وبماذا أبدأ، وما الذي يحتاج انتباهي، وأين وصلت الدفعات
// ════════════════════════════════════════════════════════════════
// تصميم اعتمده المالك في 2026-12-23: مشهد داكن بفعل بارز واحد، ثم أسطر تفصلها خطوط رفيعة، بلا بطاقات ولا إطارات.
// الصفحة تقرأ ولا تحسب: القرارات من صندوق admin.inbox، و«انتبه إلى» من exceptionRows وتنبيهات admin.today كما هما
// (attentionRows في today.js) ومعها المتوقفون وطلبات التواصل، والدفعات من admin.scorecard. لا تُرسم هنا شاشة مجال آخر
// (حارس ذلك single-source.test.js). وما كان في هذه الصفحة وله بيت أوسع انتقل إليه كاملًا: القائمة الكاملة بأسمائها واعتماد
// المتطلبات الجماعي في «القائمة الكاملة» (Waiting.jsx)، والمتوقفون وتذكيرهم في «المتوقفون»، ونتائج الدفعات والاتجاه وتعريف
// الأرقام في «التحليل العام»، وطابور الخبراء في «الخبراء»، ودفعة جديدة وإضافة المشاركين في البحث الشامل.
import React, { useEffect, useState } from 'react';
import '../admin-home.css';
import { L } from '../leaders.js';
import { SCORECARD_AR, STUCK_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { session } from '../api.js';
import { useOpsHealth } from '../ops-watch.js';
import { useInbox } from '../pending.js';
import { LoadError, useWide } from '../ui.jsx';
import { attentionRows, deskNote, exceptionRows, HEALTH_HREF, STRIP_MAX, todayNumbers } from '../today.js';
import { IDLE_DAYS, IDLE_HREF, idleCount, orgsAr } from '../matrix.js';
import { cohortLine, contactsAct, contactsAr, contactsHref, stuckAr, todayRows } from '../home.js';
import { leftAr } from '../contacts.js';
import { riyadhDay, riyadhTime } from '../dates.js';
import { StagePage } from '../Stage.jsx';
import { HomeQueue, HomeStage } from './HomeStage.jsx';
import { SCORECARD_HREF, useRead } from './OverviewBoard.jsx';
import { HomeFollow } from './FollowUp.jsx';
import { unitAr } from '../../../supabase/functions/leaders-api/count-ar.js';

// ── التنبيهات ونبض الدفعات (المرحلة 3ب): رد admin.today، يُطلب مرة مع فتح المكتب، ثم بعد كل قرار وحين تعود الصفحة ظاهرة ──
// «mi:pending» يطلقه كل فعل قرار (CHANGES_PENDING في pending.js)، ومنها قرار طابور المتطلبات، فلا يُعاد الطلب بغيره.
// الطلب ثقيل (الجهات والدفعات والصندوق والخبراء معًا)، فتُجمع الأحداث المتتابعة في طلب واحد (TODAY_DEBOUNCE_MS).
// والحفظ الذي لا يطلق الحدث (المقاعد والعقد والجلسة والدفعة) يظهر أثره عند فتح المكتب أو عودة الصفحة ظاهرة. الرد الأقدم يُهمل
const TODAY_DEBOUNCE_MS = 400;
function useToday() {
  const [t, setT] = useState(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    let seq = 0, timer = null;
    const load = () => {
      const my = ++seq;
      L('admin.today', {}).catch((e) => ({ success: false, message: e?.message })).then((r) => { if (my === seq) setT(r); });
    };
    const later = () => { clearTimeout(timer); timer = setTimeout(load, TODAY_DEBOUNCE_MS); };
    const onVis = () => { if (document.visibilityState === 'visible') later(); };
    load();
    window.addEventListener('mi:pending', later);
    document.addEventListener('visibilitychange', onVis);
    return () => { seq = -1; clearTimeout(timer); window.removeEventListener('mi:pending', later); document.removeEventListener('visibilitychange', onVis); };
  }, [n]);
  return [t, () => { setT(null); setN((x) => x + 1); }];
}

// ── «انتبه إلى»: جملة لكل أمر وفعل واحد تحتها، الأشد أولًا ──
// الوجهة رابط إلى موضع الإصلاح نفسه، فيراه من يقرأ وحده. ويختفي القسم حين يسلم كل شيء
function AttentionRow({ x }) {
  return (
    <li className={x.level} data-key={x.key} data-kind={x.kind} data-src={x.source}>
      <p>{x.level === 'bad' && <em className="stg-late">عاجل: </em>}{x.text}</p>
      <a className="stg-act" href={x.href}>{x.act || (x.where === 'افتحه' ? 'افتحه' : `افتح ${x.where}`)}</a>
    </li>
  );
}
function Attention({ d, t, stuck, contacts, contactsLate, orgs, orgsLoaded, canWrite, onRetry }) {
  const writer = canWrite !== false;
  const [all, setAll] = useState(false);
  const [focusAt, setFocusAt] = useState(-1);
  // بعد «و n أخرى» يختفي الزر: يُنقل التركيز إلى أول سطر كان مخفيًا فلا يسقط إلى أعلى الصفحة
  useEffect(() => {
    if (focusAt < 0) return;
    const el = document.querySelectorAll('#home-att-list > li')[focusAt];
    if (el) { el.tabIndex = -1; el.focus?.(); }
    setFocusAt(-1);
  }, [focusAt]);
  const ops = useOpsHealth(writer);
  // عدد متوقفي المصفوفة لا يُعرف قبل فتحها في هذه الجلسة (matrix.js)، وقائمتهم في صفحتها: لا سطر هنا بلا عدد
  const m = idleCount();
  const replies = contacts + contactsLate;
  const loading = !d || !t;
  const found = loading ? [] : attentionRows(exceptionRows({ ops: writer ? ops : null, h: d.h, orgs, canWrite: writer, withOrgs: orgsLoaded, ph: d.ph }), t);
  // المتوقفون وطلبات التواصل ومتوقفو المصفوفة أعمال يومية: بعد العاجل وقبل ما يُصلح متى تيسّر
  const daily = loading ? [] : [
    // تعذّر العدّ يُقال: غياب السطر يُقرأ «لا أحد متوقف»
    stuck === false && { key: 'stuck', source: 'desk', text: STUCK_AR.unknown, act: 'افتح القائمة', href: '#/leaders/stuck' },
    stuck > 0 && { key: 'stuck', source: 'desk', text: stuckAr(stuck), act: writer ? 'اعرض الأسماء وأرسل التذكير' : 'اعرض الأسماء', href: '#/leaders/stuck' },
    replies > 0 && { key: 'contacts', source: 'desk', text: contactsAr(replies, contactsLate), act: contactsAct(replies, contactsLate, canWrite), href: contactsHref() },
    m?.n > 0 && { key: 'matrix-idle', source: 'desk', text: `${orgsAr(m.n)} بلا تقدم في مصفوفة التأثير منذ ${IDLE_DAYS} يومًا`, act: 'اعرضها', href: IDLE_HREF() },
  ].filter(Boolean).map((x) => ({ level: 'warn', kind: x.key, ...x }));
  const rows = [...found.filter((x) => x.level === 'bad'), ...daily, ...found.filter((x) => x.level !== 'bad')];
  const failed = !!t && !t.success;
  const note = t?.success ? deskNote(t) : null;
  if (!loading && !rows.length && !failed && !note) return null;
  const shown = all ? rows : rows.slice(0, STRIP_MAX);
  const hidden = rows.slice(shown.length);
  // الباقي كله من أحكام الصحة: رابط إلى صحة المنصة حيث تُعرض كاملة. وإن كان فيه غيرها فلا بيت واحد له: يُكشف هنا
  const toHealth = hidden.every((x) => x.source === 'health');
  const moreAr = hidden.length === 1 ? 'وأمر آخر' : `و${hidden.length} أخرى`;
  return (
    <section className="home-att stg-sec" aria-labelledby="home-att-h" aria-busy={loading || undefined}>
      <h2 id="home-att-h">انتبه إلى</h2>
      {loading ? <ul aria-hidden="true">{[0, 1].map((i) => <li key={i}><span className="sk" /></li>)}</ul>
        : <ul role="list" id="home-att-list">{shown.map((x) => <AttentionRow key={x.key} x={x} />)}</ul>}
      {!loading && !rows.length && !failed && <p className="stg-note">لا شيء الآن.</p>}
      {hidden.length > 0 && (toHealth
        ? <a className="stg-act" href={HEALTH_HREF}>{moreAr}</a>
        : <button type="button" className="stg-act" onClick={() => { setAll(true); setFocusAt(shown.length); }}>{moreAr}</button>)}
      {failed && <LoadError message={deskNote(t)} onRetry={onRetry} />}
      {note && <p className="stg-note" role="status">{note}</p>}
    </section>
  );
}

// ── «تقدم الدفعات»: من تجاوز القبول في كل دفعة. الأرقام كلها في «التحليل الكامل» ──
const COHORTS = 6;
const moreCohortsAr = (n) => (n === 1 ? 'ودفعة أخرى' : n === 2 ? 'ودفعتان أخريان' : `و${n} ${unitAr(n, 'دفعات أخرى', 'دفعة أخرى')}`);

function Cohorts({ d, onRetry }) {
  const rows = (d?.success ? d.cohorts || [] : []).map(cohortLine).filter((r) => r.of > 0);
  return (
    <section className="home-coh stg-sec" aria-labelledby="home-coh-h" aria-busy={!d || undefined}>
      <div className="stg-h"><h2 id="home-coh-h">تقدم الدفعات</h2><a className="stg-act" href="#/leaders/analytics">التحليل الكامل</a></div>
      {!d && <ul aria-hidden="true">{[0, 1].map((i) => <li key={i}><span className="sk" /></li>)}</ul>}
      {d && !d.success && <LoadError message={d.message} onRetry={onRetry} />}
      {d?.success && !rows.length && <p className="stg-note">{SCORECARD_AR.empty}</p>}
      {rows.length > 0 && <ul role="list">{rows.slice(0, COHORTS).map((r) => (
        <li key={r.id} data-cohort={r.id}>
          <a className="home-row" href={SCORECARD_HREF.stage(r.id)}>{r.name}{r.org && `، ${r.org}`}</a>
          <span className="home-bar" aria-hidden="true"><i style={{ width: `${(100 * r.n) / r.of}%` }} /></span>
          <small><bdi>{r.n}</bdi> من <bdi>{r.of}</bdi> اعتُمد مسارهم</small>
        </li>
      ))}</ul>}
      {rows.length > COHORTS && <a className="stg-act" href="#/leaders/analytics">{moreCohortsAr(rows.length - COHORTS)}</a>}
    </section>
  );
}

// ── «اليوم»: ما له ساعة اليوم. الجلسات من admin.today، ومهلة الرد من طلبات التواصل ──
function Today({ t, next }) {
  const rows = todayRows(t, next, { day: riyadhDay, timeAr: riyadhTime, leftAr });
  if (!t && !rows.length) return <section className="home-day" aria-labelledby="home-day-h" aria-busy="true"><h2 id="home-day-h">اليوم</h2><span className="sk" /></section>;
  // الجلسات لم تُقرأ: لا يُقال «لا شيء اليوم»، وسبب التعذر في «انتبه إلى»
  if (!rows.length && !(t?.success && Array.isArray(t.sessions_today))) return null;
  return (
    <section className="home-day" aria-labelledby="home-day-h">
      <h2 id="home-day-h">اليوم</h2>
      {rows.length ? <ul role="list" className="stg-tl">{rows.map((r) => <li key={r.key}><span className="stg-at"><bdi>{r.time}</bdi></span><span><a href={r.href}>{r.text}</a>{r.sub && <small>{r.sub}</small>}</span></li>)}</ul>
        : <p className="stg-m">لا جلسات ولا مهل اليوم.</p>}
    </section>
  );
}

// تحت 820 ينزل العمود الجانبي تحت الطابور (stage.css)، ومتابعات صاحب الصفحة عمل يومه فتسبقه
const NARROW = '(max-width: 820px)';
export default function Overview({ orgs, orgsLoaded, onPerson, pending, canWrite }) {
  const [d, setD] = useState(null);
  const [n, setN] = useState(0);
  // رد الصندوق من مخزن العدّادات نفسه (pending.js): طلب واحد يرسم الصفحة والعدّادات
  const [inbox, reload] = useInbox();
  const [today, retryToday] = useToday();
  const score = useRead('admin.scorecard', n);
  const narrow = useWide(NARROW);
  useEffect(() => {
    let live = true;
    Promise.all([
      L('admin.health').catch(() => null),
      L('admin.platform-health').catch(() => ({ success: false })),
    ]).then(([h, ph]) => live && setD({ h, ph }));
    return () => { live = false; };
  }, []);
  return (
    <div className="home">
      <HomeStage d={inbox} nums={todayNumbers(inbox, null)} name={session.load()?.user?.name} canWrite={canWrite} onRetry={reload} />
      <StagePage sideLabel="اليوم وما يحتاج الانتباه" after={<Cohorts d={score} onRetry={() => setN((x) => x + 1)} />} side={<>
        {!narrow && <HomeFollow />}
        <Today t={today} next={pending?.contactsNext} />
        <Attention d={d} t={today} stuck={!score ? null : score.success && score.stuck_total != null ? score.stuck_total : false} contacts={pending?.contacts || 0} contactsLate={pending?.contactsLate || 0}
          orgs={orgs} orgsLoaded={orgsLoaded !== false} canWrite={canWrite} onRetry={retryToday} />
      </>}>
        {narrow && <HomeFollow />}
        <HomeQueue d={inbox} canWrite={canWrite} onPerson={onPerson} />
      </StagePage>
    </div>
  );
}
