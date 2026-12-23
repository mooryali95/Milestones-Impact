// ════════════════════════════════════════════════════════════════
// تقدير المقيّم الخارجي: leaders.sunkvalue.com/rate?t=<الرمز>
// ════════════════════════════════════════════════════════════════
// صفحة مفتوحة بلا حساب، يصلها المدير أو الزميل من بريد الدعوة. لكل عبارة
// تقديران: الآن وقبل البرنامج، و"لا أستطيع الحكم" إن لم يرَ الموقف.
// دعوة ما قبل البرنامج (phase pre) تقدير واحد: الأشهر الثلاثة الأخيرة.
// تقييم 360، المرحلة 1: دليل قصير قبل البدء، وسؤال الصلة أولًا، والعبارات التي تشهدها مجموعته وحدها
// (الخادم يحجب المعكوسة)، وثلاثة أسئلة مفتوحة اختيارية بدل الملاحظة الواحدة.
// تقييم 360، المرحلة 2 (phase f360): تقدير واحد لكل عبارة بمراسي السلم من الإعدادات، ووعد الإخفاء بحسب مجموعته
// (promise من الخادم: المدير باسم دوره، وغيره مجمّعًا)، والغرض تقرير تطويري لا قياس الأثر.
import React, { useEffect, useState } from 'react';
import { call } from '../api.js';
import { dimOf } from '../labels.js';
import { CONTACT_FREQ_AR, FEEDBACK_OPEN_AR, FEEDBACK_OPEN_MAX, LEGAL_PATH } from '../../../supabase/functions/leaders-api/labels.js';
import { RATER_SEES_AR } from '../../../supabase/functions/leaders-api/confidentiality-copy.js';
import { linkToken } from '../link-token.js';
import { clearDraft, firstMissing, jumpTo, leftHintAr, loadDraft, onlyKnown, saveDraft } from '../form-guide.js';

// اتفاق التعلم (المرحلة 3): السلوكان اللذان اختارهما المشارك، سياقًا لمدير قياس الأثر قبل البرنامج وبعده. الخادم يرسلهما له وحده
// (behaviorsFor)، ولا سؤال جديد عنهما: يُقدَّر بالعبارات نفسها
function Behaviors({ data, pre }) {
  if (!Array.isArray(data.behaviors) || !data.behaviors.length) return null;
  return (
    <div className="card stack small" data-testid="rater-behaviors">
      <b>{pre ? `اختار ${data.participant} سلوكين يعمل عليهما في البرنامج، وتقديرك الآن ثم بعده يقيس تغيرهما:` : `اختار ${data.participant} سلوكين عمل عليهما في البرنامج، فانتبه لهما وأنت تقدّر تغير ممارسته:`}</b>
      <ul className="stack">{data.behaviors.map((l, i) => <li key={i}>{l}</li>)}</ul>
      <p className="muted">لا سؤال إضافي عنهما: قدّر العبارات كما هي.</p>
    </div>
  );
}

