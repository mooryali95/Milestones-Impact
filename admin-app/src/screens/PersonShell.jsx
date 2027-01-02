// ════════════════════════════════════════════════════════════════
// أقسام ملف المشارك وما ينتظر في كل منها (تصميم 2026-12-24)
// ════════════════════════════════════════════════════════════════
// التبويبات وأرقامها والتبويب الافتتاحي والإجراء الأهم. الرأس والملخص في PersonStage.jsx. كله عرض لما يرسله
// admin.participant (file.ts): لا حساب جديد ولا مصدر ثانٍ.
import { TAB_KEY } from '../review-queue.js';
import { CHARTER_MODEL_KEY } from '../../../supabase/functions/leaders-api/logic.js';
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { anchorPlan, keepInView } from '../../../shared/ui/keep-in-view.js';

export const TABS = [
  ['summary', 'الملخص'],
  ['journey', 'الرحلة'],
  ['learning', 'التعلم'],
  ['initiative', 'المبادرة'],
  ['measure', 'القياس والأثر'],
  ['sessions', 'الجلسات'],
  ['messages', 'الرسائل'],
  ['log', 'السجل'],
  ['profile', 'البيانات'],
];
const known = (k) => TABS.some(([t]) => t === k);
/** مفتاح التبويب من اسم قديم أو من الخادم (now.js): «القرار» صار «القياس والأثر». next: موعد قادم، وجلسته في «الجلسات» لا في «المبادرة» */
export function tabOf(k, next = false) {
  const t = k === 'decision' ? 'measure' : next && k === 'initiative' ? 'sessions' : k;
  return known(t) ? t : null;
}

// قبل الاعتماد: ما يعني المراجع هو القياس والقرار (حالات المشارك من labels.js)
const BEFORE_APPROVAL = ['registered', 'profiled', 'assessing', 'pending_approval'];
/** التبويب الذي يفتح به الملف: من لم يُعتمد مساره بعد يفتح على القياس دائمًا، وغيره على آخر تبويب اختاره المدير في الجلسة، وإلا الملخص */
export function startTab(p, kept) {
  if (BEFORE_APPROVAL.includes(p?.status)) return 'measure';
  return tabOf(kept) || 'summary';
}
/** التبويب في رابط الملف (?tab=): رابط مشارَك أو تحديث للصفحة يفتح ما كان مفتوحًا، ولو لمنتظر الاعتماد. قيمة غير معروفة تُهمل */
export function urlTab(qs) { return tabOf(new URLSearchParams(qs || '').get('tab')); }
export function keptTab() { try { return sessionStorage.getItem(TAB_KEY); } catch { return null; } }
export function keepTab(t) { try { sessionStorage.setItem(TAB_KEY, t); } catch { /* محجوب */ } }

// فصل من فصول وثيقة المبادرة (capstone_sort): مكانه تبويب «المبادرة» وحده، لا «التعلم» (المرحلة 1 من تصور الملف)
export const isChapter = (m) => m?.learning_models?.capstone_sort != null;

/** ما ينتظر المراجع في كل تبويب: رقم صغير على التبويب. الفصول المسلَّمة والوثيقة المسلَّمة في «المبادرة»، والنماذج الأخرى في «التعلم» */
export function tabBadges(r) {
  const p = r?.participant || {};
  const submitted = (r?.journey || []).reduce((n, s) => n + (s.items || []).filter((it) => it.status === 'submitted').length, 0);
  const waiting = (r?.models || []).filter((x) => x.status === 'submitted');
  const models = waiting.filter((x) => !isChapter(x)).length;
  const initiative = waiting.length - models + (r?.capstone?.status === 'submitted' ? 1 : 0);
  return {
    measure: p.status === 'pending_approval' ? '!' : null,
    journey: submitted || null,
    learning: models || null,
    initiative: initiative || null,
    log: (r?.observations || []).length || null,
  };
}

