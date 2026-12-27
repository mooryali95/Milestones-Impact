// ════════════════════════════════════════════════════════════════
// المنهجية: الرحلة والمتطلبات، وأسئلة القياس، والمستويات ومعيار التسكين
// ════════════════════════════════════════════════════════════════
// كلها تقرأ من admin.catalog وتكتب عبر admin.save / admin.delete / admin.reorder.
// ما يُحرَّر هنا يظهر للمشارك مباشرة، فكل حفظ يعيد تحميل الكتالوج.
import React, { useEffect, useRef, useState } from 'react';
import { DIM, DIMS, L, LVL, placementLockAr, withRunningReason } from '../leaders.js';
import { CELL_FIELDS, INST_FIELDS, LVLS, MODEL_DEFAULT, QUESTIONS_LOCK_AR, Q_SAFE, TIER, evaluate, reorderIds } from '../methodology.js';
import ItemQuality from './ItemQuality.jsx';
import { Move, useUI } from '../ui.jsx';
import { keepSpot, saveQueue } from '../review-queue.js';
import { readQuery, writeQuery } from '../route.js';
import { useLeaveGuard } from '../leave-guard.js';
import { KeyRow, markDir, save, SPOT_SCOPE, useEditor, useSpot } from './methodology-kit.jsx';

// النقل بمكون Move المشترك (ui.jsx، المرحلة 18): هدف 32px وtitle يسمي ما يُنقل، وإعلان الموضع الجديد، ولمن يملك canWrite فقط.
// Alt مع الأسهم على الصف (KeyRow وmoveKeys)، ويُحفظ الترتيب بـsaveQueue والموضع بـkeepSpot فلا يقفز التمرير بعد إعادة التحميل
function RowMove({ catalog, entity, id, name, reload, canWrite, keysRef }) {
  const { toast } = useUI();
  const ids0 = reorderIds(catalog[entity], entity, id, 0) || [];
  const i = ids0.indexOf(id);
  const onMove = async (dir) => {
    const ids = reorderIds(catalog[entity], entity, id, dir);
    if (!ids) return null;
    const r = await L('admin.reorder', { entity, ids, program_id: catalog.program_id });
    if (!r.success) { toast(r.message, 'error'); return null; }
    saveQueue(ids, name, { scope: 'method' });
    keepSpot(typeof window === 'undefined' ? 0 : window.scrollY, id, SPOT_SCOPE);
    markDir(dir);
    reload();
    return ids.indexOf(id) + 1;
  };
  return <Move name={name} onMove={onMove} canWrite={canWrite} first={i === 0} last={i === ids0.length - 1} total={ids0.length} keysRef={keysRef} />;
}

// ══ الرحلة والمتطلبات ══ صفحتها في ProgramJourney.jsx
export { Journey } from './ProgramJourney.jsx';

// ══ أسئلة القياس ══
// الأسئلة مجمعة بالجانب، والجانب الذي لا سؤال له في الأداة لا يظهر: «انتقال التعلم» للبعدي وحده، فكان عنوانه يظهر فارغًا في القبلي
export const tierGroups = (qs) => Object.entries(TIER).map(([t, title]) => ({ t, title, qs: qs.filter((q) => q.tier === t) })).filter((g) => g.qs.length);

