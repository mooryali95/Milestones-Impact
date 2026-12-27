// ════════════════════════════════════════════════════════════════
// إعدادات الحكم: من كم نقطة يُعد التغير موثوقًا، ومتى يُحكم به (الصورة التي اعتمدها المالك 2026-12-27)
// ════════════════════════════════════════════════════════════════
// الصدر هو القاعدة نفسها، والتعديل يحرك الرسم قبل الحفظ. الحدود من الدوال المشتركة (impact-rules.js)، والأحكام كما ردها admin.impact.
import React, { useEffect, useRef, useState } from 'react';
import { DIM, isSuperAdmin, L, withRunningReason } from '../leaders.js';
import { LoadError, useUI } from '../ui.jsx';
import { Stage, StagePage } from '../Stage.jsx';
import { Loading, VERDICT } from './ImpactStage.jsx';
import { isNum, VERDICT_KEYS, verdictCounts } from '../impact-view.js';
import { badFields, blank, changedFields, limitsOf, peopleValuesSay, replaced, RULE_FIELDS, rulesSay, savedOf, scaleOf, SCOPE } from '../impact-rules.js';
import '../impact-rules.css';

const BACK = 'الأثر والتحليل';

/** منطقة خطأ القياس حول الصفر، وما بعدها يمينًا تحسن موثوق ويسارًا تراجع. الخط المتقطع: الحد المحفوظ قبل التعديل */
function Band({ label, b, was, scale }) {
  const at = (x) => `${x == null ? 50 : (x / scale) * 50}%`;
  const [un, u] = b.up, [dn, d] = b.down, none = u == null;
  const text = none ? 'بلا حد' : un === u ? u : <>{un}<small> إلى </small>{u}</>;
  const from = (lo, hi) => (lo === hi ? hi : `${lo} إلى ${hi} حسب الإطار`);
  return (
    <div className="ru-band" data-range={un !== u || none || undefined}>
      <p>{label}<b aria-hidden="true">{text}</b>{!none && d !== u && <small aria-hidden="true">والتراجع من {dn === d ? d : `${dn} إلى ${d}`}</small>}
        <span className="sr-only">{none ? `: لا حد يبلغه التحسن${d == null ? ' ولا التراجع' : `، وتراجع موثوق من ${from(dn, d)}`}` : `: تحسن موثوق من ${from(un, u)}، وتراجع موثوق من ${from(dn, d)}`}{was && was.up[1] != null ? `، وكان من ${from(...was.up)}` : ''}</span></p>
      <div className="ru-ax" aria-hidden="true" style={{ '--u': at(u), '--d': at(d), '--un': at(un), '--dn': at(dn) }}>
        <i className="is-in" />{un !== u && <i className="is-near" />}<i className="is-up" /><i className="is-dn" />
        {was && was.up[1] != null && <i className="is-was" style={{ '--u': at(was.up[1]), '--d': at(was.down[1]) }} />}
      </div>
    </div>
  );
}
function Bands({ now, next, changed }) {
  const pick = (k) => (changed && !next.open[k] ? next[k] : now[k]);
  const moved = (k) => JSON.stringify(pick(k)) !== JSON.stringify(now[k]);
  const scale = scaleOf(now, next);
  return (
    <div className="ru-bands">
      {[['overall', 'المؤشر الكلي'], ['dims', 'الإطار الواحد']].map(([k, l]) => <Band key={k} label={l} b={pick(k)} was={moved(k) ? now[k] : null} scale={scale} />)}
      <p className="ru-axl" aria-hidden="true"><span>تحسن موثوق</span><span>في حدود خطأ القياس</span><span>تراجع موثوق</span></p>
    </div>
  );
}

