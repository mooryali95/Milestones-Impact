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
import { boardOf, CONTACTS, dailyKeys, FEATURE_TABS, moreOpen, navGroups, navReady, navTab, PLATFORMS, resolveTab, TAB_LABEL, tabAllowed, TRIAL_GROUP } from './leaders-tabs.js';
import { BrandMark, Icon, NAV_ICON } from './nav-icons.jsx';
import { ADMIN_NAV_AR } from '../../supabase/functions/leaders-api/labels.js';

// فتح «كل الأقسام» وطيها يُحفظ لهذا المتصفح
const MORE_KEY = 'la.nav.more.v1';
const readMore = () => { try { return localStorage.getItem(MORE_KEY) === '1'; } catch { return false; } };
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

  const [saved, setSaved] = useState(readMore);
  const more = moreOpen(tab || ctx, saved);
  const toggleMore = () => { const n = !more; setSaved(n); try { localStorage.setItem(MORE_KEY, n ? '1' : '0'); } catch { /* اختياري */ } };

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
  useEffect(() => { menuRef.current?.querySelector('.on, .ctx-tab.active')?.scrollIntoView?.({ block: 'nearest', inline: 'center' }); }, [tab, ctx, open]);
  // الأعداد وأقسام الميزات تصل بعد أول رسم فتزيح الصف وتُخرج البند منه: يُعاد إلى وسطه مرة عند وصولها. يتحرك الصف وحده،
  // فلا تقفز الصفحة بمن نزل فيها، ولا يُعاد مع كل تحديث للأعداد فلا يُسحب الصف من يد من يتصفحه
  const counted = `${!!pending?.badges}${!!(pending?.contacts || pending?.contactsLate)}`;
  const flagged = !!flags;
  useEffect(() => {
    const on = menuRef.current?.querySelector('.on, .ctx-tab.active');
    const row = on?.closest('.la-tabs-grouped');
    if (!row || row.scrollWidth <= row.clientWidth) return;
    const r = row.getBoundingClientRect(), b = on.getBoundingClientRect();
    row.scrollLeft += (b.left + b.width / 2) - (r.left + r.width / 2);
  }, [counted, flagged]);

  const go = (t) => { setOpen(false); announceSection(); navigate({ ctx: 'leaders', tab: t, id: t === 'journey' ? navProgram() : null }); };
  const goCtx = (c) => { setOpen(false); onContext(c); };

  const ctxTab = ([k, l, lang], badge) => (
    <button key={k} type="button" className={`ctx-tab${ctx === k ? ' active' : ''}${k === 'contacts' ? ' side-pack' : ''}`} data-ctx={k} aria-current={ctx === k ? 'page' : undefined} onClick={() => goCtx(k)}>
      <Icon name={NAV_ICON[k]} /><span className="side-t" lang={lang}>{l}</span>{badge}
    </button>
  );
  const item = (k) => (
    <button key={k} type="button" className={`${tab === k ? 'on' : ''}${k === 'participants' ? ' side-pack' : ''}`} aria-current={tab === k ? (inside ? 'true' : 'page') : undefined} onClick={() => go(k)}>
      <Icon name={NAV_ICON[k]} /><span className="side-t">{TAB_LABEL[k]}</span>
      {hiddenOf(k) && <span className="ft-hidden-dot" title="مخفي عن المستخدمين"><span className="sr-only">مخفي عن المستخدمين</span></span>}
      {k === 'overview' ? <Badge b={total} className={`la-badge${tab === k ? ' sr-only' : ''}`} /> : <Badge b={tabBadge(pending, k)} />}
    </button>
  );
  // المجموعة: عنوان هادئ وبنودها. «العمل اليومي» بلا عنوان مرئي، واسمه مسموع
  const group = (g, children, face = g, className = '') => (
    <div key={g} className={`la-tab-group${className}`} role="group" aria-label={g}>
      {face && <span className="la-tab-group-label" aria-hidden="true">{face}</span>}
      {children}
    </div>
  );

  // مجموع صندوق «ينتظرني» على بند الرئيسية. وهي مفتوحة لا يُكرَّر مرئيًا: هو رقمها الكبير
  const total = { n: leadersTotal(pending), late: pending?.badges?.late || 0, partial: !!pending?.badges?.partial };
  // الجديد والمتأخر معًا: ما قُرئ ولم يُرد عليه في وقته لا تختفي شارته قبل الرد
  const lateReplies = pending?.contactsLate || 0;
  const contacts = { n: (pending?.contacts || 0) + lateReplies, late: lateReplies, partial: false };
  // نقطة «المزيد»: ما ينتظر في قسم ليس في الشريط السفلي، وطلبات التواصل منها
  const elsewhere = contacts.n + (groupBadge(pending, Object.keys(TAB_LABEL).filter((k) => tabAllowed(k, owner) && !BOTTOM.some(([b]) => b === k)))?.n || 0);
  const name = user.name || user.email;
  const roleAr = ROLE_LABELS[role] || '—';
  const logout = <button type="button" className="dash-logout" onClick={onLogout}><Icon name="exit" /><span className="side-t">خروج</span></button>;
  const [daily, ...rest] = navGroups(hiddenOf).map(([g, keys]) => [g, keys.filter((k) => tabAllowed(k, owner) && navReady(k, !!flags, tab))]);
  // ما ينتظر في المطوي يبقى ظاهرًا على عنوانه، ووصفه المسموع في اسم الزر (aria-label يحجب ما في داخله عن قارئ الشاشة)
  const under = more ? null : groupBadge(pending, rest.flatMap(([, keys]) => keys));

  return (
    <aside className={`adm-side ctx-bar${board ? ' is-board' : ''}${phoneUi && open ? ' is-open' : ''}`}>
      <header className="dash-header" ref={headRef}>
        {/* العلامة بند «تطبيق القادة»: تفتح رئيسيته من أي سياق */}
        <button type="button" className={`ctx-tab side-brand${inLeaders ? ' active' : ''}`} data-ctx="leaders" aria-current={inLeaders ? 'page' : undefined} onClick={() => goCtx('leaders')}>
          <BrandMark /><span className="side-brand-t">لوحة الإدارة</span><span className="sr-only">، تطبيق القادة</span>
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
        <div className={`side-menu${more || phoneUi ? '' : ' shut'}`} id="la-nav" ref={menuRef}>
          <nav className={`${inLeaders ? 'la-tabs ' : ''}la-tabs-grouped${phoneUi && open ? ' open' : ''}`} aria-label="أقسام تطبيق القادة">
            {group(daily[0], dailyKeys(daily[1]).map((k) => (k === CONTACTS[0] ? ctxTab(CONTACTS, <Badge b={contacts} className="ctx-badge" />) : item(k))), null, ' side-daily')}
            {!phoneUi && (
              <button type="button" className="la-tab-group-label side-more" aria-label={under?.n ? `${ADMIN_NAV_AR.more}، ${badgeLabel(under.n, under.late, under.partial)}` : ADMIN_NAV_AR.more} aria-expanded={more} onClick={toggleMore}>
                <Icon name="more" /><span className="side-t">{ADMIN_NAV_AR.more}</span><Badge b={under} /><Icon name="chevron" className="side-chev" />
              </button>
            )}
            {rest.filter(([, keys]) => keys.length).map(([g, keys]) => group(g, keys.map(item),
              g === TRIAL_GROUP ? <StatusChip status="trial" labels={{ trial: g }} tones={{}} className="la-trial-chip" /> : g, ` side-rest${g === TRIAL_GROUP ? ' la-tab-group-trial' : ''}`))}
          </nav>
          <nav className="side-platforms" aria-label="السياق">
            {group(ADMIN_NAV_AR.platforms, PLATFORMS.map((p) => ctxTab(p, null)), ADMIN_NAV_AR.platforms, ' side-rest')}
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
