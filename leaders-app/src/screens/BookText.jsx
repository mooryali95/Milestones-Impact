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
import { anchorOf, blockAt, blocksOf, findAnchor, unwrap, wordAt, wordRects, wrap } from '../book-anchor.js';
import { inHScroll, lineHeight } from '../../../shared/master-book/reader.js';

/** متن الباب للعرض: نصه بلا فكرته المحورية (تُقرأ في ختام الباب)، ومفاتيح أقسامه بترتيب عناوينها */
export function bookText(md) {
  const b = chapterBody(md);
  return { html: polish(b.html), key: b.key || '', keys: bookSections(md).filter((s) => s.title).map((s) => s.key) };
}

// موضع قسم بعينه: مفتاح سجل الهويات قد يحمل وسم مستوى أو رقم ظهور فوق عنوانه
export function sectionAt(heads, key) {
  const k = String(key || '').trim();
  if (!k) return null;
  const base = sectionLabel(k);
  return heads.find((h) => h.text === k) || heads.find((h) => h.text === base) || null;
}
export const sectionTop = (heads, key) => sectionAt(heads, key)?.top ?? null;

/** اسم القسم كما يُعرض: بلا وسم المستوى ورقم الظهور اللذين يميزان المفتاح المكرر */
export const sectionLabel = (key) => String(key || '').replace(/\s+\(\d+\)$/, '').replace(/\s+·\s+.*$/, '').trim();

