// ════════════════════════════════════════════════════════════════
// وثيقة المبادرة عند مستشار المشارك (R2، القسم 11): قراءتها، ومراجعتها بالقرار نفسه الذي تتخذه الإدارة
// ════════════════════════════════════════════════════════════════
// الخادم (xp.capstone-review) يتحقق أن الخبير مقرِّر المبادرة (المستشار الفعلي، أو نائب قائد الفريق المعتمد حيث يقرّر القائد)،
// ويحسم نوع الإعادة المتاحة، ودرجة القبول تغذي مكون المشروع. عضو فريق الدفعة يطّلع ولا يقرّر (فرق الخبراء، المرحلة 1).
import React, { useEffect, useState } from 'react';
import { xpCall } from '../api.js';
import { POPUP_BLOCKED } from '../ui.jsx';
import { acceptAskAr, DECISION_ASK_AR, decisionSummaryAr, docScaleAr, RUBRIC, RUBRIC_LEVEL_NAMES_AR, RUBRIC_MAX } from '../../../supabase/functions/leaders-api/capstone.js';
import { askConfirm } from '../ConfirmDialog.jsx';
import { notDeciderReason } from '../xp-team.js';
import { CHANGE_STATE_AR, valueText } from '../../../supabase/functions/leaders-api/capstone-versions.js';
import { ANNEX_AR, ANNEX_KIND_AR } from '../../../supabase/functions/leaders-api/capstone-annexes.js';
import { dateAr } from '../../../supabase/functions/leaders-api/capstone.js';
import { initiativeTypeOf } from '../../../supabase/functions/leaders-api/business-case.js';
import { JOURNEY_AR, ORIGIN_AR, TREND_AR } from '../../../supabase/functions/leaders-api/capstone-journey.js';
import { addDays, CHANGE_REQUEST_AR, DUE_DEFAULT_DAYS, DUE_MAX_DAYS } from '../../../supabase/functions/leaders-api/capstone-change-request.js';
import { AI_AR, AI_CONFIDENCE_AR, AI_REASON_MAX, aiFor, pinFirst, reasonsMissing } from '../../../supabase/functions/leaders-api/capstone-ai.js';
import { SECOND_AR } from '../../../supabase/functions/leaders-api/capstone-second.js';

// ملاحق ما بعد الاعتماد للمستشار المسند (تصور تعديل الوثيقة، المرحلة 3): الخادم يرسلها له وحده، ولا تحتاج قرارًا
export function AnnexTimeline({ pid }) {
  const [a, setA] = useState(null);
  useEffect(() => { let on = true; xpCall('xp.capstone-doc', { participant_id: pid }).then((r) => { if (on && r?.success) setA(r.annexes || null); }, () => null); return () => { on = false; }; }, [pid]);
  if (!a) return null;
  return (
    <details className="stack" style={{ gap: 4 }} aria-label={ANNEX_AR.timeline} data-testid="annex-timeline">
      <summary><b>{ANNEX_AR.timeline}</b>{a.items?.length ? <small className="muted"> ({a.items.length})</small> : null}</summary>
      <p className="small muted">{ANNEX_AR.timelineNote}</p>
      {!a.items?.length ? <p className="small muted">{ANNEX_AR.empty}</p> : (
        <ol className="small">{a.items.map((x) => (
          <li key={x.id}><b>{dateAr(x.at)}</b> · {ANNEX_KIND_AR[x.kind]}: {x.title}{x.evidence ? ` · أدلة ${x.evidence}` : ''}
            {x.narrative && <p className="muted" style={{ whiteSpace: 'pre-wrap' }}>{x.narrative}</p>}</li>
        ))}</ol>
      )}
    </details>
  );
}

const SCALE = Array.from({ length: RUBRIC_MAX }, (_, i) => i + 1);

