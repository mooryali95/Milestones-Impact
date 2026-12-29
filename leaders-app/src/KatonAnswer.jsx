// ════════════════════════════════════════════════════════════════
// إجابة «كاتون» على جملة: حكم (صحيحة/خاطئة) بدرجة ثقة من ثلاث، ووسوم موقف بلا نقاط
// ════════════════════════════════════════════════════════════════
// مشترك بين شاشة «كاتون» والقاعة، سؤالًا بعد سؤال: الحكم، ثم الثقة، ثم الموقف. وما أُجيب يبقى ظاهرًا لأن تعديله متاح. يرسل الإجابة حين يكتمل الحكم بثقته أو يتبدل وسم، ويحفظ الملاحظة عند مغادرتها.
import React, { useEffect, useRef, useState } from 'react';
import { Choices } from './Choices.jsx';
import { KATON_CONFIDENCE, KATON_STANCES, KATON_VERDICT_AR } from '../../supabase/functions/leaders-api/katon.js';

/** النقاط بإشارتها على يسار الرقم داخل السطر العربي (عزل اتجاه)، في كاتون والقاعة سواء */
export const signed = (n) => `\u2066${n > 0 ? '+' : ''}${n}\u2069`;

/** stanceWith: متى يظهر الموقف: after بعد الثقة (القاعة)، أو confidence معها، لأن آخر إجابة في موضوع كاتون تكشف المفتاح فلا موقف بعدها.
 *  busy: إجابة في طريقها: ما اختاره أثناءها يظهر فورًا ويُرسل آخره حين تصل، فلا تضيع نقرة.
 *  hold: الإرسال يكشف المفتاح، فالموقف بلا حكم ينتظر زرًا صريحًا حتى تُكتب ملاحظته. locked: الإجابة التي تكشف المفتاح في طريقها، فلا تعديل بعدها.
 *  points: جدول نقاط البرنامج من الخادم، ولا جدول افتراضي هنا: بلا جدول يظهر نطاق الثقة وحده لا أرقام قد تخالف ما يُحسب.
 *  stale: الإجابة المعروضة سابقة ولم تُحسب بعد: النقر على الحكم نفسه يؤكدها ولا يلغيها.
 *  saved: هل وصلت (كاتون). وفي القاعة يقولها سطر الاستلام */
