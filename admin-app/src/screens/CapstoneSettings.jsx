// شاشة «وثيقة المبادرة» للبرنامج (تصور الوثيقة الموحد 4.6، م5): حد الجاهزية، وجولات التحسين، واشتراط الراعي، والفحوص المانعة،
// والتعديل بعد الإرسال والاعتماد (تصور تعديل الوثيقة، المرحلة 5)
// من قائمة مسموحة، ومهلة إعادة الإرسال بعد انتهاء الدفعة، ومعاينة الوقت بالمستويات الثلاثة. الافتراض والتنظيف من capstone.js وحده
// (capstoneConfig)، والمهلة من إعداد التقييم النهائي (final_eval) فلا تُكتب في مكانين. يصل الدفعات بعد حفظ نسخة للبرنامج
import React, { useEffect, useState } from 'react';
import { isSuperAdmin, L, withRunningReason } from '../leaders.js';
import { ActionError, Spinner, useEscape, useGuardedClose, useUI } from '../ui.jsx';
import { capstoneConfig, capstoneSettingsDiff, rubricPreview } from '../../../supabase/functions/leaders-api/capstone.js';
import { daysAr } from '../../../supabase/functions/leaders-api/journey.js';
import { countAr, DIM_AR, LEVELS, RUBRIC_ONE_AR, daysGenAr } from '../../../supabase/functions/leaders-api/labels.js';
import { INITIATIVE_TYPES, INITIATIVE_TYPE_OTHER } from '../../../supabase/functions/leaders-api/initiative-type.js';
import { AI_AGREEMENT_MIN, AI_AR, AI_EVAL_DEFAULT_DOCS, AI_EVAL_MAX_DOCS, AI_EVAL_MIN_DOCS } from '../../../supabase/functions/leaders-api/capstone-ai.js';
import { calPct, SECOND_AR } from '../../../supabase/functions/leaders-api/capstone-second.js';
import { applyPreset, CAPSTONE_PRESETS, presetOf, REVIEW_DAYS_AR, REVIEW_DAYS_MAX, SELF_AR, workDaysAr } from '../../../supabase/functions/leaders-api/doc-loop.js';
import '../daily.css';
import '../doc-settings.css';

const levelAr = (k) => LEVELS.find((l) => l.key === k)?.title || k;

const EDITS_AR = { revision_request: 'الفصول الختامية، واقتراح تحديث لفصول الوثيقة بسبب يقرره المراجع', closing_only: 'الفصول الختامية وحدها', off: 'لا شيء، وتبقى الوثيقة المعتمدة كما هي' };

// لمن يؤجَّل الفصلان إلى ما بعد التنفيذ (closing_for): الافتراض للتأسيسي وحده
const CLOSING_FOR_AR = { beginner: 'للتأسيسي وحده', all: 'لكل المستويات' };

const SCOPE_AR = { project: 'مشروع', program: 'برنامج', portfolio: 'محفظة' };
const EDITS_SHORT = { revision_request: 'تحديث بعد الاعتماد بطلب', closing_only: 'الختامية وحدها بعد الاعتماد', off: 'لا تعديل بعد الاعتماد' };

// ملخص ما يختلف عن الافتراض: من capstoneSettingsDiff وحده (ما يُحفظ فعلًا)، فلا يُحسب الفرق في مكانين
function customList(c) {
  const x = capstoneSettingsDiff(c);
  const out = [];
  if ('ready_min' in x) out.push(`جاهزية ${x.ready_min}٪`);
  if ('max_revisions' in x) out.push(`جولات التحسين: ${x.max_revisions}`);
  if ('sponsor_required' in x) out.push(x.sponsor_required ? 'الراعي مشترط' : 'الراعي اختياري');
  if ('sponsor_endorsement' in x) out.push(x.sponsor_endorsement ? 'تأييد الراعي مفعّل' : 'الاعتماد للمراجع');
  if ('withdraw_before_review' in x) out.push(x.withdraw_before_review ? 'السحب قبل المراجعة متاح' : 'السحب قبل المراجعة مغلق');
  if ('post_approval_edits' in x) out.push(EDITS_SHORT[x.post_approval_edits]);
  if ('closing_for' in x) out.push('تقرير الأثر وقصة التحول بعد التنفيذ لكل المستويات');
  if ('max_post_approval_revisions' in x) out.push(`تحديثات بعد الاعتماد: ${x.max_post_approval_revisions}`);
  if ('initiative_types' in x) out.push(`أنواع المبادرة: ${x.initiative_types.length}`);
  if ('blocking' in x) out.push(`فحوص مانعة: ${x.blocking.length}`);
  if ('rubric' in x) out.push(`معيار مخصص: ${x.rubric.length} معايير`);
  if ('doc_threshold' in x) out.push(`عتبة الوثيقة ${x.doc_threshold}`);
  if ('resubmit_days' in x) out.push(`مهلة إعادة التقديم ${daysGenAr(x.resubmit_days)}`);
  if ('appeal_days' in x) out.push(`مهلة التظلّم ${daysGenAr(x.appeal_days)}`);
  if ('sla_reviewer_days' in x) out.push(`مهلة المراجع ${daysAr(x.sla_reviewer_days)}`);
  if ('sla_participant_days' in x) out.push(`مهلة المشارك ${daysAr(x.sla_participant_days)}`);
  if ('sla_sponsor_days' in x) out.push(`مهلة الراعي ${daysAr(x.sla_sponsor_days)}`);
  if ('show_final_before_submit' in x) out.push(x.show_final_before_submit ? 'التقييم الختامي ظاهر قبل التقديم' : 'التقييم الختامي بعد التقديم');
  if ('change_requests' in x) out.push(x.change_requests ? 'طلب تعديل فصول بموعد' : 'بلا طلب تعديل فصول');
  if ('ai_suggest' in x) out.push(x.ai_suggest ? 'الرأي الآلي للمراجع مفعّل' : 'بلا رأي آلي');
  if ('second_opinion' in x) out.push(x.second_opinion ? 'الرأي الثاني عند الاستثناء مفعّل' : 'بلا رأي ثانٍ');
  if ('self_assessment' in x) out.push(x.self_assessment ? 'تقييم ذاتي اختياري قبل التقديم' : 'بلا تقييم ذاتي');
  if ('review_days_announced' in x) out.push(x.review_days_announced ? `مدة المراجعة المعلنة ${workDaysAr(x.review_days_announced)}` : 'بلا مدة مراجعة معلنة');
  return out;
}

