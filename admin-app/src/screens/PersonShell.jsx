// ════════════════════════════════════════════════════════════════
// هيكل ملف المشارك (المرحلة P2، اعتمدها المالك 2026-11-16)
// ════════════════════════════════════════════════════════════════
// رأس ثابت بهوية المشارك وإجرائه الأهم، وست تبويبات بدل ثلاثة عشر قسمًا في تمرير واحد، وعمود «لمحة»
// بما يحتاجه المراجع في نظرة. كله عرض لما يرسله admin.participant (file.ts): لا حساب جديد ولا مصدر ثانٍ.
import { TAB_KEY } from '../review-queue.js';
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { date, trackOfPlacements } from '../leaders.js';
import { participantStatusAr } from '../../../supabase/functions/leaders-api/labels.js';
import { FileFlags } from './PersonFile.jsx';
import { currentStages } from '../../../supabase/functions/leaders-api/journey-map.js';
import { anchorPlan, keepInView } from '../../../shared/ui/keep-in-view.js';

export const TABS = [
  ['decision', 'القرار'],
  ['journey', 'الرحلة'],
  ['learning', 'التعلم'],
  ['initiative', 'المبادرة'],
  ['profile', 'الملف'],
  ['log', 'السجل'],
];

// قبل الاعتماد: ما يعني المراجع هو القياس والقرار (حالات المشارك من labels.js)
const BEFORE_APPROVAL = ['registered', 'profiled', 'assessing', 'pending_approval'];
/** التبويب الذي يفتح به الملف: من لم يُعتمد مساره بعد يفتح على القرار دائمًا، وغيره على آخر تبويب اختاره المدير في الجلسة، وإلا الرحلة */
export function startTab(p, kept) {
  if (BEFORE_APPROVAL.includes(p?.status)) return 'decision';
  return TABS.some(([k]) => k === kept) ? kept : 'journey';
}
/** التبويب في رابط الملف (?tab=): رابط مشارَك أو تحديث للصفحة يفتح ما كان مفتوحًا، ولو لمنتظر الاعتماد. قيمة غير معروفة تُهمل */
export function urlTab(qs) { const t = new URLSearchParams(qs || '').get('tab'); return TABS.some(([k]) => k === t) ? t : null; }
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
    decision: p.status === 'pending_approval' ? '!' : null,
    journey: submitted || null,
    learning: models || null,
    initiative: initiative || null,
    log: (r?.observations || []).length || null,
  };
}

/** الإجراء الأهم الآن، واحد فقط: اعتماد المنتظر، ثم مراجعة ما سلّمه، ثم ملاحظة */
export function primaryAction(r, canWrite) {
  if (!canWrite) return null;
  const b = tabBadges(r);
  if (b.decision) return { tab: 'decision', label: 'راجع واعتمد', focus: 'lc-title' };
  if (b.journey) return { tab: 'journey', label: `راجع المسلَّم (${b.journey})` };
  if (b.learning) return { tab: 'learning', label: `قيّم النماذج (${b.learning})` };
  if (b.initiative) return { tab: 'initiative', label: `راجع المبادرة (${b.initiative})` };
  return { tab: 'log', label: 'أضف ملاحظة', focus: 'pf-obs-h' };
}

// آخر نشاط فعلي من الخادم (last_active_at: الأحدث من آخر دخول وآخر استعمال للجلسة، last-active.js)، وقبل وصوله آخر دخول.
// «آخر دخول» وحده يقلل من النشاط: الجلسة تبقى 14 يومًا بلا دخول جديد
export const seenAt = (p) => p?.last_active_at || p?.last_login_at || null;

