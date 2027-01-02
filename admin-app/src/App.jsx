// ════════════════════════════════════════════════════════════════
// لوحة الإدارة (React) — الإطار: الدخول، الترويسة، السياقات، الإعدادات
// ════════════════════════════════════════════════════════════════
// السياقات: طلبات التواصل وتطبيق القادة ومصفوفة التأثير وزيارات الموقع.
import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { clearCapCaches } from './query-cache.js';
import { lazyRetry } from './lazy-retry.js';
import { call, session, SESSION_KEY, setExpiredHandler } from './api.js';
import { setLeadersExpired } from './leaders.js';
import { REVIEW_TAB } from './leaders-tabs.js';
import { flushPending } from '../../shared/ui/undo-send.js';
import { resetAiData } from './ai-hub-data.js';
import { UIProvider, useUI } from './ui.jsx';
import { writeState } from './write-access.js';
import Sidebar from './Sidebar.jsx';
import { resetNav } from './nav-state.js';
import { resetPeak } from './home.js';
import StepUp from './StepUp.jsx';
import { setIdentityAsker, setIdentityState } from './identity.js';
import { who } from './who.js';
import PasskeyOffer from './PasskeyOffer.jsx';
import Login from './screens/Login.jsx';
const Settings = lazyRetry(() => import('./screens/Settings.jsx'));
const Contacts = lazyRetry(() => import('./screens/Contacts.jsx'));
const Leaders = lazyRetry(() => import('./screens/Leaders.jsx'));
const Visits = lazyRetry(() => import('./screens/Visits.jsx'));
const Ecosystem = lazyRetry(() => import('./screens/Ecosystem.jsx'));
const EcoTool = lazyRetry(() => import('./screens/EcoTool.jsx'));
const Matrix = lazyRetry(() => import('./screens/Matrix.jsx'));
import { navigate, parseRoute, useRoute } from './route.js';
import { resetInbox, usePending } from './pending.js';
import { clearRecent } from './recent.js';
import { dropDrafts } from './review-flow.js';
import { clearAllDrafts } from './session-draft.js';
import Palette, { ACCOUNT_EVENT } from './Palette.jsx';
import { useMobileUi } from './mobile-ui.js';
import { OpsBanner } from './OpsHealth.jsx';

// السياق يُحفظ للجلسة، فالتحديث يعيدك حيث كنت
const CTX_KEY = 'mi_admin_next_ctx';
// الدخول يفتح تطبيق القادة على نظرته العامة (صندوق «ينتظرني»)، لا طلبات التواصل: هناك ما ينتظر القرار. ومن ترك سياقًا آخر في جلسته يعود إليه
const savedCtx = () => { try { const c = sessionStorage.getItem(CTX_KEY); return ['contacts', 'matrix', 'planner', 'sspdf', 'visits', 'ecosystem'].includes(c) ? c : 'leaders'; } catch { return 'leaders'; } };

// ما تقوله نافذة التأكيد بحسب ما فتحها (identity.js)
const STAY = 'بعد أربع ساعات بلا عمل تعود اللوحة للاطلاع، ولا تخرج.';
export const askText = (want, remembered) => (want.remember
  ? { title: 'ابقَ داخلًا للاطلاع 30 يومًا', note: 'أكّد هويتك أول مرة على هذا الجهاز. بعدها تفتح اللوحة مباشرة للاطلاع، ويطلب التعديل والتنزيل البصمة أو الرمز.', cancel: 'ليس الآن' }
  : want.lapsed ? { title: 'انتهت مدة التعديل', note: 'أكّد هويتك لتكمل من حيث كنت. ما كتبته باقٍ كما هو.', cancel: 'أكمل للاطلاع وحده' }
    : want.fresh ? { title: 'أكّد هويتك لهذه العملية', note: 'عملية حساسة، فنطلب تأكيدًا حديثًا ولو كان التعديل مفتوحًا.' }
      : { title: 'أكّد هويتك', note: `يفتح التعديل والتنزيل وبيانات التواصل.${remembered ? ` ${STAY}` : ''}` });

