// ════════════════════════════════════════════════════════════════
// لوحة الإدارة (React) — الإطار: الدخول، الترويسة، السياقات، الإعدادات
// ════════════════════════════════════════════════════════════════
// السياقات: طلبات التواصل وتطبيق القادة ومصفوفة التأثير وزيارات الموقع.
import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { clearCapCaches } from './query-cache.js';
import { lazyRetry } from './lazy-retry.js';
import { call, ROLE_LABELS, session, SESSION_KEY, setExpiredHandler } from './api.js';
import { setLeadersExpired } from './leaders.js';
import { REVIEW_TAB } from './leaders-tabs.js';
import { flushPending } from '../../shared/ui/undo-send.js';
import { resetAiData } from './ai-hub-data.js';
import { UIProvider, useUI } from './ui.jsx';
import { writeState } from './write-access.js';
import { useHeadHeight } from './head-height.js';
import StepUp from './StepUp.jsx';
import Login from './screens/Login.jsx';
const Settings = lazyRetry(() => import('./screens/Settings.jsx'));
const Contacts = lazyRetry(() => import('./screens/Contacts.jsx'));
const Leaders = lazyRetry(() => import('./screens/Leaders.jsx'));
const Visits = lazyRetry(() => import('./screens/Visits.jsx'));
const Ecosystem = lazyRetry(() => import('./screens/Ecosystem.jsx'));
const EcoTool = lazyRetry(() => import('./screens/EcoTool.jsx'));
const Matrix = lazyRetry(() => import('./screens/Matrix.jsx'));
import { navigate, parseRoute, useRoute } from './route.js';
import { badgeLabel, badgeText, leadersTotal, resetInbox, usePending } from './pending.js';
import Palette from './Palette.jsx';
import { resetPeak } from './home.js';
import { useMobileUi, usePhoneUi } from './mobile-ui.js';
import { OpsBanner } from './OpsHealth.jsx';

const LOGO = '/assets/milestone-impact-inverted.svg';

// السياق يُحفظ للجلسة، فالتحديث يعيدك حيث كنت
const CTX_KEY = 'mi_admin_next_ctx';
// الدخول يفتح تطبيق القادة على نظرته العامة (صندوق «ينتظرني»)، لا طلبات التواصل: هناك ما ينتظر القرار. ومن ترك سياقًا آخر في جلسته يعود إليه
const savedCtx = () => { try { const c = sessionStorage.getItem(CTX_KEY); return ['contacts', 'matrix', 'planner', 'sspdf', 'visits', 'ecosystem'].includes(c) ? c : 'leaders'; } catch { return 'leaders'; } };

const CTXS = [['contacts', 'طلبات التواصل'], ['leaders', 'تطبيق القادة'], ['matrix', 'مصفوفة التأثير'], ['planner', 'المخطِّط'], ['sspdf', 'SSPDF'], ['visits', 'زيارات الموقع'], ['ecosystem', 'المنظومة']];