// رسم أيقونة الملاحظة والسؤال في هامش الفقرة
const NOTE_D = 'M6 4h12v10l-6 6H6zM18 14h-6v6', ASK_D = 'M4 5h16v11H11l-4 4v-4H4z';
function marginButton(doc, n) {
  const b = doc.createElement('button');
  b.type = 'button'; b.className = `bn-i${n.fresh ? ' new' : ''}`; b.dataset.bn = n.id; b.tabIndex = -1;
  b.setAttribute('aria-label', n.label);
  b.innerHTML = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="${n.kind === 'ask' ? ASK_D : NOTE_D}" /></svg>`;
  return b;
}

// ما يُمرَّر فيه المتن: النافذة، أو إطار يحوي الكتاب (scroller: كتاب الإدارة داخل اللوحة)
const viewOf = (el) => (el
  ? { y: el.scrollTop, h: el.clientHeight, top: el.getBoundingClientRect().top, max: el.scrollHeight - el.clientHeight, to: (o) => el.scrollTo(o) }
  : { y: window.scrollY, h: window.innerHeight, top: 0, max: document.documentElement.scrollHeight - window.innerHeight, to: (o) => window.scrollTo(o) });
const TOP = 0.3;   // القسم «الحالي» في التمرير ما عبر عنوانه ثلث الشاشة الأعلى
const BookText = forwardRef(function BookText({ id, label, html, keys, prefs, spread, start, seek, shield, watermark, opening, foot, onSpot, onMove, notes = null, pick = null, onPick, onNote, onTurn, scroller = null }, ref) {
  // بمرجع لا بقيمة الرسم: قلب الجهاز يبدل الإطار بالصفحة، وما حُفظ من الدوال يقرأ الحالي
  const pane = useRef(scroller);
  pane.current = scroller;
  const view = () => viewOf(pane.current?.current);
  const box = useRef(null);
  const txt = useRef(null);
  const [pg, setPg] = useState({ at: 0, n: 1, step: 0 });
  const pgRef = useRef(pg);
  pgRef.current = pg;
  const [mark, setMark] = useState(null);
  const landed = useRef(null);
  // هيئة العرض: كتاب بصفحتين، أو تمرير في إطار، أو تمرير الصفحة. تغيّرها (قلب الجهاز، تضييق النافذة) يهبط على القسم المقروء لا على الأول
  const mode = spread ? 'two' : scroller ? 'frame' : 'page';
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const shown = useRef(mode);
  // أين القارئ: قسمه، وكم مضى منه بين 0 و1. منه يُعاد الهبوط كلما تغيّر مقاس الصفحة أو هيئتها أو خطها
  const told = useRef({ key: '', part: 0 });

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

  // آخر هبوط بلا حركة، ما دام القارئ لم يغادره: خط يصل بعده يغيّر طول النص فيُعاد الهبوط على القسم نفسه
  const rest = useRef(null);
  // القسم الحالي ما اختاره القارئ حتى يقلب أو يمرر: قد يبدأ قسمان في صفحتين متقابلتين، أو يقصر المختار على شاشة طويلة فيعلو تاليه خط القياس
  const chosen = useRef(null);
  const land = useCallback((m, key, smooth, part = 0) => {
    const list = heads(m.step);
    const hit = sectionAt(list, key);
    const top = hit?.top ?? null;
    // نهاية القسم عنوان ما يليه، أو آخر المتن
    const end = list[hit ? list.indexOf(hit) + 1 : 0]?.top ?? (spread ? m.n : txt.current.clientHeight);
    const into = part > 0 ? part * Math.max(spread ? 1 : 0, end - (top ?? 0)) : 0;
    const keep = top == null && !part ? null : { text: hit?.text || '', part };
    if (spread) { const at = Math.min(m.n - 1, (top ?? 0) + Math.floor(into + 0.001)); chosen.current = keep && { at, ...keep }; setPg({ ...m, at }); return top != null; }
    setPg({ ...m, at: 0 });
    const y = keep ? txt.current.getBoundingClientRect().top + (top ?? 0) + into : box.current.getBoundingClientRect().top;
    const off = parseFloat(getComputedStyle(box.current).scrollMarginTop) || 0;
    const v = view();
    const to = Math.min(Math.max(0, y - v.top + v.y - off), v.max);
    chosen.current = keep && { y: to, ...keep };
    const glide = smooth && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    // instant لا auto: الثانية تتبع scroll-behavior في الأنماط، فيصير الهبوط حركة يضيع الموضع إن تغيّر العرض أثناءها
    v.to({ top: to, behavior: glide ? 'smooth' : 'instant' });
    rest.current = glide ? null : { y: view().y, key, part };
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
      shown.current = mode;
      if (fresh) {
        const hit = land(m, seek || start, false);
        setMark(seek && hit ? seek : null);
      } else land(m, told.current.key, false, told.current.part);
    };
    Promise.all(['400 18px "Noto Naskh Arabic"', '700 18px "Noto Naskh Arabic"', '400 30px "Amiri"'].map((f) => document.fonts?.load(f).catch(() => null))).then(go, go);
    let w = box.current?.clientWidth, h = box.current?.clientHeight;
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => {
      const b = box.current;
      if (!b) return;
      if (!spread && b.clientWidth === w) {
        if (b.clientHeight === h) return;
        h = b.clientHeight;
        const m = rest.current && Math.abs(view().y - rest.current.y) < 2 ? measure() : null;
        if (m) land(m, rest.current.key, false, rest.current.part);
        return;
      }
      if (b.clientWidth === w && b.clientHeight === h) return;
      w = b.clientWidth; h = b.clientHeight; go();
    }) : null;
    if (box.current) ro?.observe(box.current);
    return () => { live = false; ro?.disconnect(); };
  }, [id, html, mode, prefs.size, prefs.spacing, prefs.font]);

  // علامة القسم المحال إليه على عنوانه نفسه، وتخفت بعد ثوانٍ
  useEffect(() => {
    if (!mark) return undefined;
    const hit = sectionAt(heads(pgRef.current.step), mark);
    hit?.el.setAttribute('data-seek-mark', '');
    const t = setTimeout(() => { hit?.el.removeAttribute('data-seek-mark'); setMark(null); }, 6000);
    return () => { clearTimeout(t); hit?.el.removeAttribute('data-seek-mark'); };
  }, [mark]);

  // ── التمييز والملاحظات والأسئلة على النص (book-anchor.js). بلا notes: كتاب يُقرأ كما كان ──
  const live = !!notes;
  const blocks = useRef([]);
  useLayoutEffect(() => {
    const x = txt.current?.querySelector('.bt-x');
    if (!x || !live) return undefined;
    blocks.current = blocksOf(x, keys);
    return () => { blocks.current = []; };
  }, [id, html, keys, live]);
  useLayoutEffect(() => {
    const x = txt.current?.querySelector('.bt-x');
    if (!x || !live) return undefined;
    // الرسم الأول للتمييز ثم الملاحظة ثم السؤال، فيقع الضغط على الأهم حين تتراكب
    for (const n of [...notes].sort((a, b) => ['mark', 'note', 'ask'].indexOf(a.kind) - ['mark', 'note', 'ask'].indexOf(b.kind))) {
      const hit = findAnchor(blocks.current, n);
      if (!hit) continue;
      wrap(hit.block.el, hit.from, hit.to, `bn bn-${n.kind}`, n.id);
      if (n.kind !== 'mark') { const host = hit.block.el.tagName === 'TR' ? hit.block.el.lastElementChild : hit.block.el; host.classList.add('bn-b'); host.append(marginButton(document, n)); }
    }
    return () => { unwrap(x, '.bn, .bn-i'); x.querySelectorAll('.bn-b').forEach((e) => e.classList.remove('bn-b')); };
  }, [id, html, keys, live, notes]);
  useLayoutEffect(() => {
    const x = txt.current?.querySelector('.bt-x');
    const hit = x && live && pick ? findAnchor(blocks.current, pick) : null;
    if (!hit) return undefined;
    wrap(hit.block.el, hit.from, hit.to, 'bn-on');
    return () => unwrap(x, '.bn-on');
  }, [id, html, live, notes, pick]);
  const paging = () => { const { step, at } = pgRef.current; return { step, at }; };
  const pageOf = (el) => { const { step } = paging(); return step ? Math.max(0, Math.floor((txt.current.getBoundingClientRect().right - el.getBoundingClientRect().right + 2) / step)) : 0; };
  // ضغطة على ما كُتب عليه تفتحه، وضغطة على فقرة تختارها، والسحب بالفأرة يختار جزءًا منها
  const drag = useRef(null);
  const onDown = (e) => {
    drag.current = null;
    if (!live || e.pointerType !== 'mouse' || e.button !== 0) return;
    const block = blockAt(blocks.current, e.target);
    if (block) drag.current = { block, x: e.clientX, y: e.clientY, words: null, moved: false };
  };
  const onDrag = (e) => {
    const d = drag.current;
    if (!d || !(e.buttons & 1) || (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 8)) return;
    if (!d.words) { d.words = wordRects(d.block.el); d.first = wordAt(d.words, d.x, d.y); }
    d.moved = true;
    const j = wordAt(d.words, e.clientX, e.clientY);
    if (j === d.last || !d.words.length) return;
    d.last = j;
    onPick?.(anchorOf(d.block, d.words[Math.min(d.first, j)].a, d.words[Math.max(d.first, j)].b), { dragging: true });
  };
  const onClick = (e) => {
    if (!live) return;
    if (drag.current?.moved) { drag.current = null; onPick?.(pick, {}); return; }
    drag.current = null;
    const own = e.target.closest?.('[data-bn]');
    if (own && txt.current.contains(own)) { onNote?.(own.dataset.bn); return; }
    const block = blockAt(blocks.current, e.target);
    if (!block || e.target.closest('.bn-on')) { onPick?.(null); return; }
    onPick?.(anchorOf(block), {});
  };
  // بلوحة المفاتيح: السهمان إلى أعلى وأسفل ينقلان الاختيار بين فقرات الصفحة، وEnter يفتح ما عليها أو أدواتها
  const step1 = useCallback((d) => {
    const list = blocks.current;
    if (!list.length) return;
    const cur = pick ? list.findIndex((b) => b.hash === pick.hash && b.section === pick.section) : -1;
    const { step, at } = pgRef.current;
    const seen = (b) => { const r = b.el.getBoundingClientRect(); const v = view(); return step ? pageOf(b.el) === at : r.bottom > v.top && r.top < v.top + v.h; };
    const i = cur >= 0 ? cur + d : list.findIndex(seen);
    const b = list[i];
    if (!b) return;
    if (step && pageOf(b.el) !== at) setPg((p) => ({ ...p, at: Math.min(p.n - 1, pageOf(b.el)) }));
    else if (!step) b.el.scrollIntoView({ block: 'center' });
    onPick?.(anchorOf(b), { keys: true });
  }, [pick, onPick]);
  useEffect(() => {
    if (!live) return undefined;
    const on = (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.target.closest?.('input, textarea, select, dialog, button, a, [role="dialog"], [role="toolbar"], [role="tablist"]')) return;
      const d = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      // في التمرير المتصل يبقى السهمان للتمرير حتى يبدأ الاختيار بضغطة
      if (d && (spread || pick)) { e.preventDefault(); step1(d); }
      if (e.key === 'Enter' && pick) {
        e.preventDefault();
        const hit = findAnchor(blocks.current, pick);
        const own = hit?.block.el.querySelector('.bn-i');
        if (own) onNote?.(own.dataset.bn); else onPick?.(pick, { focus: true });
      }
      if (e.key === 'Escape' && pick) onPick?.(null);
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [live, spread, pick, step1, onPick, onNote]);
  // قلب الصفحة يترك ما اختير فيها
  const turned = useRef(pg.at);
  useEffect(() => { if (turned.current !== pg.at) { turned.current = pg.at; onTurn?.(); } }, [pg.at]);

  // القسم الذي يقرؤه الآن: يُحفظ موضعه منه، والعلامة توضع عليه
  const tell = useCallback(() => {
    if (landed.current !== id || shown.current !== modeRef.current || !txt.current) return;
    const { step, at } = pgRef.current;
    // شاشة قصيرة (هاتف بالعرض، أو تكبير 400%): العنوان يهبط تحت الشريط الثابت، وهو أدنى من ثلثها، فيُحسب من هناك
    const v = view();
    const line = v.top + Math.max(v.h * TOP, (parseFloat(getComputedStyle(box.current).scrollMarginTop) || 0) + 8);
    const y = step ? at : line - txt.current.getBoundingClientRect().top;
    const list = heads(step);
    let i = -1;
    list.forEach((h, k) => { if (h.top <= y) i = k; });
    const kept = chosen.current && (step ? chosen.current.at === at : Math.abs(v.y - chosen.current.y) < 4) ? chosen.current : null;
    const cur = kept ? kept.text : list[i]?.text || '';
    const from = list[i]?.top ?? 0, till = list[i + 1]?.top ?? (step ? pgRef.current.n : txt.current.clientHeight);
    // الموضع داخل القسم من رأس ما يُقرأ، لا من خط القياس، فيعود الهبوط إلى السطر نفسه
    const head = step ? at : v.top + (parseFloat(getComputedStyle(box.current).scrollMarginTop) || 0) - txt.current.getBoundingClientRect().top;
    told.current = { key: cur, part: kept ? kept.part : Math.min(1, Math.max(0, (head - from) / Math.max(1, till - from))) };
    // وكم مضى من الباب بين 0 و1، لخط التقدم تحت الشريط
    const t = txt.current.getBoundingClientRect();
    onSpot?.(cur, step ? (at + 1) / pgRef.current.n : Math.min(1, Math.max(0, (v.top + v.h * 0.85 - t.top) / (t.height || 1))));
  }, [id, heads, onSpot]);
  useEffect(() => { tell(); }, [pg.at, pg.step, tell]);
  useEffect(() => {
    if (spread) return undefined;
    let raf = 0;
    const on = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; tell(); }); };
    const at = scroller?.current || window;
    at.addEventListener('scroll', on, { passive: true });
    return () => { at.removeEventListener('scroll', on); cancelAnimationFrame(raf); };
  }, [mode, tell]);

  const turn = useCallback((d) => {
    const { at, n } = pgRef.current;
    if (at + d < 0 || at + d >= n) { onMove?.(d); return; }
    chosen.current = null;
    setPg((p) => ({ ...p, at: p.at + d }));
  }, [onMove]);
  useImperativeHandle(ref, () => ({
    turn,
    goto: (key) => { const m = measure() || { ...pgRef.current }; land(m, key, true); setMark(key || null); tell(); },
    // موضع ملاحظة بعينها: يفتح صفحتها ويعيد true، أو false إن تغيّر نصها
    find: (a) => {
      const hit = findAnchor(blocks.current, a);
      if (!hit) return false;
      if (pgRef.current.step) { const at = pageOf(hit.block.el); setPg((p) => ({ ...p, at: Math.min(p.n - 1, at) })); }
      else hit.block.el.scrollIntoView({ block: 'center' });
      return true;
    },
    // أين المختار (أو ملاحظة بعينها) على الشاشة: لتوضع أدواته بجانبه
    rect: (bn = null) => {
      const l = [...(txt.current?.querySelectorAll(bn ? `.bn[data-bn="${bn}"]` : '.bn-on') || [])].flatMap((e) => [...e.getClientRects()]);
      return l.length ? { left: Math.min(...l.map((r) => r.left)), right: Math.max(...l.map((r) => r.right)), top: Math.min(...l.map((r) => r.top)), bottom: Math.max(...l.map((r) => r.bottom)) } : null;
    },
    // ما أمام العين من الباب بين 0 و1، لتتبع القراءة
    seen: () => {
      const { at, n, step } = pgRef.current;
      if (!txt.current || landed.current !== id) return null;
      if (step) return [at / n, (at + 1) / n];
      const r = txt.current.getBoundingClientRect();
      const v = view(), top = v.top + v.h * 0.15, bottom = v.top + v.h * 0.85;
      if (!r.height || bottom < r.top || top > r.bottom) return null;
      return [Math.max(0, (top - r.top) / r.height), Math.min(1, (bottom - r.top) / r.height)];
    },
  }), [turn, land, id, measure, tell]);

  // لوحة المفاتيح والسحب يقلبان الصفحة في الكتاب المفتوح: اليسار إلى الأمام كما في الكتاب العربي
  useEffect(() => {
    if (!spread) return undefined;
    const on = (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.target.closest?.('input, textarea, select, dialog, [role="dialog"], [role="tablist"]')) return;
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
        <div className={`bt-x${live ? ' bt-live' : ''}`} onPointerDown={onDown} onPointerMove={onDrag} onClick={onClick} dangerouslySetInnerHTML={{ __html: html }} />
      </article>
      <span className="bt-wm" style={{ backgroundImage: `url("data:image/svg+xml,${wm}")` }} aria-hidden="true" />
      {spread && foot?.(pg)}
      {shield && <div className="hb-cover">عد إلى الصفحة لمتابعة القراءة</div>}
    </div>
  );
});
export default BookText;
