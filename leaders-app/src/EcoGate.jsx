// ════════════════════════════════════════════════════════════════
// المنظومة: البوابة من معيّن الشعار، ومشهد الانتقال، وصفحة المنظومة (قرار المالك 2026-12-01)
// ════════════════════════════════════════════════════════════════
// يُحمَّل عند أول ضغطة على المعيّن لا مع التطبيق. ثلاث حالات:
//   ask    من لم ينضم: سطران عما سيحدث، وما وُجد له من حسابات بالبريد نفسه ليؤكد ربطها، ثم ينضم باختياره
//   scene  مشهد واحد: المعيّن في الوسط، ندخل من داخله، يظهر الشعار، ثم يصعد إلى ترويسة المنظومة.
//          نحو 3.2 ثانية في أول مرة على الجهاز، وبعدها التسلسل نفسه في نحو 700 مللي ثانية (انفتاح المعيّن)، ويُتخطى في أي لحظة
//   hub    صفحة المنظومة: بطاقة عضويته، ولوحة أدواته بمواصفة الأدوات نفسها. طبقة فوق التطبيق، والتطبيق تحتها كما تركه
// لا يُنسخ من بياناته شيء إلى هنا: الحال من الخادم (eco.state)، والاسم من جلسته.
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { call } from './api.js';
import { ECO_EXIT_MS, diamond, foundApps, glyphPaths, hubRows, ledger, markSceneSeen, saveTheme, savedTheme, sceneScale, sceneSeen, toolName, toolsOf } from './eco.js';
import { ECO_CROSSING, ecoCross } from './eco-cross.js';
import { SITES } from '../../supabase/functions/_shared/sites.js';
import rawLogo from './milestone-impact-inverted.svg?raw';

// الشعار من ملفه: الكلمة بلون النص، والمعيّن بذهب الهوية، ليتحرك كل منهما وحده
const PATHS = [...rawLogo.matchAll(/<path[^>]*\sd="([^"]+)"/g)].map((m) => m[1]);
const Logo = React.forwardRef(function Logo({ label }, ref) {
  return (
    <svg ref={ref} className="eco-logo" viewBox="0 0 3200 1454" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {PATHS.slice(0, -1).map((d, i) => <path key={i} className="w" d={d} />)}
      <path className="d" d={PATHS[PATHS.length - 1]} />
    </svg>
  );
});

