// شريط الفلترة الموحّد: بحث، وعروض سريعة بعدّاداتها، وحقول، ورقائق للفلاتر المفعّلة،
// وعروض محفوظة باسم. المنطق في filters.js، والحالة في عنوان الصفحة عبر useFilters.
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { activeChips, decodeState, deleteView, encodeState, firstNonEmpty, isFiltered, loadViews, ltrDigits, nextSort, PERIODS, recallState, rememberState, saveView, splitPresets, startWith } from './filters.js';
import { Icon } from './nav-icons.jsx';
import { pathOf, readQuery, writeQuery } from './route.js';
import { useUI } from './ui.jsx';
import { countAr } from '../../supabase/functions/leaders-api/labels.js';

// معدودات القوائم بصيغها الأربع. ما ليس هنا يبقى كما أرسلته الشاشة (بعضها يرسل المعدود مضبوطًا)
const NOUNS = {
  'خبير': ['خبير واحد', 'خبيران', 'خبراء', 'خبيرًا'], 'شهادة': ['شهادة واحدة', 'شهادتان', 'شهادات', 'شهادة'],
  'طلب': ['طلب واحد', 'طلبان', 'طلبات', 'طلبًا'], 'عضو': ['عضو واحد', 'عضوان', 'أعضاء', 'عضوًا'],
  'مشارك': ['مشارك واحد', 'مشاركان', 'مشاركين', 'مشاركًا'], 'وثيقة': ['وثيقة واحدة', 'وثيقتان', 'وثائق', 'وثيقة'],
  'مبادرة': ['مبادرة واحدة', 'مبادرتان', 'مبادرات', 'مبادرة'], 'عملية': ['عملية واحدة', 'عمليتان', 'عمليات', 'عملية'],
  'حق': ['حق واحد', 'حقان', 'حقوق', 'حقًا'], 'إسناد': ['إسناد واحد', 'إسنادان', 'إسنادات', 'إسنادًا'],
  'تسجيل': ['تسجيل واحد', 'تسجيلان', 'تسجيلات', 'تسجيلًا'], 'حدث': ['حدث واحد', 'حدثان', 'أحداث', 'حدثًا'],
  'صف': ['صف واحد', 'صفان', 'صفوف', 'صفًا'], 'عمل': ['عمل واحد', 'عملان', 'أعمال', 'عملًا'], 'إجابة': ['إجابة واحدة', 'إجابتان', 'إجابات', 'إجابة'],
};
/** «4 خبراء» و«22 طلبًا»، وبعد «من» يبقى الرقم ظاهرًا (الاسم مجرور): «1 من 2 خبير» */
export const listCount = (n, noun, after = false) => (NOUNS[noun] && !(after && n < 3) ? countAr(n, ...NOUNS[noun]) : `${n} ${noun}`);

