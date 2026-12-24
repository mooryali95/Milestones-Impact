// ════════════════════════════════════════════════════════════════
// القائمة الجانبية الموحدة (تصور الرئيسية والقائمة، المرحلة 1، 2026-12-22): أقسام تطبيق القادة والسياقات في قائمة واحدة
// ════════════════════════════════════════════════════════════════
// كانت السياقات السبعة شريطًا أعلى الصفحة والأقسام عمودًا تحته. الروابط نفسها (#/<السياق> و#/leaders/<القسم>)، والشجرة واحدة
// لثلاثة أشكال بالأنماط (admin-side.css): عمود ثابت على العريض، وترويسة وشريطان على الضيق، وشريط سفلي وقائمة «المزيد»
// في طبقة الهاتف (mobile-ui.css) خلف usePhoneUi().
import React, { useEffect, useRef, useState } from 'react';
import { ROLE_LABELS } from './api.js';
import { StatusChip } from './ui.jsx';
import { badgeLabel, badgeText, groupBadge, leadersTotal, tabBadge } from './pending.js';
import { usePhoneUi } from './mobile-ui.js';
import { navigate } from './route.js';
import { useHeadHeight } from './head-height.js';
import { announceSection, navProgram, useFlags } from './nav-state.js';
import { boardOf, FEATURE_TABS, groupOpen, navGroups, navReady, navTab, resolveTab, TAB_LABEL, tabAllowed, TRIAL_GROUP } from './leaders-tabs.js';
import { BrandMark, Icon, NAV_ICON } from './nav-icons.jsx';
import { ADMIN_NAV_AR } from '../../supabase/functions/leaders-api/labels.js';

