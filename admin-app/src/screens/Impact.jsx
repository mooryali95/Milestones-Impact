// ════════════════════════════════════════════════════════════════
// قياس الأثر: القياس المبدئي مقابل البعدي للدفعة أو للجهة
// ════════════════════════════════════════════════════════════════
// الحساب كله على الخادم (impact.ts وlogic.js). هنا العرض: حجم الأثر
// للدفعة، ومن تغيّر تغيرًا موثوقًا، وتثليث المصادر لكل مشارك، وإعدادات
// الحكم. لا يُعرض فرق خام دون هامش خطأ القياس.
import { DOC_EXPORT_FAILED_AR, REPORT_AR } from '../../../supabase/functions/leaders-api/labels.js';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { DIM, DIMS, L, LVL, placementLockAr, withRunningReason } from '../leaders.js';
import { Spinner, useUI } from '../ui.jsx';
import { dash } from '../display.js';
import { OrgSelect } from './Participants.jsx';
import Outcomes from './Outcomes.jsx';
import TableWrap from '../TableWrap.jsx';
import { MetricLabel, metricValue } from '../MetricInfo.jsx';

const VERDICT = {
  confirmed: ['تغير مؤكد', 'ok'], emerging: ['مؤشرات أولية', 'warn'], none: ['لا دليل كافٍ', ''], decline: ['تراجع يحتاج مراجعة', 'bad'],
};
const SOURCE = { test: 'الاختبار', self: 'الذاتي', rater: 'المدير', evidence: 'دليل المشروع' };
const sign = (x) => (x == null || !Number.isFinite(Number(x)) ? '·' : x > 0 ? `+${x}` : `${x}`);
// حكم مجهول من الخادم لا يكسر الشاشة
const verdictOf = (key) => VERDICT[key] || ['لا حكم', ''];
const SETTINGS = [
  ['rci_reliability', 'الثبات الافتراضي (0 إلى 1)', 0.01],
  ['rci_sd', 'الانحراف المعياري الافتراضي للمؤشر', 0.1],
  ['impact_min_n', 'أقل عدد لاعتماد قيم الدفعة الفعلية', 1],
  ['rater_threshold', 'أقل فرق يُعد تغيرًا في تقدير المدير والذاتي (نقاط)', 0.5],
  ['min_behavior_items', 'أقل عدد لعبارات الممارسة المجابة', 1],
  ['rci_practice', 'أثر تكرار الأسئلة على المواقف (نقاط، يُقدَّر من البيانات حين تكفي)', 0.5],
];

function Settings({ model, running, onSaved, canWrite }) {
  const { toast, prompt } = useUI();
  const [f, setF] = useState(() => Object.fromEntries(SETTINGS.map(([k]) => [k, model?.[k] ?? ''])));
  const save = async () => {
    // الإعدادات في صف معيار التسكين نفسه، فتُقفل معه أثناء دفعة جارية
    const row = { id: 1, ...Object.fromEntries(Object.entries(f).map(([k, v]) => [k, Number(v)])) };
    const r = await withRunningReason((extra) => L('admin.save', { entity: 'placement_model', row, ...extra }), prompt);
    if (r.cancelled) return;
    toast(r.success ? 'حُفظت الإعدادات' : r.message); if (r.success) onSaved();
  };
  return (
    <section className="la-card">
      <h3>إعدادات الحكم بالتغير</h3>
      {running && <div className="la-note" role="note">{placementLockAr(running)}</div>}
      <><p className="la-muted">التغير يُعد حقيقيًا بعد 1.96 من خطأ الفرق المعياري.</p><details className="la-more small muted"><summary>كيف يعمل؟</summary><p>التغير الموثوق = الفرق مقسومًا على خطأ الفرق المعياري (Jacobson و Truax)، ولا يُعدّ حقيقيًا قبل 1.96 بعد خصم أثر التكرار (Chelune). حين تبلغ الدفعة العدد الأدنى يحل ثبات الأداة الفعلي (ألفا كرونباخ) وانحرافها المعياري محل القيم الافتراضية تلقائيًا.</p></details></>
      <div className="la-model-grid">
        {SETTINGS.map(([k, label, step]) => (
          <label key={k} className="la-mf"><span>{label}</span>
            <input type="number" step={step} value={f[k]} disabled={!canWrite} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>
        ))}
      </div>
      {canWrite && <div className="la-row"><button className="btn-sm primary" onClick={save}>حفظ</button></div>}
    </section>
  );
}

