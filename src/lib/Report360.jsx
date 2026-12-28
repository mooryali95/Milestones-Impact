// ════════════════════════════════════════════════════════════════
// تقرير 360 للتطوير: مكوّن عرض واحد للمشارك (بعد التسليم) والمستشار (قبل الجلسة) والإدارة (للدعم الفني)
// ════════════════════════════════════════════════════════════════
// (تصور 2026-11-11، اعتمده المالك) البيانات من feedbackReport في feedback360.js وحدها، عبر f360.report
// أو xp.f360-report أو admin.f360-report، فالأرقام والإخفاء محسوبان هناك. هنا العرض وحده: الذات مقابل كل
// مجموعة بلغت الحد، والقوة الخفية والنقطة العمياء، والأعلى والأدنى، والملاحظات حرفية بلا نسبة. لا ترتيب بين المشاركين.
// النافذة (Report360Panel) للمستشار والإدارة؛ سلوكها (التركيز وحبسه وEsc) من غلاف كل تطبيق كما في AnswersPanel.
import React from 'react';
import { createPortal } from 'react-dom';
import { DIM_AR, FEEDBACK_OPEN_AR } from '../../supabase/functions/leaders-api/labels.js';
import { SPREAD_AR } from '../../supabase/functions/leaders-api/feedback360.js';
import './answers-panel.css';
import './report360.css';

const WAVE_AR = { t1: 'الموجة الأولى', t2: 'الموجة الثانية' };
const fmt = (v) => (v == null ? '—' : Number(v).toFixed(1));

function Cell({ c }) {
  return c ? <td>{fmt(c.avg)}</td> : <td className="r3-hid" title="دون حد الإخفاء">—</td>;
}

function Lines({ title, hint, list, mark }) {
  if (!list?.length) return null;
  return (
    <section className="r3-sec" aria-label={title}>
      <h3>{mark} {title}</h3>
      <p className="r3-muted">{hint}</p>
      <ul>
        {list.map((x) => (
          <li key={x.id}><span>{x.text}</span> <b className="r3-num">{x.self == null ? '' : `أنت ${fmt(x.self)} · `}الآخرون {fmt(x.others)}</b>{x.spread ? <small className="r3-muted"> · {SPREAD_AR[x.spread.key]}</small> : null}</li>
        ))}
      </ul>
    </section>
  );
}

// ── تقرير المشارك (تصور «شكل يناسب كل صفحة»): ما يهمه أولًا، والمقارنة أسطر تُقرأ لا جدول يُمرَّر، وطريقة الحساب مطوية ──
const MINE = { manager: 'مديرك', peer: 'زملاؤك', report: 'فريقك', all: 'الجميع' };
const short = (v) => String(Number(Number(v).toFixed(1)));
const nameOf = (c) => MINE[c.key] || c.label_ar;

function Beside({ self, cells, cols }) {
  return (
    <p className="r3-beside">
      {self != null && <span className="me">أنت <b>{short(self)}</b></span>}
      {cols.filter((c) => cells[c.key]).map((c) => <span key={c.key}>{nameOf(c)} <b>{short(cells[c.key].avg)}</b></span>)}
    </p>
  );
}

