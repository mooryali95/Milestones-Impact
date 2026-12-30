// ════════════════════════════════════════════════════════════════
// الدخول والتسجيل: بريد ← رمز أو رابط ← (اسم لبريد جديد) · أو مفتاح مرور
// ════════════════════════════════════════════════════════════════
// الاسم يُطلب بعد إثبات ملكية البريد لا قبله، فالشاشة الأولى ترد بالشيء نفسه لكل بريد مسجلًا كان أو جديدًا
// ولا يُعرف منها من سُجّل في البرنامج (التدقيق 2026-11-10). pendingLink: رابط البريد فُتح (/verify) ويحتاج
// اختيار الوجهة أو الاسم، فتبدأ الشاشة منه.
import React, { useEffect, useRef, useState } from 'react';
import { browserSupportsWebAuthn, startAuthentication } from '@simplewebauthn/browser';
import { call } from '../api.js';
import { attribution } from '../attribution.js';
import Captcha from '../Captcha.jsx';
import { captchaGate } from '../captcha.js';
import RoleChoice from '../RoleChoice.jsx';
import { DoorLinks } from '../Doors.jsx';
import KeepBox from '../KeepBox.jsx';
import GoogleButton, { firstNameOf } from '../GoogleButton.jsx';
import logo from '../milestone-impact-inverted.svg';
import { PmLeadersLogo } from '../PmLeadersLogo.jsx';
import IntroVideo from '../IntroVideo.jsx';
import { LEGAL_PATH } from '../../../supabase/functions/leaders-api/labels.js';
import { codeDigits } from '../../../supabase/functions/leaders-api/logic.js';
import { RESEND_SECONDS } from '../labels.js';
import EmailInput from '../../../shared/ui/EmailInput.jsx';
import { PARTICIPANT_VIDEO } from '../../../shared/video/scenes.js';
// شعار الشريك من مصدره الواحد في الموقع: ملف مستقل تطلبه هذه الشاشة وحدها، لا نص داخل قطعتها
import manzoma from '../../../home/assets/brand/partners/manzoma-white.svg';
import '../signin.css';

// شريك هذا المنتج. شريك Milestone Impact العام (القيمة الغارقة) في تذييل الموقع لا هنا
const PARTNER = { name: 'منظومة', href: 'https://manzoma.sa' };

// المشهد: طريق صاعد من معالم فارغة إلى معلم ذهبي ممتلئ. زخرفة لا يقرؤها قارئ الشاشة، ومواضعها في signin.css.
// المعالم خارج الرسم لأنه يتمدد مع المساحة، فتبقى معيّنات متساوية الأضلاع
const RoadToImpact = () => (
  <div className="sgn-road" aria-hidden="true">
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" focusable="false">
      <path d="M100 100C83 100 86 79 69 79" /><path d="M69 79C51 79 50 44 32 44" /><path d="M32 44C15 44 17 0 0 0" />
    </svg>
    <i /><i /><i /><i className="done" />
  </div>
);
// إشعار الخصوصية والشروط قبل زر التسجيل: إكمال التسجيل بعده موافقة تُسجَّل مع نسخة السياسة
const ConsentNote = ({ action }) => (
  <p className="small muted consent-note">
    بضغطك «{action}» توافق على <a className="link" href={LEGAL_PATH.privacy} target="_blank" rel="noopener noreferrer">سياسة الخصوصية</a> و<a className="link" href={LEGAL_PATH.terms} target="_blank" rel="noopener noreferrer">شروط برنامج القادة</a>.
  </p>
);

// تحويل «إتمام التسجيل» في قياس الزيارات: نداء واحد، وغياب السكربت (اختبار، أو حجب) لا يكسر شيئًا
const trackSignupDone = () => { try { window.miTrackEvent?.('signup_done'); } catch { /* القياس لا يُسقط الدخول */ } };