export default function Rater() {
  const [t] = useState(() => linkToken());
  // مسودة ما أجاب عنه إن أغلق الصفحة قبل الإرسال (مراجعة قابلية الاستخدام 2026-11، مبدأ منع الخطأ)
  const [draft] = useState(() => loadDraft(t));
  const [data, setData] = useState(null);
  const [started, setStarted] = useState(!!draft);
  const [answers, setAnswers] = useState(() => draft?.answers || {});
  const [contact, setContact] = useState(() => draft?.contact || '');
  const [open, setOpen] = useState(() => draft?.open || {});
  const [hint, setHint] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  useEffect(() => { call('rater.get', { t }).then(setData); }, [t]);
  useEffect(() => { if (started && !done) saveDraft(t, { answers, contact, open }); }, [t, started, done, answers, contact, open]);
  // تُمسح بعد الإرسال، وحين يرد الخادم بأن الرابط غير صالح أو منتهٍ (لا أسئلة ولا إيقاف مؤقت)
  useEffect(() => { if (done || data?.done || (data && !data.paused && !Array.isArray(data.questions))) clearDraft(t); }, [t, done, data]);

  if (!data) return <div className="center-load"><div className="spinner" /></div>;
  // تقدير متوقف مؤقتًا (رد f360_off بـ paused من الخادم): لا نموذج ولا خطأ، ورسالة صادقة بلا اسم الميزة، والرابط يعمل حين يُستأنف
  if (data.paused) {
    return (
      <div className="page narrow">
        <div className="card stack" data-testid="rater-paused">
          <p className="eyebrow">تقدير متوقف مؤقتًا</p>
          <h1 className="as-h2">{data.rater ? `أهلًا ${data.rater}` : 'شكرًا لك'}</h1>
          <p className="muted" role="status">{data.message}</p>
          <p className="small muted">احتفظ بهذه الرسالة: الرابط نفسه يعمل حين يُستأنف التقدير، ولا يضيع شيء مما سبق.</p>
        </div>
      </div>
    );
  }
  if (!data.success) return <div className="page narrow"><div className="card stack"><h1 className="as-h2">الرابط غير متاح</h1><div className="alert err" role="alert">{data.message}</div></div></div>;
  const f360 = data.phase === 'f360';
  if (done || data.done) {
    return (
      <div className="page narrow">
        <div className="card milestone-card stack">
          <div className="badge"><span>✓</span></div>
          <h1 className="as-h2">شكرًا لك</h1>
          <p className="muted">{f360 ? 'وصل تقديرك، ويدخل في تقرير تطويري يناقشه مع مستشاره في جلسة توجيه.' : `وصل تقديرك، ويدخل في قياس أثر البرنامج. ${RATER_SEES_AR}`}</p>
          <p className="small" data-next>لا مطلوب منك الآن، ويمكنك إغلاق هذه الصفحة.</p>
        </div>
      </div>
    );
  }

  // تقدير واحد قبل البرنامج وفي 360، وتقديران (الآن وقبل البرنامج) في تقدير الأثر البعدي وحده
  const pre = data.phase === 'pre' || f360;
  const eyebrow = f360 ? 'تقييم 360 للتطوير' : pre ? 'تقدير الممارسة قبل البرنامج' : 'تقدير تغير الممارسة';
  // الدليل القصير قبل البدء (30 ثانية): ما يُقيَّم، و«لا أستطيع الحكم»، ومثال على ملاحظة محددة
  if (!started) {
    return (
      <div className="page narrow stack">
        <div className="card stack">
          <p className="eyebrow">{eyebrow}</p>
          <h1 style={{ fontSize: 'var(--fs-h3)' }}>{data.rater ? `أهلًا ${data.rater}، ` : ''}قبل أن تبدأ</h1>
          <p className="muted">بصفتك {data.relation || 'مقيّمًا'} لـ{data.participant}. يستغرق التقدير نحو {f360 ? 'عشر' : pre ? 'ثلاث' : 'خمس'} دقائق.</p>
          <ul className="stack small">
            <li>قدّر ما رأيته فعلًا في الأشهر الثلاثة الأخيرة{pre ? '' : '، ثم كما كان قبل البرنامج'}، لا انطباعك العام عنه.</li>
            <li>اختر «لا أستطيع الحكم» إن لم تشهد الموقف، فهو أصدق من تقدير بالتخمين.</li>
            <li>{data.promise || RATER_SEES_AR}</li>
          </ul>
          <p className="small muted">وفي الأسئلة المكتوبة اذكر موقفًا محددًا: «في اجتماع المراجعة يوم الأحد لخّص المواقف فهدأ النقاش» أنفع له من «ممتاز».</p>
          <div className="row"><button className="btn gold" onClick={() => setStarted(true)}>ابدأ</button></div>
        </div>
        <Behaviors data={data} pre={pre} />
      </div>
    );
  }

  const set = (id, k, v) => setAnswers((a) => ({ ...a, [id]: { ...a[id], [k]: v } }));
  const left = data.questions.filter((q) => answers[q.id]?.now == null || (!pre && answers[q.id]?.before == null)).length + (contact ? 0 : 1);
  const missingId = () => {
    if (!contact) return 'rt-contact-card';
    const q = firstMissing(data.questions, (x) => answers[x.id]?.now != null && (pre || answers[x.id]?.before != null));
    return q ? `${qid(q)}-card` : null;
  };
  const submit = async () => {
    // الزر لا يُعطَّل صامتًا: يدل على أول ما بقي
    if (left > 0) { setHint(true); jumpTo(missingId()); return; }
    setHint(false);
    setBusy(true); setError('');
    const res = await call('rater.submit', { t, answers: onlyKnown(answers, data.questions.map((q) => q.id)), contact_freq: contact, open });
    setBusy(false);
    if (res.success) setDone(true); else if (res.paused) setData(res); else setError(res.message);
  };
  // كل مجموعة تُسمّى بنص العبارة ووقتها («الآن» أو «قبل البرنامج»)، فقارئ الشاشة لا يسمع «مجموعة اختيار» مكررة بلا اسم (links-expert-8)
  const qid = (q) => `rq-${String(q.id).replace(/[^\w-]/g, '')}`;
  const scale = (q, k) => (
    <div className="options likert" role="radiogroup" aria-labelledby={`${qid(q)}-text ${qid(q)}-${k}`}>
      {q.options.map((o) => (
        <button key={o.k} type="button" className={`opt${answers[q.id]?.[k] === o.k ? ' on' : ''}`} role="radio"
          aria-checked={answers[q.id]?.[k] === o.k} onClick={() => set(q.id, k, o.k)}>
          <span>{o.label}</span>
        </button>
      ))}
    </div>
  );

  return (
    <div className="page narrow stack">
      <div className="card stack">
        <p className="eyebrow">{eyebrow}</p>
        <h1 style={{ fontSize: 'var(--fs-h3)' }}>{data.rater ? `أهلًا ${data.rater}، ` : ''}{pre ? `كيف يمارس ${data.participant} عمله اليوم؟` : `كيف تغيّرت ممارسة ${data.participant}؟`}</h1>
        <p className="muted">{f360
          ? `بصفتك ${data.relation || 'مقيّمًا'}، قدّر كل عبارة كما رأيتها فعلًا. ${data.promise || ''}`
          : pre
          ? `بصفتك ${data.relation || 'مقيّمًا'}، قدّر كل عبارة كما رأيتها فعلًا. سنطلب التقدير نفسه بعد البرنامج للمقارنة. ${RATER_SEES_AR}`
          : `بصفتك ${data.relation || 'مقيّمًا'}، قدّر لكل عبارة مرتين: كيف يمارسها الآن، وكيف كان يمارسها قبل البرنامج. اعتمد على ما رأيته فعلًا. ${RATER_SEES_AR}`}</p>
      </div>
      <Behaviors data={data} pre={pre} />
      {/* سؤال الصلة: وزن لجودة التقدير لا للحساب */}
      <div className="card stack" id="rt-contact-card">
        <p className="q-text" id="rt-contact">كم مرة ترى عمله؟</p>
        <div className="options" role="radiogroup" aria-labelledby="rt-contact" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
          {Object.entries(CONTACT_FREQ_AR).map(([k, l]) => (
            <button key={k} type="button" role="radio" aria-checked={contact === k} className={`opt${contact === k ? ' on' : ''}`} onClick={() => setContact(k)}><span>{l}</span></button>
          ))}
        </div>
      </div>
      {data.questions.map((q, i) => (
        <div key={q.id} className="card stack" id={`${qid(q)}-card`}>
          <div className="row small"><span className="chip dark">{dimOf(q.dimension).title}</span><span className="muted">{i + 1} من {data.questions.length}</span></div>
          <p className="q-text" id={`${qid(q)}-text`}>{q.text}</p>
          <p className="retro-label" id={`${qid(q)}-now`}>{pre ? 'في الأشهر الثلاثة الأخيرة' : 'الآن'}</p>
          {i === 0 && <p className="small muted">اختر «لا أستطيع الحكم» إن لم تشهد الموقف.</p>}
          {scale(q, 'now')}
          {!pre && <p className="retro-label" id={`${qid(q)}-before`}>قبل البرنامج</p>}
          {!pre && scale(q, 'before')}
        </div>
      ))}
      <div className="card stack">
        <h2 style={{ fontSize: 'var(--fs-lead)' }}>ثلاثة أسئلة قصيرة <em className="small muted">(اختيارية)</em></h2>
        {Object.entries(FEEDBACK_OPEN_AR).map(([k, l]) => (
          <label key={k} className="field"><span>{l}</span>
            <textarea className="input" rows={3} maxLength={FEEDBACK_OPEN_MAX} value={open[k] || ''} onChange={(e) => setOpen({ ...open, [k]: e.target.value })} /></label>
        ))}
        {error && <div className="alert err" role="alert">{error}</div>}
        {hint && left > 0 && <p className="small muted" role="status" data-testid="rater-left-hint">{leftHintAr(left)}</p>}
        {/* D18 وD19: إشعار خصوصية المقيّم وسطر موافقته، ويُسجَّل قبوله بإرسال التقدير */}
        <p className="small muted rater-privacy">نحفظ اسمك وبريدك وصلتك بالمشارك وتقديرك {f360 ? 'لتقرير تطويري له يسلّمه مستشاره في جلسة توجيه، ولا يدخل أي تقييم أو شهادة' : 'لقياس أثر البرنامج وحده'}. {f360 ? '' : `${RATER_SEES_AR} `}يُحذف مع بيانات البرنامج عند طلبك، وتراسلنا لذلك من بريدك. بإرسالك التقدير توافق على ذلك وفق <a className="link" href={LEGAL_PATH.privacy} target="_blank" rel="noopener noreferrer">سياسة الخصوصية</a>.</p>
        <div className="row">
          <button className="btn gold" disabled={busy} aria-disabled={left > 0} onClick={submit}>{busy ? 'جارٍ الإرسال…' : left ? `بقي ${left}` : 'أرسل التقدير'}</button>
        </div>
      </div>
    </div>
  );
}
