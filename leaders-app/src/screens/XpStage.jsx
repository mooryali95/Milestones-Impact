// شاشة البداية في «صندوقك»: ماسة تكتسي ذهبًا مع كل قرار، وجملة واحدة، وزر واحد، وصف الجهات. الأعداد والمرشح من اللوحة (xp-stage.js)
import React, { useEffect, useRef, useState } from 'react';
import '../xp-stage.css';
import { gemSize, goldPart } from '../xp-stage.js';
import { XP_STAGE_AR as T } from '../../../supabase/functions/leaders-api/labels.js';

const still = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return true; } };
const loadGem = () => import('../gem.js').then((m) => m.createGem);

// بلا WebGL أو قبل وصول المحرك: ماسة خطية من العلامة، فالشاشة كاملة بدونه
const Outline = () => (
  <svg className="xg-line" viewBox="0 0 100 100" fill="none" aria-hidden="true"><path d="M50 4 96 50 50 96 4 50ZM4 50l28-7h36l28 7M50 4 32 43l18 53 18-53Z" /></svg>
);

function BigGem({ part }) {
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
      // دقة تناسب الشاشة، ثم أقل، وإلا فماسة ساكنة كاملة الجودة على جهاز بلا معالج رسومي
      const full = Math.min(900, Math.round(c.clientWidth * Math.min(window.devicePixelRatio || 1, 2)) || 640);
      const calm = still();
      let spin = false;
      for (const w of [full, 640, 520]) { if (w > full) continue; c.width = c.height = w; if (!calm && gem.cost(s) < 11) { spin = true; break; } if (calm) break; }
      if (!spin) c.width = c.height = full;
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
  return <div className={`xg-gem${on ? ' is-on' : ''}`} aria-hidden="true"><Outline /><canvas ref={cv} width="640" height="640" /></div>;
}

// ماسات الجهات تُرسم مرة واحدة بلوحة واحدة خارج الصفحة، ثم تُنسخ إلى أماكنها
function useSmallGems(box, orgs) {
  const sig = orgs.map((o) => `${o.key}:${o.n}`).join();
  useEffect(() => {
    let live = true;
    loadGem().then((create) => {
      if (!live || !box.current) return;
      const off = document.createElement('canvas');
      off.width = off.height = 280;
      const gem = create(off, true);
      if (!gem) return;
      box.current.querySelectorAll('canvas').forEach((c, i) => {
        gem.draw({ a: 0.25 + i * 0.31, p: Math.max(0.12, 1 - Math.min(orgs[i]?.n || 1, 4) / 4), g: 0 });
        c.width = c.height = 280;
        c.getContext('2d')?.drawImage(off, 0, 0);
        c.parentElement.classList.add('is-on');
      });
      // النسخ مؤجل في بعض المتصفحات: يُحرَّر المحرك بعده لا معه
      setTimeout(gem.free, 1500);
    }).catch(() => null);
    return () => { live = false; };
  }, [sig]);
}

/** @param {{ name: string, sub?: string, role?: string, title: string[], line?: any, tone?: string, action?: any, total?: number, orgs?: any[], sel?: string, onOrg?: (x: any) => void, onAll?: () => void }} p
 *  title: من stageTitle، وline: جملة المتأخر والحال، وaction: زر البداية، وorgs: من stageOrgs، وsel: الجهة المختارة */
export default function XpStage({ name, sub = '', role = '', title, line = null, action = null, total = 0, orgs = [], sel = '', onOrg = undefined, onAll = undefined }) {
  const row = useRef(null);
  const [peak, setPeak] = useState(total);
  useEffect(() => { if (total > peak) setPeak(total); }, [total]);
  useSmallGems(row, orgs);
  return (
    <section className={`xg${sel ? ' is-org' : ''}`} aria-labelledby="xp-hello" data-testid="xp-stage">
      <BigGem part={goldPart(total, peak)} />
      <div className="xg-say">
        <h1 id="xp-hello" tabIndex={-1} title={sub || undefined}>{T.greet(name)}</h1>
        <p className="xg-big" data-testid="xp-stage-title"><b>{title[0]}</b>{title[1] && <> <span>{title[1]}</span></>}</p>
        {line}
        {action || sel ? <div className="xg-acts">{action}{sel && <button type="button" className="xg-link" onClick={onAll} data-testid="xp-stage-all">{T.allOrgs}</button>}</div> : null}
        {role && <p className="xg-role" data-testid="xp-role-line">{role}</p>}
      </div>
      {orgs.length > 0 && (
        <ul className="xg-orgs" ref={row} aria-label={T.orgs} data-testid="xp-stage-orgs">
          {orgs.map((o) => (
            <li key={o.key}><button type="button" className={sel ? (o.sel === sel ? 'on' : 'off') : ''} aria-pressed={o.sel ? o.sel === sel : undefined} style={{ '--g': `${gemSize(o.n)}px` }} onClick={() => onOrg?.(o)}>
              <span className="xg-mini" aria-hidden="true"><Outline /><canvas width="1" height="1" /></span>
              <span className="xg-org">{o.name}</span><span className="sr-only">{`: ${T.count(o.n)}`}</span>
            </button></li>
          ))}
        </ul>
      )}
    </section>
  );
}
