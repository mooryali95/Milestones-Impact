// ════════════════════════════════════════════════════════════════
// المستويات والتسكين: تجربة المعيار على مقياسه، ثم المعيار في ثلاث مجموعات، ثم معنى كل مستوى (الصورة التي اعتمدها المالك 2026-12-27)
// ════════════════════════════════════════════════════════════════
// تقرأ من admin.catalog، وتكتب عبر admin.save ثم تعيد تحميل الكتالوج
import React, { useEffect, useRef, useState } from 'react';
import { DIM, DIMS, L, LVL, placementLockAr, withRunningReason } from '../leaders.js';
import { CELL_FIELDS, LVLS, MODEL_DEFAULT } from '../methodology.js';
import { LoadError, useUI } from '../ui.jsx';
import { useLeaveGuard } from '../leave-guard.js';
import { Stage, StagePage } from '../Stage.jsx';
import { clearErrors, firstBad, isDirty, limitsOf, MODEL_GROUPS, modelErrors, ruleSay, sameTrial, savedModel, trial, TRIAL, TRIAL_START, weightShares } from '../levels-view.js';
import { save, useEditor } from './methodology-kit.jsx';
import '../levels.css';

const NAME = 'المستويات والتسكين';
const typedValue = (e) => (e.target.value === '' ? '' : Number(e.target.value));
// بعد الحفظ يُركَّب القسم من جديد بالكتالوج الواصل، فيعود التركيز إلى سطر الحفظ بدل أن يضيع مع زره
const REFOCUS_MS = 5000;
let savedAt = 0;

/** المقياس بحدوده الحالية، وفوقه الناتج وتحته ما يفسره. r: ناتج trial، أو null حين تغيّرت الأرقام بعده */
function Scale({ r, n, limits }) {
  const { top } = limits, mid = Math.min(limits.mid, top), ok = r && !r.error;
  return (
    <div className="lv-sc" style={ok ? { '--v': `${r.composite}%` } : undefined}>
      <div role="status" className="lv-out">
        {ok ? <React.Fragment key={n}>
          <p className={`lv-res${r.composite > 60 ? ' is-far' : ''}`}><span className="sr-only">المؤشر المركّب </span><b>{r.composite}</b> <span className="sr-only">والمستوى </span>{r.label}</p>
          <p className="lv-why">{r.why}</p>
          {r.flags.map((x) => <p key={x} className="lv-flag">تنبيه: {x}</p>)}
        </React.Fragment> : <p className="lv-why">{r ? r.error : 'تغيّرت الأرقام، فاحسب من جديد'}</p>}
      </div>
      <p className="sr-only">المقياس من 100: {LVL.beginner} دون {mid}، و{LVL.intermediate} من {mid}، و{LVL.advanced} من {top}</p>
      <div className="lv-bar" aria-hidden="true">
        <i style={{ width: `${mid}%` }} /><i style={{ width: `${top - mid}%` }} /><i style={{ width: `${100 - top}%` }} />
        {ok && <u />}
      </div>
      <div className="lv-ax" aria-hidden="true" style={{ '--a': `${mid}fr`, '--b': `${top - mid}fr`, '--c': `${100 - top}fr` }}>
        <span>{LVL.beginner}</span><span><b>{mid}</b> {LVL.intermediate}</span><span><b>{top}</b> {LVL.advanced}</span>
      </div>
    </div>
  );
}

/** جرّب نتيجة على المعيار المكتوب الآن، ولو لم يُحفظ */
function Try({ m, kept, dirty }) {
  const [p, setP] = useState(TRIAL_START);
  const [done, setDone] = useState(() => ({ p, m, r: trial(p, m), n: 0 }));
  const fresh = sameTrial([done.p, done.m], [p, m]);
  const calc = (e) => { e.preventDefault(); setDone({ p, m, r: trial(p, m), n: done.n + 1 }); };
  return (
    <form className="lv-try" noValidate onSubmit={calc} aria-labelledby="lv-try-h">
      <h3 id="lv-try-h">جرّب المعيار على نتيجة{dirty && <small>بالأرقام المكتوبة الآن، قبل حفظها</small>}</h3>
      <div className="lv-in">
        {TRIAL.map(([k, l]) => (
          <label key={k}><span>{l}</span>
            <input type="number" min="0" max="100" inputMode="decimal" aria-label={`${l} بالمئة`} value={p[k]} onChange={(e) => setP({ ...p, [k]: typedValue(e) })} /></label>
        ))}
        <button type="submit" className={dirty ? 'stg-go2' : 'stg-go'}>احسب</button>
      </div>
      <Scale r={fresh ? done.r : null} n={done.n} limits={limitsOf(m, kept)} />
    </form>
  );
}