// تقدير المدير والزملاء مؤجل مع تقييم 360 (feedback360.enabled): مطفأ فلا دعوات جديدة، والأرقام القائمة تبقى كما هي
const RaterOff = () => <span className="ft-hidden-badge" data-testid="rater-hidden">مخفي عن المستخدمين</span>;
const RATER_OFF_AR = 'تقدير المدير والزملاء مخفي عن المستخدمين مع تقييم 360: لا دعوات ولا روابط تقدير جديدة الآن، وما أُرسل من قبل باقٍ في الأرقام. أظهره من «الميزات قيد البناء» في الإعدادات العامة.';

function Cohort({ r, raterOff }) {
  return (
    <section className="la-card">
      <h3>الدفعة: قبل وبعد لكل إطار</h3>
      {r.caution && <div className="la-note">{r.caution}</div>}
      <TableWrap><table className="la-table la-cards" tabIndex={0} aria-label="قبل وبعد لكل إطار">
        <thead><tr><th>الإطار</th><th>العدد</th><th>قبل</th><th>بعد</th><th>الفرق</th><th>حجم الأثر dz</th><th>تحسن موثوق</th><th>تراجع موثوق</th><th>ارتقى مستوى</th><th>تقدير المدير قبل ← بعد{raterOff && <RaterOff />}</th></tr></thead>
        <tbody>{DIMS.map((d) => {
          const c = r.cohort?.[d] || {};
          return (
            <tr key={d}>
              <td data-label="الإطار"><b>{DIM[d]}</b></td>
              <td data-label="العدد">{dash(c.n, 0)}</td><td data-label="قبل">{c.pre ?? '·'}</td><td data-label="بعد">{c.post ?? '·'}</td><td data-label="الفرق"><b>{sign(c.diff)}</b></td>
              <td data-label="حجم الأثر dz">{c.dz ?? '·'}{c.effect && <small className="la-muted"> ({c.effect})</small>}</td>
              <td data-label="تحسن موثوق">{dash(c.reliable_up, 0)}</td><td data-label="تراجع موثوق">{dash(c.reliable_down, 0)}</td><td data-label="ارتقى مستوى">{dash(c.level_up, 0)}</td>
              <td data-label="تقدير المدير">{c.rater?.n ? `${dash(c.rater.pre)} ← ${dash(c.rater.post)} (${c.rater.n})` : '·'}</td>
            </tr>
          );
        })}</tbody>
      </table></TableWrap>
      <div className="la-row" style={{ flexWrap: 'wrap', gap: 8 }}>
        {DIMS.map((d) => (
          <span key={d} className="la-muted">{DIM[d]}: {Object.entries(VERDICT).map(([k, [l]]) => `${l} ${r.cohort?.[d]?.verdicts?.[k] || 0}`).join(' · ')}
            {r.cohort?.[d]?.response_shift != null && ` · انزياح الاستجابة ${sign(r.cohort[d].response_shift)}`}</span>
        ))}
      </div>
      <><p className="la-muted">المقارنة بالجوانب المشتركة بين النموذجين وحدها.</p><details className="la-more small muted"><summary>كيف يعمل؟</summary><p>المقارنة بالجوانب المشتركة بين النموذجين فقط وبأوزان نموذج التسكين. انزياح الاستجابة الموجب يعني أن المشاركين قدّروا ممارستهم في البداية أعلى مما يرونها اليوم، وهو سبب الاعتماد على القياس الرجعي وتقدير المدير لا على الفرق الذاتي.</p></details></>
      <p className="la-muted">الثبات المستعمل (ألفا الطبقية): {DIMS.map((d) => {
        const s = r.config?.source?.[d] || {};
        return `${DIM[d]} ${s.from_data ? `α ${s.alpha} من ${s.n}` : `افتراضي ${dash(r.config?.rci_reliability)} (لدينا ${s.n || 0})`}`;
      }).join(' · ')}{(() => {
        const o = r.config?.source?.overall;
        return o ? ` · الكلي ${o.from_data ? `α ${o.alpha} من ${o.n}` : 'افتراضي بمعادلة Spearman و Brown'}` : '';
      })()}</p>
    </section>
  );
}

