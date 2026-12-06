// ════════════════════════════════════════════════════════════════
// الجولة الحيّة التفاعلية لحساب العرض: إضاءة العنصر المقصود ولوحة شرح، خطوة خطوة على شاشات حقيقية
// ════════════════════════════════════════════════════════════════
// تظهر لحساب العرض وحده (رابط من لوحة الإدارة: /#demo=<جلسة>). الخطوات في tour-steps.js:
// كل خطوة تنقل إلى شاشتها، وتضيء العنصر الذي يحمل data-tour المطابق، وتشرحه؛ وبعضها يفعل فعلًا
// بضغطة (الدخول، تعبئة الملف، إرسال القياس، طرح سؤال أقران تجريبي). التعتيم لا يحجب النقر، فالمقدِّم
// يستطيع التفاعل مع الشاشة أثناء الشرح. وضع المقدِّم يكبّر النص لجهاز العرض، والأسهم تنقل بين الخطوات.
// التصور: docs/journey/2026-11-05-تصور-الجولة-الحية-التفاعلية-v1.md
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { call } from './api.js';
import { flagsOf, tourStepsFor } from './features.js';
import { TOUR_ACTS, TOUR_AUDIO, TOUR_AUDIO_BASE, TOUR_PEER_SAMPLE, TOUR_STEPS } from './tour-steps.js';

