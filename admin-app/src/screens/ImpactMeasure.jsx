// ════════════════════════════════════════════════════════════════
// تبويب «قياس الأثر»: الحكم أولًا، ثم أين ظهر التغير، ثم الأرقام لمن يطلبها، ثم كل مشارك (تصميم اعتمده المالك 2026-12-27)
// ════════════════════════════════════════════════════════════════
// تعرض ولا تحكم: الحكم وحجم الأثر والموثوقية من الخادم (impact.ts وlogic.js)، والترتيب والصياغة ومطابقة الأعداد في impact-view.js.
import React, { useState } from 'react';
import { DIM, DIMS, LVL } from '../leaders.js';
import { dash } from '../display.js';
import { barsSay, changeScale, frames, frameSay, isNum, VERDICT_KEYS, verdictBars, verdictCounts, verdictSay } from '../impact-view.js';
import { countAr } from '../../../supabase/functions/leaders-api/labels.js';
import TableWrap from '../TableWrap.jsx';
import { sign, VERDICT, verdictOf, Verdicts } from './ImpactStage.jsx';

const SOURCE = { test: 'الاختبار', self: 'الذاتي', rater: 'المدير', evidence: 'دليل المشروع' };
// تقدير المدير والزملاء مؤجل مع تقييم 360 (feedback360.enabled): مطفأ فلا دعوات جديدة، والأرقام القائمة تبقى كما هي
const RaterOff = () => <span className="ft-hidden-badge" data-testid="rater-hidden">مخفي عن المستخدمين</span>;
const RATER_OFF_AR = 'تقدير المدير والزملاء مخفي عن المستخدمين مع تقييم 360: لا دعوات ولا روابط تقدير جديدة الآن، وما أُرسل من قبل باقٍ في الأرقام. أظهره من «الميزات قيد البناء» في الإعدادات العامة.';
const LTR = ({ children, ...p }) => <bdi dir="ltr" {...p}>{children}</bdi>;

/** متى يُعد التغير مؤكدًا: تحت الأعمدة، وتحت القائمة حين لا حكم بعد */
const RuleHow = () => <details className="im-how"><summary>متى يكون التغير مؤكدًا؟</summary><p>الحكم بالتثليث: «تغير مؤكد» يتطلب مصدرين على الأقل أحدهما خارجي غير مبني على التذكر: الاختبار بتغير موثوق، أو دليل المشروع المعتمد، أو تقدير المدير نفسه قبل البرنامج وبعده. تقدير المدير بأثر رجعي وحده يرفع الحكم إلى «مؤشرات أولية» فقط.</p></details>;

/** الحكم أولًا: كم تغيّرهم مؤكد، ثم عمود لكل مشارك */
export function Verdict({ r }) {
  const o = r.overall?.n ? r.overall : null, paired = r.counts?.paired || 0;
  if (!o) {
    return <section><h2 className="im-big">لا حكم كلي بعد</h2><p className="stg-m">المؤشر الكلي يلزمه اكتمال الأطر الثلاثة في القياسين. تغيّر كل إطار وحده أدناه.</p><RuleHow /></section>;
  }
  const t = verdictCounts(o.verdicts, o.n), v = verdictBars(o, r.participants);
  const only = VERDICT_KEYS.find((k) => t.by[k]), rest = paired - o.n;
  return (
    <section>
      <h2 className="im-big">{verdictSay(t, verdictOf(only)[0])}</h2>
      {v && <p className="stg-m">{barsSay(v)}</p>}
      {rest > 0 && <p className="stg-m">{countAr(rest, 'مشارك واحد أكمل القياسين بلا مؤشر كلي', 'مشاركان أكملا القياسين بلا مؤشر كلي', 'مشاركين أكملوا القياسين بلا مؤشر كلي', 'مشاركًا أكملوا القياسين بلا مؤشر كلي')}</p>}
      {v ? <>
        <div className="im-who" style={{ '--up': v.up / v.span, '--tall': v.tall }}>{v.groups.map((g) => (
          <div key={g.key} data-v={g.key} style={{ '--c': g.bars.length }}>
            <span aria-hidden="true">{g.bars.map((b, i) => <i key={i} data-down={b.v < 0 || undefined} title={b.name ? `${b.name} ${sign(b.v)}` : undefined} style={{ '--h': Math.abs(b.v) / v.span }} />)}</span>
            <p><b>{g.n}</b>{VERDICT[g.key][0]}</p>
          </div>
        ))}</div>
        <ul className="im-key" role="list">{v.groups.map((g) => <li key={g.key} data-v={g.key}><i aria-hidden="true" />{VERDICT[g.key][0]}<b>{g.n}</b></li>)}</ul>
      </> : t.sum > 0 && <div className="im-tally"><Verdicts v={o.verdicts} /></div>}
      <RuleHow />
    </section>
  );
}

