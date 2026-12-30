// شاشة البداية في «صندوقك»: ماسة تكتسي ذهبًا مع كل قرار، وجملة واحدة، وزر واحد، وصف الجهات. الأعداد والمرشح من اللوحة (xp-stage.js)
import React, { useEffect, useRef, useState } from 'react';
import '../xp-stage.css';
import glass from '../assets/gem-glass.webp';
import gold from '../assets/gem-gold.webp';
import { gemSize, goldPart, STRIP_Q } from '../xp-stage.js';
import { usePhone } from '../xp-sheet.js';
import { XP_STAGE_AR as T } from '../../../supabase/functions/leaders-api/labels.js';

const still = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return true; } };
const loadGem = () => import('../gem.js').then((m) => m.createGem);

// الصورة الثابتة: زجاج، وفوقه الذهب يصعد من القاعدة بقدر part. هي الأول دائمًا، والمحرك يحل محلها حيث يوجد معالج رسومي
const Still = ({ part }) => (<><img src={glass} alt="" /><img src={gold} alt="" style={{ clipPath: `inset(${Math.round(Math.max(0, 88 - Math.min(part, 1) * 76))}% 0 0)` }} /></>);

export function BigGem({ part }) {
  const cv = useRef(null);
  const to = useRef(part);
  const wake = useRef(null);
  const [on, setOn] = useState(false);
  useEffect(() => { to.current = part; wake.current?.(); }, [part]);
  useEffect(() => {
    let live = true, raf = 0, gem = null, seen = null;
    const c = cv.current;
    const s = { a: 0.32, p: to.current, g: 0 };
    loadGem().then((create) => {
      if (!live) return;
      gem = create(c);
      if (!gem) return;
      // دقة تناسب الشاشة، ثم أقل، وإلا فماسة ساكنة كاملة الجودة على معالج ضعيف
      const full = Math.min(900, Math.round(c.clientWidth * Math.min(window.devicePixelRatio || 1, 2)) || 640);
      const calm = still();
      let spin = false;
      const ms = calm ? Infinity : gem.cost(s, full);
      const w = [full, 640, 520].find((x) => x <= full && ms * (x / full) ** 2 < 11);
      spin = !!w;
      c.width = c.height = w || full;
      let shown = true;
      const frame = () => {
        raf = 0;
        if (!live || !shown || document.hidden) return;
        const gap = to.current - s.p;
        if (spin) { s.a += 0.0026; s.p += gap * 0.06; s.g *= 0.955; } else { s.p = to.current; s.g = 0; }
        gem.draw(s);
        if (spin) raf = requestAnimationFrame(frame);
      };
      wake.current = () => { if (to.current > s.p + 0.001) s.g = 1.1; if (!raf) raf = requestAnimationFrame(frame); };
      if (typeof IntersectionObserver === 'function') { seen = new IntersectionObserver(([e]) => { shown = e.isIntersecting; if (shown) wake.current?.(); }); seen.observe(c); }
      document.addEventListener('visibilitychange', wake.current);
      gem.draw(s);
      setOn(true);
      wake.current();
    }).catch(() => null);
    return () => { live = false; cancelAnimationFrame(raf); seen?.disconnect(); if (wake.current) document.removeEventListener('visibilitychange', wake.current); wake.current = null; gem?.free(); };
  }, []);
  return <div className={`xg-gem${on ? ' is-on' : ''}`} aria-hidden="true"><Still part={part} /><canvas ref={cv} width="640" height="640" /></div>;
}

/** @param {{ name: string, sub?: string, role?: string, title: string[], line?: any, tone?: string, action?: any, total?: number, full?: boolean, ready?: boolean, orgs?: any[], sel?: string, onOrg?: (x: any) => void, onAll?: () => void }} p
 *  full: الشاشة الكاملة بماستها الكبيرة، وبلاها شريط مضغوط على الهاتف (stageFull)، والحاسوب واحد في الحالين. ready: قُرئ العدد، فلا ذهب في الشريط قبله
 *  title: من stageTitle، وline: جملة المتأخر والحال، وaction: زر البداية، وorgs: من stageOrgs، وsel: الجهة المختارة */
export default function XpStage({ name, sub = '', role = '', title, line = null, action = null, total = 0, full = true, ready = true, orgs = [], sel = '', onOrg = undefined, onAll = undefined }) {
  const small = usePhone(STRIP_Q);
  const strip = small && !full;
  const [peak, setPeak] = useState(total);
  useEffect(() => { if (total > peak) setPeak(total); }, [total]);
  return (
    <section className={`xg${sel ? ' is-org' : ''}${full ? '' : ' is-strip'}`} aria-labelledby="xp-hello" data-testid="xp-stage">
      {/* المقاس يتبدل بين الشريط والشاشة الكاملة، ودقة الرسم تُحسب عند التركيب */}
      <BigGem key={strip ? 'strip' : 'full'} part={strip && !ready ? 0 : goldPart(total, peak, !strip)} />
      <div className="xg-say">
        <div className="xg-words">
          <h1 id="xp-hello" tabIndex={-1}>{T.greet(name)}</h1>
          <p className="xg-big" data-testid="xp-stage-title"><b>{title[0]}</b>{title[1] && <> <span>{title[1]}</span></>}</p>
        </div>
        {line}
        {action || sel ? <div className="xg-acts">{action}{sel && <button type="button" className="xg-link" onClick={onAll} data-testid="xp-stage-all">{T.allOrgs}</button>}</div> : null}
        {(sub || role) && <div className="xg-role">{sub && <p>{sub}</p>}{role && <p data-testid="xp-role-line">{role}</p>}</div>}
      </div>
      {orgs.length > 0 && (
        <ul className="xg-orgs" aria-label={T.orgs} data-testid="xp-stage-orgs">
          {orgs.map((o) => (
            <li key={o.key}><button type="button" className={sel ? (o.sel === sel ? 'on' : 'off') : ''} aria-pressed={o.sel ? o.sel === sel : undefined} style={{ '--g': `${gemSize(o.n)}px` }} onClick={() => onOrg?.(o)}>
              <span className="xg-mini" aria-hidden="true"><Still part={Math.min(o.n, 4) / 5} /></span>
              <span className="xg-org">{o.name}</span><span className="sr-only">{`: ${T.count(o.n)}`}</span>
            </button></li>
          ))}
        </ul>
      )}
    </section>
  );
}
