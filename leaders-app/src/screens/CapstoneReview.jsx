// ════════════════════════════════════════════════════════════════
// وثيقة المبادرة عند مستشار المشارك (R2، القسم 11): قراءتها، ومراجعتها بالقرار نفسه الذي تتخذه الإدارة
// ════════════════════════════════════════════════════════════════
// الخادم (xp.capstone-review) يتحقق أن الخبير مقرِّر المبادرة (المستشار الفعلي، أو نائب قائد الفريق المعتمد حيث يقرّر القائد)،
// ويحسم نوع الإعادة المتاحة، ودرجة القبول تغذي مكون المشروع. عضو فريق الدفعة يطّلع ولا يقرّر (فرق الخبراء، المرحلة 1).
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { xpCall } from '../api.js';
import { DisabledWhy, POPUP_BLOCKED } from '../ui.jsx';
import { effectiveRubric, RUBRIC_LEVEL_NAMES_AR, RUBRIC_MAX } from '../../../supabase/functions/leaders-api/capstone.js';
import GapPanel from '../../../shared/ui/GapPanel.jsx';
import { expertRole, gapSignals, sectionTitles } from '../../../shared/ui/gap-panel.js';
import { GAP_PANEL_AR, RUBRIC_ONE_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { blindReviewDoc } from '../../../supabase/functions/leaders-api/blind-doc.js';
import DocFrame from '../../../shared/ui/DocFrame.jsx';
import { postDocScroll } from '../../../shared/ui/doc-scroll.js';
import { downloadErrorAr } from '../../../src/lib/brand/download-errors.js';
import { askConfirm } from '../ConfirmDialog.jsx';
import { blindKept, goneFor } from '../blind-kept.js';
import { notDeciderReason } from '../xp-team.js';
import { CHANGE_STATE_AR, valueText } from '../../../supabase/functions/leaders-api/capstone-versions.js';
import { ANNEX_AR, ANNEX_KIND_AR } from '../../../supabase/functions/leaders-api/capstone-annexes.js';
import { dateAr } from '../../../supabase/functions/leaders-api/capstone.js';
import { decideWithCheck, decisionDoneAr } from '../decision-outcome.js';
import { UNDO_MS } from '../../../shared/ui/undo-send.js';
import { usePhone } from '../xp-sheet.js';
import { Row } from '../step.jsx';
import { BLIND_SHEET_AR, BlindSheet, CritFolds } from './BlindSheet.jsx';
import DecisionPhone from './DecisionPhone.jsx';
import { initiativeTypeOf } from '../../../supabase/functions/leaders-api/business-case.js';
import { JOURNEY_AR, ORIGIN_AR, TREND_AR } from '../../../supabase/functions/leaders-api/capstone-journey.js';
import { CHANGE_REQUEST_AR } from '../../../supabase/functions/leaders-api/capstone-change-request.js';
import DecisionForm, { RubricLevels } from '../../../shared/ui/DecisionForm.jsx';
import FieldDiff from '../../../shared/ui/FieldDiff.jsx';
import { FIELD_DIFF_AR } from '../../../supabase/functions/leaders-api/word-diff.js';
import { SECOND_AR } from '../../../supabase/functions/leaders-api/capstone-second.js';
import { arrowStep, DECISION_FORM_AR } from '../../../supabase/functions/leaders-api/decision-form.js';
import { BLIND_AR, BLIND_KEPT_AR, ITEM_KIND_AR, PANEL_AR, XP_INBOX_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { secondLate } from '../xp-inbox.js';
import { transientFail } from '../xp-triage.js';
import { canResetBaseline, journeyEmptyAr } from '../../../supabase/functions/leaders-api/detail-view.js';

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
          <li key={x.id}><b>{dateAr(x.at || '')}</b> · {ANNEX_KIND_AR[x.kind]}: {x.title}{x.evidence ? ` · أدلة ${x.evidence}` : ''}
            {x.narrative && <p className="muted" style={{ whiteSpace: 'pre-wrap' }}>{x.narrative}</p>}</li>
        ))}</ol>
      )}
    </details>
  );
}

const SCALE = Array.from({ length: RUBRIC_MAX }, (_, i) => i + 1);

// مسيرة الوثيقة للمراجع الفعلي (الوثيقة الحية، المرحلة الأولى): المحطات بتواريخها، ومقارنة أي نسختين (افتراضيًا خط الأساس
// مقابل الأحدث)، والنمو بُعدًا ببُعد، وتقييم خط الأساس بالمعيار نفسه. الخادم (xp.capstone-journey) يحسم من يراها، ولا تُفتح إلا عند الطلب
// hidden: فصول مخفية في الوثيقة الحية لا موضع لها فلا روابط إليها
export function DocJourney({ pid, onJump = null, hidden = [] }) {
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
      {/* المسيرة الفارغة سطر واحد من المصدر نفسه الذي تقرؤه الإدارة (detail-view.js journeyEmptyAr) */}
      {journeyEmptyAr(j, JOURNEY_AR) ? <p className="small muted" data-testid="journey-empty">{journeyEmptyAr(j, JOURNEY_AR)}</p> : <p className="small muted">{JOURNEY_AR.staffNote}</p>}
      {msg?.err && <p className="alert err small" role="alert">{msg.err}</p>}
      {msg?.ok && <p className="alert ok small" role="status">{msg.ok}</p>}
      {busy === 'load' && !d && <p className="small muted">لحظة…</p>}
      {j && (!j.items.length ? (j.baseline ? <p className="small muted">{JOURNEY_AR.empty}</p> : null) : (
        <ol className="small" data-testid="journey-items">{j.items.map((x, i) => (
          <li key={x.id || i}><b>{dateAr(x.at || '')}</b> · {x.label}{x.version ? <small className="muted"> (النسخة {x.version})</small> : null}
            {x.tags?.map((t) => <span key={t} className="chip"> {t}</span>)}
            {x.decision_item && x.score != null ? <small className="muted"> · {x.score} من 100</small> : null}
            {x.version_item && <button type="button" className="link small" disabled={!!busy} onClick={() => versionDoc(x.id)} data-testid="journey-version-doc"> {busy === `doc:${x.id}` ? 'لحظة…' : 'ملف النسخة ↗'}</button>}</li>
        ))}</ol>
      ))}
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
          {d.compare && <CompareChapters c={d.compare} onJump={onJump} hidden={hidden} />}
        </div>
      )}
      {/* أدوات خط الأساس مطوية ولا تظهر قبل وجوده (قرار المالك 2026-12-06)، كما في الإدارة؛ والخبير يقيّم فقط ولا يعيد التحديد */}
      {canResetBaseline(j) && rubric.length > 0 && (
        <details data-testid="baseline-tools">
        <summary className="small">{JOURNEY_AR.tools} ▾</summary>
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
        </details>
      )}
    </details>
  );
}