// الثبات المستعمل لكل إطار: من بيانات الدفعة إن كفت، وإلا الافتراضي وكم لدينا
const alphaOf = (s, fallback) => (s?.from_data ? `${s.alpha} من ${s.n}` : fallback);

/** الأرقام الإحصائية: عمود لكل إطار ثم المؤشر الكلي، وسطر لكل مقياس باسم مفهوم والمصطلح تحته */
function Stats({ r, order, raterOff }) {
  const o = r.overall?.n ? r.overall : null;
  const cols = [...order.map((d) => [d, DIM[d], r.cohort?.[d] || {}]), ...(o ? [['overall', 'المؤشر الكلي', o]] : [])];
  const src = r.config?.source || {};
  const row = (k, label, term, cell) => (
    <tr key={k} data-k={k}><th scope="row">{label}{term && <small>{term}</small>}{k === 'rater' && raterOff && <RaterOff />}</th>
      {cols.map(([d, name, c]) => { const x = cell(c, d); return <td key={d} data-label={name} data-none={x == null || undefined}>{x ?? '·'}</td>; })}</tr>
  );
  const some = (f) => cols.some(([, , c]) => f(c));
  return (
    <details className="im-how im-stats"><summary>الأرقام الإحصائية</summary>
      <TableWrap><table className="im-st" tabIndex={0} aria-label="قبل وبعد لكل إطار">
        <thead><tr><td />{cols.map(([d, name]) => <th key={d} scope="col">{name}</th>)}</tr></thead>
        <tbody>
          {row('diff', 'المتوسط قبل البرنامج وبعده', 'والفرق', (c) => <>{dash(c.pre, '·')} ← {dash(c.post, '·')} <LTR className="im-df">{sign(c.diff)}</LTR></>)}
          {row('verdicts', 'توزيع الأحكام', null, (c) => <Verdicts v={c.verdicts} />)}
          {row('n', 'من قيسوا قبل وبعد', 'العدد', (c) => dash(c.n, 0))}
          {row('dz', 'حجم التغير مقارنة بتفاوتهم', 'حجم الأثر dz', (c) => (c.dz == null ? null : <><LTR>{c.dz}</LTR> {c.effect}</>))}
          {row('up', 'تحسن يفوق خطأ القياس', 'تحسن موثوق', (c) => dash(c.reliable_up, 0))}
          {row('down', 'تراجع يفوق خطأ القياس', 'تراجع موثوق', (c) => dash(c.reliable_down, 0))}
          {row('level', 'ارتقوا مستوى', null, (c, d) => (d === 'overall' ? null : dash(c.level_up, 0)))}
          {some((c) => c.response_shift != null) && row('shift', 'قدّروا بدايتهم أعلى مما يرونها اليوم', 'انزياح الاستجابة', (c) => (c.response_shift == null ? null : <LTR>{sign(c.response_shift)}</LTR>))}
          {row('rater', 'تقدير المدير قبل البرنامج وبعده', 'وبين القوسين كم مشاركًا قُدّر', (c) => (c.rater?.n ? `${dash(c.rater.pre, '·')} ← ${dash(c.rater.post, '·')} (${c.rater.n})` : null))}
          {row('alpha', 'دقة أداة القياس', 'ثبات ألفا المستعمل', (c, d) => (d === 'overall' ? (src.overall ? alphaOf(src.overall, 'افتراضي') : null) : alphaOf(src[d], `افتراضي ${dash(r.config?.rci_reliability, '·')} (لدينا ${src[d]?.n || 0})`)))}
        </tbody>
      </table></TableWrap>
      <p>المقارنة بالجوانب المشتركة بين النموذجين فقط وبأوزان نموذج التسكين. انزياح الاستجابة الموجب يعني أن المشاركين قدّروا ممارستهم في البداية أعلى مما يرونها اليوم، وهو سبب الاعتماد على القياس الرجعي وتقدير المدير لا على الفرق الذاتي.</p>
      <p>المؤشر الكلي متوسط الأطر الثلاثة بأسئلتها كلها، فخطأ قياسه أصغر بكثير من خطأ الإطار المنفرد. لذلك يُحكم على الفرد بالمؤشر الكلي، وتبقى الأطر منفردة وصفًا للفرد وحكمًا إحصائيًا للدفعة. وثباته الافتراضي بمعادلة <span lang="en">Spearman</span> و <span lang="en">Brown</span>.</p>
      {raterOff && <p role="note">{RATER_OFF_AR}</p>}
    </details>
  );
}

