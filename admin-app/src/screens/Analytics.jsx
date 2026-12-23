// ════════════════════════════════════════════════════════════════
// التحليل العام لتطبيق القادة: الأرقام، والمستوى العام، والتوزيع 3×3، والمسارات، والقمع، والقياس القبلي والبعدي،
// والكتاب والنماذج، والجهات، ومصدر الانتساب، والحالات، وسهولة الاستخدام
// ════════════════════════════════════════════════════════════════
// نُقلت من «نظرة عامة» إلى «الرؤية الشاملة» في المرحلة 3أ، ثم صارت قسمًا مستقلًا (#/leaders/analytics) في «الأثر» في المرحلة 6 من تصور لوحة الإدارة (مكتب اليوم): المكتب لما يُفعل اليوم، وهذه لما يُفهم.
// وحدة واحدة تُرسم في مكانها الجديد، بلا نسخة ثانية. الطلبات نفسها التي كانت النظرة العامة ترسلها (admin.overview
// وadmin.reviews وadmin.impact) بالجهة المختارة نفسها لكل البطاقات.
import React, { Suspense, useEffect, useState } from 'react';
import { DIM, DIMS, L, LVL, STATUS, VIA } from '../leaders.js';
import { LVLS } from '../methodology.js';
import { SkeletonRows, Spinner } from '../ui.jsx';
import { session } from '../api.js';
import { lazyRetry } from '../lazy-retry.js';
import { readQuery } from '../route.js';
import { PROGRAM_VIEW } from '../today.js';
import { CohortBoard } from './OverviewBoard.jsx';
import { Funnel } from './Orgs.jsx';
import SusPanel from './SusPanel.jsx';
import { OrgSelect } from './Participants.jsx';
import { TRACK_COUNT } from '../../../supabase/functions/leaders-api/labels.js';
import TableWrap from '../TableWrap.jsx';
import { MetricLabel, MetricsGlossary, metricValue } from '../MetricInfo.jsx';

const VIA_ALL = { ...VIA, unassigned: 'بلا جهة' };
const pct = (n, of) => (of ? Math.round((n / of) * 100) : 0);

// صفوف أشرطة أفقية بتنسيق القمع نفسه
function Bars({ rows }) {
  const top = Math.max(1, ...rows.map((r) => r[1]));
  return (
    <div className="la-funnel big">{rows.map(([l, n, sub]) => (
      <div key={l} className="la-fn"><span className="la-fn-l">{l}</span><span className="la-fn-bar"><i style={{ width: `${((n / top) * 100).toFixed(1)}%` }} /></span><b>{sub ?? n}</b></div>
    ))}</div>
  );
}

// القياس البعدي: يعرض ما يحسبه admin.impact كما هو، ولا يحسب الأثر هنا
function Impact({ im, instruments }) {
  const post = (instruments || []).find((x) => x.kind === 'post');
  // فشل الحساب خطأ يُعرض، لا حالة فارغة توحي بأن الأداة لم تُفعَّل
  if (im && !im.success) return <p className="la-err" role="alert">تعذّر حساب قياس الأثر{im.message ? `: ${im.message}` : ''}</p>;
  if (!im?.success) {
    return (
      <>
        <p className="la-muted">{post ? `أداة القياس البعدي «${post.title || post.key}» جاهزة، وأنهاها ${post.n}.` : 'لم تُفعَّل أداة القياس البعدي بعد.'}</p>
        <p className="la-muted">تظهر هنا مقارنة القبلي بالبعدي لكل إطار متى اكتمل قياس الأثر.</p>
      </>
    );
  }
  const c = im.counts || {};
  return (
    <>
      <div className="la-book-kpis">
        <span><b>{c.baseline ?? 0}</b>أنهوا القبلي</span>
        <span><b>{c.post ?? 0}</b>أنهوا البعدي</span>
        <span><b>{c.paired ?? 0}</b>لديهم القياسان</span>
      </div>
      {c.paired ? (
        <TableWrap><table className="la-table la-impact">
          <thead><tr><th /><th>قبل</th><th>بعد</th><th>الفرق</th><th>تحسّن فعلي</th></tr></thead>
          <tbody>{DIMS.map((d) => {
            const x = im.cohort?.[d];
            if (!x) return null;
            return (
              <tr key={d}><th>{DIM[d]}</th><td>{x.pre ?? '·'}</td><td>{x.post ?? '·'}</td>
                <td className={x.diff > 0 ? 'up' : x.diff < 0 ? 'down' : ''}>{x.diff > 0 ? '+' : ''}{x.diff ?? '·'}</td>
                <td>{x.reliable_up ?? 0} من {x.n ?? 0}</td></tr>
            );
          })}</tbody>
        </table></TableWrap>
      ) : <p className="la-muted">لا أحد لديه القياسان معًا بعد.</p>}
    </>
  );
}

