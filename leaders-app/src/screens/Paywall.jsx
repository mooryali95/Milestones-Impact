// ════════════════════════════════════════════════════════════════
// بوابة الدفع: القياس المبدئي ثم إكمال البرنامج، عبر صفحة دفع Creem باسم المشارك
// ════════════════════════════════════════════════════════════════
// الحق لا يُمنح من هنا: يمنحه الخادم من إشعار Creem الموقّع. بعد العودة من الدفع ننتظر التأكيد
// ونعيد قراءة الحساب حتى يظهر الحق، ومن رعته جهة لا يرى هذه الشاشة أصلًا.
import React, { useEffect, useRef, useState } from 'react';
import { call } from '../api.js';
import { CalmFacade } from '../calm.jsx';
import { Row, RowLink, StepHead } from '../step.jsx';
import { moneyAr } from '../money.js';
import { fmtDate, PHONE_UI } from '../labels.js';
import { countAr, LEGAL_PATH } from '../../../supabase/functions/leaders-api/labels.js';
import { flagsOf, programPackageAr } from '../features.js';
import { opensProvisional, provesAr, provisionalOf } from '../level-state.js';
import { planSpanDays } from '../../../supabase/functions/leaders-api/stage-windows.js';
import { taxNote } from '../../../supabase/functions/_shared/creem-product.js';
import EmailInput from '../../../shared/ui/EmailInput.jsx';

const COPY = {
  assessment: {
    title: 'القياس المبدئي',
    lead: 'قياس معاير في المعالم والأثر والقيادة، يحدد مستواك في كل بُعد ويبني عليه مسارك من بين مسارات البرنامج.',
    // D04: يُفصح قبل القياس أن نتيجته تحدد المسار لا السعر
    points: (me) => ['نتيجة فورية بمستواك في الأبعاد الثلاثة', 'ملف تعريف يشرح نقاط قوتك وأولويتك', `نتيجتك تحدد مسارك لا سعرك: رسم البرنامج واحد لكل المسارات، ويُدفع بعد ${opensProvisional(me) ? 'ظهور نتيجتك' : 'اعتماد مسارك'}`],
    priceNote: 'رسم رمزي يؤكد جدّية التسجيل',
    cta: 'ادفع وابدأ القياس',
  },
  program: {
    title: 'أكمل رحلتك في البرنامج',
    // نص الباقة من مفاتيح الميزات في me.features (D04 وD17): لا وعد بما لم يُظهَر، فيُبنى عند العرض (lead دالة)
    lead: (ft, provisional) => `${provisional ? 'ظهر مستواك المبدئي.' : 'اعتُمد مسارك بعد مراجعة المستشار.'} أكمل البرنامج لتفتح رحلتك كاملة: ${programPackageAr(ft)}.`,
    points: () => ['رحلة تأهيل على مقاس مستواك', 'مشروع حقيقي من جهتك بمعالم وتقييم خبير', 'تقييم ختامي وشهادة موثقة'],
    cta: 'ادفع وأكمل البرنامج',
  },
};
const NOT_YET = 'لم يصلنا تأكيد الدفع بعد. إن خُصم المبلغ فسيُفعَّل حقك خلال دقائق تلقائيًا، أو تواصل معنا.';

