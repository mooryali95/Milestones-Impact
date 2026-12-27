// ════════════════════════════════════════════════════════════════
// إثبات المستوى: ثلاثة أسئلة عن مبادرته، ثم حالة كل إطار (تصور 2026-12-24، المرحلة أ2)
// ════════════════════════════════════════════════════════════════
// الأسئلة والحالات والأسباب من الخادم (proof.mine، level-proofs.ts)، وهنا العرض وحده. الحفظ من وحدة الحفظ التلقائي (autosave.js)،
// والإرسال عملية حصرية فيها فلا يسابقه حفظ مسودة. ولا يُقال للمشارك مستوى قياسه ولا مستوى قراءته قبل القرار.
import React, { useEffect, useId, useRef, useState } from 'react';
import { CalmHead, CalmScreen, WriteTop } from '../calm.jsx';
import { RowLink } from '../step.jsx';
import { call } from '../api.js';
import { createAutosave } from '../autosave.js';
import { drafts, useUnsavedGuard } from '../unsaved.js';
import { saveStateOf } from '../form-ux.js';
import { dimOf, levelOf } from '../labels.js';
import { fmtDate, riyadhDay } from '../journey-copy.js';
import { countAr } from '../../../supabase/functions/leaders-api/labels.js';
import { answersOf, canAnswer, firstSprintAr, keepAnswers, restoreAnswers } from '../level-state.js';
import { ErrorBox, Notice, useNotice } from '../ui.jsx';
import { answersMissing, PROOF_MAX, PROOF_MIN, PROOF_NOTE_MAX, PROOF_NOTE_MIN } from '../../../supabase/functions/leaders-api/level-proof.js';

const STATUS = { open: 'لم تُجب بعد', submitted: 'قيد القراءة', talk: 'حديث قصير مطلوب', offer: 'مستوى أعلى معروض عليك', confirmed: 'مثبت' };
const size = (t) => String(t || '').trim().length;
const nameOf = (d) => dimOf(d).title;
// ما ينتظر قرارًا أو موعدًا قبل ما سواه
const RANK = { offer: 0, talk: 1 };
const askOf = (d, x) => d.ask?.[x?.variant === 'case' ? 'case' : 'own'];

/** سؤال إطار واحد: سؤال مبادرته أو الحالة الموحدة، ونصه، وعداده */
function Ask({ d, value, bad, busy, intro, onChange, onBlur }) {
  const id = useId();
  const n = size(value.answer);
  // العنوان يستقبل التركيز، إلا حين يُعاد إليه لنقص فيستقبله الحقل
  const label = <label htmlFor={`${id}-t`}>{askOf(d, value)}</label>;
  return (
    <div data-testid={`proof-ask-${d.dimension}`}>
      {/* تبديل السؤال يُعلن لقارئ الشاشة، وما كُتب يبقى */}
      <div id={`${id}-q`} role="status" aria-live="polite">{bad ? <h2>{label}</h2> : <CalmHead>{label}</CalmHead>}</div>
      {intro && <p className="calm-soft">{intro}</p>}
      <textarea id={`${id}-t`} className="input" rows={6} maxLength={PROOF_MAX} value={value.answer} disabled={busy} data-dimension={d.dimension} data-calm-focus={bad ? '' : undefined}
        aria-invalid={bad || undefined} aria-describedby={`${id}-c${bad ? ` ${id}-e` : ''}`}
        onChange={(e) => onChange({ ...value, answer: e.target.value })} onBlur={onBlur} />
      <small id={`${id}-c`}>{n} من {PROOF_MAX} حرف{n < PROOF_MIN ? `، والحد الأدنى ${PROOF_MIN}` : ''}</small>
      {bad && <p id={`${id}-e`} className="wr-warn">أكمل إجابتك إلى {PROOF_MIN} حرفًا على الأقل.</p>}
      <div className="calm-opts">
        <label htmlFor={`${id}-v`}>
          <input id={`${id}-v`} type="checkbox" role="switch" checked={value.variant === 'case'} disabled={busy} aria-controls={`${id}-q`}
            onChange={(e) => onChange({ ...value, variant: e.target.checked ? 'case' : 'own' })} />
          <span>لم يمر بي هذا الموقف</span>
        </label>
      </div>
    </div>
  );
}