/** أين ظهر التغير: سطر لكل إطار، الأكثر تغيرًا أولًا */
export function Frames({ r, raterOff }) {
  const { rows, none } = frames(r.cohort, DIMS);
  return (
    <section className="stg-sec">
      <h2>أين ظهر التغير</h2>
      <ul className="stg-rows im-fr" role="list">{rows.map(({ d, c }) => {
        const t = verdictCounts(c.verdicts, c.n), only = VERDICT_KEYS.find((k) => t.by[k]);
        return (
          <li key={d}>
            <p className="im-d"><LTR>{sign(c.diff)}</LTR></p>
            <p className="stg-n">{DIM[d]}{frameSay(c) && <small>{frameSay(c)}</small>}</p>
            {t.sum > 0 && <div className="im-fv">
              <span className="im-vbar" aria-hidden="true">{VERDICT_KEYS.filter((k) => t.by[k]).map((k) => <i key={k} data-v={k} style={{ flexGrow: t.by[k] }} />)}</span>
              <p>{verdictSay(t, verdictOf(only)[0], true)}</p>
            </div>}
          </li>
        );
      })}</ul>
      {none.length > 0 && <p className="stg-m">لا مقارنة بعد: {none.map((d) => DIM[d]).join('، ')}</p>}
      <Stats r={r} order={[...rows.map((x) => x.d), ...none]} raterOff={raterOff} />
    </section>
  );
}

// صيغة البعدي (تصور طول القياس البعدي، المرحلة 3): قصيرة أو كاملة، فلا تُقارن متوسطات مختلفة المحتوى. null قبل العمود = كاملة.
// والقصيرة بلا إجابة ممتدة: مكتسبات المستوى «لم تُقس» (not_measured من levelGainReport)
const POST_FORM = { short: 'القصيرة', full: 'الكاملة' };
const itemsAr = (n) => countAr(Number(n), 'فقرة واحدة', 'فقرتان', 'فقرات', 'فقرة');
const evidence = (x) => <>{(x.verdict?.sources || []).map((s) => SOURCE[s]).filter(Boolean).join('، ') || 'لا مصدر'}{x.rci != null && <>، <LTR>RCI {x.rci}</LTR></>}</>;
const names = (a, b) => (b ? <><bdi>{a}</bdi> ثم <bdi>{b}</bdi></> : <bdi>{a}</bdi>);

