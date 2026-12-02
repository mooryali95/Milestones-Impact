// ════════════════════════════════════════════════════════════════
// المنظومة: البوابة من معيّن الشعار، ومشهد الانتقال، وصفحة المنظومة (قرار المالك 2026-12-01)
// ════════════════════════════════════════════════════════════════
// يُحمَّل عند أول ضغطة على المعيّن لا مع التطبيق. ثلاث حالات:
//   ask    من لم ينضم: سطران عما سيحدث، وما وُجد له من حسابات بالبريد نفسه ليؤكد ربطها، ثم ينضم باختياره
//   scene  مشهد واحد: المعيّن في الوسط، ندخل من داخله، يظهر الشعار، ثم يصعد إلى ترويسة المنظومة
//   hub    صفحة المنظومة: بطاقة عضويته وأدواته بحالها. طبقة فوق التطبيق، والتطبيق تحتها كما تركه
// لا يُنسخ من بياناته شيء إلى هنا: الحال من الخادم (eco.state)، والاسم من جلسته.
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { call } from './api.js';
import { diamond, foundApps, ledger, saveTheme, savedTheme, toolName, toolState, toolsOf } from './eco.js';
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
    else { setErr(r?.message || 'تعذّر الدخول الآن، حاول بعد قليل'); setBusy(false); }
  };
  return (
    <div className="eco-ask-back" onKeyDown={(e) => trap(e, box.current, onCancel)} onClick={(e) => { if (e.target === e.currentTarget && !busy) onCancel(); }}>
      <div ref={box} className="eco-ask" role="dialog" aria-modal="true" aria-labelledby="eco-ask-title" aria-describedby="eco-ask-desc">
        <span className="eco-eyebrow"><span className="eco-dia" aria-hidden="true" /><span className="eco-en" lang="en">Milestone Impact</span></span>
        <h2 id="eco-ask-title">ادخل المنظومة</h2>
        <p id="eco-ask-desc">ملف واحد يجمع أدوات Milestone Impact. بياناتك تبقى في تطبيقاتها، وتخرج من المنظومة متى شئت.</p>
        {found.length > 0 && (
          <fieldset className="eco-ask-found">
            <legend>لك حساب بالبريد نفسه في هذه الأدوات. اربط ما تريده بملفك:</legend>
            {found.map((k) => (
              <label key={k}><input type="checkbox" checked={pick.has(k)} disabled={busy} onChange={() => toggle(k)} /><span>{toolName(k, eco)}</span></label>
            ))}
          </fieldset>
        )}
        {err && <p className="eco-ask-err" role="alert">{err}</p>}
        <div className="eco-ask-acts">
          <button type="button" className="eco-cta" disabled={busy} onClick={join}><span className="eco-dia" aria-hidden="true" />{busy ? 'جارٍ الدخول…' : 'ادخل المنظومة'}</button>
          <button type="button" className="eco-plain" disabled={busy} onClick={onCancel}>ليس الآن</button>
        </div>
      </div>
    </div>
  );
}

