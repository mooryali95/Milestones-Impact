// ════════════════════════════════════════════════════════════════
// وحدة الممارسة بالعرض الهادئ: قرار في كل شاشة، ثم سطور عن مبادرة المشارك تُحفظ في وثيقته
// ════════════════════════════════════════════════════════════════
// يفتحها مشغّل المختبر (Lab.jsx) حين تقول المواصفة view: 'calm' (lab.js calmOf). المحاولة والتصحيح والحفظ من الخادم كما في
// بقية الأدوات، فمن خرج في منتصفها يعود إلى قراره التالي. وأسئلة المبادرة (own) تُكتب في فصول الوثيقة نفسها بأفعالها القائمة
// (models.get ثم models.save مسودةً): لا يُكتب فوق نص تغيّر في مكان آخر، وما استُبدل يُعرض بعد الحفظ.
import React, { useState } from 'react';
import { call } from '../api.js';
import { CalmChoice, CalmFacade, CalmHead, CalmSaid, CalmScreen, CalmSpeech, unquote } from '../calm.jsx';
import { openConsult, useConsultReady } from '../consult.js';
import { drafts } from '../unsaved.js';
import { useUnsavedFlag } from '../../../shared/ui/unsaved-registry.js';
import { MASTERY } from '../../../supabase/functions/leaders-api/lab.js';
import { LAB_CONSULT_AR } from '../../../supabase/functions/leaders-api/labels.js';

const SENT = ['submitted', 'accepted', 'approved'];
const NET_AR = 'تعذّر الاتصال، ونصك باقٍ هنا. حاول مرة أخرى.';
const MOVED_AR = 'تغيّر هذا السطر في وثيقتك. راجع نصه أعلاه، ثم احفظ إن أردت أن يحل نصك محله.';
const textOf = (v) => (typeof v === 'string' ? v : '');
const ask = (action, body) => call(action, body).catch(() => ({ success: false, message: NET_AR }));

/** فصول الوثيقة التي تكتب فيها أسئلة المبادرة: المتاح منها للمشارك وحده. يعيد { docs } أو { err } */
async function loadDocs(own) {
  const list = await ask('models.list');
  if (!list.success) return { err: list.message || NET_AR };
  const keys = [...new Set(own.map((x) => x.model))];
  const mine = (list.models || []).filter((m) => keys.includes(m.key));
  const got = await Promise.all(mine.map((m) => ask('models.get', { id: m.id })));
  const bad = got.find((r) => !r.success);
  if (bad) return { err: bad.message || NET_AR };
  return { docs: Object.fromEntries(mine.map((m, i) => [m.key, docOf(m.id, got[i])])) };
}
const docOf = (id, r) => ({
  id, answers: r.submission?.answers || {}, fields: (r.model?.fields || []).map((f) => f.key),
  handed: ['submitted', 'reviewed'].includes(r.submission?.status), locked: !!r.capstone?.locked, sent: SENT.includes(r.capstone?.status),
});

