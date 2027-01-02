// ════════════════════════════════════════════════════════════════
// الدخول: البريد ← رمز البريد ← رمز تطبيق المصادقة لمن فعّله، أو مفتاح المرور
// ════════════════════════════════════════════════════════════════
import React, { useEffect, useRef, useState } from 'react';
import { call, validEmail } from '../api.js';
import { passkeyCancelled, passkeyGet, passkeySupported } from '../passkey.js';
import { codeDigits } from '../../../supabase/functions/leaders-api/logic.js';
import EmailInput from '../../../shared/ui/EmailInput.jsx';
import { usePhoneUi } from '../mobile-ui.js';
import { maskEmail, who } from '../who.js';
import '../login.css';
import { unitAr } from '../../../supabase/functions/leaders-api/count-ar.js';

const LOGO = '/assets/milestone-impact-inverted.svg';
const svg = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: 'false' };
// مفتاح المرور: مفتاح برأس دائري، رمزه المعتاد في واجهات الدخول
const PasskeyIcon = () => (
  <svg {...svg}><circle cx="8" cy="8" r="4" /><path d="M10.8 10.8 20 20M16.5 16.5l2-2M14 14l1.6-1.6" /></svg>
);
// الشريك في لوحة الإدارة وفي كل ما هو عام: القيمة الغارقة وحدها (قرار المالك 2026-12-26). ومنظومة شريك منتج «إدارة المشروعات للقادة» في موضعه
const PARTNER = { href: 'https://sunkvalue.com', name: 'القيمة الغارقة' };
// معيّن يقع على الماء فتتسع حلقاته: معلم واحد وأثره. زخرفة لا تُقرأ
const RINGS = [70, 150, 250, 370, 510, 670, 850];
const Ripple = () => (
  <svg className="lgn-fx" viewBox="0 0 1000 620" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
    <path className="lgn-fall" d="M500 0V318" />
    <g>{RINGS.map((r, i) => <ellipse key={r} cx="500" cy="430" rx={r} ry={r * 0.27} style={{ '--i': i }} />)}</g>
    <path className="lgn-dot" d="M500 318l26 26-26 26-26-26Z" />
  </svg>
);
const Err = ({ msg }) => (msg ? <div className="login-error show" id="login-err" role="alert">{msg}</div> : null);

// البريد الطويل ينكسر قبل النقطة و@ لا في وسط الكلمة
const breakable = (v) => v.split(/(?=[@.])/).map((x, i) => <React.Fragment key={i}>{i > 0 && <wbr />}{x}</React.Fragment>);

// المساعدة المطوية مصدر واحد للخطوتين: قبل الرمز تدل على شاشته، وعندها زر الاستعادة ظاهر تحتها فلا يُعاد ذكره.
// الاستعادة في الخادم لمفتاح المرور وتطبيق المصادقة وحدهما، وبعدها يدخل صاحبها برمز بريده، فمن فقد بريده يدله النص على المالك
const Help = ({ atCode = false }) => (
  <details className="lgn-help">
    <summary>{atCode ? 'لم يصلك الرمز؟' : 'تعذّر الدخول؟'}</summary>
    <p>تأكد أن البريد هو المسجّل لك في لوحة الإدارة، وابحث عن رسالة الرمز في الوارد والرسائل غير المرغوبة. ومن فعّل تطبيق المصادقة يُدخل رمزه بعد رمز البريد، ومن جعل دخوله بمفتاح المرور وحده لا يصله رمز. {!atCode && 'وإن فقدت مفتاح المرور أو تطبيق المصادقة فاطلب الاستعادة من شاشة الرمز بعد إدخال بريدك. '}وإن فقدت بريدك نفسه فتواصل مع مالك اللوحة.</p>
  </details>
);

// معدود المهلة: ثانيتين، ثم 3 إلى 10 ثوانٍ، ثم ثانية
const secondsAr = (n) => (n === 1 ? 'ثانية' : n === 2 ? 'ثانيتين' : <><bdi>{n}</bdi> {unitAr(n, 'ثوانٍ', 'ثانية')}</>);