/** الأحكام كما ردها الخادم بالإعدادات المحفوظة. ما لم يصل لا يُكتب رقمًا */
function Today({ r, load, org, changed }) {
  const c = r?.counts, t = verdictCounts(r?.overall?.verdicts, r?.overall?.n);
  const people = peopleValuesSay(r?.success ? r.config : null, DIM);
  const rest = isNum(c?.paired) && t.sum > 0 ? Number(c.paired) - t.sum : 0;
  return (
    <>
      <h2>أحكام اليوم</h2>
      {org && <p className="stg-m">مشاركو {org} وحدهم</p>}
      {!r && <Loading rows={4} />}
      {r && !r.success && <LoadError message={r.message} onRetry={load} />}
      {r?.success && (!isNum(c?.paired) ? <p className="stg-m">لم يصل عدد من أكملوا القياسين</p>
        : !Number(c.paired) ? <p className="stg-m">لم يكمل أحد القياسين بعد</p>
          : <p className="ru-big"><b>{c.paired}</b>{Number(c.paired) === 1 ? 'أكمل القياسين' : Number(c.paired) === 2 ? 'أكملا القياسين' : 'أكملوا القياسين'}</p>)}
      {r?.success && Number(c?.paired) > 0 && (t.sum > 0 ? <>
        <span className="im-vbar" aria-hidden="true">{VERDICT_KEYS.filter((k) => t.by[k]).map((k) => <i key={k} data-v={k} style={{ flexGrow: t.by[k] }} />)}</span>
        <dl className="stg-dl">{VERDICT_KEYS.filter((k) => k !== 'decline' || t.by[k]).map((k) => <div key={k}><dt>{VERDICT[k][0]}</dt><dd>{t.by[k]}</dd></div>)}
          {rest > 0 && <div><dt>بلا مؤشر كلي</dt><dd>{rest}</dd></div>}</dl>
        <p className="stg-m ru-when">{changed ? 'تُعاد بعد الحفظ' : 'بالإعدادات المحفوظة'}</p>
      </> : <p className="stg-m">{r.overall?.verdicts ? 'لا حكم كلي بعد' : 'لم تصل الأحكام'}</p>)}
      {people && <div className="stg-sec"><p>{people.head}</p>{org && <p className="stg-m">من مشاركي الجهات كلها</p>}{people.lines.map((x) => <p key={x} className="stg-m">{x}</p>)}</div>}
      <details className="stg-sec ru-how"><summary>كيف يُحسب؟</summary>
        <p>يُقسم الفرق على خطأ الفرق المعياري (Jacobson و Truax)، ولا يُعد موثوقًا قبل 1.96. والمؤشر الكلي يجمع الأطر الثلاثة، فخطؤه أصغر.</p>
        <p>أثر تكرار الأسئلة يُطرح من التحسن وحده (Chelune)، فلا يزيد به التراجع.</p>
        <p>حين يبلغ من أكملوا القياس المبدئي العدد الكافي، يحل ثبات إجاباتهم (ألفا كرونباخ) وانحرافها المعياري محل القيم المحفوظة تلقائيًا. ويُقدَّر أثر التكرار من الإجابات حين يبلغه من أكملوا القياسين.</p></details>
    </>
  );
}

function Row({ x, saved, value, error, open, off, busy, canWrite, onOpen, onType, onBack }) {
  const id = (p) => `im-${p}-${x.k}`;
  const empty = blank(value), was = blank(saved), edited = empty !== was || (!empty && Number(value) !== Number(saved));
  const shown = was ? x.def : Number(saved), unit = x.unit?.(shown);
  const defId = open ? empty : was;
  return (
    <li className={open ? 'is-ed' : undefined} data-k={x.k}>
      <p>{x.name} <small>{x.hint}</small>{off && <small className="ru-off">قيم المشاركين تحل محله الآن</small>}
        {error && <small id={id('e')} className="stg-late" role="alert">{error}</small>}
        {defId && <small id={id('d')}>القيمة الافتراضية{open && ` ${x.def}`}</small>}</p>
      {open ? <span className="ru-edit">
        <input type="number" name={x.k} step={x.step} value={value} autoFocus readOnly={busy} inputMode={x.step === 1 ? 'numeric' : 'decimal'} aria-label={x.name} aria-invalid={error ? 'true' : undefined}
          aria-describedby={[error ? id('e') : '', empty ? id('d') : '', id('r')].filter(Boolean).join(' ')} onFocus={(e) => e.target.select()} onChange={(e) => onType(e.target.value)} />
        <small id={id('r')}>{edited ? `كان ${was ? 'الافتراضي ' : ''}${shown}` : x.range}</small></span>
        : <b className="ru-v">{shown}{unit && <small> {unit}</small>}</b>}
      {canWrite && (open ? <button type="button" className="stg-act quiet" disabled={busy} aria-label={edited ? `أرجع ${x.name}` : `أغلق ${x.name}`} onClick={onBack}>{edited ? 'أرجعه' : 'أغلقه'}</button>
        : <button type="button" className="stg-act" aria-label={`عدّل ${x.name}`} onClick={onOpen}>عدّل</button>)}
    </li>
  );
}

