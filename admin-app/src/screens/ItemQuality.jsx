// ════════════════════════════════════════════════════════════════
// جودة أسئلة القياس: من الإجابات الحقيقية (admin.item-analysis)
// ════════════════════════════════════════════════════════════════
// الصعوبة والتمييز لكل سؤال، والثبات لكل إطار، وأعلام لما يحتاج مراجعة. الحساب كله في الخادم، وقواعد العرض في measure-view.js.
// كله استشاري: ما دون عتبته يُقال «أولي» أو يُقال ما ينقصه، ولا يدخل أي درجة
import React, { useEffect, useId, useRef, useState } from 'react';
import { DIM, L } from '../leaders.js';
import { LoadError } from '../ui.jsx';
import { Icon } from '../nav-icons.jsx';
import { Stage, StagePage } from '../Stage.jsx';
import { alphaNote, answeredAr, completeAr, fairnessSay, flagAr, flagsOf, formsSay, LIMIT, pairNote, pct, qualitySay, scatter, topScore, val } from '../measure-view.js';
import { TRACK_COUNT } from '../../../supabase/functions/leaders-api/labels.js';
import '../questions.css';

const Num = ({ v }) => (v == null ? <span className="msr-nil">لم يُحسب</span> : <bdi dir="ltr">{v}</bdi>);

function Dots({ items }) {
  const s = scatter(items);
  if (!s) return null;
  return (
    <div className="msr-dots" role="img" aria-label={s.alt}>
      <div>
        <hr style={{ '--y': `${s.line}%` }} />
        {s.points.map((p) => <i key={p.id} className={p.flag ? 'is-flag' : undefined} title={p.title} style={{ '--x': `${p.x}%`, '--y': `${p.y}%` }} />)}
      </div>
      <p><span>يخطئه الجميع</span><span>تحت الخط تمييزه ضعيف</span><span>يجيبه الجميع</span></p>
      <p className="msr-key"><span><i className="is-flag" />يحتاج مراجعة</span>{s.out > 0 && <span>بلا إجابات تكفي للرسم: {s.out}</span>}</p>
    </div>
  );
}

function Item({ x, on, onOpen }) {
  const id = useId();
  // بلا إجابات يرد الخادم نسبًا صفرية، وهي ليست نسبة اختيار
  const flags = flagsOf(x), top = topScore(x.options), none = x.n === 0;
  return (
    <li className={on ? 'is-on' : undefined} data-q={x.id}>
      <div className="msr-i">
        <div>
          <button type="button" title={x.code || undefined} aria-expanded={on} aria-controls={on ? id : undefined} onClick={onOpen}>{x.text || DIM[x.dimension] || 'سؤال بلا نص'}</button>
          {flags.map((f) => <em key={f}>{flagAr(f)}</em>)}
        </div>
        {none ? <p className="msr-wait">بلا إجابات بعد</p> : <><p><b><Num v={pct(x.p)} /></b> متوسط الدرجة</p><p><b><Num v={val(x.discrimination)} /></b> التمييز</p></>}
        <Icon name="chevron" />
      </div>
      {on && (
        <div className={`msr-o${none ? ' is-none' : ''}`} id={id}>
          <ul aria-label={none ? 'خيارات السؤال' : 'نسبة من اختار كل خيار'}>
            {(x.options || []).map((o, i) => (
              <li key={o.k ?? i} className={top > 0 && o.score === top ? 'is-good' : undefined}>
                <span>{o.label}{o.score > 0 && <small> درجته {o.score}</small>}</span>
                {!none && <><u aria-hidden="true" style={{ '--w': `${Math.round((o.share || 0) * 100)}%` }} /><b><Num v={pct(o.share)} /></b></>}
              </li>
            ))}
          </ul>
          <p className="stg-m">{answeredAr(x)}</p>
        </div>
      )}
    </li>
  );
}