function Field({ f, value, error, busy, canWrite, onType }) {
  const id = (p) => `lv-${p}-${f.k}`;
  const said = [error && id('err'), f.hint && id('hint')].filter(Boolean).join(' ') || undefined;
  const text = <span>{f.label}{f.hint && <small id={id('hint')}>{f.hint}</small>}</span>;
  if (!canWrite) return <p className="lv-f">{text}<b>{value}</b></p>;
  return (
    <>
      <label className="lv-f">{text}
        <input type="number" name={f.k} min="0" max={f.range[1]} step="1" inputMode="decimal" value={value} readOnly={busy} aria-label={f.name}
          aria-invalid={error ? 'true' : undefined} aria-describedby={said} onChange={onType} /></label>
      {error && <p className="lv-err stg-late" id={id('err')} role="alert">{error}</p>}
    </>
  );
}

/** الأوزان بنسبها من مجموعها، أيًا كان المجموع */
function Shares({ m }) {
  const { sum, list, whole } = weightShares(m);
  if (!sum) return null;
  return (
    <>
      <span className="lv-w" aria-hidden="true">{list.filter((x) => x.w > 0).map((x) => <i key={x.k} data-k={x.k} style={{ flexGrow: x.w }} />)}</span>
      {whole && <p className="sr-only">نصيب كل جانب من المؤشر: {list.map((x) => `${x.label} ${x.pct}٪`).join('، ')}</p>}
      {whole && sum !== 100 && <p className="stg-note">مجموعها {sum}، فيُحسب كل وزن بنسبته منه</p>}
    </>
  );
}

function How({ id }) {
  return (
    <div id={id} className="lv-how">
      <p>لكل إطار مؤشر من 100، هو المتوسط الموزون لجوانبه الثلاثة. يُمنح المستوى بالمؤشر، بشرط ألا تقل المعرفة ولا المواقف عن الحد الأدنى، فلا تُخفي قوة جانب فجوة في آخر.</p>
      <p>الممارسة تقدير ذاتي يميل للتضخم، فليست شرطًا للمستوى، ويظهر تنبيه إن قلّت. ويُختار الحد الأدنى للمتوسط فوق نسبة التخمين 25٪.</p>
      <p>الحالة الحدّية تظهر لك لتحسمها بحكمك. ويسري التعديل على القياسات القادمة، ويظهر مقترحه فورًا في صفحة كل مشارك.</p>
      <p>أرقام التجربة عند فتح الصفحة مثال من نتيجة حقيقية.</p>
    </div>
  );
}

// ══ معيار التسكين وتجربته ══
function PlacementModel({ model, running, reload, canWrite, children }) {
  const { toast, prompt, confirm } = useUI();
  const [m, setM] = useState(model);
  // المحفوظ للمقارنة: يتقدم مع الحفظ الناجح، فلا يُسأل من غادر قبل وصول الكتالوج الجديد
  const [kept, setKept] = useState(m);
  const dirty = isDirty(m, kept);
  useLeaveGuard(dirty, confirm, 'في معيار التسكين');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [how, setHow] = useState(false);
  const fields = useRef(null), line = useRef(null);
  useEffect(() => {
    // ولا يُنتزع ممن انتقل إلى غيره في أثناء القراءة
    if (Date.now() - savedAt < REFOCUS_MS && (!document.activeElement || document.activeElement === document.body)) line.current?.focus({ preventScroll: true });
    savedAt = 0;
  }, []);
  const store = async () => {
    if (busy) return;
    const bad = modelErrors(m), first = firstBad(bad);
    setErrors(bad);
    if (first) { fields.current?.querySelector(`[name="${first}"]`)?.focus(); return; }
    const row = { id: 1, ...Object.fromEntries(Object.keys(MODEL_DEFAULT).map((k) => [k, Number(m[k])])) };
    setBusy(true);
    const r = await withRunningReason((extra) => L('admin.save', { entity: 'placement_model', row, ...extra }), prompt);
    if (!r.success) setBusy(false);
    if (r.cancelled) return;
    toast(r.success ? 'حُفظ معيار التسكين. يسري على القياسات القادمة ويظهر مقترحه لكل مشارك' : r.message, !r.success && 'error');
    if (!r.success) return;
    savedAt = Date.now(); setKept(m); line.current?.focus({ preventScroll: true });
    // الحقول تبقى مقفلة حتى يصل الكتالوج: وصوله يعيد بناء القسم، فما يُكتب قبله يضيع بلا تنبيه
    await reload();
    setBusy(false);
  };
  const { line: say, sub } = ruleSay(kept);
  return (
    <>
      <Stage title={NAME} id="lv-h" className="lv" say={say} sub={sub} fig={<Try m={m} kept={kept} dirty={dirty} />} />
      <StagePage className="lv-pg">
        <div className="stg-h"><h2>المعيار</h2>
          <button type="button" className="stg-act lv-q" aria-expanded={how} aria-controls={how ? 'lv-how' : undefined} onClick={() => setHow(!how)}>كيف يُحسب؟</button></div>
        {how && <How id="lv-how" />}
        <div className="lv-cols" ref={fields}>
          {MODEL_GROUPS.map((g) => (
            <section key={g.key} aria-labelledby={`lv-g-${g.key}`}>
              <h3 id={`lv-g-${g.key}`}>{g.title}</h3>
              {g.fields.map((f) => <Field key={f.k} f={f} value={m[f.k] ?? ''} error={errors[f.k]} busy={busy} canWrite={canWrite}
                onType={(e) => { setErrors(clearErrors(errors, f.k)); setM({ ...m, [f.k]: typedValue(e) }); }} />)}
              {g.key === 'weights' && <Shares m={m} />}
            </section>
          ))}
        </div>
        {(canWrite || running) && <div className="lv-save">
          {canWrite && dirty && <button type="button" className="stg-go" aria-busy={busy || undefined} onClick={store}>{busy ? 'لحظة…' : 'احفظ المعيار'}</button>}
          <div ref={line} tabIndex={-1}>
            {canWrite && <p className="stg-m">{dirty ? 'تعديلات لم تُحفظ' : 'لا تعديل بعد'}</p>}
            {running && <p className="stg-m" role="note">{placementLockAr(running)}</p>}
          </div>
        </div>}
        {children}
      </StagePage>
    </>
  );
}

