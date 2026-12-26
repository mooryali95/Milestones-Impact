// ════════════════════════════════════════════════════════════════
// الدخول: البريد ← رمز البريد ← رمز تطبيق المصادقة لمن فعّله، أو مفتاح المرور
// ════════════════════════════════════════════════════════════════
import React, { useEffect, useRef, useState } from 'react';
import { call, validEmail } from '../api.js';
import { passkeyCancelled, passkeyGet, passkeySupported } from '../passkey.js';
import { codeDigits } from '../../../supabase/functions/leaders-api/logic.js';
import EmailInput from '../../../shared/ui/EmailInput.jsx';
import { usePhoneUi } from '../mobile-ui.js';

const LOGO = '/assets/milestone-impact-inverted.svg';
const svg = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: 'false' };
// مفتاح المرور: مفتاح برأس دائري، رمزه المعتاد في واجهات الدخول
const PasskeyIcon = () => (
  <svg {...svg}><circle cx="8" cy="8" r="4" /><path d="M10.8 10.8 20 20M16.5 16.5l2-2M14 14l1.6-1.6" /></svg>
);
const LockIcon = () => (
  <svg {...svg} width="14" height="14"><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>
);
const VALUES = [
  [<svg {...svg} key="p"><circle cx="9" cy="8" r="3" /><path d="M3 20a6 6 0 0 1 12 0M16 5a3 3 0 0 1 0 6M21 20a6 6 0 0 0-4-5.6" /></svg>, 'ملفات المشاركين ورحلاتهم'],
  [<svg {...svg} key="g"><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 9h18M8 4v5" /></svg>, 'البرامج والدفعات والجلسات'],
  [<svg {...svg} key="i"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>, 'قياس الأثر ومتابعته'],
];
// الشركاء في تذييل لوحة العلامة: مصدر واحد للشعارات والروابط
const PARTNERS = [
  { href: 'https://manzoma.sa', logo: '/assets/partners/manzoma-white.svg', alt: 'منظومة Manzoma', label: 'منظومة Manzoma (يفتح في نافذة جديدة)' },
  { href: 'https://sunkvalue.com', logo: '/assets/partners/sunkvalue-white.svg', wordmark: 'Sunk Value', label: 'Sunk Value (يفتح في نافذة جديدة)' },
];
const Err = ({ msg }) => (msg ? <div className="login-error show" id="login-err" role="alert">{msg}</div> : null);

// مهلة إعادة إرسال الرمز، وهي مهلة الخادم نفسها (OTP_COOLDOWN_MS في admin-api): قبلها يرد 429
const RESEND_WAIT = 60;

// notice: سبب الوصول إلى الشاشة (انتهاء الجلسة)، وinitialEmail: بريد من انتهت جلسته
export default function Login({ onSignedIn, notice = '', initialEmail = '' }) {
  const [step, setStep] = useState('email');
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState('');
  // رمز التطبيق عامل ثانٍ بعد رمز البريد: يظهر حقله حين يرد الخادم need_totp على رمز بريد صحيح (admin-api login_factors.ts)
  const [totp, setTotp] = useState('');
  const [needTotp, setNeedTotp] = useState(false);
  const totpRef = useRef(null);
  const [busy, setBusy] = useState('');
  const [error, showError] = useState('');
  // الخانة التي يخصها الخطأ: تُعلَّم ويُربط بها ويُنقل التركيز إليها
  const [bad, setBad] = useState('');
  const setError = (text, at = '') => { showError(text); setBad(at); if (at) document.getElementById(at)?.focus(); };
  const marks = (id) => (bad === id ? { 'aria-invalid': true, 'aria-describedby': 'login-err' } : {});
  // رد الخادم على الإرسال كما هو: لا يرسل رمز البريد لمن جعل دخوله بمفتاح المرور وحده،
  // فلا تقول الواجهة «تم الإرسال» (تدقيق الجاهزية admin-core-7)
  const [info, setInfo] = useState('');
  const [wait, setWait] = useState(0);
  const codeRef = useRef(null);
  // طبقة الهاتف (العلم وعرض الهاتف، وتلميح الجهاز قبل الدخول في mobile-ui.js): مفتاح المرور أولًا لأنه أسرع دخول على الهاتف
  // ولا ينتظر بريدًا، ولا تركيز تلقائي على البريد فلا تغطي لوحة المفاتيح الشاشة قبل أن يختار المدير طريقته
  const phoneUi = usePhoneUi();
  const passkeyFirst = phoneUi && passkeySupported();

  useEffect(() => { if (step === 'code') codeRef.current?.focus(); }, [step]);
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
    setBusy('resend'); setError(''); setInfo('');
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
    const d = await call('login-verify', { email: email.trim(), code: code.trim(), ...(needTotp ? { totp: totp.trim() } : {}) });
    setBusy('');
    if (d.code === 'need_totp') { setNeedTotp(true); setInfo(d.message || ''); return undefined; }
    if (!d.success || !d.user || !d.token) {
      // بعد ظهور حقل التطبيق يبقى رمز البريد صالحًا في مدته، فيُمسح رمز التطبيق وحده
      if (needTotp) setTotp(''); else setCode('');
      return setError(d.message || 'الرمز غير صحيح أو منتهي الصلاحية', needTotp ? 'loginTotp' : 'loginCode');
    }
    onSignedIn(d.token, { ...d.user, email: d.user.email || email.trim() });
  };

  const withPasskey = async () => {
    if (busy) return;
    setError('');
    setBusy('passkey');
    try {
      const o = await call('passkey-login-options');
      if (!o.success) throw new Error(o.message);
      const response = await passkeyGet(o.options);
      const d = await call('passkey-login-verify', { response });
      if (!d.success || !d.token) throw new Error(d.message || 'تعذّر الدخول');
      onSignedIn(d.token, d.user);
    } catch (err) {
      if (!passkeyCancelled(err)) setError(err.message || 'تعذّر الدخول بمفتاح المرور');
    } finally { setBusy(''); }
  };

  return (
    <div id="screen-login">
      <aside className="login-left" aria-label="لوحة الإدارة الموحّدة">
        <div className="login-left-top">
          <img className="login-logo" src={LOGO} alt="Milestone Impact" width="176" height="80" />
        </div>
        <div className="login-left-mid">
          <h1 className="login-heading">لوحة الإدارة الموحّدة</h1>
          <p className="login-sub-heading">المشاركون، والبرامج، والأثر في مكان واحد</p>
          <ul className="login-values">
            {VALUES.map(([icon, text]) => (
              <li key={text}><span className="login-value-ico" aria-hidden="true">{icon}</span>{text}</li>
            ))}
          </ul>
        </div>
        <div className="login-left-bottom">
          <span className="login-partners-label">بالشراكة مع</span>
          <div className="login-partners">
            {PARTNERS.map((p, i) => (
              <React.Fragment key={p.href}>
                {i > 0 && <span className="login-partner-sep" aria-hidden="true" />}
                <a className={`login-partner${p.wordmark ? ' login-partner--lockup' : ''}`} href={p.href} target="_blank" rel="noopener noreferrer" aria-label={p.label}>
                  <img src={p.logo} alt={p.wordmark ? '' : p.alt} height={p.wordmark ? 22 : 40} />
                  {p.wordmark && <span lang="en" dir="ltr">{p.wordmark}</span>}
                </a>
              </React.Fragment>
            ))}
          </div>
        </div>
      </aside>

      <section className="login-right" aria-label="دخول الإدارة">
        <div className="login-form-wrap">
          {step === 'email' ? (
            <form onSubmit={sendEmail} noValidate>
              <h2 className="login-form-title">دخول الإدارة</h2>
              <p className="login-form-sub">{passkeyFirst ? 'ادخل بمفتاح المرور أو برمز يصل بريدك' : 'أدخل بريدك فيصلك رمز دخول'}</p>
              {notice && <div className="login-notice" role="alert">{notice}</div>}
              {passkeyFirst && (
                <>
                  <button className="passkey-login-btn" type="button" onClick={withPasskey} disabled={!!busy}><PasskeyIcon /> {busy === 'passkey' ? 'بانتظار مفتاح المرور...' : 'الدخول بمفتاح المرور'}</button>
                  <div className="login-or">أو برمز البريد</div>
                </>
              )}
              <div className="form-group">
                <label className="form-label" htmlFor="loginEmail">البريد الإلكتروني</label>
                <EmailInput className="form-input" type="email" id="loginEmail" placeholder="your@email.com" autoComplete="email"
                  value={email} onChange={(e) => { setEmail(e.target.value); setBad(''); }} autoFocus={!phoneUi} {...marks('loginEmail')} />
              </div>
              <button className="login-btn" type="submit" disabled={!!busy}>{busy === 'send' ? 'جارٍ إرسال الرمز...' : 'أرسل رمز الدخول'}</button>
              {!passkeyFirst && passkeySupported() && (
                <>
                  <div className="login-or">أو</div>
                  <button className="passkey-login-btn" type="button" onClick={withPasskey} disabled={!!busy}><PasskeyIcon /> {busy === 'passkey' ? 'بانتظار مفتاح المرور...' : 'الدخول بمفتاح المرور'}</button>
                </>
              )}
              <Err msg={error} />
              <p className="login-trust"><LockIcon /> دخول آمن بلا كلمة مرور</p>
              <details className="login-help">
                <summary>تعذّر الدخول؟</summary>
                <p>تأكد أن البريد هو المسجّل لك في لوحة الإدارة، وابحث عن رسالة الرمز في البريد الوارد ومجلد الرسائل غير المرغوبة. إن فعّلت تطبيق المصادقة فأدخل رمزه بعد رمز البريد. وإن فقدت مفتاح المرور أو تطبيق المصادقة فاطلب الاستعادة من شاشة الرمز بعد إدخال بريدك.</p>
              </details>
            </form>
          ) : (
            <form onSubmit={verify} noValidate>
              <h2 className="login-form-title">أدخل الرمز</h2>
              <p className="login-form-sub">أدخل الرمز الذي وصل بريدك <bdi dir="ltr">{email.trim()}</bdi>، ثم رمز تطبيق المصادقة إن فعّلته. إن لم تجده فانظر في مجلد الرسائل غير المرغوبة.</p>
              {info && <div className="login-notice" role="status">{info}</div>}
              <div className="form-group">
                <label className="form-label" htmlFor="loginCode">الرمز المكوّن من 6 أرقام</label>
                <input ref={codeRef} className="form-input code-input" type="text" id="loginCode" placeholder="• • • • • •"
                  maxLength={6} inputMode="numeric" autoComplete="one-time-code" value={code}
                  onChange={(e) => { setCode(codeDigits(e.target.value)); setBad(''); }} {...marks('loginCode')} />
              </div>
              {needTotp && (
                <div className="form-group">
                  <label className="form-label" htmlFor="loginTotp">رمز تطبيق المصادقة</label>
                  <input ref={totpRef} className="form-input code-input" type="text" id="loginTotp" placeholder="• • • • • •"
                    maxLength={6} inputMode="numeric" autoComplete="one-time-code" value={totp}
                    onChange={(e) => { setTotp(codeDigits(e.target.value)); setBad(''); }} {...marks('loginTotp')} />
                </div>
              )}
              <button className="send-code-btn" type="button" onClick={resendCode} disabled={!!busy || wait > 0}>
                {busy === 'resend' ? 'جارٍ الإرسال...' : wait > 0 ? `إعادة إرسال رمز البريد بعد ${wait} ثانية` : 'أعد إرسال رمز البريد'}
              </button>
              <button className="login-btn" type="submit" disabled={!!busy} style={{ marginTop: 14 }}>{busy === 'verify' ? 'جارٍ التحقق...' : 'تأكيد الدخول'}</button>
              <Err msg={error} />
              <div style={{ textAlign: 'center', marginTop: 14, display: 'grid', gap: 8, justifyItems: 'center' }}>
                <button type="button" className="btn-ghost-small" onClick={() => { setStep('email'); setCode(''); setTotp(''); setNeedTotp(false); setError(''); setInfo(''); }}>تغيير البريد الإلكتروني</button>
                <button type="button" className="btn-ghost-small" disabled={!!busy} onClick={async () => {
                  setBusy('recover'); setError(''); setInfo('');
                  const r = await call('recovery-request', { email });
                  setBusy('');
                  if (r.success) setInfo(r.message || 'وصل طلب الاستعادة'); else setError(r.message || 'تعذّر إرسال طلب الاستعادة. حاول مرة أخرى.');
                }}>فقدت مفتاح المرور أو تطبيق المصادقة؟</button>
              </div>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}
