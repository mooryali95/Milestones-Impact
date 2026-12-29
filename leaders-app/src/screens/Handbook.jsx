// ════════════════════════════════════════════════════════════════
// الكتاب الشخصي: قراءة فقط داخل المنصة
// ════════════════════════════════════════════════════════════════
// الحماية طبقات، ولا يوجد موقع يمنع التصوير منعًا مطلقًا:
//   • الخادم يرسل بابًا واحدًا بعد تصفيته بمستوى المشارك، ويسجل كل فتح
//   • النص حقيقي على الشاشة (قرار المالك 2026-12-24، بدل لوحة مرسومة): يُكبَّر ويقرؤه قارئ الشاشة، ولا يُحدد ولا يُنسخ
//   • علامة مائية متكررة باسم المشارك وبريده وتاريخ اليوم، فأي تسريب يُعرف مصدره
//   • لا طباعة ولا قائمة سياق ولا سحب، وتُحجب الصفحة حين تفقد التركيز
//     (أغلب أدوات التصوير تسرق التركيز) أو عند مفاتيح التصوير والطباعة
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import FirstOpen from '../FirstOpen.jsx';
import { call, lastRead } from '../api.js';
import { BookSkeleton, ErrorBox, POPUP_BLOCKED } from '../ui.jsx';
import { DIMENSIONS, dimOf } from '../labels.js';
import { POINTS } from '../../../supabase/functions/leaders-api/logic.js';
import { countAr, DOC_EXPORT_FAILED_AR, TERMS } from '../../../supabase/functions/leaders-api/labels.js';
import { Models, Wins } from './Models.jsx';
import { ChapterLab } from './Lab.jsx';
import { GuidanceButton } from './Guidance.jsx';
import { openConsult, useConsultReady, useConsultSpot } from '../consult.js';
import { BOOK_FILE_AR, BOOK_NOTES_AR, CONSULT_TEXT } from '../../../supabase/functions/leaders-api/labels.js';
import { chapterImage, coverImage, inlineHtml, partImage } from '../../../src/lib/brand/book.js';
import { cleanPrefs, isMarked, readerKey, toggleMark } from '../../../shared/master-book/reader.js';
import { bookShelf } from '../api.js';
import ToolReader from './ToolReader.jsx';
import BookCopy from './BookCopy.jsx';
import BookText, { bookText, sectionLabel } from './BookText.jsx';
import BookPanel from './BookPanel.jsx';
import { lazyRetry } from '../../../shared/ui/lazy-retry.js';
import { useHistoryLayer } from '../history-layer.js';
import ChapterNotes from './BookNotes.jsx';
import MyNotes from './MyNotes.jsx';
import { askedNote, dropAskedNote, useBookNotes } from '../book-notes.js';
import { useAddressOnce } from '../address-once.js';

const Library = lazyRetry(() => import('./Library.jsx'));   // نصوصها كثيرة فتُحمَّل عند فتح تبويبها

const COVER = 'cover';   // الغلاف أول صفحة في القارئ، ويُفتح أولًا لمن لم يقرأ بعد
export const PART = { milestone: 'الجزء الأول', impact: 'الجزء الثاني', leadership: 'الجزء الثالث' };
const ROMAN = { milestone: 'I', impact: 'II', leadership: 'III' };
const pad = (n) => String(n).padStart(2, '0');

// مراجعة الباب: سؤال تأمل واختبار قصير، والنقاط تُمنح أول مرة
// ── تتبع القراءة الفعلية ──
// الباب يُقسم إلى SLICES شريحة، وما أمام العين منه يقوله BookText (الصفحتان المفتوحتان أو وسط الشاشة). كل ثانية والصفحة ظاهرة والقارئ
// نشط (تمرير أو لمس أو مفتاح خلال آخر دقيقة) تُوزع الثانية على الشرائح
// الظاهرة. ترسل كل 15 ثانية، والخادم يسقفها بالزمن الفعلي.
const SLICES = 20;
const IDLE_MS = 60_000;
const IDLE_SPREAD_MS = 150_000;   // صفحتان مفتوحتان تُقرآن بلا لمس أطول من شاشة تُمرَّر
function useReadingTracker(chapterId, textRef, shield, spread, onVerdict) {
  const shieldRef = useRef(shield);
  shieldRef.current = shield;
  const spreadRef = useRef(spread);
  spreadRef.current = spread;
  useEffect(() => {
    if (!chapterId) return undefined;
    let acc = new Array(SLICES).fill(0);
    let lastActive = Date.now();
    const poke = () => { lastActive = Date.now(); };
    const evs = ['scroll', 'wheel', 'touchstart', 'touchmove', 'keydown', 'mousemove', 'pointerdown'];
    evs.forEach((e) => window.addEventListener(e, poke, { passive: true }));
    const tick = setInterval(() => {
      const seen = textRef.current?.seen();
      if (!seen || document.hidden || shieldRef.current || Date.now() - lastActive > (spreadRef.current ? IDLE_SPREAD_MS : IDLE_MS)) return;
      const from = Math.max(0, Math.floor(seen[0] * SLICES + 1e-6));
      const to = Math.min(SLICES - 1, Math.ceil(seen[1] * SLICES - 1e-6) - 1);
      if (to < from) return;
      for (let i = from; i <= to; i++) acc[i] += 1 / (to - from + 1);
    }, 1000);
    const flush = async () => {
      const slices = acc.map((x) => Math.round(x * 10) / 10);
      if (!slices.some((x) => x > 0)) return;
      acc = new Array(SLICES).fill(0);
      const res = await call('handbook.ping', { id: chapterId, slices });
      if (res.success) onVerdict(res.reading);
    };
    const ping = setInterval(flush, 15000);
    return () => {
      evs.forEach((e) => window.removeEventListener(e, poke));
      clearInterval(tick); clearInterval(ping);
      flush();
    };
  }, [chapterId]);
}

