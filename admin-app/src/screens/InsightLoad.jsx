// ════════════════════════════════════════════════════════════════
// حِمل الخبراء: سطر لكل خبير، وشريط يقابل خط طاقته الأسبوعية
// ════════════════════════════════════════════════════════════════
// الحِمل من الخادم (expertLoad): الطلبات القائمة والجلسات القادمة مقابل الساعات الأسبوعية. لا حساب هنا.
import React from 'react';
import ExportButton from '../ExportButton.jsx';
import FilterBar, { useFilters } from '../FilterBar.jsx';
import { applyFilters, sortRows } from '../filters.js';
import { NoMatch } from '../ui.jsx';
import { hoursAr } from '../expert-rows.js';
import { demandAr, loadWidth, servesAr } from '../insight-view.js';
import { LOAD_AR } from '../../../supabase/functions/leaders-api/insight.js';
import { EXPERT_ROLE_AR } from '../../../supabase/functions/leaders-api/labels.js';

const rolesOf = (e) => (e.roles || []).map((r) => EXPERT_ROLE_AR[r]?.[0]).filter(Boolean);
const FIELDS = [
  { key: 'state', label: 'الأحمال', near: 'كل الأحمال', aria: 'الحِمل', get: (e) => e.state, options: Object.entries(LOAD_AR) },
  { key: 'role', label: 'الأدوار', near: 'كل الأدوار', aria: 'الدور', get: (e) => e.roles, options: Object.entries(EXPERT_ROLE_AR).map(([k, [l]]) => [k, l]) },
];
const SORTS = { name: (e) => e.name, hours: (e) => e.hours, requests: (e) => e.requests, upcoming: (e) => e.upcoming, people: (e) => e.people, share: (e) => e.share };
const SORT_LIST = [['', 'الترتيب: الأعلى حِملًا'], ['share', 'الأقل حِملًا'], ['name', 'الاسم'], ['-name', 'الاسم، عكسي'], ['-requests', 'الأكثر طلبات'], ['requests', 'الأقل طلبات'],
  ['-upcoming', 'الأكثر جلسات'], ['upcoming', 'الأقل جلسات'], ['-people', 'الأكثر مشاركين'], ['people', 'الأقل مشاركين'], ['-hours', 'الأكثر ساعات'], ['hours', 'الأقل ساعات']];
const COLS = [
  { key: 'name', label: 'الخبير', width: 26, get: (e) => e.name }, { key: 'title', label: 'المسمى', width: 26, get: (e) => e.title }, { key: 'roles', label: 'الأدوار', width: 24, get: rolesOf },
  { key: 'hours', label: 'ساعات أسبوعيًا', width: 14, get: (e) => e.hours }, { key: 'requests', label: 'طلبات قائمة', width: 12, get: (e) => e.requests },
  { key: 'upcoming', label: 'جلسات قادمة', width: 12, get: (e) => e.upcoming }, { key: 'people', label: 'مشاركون يخدمهم', width: 14, get: (e) => e.people },
  { key: 'share', label: 'الحِمل %', width: 10, get: (e) => e.share }, { key: 'state', label: 'الحالة', width: 16, get: (e) => LOAD_AR[e.state] },
];

/** تصفية الحِمل. تُقرأ في الشاشة لأن فعل المشهد («اعرض من لديه متسع») يكتب فيها */
export function useLoadFilters() {
  const [f, setF, clearF, replaceF] = useFilters(['q', 'state', 'role', 'sort'], {}, { scope: 'insight-load', url: false });
  return { f, setF, clearF, replaceF, onlyFree: f.state === 'free' && !f.q && !f.role, free: (on) => replaceF({ q: '', role: '', state: on ? 'free' : '', sort: f.sort }) };
}

export default function InsightLoad({ experts, flt, onExpert }) {
  const { f, setF, clearF, replaceF } = flt;
  const rows = sortRows(applyFilters(experts, { fields: FIELDS, text: (e) => [e.name, e.title].join(' ') }, f), SORTS, f.sort);
  // «لا خبراء نشطون» جملة المشهد فوقه
  if (!experts.length) return <p className="stg-m">يظهر هنا حِمل كل خبير معتمد: طلباته القائمة وجلساته القادمة مقابل ساعاته الأسبوعية.</p>;
  return (
    <>
      <div className="ins-tools">
        <FilterBar calm inline={['state', 'role', 'sort']} scope="insight-load" state={f} set={setF} clear={clearF} replace={replaceF} fields={FIELDS} sorts={SORT_LIST} shown={rows.length} total={experts.length} noun="خبير" placeholder="ابحث بالاسم أو المسمى"
          actions={<ExportButton scope="insight-load" className="stg-act" meta={{ kind: 'LOD', title: 'حِمل الخبراء', sheet: 'الحِمل', file: 'Expert-Load' }} columns={COLS} all={experts} filtered={rows} noun="خبير" />} />
      </div>
      {!rows.length ? <NoMatch what="خبراء" /> : (
        <>
          <p className="ins-axis" aria-hidden="true"><span>طاقته الأسبوعية</span></p>
          <ul className="stg-rows ins-load">
            {rows.map((e) => {
              const roles = rolesOf(e).join('، ');
              return (
                <li key={e.id}>
                  <p className="stg-n"><button type="button" className="stg-open" onClick={() => onExpert(e.id)}>{e.name}</button>{e.title && <small>{e.title}</small>}{roles && <small>{roles}</small>}</p>
                  <p>{demandAr(e)}<small>{servesAr(e.people)}</small></p>
                  {e.share == null ? <span className="ins-cap is-off" /> : <span className="ins-cap" role="img" aria-label={`الحِمل ${e.share}٪ من طاقته`} style={{ '--v': loadWidth(e.share) }}><i data-s={e.state} /></span>}
                  <p className="ins-state" data-s={e.state}>{e.share != null && <><b>{e.share}٪</b> </>}<span>{LOAD_AR[e.state]}</span>{e.hours > 0 ? <small>{hoursAr(e.hours)} أسبوعيًا</small> : e.state !== 'none' && <small>{LOAD_AR.none}</small>}</p>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <details className="ins-how"><summary>كيف يُحسب الحِمل؟</summary><p>الطلبات القائمة والجلسات القادمة مقابل ساعات الخبير الأسبوعية، وهو العدّ نفسه الذي يرتّب ترشيح الخبير عند الإسناد.</p></details>
    </>
  );
}