export default function KatonAnswer({ mine, points = null, disabled = false, busy = false, onAnswer, onAsk = null, stanceWith = 'after', hold = false, locked = false, saved = null, stale = false }) {
  const [verdict, setVerdict] = useState(mine?.verdict || null);
  const [confidence, setConfidence] = useState(mine?.confidence || null);
  const [stances, setStances] = useState(mine?.stances || []);
  const [note, setNote] = useState(mine?.note || '');
  const [only, setOnly] = useState(false);     // «لا أحكم، لدي موقف»
  const want = useRef(null);
  const inWay = useRef('');
  const stanceRef = useRef(null);
  // آخر ما جاء من الخادم. ما بدّله هنا بعده أو يكتبه الآن لا يمحوه رد يصل متأخرًا: لا يُحدَّث إلا ما لم يمسه
  const base = useRef({ verdict, confidence, stances: stances.join(), note });
  const local = useRef(null);
  local.current = { verdict, confidence, stances: stances.join(), note };
  const stanceKey = (mine?.stances || []).join();
  useEffect(() => {
    const from = { verdict: mine?.verdict || null, confidence: mine?.confidence || null, stances: stanceKey, note: mine?.note || '' };
    const same = (k) => local.current[k] === base.current[k];
    if (same('verdict')) setVerdict(from.verdict);
    if (same('confidence')) setConfidence(from.confidence);
    if (same('stances')) setStances(stanceKey ? stanceKey.split(',') : []);
    if (same('note')) setNote(from.note);
    base.current = from;
  }, [mine?.verdict, mine?.confidence, mine?.note, stanceKey]);

  const post = (a) => { inWay.current = JSON.stringify(a); onAnswer(a); };
  useEffect(() => { if (busy || !want.current) return; const a = want.current; want.current = null; post(a); }, [busy]);
  useEffect(() => { if (only) stanceRef.current?.focus(); }, [only]);
  const send = (v, c, st, n, now = false) => {
    if (!v && (!st.length || (hold && !now))) return;
    if (v && !c) return;
    const a = { verdict: v, confidence: v ? c : null, stances: st, note: n || null };
    if (!busy) post(a); else want.current = JSON.stringify(a) === inWay.current ? null : a;
  };
  // لا «حذف إجابة» في الخادم: آخر ما بقي من إجابة محفوظة لا يُطفأ على الشاشة وهو باقٍ عنده
  const judge = (v) => { if (stale && verdict === v && confidence) return send(v, confidence, stances, note); const nv = verdict === v ? null : v; if (!nv && !stances.length && mine) return; setVerdict(nv); if (nv) send(nv, confidence, stances, note); else if (stances.length) send(null, null, stances, note); };
  const sure = (c) => { setConfidence(c); send(verdict, c, stances, note); };
  const toggle = (k) => { const st = stances.includes(k) ? stances.filter((x) => x !== k) : [...stances, k]; if (!st.length && !verdict && mine) return; setStances(st); send(verdict, confidence, st, note); };
  const needNote = stances.some((k) => KATON_STANCES.find((s) => s.key === k)?.note);

  const showStances = stances.length > 0 || only || (verdict && (stanceWith === 'confidence' || confidence));

  // آخر جملة: الثقة تكشف المفتاح، فالموقف وملاحظته قبلها
  const sureBlock = verdict && (
    <React.Fragment key="sure">
      <p className="retro-label">كم أنت واثق؟</p>
      {!disabled && <p className="q-help q-hint" role="status">{hold && !locked ? 'اختيار ثقتك يكشف المفتاح ويقفل الإجابات.' : saved === null || !confidence ? 'تُحفظ إجابتك حين تختار ثقتك.' : saved ? 'حُفظت إجابتك.' : 'جارٍ الحفظ…'}</p>}
      <Choices label="درجة ثقتك" value={confidence} onPick={sure} disabled={disabled} busy={locked}
        options={[1, 2, 3].map((c) => ({ k: c, label: KATON_CONFIDENCE[c].ar, sub: `${KATON_CONFIDENCE[c].band}${points ? `: إن أصبت ${signed(points.right[c])}، وإن أخطأت ${signed(points.wrong[c])}` : ''}` }))} />
    </React.Fragment>
  );
  const stanceBlock = (
    <React.Fragment key="stance">
      {showStances ? (
        <>
          <p className="retro-label" ref={stanceRef} tabIndex={-1}>موقفك (بلا نقاط)</p>
          <div className="options two" role="group" aria-label="موقفك من الجملة">
            {KATON_STANCES.map((s) => (
              <button key={s.key} type="button" aria-pressed={stances.includes(s.key)} disabled={disabled} aria-disabled={locked || undefined} className={`opt${stances.includes(s.key) ? ' on' : ''}`} onClick={() => { if (!locked) toggle(s.key); }}><span>{s.ar}</span></button>
            ))}
          </div>
        </>
      ) : !verdict && !disabled && <div className="e-side"><button type="button" className="link" onClick={() => setOnly(true)}>لا أحكم، لدي موقف</button></div>}
      {needNote && !disabled && (
        <label className="field kt-note"><span>اكتب سؤالك أو فكرتك؛ يراها خبيرك{onAsk ? '، وترفعها طلب توجيه ليجيب فريقك' : ''}</span>
          <textarea className="input" rows={2} maxLength={1000} value={note} readOnly={locked} onChange={(e) => setNote(e.target.value)} onBlur={() => note !== (mine?.note || '') && send(verdict, confidence, stances, note)} /></label>
      )}
      {needNote && !disabled && onAsk && note.trim().length >= 10 && (
        <div className="e-side"><button type="button" className="link" onClick={() => onAsk(note.trim())}>ارفعها طلب توجيه لفريقك</button></div>
      )}
    </React.Fragment>
  );
  return (
    <div className="kt-answer">
      <Choices label="حكمك على الجملة" options={Object.entries(KATON_VERDICT_AR).map(([k, label]) => ({ k, label }))} value={verdict} onPick={judge} disabled={disabled} busy={locked} />
      {hold ? [stanceBlock, sureBlock] : [sureBlock, stanceBlock]}
      {hold && !verdict && !disabled && stances.length > 0 && <div className="stp-do"><button type="button" className="btn gold" aria-disabled={locked || undefined} onClick={() => { if (!locked) send(null, null, stances, note, true); }}>احفظ موقفك</button></div>}
    </div>
  );
}