const READ_LABEL = { read: 'قراءة مكتملة', skimmed: 'تصفّح سريع، تمهّل ليُحتسب', partial: 'قراءة جارية', unread: 'لم تبدأ القراءة' };
// كم بقي ليُحتسب الباب (تقييم سفراء R8 وT6 وU4): نصف الوقت المتوقع وقتًا نشطًا، وأغلب الباب أمام العين (readingVerdict).
// الوقت يتراكم على أجزاء الباب، فالرجوع إلى فقرة سابقة يُحتسب ولا يبدأ العد من جديد
export function readLeftAr(v) {
  if (!v || v.state === 'read' || !v.expected) return '';
  const left = Math.ceil(Math.max(0, v.expected * 0.5 - (v.seconds || 0)) / 60);
  if (left > 0) return `بقي نحو ${countAr(left, 'دقيقة', 'دقيقتين', 'دقائق', 'دقيقة')} من القراءة ليُحتسب الباب`;
  return 'اكتمل الوقت، فمرّ على بقية الباب بتمهل ليُحتسب';
}
function ReadMeter({ v }) {
  if (!v) return null;
  const left = readLeftAr(v);
  return (
    <div className={`read-meter ${v.state}`} role="status">
      <span>{v.state === 'read' ? '✓ ' : ''}{READ_LABEL[v.state]}{left ? <small className="muted"> · {left}</small> : null}</span>
      {v.state !== 'read' && <i><b style={{ width: `${v.pct}%` }} /></i>}
    </div>
  );
}

function Review({ data, point, onDone }) {
  const [answers, setAnswers] = useState(() => data.quiz.map(() => null));
  const [reflection, setReflection] = useState(data.done?.reflection || '');
  const [apply, setApply] = useState(data.done?.apply || '');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const n = data.quiz.length;
  const ready = answers.every((x) => x !== null);
  const [step, setStep] = useState(0);   // سؤال بعد سؤال ثم التأمل، وبعد التصحيح تظهر الأسئلة كلها بتعليلها
  const steps = n + (data.reflection ? 1 : 0);
  const thinking = !!data.reflection && step === n;
  const last = step >= steps - 1;
  const ask = useRef(null);
  // الخطوة التالية تحل محل هذه، فينتقل إليها التركيز ولا يبقى على زر اختفى
  const to = (i) => { setStep(i); requestAnimationFrame(() => ask.current?.focus()); };
  const potential = POINTS.chapter + data.quiz.length * POINTS.perCorrect + (data.reflection ? POINTS.reflection + POINTS.reflectionApplied : 0);

  const submit = async () => {
    setBusy(true); setError('');
    const r = await call('handbook.complete', { id: data.chapter.id, answers, reflection, apply });
    setBusy(false);
    if (!r.success) return setError(r.message);
    setResult(r);
    // المحاولة الأولى هي التي تُحتسب، والتأمل آخر ما أُرسل
    onDone(r, { ...(data.done || { score: r.score, total: r.total }), reflection, apply });
  };

  return (
    <section className="review">
      <header className="review-head">
        <h3>ختام الباب</h3>
        {data.done
          ? (data.reading && data.reading.state !== 'read'
            ? <span className="chip warn" title="الباب يكتمل بالقراءة والاختبار معًا، كما في رحلتك">اختبرته · {data.done.score}/{data.done.total} · بقيت القراءة</span>
            : <span className="chip ok">أتممته · {data.done.score}/{data.done.total}</span>)
          : null}
      </header>

      {point && <p className="rv-key"><small>الفكرة المحورية</small><span dangerouslySetInnerHTML={{ __html: inlineHtml(point) }} /></p>}

      <div className="rv-ask" ref={ask} tabIndex={-1}>
      {data.quiz.map((q, i) => {
        const res = result?.results?.[i];
        if (!result && i !== step) return null;
        return (
          <fieldset key={i} className="quiz-q">
            <legend><small>{n > 1 ? `سؤال ${i + 1} من ${n}` : 'سؤال'}</small>{q.q}</legend>
            <div className="quiz-opts">
              {q.options.map((o, j) => {
                const cls = res ? (j === res.answer ? ' right' : answers[i] === j ? ' wrong' : '') : answers[i] === j ? ' on' : '';
                return (
                  <button key={j} type="button" className={`quiz-opt${cls}`} disabled={!!res} aria-pressed={answers[i] === j}
                    onClick={() => setAnswers((a) => a.map((x, k) => (k === i ? j : x)))}>{o}</button>
                );
              })}
            </div>
            {res && <p className={`quiz-why ${res.correct ? 'ok' : 'bad'}`}><b>{res.correct ? 'إجابة صحيحة.' : 'ليست الإجابة الأدق.'}</b> {res.why}</p>}
          </fieldset>
        );
      })}
      {thinking && !result && (
        <div className="reflect">
          <label>
            <span className="reflect-q"><b>سؤال للتأمل</b>{data.reflection}</span>
            <textarea className="input" rows={3} value={reflection} onChange={(e) => setReflection(e.target.value)}
              placeholder="اكتب تأملك على عملك الحقيقي. سطران يكفيان." />
          </label>
          <small className="muted">التأمل يمنحك {countAr(POINTS.reflection, 'نقطة إضافية', 'نقطتين إضافيتين', 'نقاط إضافية', 'نقطة إضافية')}، ويبقى بينك وبين مستشارك.</small>
          <label>
            <span className="reflect-q"><b>أين ستطبقه؟</b>موقف من عملك وما ستفعله فيه</span>
            <input className="input" value={apply} onChange={(e) => setApply(e.target.value)} maxLength={1000}
              placeholder="مثال: أبدأ اجتماع الأحد بسؤال عن الأثر" />
          </label>
          <small className="muted">جوابك مع التأمل يضيف {countAr(POINTS.reflectionApplied, 'نقطة', 'نقطتين', 'نقاط', 'نقطة')}.</small>
        </div>
      )}

      {error && <div className="alert err" role="alert">{error}</div>}
      {result ? (
        <div className={`review-out${result.gained ? ' win' : ''}`} role="status">
          <b>{result.score} من {result.total}</b>
          <span>{result.gained ? `+${result.gained} نقطة أضيفت إلى رصيدك` : 'المحاولة الأولى هي التي تُحتسب، وهذه للتعلم.'}</span>
        </div>
      ) : (
        <div className="rv-go">
          {last
            ? <button className="br-bt" disabled={busy || (n > 0 && !ready)} onClick={submit}>{busy ? 'لحظة…' : data.done ? 'أعد الاختبار وحدّث تأملك' : 'أتممت الباب'}</button>
            : <button type="button" className="br-bt" disabled={answers[step] === null} onClick={() => to(step + 1)}>{step + 1 < n ? 'السؤال التالي' : 'إلى التأمل'}</button>}
          {step < n && answers[step] === null ? <small>اختر جوابًا لتكمل</small> : last && !data.done && <small>حتى {potential} نقطة</small>}
          {step > 0 && <button type="button" className="br-lk" onClick={() => to(step - 1)}>السابق</button>}
        </div>
      )}
      {/* ما حُفظ يبقى مقروءًا بلا إعادة الاختبار: في باب أتمه، وبعد الإرسال. وما عدّله ولم يرسله لا يظهر هنا */}
      {(result || !thinking) && (data.done?.reflection || data.done?.apply) && (
        <div className="rv-kept">
          {data.done.reflection && <p><b>تأملك</b>{data.done.reflection}</p>}
          {data.done.apply && <p><b>أين ستطبقه</b>{data.done.apply}</p>}
        </div>
      )}
      </div>
    </section>
  );
}