// ══ معنى كل مستوى في كل إطار ══
/** عمود لكل إطار، فيُقرأ الإطار متصلًا بلوحة المفاتيح وعلى الهاتف. والعنوان يفتح النموذج لمن يملك التحرير.
    reload غائب: زر إعادة القراءة في الصدر من قبل، فلا يتكرر هنا */
function Meanings({ cells, canWrite, onEdit, reload }) {
  const cell = (d, l) => cells.find((c) => c.dimension === d && c.level === l) || {};
  return (
    <section className="stg-sec" aria-labelledby="lv-mx-h">
      <div className="stg-h"><h2 id="lv-mx-h">ماذا يعني كل مستوى</h2><span className="stg-m">للفريق والخبير، ولا يراه المشارك</span></div>
      {!Array.isArray(cells) ? <LoadError message="لم تصل معاني المستويات" onRetry={reload} /> : <>
        <div className="lv-mx">
          <div className="lv-lv" aria-hidden="true"><i />{LVLS.map((l) => <p key={l}>{LVL[l]}</p>)}</div>
          {DIMS.map((d) => (
            <section key={d} aria-labelledby={`lv-d-${d}`}>
              <h3 id={`lv-d-${d}`}>{DIM[d]}</h3>
              {LVLS.map((l) => {
                const c = cell(d, l), title = c.path_title_ar || 'بلا عنوان مسار';
                return (
                  <div key={l} className="lv-cell" data-empty={!c.path_title_ar || undefined}>
                    <small>{LVL[l]}</small>
                    {canWrite ? <button type="button" aria-label={`${title}، ${DIM[d]}، ${LVL[l]}`} onClick={() => onEdit(d, l, c)}>{title}</button> : <b>{title}</b>}
                    <p>{c.description_ar || 'بلا وصف بعد'}</p>
                  </div>
                );
              })}
            </section>
          ))}
        </div>
        {/* لا تصل المشارك: mePayload يرسل الخلايا للإدارة والخبير وحدهما (التدقيق 2026-11-11، admin-program-7) */}
        <p className="stg-note">يرى الخبير العنوان وحده في ملف المشارك، والوصف مرجع للفريق هنا. ويرى المشارك مستواه العام وملف تعريف مساره.</p>
      </>}
    </section>
  );
}

export function Levels({ catalog, reload, canWrite }) {
  const [edit, editor] = useEditor(reload);
  const model = savedModel(catalog);
  const meanings = <Meanings cells={catalog.grid_cells} canWrite={canWrite} reload={model ? reload : null}
    onEdit={(d, l, c) => edit({ title: `${DIM[d]}، ${LVL[l]}`, fields: CELL_FIELDS, values: c, onSave: save('grid_cells', { dimension: d, level: l }) })} />;
  return (
    <>
      {/* ما لم يصل لا يُعرض افتراضيًا كأنه المحفوظ، ولا يُحفظ فوقه */}
      {model ? <PlacementModel model={model} running={catalog.running_cohort} reload={reload} canWrite={canWrite}>{meanings}</PlacementModel>
        : <>
          <Stage title={NAME} id="lv-h" className="lv" low say="لم يصل معيار التسكين" sub="فلا يُعرض ولا يُعدَّل حتى يصل" act={<button type="button" className="stg-go" onClick={() => reload()}>أعد القراءة</button>} />
          <StagePage className="lv-pg is-bare">{meanings}</StagePage>
        </>}
      {editor}
    </>
  );
}
