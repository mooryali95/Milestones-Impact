// ════════════════════════════════════════════════════════════════
// الأثر والتحليل: القياس المبدئي مقابل البعدي للدفعة أو للجهة، وبجانبه مسار المشاركين ومستوياتهم ومبادراتهم وآراؤهم
// ════════════════════════════════════════════════════════════════
// الحساب كله على الخادم (impact.ts وlogic.js). هنا العرض: حجم الأثر
// للدفعة، ومن تغيّر تغيرًا موثوقًا، وتثليث المصادر لكل مشارك، وإعدادات
// الحكم. لا يُعرض فرق خام دون هامش خطأ القياس.
// «قياس الأثر» و«التحليل العام» في القائمة بابان لصفحة واحدة بتبويباتها (اعتماد المالك 2026-12-24)، ولكل تبويب رابطه.
import { countAr, DOC_EXPORT_FAILED_AR, REPORT_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { DEFAULT_MODEL, IMPACT_DEFAULTS } from '../../../supabase/functions/leaders-api/logic.js';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { L, placementLockAr, withRunningReason } from '../leaders.js';
import { ActionError, Empty, LoadError, useUI } from '../ui.jsx';
import { dash } from '../display.js';
import { navigate, parseRoute, readQuery, writeQuery } from '../route.js';
import { StagePage } from '../Stage.jsx';
import Outcomes from './Outcomes.jsx';
import SusPanel from './SusPanel.jsx';
import Analytics from './Analytics.jsx';
import { MetricLabel, MetricsGlossary, metricValue } from '../MetricInfo.jsx';
import { ImpactHead, RULES, TABS, tabOf, Loading } from './ImpactStage.jsx';
import { Frames, People, Verdict } from './ImpactMeasure.jsx';
import { cautionSay } from '../impact-view.js';

// المدى كما تقبله القاعدة (قيود placement_model)، والقيمة الافتراضية كما يحسب بها الخادم حين لا تُحفظ قيمة
const SETTINGS = [
  { k: 'rci_reliability', label: 'الثبات الافتراضي (0 إلى 1)', step: 0.01, def: IMPACT_DEFAULTS.rci_reliability, ok: (n) => n >= 0.01 && n <= 0.99, say: 'اكتب رقمًا بين 0 و1، مثل 0.75' },
  { k: 'rci_sd', label: 'الانحراف المعياري الافتراضي للمؤشر', step: 0.1, def: IMPACT_DEFAULTS.rci_sd, ok: (n) => n >= 0.1 && n <= 100, say: 'اكتب رقمًا بين 0.1 و100' },
  { k: 'impact_min_n', label: 'أقل عدد لاعتماد قيم الدفعة الفعلية', step: 1, def: IMPACT_DEFAULTS.min_n, ok: (n) => Number.isInteger(n) && n >= 5 && n <= 10000, say: 'اكتب عددًا صحيحًا، 5 فأكثر' },
  { k: 'rater_threshold', label: 'أقل فرق يُعد تغيرًا في تقدير المدير والذاتي (نقاط)', step: 0.5, def: IMPACT_DEFAULTS.rater_threshold, ok: (n) => n >= 0 && n <= 50, say: 'اكتب رقمًا بين 0 و50' },
  { k: 'min_behavior_items', label: 'أقل عدد لعبارات الممارسة المجابة', step: 1, def: DEFAULT_MODEL.min_behavior_items, ok: (n) => Number.isInteger(n) && n >= 0 && n <= 10, say: 'اكتب عددًا صحيحًا بين 0 و10' },
  { k: 'rci_practice', label: 'أثر تكرار الأسئلة على المواقف (نقاط، يُقدَّر من البيانات حين تكفي)', step: 0.5, def: IMPACT_DEFAULTS.rci_practice, ok: (n) => n >= 0 && n <= 30, say: 'اكتب رقمًا بين 0 و30' },
];
const blank = (v) => v == null || String(v).trim() === '';

export function Settings({ model, running, onSaved, canWrite }) {
  const { toast, prompt } = useUI();
  // المحفوظ، والمكتوب فوقه: يُرسل ما تغيّر وحده، والحقل المفرَّغ يُرفض ولا يصير صفرًا
  const [saved, setSaved] = useState(() => Object.fromEntries(SETTINGS.map(({ k }) => [k, model?.[k] ?? ''])));
  const [f, setF] = useState(saved);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const form = useRef(null);
  const changed = SETTINGS.filter(({ k }) => (blank(f[k]) || blank(saved[k]) ? blank(f[k]) !== blank(saved[k]) : Number(f[k]) !== Number(saved[k])));
  const save = async () => {
    const bad = Object.fromEntries(changed.filter((x) => blank(f[x.k]) || !x.ok(Number(f[x.k]))).map((x) => [x.k, x.say]));
    setErrors(bad);
    const first = SETTINGS.find((x) => bad[x.k]);
    if (first) { form.current?.querySelector(`[name="${first.k}"]`)?.focus(); return; }
    if (!changed.length) return;
    const values = Object.fromEntries(changed.map(({ k }) => [k, Number(f[k])]));
    const row = { id: 1, ...values };
    setBusy(true);
    // الإعدادات في صف معيار التسكين نفسه، فتُقفل معه أثناء دفعة جارية
    const r = await withRunningReason((extra) => L('admin.save', { entity: 'placement_model', row, ...extra }), prompt);
    setBusy(false);
    if (r.cancelled) return;
    toast(r.success ? 'حُفظت الإعدادات' : r.message, !r.success && 'error');
    if (r.success) { setSaved((cur) => ({ ...cur, ...values })); onSaved(); }
  };
  return (
    <section className="im-rules">
      <h2>إعدادات الحكم بالتغير</h2>
      <p className="stg-m">التغير يُعد حقيقيًا بعد 1.96 من خطأ الفرق المعياري.</p>
      {running && <p className="stg-late" role="note">{placementLockAr(running)}</p>}
      <div className="im-form" ref={form}>
        {SETTINGS.map(({ k, label, step, def }) => (
          <div key={k}>
            <label><span>{label}</span>
              <input type="number" name={k} step={step} value={f[k]} disabled={!canWrite} aria-invalid={errors[k] ? 'true' : undefined} aria-describedby={errors[k] ? `im-e-${k}` : blank(f[k]) ? `im-d-${k}` : undefined}
                onChange={(e) => { setF({ ...f, [k]: e.target.value }); if (errors[k]) setErrors({ ...errors, [k]: '' }); }} /></label>
            {errors[k] && <small id={`im-e-${k}`} className="stg-late" role="alert">{errors[k]}</small>}
            {blank(f[k]) && <small id={`im-d-${k}`} className="stg-m">القيمة الافتراضية {def}</small>}
          </div>
        ))}
      </div>
      {canWrite && <button type="button" className="stg-do" disabled={busy || !changed.length} onClick={save}>{busy ? 'لحظة…' : 'احفظ الإعدادات'}</button>}
      <details className="im-how"><summary>كيف يعمل؟</summary><p>التغير الموثوق = الفرق مقسومًا على خطأ الفرق المعياري (Jacobson و Truax)، ولا يُعدّ حقيقيًا قبل 1.96 بعد خصم أثر التكرار (Chelune). حين تبلغ الدفعة العدد الأدنى يحل ثبات الأداة الفعلي (ألفا كرونباخ) وانحرافها المعياري محل القيم الافتراضية تلقائيًا.</p></details>
    </section>
  );
}

function Transfer({ rows }) {
  if (!rows?.length) return null;
  return (
    <section>
      <h2>انتقال التعلم إلى العمل</h2>
      <p className="stg-m">بيئة التطبيق (Kirkpatrick المستوى 3): ضعف الدعم أو الفرص يفسّر غياب الأثر أحيانًا أكثر من جودة التدريب.</p>
      <ul className="stg-rows im-said" role="list" aria-label="انتقال التعلم إلى العمل">{rows.map((t) => (
        <li key={t.code}><b className="stg-v">{t.agree_pct != null ? `${t.agree_pct}%` : '·'}</b>
          <p className="stg-n">{t.text}<small>يوافقون من {dash(t.n, 0)}، والمتوسط {dash(t.mean, '·')} من 4</small></p></li>
      ))}</ul>
    </section>
  );
}

// رد الفعل (كيركباتريك المستوى 1): «رأيك في أيام التدريب» مجمّعة؛ كانت تُحفظ ولا تُقرأ
function Reaction({ s }) {
  if (!s || !s.n) return null;
  const qs = s.questions || [];
  const ratings = qs.filter((q) => q.type === 'rating'), texts = qs.filter((q) => q.type === 'text' && q.n && !q.min);
  return (
    <section className="stg-sec" aria-label="رأي المشاركين في أيام التدريب">
      <h2>رأي المشاركين في أيام التدريب</h2>
      {s.min ? <p className="stg-m">الإجابات {s.n}. {s.split ? `أجاب من جهة أخرى أقل من ${s.min}، فلا تُعرض خلاصة كل جهة وحدها حتى لا يُعرف رأي أحد بعينه. خلاصة كل الجهات متاحة.` : `تظهر الخلاصة بعد ${s.min} إجابات، فلا يُعرف رأي أحد بعينه.`}</p> : <>
      <p className="stg-m">الإجابات {s.n}. رد الفعل (Kirkpatrick المستوى 1) يُغذّي تصميم الدفعة التالية ولا يُحكم به على أثر البرنامج.</p>
      <ul className="stg-rows im-said has-dist" role="list" aria-label="تقديرات أيام التدريب">{ratings.map((q) => {
        if (q.min) return <li key={q.key}><b className="stg-v">·</b><p className="stg-n">{q.label}<small>أجاب {q.n}، ويظهر بعد {q.min}</small></p></li>;
        const dist = [1, 2, 3, 4, 5].map((k) => q.dist?.[k] || 0), top = Math.max(1, ...dist);
        return (
          <li key={q.key}><b className="stg-v">{q.mean ?? '·'}</b>
            <p className="stg-n">{q.label}<small>المتوسط من 5، أجاب {q.n}{q.top2_pct != null && `، و${q.top2_pct}% أعطوا 4 أو 5`}</small></p>
            <span className="im-dist" role="img" aria-label={`التوزيع من 1 إلى 5: ${dist.join('، ')}`}>{dist.map((n, i) => <i key={i} title={`${i + 1}: ${n}`}><u style={{ blockSize: `${(n / top) * 100}%` }} />{i + 1}</i>)}</span></li>
        );
      })}</ul>
      {texts.map((q) => (
        <details key={q.key} className="im-how"><summary>{q.label} ({q.n})</summary><ul className="im-quotes">{(q.texts || []).map((t, i) => <li key={i}>«{t}»</li>)}</ul></details>
      ))}
      </>}
    </section>
  );
}

// طابور المقيّمين المنتظرين (بند المسح 4): ما لا مؤكِّد له أو تجاوز مهلة مؤكِّده، تؤكده الإدارة بسلطتها أو ترفضه بسبب يصل المشارك.
// المصدر admin.raters-awaiting (adminAwaitingRaters)، وهو نفسه مصدر بند «مقيّم ينتظر التأكيد» في «ينتظرني»
export function RatersQueue({ canWrite, onPerson }) {
  const { toast } = useUI();
  const [list, setList] = useState(null);
  const [busy, setBusy] = useState(null);
  // سبب عدم الاعتماد حقل داخل البطاقة لا نافذة المتصفح: يُكتب من اليمين بهوية اللوحة، ولا يُحجب في العروض المضمّنة
  const [rejecting, setRejecting] = useState(null);
  const [reason, setReason] = useState('');
  const ref = useRef(null);
  // تعذّر القراءة غير خلو الطابور: يُقال، وما قُرئ من قبل يبقى
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => L('admin.raters-awaiting').catch(() => null).then((r) => { setFailed(!r?.success); if (r?.success) setList(r.raters || []); }), []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (list?.length && /view=raters/.test(window.location.hash)) ref.current?.scrollIntoView({ block: 'start' }); }, [list]);
  const lost = failed && <ActionError lead="" message="تعذّرت قراءة المقيّمين المنتظرين" onRetry={load} />;
  if (!list?.length) return lost || null;
  const act = async (r, decision) => {
    const why = decision === 'reject' ? reason.trim() : '';
    if (decision === 'reject' && !why) return;
    setBusy(r.id);
    const out = await L('admin.rater-confirm', { id: r.id, decision, ...(why ? { reason: why } : {}) }).catch(() => null);
    setBusy(null);
    if (!out?.success) { toast(out?.message || 'تعذّر الحفظ، حاول بعد قليل', 'error'); return; }
    toast(decision === 'reject' ? 'لم يُعتمد المقيّم، وأُبلغ المشارك' : 'أُكّد المقيّم وأُرسلت دعوته');
    setRejecting(null); setReason('');
    load();
  };
  return (
    <section className="im-raters" ref={ref} data-raters-queue aria-label="مقيّمون ينتظرون التأكيد">
      <h2>{countAr(list.length, 'مقيّم واحد ينتظر التأكيد', 'مقيّمان ينتظران التأكيد', 'مقيّمين ينتظرون التأكيد', 'مقيّمًا ينتظرون التأكيد')}</h2>
      {lost}
      <ul className="stg-rows" role="list">
        {list.map((r) => (
          <li key={r.id}>
            <p className="stg-n">{r.full_name || r.email}<small>{r.relation_ar}، رشّحه <button type="button" className="im-by" onClick={() => onPerson?.(r.participant_id)}>{r.participant || 'مشارك'}</button></small></p>
            <p className="stg-late">{r.no_confirmer ? 'لا مؤكِّد له' : 'تجاوز مهلة التأكيد'}{r.flags_ar?.length > 0 && <small>{r.flags_ar.join('، ')}</small>}</p>
            {canWrite && <span className="stg-line-acts">
              <button type="button" className="stg-act" disabled={busy === r.id} onClick={() => act(r, 'confirm')}>أكّد</button>
              <button type="button" className="stg-act quiet" disabled={busy === r.id} aria-expanded={rejecting === r.id} onClick={() => { setRejecting(rejecting === r.id ? null : r.id); setReason(''); }}>لا يُعتمد</button>
            </span>}
            {canWrite && rejecting === r.id && <form className="im-why" onSubmit={(e) => { e.preventDefault(); act(r, 'reject'); }}>
              <input dir="auto" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="سبب عدم الاعتماد، يصل المشارك" aria-label="سبب عدم الاعتماد، يصل المشارك" autoFocus />
              <button type="submit" className="stg-act" disabled={busy === r.id || !reason.trim()}>أرسل</button>
              <button type="button" className="stg-act quiet" onClick={() => { setRejecting(null); setReason(''); }}>إلغاء</button>
            </form>}
          </li>
        ))}
      </ul>
    </section>
  );
}