// صفحتان مفتوحتان حيث تتسع الشاشة لهما عرضًا وارتفاعًا، وإلا فتمرير متصل
const WIDE = '(min-width: 1080px) and (min-height: 620px)';
function useMedia(query) {
  const [on, setOn] = useState(() => typeof matchMedia === 'function' && matchMedia(query).matches);
  useEffect(() => {
    if (typeof matchMedia !== 'function') return undefined;
    const m = matchMedia(query);
    const f = () => setOn(m.matches);
    m.addEventListener?.('change', f);
    return () => m.removeEventListener?.('change', f);
  }, [query]);
  return on;
}

// الهاتف: الصورة وموضعه قبل تبويبات الأطر، والحاسوب كتاب مفتوح تقابل فيه الصورةُ المحتويات
const PHONE = '(max-width: 759px)';

// الباب مكتمل بتعريف الرحلة نفسه: قراءة فعلية ثم الاختبار (complete من الخادم). خادم أقدم لا يرسله فيُعدّ بالاختبار كما كان
const complete = (c) => (c.complete ?? !!c.done);

// target: إحالة من فصل في وثيقة المبادرة { dimension, chapter_key, look_for, from }: يُفتح الباب نفسه وفوقه ما يُبحث عنه فيه وطريق العودة
// ترتيب أطر الكتاب من بطاقة المسار (إطار الأولوية أولًا)، وبلا بطاقة ترتيب الأطر المعتاد
export const orderedDims = (card) => (card?.order?.length ? card.order.map((k) => DIMENSIONS.find((d) => d.key === k)).filter(Boolean) : DIMENSIONS);
const DEPTH_AR = { beginner: 'تعريف مبسط', intermediate: 'تعريف أوسع بمثال', advanced: 'تعريف متخصص بمعياره' };
// مسرد الإطار بعمق مستوى المشارك فيه (slices.json عبر trackManifest): التأسيسي مبسط، والمتوسط بمثال، والاحترافي بالمعيار
export function TermsBlock({ card, dimension }) {
  const f = card?.frameworks?.[dimension];
  if (!f?.terms?.length) return null;
  return (
    <section className="hb-terms" aria-label="مصطلحات الإطار بمستواك">
      <h3>مصطلحات {dimOf(dimension).title} بمستواك <small className="muted">· {DEPTH_AR[f.level]}</small></h3>
      <dl>
        {f.terms.map((t) => <div key={t.term}><dt>{t.term} <small dir="ltr" lang="en" className="muted">{t.en}</small></dt><dd>{t.def}</dd></div>)}
      </dl>
    </section>
  );
}

// حماية صفحة الكتاب، للكتاب ولصفحة الأداة (ToolReader.jsx) معًا: حجب عند فقدان التركيز ومفاتيح التصوير والطباعة والحفظ،
// ومنع النسخ والسحب والقائمة السياقية، وbody.protected يمنع التحديد والطباعة (styles.css @media print)
export function useBookProtection(setShield) {
  useEffect(() => {
    const hide = () => setShield(true);
    const show = () => setShield(false);
    const onVis = () => (document.hidden ? hide() : show());
    const onKey = (e) => {
      const k = e.key?.toLowerCase();
      const combo = (e.ctrlKey || e.metaKey) && ['p', 's', 'c', 'a'].includes(k) && !e.target.closest?.('textarea, input');
      const mac = e.metaKey && e.shiftKey && ['3', '4', '5', 's'].includes(k);
      if (k === 'printscreen' || combo || mac) {
        e.preventDefault();
        hide();
        try { navigator.clipboard?.writeText(''); } catch { /* */ }
        setTimeout(show, 1500);
      }
    };
    window.addEventListener('blur', hide);
    window.addEventListener('focus', show);
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('keyup', onKey, true);
    const block = (e) => { if (!e.target.closest?.('textarea, input')) e.preventDefault(); };
    document.addEventListener('contextmenu', block);
    document.addEventListener('dragstart', block);
    document.addEventListener('copy', block);
    document.body.classList.add('protected');
    return () => {
      window.removeEventListener('blur', hide);
      window.removeEventListener('focus', show);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('keyup', onKey, true);
      document.removeEventListener('contextmenu', block);
      document.removeEventListener('dragstart', block);
      document.removeEventListener('copy', block);
      document.body.classList.remove('protected');
    };
  }, [setShield]);
}

// صفحة أداة من الحقل (target.tool_id، تصور استقبال الأدوات v2، T3): تُقرأ بنص الكتاب نفسه وعلامته المائية في ToolReader،
// والكتاب بفهرسه وقراءته المحتسبة لا يُحمَّل لها
// «تابع القراءة»: موضعه على هذا الجهاز أو آخر باب فتحه ما لم يتمه، وإلا أول باب بعده لم يُتم، وإلا أول ما لم يُتم
function resumeOf(list, prefs) {
  const at = list.findIndex((c) => c.id === (prefs.pos?.id || lastRead.get()?.id));
  const kept = at >= 0 && !complete(list[at]) ? list[at] : null;
  return { kept, resume: kept || list.slice(at + 1).find((c) => !complete(c)) || list.find((c) => !complete(c)) || list[Math.max(at, 0)] };
}

export default function Handbook(props) {
  return props.target?.tool_id ? <ToolReader me={props.me} target={props.target} onReturn={props.onReturn} onBack={props.onBack} /> : <HandbookBook {...props} />;
}

