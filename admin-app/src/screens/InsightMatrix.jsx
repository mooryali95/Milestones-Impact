// ════════════════════════════════════════════════════════════════
// جدول المراحل تحت المجرى: صف لكل جهة أو دفعة، وعمود لكل محطة، والخانة رابط إلى أصحابها
// ════════════════════════════════════════════════════════════════
// أعمدته أعمدة المجرى نفسها (insight.css)، فإجمالي كل عمود هو فرعه فوقه. وعلى الهاتف كل صف أسطر بأسماء محطاته، والترتيب قائمة.
import React from 'react';
import ExportButton from '../ExportButton.jsx';
import { SortTh, useFilters } from '../FilterBar.jsx';
import { nextSort, sortRows } from '../filters.js';
import { cohortStateAr } from '../methodology.js';
import { peopleAr } from '../team.js';
import { PIPELINE, PIPELINE_AR } from '../../../supabase/functions/leaders-api/insight.js';
import { STOP_AR, toneOf } from '../insight-view.js';

// من ينتظر فوق أعمدة مراحله: مجموعات متتالية من ترتيب الخط نفسه
const GROUP_AR = { stuck: 'ينتظر المشارك', wait: 'ينتظر الإدارة' };
const HEAD_GROUPS = PIPELINE.reduce((out, k) => { const t = toneOf(k), g = GROUP_AR[t] || '', last = out.at(-1); if (last?.g === g) last.n += 1; else out.push({ g, t, n: 1 }); return out; }, []);
const SORTS = { name: (g) => g.name, total: (g) => g.total, approved: (g) => g.approved_pct, active: (g) => g.active_pct, ...Object.fromEntries(PIPELINE.map((k) => [k, (g) => g.stages[k]])) };
const RATES = [['approved', 'اعتُمد مسارهم', 'approved_pct'], ['active', 'نشطون هذا الأسبوع', 'active_pct']];
// قائمة الهاتف: كل ما يُرتب به من رؤوس الأعمدة، والأكثر أولًا، ومعه الأقل
const sortList = (noun) => [['', 'الأكثر مشاركين'], ['total', 'الأقل مشاركين'], ['name', `اسم ${noun}`], ['-name', `اسم ${noun}، عكسي`],
  ...[...PIPELINE.map((k) => [k, STOP_AR[k]]), ...RATES].flatMap(([k, l]) => [[`-${k}`, `${l}: الأكثر`], [k, `${l}: الأقل`]])];

/** صفوف الجدول: المجموعة المختارة وحدها، وإلا كلها */
export const pipelineRows = (groups, only) => (only ? groups.filter((g) => g.key === only) : groups);

const exportCols = (noun) => [
  { key: 'name', label: noun, width: 28, get: (g) => g.name }, { key: 'total', label: 'المشاركون', width: 12, get: (g) => g.total },
  ...PIPELINE.map((k) => ({ key: k, label: PIPELINE_AR[k], width: 16, get: (g) => g.stages[k] })),
  { key: 'approved', label: 'اعتُمد مسارهم %', width: 14, get: (g) => g.approved_pct }, { key: 'completed', label: 'أتمّوا %', width: 10, get: (g) => g.completed_pct },
  { key: 'active', label: 'نشطون هذا الأسبوع %', width: 16, get: (g) => g.active_pct },
];

// رأس العمود الأول رأسان في خانة واحدة (الاسم والعدد)، فلكل منهما زره واتجاهه منطوق فيه
function SortBtn({ on, dir, onClick, children }) {
  return <button type="button" className={`th-sort ${on ? dir : 'none'}`} title="افرز بهذا العمود" onClick={onClick}>{children}{on && <><span className="th-sort-ico" aria-hidden="true">{dir === 'ascending' ? '▲' : '▼'}</span><span className="sr-only">{dir === 'ascending' ? '، تصاعدي' : '، تنازلي'}</span></>}</button>;
}