// مسيرة الوثيقة للمراجع الفعلي (الوثيقة الحية، المرحلة الأولى): المحطات بتواريخها، ومقارنة أي نسختين (افتراضيًا خط الأساس
// مقابل الأحدث)، والنمو بُعدًا ببُعد، وتقييم خط الأساس بالمعيار نفسه. الخادم (xp.capstone-journey) يحسم من يراها، ولا تُفتح إلا عند الطلب
export function DocJourney({ pid }) {
  const [open, setOpen] = useState(false);
  const [d, setD] = useState(null);
  const [pair, setPair] = useState({ from: '', to: '' });
  const [scores, setScores] = useState({});
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState(null);
  const load = async (p = null) => {
    setBusy('load');
    const r = await xpCall('xp.capstone-journey', { participant_id: pid, ...(p ? { from: p.from, to: p.to } : {}) }).catch((e) => ({ success: false, message: e.message }));
    setBusy('');
    if (!r.success) return setMsg({ err: r.message });
    setD(r);
    if (r.compare) setPair({ from: r.compare.from.id, to: r.compare.to.id });
  };
  useEffect(() => { if (open && !d) load(); }, [open]);
  const j = d?.journey;
  const rubric = d?.rubric || [];
  // ملف النسخة المحفوظة من لقطتها وببصمتها (المرحلة الرابعة): النافذة تُفتح متزامنة مع النقرة فلا يحجبها المتصفح
  const versionDoc = async (vid) => {
    const win = window.open('', '_blank');
    if (!win) return setMsg({ err: POPUP_BLOCKED });
    setBusy(`doc:${vid}`); setMsg(null);
    const r = await xpCall('xp.capstone-saved-doc', { participant_id: pid, version_id: vid }).catch((e) => ({ success: false, message: e.message }));
    setBusy('');
    if (!r.success) { win.close(); return setMsg({ err: r.message }); }
    const { openCapstoneDoc } = await import('./Capstone.jsx');
    await openCapstoneDoc(r.doc, win, { keepReadiness: true, kind: 'working', appendix: false, pdf: r.pdf });
  };
  const assess = async () => {
    setBusy('assess'); setMsg(null);
    const r = await xpCall('xp.capstone-baseline-assess', { participant_id: pid, scores }).catch((e) => ({ success: false, message: e.message }));
    setBusy('');
    if (!r.success) return setMsg({ err: r.message });
    setD({ ...d, journey: r.journey }); setScores({}); setMsg({ ok: JOURNEY_AR.baselineAssessed });
  };
  return (
    <details className="stack" style={{ gap: 6 }} data-testid="doc-journey" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary><b>{JOURNEY_AR.staffTitle}</b></summary>
      <p className="small muted">{JOURNEY_AR.staffNote}</p>
      {msg?.err && <p className="alert err small" role="alert">{msg.err}</p>}
      {msg?.ok && <p className="alert ok small" role="status">{msg.ok}</p>}
      {busy === 'load' && !d && <p className="small muted">لحظة…</p>}
      {j && (!j.items.length ? <p className="small muted">{JOURNEY_AR.empty}</p> : (
        <ol className="small" data-testid="journey-items">{j.items.map((x, i) => (
          <li key={x.id || i}><b>{dateAr(x.at)}</b> · {x.label}{x.version ? <small className="muted"> (النسخة {x.version})</small> : null}
            {x.tags?.map((t) => <span key={t} className="chip"> {t}</span>)}
            {x.decision_item && x.score != null ? <small className="muted"> · {x.score} من 100</small> : null}
            {x.version_item && <button type="button" className="link small" disabled={!!busy} onClick={() => versionDoc(x.id)} data-testid="journey-version-doc"> {busy === `doc:${x.id}` ? 'لحظة…' : 'ملف النسخة ↗'}</button>}</li>
        ))}</ol>
      ))}
      {j && !j.baseline && <p className="small muted">{JOURNEY_AR.baselineMissing}</p>}
      {j?.baseline && <p className="small muted" data-testid="journey-baseline">خط الأساس: {ORIGIN_AR[j.baseline.origin] || ''} · {dateAr(j.baseline.at)}{j.baseline.reason ? ` · ${j.baseline.reason}` : ''}{j.baseline.assessed_at ? ` · ${JOURNEY_AR.baselineAssessed} ${dateAr(j.baseline.assessed_at)}` : ''}</p>}
      {j?.growth && (
        <div className="stack" style={{ gap: 2 }} data-testid="journey-growth">
          <b className="small">النمو منذ خط الأساس</b>
          {j.growth.summary_ar && <p className="small" data-testid="journey-growth-summary">{j.growth.summary_ar}</p>}
          {!j.growth.same_standard && <p className="alert warn small">{JOURNEY_AR.mismatch}</p>}
          <ul className="small">{j.growth.dims.map((g) => <li key={g.key}>{g.title}: {g.from} ← {g.to} <small className="muted">({TREND_AR[g.trend]})</small></li>)}</ul>
        </div>
      )}
      {j?.options?.length > 1 && (
        <div className="stack" style={{ gap: 4 }} data-testid="journey-compare">
          <b className="small">{JOURNEY_AR.compare}</b>
          <div className="row">
            <label className="small">{JOURNEY_AR.from} <select className="input" value={pair.from} onChange={(e) => setPair({ ...pair, from: e.target.value })}>{j.options.map((o) => <option key={o.id} value={o.id}>{o.label}{o.at ? ` · ${dateAr(o.at)}` : ''}</option>)}</select></label>
            <label className="small">{JOURNEY_AR.to} <select className="input" value={pair.to} onChange={(e) => setPair({ ...pair, to: e.target.value })}>{j.options.map((o) => <option key={o.id} value={o.id}>{o.label}{o.at ? ` · ${dateAr(o.at)}` : ''}</option>)}</select></label>
            <button type="button" className="btn ghost sm" disabled={!!busy || !pair.from || !pair.to || pair.from === pair.to} onClick={() => load(pair)}>{busy === 'load' ? 'لحظة…' : 'قارن'}</button>
          </div>
          {d.compare && <CompareChapters c={d.compare} />}
        </div>
      )}
      {j?.baseline && rubric.length > 0 && (
        <div className="stack" style={{ gap: 4 }} data-testid="baseline-assess">
          <b className="small">{JOURNEY_AR.baselineAssess}</b>
          <ul className="ca-list">{rubric.map((r) => (
            <li key={r.key}><span>{r.title}</span>
              <span className="rubric-seg" role="radiogroup" aria-label={`خط الأساس: ${r.title}`}>{SCALE.map((n) => (
                <button key={n} type="button" role="radio" aria-checked={scores[r.key] === n} className={`btn sm ${scores[r.key] === n ? '' : 'ghost'}`} title={`${RUBRIC_LEVEL_NAMES_AR[n - 1]}: ${r.anchors?.[n - 1] || ''}`} onClick={() => setScores({ ...scores, [r.key]: n })}>{n}</button>
              ))}</span></li>
          ))}</ul>
          <button type="button" className="btn sm" disabled={!!busy || rubric.some((r) => !scores[r.key])} onClick={assess}>{busy === 'assess' ? 'لحظة…' : 'احفظ تقييم خط الأساس'}</button>
        </div>
      )}
    </details>
  );
}