export function Assessment({ catalog, reload, canWrite }) {
  const [edit, editor] = useEditor(reload);
  useSpot(catalog);
  const insts = [...catalog.instruments].sort((a, b) => (a.kind + b.version).localeCompare(b.kind + a.version));
  // الأداة والإطار و«جودة الأسئلة» في العنوان، فالتحديث والرجوع والرابط المنسوخ تعود إلى المكان نفسه
  const [asked] = useState(() => new URLSearchParams(readQuery()));
  const first = insts.find((i) => i.active && i.kind === 'baseline') || insts[0];
  const [instId, setInstId] = useState(() => (insts.find((i) => i.key === asked.get('tool')) || first)?.id);
  const [dim, setDim] = useState(() => (DIMS.includes(asked.get('dim')) ? asked.get('dim') : 'milestone'));
  const [quality, setQuality] = useState(() => asked.get('view') === 'quality');
  useEffect(() => {
    const q = new URLSearchParams();
    const tool = insts.find((i) => String(i.id) === String(instId));
    if (tool && tool !== first) q.set('tool', tool.key);
    if (dim !== 'milestone') q.set('dim', dim);
    if (quality) q.set('view', 'quality');
    writeQuery(q.toString());
  }, [instId, dim, quality]); // eslint-disable-line
  const inst = insts.find((i) => i.id === instId) || insts[0];
  if (!inst) return <p className="la-muted">لا أدوات قياس.</p>;
  const locked = catalog.locked_instruments.includes(inst.id);
  const qs = catalog.questions.filter((q) => q.instrument_id === inst.id && q.dimension === dim).sort((a, b) => a.sort - b.sort);
  const count = (d) => catalog.questions.filter((q) => q.instrument_id === inst.id && q.dimension === d && q.active).length;


  return (
    <>
      <div className="la-row">
        <select value={inst.id} onChange={(e) => setInstId(e.target.value)} aria-label="أداة القياس">
          {insts.map((i) => <option key={i.id} value={i.id}>{i.title_ar} · {i.key}{i.active ? ' (فعّال)' : ''}</option>)}
        </select>
        {canWrite && <>
          <button className="btn-sm ghost" onClick={() => edit({ title: 'أداة القياس', fields: INST_FIELDS, values: inst, onSave: save('instruments', { id: inst.id }) })}>المقدمة والمدة</button>
        </>}
        <button className="btn-sm ghost" aria-pressed={quality} onClick={() => setQuality(!quality)}>جودة الأسئلة</button>
      </div>
      {quality && <ItemQuality instrumentId={inst.id} />}
      <div className="la-note" role="note">{QUESTIONS_LOCK_AR}{locked ? ' ولهذا الإصدار نتائج سابقة.' : ''}</div>
      <nav className="la-subtabs" aria-label="الأطر">
        {DIMS.map((d) => <button key={d} className={dim === d ? 'on' : ''} aria-current={dim === d ? 'true' : undefined} onClick={() => setDim(d)}>{DIM[d]} <small>{count(d)}</small></button>)}
      </nav>
      {!qs.length && <p className="la-muted">لا أسئلة لهذا الإطار في هذه الأداة.</p>}
      {tierGroups(qs).map(({ t, title, qs: list }) => (
        <React.Fragment key={t}>
          <h4 className="la-phase">{title}</h4>
          <ol className="la-qs">
            {list.map((q) => (
              <KeyRow key={q.id} rowId={q.id} className={q.active ? '' : 'off'}>{(qkeys) => (<>
                <div className="la-row between">
                  <span><code>{q.code}</code> {q.text_ar}</span>
                  <span className="la-row">
                    <RowMove catalog={catalog} reload={reload} canWrite={canWrite} entity="questions" id={q.id} name={`السؤال ${q.code}`} keysRef={qkeys} />
                    {canWrite && <button className="la-link" onClick={() => edit({
                      title: `سؤال ${q.code}`, fields: Q_SAFE, values: q,
                      onSave: save('questions', { id: q.id }), onDelete: null,
                    })}>التلميح</button>}
                  </span>
                </div>
                <div className="la-qopts">{(q.options || []).map((o, i) => <span key={i} className={Number(o.score) > 0 ? 'good' : ''}>{o.label} <b>{o.score}</b></span>)}</div>
              </>)}</KeyRow>
            ))}
          </ol>
        </React.Fragment>
      ))}
      {editor}
    </>
  );
}

