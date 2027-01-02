// ════════════════════════════════════════════════════════════════
// التحليل العام لتطبيق القادة: مسار المشاركين (من التسجيل إلى التخرج، والحالات، والجهات، والكتاب، ونتائج الدفعات، والاتجاه)،
// والمستويات (المستوى العام، والتوزيع 3×3، والمسارات، والقياس القبلي)
// ════════════════════════════════════════════════════════════════
// كان قسمًا مستقلًا (#/leaders/analytics)، وصار تبويبين في صفحة «الأثر والتحليل» (Impact.jsx، اعتماد المالك 2026-12-24) برابطه نفسه.
// ملخص الأثر الذي كان هنا صار رأس الصفحة لكل التبويبات. الجهة المختارة تسري على كل رقم: org من الصفحة.
import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { DIM, DIMS, FUNNEL, L, LVL, STATUS, VIA } from '../leaders.js';
import { LVLS } from '../methodology.js';
import { LoadError } from '../ui.jsx';
import { session } from '../api.js';
import { lazyRetry } from '../lazy-retry.js';
import { readQuery } from '../route.js';
import { PROGRAM_VIEW } from '../today.js';
import { CohortBoard } from './OverviewBoard.jsx';
import { countAr, TRACK_COUNT } from '../../../supabase/functions/leaders-api/labels.js';
import TableWrap from '../TableWrap.jsx';
import { MetricInfo, metricValue } from '../MetricInfo.jsx';
import { Lines, Steps, Loading } from './ImpactStage.jsx';

const VIA_ALL = { ...VIA, unassigned: 'بلا جهة' };
const pct = (n, of) => (of ? Math.round((n / of) * 100) : 0);
const LATER = 'يظهر بعد تحديث الخادم.';
const people = (q, org) => `#/leaders/participants?${q}${org ? `&org=${encodeURIComponent(org)}` : ''}`;

// ── اتجاه البرنامج (نُقل من «زيارات الموقع»، تصور الزيارات 2026-11-26 البند 2): يُطلب admin.trends عند فتحه وحده،
// أو فورًا إن جاء الرابط ‎?trend=1‎ من صفحة الزيارات. الأعداد 1 و2 تُعرض «أقل من 3» لدور المشاهد (لا يرى المشاركين)
const ProgramTrend = lazyRetry(() => import('./ProgramTrend.jsx'));
export const TREND_ID = 'program-trend';
function TrendSection() {
  const [open, setOpen] = useState(() => new URLSearchParams(readQuery()).get('trend') === '1');
  const viewer = (session.load()?.user?.role_id || session.load()?.user?.role) === 'viewer';
  useEffect(() => { if (open && new URLSearchParams(readQuery()).get('trend') === '1') document.getElementById(TREND_ID)?.scrollIntoView?.({ block: 'start' }); }, []); // eslint-disable-line
  return (
    <section className="stg-sec im-trend" id={TREND_ID} aria-labelledby="today-trend-h">
      <div className="stg-h">
        <h2 id="today-trend-h">اتجاه البرنامج</h2>
        <button type="button" className="stg-act" aria-expanded={open} aria-controls="today-trend-body" onClick={() => setOpen(!open)}>{open ? 'أخفِ' : 'اعرض أسبوعًا بأسبوع'}</button>
      </div>
      {open && <div id="today-trend-body"><Suspense fallback={<Loading />}><ProgramTrend hideSmall={viewer} /></Suspense></div>}
    </section>
  );
}

/** جملة بعددها وفعلها: ما يستحق أن يُفتح من هذه الأرقام */
function Say({ k, text, sub, href, act }) {
  return (
    <li data-metric={k}><div><p className="im-say">{text}{k && <MetricInfo k={k} />}</p>{sub && <p className="stg-m">{sub}</p>}</div><a className="stg-act" href={href}>{act}</a></li>
  );
}

