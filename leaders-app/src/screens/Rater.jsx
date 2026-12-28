// ════════════════════════════════════════════════════════════════
// تقدير المقيّم الخارجي: leaders.sunkvalue.com/rate?t=<الرمز>
// ════════════════════════════════════════════════════════════════
// صفحة مفتوحة بلا حساب، يصلها المدير أو الزميل من بريد الدعوة. لكل عبارة
// تقديران: الآن وقبل البرنامج، و"لا أستطيع الحكم" إن لم يرَ الموقف، ومن اختارها في «الآن» لا يُسأل عما قبله.
// دعوة ما قبل البرنامج (phase pre) تقدير واحد: الأشهر الثلاثة الأخيرة.
// تقييم 360، المرحلة 1: دليل قصير قبل البدء، وسؤال الصلة أولًا، والعبارات التي تشهدها مجموعته وحدها
// (الخادم يحجب المعكوسة)، والمكتوب ثلاثة أسئلة اختيارية في 360، وواحد لخانة المدير في قياس الأثر يرسله الخادم (open) ويقرؤه المستشار.
// تقييم 360، المرحلة 2 (phase f360): تقدير واحد لكل عبارة بمراسي السلم من الإعدادات، ووعد الإخفاء بحسب مجموعته
// (promise من الخادم: المدير باسم دوره، وغيره مجمّعًا)، والغرض تقرير تطويري لا قياس الأثر.
// المرحلة 4ج من «شكل يناسب كل صفحة»: سؤال في كل شاشة. ترتيبه: الصلة، ثم العبارات، ثم الأسئلة المكتوبة، ثم الختام.
import React, { useEffect, useRef, useState } from 'react';
import { call } from '../api.js';
import { dimOf } from '../labels.js';
import { CONTACT_FREQ_AR, countAr, FEEDBACK_OPEN_AR, FEEDBACK_OPEN_MAX, LEGAL_PATH } from '../../../supabase/functions/leaders-api/labels.js';
import { RATER_SEES_AR } from '../../../supabase/functions/leaders-api/confidentiality-copy.js';
import { linkToken } from '../link-token.js';
import { clearDraft, firstMissing, leftHintAr, loadDraft, onlyKnown, saveDraft } from '../form-guide.js';
import { ADVANCE_MS, AnswerRows, Choices, QuizHead } from '../Choices.jsx';
import { Row, RowLink, StepHead } from '../step.jsx';
import { ErrorBox } from '../ui.jsx';

// اتفاق التعلم (المرحلة 3): السلوكان اللذان اختارهما المشارك، سياقًا لمدير قياس الأثر قبل البرنامج وبعده. الخادم يرسلهما له وحده
// (behaviorsFor)، ولا سؤال جديد عنهما: يُقدَّر بالعبارات نفسها
function Behaviors({ data, pre }) {
  return (
    <div className="stp-now" data-testid="rater-behaviors">
      <p>{pre ? `اختار ${data.participant} سلوكين يعمل عليهما في البرنامج، وتقديرك الآن ثم بعده يقيس تغيرهما:` : `اختار ${data.participant} سلوكين عمل عليهما في البرنامج، فانتبه لهما وأنت تقدّر تغير ممارسته:`}</p>
      <ul>{data.behaviors.map((l, i) => <li key={i}>{l}</li>)}</ul>
      <p className="muted">لا سؤال إضافي عنهما: قدّر العبارات كما هي.</p>
    </div>
  );
}

const OPEN_360 = Object.entries(FEEDBACK_OPEN_AR).map(([k, label], i) => ({ k, label, hint: i ? '' : 'اذكر موقفًا محددًا: «في اجتماع المراجعة يوم الأحد لخّص المواقف فهدأ النقاش» أنفع له من «ممتاز».' }));
// «لا أستطيع الحكم» يعلّمها الخادم (na)، وخادم أسبق لا يعلّمها فيُسأل عن التقديرين كما يشترط
const cannot = (q, k) => !!q.options.find((o) => o.k === k)?.na;
// نقر مزدوج نقل الشاشة: نقرته الثانية تقع على ما حلّ مكان الزر، ومنه رابط الخصوصية، فتُبتلع أيًا كان موضعها
const swallowSecond = () => {
  const stop = (e) => { if (e.detail > 1) { e.preventDefault(); e.stopPropagation(); } };
  document.addEventListener('click', stop, true);
  setTimeout(() => document.removeEventListener('click', stop, true), 600);
};
// تعذّر الوصول إلى الخادم: الرابط سليم والمسودة باقية، فيُعاد الطلب
const unreached = (r) => !!r && !r.success && (r.code === 'network' || r.code === 'busy');

