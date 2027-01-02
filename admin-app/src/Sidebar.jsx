// ════════════════════════════════════════════════════════════════
// القائمة الجانبية الموحدة (تصور الرئيسية والقائمة، المرحلة 1، 2026-12-22): أقسام تطبيق القادة والسياقات في قائمة واحدة
// ════════════════════════════════════════════════════════════════
// كانت السياقات السبعة شريطًا أعلى الصفحة والأقسام عمودًا تحته. الروابط نفسها (#/<السياق> و#/leaders/<القسم>)، والشجرة واحدة
// لثلاثة أشكال بالأنماط (admin-side.css): عمود ثابت على العريض، وترويسة وشريطان على الضيق، وشريط سفلي وقائمة «المزيد»
// في طبقة الهاتف (mobile-ui.css) خلف usePhoneUi().
import React, { useEffect, useRef, useState } from 'react';
import { ROLE_LABELS } from './api.js';
import { badgeLabel, badgeText, groupBadge, leadersTotal, tabBadge } from './pending.js';
import { usePhoneUi } from './mobile-ui.js';
import { useHeadHeight } from './head-height.js';
import { announceSection, navProgram, useFlags } from './nav-state.js';
import { formatRoute, navigate } from './route.js';
import { AI_TABS, boardOf, CONTACTS, dailyKeys, EXTRA_TABS, FEATURE_TABS, navGroups, navReady, navTab, PLATFORMS, resolveTab, TAB_LABEL, tabAllowed, TRIAL_GROUP, WAITING_TAB } from './leaders-tabs.js';
import AllSections from './AllSections.jsx';
import { BrandMark, Icon, NAV_ICON } from './nav-icons.jsx';
import { ADMIN_NAV_AR } from '../../supabase/functions/leaders-api/labels.js';

// أربعة أقسام في متناول الإبهام على الهاتف، والخامس «المزيد» يفتح القائمة كلها
const BOTTOM = [['overview', 'الرئيسية'], ['participants', 'المشاركون'], ['capstones', 'المبادرات'], ['programs', 'الدفعات']];