// حالة الفلاتر لشاشة واحدة، مقروءة من العنوان ومكتوبة إليه.
// scope: تبقى الفلاتر عند العودة للشاشة. defaults: ما تبدأ به أول مرة. url=false لقائمة داخل صفحة لها عنوانها.
// autoView: { presets, counts } (المرحلة 15): إن لم يأت العرض من الرابط ولا من التنقل ولا مما تُرك ولا من اختيار صريح،
// اختارت firstNonEmpty أول عرض غير فارغ بدل الافتراضي الفارغ، مرة واحدة بعد تحميل العدادات. العرض الآلي لا يُكتب
// في الرابط ولا يُحفظ للعودة، فيبقى أي رابط صريح ثابتًا. العنصر الخامس auto = { from, to } حين اختير غير الافتراضي.
// safe: ما يعيده «امسح الكل» إلى قيمته لا إلى الفراغ (المدفوعات: الحقيقية وحدها، فلا تختلط بها التجريبية)
// hold: الشاشة تعرض صفحة واحدة الآن (صفحة المبادرة وسياق قائمتها في الرابط)، فلا تكتب الفلاتر فوق سؤال الرابط ولا تقرؤه
export function useFilters(keys, initial = {}, { scope = '', defaults = {}, url = true, autoView = null, hold = false, safe = null } = {}) {
  const [start] = useState(() => startWith(keys, { fromUrl: url && !hold ? readQuery() : '', initial, kept: scope ? recallState(scope) : null, defaults }));
  const [state, setState] = useState(start.state);
  const [auto, setAuto] = useState(() => (autoView && start.viewIsAuto ? { from: start.state.view || '', to: null } : null));
  const isAuto = !!auto && state.view === (auto.to ?? auto.from);
  useEffect(() => {
    const out = isAuto ? { ...state, view: '' } : state;
    if (url && !hold) writeQuery(encodeState(out));
    if (scope) { const { view, ...rest } = state; rememberState(scope, isAuto ? rest : state); } // eslint-disable-line no-unused-vars
  }, [state, isAuto, hold]); // eslint-disable-line
  // مغادرة الشاشة تُفرغ الفلاتر من العنوان
  // الشاشة التالية تصل بسؤالها في العنوان (?new=، ?view=): لا يمحوه خروج هذه، وتمحو ما كتبته على عنوانها وحده
  const home = useRef(pathOf());
  useEffect(() => () => { if (url && pathOf() === home.current) writeQuery(''); }, []); // eslint-disable-line
  // العنوان تغيّر والشاشة مفتوحة (اسم الصفحة في القائمة، أو رابط، أو رجوع المتصفح): الفلاتر منه، فلا يعرض الرابط غير ما في الشاشة.
  // كتابتنا نحن (writeQuery) لا تُطلق hashchange. وسؤال فيه ما ليس من الفلاتر (?new=) لصاحبه، فلا يُقرأ هنا
  const live = useRef(null);
  useLayoutEffect(() => { live.current = { hold, now: encodeState(isAuto ? { ...state, view: '' } : state) }; });
  useEffect(() => {
    if (!url) return undefined;
    const on = () => {
      const qs = readQuery();
      if (live.current.hold || pathOf() !== home.current || [...new URLSearchParams(qs).keys()].some((k) => !keys.includes(k))) return;
      if (encodeState(decodeState(qs, keys)) === live.current.now) return;
      const next = startWith(keys, { fromUrl: qs, defaults });
      setAuto(autoView && next.viewIsAuto ? { from: next.state.view || '', to: null } : null);
      setState(next.state);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []); // eslint-disable-line
  const pick = autoView && auto && auto.to === null ? firstNonEmpty(autoView.presets, autoView.counts, auto.from) : null;
  useEffect(() => {
    if (pick === null) return;
    setAuto((a) => (a ? { ...a, to: pick } : a));
    setState((s) => (s.view === pick ? s : { ...s, view: pick }));
  }, [pick]);
  // أي اختيار صريح للعرض (أو مسح أو عرض محفوظ) ينهي الاختيار الآلي
  const set = (patch) => { if ('view' in patch) setAuto(null); setState((s) => ({ ...s, ...patch })); };
  const clear = () => { setAuto(null); setState((s) => ({ ...decodeState('', keys), ...(safe || {}), ...(s.sort ? { sort: s.sort } : {}) })); };   // المسح للفلاتر، والفرز يبقى
  const replace = (next) => { setAuto(null); setState(next); };
  const picked = isAuto && auto.to !== null && auto.to !== auto.from ? { from: auto.from, to: auto.to } : null;
  return [state, set, clear, replace, picked];
}

// رأس عمود يُفرز به: نقرة تصاعدي، ثم تنازلي، ثم ترتيب الخادم. الحالة في state.sort فتُحفظ مع الفلاتر
export function SortTh({ k, state, set, children, ...rest }) {
  const dir = state.sort === k ? 'ascending' : state.sort === `-${k}` ? 'descending' : 'none';
  return (
    <th scope="col" aria-sort={dir} {...rest}>
      <button type="button" className={`th-sort ${dir}`} title="افرز بهذا العمود" onClick={() => set({ sort: nextSort(state.sort, k) })}>
        {children}<span className="th-sort-ico" aria-hidden="true">{dir === 'ascending' ? '▲' : dir === 'descending' ? '▼' : '↕'}</span>
      </button>
    </th>
  );
}

export default function FilterBar({ scope, state, set, clear, replace, fields = [], presets = [], counts = {}, shown, total, noun, placeholder, actions, capped, sorts, collapseZero = false, auto = null, autoNote = '', calm = false, inline = [], known = true, tools = null, quiet = [] }) {
  const ui = useUI();
  const [views, setViews] = useState(() => loadViews(scope));
  const [more, setMore] = useState(false);
  const [zeroOpen, setZeroOpen] = useState(false);
  const searchRef = useRef(null);
  const presetsRef = useRef(null);
  // collapseZero: العروض السريعة الصفرية غير المختارة تُطوى تحت «المزيد (n)» (splitPresets في filters.js)
  // calm (قائمة المشاركين بتصميمها الجديد): البحث وحده ظاهر، والقوائم خلف «تصفية»، والعروض تبويبات أولها «الكل»،
  // وما ليس أساسيًا منها (main) تحت «المزيد». الحالة والرابط والرقائق كما هي
  // known=false: القائمة لم تصل بعد أو تعذرت، فلا يُكتب صفر لما لا يُعرف
  const split = splitPresets(presets, counts, state.view || '', collapseZero && known);
  const side = calm ? split.shown.filter((p) => !p.main && p.key !== state.view) : [];
  const presetsShown = side.length ? split.shown.filter((p) => !side.includes(p)) : split.shown;
  const folded = [...side, ...split.folded];
  // quiet: حقول قيمتها ظاهرة في تبويبات الصفحة، فلا رقاقة لها ولا تُحسب «تصفية»
  const chips = activeChips(state, fields).filter((c) => !quiet.includes(c.key));
  // حقل { hidden: true } يُرشِّح ويظهر رقاقةً ويُحفظ في الرابط، ولا قائمة له هنا (تكتبه بطاقات FilterCards مثلًا)
  const visible = fields.filter((f) => !f.hidden);
  const filtered = isFiltered(Object.fromEntries(Object.entries(state).filter(([k]) => !quiet.includes(k))));
  // حين لا يبقى ما يُطوى يعود الطي إلى أصله، ولا يسقط التركيز إلى body إن كان على زر «المزيد»
  useEffect(() => {
    if (folded.length === 0 && zeroOpen) {
      const had = presetsRef.current && presetsRef.current.contains(document.activeElement);
      setZeroOpen(false);
      if (had || document.activeElement === document.body) presetsRef.current?.querySelector('button')?.focus();
    }
  }, [folded.length, zeroOpen]);
  // «امسح الكل» يختفي بعد المسح، فيعود التركيز إلى البحث (WCAG 2.4.3)
  const clearAll = () => { clear(); requestAnimationFrame(() => searchRef.current?.focus()); };

  const save = async () => {
    const name = await ui.prompt('اسم العرض المحفوظ', '', { ok: 'احفظ العرض' });
    if (name && name.trim()) setViews(saveView(scope, name.trim().slice(0, 40), state));
  };

  const pickOf = (f, cls = '', all = f.all || `كل ${f.label}`) => (
    <select key={f.key} className={`filter-select${state[f.key] && !quiet.includes(f.key) ? ' on' : ''}${cls}`} aria-label={f.aria || f.label} value={state[f.key] || ''} onChange={(e) => set({ [f.key]: e.target.value })}>
      <option value="">{all}</option>
      {(f.type === 'period' ? PERIODS : f.options || []).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );
  // inline (مع calm): حقول تظهر بجوار البحث على الحاسوب، وتبقى في لوحة «تصفية» على الهاتف وحده
  const near = calm ? visible.filter((f) => inline.includes(f.key)) : [];
  const picks = visible.slice(0, more || calm ? visible.length : 3).map((f) => pickOf(f, near.includes(f) ? ' is-near' : ''));
  // ترتيب محفوظ غير المعتاد يُعدّ مع التصفية، فلا يبقى خفيًا واللوحة مطوية
  const sorted = calm && sorts && state.sort ? 1 : 0;
  const sorter = sorts && (
    <select className={`filter-select${state.sort ? ' on' : ''}`} aria-label="الترتيب" value={state.sort || ''} onChange={(e) => set({ sort: e.target.value })}>
      {sorts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      {/* ترتيب اختير من رأس عمود وليس في القائمة: يُسمّى كما هو، فلا تقول «الأصلي» والقائمة مرتبة */}
      {state.sort && !sorts.some(([v]) => v === state.sort) && <option value={state.sort}>{`${sorts.find(([v]) => v.replace(/^-/, '') === state.sort.replace(/^-/, ''))?.[1] || 'ترتيب العمود'}، عكسي`}</option>}
    </select>
  );
  return (
    <div className={`flt${calm ? ' flt-calm' : ''}${calm && shown === total && !filtered && !views.length && !tools ? ' is-even' : ''}`} role="search">
      <div className="flt-row flt-head">
        <div className="search-wrap flt-search">
          {calm && <Icon name="search" />}
          <input ref={searchRef} className="search-input" type="search" aria-label="بحث" placeholder={placeholder || 'ابحث'} value={state.q || ''} {...ltrDigits(state.q)} onChange={(e) => set({ q: e.target.value })} />
        </div>
        {near.length > 0 && <div className="flt-near">{near.map((f) => pickOf(f, '', f.near || f.aria || f.label))}{inline.includes('sort') && sorter}</div>}
        {calm ? <button type="button" className="flt-more" aria-expanded={more} onClick={() => setMore(!more)}>{chips.length + sorted ? `تصفية (${chips.length + sorted})` : 'تصفية'}</button> : picks}
        {!calm && visible.length > 3 && <button type="button" className="flt-more" aria-expanded={more} onClick={() => setMore(!more)}>{more ? 'فلاتر أقل' : `+ ${visible.length - 3} فلاتر`}</button>}
        {!calm && sorter}
        {actions}
      </div>
      {calm && more && <div className="flt-row flt-panel" role="group" aria-label="تصفية وترتيب">{picks}{inline.includes('sort') ? <span className="is-near">{sorter}</span> : sorter}</div>}

      {presets.length > 0 && (
        <div ref={presetsRef} className="flt-row flt-presets" role="group" aria-label="عروض سريعة">
          {calm && <button type="button" className={`flt-preset${state.view ? '' : ' on'}`} aria-pressed={!state.view} onClick={() => set({ view: '' })}>الكل{known && <b>{counts[''] ?? total}</b>}</button>}
          {[...presetsShown, ...(zeroOpen ? folded : [])].map((p) => (
            <button key={p.key} type="button" className={`flt-preset${state.view === p.key ? ' on' : ''}${(counts[p.key] ?? 0) === 0 ? ' zero' : ''}`} aria-pressed={state.view === p.key}
              onClick={() => set({ view: state.view === p.key ? '' : p.key })}>
              {p.label}{known && <b>{counts[p.key] ?? 0}</b>}
            </button>
          ))}
          {folded.length > 0 && (
            <button type="button" className="flt-more flt-zero-more" aria-expanded={zeroOpen} onClick={() => setZeroOpen(!zeroOpen)}>
              {calm && zeroOpen ? 'أقل' : `المزيد (${folded.length})`}
            </button>
          )}
        </div>
      )}

      {/* اختيار العرض الآلي (useFilters autoView): سطر هادئ يعلن ما اختير عبر role=status */}
      <p className="flt-auto la-muted" role="status">{auto && (<>
          {autoNote || `لا شيء في «${presets.find((p) => p.key === auto.from)?.label || 'العرض الافتراضي'}» الآن`}، فيُعرض «{presets.find((p) => p.key === auto.to)?.label || 'الكل'}».
        </>)}</p>

      <div className="flt-row flt-status">
        <span className="la-muted" aria-live="polite">{!known ? '' : shown === total ? listCount(total, noun) : <><b>{shown}</b> من {listCount(total, noun, true)}</>}</span>
        {chips.map((c) => (
          <span key={c.key} className="flt-chip">{c.label}<button type="button" aria-label={`إزالة ${c.label}`} onClick={() => set({ [c.key]: '' })}>×</button></span>
        ))}
        {/* «امسح الكل» رقاقة في صف الرقاقات نفسه (المرحلة 6)، تظهر مع أي فلتر مفعّل */}
        {filtered && <button type="button" className="flt-chip flt-chip-clear" onClick={clearAll}>امسح الكل</button>}
        {filtered && <button type="button" className="flt-link" onClick={save}>حفظ هذا العرض</button>}
        {views.length > 0 && (
          <select className="filter-select flt-views" aria-label="العروض المحفوظة" value="" onChange={(e) => {
            const v = views.find((x) => x.name === e.target.value.slice(4));
            if (e.target.value.startsWith('del:')) setViews(deleteView(scope, e.target.value.slice(4)));
            else if (v) replace(v.state);
          }}>
            <option value="">العروض المحفوظة ({views.length})</option>
            <optgroup label="فتح">{views.map((v) => <option key={v.name} value={`get:${v.name}`}>{v.name}</option>)}</optgroup>
            <optgroup label="حذف">{views.map((v) => <option key={`d${v.name}`} value={`del:${v.name}`}>حذف «{v.name}»</option>)}</optgroup>
          </select>
        )}
        {tools && <div className="flt-tools">{tools}</div>}
      </div>
      {capped && (
        <div className="flt-cap" role="status">
          القائمة بلغت حدها ({capped.limit} {noun})، فالظاهر هو الأحدث فقط، والبحث والفلاتر هنا لا ترى ما بعده.
          {capped.onSearch && (state.q || '').trim() && <button type="button" className="flt-link" onClick={() => capped.onSearch(state.q.trim())}>ابحث عن «{state.q.trim()}» في الكل</button>}
          {capped.onSearch && !(state.q || '').trim() && <span> اكتب في البحث ثم اختر «ابحث في الكل».</span>}
        </div>
      )}
    </div>
  );
}

// بطاقات الرأس المرشِّحة (مشتركة): كل بطاقة زر يكتب قيمته في حقل واحد من useFilters (state[field])، فلا مصدر ترشيح ثانٍ:
// الرابط والرقاقة والتصدير يرون الشيء نفسه. ضغطة ثانية على البطاقة المختارة تلغيها. counts من القائمة كلها لا المرشَّحة.
// cards: [{ key, label, sub?, tone? }] · clearLabel: رابط «الكل» الصغير (يظهر حين تكون بطاقة مختارة)
export function FilterCards({ cards, field, state, set, counts = {}, loading = false, label = 'ترشيح سريع', clearLabel = 'الكل', total }) {
  const cur = state[field] || '';
  return (
    <div className="fcards" role="group" aria-label={label}>
      {cards.map((c) => {
        const on = cur === c.key;
        return (
          <button key={c.key} type="button" className={`fcard${c.tone ? ` t-${c.tone}` : ''}${on ? ' on' : ''}`} aria-pressed={on}
            onClick={() => set({ [field]: on ? '' : c.key })}>
            <span className="fcard-l">{c.label}</span>
            <span className="fcard-v">{loading ? '—' : (counts[c.key] ?? 0)}</span>
            {c.sub && <span className="fcard-s">{c.sub}</span>}
          </button>
        );
      })}
      {cur && <button type="button" className="flt-link fcards-all" onClick={() => set({ [field]: '' })}>{clearLabel}{total != null ? ` (${total})` : ''}</button>}
    </div>
  );
}