const EV_COLS = [['alpha', 'ثبات المؤشر'], ['sem', 'خطأ القياس'], ['borderline_now', 'هامش الحدّية المضبوط'], ['borderline_suggested', 'المقترح'], ['accuracy', 'دقة التصنيف المتوقعة']];
// أدلة القياس: خطأ القياس ودقة التصنيف لكل إطار، ثم المسار كله ومخالفة الاعتماد وتوزيع المسارات
// said: قالت جملة الصدر إن الأرقام أولية، فلا يُعاد هنا
function Evidence({ e, said }) {
  const first = e.gates?.first, o = e.overrides, t = e.tracks, goal = pct(e.accuracy_target);
  const cell = (x, k) => (k === 'accuracy' ? <><Num v={pct(x.accuracy)} />{x.below_target && <span className="msr-w">دون الهدف{goal && <> <Num v={goal} /></>}</span>}</> : <><Num v={val(x[k])} />{k === 'sem' && x.sem != null && ' نقطة'}</>);
  return (
    <>
      {first && !first.met && !said && <p className="stg-m">مؤشر أولي، تستقر الأرقام من {first.need} قياسًا.</p>}
      {!(e.dimensions || []).length ? <p className="stg-m">لم تصل أدلة الأطر.</p> : <div className="msr-ev" role="table" aria-label="خطأ القياس ودقة التصنيف">
        <div role="row"><span role="columnheader">الإطار</span>{EV_COLS.map(([k, l]) => <span key={k} role="columnheader">{l}</span>)}</div>
        {(e.dimensions || []).map((x) => (
          <div key={x.dimension} role="row"><b role="rowheader">{DIM[x.dimension] || 'إطار'}</b>{EV_COLS.map(([k, l]) => <span key={k} role="cell"><small aria-hidden="true">{l}</small>{cell(x, k)}</span>)}</div>
        ))}
      </div>}
      <ul className="msr-three">
        <li><b><Num v={pct(e.joint_accuracy)} /></b> الدقة المتوقعة للمسار كله، بأطره الثلاثة معًا</li>
        {o?.n ? <li><b>{o.overridden} من {o.n}</b> مستوى خالف فيه المعتمد الحساب{o.overridden > 0 && <>{pct(o.rate) && <> (<Num v={pct(o.rate)} />)</>}، رفع {o.up} وخفض {o.down}</>}</li>
          : <li>{o ? 'لا تسكينات معتمدة بعد' : 'لم تصل مخالفات الاعتماد'}</li>}
        {t?.total ? <li><b>{t.used} من {t.cells ?? TRACK_COUNT}</b> مسارًا مستعملًا{pct(t.top6_share) && <>، وأكثر ستة تضم <Num v={pct(t.top6_share)} /> من المعتمدين، وعددهم {t.total}</>}</li>
          : <li>{t ? 'لا مسارات معتمدة بعد' : 'لم تصل أرقام المسارات'}</li>}
      </ul>
    </>
  );
}

const How = (p) => (
  <ul className="msr-hows" {...p}>
    <li>متوسط الدرجة هو صعوبة السؤال: نسبة ما حصّله المجيبون من أعلى درجاته.</li>
    <li>التمييز ارتباط السؤال ببقية أسئلة إطاره، والمقبول {LIMIT.discrimination} فأعلى.</li>
    <li>الثبات ألفا كرونباخ، والجيد {LIMIT.alpha} فأعلى. وتستقر الأرقام بعد 30 إلى 50 مشاركًا في كل إطار.</li>
    <li>ثبات المؤشر يزن المعرفة والمواقف والممارسة بأوزانها في المستوى، فقد يختلف عن ثبات الإطار.</li>
    <li>الإطاران متداخلان من ارتباط {LIMIT.overlap} فأعلى، أو {LIMIT.corrected} فأعلى بعد تصحيح الثبات.</li>
    <li>العلامات من {LIMIT.answers} إجابات فأكثر، عدا «يُعرف بطوله» فمن نص الخيارات.</li>
    <li>خطأ القياس بالنقاط من مئة، والهامش المقترح خطأ قياس واحد. وما دون هدف الدقة يُنظر في إطالة جانبي المعرفة والمواقف فيه.</li>
  </ul>
);

// القائمة قد تطول مع كثرة القياسات، فتُعرض أوائلها والباقي بزر يسمي عدده
const FAIR_FIRST = 5;

function Side({ d }) {
  const [allFair, setAllFair] = useState(false);
  const e = d.evidence, fair = e && fairnessSay(e.fairness, d.items), dims = d.dimensions || [], pairs = d.correlations || [];
  return (
    <>
      <h2>ثبات كل إطار</h2>
      <ul className="msr-al">
        {dims.map((x) => {
          const [word, tone] = alphaNote(x.alpha);
          return <li key={x.dimension}><span>{DIM[x.dimension] || 'إطار'}<small data-tone={tone || undefined}>{word}، {completeAr(x.complete)}</small></span>{val(x.alpha) != null && <b><Num v={val(x.alpha)} /></b>}</li>;
        })}
      </ul>
      {!dims.length && <p className="stg-m">لم يصل ثبات الأطر.</p>}
      {pairs.length > 0 && (
        <section className="stg-sec">
          <h2>هل يختلف كل إطار عن غيره؟</h2>
          <ul className="msr-al">
            {pairs.map((c) => {
              const n = pairNote(c);
              return <li key={c.a + c.b}><span>{DIM[c.a] || 'إطار'} و{DIM[c.b] || 'إطار'}<small data-tone={n.tone || undefined}>{n.text}</small></span>{val(c.r) != null && <b><Num v={val(c.r)} /></b>}</li>;
            })}
          </ul>
          {pairs.some((c) => c.overlap) && <p className="stg-m">المتداخلان يقيسان قدرة متقاربة، فلا تفرّق المسارات بينهما فعلًا.</p>}
        </section>
      )}
      <section className="stg-sec msr-fair">
        {fair && <p>{fair.say}</p>}
        {fair?.rows.length > 0 && <ul>{fair.rows.slice(0, allFair ? undefined : FAIR_FIRST).map((x) => <li key={x.id} title={x.code || undefined}>{x.text}<small>{x.note}</small></li>)}</ul>}
        {fair?.rows.length > FAIR_FIRST && <button type="button" className="stg-act" aria-expanded={allFair} onClick={() => setAllFair(!allFair)}>{allFair ? 'اعرض أوائلها فقط' : `اعرض الباقي ${fair.rows.length - FAIR_FIRST}`}</button>}
        {e && formsSay(e.gates) && <p>{formsSay(e.gates)}</p>}
        <p>الأرقام استشارية ولا تدخل أي درجة.</p>
      </section>
    </>
  );
}

