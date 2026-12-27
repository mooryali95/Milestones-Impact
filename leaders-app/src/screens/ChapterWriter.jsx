// ════════════════════════════════════════════════════════════════
// كتابة الفصل سؤالًا سؤالًا، ثم «هكذا يقرؤه مستشارك» (تصور «شكل يناسب كل صفحة»، المرحلة 3)
// ════════════════════════════════════════════════════════════════
// عرض وحده: الإجابات وحفظها والتقديم والحكم على الاكتمال في ModelView (Models.jsx)، والخانات نفسها (Field) بأنواعها وتنبيهاتها.
// ترتيب الشاشات وأسئلتها في chapter-steps.js، والإطار من calm.jsx، والأنماط في calm.css (.wr). لا يُمنع التالي: ما لم يُكتب يُذكر في مكانه من المعاينة.
import React, { useEffect, useId, useState } from 'react';
import { CalmHead, CalmScreen, WriteTop } from '../calm.jsx';
import { questionPos, rowCounts, rowGaps, rowLine, rowParts, rowQuestion, rowStarted, rowTitle, stepOf, unitOf } from '../chapter-steps.js';

const txt = (v) => String(v ?? '').trim();
const LIKELY = ['نادر', 'قليل', 'متوسط', 'مرجح', 'شبه مؤكد'];
const EFFECT = ['طفيف', 'محدود', 'متوسط', 'كبير', 'يوقف المبادرة'];
const scaleWords = (label) => (/احتمال/.test(label) ? LIKELY : /أثر/.test(label) ? EFFECT : null);
/** قيمة الدرجة كما تُقرأ: «3 (متوسط)»، وغير المعروف كما كُتب */
const scaleAr = (p, v) => { const w = scaleWords(p.label)?.[Number(v) - 1]; return w ? `${v} (${w})` : v; };

function Points({ p, value, onChange }) {
  const id = useId();
  const words = scaleWords(p.label);
  const n = Number(value) || 0;
  return (
    <div className="wr-part" role="radiogroup" aria-labelledby={id}>
      <span className="wr-l" id={id}>{p.label}: <b>{n ? words?.[n - 1] || `${n} من 5` : words ? `من ${words[0]} إلى ${words[4]}` : 'من 1 الأدنى إلى 5 الأعلى'}</b></span>
      <div className="wr-pts">{[1, 2, 3, 4, 5].map((k) => <label key={k}><input type="radio" name={id} checked={n === k} aria-label={words?.[k - 1] || String(k)} onChange={() => onChange(String(k))} className={k <= n ? 'y' : undefined} /></label>)}</div>
    </div>
  );
}
function Pick({ p, value, onChange }) {
  const id = useId();
  return (
    <div className="wr-part" role="radiogroup" aria-labelledby={id}>
      <span className="wr-l" id={id}>{p.label}</span>
      <div className="wr-pick">{p.pick.map((o) => <label key={o}><input type="radio" name={id} checked={value === o} onChange={() => onChange(o)} /><span>{o}</span></label>)}</div>
    </div>
  );
}

