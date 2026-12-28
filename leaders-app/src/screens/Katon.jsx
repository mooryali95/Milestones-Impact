// ════════════════════════════════════════════════════════════════
// «كاتون»: موضوع بست جمل، حكم بثقة مدرَّجة على كل جملة، ووسوم موقف، والمفتاح بعد إتمام الموضوع
// ════════════════════════════════════════════════════════════════
// الإفصاح الصادق عن الثقة هو ما يكسب: «متيقن» يكسب أكثر إن أصاب ويخسر أكثر إن أخطأ، و«أرجّح» لا يخسر.
// بعد الإجابة عن جمل الموضوع كلها يُكشف المفتاح والشرح والنقاط، وتُقفل الإجابات.
import React, { useEffect, useRef, useState } from 'react';
import { call } from '../api.js';
import { isFeatureOff } from '../features.js';
import KatonAnswer, { signed as sign } from '../KatonAnswer.jsx';
import { KATON_CONFIDENCE, KATON_FAMILY_AR, KATON_KEY_AR, KATON_QUESTION_AR as Q_AR, KATON_STANCES } from '../../../supabase/functions/leaders-api/katon.js';
import PeerRequests from './PeerRequests.jsx';
import { QuizHead } from '../Choices.jsx';
import { Row, RowLink, StepHead } from '../step.jsx';
import { ErrorBox } from '../ui.jsx';
import { countAr } from '../../../supabase/functions/leaders-api/labels.js';

const KEY_AR = KATON_KEY_AR;
const TEAMS = { support: 'الدعم', lead: 'القيادة', guide: 'التوجيه', eval: 'التقييم' };
const Tasks = ({ s, h = 2 }) => (Object.keys(s.tasks || {}).length ? (
  <Row id="tasks" h={h} title="مهام الفرق في هذه الجملة"><ul>{Object.entries(s.tasks).map(([k, t]) => <li key={k}><b>{TEAMS[k]}:</b> {t}</li>)}</ul></Row>
) : null);

/** جملة كُشف مفتاحها: المفتاح والنقاط، ثم حكمه وموقفه، ثم الشرح */
function Revealed({ s }) {
  const mine = s.mine;
  return (
    <li>
      <p className="kt-text">{s.text_ar}</p>
      <p>المفتاح: <b>{KEY_AR[s.key]}</b>{s.points != null && <> · <b className={`kt-pts${s.points < 0 ? ' neg' : ''}`}>{sign(s.points)}</b></>}</p>
      <p className="muted">
        {mine?.verdict ? `حكمك: ${KEY_AR[mine.verdict]} (${KATON_CONFIDENCE[mine.confidence].ar})` : 'لم تحكم على الجملة'}
        {mine?.stances?.length ? ` · موقفك: ${mine.stances.map((k) => KATON_STANCES.find((x) => x.key === k)?.ar).join('، ')}` : ''}
        {s.key === 'opinion' ? ' · جملة رأي: لا تُسجَّل عليها نقاط' : ''}
      </p>
      {s.explain_ar && <p>{s.explain_ar}</p>}
      <Tasks s={s} />
    </li>
  );
}

