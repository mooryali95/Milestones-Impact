// ════════════════════════════════════════════════════════════════
// «المستوى في الأبعاد الثلاثة» في ملف المشارك: سطر لكل بُعد، وتفاصيله عند الحاجة
// ════════════════════════════════════════════════════════════════
// تصميم اعتمده المالك في 2026-12-26: لكل بُعد اسمه وعلاماته بالكلام، ومستواه، ومؤشره على مقياس بحدّي المستوى، وجوانبه بأسمائها
// كاملة. قبل الاعتماد يُفتح الحدّي والمعلَّم والمخالف تلقائيًا، وبعده يُطوى كله لأن قراره اتُّخذ. المنطق كما هو: الاعتماد والتعليل
// في Participants.jsx، والحالة من placement-card.js.
import React, { useEffect, useRef, useState } from 'react';
import '../level-card.css';
import { EFFORT_AR } from '../../../supabase/functions/leaders-api/answer-review.js';
import { effortUnknown } from '../../../supabase/functions/leaders-api/approval.js';
import { DIM, DIMS, date, dayMonth, LVL } from '../leaders.js';
import { compositeScale, flagLine, rowState } from '../placement-card.js';
import HowToRead from '../HowToRead.jsx';
import { HOW_TO_READ_AR, PROVISIONAL_STATUS_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { PROOF_AR } from '../../../shared/ui/proof-reading.js';
import { unitAr } from '../../../supabase/functions/leaders-api/count-ar.js';

// عدد الأسئلة بصيغة عربية سليمة: سؤال واحد، سؤالان، 3–10 أسئلة، 11+ سؤالًا
const questionsAr = (n) => (n === 1 ? 'سؤال واحد' : n === 2 ? 'سؤالان' : `${n} ${unitAr(n, 'أسئلة', 'سؤالًا')}`);
const pct = (v) => (v == null ? 'لا قياس' : `${Math.round(v)}٪`);
const TIERS = [['behavior', 'ممارسة'], ['skill', 'مواقف'], ['knowledge', 'معرفة']];

// المؤشر 0–100 على خط رفيع بعلامتي حد المتوسط والاحترافي
function Composite({ value, scale }) {
  if (value == null) return <span className="lc-novalue">لا مؤشر</span>;
  const v = Math.max(0, Math.min(100, Number(value)));
  const label = `المؤشر ${value} من 100. حد ${LVL.intermediate} ${scale.marks[0].at}، وحد ${LVL.advanced} ${scale.marks[1].at}`;
  return (
    <>
      <b className="lc-num" aria-hidden="true">{value}</b>
      <span className="lc-bar" role="img" aria-label={label} title={label}>
        <i className="lc-fill" style={{ width: `${v}%` }} />
        {scale.marks.map((m) => <i key={m.key} className="lc-mark" style={{ insetInlineStart: `${m.at}%` }} />)}
      </span>
    </>
  );
}

const Tiers = ({ rr }) => (
  <span className="lc-tiers">
    {TIERS.map(([t, name]) => {
      const v = rr?.[`${t}_pct`];
      return <span key={t} className="lc-tier" role="img" aria-label={`${name} ${pct(v)}`}><small>{name}</small><b className={v == null ? 'is-none' : undefined}>{v == null ? pct(v) : Math.round(v)}</b></span>;
    })}
  </span>
);

/** سطر الحال بجوار العنوان: متى اعتُمد ومتى سُلّم القياس، بالسنة مرة واحدة */
function headLine({ prof, provisional, approvedAt, latest }) {
  const sent = latest?.submitted_at ? date(latest.submitted_at) : '';
  if (!prof) return sent ? `القياس ${sent}` : '';
  const state = prof.approved ? `معتمد${approvedAt ? ` ${dayMonth(approvedAt)}` : ''}` : provisional ? PROVISIONAL_STATUS_AR : 'مبدئي، بانتظارك';
  return sent ? `${state}، والقياس ${sent}` : state;
}

// من بدأ بمستوى مبدئي (prof.provisional): يثبت مستواه من شاشة الإثبات وحدها، فلا اختيار مستوى هنا ولا اعتماد. وما دامت قراءته
// معلقة (proof.hidden) تُطوى نتيجة القياس: قارئ إجابته لا يراها قبل قراءته، وقد يكون هو فاتح الملف
// inFile: داخل ملف المشارك، ورأسه يسمّي المسار فلا يُكرر هنا. gold: لا فعل ذهبي في الرأس الآن، فالاعتماد هو الذهبي
export default function LevelCard({ prof, latest, model, effort, canWrite: canEdit, proof = null, personId = null, levels, setLevels, notes, setNotes, currentLevel, blocker, onApprove, onApproveNext, onAnswers, approvedAt = null, inFile = false, gold = false }) {
  const provisional = !!prof?.provisional;
  const canWrite = canEdit && !provisional;
  const [shown0, setShown0] = useState(false);
  const folded = provisional && !!proof?.hidden && !shown0;
  const scale = compositeScale(model);
  const res = (d) => latest?.assessment_results?.find((x) => x.dimension === d);
  // بلا مؤشر ولا جانب واحد: لم يُقس، فيُقال مرة واحدة بلا مقياس ولا أرقام فارغة
  const measured = (d) => { const x = res(d); return x?.evaluation?.composite != null || TIERS.some(([t]) => x?.[`${t}_pct`] != null); };
  const anyMeasured = DIMS.some(measured);
  const dimOf = (d) => prof?.dimensions?.find((y) => y.dimension === d);
  const stateOf = (d) => rowState({ ev: res(d)?.evaluation, current: currentLevel(d), chosen: levels[d], note: notes[d], canWrite });
  // ما فتحه المدير أو طواه يبقى كما تركه. والمعتمد لا تفتحه علاماته، ويفتحه تعليل ناقص
  const [manual, setManual] = useState({});
  const [noteOpen, setNoteOpen] = useState({});
  const [more, setMore] = useState(false);
  const [editing, setEditing] = useState(false);
  // بعد كل اعتماد يعود السطر إلى القراءة: زر الاعتماد لا يبقى معروضًا على ما اعتُمد الآن
  const seenAt = useRef(approvedAt);
  useEffect(() => {
    if (seenAt.current === approvedAt) return;
    seenAt.current = approvedAt;
    setEditing(false); setManual({}); setNoteOpen({});
  }, [approvedAt]);
  const isOpen = (d) => { const st = stateOf(d); return manual[d] ?? (st.open && (!prof?.approved || st.needsReason)); };
  const toggle = (d) => setManual({ ...manual, [d]: !isOpen(d) });
  const all = (v) => Object.fromEntries(DIMS.map((d) => [d, v]));
  // المعتمد لا يُعرض عليه الاعتماد حتى يُطلب تعديله أو يُغيَّر فيه مستوى أو ملاحظة
  const touched = (d) => stateOf(d).override || (notes[d] || '').trim() !== (dimOf(d)?.note || '').trim();
  const approving = canWrite && !!onApprove && (!prof?.approved || editing || DIMS.some(touched));
  const canReopen = canWrite && !!onApprove && !!prof?.approved;
  const edit = () => {
    setEditing(!editing); setManual(all(!editing));
    if (!editing) setTimeout(() => document.querySelector(`#lc-det-${DIMS[0]} select`)?.focus(), 0);
  };
  const track = prof?.track;
  const about = track && (track.summary || track.strengths || (track.track_title && track.track_title !== track.title));
  const line = headLine({ prof, provisional, approvedAt, latest: folded ? null : latest });

  return (
    <section className="lc" aria-labelledby="lc-title">
      <div className="lc-h">
        <h2 id="lc-title">المستوى في الأبعاد الثلاثة</h2>
        {line && <span className={`lc-status${prof && !prof.approved ? ' is-wait' : ''}`}>{line}</span>}
      </div>
      {provisional && (
        <p className="lc-line" data-testid="lc-provisional">بدأ رحلته، ويثبت مستواه من عمله.{' '}
          <a className="stg-act" href={`#/leaders/proofs${personId ? `/${encodeURIComponent(personId)}` : ''}`}>{PROOF_AR.title}</a></p>
      )}
      {folded && (
        <p className="lc-line" data-testid="lc-folded">نتيجة قياسه مطوية حتى تُقرأ إجابته. من يراها لا يقرأ إجابته.{' '}
          <button type="button" className="stg-act" aria-expanded={false} onClick={() => setShown0(true)}>اعرض النتيجة</button></p>
      )}
      {!folded && <>
      {/* مؤشر الجهد (answer-review.js، استشاري): يظهر قبل الاعتماد حين تدل الأزمنة على استعجال، ولا يغيّر الدرجة */}
      {effort?.level && effort.level !== 'ok' && (
        <p className={`lc-effort ${effort.level}`} role="note"><b>{EFFORT_AR[effort.level]}:</b> {effort.note}</p>
      )}
      {latest && prof && !prof.approved && !effort?.level && <p className="lc-effort watch" role="note">{effortUnknown(effort)}.</p>}
      {!prof && !latest && <p className="lc-line">لم يُكمل القياس بعد. يمكنك تحديد مستواه يدويًا واعتماده.</p>}
      {track && !inFile && <p className="lc-line lc-track" title={track.key}>المسار: <b>{track.title || 'بلا عنوان'}</b></p>}

      <ul className="lc-rows">
        {DIMS.map((d) => {
          const rr = res(d);
          const ev = rr?.evaluation;
          const x = dimOf(d);
          const st = stateOf(d);
          const open = isOpen(d);
          const shown = (!provisional && levels[d]) || x?.level || ev?.level || '';
          const showNote = st.override || noteOpen[d] || !!(notes[d] || '').trim();
          const flags = flagLine(ev);
          // حال البُعد في سطر الحال، ولا يُقال هنا إلا إن خالف بُعد إخوته
          const odd = shown && prof?.dimensions?.some((y) => !!y.approved !== !!x?.approved);
          return (
            <li key={d} className={`lc-row${open ? ' open' : ''}`}>
              <button type="button" className="lc-sum" aria-expanded={open} aria-controls={`lc-det-${d}`} onClick={() => toggle(d)}
                aria-label={`${DIM[d]}: ${LVL[shown] || 'لم يُحدَّد'}${x?.approved ? '، معتمد' : '، مبدئي'}${st.attention ? `، ${flags}` : ''}`}>
                <span className="lc-dim"><b>{DIM[d]}</b>{flags && <small className={st.attention ? 'is-flag' : undefined}>{flags}</small>}</span>
                <span className="lc-level"><span className={shown ? undefined : 'is-none'}>{LVL[shown] || 'لم يُحدَّد'}</span>{odd && <small>{x?.approved ? 'معتمد' : 'مبدئي'}</small>}</span>
                {measured(d) ? <><Composite value={ev?.composite} scale={scale} /><Tiers rr={rr} /></> : <span className="lc-none">لم يُقس</span>}
                <i className="lc-caret" aria-hidden="true" />
              </button>
              {open && (
                <div className="lc-det" id={`lc-det-${d}`}>
                  <div className="lc-why">
                    {ev?.reason && <p>{ev.reason}</p>}
                    {(ev?.borderline || ev?.flags?.length > 0) && (
                      <ul className="lc-flags">
                        {ev.borderline && <li>حالة حدّية: المستوى التالي في متناول هامش صغير</li>}
                        {(ev.flags || []).map((f) => <li key={f.key}>{f.reason_ar}</li>)}
                      </ul>
                    )}
                    {ev?.items_to_flip != null && <p className="lc-m">يفصله {questionsAr(ev.items_to_flip)} عن المستوى التالي</p>}
                  </div>
                  <div className="lc-decide">
                    {canWrite ? (
                      <label className="lc-field"><span>المستوى</span>
                        <select aria-label={`مستوى ${DIM[d]}`} value={levels[d] || ''} onChange={(e) => setLevels({ ...levels, [d]: e.target.value })}>
                          <option value="">اختر المستوى</option>{Object.entries(LVL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                        </select>
                      </label>
                    ) : <p>المستوى: <b>{LVL[x?.level] || 'لم يُحدَّد'}</b></p>}
                    {ev && <p className="lc-m">المعيار: {LVL[ev.level]}</p>}
                    {st.override && <p className="lc-warn">يخالف {LVL[currentLevel(d)]}، يلزم تعليل</p>}
                    {canWrite && showNote && (
                      <label className="lc-field"><span>{st.override ? 'سبب المخالفة (إلزامي، 10 أحرف على الأقل)' : 'ملاحظة (اختيارية)'}</span>
                        <input id={`lc-note-${d}`} aria-label={`ملاحظة ${DIM[d]}`} value={notes[d] || ''} aria-required={st.override} aria-invalid={st.needsReason}
                          onChange={(e) => setNotes({ ...notes, [d]: e.target.value })} />
                      </label>
                    )}
                    {!canWrite && x?.note && <p className="lc-m">ملاحظة: {x.note}</p>}
                    <div className="lc-links">
                      {canWrite && !showNote && <button type="button" className="stg-act" onClick={() => setNoteOpen({ ...noteOpen, [d]: true })}>أضف ملاحظة</button>}
                      {onAnswers && latest && <button type="button" className="stg-act" onClick={() => onAnswers(d)}>إجابات هذا البُعد</button>}
                    </div>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <div className="lc-acts">
        {canReopen && <button type="button" className="stg-act" aria-expanded={editing} onClick={edit}>عدّل المستوى واعتمده</button>}
        {latest && (onAnswers ? <button type="button" className="stg-act" onClick={() => onAnswers(null)}>إجابات القياس</button>
          : !canWrite && <span className="lc-m">إجابات القياس للمدير وحده</span>)}
        {about && <button type="button" className="stg-act quiet" aria-expanded={more} aria-controls="lc-track-more" onClick={() => setMore(!more)}>عن المسار</button>}
        {anyMeasured && <HowToRead id="level-card"><p className="lc-legend">{HOW_TO_READ_AR.levelCard}</p></HowToRead>}
      </div>
      {about && more && (
        <div id="lc-track-more" className="lc-about">
          {track.track_title && track.track_title !== track.title && <p><b>{track.track_title}</b></p>}
          {track.summary && <p>{track.summary}</p>}
          {track.strengths && <p>{track.strengths}</p>}
          <p className="lc-m">يتحدث المسار تلقائيًا إن غيّرت مستوى أي إطار ثم اعتمدت.</p>
        </div>
      )}
      </>}
      {approving && (
        <div className="lc-approve">
          {[[onApprove, prof?.approved ? 'حدّث الاعتماد' : 'اعتمد المسار وافتح البرنامج', gold ? 'stg-go' : 'stg-act'],
            // في المراجعة المتتالية: يعتمد ثم يفتح ملف التالي في القائمة (review-queue.js)
            [onApproveNext, prof?.approved ? 'حدّث وانتقل للتالي' : 'اعتمد وانتقل للتالي', 'stg-act']].filter(([fn]) => fn).map(([fn, label, cls]) => (
          <button key={label} type="button" className={cls} aria-disabled={!!blocker} aria-describedby={blocker ? 'lc-block' : undefined}
            onClick={() => {
              if (!blocker) return fn();
              // الزر لا يرسل ما دام سبب ظاهر يمنعه: يُفتح الصف الناقص ويُنقل التركيز إلى حقله
              setManual({ ...manual, [blocker.dim]: true });
              if (blocker.field === 'note') setNoteOpen({ ...noteOpen, [blocker.dim]: true });
              setTimeout(() => document.querySelector(blocker.field === 'note' ? `#lc-note-${blocker.dim}` : `#lc-det-${blocker.dim} select`)?.focus(), 0);
            }}>
            {label}</button>))}
          {blocker ? <p id="lc-block" className="lc-block" role="status">{blocker.text}</p>
            : <p className="lc-m">الاعتماد يفتح مراحل التأهيل والكتاب للمشارك ويرسل له بريدًا.</p>}
        </div>
      )}
    </section>
  );
}
