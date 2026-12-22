// ════════════════════════════════════════════════════════════════
// شريط عروض بوابة الخبير: «صندوقك» و«مشاركوك» و«الجلسات والحضور»، و«الإشراف» للمشرف العام وحده
// ════════════════════════════════════════════════════════════════
// روابط حقيقية بعنوان كل عرض (?view= في xp-route.js): تُنسخ وتُفتح في لسان جديد، والنقرة العادية تبدّل العرض بلا تحميل
import React from 'react';
import { XP_BASE, XP_VIEWS } from '../xp-route.js';
import { XP_VIEW_AR as T } from '../../../supabase/functions/leaders-api/labels.js';

const TESTID = { '': 'xs-tab-mine', people: 'xs-tab-people', sessions: 'xs-tab-sessions', supervision: 'xs-tab-sup' };

/** @param {{ view: string, supervisor?: boolean, onGo: (view: string) => void, total?: number|null, live?: boolean }} p
 *  total: عدد «صندوقك» وهو معروض (null: لم يُعرف بعد أو تعذّر)، وlive: في «الجلسات والحضور» عمل اليوم */
export default function PortalTabs({ view, supervisor = false, onGo, total = undefined, live = false }) {
  const go = (v) => (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
    e.preventDefault();
    if (v !== view) onGo(v);
  };
  return (
    <nav className="xs-tabs" aria-label={T.nav} data-testid="xs-tabs">
      {XP_VIEWS.filter((v) => v !== 'supervision' || supervisor).map((v) => (
        <a key={v || 'inbox'} href={v ? `${XP_BASE}?view=${v}` : XP_BASE} className={v === view ? 'on' : ''} aria-current={v === view ? 'page' : undefined} onClick={go(v)} data-testid={TESTID[v]}>
          {T.tab[v]}
          {v === '' && total !== undefined && <span className={`xpp-count${total ? '' : ' quiet'}`} data-testid="xp-inbox-total" title={total == null ? undefined : T.waiting(total)}><bdi>{total ?? '·'}</bdi></span>}
          {v === 'sessions' && live && <span className="xs-live"><span className="sr-only">{T.live}</span></span>}
        </a>
      ))}
    </nav>
  );
}