/** لمحة: ما يحتاجه المراجع في نظرة، من بيانات الملف نفسها */
export function glance(r) {
  const p = r.participant;
  const journey = r.journey || [];
  // المرحلة الحالية كما يراها المشارك (currentStages، R3b): ما يسير معًا نشطًا يُسمى كله
  const cur = currentStages(journey);
  const active = cur.stage?.status === 'active' ? cur.stages.map((s) => s.title_ar).join(' و') : null;
  const done = journey.filter((s) => s.status === 'done').length;
  const sessions = r.sessions || [];
  return [
    ['التقدم', `${r.progress || 0}%`, journey.length ? `${done} من ${journey.length} مراحل` : ''],
    ['المرحلة الحالية', active || (journey.length && done === journey.length ? 'أتم الرحلة' : '·'), ''],
    ['آخر نشاط', seenAt(p) ? date(seenAt(p)) : 'لم يدخل', p.last_login_at && date(p.last_login_at) !== date(seenAt(p)) ? `آخر دخول ${date(p.last_login_at)}` : ''],
    ['سجّل', date(p.created_at), ''],
    ['كتاب القائد', `${(r.book || []).length} باب`, r.points ? `${r.points.rank?.title || ''} · ${r.points.total || 0} نقطة` : ''],
    ['الجلسات', sessions.length ? `${sessions.filter((s) => s.status === 'attended').length} حضرها` : 'لا جلسات', sessions.length ? `من ${sessions.length}` : ''],
  ];
}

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

// الرأس الثابت: الهوية في سطر، والأعلام رقاقات، والإجراء الأهم، و«⋯»، ثم التبويبات
export function PersonHeader({ r, org, nav, primary, onPrimary, menu, tab, setTab }) {
  const p = r.participant;
  const track = trackOfPlacements(p.placements) || r.profile?.track?.key;
  const cohort = r.program?.cohort;
  const badges = tabBadges(r);
  const tabsRef = useRef(null);
  // أسهم التبويبات بنمط ARIA: يمين ويسار بين التبويبات، وHome وEnd لطرفيها (الصفحة من اليمين لليسار)
  const tabKey = (e) => {
    const i = TABS.findIndex(([k]) => k === tab);
    const to = { ArrowLeft: i + 1, ArrowRight: i - 1, Home: 0, End: TABS.length - 1 }[e.key];
    if (to == null) return;
    e.preventDefault();
    const k = TABS[(to + TABS.length) % TABS.length][0];
    setTab(k);
    tabsRef.current?.querySelector(`#pf-tab-${k}`)?.focus();
  };
  return (
    <header className="pf-head">
      {nav}
      <div className="pf-id">
        <div className="pf-id-main">
          <h3>{p.full_name}</h3>
          <span className="la-chip">{participantStatusAr({ status: p.status, level_provisional: r.profile?.provisional }) || p.status}</span>
          {p.is_test && <span className="la-chip warn" title="خارج النظرة العامة وأعداد الجهات ولوحتها والمالية وتقرير الأثر، وحساب عادي في كل ما سواها">حساب اختبار</span>}
          {track && !r.level_proof?.hidden && <code className="la-code" title="المسار">{track}</code>}
        </div>
        <div className="pf-id-sub">
          {org ? <a className="la-orgtag" title="الجهة الراعية: افتح ملفها" href={`#/leaders/orgs/${encodeURIComponent(org.id)}`} style={{ '--org': org.color || 'var(--brand-gold)' }}>{org.short_name || org.name}</a>
            : p.organization_name && <span>{p.organization_name}</span>}
          {cohort?.id && <a href={`#/leaders/programs/${encodeURIComponent(cohort.id)}`}>{cohort.is_default ? 'الدفعة المفتوحة' : cohort.name}</a>}
          {p.job_title && <span className="la-muted">{p.job_title}</span>}
          {/* البريد وLinkedIn فقط: لا روابط هاتف في الواجهة (single-source.test.js)، والجوال في تبويب «الملف» */}
          <span className="pf-contact">
            {p.email && <a href={`mailto:${p.email}`} aria-label={`راسله: ${p.email}`} title={p.email}>✉</a>}
            {p.linkedin_url && <a href={p.linkedin_url} target="_blank" rel="noopener noreferrer" aria-label="LinkedIn" title="LinkedIn">in</a>}
            {/* المعرّف في الرابط لا البريد: مركز البريد يبحث به فور فتحه. لمن له الكتابة وحده (menu) كما في مركز البريد */}
            {p.email && menu && <a className="pf-mail-why" href={`#/leaders/mailcenter?who=${encodeURIComponent(p.id)}`}>لم يصله بريد؟</a>}
          </span>
        </div>
        <div className="pf-id-act">
          {primary && <button type="button" className="btn-sm primary" onClick={onPrimary}>{primary.label}</button>}
          {menu}
        </div>
      </div>
      <FileFlags flags={r.flags} quiet />
      <div ref={tabsRef} className="pf-tabs" role="tablist" aria-label="أقسام ملف المشارك" onKeyDown={tabKey}>
        {TABS.map(([k, l]) => (
          <button key={k} id={`pf-tab-${k}`} type="button" role="tab" aria-selected={tab === k} aria-controls={`pf-panel-${k}`} tabIndex={tab === k ? 0 : -1}
            onClick={() => setTab(k)}>{l}{badges[k] != null && <span className="pf-badge" aria-label={badges[k] === '!' ? 'بانتظار قرارك' : `${badges[k]} بانتظارك`}>{badges[k]}</span>}</button>
        ))}
      </div>
    </header>
  );
}