// notice: ما يُقال فوق الدفع من خارجه (طلب إعادة القياس)، ويبقى أثناء انتظار التأكيد
export default function Paywall({ item, me, notice = null, onUpdate }) {
  const c = COPY[item];
  const provisional = provisionalOf(me.profile);
  const price = me.access?.prices?.[item] ?? null;   // بلا سعر من الخادم لا يُعرض رقم، وصفحة الدفع تعرضه
  const cur = me.access?.prices?.currency || 'USD';
  // خصم القادم من أداة: على رسم البرنامج وحده، والسعر المخصوم يحسبه الخادم
  const disc = item === 'program' ? me.access?.prices?.discount : null;
  const was = disc?.program_was ?? 0;
  // نمط ضريبة منتج Creem من آخر فحص للإدارة (creem-product.js)؛ إن لم يُعرف تبقى الجملة العامة وحدها
  const tax = taxNote(me.access?.prices?.tax?.[item]);
  // انشغال وخطأ لكل نموذج وحده: الدفع لا يعطّل الرمز ولا طلب الرعاية، وكل رسالة تحت نموذجها
  const [busy, setBusy] = useState(false);          // زر الدفع
  const [err, setErr] = useState('');
  const [codeBusy, setCodeBusy] = useState(false);
  const [codeErr, setCodeErr] = useState('');
  const [claimBusy, setClaimBusy] = useState(false);
  const [claimErr, setClaimErr] = useState('');
  // الرجوع من صفحة الدفع بزر المتصفح يعيد الصفحة من ذاكرته بحالتها «نفتح صفحة الدفع…»، فيعلق الزر:
  // تُعاد حالته عند كل ظهور للصفحة، وبعد مهلة إن لم يغادر المتصفح الصفحة أصلًا
  useEffect(() => {
    const reset = () => setBusy(false);
    window.addEventListener('pageshow', reset);
    return () => window.removeEventListener('pageshow', reset);
  }, []);
  const [confirming, setConfirming] = useState(() => new URLSearchParams(location.search).get('paid') === item);
  const [code, setCode] = useState('');
  // عاد من الدفع ولم يصل التأكيد: الزر البارز «تحقق»، والدفع من جديد رابط تحته، فلا يُدفع الرسم مرتين
  const [late, setLate] = useState(false);
  const [checking, setChecking] = useState(false);
  const [sponsorOpen, setSponsorOpen] = useState(false);
  const [cancelErr, setCancelErr] = useState('');
  // أرسل الطلب من هذه الشاشة: التركيز إلى حاله حين يظهر، فالنموذج الذي كان فيه زال
  const pendingNote = useRef(null);
  const justSent = useRef(false);
  const codeInput = useRef(null);
  const [claim, setClaim] = useState(null);   // { typed_name, contact_email } حين يفتح «رشّحتني جهة ولا أملك رمزًا»
  const req = me.access?.request;
  useEffect(() => { if (justSent.current && req?.status === 'pending') { justSent.current = false; pendingNote.current?.focus(); } }, [req?.status]);
  const reload = async () => { const m = await call('me'); if (m.success) onUpdate(m); };
  const sendClaim = async (e) => {
    e.preventDefault(); setClaimBusy(true); setClaimErr('');
    const r = await call('sponsor.request', claim);
    setClaimBusy(false);
    if (r.success) { justSent.current = true; setClaim(null); reload(); } else setClaimErr(r.message || 'تعذّر إرسال الطلب، حاول بعد قليل');
  };

  // بعد العودة من Creem: ننتظر إشعار الدفع حتى 45 ثانية
  useEffect(() => {
    if (!confirming) return undefined;
    history.replaceState(null, '', location.pathname);
    let n = 0;
    const t = setInterval(async () => {
      n += 1;
      const r = await call('me');
      if (r.success && r.access?.[item]) { clearInterval(t); onUpdate(r); }
      else if (n >= 18) { clearInterval(t); setConfirming(false); setLate(true); setErr(NOT_YET); }
    }, 2500);
    return () => clearInterval(t);
  }, [confirming, item, onUpdate]);

  const check = async () => {
    setChecking(true); setErr('');
    const r = await call('me');
    setChecking(false);
    if (r.success && r.access?.[item]) return onUpdate(r);
    setErr(r.success ? NOT_YET : r.message);
  };
  const cancelClaim = async () => {
    setCancelErr('');
    const r = await call('sponsor.cancel');
    if (r.success) reload(); else setCancelErr(r.message || 'تعذّر إلغاء الطلب، حاول بعد قليل');
  };
  const pay = async () => {
    setBusy(true); setErr('');
    const r = await call('pay.checkout', { item });
    if (r.success && r.url) { setTimeout(() => setBusy(false), 8000); location.href = r.url; return; }
    setBusy(false);
    if (r.success && r.entitled) { const m = await call('me'); if (m.success) onUpdate(m); return; }
    setErr(r.message);
  };
  const sponsor = async (e) => {
    e.preventDefault(); setCodeBusy(true); setCodeErr('');
    const r = await call('me.sponsor-code', { sponsor_code: code.trim() });
    setCodeBusy(false);
    if (r.success) onUpdate(r); else setCodeErr(r.message || 'تعذّر التحقق من الرمز، حاول بعد قليل');
  };

  if (confirming) {
    return (
      <div className="page stp pay-card">
        <div role="status" aria-live="polite">
          <StepHead main title="نؤكد دفعتك…"><p>تصلنا موافقة بوابة الدفع خلال ثوانٍ، ثم تُفتح {item === 'assessment' ? 'القياس' : 'رحلتك'} تلقائيًا.</p></StepHead>
          <div className="spinner" aria-hidden="true" />
        </div>
        {notice && <div className="pay-notice">{notice}</div>}
      </div>
    );
  }
  const track = item === 'program' ? me.profile?.track?.title : null;
  return (
    <div className="page stp pay-card">
      <StepHead main title={c.title}>
        <p>{typeof c.lead === 'function' ? c.lead(flagsOf(me), provisional) : c.lead}</p>
        {/* هوية المشارك مساره (ملف تعريفه)، لا مستوى ملخص (قرار المالك 2026-11-25) */}
        {track && <p>{provisional ? 'مسارك المبدئي' : 'مسارك'}: <b>{track}</b></p>}
        {item === 'program' && provisional && <p data-testid="pay-proves">{provesAr(me.journey)}.</p>}
      </StepHead>
      {notice && <div className="pay-notice">{notice}</div>}
      {req?.status === 'pending' && (
        <div className="pay-claim-note" role="status" ref={pendingNote} tabIndex={-1}>
          <b>طلب رعاية «{req.typed_name}» قيد المراجعة</b>
          <span>نتحقق منه خلال يومي عمل ونراسلك. يمكنك الانتظار، أو البدء الآن بالدفع؛ وإن تأكدت رعايتك يُعفى إكمال البرنامج تلقائيًا.</span>
          {cancelErr && <div className="alert err" role="alert">{cancelErr}</div>}
          <button type="button" className="link small" onClick={cancelClaim}>ألغِ الطلب</button>
        </div>
      )}
      <ul className="pay-points">{c.points(me).map((x) => <li key={x}>{x}</li>)}</ul>
      {price != null && <div className="pay-price">{was > price && <s dir="ltr" data-price-was>{moneyAr(was, cur)}</s>}<b dir="ltr">{moneyAr(price, cur)}</b>{was > price && <span className="pay-eco" data-eco-discount>خصم عضو المنظومة {disc.pct}%</span>}<span>دفعة واحدة · بطاقة أو Apple Pay</span>{c.priceNote && <span>{c.priceNote}</span>}{tax && <span className="pay-tax" data-tax>{tax}</span>}</div>}
      <div className="stp-do">
        {err && <div className="alert err" role="alert">{err}</div>}
        {late
          ? <button type="button" className="btn gold" disabled={checking} onClick={check}>{checking ? 'نتحقق…' : 'تحقق من الدفع'}</button>
          : <button type="button" className="btn gold" disabled={busy} onClick={pay}>{busy ? 'نفتح صفحة الدفع…' : c.cta}</button>}
        {late && <div className="e-side"><button type="button" className="link" disabled={busy} onClick={pay}>{busy ? 'نفتح صفحة الدفع…' : 'لم أُكمل الدفع، افتح صفحته من جديد'}</button></div>}
      </div>
      <div className="pay-fine small muted">
        <p>الدفع عبر Creem بصفحة آمنة باسمك وبريدك، ويصلك الإيصال على {me.participant.email}.</p>
        {/* إفصاح السعر والضريبة والشروط قبل الدفع (نظام التجارة الإلكترونية) */}
        <p>السعر بالدولار الأمريكي. تُحصَّل الضرائب المطبقة (ومنها ضريبة القيمة المضافة في السعودية) عند الدفع عبر Creem بوصفه البائع الرسمي وتظهر في الإيصال. بالدفع توافق على <a className="link" href={LEGAL_PATH.terms} target="_blank" rel="noopener noreferrer">الشروط</a> و<a className="link" href={LEGAL_PATH.refund} target="_blank" rel="noopener noreferrer">سياسة الاسترداد</a>.</p>
        {req?.status === 'rejected' && <p>لم نتمكن من تأكيد رعاية «{req.typed_name}»{req.reason ? `: ${req.reason}` : ''}.</p>}
      </div>
      <div className="stp-rows">
        {!me.participant.organization_linked && req?.status !== 'pending' && (
          <Row id="sponsor" title="رشّحتك جهة؟ رمزها يعفيك من الرسوم" open={sponsorOpen} onToggle={(e) => setSponsorOpen(e.currentTarget.open)}>
            {claim ? (
              <form className="pay-sponsor" onSubmit={sendClaim}>
                <span>اكتب اسم الجهة التي رشّحتك، ونتحقق من رعايتها لك.</span>
                <input className="input" autoFocus required minLength={2} maxLength={200} value={claim.typed_name} onChange={(e) => setClaim({ ...claim, typed_name: e.target.value })} placeholder="اسم الجهة الراعية" aria-label="اسم الجهة الراعية" />
                <EmailInput className="input ltr" type="email" maxLength={254} value={claim.contact_email} onChange={(e) => setClaim({ ...claim, contact_email: e.target.value })} placeholder="بريد مسؤول الجهة (اختياري)" aria-label="بريد مسؤول الجهة" />
                {claimErr && <div className="alert err" role="alert">{claimErr}</div>}
                <div className="row"><button className="btn ghost" disabled={claimBusy || claim.typed_name.trim().length < 2}>{claimBusy ? 'نرسل…' : 'أرسل طلب التحقق'}</button>
                  <button type="button" className="link" onClick={() => { setClaim(null); setClaimErr(''); requestAnimationFrame(() => codeInput.current?.focus()); }}>إلغاء</button></div>
              </form>
            ) : (
              <form className="pay-sponsor" onSubmit={sponsor}>
                <div className="row">
                  <input ref={codeInput} className="input ltr grow" maxLength={40} autoComplete="off" spellCheck={false} value={code} onChange={(e) => setCode(e.target.value)} placeholder="رمز الجهة" aria-label="رمز الجهة الراعية" aria-invalid={!!codeErr} />
                  <button className="btn ghost" disabled={codeBusy || code.trim().length < 4}>{codeBusy ? 'نتحقق…' : 'تحقق'}</button>
                </div>
                {codeErr && <div className="alert err" role="alert">{codeErr}</div>}
                <button type="button" className="link" onClick={() => setClaim({ typed_name: me.participant.organization_name || '', contact_email: '' })}>رشّحتني جهة ولا أملك رمزًا</button>
              </form>
            )}
          </Row>
        )}
        {item === 'program' && <PathRow journey={me.journey} provisional={provisional} />}
      </div>
    </div>
  );
}