/** حالة إطار أُرسلت إجابته: قراءة أو حديث أو عرض أو مستوى مثبت واعتراض واحد. main: العرض الذي يُقرَّر الآن، وله الزر البارز */
function DimState({ dim, busy, main = false, later = '', onOffer, onObject }) {
  const id = useId();
  return (
    <section className="lp-state" aria-labelledby={`${id}-h`} data-testid={`proof-state-${dim.dimension}`} data-status={dim.status}>
      <div className="lp-head"><h2 id={`${id}-h`}>{nameOf(dim.dimension)}</h2><small data-state-word>{STATUS[dim.status] || ''}</small></div>
      {dim.status === 'open' && <p className="muted">{later || 'يبقى مستواك هنا مبدئيًا حتى تجيب عن سؤاله.'}</p>}
      {dim.status === 'submitted' && <p>وصلت إجابتك، ويقرؤها من لم يطلع على نتيجة قياسك. رحلتك مستمرة.</p>}
      {dim.status === 'talk' && <><p>{dim.talk}</p><p className="muted">نتواصل معك لتحديد موعده، ورحلتك مستمرة.</p></>}
      {dim.status === 'offer' && (
        <>
          <p>إجابتك أعلى من نتيجة قياسك. نعرض عليك مستوى <b>{levelOf(dim.offer).title}</b> في هذا الإطار، وقبوله يزيد عمق ما تقرؤه وتكتبه فيه.</p>
          {/* الخياران بالعرض نفسه: القرار له */}
          <div className="stp-do lp-pick">
            <button type="button" className={`btn ${main ? 'gold' : 'ghost'}`} disabled={busy} aria-describedby={`${id}-h`} onClick={() => onOffer(true)}>اقبل المستوى الأعلى</button>
            <button type="button" className="btn ghost" disabled={busy} aria-describedby={`${id}-h`} onClick={() => onOffer(false)}>أبقِ مستواي كما هو</button>
          </div>
        </>
      )}
      {dim.status === 'confirmed' && <p>مستواك المثبت: <b>{levelOf(dim.level).title}</b></p>}
      {dim.objecting && <p data-testid="proof-objecting">وصل اعتراضك، ويحسمه شخص لم يقرأ إجابتك ولم يقرر فيها.</p>}
      {dim.can_object && <p><button type="button" className="link" data-object={dim.dimension} aria-describedby={`${id}-h`} onClick={onObject}>أعترض على هذا المستوى</button></p>}
      {dim.answer && dim.status !== 'open' && (
        <details>
          <summary>إجابتك</summary>
          <p className="muted">{dim.ask?.[dim.variant] || dim.ask?.own}</p>
          <p className="wr-text">{dim.answer}</p>
        </details>
      )}
    </section>
  );
}

const openDims = (r) => (canAnswer(r) ? (r.dims || []).filter((d) => d.status === 'open') : []);
const firstShort = (dims, answers) => dims.find((d) => size(answers[d.dimension]?.answer) < PROOF_MIN)?.dimension || 'end';
/** أين يبدأ: عرض ينتظر قراره يسبق الأسئلة، ثم أول سؤال لم يكتمل، ثم المراجعة */
const entry = (r, answers) => {
  const asks = openDims(r);
  return !asks.length || (r.dims || []).some((d) => d.status === 'offer') ? 'status' : firstShort(asks, answers);
};
const stays = (at, r) => {
  if (!at) return false;
  if (at.startsWith('object:')) return (r.dims || []).some((d) => `object:${d.dimension}` === at && d.can_object);
  return at === 'status' || (at === 'end' ? openDims(r).length > 0 : openDims(r).some((d) => d.dimension === at));
};

