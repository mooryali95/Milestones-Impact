// ════════════════════════════════════════════════════════════════
// صفحة الكتاب نصًا حقيقيًا (اعتمد المالك تصور الكتاب التفاعلي 2026-12-24، المرحلة 1): بدل لوحة مرسومة
// ════════════════════════════════════════════════════════════════
// الشاشة الواسعة كتاب مفتوح بصفحتين تُقلبان (أعمدة CSS)، والهاتف وما ضاق عن صفحتين تمرير متصل. الإخراج نفسه في ملف
// الكتاب (chapterBody وpolish)، فلا محلل ثانٍ. وموضع القارئ قسم باسمه لا رقم صفحة، فيبقى بعد تغيير الخط أو قلب الهاتف.
import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { BRAND } from '../../../shared/js/brand.js';
import '../book-reader.css';
import { chapterBody } from '../../../src/lib/brand/book.js';
import { polish } from '../../../src/lib/brand/book-file.js';
import { bookSections } from '../../../supabase/functions/leaders-api/master-book.js';
import { inHScroll, lineHeight } from '../../../shared/master-book/reader.js';

/** متن الباب للعرض: نصه بلا فكرته المحورية (تُقرأ في ختام الباب)، ومفاتيح أقسامه بترتيب عناوينها */
export function bookText(md) {
  const b = chapterBody(md);
  return { html: polish(b.html), key: b.key || '', keys: bookSections(md).filter((s) => s.title).map((s) => s.key) };
}

// موضع قسم بعينه: مفتاح سجل الهويات قد يحمل وسم مستوى أو رقم ظهور فوق عنوانه
export function sectionTop(heads, key) {
  const k = String(key || '').trim();
  if (!k) return null;
  const base = k.replace(/\s+\(\d+\)$/, '').replace(/\s+·\s+.*$/, '').trim();
  const hit = heads.find((h) => h.text === k) || heads.find((h) => h.text === base);
  return hit ? hit.top : null;
}