function Overall({ o }) {
  if (!o?.n) return null;
  return (
    <section className="la-card">
      <h3>المؤشر الكلي: الحكم الفردي الرسمي</h3>
      <TableWrap><table className="la-table" tabIndex={0} aria-label="المؤشر الكلي للدفعة">
        <thead><tr><th>العدد</th><th>قبل</th><th>بعد</th><th>الفرق</th><th>حجم الأثر dz</th><th>تحسن موثوق</th><th>تراجع موثوق</th><th>الأحكام</th></tr></thead>
        <tbody><tr>
          <td>{o.n}</td><td>{o.pre ?? '·'}</td><td>{o.post ?? '·'}</td><td><b>{sign(o.diff)}</b></td>
          <td>{o.dz ?? '·'}{o.effect && <small className="la-muted"> ({o.effect})</small>}</td>
          <td>{dash(o.reliable_up, 0)}</td><td>{dash(o.reliable_down, 0)}</td>
          <td><small>{Object.entries(VERDICT).map(([k, [l]]) => `${l} ${o.verdicts?.[k] || 0}`).join(' · ')}</small></td>
        </tr></tbody>
      </table></TableWrap>
      <><p className="la-muted">الحكم على الفرد بالمؤشر الكلي، والأطر منفردة وصف.</p><details className="la-more small muted"><summary>كيف يعمل؟</summary><p>متوسط الأطر الثلاثة بأسئلتها كلها، فخطأ قياسه أصغر بكثير من خطأ الإطار المنفرد. لذلك يُحكم على الفرد بالمؤشر الكلي، وتبقى الأطر منفردة وصفًا للفرد وحكمًا إحصائيًا للدفعة.</p></details></>
    </section>
  );
}

function Transfer({ rows }) {
  if (!rows?.length) return null;
  return (
    <section className="la-card">
      <h3>انتقال التعلم إلى العمل</h3>
      <TableWrap><table className="la-table" tabIndex={0} aria-label="انتقال التعلم إلى العمل">
        <thead><tr><th>البند</th><th>العدد</th><th>موافقون</th><th>المتوسط من 4</th></tr></thead>
        <tbody>{rows.map((t) => <tr key={t.code}><td>{t.text}</td><td>{dash(t.n, 0)}</td><td>{t.agree_pct != null ? `${t.agree_pct}%` : '—'}</td><td>{dash(t.mean)}</td></tr>)}</tbody>
      </table></TableWrap>
      <p className="la-muted">بيئة التطبيق (Kirkpatrick المستوى 3): ضعف الدعم أو الفرص يفسّر غياب الأثر أحيانًا أكثر من جودة التدريب.</p>
    </section>
  );
}