export default function LevelProof({ me, onUpdate, onBack }) {
  const key = `proof:${me.participant.id}`;
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [answers, setAnswers] = useState({});
  const [missing, setMissing] = useState([]);
  const [busy, setBusy] = useState(false);
  const [lost, setLost] = useState([]);
  const [note, say] = useNotice();
  const [st, setSt] = useState({ dirty: false, saving: false, error: false, retrying: false, final: null, savedAt: null });
  // الشاشة: إطار سؤال، أو end (المراجعة والإرسال)، أو status، أو object:<الإطار>. تُحسب مرة من أول رد، ثم تتبع ما بقي مفتوحًا
  const [at, setAt] = useState(null);
  const [landed, setLanded] = useState(0);      // بعد كل فعل: التركيز إلى عنوان الحالات
  const [objection, setObjection] = useState('');
  const closedBox = useRef(null);               // الاعتراض الذي أُلغي: التركيز يعود إلى زره
  const title = useRef(null);
  const live = useRef({});
  const [saver] = useState(() => createAutosave({
    save: async (value, { keepalive }) => {
      const r = await call('proof.save', { answers: value }, keepalive ? { keepalive: true } : null);
      if (r?.success) live.current.base = value;
      else if (r?.code === 'stale' && !live.current.off) live.current.load?.(r.message);
      return r;
    },
    enabled: () => live.current.can,
    onChange: setSt,
  }));

  // رد الخادم بحاله كله: يحل محل ما في الشاشة. ما كُتب هنا ولم يُحفظ يعود من نسخته إن بقي المحفوظ كما كان
  const show = (r) => {
    const saved = answersOf(r.dims);
    const backup = drafts.take(key);
    const back = !canAnswer(r) ? null : saver.state().dirty ? keepAnswers(saver.value, saved) : restoreAnswers(backup, saved);
    Object.assign(live.current, { can: canAnswer(r), base: saved });
    setData(r); setAnswers(back || saved); setMissing([]);
    setAt((was) => (stays(was, r) ? was : entry(r, back || saved)));
    saver.reset(saved);
    if (back) saver.edit(back);
  };
  // why: رُد الحفظ لأن الحال تغيّر على الخادم. وما لم يُحفظ من النص يبقى أمامه لينسخه إن لم يعد يُقبل
  const load = async (why = null) => {
    setError('');
    const r = await call('proof.mine').catch(() => null);
    if (r?.success && typeof why === 'string' && !live.current.off) {
      say(why, true);
      const base = live.current.base || {};
      if (!canAnswer(r)) setLost(Object.entries(saver.value || {}).filter(([d, x]) => x?.answer?.trim() && x.answer !== base[d]?.answer).map(([d, x]) => [d, x.answer]));
    }
    if (!live.current.off) { if (r?.success) show(r); else setError(r?.message || 'تعذّر فتح الصفحة. حاول مرة أخرى.'); }
  };
  live.current.load = load;
  useEffect(() => {
    live.current.off = false;
    saver.start();
    load();
    const away = () => { if (live.current.can && saver.state().dirty) saver.flush({ keepalive: true }); };
    const vis = () => { if (document.visibilityState === 'hidden') away(); };
    const back = () => saver.online();
    window.addEventListener('pagehide', away);
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('online', back);
    return () => {
      live.current.off = true;
      window.removeEventListener('pagehide', away);
      document.removeEventListener('visibilitychange', vis);
      window.removeEventListener('online', back);
      if (saver.state().dirty) drafts.save(key, { base: live.current.base, answers: saver.value });
      saver.stop();
    };
  }, []);
  const can = !!data && canAnswer(data);
  useUnsavedGuard(st.dirty && can, () => saver.flush({ keepalive: true }));

  // بعد كل فعل: الحال من رده، والحساب من جديد فتتبعه الرحلة والتنقل، والتركيز إلى العنوان فلا يضيع مع البطاقة التي زالت
  const done = async (r, text) => {
    // وصل الاعتراض: إلى الحالات حيث يُقال له إنه وصل، ولو بقي له سؤال مفتوح
    setAt((was) => (was?.startsWith('object:') ? 'status' : was));
    show(r); setObjection('');
    // المنطقة الحية تُرسم أولًا ثم يصلها النص، فيُعلن ولو تبدلت الشاشة
    requestAnimationFrame(() => { if (!live.current.off) say(text); });
    setLanded((n) => n + 1);
    const m = await call('me').catch(() => null);
    if (m?.success && !live.current.off) onUpdate(m);
  };
  const act = async (action, body, text) => {
    setBusy(true); say('');
    // ما كُتب في بقية الأسئلة يُحفظ أولًا، فرد هذا الفعل يحمل إجاباته
    if (live.current.can && saver.state().dirty) await saver.flush();
    const r = await call(action, body).catch(() => null);
    setBusy(false);
    if (r?.success) return done(r, text);
    say(r?.message || 'لم يصل طلبك. حاول مرة أخرى.', true);
    // قرر غيره قبله: الحال الجديد من الخادم
    if (r?.code === 'stale' || r?.code === 'objected') load();
    return undefined;
  };
  const edit = (dimension, value) => {
    const next = { ...answers, [dimension]: value };
    setAnswers(next); saver.edit(next);
    if (missing.includes(dimension) && size(value.answer) >= PROOF_MIN) setMissing(missing.filter((d) => d !== dimension));
  };
  const point = (list) => { setMissing(list); setAt(list[0]); };
  const go = (to) => { if (live.current.can && saver.state().dirty) saver.flush(); say(''); setAt(to); if (to === 'status' && !closedBox.current) setLanded((n) => n + 1); };
  const submit = async () => {
    const short = answersMissing(Object.fromEntries(Object.entries(answers).map(([d, x]) => [d, { answer: x.answer.trim() }])), Object.keys(answers));
    if (short.length) return point(short);
    setBusy(true); say('');
    const r = await saver.exclusive(() => call('proof.submit', { answers }).catch(() => null));
    setBusy(false);
    if (r?.success) return done(r, 'وصلت إجاباتك.');
    if (r?.code === 'incomplete' && r.dimensions?.length) point(r.dimensions);
    say(r?.message || 'لم تُرسل إجاباتك، وهي باقية هنا. حاول مرة أخرى.', true);
    // تغيّر الحال على الخادم (أُرسلت من جهاز آخر، أو فُتح حديث): الحال الجديد بدل زر يُرد دائمًا
    if (r?.code === 'stale') load(r.message);
    return undefined;
  };

  useEffect(() => { if (landed) { title.current?.focus({ preventScroll: true }); window.scrollTo({ top: 0 }); } }, [landed]);
  useEffect(() => { if (at === 'status' && closedBox.current) { document.querySelector(`[data-object="${closedBox.current}"]`)?.focus(); closedBox.current = null; } }, [at]);

  const back = <p className="stp-back"><button type="button" className="link" onClick={onBack}>→ رحلتي</button></p>;
  if (error && !data) return <div className="page stp">{back}<ErrorBox message={error} onRetry={load} /></div>;
  if (!data) return <div className="center-load"><div className="spinner" role="status" aria-label="جارٍ التحميل" /></div>;

  const dims = data.dims || [];
  const asks = openDims(data);
  const rest = dims.filter((d) => !asks.includes(d)).sort((a, b) => (RANK[a.status] ?? 2) - (RANK[b.status] ?? 2));
  const waiting = !can && dims.length > 0 && dims.every((d) => d.status === 'open');
  const first = firstSprintAr(me.journey);
  const late = data.due_at && new Date(data.due_at) < new Date();
  const due = data.due_at ? (late ? 'ما زال الإرسال متاحًا.' : `أرسل إجابتك قبل ${fmtDate(riyadhDay(data.due_at))}.`) : '';
  const reader = 'يقرؤها من لم يطلع على نتيجة قياسك.';
  const state = saveStateOf({ saveErr: st.error, saving: st.saving, dirty: st.dirty, savedAt: st.savedAt });
  const saved = <span data-testid="proof-save-state" data-state={state}>{{ saving: 'جارٍ الحفظ…', error: 'لم يُحفظ', dirty: 'تعديلات غير محفوظة…', saved: 'محفوظ', idle: 'يُحفظ تلقائيًا أثناء الكتابة' }[state]}</span>;
  // رسالة واحدة فوق الزر: فشل الفعل يسبق فشل الحفظ
  const unsaved = <>{st.retrying ? 'لم يُحفظ بعد، ونعيد المحاولة تلقائيًا. ما كتبته باقٍ في هذه الصفحة.' : 'لم يُحفظ، وما كتبته باقٍ في هذه الصفحة.'} <button type="button" className="link small" onClick={() => saver.flush({ force: true })}>أعد المحاولة</button></>;
  const warn = note?.bad ? note.text : st.error ? unsaved : null;
  const step = asks.findIndex((d) => d.dimension === at);
  const topOf = (where, frac, to = { label: 'رحلتي', go: onBack }) => <WriteTop back={to} frac={frac} where={where} note={at?.startsWith('object:') ? null : saved} />;
  const lostText = lost.length > 0 && (
    <section className="lp-state" data-testid="proof-lost">
      <h2>نص كتبته ولم يُحفظ</h2>
      <p className="muted">انسخه إن أردته، فهو لا يصل القارئ.</p>
      {lost.map(([d, text]) => <p key={d} className="wr-text"><b>{nameOf(d)}: </b>{text}</p>)}
    </section>
  );

  // سؤال في كل شاشة. «التالي» لا يُمنع: ما نقص تقوله المراجعة
  if (step >= 0) {
    const d = asks[step];
    const intro = step === 0 ? ['سؤال واحد في كل إطار عن مبادرتك أنت.', due, reader, 'رحلتك مستمرة، ولا يوقفها شيء هنا.'].filter(Boolean).join(' ') : '';
    return (
      <div className="wr lp" data-testid="level-proof">
        <h1 className="sr-only">إثبات مستواك</h1>
        <CalmScreen at={at} look="write" note={warn}
          head={topOf(`${asks.length > 1 ? `السؤال ${step + 1} من ${asks.length} · ` : ''}${nameOf(d.dimension)}`, (step + 0.5) / asks.length)}
          action={{ label: step === asks.length - 1 ? 'راجع ما كتبته' : 'التالي', onClick: () => go(asks[step + 1]?.dimension || 'end') }}
          side={step > 0 ? { label: 'السابق', onClick: () => go(asks[step - 1].dimension) } : null}>
          <Ask d={d} value={answers[d.dimension] || { variant: 'own', answer: '' }} bad={missing.includes(d.dimension)} busy={busy} intro={intro}
            onChange={(v) => edit(d.dimension, v)} onBlur={() => { if (saver.state().dirty) saver.flush(); }} />
        </CalmScreen>
      </div>
    );
  }

  if (at === 'end') {
    return (
      <div className="wr lp" data-testid="level-proof">
        <h1 className="sr-only">إثبات مستواك</h1>
        <CalmScreen at="end" look="review" note={warn} head={topOf(null, 1)}
          action={{ label: busy ? 'جارٍ الإرسال…' : 'أرسل إجاباتك', busy, onClick: submit }}
          side={{ label: 'السابق', onClick: () => go(asks[asks.length - 1].dimension) }}>
          <CalmHead>{asks.length > 1 ? 'راجع إجاباتك' : 'راجع إجابتك'}</CalmHead>
          <div className="wr-read">
            {asks.map((d) => {
              const x = answers[d.dimension] || {};
              return (
                <section key={d.dimension}>
                  <h3>{nameOf(d.dimension)}</h3>
                  <p className="wr-meta">{askOf(d, x)}</p>
                  {x.answer?.trim() && <p className="wr-text">{x.answer}</p>}
                  {size(x.answer) < PROOF_MIN && <p className="wr-warn">أكمل إجابتك إلى {PROOF_MIN} حرفًا على الأقل.</p>}
                  <button type="button" className="wr-link" aria-label={`عدّل: ${nameOf(d.dimension)}`} onClick={() => go(d.dimension)}>عدّل</button>
                </section>
              );
            })}
          </div>
          <p className="calm-soft">{due ? `${due} ` : ''}بعد الإرسال لا تُعدَّل الإجابات. {reader}</p>
          {rest.length > 0 && <p><button type="button" className="wr-link" onClick={() => go('status')}>حالة بقية الأطر</button></p>}
        </CalmScreen>
      </div>
    );
  }

  const target = at?.startsWith('object:') ? rest.find((d) => `object:${d.dimension}` === at && d.can_object) : null;
  if (target) {
    const close = () => { closedBox.current = target.dimension; go('status'); };
    const ready = size(objection) >= PROOF_NOTE_MIN;
    return (
      <div className="wr lp" data-testid="level-proof">
        <h1 className="sr-only">إثبات مستواك</h1>
        <div data-testid={`proof-state-${target.dimension}`} data-status={target.status}>
          <CalmScreen at={at} look="write" note={warn}
            head={topOf(`${nameOf(target.dimension)} · مستواك المثبت: ${levelOf(target.level).title}`, 0, { label: 'إثبات مستواك', go: close })}
            action={{ label: 'أرسل الاعتراض', disabled: !ready, busy, onClick: () => act('proof.object', { dimension: target.dimension, text: objection.trim() }, 'وصل اعتراضك.') }}
            side={{ label: 'إلغاء', disabled: busy, onClick: close }}>
            <h2><label htmlFor="lp-object">لماذا ترى أن مستواك مختلف؟</label></h2>
            <p className="calm-soft">لك اعتراض واحد في كل إطار.</p>
            <textarea id="lp-object" data-calm-focus className="input" rows={4} maxLength={PROOF_NOTE_MAX} value={objection} disabled={busy} aria-describedby="lp-object-n" onChange={(e) => setObjection(e.target.value)} />
            <small id="lp-object-n">{size(objection)} من {PROOF_NOTE_MAX} حرف{ready ? '' : `، والحد الأدنى ${PROOF_NOTE_MIN}`}</small>
          </CalmScreen>
        </div>
      </div>
    );
  }

  const offered = rest.find((d) => d.status === 'offer');
  const pending = asks.length > 0 && { title: 'أجب عن الأسئلة', value: countAr(asks.length, 'سؤال واحد', 'سؤالان', 'أسئلة', 'سؤالًا'), onClick: () => go(firstShort(asks, answers)) };
  return (
    <div className="page stp lp" data-testid="level-proof">
      {back}
      <header className="stp-head">
        <p className="stp-name">{data.state === 'done' ? 'مستواك مثبت' : 'مستواك مبدئي'}</p>
        <h1 className="stp-title" ref={title} tabIndex={-1}>إثبات مستواك</h1>
        <p>{!dims.length ? 'لا أسئلة لك هنا الآن.'
          : waiting ? `سؤال واحد في كل إطار عن مبادرتك أنت، تُفتح لك قرب نهاية ${first || 'هذه المرحلة'}.` : 'حالة كل إطار كما هي الآن.'}</p>
      </header>
      <Notice note={note} onClose={() => say('')} reveal />
      {can && st.error && !note?.bad && <p className="wr-warn" role="alert">{unsaved}</p>}
      {lostText}
      {pending && (offered ? <RowLink title={pending.title} value={pending.value} onClick={pending.onClick} /> : <div className="stp-do"><button type="button" className="btn gold" onClick={pending.onClick}>{pending.title}</button></div>)}
      {!waiting && rest.map((d) => (
        <DimState key={d.dimension} dim={d} busy={busy} main={d === offered} later={can ? '' : `يُفتح سؤاله قرب نهاية ${first || 'هذه المرحلة'}.`}
          onOffer={(accept) => act('proof.offer', { dimension: d.dimension, accept }, accept ? 'ثبت مستواك الأعلى في هذا الإطار.' : 'ثبت مستواك كما هو في هذا الإطار.')}
          onObject={() => { setObjection(''); go(`object:${d.dimension}`); }} />
      ))}
    </div>
  );
}