function Hub({ me, eco, theme, shown, onMode, onBack, onLeft, brandRef, barRef, hubRef }) {
  const led = ledger(eco);
  const tools = toolsOf(eco);
  // العبور إلى أداة تستقبل التذكرة: التبويب يُفتح مع الضغطة نفسها (فلا يحجبه المتصفح) ثم يُوجَّه بعد صدور التذكرة.
  // التذكرة في جزء الرابط بعد # فلا تصل خادمًا. أي تعذّر يفتح الأداة بدخولها المعتاد
  const cross = async (ev, t) => {
    if (!t.sso) return;
    ev.preventDefault();
    const w = window.open('', '_blank');
    const r = await call('eco.ticket', { app: t.key }).catch(() => null);
    const to = r?.success && r.ticket ? `${String(r.url || t.url).replace(/\/+$/, '')}/#eco=${r.ticket}` : t.url;
    if (w) { try { w.opener = null; } catch { /* يكفي التوجيه */ } w.location.replace(to); } else location.assign(to);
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
        <button type="button" className="eco-brand" ref={brandRef} aria-label="العودة إلى رحلة القادة" onClick={onBack}><Logo /></button>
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
            <p className="eco-lead">ملف واحد يجمع ما تعمل عليه في أدوات Milestone Impact. بياناتك تبقى في تطبيقاتها، وهنا تراها معًا.</p>
            <ul className="eco-ledger" aria-label="ملفك في المنظومة">
              <li><b>{led.linked}</b><span>مرتبطة بملفك</span></li>
              <li><b>{led.open}</b><span>مفتوحة لك</span></li>
              <li><b>{led.total}</b><span>أدوات المنظومة</span></li>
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
        <h2 className="eco-sec eco-rv">أدواتك</h2>
        <ul className="eco-grid">
          {tools.map((t) => {
            const s = toolState(t, eco);
            const inner = <><span className="eco-plate" aria-hidden="true" /><h2>{t.latin ? <bdi>{t.name}</bdi> : t.name}</h2><small>{t.about}</small><span className="eco-state">{s.note}</span></>;
            return (
              <li key={t.key} className="eco-rv">
                {s.here ? <button type="button" className="eco-tool" onClick={onBack}>{inner}</button>
                  : s.open ? <a className="eco-tool" href={t.url} target="_blank" rel="noopener" onClick={(ev) => cross(ev, t)}>{inner}</a>
                    /* غير المفتوحة له بطاقة للاطلاع لا رابط: كانت تفتح شاشة دخول الأداة فيظن أن العبور تعطل */
                    : <div className="eco-tool locked" aria-disabled="true">{inner}</div>}
              </li>
            );
          })}
        </ul>
        <div className="eco-foot">
          <span>بياناتك في كل أداة تبقى فيها، والمنظومة تربط بينها فقط.</span>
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
  const set = (k) => (n) => { el.current[k] = n; };
  const play = (node, frames, opts) => { if (!node) return { finished: Promise.resolve() }; const a = node.animate(frames, { fill: 'both', easing: DECEL, ...opts }); running.current.push(a); return a; };
  const stop = () => { running.current.forEach((a) => a.cancel()); running.current = []; };

  // التطبيق تحتها ساكن: لا يمرر ولا يستقبل تركيزًا ما دامت المنظومة مفتوحة
  useEffect(() => {
    const app = document.getElementById('root');
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    if (app) app.inert = true;
    return () => { document.body.style.overflow = prev; if (app) app.inert = false; stop(); };
  }, []);
  // الخروج من الطبقة: خطوة السجل التي أضافتها تُسحب، فيعود زر الرجوع في المتصفح كما كان
  const finish = useCallback(() => { if (history.state?.eco) history.back(); else onClose(); }, [onClose]);

  const close = useCallback(() => {
    if (busy.current) return;
    const d = door?.();
    if (calm() || phase !== 'hub' || !d || !hub.current) { finish(); return; }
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

  // المشهد: حركة واحدة متصلة
  useLayoutEffect(() => {
    if (phase !== 'scene') return undefined;
    if (calm()) { setHubOn(true); setPhase('hub'); return undefined; }
    busy.current = true;
    let live = true;
    const e = el.current;
    const R = reach(), cx = innerWidth / 2, cy = innerHeight / 2, cover = R / 46, T0 = 1500, ZOOM = 1650;
    // 1. تعتيم هادئ، والمعيّن يظهر في المنتصف بهالته، ولمعة تمر على وجهه
    play(e.veil, [{ opacity: 0 }, { opacity: 1 }], { duration: 560, easing: 'ease-out' });
    play(e.glow, [{ opacity: 0, scale: .7 }, { opacity: 1, scale: 1 }], { duration: 1100, delay: 180 });
    play(e.gem, [{ opacity: 0 }, { opacity: 1 }], { duration: 620, delay: 200, easing: 'ease-out' });
    play(e.gem, [{ '--eco-sheen': '-70%' }, { '--eco-sheen': '70%' }], { duration: 1150, delay: 620, easing: EMPH });
    // 2. الدخول من داخله: يستقر، ينكمش قليلًا تمهيدًا، ثم يكبر نحوك وقلبه ينفتح على المنظومة
    play(e.gem, [{ scale: .84, easing: DECEL }, { scale: 1, offset: .26, easing: 'ease-in-out' }, { scale: .955, offset: .47, easing: THRU }, { scale: cover }],
      { duration: T0 + ZOOM - 200, delay: 200, easing: 'linear' });
    play(e.glow, [{ opacity: 1, scale: 1 }, { opacity: 0, scale: 1.5 }], { duration: 620, delay: T0 - 120, easing: 'ease-in', fill: 'forwards' });
    play(e.inside, [{ clipPath: diamond(cx, cy, 0), '--eco-depth': 1.08 }, { clipPath: diamond(cx, cy, R), '--eco-depth': 1 }], { duration: ZOOM - 140, delay: T0 + 140, easing: THRU });
    (e.rings || []).forEach((r, i) => play(r, [{ opacity: 0, scale: 1 }, { opacity: .45, scale: cover * .09, offset: .32 }, { opacity: 0, scale: cover * .62 }], { duration: ZOOM + 260, delay: T0 + 160 + i * 210, easing: THRU }));
    // 3. في الداخل يظهر الشعار: معيّنه يستقر في مركز العبور، ثم الكلمة خارجةً منه
    const IN = T0 + ZOOM - 520;
    const logo = e.logo;
    const word = logo ? [...logo.querySelectorAll('.w')] : [];
    play(logo?.querySelector('.d'), [{ opacity: 0, scale: 1.3 }, { opacity: 1, scale: 1 }], { duration: 1100, delay: IN, easing: SPRING });
    word.forEach((w) => play(w, [{ opacity: 0 }, { opacity: 1 }], { duration: 1000, delay: IN + 280 }));
    play(logo, [{ filter: 'blur(5px)' }, { filter: 'blur(0px)' }], { duration: 1000, delay: IN + 280 });
    const cap = play(e.cap, [{ opacity: 0, translate: '0 6px' }, { opacity: 1, translate: '0 0' }], { duration: 820, delay: IN + 660 });
    // 4. يصعد الشعار إلى ترويسة المنظومة ويصير شعارها، والصفحة تظهر حوله
    cap.finished.then(() => wait(760)).then(() => {
      if (!live) return null;
      flushSync(() => setHubOn(true));
      const target = brand.current?.querySelector('svg');
      if (logo && target) {
        const a = logo.getBoundingClientRect(), b = target.getBoundingClientRect();
        const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
        play(logo, [{ translate: '0 0', scale: 1 }, { translate: `${dx}px ${dy}px`, scale: b.width / a.width }], { duration: 1050, easing: EMPH });
      }
      play(e.cap, [{ opacity: 1 }, { opacity: 0 }], { duration: 360, easing: 'ease-out' });
      play(bar.current, [{ '--eco-hl': 0 }, { '--eco-hl': 1 }], { duration: 1300, delay: 500, easing: EMPH, fill: 'backwards' });
      hub.current?.querySelectorAll('.eco-rv').forEach((n, i) => play(n, [{ opacity: 0, translate: '0 12px' }, { opacity: 1, translate: '0 0' }], { duration: 880, delay: 480 + i * 80, fill: 'backwards' }));
      return play(e.intro, [{ opacity: 1 }, { opacity: 1, offset: .74 }, { opacity: 0 }], { duration: 1320, easing: 'ease-in-out' }).finished;
    }).then(() => { if (live) { busy.current = false; setPhase('hub'); } }).catch(() => { busy.current = false; if (live) { setHubOn(true); setPhase('hub'); } });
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
    <div className="eco-root" data-theme={theme} dir="rtl" lang="ar">
      {phase === 'ask' && <Ask eco={eco} onJoined={(r) => { onState(r); setPhase('scene'); }} onCancel={onClose} />}
      {phase !== 'ask' && <Hub me={me} eco={eco} theme={theme} shown={hubOn} onMode={mode} onBack={close} onLeft={(r) => { onState(r); finish(); }} brandRef={brand} barRef={bar} hubRef={hub} />}
      {phase === 'scene' && (
        <div className="eco-intro" ref={set('intro')} aria-hidden="true">
          <div className="eco-veil" ref={set('veil')} />
          {/* الترتيب مقصود: داخل المعيّن فوق المعيّن نفسه، فيبقى من الذهب إطار يرقّ ثم يزول */}
          <div className="eco-glow" ref={set('glow')} />
          <div className="eco-gem" ref={set('gem')} />
          <div className="eco-inside" ref={set('inside')}>
            <div className="eco-mark"><Logo ref={set('logo')} /><span className="eco-cap" ref={set('cap')}>المنظومة</span></div>
          </div>
          {[0, 1, 2].map((i) => <i key={i} className="eco-ring" ref={(n) => { const r = el.current.rings || (el.current.rings = []); r[i] = n; }} />)}
        </div>
      )}
    </div>,
    document.body,
  );
}