const KEY = 'mi_demo_step';
export const DEMO_PENDING = 'mi_demo_pending';
const PRESENTER = 'mi_tour_presenter';
// إغلاق الجولة بزر «×» يبقى في هذا التبويب، وتُستأنف من أدوات شريط التجربة (DemoBar.jsx) بالحدث TOUR_RESUME
const OFF = 'mi_tour_off';
export const TOUR_RESUME = 'mi-tour-resume';
export const TOUR_CLOSED = 'mi-tour-closed';
export const tourClosed = () => store.get(OFF) === '1';
const store = {
  get(k) { try { return sessionStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { sessionStorage.setItem(k, v); } catch { /* وضع خاص */ } },
  del(k) { try { sessionStorage.removeItem(k); } catch { /* وضع خاص */ } },
};

// رابط العرض: /#demo=<جلسة> يُحفظ ولا يُدخل تلقائيًا، فيبدأ العرض من شاشة الدخول
export function captureDemoLink() {
  const m = location.hash.match(/^#demo=([A-Za-z0-9_-]{20,})$/);
  if (!m) return false;
  store.set(DEMO_PENDING, m[1]);
  store.set(KEY, '0');
  history.replaceState(null, '', location.pathname);
  return true;
}
export const demoPending = () => !!store.get(DEMO_PENDING);
export const dropDemoLink = () => { store.del(DEMO_PENDING); store.del(KEY); };

// متى تُعرض الجولة (2026-11-22): لحساب العرض، أو قبل الدخول برابط عرض. الحساب الحقيقي الداخل لا تُعرض له الجولة
// ولو بقي رابط عرض في الجلسة، لأن أفعالها (طرح سؤال أقران) تُكتب في حسابه؛ يُعرض له تنبيه بدلها ('conflict')
export function tourMode(me, demo) {
  if (me?.participant?.is_demo) return 'tour';
  if (!me) return demo ? 'tour' : null;
  return demo ? 'conflict' : null;
}

// التنبيه حين يُفتح رابط عرض والجهاز داخل بحساب حقيقي: لا جولة فوق الحساب، بل خياران صريحان
export function DemoConflict({ onSignOut, onDismiss }) {
  return (
    <aside className="tour" role="region" aria-label="رابط العرض">
      <div className="tour-body">
        <h2>رابط عرض مفتوح وأنت داخل بحسابك</h2>
        <p>الجولة التجريبية لا تعمل على حسابك الحقيقي حتى لا يُكتب فيه شيء. اخرج ثم افتح العرض، أو تجاهل الرابط.</p>
      </div>
      <div className="tour-actions">
        <button type="button" className="btn" onClick={onSignOut}>اخرج وافتح العرض</button>
        <button type="button" className="btn ghost" onClick={onDismiss}>تجاهل الرابط</button>
      </div>
    </aside>
  );
}

// القادم من أداة بحساب غير الحساب الداخل هنا (eco-from.js): بالقالب نفسه، والبقاء هو الزر الأول والافتراضي
export function EcoFromConflict({ text, mine, email, onStay, onSwitch }) {
  return (
    <aside className="tour" role="region" aria-label={text.title}>
      <div className="tour-body">
        <h2>{text.title}</h2>
        <p>{text.here} <bdi dir="ltr">{mine}</bdi>، {text.there} <bdi dir="ltr">{email}</bdi>. {text.hint}</p>
      </div>
      <div className="tour-actions">
        <button type="button" className="btn" onClick={onStay}>{text.stay}</button>
        <button type="button" className="btn ghost" onClick={onSwitch}>{text.go}</button>
      </div>
    </aside>
  );
}

// يُعلم الشاشات المفتوحة بأن بيانات الجولة تغيّرت (مثل طلب أقران جديد) لتعيد التحميل
export const TOUR_REFRESH = 'mi-tour-refresh';

// موضع العنصر المضاء: يُبحث عنه بعد الانتقال (حتى 4 ثوانٍ)، ويُمرَّر إلى وسط الشاشة، ويُتابَع عند التمرير وتغيير المقاس
function useSpotlight(anchor, active) {
  const [rect, setRect] = useState(null);
  useEffect(() => {
    setRect(null);
    if (!active || !anchor) return undefined;
    let el = null, tries = 0, stopped = false, timer = 0;
    // قسم مقفل مطوي تحت «قريبًا»: تضيء الجولة العنصر الجامع بدل خطوة بلا إضاءة
    const find = () => document.querySelector(`[data-tour="${anchor}"]`)
      || (anchor.startsWith('nav-') ? document.querySelector(`[data-tour-holds~="${anchor.slice(4)}"]`) : null);
    const measure = () => {
      if (stopped || !el || !el.isConnected) { el = null; return; }
      const r = el.getBoundingClientRect();
      setRect({ x: r.left, y: r.top, w: r.width, h: r.height });
    };
    const seek = () => {
      if (stopped) return;
      el = find();
      // العنصر داخل قسم مطوي (أقسام «رحلتي» الثانوية مطوية افتراضيًا): تفتحه الجولة لتضيء العنصر نفسه لا سطر طيه
      if (el) { for (let d = el.parentElement?.closest('details:not([open])'); d; d = d.parentElement?.closest('details:not([open])')) d.open = true; }
      if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); timer = setTimeout(measure, 420); return; }
      if (tries++ < 40) timer = setTimeout(seek, 100);
    };
    seek();
    const onChange = () => { if (el) measure(); else if (tries >= 40) seek(); };
    window.addEventListener('scroll', onChange, true);
    window.addEventListener('resize', onChange);
    const iv = setInterval(onChange, 600);
    return () => { stopped = true; clearTimeout(timer); clearInterval(iv); window.removeEventListener('scroll', onChange, true); window.removeEventListener('resize', onChange); };
  }, [anchor, active]);
  return rect;
}