function Dashboard({ user, onUser, onLogout, sessionGen = 0, stay = false, onStay }) {
  const [settings, setSettings] = useState(false);
  // السياق من عنوان الصفحة، وإن خلا فآخر سياق في الجلسة
  const route = useRoute();
  const ctx = route.ctx || savedCtx();
  // يُقرأ العنوان لحظة التنفيذ لا من الحالة: تغيّر العنوان بين الرسم والأثر كان يعيد اللوحة إلى السياق المحفوظ
  useEffect(() => { if (!route.ctx && !parseRoute(window.location.hash).ctx) navigate({ ctx }, { replace: true }); }, [route.ctx, ctx]);
  useEffect(() => { try { sessionStorage.setItem(CTX_KEY, ctx); } catch { /* */ } }, [ctx]);
  // السياق المفتوح نفسه لا يُعاد التنقل إليه: كان يفرغ العنوان من فلاتره، وحين تُحمَّل الشاشة الكسولة بعده تقرؤه فارغًا
  // فتضيع فلاتر رابط مشترك أو صفحة أُعيد تحميلها (التُقط مع تقسيم الحزمة، البند 9.13)
  const setCtx = (c) => { if (c !== ctx) navigate({ ctx: c }); };
  const pending = usePending(ctx);
  // صلاحية الكتابة من حكم الخادم (me): جلسة رمز البريد للقراءة حتى تأكيد الهوية (write-access.js)
  const { toast } = useUI();
  const [me, setMe] = useState(null);
  // طلب التأكيد المفتوح: ما طُلب، ومن ينتظر جوابه
  const [elevate, setElevate] = useState(null);
  // كل قراءة برقمها: رد جلسة سابقة يصل متأخرًا لا يغلب رد الجلسة الحالية
  const meSeq = useRef(0);
  const readMe = useCallback(() => {
    const n = ++meSeq.current;
    return call('me').then((r) => { if (n !== meSeq.current) return; setMe(r); if (r?.success && r.method) onUser({ method: r.method, remembered: !!r.remembered, write_until: r.write_until || 0 }); return r; })
      .catch(() => { if (n === meSeq.current) setMe(null); });
  }, [onUser]);
  // إعادة الدخول بعد انتهاء الجلسة تبقي اللوحة (المفتاح بالبريد) لكنها جلسة جديدة قد تختلف طريقتها: يُنسى حكم الجلسة
  // السابقة ويُقرأ «me» من جديد، فلا يبقى شريط «للقراءة فقط» لجلسة تكتب ولا تُعرض الكتابة لجلسة رمز البريد
  useEffect(() => { setMe(null); readMe(); }, [readMe, sessionGen]);
  const { canWrite, readOnly } = writeState(user, me);
  const remembered = !!user.remembered;
  // المراقب لا يكتب، وفي جلسة الاطلاع يؤكد قبل أن ينزّل
  const locked = readOnly || !!me?.reading;
  useEffect(() => { setIdentityState({ writing: canWrite, locked }); }, [canWrite, locked]);
  useEffect(() => {
    setIdentityAsker((want) => new Promise((resolve) => setElevate({ want, resolve })));
    return () => setIdentityAsker(null);
  }, []);
  const openConfirm = () => setElevate({ want: {}, resolve: () => {} });
  // اختار «ابقني داخلًا» ودخل برمز البريد: يؤكد بعامل ثانٍ فتبقى الجلسة، و«ليس الآن» يتركها عادية
  useEffect(() => { if (stay) { onStay(); setElevate({ want: { remember: true }, resolve: () => {} }); } }, [stay, onStay]);
  const confirmed = async (m) => {
    const { want, resolve } = elevate;
    setElevate(null);
    // ما حُفظ في الاطلاع بلا بريد ولا جوال: يُقرأ من جديد بعد التأكيد. والشاشة المفتوحة للتعديل لا تُمس
    if (!canWrite) { clearCapCaches(); resetInbox(); resetAiData(); }
    if (want.remember) who.set(user.email);
    resolve(true);
    const r = await readMe();
    if (!r?.success) onUser({ method: m });
    toast(want.remember ? 'تبقى داخلًا للاطلاع 30 يومًا على هذا الجهاز' : want.again ? 'أُكّدت هويتك. أعد التنزيل الآن' : 'أُكّدت هويتك');
  };
  const declined = () => {
    const { want, resolve } = elevate;
    setElevate(null);
    resolve(false);
    if (want.lapsed) { setMe(null); onUser({ write_until: 0 }); readMe(); }
  };
  const openSettings = useCallback(() => setSettings(true), []);
  const closeSettings = useCallback(() => setSettings(false), []);
  // «حسابي والدخول» من البحث الشامل يفتح النافذة نفسها التي يفتحها الترس
  useEffect(() => { window.addEventListener(ACCOUNT_EVENT, openSettings); return () => window.removeEventListener(ACCOUNT_EVENT, openSettings); }, [openSettings]);
  const main = useRef(null);
  const reviewing = ctx === 'leaders' && route.tab === REVIEW_TAB;
  return (
    <div id="screen-dashboard" className={`visible${reviewing ? ' reviewing' : ''}`}>
      {/* أول محطة للوحة المفاتيح: تتخطى القائمة إلى الشاشة. العنوان بعد # مسار الصفحة، فالرابط ينقل التركيز ولا يغيّره */}
      {!reviewing && <a className="skip-link" href="#adm-main" onClick={(e) => { e.preventDefault(); main.current?.focus(); }}>تخطَّ إلى المحتوى</a>}
      {/* عطل البريد الآن: شريط أحمر رفيع أعلى كل صفحة يفتح بطاقة الصحة (للمدير ذي الكتابة) */}
      <OpsBanner enabled={canWrite} />
      {readOnly && (
        <div className="ro-banner" role="status">
          <span className="ro-banner-text">{remembered ? <><b>للاطلاع.</b><span className="ro-more"> التعديل والتنزيل وبيانات التواصل بعد تأكيد هويتك.</span></> : <><b>للقراءة فقط</b> حتى تؤكد هويتك.</>}</span>
          <button type="button" className="btn-sm primary" onClick={openConfirm}>أكّد هويتك</button>
        </div>
      )}
      {!readOnly && <PasskeyOffer show={!!user.no_passkey} onDone={() => onUser({ no_passkey: false })} />}
      {elevate && <StepUp purpose="write" {...askText(elevate.want, remembered)} fresh={!!elevate.want.fresh} remember={!!elevate.want.remember} passkeyOnly={!!elevate.want.passkey} onCancel={declined} onDone={confirmed} />}
      {/* القائمة الجانبية الموحدة: كل الأقسام والسياقات والبحث والحساب (Sidebar.jsx)، والشاشة بعدها مباشرة */}
      <Sidebar user={user} ctx={ctx} route={route} pending={pending} onContext={setCtx} onSettings={openSettings} onLogout={onLogout} sessionKey={sessionGen} />

      {/* حد التعليق هنا لا في main.jsx وحده: الإطار (الترويسة والسياقات والبحث الشامل) يظهر فورًا
          ويستقبل Ctrl+K، وتنتظر منطقة الشاشة وحدها قطعتها الكسولة */}
      {/* منطقة المحتوى الرئيسية. شاشة المراجعة تعلن منطقتها بنفسها، فيُرفع الدور هنا بلا إعادة تركيب للشاشة */}
      <div className="adm-main" id="adm-main" role={reviewing ? undefined : 'main'} tabIndex={-1} ref={main}>
      <Suspense fallback={<div className="la-loading">جارٍ التحميل…</div>}>
        {/* تغيّر الصلاحية (تأكيد الهوية) يعيد رسم الشاشة فتقرأ أزرارها وبياناتها من جديد */}
        <React.Fragment key={canWrite ? 'w' : 'r'}>{ctx === 'leaders' ? <Leaders canWrite={canWrite} pending={pending} isSuper={(user.role_id || user.role) === 'super_admin'} isOwner={!!user.is_owner} reader={user.email || user.name || ''} /> : ctx === 'matrix' ? <Matrix canWrite={canWrite} tab={route.tab} id={route.id} /> : ctx === 'visits' ? <Visits /> : ctx === 'ecosystem' ? <Ecosystem /> : ctx === 'planner' || ctx === 'sspdf' ? <EcoTool key={ctx} app={ctx} /> : <Contacts canWrite={canWrite} />}</React.Fragment>
      </Suspense>
      </div>

      <Palette owner={(user.role_id || user.role) === 'super_admin' || !!user.is_owner} canWrite={canWrite} />
      <Suspense fallback={null}>
        {settings && <Settings user={user} onUser={onUser} onClose={closeSettings} />}
      </Suspense>
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState(() => session.load()?.user || null);
  // انتهاء الجلسة لا يفك اللوحة: تبقى الشاشة وما كُتب في نماذجها تحت نافذة إعادة الدخول،
  // ثم يُعاد الحفظ من حيث توقف (تدقيق الجاهزية admin-core-8). مدة الجلسة نفسها لا تتغير
  const [expired, setExpired] = useState(false);
  // علم طبقة الهاتف على <html> (mobile-ui.js): مشغّل إلا لمن عاد إلى القديمة من الإعدادات
  useMobileUi(user);

  useEffect(() => {
    setExpiredHandler(() => { resetAiData(); setExpired(true); });
    // انتهاء الجلسة يمسح ردود «المساعد الذكي» المحفوظة، فلا تُعرض صلاحية الجلسة السابقة بعد إعادة الدخول
    setLeadersExpired(() => { resetAiData(); setExpired(true); });
  }, []);

  // من يدخل بحساب آخر تُفتح له اللوحة من جديد (المفتاح بالبريد)، فلا يرث ما فتحه غيره
  // ورقم الجلسة يتقدم مع كل دخول، فتعيد اللوحة قراءة صلاحيتها (me) لجلسة إعادة الدخول
  const [sessionGen, setSessionGen] = useState(0);
  // مخزن العدّادات مشترك على مستوى الوحدة: دخول جديد أو خروج لا يرث أعداد الجلسة السابقة
  // stay: اختار البقاء ودخل برمز البريد، فيؤكد بعد الدخول (Dashboard)
  const [stay, setStay] = useState(false);
  const stayed = useCallback(() => setStay(false), []);
  const signedIn = (token, u, keep = false) => { if (u.remembered) who.set(u.email); setStay(keep && !u.remembered); clearCapCaches(); resetInbox(); resetNav(); resetPeak(); resetAiData(); session.save(token, u); setUser(u); setExpired(false); setSessionGen((g) => g + 1); };
  const patchUser = useCallback((patch) => { session.patchUser(patch); setUser((u) => ({ ...u, ...patch })); }, []);

  // الجلسة على الجهاز مشتركة بين النوافذ (api.js): خروج في نافذة يُخرج الأخرى، ودخول فيها يحل هنا،
  // فلا تبقى نافذة تعمل بتوكن أُنهي ولا ترى حسابًا غير الذي دخل أخيرًا. بلا أثر مرئي على الحاسوب ما لم تتغير الجلسة
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key !== SESSION_KEY && e.key !== null) return;
      const d = session.adopt(e.key === null ? null : e.newValue);
      const tok = (v) => { try { return JSON.parse(v || 'null')?.token || null; } catch { return null; } };
      // أي تغيّر للتوكن (دخول بحساب آخر أو خروج): لا ترث النافذة عدّادات الجلسة السابقة ولا ردود «المساعد الذكي» المحفوظة بصلاحيتها
      const changed = tok(e.oldValue) !== (d?.token || null);
      if (changed) { clearCapCaches(); resetInbox(); resetNav(); resetPeak(); resetAiData(); }
      if (d?.user) {
        setUser((u) => (u?.email === d.user.email ? u : d.user));
        // جلسة جديدة من نافذة أخرى (توكن آخر): تُرفع نافذة إعادة الدخول وتُقرأ الصلاحية (me) من جديد
        if (changed) { setExpired(false); setSessionGen((g) => g + 1); }
      } else {
        // انتهاء الجلسة في نافذة أخرى (خروج أو 401) لا يفك اللوحة هنا: تبقى الشاشة وما كُتب فيها تحت نافذة إعادة الدخول (admin-core-8).
        // وبلا مستخدم تبقى شاشة الدخول كما هي، فلا أثر لهذا العلم
        setExpired(true);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);
  const logout = async () => {
    // قرار ما زال في مهلة التراجع (undo-send.js) يُرسل قبل أن تنتهي الجلسة، فلا يضيع بالخروج
    if (await flushPending() !== true && !window.confirm('لم يُؤكد حفظ آخر قرار لك. هل تخرج مع ذلك؟')) return;
    await call('logout').catch(() => {});
    session.clear();
    clearCapCaches();
    clearRecent();
    clearAllDrafts(); dropDrafts();
    resetInbox();
    resetNav(); resetPeak();
    resetAiData();
    setUser(null);
    setExpired(false);
  };

  return (
    <UIProvider>
      {user ? (
        <>
          {/* inert="" (React 18) يخرج اللوحة من التركيز والنقر ما دامت نافذة إعادة الدخول ظاهرة */}
          <div inert={expired ? '' : undefined}>
            <Dashboard key={user.email} user={user} onUser={patchUser} onLogout={logout} sessionGen={sessionGen} stay={stay && !expired} onStay={stayed} />
          </div>
          {expired && (
            <div className="reauth-overlay" role="dialog" aria-modal="true" aria-label="انتهت الجلسة">
              <Login onSignedIn={signedIn} initialEmail={user.email} title="انتهت جلستك"
                notice="ادخل من جديد لتكمل. ما كتبته باقٍ كما هو، فأعد حفظه بعد الدخول." />
            </div>
          )}
        </>
      ) : <Login onSignedIn={signedIn} known={who.get()} />}
    </UIProvider>
  );
}