// ── اتجاه البرنامج (نُقل من «زيارات الموقع»، تصور الزيارات 2026-11-26 البند 2): يُطلب admin.trends عند فتحه وحده،
// أو فورًا إن جاء الرابط ‎?trend=1‎ من صفحة الزيارات. الأعداد 1 و2 تُعرض «أقل من 3» لدور المشاهد (لا يرى المشاركين)
// بطاقة «في البرنامج» تفتح قائمتهم نفسها
export const PROGRAM_HREF = `#/leaders/participants?view=${PROGRAM_VIEW}`;
const ProgramTrend = lazyRetry(() => import('./ProgramTrend.jsx'));
export const TREND_ID = 'program-trend';
function TrendSection() {
  const [open, setOpen] = useState(() => new URLSearchParams(readQuery()).get('trend') === '1');
  const viewer = (session.load()?.user?.role_id || session.load()?.user?.role) === 'viewer';
  useEffect(() => { if (open && new URLSearchParams(readQuery()).get('trend') === '1') document.getElementById(TREND_ID)?.scrollIntoView?.({ block: 'start' }); }, []); // eslint-disable-line
  return (
    <section className="la-card today-trend" id={TREND_ID} aria-labelledby="today-trend-h">
      <div className="today-trend-head">
        <h2 className="today-sec" id="today-trend-h">اتجاه البرنامج</h2>
        <button type="button" className="btn-sm ghost" aria-expanded={open} aria-controls="today-trend-body" onClick={() => setOpen(!open)}>{open ? 'أخفِ' : 'اعرض أسبوعًا بأسبوع'}</button>
      </div>
      {open && <div id="today-trend-body"><Suspense fallback={<SkeletonRows rows={4} cols={5} />}><ProgramTrend hideSmall={viewer} /></Suspense></div>}
    </section>
  );
}