// onKeepSession: الدخول بحساب آخر وعلى الجهاز جلسة محفوظة، والرجوع إليها من أول الورقة في كل خطوة
export default function SignIn({ onSignedIn, initialError, pendingLink, initialEmail, onKeepSession }) {
  const [step, setStep] = useState(pendingLink?.needsName ? 'name' : 'email');   // email | code | name | google
  const [email, setEmail] = useState(pendingLink?.email || initialEmail || '');
  // بريد القادم من أداة (eco-from.js) قد يصل بعد الرسم: يُعبأ به الحقل ما دام فارغًا ولم يبدأ صاحبه خطوة
  useEffect(() => { if (initialEmail) setEmail((v) => v || initialEmail); }, [initialEmail]);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [sponsor, setSponsor] = useState('');
  const [pendingGoogle, setPendingGoogle] = useState(null);
  const [roles, setRoles] = useState(null);   // أدوار البريد الأخرى بعد التحقق: يختار صاحبه وجهته
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError || '');
  const [wait, setWait] = useState(0);
  const codeRef = useRef(null);
  const [org, setOrg] = useState(null);
  const [captchaKey, setCaptchaKey] = useState(null);
  // إثبات ملكية البريد (الرمز أو رابط البريد) يُحفظ لخطوة الاسم: الخادم لا يستهلكه حتى يُنشأ الحساب
  const [proof, setProof] = useState(pendingLink ? { link: pendingLink.link } : null);
  const [via] = useState(attribution);
  // شاشة الانتقال: تظهر فور اكتمال الدخول من جهة المستخدم، وتبقى حتى تُفتح رحلته
  const [entering, setEntering] = useState(null);

  // اسم الجهة يظهر إن جاء الزائر برابطها أو من موقعها
  useEffect(() => {
    // اسم الجهة يظهر لرمز رابطها فقط؛ الموقع المُحيل يُرسل للتحليل ولا يربط بجهة
    if (!via.org) return;
    // الرابط الخاطئ أو لجهة متوقفة يُعلن، فلا يسجّل صاحبه ظانًّا أنه مرتبط بجهته (تدقيق الرحلة 2026-11-14)
    call('org.info', { org: via.org }).then((r) => { if (r.success) setOrg(r.org); else setOrg({ invalid: true, message: r.message }); });
  }, [via]);

  useEffect(() => {
    if (!wait) return undefined;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);
  useEffect(() => { if (step === 'code') codeRef.current?.focus(); }, [step]);

  const start = async (e, captcha) => {
    e?.preventDefault();
    setBusy(true); setError('');
    const res = await call('auth.start', { email, ...via, captcha });
    setBusy(false);
    // الخادم يطلب التحقق البشري: تظهر الأداة، وتعيد الطلب وحدها حين تكتمل
    if (res.code === 'captcha') { const g = captchaGate(res, captcha); setCaptchaKey(g.box); return setError(g.error); }
    setCaptchaKey(null);
    if (!res.success) return setError(res.message);
    setStep('code'); setCode(''); setWait(RESEND_SECONDS);
  };

  // pr: { code } أو { link }. extra: confirm_new بعد اختيار المشاركة، وملف التسجيل الجديد من خطوة الاسم
  const verify = async (pr, extra = {}) => {
    setBusy(true); setError(''); setEntering({ name: (extra.full_name || '').split(' ')[0] });
    const res = await call('auth.verify', { email, ...pr, ...extra });
    setBusy(false);
    if (res.success && res.choose_role) {
      setEntering(null);
      setRoles({ list: res.roles, proof: { email, ...pr }, go: () => { setRoles(null); verify(pr, { ...extra, confirm_new: true }); } });
      return;
    }
    // حساب جديد أُنشئ للتو: حدث التحويل signup_done في قياس الزيارات (بلا أي هوية؛ analytics.js يتجاهله خارج المضيفات المقيسة)
    if (res.success && extra.confirm_new) trackSignupDone();
    if (res.success) return onSignedIn(res);
    setEntering(null);
    if (res.code === 'needs_name') { setProof(pr); setStep('name'); return; }
    setError(res.message);
    // الحقل للقراءة فقط أثناء التحقق لا معطّل، فلا يفقد التركيز؛ ويعود إليه فارغًا لإدخال الرمز من جديد
    if (step === 'code') { setCode(''); codeRef.current?.focus(); }
  };

  const onCode = (v) => {
    // الأرقام المشرقية (٠-٩) تُحوَّل ولا تُمحى: كانت \D تمحوها فيبقى الحقل فارغًا بلا رسالة
    const digits = codeDigits(v);
    setCode(digits);
    if (digits.length === 6) verify({ code: digits });
  };

  // خطوة الاسم: الإثبات نفسه مع الملف، فيُنشأ الحساب ويُستهلك الرمز معًا
  const register = (e) => {
    e.preventDefault();
    verify(proof, {
      confirm_new: true, full_name: name.trim(), phone: phone.trim() || undefined,
      sponsor_code: sponsor.trim() || undefined,
    });
  };
  // رابط البريد لبريد خبير أو منسق جهة يسجّل لأول مرة: وجهة لوحته أولًا، والمشاركة باختياره (الرابط يبقى صالحًا)
  useEffect(() => {
    if (pendingLink?.roles?.length) setRoles({ list: pendingLink.roles, proof: { email: pendingLink.email, link: pendingLink.link }, go: () => { setRoles(null); verify({ link: pendingLink.link }, { confirm_new: true }); } });
  }, []);
  const restart = () => { setStep('email'); setError(''); setProof(null); setCode(''); setName(''); setPhone(''); };

  const passkey = async () => {
    setError('');
    const opt = await call('passkey.auth-options');
    if (!opt.success) return setError(opt.message);
    let response;
    try { response = await startAuthentication({ optionsJSON: opt.options }); }
    catch { return setError('لم يكتمل الدخول بمفتاح المرور. جرّب مرة أخرى أو ادخل بالبريد.'); }
    setBusy(true); setEntering({ name: '' });
    const res = await call('passkey.auth-verify', { response });
    setBusy(false);
    if (res.success) return onSignedIn(res);
    setEntering(null); setError(res.message);
  };

  const google = async (credential, confirm = false) => {
    setError(''); setEntering({ name: firstNameOf(credential) });
    const res = await call('auth.google', { credential, ...via, ...(confirm ? { confirm_new: true, sponsor_code: sponsor.trim() || undefined } : {}) });
    if (res.success && res.confirm_new) {
      setEntering(null); setPendingGoogle({ credential, name: res.name });
      if (res.roles?.length) setRoles({ list: res.roles, proof: { credential }, go: () => { setRoles(null); setStep('google'); } });
      else setStep('google');
      return;
    }
    if (res.success && confirm) trackSignupDone();
    if (res.success) return onSignedIn(res);
    setEntering(null); setError(res.message);
  };

  // لحساب جديد فقط: من له لوحة خبير أو جهة لا يحتاج حساب مشارك، ورمز الجهة الراعية اختياري
  const newcomerExtras = (
    <>
      {!org && (
        <label className="field">
          <span>رمز الجهة الراعية <em>(اختياري، إن رشّحتك جهة للبرنامج)</em></span>
          <input className="input ltr" autoComplete="off" spellCheck={false} maxLength={40} value={sponsor} onChange={(e) => setSponsor(e.target.value)} placeholder="ABC-2026" />
        </label>
      )}
      <div className="role-note small">
        <b>خبير أو مسؤول جهة؟</b> لا تحتاج حساب مشارك. ادخل من <a className="link" href="/x">لوحة الخبير</a> أو <a className="link" href="/org">لوحة الجهة</a>.
      </div>
    </>
  );

  const captchaBox = captchaKey ? (
    <div className="stack">
      <p className="small muted">تحقّق سريع قبل إرسال الرمز.</p>
      <Captcha key={captchaKey.n} siteKey={captchaKey.site} onToken={(t) => start(null, t)} />
    </div>
  ) : null;

  // الذهبي لفعل واحد: Google أولًا، ومن كتب بريده اختار طريقه فينتقل الذهبي إلى زر البريد (signin.css).
  // وإن غاب زر Google (بلا اتصال به) فزر البريد هو الذهبي
  const way = email ? 'mail' : 'google';
  const first = !roles && step === 'email';
  // عنوان واحد لكل شاشة: عنوان المشهد في الأولى، وعنوان الخطوة فيما بعدها فيصير سطر المشهد نصًا
  const Line = first ? 'h1' : 'p';

  return (
    <div className="sgn" data-step={roles ? 'role' : step}>
      {entering && (
        <div className="enter-screen" role="status" aria-live="polite">
          <img src={logo} alt="Milestone Impact" className="enter-logo" />
          <span className="enter-ring" aria-hidden="true" />
          <p>{entering.name ? `أهلًا ${entering.name}، نجهّز رحلتك…` : 'نجهّز رحلتك…'}</p>
        </div>
      )}
      <div className="sgn-scene">
        <RoadToImpact />
        {/* شعار البرنامج مكان سطره المكتوب، واسمه الكامل نصه البديل لقارئ الشاشة */}
        <PmLeadersLogo className="sgn-logo" label="برنامج إدارة المشروعات للقادة" />
        <Line className="sgn-line">ابدأ رحلتك القيادية{' '}<small>من التنفيذ إلى الأثر</small></Line>
        <a className="sgn-partner" href={PARTNER.href} target="_blank" rel="noopener noreferrer" aria-label={`بالشراكة مع ${PARTNER.name}، يفتح في نافذة جديدة`}>
          <span>بالشراكة مع</span><img src={manzoma} alt="" width="52" height="46" />
        </a>
      </div>
      <div className="sgn-paper"><div className="sgn-form stack">
        {onKeepSession && (
          <div className="switch-note small">
            <p>جلستك الحالية محفوظة على هذا الجهاز حتى تدخل بالحساب الآخر.</p>
            <button type="button" className="link" onClick={onKeepSession}>رجوع</button>
          </div>
        )}
        {roles && <RoleChoice roles={roles.list} proof={roles.proof} busy={busy} onParticipant={roles.go} />}
        {!roles && <>
        {org && !org.invalid && (
          <div className="org-ribbon" style={org.color ? { '--org': org.color } : undefined}>
            <span className="org-dot" aria-hidden="true" />
            <div><small>تسجيل عبر</small><b>{org.name}</b><small>برعاية جهتك: الرسوم مغطاة ضمن مقاعد عقدها ومدته. ولمن له حساب غير مرتبط بجهة: يُربط بها عند دخوله</small></div>
          </div>
        )}
        {org?.invalid && (
          <div className="alert info" role="alert">{org.message || 'رابط الجهة غير صالح أو منتهٍ'}. يمكنك المتابعة، ويربطك مسؤول جهتك أو الإدارة بها لاحقًا، أو تكتب رمزها في ملفك.</div>
        )}
        {step === 'email' && (
          <form className="stack" data-tour="doors" data-way={way} onSubmit={start}>
            <div>
              <h2 className="sgn-title">تسجيل الدخول</h2>
              <p className="muted">بحسابك في Google أو برمز يصل بريدك</p>
            </div>
            <GoogleButton onCredential={google} disabled={busy || !!entering} />
            <label className="field">
              <span>البريد الإلكتروني</span>
              <EmailInput className="input ltr" type="email" inputMode="email" autoComplete="username webauthn" required
                value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@company.com" />
            </label>
            <KeepBox />
            {error && <div className="alert err" role="alert">{error}</div>}
            <button className="btn block sgn-mail" disabled={busy || !email}>{busy ? 'لحظة…' : 'إرسال رمز الدخول'}</button>
            {browserSupportsWebAuthn() && (
              <button type="button" className="btn ghost block sgn-key" onClick={passkey} disabled={busy}>الدخول بمفتاح المرور</button>
            )}
          </form>
        )}

        {step === 'name' && (
          <form className="stack" data-tour="doors" onSubmit={register}>
            <div>
              <p className="eyebrow">تسجيل جديد</p>
              <h1 className="sgn-title">أهلًا بك في البرنامج</h1>
              <p className="muted">تحقّقنا من بريدك <b className="ltr">{email}</b>. خطوة أخيرة لإنشاء حسابك.</p>
            </div>
            <label className="field">
              <span>الاسم الكامل</span>
              <input className="input" autoComplete="name" required minLength={3} value={name} onChange={(e) => setName(e.target.value)}
                aria-describedby={name.trim() && name.trim().length < 3 ? 'si-name-hint' : undefined} />
              {/* الزر معطل حتى ثلاثة أحرف: نقول لماذا بدل تعطيل صامت (مراجعة قابلية الاستخدام 2026-11) */}
              {name.trim() && name.trim().length < 3 && <small className="muted" id="si-name-hint">اكتب اسمك الكامل، ثلاثة أحرف على الأقل.</small>}
            </label>
            <label className="field">
              <span>رقم الجوال <em>(يمكنك إكماله في ملفك)</em></span>
              <input className="input ltr" type="tel" inputMode="tel" autoComplete="tel" value={phone}
                onChange={(e) => setPhone(e.target.value)} placeholder="05XXXXXXXX" />
            </label>
            {newcomerExtras}
            {error && <div className="alert err" role="alert">{error}</div>}
            <ConsentNote action="أنشئ حسابي" />
            <button className="btn block" disabled={busy || name.trim().length < 3}>{busy ? 'لحظة…' : 'أنشئ حسابي'}</button>
            <button type="button" className="link small" onClick={restart}>ابدأ من جديد</button>
          </form>
        )}

        {step === 'google' && pendingGoogle && (
          <form className="stack" onSubmit={(e) => { e.preventDefault(); google(pendingGoogle.credential, true); }}>
            <div>
              <p className="eyebrow">تسجيل جديد</p>
              <h1 className="sgn-title">{pendingGoogle.name ? `أهلًا ${pendingGoogle.name.split(' ')[0]}` : 'أهلًا بك في البرنامج'}</h1>
              <p className="muted">ننشئ لك حساب مشارك في برنامج القادة.</p>
            </div>
            {newcomerExtras}
            {error && <div className="alert err" role="alert">{error}</div>}
            <ConsentNote action="أنشئ حسابي مشاركًا" />
            <button className="btn block" disabled={busy || !!entering}>أنشئ حسابي مشاركًا</button>
            <button type="button" className="link small" onClick={() => { setStep('email'); setPendingGoogle(null); setError(''); }}>رجوع</button>
          </form>
        )}

        {step === 'code' && (
          <div className="stack" data-tour="doors">
            <div>
              <p className="eyebrow">تحقّق من بريدك</p>
              <h1 className="sgn-title">أرسلنا لك رابطًا ورمزًا</h1>
              <p className="muted">أرسلناهما إلى <b className="ltr">{email}</b>. اضغط الرابط، أو أدخل الرمز هنا.</p>
            </div>
            <input ref={codeRef} className="input code-input" inputMode="numeric" autoComplete="one-time-code"
              aria-label="رمز التحقق" value={code} onChange={(e) => onCode(e.target.value)} placeholder="••••••" readOnly={busy} aria-busy={busy} />
            {error && <div className="alert err" role="alert">{error}</div>}
            <div className="row between small sgn-again">
              <button className="link" onClick={restart}>بريد آخر</button>
              {wait ? <span className="muted">إعادة الإرسال بعد {wait} ثانية</span>
                : <button className="link" onClick={start} disabled={busy}>أعد إرسال الرمز</button>}
            </div>
            <p className="muted small">لم يصل؟ تفقّد مجلد الرسائل غير المرغوبة.</p>
          </div>
        )}
        {captchaBox}
        </>}
        {first && (
          <div className="sgn-links">
            <IntroVideo label={PARTICIPANT_VIDEO.label} />
            <nav aria-label="لوحات أخرى"><DoorLinks here="participant" /></nav>
          </div>
        )}
      </div></div>
    </div>
  );
}