// الفرق بين نسختين فصلًا بفصل (chapterDiff في الخادم)، وعلامة اختلاف المعيار
// onJump (صفحة القرار والوثيقة بجوارها): اسم الحقل رابط يقفز إلى موضعه في الوثيقة الحية
function CompareChapters({ c, onJump = null, hidden = [] }) {
  return (
    <div className="stack" style={{ gap: 4 }} data-testid="journey-diff">
      <p className="small muted">{c.from.label} ({dateAr(c.from.at) || JOURNEY_AR.live}) ← {c.to.label} ({c.to.at ? dateAr(c.to.at) : JOURNEY_AR.live})</p>
      {c.rubric_mismatch && <p className="alert warn small">{JOURNEY_AR.mismatch}</p>}
      {!c.chapters.length ? <p className="small muted">{JOURNEY_AR.same}</p> : c.chapters.map((ch) => (
        <details key={ch.key}>
          <summary>{ch.title} <small className="muted">({CHANGE_STATE_AR[ch.state]})</small></summary>
          {ch.fields.map((f) => (
            <div key={f.key} className="small">
              {onJump && ch.state !== 'removed' && !hidden.includes(ch.key) && f.after != null ? <button type="button" className="link small gap-jump" data-testid="journey-field-jump" data-field={f.label} onClick={() => onJump({ section: ch.key, field: f.label })}><b>{f.label}</b></button> : <b>{f.label}</b>}
              <FieldDiff before={valueText(f.before)} after={valueText(f.after)} />
            </div>
          ))}
        </details>
      ))}
    </div>
  );
}

// ما تغيّر منذ النسخة السابقة حين تعود الوثيقة (تصور تعديل الوثيقة، المرحلة 2): يحسبه الخادم للمستشار وحده عند العرض
export function VersionChanges({ changes, onJump = null, hidden = [], title = 'ما تغيّر منذ النسخة السابقة' }) {
  if (!changes?.chapters) return null;
  return (
    <div className="stack" style={{ gap: 4 }} aria-label={title}>
      <b>{title}</b>
      {!changes.chapters.length ? <p className="small muted">لم يتغيّر شيء في الإجابات.</p> : changes.chapters.map((ch) => (
        <details key={ch.key}>
          <summary>{ch.title} <small className="muted">({CHANGE_STATE_AR[ch.state]})</small></summary>
          {ch.fields.map((f) => (
            <div key={f.key} className="small">
              {onJump && ch.state !== 'removed' && !hidden.includes(ch.key) && f.after != null ? <button type="button" className="link small gap-jump" data-testid="journey-field-jump" data-field={f.label} onClick={() => onJump({ section: ch.key, field: f.label })}><b>{f.label}</b></button> : <b>{f.label}</b>}
              <FieldDiff before={valueText(f.before)} after={valueText(f.after)} />
            </div>
          ))}
        </details>
      ))}
    </div>
  );
}