function Dashboard({ user, onUser, onLogout, sessionGen = 0 }) {
  const [settings, setSettings] = useState(false);
  const [ctxOpen, setCtxOpen] = useState(false);
  const phoneUi = usePhoneUi();
  // السياق من عنوان الصفحة، وإن خلا فآخر سياق في الجلسة
  const route = useRoute();
  const ctx = route.ctx || savedCtx();
  // يُقرأ العنوان لحظة التنفيذ لا من الحالة: تغيّر العنوان بين الرسم والأثر كان يعيد اللوحة إلى السياق المحفوظ
  useEffect(() => { if (!route.ctx && !parseRoute(window.location.hash).ctx) navigate({ ctx }, { replace: true }); }, [route.ctx, ctx]);
  useEffect(() => { try { sessionStorage.setItem(CTX_KEY, ctx); } catch { /* */ } }, [ctx]);
  // السياق المفتوح نفسه لا يُعاد التنقل إليه: كان يفرغ العنوان من فلاتره، وحين تُحمَّل الشاشة الكسولة بعده تقرؤه فارغًا
  // فتضيع فلاتر رابط مشترك أو صفحة أُعيد تحميلها (التُقط مع تقسيم الحزمة، البند 9.13)
  const setCtx = (c) => { if (c !== ctx) navigate({ ctx: c }); };
  // شريط السياق الموسّع في طبقة الهاتف يُطوى مع أي تغيّر للسياق (نقرة، أو عنوان، أو لوحة الأوامر، أو الرجوع)
  useEffect(() => { setCtxOpen(false); }, [ctx]);
  const pending = usePending(ctx);
  // عدّاد تطبيق القادة مجموع صندوق «ينتظرني» نفسه، ويحمرّ إن تأخر فيه بند عن مهلته
  const badge = { contacts: pending?.contacts || 0, leaders: leadersTotal(pending) };
  const lateOf = { leaders: pending?.badges?.late || 0 };
  const partialOf = { leaders: !!pending?.badges?.partial };
  // صلاحية الكتابة من حكم الخادم (me): جلسة رمز البريد للقراءة حتى «فعّل الكتابة» (write-access.js)
  const { toast } = useUI();
  const [me, setMe] = useState(null);
  const [elevate, setElevate] = useState(false);
  const headRef = useRef(null);
  useHeadHeight(headRef);
  // كل قراءة برقمها: رد جلسة سابقة يصل متأخرًا لا يغلب رد الجلسة الحالية
  const meSeq = useRef(0);
  const readMe = useCallback(() => {
    const n = ++meSeq.current;
    return call('me').then((r) => { if (n !== meSeq.current) return; setMe(r); if (r?.success && r.method) onUser({ method: r.method }); })
      .catch(() => { if (n === meSeq.current) setMe(null); });
  }, [onUser]);
  // إعادة الدخول بعد انتهاء الجلسة تبقي اللوحة (المفتاح بالبريد) لكنها جلسة جديدة قد تختلف طريقتها: يُنسى حكم الجلسة
  // السابقة ويُقرأ «me» من جديد، فلا يبقى شريط «للقراءة فقط» لجلسة تكتب ولا تُعرض الكتابة لجلسة رمز البريد
  useEffect(() => { setMe(null); readMe(); }, [readMe, sessionGen]);
  const { canWrite, readOnly } = writeState(user, me);
  const elevated = async (m) => { setElevate(false); onUser({ method: m }); await readMe(); toast('فُعّلت الكتابة لهذه الجلسة'); };
  const closeSettings = useCallback(() => setSettings(false), []);
  return (
    <div id="screen-dashboard" className={`visible${ctx === 'leaders' && route.tab === REVIEW_TAB ? ' reviewing' : ''}`}>
      {/* عطل البريد الآن: شريط أحمر رفيع أعلى كل صفحة يفتح بطاقة الصحة (للمدير ذي الكتابة) */}
      <OpsBanner enabled={canWrite} />
      {readOnly && (
        <div className="ro-banner" role="status">
          <span className="ro-banner-text"><b>للقراءة فقط</b> حتى تؤكد هويتك.</span>
          <button type="button" className="btn-sm primary" onClick={() => setElevate(true)}>أكّد الآن</button>
        </div>
      )}
      {elevate && <StepUp purpose="write" title="فعّل الكتابة في هذه الجلسة" onCancel={() => setElevate(false)} onDone={elevated} />}
      <header className="dash-header" ref={headRef}>
        <div className="dash-header-left">
          <div className="mi-logo"><img className="mi-logo-img" src={LOGO} alt="Milestone Impact" width="132" height="60" /></div>
          <div className="dash-header-sep" />
          <div className="dash-header-title">لوحة الإدارة</div>
        </div>
        <div className="dash-header-right">
          <div className="dash-user">
            <div className="dash-user-name">{user.name || user.email}</div>
            <div className="dash-user-role">{ROLE_LABELS[user.role_id || user.role] || '—'}</div>
          </div>
          <button className="dash-search-btn" onClick={() => window.dispatchEvent(new Event('mi:search'))} aria-keyshortcuts="Control+K" title="البحث الشامل (Ctrl+K)">ابحث أو أضف <kbd>Ctrl K</kbd></button>
          {/* على الجوال يُخفى الاسم من الترويسة (admin.css، المرحلة 3) فيبقى في تلميح «الإعدادات» */}
          <button className="dash-settings-btn" onClick={() => setSettings(true)} title={`الإعدادات · ${user.name || user.email}`} aria-label="الإعدادات">⚙</button>
          <button className="dash-logout" onClick={onLogout}>خروج</button>
        </div>
      </header>

      {/* في طبقة الهاتف التجريبية وحدها (المرحلة 5) يُطوى الشريط سطرًا واحدًا: السياق الحالي وزر يوسّع البقية.
          الزر لا يُرسم خارجها، فالحاسوب ومن أطفأ العلم يرون الشريط كما كان */}
      <nav id={phoneUi ? 'ctx-bar' : undefined} className={`ctx-bar${phoneUi && ctxOpen ? ' open' : ''}`} aria-label="السياق">
        {CTXS.map(([k, l]) => (
          <button key={k} className={`ctx-tab${ctx === k ? ' active' : ''}`} data-ctx={k} aria-current={ctx === k ? 'page' : undefined} onClick={() => { setCtxOpen(false); setCtx(k); }}><span className="dot" />{l}{badge[k] > 0 && <span className={`ctx-badge${lateOf[k] ? ' late' : ''}`} aria-label={badgeLabel(badge[k], lateOf[k], partialOf[k])}>{badgeText(badge[k], partialOf[k])}</span>}</button>
        ))}
        {phoneUi && <button type="button" className="ctx-more" aria-expanded={ctxOpen} aria-controls="ctx-bar" onClick={() => setCtxOpen((o) => !o)}>
          {ctxOpen ? 'أخفِ السياقات' : 'كل السياقات'}{!ctxOpen && CTXS.some(([k]) => k !== ctx && badge[k] > 0) && <><span className="ctx-more-dot" aria-hidden="true" /><span className="sr-only">، في سياق آخر ما ينتظرك</span></>}
        </button>}
      </nav>

      {/* حد التعليق هنا لا في main.jsx وحده: الإطار (الترويسة والسياقات والبحث الشامل) يظهر فورًا
          ويستقبل Ctrl+K، وتنتظر منطقة الشاشة وحدها قطعتها الكسولة */}
      <Suspense fallback={<div className="la-loading">جارٍ التحميل…</div>}>
        {/* تغيّر الصلاحية (فعّل الكتابة) يعيد رسم الشاشة فتقرأ أزرارها وبياناتها من جديد */}
        {ctx === 'leaders' ? <Leaders key={canWrite ? 'w' : 'r'} canWrite={canWrite} pending={pending} isSuper={(user.role_id || user.role) === 'super_admin'} isOwner={!!user.is_owner} /> : ctx === 'matrix' ? <Matrix canWrite={canWrite} tab={route.tab} id={route.id} /> : ctx === 'visits' ? <Visits /> : ctx === 'ecosystem' ? <Ecosystem /> : ctx === 'planner' || ctx === 'sspdf' ? <EcoTool key={ctx} app={ctx} /> : <Contacts canWrite={canWrite} />}
      </Suspense>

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
  // علم طبقة الهاتف التجريبية على <html> (mobile-ui.js): مطفأ إلا لمن شغّله من الإعدادات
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
  const signedIn = (token, u) => { clearCapCaches(); resetInbox(); resetPeak(); resetAiData(); session.save(token, u); setUser(u); setExpired(false); setSessionGen((g) => g + 1); };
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
      if (changed) { clearCapCaches(); resetInbox(); resetPeak(); resetAiData(); }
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
    resetInbox(); resetPeak();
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
            <Dashboard key={user.email} user={user} onUser={patchUser} onLogout={logout} sessionGen={sessionGen} />
          </div>
          {expired && (
            <div className="reauth-overlay" role="dialog" aria-modal="true" aria-label="انتهت الجلسة">
              <Login onSignedIn={signedIn} initialEmail={user.email}
                notice="انتهت جلستك. ادخل من جديد لتكمل، وما كتبته في الشاشة باقٍ كما هو، فأعد الحفظ بعد الدخول." />
            </div>
          )}
        </>
      ) : <Login onSignedIn={signedIn} />}
    </UIProvider>
  );
}