/** صف واحد من جدول: سؤاله أولًا، وبقية أجزائه تظهر حين يُكتب. cell: خانة الجدول نفسها (Cell في Models.jsx) */
export function RowFields({ f, r, labelId, cell, onPut, gaps }) {
  const { main, rest } = rowParts(f);
  const more = rowStarted(r) || !!gaps?.length;
  const val = (p) => txt(r[p.ci]);
  // ما كُتب قبل القوائم ولا يوافقها يبقى نصًا كما هو، والرمز يُملأ وحده فينزل إلى الآخر
  const free = (p) => val(p) && (p.pick ? !p.pick.includes(val(p)) : p.scale && !/^[1-5]$/.test(val(p)));
  const own = main.label !== unitOf(f);
  const auto = (p) => p.code && /^الرمز$/.test(txt(p.column));
  const list = [...rest.filter((p) => !auto(p)), ...rest.filter(auto)];
  const mainId = `${labelId}-m`;
  return (
    <div className="wr-row">
      <div className="wr-main" data-part={main.ci}>
        {own && <span className="wr-l" id={mainId}>{main.label}</span>}
        <textarea className="input" rows={2} aria-labelledby={own ? `${labelId} ${mainId}` : labelId} value={r[main.ci] || ''} onChange={(e) => onPut(main.ci, e.target.value)} />
      </div>
      {more && list.map((p) => (
        <div key={p.ci} data-part={p.ci} data-gap={gaps?.includes(p.ci) || undefined} className={p.kind === 'amount' || p.code ? 'wr-half' : undefined}>
          {p.pick && !free(p) ? <Pick p={p} value={val(p)} onChange={(v) => onPut(p.ci, v)} />
            : p.scale && !free(p) ? <Points p={p} value={val(p)} onChange={(v) => onPut(p.ci, v)} />
              : <div className="wr-part"><span className="wr-l" aria-hidden="true">{p.label}</span>{cell(p, p.label)}</div>}
        </div>
      ))}
    </div>
  );
}

/** المثال يُقرأ ولا يُنقل: موضوع الصف ثم بقية أجزائه في سطر، كما في المعاينة. وللنص جملته */
export function ExampleRead({ ex, f }) {
  if (!ex) return null;
  const rows = Array.isArray(ex.value) ? ex.value.filter(rowStarted).slice(0, 2) : null;
  return (
    <div className="wr-ex">
      <small>مثال من {ex.sector_title}{ex.initiative ? `: ${ex.initiative}` : ''}</small>
      {rows ? rows.map((r, k) => <div className="wr-item" key={k}><p><b>{rowTitle(f, r)}</b></p><p className="wr-meta">{rowMeta(f, r)}</p></div>) : <p>{String(ex.value)}</p>}
    </div>
  );
}
const rowMeta = (f, r) => rowParts(f).rest.filter((p) => txt(r[p.ci]) && !p.code).map((p) => `${p.label}: ${p.scale ? scaleAr(p, txt(r[p.ci])) : txt(r[p.ci])}`).join(' · ');

// سطر ما كُتب قبل هذا السؤال: يُقرأ ويُفتح للتعديل
const Said = ({ label, text, onEdit }) => (
  <button type="button" className="wr-said" onClick={onEdit}><span>{label ? <b>{label}: </b> : null}{text || 'لم يُكتب بعد'}</span><small>عدّل</small></button>
);