/** الحقول الستة بحفظ واحد. r: رد admin.impact أو null قبل وصوله، فلا يُدّعى به حد ولا حكم */
export function Settings({ model, running, r = null, load, org, canWrite, onSaved, onBack, onGlossary, glossary }) {
  const { toast, prompt } = useUI();
  // المحفوظ، والمكتوب فوقه: يُرسل ما تغيّر وحده، والحقل المفرَّغ يُرفض ولا يصير صفرًا
  const [saved, setSaved] = useState(() => savedOf(model));
  const [f, setF] = useState(saved);
  const [open, setOpen] = useState({});
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const form = useRef(null), head = useRef(null);
  // الزر المضغوط يزول مع فعله، فينتقل التركيز إلى ما حل محله
  const [to, setTo] = useState(null);
  useEffect(() => { if (to) (to.k ? form.current?.querySelector(`[data-k="${to.k}"] button`) : head.current)?.focus({ preventScroll: !to.k }); }, [to]);
  const changed = changedFields(saved, f);
  const undo = () => { setF(saved); setOpen({}); setErrors({}); setTo({}); };
  const save = async () => {
    const bad = Object.fromEntries(badFields(changed, f).map((x) => [x.k, x.say]));
    setErrors(bad);
    const first = RULE_FIELDS.find((x) => bad[x.k]);
    if (first) { form.current?.querySelector(`[name="${first.k}"]`)?.focus(); return; }
    if (!changed.length) return;
    const values = Object.fromEntries(changed.map(({ k }) => [k, Number(f[k])]));
    const row = { id: 1, ...values };
    setBusy(true);
    // الإعدادات في صف معيار التسكين نفسه، فتُقفل معه أثناء دفعة جارية
    const x = await withRunningReason((extra) => L('admin.save', { entity: 'placement_model', row, ...extra }), prompt);
    setBusy(false);
    if (x.cancelled) return;
    toast(x.success ? 'حُفظت الإعدادات' : x.message, !x.success && 'error');
    if (x.success) { setSaved({ ...saved, ...values }); setOpen({}); setTo({}); onSaved(); }
  };

  const config = r?.success && r.config ? r.config : null, read = !r ? 'loading' : config ? 'ok' : 'failed';
  const bad = badFields(changed, f);
  // ما لا يُقبل لا يحرك الرسم: يبقى المحفوظ مكانه حتى يُصحَّح
  const draft = { ...f, ...Object.fromEntries(bad.map(({ k }) => [k, saved[k]])) };
  const now = limitsOf(saved, config, model), next = limitsOf(draft, config, model);
  const { line, sub } = rulesSay({ now, next, changed: changed.length, bad: bad.length, read });
  const rows = (part) => (
    <ul className="ru-set" role="list">{RULE_FIELDS.filter((x) => x.part === part).map((x) => (
      <Row key={x.k} x={x} saved={saved[x.k]} value={f[x.k]} error={errors[x.k]} open={!!open[x.k]} off={replaced(x.k, now.from)} busy={busy} canWrite={canWrite}
        onOpen={() => setOpen({ ...open, [x.k]: true })}
        onType={(v) => { setF({ ...f, [x.k]: v }); if (errors[x.k]) setErrors({ ...errors, [x.k]: '' }); }}
        onBack={() => { setF({ ...f, [x.k]: saved[x.k] }); setErrors({ ...errors, [x.k]: '' }); setOpen({ ...open, [x.k]: false }); setTo({ k: x.k }); }} />
    ))}</ul>
  );
  return (
    <>
      {/* الجملة عنصر لا نص، فلا تصير اسم سجل في عنوان المستند (useRecordName) */}
      <Stage title={BACK} id="im-h" className="ru" headRef={head} back={{ label: BACK, onClick: onBack }} say={<span aria-live="polite">{line}</span>} sub={sub && !(running && sub === SCOPE) ? sub : undefined}
        more={running && <p className="stg-sub" role="note"><em>«{running}» جارية</em>، {canWrite && isSuperAdmin() ? 'فالحفظ بسبب مكتوب' : 'فلا يعدّل الإعدادات أثناءها إلا المدير العام'}</p>}
        act={canWrite && changed.length > 0 && <button type="button" className="stg-go" disabled={busy} onClick={save}>{busy ? 'لحظة…' : 'احفظ الإعدادات'}</button>}
        act2={canWrite && changed.length > 0 && <button type="button" className="stg-go2" disabled={busy} onClick={undo}>تراجع</button>}
        links={<button type="button" onClick={onGlossary}>تعريفات الأرقام</button>} fig={<Bands now={now} next={next} changed={changed.length > 0} />} />
      <StagePage className="im-pg ru-pg" sideLabel="أحكام اليوم" side={<Today r={r} load={load} org={org} changed={changed.length > 0} />} after={glossary}>
        <div ref={form}>
          <h2>خطأ القياس</h2>{rows('error')}
          <h2 className="ru-h2">متى نحكم</h2>{rows('when')}
        </div>
      </StagePage>
    </>
  );
}

export default function ImpactRules({ catalog, reload, r, load, org, canWrite, onBack, onGlossary, glossary }) {
  if (catalog?.success) return <Settings model={catalog.placement_model?.[0]} running={catalog.running_cohort} {...{ r, load, org, canWrite, onBack, onGlossary, glossary }} onSaved={() => { reload(); load(); }} />;
  return (
    <>
      <Stage title={BACK} id="im-h" className="ru" busy={!catalog} back={{ label: BACK, onClick: onBack }} say={<>{catalog ? 'تعذّرت قراءة إعدادات الحكم' : 'نقرأ إعدادات الحكم'}</>}
        links={<button type="button" onClick={onGlossary}>تعريفات الأرقام</button>} />
      <StagePage className="im-pg ru-pg">{catalog ? <LoadError message={catalog.message} onRetry={reload} /> : <Loading />}{glossary}</StagePage>
    </>
  );
}
