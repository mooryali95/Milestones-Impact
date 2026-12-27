// ════════════════════════════════════════════════════════════════
// تبويب «الرعاية» في ملف الجهة: القيمة وكشف الحساب، ثم قائمة واحدة لمن سجّل بحال رعايته وقيمته
// ════════════════════════════════════════════════════════════════
// بشكل اعتمده المالك في 2026-12-27. القيمة من admin.org-finance (مثبّتة لكل مشارك لحظة ربطه، فتغيير سعر الجهة لا يعيد كتابتها،
// ومن تجاوز المقاعد يُربط ويُعلَّم «فوق المقاعد»)، وحال الرعاية من سجل admin.org. القائمة تجمعهما برقم المشارك (mergeSponsor)،
// فإن تعذر أحد الردين تظهر بما وصل ويُقال ما ينقص.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { date, L, VIA } from '../leaders.js';
import { statusAr } from '../people-line.js';
import ExportButton from '../ExportButton.jsx';
import FilterBar, { useFilters } from '../FilterBar.jsx';
import { applyFilters, presetCounts, sortRows } from '../filters.js';
import { LoadError, NoMatch, Spinner } from '../ui.jsx';
import { Icon } from '../nav-icons.jsx';
import { readQuery } from '../route.js';
import { exceptionAr, exceptionKindsText, mergeSponsor, pendingFirst, personLine, REGISTER_VIEWS, rowStatusAr } from '../org-sponsor-view.js';

// العملة من الخادم: عملة التثبيت لقيم الجهة، لا رمز ثابت
const amount = (c) => (c / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });
const moneyIn = (currency) => (c) => (c == null ? '' : `${amount(c)} ${currency || 'USD'}`);

/** رد القيمة: يُقرأ عند الفتح ومع كل قراءة جديدة للجهة (قرار رعاية يغيّرهما معًا). وتعذّر الإعادة يُبقي آخر ما وصل ويقوله */
export function useOrgFinance(id, on, stamp) {
  const [d, setD] = useState(null);
  // آخر قراءة وحدها تُكتب: رد سابق متأخر لا يعيد قيمة ما قبل القرار
  const turn = useRef(0);
  const load = useCallback(async () => {
    const mine = ++turn.current;
    const r = await L('admin.org-finance', { id });
    if (mine !== turn.current) return;
    setD((was) => (r?.success || !was?.success ? r || { success: false } : { ...was, stale: r?.message || true }));
  }, [id]);
  useEffect(() => { if (on) load(); }, [load, on, stamp]);
  return [d, load];
}

function Money({ cents, currency, label, none }) {
  return <div>{cents == null ? <p className="os-none">{none}</p> : <p className="os-sum"><b dir="ltr">{amount(cents)} <i>{currency}</i></b></p>}<p className="stg-m">{label}</p></div>;
}

export default function OrgFinance({ d, onRetry }) {
  if (!d) return <section className="os-money-wait"><Spinner /></section>;
  if (!d.success) return <section><LoadError message={d.message} onRetry={onRetry} /></section>;
  const o = d.org || {}, k = d.kpis, currency = d.currency || 'USD', rows = d.rows || [];
  if (!k) return <section><LoadError message="لم تصل أرقام القيمة" onRetry={onRetry} /></section>;
  const f = k.funnel;
  const own = o.contract_cents != null;
  const price = own ? o.contract_cents : d.list_cents;
  const statementCols = [
    { key: 'name', label: 'المشارك', width: 26, get: (r) => r.full_name }, { key: 'email', label: 'البريد', width: 30, get: (r) => r.email },
    { key: 'joined', label: 'تاريخ الانضمام', width: 16, get: (r) => date(r.joined) }, { key: 'via', label: 'طريقة الربط', width: 18, get: (r) => VIA[r.via] || r.via },
    { key: 'value', label: `القيمة (${currency})`, width: 14, get: (r) => (r.value_cents == null ? '' : r.value_cents / 100) },
    { key: 'status', label: 'الحالة', width: 18, get: statusAr }, { key: 'cert', label: 'شهادة', width: 8, get: (r) => !!r.certified },
    { key: 'over', label: 'فوق المقاعد', width: 12, get: (r) => !!r.over_seats },
  ];
  // المرحلة التي لم يصل عددها لا تُذكر
  const steps = f?.registered ? [f.assessed != null && `أنهى القياس ${f.assessed} من ${f.registered}`, f.journey != null && `في الرحلة ${f.journey}`, f.certified != null && `أكمل بشهادة ${f.certified}`].filter(Boolean) : [];
  const line = f?.registered === 0 ? 'لا مشاركين بعد' : steps.join('، و') || 'لم تصل أعداد التقدم';
  // المتوسط يُذكر حين يختلف عن السعر المعروض، فلا رقم مرتين
  const mean = k.per_participant != null && k.per_participant !== price ? [`متوسط القيمة للمشارك `, <bdi key="v" dir="ltr">{amount(k.per_participant)} {currency}</bdi>] : '';
  return (
    <section aria-label="العقد والقيمة">
      {d.stale && <LoadError stale message={typeof d.stale === 'string' ? d.stale : ''} onRetry={onRetry} />}
      <div className="os-money">
        <Money cents={k.value_cents} currency={currency} label={`القيمة المغطاة${o.show_value === false ? '، مخفية عن المشاركين' : ''}`} none="لم تصل" />
        <Money cents={price} currency={currency} label={own ? 'سعر المشارك في العقد' : 'السعر المعلن للمشارك'} none="لم يصل" />
        <Money cents={k.per_certified} currency={currency} label="لكل من أكمل بشهادة" none={k.certified === 0 ? 'لا شهادة بعد' : 'لم تصل'} />
      </div>
      <div className="os-line">
        <p>{line}{k.over > 0 && <span className="stg-late">، والمسجلون فوق عدد المقاعد {k.over}</span>}{mean && <span className="stg-m">{mean}</span>}</p>
        <ExportButton scope="org-statement" className="stg-act" label="كشف حساب Excel" meta={{ kind: 'FIN', title: `كشف حساب ${o.name || ''}`.trim(), for: o.name, sheet: 'كشف الحساب', file: 'Statement', code: o.invite_code }} columns={statementCols} all={rows} noun="مشارك" />
      </div>
    </section>
  );
}