function Says({ title, hint, list }) {
  if (!list?.length) return null;
  return (
    <section className="r3-sec" aria-label={title}>
      <h2>{title}</h2>
      {hint && <p className="r3-muted">{hint}</p>}
      <ul className="r3-says">
        {list.map((x) => (
          <li key={x.id}>{x.text}
            <p className="r3-beside">{x.self != null && <span className="me">أنت <b>{short(x.self)}</b></span>}<span>الآخرون <b>{short(x.others)}</b></span>{x.spread ? <span className="r3-muted">{SPREAD_AR[x.spread.key]}</span> : null}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

function MyReport({ r }) {
  const cols = r.columns;
  const joined = cols.find((c) => c.joined);
  return (
    <div className="r3 r3-mine">
      {(r.strengths?.length > 0 || r.blind?.length > 0) && <p className="r3-muted" role="note">فروق التقدير مادة للنقاش مع مستشارك، لا نتيجة مؤكدة.</p>}
      <Says title="قوة قد لا تراها" hint={`قدّرك الآخرون أعلى مما قدّرت نفسك بـ${r.gap_points} فأكثر`} list={r.strengths} />
      <Says title="نقطة عمياء محتملة" hint={`قدّرت نفسك أعلى من الآخرين بـ${r.gap_points} فأكثر`} list={r.blind} />
      <Says title="الأعلى عند الآخرين" list={r.top} />
      <Says title="الأدنى عند الآخرين" list={r.bottom} />
      <section className="r3-sec" aria-label="أنت والآخرون">
        <h2>أنت والآخرون</h2>
        <p className="r3-muted">من 1 «{r.scale[0]}» إلى 5 «{r.scale[4]}»{joined ? `. ورقم «${nameOf(joined)}» قد يضم مجموعة أصغر.` : ''}</p>
        <ul className="r3-says">
          {r.dims.map((d) => (
            <li key={d.dimension}><b>{DIM_AR[d.dimension] || d.dimension}</b>
              <Beside self={d.self} cells={d.cells} cols={cols} />
              {d.prev && <p className="r3-muted">في الموجة الأولى:{d.prev.self == null ? '' : ` أنت ${short(d.prev.self)}`}{d.prev.all == null ? '' : ` · الجميع ${short(d.prev.all)}`}</p>}
            </li>
          ))}
        </ul>
        <details>
          <summary>كل العبارات<small>{r.items.length}</small></summary>
          <ul className="r3-says">
            {r.items.map((it) => <li key={it.id}>{it.text}<Beside self={it.self} cells={it.cells} cols={cols} /></li>)}
          </ul>
        </details>
      </section>
      <section className="r3-sec" aria-label="ما قالوه">
        <h2>ما قالوه</h2>
        {Object.entries(FEEDBACK_OPEN_AR).map(([k, q]) => (
          <div key={k}>
            <h3>{q}</h3>
            {r.comments[k]?.length ? <ul className="r3-quotes">{r.comments[k].map((t, i) => <li key={i}>«{t}»</li>)}</ul> : <p className="r3-muted">لا ملاحظات.</p>}
          </div>
        ))}
      </section>
      <details>
        <summary>كيف تقرأ هذا التقرير؟</summary>
        <p>تقدير مديرك يظهر باسم دوره. وأما غيره فلا نعرض كم أرسل ولا من أرسل، حفظًا لسرية من قدّروك، والمجموعة الصغيرة تُضم إلى غيرها فلا يظهر تقدير أحد منهم وحده.</p>
        <p>المجموعة التي لا تظهر في سطر لم يقدّره منها عدد كافٍ، وقد لا تدخل في رقم «الجميع» و«الآخرون» فيه.</p>
        {r.dims.some((d) => d.prev) && <p>رقم الإطار من العبارات الظاهرة في كل موجة، فقد يتغير بتغيرها.</p>}
        <p>الفرق بين المجموعات معلومة لا خطأ: كل مجموعة ترى جانبًا من عملك. ولا ترتيب بينك وبين غيرك.</p>
        <p>الملاحظات حرفية، بترتيب ثابت لا يتبع الإرسال، وبلا نسبة إلى أحد.</p>
        <p>التقرير للتطوير وحده: لا يدخل التقييم الختامي ولا الشهادة ولا ما تراه الجهة عن الفرد.</p>
      </details>
    </div>
  );
}

export default function Report360({ data, audience = 'participant' }) {
  const r = data?.report;
  if (!r) return null;
  if (audience === 'participant') return r.releasable ? <MyReport r={r} /> : (
    <div className="r3"><p className="r3-note" role="status">لم يصل عدد كافٍ من التقديرات من غير مديرك لإصدار تقرير يحفظ سرية من قدّروك. لا تقرير لهذه الموجة.</p></div>
  );
  const head = (
    <p className="r3-muted">{WAVE_AR[data.cycle?.wave] || ''}{data.participant ? ` · ${data.participant}` : ''} · دُعي {r.response.invited} وأرسل {r.response.submitted}</p>
  );
  if (!r.releasable) {
    return (
      <div className="r3">
        {head}
        <p className="r3-note" role="status">لم يصل عدد كافٍ من التقديرات من غير المدير المباشر لإصدار تقرير يحفظ إخفاء المقيّمين (ينقص {r.need}). لا تقرير لهذه الموجة.</p>
      </div>
    );
  }
  const cols = r.columns;
  return (
    <div className="r3">
      {head}
      <p className="r3-muted">{cols.filter((c) => c.key !== 'all').map((c) => `${c.label_ar} ${c.n}`).join(' · ')}{cols.some((c) => c.merged) ? ` · ضُمّ «${cols.flatMap((c) => c.merged || []).join('، ')}» لأنه دون حد الإخفاء` : ''}</p>
      <section className="r3-sec" aria-label="الأطر الثلاثة">
        <h3>الأطر الثلاثة</h3>
        <div className="r3-scroll">
          <table className="r3-table">
            <thead><tr><th scope="col">الإطار</th><th scope="col">الذات</th>{cols.map((c) => <th scope="col" key={c.key}>{c.label_ar}</th>)}</tr></thead>
            <tbody>
              {r.dims.map((d) => (
                <tr key={d.dimension}>
                  <th scope="row">{DIM_AR[d.dimension] || d.dimension}{d.prev ? <small className="r3-muted"> (الأولى: {fmt(d.prev.self)} · {fmt(d.prev.all)})</small> : null}</th>
                  <td>{fmt(d.self)}</td>
                  {cols.map((c) => <Cell key={c.key} c={d.cells[c.key]} />)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="r3-muted small">1 = {r.scale[0]} … 5 = {r.scale[4]}. لا ترتيب بينك وبين غيرك، والفرق بين المجموعات معلومة لا خطأ: كل مجموعة ترى جانبًا من عملك.</p>
        <p className="r3-muted small">الخلية «—» لم يقدّرها عدد كافٍ من المجموعة، وقد لا تدخل تقديراتها في «كل المقيّمين» ولا في الفروق والتباين والأعلى والأدنى. ورقم الإطار من عباراته الظاهرة وحدها.</p>
      </section>
      {r.gap_firm === false && (r.strengths?.length > 0 || r.blind?.length > 0) && (
        <p className="r3-muted small" role="note">عدد المقيّمين دون {r.gap_firm_min}، ففروق التقدير أدناه مادة للنقاش مع مستشارك لا نتيجة مؤكدة.</p>
      )}
      <Lines mark="◆" title={r.gap_firm === false ? 'فرق يستحق النقاش: الآخرون أعلى' : 'قوة قد لا تراها'} hint={`الآخرون أعلى من تقديرك بـ${r.gap_points} فأكثر`} list={r.strengths} />
      <Lines mark="▲" title={r.gap_firm === false ? 'فرق يستحق النقاش: تقديرك أعلى' : 'نقطة عمياء محتملة'} hint={`تقديرك أعلى من الآخرين بـ${r.gap_points} فأكثر`} list={r.blind} />
      <div className="r3-two">
        <Lines mark="↑" title="الأعلى عند الآخرين" hint="أعلى ثلاث عبارات عند كل المقيّمين" list={r.top} />
        <Lines mark="↓" title="الأدنى عند الآخرين" hint="أدنى ثلاث عبارات عند كل المقيّمين" list={r.bottom} />
      </div>
      <details className="r3-sec">
        <summary>كل العبارات</summary>
        <div className="r3-scroll">
          <table className="r3-table">
            <thead><tr><th scope="col">العبارة</th><th scope="col">الذات</th>{cols.map((c) => <th scope="col" key={c.key}>{c.label_ar}</th>)}<th scope="col">لا أستطيع الحكم</th></tr></thead>
            <tbody>
              {r.items.map((it) => (
                <tr key={it.id}><th scope="row">{it.text}</th><td>{fmt(it.self)}</td>{cols.map((c) => <Cell key={c.key} c={it.cells[c.key]} />)}<td>{it.na || ''}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      <section className="r3-sec" aria-label="ما قالوه">
        <h3>ما قالوه</h3>
        <p className="r3-muted">حرفيًا، بترتيب ثابت لا يتبع الإرسال، وبلا نسبة إلى أحد.</p>
        {Object.entries(FEEDBACK_OPEN_AR).map(([k, q]) => (
          <div key={k}>
            <h4>{q}</h4>
            {r.comments[k]?.length ? <ul className="r3-quotes">{r.comments[k].map((t, i) => <li key={i}>«{t}»</li>)}</ul> : <p className="r3-muted">لا ملاحظات.</p>}
          </div>
        ))}
      </section>
      <p className="r3-muted small">للتطوير وحده: لا يدخل التقييم الختامي ولا الشهادة ولا ما تراه الجهة عن الفرد.</p>
    </div>
  );
}

// نافذة جانبية للمستشار والإدارة: الرأس والإغلاق والجسم، وأزرار الغلاف (التسليم أو الحجب) في children
export function Report360Panel({ boxRef, title, data, error, onClose, children }) {
  return createPortal(
    <div className="ap-ov" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <aside ref={boxRef} className="ap" role="dialog" aria-modal="true" aria-labelledby="r3-title" tabIndex={-1}>
        <header className="ap-head">
          <h2 id="r3-title">{title}</h2>
          <button type="button" className="ap-x" aria-label="إغلاق" onClick={onClose}>✕</button>
        </header>
        <div className="ap-body">
          {error ? <p className="ap-err" role="alert">{error}</p> : !data ? <p className="ap-muted" role="status">جارٍ التحميل…</p> : <Report360 data={data} audience="advisor" />}
          {children}
        </div>
      </aside>
    </div>,
    document.body,
  );
}