function Path({ o, reviews, org, orgs, onStatus, onOrg, onTab }) {
  // أرقام القاموس كما ردها الخادم (metrics.js)، والمجهول نقطة لا صفر
  const mv = (k) => metricValue(o.metrics, k) ?? '·';
  // توزيع الحالات المخزنة في «الحالات» وحده (لكل حالة عددها)، لا رقم من القاموس
  const st = (k) => o.by_status?.[k] || 0;
  const nobody = Object.entries(STATUS).filter(([k]) => !st(k));
  const bk = o.book;
  // عدد المتطلبات المنتظرة من قائمة المراجعة نفسها بالجهة نفسها، فلا يختلف عن طابور المكتب
  // (مثبت في admin-next-methodology: القائمة لا pending_reviews)، وpending_reviews لخادم بلا القائمة وحده
  const reqN = reviews?.submitted ? reviews.submitted.length : (o.pending_reviews || 0);
  const todo = reqN + (bk?.to_review || 0);
  const f = o.funnel, early = f ? (f.registered || 0) - (f.assessed || 0) : 0;
  const wait = mv('awaiting_approval'), inside = mv('in_program');
  return (
    <>
      <div className="stg-h">
        <h2>من التسجيل إلى التخرج</h2>
        <p className="stg-m" data-metric="registered"><b>{mv('registered')}</b> مسجلًا<MetricInfo k="registered" />{o.new_week > 0 && `، منهم ${o.new_week} هذا الأسبوع`}{f?.withdrawn > 0 && `، وخرج ${f.withdrawn}`}</p>
      </div>
      {f && <Steps f={f} names={FUNNEL} />}
      <ul className="stg-rows im-says stg-sec" role="list">
        {early > 0 && <Say text={countAr(early, 'مشارك واحد سجّل ولم يكمل القياس', 'مشاركان سجّلا ولم يكملا القياس', 'مشاركين سجّلوا ولم يكملوا القياس', 'مشاركًا سجّلوا ولم يكملوا القياس')} href={people('view=stuck', org)} act="اعرضهم وذكّرهم" />}
        {wait !== 0 && <Say k="awaiting_approval" text={countAr(wait, 'مشارك واحد أنهى القياس وينتظر اعتماد المسار', 'مشاركان أنهيا القياس وينتظران اعتماد المسار', 'أنهوا القياس وينتظرون الاعتماد', 'أنهوا القياس وينتظرون الاعتماد')} href={people('view=approval', org)} act="راجعهم" />}
        <Say k="in_program" text={countAr(inside, 'مشارك واحد في البرنامج الآن', 'مشاركان في البرنامج الآن', 'في البرنامج الآن', 'في البرنامج الآن')} sub={o.active_week != null ? `النشطون هذا الأسبوع ${o.active_week}` : null} href={people(`view=${PROGRAM_VIEW}`, org)} act="اعرضهم" />
        {todo > 0 && <Say k="to_review" text={countAr(todo, 'عمل واحد ينتظر المراجعة', 'عملان ينتظران المراجعة', 'أعمال تنتظر المراجعة', 'عملًا ينتظر المراجعة')} sub={bk ? `متطلبات ${reqN}، ونماذج ${bk.to_review}` : null} href="#/leaders/waiting" act="افتح القائمة" />}
        {o.stale_cards > 0 && <Say k="stale_cards" text={countAr(o.stale_cards, 'بطاقة واحدة تنتظر المستشار', 'بطاقتان تنتظران المستشار', 'بطاقات تنتظر المستشار', 'بطاقة تنتظر المستشار')} sub="أكثر من يومي عمل بلا قرار" href="#/leaders/capstones" act="افتح المبادرات" />}
      </ul>
      <div className="im-two stg-sec">
        <section>
          <h2>الحالات</h2>
          <ul className="im-list" role="list">{Object.entries(STATUS).filter(([k]) => st(k)).map(([k, l]) => (
            <li key={k}><button type="button" onClick={() => onStatus(k)}>{l}</button><b>{st(k)}</b></li>
          ))}</ul>
          {/* الحالة الخالية لا تأخذ سطرًا، وبابها باقٍ */}
          {nobody.length > 0 && <p className="im-none">لا أحد الآن: {nobody.map(([k, l]) => <button key={k} type="button" onClick={() => onStatus(k)}>{l}</button>)}</p>}
        </section>
        <section>
          <h2>الجهات</h2>
          {o.orgs_count != null && <p className="stg-m">{countAr(o.orgs_count, 'جهة واحدة لديها مشاركون', 'جهتان لديهما مشاركون', 'جهات لديها مشاركون', 'جهة لديها مشاركون')}</p>}
          {(o.top_orgs || []).length ? (
            <ul className="im-list" role="list">{o.top_orgs.map((g) => (
              <li key={g.id}><button type="button" onClick={() => onOrg(g.id)}>{g.name || orgs.find((x) => x.id === g.id)?.name || 'جهة'}</button><b>{g.n}</b></li>
            ))}</ul>
          ) : <p className="stg-m">{o.top_orgs ? 'لا مشاركين مرتبطين بجهة بعد.' : LATER}</p>}
        </section>
        <section>
          <h2>مصدر الانتساب</h2>
          <p className="stg-m">كيف وصل المشارك إلى جهته: رابط تسجيل الجهة، أو موقعها، أو نقل يدوي من الإدارة.</p>
          {o.via ? <Lines rows={Object.entries(VIA_ALL).filter(([k]) => o.via[k]).map(([k, l]) => [l, o.via[k]])} /> : <p className="stg-m">{LATER}</p>}
        </section>
        <section>
          <div className="stg-h"><h2>الكتاب والنماذج</h2>{onTab && <button type="button" className="stg-act" onClick={() => onTab('handbook')}>تحرير الكتاب والاختبارات</button>}</div>
          {bk ? <>
            <dl className="im-nums is-book">
              <div><dt>قرّاء</dt><dd>{bk.readers}</dd></div><div><dt>أبواب مكتملة</dt><dd>{bk.chapters}</dd></div>
              <div><dt>دقة الأسئلة</dt><dd>{bk.accuracy != null ? `${bk.accuracy}٪` : '·'}</dd></div><div><dt>نماذج مُرسلة</dt><dd>{bk.submitted}</dd></div>
              <div><dt>متوسط التقييم</dt><dd>{bk.rating ?? '·'}</dd></div><div><dt>متوسط النقاط</dt><dd>{bk.points_avg}</dd></div>
            </dl>
            <Lines rows={Object.entries(bk.ranks || {})} />
          </> : <p className="stg-m">{LATER}</p>}
        </section>
      </div>
      <CohortBoard />
      <TrendSection />
    </>
  );
}