// المسار المعتمد من مصدره (D04): مراحل الرحلة وأبوابها ونماذجها ومدتها كما يبنيها الخادم لمستوى المشارك.
// المدة من خطة الرحلة (planSpanDays، R3b): المراحل التي تسير معًا تأخذ أطولها بإزاحتها لا مجموعها
export function pathOf(journey = []) {
  const items = journey.flatMap((s) => s.items || []);
  const days = planSpanDays(journey);
  // المسار المستمر (T1) يسير بجانب المراحل: لا يُعد في عددها، ولا يطيل المدة (planSpanDays يستبعده)
  // والخدمة (T2) لمن يريد: لا تُعد في المراحل
  const seq = journey.filter((s) => s.lane !== 'track' && s.lane !== 'service');
  // رحلة السبرنتات تُسمى بوحدتها وما فيها، لا بعدد المراحل كلها
  const sprints = seq.filter((s) => s.sprint);
  return {
    ...(sprints.length ? { sprints: { unit: sprints[0].sprint.unit, titles: sprints.map((s) => s.title_ar).filter(Boolean) } } : {}),
    stages: seq.length,
    readings: items.filter((i) => i.kind === 'reading').length,
    models: items.filter((i) => i.kind === 'model').length,
    weeks: days ? Math.max(1, Math.round(days / 7)) : null,
    titles: seq.map((s) => s.title_ar).filter(Boolean),
  };
}