export default function Katon({ onBack }) {
  const [d, setD] = useState(null);
  const [open, setOpen] = useState(null);
  // إجابات لم يعرض الخادم أثرها بعد، بجملها: { a, n, topic, sending, message, ok, final, ever: وصل للجملة جواب قبله }. ما فشل منها يبقى حتى يُعاد أينما كان
  const [held, setHeld] = useState({});
  const [said, setSaid] = useState('');
  const turn = useRef({ last: Promise.resolve(), n: 0, key: '' });
  const [ask, setAsk] = useState(null);   // ملاحظة على جملة تُرفع طلب توجيه (المرحلة 8)
  const [at, setAt] = useState(null);     // الجملة المعروضة في الموضوع المفتوح
  const title = useRef(null);
  // أُخفي «كاتون» والشاشة مفتوحة (katon_off): عودة إلى الرحلة بلا رسالة خطأ
  const load = () => call('katon.mine').then((r) => (isFeatureOff(r) ? onBack?.() : setD(r)));
  useEffect(() => { load(); }, []);
  const t = d?.topics?.find((x) => x.id === open);
  const revealed = !!t?.revealed;
  useEffect(() => { window.scrollTo({ top: 0 }); title.current?.focus({ preventScroll: true }); }, [open, at, revealed]);
  const failed = Object.entries(held).filter(([, x]) => x.message);
  // نجحت الإعادة فزال زرها: التركيز إلى عنوان الشاشة، والنجاح يُقال
  const nFailed = failed.length;
  const had = useRef(0);
  useEffect(() => { if (had.current && !nFailed && document.activeElement === document.body) title.current?.focus({ preventScroll: true }); had.current = nFailed; }, [nFailed]);
  if (!d) return <div className="page"><div className="spinner" aria-label="جارٍ التحميل" /></div>;
  if (!d.success) return <div className="page stp quiz"><ErrorBox message={d.message} onRetry={() => { setD(null); load(); }} /></div>;

  // الإجابات بدورها واحدة بعد أخرى، ورد آخرها وحده يُعرض: فلا يمنع حفظ ملاحظته الانتقال، ولا يعيد رد قديم اختيارًا بدّله
  const answer = (id, a, { final = false, retry = '' } = {}) => {
    const q = turn.current;
    const key = JSON.stringify([id, a]);
    if (q.key === key) return;
    q.key = key; q.n += 1;
    const n = q.n;
    setSaid('');
    setHeld((h) => ({ ...h, [id]: { a, n, final, ever: h[id]?.ever, topic: h[id]?.topic || open, sending: true, message: retry ? h[id]?.message : '' } }));
    const settle = (data) => { setD(data); setHeld((h) => Object.fromEntries(Object.entries(h).filter(([, x]) => !x.ok))); };
    q.last = q.last.then(async () => {
      const r = await call('katon.answer', { sentence_id: id, ...a }).catch(() => null);
      if (n === q.n) q.key = '';
      // إجابة أحدث للجملة نفسها في الطابور: هي المعتبرة، نجحت هذه أو فشلت
      setHeld((h) => (!h[id] ? h : h[id].n !== n ? (r?.success ? { ...h, [id]: { ...h[id], ever: true } } : h) : { ...h, [id]: { ...h[id], sending: false, ok: !!r?.success, ever: h[id].ever || !!r?.success, message: r?.success ? '' : r?.message || 'تعذّر الحفظ. حاول مرة أخرى.' } }));
      if (r?.success && retry) setSaid(`حُفظت إجابتك${retry}.`);
      if (n !== q.n) return;
      // جملة في قاعة مفتوحة الآن يحفظها الخادم ولا يعيد المواضيع، والرفض قد يعني حالًا تغيّر: يُقرأ من جديد
      if (r?.success && r.topics) settle(r);
      else { const m = await call('katon.mine').catch(() => null); if (m?.success && n === q.n) settle(m); }
    });
  };
  // أُجيب عنها، أو إجابتها في طريقها
  const done = (x) => !!x.mine || (!!held[x.id] && !held[x.id].message);
  const placeOf = (id, x) => {
    if (id === at && t && !revealed) return '';
    const home = d.topics.find((y) => y.id === x.topic);
    return home && home === t ? ` عن الجملة ${home.sentences.findIndex((y) => y.id === id) + 1}` : ` عن جملة في «${home?.title_ar || 'موضوع آخر'}»`;
  };
  // ما لم يُحفظ يُقال في كل شاشة هنا، لا في جملته وحدها
  const unsaved = (
    <>
      <p className="q-help q-done" role="status">{said}</p>
      {failed.map(([id, x]) => {
        const where = placeOf(id, x);
        const shut = d.topics.find((y) => y.id === x.topic)?.revealed;
        return (
          <div key={id} className="alert err" role="alert">{shut ? 'لم يُحفظ آخر تعديل' : 'لم تُحفظ إجابتك'}{where}: {x.message}{' '}
            {shut ? <button type="button" className="link" onClick={() => setHeld(({ [id]: _, ...rest }) => rest)}>حسنًا</button>
              : <button type="button" className="link" aria-disabled={x.sending || undefined} onClick={() => { if (!x.sending) answer(id, x.a, { final: x.final, retry: where || ' الآن' }); }}>{x.sending ? 'جارٍ الحفظ…' : 'أعد المحاولة'}</button>}</div>
        );
      })}
    </>
  );
  const sm = d.summary;
  const pts = d.points;
  const first = (list) => list.find((s) => !done(s)) || list[0];
  const openTopic = (x) => { setSaid(''); setAsk(null); setAt(first(x.sentences).id); setOpen(x.id); };
  // موضوع بلا جمل لا يُفتح على شيء
  const topics = d.topics.filter((x) => x.sentences?.length);
  const all = () => { setSaid(''); setOpen(null); setAt(null); };

  if (t && !revealed) {
    const i = Math.max(0, t.sentences.findIndex((s) => s.id === at));
    const s = t.sentences[i];
    const go = (n) => { setSaid(''); setAsk(null); setAt(t.sentences[n].id); };
    // التي لم يُجب عنها بعد هذه، ثم من أول الموضوع
    const next = [...t.sentences.slice(i + 1), ...t.sentences.slice(0, i)].find((x) => !done(x));
    const mineNow = held[s.id];
    const isSaved = !!mineNow?.ok || (!!s.mine && !mineNow);
    // لها جواب محفوظ، ولو كان تعديل عليه في الطريق: زر التالية لا يختفي من تحت إصبعه
    const has = !!s.mine || !!mineNow?.ever;
    const last = !s.mine && !next;
    return (
      <div className="page stp quiz" data-run="q">
        <QuizHead pos={`${i + 1} من ${t.sentences.length}`} note={Q_AR[s.question]} end={<button type="button" className="link" onClick={all}>كل المواضيع</button>} frac={t.total ? t.answered / t.total : 0} />
        <div key={s.id}>
          <h1 className="q-text" ref={title} tabIndex={-1}>{s.text_ar}</h1>
          {last && <p className="q-help"><b>هذه آخر جملة: حفظها يكشف المفتاح ويقفل الإجابات.</b> اختر موقفك واكتب ملاحظتك قبل ثقتك.</p>}
          <KatonAnswer mine={mineNow?.a || s.mine} points={pts} stanceWith="confidence" hold={last} locked={!!mineNow?.sending && mineNow.final} saved={isSaved} onAnswer={(a) => answer(s.id, a, { final: last })}
            onAsk={(text) => setAsk({ source: 'sentence', ref_id: s.id, text, label: `جملة «${Q_AR[s.question]}» في «${t.title_ar}»` })} />
        </div>
        {unsaved}
        {ask && <PeerRequests preset={ask} onDone={() => setAsk(null)} />}
        <p className="q-help">أجبت عن {t.answered} من {t.total}.{last ? '' : ' يُكشف المفتاح بعد آخر جملة، ولا تُعدَّل الإجابات بعده.'}</p>
        {has && next && <div className="stp-do q-next"><button type="button" className="btn gold" onClick={() => go(t.sentences.indexOf(next))}>الجملة التالية</button></div>}
        <div className="quiz-nav">
          <button type="button" className="link small" disabled={i === 0} onClick={() => go(i - 1)}>السابق</button>
          <span />
          {!has && i < t.sentences.length - 1 ? <button type="button" className="link small" onClick={() => go(i + 1)}>تخطَّ الآن</button> : <span />}
        </div>
        <div className="stp-rows">
          <Row id="topic" title="عن هذا الموضوع" value={t.title_ar}>
            {t.layers?.competencies?.length > 0 && <p><b>الجدارات:</b> {t.layers.competencies.join('، ')}</p>}
            {t.layers?.principles?.length > 0 && <p><b>المبدأ:</b> {t.layers.principles.join('، ')}</p>}
            <p className="muted">{countAr(t.sentences.length, 'جملة واحدة', 'جملتان', 'جمل', 'جملة')}.</p>
          </Row>
          <Tasks s={s} />
        </div>
      </div>
    );
  }

  if (t) {
    return (
      <div className="page stp quiz">
        <div className="stp-head">
          <p className="stp-name">نموذج «كاتون»</p>
          <h1 className="stp-title" ref={title} tabIndex={-1}>{t.title_ar}</h1>
          <p>أتممت الموضوع: هذا المفتاح ونقاط كل جملة.</p>
        </div>
        {unsaved}
        <ol className="kt-read">{t.sentences.map((s) => <Revealed key={s.id} s={s} />)}</ol>
        <div className="stp-do"><button type="button" className="btn gold" onClick={all}>كل المواضيع</button></div>
        <div className="e-side"><button type="button" className="link" onClick={onBack}>رحلتي</button></div>
      </div>
    );
  }

  return (
    <div className="page stp quiz">
      <StepHead main titleRef={title} name="نموذج «كاتون»" title="دقة التحليل والمعايرة" />
      {unsaved}
      <div className="stp-now">
        <p>احكم على كل جملة بثقتك الحقيقية: {pts.wrong[1] === 0 ? '«أرجّح» لا يخسر، والثقة' : 'الثقة'} الأعلى تكسب أكثر وتخسر أكثر، وموقفك من الجملة لا يُحسب. يُكشف المفتاح حين تتم جمل الموضوع.</p>
        <ul className="q-people">
          {[1, 2, 3].map((c) => <li key={c}><span><b>{KATON_CONFIDENCE[c].ar}</b> <small className="muted">{KATON_CONFIDENCE[c].band}</small></span><b dir="ltr">{sign(pts.right[c])} / {sign(pts.wrong[c])}</b></li>)}
        </ul>
      </div>
      {topics.length ? (
        <div className="stp-rows">
          {topics.map((x) => <RowLink key={x.id} title={x.title_ar} value={x.revealed ? 'كُشف المفتاح' : `${x.answered} من ${x.total}`} onClick={() => openTopic(x)} />)}
        </div>
      ) : <p className="q-help">لم تُنشر مواضيع بعد.</p>}
      {sm.judged > 0 && (
        <div className="stp-rows">
          <Row id="result" title="نتيجتك" value={`${sign(sm.total)}${sm.accuracy != null ? ` · الدقة ${sm.accuracy}%` : ''}`}>
            <div className="kt-sum">
              <div><b className="kt-big">{sign(sm.total)}</b><small className="muted">نقاطك في المواضيع المكشوفة</small></div>
              <div><b className="kt-big">{sm.accuracy != null ? `${sm.accuracy}%` : '—'}</b><small className="muted">الدقة: أصبت في {sm.judged - sm.wrong} من {countAr(sm.judged, 'حكم واحد', 'حكمين', 'أحكام', 'حكمًا')}</small></div>
              <div><b className="kt-big">{sm.calibration != null ? `${sm.calibration}%` : '—'}</b><small className="muted">المعايرة: تطابق ثقتك مع صوابك</small></div>
              <div><b className="kt-big">{sm.overconfidence != null ? sign(sm.overconfidence) : '—'}</b><small className="muted">{sm.overconfidence > 5 ? 'ثقتك أعلى من دقتك' : sm.overconfidence < -5 ? 'ثقتك أقل من دقتك' : 'ثقتك تطابق دقتك'}</small></div>
              <div><b className="kt-big">{sm.abstention != null ? `${sm.abstention}%` : '—'}</b><small className="muted">امتناع عن الحكم</small></div>
              {Object.entries(sm.stances.families).map(([k, v]) => <div key={k}><b>{v}%</b><small className="muted">{KATON_FAMILY_AR[k]}</small></div>)}
            </div>
          </Row>
          <Row id="curve" title="منحنى معايرتك">
            <ul className="q-people">{[1, 2, 3].map((c) => (
              <li key={c}><span>{KATON_CONFIDENCE[c].ar} <small className="muted">(المتوقع {sm.curve[c].expected}%)</small></span>
                <small className="muted">{sm.curve[c].n ? `أصبت ${sm.curve[c].accuracy}% من ${sm.curve[c].n}` : 'لم تستعملها بعد'}</small></li>
            ))}</ul>
          </Row>
        </div>
      )}
      <div className="e-side"><button type="button" className="link" onClick={onBack}>رحلتي</button></div>
    </div>
  );
}