// عدّاد ما ينتظر: «99+» فوق التسعة والتسعين، وأحمر بوصف مسموع حين تأخر فيه بند عن مهلته
function Badge({ b, className = 'la-badge' }) {
  if (!b?.n) return null;
  return <span className={`${className}${b.late ? ' late' : ''}`} aria-label={badgeLabel(b.n, b.late, b.partial)}>{badgeText(b.n, b.partial)}</span>;
}
// عدد ما ينتظر في القسم رابط وحده إلى «القائمة الكاملة» مصفّاة عليه، واسم القسم يفتح القسم. tab غائب: القائمة كلها
const Waits = ({ b, tab, onOpen }) => (b?.n ? (
  <a className={`side-n${b.late ? ' late' : ''}`} href={formatRoute({ ctx: 'leaders', tab: WAITING_TAB, query: tab ? `tab=${tab}` : '' })} onClick={onOpen} title="اعرض ما ينتظر"
    aria-label={`اعرض ما ينتظر${tab ? ` في «${TAB_LABEL[tab]}»` : ''}: ${badgeLabel(b.n, b.late, b.partial)}`}>{badgeText(b.n, b.partial)}</a>
) : null);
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

  // «كل الأقسام» على العريض و«المزيد» على الهاتف: لوحة واحدة (AllSections.jsx)، تُطوى بالاختيار وبلمسة خارجها وبـ Escape
  // ويعود التركيز إلى زرها
  const [open, setOpen] = useState(false);
  const menuRef = useRef(null);
  const moreRef = useRef(null);
  const close = (back) => { setOpen(false); if (back) moreRef.current?.focus(); };
  useEffect(() => { setOpen(false); }, [ctx, tab, id]);
  // وتُطوى مع كل تغيّر في العنوان (الرجوع، ورابط عدد يبدّل تصفية الصفحة نفسها)، وبلمس ما في القائمة بجوارها
  useEffect(() => {
    if (!open) return undefined;
    const shut = () => setOpen(false);
    const beside = (e) => { if (e.target.closest?.('.adm-side') && !e.target.closest('.als-over') && !moreRef.current?.contains(e.target)) shut(); };
    window.addEventListener('hashchange', shut);
    document.addEventListener('pointerdown', beside);
    return () => { window.removeEventListener('hashchange', shut); document.removeEventListener('pointerdown', beside); };
  }, [open]);
  // القسم المفتوح يبقى ظاهرًا في قائمة تتمرر (صف على الضيق، وعمود أطول من الشاشة على العريض)
  useEffect(() => { menuRef.current?.querySelector('.on, .ctx-tab.active')?.scrollIntoView?.({ block: 'nearest', inline: 'center' }); }, [tab, ctx]);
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
    <div key={k} className={`side-row${k === 'participants' ? ' side-pack' : ''}`}>
      <button type="button" className={tab === k ? 'on' : ''} aria-current={tab === k ? (inside ? 'true' : 'page') : undefined} onClick={() => go(k)}>
        <Icon name={NAV_ICON[k]} /><span className="side-t">{TAB_LABEL[k]}</span>
        {hiddenOf(k) && <span className="ft-hidden-dot" title="مخفي عن المستخدمين"><span className="sr-only">مخفي عن المستخدمين</span></span>}
        {k === 'overview' && tab === k && total.n > 0 && <span className="sr-only">، {badgeLabel(total.n, total.late, total.partial)}</span>}
      </button>
      {k === 'overview' ? tab !== k && <Waits b={total} /> : <Waits b={tabBadge(pending, k)} tab={k} />}
    </div>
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
  // ما ينتظر في ما ليس في العمود يبقى ظاهرًا على «كل الأقسام»
  const under = groupBadge(pending, rest.flatMap(([, keys]) => keys));
  // القسم المفتوح من خارج العمل اليومي يظهر سطرًا واحدًا تحت «كل الأقسام»، فلا يضيع مكان المدير ولا تطول القائمة
  const platform = PLATFORMS.find(([k]) => k === ctx);
  const away = platform || (tab && !dailyKeys(daily[1]).includes(tab));
  const inBar = (k) => BOTTOM.some(([b]) => b === k);
  // رابط العدد يغلق اللوحة ولو كانت صفحته هي المفتوحة، فلا يتغير العنوان
  const shut = () => setOpen(false);
  const cell = (k) => ({ key: k, label: TAB_LABEL[k], words: k === 'ai' ? AI_TABS.flatMap(([, l, was]) => [l, ...was]) : [], on: tab === k && (inside ? 'true' : 'page'), hidden: !!hiddenOf(k), open: () => go(k),
    badge: k === 'overview' ? <Waits b={total} onOpen={shut} /> : <Waits b={tabBadge(pending, k)} tab={k} onOpen={shut} /> });
  const ctxCell = ([k, l, lang], badge = null) => ({ key: k, label: l, lang, on: ctx === k && 'page', open: () => goCtx(k), badge });
  // ما يُفتح برابطه بلا بند (القائمة الكاملة والمتوقفون والمراجعة ومسار المشاركين) يُوجد بالبحث كما في Ctrl K
  const linked = { name: daily[0], items: EXTRA_TABS.map(([k, l]) => ({ key: k, label: l, on: inLeaders && openTab === k && 'page', open: () => go(k) })) };
  const block = (name) => { const g = rest.find(([x]) => x === name); return { name, items: (g?.[1] || []).map(cell) }; };
  const nowBlock = { name: daily[0], items: dailyKeys(daily[1]).filter((k) => !phoneUi || !inBar(k)).map((k) => (k === CONTACTS[0] ? ctxCell(CONTACTS, <Badge b={contacts} className="side-n" />) : cell(k))) };
  const platBlock = { name: ADMIN_NAV_AR.platforms, items: PLATFORMS.map((p) => ctxCell(p)) };
  const [follow, content, ops, trial] = [ADMIN_NAV_AR.follow, ADMIN_NAV_AR.content, ADMIN_NAV_AR.ops, TRIAL_GROUP].map(block);
  const columns = phoneUi ? [[nowBlock, ops, platBlock], [follow, content, trial]] : [[follow], [content], [ops], [platBlock, trial]];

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

      {!board && !phoneUi && (
        <div className="side-menu" ref={menuRef}>
          <nav className={`${inLeaders ? 'la-tabs ' : ''}la-tabs-grouped`} aria-label="أقسام تطبيق القادة">
            {group(daily[0], dailyKeys(daily[1]).map((k) => (k === CONTACTS[0] ? ctxTab(CONTACTS, <Badge b={contacts} className="ctx-badge" />) : item(k))), null, ' side-daily')}
            <div className="la-tab-group side-all" role="group" aria-label={ADMIN_NAV_AR.more}>
              <button type="button" className="side-more" ref={moreRef} aria-haspopup="dialog" aria-controls={open ? 'side-all' : undefined} aria-label={under?.n && !open ? `${ADMIN_NAV_AR.more}، ${badgeLabel(under.n, under.late, under.partial)}` : ADMIN_NAV_AR.more} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
                <Icon name="more" /><span className="side-t">{ADMIN_NAV_AR.more}</span>{!open && <Badge b={under} />}<Icon name="chevron" className="side-chev" />
              </button>
              {away && (platform ? ctxTab(platform, null) : item(tab))}
            </div>
          </nav>
        </div>
      )}
      {!board && open && (
        <div className="als-over" onClick={(e) => { if (e.target === e.currentTarget) close(true); }}>
          <AllSections id="side-all" columns={columns} after={[linked]} before={[phoneUi ? { name: daily[0], items: BOTTOM.map(([k]) => cell(k)) } : nowBlock]} phone={phoneUi} onClose={close} label={ADMIN_NAV_AR.more}
            foot={phoneUi && <div className="side-foot"><div className="dash-user"><div className="dash-user-name">{name}</div><div className="dash-user-role">{roleAr}</div></div>{logout}</div>} />
        </div>
      )}

      {phoneUi && !board && (
        <nav className="side-bottom" aria-label="التنقل السريع">
          {BOTTOM.map(([k, l]) => {
            const b = k === 'overview' ? total : tabBadge(pending, k);
            const on = !open && tab === k;
            return (
              <button key={k} type="button" className={on ? 'on' : ''} aria-current={on ? (inside ? 'true' : 'page') : undefined} onClick={() => go(k)}>
                <Icon name={NAV_ICON[k]} />{b?.n > 0 && <span className={`side-n${b.late ? ' late' : ''}`} aria-hidden="true">{badgeText(b.n, b.partial)}</span>}<span>{l}</span>{b?.n > 0 && <span className="sr-only">، {badgeLabel(b.n, b.late, b.partial)}</span>}
              </button>
            );
          })}
          <button type="button" ref={moreRef} className={`la-nav-toggle${open || !BOTTOM.some(([k]) => k === tab) ? ' on' : ''}`} aria-expanded={open} aria-haspopup="dialog" aria-controls={open ? 'side-all' : undefined} onClick={() => setOpen((o) => !o)}>
            <Icon name="more" />{elsewhere > 0 && <span className="side-dot" aria-hidden="true" />}<span>المزيد</span>
            {elsewhere > 0 && <span className="sr-only">، في قسم آخر ما ينتظرك</span>}
          </button>
        </nav>
      )}
    </aside>
  );
}