// ── سجل الرعاية ──
const SORTS = {
  name: (x) => x.full_name, joined: (x) => x.reg?.created_at || x.fin?.joined || '', status: (x) => (x.reg ? rowStatusAr(x.reg) : ''), kind: (x) => x.reg?.exception_kind || '',
  by: (x) => x.reg?.approved_by || '', at: (x) => x.reg?.decided_at || '', value: (x) => x.fin?.value_cents ?? null,
};
const SORT_AR = [['', 'المعلّق أولًا'], ['-joined', 'الأحدث تسجيلًا'], ['joined', 'الأقدم تسجيلًا'], ['name', 'بالاسم'], ['-value', 'الأعلى قيمة'], ['status', 'بحال الرعاية'], ['kind', 'بنوع الاستثناء'], ['by', 'بمن اعتمد'], ['-at', 'أحدث قرار'], ['at', 'أقدم قرار']];
export const REGISTER_COLS = [
  { key: 'name', label: 'الاسم', width: 26, get: (r) => r.full_name },
  { key: 'joined', label: 'تاريخ التسجيل', width: 16, get: (r) => date(r.created_at) },
  { key: 'status', label: 'الحالة', width: 20, get: (r) => rowStatusAr(r) },
  { key: 'kind', label: 'نوع الاستثناء', width: 22, get: (r) => exceptionAr(r) },
  { key: 'by', label: 'اعتمده', width: 24, get: (r) => r.approved_by || '' },
  { key: 'reason', label: 'السبب', width: 30, get: (r) => r.reason || '' },
  { key: 'at', label: 'تاريخ القرار', width: 16, get: (r) => date(r.decided_at) },
];
const CAP = 8;
const catFromUrl = () => { const c = new URLSearchParams(readQuery()).get('cat'); return REGISTER_VIEWS.some((v) => v.key === c) ? c : ''; };