export default function LiveTour({ me, onAccept, onGo }) {
  // خطوة الميزة المخفية (القاعة) تُحذف قبل العداد، فلا تقود الجولة إلى شاشة مخفية ولا يُذكر ما أُخفي (مفاتيح الميزات)
  // قبل الدخول لا تُعرف المفاتيح، فالقاعة مخفية حتى يقول الخادم غير ذلك: الزائر برابط العرض لا يرى ميزة مخفية.
  // وحين تتغير الخطوات (الدخول أو تبدّل المفتاح) تبقى الجولة على الخطوة نفسها بمفتاحها لا برقمها
  const hallOn = !!me && flagsOf(me).hall;
  // وتقدير المدير والزملاء مع مفتاح 360: مطفأ أو قبل الدخول فخطوة الأثر بلا ذكره (noF360)
  const f360On = !!me && flagsOf(me).f360;
  const STEPS = useMemo(() => tourStepsFor(TOUR_STEPS, { hall: hallOn, katon: true, f360: f360On }), [hallOn, f360On]);
  const [at, setI] = useState(() => Math.max(0, Number(store.get(KEY)) || 0));
  const prevSteps = useRef(STEPS);
  useEffect(() => {
    const prev = prevSteps.current;
    prevSteps.current = STEPS;
    if (prev === STEPS) return;
    const key = prev[Math.min(prev.length - 1, at)]?.key;
    const k = STEPS.findIndex((s) => s.key === key);
    if (k >= 0 && k !== at) { setI(k); store.set(KEY, String(k)); }
  }, [STEPS, at]);
  const i = Math.min(STEPS.length - 1, at);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [min, setMin] = useState(false);
  const [off, setOff] = useState(() => store.get(OFF) === '1');
  useEffect(() => { const on = () => { store.del(OFF); setOff(false); setMin(false); }; window.addEventListener(TOUR_RESUME, on); return () => window.removeEventListener(TOUR_RESUME, on); }, []);
  const [presenter, setPresenter] = useState(() => store.get(PRESENTER) === '1');
  const [audioOk, setAudioOk] = useState(TOUR_AUDIO);
  const audio = useRef(null);
  const step = STEPS[i];
  const last = i === STEPS.length - 1;
  const signedIn = !!me;
  const rect = useSpotlight(step.anchor, !min && (signedIn || !step.go));

  const to = useCallback((n) => {
    const k = Math.min(STEPS.length - 1, Math.max(0, n));
    setI(k); store.set(KEY, String(k)); setErr('');
    audio.current?.pause();
    if (STEPS[k].go && me) onGo(STEPS[k].go);
  }, [me, onGo, STEPS]);

  // الأسهم تنقل بين الخطوات، وEscape يصغّر اللوحة (لا تعمل أثناء الكتابة في حقل)
  useEffect(() => {
    const onKey = (e) => {
      const tag = (e.target?.tagName || '').toLowerCase();
      if (['input', 'textarea', 'select'].includes(tag) || e.target?.isContentEditable) return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); if (!STEPS[i].act || signedIn) to(i + 1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); to(i - 1); }
      else if (e.key === 'Escape') setMin((m) => !m);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [i, signedIn, to]);

  const run = async () => {
    setBusy(true); setErr('');
    try {
      // حارس ثانٍ: لا فعل للجولة على حساب غير تجريبي، ولو عُرضت خطأً
      if (step.act !== 'login' && !me?.participant?.is_demo) throw new Error('الجولة تعمل على الحساب التجريبي وحده');
      if (step.act === 'login') {
        const token = store.get(DEMO_PENDING);
        if (!token) throw new Error('افتح الحساب التجريبي من لوحة الإدارة من جديد');
        onAccept({ token });
        const r = await call('me');
        if (!r.success) throw new Error(r.message);
        store.del(DEMO_PENDING);
        onAccept(r);
      } else if (step.act === 'profile') {
        const r = await call('demo.fill-profile');
        if (!r.success) throw new Error(r.message);
        onAccept(r);
      } else if (step.act === 'assessment') {
        const r = await call('demo.fill-assessment');
        if (!r.success) throw new Error(r.message);
        onAccept(r);
      } else if (step.act === 'peer') {
        const r = await call('peer.ask', { text: TOUR_PEER_SAMPLE, source: 'free', ref_id: null, target_team: null });
        if (!r.success) throw new Error(r.message);
        window.dispatchEvent(new CustomEvent(TOUR_REFRESH));
      }
      to(i + 1);
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };

  const togglePresenter = () => { const v = !presenter; setPresenter(v); store.set(PRESENTER, v ? '1' : '0'); };
  // فعل الخطوة متاح إن لم تكن تحتاج دخولًا، أو كان المشارك داخلًا
  const canAct = step.act && (step.act === 'login' ? !signedIn : signedIn);
  const nextAllowed = !step.act || signedIn;

  if (off) return null;
  if (min) return (
    <div className="tour-pill-wrap">
      <button type="button" className="tour-pill" aria-label={`الجولة الحيّة، الخطوة ${i + 1} من ${STEPS.length}`} onClick={() => setMin(false)}><span className="tour-pill-l">الجولة الحيّة · </span>{i + 1}/{STEPS.length}</button>
      <button type="button" className="tour-x" data-testid="tour-close" aria-label="أغلق الجولة" onClick={() => { store.set(OFF, '1'); setOff(true); window.dispatchEvent(new CustomEvent(TOUR_CLOSED)); }}>×</button>
    </div>
  );
  return (
    <>
      {rect && <div className="tour-spot" aria-hidden="true" style={{ left: rect.x - 8, top: rect.y - 8, width: rect.w + 16, height: rect.h + 16 }} />}
      <aside className={`tour${presenter ? ' presenter' : ''}`} role="region" aria-label="الجولة الحيّة">
        <div className="tour-steps" aria-hidden="true">{STEPS.map((s, k) => <i key={s.key} className={k < i ? 'done' : k === i ? 'on' : ''} />)}</div>
        <div className="tour-body">
          <div className="tour-head">
            <p className="tour-eyebrow">الجولة الحيّة · الخطوة {i + 1} من {STEPS.length}</p>
            <select className="tour-jump" aria-label="انتقل إلى خطوة" value={i} onChange={(e) => to(Number(e.target.value))}>
              {STEPS.map((s, k) => <option key={s.key} value={k}>{k + 1}. {s.t}</option>)}
            </select>
          </div>
          <h2>{step.t}</h2>
          <p>{step.d}</p>
          {step.links && (
            <p className="tour-links">{step.links.map(([l, href]) => <a key={href} className="btn sm ghost" href={href} target="_blank" rel="noopener noreferrer">{l}</a>)}</p>
          )}
          {err && <p className="tour-err" role="alert">{err}</p>}
        </div>
        <div className="tour-actions">
          {canAct && <button type="button" className="btn" disabled={busy} onClick={run}>{busy ? 'لحظة…' : step.btn}</button>}
          {!canAct && !last && <button type="button" className="btn" disabled={!nextAllowed} onClick={() => to(i + 1)}>التالي</button>}
          {last && <button type="button" className="btn" onClick={() => to(0)}>من البداية</button>}
          {i > 0 && <button type="button" className="btn ghost" onClick={() => to(i - 1)}>السابق</button>}
          <div className="tour-tools">
            {/* مقطع الخطوة تسجيل said القديم: لا يُعرض حيث صُحّح نصها (d) حتى يُعاد التسجيل */}
            {audioOk && !step.said && (
              <button type="button" className="link small" onClick={() => { const a = audio.current; if (!a) return; if (a.paused) { a.src = `${TOUR_AUDIO_BASE}${TOUR_STEPS.findIndex((s) => s.key === step.key) + 1}.mp3`; a.play().catch(() => setAudioOk(false)); } else a.pause(); }}>▶ الصوت</button>
            )}
            <button type="button" className="link small" onClick={togglePresenter} aria-pressed={presenter}>{presenter ? 'نص عادي' : 'وضع المقدِّم'}</button>
            <button type="button" className="link small" onClick={() => setMin(true)}>إخفاء</button>
          </div>
          {TOUR_AUDIO && !step.said && <audio ref={audio} preload="none" onError={() => setAudioOk(false)} />}
        </div>
      </aside>
    </>
  );
}