function PathRow({ journey, provisional = false }) {
  const p = pathOf(journey);
  if (!p.stages) return null;
  return (
    <Row id="path" title={provisional ? 'ما في مسارك المبدئي' : 'ما في مسارك المعتمد'} value={p.weeks ? `نحو ${weeksAr(p.weeks)}` : null}>
      <ul className="pay-points">
        {p.sprints ? <li>{p.sprints.unit} بعد {p.sprints.unit}، {p.sprints.titles.length} في رحلتك: {p.sprints.titles.join('، ')}</li> : <li>{countAr(p.stages, 'مرحلة واحدة', 'مرحلتان', 'مراحل', 'مرحلة')}: {p.titles.join('، ')}</li>}
        {p.readings > 0 && <li>{p.readings} من أنشطة القراءة في الكتاب بمستواك</li>}
        {p.models > 0 && <li>{p.models} من النماذج التطبيقية يراجعها مستشارك</li>}
        {p.weeks && <li>نحو {weeksAr(p.weeks)} من بداية دفعتك</li>}
      </ul>
    </Row>
  );
}

// شاشتا الانتظار: الحال، والموعد، و«لا يلزمك شيء الآن». بلا زر بارز، فلا فعل على المشارك فيهما.
// مخرج ظاهر أثناء الانتظار (تدقيق الهاتف 2026-12-18): لا شريط تبويب في هذه الحال، فلا يبقى المخرج في القائمة المخفية وحدها
export function WaitLinks({ onProfile, onMessages }) {
  if (!onProfile && !onMessages) return null;
  return (
    <nav className="stp-rows" aria-label={PHONE_UI.waitingLinks} data-testid="wait-links">
      {onMessages && <RowLink title={PHONE_UI.messages} onClick={onMessages} />}
      {onProfile && <RowLink title={PHONE_UI.profile} onClick={onProfile} />}
    </nav>
  );
}
const waitPicture = (n) => <CalmFacade wide n={n} next total={4} />;