// قيم كل قسم في سطر عنوانه وهو مطوي، منظفة كما تُحفظ (capstoneConfig)
const list = (...x) => x.filter(Boolean).join('، ');
const valuesAr = (c, grace) => {
  const v = capstoneConfig(c);
  return {
    send: list(`جاهزية ${v.ready_min}٪`, v.max_revisions ? countAr(v.max_revisions, 'جولة تحسين واحدة', 'جولتا تحسين', 'جولات تحسين', 'جولة تحسين') : 'بلا جولات تحسين', v.sponsor_required ? 'الراعي مشترط' : 'الراعي اختياري',
      v.sponsor_endorsement && 'يؤيد الراعي بعد القبول', v.change_requests && 'طلب تعديل فصول', v.ai_suggest && 'رأي آلي', v.second_opinion && 'رأي ثانٍ', v.self_assessment && 'تقييم ذاتي'),
    edit: list(v.withdraw_before_review ? 'السحب قبل المراجعة متاح' : 'لا سحب بعد الإرسال',
      v.post_approval_edits === 'revision_request' && v.max_post_approval_revisions ? `${countAr(v.max_post_approval_revisions, 'تحديث واحد', 'تحديثان', 'تحديثات', 'تحديثًا')} بعد الاعتماد` : EDITS_SHORT[v.post_approval_edits],
      `إعادة الإرسال بعد الدفعة ${Number(grace) ? daysAr(Number(grace)) : 'مغلقة'}`),
    score: list(`العتبة ${v.doc_threshold} من 100`, Array.isArray(c.rubric) ? `معيار مخصص من ${countAr(c.rubric.length, 'بند واحد', 'بندين', 'بنود', 'بندًا')}` : 'المعيار الأصل'),
    types: v.initiative_types.length === INITIATIVE_TYPES.length ? 'كل الأنواع' : v.initiative_types.length ? countAr(v.initiative_types.length, 'نوع واحد', 'نوعان', 'أنواع', 'نوعًا') : `«${INITIATIVE_TYPE_OTHER}» وحده`,
    sla: list(`المراجع ${daysAr(v.sla_reviewer_days)}`, `المشارك ${daysAr(v.sla_participant_days)}`, `الراعي ${daysAr(v.sla_sponsor_days)}`),
    block: v.blocking.length ? countAr(v.blocking.length, 'فحص واحد مانع', 'فحصان مانعان', 'فحوص مانعة', 'فحصًا مانعًا') : 'لا فحص مانع',
  };
};
const timeAr = (rows) => { const over = rows.filter((p) => p.over).map((p) => levelAr(p.level)); return over.length ? `يتجاوز المستهدف: ${over.join('، ')}` : 'ضمن المستهدف'; };

// قسم مطوي: اسمه وقيمته الحالية في سطر واحد، وحقوله تحته حين يُفتح
function Fold({ id, title, value, valueId, children, ...rest }) {
  return (
    <details className="sd-fold" {...rest}>
      <summary><h4 id={id}>{title}</h4><span className="sd-val" data-testid={valueId}>{value}</span></summary>
      <div className="sd-in">{children}</div>
    </details>
  );
}

const WEIGHT_AR = { continuous: 'التقييم المستمر', milestones: 'المعالم', project: 'الوثيقة', post: 'القياس النهائي' };
const DIM_OPTS = { '': RUBRIC_ONE_AR.dimRequired, ...DIM_AR };
const dimName = (k) => DIM_AR[k] || RUBRIC_ONE_AR.general;

// المعيار المقفل بعد أول تقييم: الدالة في وحدة خفيفة يشترك فيها الجميع
export { withRubricReason } from '../rubric-reason.js';
import { withRubricReason } from '../rubric-reason.js';