// من شمله القياس: من التسجيل إلى إكمال القياسين، شريط لكل عدد. المجهول نقطة بلا شريط
function Coverage({ r }) {
  const c = r.counts || {};
  const rows = [
    ['registered', <MetricLabel k="registered" label="مسجلون" key="n" />, metricValue(r.metrics, 'registered')], ['baseline', 'أجروا القياس المبدئي', c.baseline],
    ['post', 'أجروا القياس البعدي', c.post], ['paired', 'أكملوا القياسين', c.paired],
  ];
  const top = Math.max(1, ...rows.map((x) => Number(x[2]) || 0));
  const caution = c.paired > 0 && cautionSay(r);
  return (
    <section className="stg-sec">
      <h2>من شمله القياس</h2>
      <ol className="im-fun">{rows.map(([k, l, n]) => (
        <li key={k} data-metric={k}><p>{l}</p><b>{dash(n, '·')}</b>{Number(n) > 0 && <i aria-hidden="true" style={{ '--v': `${(n / top) * 100}%` }} />}</li>
      ))}</ol>
      {caution && <p className="stg-m" role="note">{caution}</p>}
    </section>
  );
}

const GLOSSARY_ID = 'metrics-glossary';
const orgInUrl = () => new URLSearchParams(readQuery()).get('org') || '';
const putOrg = (id) => { const q = new URLSearchParams(readQuery()); if (id) q.set('org', id); else q.delete('org'); writeQuery(q.toString()); };