// سياقات خارج تطبيق القادة. «طلبات التواصل» في «اليوم» لأنها مما ينتظر الرد، والبقية «المنصات الأخرى»
const CONTACTS = ['contacts', 'طلبات التواصل'];
export const PLATFORMS = [['matrix', 'مصفوفة التأثير'], ['planner', 'المخطِّط'], ['sspdf', 'SSPDF', 'en'], ['visits', 'زيارات الموقع'], ['ecosystem', 'المنظومة']];
// حال كل مجموعة تُحفظ لهذا المتصفح. المفتاح v3 لأن أسماء المجموعات وافتراضيها تغيّرا
const GROUPS_KEY = 'la.nav.groups.v3';
const readGroups = () => { try { const v = JSON.parse(localStorage.getItem(GROUPS_KEY) || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; } };
// أربعة أقسام في متناول الإبهام على الهاتف، والخامس «المزيد» يفتح القائمة كلها
const BOTTOM = [['overview', 'الرئيسية'], ['participants', 'المشاركون'], ['capstones', 'المبادرات'], ['programs', 'الدفعات']];

// عدّاد ما ينتظر: «99+» فوق التسعة والتسعين، وأحمر بوصف مسموع حين تأخر فيه بند عن مهلته
function Badge({ b, className = 'la-badge' }) {
  if (!b?.n) return null;
  return <span className={`${className}${b.late ? ' late' : ''}`} aria-label={badgeLabel(b.n, b.late, b.partial)}>{badgeText(b.n, b.partial)}</span>;
}
const initialOf = (s) => [...String(s || '').trim()][0] || '';

/** onContext(السياق): تنقل بين السياقات لا يعيد فتح المفتوح (App). sessionKey: رقم الجلسة، تُقرأ معه مفاتيح الميزات من جديد */
export default function Sidebar({ user, ctx, route, pending, onContext, onSettings, onLogout, sessionKey = 0 }) {
  const role = user.role_id || user.role;
  const owner = role === 'super_admin' || !!user.is_owner;
  const inLeaders = ctx === 'leaders';
  const { tab: openTab, id } = resolveTab(route, owner);
  // القائمة الكاملة والمتوقفون والمراجعة بابها الرئيسية، فبندها المضاء بندها
  const tab = inLeaders ? navTab(openTab) : null;
  const inside = inLeaders && openTab !== tab;
  const board = !!boardOf(tab, id);
  const flags = useFlags(sessionKey);
  const hiddenOf = (k) => !!flags && !!FEATURE_TABS[k] && !flags[FEATURE_TABS[k]];
  const phoneUi = usePhoneUi();
  const headRef = useRef(null);
  useHeadHeight(headRef);

  const [saved, setSaved] = useState(readGroups);
  const toggleGroup = (g, open) => setSaved((prev) => { const n = { ...prev, [g]: !open }; try { localStorage.setItem(GROUPS_KEY, JSON.stringify(n)); } catch { /* اختياري */ } return n; });

  // قائمة «المزيد» في طبقة الهاتف: طبقة فوق المحتوى تُطوى بالاختيار وبلمسة خارجها وبـ Escape (ويعود التركيز إلى زرها)
  const [open, setOpen] = useState(false);
  const menuRef = useRef(null);
  const barRef = useRef(null);
  const moreRef = useRef(null);
  useEffect(() => { setOpen(false); }, [ctx, tab, id]);
  useEffect(() => {
    if (!phoneUi || !open) return undefined;
    // في مرحلة الالتقاط على المستند قبل React: اللمسة التي تطوي القائمة لا تصل إلى ما تحتها (لا تفتح بطاقة مغطاة)
    const out = (e) => {
      if (menuRef.current?.contains(e.target) || barRef.current?.contains(e.target)) return;
      e.preventDefault(); e.stopPropagation(); setOpen(false);
    };
    const esc = (e) => { if (e.key === 'Escape') { setOpen(false); moreRef.current?.focus(); } };
    document.addEventListener('click', out, true);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('click', out, true); document.removeEventListener('keydown', esc); };
  }, [phoneUi, open]);
  // القائمة قبل زرها في الصفحة: ينتقل التركيز إليها عند فتحها، وEscape يعيده إلى الزر
  useEffect(() => {
    if (phoneUi && open) (menuRef.current?.querySelector('.on, .ctx-tab.active') || menuRef.current?.querySelector('button'))?.focus({ preventScroll: true });
  }, [phoneUi, open]);
  // القسم المفتوح يبقى ظاهرًا في قائمة تتمرر (صف على الضيق، وعمود أطول من الشاشة على العريض)
  useEffect(() => { menuRef.current?.querySelector('.on, .ctx-tab.active')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); }, [tab, ctx, open]);

  const go = (t) => { setOpen(false); announceSection(); navigate({ ctx: 'leaders', tab: t, id: t === 'journey' ? navProgram() : null }); };
  const goCtx = (c) => { setOpen(false); onContext(c); };

  const ctxTab = ([k, l, lang], badge) => (
    <button key={k} type="button" className={`ctx-tab${ctx === k ? ' active' : ''}`} data-ctx={k} aria-current={ctx === k ? 'page' : undefined} onClick={() => goCtx(k)}>
      <Icon name={NAV_ICON[k]} /><span className="side-t" lang={lang}>{l}</span>{badge}
    </button>
  );
  const item = (k) => (
    <button key={k} type="button" className={tab === k ? 'on' : ''} aria-current={tab === k ? (inside ? 'true' : 'page') : undefined} onClick={() => go(k)}>
      <Icon name={NAV_ICON[k]} /><span className="side-t">{TAB_LABEL[k]}</span>
      {hiddenOf(k) && <span className="ft-hidden-dot" title="مخفي عن المستخدمين"><span className="sr-only">مخفي عن المستخدمين</span></span>}
      <Badge b={tabBadge(pending, k)} />
    </button>
  );
  // عنوان المجموعة يطويها ويفتحها، ومجموعة القسم المفتوح لا تُطوى. ما ينتظر يبقى ظاهرًا على العنوان وهي مطوية، ويُضم وصفه المسموع
  // إلى اسم الزر (aria-label يحجب ما في داخله عن قارئ الشاشة). في قائمة الهاتف كل الأقسام ظاهرة، فالعنوان نص لا زر
  const group = (g, isOpen, gb, children, face = g) => (
    <div key={g} className={`la-tab-group${isOpen || phoneUi ? '' : ' shut'}${g === TRIAL_GROUP ? ' la-tab-group-trial' : ''}`} role="group" aria-label={g}>
      {phoneUi ? <span className="la-tab-group-label" aria-hidden="true">{face}</span> : (
        <button type="button" className="la-tab-group-label" aria-label={gb?.n ? `مجموعة ${g}، ${badgeLabel(gb.n, gb.late, gb.partial)}` : `مجموعة ${g}`} aria-expanded={isOpen} onClick={() => toggleGroup(g, isOpen)}>
          <span className="side-t">{face}</span>{!isOpen && <Badge b={gb} />}<Icon name="chevron" className="side-chev" />
        </button>
      )}
      {children}
    </div>
  );

  const total = { n: leadersTotal(pending), late: pending?.badges?.late || 0, partial: !!pending?.badges?.partial };
  // العدد الجديد، وإن قُرئت كلها ولم يُرد على متأخر فعدد المتأخر: لا تختفي الشارة قبل الرد
  const lateReplies = pending?.contactsLate || 0;
  const contacts = { n: Math.max(pending?.contacts || 0, lateReplies), late: lateReplies, partial: false };
  // نقطة «المزيد»: ما ينتظر في قسم ليس في الشريط السفلي، وطلبات التواصل منها
  const elsewhere = contacts.n + (groupBadge(pending, Object.keys(TAB_LABEL).filter((k) => tabAllowed(k, owner) && !BOTTOM.some(([b]) => b === k)))?.n || 0);
  const name = user.name || user.email;
  const roleAr = ROLE_LABELS[role] || '—';
  const logout = <button type="button" className="dash-logout" onClick={onLogout}><Icon name="exit" /><span className="side-t">خروج</span></button>;
  const platformsOpen = groupOpen(ADMIN_NAV_AR.platforms, PLATFORMS.map(([k]) => k), ctx, saved);

  return (
    <aside className={`adm-side ctx-bar${board ? ' is-board' : ''}${phoneUi && open ? ' is-open' : ''}`}>
      <header className="dash-header" ref={headRef}>
        {/* العلامة بند «تطبيق القادة»: تفتح رئيسيته من أي سياق. عدّاده مجموع صندوق «ينتظرني»، ويظهر خارجه وحده:
            داخله لكل قسم عدّاده، والمجموع في صدر الرئيسية */}
        <button type="button" className={`ctx-tab side-brand${inLeaders ? ' active' : ''}`} data-ctx="leaders" aria-current={inLeaders ? 'page' : undefined} onClick={() => goCtx('leaders')}>
          <BrandMark /><span className="side-brand-t">لوحة الإدارة</span><span className="sr-only">، تطبيق القادة</span><Badge b={total} className={`ctx-badge${inLeaders ? ' is-quiet' : ''}`} />
        </button>
        <button type="button" className="dash-search-btn" onClick={() => window.dispatchEvent(new Event('mi:search'))} aria-keyshortcuts="Control+K" title="البحث الشامل (Ctrl+K)">
          <Icon name="search" /><span className="side-t">ابحث أو أضف</span><kbd lang="en">Ctrl K</kbd>
        </button>
        <div className="side-me">
          <div className="dash-user"><div className="dash-user-name">{name}</div><div className="dash-user-role">{roleAr}</div></div>
          {/* على الضيق يُخفى الاسم من الترويسة فيبقى في تلميح «الإعدادات» */}
          <button type="button" className="dash-settings-btn" onClick={() => { setOpen(false); onSettings(); }} title={`الإعدادات · ${name}`} aria-label="الإعدادات">{phoneUi ? <span className="side-initial" aria-hidden="true">{initialOf(name)}</span> : <Icon name="gear" />}</button>
          {/* لوحة السبرنت بلا قائمة، فخروجها في الترويسة على الهاتف أيضًا */}
          {(!phoneUi || board) && logout}
        </div>
      </header>

      {!board && (
        <div className="side-menu" id="la-nav" ref={menuRef}>
          <nav className={`${inLeaders ? 'la-tabs ' : ''}la-tabs-grouped${phoneUi && open ? ' open' : ''}`} aria-label="أقسام تطبيق القادة">
            {navGroups(hiddenOf).map(([g, keys], i) => {
              const shown = keys.filter((k) => tabAllowed(k, owner) && navReady(k, !!flags, tab));
              if (!shown.length) return null;
              const isOpen = groupOpen(g, i === 0 ? [...keys, 'contacts'] : keys, tab || ctx, saved);
              // المجموعة المطوية مجموع بنودها، و«طلبات التواصل» منها
              const gb = isOpen ? null : groupBadge(pending, keys.filter((k) => tabAllowed(k, owner)));
              const sum = !isOpen && i === 0 && contacts.n ? { n: (gb?.n || 0) + contacts.n, late: (gb?.late || 0) + contacts.late, partial: !!gb?.partial } : gb;
              return group(g, isOpen, sum, <>{shown.map(item)}{i === 0 && ctxTab(CONTACTS, <Badge b={contacts} className="ctx-badge" />)}</>,
                g === TRIAL_GROUP ? <StatusChip status="trial" labels={{ trial: g }} tones={{}} className="la-trial-chip" /> : g);
            })}
          </nav>
          <nav className="side-platforms" aria-label="السياق">
            {group(ADMIN_NAV_AR.platforms, platformsOpen, null, PLATFORMS.map((p) => ctxTab(p, null)))}
          </nav>
          {phoneUi && <div className="side-foot"><div className="dash-user"><div className="dash-user-name">{name}</div><div className="dash-user-role">{roleAr}</div></div>{logout}</div>}
        </div>
      )}

      {phoneUi && !board && (
        <nav className="side-bottom" aria-label="التنقل السريع" ref={barRef}>
          {BOTTOM.map(([k, l]) => {
            const b = k === 'overview' ? total : tabBadge(pending, k);
            const on = !open && tab === k;
            return (
              <button key={k} type="button" className={on ? 'on' : ''} aria-current={on ? (inside ? 'true' : 'page') : undefined} onClick={() => go(k)}>
                <Icon name={NAV_ICON[k]} />{b?.n > 0 && <span className="side-dot" aria-hidden="true" />}<span>{l}</span>{b?.n > 0 && <span className="sr-only">، {badgeLabel(b.n, b.late, b.partial)}</span>}
              </button>
            );
          })}
          <button type="button" ref={moreRef} className={`la-nav-toggle${open || !BOTTOM.some(([k]) => k === tab) ? ' on' : ''}`} aria-expanded={open} aria-controls="la-nav" onClick={() => setOpen((o) => !o)}>
            <Icon name="more" />{elsewhere > 0 && <span className="side-dot" aria-hidden="true" />}<span>المزيد</span>
            {elsewhere > 0 && <span className="sr-only">، في قسم آخر ما ينتظرك</span>}
          </button>
        </nav>
      )}
    </aside>
  );
}