export function Glance({ r }) {
  return (
    <aside className="pf-glance" aria-label="لمحة">
      <h4>لمحة</h4>
      <dl>{glance(r).map(([k, v, s]) => <div key={k}><dt>{k}</dt><dd>{v}{s && <small>{s}</small>}</dd></div>)}</dl>
    </aside>
  );
}

// «أين هو الآن» (المرحلة 2): أربع حقائق يشتقها الخادم (whereNow في now.js)، كل منها يفتح تبويبه. خادم أقدم بلا now: لا شريط
export function NowStrip({ now, onTab }) {
  if (!now) return null;
  const { stage, waiting_on: w, last_activity: a, next } = now;
  const items = [
    { k: 'stage', label: 'المرحلة', value: stage.text, sub: stage.week ? `الأسبوع ${stage.week}${stage.of ? ` من ${stage.of}` : ''}` : '', tab: stage.tab },
    { k: 'waiting', label: 'بانتظار', value: w.text, sub: w.since ? `منذ ${date(w.since)}` : '', tab: w.tab, tone: w.who === 'admin' || ['stuck', 'late'].includes(now.verdict?.state) ? 'warn' : '' },
    { k: 'activity', label: 'آخر نشاط', value: a.text, sub: a.at ? date(a.at) : '', tab: a.tab, tone: a.tone || '' },
    { k: 'next', label: 'التالي', value: next.text, sub: next.at ? date(next.at) : '', tab: next.tab },
  ];
  // الحكم الواحد (verdictOf، تصور 2026-12-13): يظهر حين يحتاج المشارك تدخلًا (عالق أو متأخر أو بانتظار قرارك) ويفتح تبويب سببه
  const v = now.verdict;
  const banner = v && ['stuck', 'late', 'admin'].includes(v.state)
    ? <p className={`pf-verdict ${v.state}`} role="status" data-testid="now-verdict">
        {v.tab ? <button type="button" className="la-link" onClick={() => onTab(v.tab)}>{v.text}</button> : v.text}
      </p>
    : null;
  return (<>
    {banner}
    <ul className="pf-now" aria-label="أين هو الآن" data-testid="now-strip">
      {items.map((it) => {
        const body = <><small>{it.label}</small><b>{it.value}</b>{it.sub && <small className="la-muted">{it.sub}</small>}</>;
        return (
          <li key={it.k} data-now={it.k} className={it.tone}>
            {it.tab ? <button type="button" onClick={() => onTab(it.tab)} aria-label={`${it.label}: ${it.value}، افتح ${TABS.find(([t]) => t === it.tab)?.[1] || ''}`}>{body}</button> : <span>{body}</span>}
          </li>
        );
      })}
    </ul>
  </>);
}
