// «شاهد كيف تُبنى»: شاشة من المنصة يضيء فيها موضع واحد، تضغطه فتنتقل، ومعها سطر يقول ماذا تفعل ولماذا.
// بلا مكتبة: الخطوات وموضع الكاميرا من build-demo.js، والشاشات من build-demo/. يُحمَّل هذا الملف وصوره حين يُفتح العرض وحده
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useBackClose, useEscape, useWide } from '../ui.jsx';
import { chapterStart, DEMO_CHAPTERS, DEMO_STEPS, demoCamera, readMs } from '../build-demo.js';
import d from '../build-demo/boxes-d.json';
import m from '../build-demo/boxes-m.json';
import '../build-demo.css';

const FRAMES = import.meta.glob('../build-demo/*.webp', { eager: true, query: '?url', import: 'default' });
const src = (kind, i) => /** @type {string} */ (FRAMES[`../build-demo/${kind}-${DEMO_STEPS[i].key}.webp`]);
const BOXES = { d, m };
const LAST = DEMO_STEPS.length - 1;
const still = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** end: ما يفعله الزر الأخير { label, run } @param {{ onClose: () => void, end: { label: string, run: () => void } }} p */
export default function BuildDemo({ onClose, end }) {
  const kind = useWide('(min-width: 760px) and (min-height: 521px)') ? 'd' : 'm';   // الهاتف بالعرض: إطارات الهاتف، فإطار الحاسوب لا يُقرأ فيه
  const [at, setAt] = useState(0);
  const [play, setPlay] = useState(false);
  // المعروض فعلًا: تتبدل الشاشة بعد أن تصل صورتها، فلا وميض ولا ضوء على شاشة سابقة
  const [on, setOn] = useState(/** @type {{ i: number, kind: string, old: string, bad?: boolean } | null} */ (null));
  const [room, setRoom] = useState({ W0: 0, H0: 0 });
  const main = useRef(/** @type {HTMLDivElement | null} */ (null));
  const hot = useRef(/** @type {HTMLSpanElement | null} */ (null));
  const drag = useRef({ x: 0, on: false, moved: false });
  useEscape(onClose);
  useBackClose(onClose);
  const s = DEMO_STEPS[at];

  useEffect(() => {
    let off = false;
    const im = new Image();
    const show = (bad) => { if (!off) setOn((o) => ({ i: at, kind, bad, old: o && !o.bad && o.kind === kind ? src(o.kind, o.i) : '' })); };
    im.onload = () => show(false);
    im.onerror = () => show(true);
    im.src = src(kind, at);
    if (at < LAST) new Image().src = src(kind, at + 1);   // التالية جاهزة قبل أن تُطلب
    return () => { off = true; };
  }, [at, kind]);

  useLayoutEffect(() => {
    const el = main.current;
    if (!el) return undefined;
    const size = () => setRoom({ W0: el.clientWidth, H0: el.clientHeight });
    size();
    const ro = new ResizeObserver(size);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // وصلت شاشة الخطوة أو تعذّرت: قبلها تخفت السابقة، ولا يعدّ التشغيل التلقائي وقت القراءة
  const settled = !!on && on.i === at && on.kind === kind;
  const go = useCallback((i) => { setPlay(false); setAt(Math.max(0, Math.min(LAST, i))); }, []);
  useEffect(() => {
    if (!play || !settled) return undefined;
    const t = setTimeout(() => (at === LAST ? setPlay(false) : setAt(at + 1)), readMs(DEMO_STEPS[at]));
    return () => clearTimeout(t);
  }, [play, at, settled]);

  // الزر الأخير في موضع «التالي» نفسه: ضغطة زائدة أو Enter مضغوط لا يغلقان العرض قبل أن تُقرأ آخر خطوة
  const came = useRef(0);
  useEffect(() => { came.current = performance.now(); }, [at]);
  const finish = () => { if (performance.now() - came.current > 500) end.run(); };

  const keys = (e) => {
    if (e.key === 'Enter' && e.repeat) { e.preventDefault(); return; }
    const to = { ArrowLeft: 1, ArrowRight: -1 }[e.key];
    if (to && !e.altKey && !e.ctrlKey && !e.metaKey) { e.preventDefault(); go(at + to); }
  };
  // السحب بالإصبع باتجاه القراءة: إلى اليمين يأتي بالتالية من اليسار
  const down = (e) => { drag.current = { x: e.clientX, on: true, moved: false }; };
  const up = (e) => {
    const d = drag.current, dx = e.clientX - d.x;
    if (d.on && Math.abs(dx) > 50) { d.moved = true; go(at + (dx > 0 ? 1 : -1)); }
    d.on = false;
  };
  const tap = (e) => {
    if (drag.current.moved || !on) return;
    const r = hot.current?.getBoundingClientRect();
    const hit = r && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    if (s.act && hit && on.i === at) go(at + 1);
    else { setPlay(false); if (!still()) hot.current?.animate?.([{ scale: 1 }, { scale: 1.12 }, { scale: 1 }], 380); }   // في غير موضعه: يدل عليه
  };

  const set = BOXES[on?.kind || kind];
  const cam = on && room.W0 ? demoCamera({ box: set.at[DEMO_STEPS[on.i].key], ratio: set.ratio, phone: on.kind === 'm', ...room }) : null;
  const ready = settled && !on.bad;
  return (
    <div className="bd" role="dialog" aria-modal="true" aria-labelledby="bd-h" data-testid="build-demo" onKeyDown={keys}>
      <header>
        <h2 id="bd-h">شاهد كيف تُبنى رحلة</h2>
        <nav aria-label="فصول العرض">
          <ol>{DEMO_CHAPTERS.map((c, k) => <li key={c} data-s={k < s.ch ? 'done' : k === s.ch ? 'on' : undefined}><button type="button" aria-current={k === s.ch ? 'step' : undefined} onClick={() => go(chapterStart(k))}>{c}</button></li>)}</ol>
        </nav>
        <button type="button" className="bd-x" aria-label="أغلق العرض" onClick={onClose}>×</button>
      </header>
      <div className="bd-main" ref={main}>
        {!settled && <p className="bd-wait" role="status">جارٍ تحميل الشاشة</p>}
        {settled && on.bad && <p className="bd-bad" role="alert">تعذّر تحميل الشاشة. اقرأ الخطوة وتابع، أو أعد فتح العرض.</p>}
        {cam && !on.bad && (
          <div className="bd-stage" role="img" aria-label="شاشة من المنصة ببيانات مثال" data-act={(ready && s.act) || undefined} data-wait={!settled || undefined} style={{ width: cam.w, height: cam.h }}
            onPointerDown={down} onPointerUp={up} onPointerCancel={() => { drag.current.on = false; }} onClick={tap}>
            <div className="bd-cam" style={{ width: cam.w, height: cam.full, transform: `translate(${-cam.x}px, ${-cam.y}px) scale(${cam.zoom})` }}>
              {on.old && <img src={on.old} alt="" draggable={false} />}
              <img key={`${on.kind}-${on.i}`} className="is-new" src={src(on.kind, on.i)} alt="" draggable={false} />
              <span key={`h-${on.kind}-${on.i}`} ref={hot} className="bd-hot" data-testid="bd-hot" hidden={!ready} style={cam.hot} />
            </div>
          </div>
        )}
      </div>
      <footer>
        <div className="bd-say" aria-live={play ? 'off' : 'polite'}><h3>{s.title}</h3><p>{(kind === 'm' && s.phone) || s.text}</p></div>
        <div className="bd-acts">
          {at < LAST ? <button type="button" className="btn-sm primary" onClick={() => go(at + 1)}>التالي</button> : <button type="button" className="btn-sm primary" onClick={finish}>{end.label}</button>}
          {/* باقٍ في أول خطوة خافتًا: لا يتحرك «التالي» تحت المؤشر، ولا يضيع التركيز */}
          <button type="button" className="bd-link" aria-disabled={at === 0 || undefined} onClick={() => go(at - 1)}>السابق</button>
          {at < LAST ? <button type="button" className="bd-link" onClick={() => setPlay(!play)}>{play ? 'أوقف' : 'تشغيل'}</button> : <button type="button" className="bd-link" onClick={() => go(0)}>أعدها</button>}
          <span className="bd-n">{at + 1} من {DEMO_STEPS.length}</span>
        </div>
      </footer>
    </div>
  );
}