const called = (m, prefix) => { const t = m?.learning_models?.title_ar; return t ? `${prefix}${t}` : ''; };
/** الإجراء الأهم الآن، واحد فقط وباسم أول ما ينتظر: الاعتماد، ثم وثيقة المبادرة وتحديثها (بترتيب صندوق الخبير، peer.js)، ثم ما سلّمه،
 * ثم التقييم الختامي، ثم ملاحظة. stage: مرحلة البند في «الرحلة»، فتُفتح وينزل إليها */
export function primaryAction(r, canWrite) {
  if (!canWrite) return null;
  const b = tabBadges(r);
  if (b.measure) return { tab: 'measure', label: 'اعتمد مستواه', focus: 'lc-title' };
  // الوثيقة وتحديثها وطلب تعديل البطاقة قرارها في صفحة المبادرة نفسها، فيفتحها الزر لا تبويبها هنا
  const need = (k) => (r?.needs || []).some((n) => n.key === k);
  const doc = `#/leaders/capstones/${encodeURIComponent(r.participant?.id)}`;
  if (r?.capstone?.status === 'submitted') return { tab: null, label: 'راجع وثيقة المبادرة', href: doc };
  if (need('core_update')) return { tab: null, label: 'راجع تحديث الوثيقة', href: doc };
  if (need('card_reopen')) return { tab: null, label: 'راجع طلب تعديل البطاقة', href: doc };
  const at = (r?.journey || []).find((s) => (s.items || []).some((it) => it.status === 'submitted'));
  if (at) return { tab: 'journey', label: `راجع ${at.items.find((it) => it.status === 'submitted').title_ar || 'ما سلّمه'}`, stage: at.key };
  const waiting = (r?.models || []).filter((x) => x.status === 'submitted');
  if (b.learning) return { tab: 'learning', label: called(waiting.find((x) => !isChapter(x)), 'راجع ') || 'راجع نماذجه' };
  if (b.initiative) {
    const isCard = (x) => x.learning_models?.key === CHARTER_MODEL_KEY;
    const m = waiting.find(isCard) || waiting.find(isChapter);
    return { tab: 'initiative', label: called(m, isCard(m) ? 'راجع ' : 'اقرأ فصل ') || 'راجع مبادرته' };
  }
  if (need('final') || need('final_returned')) return { tab: 'measure', label: 'راجع التقييم الختامي', focus: 'pf-final' };
  return { tab: 'log', label: 'أضف ملاحظة', focus: 'pf-obs-h', quiet: true };
}

// آخر نشاط فعلي من الخادم (last_active_at: الأحدث من آخر دخول وآخر استعمال للجلسة، last-active.js)، وقبل وصوله آخر دخول.
// «آخر دخول» وحده يقلل من النشاط: الجلسة تبقى 14 يومًا بلا دخول جديد
export const seenAt = (p) => p?.last_active_at || p?.last_login_at || null;

