import React, { useState, useEffect, useCallback, useMemo } from "react";
import { browserSupportsWebAuthn, startAuthentication, startRegistration } from '@simplewebauthn/browser';
import Landing from './Landing';
import { ImpactMatrixSymbol } from '../shared/brand/ImpactMatrixMark.jsx';
import { MasterLink } from '../shared/brand/MasterLink.jsx';
import masterLogo from './assets/brand/milestone-impact-inverted.svg';
import Icon from './components/Icon';
import Footer from './components/Footer';
import ProcessModal from './components/ProcessModal';
import ConfirmDialog from './components/ConfirmDialog';
import Captcha from './components/Captcha';
import DemographicsScreen from './screens/demographics';
import { TRACKS, PHASES, OPERATIONS } from './config/constants';
import { validPhone, validEmail, isPast } from './lib/dateUtils';
import { UserAPI } from './lib/api';
import { LocalSession, AdminSession, keepUntil } from './lib/session';
import useTabHash from './lib/useTabHash';
import { printFinalTable } from './lib/print';
import { MatrixTab, ScheduleTab, ReportTab, SummaryTab, OutputTab } from './screens/tabs';
import { RegisterScreen, ResumeScreen } from './screens/auth';
import { SITES } from '../supabase/functions/_shared/sites.js';
const ADMIN_MATRIX_URL = `${SITES.admin}/#/matrix`;
import { CSS } from './styles/appCss';
import useDemographics, { DEMO_KEY, demoRowHasData } from './hooks/useDemographics';
import usePublicContent from './hooks/usePublicContent';
import { buildProcs } from './lib/procs';
import useCooldown from './hooks/useCooldown';

/*
╔══════════════════════════════════════════════════════════════╗
║  Milestone Impact — مصفوفة التأثير                          ║
║  Version 5.0 — Production Ready                             ║
║                                                              ║
║  Auth: passkey / email OTP / TOTP via Edge Functions         ║
║  App composition root — feature logic lives in ./lib & ./config ║
║                                                              ║
║  © 2026 Milestone Impact. All rights reserved.               ║
╚══════════════════════════════════════════════════════════════╝
*/






// ════════════════════════════════════════════════════════════════
// MAIN APP
// ════════════════════════════════════════════════════════════════

// ثوانٍ بين إرسال الرمز وإعادته.
const OTP_COOLDOWN_SEC = 60;

// كان هنا OTP_MAX_FAILS = 3 لقفل المحاولات الفاشلة، وotpFailCount يُصفَّر عند
// النجاح ولا يزيد عند الفشل قطّ — فالقفل لم يوجد. ولم يُستكمل عمداً: قفلٌ في
// المتصفّح يمحوه تحديث الصفحة، فيمنع صاحب الحساب ولا يمنع المهاجم. مكانه
// user-api في الخادم (انظر HANDOFF.md، بنود الأمان).