// طلب تحديث الجوهر بعد الاعتماد للمستشار المسند (المرحلة 4): سببه، والمعتمد مقابل المقترح فصلًا بفصل، والقرار.
// القبول يصدر بصمة جديدة ولا يغيّر الدرجة ولا الشهادة، والإبقاء يترك المعتمدة كما هي
export function CoreUpdateReview({ pid, onDone }) {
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
    // الملف يُعاد، فيخرج البند من «المطلوب منك الآن»، وتبقى رسالة القرار هنا
    onDone?.();
  };
  return (
    <section className="card stack" aria-label="طلب تحديث الوثيقة المعتمدة" data-need-at="update" data-testid="core-update-review">
      <b>طلب تحديث الوثيقة المعتمدة</b>
      <p className="small">{u.reason}</p>
      <p className="small muted">تبقى المعتمدة المنشورة حتى تقرر. القبول لا يغيّر الدرجة ولا الشهادة، والإبقاء يعيد فصول المشارك إلى نصها المعتمد.</p>
      {!u.chapters.length ? <p className="small muted">لم يتغيّر شيء في الإجابات بعد.</p> : u.chapters.map((ch) => (
        <details key={ch.key}>
          <summary>{ch.title} <small className="muted">({CHANGE_STATE_AR[ch.state]})</small></summary>
          {ch.fields.map((f) => (
            <div key={f.key} className="small">
              <b>{f.label}</b>
              <FieldDiff before={valueText(f.before)} after={valueText(f.after)} labels={{ before: FIELD_DIFF_AR.approved, after: FIELD_DIFF_AR.proposed }} />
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


// القرار بمكوّن واحد مع الإدارة (تقرير خبراء الوثيقة، المرحلة 3): shared/ui/DecisionForm.jsx. طلب التعديل وحقوله منه كذلك،
// وتبقى الأسماء القديمة مصدّرة من هنا لمن يستوردها
export { ChangeRequestFields, emptyRequest } from '../../../shared/ui/DecisionForm.jsx';
export { requestReady } from '../../../supabase/functions/leaders-api/decision-form.js';

// ما يقرؤه نموذج القرار من رد xp.capstone-doc: المعيار، والرأي الآلي، وطلب التعديل، وما بقي من الجولات، وسياق الوثيقة
// «معيار هذا الفصل لمستواه» للخبير: لكل إطار فصوله ومعاييره بمستوى المشارك فيه، والمعيار بلا إطار تحت «عام». للقراءة وحدها
// لوحة الفجوات (تصور لوحة الفجوات م4): شارة كل معيار من criterionStatus بدور الخبير، وخلاصة الحالات، و«الفجوات فقط»، وروابط
// الأدلة إلى الوثيقة بجوارها (onJump). المستقل (رأي ثانٍ، لجنة، من لا يقرّر) يرى البنية ودرجته وحدها. مكوّن واحد مع الإدارة (GapPanel)
export function FrameworkCriteria({ x, onJump = null, own = null, pending = RUBRIC_ONE_AR.afterSave }) {
  if (!x?.frameworks?.length) return null;
  // الخبير لا يرى درجات سابقة قبل قراره: ما لم يُقيَّم «تقييمك يظهر بعد الحفظ» (قرار المالك، تصور لوحة الفجوات)
  return (
    <div className="stack" data-testid="review-chapter-criteria">
      <GapPanel frameworks={x.frameworks} chapters={x.chapters} signals={x.signals} role={x.role} onJump={onJump} titles={x.titles}
        scores={x.scores} assessed={x.assessed} pending={pending} own={own} />
    </div>
  );
}

/** درجات القرار الرسمي في صندوق معيار الفصل: للمراجع المقرِّر وحده، ولا شيء في سياق مستقل (رأي ثانٍ، لجنة، دور لا يقرّر) @param {any} r */
export function reviewScoresFor(r) {
  if (r?.blind === true || ['second', 'panel'].includes(r?.my_role) || (r?.my_role && r?.can_decide === false)) return null;
  return r?.doc?.review?.scores || null;
}

/** سياق لوحة الفجوات للمستقل (رأي ثانٍ، لجنة): البنية وحدها، بلا درجات رسمية ولا رأي آلي. الوثيقة بجواره (BlindDocSplit) فالدليل يقفز إليها @param {any} doc @param {'second'|'panel'} role */
export const blindContext = (doc, role) => ({
  frameworks: Array.isArray(doc?.review_levels?.frameworks) ? doc.review_levels.frameworks : [],
  chapters: Array.isArray(doc?.review_levels?.chapters) ? doc.review_levels.chapters : [],
  scores: null, assessed: null, role, signals: gapSignals(doc, {}), titles: sectionTitles(doc),
});

export function reviewContext(r) {
  if (!r?.success) return null;
  return {
    changes: r.changes || null, type: initiativeTypeOf(r.doc), cardNote: r.card_note || null, priority: r.doc?.meta?.track?.priority || null,
    endorse: r.sponsor_endorsement === true, changeRequest: r.change_request || null, ai: r.ai || null, round: r.round || null,
    // التقييم الذاتي الاختياري (المرحلة 5): مستوياته وحدها، يكشفها نموذج القرار بعد اكتمال تقدير المستشار
    self: r.self_scores || null,
    rubric: Array.isArray(r.rubric) && r.rubric.length ? r.rubric : effectiveRubric(null),
    // معيار فصول كل إطار لمستوى المشارك (levelsView من المعيار النافذ للدفعة)، للقراءة وحدها، ودرجة القرار الرسمي إن وُجد
    frameworks: Array.isArray(r.doc?.review_levels?.frameworks) ? r.doc.review_levels.frameworks : [],
    chapters: Array.isArray(r.doc?.review_levels?.chapters) ? r.doc.review_levels.chapters : [],
    // الدرجة الحالية للمراجع المقرِّر وحده: الرأي الثاني واللجنة ومن لا يقرّر تقييمهم مستقل، فلا يرون الدرجات الرسمية
    scores: reviewScoresFor(r),
    assessed: Array.isArray(r.doc?.rubric) ? r.doc.rubric : null,
    // سلّم التقييم من الخادم وحده يُعرض في لوحة القراءة (يرسله ما دامت الوثيقة مسلَّمة)
    serverRubric: Array.isArray(r.rubric) && r.rubric.length > 0,
    // دور الخبير في المبادرة (فرق الخبراء، المرحلة 1): من لا يقرّر يرى لوحة القراءة وحدها مع سطر السبب
    team: r.my_role ? { my_role: r.my_role, can_decide: r.can_decide, reason: r.reason || null } : null,
    // لوحة الفجوات (م4): دور الخبير في الحالة، وإشارات الوثيقة (فحوص، وما ينقص كل فصل من الخادم)، والرأي الآلي للمقرِّر وحده
    role: expertRole(r.my_role ? { my_role: r.my_role, can_decide: r.can_decide } : null, r.blind === true),
    signals: gapSignals(r.doc, { scores: reviewScoresFor(r), ai: r.ai }),
    titles: sectionTitles(r.doc),
  };
}

// loaded: رد xp.capstone-doc إن جلبته الصفحة (صفحة القرار)، فلا يُجلب مرتين. showChanges: ما تغيّر داخل النموذج (لا في صفحة القرار،
// فهي تعرضه في عمودها). hasNext وonNext: «قرر ثم التالي» وزر ] في قائمة المستشار. globalKeys: الاختصارات في الصفحة كلها
// teamOnly: فُتح من «مبادرات فريقي» فلا يُعرض القرار قبل معرفة الدور، وتعذّر القراءة يحجبه. غيره (المستشار في طابوره) يبقى على
// سلوكه، والخادم يرفض من لا يقرّر على كل حال
// steps: سطر الوثيقة في صفحة القرار على الهاتف، فيُعرض النموذج نفسه خطوات (DecisionPhone.jsx)
export function CapstoneReviewForm({ pid, onDone, onClose = null, loaded = null, showChanges = true, hasNext = false, onNext = null, globalKeys = false, onReload = null, teamOnly = false, onJump = null, onLost = null, onTrack = null, steps = null }) {
  const [x, setX] = useState(() => reviewContext(loaded));
  const [failed, setFailed] = useState(false);
  const [openErr, setOpenErr] = useState(null);
  const [own, setOwn] = useState(null);
  // الاختصارات للحاسوب وحده: الهاتف بلا لوحة مفاتيح فلا تُعلن ولا تُستمع
  const phone = usePhone();
  const load = (on = () => true) => xpCall('xp.capstone-doc', { participant_id: pid }).then((r) => { if (!on()) return; if (r?.success) { setFailed(false); setX(reviewContext(r)); } else setFailed(true); }, () => { if (on()) setFailed(true); });
  useEffect(() => { if (loaded) { setX(reviewContext(loaded)); return undefined; } let on = true; load(() => on); return () => { on = false; }; }, [pid, loaded]);
  if (failed && (teamOnly || !x)) return (
    <div className="stack" style={{ gap: 8 }} data-testid="review-loading">
      <p className="alert warn small" role="alert">تعذّر تحميل الوثيقة. أعد المحاولة بعد قليل.</p>
      <div className="row"><button type="button" className="link small" onClick={() => { setFailed(false); load(); }}>أعد المحاولة</button>{onClose && <> <button type="button" className="link small" onClick={onClose}>إغلاق</button></>}</div>
    </div>
  );
  if (!x) return <p className="small muted" role="status" data-testid="review-loading">لحظة…</p>;
  const readOnly = notDeciderReason(x.team);
  if (readOnly) return (
    <div className="stack" style={{ gap: 8 }} aria-label="وثيقة المبادرة للاطلاع" data-testid="review-read-only">
      <p className="alert info small" role="note">{readOnly}</p>
      <VersionChanges changes={x.changes} />
      {/* سلّم التقييم كما أُعلن للمشارك، للعرض وحده (يرسله الخادم للفريق) */}
      {x.serverRubric && <ul className="ca-list" data-testid="review-rubric-read">{x.rubric.map((r) => <li key={r.key}><b>{r.title}</b></li>)}</ul>}
      <FrameworkCriteria x={x} onJump={onJump} />
      <AnnexTimeline pid={pid} />
      {openErr && <p className="alert warn small" role="alert">{openErr}</p>}
      <div className="row"><button type="button" className="link small" onClick={async () => setOpenErr(await openInitiative(pid))}>افتح الوثيقة ↗</button>{onClose && <> <button type="button" className="link small" onClick={onClose}>إغلاق</button></>}</div>
    </div>
  );
  // قرر غيره للتو (409 stale، القرار التفاؤلي في capstone.ts): تُغلق اللوحة برسالة الخادم ويُحدَّث ما حولها، فيظهر القرار القائم
  return (
    <DecisionForm role="expert" pid={pid} rubric={x.rubric} priority={x.priority} ai={x.ai} round={x.round} changeRequest={x.changeRequest} endorse={x.endorse} selfScores={x.self}
      // بانتظار محدود ونتيجة صريحة (decideWithCheck، N1): ما لم يُعرف مصيره يُعاد بالجسم نفسه مرة، والخادم لا يكرره
      // سرعة القرار: يُرسل بعد عشر ثوانٍ تراجع (UNDO_MS)، أو فور المغادرة بطلب keepalive يكمل بعد إغلاق الصفحة
      confirm={askConfirm} submit={(body, { progress, keepalive } = {}) => decideWithCheck((opts) => xpCall('xp.capstone-review', { participant_id: pid, ...body }, { ...opts, ...(keepalive && { keepalive: true }) }), { progress })}
      hasNext={hasNext} onNextDoc={onNext} globalKeys={globalKeys} onClose={onClose} undoMs={UNDO_MS} templates keys={!phone}
      onScores={setOwn} onLost={onLost} onTrack={onTrack}
      {...(phone && steps ? { startWith: null, view: (s) => <DecisionPhone s={s} ctx={x} about={steps} onJump={onJump} gaps={gapsRow(x, <FrameworkCriteria x={x} onJump={onJump} own={own} />)} /> } : {})}
      onStale={(m) => onDone?.(m, { stale: true })}
      onFailed={(r) => { if (r?.code === 'ai_reason') (onReload ? onReload() : load()); }}
      onDone={(r, o) => onDone?.(decisionDoneAr(r, o.decision, { accept: DECISION_FORM_AR.doneAccept, request: CHANGE_REQUEST_AR.sent }), o)}
      top={<>
        {/* نوع المبادرة (م6) وسمًا للسياق وحده: لا يغيّر المعيار ولا الدرجة */}
        {x.type && <p className="small muted" data-testid="initiative-type-tag"><span className="chip">{x.type}</span> نوع المبادرة كما اختاره المشارك، للسياق وحده ولا يغيّر المعيار.</p>}
        {/* البطاقة مسلَّمة لم تُراجَع والوثيقة عندك (دفعة لا تشترط اعتماد البطاقة): النص من الخادم (CARD_PENDING_REVIEWER_AR في capstone.js) */}
        {x.cardNote && <p className="alert warn small" role="note" data-card-pending>{x.cardNote}</p>}
        {showChanges && <VersionChanges changes={x.changes} />}
        <FrameworkCriteria x={x} onJump={onJump} own={own} />
      </>} />
  );
}

// ── الوثيقة بجوار نموذج المستقل (رأي ثانٍ، لجنة): الإطار نفسه (DocFrame) وعارض صفحة القرار نفسه، فتقفز روابط لوحة الفجوات داخله.
// العمى محفوظ: تُرسم الوثيقة ويُبنى ملفها بلا ما يخص تقييم غيره (blindDoc، القاعدة نفسها على الخادم) أيًا كان ما حمله الرد. في الجوال تبويبان كصفحة القرار ──
export const blindDoc = blindReviewDoc;
const SPLIT_Q = '(max-width: 900px)';
// على الهاتف تبدأ بالوثيقة وزرّ «ابدأ التقييم»، إلا من بدأ تقييمه (started)، وكل تبويب يعود إلى موضع تمريره
export function BlindDocSplit({ doc, children, label, started = false }) {
  const narrow = usePhone(SPLIT_Q);
  const phone = usePhone();
  const [tab, setTab] = useState(() => (phone && !started ? 'doc' : 'form'));
  const root = useRef(null);
  const at = useRef({});
  const sheet = () => (phone ? root.current?.closest('.bl-sheet') : null);
  const go = (k) => { const el = sheet(); if (el) at.current[tab] = el.scrollTop; setTab(k); };
  useLayoutEffect(() => { const el = sheet(); if (el && Object.keys(at.current).length) el.scrollTop = at.current[tab] ?? root.current.offsetTop; }, [tab]);
  const tabKeys = (e) => {
    const step = arrowStep(e.key, true);
    if (!step) return;
    e.preventDefault();
    const to = GAP_PANEL_AR.splitTabs[step === 'first' ? 0 : step === 'last' ? 1 : tab === 'doc' ? 1 : 0][0];
    go(to); root.current?.querySelector(`#so-tab-${to}`)?.focus({ preventScroll: true });
  };
  const [html, setHtml] = useState('');
  // الرسم المحجوب أو المتعذر (خط أو جزء لم يُحمَّل في الهاتف) يقول سببه مكان «جارٍ الرسم»، لا دوامة بلا نهاية
  const [err, setErr] = useState('');
  useEffect(() => {
    let on = true;
    setHtml(''); setErr('');
    import('../capstone-render.js').then(({ capstoneEmbedHtml }) => capstoneEmbedHtml(blindDoc(doc), { keepReadiness: true, kind: 'reader', annex: true, empties: true }))
      .then((x) => { if (!on) return; if (x?.blocked) setErr(x.message || downloadErrorAr(null)); else setHtml(x?.html || ''); },
        (e) => { console.error('blind doc render:', e); if (on) setErr(downloadErrorAr(e)); });
    return () => { on = false; };
  }, [doc]);
  const jump = (t) => { if (narrow && tab !== 'doc') { go('doc'); setTimeout(() => postDocScroll(t), 80); return; } postDocScroll(t); };
  const pane = (k) => (phone ? { id: `so-pane-${k}`, role: 'tabpanel', 'aria-labelledby': `so-tab-${k}` } : {});
  return (
    <div ref={root} className="so-split" data-tab={tab} data-testid="blind-doc-split">
      {narrow && (
        <div className="xd-tabs so-tabs" role="tablist" aria-label={label} onKeyDown={phone ? tabKeys : undefined}>
          {GAP_PANEL_AR.splitTabs.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab === k} {...(phone && { id: `so-tab-${k}`, 'aria-controls': `so-pane-${k}`, tabIndex: tab === k ? 0 : -1 })} className={tab === k ? 'on' : ''} onClick={() => go(k)}>{l}</button>)}
        </div>
      )}
      <section className="so-doc" aria-label={GAP_PANEL_AR.splitTabs[0][1]} {...pane('doc')}>
        {html ? <DocFrame html={html} className="xd-frame" /> : <p className={`small ${err ? 'alert warn' : 'muted'}`} role="status" data-testid="blind-doc-status">{err || GAP_PANEL_AR.rendering}</p>}
        {phone && <div className="stp-act"><button type="button" className="btn" onClick={() => go('form')} data-testid="blind-start">{started ? BLIND_SHEET_AR.resume : BLIND_SHEET_AR.start}</button></div>}
      </section>
      {/* اللوح الداكن (so-form) للحاسوب والجهاز اللوحي. العنصر واحد فلا يُعاد تركيب ما فيه */}
      <div className={phone ? 'bl-form' : 'so-form'} {...pane('form')}>{children(html ? jump : null)}</div>
    </div>
  );
}

// ما يكتبه المقيّم المستقل قبل الإرسال: يبقى إن تنقّل في اللوحة وعاد (blind-kept.js)، والإغلاق يسأل قبل حذفه
function useBlindScore(key) {
  const [v, setV] = useState(() => blindKept.get(key) || { scores: {}, note: '' });
  const [back] = useState(() => !!blindKept.get(key));
  const edit = (x) => { const n = { ...v, ...x }; setV(n); blindKept.keep(key, n); };
  // المحفوظ على الخادم لا يحل محل ما كتبه هنا ولم يُرسل
  const load = (x) => { if (!blindKept.get(key)) setV({ scores: x.scores || {}, note: x.note || '' }); };
  const close = async (then) => {
    if (blindKept.get(key) && !(await askConfirm(BLIND_KEPT_AR.closeMsg, { title: BLIND_KEPT_AR.closeTitle, ok: BLIND_KEPT_AR.closeGo, cancel: BLIND_KEPT_AR.closeStay, danger: true }))) return;
    blindKept.drop(key);
    then?.();
  };
  return { ...v, back, any: back || Object.keys(v.scores).length > 0, edit, load, close, drop: () => blindKept.drop(key) };
}
// من غادر والإرسال جارٍ: ما تعذّر يُقال في صف البند (onFail)، لا في نموذج أُغلق
function useHere() { const on = useRef(true); useEffect(() => { on.current = true; return () => { on.current = false; }; }, []); return on; }
// رأس التقييم على الهاتف: كم قُيّم، ثم «هذا تقييمك» حين تكتمل المعايير
function RateHead({ rubric, scores }) {
  const n = rubric.filter((r) => scores[r.key]).length;
  return <div className="bl-rate"><h3>{n && n === rubric.length ? BLIND_SHEET_AR.rated : BLIND_SHEET_AR.rate}</h3><small role="status">{BLIND_SHEET_AR.progress(n, rubric.length)}</small></div>;
}
const gapsRow = (x, panel) => (x?.frameworks?.length ? <Row id="gaps" h={3} title={GAP_PANEL_AR.title}>{panel}</Row> : null);
const KeptNote = ({ on }) => (on ? <p className="small" role="status" data-testid="blind-kept">{BLIND_KEPT_AR.back}</p> : null);

// ── الرأي الثاني من بوابة الخبير (الوثيقة الحية، المرحلة الرابعة) ──
// طلبات أسندتها الإدارة إليه عند الاستثناء: يقرأ الوثيقة ويقيّمها بالمعيار نفسه مستقلًا. لا يرى تقييم المراجع الأول ولا الرأي
// الآلي، ولا يرى المشارك رأيه، والقرار النهائي للإدارة. الخادم (xp.second-opinion*) يتحقق أن الطلب مفتوح له وحده
export function SecondOpinionForm({ id, onDone, onClose, onFail }) {
  const here = useHere();
  const [d, setD] = useState(null);
  const mine = useBlindScore(`second:${id}`);
  const { scores, note } = mine;
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  useEffect(() => { let on = true; xpCall('xp.second-opinion', { id }).then((r) => { if (on) (r?.success ? setD(r) : setErr(r?.message || SECOND_AR.notFound)); }, (e) => on && setErr(e.message)); return () => { on = false; }; }, [id]);
  const read = async () => {
    const win = window.open('', '_blank');
    if (!win) return setErr(POPUP_BLOCKED);
    const { openCapstoneDoc } = await import('./Capstone.jsx');
    await openCapstoneDoc(blindDoc(d.doc), win, { keepReadiness: true, kind: 'reader', pdf: d.pdf });
  };
  const rubric = d?.rubric || [];
  const phone = usePhone();
  const ready = !rubric.some((r) => !scores[r.key]);
  const send = async () => {
    setBusy('send'); setErr('');
    const r = await xpCall('xp.second-opinion-submit', { id, scores, note }).catch((e) => ({ success: false, message: e.message }));
    setBusy('');
    if (goneFor(r)) mine.drop();
    if (!r.success) return here.current ? setErr(r.message) : onFail?.(r.message);
    mine.drop();
    onDone?.(r.message || SECOND_AR.sent);
  };
  if (!d) return err ? <div className="row"><p className="alert err small" role="alert">{err}</p><button type="button" className="link small" onClick={onClose}>إغلاق</button></div> : <p className="small muted">لحظة…</p>;
  return <BlindDocSplit doc={d.doc} label={SECOND_AR.title} started={mine.any}>{(jump) => {
    const ctx = blindContext(d.doc, 'second');
    const gaps = <FrameworkCriteria x={ctx} own={scores} onJump={jump} />;
    const errLine = err && <p className="alert err small" role="alert">{err}</p>;
    const readLink = <button type="button" className="link small" onClick={read}>اقرأ الوثيقة ↗</button>;
    const links = <div className="row">{readLink}{d.due_date && <small className="muted">{SECOND_AR.due} {dateAr(d.due_date)}</small>}</div>;
    const cancel = <button type="button" className="link small" disabled={!!busy} onClick={() => mine.close(onClose)}>إلغاء</button>;
    return (
    <div className="stack" style={{ gap: 8 }} aria-label={SECOND_AR.title} data-testid="second-opinion-form">
      {phone && <RateHead rubric={rubric} scores={scores} />}
      <p className="small muted">{SECOND_AR.inboxNote}</p>
      <KeptNote on={mine.back} />
      {!phone && <p className="small"><b data-testid="blind-name">{d.name || BLIND_AR.unknown}</b> <span className="muted">· {BLIND_AR.note}</span></p>}
      {!phone && links}
      {/* وصف المستويات ظاهر بالمكوّن نفسه الذي يقرر به المراجع (المرحلة 3 من تقرير خبراء الوثيقة)، لا في تلميح */}
      {/* لوحة الفجوات بدور المستقل: البنية وتقييمه الجاري وحدهما، بلا درجات ولا رأي آلي */}
      {!phone && gaps}
      <CritFolds testid="second-rubric" rubric={rubric} scores={scores} disabled={!!busy} onPick={(k, n) => mine.edit({ scores: { ...scores, [k]: n } })} />
      <label className="small stack" style={{ gap: 2 }}>{SECOND_AR.summary}
        <textarea className="input" rows={2} maxLength={3000} value={note} onChange={(e) => mine.edit({ note: e.target.value })} />
      </label>
      {phone && gapsRow(ctx, gaps)}
      {!(phone && ready) && errLine}
      {phone && <div className="bl-ways">{readLink}{cancel}</div>}
      {(ready || !phone) && <div className={phone ? 'stp-act' : 'row'}>
        {phone && errLine}
        <DisabledWhy why={ready ? null : PANEL_AR.scoresNeeded} text={phone ? null : PANEL_AR.scoresNeeded} id="second-why"><button type="button" className="btn sm" disabled={!!busy || !ready} onClick={send} data-testid="second-send">{busy ? 'لحظة…' : SECOND_AR.send}</button></DisabledWhy>
        {!phone && cancel}
      </div>}
    </div>
    );
  }}</BlindDocSplit>;
}

// ── نمط اللجنة (لجنة التحكيم، المرحلة الثالثة): تقييم المحكّم المستقل لبند مسند إليه ──
// يقر بعدم التضارب أولًا ثم تُفتح الوثيقة (xp.panel-open يسجل الإقرار وأول فتح). الحمولة لا تحمل شيئًا من زملائه: لا درجاتهم
// ولا المتوسط ولا التباين ولا مسودة الرئيس، وتقييمه هو وحده إن سلّم من قبل (للتعديل قبل الإغلاق). التسليم xp.panel-submit،
// لا يمر بقرار الوثيقة ولا يغيّر حالتها. الإعادة (لا أستطيع/تضارب) xp.panel-release
export function PanelJudgeForm({ item, onDone, onClose, onFail }) {
  const here = useHere();
  const [coi, setCoi] = useState(!!item.no_conflict);
  const [d, setD] = useState(null);
  const mine = useBlindScore(`panel:${item.id}`);
  const { scores, note } = mine;
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const open = async () => {
    setBusy('open'); setErr('');
    const r = await xpCall('xp.panel-open', { id: item.id, no_conflict: true }).catch((e) => ({ success: false, message: e.message }));
    setBusy('');
    if (goneFor(r)) mine.drop();
    if (!r.success) return setErr(r.message);
    setD(r);
    if (r.mine) mine.load(r.mine);
  };
  useEffect(() => { if (item.no_conflict) open(); }, [item.id]);
  const read = async () => {
    const win = window.open('', '_blank');
    if (!win) return setErr(POPUP_BLOCKED);
    const { openCapstoneDoc } = await import('./Capstone.jsx');
    await openCapstoneDoc(blindDoc(d.doc), win, { keepReadiness: true, kind: 'reader', pdf: d.pdf });
  };
  const send = async () => {
    setBusy('send'); setErr('');
    const r = await xpCall('xp.panel-submit', { id: item.id, scores, note }).catch((e) => ({ success: false, message: e.message }));
    setBusy('');
    if (goneFor(r)) mine.drop();
    if (!r.success) return here.current ? setErr(r.message) : onFail?.(r.message);
    mine.drop();
    onDone?.(r.message || PANEL_AR.sent);
  };
  const giveBack = async (reason) => {
    if (!(await askConfirm(PANEL_AR.releaseLead, { title: PANEL_AR.release[reason], ok: PANEL_AR.release[reason] }))) return;
    setBusy('release'); setErr('');
    const r = await xpCall('xp.panel-release', { id: item.id, reason }).catch((e) => ({ success: false, message: e.message }));
    setBusy('');
    if (goneFor(r)) mine.drop();
    if (!r.success) return here.current ? setErr(r.message) : onFail?.(r.message);
    mine.drop();
    onDone?.('');
  };
  const rubric = d?.rubric || [];
  const phone = usePhone();
  const ready = rubric.length > 0 && !rubric.some((r) => !scores[r.key]);
  if (!d) {
    return (
      <div className="stack" style={{ gap: 8 }} data-testid="panel-coi">
        <p className="small muted">{PANEL_AR.independent}</p>
        <label className={phone ? 'bl-coi' : 'row small'}><input type="checkbox" checked={coi} onChange={(e) => setCoi(e.target.checked)} /> {PANEL_AR.coi}</label>
        {err && <p className="alert err small" role="alert">{err}</p>}
        <div className={phone ? 'bl-coi-acts' : 'row wrap'}>
          <DisabledWhy why={coi ? null : PANEL_AR.coiNeeded} text={PANEL_AR.coiNeeded} id="panel-coi-why"><button type="button" className="btn sm" disabled={!coi || !!busy} onClick={open}>{busy === 'open' ? 'لحظة…' : PANEL_AR.open}</button></DisabledWhy>
          <span className="small muted">{PANEL_AR.releaseLead}</span>
          <button type="button" className="btn ghost sm" disabled={!!busy} onClick={() => giveBack('conflict')}>{PANEL_AR.release.conflict}</button>
          <button type="button" className="btn ghost sm" disabled={!!busy} onClick={() => giveBack('cannot')}>{PANEL_AR.release.cannot}</button>
          <button type="button" className="link small" onClick={onClose}>إلغاء</button>
        </div>
      </div>
    );
  }
  return <BlindDocSplit doc={d.doc} label={PANEL_AR.title} started={mine.any}>{(jump) => {
    const ctx = blindContext(d.doc, 'panel');
    const gaps = <FrameworkCriteria x={ctx} own={scores} onJump={jump} />;
    const errLine = err && <p className="alert err small" role="alert">{err}</p>;
    const readLink = <button type="button" className="link small" onClick={read}>اقرأ الوثيقة ↗</button>;
    const links = <div className="row">{readLink}{d.due_date && <small className="muted">{SECOND_AR.due} {dateAr(d.due_date)}</small>}</div>;
    const back = d.state !== 'submitted' && <button type="button" className="btn ghost sm" disabled={!!busy} onClick={() => giveBack('cannot')}>{PANEL_AR.release.cannot}</button>;
    const close = <button type="button" className="link small" disabled={!!busy} onClick={() => mine.close(onClose)}>إغلاق</button>;
    return (
    <div className="stack" style={{ gap: 8 }} aria-label={PANEL_AR.title} data-testid="panel-judge-form">
      {phone && <RateHead rubric={rubric} scores={scores} />}
      <p className="small muted">{PANEL_AR.independent}</p>
      <KeptNote on={mine.back} />
      {!phone && links}
      {!phone && gaps}
      <CritFolds testid="panel-rubric" rubric={rubric} scores={scores} disabled={!!busy} onPick={(k, n) => mine.edit({ scores: { ...scores, [k]: n } })} />
      <label className="small stack" style={{ gap: 2 }}>{PANEL_AR.noteLabel}
        <textarea className="input" rows={2} maxLength={3000} value={note} onChange={(e) => mine.edit({ note: e.target.value })} />
      </label>
      {phone && gapsRow(ctx, gaps)}
      {!(phone && ready) && errLine}
      {phone && <div className="bl-ways">{readLink}{back}{close}</div>}
      {(ready || !phone) && <div className={phone ? 'stp-act' : 'row wrap'}>
        {phone && errLine}
        <DisabledWhy why={ready ? null : PANEL_AR.scoresNeeded} text={phone ? null : PANEL_AR.scoresNeeded} id="panel-why"><button type="button" className="btn sm" disabled={!!busy || !ready} onClick={send} data-testid="panel-send">{busy === 'send' ? 'لحظة…' : PANEL_AR.submit}</button></DisabledWhy>
        {!phone && back}
        {!phone && close}
      </div>}
    </div>
    );
  }}</BlindDocSplit>;
}

// ملخص اللجنة من رئيسها بعد الإغلاق (xp.panel-summary): النص الوحيد الذي يصل المشارك، بلا أسماء ولا درجات أفراد
export function PanelSummaryForm({ versionId, onDone }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const save = async () => {
    setBusy(true); setErr('');
    const r = await xpCall('xp.panel-summary', { version_id: versionId, text }).catch((e) => ({ success: false, message: e.message }));
    setBusy(false);
    if (!r.success) return setErr(r.message);
    onDone?.(r.message || PANEL_AR.summarySaved);
  };
  return (
    <div className="stack" style={{ gap: 6 }} data-testid="panel-summary-form">
      <p className="small muted">{PANEL_AR.summaryLead}</p>
      <textarea className="input" rows={3} maxLength={1500} value={text} onChange={(e) => setText(e.target.value)} aria-label={PANEL_AR.summary} />
      {err && <p className="alert err small" role="alert">{err}</p>}
      <div className="row"><DisabledWhy why={text.trim().length < 20 ? PANEL_AR.summaryShort : null} text={PANEL_AR.summaryShort} id={`sumwhy-${versionId}`}><button type="button" className="btn sm" disabled={busy || text.trim().length < 20} onClick={save}>{busy ? 'لحظة…' : PANEL_AR.summarySave}</button></DisabledWhy></div>
    </div>
  );
}

/** صندوق طلبات الرأي الثاني في لوحة الخبير: لا يظهر إلا حين يُسند إليه طلب. تعذّر القراءة لا يحجب اللوحة */
// onCount(العدد، المتأخر عن موعده)، وonFail: تعذّر عابر في قراءته، فلا يُقال «لا شيء». والفشل لا يُفرغ القائمة المعروضة
export function SecondOpinionInbox({ initial, rev = 0, onCount = null, onFail = null, onData = null }) {
  // التحميل الأول من مجمّع اللوحة (preload.second) بلا طلب ثانٍ، وإعادة الجلب بعد إجراء أو حين يغيب المجمّع
  const [items, setItems] = useState(initial?.success ? initial.items || [] : null);
  const [open, setOpen] = useState(null);
  // نتيجة ما أُرسل في مكان صفه: { at, text }
  const [msg, setMsg] = useState(null);
  const load = () => xpCall('xp.second-opinions').catch((e) => ({ success: false, code: 'network', message: e.message })).then((r) => {
    const lost = transientFail(r);
    onFail?.(lost);
    onData?.(lost ? null : { success: true, items: r?.success ? r.items || [] : [] }, true);
    if (!lost) setItems(r?.success ? r.items || [] : []);
  });
  useEffect(() => { if (!initial || rev) load(); }, [rev]);
  // طلب سُحب وفيه تقييم لم يُرسل: القائمة الخالية قد تكون تعذّرًا عابرًا، فيُسأل الخادم عن الطلب نفسه ولا يُحذف شيء بالظن
  useEffect(() => {
    if (!items) return;
    for (const id of blindKept.keys('second:').filter((x) => !items.some((y) => y.id === x))) xpCall('xp.second-opinion', { id }).then((r) => { if (goneFor(r)) blindKept.drop(`second:${id}`); }, () => {});
  }, [items]);
  // العدد للصندوق الواحد في اللوحة (inboxTally، شريحة «رأي ثانٍ») من القائمة المعروضة نفسها
  useEffect(() => { if (items) { onCount?.(items.length, secondLate(items)); onData?.({ success: true, items }); } }, [items]);
  if (!items?.length && !msg) return null;
  const said = msg && <p className={`alert ${msg.bad ? 'err' : 'ok'} small`} role={msg.bad ? 'alert' : 'status'} data-testid="second-done">{msg.text}</p>;
  return (
    <section className="card stack" aria-labelledby="xp-second" data-testid="second-inbox">
      <h2 className="as-h3" id="xp-second">{SECOND_AR.inbox} <small className="muted">· <bdi>{items?.length || 0}</bdi></small></h2>
      {(items || []).map((x, i) => (<React.Fragment key={x.id}>
        {msg?.at === i && said}
        <div className="xpp-torate" data-inbox-key={`second::${x.id}`}>
          <div className="row between"><span><b>{x.name || BLIND_AR.unknown}</b> · {ITEM_KIND_AR.capstone.name}{x.due_date ? <small className="muted"> · {SECOND_AR.due} {dateAr(x.due_date)}</small> : null}{secondLate([x]) > 0 && <> <span className="chip xpp-age bad">{XP_INBOX_AR.overdue}</span></>}</span>
            {open !== x.id && <button type="button" className="btn ghost sm" onClick={() => { setOpen(x.id); setMsg(null); }}>{SECOND_AR.give}</button>}</div>
          {open === x.id && <BlindSheet kind={SECOND_AR.title} name={x.name} due={x.due_date ? `${SECOND_AR.due} ${dateAr(x.due_date)}` : null} onLeave={() => setOpen(null)}><SecondOpinionForm id={x.id} onClose={() => setOpen(null)} onFail={(m) => setMsg({ at: i, text: m, bad: true })} onDone={(m) => { setOpen((c) => (c === x.id ? null : c)); setMsg({ at: i, text: m }); setItems((cur) => (cur || []).filter((y) => y.id !== x.id)); }} /></BlindSheet>}
        </div>
      </React.Fragment>))}
      {msg && msg.at >= (items || []).length && said}
    </section>
  );
}