// مهلة إعادة إرسال الرمز، وهي مهلة الخادم نفسها (OTP_COOLDOWN_MS في admin-api): قبلها يرد 429
const RESEND_WAIT = 60;

// known: بريد من دخل من هذا الجهاز من قبل (who.js). title وnotice: عنوان الشاشة وسبب الوصول إليها كما يكتبهما من فتحها (App.jsx: انتهاء الجلسة)، وinitialEmail: بريد من انتهت جلسته
export default function Login({ onSignedIn, title = 'تسجيل الدخول', notice = '', initialEmail = '', known: knownAtOpen = '' }) {
  // من دخل من هذا الجهاز واختار البقاء: يُعرض بريده مقنّعًا فيدخل بضغطة، و«لست أنت؟» يمحوه
  const [known, setKnown] = useState(knownAtOpen);
  const [keep, setKeep] = useState(false);
  const [step, setStep] = useState('email');
  const [email, setEmail] = useState(initialEmail || knownAtOpen);
  const [code, setCode] = useState('');
  // رمز التطبيق عامل ثانٍ بعد رمز البريد: يظهر حقله حين يرد الخادم need_totp على رمز بريد صحيح (admin-api login_factors.ts)
  const [totp, setTotp] = useState('');
  const [needTotp, setNeedTotp] = useState(false);
  const totpRef = useRef(null);
  const [busy, setBusy] = useState('');
  const [error, showError] = useState('');
  // الخانة التي يخصها الخطأ: تُعلَّم ويُربط بها ويُنقل التركيز إليها
  const [bad, setBad] = useState('');
  // خطأ مفتاح المرور تحت زره، فلا يُقرأ خطأً في خانة البريد
  const [keyError, setKeyError] = useState('');
  const setError = (text, at = '') => { showError(text); setKeyError(''); setBad(at); if (at) document.getElementById(at)?.focus(); };
  const marks = (id) => (bad === id ? { 'aria-invalid': true, 'aria-describedby': 'login-err' } : {});
  // رد الخادم كما هو، في سطر واحد تحت العنوان. لا يرسل رمز البريد لمن جعل دخوله بمفتاح المرور وحده، ورده واحد لكل بريد،
  // فلا تقول الواجهة «أرسلناه» من عندها أبدًا (تدقيق الجاهزية admin-core-7)
  const [info, setInfo] = useState('');
  // ينتظر ردًا جديدًا: السطر يحفظ ارتفاعه فلا يقفز النموذج، ثم يُمرَّر الرد (أو خطؤه) إلى الشاشة لأن الزر قد يكون بعيدًا تحته
  const noteRef = useRef(null);
  const [held, setHeld] = useState(0);
  const awaited = useRef(false);
  const awaitReply = (what) => { setHeld(noteRef.current?.offsetHeight || 0); setBusy(what); setError(''); setInfo(''); awaited.current = true; };
  const [wait, setWait] = useState(0);
  const codeRef = useRef(null);
  // طبقة الهاتف (العلم وعرض الهاتف، وتلميح الجهاز قبل الدخول في mobile-ui.js): مفتاح المرور أولًا لأنه أسرع دخول على الهاتف
  // ولا ينتظر بريدًا، ولا تركيز تلقائي على البريد فلا تغطي لوحة المفاتيح الشاشة قبل أن يختار المدير طريقته
  const phoneUi = usePhoneUi();
  const passkeyFirst = (phoneUi || !!known) && passkeySupported();

  useEffect(() => { if (step === 'code') codeRef.current?.focus(); }, [step]);
  useEffect(() => {
    if (!awaited.current || !(info || error)) return;
    awaited.current = false;
    (error ? document.getElementById('login-err') : noteRef.current)?.scrollIntoView?.({ block: 'nearest' });
  }, [info, error]);
  useEffect(() => { if (needTotp) totpRef.current?.focus(); }, [needTotp]);
  useEffect(() => {
    if (!wait) return undefined;
    const t = setTimeout(() => setWait((w) => Math.max(0, w - 1)), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const sendEmail = async (e) => {
    e?.preventDefault();
    if (busy) return;
    setError('');
    const v = email.trim();
    if (!validEmail(v)) return setError('يرجى إدخال بريد إلكتروني صحيح', 'loginEmail');
    setBusy('send');
    const d = await call('login-send', { email: v });
    setBusy('');
    if (!d.success) return setError(d.message || 'البريد غير مسجّل');
    setInfo(d.message || '');
    setWait(RESEND_WAIT);
    setStep('code');
  };

  const resendCode = async () => {
    if (busy || wait) return;
    awaitReply('resend');
    const d = await call('login-send', { email: email.trim() });
    setBusy('');
    if (d.success) { setInfo(d.message || ''); setWait(RESEND_WAIT); } else setError(d.message);
  };

  const verify = async (e) => {
    e?.preventDefault();
    if (busy) return;
    setError('');
    if (!/^\d{6}$/.test(code.trim())) return setError('الرمز 6 أرقام', 'loginCode');
    if (needTotp && !/^\d{6}$/.test(totp.trim())) return setError('رمز التطبيق 6 أرقام', 'loginTotp');
    setBusy('verify');
    const d = await call('login-verify', { email: email.trim(), code: code.trim(), ...(keep && { remember: true }), ...(needTotp ? { totp: totp.trim() } : {}) });
    setBusy('');
    if (d.code === 'need_totp') { setNeedTotp(true); setInfo(d.message || ''); return undefined; }
    if (!d.success || !d.user || !d.token) {
      // بعد ظهور حقل التطبيق يبقى رمز البريد صالحًا في مدته، فيُمسح رمز التطبيق وحده
      if (needTotp) setTotp(''); else setCode('');
      return setError(d.message || 'الرمز غير صحيح أو منتهي الصلاحية', needTotp ? 'loginTotp' : 'loginCode');
    }
    onSignedIn(d.token, { ...d.user, email: d.user.email || email.trim() }, keep);
  };

  const withPasskey = async () => {
    if (busy) return;
    setError('');
    setBusy('passkey');
    try {
      const o = await call('passkey-login-options');
      if (!o.success) throw new Error(o.message);
      const response = await passkeyGet(o.options);
      const d = await call('passkey-login-verify', { response, ...(keep && { remember: true }) });
      if (!d.success || !d.token) throw new Error(d.message || 'تعذّر الدخول');
      onSignedIn(d.token, d.user, keep);
    } catch (err) {
      if (!passkeyCancelled(err)) setKeyError(err.message || 'تعذّر الدخول بمفتاح المرور');
    } finally { setBusy(''); }
  };

  const passkeyBtn = (cls) => <><button className={cls} type="button" onClick={withPasskey} disabled={!!busy}><PasskeyIcon />{busy === 'passkey' ? 'بانتظار مفتاح المرور…' : 'ادخل بمفتاح المرور'}</button><Err msg={keyError} /></>;
  const forget = () => { who.set(''); setKnown(''); setEmail(''); setError(''); };
  const stayBox = (
    <label className="lgn-stay"><input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} />
      <span>ابقني داخلًا للاطلاع 30 يومًا<small>على جهازك الخاص وحده. التعديل والتنزيل يطلبان البصمة أو الرمز.</small></span>
    </label>
  );
  return (
    <div id="screen-login" className="lgn">
      <aside className="lgn-scene" aria-label="لوحة الإدارة">
        <Ripple />
        <img className="lgn-logo" src={LOGO} alt="Milestone Impact" width="176" height="80" />
        <h1 className="lgn-line">لوحة الإدارة<small>من النية إلى الأثر</small></h1>
        <a className="lgn-partner" href={PARTNER.href} target="_blank" rel="noopener noreferrer" aria-label={`بالشراكة مع ${PARTNER.name} (يفتح في نافذة جديدة)`}>
          <span>بالشراكة مع</span><i className="lgn-sv" aria-hidden="true" /><b>{PARTNER.name}</b>
        </a>
      </aside>

      <main className="lgn-paper">
        {step === 'email' ? (
          <form className="lgn-form" onSubmit={sendEmail} noValidate>
            <div role={notice ? 'alert' : undefined}>
              <h2>{known && !notice ? 'أهلًا بعودتك' : title}</h2>
              <p className="lgn-sub">{notice || (passkeyFirst ? 'بمفتاح المرور، أو برمز يصل بريدك' : 'رمز يصل بريدك، بلا كلمة مرور')}</p>
            </div>
            {known ? <p className="lgn-who"><bdi dir="ltr">{maskEmail(known)}</bdi> <button type="button" onClick={forget}>حساب آخر؟</button></p> : null}
            {passkeyFirst && stayBox}
            {passkeyFirst && passkeyBtn('lgn-go')}
            {!known && <div className="lgn-field"><label htmlFor="loginEmail">البريد الإلكتروني</label>
              <EmailInput type="email" id="loginEmail" placeholder="your@email.com" autoComplete="email" value={email} onChange={(e) => { setEmail(e.target.value); setBad(''); }} autoFocus={!phoneUi} {...marks('loginEmail')} />
            </div>}
            {!passkeyFirst && stayBox}
            <Err msg={error} />
            <button className={passkeyFirst ? 'lgn-alt' : 'lgn-go'} type="submit" disabled={!!busy}>{busy === 'send' ? 'نرسل الرمز…' : 'أرسل رمز الدخول'}</button>
            {!passkeyFirst && passkeySupported() && passkeyBtn('lgn-alt')}
            <Help />
          </form>
        ) : (
          <form className="lgn-form" onSubmit={verify} noValidate>
            <h2>أدخل الرمز</h2>
            <p className="lgn-sub">من بريدك <bdi dir="ltr">{breakable(email.trim())}</bdi> <button type="button" onClick={() => { setStep('email'); setCode(''); setTotp(''); setNeedTotp(false); setError(''); setInfo(''); }}>غيّر البريد</button></p>
            <p className="lgn-note" role="status" ref={noteRef} style={busy && held ? { minHeight: held } : undefined}>{info}</p>
            <div className="lgn-field lgn-code"><label htmlFor="loginCode">الرمز من 6 أرقام</label>
              <input ref={codeRef} type="text" id="loginCode" maxLength={6} inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => { setCode(codeDigits(e.target.value)); setBad(''); }} {...marks('loginCode')} />
            </div>
            {needTotp && (
              <div className="lgn-field lgn-code"><label htmlFor="loginTotp">رمز تطبيق المصادقة</label>
                <input ref={totpRef} type="text" id="loginTotp" maxLength={6} inputMode="numeric" autoComplete="one-time-code" value={totp} onChange={(e) => { setTotp(codeDigits(e.target.value)); setBad(''); }} {...marks('loginTotp')} />
              </div>
            )}
            <Err msg={error} />
            <button className="lgn-go" type="submit" disabled={!!busy}>{busy === 'verify' ? 'نتحقق…' : 'ادخل'}</button>
            <button className="lgn-alt" type="button" onClick={resendCode} disabled={!!busy || wait > 0}>{busy === 'resend' ? 'نرسل الرمز…' : wait > 0 ? <>أعد الإرسال بعد {secondsAr(wait)}</> : 'أعد إرسال الرمز'}</button>
            <Help atCode />
            <button type="button" className="lgn-lost" disabled={!!busy} onClick={async () => {
              awaitReply('recover');
              const r = await call('recovery-request', { email });
              setBusy('');
              if (r.success) setInfo(r.message || 'وصل طلب الاستعادة'); else setError(r.message || 'تعذّر إرسال طلب الاستعادة. حاول مرة أخرى.');
            }}>فقدت مفتاح المرور أو تطبيق المصادقة؟</button>
          </form>
        )}
      </main>
    </div>
  );
}
