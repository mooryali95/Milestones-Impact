// ════════════════════════════════════════════════════════════════
// التنقل في مساحة القرار: ما ينتظر قراره بترتيب «صندوقك» نفسه، والموضع فيه، والسابق والتالي
// ════════════════════════════════════════════════════════════════
// مكوّن واحد لصفحة الوثيقة (ExpertDecision) وصفحة البطاقة (CardLink) ولوحتها في «صندوقك» (FocusPanel). الصفوف من xp-queue.js
import React, { useEffect, useRef, useState } from 'react';
import QueueNav from '../../../shared/ui/QueueNav.jsx';
import { xpCall } from '../api.js';
import { workPos, workRows } from '../xp-queue.js';
import { parseXpRoute, scopeOfRoute } from '../xp-route.js';
import { inCohort } from '../../../supabase/functions/leaders-api/person-scope.js';
import Scope from '../Scope.jsx';
import { XP_QUEUE_AR, XP_VIEW_AR, XP_WORK_AR as T } from '../../../supabase/functions/leaders-api/labels.js';

const SKIN = Object.freeze({ nav: 'xw-bar', at: 'xw-at', row: 'xw-steps', btn: 'btn ghost sm', link: 'link small', muted: 'muted' });

export { Scope };

/** الطابور من الخادم (xp.reviews part = 'queue')، ويُقرأ من جديد مع كل بند يُفتح. تعذّره لا يحجب القرار: لا قائمة وحسب.
 *  والدفعة أو الجهة المختارة في «صندوقك» (?cohort= و?by_org= في العنوان) تقصره عليها، فـ«التالي» من القائمة التي فُتح منها البند.
 *  settled: ما قُرّر في هذه الزيارة (createSettled)، فلا يعود منتظرًا ولو سبقت القراءةُ حفظَه. والمفتوح (current) يبقى في موضعه */
export function useWorkQueue(dep, current, settled) {
  const [got, setGot] = useState({ rows: [], at: 0, all: false });
  useEffect(() => { let on = true; const at = Date.now(); xpCall('xp.reviews', { part: 'queue' }).then((d) => { if (on && d?.success) setGot({ rows: workRows(d), at, all: !!d.scope_error }); }, () => null); return () => { on = false; }; }, [dep]);
  const cohort = scopeOfRoute(parseXpRoute(location.pathname, location.search));
  return got.rows.filter((r) => r.key === current || ((!cohort || got.all || inCohort(r.src, cohort)) && !settled?.hides(r.key, got.at)));
}

const BLANK = Object.freeze({ rating: 0, feedback: '', keep: false });
/** ما كُتب ولم يُرسل، لكل تسليم وحده: خريطة واحدة من اللوحة يقرؤها «صندوقك» وصفحة البطاقة، فلا يضيع بالتنقل ولا يختلط */
export function useCardDrafts(map) {
  const [, redraw] = useState(0);
  const again = () => redraw((n) => n + 1);
  return { get: (id) => map.get(id) || BLANK, set: (id, v) => { map.set(id, v); again(); }, drop: (id) => { map.delete(id); again(); } };
}

/** العودة إلى حيث فُتح البند (backLabel) والموضع والسابق والتالي. letters: مفتاحا J وK يعملان هنا (البطاقة)، وفي الوثيقة هما للمعايير */
export function WorkBar({ rows, current, onOpen, onBack, letters = false, backLabel = XP_VIEW_AR.back }) {
  return <QueueNav pos={workPos(rows, current)} onBack={() => onBack()} onNav={onOpen} backLabel={backLabel} allLabel={backLabel} outside="" aria={T.navAria} skin={SKIN}
    hints={letters ? { prev: T.prevKey, next: T.nextKey } : { prev: undefined, next: T.nextTitle }} />;
}

/** قائمة الطابور في عمودها (الحاسوب الواسع): البند المفتوح مؤشّر، والنقر يفتح غيره */
export function WorkList({ rows, current, onOpen }) {
  const box = useRef(null);
  // يُمرَّر عمود القائمة وحده إلى البند المفتوح، لا الصفحة
  useEffect(() => { const el = box.current?.querySelector('[aria-current]'); if (el) box.current.scrollTop = Math.max(0, el.offsetTop - box.current.clientHeight / 3); }, [current, rows.length]);
  if (rows.length < 2) return null;
  return (
    <nav className="xw-list" aria-label={T.queueAria} data-testid="xw-list">
      <p className="xw-list-h">{rows.every((r) => r.kind === 'gate' || r.kind === 'doc') ? T.queueWork : T.queue} <span className="xpp-count quiet"><bdi>{rows.length}</bdi></span></p>
      <ul ref={box}>{rows.map((r) => (
        <li key={r.key}><button type="button" aria-current={r.key === current ? 'true' : undefined} onClick={() => { if (r.key !== current) onOpen(r); }}>
          <b><bdi>{r.name || '·'}</bdi></b><Scope x={r.src} was={r.org} /><small>{XP_QUEUE_AR.kind[r.kind]} · <span className={r.age.tone}>{r.age.text}</span></small></button></li>
      ))}</ul>
    </nav>
  );
}