function HandbookBook({ me, lab, onLab, onBack, target = null, onReturn = null, onCapstone = null }) {
  const [toc, setToc] = useState(null);
  // إحالة إلى نموذج بعينه (زر «افتح النموذج» في رحلتي): تبويب النماذج مفتوحًا عليه
  const modelKey = target?.model_key || null;
  const [tab, setTab] = useState(modelKey ? 'models' : 'read');
  const [error, setError] = useState('');
  const [current, setCurrent] = useState(null);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [shield, setShield] = useState(false);
  const [toast, setToast] = useState('');
  const [reading, setReading] = useState(null);
  const [attempt, setAttempt] = useState(0);   // «حاول مرة أخرى» بعد فشل تحميل باب: يعيد الطلب ولو لم يتغير الباب
  const [copyOpen, setCopyOpen] = useState(false); // شاشة «نسختك من الكتاب»
  const [toolOpen, setToolOpen] = useState(null); // أداة من ملحق الأدوات مفتوحة في القارئ (T4)
  const [seek, setSeek] = useState(null);       // الإحالة الواردة من وثيقة المبادرة، ومعها هل الباب في كتاب المشارك
  const textRef = useRef(null);
  const [ended, setEnded] = useState(false);      // ختام الباب في الكتاب المفتوح: بعد آخر صفحة منه
  const [part, setPart] = useState(null);         // الجزء المعروض في الفهرس، وافتراضيه جزء موضعه
  const [appendix, setAppendix] = useState(false);
  const [panel, setPanel] = useState(null);       // البحث والعلامات وشكل النص: لوحة واحدة
  const spread = useMedia(WIDE);
  const phone = useMedia(PHONE);
  // التفضيلات والموضع والعلامات على جهاز صاحبها وحده، بمفتاح لكل مشارك
  const shelf = useMemo(() => bookShelf(readerKey({ kind: 'participant', email: me.participant.id })), [me.participant.id]);
  const [prefs, setPrefs] = useState(() => cleanPrefs(shelf.get()));
  const keep = useCallback((patch) => setPrefs((p) => { const n = cleanPrefs({ ...p, ...(typeof patch === 'function' ? patch(p) : patch) }); shelf.set(n); return n; }), [shelf]);
  const [spot, setSpot] = useState('');           // القسم المفتوح الآن
  const line = useRef(null);                      // خط التقدم في الباب تحت الشريط الثابت
  // الكتاب التفاعلي: التمييز والملاحظات والأسئلة (book-notes.js). notes.items فارغة null قبل جدولها، فلا تظهر أدواتها
  const notes = useBookNotes();
  const box = useRef(null);
  const [pick, setPick] = useState(null);         // المقطع المختار { a, dragging, focus }
  const [sheet, setSheet] = useState(null);       // ورقة الملاحظة أو السؤال { kind, id?, a? }
  const [noteId, setNoteId] = useState(null);     // المفتوح في «ملاحظاتي»
  const goNote = useRef(null);                    // ملاحظة يُفتح موضعها بعد وصول الباب
  const onPick = useCallback((a, o = {}) => { setPick(a && { a, ...o }); if (!o.dragging) setSheet(null); }, []);
  const itemsRef = useRef([]);
  itemsRef.current = notes.items || [];
  const onNote = useCallback((nid) => {
    const x = itemsRef.current.find((i) => i.id === nid);
    if (!x) return;
    setSheet(null);
    // التمييز وحده بلا كتابة: أدواته بجانبه، ومنها «أزل التمييز»
    if (x.kind === 'mark') setPick({ a: x }); else { setPick(null); setSheet({ kind: x.kind, id: x.id }); }
  }, []);
  const leave = useCallback(() => { setPick(null); setSheet(null); }, []);
  useEffect(leave, [current, tab, leave]);
  const land = useRef(null);                      // قسم يُهبط عليه عند فتح الباب: من البحث أو علامة أو «تابع القراءة»
  // حين يصير الباب «مقروءًا» تتحدث القائمة الجانبية فورًا، فلا تقول «بقيت القراءة» والرأس يقول «قراءة مكتملة» (U1)
  const readRef = useRef(null);
  const onVerdict = useCallback((v) => {
    setReading(v);
    if (v?.state === 'read' && readRef.current !== 'read') loadTocRef.current?.(false);
    readRef.current = v?.state || null;
  }, []);
  const loadTocRef = useRef(null);
  useReadingTracker(tab === 'read' && data && data.chapter.id === current ? current : null, textRef, shield || loading || ended || !!panel || !!sheet, spread, onVerdict);

  const loadToc = useCallback(async (first) => {
    const r = await call('handbook.toc');
    if (!r.success) return setError(r.message);
    setToc(r);
    // من خطوة السبرنت: الباب الذي حددته الرحلة بين أبواب ذلك السبرنت، لا آخر ما فُتح في الكتاب
    const mine = first && target?.via === 'sprint' ? r.chapters.find((c) => String(c.id) === target.start) : null;
    if (mine) { setTab('read'); setCurrent(mine.id); return; }
    const hit = first && target && !target.model_key ? r.chapters.find((c) => c.dimension === target.dimension && c.chapter_key === target.chapter_key) : null;
    if (first && target && !target.model_key && target.via !== 'sprint') setSeek({ ...target, found: !!hit, title: hit?.title || null });
    if (hit) { setTab('read'); setCurrent(hit.id); return; }
    if (first) setCurrent(COVER);
  }, [target]);
  loadTocRef.current = loadToc;
  const retry = () => { setError(''); loadToc(true); };
  useEffect(() => { loadToc(true); }, [loadToc]);
  // فتح باب أضافه مسار جديد يعلّمه مرئيًا على القاعدة (track-history.ts)، فلا يبقى الوسم بعد قراءته
  const freshId = current !== COVER && (toc?.chapters || []).find((c) => c.id === current && c.new)?.id;
  useEffect(() => { if (freshId) call('track.seen', { kind: 'handbook', keys: [String(freshId)] }).catch(() => {}); }, [freshId]);

  useEffect(() => {
    setEnded(false); setSpot('');
    // المحتويات والكتاب المفتوح يبدآن من أعلى الصفحة وشريطها ظاهر، أيًا كان ما وصل إليه التمرير قبلهما
    if (current && (current === COVER || spread) && tab === 'read') window.scrollTo({ top: 0 });
    if (!current || current === COVER || tab !== 'read') return;
    (async () => {
      setLoading(true);
      const r = await call('handbook.chapter', { id: current });
      setLoading(false);
      // الفشل لا يُبقي الباب السابق ونصه واختباره تحت عنوان الباب الجديد
      if (!r.success) { setData(null); setReading(null); return setError(r.message); }
      setError('');
      setData(r);
      setReading(r.reading || null);
      readRef.current = r.reading?.state || null;
      lastRead.set({ id: current, title: r.chapter.title });
    })();
  }, [current, tab, attempt]);

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(''), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  // موضعه يُحفظ وهو يقرأ، باسم القسم لا برقم الصفحة
  const onSpot = useCallback((section, part = 0) => {
    line.current?.style.setProperty('--br-at', String(part));
    if (!data || data.chapter.id !== current) return;
    setSpot(section);
    keep((p) => (p.pos?.id === data.chapter.id && p.pos.section === section ? {} : { pos: { id: data.chapter.id, section } }));
  }, [data, current, keep]);
  const body = useMemo(() => (data ? bookText(data.chapter.md) : null), [data]);
  const stamp = useMemo(() => (data ? `${data.watermark} · ${new Date().toLocaleDateString('en-CA')}` : ''), [data]);

  useBookProtection(setShield);
  // نص المكتبة المفتوح { id, section }: طبقة في سجل المتصفح، فزر الرجوع يعيد إلى المكتبة لا خارج الكتاب
  const [libAt, setLibAt] = useState(null);
  useHistoryLayer('lib', libAt?.id || null, (id) => { if (id) { setTab('lib'); setLibAt((x) => (x?.id === id ? x : { id, section: prefs.lib?.id === id ? prefs.lib.section : '' })); } else setLibAt(null); });
  // اللسان المختار ظاهر دائمًا في صف الألسنة على الهاتف: عند ظهور الصف (والمكتبة تُحمَّل عند الطلب) وعند تغيّر الاختيار
  // والمكتبة تعيد بناء الصف عند الدخول إليها والخروج منها، فتركيز لوحة المفاتيح يعود إلى اللسان المختار
  const rowEl = useRef(null), held = useRef(false);
  const tabRow = useCallback((row) => {
    if (!row) { held.current = held.current || !!rowEl.current?.contains(document.activeElement); rowEl.current = null; return; }
    rowEl.current = row;
    const on = row.querySelector('[aria-selected="true"]');
    if (held.current) { held.current = false; on?.focus({ preventScroll: true }); }
    if (on && row.scrollWidth > row.clientWidth) { const a = on.getBoundingClientRect(), b = row.getBoundingClientRect(); row.scrollLeft += (a.left + a.right - b.left - b.right) / 2; }
  }, [tab, part, appendix]);   // يُعاد حين يتغير المختار
  const mine = useMemo(() => (notes.items && data ? notes.items.filter((x) => String(x.chapter) === String(data.chapter.id)) : null), [notes.items, data]);
  // «افتح موضعه في الكتاب» بعد وصول الباب وهبوطه
  useEffect(() => {
    const x = goNote.current;
    if (!x || !data || data.chapter.id !== current || String(x.chapter) !== String(current) || !mine) return undefined;
    goNote.current = null;
    const t = setTimeout(() => { if (!textRef.current?.find(x)) setToast(BOOK_NOTES_AR.lost); else if (x.kind !== 'mark') setSheet({ kind: x.kind, id: x.id }); }, 420);
    return () => clearTimeout(t);
  }, [data, current, mine]);
  // رابط البريد «اقرأ الجواب»: سؤاله مفتوحًا في «ملاحظاتي»
  const asked = useRef(useAddressOnce(askedNote, dropAskedNote));
  useEffect(() => { if (asked.current && notes.items) { if (notes.items.some((x) => x.id === asked.current)) { setNoteId(asked.current); setTab('notes'); } asked.current = null; } }, [notes.items]);

  // «استشارة» (ConsultLauncher): الباب المفتوح سياق شريحة «عن:»، يراه المشارك في نص طلبه ويعدّله، ولا يُرسل منه شيء
  // وعلى غلاف الكتاب الباب الذي يدعوه إلى متابعته، ومن لم يبدأ بعد سياقه «كتابي»
  const next = resumeOf(toc?.chapters || [], prefs);
  const begun = !!next.kept || (toc?.chapters || []).some(complete);
  const spotCh = tab === 'read' ? (current === COVER ? begun && next.resume : data?.chapter) : null;
  useConsultSpot(spotCh?.title ? { view: 'handbook', kind: 'chapter', id: spotCh.id, title: spotCh.title, dimension: spotCh.dimension,
    n: (toc?.chapters || []).filter((x) => x.dimension === spotCh.dimension).findIndex((x) => x.id === spotCh.id) + 1 || undefined } : null);
  const consultOn = useConsultReady();

  // أداة من ملحق الأدوات: صفحتها بحماية الكتاب نفسها، و«عد» إلى الكتاب
  if (toolOpen) return <ToolReader me={me} target={{ tool_id: toolOpen, via: 'book', anchor: 'what' }} onReturn={() => setToolOpen(null)} />;
  if (error && !toc) {
    return <div className="page narrow"><div className="alert err" role="alert">{error}</div><div className="row" style={{ marginTop: 14 }}><button className="btn sm" onClick={retry}>حاول مرة أخرى</button><button className="btn ghost sm" onClick={onBack}>→ رحلتي</button></div></div>;
  }
  if (!toc) return <BookSkeleton />;

  const list = toc.chapters;
  const idx = list.findIndex((c) => c.id === current);
  const doneN = list.filter(complete).length;
  const open = (id, section = '') => {
    // من صفحة الختام: المتن مخفي ولا موضع لأقسامه حتى يظهر، فيُظهر أولًا ثم يُهبط على القسم
    flushSync(() => { setPanel(null); setTab('read'); setEnded(false); });
    if (id === current && data) { textRef.current?.goto(section); return; }
    land.current = section; setCurrent(id);
  };
  const go = (d) => { const n = list[idx + d]; if (n) { land.current = ''; setCurrent(n.id); } };
  // أبواب السبرنت الذي جاء منه: التالي منها ما لم يتمه، وبعد آخرها العودة إلى الرحلة
  const ofSprint = target?.via === 'sprint' ? list.filter((c) => target.ids.includes(String(c.id))) : [];
  const inSprint = ofSprint.some((c) => c.id === current);
  // إلى الأمام من موضعه ثم من أولها: من أجّل اختبار باب لا يعود إليه قبل أن يمر بالبقية
  const at = ofSprint.findIndex((c) => c.id === current);
  const nextMine = inSprint ? [...ofSprint.slice(at + 1), ...ofSprint.slice(0, at)].find((c) => !complete(c)) : null;
  const pts = toc.points || { total: 0, rank: { title: 'مستكشف', next: null } };
  // الأبواب المطلوبة في رحلتك من نشاط القراءة نفسه (readingStatus على الخادم، يصل في me.journey)، فتُعلَّم في القائمة
  // بأسمائها (تقييم سفراء U3) ولا يُحسب تعريف ثانٍ لها هنا
  const requiredIds = new Set((me?.journey || []).flatMap((st) => (st.items || []).filter((it) => it.activity?.type === 'reading').flatMap((it) => (it.activity.chapters || []).filter((x) => !x.kept).map((x) => String(x.id)))));
  const numInPart = (c) => list.filter((x) => x.dimension === c.dimension).findIndex((x) => x.id === c.id) + 1;
  const onPoints = (r) => {
    if (r.gained) setToast(`+${r.gained} نقطة`);
    loadToc(false);
  };
  const chapterLab = data && (lab || []).filter((it) => it.dimension === data.chapter.dimension && it.chapter_key === data.chapter.chapter_key);
  // نسخته PDF: شاشة تجهيزها وتنزيلها (BookCopy.jsx)
  const parts = DIMENSIONS.map((d) => ({ key: d.key, roman: ROMAN[d.key], label: `${PART[d.key]} · ${d.short}`, title: d.title, short: d.short }));
  if (copyOpen) return <BookCopy parts={parts} chapters={list} name={toc.name || me.participant.full_name} owner={me.participant.id} onBack={() => setCopyOpen(false)} />;

  // أدوات البيت أسفل صفحته، وما تفتحه يبدأ من رأسه
  const show = (t) => { setTab(t); window.scrollTo({ top: 0 }); };
  const openPlace = (x) => { goNote.current = x; land.current = x.section; setEnded(false); setTab('read'); setCurrent(x.chapter); };
  const notesBtn = !!notes.items && ((reading) => (
    <button type="button" className={reading ? (notes.fresh ? 'br-new' : 'br-x') : `br-lk${notes.fresh ? ' br-gold' : ''}`} onClick={() => { setNoteId(null); show('notes'); }}>
      {reading && <Ic d="M6 4h12v10l-6 6H6zM18 14h-6v6" />}<span>{BOOK_NOTES_AR.title}{notes.fresh ? `، ${BOOK_NOTES_AR.state.new}` : ''}</span>{!reading && !notes.fresh && notes.items.length > 0 && <em>{notes.items.length}</em>}
    </button>
  ));
  const { kept, resume } = resumeOf(list, prefs);
  const partKey = part || resume?.dimension || DIMENSIONS[0].key;
  const partList = list.filter((c) => c.dimension === partKey);
  const chapterNo = (c) => `الباب ${numInPart(c)}`;
  const marks = prefs.marks.filter((m) => list.some((c) => c.id === m.id));
  const here = data && current === data.chapter.id ? { id: current, section: spot } : null;
  const marked = !!here && isMarked(prefs.marks, here);
  const stateOf = (c) => (c.id === kept?.id ? 'توقفت هنا' : complete(c) ? 'أتممته' : c.done ? 'بقيت القراءة' : c.reading?.state === 'read' ? 'بقي الاختبار' : '');
  const consult = consultOn ? <button type="button" className="br-lk" aria-haspopup="dialog" data-consult-entry="handbook" onClick={() => openConsult()}>{CONSULT_TEXT.entry.button}</button> : <GuidanceButton guidance={me.guidance} context="handbook" chapterId={tab === 'read' && data?.chapter?.id ? data.chapter.id : null} note={tab === 'read' && data?.chapter?.title ? `في باب «${data.chapter.title}»: ` : ''} dimension={tab === 'read' && data?.chapter?.dimension ? data.chapter.dimension : ''} />;
  const spine = (
    <ol className="br-spine" aria-label={`أتممت ${doneN} من ${list.length} بابًا`}>
      {orderedDims(toc.card).map((d) => (
        <li key={d.key}>{list.filter((c) => c.dimension === d.key).map((c) => <i key={c.id} className={c.id === (current === COVER ? kept?.id : current) ? 'on' : complete(c) ? 'd' : ''} />)}</li>
      ))}
    </ol>
  );
  const reading_ = tab === 'read' && current !== COVER;

  const tabs = !reading_ && tab !== 'notes' && (
    <div className="br-tabs" role="tablist" ref={tabRow} aria-label="أقسام الكتاب">
      {orderedDims(toc.card).filter((d) => list.some((c) => c.dimension === d.key)).map((d) => (
        <button key={d.key} type="button" role="tab" aria-selected={tab === 'read' && !appendix && partKey === d.key} onClick={() => { setTab('read'); setAppendix(false); setPart(d.key); }}>{d.title}</button>
      ))}
      <button type="button" role="tab" aria-selected={tab === 'models'} onClick={() => show('models')}>النماذج التعليمية{toc.models?.total ? <em> {toc.models.submitted} من {toc.models.total}</em> : null}</button>
      <button type="button" role="tab" aria-selected={tab === 'lib'} onClick={() => show('lib')}>المكتبة</button>
      {/* ملحق الأدوات (تصور استقبال الأدوات v2، T4): للدفعات المفعّل لها par_tools_book وحدها، والخادم يرسله فارغًا لغيرها */}
      {(toc.tool_pages || []).length > 0 && <button type="button" role="tab" aria-selected={tab === 'read' && appendix} onClick={() => { setTab('read'); setAppendix(true); }}>ملحق الأدوات</button>}
    </div>
  );
  const art = (
    <section className="br-art" style={{ backgroundImage: `url("${kept ? chapterImage(kept.id) || partImage(kept.dimension) : coverImage}")` }}>
      {resume && (
        <div className="br-cap">
          <small>{kept ? `توقفت عند ${chapterNo(kept)}${prefs.pos?.id === kept.id && prefs.pos.section ? `، قسم ${sectionLabel(prefs.pos.section)}` : ''}` : doneN ? `التالي ${chapterNo(resume)}` : `نبدأ من ${chapterNo(resume)}`}</small>
          <h2>{resume.title}</h2>
          <button type="button" className="br-bt br-go" onClick={() => open(resume.id, prefs.pos?.id === resume.id ? prefs.pos.section : '')}>{kept ? 'تابع القراءة' : 'ابدأ القراءة'}</button>
        </div>
      )}
    </section>
  );
  const heads = body?.keys || [];
  const sec = Math.max(0, heads.indexOf(spot));   // قبل أول عنوان يُعدّ القارئ في القسم الأول
  const markHere = () => { keep((p) => ({ marks: toggleMark(p.marks, here) })); setToast(marked ? 'أزيلت العلامة' : 'وُضعت علامة هنا'); };
  const terms = (data && toc.card?.frameworks?.[data.chapter.dimension]?.terms?.length) || 0;
  const chapterDone = !!list[idx] && complete(list[idx]);

  const head = (
    <header className="book-hero br-hd">
      <h1>{TERMS.handbook}</h1>
      <button type="button" className="br-lk br-out" onClick={onBack}>→ رحلتي</button>
    </header>
  );
  if (tab === 'lib') {
    return (
      <React.Suspense fallback={<div className="page book br">{head}{tabs}<BookSkeleton /></div>}>
        <Library {...{ toc, me, phone, spread, prefs, keep, shield, tabs, head }} open={libAt} onOpen={setLibAt} consult={consult}
          stamp={`${toc.name || me.participant.full_name} · ${new Date().toLocaleDateString('en-CA')}`} />
      </React.Suspense>
    );
  }

  return (
    <div className={`page book br${reading_ ? ' br-r' : ''}`}>
      {tab === 'notes' && notes.items && <MyNotes api={notes} chapters={list} name={toc.name || me.participant.full_name} picked={noteId} onPicked={setNoteId} onOpen={openPlace} onBack={() => setTab('read')} say={setToast} />}
      {!reading_ && tab !== 'notes' && head}
      {phone && tab === 'read' && !reading_ && !appendix && art}
      {tabs}

      {tab === 'models' && <div className="br-in"><Models name={toc.name || me.participant.full_name} owner={me.participant.id} onPoints={onPoints} openKey={modelKey} onCapstone={onCapstone} /></div>}
      {tab === 'wins' && <div className="br-in"><button type="button" className="br-lk br-ink" onClick={() => setTab('read')}>→ عد إلى الكتاب</button><Wins /></div>}

      {tab === 'read' && seek && (
        <div className={`br-seek${seek.found ? '' : ' miss'}`} role="status" data-seek={seek.found ? 'found' : 'missing'}>
          <div className="grow">
            {seek.found
              ? (seek.look_for ? <b>اقرأ في هذا الباب قسم «{seek.look_for}»</b> : <b>اقرأ هذا الباب</b>)
              : <b>{seek.via === 'guide' ? 'هذا الباب ليس في كتابك في مستواك الحالي.' : 'الباب الذي يشرح هذا الفصل ليس في كتابك في مستواك الحالي. اسأل خبيرًا من صفحة مبادرتك.'}</b>}
          </div>
          {onReturn && <button type="button" className="br-lk br-gold" onClick={onReturn}>{seek.via === 'guide' ? `عد إلى «${seek.from}»` : 'عد إلى وثيقتك'}</button>}
          <button type="button" className="br-lk" aria-label="إخفاء" onClick={() => setSeek(null)}>×</button>
        </div>
      )}

      {tab === 'read' && !reading_ && (
        <>
          <div className="br-bk br-home">
            {!phone && art}
            <nav className="br-toc" data-tour="handbook-toc" aria-label="فهرس الكتاب">
              {appendix ? (
                <div data-tools-appendix>
                  <h2>ملحق الأدوات</h2>
                  <ol>{toc.tool_pages.map((t, i) => <li key={t.id}><button type="button" className="toc-ch" data-tool-page={t.id} onClick={() => setToolOpen(t.id)}><b>{i + 1}</b><span>{t.title}</span></button></li>)}</ol>
                </div>
              ) : (
                <>
                  <h2>المحتويات<small>أتممت {partList.filter(complete).length} من {partList.length}</small></h2>
                  <ol>
                    {partList.map((c, i) => (
                      <li key={c.id}>
                        <button type="button" className={`toc-ch${complete(c) ? ' done' : ''}${c.id === kept?.id ? ' on' : ''}`} onClick={() => open(c.id, prefs.pos?.id === c.id ? prefs.pos.section : '')}
                          title={c.done && !complete(c) ? 'اختبرته، وبقيت القراءة ليكتمل الباب' : undefined}>
                          <b>{i + 1}</b><span>{c.title}</span><i aria-hidden="true" />
                          {/* وسم واحد في السطر، الأهم أولًا: حالته، ثم المطلوب، ثم الجديد */}
                          <em>{stateOf(c) || (requiredIds.has(String(c.id)) ? 'مطلوب في رحلتك' : c.new ? 'جديد في مستواك' : '')}</em>
                        </button>
                      </li>
                    ))}
                  </ol>
                </>
              )}
            </nav>
          </div>
          <div className="br-foot"><span>أتممت {doneN} من {countAr(list.length, 'باب', 'بابين', 'أبواب', 'بابًا')} في الكتاب كله</span>{spine}</div>
          <nav className="br-tools" aria-label="أدوات الكتاب">
            <button type="button" className="br-lk" onClick={() => setPanel('find')}>ابحث في الكتاب</button>
            {marks.length > 0 && <button type="button" className="br-lk" onClick={() => setPanel('marks')}>علاماتي <em>{marks.length}</em></button>}
            {notesBtn && notesBtn(false)}
            <button type="button" className="br-lk" onClick={() => setCopyOpen(true)}>{BOOK_FILE_AR.open}</button>
            <button type="button" className="br-lk" onClick={() => show('wins')} title={pts.rank.next ? `${pts.rank.title}. ${pts.rank.next.left} نقطة إلى ${pts.rank.next.title}` : pts.rank.title}>إنجازاتي <em>{countAr(pts.total, 'نقطة', 'نقطتان', 'نقاط', 'نقطة')}</em></button>
            {consult}
          </nav>
          <p className="br-own">نسخة شخصية مرخصة باسم <b>{toc.name || me.participant.full_name}</b>{toc.code ? <> · <span dir="ltr" className="nowrap">{toc.code}</span></> : ''}</p>
          <div className="br-help"><FirstOpen id="handbook" icon="book" title="كتابك على مستواك" me={{ chaptersRead: doneN }} lines={[
            'الأبواب مرتبة بمستواك في كل إطار، والكتاب يفتح لك الباب التالي منها.',
            'في نهاية كل باب اختبار قصير وسؤال تأمل يوثّقان قراءتك في رحلتك تلقائيًا.',
            'يحفظ الكتاب موضعك، فتعود إليه على هذا الجهاز من حيث توقفت.',
          ]} /></div>
        </>
      )}

      {reading_ && (
        <>
          <header className="br-bar">
            <button type="button" className="br-toc-go" onClick={() => setCurrent(COVER)}>→ المحتويات</button>
            <button type="button" className="br-x" onClick={() => setPanel('find')}><Ic d="M11 4.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM16 16l5 5" />ابحث</button>
            <h1 className="sr-only">{list[idx]?.title}</h1>
            <button type="button" className="br-now" aria-haspopup="dialog" aria-disabled={!here} onClick={() => here && setPanel('here')}><span>{sectionLabel(spot) || list[idx]?.title}</span></button>
            <button type="button" className="br-x" aria-pressed={marked} disabled={!here} onClick={markHere}><Ic d="M7 4h10v16l-5-4-5 4z" />{marked ? 'أزل العلامة' : 'ضع علامة'}</button>
            <button type="button" onClick={() => setPanel('text')} aria-label="شكل النص"><span className="br-aa" aria-hidden="true"><small>أ</small>أ</span></button>
            {notesBtn && notesBtn(true)}
            {consult}
            {!spread && <i ref={line} className="br-line" aria-hidden="true" />}
          </header>
          {error && <div className="br-err"><ErrorBox message={error} onRetry={() => { setError(''); setAttempt((n) => n + 1); }} /></div>}
          {loading && !data && <BookSkeleton />}
          {data && (
            <div ref={box} className={`br-bk br-open${spread ? ' br-two' : ''}${loading ? ' loading' : ''}`} hidden={spread && ended}>
              {marked && <span className="br-ribbon" aria-hidden="true" />}
              <BookText ref={textRef} id={data.chapter.id} label={data.chapter.title} html={body.html} keys={body.keys} prefs={prefs} spread={spread} shield={shield} watermark={stamp}
                notes={mine} pick={pick?.a || null} onPick={onPick} onNote={onNote} onTurn={leave}
                start={land.current || ''} seek={seek?.found && seek.title === data.chapter.title ? seek.look_for : ''} onSpot={onSpot}
                onMove={(d) => (d > 0 ? setEnded(true) : go(-1))}
                opening={(
                  <header className="br-op" style={{ backgroundImage: `url("${chapterImage(data.chapter.id) || partImage(data.chapter.dimension)}")` }}>
                    <small>{dimOf(data.chapter.dimension).title}، {idx >= 0 ? chapterNo(list[idx]) : ''}</small><h2>{data.chapter.title}</h2>{heads.length > 1 && <small>{countAr(heads.length, 'قسم', 'قسمان', 'أقسام', 'قسمًا')}</small>}
                  </header>
                )}
                foot={(pg) => <footer className="br-pg"><span>{pg.at + 1} من {pg.n}</span><ReadMeter v={reading} /></footer>} />
              {mine && <ChapterNotes api={notes} chapter={data.chapter} textRef={textRef} box={box} spread={spread} paper={prefs.theme} pick={pick} open={sheet} setPick={setPick} setOpen={setSheet} say={setToast} />}
              {spread && <><button type="button" className="br-turn r" aria-label="الصفحة السابقة" onClick={() => textRef.current?.turn(-1)}><Ic d="m9 5 7 7-7 7" /></button>
                <button type="button" className="br-turn l" aria-label="الصفحة التالية" onClick={() => textRef.current?.turn(1)}><Ic d="m15 5-7 7 7 7" /></button></>}
            </div>
          )}
          {data && !spread && <div className="br-meter"><ReadMeter v={reading} /></div>}
          {data && !loading && (!spread || ended) && (
            <div className="br-bk br-end">
              {spread && <button type="button" className="br-lk br-ink br-back" onClick={() => setEnded(false)}>→ عد إلى صفحات الباب</button>}
              <Review key={data.chapter.id} data={data} point={body.key} onDone={(r, done) => { setData((d) => (d?.chapter.id === data.chapter.id ? { ...d, done } : d)); onPoints(r); }} />
              {chapterLab?.length > 0 && <details className="br-more"><summary>جرّب في المختبر<small>{countAr(chapterLab.length, 'أداة', 'أداتان', 'أدوات', 'أداة')}</small></summary><ChapterLab items={chapterLab} onOpen={onLab} /></details>}
              {terms > 0 && <details className="br-more"><summary>مصطلحات هذا الباب<small>{countAr(terms, 'مصطلح', 'مصطلحان', 'مصطلحات', 'مصطلحًا')}</small></summary><TermsBlock card={toc.card} dimension={data.chapter.dimension} /></details>}
            </div>
          )}
          <div className="br-foot">
            <button type="button" className="br-lk" onClick={() => (idx <= 0 ? setCurrent(COVER) : go(-1))}>{idx <= 0 ? 'غلاف الكتاب' : <>السابق<span>{list[idx - 1].title}</span></>}</button>
            {spine}
            {inSprint && <button className="br-bt" data-testid="sprint-next-chapter" onClick={() => (nextMine ? open(nextMine.id) : onBack())}>{nextMine ? `التالي في «${target.from}»` : 'عد إلى رحلتي'}</button>}
            {!inSprint && idx < list.length - 1 && <button type="button" className={chapterDone ? 'br-bt br-nx' : 'br-lk br-nx'} aria-label={`الباب التالي: ${list[idx + 1].title}`} onClick={() => go(1)}>التالي<span>{list[idx + 1].title}</span></button>}
          </div>
        </>
      )}
      {panel && <BookPanel kind={panel} list={list} marks={marks} prefs={prefs} onPrefs={keep} onOpen={open} onClose={() => setPanel(null)}
        here={here && { id: current, at: sec, heads, marked, onMark: () => { markHere(); setPanel(null); }, onFind: () => setPanel('find'), onNotes: notes.items ? () => { setPanel(null); setNoteId(null); show('notes'); } : null }} />}
      {toast && <div className="toast pts-toast" role="status">{toast}</div>}
    </div>
  );
}
const Ic = ({ d }) => <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