/** تفصيل المشارك: الأطر الثلاثة بمصادر حكمها، ثم مصادر الحكم الكلي وصيغة البعدي والنموذجان والمقيّمون */
function Detail({ p, id, raterOff }) {
  const gains = p.post_form === 'short' && Object.values(p.level_gains || {}).find((g) => g?.not_measured);
  const lines = [
    p.overall && ['المؤشر الكلي', evidence(p.overall)],
    p.post_at && ['القياس البعدي', <>بصيغته {POST_FORM[p.post_form || 'full'] || POST_FORM.full}{p.served_count != null && `، ${itemsAr(p.served_count)}`}{gains && `، ومكتسبات المستوى: ${gains.text_ar}`}</>],
    p.forms?.[0] && ['النموذج', names(p.forms[0], p.forms[1])],
    p.comparable === false && p.baseline_key && p.post_key && ['الأداتان', names(p.baseline_key, p.post_key)],
    p.raters_invited > 0 && ['المقيّمون', <>أجاب {p.raters_done || 0} من {p.raters_invited}{raterOff && <RaterOff />}</>],
  ].filter(Boolean);
  return (
    <div className="im-det" id={id}>
      {p.dimensions?.length > 0 && p.comparable !== false && <div className="im-det3">{DIMS.map((d) => {
        const x = p.dimensions.find((y) => y.dimension === d);
        const [l, tone] = verdictOf(x?.verdict?.key);
        return (
          <div key={d} data-d={d}><b>{DIM[d]}</b>{x ? <>
            <p>{dash(x.composite_pre, '·')} ← {dash(x.composite_post, '·')} <LTR className="im-df">{sign(x.change)}</LTR></p>
            <p className="im-v" data-tone={tone || undefined}>{l}</p>
            {x.pre?.level && x.post?.level && x.pre.level !== x.post.level && <p>{LVL[x.pre.level]} ← {LVL[x.post.level]}</p>}
            <small>{evidence(x)}</small>
          </> : <p>لا مقارنة</p>}</div>
        );
      })}</div>}
      <dl>{lines.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    </div>
  );
}

const hasMore = (p) => !!(p.post_at || p.overall || p.dimensions?.length || p.forms?.[0] || p.raters_invited);

function Person({ p, at, named, open, onOpen, onPerson, raterOff }) {
  const o = p.overall, both = o && isNum(o.composite_pre) && isNum(o.composite_post);
  const [vl, tone] = verdictOf(o?.verdict?.key), id = `im-p-${p.id}`;
  const a = both ? Number(o.composite_pre) : 0, b = both ? Number(o.composite_post) : 0, lo = Math.min(a, b), hi = Math.max(a, b);
  return (
    <li data-open={open || undefined}>
      <p className="stg-n im-name"><button type="button" className="stg-open" onClick={() => onPerson(p.id)}>{p.full_name}</button>{(p.organization || named) && <small>{p.organization || 'بدون جهة'}</small>}</p>
      {p.comparable === false ? <p className="im-no">غير قابل للمقارنة{p.reason && <small>{p.reason}</small>}</p>
        : !p.post_at && !o ? <p className="im-no">لم يُجرِ البعدي</p>
          : !o ? <p className="im-no">لا مؤشر كلي</p> : <>
            {both ? <span className="im-db" role="img" aria-label={`من ${a} إلى ${b}`} data-v={o.verdict?.key} data-dir={b < a ? 'down' : 'up'} style={{ '--a': at(lo), '--b': at(hi) }}><i /><em>{lo}</em><u>{hi}</u></span>
              : <p className="im-no">{dash(o.composite_pre, '·')} ← {dash(o.composite_post, '·')}</p>}
            <p className="im-v" data-tone={tone || undefined}><LTR>{sign(o.change)}</LTR>{vl}</p>
          </>}
      {hasMore(p) && <button type="button" className="im-tog" aria-expanded={open} aria-controls={open ? id : undefined} aria-label={`تفصيل ${p.full_name}`} onClick={onOpen}><i aria-hidden="true" /></button>}
      {open && hasMore(p) && <Detail p={p} id={id} raterOff={raterOff} />}
    </li>
  );
}

const PAGE = 12;
export function People({ list, onPerson, raterOff, paired }) {
  // الكل مفتوح أو مغلق بزر الأدلة، ولكل سطر سهمه يخالفه
  const [why, setWhy] = useState(false);
  const [flip, setFlip] = useState(() => new Set());
  const [all, setAll] = useState(false);
  // من له القياسان أولًا، فالمقارنة هي المطلوبة هنا
  const rows = (list || []).filter((p) => p.baseline_at).sort((a, b) => Number(!!b.post_at) - Number(!!a.post_at));
  if (!rows.length) return null;
  const shown = all ? rows : rows.slice(0, PAGE), at = changeScale(rows), named = rows.some((p) => p.organization);
  const toggle = (id) => setFlip((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; });
  return (
    <section className={paired ? 'stg-sec' : undefined}>
      <div className="stg-h"><h2>كل مشارك</h2>{paired && <button type="button" className="stg-act" aria-pressed={why} onClick={() => { setWhy(!why); setFlip(new Set()); }}>{why ? 'أخفِ أدلة الحكم' : 'اعرض أدلة الحكم'}</button>}</div>
      <ul className="stg-rows im-pp" role="list" aria-label="أثر كل مشارك">{shown.map((p) => <Person key={p.id} p={p} at={at} named={named} open={why !== flip.has(p.id)} onOpen={() => toggle(p.id)} onPerson={onPerson} raterOff={raterOff} />)}</ul>
      {rows.length > shown.length && <button type="button" className="stg-act" onClick={() => setAll(true)}>اعرض الباقين ({rows.length - shown.length})</button>}
      {!paired && <><RuleHow />{raterOff && <p className="stg-note" role="note">{RATER_OFF_AR}</p>}</>}
    </section>
  );
}
