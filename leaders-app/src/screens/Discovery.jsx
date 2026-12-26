// ════════════════════════════════════════════════════════════════
// اكتشاف المبادرة: من فكرة إلى مسودة بطاقة، سؤال في كل شاشة (مرافق بناء المبادرة 4ج، وتصور «شكل يناسب كل صفحة» م2)
// ════════════════════════════════════════════════════════════════
// يظهر قبل البطاقة وحدها، حين لا اسم للمبادرة بعد. أفكار حتى ثلاث، ثم معايير بوابة البطاقة نفسها معيارًا معيارًا لكل فكرة،
// ثم الأنسب والاختيار له، ثم الاسم وسؤالان بمستواه (guide.js)، ثم المسودة. الناتج يُحفظ في «بطاقة المبادرة» ولا يكتب فوق ما فيها.
import React, { useState } from 'react';
import { call } from '../api.js';
import { CalmChoice, CalmFacade, CalmHead, CalmScreen } from '../calm.jsx';
import { charterFromDiscovery, DISCOVERY_CRITERIA, DISCOVERY_PASS, discoveryQuestions, discoveryRank, discoveryScore } from '../guide.js';

const ASK = ['ما الذي تراه حولك ويستحق أن يتغير؟', 'فكرة ثانية؟', 'فكرة ثالثة؟'];
const ENOUGH = [null, 'تكفيني واحدة', 'تكفيني اثنتان'];
const YES_NO = [{ id: 'yes', label: 'نعم' }, { id: 'no', label: 'ليس بعد' }];
// سؤالان في شاشتين، وما بقي من أسئلة مستواه اختياري في شاشة المسودة
const ASKED = 2;

/** الشاشات بترتيبها لما كُتب من أفكار: الأفكار، فالمعايير لكل فكرة، فالأنسب، فالاسم، فسؤالان، فالمسودة */
export function discoveryScreens(filled, questions) {
  return [
    ...filled.flatMap((i) => DISCOVERY_CRITERIA.map(([key], n) => ({ at: 'criterion', idea: i, key, n }))),
    { at: 'best' }, { at: 'title' }, ...questions.slice(0, ASKED).map((q) => ({ at: 'question', q })), { at: 'draft' },
  ];
}