// بانتظار اعتماد المسار (D04): حالة مؤرخة بموعد معلن، ولا بوابة دفع قبل الاعتماد. موعد مضى يُقال كما هو، لا وعدًا جديدًا
export function AwaitingApproval({ me, onProfile, onMessages, now = Date.now() }) {
  const at = me.baseline_submitted_at ? new Date(me.baseline_submitted_at) : null;
  const due = at ? businessDays(at, 2) : null;
  const over = due && now > new Date(due).setHours(23, 59, 59, 999);
  const fmt = (d) => fmtDate(d, { weekday: 'long', day: 'numeric', month: 'long' });
  return (
    <div className="page stp pay-card">
      <StepHead main picture={waitPicture(3)} title="مسارك قيد الاعتماد">
        <p className="stp-line" role="status">{over
          ? `يراجع المستشار نتيجتك ليعتمد مسارك. كان الموعد ${fmt(due)}، وتأخر عنه.`
          : `يراجع المستشار نتيجتك ويعتمد مسارك خلال يومي عمل${due ? `، أي قبل نهاية ${fmt(due)}` : ''}.`}</p>
      </StepHead>
      <div className="pay-wait">
        <p><b>لا يلزمك شيء الآن.</b> يصلك بريد حين يُعتمد، فيه مسارك المعتمد بأبوابه ونماذجه، ومعه خطوة إكمال التسجيل إن لم ترعك جهة.</p>
        <p className="muted">{me.profile?.track?.title && <>مسارك المبدئي: <b>{me.profile.track.title}</b>. </>}{at && `أنهيت القياس في ${fmt(at)}.`}</p>
      </div>
      <WaitLinks onProfile={onProfile} onMessages={onMessages} />
    </div>
  );
}

export const weeksAr = (n) => (n === 1 ? 'أسبوع' : n === 2 ? 'أسبوعين' : n <= 10 ? `${n} أسابيع` : `${n} أسبوعًا`);

// يوما عمل في السعودية: الجمعة والسبت عطلة
export function businessDays(from, n) {
  const d = new Date(from);
  let left = n;
  while (left > 0) { d.setDate(d.getDate() + 1); if (![5, 6].includes(d.getDay())) left -= 1; }
  return d;
}

// رعاية بانتظار الاعتماد (D20): سجّل برعاية جهته بعد امتلاء مقاعد العقد أو خارج مدته. لا بوابة دفع،
// ولا ما يكشف بيانات الجهة، وملفه وقياسه محفوظان حتى يُحسم القرار خلال يومي عمل.
export { seatHold } from '../gates.js';
// assessed: امتلاء المقاعد يوقفه بعد ملفه وقبل قياسه، فلا يُقال إن له قياسًا
export function SponsorshipPending({ onProfile, onMessages, assessed = false } = {}) {
  return (
    <div className="page stp pay-card">
      <StepHead main picture={waitPicture(assessed ? 3 : 2)} title="رعايتك بانتظار الاعتماد">
        <p className="stp-line" role="status">سجّلت برعاية جهتك، ونستكمل اعتماد رعايتك مع مسؤولها خلال يومي عمل، ونراسلك بالنتيجة.</p>
      </StepHead>
      <div className="pay-wait"><p><b>لا يلزمك شيء الآن.</b> {assessed ? 'ملفك وقياسك محفوظان' : 'ملفك محفوظ'}، ولا يُطلب منك دفع في هذه الأثناء.</p></div>
      <WaitLinks onProfile={onProfile} onMessages={onMessages} />
    </div>
  );
}