export default function Rater() {
  const [t] = useState(() => linkToken());
  // مسودة ما أجاب عنه إن أغلق الصفحة قبل الإرسال (مراجعة قابلية الاستخدام 2026-11، مبدأ منع الخطأ)
  const [draft] = useState(() => loadDraft(t));
  const [data, setData] = useState(null);
  const [started, setStarted] = useState(!!draft);
  const [answers, setAnswers] = useState(() => draft?.answers || {});
  const [contact, setContact] = useState(() => draft?.contact || '');
  const [open, setOpen] = useState(() => draft?.open || {});
  // الشاشة: intro، أو contact، أو q:<العبارة>، أو o:<السؤال المكتوب>، أو review. لا تُحفظ في المسودة: تُحسب من أول ما لم يُجب عنه
  const [at, setAt] = useState('intro');
  const [seen, setSeen] = useState(false);     // بلغ الختام: تعديل إجابة يعيده إليه
  const [nowOpen, setNowOpen] = useState(false);
  const [land, setLand] = useState(null);
  const [hint, setHint] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const timer = useRef(null);
  const title = useRef(null);
  const pair = useRef(null);

  const load = () => call('rater.get', { t }).then(setData);
  useEffect(() => { load(); return () => clearTimeout(timer.current); }, [t]);
  useEffect(() => { if (started && !done) saveDraft(t, { answers, contact, open }); }, [t, started, done, answers, contact, open]);
  // تُمسح بعد الإرسال، وحين يرد الخادم بأن الرابط غير صالح أو منتهٍ (لا أسئلة ولا إيقاف مؤقت)، لا حين يتعذر الوصول إليه
  useEffect(() => { if (done || data?.done || (data && !unreached(data) && !data.paused && !Array.isArray(data.questions))) clearDraft(t); }, [t, done, data]);
  // الشاشة الجديدة من أعلاها، والتركيز على عنوانها فيقرؤه قارئ الشاشة
  useEffect(() => { setNowOpen(false); if (at !== 'intro') { window.scrollTo({ top: 0 }); title.current?.focus({ preventScroll: true }); } }, [at]);
  useEffect(() => { if (done) title.current?.focus(); }, [done]);
  useEffect(() => { if (land) pair.current?.querySelector(land.at === 'now' ? '[data-pair="now"] [tabindex="0"]' : '[data-pair="before"]')?.focus(); }, [land]);

  if (!data) return <div className="center-load"><div className="spinner" /></div>;
  // تقدير متوقف مؤقتًا (رد f360_off بـ paused من الخادم): لا نموذج ولا خطأ، ورسالة صادقة بلا اسم الميزة، والرابط يعمل حين يُستأنف
  if (data.paused) {
    return (
      <div className="page stp quiz" data-testid="rater-paused">
        <StepHead main name="تقدير متوقف مؤقتًا" title={data.rater ? `أهلًا ${data.rater}` : 'شكرًا لك'} />
        <div className="stp-now">
          <p role="status">{data.message}</p>
          <p className="muted">احتفظ بهذه الرسالة: الرابط نفسه يعمل حين يُستأنف التقدير، ولا يضيع شيء مما سبق.</p>
        </div>
      </div>
    );
  }
  if (unreached(data)) return <div className="page stp quiz"><StepHead main title="لم تُفتح الصفحة" /><ErrorBox message={data.message} onRetry={() => { setData(null); load(); }} /></div>;
  if (!data.success) return <div className="page stp quiz"><StepHead main title="الرابط غير متاح" /><div className="alert err" role="alert">{data.message}</div></div>;
  const f360 = data.phase === 'f360';
  // خانة المدير: الخادم يرسل وعدها، ومستشار المشارك يقرأ إجاباتها
  const sees = data.promise || RATER_SEES_AR;
  if (done || data.done) {
    return (
      <div className="page stp quiz">
        <div className="stp-head"><h1 className="stp-title" ref={title} tabIndex={-1}>شكرًا لك</h1></div>
        <div className="stp-now">
          <p>{f360 ? 'وصل تقديرك، ويدخل في تقرير تطويري يناقشه مع مستشاره في جلسة توجيه.' : `وصل تقديرك، ويدخل في قياس أثر البرنامج. ${sees}`}</p>
          <p className="muted" data-next>لا مطلوب منك الآن، ويمكنك إغلاق هذه الصفحة.</p>
        </div>
      </div>
    );
  }

  // تقدير واحد قبل البرنامج وفي 360، وتقديران (الآن وقبل البرنامج) في تقدير الأثر البعدي وحده
  const pre = data.phase === 'pre' || f360;
  const name = f360 ? 'تقييم 360 للتطوير' : pre ? 'تقدير الممارسة قبل البرنامج' : 'تقدير تغير الممارسة';
  const qs = data.questions;
  const OPEN = f360 ? OPEN_360 : data.open || [];
  const wrote = (k) => !!open[k]?.trim();
  const both = (q, a) => !pre && a?.now != null && !cannot(q, a.now);   // يُسأل عما قبل البرنامج
  const complete = (q) => { const a = answers[q.id]; return a?.now != null && (!both(q, a) || a.before != null); };
  const left = qs.filter((q) => !complete(q)).length + (contact ? 0 : 1);
  const steps = ['contact', ...qs.map((q) => `q:${q.id}`), ...OPEN.map((o) => `o:${o.k}`), 'review'];
  const missing = () => { if (!contact) return 'contact'; const q = firstMissing(qs, complete); return q ? `q:${q.id}` : null; };
  const go = (to) => { clearTimeout(timer.current); if (to === 'review') setSeen(true); setAt(to); };
  const next = (from) => steps[steps.indexOf(from) + 1];
  const begin = () => { setStarted(true); go(missing() || (!OPEN.length || OPEN.some((o) => wrote(o.k)) ? 'review' : `o:${OPEN[0].k}`)); };
  const later = (fn) => { clearTimeout(timer.current); timer.current = setTimeout(fn, ADVANCE_MS); };
  const forward = () => { setHint(false); go(seen ? 'review' : next(at)); };

  // الدليل القصير قبل البدء (30 ثانية): ما يُقيَّم، و«لا أستطيع الحكم»، والوعد. ومن عاد إلى مسودته يراه أيضًا
  if (at === 'intro') {
    const said = qs.filter(complete).length + (contact ? 1 : 0);
    return (
      <div className="page stp quiz">
        <StepHead main name={name} title={`${data.rater ? `أهلًا ${data.rater}، ` : ''}${pre ? `كيف يمارس ${data.participant} عمله اليوم؟` : `كيف تغيّرت ممارسة ${data.participant}؟`}`} />
        <div className="stp-now">
          <p className="muted">بصفتك {data.relation || 'مقيّمًا'} لـ{data.participant}. يستغرق التقدير نحو {f360 ? 'عشر' : pre ? 'ثلاث' : 'خمس'} دقائق.</p>
          <p>قدّر ما رأيته فعلًا في الأشهر الثلاثة الأخيرة{pre ? '' : '، ثم كما كان قبل البرنامج'}، لا انطباعك العام عنه.{data.phase === 'pre' ? ' سنطلب التقدير نفسه بعد البرنامج للمقارنة.' : ''}</p>
          <p>اختر «لا أستطيع الحكم» إن لم تشهد الموقف، فهو أصدق من تقدير بالتخمين.</p>
          <p>{sees}</p>
        </div>
        {data.behaviors?.length > 0 && <Behaviors data={data} pre={pre} />}
        <div className="stp-do"><button type="button" className="btn gold" onClick={begin}>{started && said ? `تابع (${said} من ${qs.length + 1})` : 'ابدأ'}</button></div>
      </div>
    );
  }

  const who = <span className="quiz-who">{data.participant}</span>;
  const frac = steps.indexOf(at) / (steps.length - 1);
  const back = steps[steps.indexOf(at) - 1];
  const nav = (ready) => (
    <div className="quiz-nav">
      <button type="button" className="link small" disabled={!back} onClick={() => go(back)}>السابق</button>
      <span />
      {ready ? <button type="button" className="link small" onClick={forward}>التالي</button> : <span />}
    </div>
  );
  const said = hint && left > 0 && <p className="small muted" role="status" data-testid="rater-left-hint">{leftHintAr(left)}</p>;

  // سؤال الصلة أولًا: وزن لجودة التقدير لا للحساب، ويُسأل قبل العبارات فلا يتأثر بها
  if (at === 'contact') {
    return (
      <div className="page stp quiz" data-run="q">
        <QuizHead pos="قبل العبارات" end={who} frac={frac} />
        <h1 className="q-text" id="rt-contact" ref={title} tabIndex={-1}>كم مرة ترى عمله؟</h1>
        {said}
        <Choices labelledby="rt-contact" options={Object.entries(CONTACT_FREQ_AR).map(([k, label]) => ({ k, label }))} value={contact || null}
          onPick={(k) => { setContact(k); later(forward); }} />
        {nav(!!contact)}
      </div>
    );
  }

  if (at.startsWith('q:')) {
    const i = qs.findIndex((q) => `q:${q.id}` === at);
    const q = qs[i], a = answers[q.id] || {};
    const label = (k) => q.options.find((o) => o.k === k)?.label;
    // «الآن» يُطوى بعد اختياره ويبقى مقروءًا، فالحكم الرجعي مقارنة به. و«لا أستطيع الحكم» تكفي وحدها
    const folded = both(q, a) && !nowOpen;
    const pick = (k, v) => {
      const now = { ...a, [k]: v };
      if (!both(q, now)) delete now.before;
      setAnswers((all) => ({ ...all, [q.id]: now }));
      if (k === 'now' && !pre) setNowOpen(true);
      if (!both(q, now) || now.before != null) later(forward);
      else later(() => { setNowOpen(false); setLand({ at: 'before' }); });
    };
    return (
      <div className="page stp quiz" data-run="q">
        <QuizHead pos={`${i + 1} من ${qs.length}`} note={dimOf(q.dimension).title} end={who} frac={frac} />
        <div key={q.id} ref={pair}>
          <h1 className="q-text" id="rq-text" ref={title} tabIndex={-1}>{q.text}</h1>
          {i === 0 && <p className="q-help">اختر «لا أستطيع الحكم» إن لم تشهد الموقف.</p>}
          {said}
          {folded ? (
            <>
              <RowLink title={`الآن: ${label(a.now)}`} value="غيّر" onClick={() => { clearTimeout(timer.current); setNowOpen(true); setLand({ at: 'now' }); }} />
              <p className="retro-label" data-pair="before" tabIndex={-1}>وكيف كان <span id="rq-before">قبل البرنامج</span>؟</p>
              <Choices className="likert" labelledby="rq-text rq-before" options={q.options} value={a.before ?? null} onPick={(k) => pick('before', k)} />
            </>
          ) : (
            <div data-pair="now">
              <p className="retro-label" id="rq-now">{pre ? 'في الأشهر الثلاثة الأخيرة' : 'الآن'}</p>
              <Choices className="likert" labelledby="rq-text rq-now" options={q.options} value={a.now ?? null} onPick={(k) => pick('now', k)} />
              {both(q, a) && a.before != null && <p className="q-help">قبل البرنامج: {label(a.before)}</p>}
            </div>
          )}
        </div>
        {nav(complete(q))}
        {data.behaviors?.length > 0 && <Row id="behaviors" title="السلوكان اللذان اختارهما"><Behaviors data={data} pre={pre} /></Row>}
      </div>
    );
  }

  if (at.startsWith('o:')) {
    const n = OPEN.findIndex((o) => o.k === at.slice(2)), { k, label, hint: tip } = OPEN[n];
    // ونقرة ثانية بدأت في الشاشة السابقة لا تُحسب، فلا يُتخطى سؤال لم يره
    const move = (fn) => (e) => { if (e.detail > 1) return; swallowSecond(); fn(); };
    return (
      <div className="page stp quiz" data-run="open">
        <QuizHead pos={OPEN.length > 1 ? `سؤال ${n + 1} من ${OPEN.length}` : 'سؤال أخير'} note="اختياري" end={who} frac={frac} />
        <div key={k}>
          <h1 className="q-text" ref={title} tabIndex={-1}><label htmlFor="rt-open">{label}</label></h1>
          {tip && <p className="q-help">{tip}</p>}
          <textarea id="rt-open" className="input" rows={4} maxLength={FEEDBACK_OPEN_MAX} value={open[k] || ''} onChange={(e) => setOpen({ ...open, [k]: e.target.value })} />
          {n === 0 && data.promise && <p className="q-help">{data.promise}</p>}
        </div>
        <div className="stp-do"><button type="button" className={`btn ${wrote(k) ? 'gold' : 'ghost'}`} onClick={move(forward)}>{wrote(k) ? 'التالي' : 'تخطَّ'}</button></div>
        <div className="e-side"><button type="button" className="link" onClick={move(() => go(back))}>السابق</button></div>
      </div>
    );
  }

  const submit = async () => {
    if (busy) return;
    // الزر لا يُعطَّل صامتًا: يدل على أول ما بقي
    if (left > 0) { setHint(true); go(missing()); return; }
    setHint(false);
    setBusy(true); setError('');
    // مسودة من نسخة أسبق قد تحمل «قبل» بلا مقابل، أو نصًا لسؤال لم يُسأل هنا
    const clean = Object.fromEntries(qs.map((q) => { const a = answers[q.id]; return [q.id, both(q, a) ? a : { now: a.now }]; }));
    const res = await call('rater.submit', { t, answers: clean, contact_freq: contact, open: onlyKnown(open, OPEN.map((o) => o.k)) });
    setBusy(false);
    if (res.success) setDone(true); else if (res.paused) setData(res); else setError(res.message);
  };
  const value = (q) => {
    const a = answers[q.id] || {}, l = (k) => q.options.find((o) => o.k === k)?.label || 'لم تُجب';
    return !both(q, a) ? l(a.now) : `${l(a.now)}، وقبل البرنامج: ${l(a.before)}`;
  };
  return (
    <div className="page stp quiz" data-run="review">
      <QuizHead pos="الختام" end={who} frac={1} />
      <div className="stp-head"><h1 className="stp-title" ref={title} tabIndex={-1}>{left ? `بقي ${countAr(left, 'سؤال واحد', 'سؤالان', 'أسئلة', 'سؤالًا')}` : `أجبت عن ${countAr(qs.length, 'عبارة واحدة', 'عبارتين', 'عبارات', 'عبارة')}`}</h1></div>
      <div className="stp-rows">
        <AnswerRows onOpen={go} rows={[
          { id: 'contact', text: 'كم مرة ترى عمله؟', value: CONTACT_FREQ_AR[contact] || 'لم تُجب' },
          ...qs.map((q) => ({ id: `q:${q.id}`, text: q.text, value: value(q) })),
          ...OPEN.map((o) => ({ id: `o:${o.k}`, text: o.label, value: wrote(o.k) ? 'كتبت' : 'بلا إجابة' })),
        ]} />
      </div>
      {/* D18 وD19: إشعار خصوصية المقيّم وسطر موافقته، ويُسجَّل قبوله بإرسال التقدير */}
      <p className="rater-privacy">نحفظ اسمك وبريدك وصلتك بالمشارك وتقديرك {f360 ? 'لتقرير تطويري له يسلّمه مستشاره في جلسة توجيه، ولا يدخل أي تقييم أو شهادة' : data.promise ? 'لقياس أثر البرنامج وتوجيه المشارك فيه' : 'لقياس أثر البرنامج وحده'}. {f360 ? '' : `${sees} `}{f360 ? 'لحذف بياناتك راسلنا من بريدك. بعد إعداد التقرير يُحذف اسمك وتقديرك وملاحظاتك عند طلبك، وتبقى المتوسطات.' : 'يُحذف مع بيانات البرنامج عند طلبك، وتراسلنا لذلك من بريدك.'} بإرسالك التقدير توافق على ذلك وفق <a className="link" href={LEGAL_PATH.privacy} target="_blank" rel="noopener noreferrer">سياسة الخصوصية</a>.</p>
      {error && <div className="alert err" role="alert">{error}</div>}
      <div className="stp-do">
        <button type="button" className="btn gold" aria-disabled={busy || left > 0} onClick={submit}>{busy ? 'جارٍ الإرسال…' : left ? `بقي ${left}` : 'أرسل التقدير'}</button>
      </div>
      <div className="e-side"><button type="button" className="link" onClick={() => go(back)}>السابق</button></div>
    </div>
  );
}