export default function Impact({ section = 'impact', orgs, onPerson, onCapstone, onTrack, onStatus, onOrg, onTab, catalog, reload, canWrite, f360 }) {
  // false صراحة وحده يُظهر الشارة: مفاتيح لم تُقرأ بعد (null) لا تُعلَّم بها الأعمدة
  const raterOff = f360 === false;
  const { toast } = useUI();
  // الجهة المختارة في العنوان بمعرّفها، وتبقى بالتنقل بين التبويبات. رابط يحمل جهة يسبق ما اختير قبله
  const [org, setOrgState] = useState(orgInUrl);
  const setOrg = (id) => { putOrg(id); setOrgState(id); };
  useEffect(() => {
    if (!['impact', 'analytics'].includes(parseRoute(window.location.hash).tab)) return;
    const u = orgInUrl();
    if (u === org) return;
    if (u) setOrgState(u); else putOrg(org);
  });
  const [r, setR] = useState(null);
  // التبويب من الرابط نفسه
  const on = tabOf(section, readQuery());
  const load = useCallback(() => {
    let live = true;
    setR(null);
    L('admin.impact', org ? { organization_id: org } : {}).catch((e) => ({ success: false, message: e?.message })).then((x) => live && setR(x));
    return () => { live = false; };
  }, [org]);
  useEffect(() => load(), [load]);
  const post = (catalog?.instruments || []).filter((i) => i.kind === 'post');
  const postOff = !!catalog?.success && !post.some((i) => i.active);
  const go = (key) => { const [, , tab, query] = [...TABS, RULES].find((t) => t[0] === key); navigate({ ctx: 'leaders', tab, query: tab === 'certs' || !org ? query : [query, `org=${encodeURIComponent(org)}`].filter(Boolean).join('&') }); };
  const glossary = () => {
    const el = document.getElementById(GLOSSARY_ID);
    if (!el) return;
    el.open = true;
    el.querySelector('summary')?.focus({ preventScroll: true });
    el.scrollIntoView({ block: 'start' });
  };

  // تقرير الأثر النهائي بالهوية، يُحفظ PDF من نافذة الطباعة
  const printReport = async () => {
    const win = window.open('', '_blank');
    if (!win) { toast(REPORT_AR.popupBlocked); return; }
    try {
      const [{ writeDocument }, { impactReport }] = await Promise.all([import('../../../src/lib/brand/doc.js'), import('../../../src/lib/brand/reports.js')]);
      // الطبقة الثالثة (منافع المبادرات) من admin.outcomes بالنطاق نفسه؛ تعذّرها لا يمنع التقرير، ويُذكر فيه بدل «لا مبادرات»
      const out = await L('admin.outcomes', org ? { organization_id: org } : {}).catch(() => null);
      const { meta, body } = impactReport(r, { org: org ? orgs.find((o) => o.id === org)?.name || null : null, outcomes: out?.success ? out.totals : { error: true } });
      if (!writeDocument(win, meta, body)) { win.close(); toast(REPORT_AR.popupBlocked); }
    } catch { win.close(); toast(DOC_EXPORT_FAILED_AR); }
  };

  const ok = r?.success, failed = r && !ok, measure = on === 'measure';
  const paired = r?.counts?.paired || 0;
  const queue = <RatersQueue canWrite={canWrite} onPerson={onPerson} />;
  const people = ok && <People list={r.participants} onPerson={onPerson} raterOff={raterOff} paired={paired > 0} />;
  const glossaryBox = <MetricsGlossary board={on === 'path'} />;
  // التبويب المقيس وحده بعمود رملي، وتكملته (كل مشارك) تلي العمود على الهاتف. تعذّر القياس لا يخفي طابور المقيّمين
  const split = measure && !failed;
  return (
    <>
      <ImpactHead r={r} postOff={postOff} orgs={orgs} org={org} setOrg={setOrg} on={on} onTab={go} onReport={printReport} onRetry={load} onGlossary={glossary} onAssessment={() => onTab('assessment')} />
      <StagePage key={split ? 'split' : 'one'} className="im-pg" sideLabel="من شمله القياس"
        side={split && <>{queue}{ok && <Coverage r={r} />}</>} after={split && <>{paired > 0 && people}{glossaryBox}</>}>
        {on === 'measure' && <>
          {failed && queue}
          {!r && <Loading />}
          {ok && <>
            {postOff && <p className="stg-m im-lead" role="note">القياس البعدي غير مفعّل بعد ({post.map((i) => i.key).join('، ') || 'لا أداة'}). راجع أسئلته في «أسئلة القياس» ثم فعّله، فيظهر للمشاركين حين يصلون إلى مرحلة التقييم.</p>}
            {paired > 0 ? <><Verdict r={r} /><Frames r={r} raterOff={raterOff} /></> : people}
          </>}
        </>}
        {(on === 'path' || on === 'levels') && <Analytics key={org} view={on} org={org} orgs={orgs} onTrack={onTrack} onStatus={onStatus} onOrg={onOrg} onTab={onTab} />}
        {on === 'initiatives' && <Outcomes org={org} onOpen={onCapstone} />}
        {on === 'voice' && <>
          {!r && <Loading />}
          {ok && !r.transfer?.length && !r.reaction?.n && <Empty title="لا إجابات بعد" hint="تظهر هنا آراء المشاركين في أيام التدريب، وانتقال ما تعلموه إلى العمل." />}
          {ok && <Transfer rows={r.transfer} />}
          {ok && <Reaction s={r.reaction} />}
          <SusPanel />
        </>}
        {on === 'rules' && !catalog && <Loading />}
        {on === 'rules' && catalog && !catalog.success && <LoadError message={catalog.message} onRetry={reload} />}
        {on === 'rules' && catalog?.success && <Settings model={catalog.placement_model?.[0]} running={catalog.running_cohort} canWrite={canWrite} onSaved={() => { reload(); load(); }} />}
        {!split && glossaryBox}
      </StagePage>
    </>
  );
}