export default function App() {
  const [introVisible, setIntroVisible] = useState(true);
  const [screen, setScreen] = useState("splash");
  const [tab, setTab] = useState("matrix");

  const [user, setUser] = useState({ name: "", phone: "", email: "" });
  const [regErrors, setRegErrors] = useState({});
  const [sessionId, setSessionId] = useState(null);
  const [sessionToken, setSessionToken] = useState(null);
  const [keep, setKeep] = useState(false);   // «ابقني داخلًا على هذا الجهاز»: غير معلَّم ما لم يختره صاحبه
  const [dates, setDates] = useState({});
  const [confirmed, setConfirmed] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [reopenRequested, setReopenRequested] = useState(false);

  const [loading, setLoading] = useState(false);

  const [selectedCell, setSelectedCell] = useState(null);
  const [tempDate, setTempDate] = useState("");
  const [dateError, setDateError] = useState("");
  const [toast, setToast] = useState(null);
  const [resumePhone, setResumePhone] = useState("");
  const [resumeError, setResumeError] = useState("");
  // التحقق البشري (D15): يطلبه الخادم برمز captcha، فيظهر التحدي ثم يُعاد الطلب نفسه برمزه
  const [captcha, setCaptcha] = useState(null);
  const withHuman = async (call) => {
    const res = await call(undefined);
    if (res?.code !== "captcha" || !res.site_key) return res;
    const token = await new Promise((resolve) => setCaptcha({ siteKey: res.site_key, resolve }));
    setCaptcha(null);
    if (!token) return { success: false, message: "لم يكتمل التحقق البشري، أعد المحاولة" };
    return call(token);
  };
  const [resumeLoading, setResumeLoading] = useState(false);
  const [passkeyBusy, setPasskeyBusy] = useState(false);
  const passkeyAvailable = useMemo(() => browserSupportsWebAuthn(), []);
  const [confirmAction, setConfirmAction] = useState(null); // {title, message, onConfirm}

  // OTP states
  const [otpStep, setOtpStep] = useState("form"); // "form" | "otp"
  const [otpCode, setOtpCode] = useState("");
  const [otpError, setOtpError] = useState("");
  const [otpSending, setOtpSending] = useState(false);
  const [otpPending, setOtpPending] = useState(null);

  // OTP Rate Limiting — client-side guard
  // كان otpLastSent يُكتب في أربعة مواضع ولا يُقرأ في أيٍّ منها، فالمهلة
  // المعلنة لم توجد وزرّ «إعادة إرسال» يبعث بريداً في كل ضغطة.
  const [otpLastSent, setOtpLastSent] = useState(null);       // timestamp of last send
  const [otpFailCount, setOtpFailCount] = useState(0);        // consecutive failed verifications
  const otpCooldown = useCooldown(otpLastSent, OTP_COOLDOWN_SEC); // ثوانٍ متبقّية، 0 = مسموح



  const [highlightedKeys, setHighlightedKeys] = useState([]);
  const { processDetails, setProcessDetails, appContent, setAppContent, detailsState } = usePublicContent();
  // حالة الحفظ الظاهرة للمستخدم: '' | 'saving' | 'saved' | 'error'
  const [saveState, setSaveState] = useState('');

  const hideIntro = useCallback(() => setIntroVisible(false), []);

  // ── Auto-restore local session ──
  useEffect(() => {
    // جلسة إدارة قديمة من المصفوفة: الإدارة الآن في اللوحة الموحّدة
    if (AdminSession.load()) { AdminSession.clear(); window.location.replace(ADMIN_MATRIX_URL); return; }
    // Restore user session (24h) — requires a valid session token
    const session = LocalSession.load();
    if (session?.sessionId && session?.token && session?.user) {
      setUser(session.user);
      setSessionId(session.sessionId);
      setSessionToken(session.token);
      setDates(session.dates || {});
      setConfirmed(session.confirmed || {});
      setSubmitted(session.submitted || false);
      setReopenRequested(session.reopenRequested || false);
      setScreen('main');
      if (session.submitted) setTab('output');
      // الخادم هو المرجع: نحدّث من النسخة المحفوظة عليه، ونخرج إن انتهت الجلسة
      UserAPI.get(session.token).then(res => {
        if (res?.success && res.registration) applyUserSession({ token: session.token, registration: res.registration }, session.keepUntil);
        else if (res?.message?.includes('الجلسة')) { showToast(res.message); doLogout(); }
      });
    }
  }, []);


  // العمليات من مصدرها الواحد (lib/procs.js) مدموجة بتفاصيلها
  const procs = useMemo(() => buildProcs(processDetails), [processDetails]);

  const confirmedCount = Object.values(confirmed).filter(Boolean).length;
  const datedCount = Object.keys(dates).length;
  const progressPct = Math.round((confirmedCount / 16) * 100);
  const allDated = datedCount === 16;
  const missingProcs = procs.filter(p => !dates[p.key]);

  const showToast = useCallback(msg => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  }, []);

  const {
    demoScreen, setDemoScreen, demoRows, setDemoRows, demoSaving, demoLoading, demoDirty,
    loadDemoData, saveDemoData, updateDemoRow, addDemoRow, removeDemoRow,
  } = useDemographics({ sessionToken, showToast, onSessionEnd: () => doLogout() });
  const openDemoScreen = () => { loadDemoData(); setDemoScreen(true); setSelectedCell(null); };
  // الخروج من التحليل (رجوع، أو نقر خارجه، أو Esc): مباشرة إن حُفظ كل شيء، وإلا سؤال قبل أن تضيع التعديلات
  const closeDemoScreen = () => {
    if (!demoDirty) { setDemoScreen(false); return; }
    setConfirmAction({
      title: "الخروج دون حفظ؟",
      message: "لديك تعديلات في التحليل الديموغرافي لم تُحفظ، وتضيع إن خرجت الآن.",
      confirmLabel: "الخروج دون حفظ",
      cancelLabel: "العودة للتحرير",
      onConfirm: () => { setConfirmAction(null); setDemoScreen(false); },
    });
  };
  // حذف شخص أُدخلت بياناته يُؤكَّد أولًا، والصف الفارغ يُحذف مباشرة
  const askRemoveDemoRow = (row, idx) => {
    if (demoRows.length <= 1 || !demoRowHasData(row)) { removeDemoRow(row.id); return; }
    setConfirmAction({
      title: `حذف ${row.name?.trim() || `الشخص ${idx + 1}`}؟`,
      message: "تُحذف بياناته من التحليل، ويثبت الحذف عند حفظ التحليل.",
      confirmLabel: "حذف",
      onConfirm: () => { setConfirmAction(null); removeDemoRow(row.id); },
    });
  };

  // ── Apply a verified user session returned by user-api ──
  const applyUserSession = (res, until = keepUntil(keep)) => {
    const reg = res.registration || {};
    const u = { name: reg.name || "", phone: reg.phone || "", email: reg.email || "" };
    setUser(u);
    setSessionId(reg.id);
    setSessionToken(res.token);
    setDates(reg.dates || {});
    setConfirmed(reg.confirmed || {});
    setSubmitted(reg.submitted || false);
    setReopenRequested(reg.reopenRequested || false);
    if (Array.isArray(reg.demographic_analysis)) setDemoRows(reg.demographic_analysis);
    setScreen("main");
    if (reg.submitted) setTab("output");
    LocalSession.save(u, reg.id, reg.dates || {}, reg.confirmed || {},
      reg.submitted || false, reg.reopenRequested || false, res.token, until);
  };

  // ══ مفاتيح المرور ══
  // إلغاء المستخدم لنافذة المفتاح ليس خطأ يستحق رسالة.
  const passkeyCancelled = (e) => e?.name === "NotAllowedError" || e?.name === "AbortError";

  // بعد الدخول بالرمز: نعرض حفظ مفتاح مرور إن لم يكن لديه مفتاح.
  const offerPasskey = async (token) => {
    if (!passkeyAvailable) return;
    const st = await UserAPI.passkeyStatus(token);
    if (!st?.success || st.count > 0) return;
    setConfirmAction({
      title: "دخول أسرع بمفتاح المرور",
      message: "احفظ مفتاح مرور على هذا الجهاز لتعود ببصمتك أو قفل جهازك دون انتظار رمز البريد.",
      confirmLabel: "حفظ مفتاح المرور",
      cancelLabel: "لاحقًا",
      tone: "primary",
      onConfirm: async () => {
        setConfirmAction(null);
        try {
          const o = await UserAPI.passkeyRegisterOptions(token);
          if (!o.success) { showToast(o.message); return; }
          const response = await startRegistration({ optionsJSON: o.options });
          const r = await UserAPI.passkeyRegisterVerify(token, response, navigator.platform || "");
          showToast(r.success ? "تم حفظ مفتاح المرور 🔑" : r.message);
        } catch (e) {
          if (e?.name === "InvalidStateError") showToast("هذا الجهاز مسجّل مسبقًا");
          else if (!passkeyCancelled(e)) showToast("تعذّر حفظ مفتاح المرور");
        }
      },
    });
  };

  const handleUserPasskeyLogin = async () => {
    if (passkeyBusy) return;
    setPasskeyBusy(true);
    setResumeError("");
    try {
      const o = await UserAPI.passkeyLoginOptions();
      if (!o.success) throw new Error(o.message);
      const response = await startAuthentication({ optionsJSON: o.options });
      const res = await UserAPI.passkeyLoginVerify(response, keep);
      if (!res.success) throw new Error(res.message);
      applyUserSession(res);
      setOtpStep("form"); setOtpCode(""); setOtpPending(null);
      showToast(`مرحباً مجدداً ${res.registration?.name || ""}!`);
    } catch (e) {
      if (!passkeyCancelled(e)) { setResumeError(e.message || "تعذّر الدخول بمفتاح المرور"); showToast(e.message || "تعذّر الدخول بمفتاح المرور"); }
    } finally { setPasskeyBusy(false); }
  };

  // ── Resume Session: Step 1 — server finds account by phone & sends OTP ──
  const handleResume = async (e) => {
    e.preventDefault();
    const phone = resumePhone.replace(/\s/g, "");
    if (!validPhone(phone)) { setResumeError("صيغة غير صحيحة (05XXXXXXXX)"); return; }

    setResumeLoading(true);
    setResumeError("");
    const res = await withHuman((c) => UserAPI.resumeSend(phone, c));
    setResumeLoading(false);
    if (!res.success) { setResumeError(res.message || "خطأ في إرسال رمز التحقق"); return; }

    setOtpLastSent(Date.now());
    setOtpFailCount(0);
    setUser({ name: "", phone, email: "" });
    setOtpPending({ type: "resume", phone });
    setOtpStep("otp");
    setOtpCode("");
    setOtpError("");
    showToast(`تم إرسال رمز التحقق إلى ${res.maskedEmail || "بريدك المسجّل"} ✉`);
  };

  // ── Resume: Step 2 — verify OTP, receive session token ──
  const handleResumeVerify = async (e) => {
    e.preventDefault();
    if (otpCode.length !== 6) { setOtpError("أدخل الرمز المكون من 6 أرقام"); return; }

    setOtpSending(true);
    setOtpError("");
    const res = await UserAPI.verify({ otp: otpCode, phone: otpPending?.phone, ...(keep && { keep }) });
    setOtpSending(false);
    if (!res.success) { setOtpError(res.message || "رمز التحقق غير صحيح"); return; }

    applyUserSession(res);
    setOtpStep("form"); setOtpCode(""); setOtpPending(null);
    showToast(`مرحباً مجدداً ${res.registration?.name || ""}! تم استعادة بياناتك`);
    offerPasskey(res.token);
  };

  // ── Register: Step 1 — validate locally, server sends OTP (dedupe server-side) ──
  const handleRegister = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!user.name.trim()) errs.name = "الاسم مطلوب";
    if (user.name.trim().length > 80) errs.name = "الاسم طويل جداً (80 حرف كحد أقصى)";
    if (!validPhone(user.phone)) errs.phone = "صيغة غير صحيحة (05XXXXXXXX)";
    if (!validEmail(user.email)) errs.email = "بريد إلكتروني غير صحيح";
    if (Object.keys(errs).length) { setRegErrors(errs); return; }

    setOtpSending(true);
    setOtpError("");
    const res = await withHuman((c) => UserAPI.registerSend(user.name.trim(), user.phone.replace(/\s/g, ""), user.email.trim(), c));
    setOtpSending(false);
    if (!res.success) { setRegErrors({ email: res.message || "خطأ في إرسال رمز التحقق" }); return; }

    setOtpLastSent(Date.now());
    setOtpFailCount(0);
    setOtpPending({ type: res.mode === "resume" ? "resume" : "new" });
    setOtpStep("otp");
    setOtpCode("");
    setRegErrors({});
    showToast("تم إرسال رمز التحقق إلى بريدك الإلكتروني ✉");
  };

  // ── Register: Step 2 — verify OTP; server creates the record & issues a token ──
  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    if (otpCode.length !== 6) { setOtpError("أدخل الرمز المكون من 6 أرقام"); return; }

    setOtpSending(true);
    setOtpError("");
    const res = await UserAPI.verify({
      otp: otpCode,
      email: user.email.trim(),
      name: user.name.trim(),
      phone: user.phone.replace(/\s/g, ""),
      ...(keep && { keep }),
    });
    setOtpSending(false);
    if (!res.success) { setOtpError(res.message || "رمز التحقق غير صحيح"); return; }

    applyUserSession(res);
    setOtpStep("form"); setOtpCode(""); setOtpPending(null); setRegErrors({});
    showToast(res.mode === "new"
      ? `أهلاً ${res.registration?.name || ""}! تم تسجيلك بنجاح`
      : `مرحباً مجدداً ${res.registration?.name || ""}! تم استعادة بياناتك`);
    offerPasskey(res.token);
  };

  // ── Resend OTP ──
  const handleResendOtp = async () => {
    if (otpCooldown > 0) return;   // الزرّ معطَّل أصلاً؛ وهذا يحرس النقر البرمجيّ
    setOtpSending(true);
    setOtpError("");
    const res = (otpPending?.type === "resume" && otpPending.phone)
      ? await withHuman((c) => UserAPI.resumeSend(otpPending.phone, c))
      : await withHuman((c) => UserAPI.registerSend(user.name.trim(), user.phone.replace(/\s/g, ""), user.email.trim(), c));
    setOtpSending(false);
    if (res.success) {
      setOtpLastSent(Date.now());
      setOtpFailCount(0);
      showToast("تم إعادة إرسال الرمز ✉");
    } else {
      setOtpError(res.message || "خطأ في إعادة الإرسال");
    }
  };

  // ══ التحليل الديموغرافي — منطق البيانات ══


  // ── حفظ على الخادم مع إبلاغ المستخدم عند الفشل ──
  // يعيد true عند النجاح أو عند عدم وجود جلسة خادم (وضع محلي).
  // عند الفشل: رسالة واضحة، وخروج إن انتهت الجلسة، ويتولى المستدعي التراجع.
  const persist = async (fields) => {
    if (!sessionToken) return true;
    setSaveState('saving');
    const res = await UserAPI.save(sessionToken, fields);
    if (res?.success) { setSaveState('saved'); return true; }
    setSaveState('error');
    showToast(res?.message || "تعذّر الحفظ، تحقّق من الاتصال وأعد المحاولة");
    if (res?.message?.includes('الجلسة')) doLogout();
    return false;
  };

  // ── Save Date ──
  const saveDate = async (key, dateStr) => {
    if (isPast(dateStr)) { setDateError("لا يمكن اختيار تاريخ في الماضي"); return false; }
    const conflicts = Object.entries(dates).filter(([k, v]) => k !== key && v === dateStr).map(([k]) => procs.find(p => p.key === k)?.nameAr);
    if (conflicts.length) { setDateError(`تعارض مع: ${conflicts.join("، ")}`); return false; }
    setDateError("");
    const newDates = { ...dates, [key]: dateStr };
    const prev = dates;
    setDates(newDates);
    if (!(await persist({ dates: newDates }))) { setDates(prev); return false; }
    LocalSession.update({ dates: newDates });
    return true;
  };

  // ── Delete a date ──
  const deleteDate = async (key) => {
    const newD = { ...dates }; const newC = { ...confirmed };
    delete newD[key]; delete newC[key];
    const prevD = dates, prevC = confirmed;
    setDates(newD); setConfirmed(newC);
    if (!(await persist({ dates: newD, confirmed: newC }))) { setDates(prevD); setConfirmed(prevC); return; }
    LocalSession.update({ dates: newD, confirmed: newC });
    setTempDate("");
    showToast("تم حذف التاريخ");
  };

  // ── Confirm ──
  const toggleConfirm = async (key) => {
    const newConf = { ...confirmed, [key]: !confirmed[key] };
    if (!newConf[key]) delete newConf[key];
    const prev = confirmed;
    setConfirmed(newConf);
    if (!(await persist({ confirmed: newConf }))) { setConfirmed(prev); return; }
    LocalSession.update({ confirmed: newConf });
    setSelectedCell(null);
    showToast(newConf[key] ? "تم تأكيد الموعد ✓" : "تم إلغاء التأكيد");
  };

  // ── Final Submit ──
  const doFinalSubmit = async () => {
    setConfirmAction(null);
    const submittedAt = new Date().toISOString();
    if (!(await persist({ dates, confirmed, submitted: true, submittedAt }))) return;
    setSubmitted(true);
    LocalSession.update({ submitted: true });
    setTab("output");
    showToast("تم حفظ الخطة النهائية! ✓");
    // إشعار المستشار يُرسل من الخادم عند أول تقديم (user-api، D14)، فلا تغادر بيانات المشارك الموقع إلى طرف آخر
  };

  const handleSubmit = () => {
    if (!allDated) { showToast("يجب تحديد مواعيد جميع الـ 16 عملية"); return; }
    setConfirmAction({
      title: "الموافقة النهائية",
      message: "سيتم قفل الخطة بعد التقديم، ويُخطَر المستشار باسمك وبريدك لمتابعتها.\nإذا أردت التعديل لاحقاً، يمكنك طلب إعادة الفتح من المدير.",
      onConfirm: doFinalSubmit,
    });
  };

  // ── Logout ──
  const doLogout = () => {
    LocalSession.clear();
    AdminSession.clear();
    setScreen("splash"); setUser({ name: "", phone: "", email: "" }); setDates({}); setConfirmed({});
    setSubmitted(false); setReopenRequested(false); setSessionId(null); setSessionToken(null); setTab("matrix"); setRegErrors({});
    setResumePhone(""); setResumeError(""); setConfirmAction(null);
    setOtpStep("form"); setOtpCode(""); setOtpError(""); setOtpPending(null);
    setOtpLastSent(null); setOtpFailCount(0);
    setDemoRows([]); setSelectedCell(null);
  };

  const logout = () => {
    if (datedCount > 0 && !submitted) {
      setConfirmAction({
        title: "تأكيد الخروج",
        message: "لديك بيانات غير مُقدَّمة.\nيمكنك العودة لاحقاً عبر زر \"استئناف\".",
        onConfirm: doLogout,
      });
      return;
    }
    doLogout();
  };

  // ── Print ──
  const handlePrint = () => printFinalTable(user, procs, dates, confirmed);

  // ── Request Reopen (User) ──
  const requestReopen = async () => {
    if (!(await persist({ reopenRequested: true }))) return;
    setReopenRequested(true);
    LocalSession.update({ reopenRequested: true });
    showToast("تم إرسال طلب إعادة الفتح للمدير ✓");
  };

  // ── ربط التبويب بالعنوان ──
  // قبل أي return مبكّر: قواعد الخطّافات تمنع استدعاءً مشروطاً.
  // التقرير محجوب حتى ثلاثة مواعيد، والنهائي حتى التقديم — فالقائمة
  // المسموحة تتغيّر مع الحالة، ورابطٌ لتبويب غير متاح يُتجاهل.
  const showReport = datedCount >= 3;
  const allowedTabs = [
    "matrix", "schedule", ...(showReport ? ["report"] : []),
    "summary", ...(submitted ? ["output"] : []),
  ];
  useTabHash({ tab, setTab, allowed: allowedTabs, enabled: screen === "main" });

  // قياس الزيارات: شاشةٌ واحدة = مشاهدةٌ واحدة. الانتظار يبتلع الشاشات
  // العابرة (splash ثم main عند استعادة الجلسة) فلا تُعدّ مرّتين.
  const viewPath = screen === "main" ? `/#/${tab}` : screen === "splash" ? "/" : `/${screen}`;
  useEffect(() => {
    if (typeof window.miTrackView !== "function") return;
    const id = setTimeout(() => window.miTrackView(viewPath), 600);
    return () => clearTimeout(id);
  }, [viewPath]);

  // Copyright footer
  // الإشعار المنبثق يظهر في كل الشاشات، لا في الشاشة الرئيسية وحدها
  const toastEl = <>
    {toast && <div className="toast" role="status">{toast}</div>}
    {captcha && (
      <div className="confirm-overlay">
        <div className="confirm-box" role="dialog" aria-modal="true" aria-label="تحقق بشري">
          <h3>تحقق سريع</h3>
          <p>أكّد أنك لست برنامجًا آليًا لنرسل الرمز إلى بريدك.</p>
          <Captcha siteKey={captcha.siteKey} onToken={(t) => captcha.resolve(t)} onError={() => captcha.resolve(null)} />
          <div className="confirm-btns"><button className="btn btn-outline" onClick={() => captcha.resolve(null)}>إلغاء</button></div>
        </div>
      </div>
    )}
  </>;

  // ════════ SPLASH ════════
  if (screen === "splash") return (
    <>
      <Landing
        onRegister={() => setScreen("register")}
        onResume={() => setScreen("resume")}
        onAdmin={() => window.location.assign(ADMIN_MATRIX_URL)}
        OPERATIONS={OPERATIONS}
      />
      {toastEl}
    </>
  );

  // ════════ REGISTER ════════
  if (screen === "register") return (
    <>
      <RegisterScreen
        keep={keep}
        setKeep={setKeep}
        otpStep={otpStep}
        setOtpStep={setOtpStep}
        user={user}
        setUser={setUser}
        regErrors={regErrors}
        setRegErrors={setRegErrors}
        otpSending={otpSending}
        otpCode={otpCode}
        setOtpCode={setOtpCode}
        otpError={otpError}
        setOtpError={setOtpError}
        handleRegister={handleRegister}
        handleVerifyOtp={handleVerifyOtp}
        handleResendOtp={handleResendOtp}
      otpCooldown={otpCooldown}
        setScreen={setScreen}
      />
      {toastEl}
    </>
  );

  // ════════ RESUME ════════
  if (screen === "resume") return (
    <>
      <ResumeScreen
        keep={keep}
        setKeep={setKeep}
        otpStep={otpStep}
        setOtpStep={setOtpStep}
        user={user}
        otpSending={otpSending}
        otpCode={otpCode}
        setOtpCode={setOtpCode}
        otpError={otpError}
        setOtpError={setOtpError}
        handleResendOtp={handleResendOtp}
      otpCooldown={otpCooldown}
        setScreen={setScreen}
        resumePhone={resumePhone}
        setResumePhone={setResumePhone}
        resumeError={resumeError}
        setResumeError={setResumeError}
        resumeLoading={resumeLoading}
        handleResume={handleResume}
        handleResumeVerify={handleResumeVerify}
        passkeyAvailable={passkeyAvailable}
        passkeyBusy={passkeyBusy}
        handlePasskeyLogin={handleUserPasskeyLogin}
      />
      {toastEl}
    </>
  );

  // ════════ الإدارة ════════
  // إدارة المصفوفة انتقلت إلى لوحة الإدارة الموحّدة (admin.sunkvalue.com/#/matrix)
  if (screen === "admin-login" || screen === "admin") {
    window.location.replace(ADMIN_MATRIX_URL);
    return null;
  }

  // ════════ USER MAIN ════════
  // showReport مُعرَّف أعلاه مع قائمة التبويبات المسموحة، فيبقى المصدر واحداً.
  // الأيقونة الثالثة اسمٌ من مجموعة الهوية الرسمية، لا إيموجي —
  // والهوية تحظر الإيموجي صراحةً. المقابلة دلالية لا زخرفية:
  // كل خلية في المصفوفة نقطة قرار والمعيّن رمزها في الهوية (decision)،
  // والجدول معالمُ على خط زمن (milestone)، والنهائي آخر حلقات
  // سلسلة الأثر (impact).
  const userTabs = [
    ["matrix", "المصفوفة", "decision"],
    ["schedule", "الجدول", "milestone"],
    ...(showReport ? [["report", "التقرير", "report"]] : []),
    ["summary", "المخرجات", "output"],
    ...(submitted ? [["output", "النهائي", "impact"]] : []),
  ];

  return (
    <><style>{CSS}</style><div className="app">

      {/* ══ Nav ══ */}
      <nav className="nav">
        {/* العلامة الفرعية أولًا (العلامة المؤيَّدة): رمز «مصفوفة التأثير» واسمها، يعيد إلى المصفوفة بيت التطبيق.
            على الهاتف والتابلت يبقى الرمز ويُطوى الاسم كما في ترويسة القادة */}
        <button type="button" className="nav-brand nav-home" onClick={() => setTab("matrix")} aria-label="مصفوفة التأثير، الصفحة الرئيسية">
          <span className="nav-logo nav-logo-mx"><ImpactMatrixSymbol onDark /></span>
          <span className="nav-name">مصفوفة التأثير</span>
        </button>
        <div className="nav-center">
          <div className="tabs">
            {userTabs.map(([k,v]) => (
              <button key={k} className={`tab ${tab===k?"on":""}`} aria-current={tab===k ? "page" : undefined} onClick={() => setTab(k)}>{v}</button>
            ))}
          </div>
        </div>
        <div className="nav-right">
          <div className="nav-prog">
            <div className="nav-prog-bar"><div className="nav-prog-fill" style={{width:`${progressPct}%`}}/></div>
            <span className="nav-prog-pct">{progressPct}%</span>
          </div>
          {saveState && (
            <span className={`save-pill ${saveState}`} role="status" aria-live="polite">
              {saveState === 'saving' ? 'جارٍ الحفظ…' : saveState === 'saved' ? 'تم الحفظ ✓' : 'لم يُحفظ'}
            </span>
          )}
          <span className="nav-user">{user.name}</span>
          <button className="btn-logout" onClick={logout}>خروج</button>
          <span className="nav-master"><span className="nav-sep" aria-hidden="true" /><MasterLink src={masterLogo} href={SITES.mi} /></span>
        </div>
      </nav>

      {/* ══ Bottom Bar (mobile) ══ */}
      <div className="bottom-bar">
        <div className="bottom-bar-inner">
          {userTabs.map(([k,v,icon]) => (
            <button key={k} className={`bb-btn ${tab===k?"on":""}`} aria-current={tab===k ? "page" : undefined} onClick={()=>setTab(k)}>
              {/* label={null} — الاسم المرئي تحتها يكفي قارئ الشاشة */}
              <span className="bb-icon"><Icon name={icon} size={20} label={null}/></span>
              <span className="bb-label">{v}</span>
            </button>
          ))}
        </div>
      </div>

      {/* المعلم الرئيسي وعنوان الصفحة لقارئ الشاشة؛ الشريطان أعلاه وأسفله تنقّل */}
      <main id="main">
      <h1 className="sr-only">مصفوفة التأثير: خطتي</h1>

      {/* ════ MATRIX TAB ════ */}
      {tab === "matrix" && (
        <MatrixTab
          allDated={allDated}
          appContent={appContent}
          confirmed={confirmed}
          confirmedCount={confirmedCount}
          datedCount={datedCount}
          dates={dates}
          handleSubmit={handleSubmit}
          highlightedKeys={highlightedKeys}
          missingProcs={missingProcs}
          procs={procs}
          progressPct={progressPct}
          reopenRequested={reopenRequested}
          requestReopen={requestReopen}
          selectedCell={selectedCell}
          setDateError={setDateError}
          setHighlightedKeys={setHighlightedKeys}
          setSelectedCell={setSelectedCell}
          setTab={setTab}
          setTempDate={setTempDate}
          showToast={showToast}
          submitted={submitted}
        />
      )}

      {/* ════ SCHEDULE TAB ════ */}
      {tab === "schedule" && (
        <ScheduleTab
          confirmed={confirmed}
          datedCount={datedCount}
          dates={dates}
          procs={procs}
          setDateError={setDateError}
          setSelectedCell={setSelectedCell}
          setTab={setTab}
          setTempDate={setTempDate}
          submitted={submitted}
        />
      )}

      {/* ════ REPORT TAB ════ */}
      {tab === "report" && showReport && (
        <ReportTab
          confirmed={confirmed}
          dates={dates}
          procs={procs}
          user={user}
        />
      )}

      {/* ════ SUMMARY TAB ════ */}
      {tab === "summary" && (
        <SummaryTab
          confirmed={confirmed}
          confirmedCount={confirmedCount}
          datedCount={datedCount}
          dates={dates}
          procs={procs}
          setTab={setTab}
          submitted={submitted}
          tab={tab}
          user={user}
        />
      )}

      {/* ════ OUTPUT TAB ════ */}
      {tab === "output" && submitted && (
        <OutputTab
          confirmed={confirmed}
          dates={dates}
          handlePrint={handlePrint}
          procs={procs}
          user={user}
        />
      )}
      </main>

      {/* ══ Modal ══ */}
      {selectedCell && (
        <ProcessModal
          appContent={appContent}
          detailsState={detailsState}
          confirmed={confirmed}
          dateError={dateError}
          dates={dates}
          deleteDate={deleteDate}
          openDemoScreen={openDemoScreen}
          procs={procs}
          saveDate={saveDate}
          selectedCell={selectedCell}
          setDateError={setDateError}
          setHighlightedKeys={setHighlightedKeys}
          setSelectedCell={setSelectedCell}
          setTempDate={setTempDate}
          submitted={submitted}
          tempDate={tempDate}
          toggleConfirm={toggleConfirm}
        />
      )}

      {/* ══ Confirm ══ */}
      {confirmAction && (
        <ConfirmDialog
          confirmAction={confirmAction}
          setConfirmAction={setConfirmAction}
        />
      )}

      {toastEl}
      <Footer />

      {/* ═══ شاشة التحليل الديموغرافي ═══ */}
      {demoScreen && (
        <DemographicsScreen
          demoLoading={demoLoading}
          addDemoRow={addDemoRow}
          appContent={appContent}
          demoRows={demoRows}
          demoSaving={demoSaving}
          askRemoveDemoRow={askRemoveDemoRow}
          saveDemoData={saveDemoData}
          screen={screen}
          closeDemoScreen={closeDemoScreen}
          updateDemoRow={updateDemoRow}
        />
      )}
    </div></>
  );
}
