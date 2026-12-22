// ════════════════════════════════════════════════════════════════
// شريط عروض البوابات: مكوّن واحد (ViewTabs) لبوابة الخبير (PortalTabs) ولوحة الجهة (OrgPortal.jsx)
// ════════════════════════════════════════════════════════════════
// روابط حقيقية بعنوان كل عرض (?view= في xp-route.js وorg-route.js): تُنسخ وتُفتح في لسان جديد، والنقرة العادية تبدّل العرض بلا تحميل
import React from 'react';
import { XP_BASE, XP_VIEWS } from '../xp-route.js';
import { XP_VIEW_AR as T } from '../../../supabase/functions/leaders-api/labels.js';

const TESTID = { '': 'xs-tab-mine', people: 'xs-tab-people', sessions: 'xs-tab-sessions', supervision: 'xs-tab-sup' };

/** @param {{ view: string, label: string, onGo: (view: string) => void, testId?: string,
 *   tabs: { view: string, href: string, label: string, testId?: string, extra?: any, icon?: any, brief?: string }[] }} p
 *  extra: ما يلي الاسم (عدد أو نقطة). brief: اسم قصير يحل محل الاسم على الهاتف وحده بالأنماط، والمقروء هو الكامل */
export function ViewTabs({ view, label, tabs, onGo, testId = 'xs-tabs' }) {
  const go = (v) => (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
    e.preventDefault();
    if (v !== view) onGo(v);
  };
  return (
    <nav className="xs-tabs" aria-label={label} data-testid={testId}>
      {tabs.map((t) => (
        <a key={t.view || 'first'} href={t.href} className={t.view === view ? 'on' : ''} aria-current={t.view === view ? 'page' : undefined} onClick={go(t.view)} data-testid={t.testId}>
          {t.icon}{t.brief ? <><span className="xs-full">{t.label}</span><span className="xs-short" aria-hidden="true">{t.brief}</span></> : t.label}{t.extra}
        </a>
      ))}
    </nav>
  );
}

/** عروض بوابة الخبير: «صندوقك» و«مشاركوك» و«الجلسات والحضور»، و«الإشراف» للمشرف العام وحده
 *  @param {{ view: string, supervisor?: boolean, onGo: (view: string) => void, total?: number|null, live?: boolean }} p
 *  total: عدد «صندوقك» وهو معروض (null: لم يُعرف بعد أو تعذّر)، وlive: في «الجلسات والحضور» عمل اليوم */
export default function PortalTabs({ view, supervisor = false, onGo, total = undefined, live = false }) {
  const extra = (v) => (v === '' && total !== undefined ? <span className={`xpp-count${total ? '' : ' quiet'}`} data-testid="xp-inbox-total" title={total == null ? undefined : T.waiting(total)}><bdi>{total ?? '·'}</bdi></span>
    : v === 'sessions' && live ? <span className="xs-live"><span className="sr-only">{T.live}</span></span> : null);
  return <ViewTabs view={view} label={T.nav} onGo={onGo} tabs={XP_VIEWS.filter((v) => v !== 'supervision' || supervisor)
    .map((v) => ({ view: v, href: v ? `${XP_BASE}?view=${v}` : XP_BASE, label: T.tab[v], testId: TESTID[v], extra: extra(v) }))} />;
}