// ══ معيار التسكين وحاسبته ══
function PlacementModel({ model, running, reload, canWrite }) {
  const { toast, prompt, confirm } = useUI();
  const [m, setM] = useState(() => ({ ...MODEL_DEFAULT, ...model }));
  // المحفوظ للمقارنة: يتقدم مع الحفظ الناجح، فلا يُسأل من غادر قبل وصول الكتالوج الجديد
  const [kept, setKept] = useState(m);
  const dirty = Object.keys(MODEL_DEFAULT).some((k) => String(m[k]) !== String(kept[k]));
  useLeaveGuard(dirty, confirm, 'في معيار التسكين');
  const [bad, setBad] = useState('');
  const advanced = useRef(null);
  const [p, setP] = useState({ knowledge: 75, skill: 25, behavior: 69 });
  const [out, setOut] = useState(null);
  // error: خطأ الحد يبقى تحت خانته حتى يتغير أحد الحدين
  const f = (k, label, hint, error = '', ref = null) => (<>
    <label className="la-mf">
      <span>{label}</span>
      <input ref={ref} type="number" min="0" max="100" step="1" value={m[k]} disabled={!canWrite} aria-invalid={error ? 'true' : undefined} aria-describedby={error ? `pm-err-${k}` : undefined}
        onChange={(e) => { if (k === 'min_advanced' || k === 'min_intermediate') setBad(''); setM({ ...m, [k]: e.target.value === '' ? '' : Number(e.target.value) }); }} />
      <small>{hint}</small>
    </label>
    {error && <p className="act-err" id={`pm-err-${k}`} role="alert">{error}</p>}
  </>);
  const store = async () => {
    if (+m.min_advanced <= +m.min_intermediate) { setBad('حد الاحترافي يجب أن يكون أعلى من حد المتوسط'); advanced.current?.focus(); return; }
    const row = { id: 1, ...Object.fromEntries(Object.keys(MODEL_DEFAULT).map((k) => [k, Number(m[k])])) };
    const r = await withRunningReason((extra) => L('admin.save', { entity: 'placement_model', row, ...extra }), prompt);
    if (r.cancelled) return;
    toast(r.success ? 'حُفظ معيار التسكين. يسري على القياسات القادمة ويظهر مقترحه لكل مشارك' : r.message, !r.success && 'error');
    if (r.success) { setKept(m); reload(); }
  };
  const calc = () => setOut(evaluate(p, m) || 'bad');
  return (
    <section className="la-card la-model">
      <h3>معيار التسكين</h3>
      {running && <div className="la-note" role="note">{placementLockAr(running)}</div>}
      <><p className="la-muted">المستوى بالمؤشر المركّب، بشرط حد أدنى لكل جانب.</p><details className="la-more small muted"><summary>كيف يعمل؟</summary><p>لكل إطار مؤشر مركّب من 100 = متوسط موزون لجوانبه الثلاثة. يُمنح المستوى بالمؤشر، بشرط ألا يقل أي جانب عن حد أدنى، فلا تُخفي قوة جانب فجوة في آخر. والحالة الحدّية تظهر لك لتحسمها بحكمك. يسري التعديل على القياسات القادمة، ويظهر مقترحه فورًا في صفحة كل مشارك.</p></details></>
      <div className="la-model-grid">
        <div><h4>1. أوزان الجوانب</h4>{f('w_skill', 'المواقف', 'الأصدق تنبؤًا بالأداء')}{f('w_knowledge', 'المعرفة', 'الفهم والمفاهيم')}{f('w_behavior', 'الممارسة', 'تقدير ذاتي يميل للتضخم')}</div>
        <div><h4>2. حدود المستويات</h4>{f('min_intermediate', 'المؤشر للمتوسط من 100', 'الحد الأدنى')}{f('min_advanced', 'المؤشر للاحترافي من 100', 'الحد الأدنى', bad, advanced)}{f('borderline', 'هامش الحالة الحدّية', 'نقاط تحت الحد')}</div>
        <div><h4>3. الحد الأدنى للمعرفة والمواقف</h4>{f('floor_intermediate', 'للمتوسط', 'فوق نسبة التخمين 25%')}{f('floor_advanced', 'للاحترافي', 'الممارسة الذاتية ليست بوابة، وتُعلَّم إن قلّت')}</div>
      </div>
      {canWrite && <div className="la-row"><button className="btn-sm primary" disabled={!dirty} onClick={store}>حفظ المعيار</button>{dirty && <small className="la-muted">تعديلات لم تُحفظ</small>}</div>}
      <div className="la-calc">
        <h4>جرّب المعيار</h4>
        <div className="la-row">
          {[['knowledge', 'معرفة %'], ['skill', 'مواقف %'], ['behavior', 'ممارسة %']].map(([k, l]) => (
            <label key={k}>{l} <input type="number" min="0" max="100" value={p[k]} onChange={(e) => setP({ ...p, [k]: e.target.value === '' ? '' : Number(e.target.value) })} /></label>
          ))}
          <button className="btn-sm ghost" onClick={calc}>احسب</button>
        </div>
        <div className="la-muted" role="status">
          {!out ? 'أدخل نسبًا واضغط احسب. القيم الافتراضية مثال من مشارك حقيقي.'
            : out === 'bad' ? 'أدخل نسبًا صحيحة'
              : <>المؤشر المركّب <b>{out.composite}</b> · أضعف اختبار {out.low ?? '·'}%{out.flags?.length > 0 && ' ·'}{(out.flags || []).map((f) => <span key={f.key}> <span className="la-chip warn">{f.reason_ar}</span></span>)} · المستوى: <span className={`la-lvl ${out.level}`}>{LVL[out.level]}</span></>}
        </div>
      </div>
    </section>
  );
}