/** سؤال واحد عن مبادرته: يبدأ بما في وثيقته أو بما كتبه هنا ولم يحفظه */
function OwnLine({ line, doc, prev, owner, itemKey, setDoc, onNext, picture, consult }) {
  const draftKey = `lab-own:${owner}:${itemKey}:${line.id}`;
  const [base, setBase] = useState(() => textOf(doc.answers[line.field]));
  // المسودة تحمل نص الوثيقة الذي كُتبت عليه: إن تغيّر بعدها رآه المشارك قبل أن يحفظ فوقه
  const [draft] = useState(() => {
    const d = drafts.take(draftKey);
    if (!textOf(d?.text).trim() || d.text.trim() === base.trim()) return null;
    drafts.save(draftKey, d);
    return d;
  });
  const [text, setText] = useState(draft ? draft.text : base);
  const [saved, setSaved] = useState(null);
  const [note, setNote] = useState(draft && textOf(draft.base) !== base ? MOVED_AR : '');
  const [busy, setBusy] = useState(false);
  const same = text.trim() === base.trim();
  useUnsavedFlag(() => !saved && !doc.locked && !same);
  const change = (v) => {
    setText(v);
    if (v.trim() === base.trim()) drafts.take(draftKey); else drafts.save(draftKey, { base, text: v });
  };

  const save = async () => {
    setBusy(true); setNote('');
    // القراءة قبل الكتابة: الحفظ يرسل الفصل كله، فتُرسل بقية حقوله بآخر حال لها
    const cur = await ask('models.get', { id: doc.id });
    if (!cur.success) { setBusy(false); return setNote(cur.message || NET_AR); }
    const fresh = docOf(doc.id, cur);
    const now = textOf(fresh.answers[line.field]);
    const done = (doc2) => { drafts.take(draftKey); setDoc(line.model, doc2); return setSaved({ before: base.trim(), now: text.trim() }); };
    // حفظٌ سابق وصل وضاع رده: النص نفسه في الوثيقة، فلا يُعرض عليه كأن غيره كتبه
    if (now.trim() === text.trim()) { setBusy(false); return done(fresh); }
    if (fresh.locked || now !== base) {
      setBusy(false); setDoc(line.model, fresh); setBase(now);
      if (!fresh.locked) { drafts.save(draftKey, { base: now, text }); setNote(MOVED_AR); }
      return undefined;
    }
    const answers = { ...fresh.answers, [line.field]: text.trim() };
    const r = await ask('models.save', { id: doc.id, answers, submit: false });
    setBusy(false);
    if (!r.success) return setNote(r.message || NET_AR);
    return done({ ...fresh, answers });
  };

  if (saved) {
    return (
      <CalmScreen at={`saved-${line.id}`} look="write" picture={picture} action={{ label: 'التالي', onClick: onNext }}>
        <CalmHead>حُفظ في وثيقتك.</CalmHead>
        {saved.before && <CalmSaid by="كتبت من قبل">{saved.before}</CalmSaid>}
        <CalmSaid by={saved.before ? 'والآن' : 'سطرك'} best={!!saved.before}>{saved.now}</CalmSaid>
      </CalmScreen>
    );
  }
  return (
    <CalmScreen at={`own-${line.id}`} look="write" picture={picture} note={note}
      action={doc.locked || (same && text.trim()) ? { label: 'التالي', onClick: onNext } : { label: busy ? 'يُحفظ…' : 'احفظ في وثيقتي', busy, disabled: !text.trim(), onClick: save }}
      side={doc.locked ? null : { label: 'لاحقًا', disabled: busy, onClick: onNext }}>
      {prev && <CalmSaid by={line.prev_ar || 'سطرك السابق'} clip>{prev}</CalmSaid>}
      <CalmSpeech text={line.who_ar ? `${line.who_ar}: «${line.say_ar.replace(/\.$/, '')}»` : line.say_ar} />
      {line.example_ar && <CalmSaid by={line.example_by_ar || 'مثال'}>{line.example_ar}</CalmSaid>}
      <CalmHead id="calm-own-q">{line.ask_ar}</CalmHead>
      {note === MOVED_AR && base && <CalmSaid by="في وثيقتك الآن">{base}</CalmSaid>}
      {doc.locked
        ? <>{base && <CalmSaid by="في وثيقتك الآن">{base}</CalmSaid>}<p className="calm-soft">وثيقتك مقفلة الآن، فلا يُحفظ فيها تعديل.</p>{!same && text.trim() && <CalmSaid by="ما كتبته ولم يُحفظ">{text}</CalmSaid>}</>
        : <textarea className="calm-field" rows={4} maxLength={4000} readOnly={busy} aria-labelledby="calm-own-q" placeholder={line.frame_ar} value={text} onChange={(e) => change(e.target.value)} />}
      {doc.handed && !doc.locked && <p className="calm-soft"><small>سلّمت هذا الفصل من قبل. سيتغير نصه، ويبقى مسلّمًا.</small></p>}
      {consult}
    </CalmScreen>
  );
}