// الفرق بين نسختين فصلًا بفصل (chapterDiff في الخادم)، وعلامة اختلاف المعيار
function CompareChapters({ c }) {
  return (
    <div className="stack" style={{ gap: 4 }} data-testid="journey-diff">
      <p className="small muted">{c.from.label} ({dateAr(c.from.at) || JOURNEY_AR.live}) ← {c.to.label} ({c.to.at ? dateAr(c.to.at) : JOURNEY_AR.live})</p>
      {c.rubric_mismatch && <p className="alert warn small">{JOURNEY_AR.mismatch}</p>}
      {!c.chapters.length ? <p className="small muted">{JOURNEY_AR.same}</p> : c.chapters.map((ch) => (
        <details key={ch.key}>
          <summary>{ch.title} <small className="muted">({CHANGE_STATE_AR[ch.state]})</small></summary>
          {ch.fields.map((f) => (
            <div key={f.key} className="small">
              <b>{f.label}</b>
              <p className="muted" style={{ whiteSpace: 'pre-wrap' }}>قبل: {valueText(f.before) || 'فارغ'}</p>
              <p style={{ whiteSpace: 'pre-wrap' }}>بعد: {valueText(f.after) || 'فارغ'}</p>
            </div>
          ))}
        </details>
      ))}
    </div>
  );
}

// ما تغيّر منذ النسخة السابقة حين تعود الوثيقة (تصور تعديل الوثيقة، المرحلة 2): يحسبه الخادم للمستشار وحده عند العرض
export function VersionChanges({ changes }) {
  if (!changes?.chapters) return null;
  return (
    <div className="stack" style={{ gap: 4 }} aria-label="ما تغيّر منذ النسخة السابقة">
      <b>ما تغيّر منذ النسخة السابقة</b>
      {!changes.chapters.length ? <p className="small muted">لم يتغيّر شيء في الإجابات.</p> : changes.chapters.map((ch) => (
        <details key={ch.key}>
          <summary>{ch.title} <small className="muted">({CHANGE_STATE_AR[ch.state]})</small></summary>
          {ch.fields.map((f) => (
            <div key={f.key} className="small">
              <b>{f.label}</b>
              <p className="muted" style={{ whiteSpace: 'pre-wrap' }}>قبل: {valueText(f.before) || 'فارغ'}</p>
              <p style={{ whiteSpace: 'pre-wrap' }}>بعد: {valueText(f.after) || 'فارغ'}</p>
            </div>
          ))}
        </details>
      ))}
    </div>
  );
}