// meaning: «ما المبادرة؟» المطوية. notice: تنبيه يسبق الكتابة (نطاق العمل غير محدد)
export default function Discovery({ level, charterId, onDone, onSkip, meaning = null, notice = null, consult = null }) {
  const [ideas, setIdeas] = useState(['', '', '']);
  const [ideaAt, setIdeaAt] = useState(0);
  const [step, setStep] = useState(-1);   // ‎-1: ما زال يكتب أفكاره
  const [checks, setChecks] = useState([{}, {}, {}]);
  const [pick, setPick] = useState(null);
  const [title, setTitle] = useState('');
  const [answers, setAnswers] = useState({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const filled = ideas.map((t, i) => ({ t: t.trim(), i })).filter((x) => x.t);
  const qs = discoveryQuestions(level);
  const screens = discoveryScreens(filled.map((x) => x.i), qs);
  // «الأنسب» لفكرة واحدة تتفوق وتبلغ حد القبول، والتعادل يُقال تعادلًا، والقرار للمشارك دائمًا
  const rank = discoveryRank(filled, checks);
  const s = step < 0 ? { at: 'idea' } : screens[step];
  const back = step > 0 ? () => { setErr(''); setStep(step - 1); } : step === 0 ? () => { setStep(-1); setIdeaAt(filled[filled.length - 1]?.i ?? 0); } : ideaAt > 0 ? () => setIdeaAt(ideaAt - 1) : null;
  const next = () => setStep(step + 1);

  const finish = async () => {
    setBusy(true); setErr('');
    const cur = await call('models.get', { id: charterId });
    if (!cur.success) { setBusy(false); setErr(cur.message); return; }
    const answersOut = charterFromDiscovery(level, { idea: ideas[pick], title, answers }, cur.submission?.answers || {}, cur.model?.fields);
    const r = await call('models.save', { id: charterId, answers: answersOut, submit: false });
    setBusy(false);
    if (!r.success) { setErr(r.message); return; }
    onDone();
  };

  const setAnswer = (k, v) => setAnswers({ ...answers, [k]: v });
  const field = (props) => <textarea className="calm-field" rows={2} aria-labelledby="disc-q" {...props} />;
  const side = back ? { label: 'السابق', onClick: back } : null;
  let body, action, extra = side;
  if (s.at === 'idea') {
    body = (<>
      <CalmHead as={ideaAt ? 'h2' : 'h1'} id="disc-q">{ASK[ideaAt]}</CalmHead>
      {!ideaAt && notice && <p className="calm-soft">{notice}</p>}
      {field({ value: ideas[ideaAt], maxLength: 200, onChange: (e) => setIdeas(ideas.map((x, j) => (j === ideaAt ? e.target.value : x))) })}
      {!ideaAt && <p className="calm-soft">{level === 'beginner' ? 'مثال: تجديد الترخيص يأخذ أسبوعين ويحتاج زيارة. ' : ''}اكتب ما خطر لك أولًا. ثلاث أفكار تكفي.</p>}
      {!ideaAt && <p><button type="button" className="link" onClick={onSkip}>لدي مبادرة، أكتب بطاقتها</button></p>}
      {!ideaAt && consult && <p>{consult}</p>}
      {!ideaAt && meaning}
    </>);
    action = { label: 'التالي', disabled: !ideas[ideaAt].trim(), onClick: () => (ideaAt < 2 ? setIdeaAt(ideaAt + 1) : setStep(0)) };
    // من اكتفى يمضي بما كتب، وخانة تركها فارغة لا تُعد فكرة
    if (ENOUGH[ideaAt] && !ideas[ideaAt].trim()) { action = { label: ENOUGH[ideaAt], disabled: !filled.length, onClick: () => setStep(0) }; }
  } else if (s.at === 'criterion') {
    const v = checks[s.idea][s.key];
    body = (<>
      <p className="calm-soft">{ideas[s.idea].trim()}</p>
      <CalmHead id="disc-q">{DISCOVERY_CRITERIA[s.n][1]}</CalmHead>
      <CalmChoice name={`disc-${s.idea}-${s.key}`} labelledby="disc-q" options={YES_NO} value={v === undefined ? null : v ? 'yes' : 'no'} onChange={(id) => setChecks(checks.map((c, j) => (j === s.idea ? { ...c, [s.key]: id === 'yes' } : c)))} />
      {step === 0 && <p className="calm-soft">هذه معايير المستشار نفسها حين يعتمد بطاقتك.</p>}
    </>);
    action = { label: 'التالي', disabled: v === undefined, onClick: next };
  } else if (s.at === 'best') {
    const best = filled.find((x) => x.i === rank.best);
    const chosen = pick ?? rank.best ?? (filled.length === 1 ? filled[0].i : null);
    body = (<>
      <CalmHead id="disc-q">{best ? 'هذه أنسب أفكارك' : filled.length > 1 ? 'أي فكرة تختار؟' : 'فكرتك'}</CalmHead>
      {best && <p className="calm-soft">تحقق {discoveryScore(checks[best.i])} من {DISCOVERY_CRITERIA.length} معايير، أكثر من غيرها. والاختيار لك.</p>}
      {rank.state === 'tie' && <p className="calm-soft" role="status">أكثر من فكرة بالدرجة نفسها. اختر ما تستطيع البدء به الآن ومع من تعرف.</p>}
      {rank.state === 'below' && <p className="calm-soft" role="status">لم تبلغ أي فكرة {DISCOVERY_PASS} معايير بعد. راجع إجاباتك، أو عد وأضف فكرة.</p>}
      <CalmChoice name="disc-pick" labelledby="disc-q" value={chosen === null ? null : String(chosen)} onChange={(id) => setPick(Number(id))}
        options={filled.map(({ t, i }) => ({ id: String(i), label: `${t} (${discoveryScore(checks[i])} من ${DISCOVERY_CRITERIA.length})` }))} />
      {chosen !== null && discoveryScore(checks[chosen]) < DISCOVERY_PASS && <p role="status"><b>الفكرة المختارة تحقق أقل من ثلاثة معايير، فقد يعيدها المستشار.</b> يمكنك المتابعة، أو اختيار فكرة أخرى.</p>}
    </>);
    action = { label: 'أختارها', disabled: chosen === null, onClick: () => { if (chosen !== pick || !title.trim()) setTitle(ideas[chosen].trim().slice(0, 120)); setPick(chosen); next(); } };
  } else if (s.at === 'title') {
    body = (<><CalmHead id="disc-q">ما اسم مبادرتك؟</CalmHead>{field({ value: title, maxLength: 120, onChange: (e) => setTitle(e.target.value) })}<p className="calm-soft">اسم مقترح من فكرتك، غيّره كما تشاء.</p></>);
    action = { label: 'التالي', disabled: !title.trim(), onClick: next };
  } else if (s.at === 'question') {
    body = (<><CalmHead id="disc-q">{s.q.label}</CalmHead>{field({ value: answers[s.q.key] || '', onChange: (e) => setAnswer(s.q.key, e.target.value) })}{s.q.hint && <p className="calm-soft">{s.q.hint}</p>}</>);
    action = { label: (answers[s.q.key] || '').trim() ? 'التالي' : 'أكمله في البطاقة', onClick: next };
  } else {
    body = (<>
      <CalmHead id="disc-q">هذه مسودة بطاقتك</CalmHead>
      <p><b>{title.trim()}</b></p>
      {qs.slice(0, ASKED).filter((q) => (answers[q.key] || '').trim()).map((q) => <p key={q.key} className="calm-said"><small>{q.label}</small>{answers[q.key]}</p>)}
      {qs.slice(ASKED).map((q) => (
        <details key={q.key}><summary id={`disc-${q.key}`}>{q.label}</summary>
          <textarea className="calm-field" rows={2} aria-labelledby={`disc-${q.key}`} value={answers[q.key] || ''} onChange={(e) => setAnswer(q.key, e.target.value)} />{q.hint && <p className="calm-soft">{q.hint}</p>}</details>
      ))}
      <p className="calm-soft">تُملأ الحقول الفارغة وحدها، ولا يُكتب فوق ما في بطاقتك من قبل.</p>
    </>);
    action = { label: busy ? 'لحظة…' : 'افتح بطاقتي', busy, onClick: finish };
    extra = side && { ...side, busy };
  }
  return (
    <section aria-label="ابدأ من فكرة">
      <CalmScreen at={step < 0 ? `idea-${ideaAt}` : `s-${step}`} look={s.at === 'idea' || s.at === 'title' || s.at === 'question' ? 'write' : 'ask'} nav={s.at === 'idea' && !ideaAt}
        picture={<CalmFacade n={s.at === 'draft' ? 1 : 0} next total={1} wide full="مسودة بطاقتك جاهزة" />} note={err} action={action} side={extra}>
        {body}
      </CalmScreen>
    </section>
  );
}
