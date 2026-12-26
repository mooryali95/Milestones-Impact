// ════════════════════════════════════════════════════════════════
// بطاقة «المستوى في الأبعاد الثلاثة» في ملف المشارك: ملخص أولًا ثم التفاصيل عند الحاجة
// ════════════════════════════════════════════════════════════════
// كانت جدولًا من سبعة أعمدة يكدّس في خلية «المؤشر» الرقم و«حدّية» والأعلام والسبب و«يفصله سؤالان»
// بالأولوية نفسها. صار لكل بُعد صف ملخص (المستوى ورمز حالته، ومقياس المؤشر بحدود المستويات، وثلاثة أشرطة
// صغيرة للجوانب)، وتفاصيل مطوية تُفتح تلقائيًا للحدّي والمعلَّم والمخالف. المنطق كما هو: الاعتماد والتعليل
// في Participants.jsx، والحالة من placement-card.js. (تصور بطاقة المستوى، المرحلة 1، قرار المالك 2026-11-11)
import React, { useState } from 'react';
import { EFFORT_AR } from '../../../supabase/functions/leaders-api/answer-review.js';
import { effortUnknown } from '../../../supabase/functions/leaders-api/approval.js';
import { DIM, DIMS, LVL, date } from '../leaders.js';
import { compositeScale, rowState } from '../placement-card.js';
import HowToRead from '../HowToRead.jsx';
import { HOW_TO_READ_AR, PROVISIONAL_STATUS_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { PROOF_AR } from '../../../shared/ui/proof-reading.js';

// عدد الأسئلة بصيغة عربية سليمة: سؤال واحد، سؤالان، 3–10 أسئلة، 11+ سؤالًا
const questionsAr = (n) => (n === 1 ? 'سؤال واحد' : n === 2 ? 'سؤالان' : n <= 10 ? `${n} أسئلة` : `${n} سؤالًا`);
const pct = (v) => (v == null ? 'لا قياس' : `${Math.round(v)}%`);
const TIER_BARS = [['behavior', 'ممارسة', 'م'], ['skill', 'مواقف', 'ق'], ['knowledge', 'معرفة', 'ع']];

// مقياس المؤشر 0–100: علامتا حد المتوسط والاحترافي، ومنطقة الحدّية قبل كل حد مظللة
function CompositeBar({ value, scale }) {
  if (value == null) return <span className="la-muted lc-novalue">لا مؤشر</span>;
  const v = Math.max(0, Math.min(100, Number(value)));
  const label = `المؤشر ${value} من 100. حد ${LVL.intermediate} ${scale.marks[0].at}، وحد ${LVL.advanced} ${scale.marks[1].at}`;
  return (
    <span className="lc-comp">
      <span className="lc-bar" role="img" aria-label={label} title={label}>
        {scale.zones.map((z) => <i key={z.key} className="lc-zone" style={{ insetInlineStart: `${z.from}%`, width: `${z.to - z.from}%` }} />)}
        <i className="lc-fill" style={{ width: `${v}%` }} />
        {scale.marks.map((m) => <i key={m.key} className="lc-mark" style={{ insetInlineStart: `${m.at}%` }} />)}
      </span>
      <b className="lc-num">{value}</b>
    </span>
  );
}

function TierBars({ rr }) {
  return (
    <span className="lc-tiers">
      {TIER_BARS.map(([t, name, short]) => {
        const v = rr?.[`${t}_pct`];
        return (
          <span key={t} className="lc-tier" title={`${name} ${pct(v)}`}>
            <span className="lc-tier-k" aria-hidden="true">{short}</span><span className="lc-tier-n" aria-hidden="true">{name}</span>
            <span className="lc-spark" role="img" aria-label={`${name} ${pct(v)}`}><i style={{ height: `${v == null ? 0 : Math.max(4, Math.min(100, v))}%` }} /></span>
          </span>
        );
      })}
    </span>
  );
}

// شريحة المستوى ورمز حالته: ✓ معتمد، ◐ مبدئي، ⚠ مع عدد ما يستحق الانتباه
function LevelChip({ level, approved, attention }) {
  if (!level) return <span className="la-muted">لم يُحدَّد</span>;
  return (
    <span className="lc-level">
      <span className={`la-lvl ${level}${approved ? '' : ' tentative'}`}>{LVL[level]}</span>
      <span className="lc-state" title={approved ? 'معتمد' : 'مبدئي'} aria-label={approved ? 'معتمد' : 'مبدئي'}>{approved ? '✓' : '◐'}</span>
      {attention > 0 && <span className="lc-warn" title="حالة تستحق المراجعة" aria-label={`${attention} تستحق المراجعة`}>⚠{attention}</span>}
    </span>
  );
}

// من بدأ بمستوى مبدئي (prof.provisional): يثبت مستواه من شاشة الإثبات وحدها، فلا اختيار مستوى هنا ولا اعتماد. وما دامت قراءته
// معلقة (proof.hidden) تُطوى نتيجة القياس: قارئ إجابته لا يراها قبل قراءته، وقد يكون هو فاتح الملف
export default function LevelCard({ prof, latest, model, effort, canWrite: canEdit, proof = null, personId = null, levels, setLevels, notes, setNotes, currentLevel, blocker, onApprove, onApproveNext, onAnswers }) {
  const provisional = !!prof?.provisional;
  const canWrite = canEdit && !provisional;
  const [shown0, setShown0] = useState(false);
  const folded = provisional && !!proof?.hidden && !shown0;
  const scale = compositeScale(model);
  // بلا مؤشر ولا جانب واحد: لم يُقس، فيُقال مرة واحدة بلا مقياس ولا أشرطة فارغة
  const measured = (d) => { const x = latest?.assessment_results?.find((y) => y.dimension === d); return x?.evaluation?.composite != null || TIER_BARS.some(([t]) => x?.[`${t}_pct`] != null); };
  const anyMeasured = DIMS.some(measured);
  const res = (d) => latest?.assessment_results?.find((x) => x.dimension === d);
  const stateOf = (d) => rowState({ ev: res(d)?.evaluation, current: currentLevel(d), chosen: levels[d], note: notes[d], canWrite });
  // يُفتح الصف تلقائيًا إن كان حدّيًا أو معلَّمًا أو مخالفًا؛ وما فتحه المدير أو طواه يبقى كما تركه
  const [manual, setManual] = useState({});
  const [noteOpen, setNoteOpen] = useState({});
  const [more, setMore] = useState(false);
  const isOpen = (d) => manual[d] ?? stateOf(d).open;
  const toggle = (d) => setManual({ ...manual, [d]: !isOpen(d) });

  return (
    <section className="la-card lc" aria-labelledby="lc-title">
      <div className="la-row between">
        <h3 id="lc-title">المستوى في الأبعاد الثلاثة</h3>
        {prof && (prof.approved ? <span className="la-chip ok">معتمد</span> : <span className="la-chip warn">{provisional ? PROVISIONAL_STATUS_AR : 'مبدئي، بانتظارك'}</span>)}
      </div>
      {provisional && (
        <div className="la-row between" data-testid="lc-provisional">
          <span className="la-muted">بدأ رحلته، ويثبت مستواه من عمله.</span>
          <a className="btn-sm ghost" href={`#/leaders/proofs${personId ? `/${encodeURIComponent(personId)}` : ''}`}>{PROOF_AR.title}</a>
        </div>
      )}
      {folded && (
        <div className="la-row between" data-testid="lc-folded">
          <span className="la-muted">نتيجة قياسه مطوية حتى تُقرأ إجابته. من يراها لا يقرأ إجابته.</span>
          <button type="button" className="la-link" aria-expanded={false} onClick={() => setShown0(true)}>اعرض النتيجة</button>
        </div>
      )}
      {!folded && <>
      {/* مؤشر الجهد (answer-review.js، استشاري): يظهر قبل الاعتماد حين تدل الأزمنة على استعجال، ولا يغيّر الدرجة */}
      {effort?.level && effort.level !== 'ok' && (
        <p className={`lc-effort ${effort.level}`} role="note"><b>{EFFORT_AR[effort.level]}:</b> {effort.note}</p>
      )}
      {latest && prof && !prof.approved && !effort?.level && <p className="lc-effort watch" role="note">{effortUnknown(effort)}.</p>}
      {!prof && !latest && <p className="la-muted">لم يُكمل القياس بعد. يمكنك تحديد مستواه يدويًا واعتماده.</p>}
      {prof?.track && (
        <div className="la-track-now lc-track">
          <div className="la-row between">
            <span><code className="la-code">{prof.track.key}</code> <b>{prof.track.title || 'مسار بلا عنوان'}</b></span>
            {(prof.track.summary || prof.track.strengths || prof.track.track_title) && (
              <button type="button" className="la-link" aria-expanded={more} aria-controls="lc-track-more" onClick={() => setMore(!more)}>{more ? 'أقل' : 'المزيد'}</button>
            )}
          </div>
          {more && (
            <div id="lc-track-more">
              {prof.track.track_title && prof.track.track_title !== prof.track.title && <p className="la-muted">{prof.track.track_title}</p>}
              {prof.track.summary && <p className="la-muted">{prof.track.summary}</p>}
              {prof.track.strengths && <p className="la-muted">{prof.track.strengths}</p>}
              <small className="la-muted">يتحدث المسار تلقائيًا إن غيّرت مستوى أي إطار ثم اعتمدت.</small>
            </div>
          )}
        </div>
      )}

      <div className="lc-head" aria-hidden="true"><span>البُعد</span><span>المستوى</span>{anyMeasured && <><span>المؤشر</span><span>الجوانب</span></>}</div>
      <ul className="lc-rows">
        {DIMS.map((d) => {
          const rr = res(d);
          const ev = rr?.evaluation;
          const x = prof?.dimensions?.find((y) => y.dimension === d);
          const st = stateOf(d);
          const open = isOpen(d);
          const shown = (!provisional && levels[d]) || x?.level || ev?.level || '';
          const showNote = st.override || noteOpen[d] || !!(notes[d] || '').trim();
          return (
            <li key={d} className={`lc-row${open ? ' open' : ''}${st.attention ? ' attn' : ''}`}>
              <button type="button" className="lc-sum" aria-expanded={open} aria-controls={`lc-det-${d}`} onClick={() => toggle(d)}
                aria-label={`${DIM[d]}: ${LVL[shown] || 'لم يُحدَّد'}${x?.approved ? '، معتمد' : '، مبدئي'}${st.attention ? `، ${st.attention} تستحق المراجعة` : ''}`}>
                <span className="lc-caret" aria-hidden="true">{open ? '▾' : '▸'}</span>
                <span className="lc-dim"><b>{DIM[d]}</b></span>
                <LevelChip level={shown} approved={!!x?.approved} attention={st.attention} />
                {measured(d) ? <><CompositeBar value={ev?.composite} scale={scale} /><TierBars rr={rr} /></> : <span className="la-muted lc-none">لم يُقس</span>}
              </button>
              {open && (
                <div className="lc-det" id={`lc-det-${d}`}>
                  {ev?.reason && <p className="lc-reason">{ev.reason}</p>}
                  {(ev?.borderline || ev?.flags?.length > 0) && (
                    <ul className="lc-flags">
                      {ev.borderline && <li>حالة حدّية: المستوى التالي في متناول هامش صغير</li>}
                      {(ev.flags || []).map((f) => <li key={f.key}>{f.reason_ar}</li>)}
                    </ul>
                  )}
                  {ev?.items_to_flip != null && <p className="la-muted">يفصله {questionsAr(ev.items_to_flip)} عن المستوى التالي</p>}
                  {measured(d) && <p className="la-muted lc-tiers-text">{TIER_BARS.map(([t, name]) => `${name} ${pct(rr?.[`${t}_pct`])}`).join(' · ')}</p>}
                  <div className="lc-decide">
                    {canWrite ? (
                      <label className="lc-field">المستوى
                        <select aria-label={`مستوى ${DIM[d]}`} value={levels[d] || ''} onChange={(e) => setLevels({ ...levels, [d]: e.target.value })}>
                          <option value="">اختر المستوى</option>{Object.entries(LVL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                        </select>
                      </label>
                    ) : <span>المستوى: <b>{LVL[x?.level] || 'لم يُحدَّد'}</b></span>}
                    {ev && <small className="la-muted">المعيار: {LVL[ev.level]}</small>}
                    {st.override && <span className="la-chip warn">يخالف {LVL[currentLevel(d)]}؛ يلزم تعليل</span>}
                  </div>
                  {canWrite && showNote && (
                    <label className="lc-field lc-note">{st.override ? 'سبب المخالفة (إلزامي، 10 أحرف على الأقل)' : 'ملاحظة (اختيارية)'}
                      <input id={`lc-note-${d}`} aria-label={`ملاحظة ${DIM[d]}`} value={notes[d] || ''} aria-required={st.override} aria-invalid={st.needsReason}
                        onChange={(e) => setNotes({ ...notes, [d]: e.target.value })} />
                    </label>
                  )}
                  {!canWrite && x?.note && <p className="la-muted">ملاحظة: {x.note}</p>}
                  <div className="la-row">
                    {canWrite && !showNote && <button type="button" className="la-link" onClick={() => setNoteOpen({ ...noteOpen, [d]: true })}>+ ملاحظة</button>}
                    {onAnswers && latest && <button type="button" className="la-link" onClick={() => onAnswers(d)}>عرض إجابات هذا البُعد ←</button>}
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {anyMeasured && <HowToRead id="level-card"><p className="la-muted lc-legend">{HOW_TO_READ_AR.levelCard}</p></HowToRead>}

      {latest && (
        <div className="la-row between lc-foot">
          <span className="la-muted">القياس: أُرسل {date(latest.submitted_at)}</span>
          {onAnswers ? <button type="button" className="btn-sm ghost" onClick={() => onAnswers(null)}>إجابات القياس</button>
            : !canWrite && <small className="la-muted">إجابات القياس للمدير وحده</small>}
        </div>
      )}
      </>}
      {canWrite && (
        <div className="lc-approve">
          {[[onApprove, prof?.approved ? 'تحديث الاعتماد' : 'اعتماد المسار وفتح البرنامج', 'primary'],
            // في المراجعة المتتالية: يعتمد ثم يفتح ملف التالي في القائمة (review-queue.js)
            [onApproveNext, prof?.approved ? 'حدّث وانتقل للتالي' : 'اعتمد وانتقل للتالي', 'ghost']].filter(([fn]) => fn).map(([fn, label, cls]) => (
          <button key={label} type="button" className={`btn-sm ${cls}`} aria-disabled={!!blocker} aria-describedby={blocker ? 'lc-block' : undefined}
            onClick={() => {
              if (!blocker) return fn();
              // الزر لا يرسل ما دام سبب ظاهر يمنعه: يُفتح الصف الناقص ويُنقل التركيز إلى حقله
              setManual({ ...manual, [blocker.dim]: true });
              if (blocker.field === 'note') setNoteOpen({ ...noteOpen, [blocker.dim]: true });
              setTimeout(() => document.querySelector(blocker.field === 'note' ? `#lc-note-${blocker.dim}` : `#lc-det-${blocker.dim} select`)?.focus(), 0);
            }}>
            {label}</button>))}
          {blocker ? <p id="lc-block" className="lc-block" role="status">{blocker.text}</p>
            : <p className="la-muted">الاعتماد يفتح مراحل التأهيل والكتاب للمشارك ويرسل له بريدًا.</p>}
        </div>
      )}
    </section>
  );
}