export default function ItemQuality({ instrumentId, tool = null, headRef = null, onBack }) {
  const [d, setD] = useState(null);
  const [view, setView] = useState('review');
  const [open, setOpen] = useState(null);
  const [again, setAgain] = useState(0);
  const [how, setHow] = useState(false);
  const howId = useId();
  const main = useRef(null);
  useEffect(() => {
    let live = true;
    setD(null); setOpen(null); setView('review');
    L('admin.item-analysis', { instrument_id: instrumentId }).then((r) => live && setD(r || { success: false }));
    return () => { live = false; };
  }, [instrumentId, again]);
  // بناء واحد في كل حال، فلا تفقد قائمة الأدوات تركيزها حين يصل الرد
  const more = (early) => <>{early && <p className="stg-sub">{early}</p>}{tool}</>;
  const head = { title: 'جودة الأسئلة', className: 'msr', headRef, back: onBack ? { label: 'أسئلة القياس', onClick: onBack } : undefined, more: more('') };
  if (!d) return <><Stage {...head} busy say="نقرأ إجابات القياس" /><StagePage><ul className="stg-rows" aria-hidden="true">{[0, 1, 2, 3].map((i) => <li key={i}><span className="sk" /></li>)}</ul></StagePage></>;
  const whole = d.success && Array.isArray(d.items);
  if (!whole) return <><Stage {...head} say={<>تعذّرت قراءة جودة الأسئلة</>} /><StagePage><LoadError message={d.success ? 'الرد وصل بلا أسئلة' : d.message} onRetry={() => setAgain((n) => n + 1)} /></StagePage></>;
  const s = qualitySay(d), only = view === 'review';
  const items = only ? d.items.filter((x) => flagsOf(x).length) : d.items;
  const start = () => {
    const id = d.items.find((x) => flagsOf(x).length).id;
    setView('review'); setOpen(id);
    requestAnimationFrame(() => { const b = main.current?.querySelector('[data-q] button'); b?.focus({ preventScroll: true }); b?.scrollIntoView?.({ block: 'center' }); });
  };
  return (
    <>
      <Stage {...head} say={<>{s.say}</>} sub={s.sub} more={more(s.early)} fig={d.items.some((x) => x.p != null && x.discrimination != null) && <Dots items={d.items} />}
        act={s.k > 0 && <button type="button" className="stg-go" onClick={start}>ابدأ بأولها</button>}
        tabs={[{ key: 'review', label: 'تحتاج مراجعة', n: s.k }, { key: 'all', label: 'كل الأسئلة', n: s.n }]} tabsLabel="ما يُعرض من الأسئلة" on={view} onTab={(v) => { setView(v); setOpen(null); }} />
      <StagePage className="msr-pg" side={<Side d={d} />} sideLabel="ثبات الأطر واختلافها">
        <div ref={main}>
          {items.length > 0 ? <ul className="msr-il" aria-label="جودة الأسئلة">{items.map((x) => <Item key={x.id} x={x} on={open === x.id} onOpen={() => setOpen(open === x.id ? null : x.id)} />)}</ul>
            : <p className="stg-m">{!only ? 'لا أسئلة تُحلَّل في هذه الأداة.' : s.early ? 'لا أسئلة تحتاج مراجعة الآن مما اكتملت إجاباته.' : 'لا أسئلة تحتاج مراجعة الآن.'}</p>}
        </div>
        <section className="stg-sec">
          <div className="stg-h"><h2>هل نصيب في المستوى؟</h2><button type="button" className="stg-act msr-how" aria-expanded={how} aria-controls={howId} onClick={() => setHow(!how)}>كيف يُحسب؟<Icon name="chevron" /></button></div>
          <How id={howId} hidden={!how} />
          {d.evidence ? <Evidence e={d.evidence} said={s.first} /> : <p className="stg-m">تعذّر حساب أدلة القياس الآن، وأرقام الأسئلة أعلاه كاملة.</p>}
        </section>
      </StagePage>
    </>
  );
}