export default function OverviewAnalytics({ orgs = [], onTrack, onStatus, onOrg, onTab }) {
  const [org, setOrg] = useState('');
  const [d, setD] = useState(null);
  useEffect(() => {
    let live = true;
    setD(null);
    Promise.all([
      // الجهة نفسها لكل البطاقات: الأرقام والمتطلبات المنتظرة وقياس الأثر
      L('admin.overview', { org }), L('admin.reviews', { org }).catch(() => ({ success: false })),
      L('admin.impact', org ? { organization_id: org } : {}).catch((e) => ({ success: false, message: e?.message })),
    ]).then(([o, r, im]) => live && setD({ o, r, im }));
    return () => { live = false; };
  }, [org]);

  const bar = (
    <div className="la-row between la-ov-bar">
      <h2 className="ins-an-h">التحليل العام</h2>
      <span className="la-row"><span className="la-muted">{org ? 'تعرض الأرقام لجهة واحدة' : 'كل الجهات'}</span><OrgSelect orgs={orgs} value={org} onChange={setOrg} /></span>
    </div>
  );
  if (!d) return <section className="ins-an" aria-label="التحليل العام">{bar}<Spinner /></section>;
  const { o, r, im } = d;
  if (!o.success) return <section className="ins-an" aria-label="التحليل العام">{bar}<div className="la-err" role="alert">{o.message}</div></section>;
  // أرقام القاموس كما ردها الخادم (metrics.js)، والمجهول نقطة لا صفر
  const mv = (k) => metricValue(o.metrics, k) ?? '·';
  // توزيع الحالات المخزنة في «الحالات» وحده (لكل حالة عددها)، لا رقم من القاموس
  const st = (k) => o.by_status?.[k] || 0;
  // رد ناقص لا يُسقط الصفحة: الخانة الغائبة صفر
  const cellOf = (x, l) => o.matrix?.[x]?.[l] || 0;
  const max = Math.max(1, ...DIMS.flatMap((x) => LVLS.map((l) => cellOf(x, l))));
  const bk = o.book;
  const placed = Object.values(o.overall || {}).reduce((a, n) => a + n, 0);
  const baseline = (o.instruments || []).filter((x) => x.kind === 'baseline').sort((a, c) => Number(c.active) - Number(a.active));
  // عدد المتطلبات المنتظرة من قائمة المراجعة نفسها بالجهة نفسها، فلا تختلف البطاقة عن طابور المكتب
  // (مثبت في admin-next-methodology: القائمة لا pending_reviews)، وpending_reviews لخادم بلا القائمة وحده
  const reqN = r?.submitted ? r.submitted.length : (o.pending_reviews || 0);
  const goOrg = (id) => (onOrg ? onOrg(id) : setOrg(id));
  return (
    <section className="ins-an" aria-label="التحليل العام">
      {bar}
      <div className="stats-grid">
        <div className="stat-card" data-metric="registered"><div className="stat-label"><MetricLabel k="registered" /></div><div className="stat-value">{mv('registered')}</div><div className="stat-sub">{o.new_week != null ? `${o.new_week} جديد هذا الأسبوع` : 'كل الحالات'}</div></div>
        <div className="stat-card" data-metric="awaiting_approval"><div className="stat-label"><MetricLabel k="awaiting_approval" /></div><div className="stat-value s-new">{mv('awaiting_approval')}</div><div className="stat-sub">أنهوا القياس القبلي</div></div>
        <div className="stat-card"><div className="stat-label">للمراجعة</div><div className="stat-value s-replied">{reqN + (bk?.to_review || 0)}</div><div className="stat-sub">{bk ? `${reqN} متطلبات و${bk.to_review} نماذج` : 'متطلبات أرسلها المشاركون'}</div></div>
        {o.stale_cards > 0 && <div className="stat-card"><div className="stat-label">بطاقات تنتظر المستشار</div><div className="stat-value s-new">{o.stale_cards}</div><div className="stat-sub">أكثر من يومي عمل بلا قرار</div></div>}
        <div className="stat-card" data-metric="in_program"><div className="stat-label"><MetricLabel k="in_program" /></div><div className="stat-value"><a className="la-link" href={PROGRAM_HREF}>{mv('in_program')}</a></div><div className="stat-sub">{o.active_week != null ? `${o.active_week} نشطون هذا الأسبوع` : 'معتمدون'}</div></div>
    </div>
      <div className="la-grid2">
        <section className="la-card">
          <div className="la-row between"><h3>المستوى العام</h3><span className="la-muted">{placed} مُسكَّن</span></div>
          {o.overall ? (
            <Bars rows={[...LVLS].reverse().map((l) => [LVL[l], o.overall[l] || 0, `${o.overall[l] || 0} · ${pct(o.overall[l] || 0, placed)}٪`])} />
          ) : <p className="la-muted">يظهر بعد تحديث الخادم.</p>}
          <p className="la-muted">ما يراه المشارك: مستوى واحد هو وسيط مستوياته في الأطر الثلاثة. التفصيل لكل إطار للإدارة فقط.</p>
        </section>
        <section className="la-card">
          <h3>توزيع المستويات حسب الإطار (3×3)</h3>
          <table className="la-matrix">
            <thead><tr><th />{DIMS.map((x) => <th key={x}>{DIM[x]}</th>)}</tr></thead>
            <tbody>{[...LVLS].reverse().map((l) => (
              <tr key={l}><th>{LVL[l]}</th>{DIMS.map((x) => <td key={x} style={{ '--a': (cellOf(x, l) / max).toFixed(2) }}><b>{cellOf(x, l)}</b></td>)}</tr>
            ))}</tbody>
          </table>
          <p className="la-muted">كل خلية = عدد المشاركين في هذا المستوى من هذا الإطار. تركيب المستويات الثلاثة يحدد المسار من {TRACK_COUNT} مسارًا.</p>
        </section>
      </div>
      <div className="la-grid2">
        <section className="la-card">
          <div className="la-row between"><h3>أكثر المسارات مشاركين</h3><span className="la-muted">{o.tracks_used} من {TRACK_COUNT} مسارًا مشغولة</span></div>
          {(o.top_tracks || []).length ? (
            <ul className="la-queue">{(o.top_tracks || []).map((t) => (
              <li key={t.key}><button className="la-link" onClick={() => onTrack(t.key)}><code className="la-code">{t.key}</code> {t.title || ''}</button><b>{t.n}</b></li>
            ))}</ul>
          ) : <p className="la-muted">لا مسارات بعد.</p>}
        </section>
        {o.funnel && <section className="la-card"><h3>قمع الرحلة</h3><Funnel f={o.funnel} big /></section>}
      </div>

      <div className="la-grid2">
        <section className="la-card">
          <h3>القياس القبلي</h3>
          {baseline.length ? baseline.map((x) => (
            <div key={x.key} className="la-inst">
              <div className="la-row between"><span><code className="la-code">{x.key}</code> {x.active ? <span className="la-chip ok">مفعّلة</span> : null}</span><span className="la-muted">أنهاه {x.n}</span></div>
              <Bars rows={DIMS.map((dm) => [DIM[dm], x.avg?.[dm] || 0, x.avg?.[dm] != null ? `${x.avg[dm]}٪` : '·'])} />
            </div>
          )) : <p className="la-muted">{o.instruments ? 'لم يُنهِ أحد القياس بعد.' : 'يظهر بعد تحديث الخادم.'}</p>}
          <p className="la-muted">متوسط النسبة المركبة (معرفة ومهارة وسلوك) لكل إطار.</p>
        </section>
        <section className="la-card">
          <h3>قياس الأثر (قبلي وبعدي)</h3>
          <Impact im={im} instruments={o.instruments} />
        </section>
      </div>

      <div className="la-grid2">
        <section className="la-card">
          <div className="la-row between"><h3>الكتاب والنماذج</h3>{onTab && <button className="la-link" onClick={() => onTab('handbook')}>فتح كتاب القائد</button>}</div>
          {bk ? (
            <>
              <div className="la-book-kpis">
                <span><b>{bk.readers}</b>قرّاء</span>
                <span><b>{bk.chapters}</b>أبواب مكتملة</span>
                <span><b>{bk.accuracy != null ? `${bk.accuracy}٪` : '·'}</b>دقة الأسئلة</span>
                <span><b>{bk.submitted}</b>نماذج مُرسلة</span>
                <span><b>{bk.rating ?? '·'}</b>متوسط التقييم</span>
                <span><b>{bk.points_avg}</b>متوسط النقاط</span>
              </div>
              <Bars rows={Object.entries(bk.ranks || {}).map(([t, n]) => [t, n])} />
            </>
          ) : <p className="la-muted">يظهر بعد تحديث الخادم.</p>}
        </section>
        <section className="la-card">
          <div className="la-row between"><h3>الجهات</h3>{o.orgs_count != null && <span className="la-muted">{o.orgs_count} جهة لديها مشاركون</span>}</div>
          {(o.top_orgs || []).length ? (
            <ul className="la-queue">{(o.top_orgs || []).map((g) => (
              <li key={g.id}><button className="la-link" onClick={() => goOrg(g.id)}>{g.name || orgs.find((x) => x.id === g.id)?.name || 'جهة'}</button><b>{g.n}</b></li>
            ))}</ul>
          ) : <p className="la-muted">{o.top_orgs ? 'لا مشاركين مرتبطين بجهة بعد.' : 'يظهر بعد تحديث الخادم.'}</p>}
        </section>
      </div>

      <div className="la-grid2">
        <section className="la-card">
          <h3>مصدر الانتساب</h3>
          {o.via ? <Bars rows={Object.entries(VIA_ALL).filter(([k]) => o.via[k]).map(([k, l]) => [l, o.via[k]])} /> : <p className="la-muted">يظهر بعد تحديث الخادم.</p>}
          <p className="la-muted">كيف وصل المشارك إلى جهته: رابط الجهة، أو موقعها، أو نقل يدوي من الإدارة.</p>
        </section>
        <section className="la-card">
          <h3>الحالات</h3>
          <div className="la-pills">{Object.entries(STATUS).map(([k, l]) => (
            <button key={k} className="la-pill" onClick={() => onStatus(k)}>{l} <b>{st(k)}</b></button>
          ))}</div>
        </section>
      </div>
      <CohortBoard />
      <TrendSection />
      <SusPanel />
      <MetricsGlossary />
    </section>
  );
}