// منحنيات الحركة: EMPH داخل الشاشة، DECEL للوصول، THRU للعبور، SPRING لاستقرار ناعم بلا ارتداد ظاهر
const EMPH = 'cubic-bezier(.3, 0, .1, 1)', DECEL = 'cubic-bezier(.16, .8, .24, 1)', THRU = 'cubic-bezier(.62, 0, .18, 1)';
const SPRING = typeof CSS !== 'undefined' && CSS.supports?.('animation-timing-function', 'linear(0, 1)') ? 'linear(0, .22 8%, .58 18%, .84 29%, .97 41%, 1.012 53%, 1.006 68%, 1)' : DECEL;
const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const reach = () => innerWidth + innerHeight;
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
const sinceAr = (iso) => { try { return new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-latn', { year: 'numeric', month: 'long' }).format(new Date(iso)); } catch { return ''; } };

// نافذة حوارية: التركيز يدور داخلها، وEsc يغلقها
function trap(e, box, onEsc) {
  if (e.key === 'Escape') { e.preventDefault(); onEsc(); return; }
  if (e.key !== 'Tab' || !box) return;
  const all = [...box.querySelectorAll('button:not([disabled]), input:not([disabled]), a[href]')];
  const at = all.indexOf(document.activeElement);
  if (e.shiftKey && at <= 0) { e.preventDefault(); all[all.length - 1]?.focus(); }
  else if (!e.shiftKey && at === all.length - 1) { e.preventDefault(); all[0]?.focus(); }
}

function Ask({ eco, onJoined, onCancel }) {
  const box = useRef(null);
  const found = foundApps(eco);
  const [pick, setPick] = useState(() => new Set(found));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { box.current?.querySelector('.eco-cta')?.focus(); }, []);
  const toggle = (k) => setPick((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const join = async () => {
    if (busy) return;
    setBusy(true); setErr('');
    const r = await call('eco.join', { links: [...pick] });
    if (r?.success && r.member) onJoined(r);
    else { setErr(r?.message || 'تعذّر الدخول إلى المنظومة الآن، حاول بعد قليل'); setBusy(false); }
  };
  return (
    <div className="eco-ask-back" onKeyDown={(e) => trap(e, box.current, onCancel)} onClick={(e) => { if (e.target === e.currentTarget && !busy) onCancel(); }}>
      <div ref={box} className="eco-ask" role="dialog" aria-modal="true" aria-labelledby="eco-ask-title" aria-describedby="eco-ask-desc">
        <span className="eco-eyebrow"><span className="eco-dia" aria-hidden="true" /><span className="eco-en" lang="en">Milestone Impact</span></span>
        <h2 id="eco-ask-title">ادخل المنظومة</h2>
        <p id="eco-ask-desc">ملف واحد يجمع منصات Milestone Impact. بياناتك تبقى في تطبيقاتها، وتخرج من المنظومة متى شئت.</p>
        {found.length > 0 && (
          <fieldset className="eco-ask-found">
            <legend>لك حساب بالبريد نفسه في هذه المنصات. اربط ما تريده بملفك:</legend>
            {found.map((k) => (
              <label key={k}><input type="checkbox" checked={pick.has(k)} disabled={busy} onChange={() => toggle(k)} /><span>{toolName(k, eco)}</span></label>
            ))}
          </fieldset>
        )}
        {err && <p className="eco-ask-err" role="alert">{err}</p>}
        <div className="eco-ask-acts">
          <button type="button" className="eco-cta" disabled={busy} onClick={join}><span className="eco-dia" aria-hidden="true" />{busy ? 'جارٍ الدخول' : 'ادخل المنظومة'}</button>
          <button type="button" className="eco-plain" disabled={busy} onClick={onCancel}>ليس الآن</button>
        </div>
      </div>
    </div>
  );
}

// رمز الأداة داخل معيّنها (eco.js · ECO_GLYPH): للزينة وحدها، والاسم والحال في اسم الخانة
function Glyph({ k }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {glyphPaths(k).map((a, i) => <path key={i} {...a} />)}
    </svg>
  );
}

// الأسهم وHome وEnd تنتقل بين خانات الشبكة التي تُضغط وتدور عند الطرفين (نمط القائمة في الأدوات).
// الأفقيان بحسب اتجاه الصفحة: في العربية السهم الأيسر إلى التالية
const MOVES = { ArrowDown: 1, ArrowUp: -1, ArrowLeft: 1, ArrowRight: -1, Home: 0, End: 0 };
function move(e) {
  if (!(e.key in MOVES)) return;
  const list = [...e.currentTarget.querySelectorAll('[role="menuitem"]:not([aria-disabled="true"])')];
  if (!list.length) return;
  e.preventDefault();
  const at = list.indexOf(document.activeElement);
  const flat = e.key === 'ArrowLeft' || e.key === 'ArrowRight';
  const step = flat && e.currentTarget.closest('[dir]')?.getAttribute('dir') === 'ltr' ? -MOVES[e.key] : MOVES[e.key];
  const to = e.key === 'Home' ? 0 : e.key === 'End' ? list.length - 1
    : at < 0 ? (step > 0 ? 0 : list.length - 1) : (at + step + list.length) % list.length;
  list[to].focus({ preventScroll: true });
}

function Hub({ me, eco, theme, shown, door, onMode, onBack, onLeft, brandRef, barRef, hubRef }) {
  const led = ledger(eco);
  const tools = toolsOf(eco);
  const rows = hubRows(eco);
  // العبور إلى أداة تستقبل التذكرة (eco-cross.js): التبويب يُفتح مع الضغطة نفسها ويُرسم فيه إطار العبور، ثم يُوجَّه بعد صدور
  // التذكرة. أثناءه يثبت وهج المعيّن متسعًا بلا كلمة، والنص للقارئ الآلي وحده. عند الفشل يُغلق التبويب وتُعرض جملة واحدة
  // ولأداة أذن الخادم بعبورها المباشر (hop) يُفتح التبويب عليها بطلب العبور بلا تذكرة، واتساع الوهج يبقى لحظة (eco-cross.js، المرحلة 5ب)
  const [crossing, setCrossing] = useState(null);   // مفتاح الأداة التي يجري العبور إليها: معيّنها يثبت مضيئًا
  const [crossErr, setCrossErr] = useState('');
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);
  useEffect(() => {
    const d = crossing ? door?.()?.closest?.('.eco-door') : null;
    if (!d) return undefined;
    d.classList.add('is-crossing');
    return () => d.classList.remove('is-crossing');
  }, [crossing, door]);
  const cross = async (t) => {
    if (crossing) return;
    setCrossErr(''); setCrossing(t.key);
    const r = await ecoCross(t);
    if (!alive.current) return;
    setCrossing(null);
    if (!r.ok) setCrossErr(r.message);
  };
  const [leaving, setLeaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const leave = async () => {
    if (busy) return;
    setBusy(true); setErr('');
    const r = await call('eco.leave');
    if (r?.success && !r.member) onLeft(r);
    else { setErr(r?.message || 'تعذّر الخروج الآن، حاول بعد قليل'); setBusy(false); }
  };
  return (
    <section className="eco-hub" ref={hubRef} hidden={!shown} aria-label="منظومة Milestone Impact">
      <div className="eco-bar" ref={barRef}><div className="eco-wrap">
        <button type="button" className={crossing ? 'eco-brand is-crossing' : 'eco-brand'} ref={brandRef} aria-label="العودة إلى رحلة القادة" onClick={onBack}><Logo /></button>
        <span className="eco-where eco-en" lang="en">Ecosystem</span>
        <span className="eco-grow" />
        <button type="button" className="eco-plain eco-mode" aria-label={theme === 'dark' ? 'الوضع الفاتح' : 'الوضع الداكن'} aria-pressed={theme === 'dark'} onClick={onMode}><i /></button>
        <button type="button" className="eco-plain" onClick={onBack}>عودة إلى القادة</button>
      </div></div>
      <div className="eco-wrap eco-main">
        <div className="eco-hall">
          <div className="eco-rv">
            <span className="eco-eyebrow"><span className="eco-dia" aria-hidden="true" /><span className="eco-en" lang="en">Milestone Impact</span></span>
            <h1>أهلًا بك في المنظومة</h1>
            <p className="eco-lead">ملف واحد يجمع ما تعمل عليه في منصات Milestone Impact. بياناتك تبقى في تطبيقاتها، وهنا تراها معًا.</p>
            {/* العدّاد لا يُعرض (قرار المالك 2026-12-03): أرقامه باقية للقارئ الآلي وحده، فعدد المرتبط بالملف لا يقوله سطر آخر */}
            <ul className="eco-ledger sr-only" aria-label="ملفك في المنظومة">
              <li><b>{led.linked}</b><span>مرتبطة بملفك</span></li>
              <li><b>{led.open}</b><span>مفتوحة لك</span></li>
              <li><b>{led.total}</b><span>منصات المنظومة</span></li>
            </ul>
          </div>
          <div className="eco-pass eco-rv" aria-label="بطاقة عضوية المنظومة">
            <div className="eco-pass-row top"><Logo /><span className="eco-en" lang="en">Member</span></div>
            <div className="eco-pass-row">
              <div className="eco-pass-who">
                <span>عضو المنظومة</span><b>{me.participant.full_name}</b>
                <div className="eco-pips" aria-hidden="true">{tools.map((t) => <i key={t.key} className={(eco.links || []).includes(t.key) ? undefined : 'off'} />)}</div>
              </div>
              {eco.joined_at && <div className="eco-pass-since"><span>عضو منذ</span><b>{sinceAr(eco.joined_at)}</b></div>}
            </div>
          </div>
        </div>
        <h2 className="eco-sec eco-rv">منصاتك</h2>
        <div className="eco-panel eco-rv">
          <div className="eco-head"><span lang="en" dir="ltr">Milestone Impact</span></div>
          {/* من أنا: بريد الحساب الداخل، فلا يعبر أحد إلى أداة وهو يظن نفسه في حساب آخر */}
          {me.participant.email && <p className="eco-who">داخل بحساب <bdi dir="ltr">{me.participant.email}</bdi></p>}
          <div className="eco-list" role="menu" aria-label="منظومة Milestone Impact" onKeyDown={move}>
            {rows.map((t) => {
              const act = !t.here && t.open;
              const cls = `eco-row${t.here ? ' is-here' : ''}${t.quiet ? ' is-quiet' : ''}${!t.here && !t.open ? ' is-off' : ''}${crossing === t.key ? ' is-crossing' : ''}`;
              /* الحال بالشكل، وجملتها في اسم الخانة للقارئ الآلي (الاسم، ثم الحال): «مفتوح لك» لا تُرى تحت المعيّن الممتلئ */
              const label = `${t.name}، ${t.note}`;
              const inner = <><i className="eco-mark" aria-hidden="true"><Glyph k={t.key} /></i><span className="eco-row-text"><b className="eco-name">{t.latin ? <bdi lang="en">{t.name}</bdi> : t.name}</b><small className="eco-sub">{t.note}</small></span></>;
              /* الحالية وغير المفتوحة له خانة للاطلاع لا تُضغط: غير المفتوحة كانت تفتح شاشة دخول الأداة فيظن أن العبور تعطل */
              if (!act) return <div key={t.key} role="menuitem" className={cls} data-key={t.key} aria-label={label} aria-disabled="true" aria-current={t.here ? 'true' : undefined}>{inner}</div>;
              if (t.sso) return <button key={t.key} type="button" role="menuitem" className={cls} data-key={t.key} aria-label={label} onClick={() => cross(t)}>{inner}</button>;
              return <a key={t.key} role="menuitem" className={cls} data-key={t.key} aria-label={label} href={t.url} target="_blank" rel="noopener noreferrer">{inner}</a>;
            })}
          </div>
          <a className="eco-all" href={`${SITES.mi}/platforms/`} target="_blank" rel="noopener noreferrer">كل المنصات</a>
          {crossErr && <p className="eco-err" role="alert">{crossErr}</p>}
        </div>
        <span className="sr-only" role="status">{crossing ? ECO_CROSSING : ''}</span>
        <div className="eco-foot">
          <span>بياناتك في كل منصة تبقى فيها، والمنظومة تربط بينها فقط.</span>
          {!leaving ? <button type="button" className="eco-link" onClick={() => setLeaving(true)}>الخروج من المنظومة</button>
            : <><span role="status">تُفك الروابط وتبقى حساباتك وبياناتك كما هي.</span>
              <button type="button" className="eco-plain" disabled={busy} onClick={leave}>{busy ? 'جارٍ الخروج…' : 'اخرج من المنظومة'}</button>
              <button type="button" className="eco-link" disabled={busy} onClick={() => setLeaving(false)}>تراجع</button></>}
          {err && <span role="alert">{err}</span>}
        </div>
      </div>
    </section>
  );
}

export default function EcoGate({ me, eco, door, onState, onClose }) {
  const [phase, setPhase] = useState(eco?.member ? 'scene' : 'ask');
  const [hubOn, setHubOn] = useState(false);
  const [theme, setTheme] = useState(() => savedTheme() || (typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  const el = useRef({});
  const brand = useRef(null), bar = useRef(null), hub = useRef(null);
  const running = useRef([]);
  const busy = useRef(false);
  // المشهد: معامل مدده يُحسب مرة لكل فتح، وتخطيه مرة، والخروج الهادئ مرة
  const pace = useRef(null), skipping = useRef(false), leaving = useRef(null);
  const [out, setOut] = useState(false);
  const set = (k) => (n) => { el.current[k] = n; };
  const play = (node, frames, opts) => { if (!node) return { finished: Promise.resolve() }; const a = node.animate(frames, { fill: 'both', easing: DECEL, ...opts }); running.current.push(a); return a; };
  const stop = () => { running.current.forEach((a) => a.cancel()); running.current = []; };

  // التطبيق تحتها ساكن: لا يمرر ولا يستقبل تركيزًا ما دامت المنظومة مفتوحة
  useEffect(() => {
    const app = document.getElementById('root');
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    if (app) app.inert = true;
    return () => { document.body.style.overflow = prev; if (app) app.inert = false; stop(); clearTimeout(leaving.current); };
  }, []);
  // الخروج من الطبقة: خطوة السجل التي أضافتها تُسحب، فيعود زر الرجوع في المتصفح كما كان
  const finish = useCallback(() => { if (history.state?.eco) history.back(); else onClose(); }, [onClose]);

  const close = useCallback(() => {
    if (busy.current) return;
    const d = door?.();
    if (calm() || phase !== 'hub' || !d || !hub.current) {
      // بلا حركة العودة: خفوت قصير ثم تُزال (مدة خروج لوحة الأدوات). قبل ظهور الصفحة لا شيء يخفت
      if (phase !== 'hub' || !hub.current) finish();
      else if (leaving.current == null) { setOut(true); leaving.current = setTimeout(finish, ECO_EXIT_MS); }
      return;
    }
    // العودة: المنظومة تنغلق عائدةً إلى معيّن شعار التطبيق، أقصر من الدخول
    busy.current = true;
    const q = d.getBoundingClientRect(), x = q.left + q.width / 2, y = q.top + q.height / 2;
    hub.current.scrollTo({ top: 0 });
    play(hub.current, [{ clipPath: diamond(x, y, reach()) }, { clipPath: diamond(x, y, 0) }], { duration: 900, easing: EMPH }).finished
      .then(() => { busy.current = false; finish(); }).catch(() => { busy.current = false; finish(); });
  }, [phase, door, finish]);

  useEffect(() => {
    if (phase !== 'hub') return undefined;
    history.pushState({ ...(history.state || {}), eco: true }, '');
    const back = () => onClose();
    window.addEventListener('popstate', back);
    const esc = (e) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', esc);
    return () => { window.removeEventListener('popstate', back); window.removeEventListener('keydown', esc); };
  }, [phase, close, onClose]);

  // تخطي المشهد في أي لحظة (Escape، أو ضغطة في أي مكان، أو زر التخطي): حركاته تقف حيث هي، وما بدأ من حركات الصفحة
  // يستقر، ثم يخفت المشهد عن صفحة المنظومة وهي في حالها الأخيرة. الإغلاق متاح من لحظة التخطي
  const skip = () => {
    if (phase !== 'scene' || skipping.current) return;
    skipping.current = true; busy.current = false;
    flushSync(() => setHubOn(true));
    const intro = el.current.intro;
    running.current.forEach((a) => { try { if (intro?.contains(a.effect?.target)) a.pause(); else a.cancel(); } catch { /* حركة انتهت */ } });
    const done = () => setPhase('hub');
    play(intro, [{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: 'ease-out' }).finished.then(done, done);
  };
  const skipNow = useRef(skip);
  skipNow.current = skip;
  useEffect(() => {
    if (phase !== 'scene') return undefined;
    const esc = (e) => { if (e.key === 'Escape') { e.preventDefault(); skipNow.current(); } };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [phase]);

  // المشهد: حركة واحدة متصلة. الترتيب والمحتوى واحد في المرتين، والمدد والتأخيرات كلها تُضرب في معامل واحد (eco.js · sceneScale)
  useLayoutEffect(() => {
    if (phase !== 'scene') return undefined;
    // مع تخفيف الحركة: الحال الأخيرة بعد خفوت قصير (eco.css · eco-soft)، بلا مشهد
    if (calm()) { setHubOn(true); setPhase('hub'); return undefined; }
    busy.current = true;
    let live = true;
    if (pace.current == null) { pace.current = sceneScale(!sceneSeen()); markSceneSeen(); }
    const k = pace.current;
    const run = (node, frames, o) => play(node, frames, { ...o, duration: o.duration * k, delay: (o.delay || 0) * k });
    const on = () => live && !skipping.current;
    const e = el.current;
    e.skip?.focus({ preventScroll: true });
    const R = reach(), cx = innerWidth / 2, cy = innerHeight / 2, cover = R / 46, T0 = 1500, ZOOM = 1650;
    // 1. تعتيم هادئ، والمعيّن يظهر في المنتصف بهالته، ولمعة تمر على وجهه
    run(e.veil, [{ opacity: 0 }, { opacity: 1 }], { duration: 560, easing: 'ease-out' });
    run(e.glow, [{ opacity: 0, scale: .7 }, { opacity: 1, scale: 1 }], { duration: 1100, delay: 180 });
    run(e.gem, [{ opacity: 0 }, { opacity: 1 }], { duration: 620, delay: 200, easing: 'ease-out' });
    run(e.gem, [{ '--eco-sheen': '-70%' }, { '--eco-sheen': '70%' }], { duration: 1150, delay: 620, easing: EMPH });
    // 2. الدخول من داخله: يستقر، ينكمش قليلًا تمهيدًا، ثم يكبر نحوك وقلبه ينفتح على المنظومة
    run(e.gem, [{ scale: .84, easing: DECEL }, { scale: 1, offset: .26, easing: 'ease-in-out' }, { scale: .955, offset: .47, easing: THRU }, { scale: cover }],
      { duration: T0 + ZOOM - 200, delay: 200, easing: 'linear' });
    run(e.glow, [{ opacity: 1, scale: 1 }, { opacity: 0, scale: 1.5 }], { duration: 620, delay: T0 - 120, easing: 'ease-in', fill: 'forwards' });
    run(e.inside, [{ clipPath: diamond(cx, cy, 0), '--eco-depth': 1.08 }, { clipPath: diamond(cx, cy, R), '--eco-depth': 1 }], { duration: ZOOM - 140, delay: T0 + 140, easing: THRU });
    (e.rings || []).forEach((r, i) => run(r, [{ opacity: 0, scale: 1 }, { opacity: .45, scale: cover * .09, offset: .32 }, { opacity: 0, scale: cover * .62 }], { duration: ZOOM + 260, delay: T0 + 160 + i * 210, easing: THRU }));
    // 3. في الداخل يظهر الشعار: معيّنه يستقر في مركز العبور، ثم الكلمة خارجةً منه
    const IN = T0 + ZOOM - 520;
    const logo = e.logo;
    const word = logo ? [...logo.querySelectorAll('.w')] : [];
    run(logo?.querySelector('.d'), [{ opacity: 0, scale: 1.3 }, { opacity: 1, scale: 1 }], { duration: 1100, delay: IN, easing: SPRING });
    word.forEach((w) => run(w, [{ opacity: 0 }, { opacity: 1 }], { duration: 1000, delay: IN + 280 }));
    run(logo, [{ filter: 'blur(5px)' }, { filter: 'blur(0px)' }], { duration: 1000, delay: IN + 280 });
    const cap = run(e.cap, [{ opacity: 0, translate: '0 6px' }, { opacity: 1, translate: '0 0' }], { duration: 820, delay: IN + 660 });
    // 4. يصعد الشعار إلى ترويسة المنظومة ويصير شعارها، والصفحة تظهر حوله
    cap.finished.then(() => wait(760 * k)).then(() => {
      if (!on()) return null;
      flushSync(() => setHubOn(true));
      const target = brand.current?.querySelector('svg');
      if (logo && target) {
        const a = logo.getBoundingClientRect(), b = target.getBoundingClientRect();
        const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
        run(logo, [{ translate: '0 0', scale: 1 }, { translate: `${dx}px ${dy}px`, scale: b.width / a.width }], { duration: 1050, easing: EMPH });
      }
      run(e.cap, [{ opacity: 1 }, { opacity: 0 }], { duration: 360, easing: 'ease-out' });
      run(bar.current, [{ '--eco-hl': 0 }, { '--eco-hl': 1 }], { duration: 1300, delay: 500, easing: EMPH, fill: 'backwards' });
      hub.current?.querySelectorAll('.eco-rv').forEach((n, i) => run(n, [{ opacity: 0, translate: '0 12px' }, { opacity: 1, translate: '0 0' }], { duration: 880, delay: 480 + i * 80, fill: 'backwards' }));
      return run(e.intro, [{ opacity: 1 }, { opacity: 1, offset: .74 }, { opacity: 0 }], { duration: 1320, easing: 'ease-in-out' }).finished;
    }).then(() => { if (on()) { busy.current = false; setPhase('hub'); } }).catch(() => { if (on()) { busy.current = false; setHubOn(true); setPhase('hub'); } });
    return () => { live = false; };
  }, [phase]);

  // بعد المشهد تُزال حركاته المنتهية فلا تبقى صفحة المنظومة أسيرة قيمها، والتركيز إلى شعارها
  useEffect(() => { if (phase === 'hub') { stop(); brand.current?.focus({ preventScroll: true }); } }, [phase]);

  // تبديل الوضع: الوضع الجديد ينكشف من الزر على شكل معيّن
  const mode = (ev) => {
    const next = theme === 'dark' ? 'light' : 'dark';
    const flip = () => { flushSync(() => setTheme(next)); saveTheme(next); };
    if (calm() || !document.startViewTransition) { flip(); return; }
    const q = ev.currentTarget.getBoundingClientRect(), x = q.left + q.width / 2, y = q.top + q.height / 2;
    const html = document.documentElement;
    html.classList.add('eco-flip');
    const t = document.startViewTransition(flip);
    t.ready.then(() => html.animate([{ clipPath: diamond(x, y, 0) }, { clipPath: diamond(x, y, reach()) }], { duration: 900, easing: EMPH, pseudoElement: '::view-transition-new(root)' })).catch(() => {});
    t.finished.finally(() => html.classList.remove('eco-flip'));
  };

  return createPortal(
    <div className={out ? 'eco-root is-leaving' : 'eco-root'} data-theme={theme} dir="rtl" lang="ar">
      {phase === 'ask' && <Ask eco={eco} onJoined={(r) => { onState(r); setPhase('scene'); }} onCancel={onClose} />}
      {phase !== 'ask' && <Hub me={me} eco={eco} theme={theme} shown={hubOn} onMode={mode} door={door} onBack={close} onLeft={(r) => { onState(r); finish(); }} brandRef={brand} barRef={bar} hubRef={hub} />}
      {phase === 'scene' && (
        <div className="eco-intro" ref={set('intro')} onClick={skip}>
          <div className="eco-veil" ref={set('veil')} aria-hidden="true" />
          {/* الترتيب مقصود: داخل المعيّن فوق المعيّن نفسه، فيبقى من الذهب إطار يرقّ ثم يزول */}
          <div className="eco-glow" ref={set('glow')} aria-hidden="true" />
          <div className="eco-gem" ref={set('gem')} aria-hidden="true" />
          <div className="eco-inside" ref={set('inside')} aria-hidden="true">
            <div className="eco-mark"><Logo ref={set('logo')} /><span className="eco-cap" ref={set('cap')}>المنظومة</span></div>
          </div>
          {[0, 1, 2].map((i) => <i key={i} className="eco-ring" aria-hidden="true" ref={(n) => { const r = el.current.rings || (el.current.rings = []); r[i] = n; }} />)}
          {/* زر التخطي: لا يُرى إلا بتركيز لوحة المفاتيح، في أسفل الشاشة بعيدًا عن المعيّن */}
          <button type="button" className="eco-skip" ref={set('skip')} onClick={skip}>تخطَّ المشهد</button>
        </div>
      )}
    </div>,
    document.body,
  );
}