// قائمة «⋯»: الإجراءات الأقل تكرارًا، بلوحة المفاتيح كاملة (الأسهم بين البنود، وEscape يغلق ويعيد التركيز)
// label: اسم القائمة وزرها. قائمة الرأس «إجراءات أخرى»، وقائمة المرحلة أو البند تسمي ما تخصه فلا يتشابه زران في الصفحة
// text: نص الزر الظاهر. «⋯» للصفوف الضيقة، وMENU_TEXT («إجراءات ▾») لقائمة ترويسة أو شريط أدوات (المرحلة 6)
export const MENU_TEXT = 'إجراءات ▾';
// layer: القائمة في طبقة ثابتة على body، فلا يقصها إطار جدول يُمرَّر أفقيًا (فحص الهاتف 2026-11-30: «صدّر مبادراتها» خفيت في صف الدفعة)
// وهي الافتراض لكل قائمة (2026-12-01: «إجراءات» في بطاقة الجهة قصها overflow:hidden فلم يظهر شيء). layer={false} للرسم داخل السلف
export function MoreMenu({ items, label = 'إجراءات أخرى', text = '⋯', layer = true }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  const btn = useRef(null);
  const list = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    keepInView(list.current);
    // تمرير القائمة نفسها (حين تطول) لا يغلقها؛ تمرير الصفحة أو تغيير المقاس يغلقها لأن موضعها ثابت
    // وحدث تمرير لم يحرك الزر عن موضعه عند الفتح (تمرير انتهى قبل اللمس) لا يغلقها
    const at = btn.current?.getBoundingClientRect();
    const shut = (e) => {
      if (e?.type === 'scroll') {
        if (list.current?.contains(e.target)) return;
        const r = btn.current?.getBoundingClientRect();
        if (at && r && Math.abs(r.top - at.top) < 2 && Math.abs(r.left - at.left) < 2) return;
      }
      setOpen(false);
    };
    if (layer) { addEventListener('resize', shut); addEventListener('scroll', shut, true); }
    list.current?.querySelector('[role="menuitem"]')?.focus({ preventScroll: true });
    const out = (e) => { if (!list.current?.contains(e.target) && !btn.current?.contains(e.target)) setOpen(false); };
    addEventListener('mousedown', out);
    return () => { removeEventListener('mousedown', out); removeEventListener('resize', shut); removeEventListener('scroll', shut, true); };
  }, [open, layer]);
  const toggle = () => {
    if (!open && layer) {
      // تحت الزر، وإن ضاق ما تحته فوقه، وبارتفاع لا يتجاوز الشاشة فلا يخرج بند عنها (جولة ما بعد الإصلاح 2026-11-30)
      const rtl = getComputedStyle(btn.current).direction !== 'ltr';
      setPos(anchorPlan(btn.current.getBoundingClientRect(), window.innerWidth, window.innerHeight, rtl));
    }
    setOpen(!open);
  };
  const key = (e) => {
    const all = [...(list.current?.querySelectorAll('[role="menuitem"]') || [])];
    const i = all.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); setOpen(false); btn.current?.focus(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); all[(i + 1) % all.length]?.focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); all[(i - 1 + all.length) % all.length]?.focus(); }
    else if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); all.at(e.key === 'Home' ? 0 : -1)?.focus(); }
    else if (e.key === 'Tab') setOpen(false);
  };
  const shown = items.filter(Boolean);
  // الاسم المسموع يبدأ بالنص الظاهر (WCAG 2.5.3)، والسهم زخرفة لا تُقرأ
  const caret = /▾\s*$/.test(text);
  const word = text === '⋯' ? '' : text.replace(/\s*▾\s*$/, '');
  if (!shown.length) return null;
  return (
    <span className="pf-more">
      <button ref={btn} type="button" className={`btn-sm ghost pf-more-btn${word ? ' labeled' : ''}`} aria-haspopup="menu" aria-expanded={open}
        aria-label={word ? `${word}: ${label}` : label} onClick={toggle}>{word ? <>{word}{caret && <span aria-hidden="true"> ▾</span>}</> : text}</button>
      {open && (() => {
        const menu = (
        <ul ref={list} role="menu" className={`pf-menu${layer ? ' pf-layer' : ''}`} aria-label={label} onKeyDown={key}
          style={layer && pos ? { position: 'fixed', ...(pos.top != null ? { top: `${pos.top}px` } : { top: 'auto', bottom: `${pos.bottom}px` }), ...(pos.right != null ? { right: `${pos.right}px`, left: 'auto' } : { left: `${pos.left}px`, right: 'auto' }), maxHeight: `${pos.max}px`, overflowY: 'auto' } : undefined}>
          {shown.map((it) => (
            <li key={it.label} role="none">
              <button type="button" role="menuitem" tabIndex={-1} className={it.danger ? 'danger' : ''} title={it.title}
                onClick={() => { setOpen(false); btn.current?.focus(); it.run(); }}>{it.label}{it.sub && <small className="pf-menu-sub">{it.sub}</small>}</button>
            </li>
          ))}
        </ul>
        );
        return layer ? createPortal(menu, document.body) : menu;
      })()}
    </span>
  );
}