export default function CalmRun({ d, tried = false, owner = '', onRestart, onStale, onExit, onPoints, onCapstone }) {
  const { item, spec, attempt } = d;
  const [path, setPath] = useState(attempt.path);
  const [results, setResults] = useState(attempt.results || {});
  const [cur, setCur] = useState(attempt.current);
  const [phase, setPhase] = useState(attempt.path.length ? 'ask' : 'open');
  const [pick, setPick] = useState(null);
  const [turn, setTurn] = useState(null);     // { pick, result, next } للقرار الذي أُجيب للتو
  const [finish, setFinish] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [docs, setDocs] = useState(null);
  const [ownAt, setOwnAt] = useState(0);
  const consultOn = useConsultReady();
  const consult = consultOn ? <button type="button" className="link calm-consult" aria-haspopup="dialog" data-consult-entry="lab" onClick={() => openConsult()}>{LAB_CONSULT_AR}</button> : null;

  const step = spec.steps[cur];
  const wide = ['open', 'end'].includes(phase);
  const picture = <CalmFacade n={phase === 'open' ? 0 : path.length} total={spec.total} wide={wide} />;
  const exit = { label: 'خروج', onClick: onExit };
  const missed = path.filter((i) => (results[i]?.score ?? 0) < 1);
  const passed = !finish || finish.pct >= MASTERY;
  const labelOf = (i, id) => unquote(spec.steps[i].options.find((o) => o.id === id)?.label);

  const answer = async () => {
    setBusy(true); setErr('');
    const r = await ask('lab.answer', { attempt: attempt.id, step: cur, answer: pick });
    setBusy(false);
    if (!r.success) return r.code === 'step' || r.code === 'finished' ? onStale() : setErr(r.message || NET_AR);
    setPath((x) => [...x, cur]);
    setResults((x) => ({ ...x, [cur]: r.result }));
    setTurn({ pick, result: r.result, next: r.next });
    if (r.finish) { setFinish(r.finish); onPoints?.({ gained: r.finish.gained }); }
    return setPhase('reply');
  };
  const goOn = () => {
    setPick(null);
    if (turn.next < 0) return setPhase('end');
    setCur(turn.next);
    return setPhase('ask');
  };
  const toOwn = async () => {
    setErr(''); setOwnAt(0); setPhase('own');
    if (!spec.own?.length) return setPhase('talk');
    const r = await loadDocs(spec.own);
    return r.err ? setErr(r.err) : setDocs(r.docs);
  };

  if (phase === 'open') {
    const [story, soft] = spec.story_ar.split('\n');
    return (
      <CalmScreen at="open" look="open" picture={picture} action={{ label: 'ابدأ', onClick: () => setPhase('ask') }} side={tried ? { label: 'أكمل إلى مبادرتك', onClick: toOwn } : exit}>
        <CalmHead as="h1">{item.title}</CalmHead>
        <p>{story}</p>
        {soft && <p className="calm-soft">{soft}</p>}
        {consult}
      </CalmScreen>
    );
  }
  if (phase === 'ask' && step) {
    return (
      <CalmScreen at={`ask-${cur}`} look="ask" picture={picture} note={err} action={{ label: busy ? 'لحظة…' : 'هذا ردي', busy, disabled: !pick, onClick: answer }} side={exit}>
        <CalmSpeech text={step.context_ar} />
        <CalmHead id="calm-q">{step.prompt_ar}</CalmHead>
        <CalmChoice name={`calm-${cur}`} options={step.options} value={pick} onChange={setPick} labelledby="calm-q" />
      </CalmScreen>
    );
  }
  if (phase === 'reply' && turn) {
    const best = turn.result.score < 1 && !step.hold_best ? turn.result.solution?.[0] : null;
    return (
      <CalmScreen at={`reply-${cur}`} look="reply" picture={picture} action={{ label: 'التالي', onClick: goOn }} side={exit}>
        <CalmSaid by="ردك" focus>{labelOf(cur, turn.pick)}</CalmSaid>
        <CalmSpeech text={turn.result.then_ar} />
        <p className="calm-soft">{turn.result.feedback_ar}</p>
        {best && <CalmSaid by="الأصوب" best>{labelOf(cur, best)}</CalmSaid>}
      </CalmScreen>
    );
  }
  if (phase === 'end') {
    const review = { label: 'راجع ما فاتك', onClick: () => setPhase('review') };
    return (
      <CalmScreen at="end" look="end" picture={picture} action={passed ? { label: 'والآن مبادرتك', onClick: toOwn } : review}
        side={passed ? (missed.length ? review : exit) : { label: 'أكمل إلى مبادرتك', onClick: toOwn }}>
        <CalmHead as="h1">بلغت {finish.pct}%</CalmHead>
        <p className="calm-soft">المطلوب {MASTERY}%</p>
        <p>{passed ? spec.closing_ar : spec.retry_ar}</p>
        {consult}
      </CalmScreen>
    );
  }
  if (phase === 'review') {
    return (
      <CalmScreen at="review" look="review" picture={picture} action={passed ? { label: 'والآن مبادرتك', onClick: toOwn } : { label: 'أعد القصة', onClick: onRestart }}
        side={passed ? exit : { label: 'أكمل إلى مبادرتك', onClick: toOwn }}>
        <CalmHead>ما فاتك</CalmHead>
        {missed.map((i) => (
          <details key={i}><summary>{spec.steps[i].title_ar}</summary>
            <CalmSaid by="الأصوب" best>{labelOf(i, results[i]?.solution?.[0])}</CalmSaid><p>{results[i]?.why}</p></details>
        ))}
      </CalmScreen>
    );
  }
  const lines = docs ? spec.own.filter((x) => docs[x.model]?.fields.includes(x.field)) : [];
  if (phase === 'own' && !docs) {
    return (
      <CalmScreen at="own-load" look="write" picture={picture} action={err ? { label: 'حاول مرة أخرى', onClick: toOwn } : null} side={exit}>
        {err ? <p role="alert">{err}</p> : <div className="center-load" role="status" aria-label="تُفتح وثيقتك"><div className="spinner" /></div>}
      </CalmScreen>
    );
  }
  if (phase === 'own' && lines[ownAt]) {
    const line = lines[ownAt];
    const before = line.prev && lines.find((x) => x.id === line.prev);
    return (
      <OwnLine key={line.id} line={line} doc={docs[line.model]} prev={before ? textOf(docs[before.model].answers[before.field]).trim() : ''} owner={owner} itemKey={item.key || item.id}
        setDoc={(k, doc) => setDocs((x) => ({ ...x, [k]: doc }))} onNext={() => setOwnAt((n) => n + 1)} picture={picture} consult={consult} />
    );
  }
  const talk = spec.talk || {};
  const sent = Object.values(docs || {}).some((x) => x.sent);
  return (
    <CalmScreen at="talk" look="talk" picture={picture} action={onCapstone ? { label: 'افتح وثيقتي', onClick: onCapstone } : null} side={exit}>
      {talk.lead_ar && <p className="calm-soft">{talk.lead_ar}</p>}
      <CalmHead as="h1">{talk.ask_ar || spec.closing_ar}</CalmHead>
      {talk.then_ar && <p>{talk.then_ar}</p>}
      {talk.rest_ar && !sent && <p className="calm-soft">{talk.rest_ar}</p>}
    </CalmScreen>
  );
}
