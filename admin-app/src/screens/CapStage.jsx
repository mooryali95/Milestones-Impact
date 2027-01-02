// ════════════════════════════════════════════════════════════════
// المبادرات: مشهد الصفحة وأسطرها (التصميم المعتمد 2026-12-24)
// ════════════════════════════════════════════════════════════════
// الأعداد في المشهد من ملخص الخادم للمجموعة كلها بلا فلاتر (summary، turnSummary في capstone-views.js)، فلا تتغير بالبحث.
// والأسطر من الصفوف نفسها التي يقرؤها الجدول، والرقم الكبير جواب السؤال في كل خانة: كم انتظرت، أو كم كُتب، أو كم درجتها.
import React from 'react';
import { Stage } from '../Stage.jsx';
import { APPEAL_OPEN_AR, CAP_FLAGS, OVER_SLA_AR, TURN_AR, TURN_KEYS } from '../../../supabase/functions/leaders-api/capstone-views.js';
import { INITIATIVE_STAGE_KEYS, INITIATIVE_STAGE_LABEL, initiativeStageLabel } from '../../../supabase/functions/leaders-api/capstone-stage.js';
import { countAr, domainBadgeAr, pendingKindAr, primaryStateAr, REVIEWER_STATE_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { SPONSOR_STATE_AR } from '../../../supabase/functions/leaders-api/capstone.js';
import '../caps.css';

const sum = (o, keys) => keys.reduce((a, k) => a + (Number(o?.[k]) || 0), 0);
/** النهر: كم وصلت إلى كل محطة أو تجاوزتها، فلا يزيد عدد محطة عما قبلها @param {Record<string, number>} stages */
export function riverSteps(stages) {
  const from = (k) => sum(stages, INITIATIVE_STAGE_KEYS.slice(INITIATIVE_STAGE_KEYS.indexOf(k)));
  const rated = sum(stages, ['accepted', 'sponsor', 'approved']);
  return [['البطاقة', from('card')], ['الفصول', from('chapters')], ['الوثيقة', rated + sum(stages, ['submitted', 'returned'])], ['التقييم', rated], ['معتمدة', sum(stages, ['approved'])]];
}
const mineAr = (n) => countAr(n, 'مبادرة واحدة تنتظر قرارك', 'مبادرتان تنتظران قرارك', 'مبادرات تنتظر قرارك', 'مبادرة تنتظر قرارك');
const lateAr = (n, all) => (n === all ? (n === 1 ? 'تجاوزت المهلة' : 'كلها تجاوزت المهلة') : n === 1 ? 'واحدة تجاوزت المهلة' : n === 2 ? 'اثنتان تجاوزتا المهلة' : `${n} تجاوزت المهلة`);
// «منذ» تجر المثنى
export const sinceAr = (d) => (d === 0 ? 'اليوم' : d === 1 ? 'منذ يوم' : `منذ ${countAr(d, 'يوم', 'يومين', 'أيام', 'يومًا')}`);

function River({ steps }) {
  const W = 1000, mid = 60, max = Math.max(1, steps[0][1]), h = (n) => (n / max) * 54;
  const pts = steps.map(([, n], k) => [W - k * 200, h(n)]);
  pts.push([0, pts[pts.length - 1][1]]);
  const edge = (list, dir) => list.map(([x, y], k) => {
    if (!k) return `${mid + dir * y}`;
    const [px, py] = list[k - 1], c = (px - x) * 0.55;
    return `C${px - c} ${mid + dir * py} ${x + c} ${mid + dir * y} ${x} ${mid + dir * y}`;
  });
  const top = edge(pts, -1), back = edge([...pts].reverse(), 1);
  return (
    <div className="cap-riv">
      <svg viewBox="0 0 1000 120" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id="cap-rv" x1="1" x2="0" y1="0" y2="0"><stop className="rv0" /><stop className="rv1" offset=".62" /><stop className="rv2" offset="1" /></linearGradient></defs>
        <path d={`M${W} ${top[0]} ${top.slice(1).join(' ')} L0 ${back[0]} ${back.slice(1).join(' ')}Z`} fill="url(#cap-rv)" />
      </svg>
      <ol aria-label="كم مبادرة وصلت إلى كل محطة">{steps.map(([l, n]) => <li key={l}><b>{n}</b><span>{l}</span></li>)}</ol>
    </div>
  );
}

/** تبويبات الصفحة بأعدادها. «قُيّمت ولم تُعتمد» تظهر حين يكون فيها شيء أو تكون مختارة */
export const capTabs = (turns, counts, all, on) => [
  ...TURN_KEYS.filter((k) => k !== 'rated' || turns.rated || on === 'rated').map((k) => ({ key: k, label: TURN_AR[k], n: counts?.[k] ?? 0 })),
  { key: 'all', label: 'الكل', n: all },
];

/** @param {{ list: any, busy?: boolean, view: string, tabs?: any[], onTab?: Function, onOldest?: Function, onLate?: Function, links?: any, readOnly?: boolean }} p */
export default function CapStage({ list, view, tabs, onTab, onOldest, onLate, links, readOnly }) {
  if (!list) return <Stage title="المبادرات" busy say="نقرأ المبادرات" />;
  if (!list.success) return <Stage low title="المبادرات" say="تعذّرت قراءة المبادرات" />;
  const { stages, turns, late, oldest } = list.summary;
  const n = turns.mine;
  return (
    <Stage title="المبادرات" className="cap-stg" links={links} say={n ? mineAr(n) : 'لا مبادرة تنتظر قرارك الآن'}
      sub={n ? <>{late > 0 && <><button type="button" className="cap-late" onClick={onLate}>{lateAr(late, n)}</button>{oldest && n > 1 ? '، وأقدمها ' : '، '}</>}{!late && oldest && (n > 1 ? 'أقدمها ' : '')}{oldest && sinceAr(oldest.days)}</>
        : turns.experts > 0 ? `${countAr(turns.experts, 'واحدة عند المراجعين', 'اثنتان عند المراجعين', 'عند المراجعين', 'عند المراجعين')}، وتصلك إن تأخروا` : 'كل ما قُدّم قُيّم'}
      act={oldest && <button type="button" className="stg-go" onClick={() => onOldest(oldest.id)}>{readOnly ? 'اقرأ الأقدم' : 'ابدأ بالأقدم'}</button>}
      fig={<River steps={riverSteps(stages)} />} tabs={tabs} on={TURN_KEYS.includes(view) || view === 'all' ? view : ''} onTab={onTab} tabsLabel="المبادرات بحسب من عنده الآن" />
  );
}

/** قائمة «المرحلة أو التنبيه» في التصفية: اختيار واحد في الرابط (view)، بأعداد الخادم */
export const viewOptions = (counts) => [
  ...INITIATIVE_STAGE_KEYS.map((k) => [k, `${INITIATIVE_STAGE_LABEL[k]} (${counts?.stages?.[k] ?? 0})`]),
  ...CAP_FLAGS.map((x) => [x.key, `${x.label} (${counts?.flags?.[x.key] ?? 0})`]),
];

/** الرقم الكبير واسمه: ما ينتظر بأيامه، وما يُكتب بنسبته، وما قُيّم بدرجته. null حين لا رقم صادق */
export function bigOf(x) {
  if (x.turn === 'rated' || x.turn === 'approved') return x.score != null ? { n: x.score, unit: 'من 100' } : null;
  if (x.turn === 'owners') return x.completeness?.total ? { n: `${Math.round((x.completeness.done / x.completeness.total) * 100)}٪`, unit: 'كُتب من الوثيقة' } : null;
  if (x.waited_days == null) return null;
  return x.waited_days === 0 ? { n: 'اليوم', word: true, unit: 'وصلت' } : { n: x.waited_days, unit: countAr(x.waited_days, 'يوم في الانتظار', 'يومان في الانتظار', 'أيام في الانتظار', 'يومًا في الانتظار').replace(/^\d+ /, '') , late: !!x.waiting?.over };
}
const REVIEWER_LINE = (r) => (!r ? '' : r.state === 'none' ? REVIEWER_STATE_AR.none : r.name || REVIEWER_STATE_AR[r.state] || '');
/** حال السطر: جملته الأولى، ثم ما يلزم التنبه له */
export function stateOf(x) {
  const early = ['not_started', 'card'].includes(x.initiative_stage);
  const main = early ? initiativeStageLabel(x.initiative_stage, x.card_state) : primaryStateAr(x);
  const notes = [];
  if (x.grade_wait === 'appeal') notes.push({ t: APPEAL_OPEN_AR, bad: true });
  if (x.grade_wait === 'second') notes.push({ t: pendingKindAr('capstone_second') });
  if (x.waiting?.over) notes.push({ t: OVER_SLA_AR, bad: true });
  if (['mine', 'experts'].includes(x.turn) && !x.grade_wait && x.reviewer) notes.push({ t: REVIEWER_LINE(x.reviewer), bad: x.reviewer.state === 'none' });
  if (x.turn === 'owners' && x.waiting) notes.push({ t: sinceAr(x.waiting.days) });
  if (x.turn === 'rated' && x.sponsor_state && x.initiative_stage === 'sponsor') notes.push({ t: domainBadgeAr('sponsor', SPONSOR_STATE_AR[x.sponsor_state]), bad: x.sponsor_state === 'expired' });
  if (x.sponsor_state === 'expired' && x.initiative_stage !== 'sponsor') notes.push({ t: domainBadgeAr('sponsor', SPONSOR_STATE_AR.expired), bad: true });
  if (x.tracking) notes.push({ t: domainBadgeAr('tracking', x.tracking.health_title), bad: x.tracking.health === 'red' });
  if (x.mail_skipped) notes.push({ t: domainBadgeAr('mail', 'لم يصل'), bad: true });
  return { main, notes: notes.filter((n) => n.t) };
}

/** @param {{ rows: any[], groups?: any[]|null, busy?: boolean, onRow: (id: string) => void, picking?: boolean, picked: (id: string) => boolean, locked?: boolean, lockedAr?: string, onPick?: Function, titleOf: (x: any) => any, doc: (x: any) => any }} p */
export function CapRows({ rows, groups, busy, onRow, picking, picked, locked, lockedAr, onPick, titleOf, doc }) {
  return (
    <ul className="stg-rows cap-rows" role="list" aria-label="المبادرات" aria-busy={busy || undefined} data-testid="cap-rows">
      {rows.map((x, i) => {
        const big = bigOf(x), st = stateOf(x);
        const head = groups && x.group_key !== undefined && (i === 0 || rows[i - 1].group_key !== x.group_key) ? groups.find((g) => g.key === x.group_key) : null;
        return (
          <React.Fragment key={x.participant_id}>
            {head && <li className="cap-group" data-group={x.group_key}><h2>{head.label}</h2><span className="stg-m">{countAr(head.count, 'مبادرة واحدة', 'مبادرتان', 'مبادرات', 'مبادرة')}</span></li>}
            <li data-row={x.participant_id} tabIndex={-1} className={picking ? 'has-pick' : undefined}>
              {picking && <label className="cap-pick" title={locked ? lockedAr : undefined}><input type="checkbox" data-testid="bulk-pick" aria-label={`تحديد ${x.full_name || x.initiative || ''}`.trim()} checked={picked(x.participant_id)} disabled={locked} onChange={() => onPick(x.participant_id)} /></label>}
              <p className={`cap-big${big?.late ? ' is-late' : ''}${big?.word ? ' is-word' : ''}`}>{big && <><b><bdi dir={big.word ? undefined : 'ltr'}>{big.n}</bdi></b> <span>{big.unit}</span></>}</p>
              <div className="stg-n"><button type="button" className="stg-open" onClick={() => onRow(x.participant_id)}>{titleOf(x)}</button><small>{[x.full_name, x.organization].filter(Boolean).join('، ')}</small></div>
              <p className="cap-state">{st.main}{st.notes.length > 0 && <small>{st.notes.map((n, k) => <React.Fragment key={n.t}>{k > 0 && '، '}<span className={n.bad ? 'stg-late' : undefined}>{n.t}</span></React.Fragment>)}</small>}</p>
              <div className="cap-doc">{doc(x)}</div>
            </li>
          </React.Fragment>
        );
      })}
    </ul>
  );
}
