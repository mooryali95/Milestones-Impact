// ════════════════════════════════════════════════════════════════
// وثيقة المبادرة عند مستشار المشارك (R2، القسم 11): قراءتها، ومراجعتها بالقرار نفسه الذي تتخذه الإدارة
// ════════════════════════════════════════════════════════════════
// الخادم (xp.capstone-review) يتحقق أن الخبير المستشار الفعلي، ويحسم نوع الإعادة المتاحة، ودرجة القبول تغذي مكون المشروع.
import React, { useEffect, useState } from 'react';
import { xpCall } from '../api.js';
import { POPUP_BLOCKED } from '../ui.jsx';
import { docScaleAr, RUBRIC, RUBRIC_LEVEL_NAMES_AR, RUBRIC_MAX } from '../../../supabase/functions/leaders-api/capstone.js';
import { CHANGE_STATE_AR, valueText } from '../../../supabase/functions/leaders-api/capstone-versions.js';
import { ANNEX_AR, ANNEX_KIND_AR } from '../../../supabase/functions/leaders-api/capstone-annexes.js';
import { dateAr } from '../../../supabase/functions/leaders-api/capstone.js';
import { initiativeTypeOf } from '../../../supabase/functions/leaders-api/business-case.js';
import { JOURNEY_AR, ORIGIN_AR, TREND_AR } from '../../../supabase/functions/leaders-api/capstone-journey.js';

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
            {x.decision_item && x.score != null ? <small className="muted"> · {x.score} من 100</small> : null}</li>
        ))}</ol>
      ))}
      {j && !j.baseline && <p className="small muted">{JOURNEY_AR.baselineMissing}</p>}
      {j?.baseline && <p className="small muted" data-testid="journey-baseline">خط الأساس: {ORIGIN_AR[j.baseline.origin] || ''} · {dateAr(j.baseline.at)}{j.baseline.reason ? ` · ${j.baseline.reason}` : ''}{j.baseline.assessed_at ? ` · ${JOURNEY_AR.baselineAssessed} ${dateAr(j.baseline.assessed_at)}` : ''}</p>}
      {j?.growth && (
        <div className="stack" style={{ gap: 2 }} data-testid="journey-growth">
          <b className="small">النمو منذ خط الأساس</b>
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


export function CapstoneReviewForm({ pid, onDone, onClose }) {
  const [decision, setDecision] = useState('accept');
  const [scores, setScores] = useState({});
  const [note, setNote] = useState('');
  const [why, setWhy] = useState('');
  const [exceptional, setExceptional] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [changes, setChanges] = useState(null);
  const [type, setType] = useState(null);
  const [cardNote, setCardNote] = useState(null);
  // معيار البرنامج أو الدفعة من الخادم (المرحلة هـ)، وإلا المعيار الأصل
  const [rubric, setRubric] = useState(RUBRIC);
  useEffect(() => { let on = true; xpCall('xp.capstone-doc', { participant_id: pid }).then((r) => { if (on && r?.success) { setChanges(r.changes || null); setType(initiativeTypeOf(r.doc)); setCardNote(r.card_note || null); if (Array.isArray(r.rubric) && r.rubric.length) setRubric(r.rubric); } }, () => null); return () => { on = false; }; }, [pid]);
  const missing = rubric.filter((r) => !scores[r.key]).map((r) => r.title);
  const ready = decision === 'accept' ? !missing.length : !!note.trim() && (!exceptional || why.trim().length >= 10);
  const send = async () => {
    setBusy(true); setErr('');
    const body = decision === 'accept'
      ? { participant_id: pid, decision, scores, note }
      : { participant_id: pid, decision, note, ...(exceptional ? { exceptional: true, exceptional_reason: why } : {}) };
    const r = await xpCall('xp.capstone-review', body);
    setBusy(false);
    // قرر غيره للتو (409 stale، القرار التفاؤلي في capstone.ts): تُغلق اللوحة برسالة الخادم ويُحدَّث ما حولها، فيظهر القرار القائم
    if (!r.success && r.code === 'stale') { onDone?.(r.message); return; }
    if (!r.success) { setErr(r.message); if (r.code === 'revisions') setExceptional(true); return; }
    onDone?.(r.warning || (decision === 'accept' ? 'قُبلت الوثيقة بمعيارك، وتُحتسب درجتها في مكون المشروع.' : 'أُعيدت الوثيقة للمشارك بملاحظتك.'));
  };
  return (
    <div className="stack" style={{ gap: 8 }} aria-label="مراجعة وثيقة المبادرة">
      {/* نوع المبادرة (م6) وسمًا للسياق وحده: لا يغيّر المعيار ولا الدرجة */}
      {type && <p className="small muted" data-testid="initiative-type-tag"><span className="chip">{type}</span> نوع المبادرة كما اختاره المشارك، للسياق وحده ولا يغيّر المعيار.</p>}
      {/* البطاقة مسلَّمة لم تُراجَع والوثيقة عندك (دفعة لا تشترط اعتماد البطاقة): النص من الخادم (CARD_PENDING_REVIEWER_AR في capstone.js) */}
      {cardNote && <p className="alert warn small" role="note" data-card-pending>{cardNote}</p>}
      <VersionChanges changes={changes} />
      <div className="row" role="radiogroup" aria-label="القرار">
        <button type="button" role="radio" aria-checked={decision === 'accept'} className={`btn sm ${decision === 'accept' ? '' : 'ghost'}`} onClick={() => setDecision('accept')}>اقبلها بالمعيار</button>
        <button type="button" role="radio" aria-checked={decision === 'return'} className={`btn sm ${decision === 'return' ? '' : 'ghost'}`} onClick={() => setDecision('return')}>أعدها للتحسين</button>
      </div>
      {decision === 'accept' && <p className="small muted" data-testid="doc-scale">{docScaleAr()}</p>}
      {decision === 'accept' && (
        <ul className="ca-list" data-testid="review-rubric">{rubric.map((r) => (
          <li key={r.key}><span>{r.title} <small className="muted">(إلزامي)</small></span>
            <span className="rubric-seg" role="radiogroup" aria-label={r.title}>{SCALE.map((n) => (
              <button key={n} type="button" role="radio" aria-checked={scores[r.key] === n} className={`btn sm ${scores[r.key] === n ? '' : 'ghost'}`} title={r.anchors?.[n - 1]} onClick={() => setScores({ ...scores, [r.key]: n })}>{n}</button>
            ))}</span>
            {scores[r.key] && r.anchors?.[scores[r.key] - 1] && <small className="muted" data-testid="rubric-anchor">{RUBRIC_LEVEL_NAMES_AR[scores[r.key] - 1]}: {r.anchors[scores[r.key] - 1]}</small>}</li>
        ))}</ul>
      )}
      <textarea className="input" rows={3} maxLength={3000} placeholder={decision === 'accept' ? 'ملاحظتك للمشارك (اختيارية)' : 'ما الذي يحسّنه المشارك (إلزامي)'} value={note} onChange={(e) => setNote(e.target.value)} />
      {decision === 'return' && exceptional && <input className="input" maxLength={500} placeholder="سبب الإعادة الاستثنائية (عشرة أحرف على الأقل)" value={why} onChange={(e) => setWhy(e.target.value)} />}
      {decision === 'accept' && missing.length > 0 && <p className="small muted">قيّم كل الأبعاد قبل القبول: {missing.join('، ')}</p>}
      {err && <p className="alert error small" role="alert">{err}</p>}
      <div className="row">
        <button className="btn sm" disabled={busy || !ready} onClick={send}>{decision === 'accept' ? 'اقبل الوثيقة' : 'أعدها بملاحظتك'}</button>
        <button type="button" className="link small" onClick={onClose}>إلغاء</button>
      </div>
    </div>
  );
}