/** props: كل ما يلزم الشاشات من ModelView، بلا حالة مكررة */
export default function ChapterWriter({ m, steps, at, go, answers, order, uid, bits, above, below, input, scope, isFull, hasIssue, locked, status, back, state, stateText, retry,
  notes, notice, checks, reply, extras, intro, help, ask, onFull, onAddRow, onDropRow, onNext, end, cardErrs, readerAr, undo, preview, bound, onBlur }) {
  const [ex, setEx] = useState(false);
  const [warn, setWarn] = useState(false);
  const [older, setOlder] = useState(false);
  useEffect(() => { setEx(false); setWarn(false); setOlder(false); }, [at]);
  const i = Math.max(0, steps.findIndex((x) => x.id === at));
  const s = steps[i];
  const f = s.f;
  const { n, total } = questionPos(steps, s.id);
  const where = s.kind === 'end' ? null : s.kind === 'row' && s.n > 1 ? `${unitOf(f)} ${s.ri + 1} من ${s.n}` : s.kind === 'deep' ? null : s.deep ? `تعمّق ${n} من ${total}` : `السؤال ${n} من ${total}`;
  const jump = async (id) => { if ((await onNext()) !== false) go(id); };
  const rows = f?.type === 'table' && Array.isArray(answers[f.key]) ? answers[f.key] : [];
  const head = <WriteTop back={back} frac={s.kind === 'end' ? 1 : (i + 0.5) / steps.length} where={where && `${m.title_ar} · ${where}`} note={stateText} state={state} />;
  const tail = undo;
  const prevId = i > 0 ? steps[i - 1].id : null;
  const side = prevId ? { label: 'السابق', onClick: () => jump(prevId) } : null;
  const frame = (props, children) => <div className="wr" onBlur={onBlur} data-step={s.kind} data-field={f?.key}><CalmScreen at={s.id} look={s.kind === 'end' ? 'review' : 'write'} head={head} tail={tail} {...props}>{children}</CalmScreen></div>;

  if (s.kind === 'scope') {
    return frame({ side: null }, <>
      <CalmHead id={`${uid}-scope`}>ما نطاق مبادرتك؟</CalmHead>
      <p className="calm-soft">مشروع واحد، أو برنامج من مشاريع مترابطة، أو محفظة مبادرات. به تتحدد فصول وثيقتك، وتغيّره من ملفك لاحقًا.</p>
      {reply}{scope}
    </>);
  }
  if (s.kind === 'deep') {
    const left = steps.slice(0, i).filter((x, k, a) => x.f && x.f.required !== false && !isFull(x.f) && a.findIndex((y) => y.f?.key === x.f.key) === k).length;
    const more = new Set(steps.slice(i).filter((x) => x.f).map((x) => x.f.key)).size;
    return frame({ action: { label: 'راجع الفصل', onClick: () => jump('end') }, side }, <>
      <CalmHead>{left ? 'بقي من الأساس ما لم تكتبه' : 'اكتمل الأساس'}</CalmHead>
      <p className="calm-soft">{left ? 'تجده في المعاينة بمكانه.' : 'هذا يكفي لإنهاء الفصل.'} وبقيت أسئلة تعمّق وثيقتك إن شئت.</p>
      <button type="button" className="wr-link" onClick={() => jump(steps[i + 1].id)}>أكمل أسئلة التعمّق ({more})</button>
    </>);
  }
  if (s.kind === 'end') {
    const edit = (id) => (locked || !id ? null : () => jump(id));
    const blank = order.list.filter((x) => x.required === false && !x.bind && !filledAny(x, answers[x.key]));
    const todo = [...order.list.filter((x) => x.required !== false && !isFull(x)).map((x) => ({ key: x.key, label: x.label })), ...cardErrs.map((x) => ({ key: x.key, label: m.fields.find((y) => y.key === x.key)?.label || x.key, fix: true }))];
    // اسم المبادرة يُكتب في بطاقتها لا هنا: أول ما له شاشة هو التالي، وإن لم يبق إلا هو فالعودة إلى الوثيقة
    const next = todo.find((x) => stepOf(steps, x.key, answers));
    const action = locked || !todo.length ? end : next ? { label: next.fix ? 'أصلح ما بقي' : `اكتب ما بقي${todo.length > 1 ? ` (${todo.length})` : ''}`, onClick: () => jump(stepOf(steps, next.key, answers)) } : { label: `العودة إلى ${back.label}`, onClick: back.go };
    return frame({ action, side: end.done ? null : side }, <>
      <div className="wr-title"><small>{locked ? 'كما كتبته' : readerAr}</small><CalmHead>{m.title_ar}</CalmHead></div>
      {notice}{notes}
      <div className="wr-read" data-testid="chapter-preview">
        {order.list.filter((x) => !blank.includes(x) && !(x.bind && x.required === false && !txt(bound(x)) && !txt(answers[x.key]))).map((x) => {
          const v = x.bind && bound(x) ? bound(x) : answers[x.key];
          const errs = cardErrs.filter((e) => e.key === x.key);
          const list = x.type === 'table' ? (Array.isArray(v) ? v : []).map((r, ri) => ({ r, ri })).filter(({ r }) => rowStarted(r)) : null;
          const miss = x.required !== false && !isFull(x);
          const to = edit(stepOf(steps, x.key, answers));
          return (
            <section key={x.key} data-read={x.key}>
              <h3>{x.label}</h3>
              {list ? list.map(({ r, ri }) => (
                <div className="wr-item" key={ri}>
                  <p><b>{rowLine(x, r, ri)}</b></p>
                  <p className="wr-meta">{rowMeta(x, r)}</p>
                  {!locked && x.required !== false && !rowCounts(x, r) && <p className="wr-warn">ينقصه: {[rowParts(x).main, ...rowParts(x).rest].find((p) => p?.ci === (x.key_col || 0))?.label || 'الرمز'}.</p>}
                  {!locked && hasIssue(x, [r]) && <p className="wr-warn">فيه ما يحتاج مراجعة.</p>}
                  {!locked && <button type="button" className="wr-link" aria-label={`عدّل ${unitOf(x)} ${ri + 1}`} onClick={edit(`r:${x.key}:${ri}`)}>عدّل</button>}
                </div>
              )) : txt(v) ? <p className="wr-text">{v}</p> : null}
              {!locked && !list && hasIssue(x, answers[x.key]) && <p className="wr-warn">فيه ما يحتاج مراجعة.</p>}
              {errs.map((e, k) => <p key={k} className="wr-warn" data-testid="card-check-error">{e.text}</p>)}
              {locked && !list?.length && !txt(v) && <p className="wr-meta">لم يُكتب.</p>}
              {miss && !locked && <p className="wr-warn">{x.bind === 'initiative' ? 'اكتب اسم المبادرة في «بطاقة المبادرة» فيظهر هنا وفي كل فصول وثيقتك.' : x.bind === 'objective' ? 'اكتب «الهدف الأكبر» في «بطاقة المبادرة» فيظهر هنا.' : list?.length ? `كتبت ${list.filter(({ r }) => rowCounts(x, r)).length} من ${x.min_rows || 1}.` : txt(v) ? 'أقصر من أن يُفهم: اكتب جملة كاملة.' : 'لم تكتب بعد.'}</p>}
              {to && !(x.bind && bound(x)) && (miss || !list) && <button type="button" className="wr-link" aria-label={`${miss ? 'اكتب' : 'عدّل'}: ${x.label}`} onClick={to}>{miss ? list?.length ? `أضف ${unitOf(x)}` : 'اكتبها' : 'عدّل'}</button>}
            </section>
          );
        })}
      </div>
      {preview}{checks}
      {!locked && blank.length > 0 && <details><summary>اختياري لم تكتبه ({blank.length})</summary><ul className="wr-blank">{blank.map((x) => <li key={x.key}><button type="button" className="wr-link" onClick={edit(stepOf(steps, x.key, answers))}>{x.label}</button></li>)}</ul></details>}
      {extras}
      <p className="wr-links">{ask()}<button type="button" className="wr-link" onClick={onFull} data-write-full>الفصل كاملًا</button></p>
      {reply}
    </>);
  }

  // ── سؤال واحد: حقل، أو صف من جدول ──
  const b = bits(f);
  const row = s.kind === 'row' ? rows[s.ri] : null;
  const empty = s.kind === 'row' ? !rowStarted(row) : !txt(answers[f.key]);
  const qid = `${b.fid}-l`;
  const nextRow = s.kind === 'row' && steps[i + 1]?.f?.key === f.key;
  const last = steps[i + 1]?.kind === 'end' || steps[i + 1]?.kind === 'deep';
  const skipTo = () => steps.slice(i + 1).find((x) => x.f?.key !== f.key).id;
  const need = f.required !== false && !isFull(f);
  // ما بقي يُحسب كل مرة، فيزول التنبيه عن كل جزء حين يُكتب
  const gaps = s.kind === 'row' ? rowGaps(f, row) : need ? ['short'] : [];
  const shown = warn && !empty && gaps.length ? gaps : null;
  const forward = () => {
    if (empty) { jump(s.kind === 'row' ? skipTo() : steps[i + 1].id); return; }
    if (gaps.length && !warn) { setWarn(true); return; }
    jump(steps[i + 1].id);
  };
  const label = empty && need ? 'تخطَّ الآن' : nextRow && !rowStarted(rows[s.ri + 1]) && !empty ? 'احفظ وأضف التالي' : last ? 'راجع الفصل' : 'التالي';
  const past = steps.slice(0, i).filter((x) => (s.kind === 'row' ? x.f?.key === f.key && rowStarted(rows[x.ri]) : false));
  const before = s.kind === 'field' && steps[i - 1]?.kind === 'field' && txt(answers[steps[i - 1].f.key]) ? steps[i - 1] : null;
  const note = shown ? (shown[0] === 'short' ? 'أقصر من أن يُفهم: اكتب جملة كاملة، أو اضغط مرة أخرى لتتابع.' : `بقي: ${shown.map((p) => p.label).join('، ')}. أكملها، أو اضغط مرة أخرى لتتابع.`) : null;
  const helpNode = help(f, b);
  return frame({ note, action: { label, onClick: forward, quiet: empty && need }, side }, <>
    {i === 0 && intro}
    {before && <Said label={before.f.label} text={txt(answers[before.f.key])} onEdit={() => jump(before.id)} />}
    {past.length > 0 && (
      <div className="wr-past">
        {past.length > 2 && !older && <button type="button" className="wr-link" onClick={() => setOlder(true)}>ما كتبته قبله ({past.length - 2})</button>}
        {(older ? past : past.slice(-2)).map((x) => <Said key={x.id} text={rowLine(f, rows[x.ri], x.ri)} onEdit={() => jump(x.id)} />)}
      </div>
    )}
    <CalmHead id={qid}>{b.single && s.kind === 'field' ? <label htmlFor={b.fid}>{f.label}</label> : s.kind === 'row' && s.n > 1 ? rowQuestion(f, s.ri) : f.label}{f.required === false && <small className="wr-opt">{b.sendReq ? 'يلزم عند الإرسال' : 'اختياري'}</small>}</CalmHead>
    {status(f)}
    {s.kind === 'row' && s.ri === 0 && s.n > 1 && <p className="calm-soft">{f.label}</p>}
    {above(f, b)}
    {input(f, b, s.kind === 'row' ? { row: s.ri, gaps: shown?.map((p) => p.ci) || null } : {})}
    {b.line && (s.kind !== 'row' || s.ri === 0) && <p className="calm-soft" id={`${b.fid}-d`}>{b.line}</p>}
    {cardErrs.length > 0 && b.cc.map((x, k) => <p key={k} className="wr-warn">{x.text}</p>)}
    {below(f, b)}
    <div className="wr-links">
      {helpNode && <button type="button" className="wr-link" aria-expanded={ex} aria-controls={`${b.fid}-ex`} onClick={() => setEx(!ex)}>{ex ? 'أخفِ المثال' : 'مثال'}</button>}
      {ask(f)}
      {s.kind === 'row' && !nextRow && rowStarted(row) && <button type="button" className="wr-link" onClick={() => onAddRow(f, s.ri + 1)}>أضف {unitOf(f)}</button>}
      {s.kind === 'row' && rows.length > 1 && rowStarted(row) && <button type="button" className="wr-link" aria-label={`احذف ${unitOf(f)} ${s.ri + 1}`} onClick={() => onDropRow(f, s.ri)}>احذفه</button>}
      <button type="button" className="wr-link" onClick={onFull} data-write-full>الفصل كاملًا</button>
    </div>
    {helpNode && ex && <div id={`${b.fid}-ex`} className="wr-help">{helpNode}</div>}
    {reply}
    {retry}
  </>);
}

const filledAny = (f, v) => (Array.isArray(v) ? v.some(rowStarted) : !!txt(v));