// رد الفعل (كيركباتريك المستوى 1): «رأيك في أيام التدريب» مجمّعة؛ كانت تُحفظ ولا تُقرأ
function Reaction({ s }) {
  if (!s || !s.n) return null;
  const qs = s.questions || [];
  const ratings = qs.filter((q) => q.type === 'rating'), texts = qs.filter((q) => q.type === 'text' && q.n);
  return (
    <section className="la-card" aria-label="رأي المشاركين في أيام التدريب">
      <h3>رأي المشاركين في أيام التدريب <small className="la-muted">· {s.n} إجابة</small></h3>
      <TableWrap><table className="la-table" tabIndex={0} aria-label="تقديرات أيام التدريب">
        <thead><tr><th>السؤال</th><th>العدد</th><th>المتوسط من 5</th><th>4 أو 5</th><th>التوزيع 1→5</th></tr></thead>
        <tbody>{ratings.map((q) => <tr key={q.key}><td>{q.label}</td><td>{q.n}</td><td>{q.mean ?? '—'}</td><td>{q.top2_pct != null ? `${q.top2_pct}%` : '—'}</td><td dir="ltr">{[1, 2, 3, 4, 5].map((k) => q.dist?.[k] || 0).join(' · ')}</td></tr>)}</tbody>
      </table></TableWrap>
      {texts.map((q) => (
        <details key={q.key}><summary>{q.label} ({q.n})</summary><ul className="la-reqs">{(q.texts || []).map((t, i) => <li key={i}><span>«{t}»</span></li>)}</ul></details>
      ))}
      <p className="la-muted">رد الفعل (Kirkpatrick المستوى 1) يُغذّي تصميم الدفعة التالية ولا يُحكم به على أثر البرنامج.</p>
    </section>
  );
}

// صيغة البعدي (تصور طول القياس البعدي، المرحلة 3): قصيرة أو كاملة، فلا تُقارن متوسطات مختلفة المحتوى. null قبل العمود = كاملة.
// والقصيرة بلا إجابة ممتدة: مكتسبات المستوى «لم تُقس» (not_measured من levelGainReport)
const POST_FORM = { short: 'قصيرة', full: 'كاملة' };
function PostForm({ p }) {
  if (!p.post_at) return <small className="la-muted">·</small>;
  const unmeasured = p.post_form === 'short' && Object.values(p.level_gains || {}).some((g) => g?.not_measured);
  return <>{POST_FORM[p.post_form || 'full']}{p.served_count != null && <small className="la-muted"> ({p.served_count} فقرة)</small>}
    {unmeasured && <><br /><small className="la-muted">مكتسبات المستوى: {Object.values(p.level_gains).find((g) => g?.not_measured).text_ar}</small></>}</>;
}