// معاينة أثر التعديل قبل الحفظ (rubricPreview): لكل إطار وفصوله ما يتغير من معاييره، وأوزان الدرجة بلا أولوية ولكل أولوية (×2). لا تحفظ شيئًا
export function RubricPreview({ before, after }) {
  const p = rubricPreview(before, after);
  return (
    <div className="sd-table" data-testid="rubric-preview" aria-live="polite">
      <p className="la-muted"><b>{RUBRIC_ONE_AR.previewTitle}</b>{p.changed ? '' : ` · ${RUBRIC_ONE_AR.previewNone}`}</p>
      {p.changed && <ul className="stack" data-testid="rubric-preview-dims">{p.dims.filter((d) => d.added.length || d.removed.length || d.changed.length).map((d) => (
        <li key={d.dimension} data-dim={d.dimension}><b>{RUBRIC_ONE_AR.chaptersOf(dimName(d.dimension))}</b>
          {d.added.length > 0 && <small> · {RUBRIC_ONE_AR.added}: {d.added.join('، ')}</small>}
          {d.removed.length > 0 && <small> · {RUBRIC_ONE_AR.removed}: {d.removed.join('، ')}</small>}
          {d.changed.length > 0 && <small> · {RUBRIC_ONE_AR.changed}: {d.changed.join('، ')}</small>}</li>
      ))}</ul>}
      <table className="la-table" data-testid="rubric-preview-weights"><caption className="la-muted">{RUBRIC_ONE_AR.weightsTitle}</caption>
        <thead><tr><th scope="col">المعيار</th>{p.weights.map((w) => <th key={w.priority || 'none'} scope="col">{w.priority ? RUBRIC_ONE_AR.priorityOf(dimName(w.priority)) : RUBRIC_ONE_AR.noPriority}</th>)}</tr></thead>
        <tbody>{p.weights[0].rows.map((r, i) => <tr key={r.key}><th scope="row">{r.title || '—'} <small className="la-muted">({dimName(r.dimension)})</small></th>{p.weights.map((w) => <td key={w.priority || 'none'}>{w.rows[i].share}٪</td>)}</tr>)}</tbody></table>
    </div>
  );
}