// ══ المستويات ══
export function Levels({ catalog, reload, canWrite }) {
  const { toast } = useUI();
  const [edit, editor] = useEditor(reload);
  const cell = (d, l) => catalog.grid_cells.find((c) => c.dimension === d && c.level === l) || {};
  return (
    <>
      <section className="la-card">
        <h3>خلايا المصفوفة: مرجع الفريق لكل مستوى في كل إطار</h3>
        {/* لا تصل المشارك: mePayload يرسل الخلايا للإدارة والخبير وحدهما (التدقيق 2026-11-11، admin-program-7) */}
        <p className="la-muted">لا تظهر للمشارك: يرى مستواه العام وملف تعريف مساره. عنوان المسار في الخلية يراه الخبير في ملف المشارك، والوصف مرجع للفريق هنا.</p>
        <div className="la-cells">
          <div />
          {DIMS.map((d) => <div key={d} className="la-ch">{DIM[d]}</div>)}
          {LVLS.map((l) => (
            <React.Fragment key={l}>
              <div className="la-ch">{LVL[l]}</div>
              {DIMS.map((d) => {
                const c = cell(d, l);
                const body = <><b>{c.path_title_ar || 'بلا عنوان مسار'}</b><p>{c.description_ar || ''}</p></>;
                return canWrite
                  ? <button key={d} className="la-cell" onClick={() => edit({ title: `${DIM[d]} · ${LVL[l]}`, fields: CELL_FIELDS, values: c, onSave: save('grid_cells', { dimension: d, level: l }) })}>{body}</button>
                  : <div key={d} className="la-cell">{body}</div>;
              })}
            </React.Fragment>
          ))}
        </div>
      </section>
      {/* معيار التسكين المركّب وحده؛ قواعد level_rules القديمة أُزيلت (الترحيل 20261030140000) */}
      <PlacementModel model={catalog.placement_model?.[0] || { id: 1, ...MODEL_DEFAULT }} running={catalog.running_cohort} reload={reload} canWrite={canWrite} />
      {editor}
    </>
  );
}