function Levels({ o, onTrack }) {
  // رد ناقص لا يُسقط الصفحة: الخانة الغائبة صفر
  const cellOf = (x, l) => o.matrix?.[x]?.[l] || 0;
  const max = Math.max(1, ...DIMS.flatMap((x) => LVLS.map((l) => cellOf(x, l))));
  const placed = Object.values(o.overall || {}).reduce((a, n) => a + n, 0);
  const baseline = (o.instruments || []).filter((x) => x.kind === 'baseline').sort((a, c) => Number(c.active) - Number(a.active));
  const high = [...LVLS].reverse();
  return (
    <>
      <h2>المستوى العام</h2>
      <p className="stg-m">ما يراه المشارك: مستوى واحد هو وسيط مستوياته في الأطر الثلاثة. لديه مستوى الآن: {placed}.</p>
      {o.overall ? (
        <ul className="im-levels" role="list">{high.map((l) => {
          const n = o.overall[l] || 0;
          return <li key={l} data-k={l}><b>{pct(n, placed)}٪</b><i aria-hidden="true"><u style={{ inlineSize: `${pct(n, placed)}%` }} /></i><p>{LVL[l]}<small>{n ? countAr(n, 'مشارك واحد', 'مشاركان', 'مشاركين', 'مشاركًا') : 'لا أحد'}</small></p></li>;
        })}</ul>
      ) : <p className="stg-m">{LATER}</p>}
      <div className="im-two stg-sec">
        <section>
          <h2>المستويات في كل إطار</h2>
          <p className="stg-m">للإدارة وحدها. تركيب المستويات الثلاثة يحدد المسار من {TRACK_COUNT} مسارًا.</p>
          <TableWrap><table className="im-matrix" aria-label="عدد المشاركين في كل مستوى من كل إطار">
            <thead><tr><td />{DIMS.map((x) => <th key={x} scope="col">{DIM[x]}</th>)}</tr></thead>
            <tbody>{high.map((l) => (
              <tr key={l}><th scope="row">{LVL[l]}</th>{DIMS.map((x) => <td key={x} style={{ '--a': (cellOf(x, l) / max).toFixed(2) }}>{cellOf(x, l)}</td>)}</tr>
            ))}</tbody>
          </table></TableWrap>
        </section>
        <section>
          <h2>أكثر المسارات مشاركين</h2>
          <p className="stg-m">{o.tracks_used ?? 0} من {TRACK_COUNT} مسارًا فيها مشاركون</p>
          {(o.top_tracks || []).length ? (
            <ul className="im-list" role="list">{o.top_tracks.map((t) => (
              <li key={t.key}><button type="button" onClick={() => onTrack(t.key)}>{t.title || t.key}{t.title && <small dir="ltr">{t.key}</small>}</button><b>{t.n}</b></li>
            ))}</ul>
          ) : <p className="stg-m">لا مسارات بعد.</p>}
        </section>
      </div>
      <section className="stg-sec">
        <h2>القياس المبدئي</h2>
        <p className="stg-m">متوسط النسبة المركبة (معرفة ومهارة وسلوك) لكل إطار.</p>
        {baseline.length ? <div className="im-two">{baseline.map((x) => (
          <div key={x.key}>
            <h3 className="im-inst"><bdi dir="ltr">{x.key}</bdi><small>{x.active ? 'مفعّلة، ' : ''}أنهاها {x.n}</small></h3>
            <Lines top={100} rows={DIMS.map((dm) => [DIM[dm], x.avg?.[dm] || 0, x.avg?.[dm] != null ? `${x.avg[dm]}٪` : '·'])} />
          </div>
        ))}</div> : <p className="stg-m">{o.instruments ? 'لم يُنهِ أحد القياس بعد.' : LATER}</p>}
      </section>
    </>
  );
}

export default function Analytics({ view, org = '', orgs = [], onTrack, onStatus, onOrg, onTab }) {
  const [d, setD] = useState(null);
  const load = useCallback(() => {
    let live = true;
    setD(null);
    // الجهة نفسها للأرقام والمتطلبات المنتظرة
    Promise.all([
      L('admin.overview', { org }).catch((e) => ({ success: false, message: e?.message })), L('admin.reviews', { org }).catch(() => ({ success: false })),
    ]).then(([o, r]) => live && setD({ o, r }));
    return () => { live = false; };
  }, [org]);
  useEffect(() => load(), [load]);
  if (!d) return <Loading />;
  if (!d.o.success) return <LoadError message={d.o.message} onRetry={load} />;
  return (
    <section aria-label={view === 'levels' ? 'المستويات' : 'مسار المشاركين'}>
      {view === 'levels' ? <Levels o={d.o} onTrack={onTrack} /> : <Path o={d.o} reviews={d.r} org={org} orgs={orgs} onStatus={onStatus} onOrg={onOrg} onTab={onTab} />}
    </section>
  );
}