export default function InsightMatrix({ data, group, noun, only = null, listHref }) {
  const [f, setF] = useFilters(['sort'], {}, { scope: `insight-${group}`, url: false });
  const rows = sortRows(pipelineRows(data.groups, only), SORTS, f.sort);
  // ترتيب الخادم هو الأكثر مشاركين، فيُقال على رأس «العدد» ولو لم يُختر
  const byTotal = !f.sort || /^-?total$/.test(f.sort), byName = /^-?name$/.test(f.sort);
  const sorts = sortList(noun);
  return (
    <>
      <div className="ins-top">
        <p className="stg-m">اضغط أي رقم لترى أصحابه</p>
        {!only && <span className="dy-sel ins-sort"><select aria-label="الترتيب" value={f.sort === '-total' ? '' : f.sort} onChange={(e) => setF({ sort: e.target.value })}>{sorts.map(([k, l]) => <option key={k} value={k}>{k ? l : `الترتيب: ${l}`}</option>)}</select></span>}
        <ExportButton scope={`insight-${group}`} className="stg-act" meta={{ kind: 'INS', title: `أين توقف المشاركون ${group === 'org' ? 'بالجهة' : 'بالدفعة'}`, sheet: 'المراحل', file: group === 'org' ? 'Pipeline-Orgs' : 'Pipeline-Cohorts' }} columns={exportCols(noun)} all={data.groups} noun={noun} />
      </div>
      {/* الأدوار مكتوبة: على الهاتف يتحول الصف إلى شبكة أسطر، فلا يسقط الجدول من قارئ الشاشة */}
      <div className="table-wrap"><table className="ins-mx" role="table" aria-label={`أين توقف المشاركون ${group === 'org' ? 'بالجهة' : 'بالدفعة'}`}>
        <colgroup><col className="ins-c1" />{PIPELINE.map((k) => <col key={k} className="ins-cn" />)}<col className="ins-cp" /><col className="ins-cq" /></colgroup>
        <thead role="rowgroup">
          <tr role="row" className="ins-heads"><td />{HEAD_GROUPS.map(({ g, t, n }) => (g ? <th key={t} role="columnheader" scope="colgroup" colSpan={n} data-t={t}>{g}</th> : <td key={t} colSpan={n} />))}<td colSpan={2} /></tr>
          <tr role="row">
            <th role="columnheader" scope="col" aria-sort={byTotal || byName ? (/^(-total|-name|)$/.test(f.sort) ? 'descending' : 'ascending') : 'none'}>
              <div>
                <SortBtn on={byName} dir={f.sort === '-name' ? 'descending' : 'ascending'} onClick={() => setF({ sort: nextSort(f.sort, 'name') })}>{noun}</SortBtn>
                <SortBtn on={byTotal} dir={f.sort === 'total' ? 'ascending' : 'descending'} onClick={() => setF({ sort: byTotal && f.sort !== 'total' ? 'total' : '' })}>العدد</SortBtn>
              </div>
            </th>
            {PIPELINE.map((k) => <SortTh key={k} k={k} state={f} set={setF} role="columnheader" data-t={toneOf(k)}>{STOP_AR[k]}</SortTh>)}
            {RATES.map(([k, l]) => <SortTh key={k} k={k} state={f} set={setF} role="columnheader">{l}</SortTh>)}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {rows.map((g) => {
            const about = [g.status && cohortStateAr(g), g.org].filter(Boolean).join('، ');
            return (
              <tr role="row" key={g.key}>
                <th role="rowheader" scope="row" className="stg-n"><a href={listHref(g.key)}>{g.name}</a><small>{peopleAr(g.total)}</small>{about && <small>{about}</small>}</th>
                {PIPELINE.map((k) => (
                  <td role="cell" key={k} data-t={toneOf(k)} data-k={k} data-l={STOP_AR[k]} className={g.stages[k] ? undefined : 'is-zero'}>
                    {g.stages[k] ? <a className="ins-cell" href={listHref(g.key, k)} title={`${PIPELINE_AR[k]}، ${g.name}`}>{g.stages[k]}</a> : <span className="sr-only">0</span>}
                  </td>
                ))}
                {RATES.map(([k, l, v]) => <td role="cell" key={k} data-l={l}>{g[v]}٪</td>)}
              </tr>
            );
          })}
        </tbody>
      </table></div>
    </>
  );
}