function Person({ x, currency, finMissing, onPerson, open, onToggle }) {
  const { reg: r, fin: f } = x, s = personLine(x), money = moneyIn(currency)(f?.value_cents);
  const more = [
    ['تاريخ التسجيل', date(r?.created_at)], ['تاريخ الانضمام', date(f?.joined)], ['طريقة الربط', f && (VIA[f.via] || VIA.none)],
    ['القيمة', f ? (money ? <bdi dir="ltr">{money}</bdi> : 'لا قيمة مثبّتة') : finMissing && 'لم تصل'],
    ['حاله في البرنامج', statusAr(f || r || {})], ['الشهادة', f?.certified && 'صدرت'], ['المقعد', f?.over_seats && 'فوق مقاعد العقد'],
    ['نوع الاستثناء', r?.exception_kind && <>{exceptionAr({ ...r, derived: false })}{r.derived && <small>محسوب من تاريخه ومدة العقد، فقد ثُبّت قبل وسم الاستثناء</small>}</>],
    ['اعتمده', r?.approved_by && <bdi>{r.approved_by}</bdi>], ['السبب', r?.reason], ['تاريخ القرار', date(r?.decided_at)],
  ].filter(([, v]) => v);
  const id = `os-d-${x.id}`;
  return (
    <li>
      <div className="os-who"><button type="button" onClick={() => onPerson?.(x.id)}>{x.full_name || 'بلا اسم'}</button>{s.sub && <small>{s.sub}</small>}</div>
      <p className={`os-st${s.late ? ' is-wait' : ''}`}><span>{s.status}</span>{s.note && <small>{s.note}</small>}</p>
      <p className="os-val" dir="ltr">{money}</p>
      <button type="button" className="os-tog" aria-expanded={open} aria-controls={open ? id : undefined} aria-label={`تفاصيل رعاية ${x.full_name || 'المشارك'}`} onClick={onToggle}><Icon name="chevron" /></button>
      {open && <dl id={id} className="os-more">{more.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
    </li>
  );
}

/** d: سجل الرعاية من admin.org، وfin: رد القيمة (null وهو يُقرأ) */
export function SponsorRegister({ o, d, fin = null, onPerson }) {
  const cat = catFromUrl();
  const [f, setF, clearF, replaceF] = useFilters(['q', 'view', 'sort'], cat ? { view: cat } : {}, { url: false });
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState(null);
  const list = useRef(null);
  const reg = Array.isArray(d?.rows) ? d.rows : null;
  const money = fin?.success && Array.isArray(fin.rows) ? fin.rows : null;
  const people = useMemo(() => mergeSponsor(reg, money), [reg, money]);
  const counts = useMemo(() => presetCounts(people, REGISTER_VIEWS), [people]);
  const views = REGISTER_VIEWS.filter((v) => counts[v.key] || f.view === v.key);
  const rows = useMemo(() => {
    const hit = applyFilters(people, { presets: REGISTER_VIEWS, text: (x) => [x.full_name, x.reg?.approved_by, x.reg?.reason].join(' ') }, f);
    return f.sort ? sortRows(hit, SORTS, f.sort) : pendingFirst(hit);
  }, [people, f]);
  const shown = all || rows.length <= CAP + 2 ? rows : rows.slice(0, CAP);
  const rest = rows.length - shown.length;
  const showAll = () => { setAll(true); requestAnimationFrame(() => list.current?.children[CAP]?.querySelector('button')?.focus()); };
  const finMissing = !!fin && !money;
  const kinds = f.view === 'exception' ? exceptionKindsText(d?.summary) : '';
  return (
    <section className="os-reg" id="org-sponsor-register" aria-labelledby="os-reg-h">
      <div className="stg-h">
        <h2 id="os-reg-h">سجل الرعاية</h2>
        {reg && <ExportButton scope="org-sponsor" className="stg-act" label="تصدير السجل" meta={{ kind: 'ORG', title: `سجل رعاية ${o.name}`, subtitle: 'برنامج القادة', for: o.name, sheet: 'سجل الرعاية', file: 'Sponsorship', code: o.invite_code }}
          columns={REGISTER_COLS} all={reg} filtered={rows.map((x) => x.reg).filter(Boolean)} noun="مشارك" />}
      </div>
      {!reg && <p className="stg-late" role="status">تعذّر قراءة سجل الرعاية الآن{people.length ? '، فالقائمة بالقيمة وحدها' : ''}</p>}
      {reg && finMissing && <p className="stg-late" role="status">لم تصل القيمة ولا طريقة الربط، فالقائمة بحال الرعاية وحدها</p>}
      {people.length > 0 ? (<>
        <FilterBar scope="org-sponsor" calm state={f} set={(p) => { setOpen(null); setF(p); }} clear={clearF} replace={(s) => replaceF({ ...s, view: s.view || s.cat || '', cat: undefined })} fields={[]} presets={views} counts={counts}
          actions={<select className={`filter-select${f.sort ? ' on' : ''}`} aria-label="الترتيب" value={f.sort || ''} onChange={(e) => setF({ sort: e.target.value })}>{SORT_AR.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}
          shown={rows.length} total={people.length} noun="مشارك" placeholder="ابحث بالاسم أو السبب" />
        {kinds && <p className="stg-m os-kinds">{kinds}</p>}
        {rows.length > 0 ? <ul className="os-ppl" ref={list} role="list" aria-label="المشاركون برعاية الجهة">{shown.map((x) => (
          <Person key={x.id} x={x} currency={fin?.currency} finMissing={finMissing} onPerson={onPerson} open={open === x.id} onToggle={() => setOpen(open === x.id ? null : x.id)} />
        ))}</ul> : <NoMatch what="مشاركين" />}
        {rest > 0 && <button type="button" className="stg-act" onClick={showAll}>اعرض الباقين ({rest})</button>}
      </>) : reg && <p className="stg-m">لا مشاركين في هذه الجهة بعد. يظهرون هنا حين يسجّلون برابطها أو برمز رعاية.</p>}
    </section>
  );
}