// محرر المعيار (المرحلة هـ): بلا تخصيص يبقى المعيار الأصل بمراسيه لكل مستوى. التخصيص 4 إلى 6 معايير بأربعة أوصاف سلوكية
// current: المعيار المحفوظ (null = الموروث inherit، وإلا الأصل) للمعاينة. lock: قفل المعيار بعد أول تقييم ({ locked, reason_min })
export function RubricEditor({ value, base, limits, levels, onChange, current = undefined, lock = null, inherit = null }) {
  const list = Array.isArray(value) ? value : null;
  const set = (i, patch) => onChange(list.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const was = current === undefined ? null : current;
  const lockNote = lock?.locked ? <p className="la-chip warn" role="note" data-testid="rubric-locked"><b>{RUBRIC_ONE_AR.locked}</b> · {RUBRIC_ONE_AR.lockedHint(lock.reason_min || 10)}</p> : null;
  const preview = JSON.stringify(value ?? null) !== JSON.stringify(was ?? null) ? <RubricPreview before={was ?? inherit} after={value ?? inherit} /> : null;
  if (!list) return (
    <>{lockNote}
    <div className="sd-row" data-testid="rubric-editor">
      <span className="sd-lbl"><b>المعيار</b><small>المعيار الأصل ({(base || []).length} معايير بأربعة مستويات)، يراه المشارك من اليوم الأول</small></span>
      <button type="button" className="btn-sm ghost" onClick={() => onChange((base || []).map((r) => ({ key: r.key, title: r.title, dimension: r.dimension, anchors: [...r.anchors] })))} data-testid="rubric-customize">خصّص المعيار</button>
    </div>{preview}</>
  );
  return (
    <div className="stack" data-testid="rubric-editor">
      {lockNote}
      {list.map((r, i) => (
        <fieldset key={i} className="sd-sec" data-testid="rubric-row">
          <div className="row">
            <input className="la-input" aria-label={`عنوان المعيار ${i + 1}`} value={r.title} maxLength={80} onChange={(e) => set(i, { title: e.target.value })} />
            <select className="sd-sel" aria-label={`إطار المعيار ${i + 1}`} aria-invalid={!DIM_AR[r.dimension] || undefined} required value={DIM_AR[r.dimension] ? r.dimension : ''} onChange={(e) => set(i, { dimension: e.target.value || null })}>
              {Object.entries(DIM_OPTS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
            {list.length > limits.min && <button type="button" className="btn-sm ghost" aria-label={`احذف المعيار ${i + 1}${r.title ? `: ${r.title}` : ''}`} onClick={() => { if (window.confirm(`احذف المعيار ${i + 1}${r.title ? ` «${r.title}»` : ''} من معيار الدفعة؟ لا يُحفظ الحذف حتى تحفظ الإعداد`)) onChange(list.filter((_, j) => j !== i)); }}>احذف المعيار</button>}
          </div>
          {[0, 1, 2, 3].map((k) => (
            <label key={k} className="sd-row"><span className="sd-lbl"><small>{levels?.[k] || k + 1}</small></span>
              <input className="la-input" value={r.anchors?.[k] || ''} maxLength={300} onChange={(e) => set(i, { anchors: [0, 1, 2, 3].map((n) => (n === k ? e.target.value : r.anchors?.[n] || '')) })} /></label>
          ))}
        </fieldset>
      ))}
      <div className="row">
        {list.length < limits.max && <button type="button" className="btn-sm ghost" onClick={() => onChange([...list, { key: `c${list.length + 1}`, title: '', dimension: null, anchors: ['', '', '', ''] }])}>أضف معيارًا</button>}
        <button type="button" className="btn-sm ghost" onClick={() => onChange(null)}>عُد إلى المعيار الأصل</button>
      </div>
      {preview}
    </div>
  );
}

// اختبار توافق الرأي الآلي (الوثيقة الحية، المرحلة الثالثة): أداة إدارية يشغّلها المدير العام، فيقيّم النموذج وثائق قيّمها
// خبراء سابقًا ويُقارن مستواه بمستواهم في كل بعد. التفعيل محجوب حتى يبلغ التوافق الحد. البنود مستويات بلا نص ولا اسم
export function AiEvalPanel() {
  const { toast, confirm } = useUI();
  const [s, setS] = useState(null);
  const [n, setN] = useState(String(AI_EVAL_DEFAULT_DOCS));
  const [busy, setBusy] = useState('');
  const load = () => L('admin.capstone-ai-eval', {}).then((r) => { if (r.success) setS(r); });
  useEffect(() => { load(); }, []);
  // الجاري يُستكمل في الخادم، والشاشة تقرأ تقدمه كل عشرين ثانية ما دامت مفتوحة
  useEffect(() => { if (s?.eval?.status !== 'running') return undefined; const t = setInterval(load, 20_000); return () => clearInterval(t); }, [s?.eval?.status]);
  if (!s) return null;
  const e = s.eval;
  const act = async (action, body, ask) => {
    if (ask && !(await confirm(ask, { ok: action.endsWith('cancel') ? 'أوقف الاختبار' : 'ابدأ الاختبار' }))) return;
    setBusy(action);
    const r = await L(action, body);
    setBusy('');
    if (!r.success) return toast(r.message, 'error');
    setS(r);
  };
  const gateLine = s.gate?.ok ? AI_AR.evalPassed : s.gate?.message || AI_AR.evalNone;
  return (
    <Fold id="sd-h-ai-eval" title={AI_AR.evalTitle} value={gateLine} valueId="ai-gate" data-testid="ai-eval">
      <p className="sd-help">{AI_AR.evalNote} الحد {AI_AGREEMENT_MIN}٪ على {AI_EVAL_MIN_DOCS} وثائق على الأقل.</p>
      {e && (
        <div className="stack" data-testid="ai-eval-report">
          <p className="small">آخر تشغيل: {e.status === 'running' ? `${AI_AR.evalRunning} (${s.progress?.done || 0} من ${s.progress?.total || 0})` : e.status === 'done' ? 'اكتمل' : e.status === 'cancelled' ? 'أُوقف' : 'تعذّر'}
            {e.agreement != null && <> · التوافق <b>{e.agreement}٪</b> · التطابق التام {e.exact}٪ · على {e.compared} وثائق</>}</p>
          {!!Object.keys(e.by_criterion || {}).length && (
            <div className="sd-table"><table className="la-table"><thead><tr><th scope="col">المعيار</th><th scope="col">التوافق</th><th scope="col">التطابق التام</th><th scope="col">الأزواج</th></tr></thead>
              <tbody>{Object.entries(e.by_criterion).map(([k, b]) => {
                const title = s.items?.[0]?.criteria?.find((x) => x.key === k)?.title || k;
                return <tr key={k}><th scope="row">{title}</th><td>{b.agreement}٪</td><td>{b.exact}٪</td><td>{b.pairs}</td></tr>;
              })}</tbody></table></div>
          )}
          {!!s.items?.length && (
            <details><summary className="small">البنود وثيقةً وثيقة (مستوى المراجع مقابل الرأي الآلي)</summary>
              <ol className="small">{s.items.map((it) => (
                <li key={it.n}>{it.status === 'done' ? it.criteria.map((x) => `${x.title}: ${x.expert} مقابل ${x.ai ?? 'لا شيء'}`).join('، ') : it.status === 'failed' ? `تعذّر (${it.error || ''})` : 'بالانتظار'}</li>
              ))}</ol></details>
          )}
        </div>
      )}
      {isSuperAdmin() && (
        <div className="la-row">
          {e?.status === 'running'
            ? <button type="button" className="btn-sm ghost" disabled={!!busy} onClick={() => act('admin.capstone-ai-eval-cancel', { eval_id: e.id }, 'يُوقف الاختبار، وما اكتمل من بنوده لا يُحتسب. متابعة؟')}>{busy ? 'لحظة…' : AI_AR.evalCancel}</button>
            : <>
              <label className="sd-row">عدد الوثائق<input className="sd-num" type="number" min={AI_EVAL_MIN_DOCS} max={AI_EVAL_MAX_DOCS} value={n} onChange={(x) => setN(x.target.value)} /></label>
              <button type="button" className="btn-sm" disabled={!!busy} data-testid="ai-eval-run" onClick={() => act('admin.capstone-ai-eval-start', { sample: Number(n) }, `يُرسل نص ${n} وثائق قيّمها خبراء سابقًا، بلا اسم ولا جهة، إلى النموذج ليُقارن رأيه برأيهم. لكل وثيقة كلفة استدعاء. متابعة؟`)}>{busy ? 'لحظة…' : AI_AR.evalRun}</button>
            </>}
        </div>
      )}
    </Fold>
  );
}

// تقرير المعايرة (الوثيقة الحية، المرحلة الرابعة): توافق المراجع الأول مع الرأي الآلي ومع الرأي الثاني، لكل خبير ولكل برنامج.
// من سجل التقييمات وحده، يُجلب عند فتحه. للإدارة وحدها، ولا يصل خبيرًا ولا مشاركًا
const CAL_COLS = [['expert_ai', SECOND_AR.calExpertAi], ['expert_second', SECOND_AR.calExpertSecond], ['ai_second', SECOND_AR.calAiSecond]];
function CalRows({ rows }) {
  return rows.map((g) => (
    <tr key={g.key}><th scope="row">{g.name}{g.few ? <small className="la-muted"> · {SECOND_AR.calFew}</small> : null}</th><td>{g.docs}</td>
      {CAL_COLS.map(([k]) => <td key={k}>{calPct(g[k].agreement)}{g[k].pairs ? <small className="la-muted"> · {calPct(g[k].exact)} · {SECOND_AR.calWide} {g[k].wide}</small> : null}</td>)}</tr>
  ));
}
export function CalibrationPanel() {
  const { toast } = useUI();
  const [open, setOpen] = useState(false);
  const [r, setR] = useState(null);
  useEffect(() => { if (open && !r) L('admin.capstone-calibration', {}).then((x) => (x.success ? setR(x.report) : toast(x.message, 'error'))); }, [open]);
  const head = (first) => <thead><tr><th scope="col">{first}</th><th scope="col">{SECOND_AR.calDocs}</th>{CAL_COLS.map(([k, l]) => <th key={k} scope="col">{l}</th>)}</tr></thead>;
  return (
    <Fold id="sd-h-cal" title={SECOND_AR.calTitle} value={r ? countAr(r.overall.docs, 'وثيقة واحدة', 'وثيقتان', 'وثائق', 'وثيقة') : 'يُقرأ عند فتحه'} data-testid="calibration" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <p className="sd-help">{SECOND_AR.calNote}</p>
      {open && !r && <Spinner />}
      {r && (!r.overall.docs ? <p className="la-muted">{SECOND_AR.calEmpty}</p> : (<>
        <div className="sd-table"><table className="la-table" data-testid="calibration-overall">{head(SECOND_AR.calOverall)}<tbody><CalRows rows={[{ key: 'all', name: SECOND_AR.calOverall, ...r.overall }]} /></tbody></table></div>
        <h5>{SECOND_AR.calByExpert}</h5>
        <div className="sd-table"><table className="la-table" data-testid="calibration-experts">{head(SECOND_AR.first)}<tbody><CalRows rows={r.experts} /></tbody></table></div>
        <h5>{SECOND_AR.calByProgram}</h5>
        <div className="sd-table"><table className="la-table" data-testid="calibration-programs">{head('البرنامج')}<tbody><CalRows rows={r.programs} /></tbody></table></div>
      </>))}
    </Fold>
  );
}

// صف إعداد: التسمية ووصفها في جهة، والتحكم في الجهة الأخرى على السطر نفسه. check: مربع اختيار من قائمة، فيسبق اسمه
function Row({ label, hint, children, check = false }) {
  return (
    <label className={`sd-row${check ? ' sd-check' : ''}`}>
      {check && children}
      <span className="sd-lbl"><b>{label}</b>{hint && <small>{hint}</small>}</span>
      {!check && children}
    </label>
  );
}

// إطار النافذة وهي تُقرأ، يعرضه أيضًا «إعداد الوثيقة» قبل أن يعرف البرامج (DocSetup.jsx)
export const DocFrame = ({ children }) => <div className="mid-ov"><div className="la-form mi-form dy-form sd-doc is-load" role="dialog" aria-modal="true" aria-label="وثيقة المبادرة">{children}</div></div>;

export default function CapstoneSettings({ program, canWrite = true, onClose }) {
  const { toast, prompt } = useUI();
  const [d, setD] = useState(null);
  const [c, setC] = useState(null);
  const [grace, setGrace] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { setErr(''); }, [c, grace]);
  useEffect(() => {
    L('admin.capstone-settings', { program_id: program.id }).then((r) => {
      if (!r.success) { toast(r.message, 'error'); onClose(false); return; }
      setD(r); setC(r.settings); setGrace(String(r.grace_days));
    });
  }, [program.id]);
  // المعيار يُرسل كما كُتب ليرفض الخادم خطأه مسمًّى (لا يسقط بصمت إلى الأصل)
  const asSent = (x) => (x ? { ...capstoneConfig(x), rubric: x.rubric ?? null } : x);
  const dirty = !!d && (JSON.stringify(asSent(c)) !== JSON.stringify(asSent(d.settings)) || String(grace) !== String(d.grace_days));
  const close = useGuardedClose(dirty, () => onClose(false));
  useEscape(close);
  if (!d || !c) return <DocFrame><Spinner /></DocFrame>;
  const save = async () => {
    setBusy(true); setErr('');
    // تعليل الدفعة الجارية يُحفظ من الجولة الأولى فلا يُسأل مرة ثانية عند إعادة الإرسال بسبب قفل المعيار
    let running = {};
    const r = await withRubricReason((more) => withRunningReason((extra) => { if (extra.reason) running = { reason: extra.reason }; return L('admin.capstone-settings-save', { program_id: program.id, settings: asSent(c), grace_days: grace, ...running, ...more, ...extra }); }, prompt), prompt, d.rubric_lock?.reason_min);
    setBusy(false);
    if (r.cancelled) return;
    if (!r.success) return setErr(r.message || 'انقطع الاتصال، حاول مرة أخرى');
    toast('حُفظ إعداد الوثيقة. يصل دفعات البرنامج بعد حفظ نسخة له');
    onClose(true);
  };
  const types = c.initiative_types || [];
  const toggleType = (k) => setC({ ...c, initiative_types: types.includes(k) ? types.filter((x) => x !== k) : [...types, k] });
  const toggle = (k) => setC({ ...c, blocking: c.blocking.includes(k) ? c.blocking.filter((x) => x !== k) : [...c.blocking, k] });
  const custom = customList(c), val = valuesAr(c, grace), preset = presetOf(c);
  return (
    <div className="mid-ov" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="la-form mi-form dy-form sd-doc" role="dialog" aria-modal="true" aria-label="وثيقة المبادرة">
        <div className="sd-body">
          <header className="sd-head">
            <h3>وثيقة المبادرة</h3>
            <p>{program.name}</p>
          </header>
          {/* قوالب جاهزة (تقرير خبراء الوثيقة، المرحلة 5): تكتب الحقول القائمة نفسها ولا تحفظ حتى «حفظ»، وما بعدها يُعدَّل كما هو */}
          <section className="sd-pre" role="group" aria-label="قالب جاهز" data-testid="capstone-presets">
            {CAPSTONE_PRESETS.map((p) => (
              <button key={p.key} type="button" aria-pressed={preset === p.key} disabled={!canWrite || busy} onClick={() => setC(applyPreset(c, p.key))} data-testid={`preset-${p.key}`}><b>{p.title}</b><span>{p.note}</span></button>
            ))}
          </section>
          <p className="sd-help" data-testid="capstone-custom">{custom.length ? `${preset ? '' : 'إعداد مخصص. '}يختلف عن الافتراض في: ${custom.join('، ')}` : 'على الافتراض كاملًا'}. يصل التعديل الدفعات بعد حفظ نسخة للبرنامج.</p>
          <fieldset className="sd-fields" disabled={!canWrite || busy}>
            <Fold id="sd-h-send" title="الإرسال والتحسين" value={val.send}>
              <p className="sd-help">متى يُرسل المشارك وثيقته، وكم مرة يحسّنها بعد ملاحظات المراجع.</p>
              <Row label="أقل جاهزية للإرسال (٪)" hint="من 50 إلى 100"><input className="sd-num" type="number" min="50" max="100" value={c.ready_min} onChange={(e) => setC({ ...c, ready_min: e.target.value })} /></Row>
              <Row label="جولات التحسين بعد ملاحظات المراجع" hint="من 0 إلى 5"><input className="sd-num" type="number" min="0" max="5" value={c.max_revisions} onChange={(e) => setC({ ...c, max_revisions: e.target.value })} /></Row>
              <Row label="طلب تعديل فصول محددة بموعد" hint="قرار ثالث للمراجع بعد القبول والإعادة: يفتح للمشارك ما طُلب تعديله وحده، ويُحسب من جولات التحسين نفسها"><input type="checkbox" className="sd-switch" role="switch" checked={!!c.change_requests} onChange={(e) => setC({ ...c, change_requests: e.target.checked })} data-testid="change-requests" /></Row>
              <Row label={AI_AR.setting} hint={d.ai_gate?.ok || c.ai_suggest ? AI_AR.settingHint : `${AI_AR.settingHint}. ${d.ai_gate?.message || AI_AR.gateBlocked}`}><input type="checkbox" className="sd-switch" role="switch" checked={!!c.ai_suggest} disabled={!c.ai_suggest && !d.ai_gate?.ok} onChange={(e) => setC({ ...c, ai_suggest: e.target.checked })} data-testid="ai-suggest" /></Row>
              <Row label={SECOND_AR.setting} hint={SECOND_AR.settingHint}><input type="checkbox" className="sd-switch" role="switch" checked={!!c.second_opinion} onChange={(e) => setC({ ...c, second_opinion: e.target.checked })} data-testid="second-opinion" /></Row>
              <Row label="يشترط راعيًا للمبادرة قبل الإرسال" hint="بريد الراعي في البطاقة"><input type="checkbox" className="sd-switch" role="switch" checked={!!c.sponsor_required} onChange={(e) => setC({ ...c, sponsor_required: e.target.checked })} /></Row>
              <Row label="تأييد الراعي بعد القبول" hint="مطفأ افتراضيًا: الاعتماد للمراجع وحده"><input type="checkbox" className="sd-switch" role="switch" checked={!!c.sponsor_endorsement} onChange={(e) => setC({ ...c, sponsor_endorsement: e.target.checked })} /></Row>
              <Row label={SELF_AR.setting} hint={SELF_AR.settingHint}><input type="checkbox" className="sd-switch" role="switch" checked={!!c.self_assessment} onChange={(e) => setC({ ...c, self_assessment: e.target.checked })} data-testid="self-assessment" /></Row>
              <Row label={REVIEW_DAYS_AR.setting} hint={REVIEW_DAYS_AR.settingHint}><input className="sd-num" type="number" min="0" max={REVIEW_DAYS_MAX} value={c.review_days_announced ?? 0} onChange={(e) => setC({ ...c, review_days_announced: e.target.value })} data-testid="review-days-announced" /></Row>
              <Row label="إظهار التقييم الختامي قبل تقديم الوثيقة" hint="لهذا البرنامج: للإدارة والمراجع، ويُعلَّم «جزئي» ما لم تُقدَّم الوثيقة. لا يغير ما يراه المشارك"><input type="checkbox" className="sd-switch" role="switch" checked={c.show_final_before_submit !== false} onChange={(e) => setC({ ...c, show_final_before_submit: e.target.checked })} data-testid="show-final-before-submit" /></Row>
            </Fold>
            <Fold id="sd-h-edit" title="التعديل بعد الإرسال والاعتماد" value={val.edit}>
              <p className="sd-help">ما يبقى مفتوحًا للمشارك بعد أن يرسل وثيقته أو تُعتمد.</p>
              <Row label="يسحب المشارك تقديمه للتعديل" hint="ما لم تبدأ مراجعته"><input type="checkbox" className="sd-switch" role="switch" checked={!!c.withdraw_before_review} onChange={(e) => setC({ ...c, withdraw_before_review: e.target.checked })} /></Row>
              <Row label="تقرير الأثر وقصة التحول بعد التنفيذ" hint="لا يُطلبان عند الإرسال، ويُفتحان في آخر أسبوعين من البرنامج، أو بعد اعتماد الوثيقة إن لم تُعرف نهايته">
                <select className="sd-sel" value={c.closing_for === 'all' ? 'all' : 'beginner'} onChange={(e) => setC({ ...c, closing_for: e.target.value })} data-testid="closing-for">
                  {Object.entries(CLOSING_FOR_AR).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select></Row>
              <Row label="ما يُفتح بعد الاعتماد">
                <select className="sd-sel" value={c.post_approval_edits} onChange={(e) => setC({ ...c, post_approval_edits: e.target.value })}>
                  {Object.entries(EDITS_AR).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select></Row>
              {c.post_approval_edits === 'off' && <p className="sd-warn" role="note" data-testid="closing-blocked">{c.closing_for === 'all' ? 'لن يستطيع أي مشارك' : 'لن يستطيع مشارك المستوى التأسيسي'} كتابة تقرير الأثر وقصة التحول: يُفتحان بعد الاعتماد، وهذا الاختيار يغلقهما. اختر «{EDITS_AR.closing_only}» لتبقى الوثيقة كما هي ويُكتبا.</p>}
              {c.post_approval_edits === 'revision_request' && <Row label="تحديثات فصول الوثيقة المقبولة بعد الاعتماد" hint="من 0 إلى 5"><input className="sd-num" type="number" min="0" max="5" value={c.max_post_approval_revisions} onChange={(e) => setC({ ...c, max_post_approval_revisions: e.target.value })} /></Row>}
              <Row label="مهلة إعادة الإرسال بعد انتهاء الدفعة (أيام)" hint="من إعداد التقييم النهائي، من 0 إلى 180"><input className="sd-num" type="number" min="0" max="180" value={grace} onChange={(e) => setGrace(e.target.value)} /></Row>
            </Fold>
            {/* المرحلة هـ: درجة الوثيقة المستقلة وعتبتها، والمعيار بيانات معلن للمشارك من اليوم الأول */}
            <Fold id="sd-h-score" title="الدرجة والمعيار" value={val.score}>
              <p className="sd-help">درجة الوثيقة من 100 بالمعيار. في الصيغة المركّبة يجتاز المشارك بإتمام أيام التدريب ودرجة وثيقة تبلغ العتبة، وتخرج الوثيقة من أوزان المنصة.</p>
              <Row label="عتبة اجتياز الوثيقة" hint="من 0 إلى 100"><input className="sd-num" type="number" min="0" max="100" value={c.doc_threshold} onChange={(e) => setC({ ...c, doc_threshold: e.target.value })} data-testid="doc-threshold" /></Row>
              <Row label="مهلة إعادة التقديم الواحدة (أيام)" hint="من التقييم، من 1 إلى 60"><input className="sd-num" type="number" min="1" max="60" value={c.resubmit_days} onChange={(e) => setC({ ...c, resubmit_days: e.target.value })} /></Row>
              <Row label="مهلة التظلّم (أيام)" hint="من التقييم، من 1 إلى 30"><input className="sd-num" type="number" min="1" max="30" value={c.appeal_days} onChange={(e) => setC({ ...c, appeal_days: e.target.value })} /></Row>
              <RubricEditor value={c.rubric} base={d.rubric_base} limits={d.rubric_limits} levels={d.rubric_levels} current={d.settings.rubric ?? null} lock={d.rubric_lock} onChange={(rubric) => setC({ ...c, rubric })} />
              {d.weights_preview && (
                <div className="sd-table"><table className="la-table" data-testid="weights-preview"><caption className="la-muted">حصص الأوزان حين تخرج الوثيقة منها (إعادة تطبيع نسبية)</caption>
                  <thead><tr><th scope="col">المكوّن</th><th scope="col">الآن</th><th scope="col">بلا الوثيقة</th></tr></thead>
                  <tbody>{d.weights_preview.map((w) => <tr key={w.key}><th scope="row">{WEIGHT_AR[w.key] || w.key}</th><td>{w.before}٪</td><td>{w.after}٪{w.diff ? <small className="la-muted"> ({w.diff > 0 ? '+' : ''}{w.diff})</small> : null}</td></tr>)}</tbody></table></div>
              )}
            </Fold>
            {/* نوع المبادرة (م6): يغيّر الأمثلة وحدها للتأسيسي، لا المطلوب ولا الفحوص ولا الدرجة */}
            <Fold id="sd-h-types" title="أنواع المبادرة المتاحة" value={val.types}>
              <p className="sd-help">يختار المشارك التأسيسي نوع مبادرته فتقترب الأمثلة منها، ولا يتغير المطلوب ولا الفحوص ولا الدرجة. «{INITIATIVE_TYPE_OTHER}» متاح دائمًا ويرى صاحبه الأمثلة العامة.</p>
              <div className="sd-grid">
                {INITIATIVE_TYPES.map((t) => (
                  <Row key={t.key} check label={t.label}><input type="checkbox" checked={types.includes(t.key)} onChange={() => toggleType(t.key)} /></Row>
                ))}
              </div>
            </Fold>
            {/* مهل الانتظار لكل طرف (تصور صفحة المبادرات، المرحلة 4): عمود «ينتظر» يحمرّ بعدها، ومهلة الراعي يقرؤها تذكيره أيضًا */}
            <Fold id="sd-h-sla" title="مهل الانتظار لكل طرف" value={val.sla} data-testid="sla-section">
              <p className="sd-help">بعدها تظهر المبادرة في قائمة الإدارة «تجاوز المهلة». مهلة الراعي هي أيضًا ما قبل انتهاء دعوته حين يُذكَّر.</p>
              <Row label="المراجع بعد التقديم (أيام)" hint="من 1 إلى 60"><input className="sd-num" type="number" min="1" max="60" value={c.sla_reviewer_days} onChange={(e) => setC({ ...c, sla_reviewer_days: e.target.value })} data-testid="sla-reviewer" /></Row>
              <Row label="المشارك بعد الإعادة (أيام)" hint="من 1 إلى 60"><input className="sd-num" type="number" min="1" max="60" value={c.sla_participant_days} onChange={(e) => setC({ ...c, sla_participant_days: e.target.value })} data-testid="sla-participant" /></Row>
              <Row label="الراعي بعد دعوته (أيام)" hint="من 1 إلى 60"><input className="sd-num" type="number" min="1" max="60" value={c.sla_sponsor_days} onChange={(e) => setC({ ...c, sla_sponsor_days: e.target.value })} data-testid="sla-sponsor" /></Row>
            </Fold>
            <Fold id="sd-h-block" title="الفحوص المانعة" value={val.block}>
              <p className="sd-help">المانع لا يُرسل معه. يبقى تنبيهًا لمن مستواه تأسيسي في إطار فصله.</p>
              {Object.entries(d.blockable).map(([k, l]) => (
                <Row key={k} check label={l}><input type="checkbox" checked={c.blocking.includes(k)} onChange={() => toggle(k)} /></Row>
              ))}
            </Fold>
          </fieldset>
          <AiEvalPanel />
          <CalibrationPanel />
          <Fold id="sd-h-time" title="الوقت المحسوب للتقديم الأول" value={timeAr(d.preview)}>
            <div className="sd-table">
              <table className="la-table"><thead><tr><th scope="col">المستوى</th>{Object.values(SCOPE_AR).map((x) => <th key={x} scope="col">{x}</th>)}<th scope="col">المستهدف</th></tr></thead>
                <tbody>{d.preview.map((p) => (
                  <tr key={p.level}><th scope="row">{levelAr(p.level)}</th>{Object.keys(SCOPE_AR).map((s) => <td key={s}>{p.minutes[s]} د</td>)}
                    <td>{p.target} د{p.over && <small className="la-err"> يتجاوز بأكثر من 20٪</small>}</td></tr>
                ))}</tbody></table>
            </div>
          </Fold>
        </div>
        <footer className="sd-foot">
          {canWrite && <button type="button" className="btn-sm primary" disabled={busy || !dirty} onClick={save}>{busy ? 'لحظة…' : 'حفظ'}</button>}
          <button type="button" className="btn-sm ghost" onClick={close}>إغلاق</button>
          {dirty && <span className="sd-dirty" role="status">تعديلات غير محفوظة</span>}
          <ActionError message={err} />
        </footer>
      </div>
    </div>
  );
}