function People({ list, onPerson, raterOff }) {
  const rows = (list || []).filter((p) => p.baseline_at);
  if (!rows.length) return null;
  return (
    <section className="la-card">
      <h3>المشاركون</h3>
      <TableWrap><table className="la-table" tabIndex={0} aria-label="أثر كل مشارك">
        <thead><tr><th>المشارك</th><th>الكلي</th>{DIMS.map((d) => <th key={d}>{DIM[d]}</th>)}<th>صيغة البعدي</th><th>المقيّمون{raterOff && <RaterOff />}</th></tr></thead>
        <tbody>{rows.map((p) => (
          <tr key={p.id} className="la-click" tabIndex={0} onClick={() => onPerson(p.id)} onKeyDown={(e) => { if (e.key === 'Enter') onPerson(p.id); }}>
            <td><b>{p.full_name}</b><br /><small className="la-muted">{p.organization || ''}{p.forms?.[0] && ` · نموذج ${p.forms[0]}${p.forms[1] ? ` ← ${p.forms[1]}` : ''}`}</small></td>
            <td>{p.overall ? (() => {
              const [vl, vc] = verdictOf(p.overall.verdict?.key);
              return <><b>{dash(p.overall.composite_pre)} ← {dash(p.overall.composite_post)}</b> <small>{sign(p.overall.change)}</small>
                <br /><span className={`la-chip ${vc}`}>{vl}</span>
                <br /><small className="la-muted">{(p.overall.verdict?.sources || []).map((s) => SOURCE[s]).join('، ') || 'لا مصدر'} · RCI {dash(p.overall.rci)}</small></>;
            })() : <small className="la-muted">·</small>}</td>
            {DIMS.map((d) => {
              const x = p.dimensions?.find((y) => y.dimension === d);
              // زوج أداتاه غير متطابقتين: لا أرقام، وسبب واحد في خلية الإطار الأول
              if (p.comparable === false) return <td key={d}>{d === DIMS[0] ? <><span className="la-chip">غير قابل للمقارنة</span><br /><small className="la-muted">{p.reason}{p.baseline_key && p.post_key ? ` (${p.baseline_key} ← ${p.post_key})` : ''}</small></> : <small className="la-muted">·</small>}</td>;
              if (!x) return <td key={d}><small className="la-muted">{p.post_at ? '·' : 'لم يُجرِ البعدي'}</small></td>;
              const [vl, vc] = verdictOf(x.verdict?.key);
              return (
                <td key={d}>
                  <b>{x.composite_pre ?? '·'} ← {x.composite_post ?? '·'}</b> <small>{sign(x.change)}</small>
                  {x.pre?.level && x.post?.level && x.pre.level !== x.post.level && <><br /><small>{LVL[x.pre.level]} ← {LVL[x.post.level]}</small></>}
                  <br /><span className={`la-chip ${vc}`}>{vl}</span>
                  <br /><small className="la-muted">{(x.verdict?.sources || []).map((s) => SOURCE[s]).join('، ') || 'لا مصدر'}{x.rci != null && ` · RCI ${x.rci}`}</small>
                </td>
              );
            })}
            <td><PostForm p={p} /></td>
            <td>{p.raters_invited ? `${p.raters_done || 0}/${p.raters_invited}` : '—'}</td>
          </tr>
        ))}</tbody>
      </table></TableWrap>
      {raterOff && <p className="la-muted" role="note">{RATER_OFF_AR}</p>}
      <><p className="la-muted">«تغير مؤكد» يحتاج مصدرين أحدهما خارجي.</p><details className="la-more small muted"><summary>كيف يعمل؟</summary><p>الحكم بالتثليث: «تغير مؤكد» يتطلب مصدرين على الأقل أحدهما خارجي غير مبني على التذكر: الاختبار بتغير موثوق، أو دليل المشروع المعتمد، أو تقدير المدير نفسه قبل البرنامج وبعده. تقدير المدير بأثر رجعي وحده يرفع الحكم إلى «مؤشرات أولية» فقط.</p></details></>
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
  const load = useCallback(() => L('admin.raters-awaiting').then((r) => setList(r?.success ? r.raters : [])).catch(() => setList([])), []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (list?.length && /view=raters/.test(window.location.hash)) ref.current?.scrollIntoView({ block: 'start' }); }, [list]);
  if (!list?.length) return null;
  const act = async (r, decision) => {
    const why = decision === 'reject' ? reason.trim() : '';
    if (decision === 'reject' && !why) return;
    setBusy(r.id);
    const out = await L('admin.rater-confirm', { id: r.id, decision, ...(why ? { reason: why } : {}) }).catch(() => null);
    setBusy(null);
    if (!out?.success) { toast(out?.message || 'تعذّر الحفظ، حاول بعد قليل'); return; }
    toast(decision === 'reject' ? 'لم يُعتمد المقيّم، وأُبلغ المشارك' : 'أُكّد المقيّم وأُرسلت دعوته');
    setRejecting(null); setReason('');
    load();
  };
  return (
    <section className="la-card" ref={ref} data-raters-queue aria-label="مقيّمون ينتظرون التأكيد">
      <h3>مقيّمون ينتظرون التأكيد ({list.length})</h3>
      <ul className="la-list">
        {list.map((r) => (
          <li key={r.id} className="la-row between">
            <span><button type="button" className="link" onClick={() => onPerson?.(r.participant_id)}>{r.participant || 'مشارك'}</button> · {r.full_name || r.email} · {r.relation_ar}
              <small className="la-muted"> {r.no_confirmer ? 'لا مؤكِّد له' : 'تجاوز مهلة التأكيد'}{r.flags_ar?.length ? ` · ${r.flags_ar.join('، ')}` : ''}</small></span>
            {canWrite && <span className="la-row">
              <button type="button" className="btn-sm primary" disabled={busy === r.id} onClick={() => act(r, 'confirm')}>أكّد</button>
              <button type="button" className="btn-sm" disabled={busy === r.id} aria-expanded={rejecting === r.id} onClick={() => { setRejecting(rejecting === r.id ? null : r.id); setReason(''); }}>لا يُعتمد</button>
            </span>}
            {canWrite && rejecting === r.id && <form className="la-row" onSubmit={(e) => { e.preventDefault(); act(r, 'reject'); }}>
              <input dir="auto" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="سبب عدم الاعتماد، يصل المشارك" aria-label="سبب عدم الاعتماد، يصل المشارك" autoFocus />
              <button type="submit" className="btn-sm" disabled={busy === r.id || !reason.trim()}>أرسل</button>
              <button type="button" className="btn-sm" onClick={() => { setRejecting(null); setReason(''); }}>إلغاء</button>
            </form>}
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function Impact({ orgs, onPerson, onCapstone, catalog, reload, canWrite, f360 }) {
  // false صراحة وحده يُظهر الشارة: مفاتيح لم تُقرأ بعد (null) لا تُعلَّم بها الأعمدة
  const raterOff = f360 === false;
  const { toast } = useUI();
  const [org, setOrg] = useState('');
  const [r, setR] = useState(null);
  const load = useCallback(() => { setR(null); L('admin.impact', org ? { organization_id: org } : {}).then(setR); }, [org]);
  useEffect(() => { load(); }, [load]);
  const post = (catalog?.instruments || []).filter((i) => i.kind === 'post');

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

  if (!r) return <Spinner />;
  if (!r.success) return <div className="la-err" role="alert">{r.message}</div>;
  return (
    <>
      <div className="la-row between la-ov-bar">
        <span className="la-muted">{org ? 'جهة واحدة' : 'كل الجهات'}</span>
        <div className="la-row">
          <button className="btn-sm" onClick={printReport}>تقرير الأثر PDF</button>
          <OrgSelect orgs={orgs} value={org} onChange={setOrg} />
        </div>
      </div>
      <RatersQueue canWrite={canWrite} onPerson={onPerson} />
      {catalog?.success && !post.some((i) => i.active) && (
        <div className="la-note">القياس البعدي غير مفعّل بعد: {post.map((i) => i.key).join('، ') || 'لا أداة'}. راجع أسئلته في «أسئلة القياس» ثم فعّله، فيظهر للمشاركين حين يصلون إلى مرحلة التقييم.</div>
      )}
      <div className="stats-grid">
        <div className="stat-card" data-metric="registered"><div className="stat-label"><MetricLabel k="registered" /></div><div className="stat-value">{dash(metricValue(r.metrics, 'registered'), 0)}</div></div>
        <div className="stat-card"><div className="stat-label">أجروا المبدئي</div><div className="stat-value">{dash(r.counts?.baseline, 0)}</div></div>
        <div className="stat-card"><div className="stat-label">أجروا البعدي</div><div className="stat-value">{dash(r.counts?.post, 0)}</div></div>
        <div className="stat-card"><div className="stat-label">أزواج للمقارنة</div><div className="stat-value s-replied">{dash(r.counts?.paired, 0)}</div></div>
      </div>
      {r.counts?.paired > 0 ? <Cohort r={r} raterOff={raterOff} /> : <section className="la-card"><p className="la-muted">لا أزواج بعد: تظهر المقارنة حين يُتم مشارك القياسين.</p></section>}
      {r.counts?.paired > 0 && <Overall o={r.overall} />}
      <Transfer rows={r.transfer} />
      <Reaction s={r.reaction} />
      <Outcomes org={org} onOpen={onCapstone} />
      <People list={r.participants} onPerson={onPerson} raterOff={raterOff} />
      {catalog?.success && <Settings model={catalog.placement_model?.[0]} running={catalog.running_cohort} canWrite={canWrite} onSaved={() => { reload(); load(); }} />}
    </>
  );
}