const TOP = 0.3;   // القسم «الحالي» في التمرير ما عبر عنوانه ثلث الشاشة الأعلى
const BookText = forwardRef(function BookText({ id, label, html, keys, prefs, spread, start, seek, shield, watermark, opening, foot, onSpot, onMove }, ref) {
  const box = useRef(null);
  const txt = useRef(null);
  const [pg, setPg] = useState({ at: 0, n: 1, step: 0 });
  const pgRef = useRef(pg);
  pgRef.current = pg;
  const [mark, setMark] = useState(null);
  const landed = useRef(null);

  const headEls = useCallback(() => [...(txt.current?.querySelectorAll('.bt-x > h3') || [])], []);
  // عناوين الباب بمواضعها: رقم اللوح في الكتاب المفتوح، والبعد عن رأس المتن في التمرير
  const heads = useCallback((step) => {
    const base = txt.current.getBoundingClientRect();
    return headEls().map((el, i) => {
      const r = el.getBoundingClientRect();
      return { text: keys[i] || el.textContent, el, top: step ? Math.max(0, Math.floor((base.right - r.right + 2) / step)) : r.top - base.top };
    });
  }, [keys, headEls]);

  const measure = useCallback(() => {
    const b = box.current, t = txt.current;
    if (!b || !t || !b.clientWidth) return null;
    if (!spread) return { at: 0, n: 1, step: 0 };
    const gap = parseFloat(getComputedStyle(t).columnGap) || 0;
    const step = t.clientWidth + gap;
    return { step, n: Math.max(1, Math.ceil((t.scrollWidth + gap) / step - 0.05)) };
  }, [spread]);

  const land = useCallback((m, key, smooth) => {
    const list = heads(m.step);
    const top = sectionTop(list, key);
    if (spread) { const at = Math.min(m.n - 1, top ?? 0); setPg({ ...m, at }); return top != null; }
    setPg({ ...m, at: 0 });
    const y = top == null ? box.current.getBoundingClientRect().top : txt.current.getBoundingClientRect().top + top;
    const off = parseFloat(getComputedStyle(box.current).scrollMarginTop) || 0;
    window.scrollTo({ top: Math.max(0, y + window.scrollY - off), behavior: smooth ? 'smooth' : 'auto' });
    return top != null;
  }, [heads, spread]);

  // الهبوط بعد وصول الخط لا قبله: مقاس النص بالخط الاحتياطي يغيّر عدد الصفحات وموضع القسم
  useLayoutEffect(() => {
    let live = true;
    const go = () => {
      const m = measure();
      if (!live || !m) return;
      const fresh = landed.current !== id;
      landed.current = id;
      if (fresh) {
        const hit = land(m, seek || start, false);
        setMark(seek && hit ? seek : null);
      } else setPg((p) => ({ ...m, at: Math.min(m.n - 1, Math.round((p.at / Math.max(1, p.n)) * m.n)) }));
    };
    Promise.all(['400 18px "Noto Naskh Arabic"', '700 18px "Noto Naskh Arabic"', '400 30px "Amiri"'].map((f) => document.fonts?.load(f).catch(() => null))).then(go, go);
    let w = box.current?.clientWidth, h = box.current?.clientHeight;
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => {
      const b = box.current;
      if (!b || (b.clientWidth === w && (!spread || b.clientHeight === h))) return;
      w = b.clientWidth; h = b.clientHeight; go();
    }) : null;
    if (box.current) ro?.observe(box.current);
    return () => { live = false; ro?.disconnect(); };
  }, [id, html, spread, prefs.size, prefs.spacing, prefs.font]);

  // علامة القسم المحال إليه على عنوانه نفسه، وتخفت بعد ثوانٍ
  useEffect(() => {
    if (!mark) return undefined;
    const hit = heads(pgRef.current.step).find((h) => h.top === sectionTop(heads(pgRef.current.step), mark));
    hit?.el.setAttribute('data-seek-mark', '');
    const t = setTimeout(() => { hit?.el.removeAttribute('data-seek-mark'); setMark(null); }, 6000);
    return () => clearTimeout(t);
  }, [mark]);

  // القسم الذي يقرؤه الآن: يُحفظ موضعه منه، والعلامة توضع عليه
  const tell = useCallback(() => {
    if (landed.current !== id || !txt.current) return;
    const { step, at } = pgRef.current;
    const y = step ? at : window.innerHeight * TOP - txt.current.getBoundingClientRect().top;
    let cur = '';
    for (const h of heads(step)) if (h.top <= y) cur = h.text;
    onSpot?.(cur);
  }, [id, heads, onSpot]);
  useEffect(() => { tell(); }, [pg.at, pg.step, tell]);
  useEffect(() => {
    if (spread) return undefined;
    let raf = 0;
    const on = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; tell(); }); };
    window.addEventListener('scroll', on, { passive: true });
    return () => { window.removeEventListener('scroll', on); cancelAnimationFrame(raf); };
  }, [spread, tell]);

  const turn = useCallback((d) => {
    const { at, n } = pgRef.current;
    if (at + d < 0 || at + d >= n) { onMove?.(d); return; }
    setPg((p) => ({ ...p, at: p.at + d }));
  }, [onMove]);
  useImperativeHandle(ref, () => ({
    turn,
    goto: (key) => { const m = { ...pgRef.current }; land(m, key, true); setMark(key || null); },
    // ما أمام العين من الباب بين 0 و1، لتتبع القراءة
    seen: () => {
      const { at, n, step } = pgRef.current;
      if (!txt.current || landed.current !== id) return null;
      if (step) return [at / n, (at + 1) / n];
      const r = txt.current.getBoundingClientRect();
      const top = window.innerHeight * 0.15, bottom = window.innerHeight * 0.85;
      if (!r.height || bottom < r.top || top > r.bottom) return null;
      return [Math.max(0, (top - r.top) / r.height), Math.min(1, (bottom - r.top) / r.height)];
    },
  }), [turn, land, id]);

  // لوحة المفاتيح والسحب يقلبان الصفحة في الكتاب المفتوح: اليسار إلى الأمام كما في الكتاب العربي
  useEffect(() => {
    if (!spread) return undefined;
    const on = (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.target.closest?.('input, textarea, select, dialog, [role="tablist"]')) return;
      const d = { ArrowLeft: 1, PageDown: 1, ArrowRight: -1, PageUp: -1 }[e.key];
      if (d) { e.preventDefault(); turn(d); }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [spread, turn]);
  const touch = useRef(null);
  const swipe = spread ? {
    onTouchStart: (e) => { touch.current = e.touches.length === 1 && !inHScroll(e.target, box.current) ? [e.touches[0].clientX, e.touches[0].clientY] : null; },
    onTouchEnd: (e) => {
      if (!touch.current) return;
      const dx = e.changedTouches[0].clientX - touch.current[0], dy = e.changedTouches[0].clientY - touch.current[1];
      if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) turn(dx > 0 ? 1 : -1);
    },
  } : {};

  const wm = encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="420" height="260"><text x="210" y="140" text-anchor="middle" transform="rotate(-24 210 130)" font-family="sans-serif" font-size="15" fill="${BRAND.slate}" fill-opacity=".085">${String(watermark || '').replace(/[&<>]/g, ' ')}</text></svg>`);
  return (
    <div ref={box} className={`bt hb-sheet${spread ? ' bt-2' : ''}${shield ? ' shield' : ''}`} data-paper={prefs.theme} data-font={prefs.font} {...swipe}>
      {spread && pg.at > 0 ? null : opening}
      <article ref={txt} className="bt-t" aria-label={label} style={{ '--bt-size': `${prefs.size}px`, '--bt-line': lineHeight(prefs.spacing), transform: spread && pg.at ? `translateX(${pg.at * pg.step}px)` : undefined }}>
        {spread && <div className="bt-gap" aria-hidden="true" />}
        <div className="bt-x" dangerouslySetInnerHTML={{ __html: html }} />
      </article>
      <span className="bt-wm" style={{ backgroundImage: `url("data:image/svg+xml,${wm}")` }} aria-hidden="true" />
      {spread && foot?.(pg)}
      {shield && <div className="hb-cover">عد إلى الصفحة لمتابعة القراءة</div>}
    </div>
  );
});
export default BookText;