// طلب تحديث الجوهر بعد الاعتماد للمستشار المسند (المرحلة 4): سببه، والمعتمد مقابل المقترح فصلًا بفصل، والقرار.
// القبول يصدر بصمة جديدة ولا يغيّر الدرجة ولا الشهادة، والإبقاء يترك المعتمدة كما هي
export function CoreUpdateReview({ pid }) {
  const [u, setU] = useState(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState(null);
  useEffect(() => { let on = true; xpCall('xp.capstone-doc', { participant_id: pid }).then((r) => { if (on && r?.success) setU(r.core_update || null); }, () => null); return () => { on = false; }; }, [pid]);
  if (!u) return msg ? <p className="alert ok small" role="status">{msg}</p> : null;
  const act = async (decision) => {
    setBusy(decision); setMsg(null);
    const r = await xpCall('xp.capstone-update', { participant_id: pid, decision, note }).catch((e) => ({ success: false, message: e.message }));
    setBusy('');
    if (!r.success) return setMsg(r.message);
    setU(null); setMsg(decision === 'accept' ? 'اعتُمد التحديث، وصار للوثيقة بصمة جديدة.' : 'بقيت الوثيقة المعتمدة كما هي، وعادت فصولها عند المشارك إلى نصها المعتمد.');
  };
  return (
    <section className="card stack" aria-label="طلب تحديث الوثيقة المعتمدة" data-testid="core-update-review">
      <b>طلب تحديث الوثيقة المعتمدة</b>
      <p className="small">{u.reason}</p>
      <p className="small muted">تبقى المعتمدة المنشورة حتى تقرر. القبول لا يغيّر الدرجة ولا الشهادة، والإبقاء يعيد فصول المشارك إلى نصها المعتمد.</p>
      {!u.chapters.length ? <p className="small muted">لم يتغيّر شيء في الإجابات بعد.</p> : u.chapters.map((ch) => (
        <details key={ch.key}>
          <summary>{ch.title} <small className="muted">({CHANGE_STATE_AR[ch.state]})</small></summary>
          {ch.fields.map((f) => (
            <div key={f.key} className="small">
              <b>{f.label}</b>
              <p className="muted" style={{ whiteSpace: 'pre-wrap' }}>المعتمد: {valueText(f.before) || 'فارغ'}</p>
              <p style={{ whiteSpace: 'pre-wrap' }}>المقترح: {valueText(f.after) || 'فارغ'}</p>
            </div>
          ))}
        </details>
      ))}
      <label className="small" htmlFor="core-note">ملاحظة للمشارك (اختيارية)</label>
      <textarea id="core-note" className="input" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
      {msg && <p className="alert err small" role="alert">{msg}</p>}
      <div className="row">
        <button type="button" className="btn sm" disabled={!!busy} onClick={() => act('accept')}>{busy === 'accept' ? 'لحظة…' : 'اعتمد التحديث'}</button>
        <button type="button" className="btn ghost sm" disabled={!!busy} onClick={() => act('keep')}>{busy === 'keep' ? 'لحظة…' : 'أبقِ المعتمدة'}</button>
      </div>
    </section>
  );
}

// الوثيقة تُفتح في نافذة متزامنة مع النقرة حتى لا يحجبها المتصفح، ثم تُملأ بعد رد الخادم (كما في صفحة المبادرة).
// النافذة المحجوبة أو الخطأ أثناء الملء كانا يمضيان بلا أثر (R3): يعيد نص الخطأ للعرض، أو '' عند النجاح
export async function openInitiative(pid) {
  const win = window.open('', '_blank');
  if (!win) return POPUP_BLOCKED;
  try {
    const r = await xpCall('xp.capstone-doc', { participant_id: pid });
    if (!r.success) { win.close(); return r.message || 'تعذّر فتح الوثيقة الآن، حاول بعد قليل'; }
    const { openCapstoneDoc } = await import('./Capstone.jsx');
    // الخبير مراجع: ملحق المراجع بخيار صريح (المرحلة 21)، والخادم لا يضع الحقل إلا بعد فحص النطاق
    const ok = await openCapstoneDoc(r.doc, win, { keepReadiness: true, kind: 'reader', annex: true, pdf: r.pdf });
    return ok === false ? POPUP_BLOCKED : '';
  } catch (e) {
    try { win.close(); } catch { /* أُغلقت */ }
    console.error('open initiative:', e);
    return 'تعذّر عرض الوثيقة الآن، حاول بعد قليل';
  }
}


// الرأي الآلي المقترح لبعد واحد (الوثيقة الحية، المرحلة الثالثة): لا يظهر قبل أن يختار المراجع مستواه، ثم مطويًا.
// الاختلاف بمستويين أو أكثر يلزمه سطر سبب، والخادم يتحقق منه. لا يصل المشارك
export function AiCriterion({ panel, k, level, first, reason, onReason }) {
  const x = aiFor(panel, k, level, first);
  if (!x) return null;
  return (
    <div className="stack" style={{ gap: 4 }} data-testid="ai-criterion">
      <details>
        <summary className="small">{AI_AR.title}{x.chip ? <span className="chip warn"> {x.chip}</span> : null}</summary>
        <div className="small stack" style={{ gap: 2 }}>
          <span>{AI_AR.level}: <b>{x.level_ar}</b> · {AI_AR.confidence}: {AI_CONFIDENCE_AR[x.confidence] || ''}</span>
          {x.evidence.length ? <><b>{AI_AR.evidence}</b><ul>{x.evidence.map((e, i) => <li key={i} className="muted">«{e}»</li>)}</ul></> : <span className="muted">{AI_AR.noEvidence}</span>}
          {!!x.gaps.length && <><b>{AI_AR.gaps}</b><ul>{x.gaps.map((g, i) => <li key={i}>{g}</li>)}</ul></>}
          <span className="muted">{AI_AR.note}</span>
        </div>
      </details>
      {x.needsReason && <input className="input" maxLength={AI_REASON_MAX} placeholder={AI_AR.reason} aria-label={AI_AR.reason} value={reason || ''} onChange={(e) => onReason(e.target.value)} data-testid="ai-reason" />}
    </div>
  );
}

// طلب التعديل (الوثيقة الحية، المرحلة الثانية): النطاق والفصول وملاحظة كل فصل والموعد. الخلاصة سببه، والخادم يتحقق من كل شيء
const todayIso = () => new Date().toISOString().slice(0, 10);
export const emptyRequest = () => ({ scope: 'chapters', chapters: [], chapter_notes: {}, due_date: addDays(todayIso(), DUE_DEFAULT_DAYS) });
export const requestReady = (q) => !!q.due_date && (q.scope === 'whole' || q.chapters.length > 0);
export function ChangeRequestFields({ chapters, value: q, onChange }) {
  const set = (x) => onChange({ ...q, ...x });
  const toggle = (k) => set({ chapters: q.chapters.includes(k) ? q.chapters.filter((x) => x !== k) : [...q.chapters, k] });
  const shown = q.scope === 'whole' ? [] : chapters.filter((ch) => q.chapters.includes(ch.key));
  return (
    <fieldset className="stack" style={{ gap: 6 }} data-testid="change-request-fields">
      <legend className="small"><b>{CHANGE_REQUEST_AR.scope}</b></legend>
      <div className="row" role="radiogroup" aria-label={CHANGE_REQUEST_AR.scope}>
        {['chapters', 'whole'].map((k) => (
          <button key={k} type="button" role="radio" aria-checked={q.scope === k} className={`btn sm ${q.scope === k ? '' : 'ghost'}`} onClick={() => set({ scope: k })}>{CHANGE_REQUEST_AR[k]}</button>
        ))}
      </div>
      {q.scope === 'chapters' && (
        <div className="stack" style={{ gap: 2 }}>{chapters.map((ch) => (
          <label key={ch.key} className="small row"><input type="checkbox" checked={q.chapters.includes(ch.key)} onChange={() => toggle(ch.key)} /> {ch.title}</label>
        ))}</div>
      )}
      {shown.map((ch) => (
        <label key={ch.key} className="small stack" style={{ gap: 2 }}>{ch.title}: {CHANGE_REQUEST_AR.chapterNote}
          <textarea className="input" rows={2} maxLength={1500} value={q.chapter_notes[ch.key] || ''} onChange={(e) => set({ chapter_notes: { ...q.chapter_notes, [ch.key]: e.target.value } })} />
        </label>
      ))}
      <label className="small">{CHANGE_REQUEST_AR.due}{' '}
        <input className="input" type="date" min={addDays(todayIso(), 1)} max={addDays(todayIso(), DUE_MAX_DAYS)} value={q.due_date} onChange={(e) => set({ due_date: e.target.value })} data-testid="change-request-due" />
      </label>
    </fieldset>
  );
}

// teamOnly: فُتح من «مبادرات فريقي» فلا يُعرض القرار قبل معرفة الدور. غيره (المستشار في طابوره) يبقى على سلوكه: تعذّر
// القراءة لا يحجب القرار، والخادم يرفض من لا يقرّر على كل حال
export function CapstoneReviewForm({ pid, onDone, onClose, teamOnly = false }) {
  // لا قرار مختار سلفًا (تقرير خبراء الوثيقة، المرحلة 1): القبول المختار افتراضيًا يميل بالمراجع إليه، فيختار صراحة ثم يؤكد بملخص
  const [decision, setDecision] = useState(null);
  const [scores, setScores] = useState({});
  const [note, setNote] = useState('');
  const [why, setWhy] = useState('');
  const [exceptional, setExceptional] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [changes, setChanges] = useState(null);
  const [type, setType] = useState(null);
  const [cardNote, setCardNote] = useState(null);
  // إطار الأولوية الموزون (doc.meta.track.priority) لمجموع الدرجات في الملخص، وتأييد الراعي من إعداد البرنامج لسؤال التأكيد
  const [priority, setPriority] = useState(null);
  const [endorse, setEndorse] = useState(false);
  // طلب التعديل: مفعّل في برنامج المشارك (change_requests) وفصول وثيقته، من الخادم
  const [reqPanel, setReqPanel] = useState(null);
  const [req, setReq] = useState(emptyRequest);
  // معيار البرنامج أو الدفعة من الخادم (المرحلة هـ)، وإلا المعيار الأصل
  const [rubric, setRubric] = useState(RUBRIC);
  // الرأي الآلي المقترح (المرحلة الثالثة): من الخادم للمراجع الفعلي إن فعّله البرنامج، وأسباب الاختلاف لكل بعد
  const [ai, setAi] = useState(null);
  const [reasons, setReasons] = useState({});
  // اختيارك لكل بعد لحظة ظهر لك الرأي الآلي: يُثبَّت مرة ويُرسل مع القرار (ai_first)، فلا يمحو تعديلُك بعد رؤيته الاختلافَ الذي كان
  const [first, setFirst] = useState({});
  // دور الخبير في المبادرة (فرق الخبراء، المرحلة 1): من لا يقرّر يرى لوحة القراءة وحدها مع سطر السبب
  const [team, setTeam] = useState(null);
  const [openErr, setOpenErr] = useState(null);
  // لا يُعرض نموذج القرار قبل معرفة الدور: null تحميل، 'ok' وصل، 'fail' تعذّر
  const [loaded, setLoaded] = useState(null);
  // سلّم التقييم من الخادم وحده يُعرض في لوحة القراءة (يرسله ما دامت الوثيقة مسلَّمة)
  const [serverRubric, setServerRubric] = useState(false);
  useEffect(() => { setFirst((f) => pinFirst(ai, scores, f)); }, [ai, scores]);
  const load = (on = () => true) => xpCall('xp.capstone-doc', { participant_id: pid }).then((r) => { if (on()) setLoaded(r?.success ? 'ok' : 'fail'); if (on() && r?.success) { setTeam(r.my_role ? { my_role: r.my_role, can_decide: r.can_decide, reason: r.reason || null } : null); setChanges(r.changes || null); setType(initiativeTypeOf(r.doc)); setCardNote(r.card_note || null); setPriority(r.doc?.meta?.track?.priority || null); setEndorse(r.sponsor_endorsement === true); setReqPanel(r.change_request || null); setAi(r.ai || null); if (Array.isArray(r.rubric) && r.rubric.length) { setRubric(r.rubric); setServerRubric(true); } } }, () => { if (on()) setLoaded('fail'); });
  useEffect(() => { let on = true; load(() => on); return () => { on = false; }; }, [pid]);
  const missing = rubric.filter((r) => !scores[r.key]).map((r) => r.title);
  const noReason = reasonsMissing(ai, scores, reasons, first);
  const ready = !decision ? false : decision === 'accept' ? !missing.length && !noReason.length : !!note.trim() && (!exceptional || why.trim().length >= 10) && (decision !== 'request' || requestReady(req));
  const send = async () => {
    if (busy || !decision) return;
    // الملخص قبل الإرسال بنص الإدارة نفسه (capstone.js decisionSummaryAr): الدرجات ومجموعها، وما يصل المشارك
    const ask = decision === 'request' ? CHANGE_REQUEST_AR.confirm : decision === 'return' ? (exceptional ? DECISION_ASK_AR.returnExceptional : DECISION_ASK_AR.return) : acceptAskAr({ endorse });
    const lines = decisionSummaryAr({ rubric: decision === 'accept' ? rubric : null, scores, note, priority, by: 'expert' });
    if (!(await askConfirm(ask, { ok: sendLabel, lines }))) return;
    setBusy(true); setErr('');
    const body = decision === 'accept'
      ? { participant_id: pid, decision, scores, note, ai_reasons: reasons, ai_first: first }
      : { participant_id: pid, decision, note, ...(decision === 'request' ? req : {}), ...(exceptional ? { exceptional: true, exceptional_reason: why } : {}) };
    const r = await xpCall('xp.capstone-review', body);
    setBusy(false);
    // قرر غيره للتو (409 stale، القرار التفاؤلي في capstone.ts): تُغلق اللوحة برسالة الخادم ويُحدَّث ما حولها، فيظهر القرار القائم
    if (!r.success && r.code === 'stale') { onDone?.(r.message); return; }
    if (!r.success) { setErr(r.message); if (r.code === 'revisions') setExceptional(true); if (r.code === 'ai_reason') load(); return; }
    onDone?.(r.warning || (decision === 'accept' ? 'قُبلت الوثيقة بمعيارك، وتُحتسب درجتها في مكون المشروع.' : decision === 'request' ? CHANGE_REQUEST_AR.sent : 'أُعيدت الوثيقة للمشارك بملاحظتك.'));
  };
  const sendLabel = decision === 'accept' ? 'اقبل الوثيقة' : decision === 'request' ? CHANGE_REQUEST_AR.send : 'أعدها بملاحظتك';
  const noteLabel = decision === 'accept' ? 'ملاحظتك للمشارك (اختيارية)' : decision === 'request' ? CHANGE_REQUEST_AR.reason : 'ما الذي يحسّنه المشارك (إلزامي)';
  const readOnly = notDeciderReason(team);
  if (!loaded || (loaded === 'fail' && teamOnly)) return (
    <div className="stack" style={{ gap: 8 }} aria-busy={!loaded} data-testid="review-loading">
      <p className={loaded ? 'alert warn small' : 'small muted'} role={loaded ? 'alert' : 'status'}>{loaded ? 'تعذّر تحميل الوثيقة. أعد المحاولة بعد قليل.' : 'جارٍ تحميل الوثيقة…'}</p>
      {loaded && <div className="row"><button type="button" className="link small" onClick={() => { setLoaded(null); load(); }}>أعد المحاولة</button> <button type="button" className="link small" onClick={onClose}>إغلاق</button></div>}
    </div>
  );
  if (readOnly) return (
    <div className="stack" style={{ gap: 8 }} aria-label="وثيقة المبادرة للاطلاع" data-testid="review-read-only">
      <p className="alert info small" role="note">{readOnly}</p>
      <VersionChanges changes={changes} />
      {/* سلّم التقييم كما أُعلن للمشارك، للعرض وحده (يرسله الخادم للفريق) */}
      {serverRubric && <ul className="ca-list" data-testid="review-rubric-read">{rubric.map((r) => <li key={r.key}><b>{r.title}</b></li>)}</ul>}
      <AnnexTimeline pid={pid} />
      {openErr && <p className="alert warn small" role="alert">{openErr}</p>}
      <div className="row"><button type="button" className="link small" onClick={async () => setOpenErr(await openInitiative(pid))}>افتح الوثيقة ↗</button> <button type="button" className="link small" onClick={onClose}>إغلاق</button></div>
    </div>
  );
  return (
    <div className="stack" style={{ gap: 8 }} aria-label="مراجعة وثيقة المبادرة">
      {loaded === 'fail' && <p className="alert warn small" role="status" data-testid="review-load-failed">تعذّر تحميل تفاصيل الوثيقة، ويمكنك القرار الآن. <button type="button" className="link small" onClick={() => load()}>أعد المحاولة</button></p>}
      {/* نوع المبادرة (م6) وسمًا للسياق وحده: لا يغيّر المعيار ولا الدرجة */}
      {type && <p className="small muted" data-testid="initiative-type-tag"><span className="chip">{type}</span> نوع المبادرة كما اختاره المشارك، للسياق وحده ولا يغيّر المعيار.</p>}
      {/* البطاقة مسلَّمة لم تُراجَع والوثيقة عندك (دفعة لا تشترط اعتماد البطاقة): النص من الخادم (CARD_PENDING_REVIEWER_AR في capstone.js) */}
      {cardNote && <p className="alert warn small" role="note" data-card-pending>{cardNote}</p>}
      <VersionChanges changes={changes} />
      <div className="row" role="radiogroup" aria-label="القرار">
        {!decision && <small className="muted" data-testid="decision-pick">اختر قرارك:</small>}
        <button type="button" role="radio" aria-checked={decision === 'accept'} className={`btn sm ${decision === 'accept' ? '' : 'ghost'}`} onClick={() => setDecision('accept')}>اقبلها بالمعيار</button>
        <button type="button" role="radio" aria-checked={decision === 'return'} className={`btn sm ${decision === 'return' ? '' : 'ghost'}`} onClick={() => setDecision('return')}>أعدها للتحسين</button>
        {reqPanel?.enabled && <button type="button" role="radio" aria-checked={decision === 'request'} className={`btn sm ${decision === 'request' ? '' : 'ghost'}`} onClick={() => setDecision('request')} data-testid="decision-request">{CHANGE_REQUEST_AR.action}</button>}
      </div>
      {decision === 'request' && <ChangeRequestFields chapters={reqPanel?.chapters || []} value={req} onChange={setReq} />}
      {decision === 'accept' && <p className="small muted" data-testid="doc-scale">{docScaleAr()}</p>}
      {decision === 'accept' && ai?.status === 'ready' && <p className="small muted" data-testid="ai-hint">{AI_AR.hidden}</p>}
      {decision === 'accept' && (ai?.status === 'pending' || ai?.status === 'failed') && <p className="small muted" data-testid="ai-status">{ai.status === 'pending' ? AI_AR.pending : AI_AR.failed}</p>}
      {decision === 'accept' && (
        <ul className="ca-list" data-testid="review-rubric">{rubric.map((r) => (
          <li key={r.key}><span>{r.title} <small className="muted">(إلزامي)</small></span>
            <span className="rubric-seg" role="radiogroup" aria-label={r.title}>{SCALE.map((n) => (
              <button key={n} type="button" role="radio" aria-checked={scores[r.key] === n} className={`btn sm ${scores[r.key] === n ? '' : 'ghost'}`} title={r.anchors?.[n - 1]} onClick={() => setScores({ ...scores, [r.key]: n })}>{n}</button>
            ))}</span>
            {scores[r.key] && r.anchors?.[scores[r.key] - 1] && <small className="muted" data-testid="rubric-anchor">{RUBRIC_LEVEL_NAMES_AR[scores[r.key] - 1]}: {r.anchors[scores[r.key] - 1]}</small>}
            <AiCriterion panel={ai} k={r.key} level={scores[r.key]} first={first[r.key]} reason={reasons[r.key]} onReason={(v) => setReasons({ ...reasons, [r.key]: v })} /></li>
        ))}</ul>
      )}
      {/* عنوان ظاهر لكل حقل، والإلزام فيه لا في النص النائب وحده */}
      {decision && <label className="small stack" style={{ gap: 2 }}>{noteLabel}
        <textarea className="input" rows={3} maxLength={3000} aria-required={decision !== 'accept' || undefined} value={note} onChange={(e) => setNote(e.target.value)} data-testid="review-note" />
      </label>}
      {decision && decision !== 'accept' && exceptional && <label className="small stack" style={{ gap: 2 }}>سبب الإعادة الاستثنائية (إلزامي، عشرة أحرف على الأقل)
        <input className="input" maxLength={500} aria-required="true" value={why} onChange={(e) => setWhy(e.target.value)} />
      </label>}
      {decision === 'accept' && missing.length > 0 && <p className="small muted">قيّم كل الأبعاد قبل القبول: {missing.join('، ')}</p>}
      {decision === 'accept' && !missing.length && noReason.length > 0 && <p className="small muted">{AI_AR.reasonRequired}</p>}
      {err && <p className="alert err small" role="alert">{err}</p>}
      <div className="row">
        {decision && <button className="btn sm" disabled={busy || !ready} onClick={send}>{sendLabel}</button>}
        <button type="button" className="link small" onClick={onClose}>إلغاء</button>
      </div>
    </div>
  );
}

// ── الرأي الثاني من بوابة الخبير (الوثيقة الحية، المرحلة الرابعة) ──
// طلبات أسندتها الإدارة إليه عند الاستثناء: يقرأ الوثيقة ويقيّمها بالمعيار نفسه مستقلًا. لا يرى تقييم المراجع الأول ولا الرأي
// الآلي، ولا يرى المشارك رأيه، والقرار النهائي للإدارة. الخادم (xp.second-opinion*) يتحقق أن الطلب مفتوح له وحده
export function SecondOpinionForm({ id, onDone, onClose }) {
  const [d, setD] = useState(null);
  const [scores, setScores] = useState({});
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  useEffect(() => { let on = true; xpCall('xp.second-opinion', { id }).then((r) => { if (on) (r?.success ? setD(r) : setErr(r?.message || SECOND_AR.notFound)); }, (e) => on && setErr(e.message)); return () => { on = false; }; }, [id]);
  const read = async () => {
    const win = window.open('', '_blank');
    if (!win) return setErr(POPUP_BLOCKED);
    const { openCapstoneDoc } = await import('./Capstone.jsx');
    await openCapstoneDoc(d.doc, win, { keepReadiness: true, kind: 'reader', pdf: d.pdf });
  };
  const rubric = d?.rubric || [];
  const send = async () => {
    setBusy('send'); setErr('');
    const r = await xpCall('xp.second-opinion-submit', { id, scores, note }).catch((e) => ({ success: false, message: e.message }));
    setBusy('');
    if (!r.success) return setErr(r.message);
    onDone?.(r.message || SECOND_AR.sent);
  };
  if (!d) return err ? <p className="alert err small" role="alert">{err}</p> : <p className="small muted">لحظة…</p>;
  return (
    <div className="stack" style={{ gap: 8 }} aria-label={SECOND_AR.title} data-testid="second-opinion-form">
      <p className="small muted">{SECOND_AR.inboxNote}</p>
      <div className="row"><button type="button" className="link small" onClick={read}>اقرأ الوثيقة ↗</button>{d.due_date && <small className="muted">{SECOND_AR.due} {dateAr(d.due_date)}</small>}</div>
      <ul className="ca-list" data-testid="second-rubric">{rubric.map((r) => (
        <li key={r.key}><span>{r.title}</span>
          <span className="rubric-seg" role="radiogroup" aria-label={r.title}>{SCALE.map((n) => (
            <button key={n} type="button" role="radio" aria-checked={scores[r.key] === n} className={`btn sm ${scores[r.key] === n ? '' : 'ghost'}`} title={r.anchors?.[n - 1]} onClick={() => setScores({ ...scores, [r.key]: n })}>{n}</button>
          ))}</span>
          {scores[r.key] && r.anchors?.[scores[r.key] - 1] && <small className="muted">{RUBRIC_LEVEL_NAMES_AR[scores[r.key] - 1]}: {r.anchors[scores[r.key] - 1]}</small>}</li>
      ))}</ul>
      <label className="small stack" style={{ gap: 2 }}>{SECOND_AR.summary}
        <textarea className="input" rows={2} maxLength={3000} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      {err && <p className="alert err small" role="alert">{err}</p>}
      <div className="row">
        <button type="button" className="btn sm" disabled={!!busy || rubric.some((r) => !scores[r.key])} onClick={send} data-testid="second-send">{busy ? 'لحظة…' : SECOND_AR.send}</button>
        <button type="button" className="link small" onClick={onClose}>إلغاء</button>
      </div>
    </div>
  );
}

/** صندوق طلبات الرأي الثاني في لوحة الخبير: لا يظهر إلا حين يُسند إليه طلب. تعذّر القراءة لا يحجب اللوحة */
export function SecondOpinionInbox({ initial, rev = 0 }) {
  // التحميل الأول من مجمّع اللوحة (preload.second) بلا طلب ثانٍ، وإعادة الجلب بعد إجراء أو حين يغيب المجمّع
  const [items, setItems] = useState(initial?.success ? initial.items || [] : null);
  const [open, setOpen] = useState(null);
  const [msg, setMsg] = useState('');
  const load = () => xpCall('xp.second-opinions').then((r) => setItems(r?.success ? r.items || [] : []), () => setItems([]));
  useEffect(() => { if (!initial || rev) load(); }, [rev]);
  if (!items?.length && !msg) return null;
  return (
    <section className="card stack" aria-labelledby="xp-second" data-testid="second-inbox">
      <h2 className="as-h3" id="xp-second">{SECOND_AR.inbox} <small className="muted">· <bdi>{items?.length || 0}</bdi></small></h2>
      {msg && <p className="alert ok small" role="status">{msg}</p>}
      {(items || []).map((x) => (
        <div key={x.id} className="xpp-torate">
          <div className="row between"><span><b>{x.name || 'مشارك'}</b> · وثيقة المبادرة{x.due_date ? <small className="muted"> · {SECOND_AR.due} {dateAr(x.due_date)}</small> : null}</span>
            {open !== x.id && <button type="button" className="btn ghost sm" onClick={() => { setOpen(x.id); setMsg(''); }}>{SECOND_AR.give}</button>}</div>
          {open === x.id && <SecondOpinionForm id={x.id} onClose={() => setOpen(null)} onDone={(m) => { setOpen(null); setMsg(m); load(); }} />}
        </div>
      ))}
    </section>
  );
}
