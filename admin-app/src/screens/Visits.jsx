// ════════════════════════════════════════════════════════════════
// زيارات الموقع: من public.page_views عبر leaders-api (admin.visits)
// ════════════════════════════════════════════════════════════════
// بلا تخزين عنوان IP ولا كوكي: «الزيارة» تبويب متصفح، لا شخص.
// تصور الزيارات 2026-11-29 («العمود الأوسط»، المرحلة 3): ستة تبويبات، والمرشحات كلها في الرابط (useFilters) فتُشارك،
// ومقارنة بالفترة السابقة على كل بطاقة، والنقر على أي صف يجعله مرشحًا، وتصدير تجميعي بالزر الموحد (Excel، فاللوحة بلا CSV)، والخلايا الأقل من 5 مدموجة من الخادم.
// قبل تطبيق ترحيل 20261130100000 يرد الخادم بالشكل السابق (v غائبة) فتُعرض الصفحة كما كانت (LegacyReport).
// الحسابات الخالصة في visits.js. الرسم SVG داخلي: الزمن من اليمين (الأقدم) إلى اليسار (الأحدث) باتجاه الصفحة.
//
// المرحلة 2 (تحليل كامل وضبط، 2026-12-06): الرقائق من المرشحات التي طبقها الخادم وما رفضه، ونطاق كل تبويب، ومدة مخصصة وشهرية
// ونافذة المقارنة مكتوبة، وعمود تغير ▲▼ بقاعدة k، ومتوسط الزوار الفريدين يوميًا، ونسب التحويل من كل الزيارات، وخطوات
// «من الزيارة إلى التسجيل»، وفرز الجداول في الرابط، وسياسة robots لكل بوت، وتصدير يغطي كل كتلة معروضة.
// ما لا تتضمنه اللوحة عمدًا (الحد الأدنى في الخصوصية): إعادة تشغيل الجلسات وخرائط الحرارة، ومسارات المستخدم وملفات الزوار،
// والمدينة أو المنطقة، واستعلامات المُحيل الخام، وتخزين IP أو UA أو ASN، والربط عبر الأيام، ومديرو الوسوم من طرف ثالث،
// وأداة تحليلات ثانية بالتوازي. التفصيل في workers/collect/README.md.
import { PageHeader } from '../PageHeader.jsx';
import { countAr } from '../../../supabase/functions/leaders-api/labels.js';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { L } from '../leaders.js';
import { useFilters } from '../FilterBar.jsx';
import { decodeState, encodeState } from '../filters.js';
import { parseRoute, readQuery } from '../route.js';
import { dateOnly, riyadhWhen, weekDay } from '../dates.js';
import { Empty, LoadError } from '../ui.jsx';
import ExportButton from '../ExportButton.jsx';
import { usePhoneUi } from '../mobile-ui.js';
import {
  AI_KIND_AR, CLASS_AR, DIM_AR, DIRECT, DWELL_ORDER, OTHER, OTHER_AR, SITES, URL_KEYS, UTM_PRESETS, VISIT_DAYS, VISIT_TABS,
  CLASS_PENDING_NOTE, COLLECTOR_HOW_AR, COLLECTOR_OFF_AR, DEFAULT_OFF_NOTE, classPending, visitsCardAr, EDGE_ONLY_DIMS, PENDING_AR, SMALL_AR, activeFilters, classOptions, collectorOn, defaultClassAr, cellText, daysLabel, delta, deltaText, engageRate, filtersText, fillDays, filterable, labelOf, mergePages, mergeRefs, pct, pickDays, pickSite, pickTab,
  rangeLabel, REPORT_COLS, reportRows, requestOf, siteName, utmUrl,
  BOTS_CAP, BOT_PAGES_CAP, INACTIVE_AR, PAGES_CAP, PERIOD_EXTRA, SCOPE_NOTE, TAB_Q, UTM_BASES, UTM_DEFAULT_BASE, avgVisitors, changeText, chipsOf, conversionRate, customRange,
  deltaTone, emptyUnderFilters, endDayOf, funnelSteps, measuredBase, minFromDay, monthRange, periodOf, resetPatch, riyadhDayOf, robotsOf, rowChange, sortOf, sortRows, startDayOf, utmTransliterated,
} from '../visits.js';
import TableWrap from '../TableWrap.jsx';

const DEVICE = { mobile: 'جوال', tablet: 'لوحي', desktop: 'حاسب' };
const sum = (rows, k) => rows.reduce((a, r) => a + Number(r[k] || 0), 0);
const TOP = 10;
export const TREND_HREF = '#/leaders/analytics?trend=1';
export const VISITS_SLOGAN = 'بلا تخزين عنوان IP ولا كوكي. الأرقام زيارات لا أشخاص، والتصنيف تقديري بمستوى ثقة';
export const LIMITS_LINE = 'التصنيف تقديري: بعض البرامج الآلية التي تحاكي متصفحًا حقيقيًا قد تُحسب بشرية، والبوت «المتحقق منه» ما أكدته Cloudflare وحده.';
export const HINT_LINE = 'انقر أي قناة أو مصدر أو صفحة لترشيح اللوحة بها';
export const NO_DATA = 'لا بيانات';
export const NA = 'غير متاح';
export const BOTS_JS_LINE = 'الجداول الأولى لما ينفذ JavaScript وحده؛ أغلب زواحف الذكاء الاصطناعي لا تنفذه، وتُعدّ يوميًا من سجل Cloudflare في القسم الأخير.';
// قناة الزحف اليومية (البوتات المرحلة 3): طلبات خادم من سجل Cloudflare، منفصلة عن زيارات JavaScript ولا تُجمع معها
export const CRAWL_TITLE = 'ما زحفته البوتات (من سجل Cloudflare اليومي)';
export const CRAWL_NOTE = 'عدّ يومي من الخادم لطلبات الصفحات وملفات robots.txt وllms.txt وsitemap.xml، يشمل الزواحف التي لا تنفذ JavaScript. طلبات لا زيارات، وتقدير Cloudflare بالعينة، فلا تُجمع مع الأرقام أعلاه. يُحدَّث مرة كل يوم عن الأمس.';
export const CRAWL_OFF_AR = 'لم تبدأ قناة الزحف اليومية بعد';
export const CRAWL_ERR_AR = 'تعذرت قراءة قناة الزحف الآن';
export const NO_EVENTS_AR = 'لا تحويلات في هذه المدة';
export const ROBOTS_BLOCKED_AR = 'محجوب في robots';
// المرشحات الإضافية: ما له قائمة مغلقة يُختار منها، وأبعاد التقرير الجاري من قيمه نفسها
const EXTRA_DIMS = ['source', 'campaign', 'country', 'browser', 'os', 'lang'];

export default function Visits() {
  const [f, set, , replace] = useFilters(URL_KEYS, {}, { scope: 'visits' });
  const days = pickDays(f.days), site = pickSite(f.site), tab = pickTab(f.tab);
  const range = customRange(f);
  const req = useMemo(() => requestOf(f), [f]);
  const key = JSON.stringify(req);
  const [d, setD] = useState(null);
  const [busy, setBusy] = useState(true);
  const [tick, setTick] = useState(0);
  const phone = usePhoneUi();
  const retry = useCallback(() => setTick((n) => n + 1), []);
  useEffect(() => {
    let live = true;
    setBusy(true);
    L('admin.visits', req)
      .catch((e) => ({ success: false, message: e?.message || 'تعذّر الاتصال' }))
      .then((r) => { if (!live) return; setD(r); setBusy(false); });
    return () => { live = false; };
  }, [key, tick]); // eslint-disable-line
  const v2 = d?.success && d.v === 2;
  // حالة الجامع من التقرير وحده (edge_since)، وتمر إلى كل تبويب فلا يحسبها أحد بطريقته
  const on = v2 && collectorOn(d);
  // النقر على بند خطوة في سجل المتصفح (نسخة من العنوان الحالي يكتب useFilters فوقها)، فالرجوع يلغي الترشيح ولا يغادر الصفحة.
  // والقوائم العلوية تستبدل العنوان كما كانت
  const pickF = (k, v) => { if ((f[k] || '') !== v) window.history.pushState(window.history.state, '', window.location.href); set({ [k]: v }); };
  const back = useRef(null);
  useEffect(() => { back.current = () => { if (parseRoute(window.location.hash).ctx === 'visits') replace((s) => { const u = decodeState(readQuery(), URL_KEYS); return encodeState(u) === encodeState(s) ? s : u; }); }; });
  useEffect(() => { const pop = () => back.current(); window.addEventListener('popstate', pop); return () => window.removeEventListener('popstate', pop); }, []);
  // الرقائق من المرشحات التي طبقها الخادم (والمرفوضة باسمها)، والمطبق خارج نطاق التبويب باهت ويبقى في الرابط
  const chips = v2 ? chipsOf(d, f, tab).filter(([k]) => !(k === 'class' && tab === 'bots')) : [];
  const live = chips.filter(([, , m]) => !m.dropped && !m.inactive);
  // المدى المخصص يُعنون بما طبقه الخادم فعلًا (d.from وd.to)، فلا يقول العنوان مدى غير مدى الأرقام
  const refused = v2 && (d.dropped || []).some((x) => x.key === 'range');
  const shown = range && !refused ? (v2 && d.from && d.to ? { from: startDayOf(d.from), to: endDayOf(d.to) } : range) : null;
  const title = shown ? `من ${dateOnly(shown.from)} إلى ${dateOnly(shown.to)} · ${siteName(site) || 'كل المواقع'}` : rangeLabel(refused ? d.days || 30 : days, site);
  const subtitle = `${title} · ${v2 ? serverFiltersText(d, f, on) : filtersText(f, on)}${v2 && d.prevFrom ? ` · الفترة السابقة ${compareText(d)} (حتى الساعة نفسها)` : ''} · تجميعي بلا معرّفات، والخلايا الأقل من 5 مخفية`;
  const [folded, setFolded] = useState(true);
  const filterRow = (
    <>
      <select className="filter-select" aria-label="الموقع" value={site} onChange={(e) => set({ site: e.target.value })}>
        {SITES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
      </select>
      <Period f={f} set={set} />
      {v2 && (
        <select className="filter-select" aria-label="الفئة" value={f.class || ''} onChange={(e) => set({ class: e.target.value })}>
          {classOptions(on).map(([k, l, off]) => <option key={k} value={k} disabled={!!off}>{l}</option>)}
        </select>
      )}
    </>
  );

  return (
    <div className="dash-body calm">
      <PageHeader eyebrow="تحليلات الموقع" title="زيارات الموقع" desc={phone ? undefined : VISITS_SLOGAN} />
      {/* الهاتف: سطر العنوان لا يتسع لها، فهي سطر وحدها يلتف */}
      {phone && <p className="la-muted vs-note vs-slogan">{VISITS_SLOGAN}</p>}
      <section className="vs-report" aria-labelledby="vs-range" aria-busy={busy}>
        <div className="vs-head">
          <div>
            <h2 className="today-sec" id="vs-range">{title.replaceAll(' · ', '، ')}</h2>
            {v2 && d.prevFrom && <p className="la-muted vs-compare" data-testid="vs-compare">مقارنة بـ {compareText(d)}</p>}
          </div>
          {busy && d && <span className="la-muted vs-busy" role="status">جارٍ التحديث…</span>}
          {/* الهاتف (طبقة الهاتف وحدها): المرشحات مطوية خلف زر بعددها، والملخص سطر ثابت */}
          {phone ? (
            <div className="la-row vs-phone-filters">
              <button type="button" className="btn-sm ghost" aria-expanded={!folded} onClick={() => setFolded(!folded)}>المرشحات ({live.length})</button>
              {v2 && <ExportButton scope="visits" className="btn-sm ghost" meta={{ kind: 'VIS', title: 'زيارات الموقع', subtitle, sheet: 'الزيارات', file: 'Visits' }} columns={REPORT_COLS} all={reportRows(d, on)} noun="صف" />}
              {!folded && <div className="la-row vs-phone-sheet">{filterRow}</div>}
            </div>
          ) : (
            <div className="la-row">
              {filterRow}
              {v2 && <ExportButton scope="visits" className="btn-sm ghost" meta={{ kind: 'VIS', title: 'زيارات الموقع', subtitle, sheet: 'الزيارات', file: 'Visits' }}
                columns={REPORT_COLS} all={reportRows(d, on)} noun="صف" />}
            </div>
          )}
        </div>
        {/* الهاتف: المرشحات الإضافية داخل الطي نفسه، فلا تزاحم التقرير */}
        {v2 && (!phone || !folded) && <ExtraFilters d={d} f={f} set={set} on={on} />}
        {v2 && chips.length > 0 && (
          <div className="la-row vs-chips" role="group" aria-label="المرشحات المفعلة">
            {chips.map(([k, t, m]) => (
              <span key={`${k}-${m.dropped ? 'x' : 'ok'}`} className={`flt-chip vs-chip${m.inactive ? ' vs-chip-off' : ''}${m.dropped ? ' vs-chip-bad' : ''}`} title={m.inactive ? INACTIVE_AR : undefined} data-inactive={m.inactive ? '1' : undefined}>
                {t}{m.inactive && <span className="sr-only"> ({INACTIVE_AR})</span>}
                <button type="button" aria-label={`أزل المرشح ${t}`} onClick={() => set({ [k]: '' })}>✕</button>
              </span>
            ))}
            {live.length + chips.filter(([, , m]) => m.inactive || m.dropped).length > 0 && <button type="button" className="flt-chip flt-chip-clear" onClick={() => set(resetPatch())}>مسح مرشحات التفصيل</button>}
          </div>
        )}
        {v2 && chips.some(([, , m]) => m.inactive) && <p className="la-muted vs-note" data-testid="vs-scope-note">{SCOPE_NOTE}.</p>}
        {v2 && !on && !f.class && tab !== 'bots' && <p className="la-muted vs-note" data-testid="vs-off-note">{DEFAULT_OFF_NOTE}</p>}
        {v2 && classPending(f.class, on) && tab !== 'bots' && <p className="la-muted vs-note" data-testid="vs-class-pending">{CLASS_PENDING_NOTE}</p>}
        {v2 && <Tabs tab={tab} set={(t) => set({ tab: t === 'overview' ? '' : t, sort: '' })} phone={phone} />}
        {v2 && <p className="la-muted vs-question" data-testid="vs-question">{TAB_Q[tab]}{tab !== 'bots' && tab !== 'security' ? ` ${HINT_LINE}.` : ''}</p>}
        {!d ? <VisitsSkeleton />
          : !d.success ? <LoadError message={d.message} onRetry={retry} />
            : <div className={busy ? 'vs-stale' : ''} role={v2 ? 'tabpanel' : undefined} id={v2 ? `vs-panel-${tab}` : undefined} aria-labelledby={v2 ? `vs-tab-${tab}` : undefined}>
              {v2 ? <Panel tab={tab} d={d} f={f} set={set} pick={pickF} site={site} on={on} chips={live} /> : <LegacyReport d={d} days={days} site={site} />}
            </div>}
      </section>
      <p className="la-muted vs-trend-link">اتجاه البرنامج (التسجيل والقياس والاعتماد والنشاط أسبوعًا بأسبوع) في <a className="la-link" href={TREND_HREF}>الأثر والتحليل</a></p>
    </div>
  );
}

/** «1 نوفمبر 2026 إلى 30 نوفمبر 2026» لنافذة المقارنة (prevTo حصري حتى الساعة نفسها) */
export const compareText = (d) => `${dateOnly(startDayOf(d.prevFrom))} إلى ${dateOnly(endDayOf(d.prevTo))}`;
/** نص المرشحات المطبقة فعلًا (من الخادم) للعنوان الفرعي للتصدير، والفئة الافتراضية مكتوبة صراحة */
export function serverFiltersText(d, f, on) {
  const list = chipsOf(d, f, 'overview').map(([, t]) => t);
  if (!f.class) list.unshift(`الفئة: ${defaultClassAr(on)}`);
  return list.join(' · ');
}

// المدة: المدد الثابتة، وهذا الشهر والشهر الماضي، ومدة مخصصة بتاريخين (from وto في الرابط)
function Period({ f, set }) {
  const period = periodOf(f);
  const r = customRange(f);
  const today = riyadhDayOf(Date.now());
  const onPick = (v) => {
    if (VISIT_DAYS.includes(Number(v))) return set({ days: v === '30' ? '' : v, from: '', to: '' });
    if (v === 'custom') {
      const m = r || { from: riyadhDayOf(Date.now() - 29 * 864e5), to: today };
      return set({ from: m.from, to: m.to, days: '' });
    }
    const m = monthRange(v);
    return set({ from: m.from, to: m.to, days: '' });
  };
  return (
    <>
      <select className="filter-select" aria-label="المدة" value={period} onChange={(e) => onPick(e.target.value)}>
        {VISIT_DAYS.map((n) => <option key={n} value={String(n)}>{daysLabel(n)}</option>)}
        {PERIOD_EXTRA.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
      </select>
      {period === 'custom' && r && (
        <span className="la-row vs-dates">
          <label><span className="sr-only">من</span><input type="date" className="filter-select" aria-label="من" value={r.from} min={minFromDay()} max={r.to} onChange={(e) => e.target.value && set({ from: e.target.value < minFromDay() ? minFromDay() : e.target.value })} /></label>
          <span aria-hidden="true">إلى</span>
          <label><span className="sr-only">إلى</span><input type="date" className="filter-select" aria-label="إلى" value={r.to} min={r.from} max={today} onChange={(e) => e.target.value && set({ to: e.target.value })} /></label>
        </span>
      )}
    </>
  );
}

// مرشحات إضافية مطوية: القناة والجهاز والحدث من القوائم المغلقة، وأبعاد التقرير الجاري من قيمه، وأدنى ثقة بعد الجامع وحده
function ExtraFilters({ d, f, set, on }) {
  const opts = (dim) => (d.dims?.[dim] || []).filter((x) => filterable(dim, x.label));
  const sel = (k, label, list) => (
    <label key={k} className="vs-extra-f"><span>{label}</span>
      <select className="filter-select" aria-label={label} value={f[k] || ''} onChange={(e) => set({ [k]: e.target.value })}>
        <option value="">الكل</option>
        {list.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
        {f[k] && filterable(k, f[k]) && !list.some(([v]) => v === f[k]) && <option value={f[k]}>{labelOf(k, f[k])}</option>}
      </select>
    </label>
  );
  const n = ['channel', 'device', 'event', 'min_conf', ...EXTRA_DIMS].filter((k) => f[k]).length;
  return (
    <details className="vs-more" open={n > 0 || undefined}>
      <summary>مرشحات إضافية{n ? ` (${n})` : ''}</summary>
      <div className="la-row">
        {sel('channel', DIM_AR.channel, (d.dims?.channel || []).filter((x) => filterable('channel', x.label)).map((x) => [x.label, labelOf('channel', x.label)]))}
        {sel('device', DIM_AR.device, (d.dims?.device || []).filter((x) => filterable('device', x.label)).map((x) => [x.label, labelOf('device', x.label)]))}
        {on && sel('event', 'الحدث', (d.events || []).filter((x) => filterable('event', x.label)).map((x) => [x.label, labelOf('event', x.label)]))}
        {EXTRA_DIMS.filter((k) => on || !EDGE_ONLY_DIMS.includes(k)).map((k) => sel(k, DIM_AR[k], opts(k).map((x) => [x.label, labelOf(k, x.label)])))}
        {on && sel('min_conf', 'أدنى ثقة', [['50', '50٪'], ['70', '70٪'], ['90', '90٪']])}
      </div>
    </details>
  );
}

function Tabs({ tab, set, phone }) {
  const refs = useRef([]);
  // الهاتف: شريط واحد يتمرر، والتبويب النشط في الإطار دائمًا
  useEffect(() => {
    if (!phone) return;
    const i = VISIT_TABS.findIndex(([k]) => k === tab);
    refs.current[i]?.scrollIntoView?.({ block: 'nearest', inline: 'center' });
  }, [tab, phone]);
  const onKey = (e, i) => {
    const n = VISIT_TABS.length;
    const j = { ArrowLeft: (i + 1) % n, ArrowRight: (i - 1 + n) % n, Home: 0, End: n - 1 }[e.key];
    if (j == null) return;
    e.preventDefault();
    set(VISIT_TABS[j][0]);
    refs.current[j]?.focus();
  };
  return (
    <div className="la-subtabs vs-tabs" role="tablist" aria-label="أقسام الزيارات">
      {VISIT_TABS.map(([k, t], i) => (
        <button key={k} ref={(el) => { refs.current[i] = el; }} type="button" role="tab" id={`vs-tab-${k}`} aria-selected={tab === k} aria-controls={`vs-panel-${k}`}
          tabIndex={tab === k ? 0 : -1} className={tab === k ? 'on' : ''} onClick={() => set(k)} onKeyDown={(e) => onKey(e, i)}>{t}</button>
      ))}
    </div>
  );
}

function Panel({ tab, d, f, set, pick, site, on, chips }) {
  if (tab === 'acquisition') return <Acquisition d={d} pick={pick} on={on} />;
  if (tab === 'content') return <Content d={d} f={f} set={set} pick={pick} site={site} on={on} />;
  if (tab === 'audience') return <Audience d={d} f={f} pick={pick} on={on} />;
  if (tab === 'bots') return <Bots d={d} f={f} set={set} pick={pick} on={on} />;
  if (tab === 'security') return <Security d={d} f={f} set={set} on={on} />;
  return <Overview d={d} f={f} set={set} pick={pick} site={site} on={on} chips={chips} />;
}

// small: الخادم أخفى الرقم لأنه أقل من 5 (عتبة k)، فلا رقم ولا مقارنة
// pending: الحقل لا مصدر له قبل تفعيل الجامع، فلا صفر ولا شرطة ولا مقارنة
// note: سطر تعريف ثابت تحت سطر المقارنة
function Stat({ label, value, cur, prev, sub, small = false, text, pending = false, note }) {
  if (pending) {
    return (
      <div className="stat-card" data-pending="1">
        <div className="stat-label">{label}</div>
        {/* بحجم السطر الفرعي لا بحجم الرقم الكبير، فلا تطول البطاقة عن جاراتها */}
        <div className="stat-sub" data-pending-value="1">{PENDING_AR}</div>
        {sub && <div className="stat-sub">{sub}</div>}
      </div>
    );
  }
  const dl = cur == null || prev == null || small ? null : delta(cur, prev);
  const tone = deltaTone(dl);
  return (
    <div className="stat-card">
      <div className="stat-label">{label}</div>
      <div className="stat-value tnum">{small ? SMALL_AR : value}</div>
      <div className={`stat-sub${tone ? ` vs-${tone}` : ''}`}>{small ? 'عدد صغير لا يُعرض' : dl ? (text ? text(dl) : deltaText(dl)) : sub}</div>
      {note && <div className="stat-sub la-muted vs-stat-note">{note}</div>}
    </div>
  );
}
const ratio = (a, b) => (Number(b) > 0 ? Number(a || 0) / Number(b) : null);

function Overview({ d, f, set, pick, site, on, chips }) {
  // المدى days يومًا آخرها اليوم الجاري (visitFilters)، وfillDays تعد من 0 إلى n فتُعطى days - 1
  const daily = fillDays(d.daily, Math.max(0, (d.days || 30) - 1), d.to ? Date.parse(d.to) - 1 : Date.now());
  const t = d.totals || {}, p = d.prev || {};
  const small = !!t.small, pSmall = !!p.small;
  const visits = Number(t.visits || 0), views = Number(t.views || 0);
  const er = engageRate(t), per = engageRate(p);
  const depth = ratio(views, visits), pDepth = ratio(p.views, p.visits);
  const av = avgVisitors(d.daily, d.edge_since), pav = avgVisitors(d.prev_daily, d.edge_since);
  const cls = f.class === 'all' ? 'كل الفئات' : f.class ? CLASS_AR[f.class] : defaultClassAr(on);
  const classTotal = sum((d.classes || []).filter((c) => !c.small), 'visits');
  const unknownOnly = !visits && (d.classes || []).some((c) => c.label === 'unknown' && c.visits > 0) && !f.class;
  const empty = emptyUnderFilters(d, f);
  const last = chips.at(-1);
  return (
    <>
      {empty ? (
        <div className="la-card vs-empty-filters" data-testid="vs-empty-filters">
          <Empty compact title="لا زيارات بهذه المرشحات في هذه المدة" hint="أزل أحدث مرشح أو وسّع المدة." />
          <div className="la-row">
            {last && <button type="button" className="btn-sm" onClick={() => set({ [last[0]]: '' })}>أزل «{last[1]}»</button>}
            {Number(f.days) !== 90 && <button type="button" className="btn-sm ghost" onClick={() => set({ days: '90', from: '', to: '' })}>اعرض آخر 90 يومًا</button>}
          </div>
        </div>
      ) : (
        <div className="stats-grid vs-stats">
          <Stat label={visitsCardAr(cls, on, !f.class)} value={visits} cur={visits} prev={pSmall ? null : p.visits} small={small} />
          <Stat label="مشاهدات الصفحات" value={views} cur={views} prev={pSmall ? null : p.views} small={small} />
          <Stat label="صفحات لكل زيارة" value={depth == null ? '0' : depth.toFixed(1)} small={small} sub="عمق التصفح"
            cur={depth == null || pDepth == null || pSmall ? null : Math.round(depth * 10)} prev={pDepth == null ? null : Math.round(pDepth * 10)}
            text={(x) => (x.diff ? `${x.diff > 0 ? '+' : '−'}${(Math.abs(x.diff) / 10).toFixed(1)} عن الفترة السابقة` : 'مثل الفترة السابقة')} />
          <Stat label="متوسط الزوار الفريدين يوميًا" value={av == null ? NO_DATA : av} cur={av} prev={pav} small={small}
            pending={!on} sub={on ? 'منذ تفعيل الجامع وحده' : undefined} note={on ? `الزائر يُعد مرة في اليوم الواحد${site ? '' : ' ولكل موقع على حدة'}؛ والأيام الأقل من 5 زيارات مقدرة، فإن كثرت لم يُحسب` : undefined} />
          <Stat label="معدل التفاعل" value={er == null ? NO_DATA : `${er}٪`} small={small} pending={!on} sub="من الزيارات التي وصل حدث خروجها"
            cur={er == null || per == null || pSmall ? null : er} prev={per}
            text={(x) => (x.diff ? `${x.diff > 0 ? 'أعلى بمقدار' : 'أقل بمقدار'} ${countAr(Math.abs(x.diff), 'نقطة واحدة', 'نقطتين', 'نقاط', 'نقطة')} عن الفترة السابقة` : 'مثل الفترة السابقة')} />
        </div>
      )}
      {unknownOnly && (
        <p className="la-muted vs-note">لا زيارات بشرية مصنفة في هذه المدة؛ ما قبل تفعيل الجامع غير مصنف. <button type="button" className="la-link" onClick={() => pick('class', 'unknown')}>اعرض غير المصنف</button></p>
      )}
      <section className="la-card vs-chart-card">
        <h3>الزيارات يومًا بيوم</h3>
        {daily.some((x) => x.visits || x.small) ? <DailyChart daily={daily} /> : <Empty compact title="لا زيارات في هذه المدة" hint="جرّب مدة أطول أو مرشحات أقل." />}
        {d.edge_since ? <p className="la-muted vs-note">التصنيف والزوار الفريدون يبدآن من {dateOnly(String(d.edge_since).slice(0, 10))}؛ ما قبله «غير مصنف» ومعدود في الافتراضي.</p>
          : f.class ? <p className="la-muted vs-note">لم يُفعَّل الجامع بعد: الزيارات كلها «غير مصنفة» ومعدودة في الافتراضي.</p> : null}
        <p className="la-muted vs-note">المقارنة بالمدة نفسها من الفترة السابقة حتى الساعة نفسها. الزيارة التي تعبر منتصف الليل تُعد في اليومين.</p>
      </section>
      {on && <Funnel d={d} />}
      <div className="la-grid2">
        <section className="la-card">
          <h3>من الزائر</h3>
          <p className="la-muted vs-note">كل الفئات للموقع والمدة، بلا مرشحات الجمهور. فئات أقل من 5 لا تظهر وتُستبعد من النسب.</p>
          <DimRows dim="class" rows={(d.classes || []).map((c) => ({ label: c.label, visits: c.visits, small: c.small, extra: c.avg_conf != null && c.label !== 'unknown' ? `ثقة ${c.avg_conf}٪` : '' }))} total={classTotal} pick={(v) => pick('class', v)} />
        </section>
        <section className="la-card">
          <DimList title="القنوات" dim="channel" rows={d.dims?.channel} pick={pick} total={visits} top={5} teaser prevMap={d.prev_by?.channel} />
          <button type="button" className="btn-sm ghost" onClick={() => set({ tab: 'acquisition', sort: '' })}>المزيد في الاكتساب</button>
        </section>
      </div>
      <p className="la-muted vs-limits">{LIMITS_LINE}</p>
    </>
  );
}

// من الزيارة إلى التسجيل: زيارات بلغت كل خطوة من مجمع الأحداث، لا تسلسل صارم، وكل رقم تحت 5 مخفي
function Funnel({ d }) {
  const steps = funnelSteps(d);
  const total = steps[0].visits;
  const none = !(d.events || []).length;
  return (
    <section className="la-card vs-funnel" aria-labelledby="vs-funnel-t">
      <h3 id="vs-funnel-t">من الزيارة إلى التسجيل</h3>
      <p className="la-muted vs-note">زيارات بلغت كل خطوة في المدة، لا تسلسل صارم بين الخطوات. والتسجيل الفعلي أسبوعًا بأسبوع في <a className="la-link" href={TREND_HREF}>اتجاه البرنامج</a>.</p>
      {none ? <p className="la-muted">{NO_EVENTS_AR}.</p> : (
        <ol className="vs-list vs-steps">{steps.map((s) => (
          <li key={s.key}><span>{s.label}</span><span className="vs-share"><b className="tnum">{s.visits == null ? SMALL_AR : s.visits}</b>{s.key !== 'visits' && s.visits != null && total ? <bdi dir="ltr" className="la-muted tnum">{pct(s.visits, total)}٪</bdi> : null}</span></li>
        ))}</ol>
      )}
    </section>
  );
}

function Acquisition({ d, pick, on }) {
  const total = Number(d.totals?.visits || 0);
  const pb = d.prev_by || {};
  return (
    <>
      <div className="la-grid2">
        <section className="la-card"><DimList title="القنوات" dim="channel" rows={d.dims?.channel} pick={pick} total={total} prevMap={pb.channel} /></section>
        <section className="la-card"><DimList title="المصادر" dim="source" rows={d.dims?.source} pick={pick} total={total} ltr prevMap={pb.source} /></section>
        <section className="la-card"><DimList title="الحملات" dim="campaign" rows={d.dims?.campaign} pick={pick} total={total} ltr empty="لا حملات موسومة في هذه المدة" pending={!on} prevMap={pb.campaign} /></section>
        <section className="la-card"><DimList title="الوسيط" dim="medium" rows={d.dims?.medium} pick={pick} total={total} ltr empty="لا وسيط موسوم في هذه المدة" pending={!on} /></section>
      </div>
      <section className="la-card"><Landing rows={d.landing} pick={pick} total={total} on={on} prevMap={pb.landing} /></section>
      <UtmBuilder on={on} />
    </>
  );
}

function Content({ d, f, set, pick, site, on }) {
  const dwell = DWELL_ORDER.map((k) => (d.dwell || []).find((x) => x.label === k)).filter(Boolean);
  const events = d.events || [];
  return (
    <>
      <PagesV2 pages={d.pages || []} site={site} pick={pick} total={Number(d.totals?.visits || 0)} prevMap={d.prev_by?.pages} sort={f.sort} set={set} />
      <div className="la-grid2">
        <section className="la-card">
          <h3>مشاهدات الصفحات حسب مدة البقاء</h3>
          {!on ? <p className="la-muted">{PENDING_AR}</p> : !dwell.length ? <p className="la-muted">لا أحداث خروج في هذه المدة.</p> : <DimRows dim="dwell" rows={dwell} total={sum(dwell, 'visits')} />}
        </section>
        <section className="la-card">
          <h3>التحويلات</h3>
          {!on ? <p className="la-muted">{PENDING_AR}</p> : !events.length ? <p className="la-muted" data-testid="vs-no-events">{NO_EVENTS_AR}.</p> : (
            <>
              <p className="la-muted vs-note">النسبة من كل زيارات المدة، فهي معدل تحويل.</p>
              <DimRows dim="event" rows={events.map((e) => ({ ...e, extra: e.n == null ? '' : `${e.n} مرة` }))} total={Number(d.totals?.visits || 0)} pick={(v) => pick('event', v)} />
            </>
          )}
        </section>
      </div>
    </>
  );
}

function Audience({ d, f, pick, on }) {
  const dims = ['device', 'browser', 'os', 'inapp', 'country', 'lang', ...(on ? ['net'] : [])];
  const total = Number(d.totals?.visits || 0);
  // «بوت» قيمة جهاز لا تقع إلا مع فئات البوت، فلا تظهر في جمهور الفئة الافتراضية أو البشرية
  const human = !f.class || f.class === 'human';
  const rowsOf = (k) => (k === 'device' && human ? (d.dims?.device || []).filter((x) => x.label !== 'bot') : d.dims?.[k]);
  const spans = on && d.from && Date.parse(d.edge_since) > Date.parse(d.from);
  return (
    <>
      {spans && <p className="la-muted vs-note" data-testid="vs-device-note">الأجهزة قبل التفعيل مقدرة من عرض النافذة.</p>}
      <div className="la-grid2">
        {dims.map((k) => <section key={k} className="la-card"><DimList title={DIM_AR[k]} dim={k} rows={rowsOf(k)} pick={pick} total={k === 'inapp' ? undefined : total} ltr={k === 'browser' || k === 'os' || k === 'inapp'} empty={k === 'inapp' ? 'لا متصفحات مدمجة في هذه المدة' : undefined} pending={!on && EDGE_ONLY_DIMS.includes(k)} /></section>)}
      </div>
    </>
  );
}

// رأس عمود قابل للفرز: الحالة في الرابط (sort)، والافتراضي الزيارات تنازليًا
function SortTh({ k, label, sort, keys, set }) {
  const s = sortOf(sort, keys);
  const on = s.key === k;
  const next = on && s.desc ? `+${k}` : k;
  return (
    <th scope="col" aria-sort={on ? (s.desc ? 'descending' : 'ascending') : 'none'}>
      <button type="button" className="vs-pick vs-sort" onClick={() => set({ sort: next === keys[0] ? '' : next })}>{label}{on ? (s.desc ? ' ▼' : ' ▲') : ''}</button>
    </th>
  );
}

/** جواب «من الآليون وماذا زحفوا؟» من الجدولين معًا: كم بوتًا معلنًا، وهل زحف أحد رغم حجبه. قراءة لم تتم لا يُبنى عليها «لا أحد» */
export function botsAnswer(d, on) {
  const crawl = d.crawl?.since && !d.crawl.error ? d.crawl.bots || [] : [];
  const seen = [...(on ? d.bots || [] : []).map((b) => [b, b.views]), ...crawl.map((b) => [b, b.page_requests])].filter(([b]) => b.label !== OTHER && b.label !== b.class);
  if (!on && !d.crawl?.since) return 'لم يبدأ رصد البوتات بعد';
  const n = new Set(seen.map(([b]) => b.label)).size;
  if (!n) return d.crawl?.error ? CRAWL_ERR_AR : 'لا بوت معلن الاسم في هذه المدة';
  const bad = new Set(seen.filter(([b, got]) => robotsOf(b.label) === 'disallow' && Number(got || 0) > 0).map(([b]) => b.label)).size;
  const count = countAr(n, 'بوت معلن واحد', 'بوتان معلنان', 'بوتات معلنة', 'بوتًا معلنًا');
  if (bad) return `${count}، ${countAr(bad, 'وزحف واحد منها رغم حجبه', 'وزحف اثنان منها رغم حجبهما', 'زحفت رغم حجبها', 'زحفت رغم حجبها')}`;
  return d.crawl?.error ? count : `${count}، ولا أحد زحف رغم حجبه`;
}
/** جواب «هل نتعرض لعبث؟»: المرفوض عند الجامع، والساعات الشاذة في آخر 4 أسابيع */
export function securityAnswer(d, on) {
  const odd = (d.anomalies || []).length, no = sum(d.rejections || [], 'n');
  const hours = odd ? countAr(odd, 'ساعة شاذة واحدة', 'ساعتان شاذتان', 'ساعات شاذة', 'ساعة شاذة') : 'لا ساعات شاذة';
  if (!on) return `${hours}، والطلبات المرفوضة تُعدّ بعد تفعيل الجامع`;
  const refused = no ? countAr(no, 'طلب مرفوض واحد', 'طلبان مرفوضان', 'طلبات مرفوضة', 'طلبًا مرفوضًا') : 'لا طلبات مرفوضة';
  return !odd && !no ? 'لا شيء غير معتاد: لا طلبات مرفوضة ولا ساعات شاذة' : `${refused} و${hours}`;
}

function Bots({ d, f, set, pick, on }) {
  const keys = ['visits', 'views', 'paths'];
  const bots = sortRows(d.bots || [], f.sort, keys);
  // قبل الجامع لا مصنِّف أصلًا: «لا بوتات» هنا ادعاء كاذب، فالحالة تُقال كما هي
  const off = <p className="la-muted">{COLLECTOR_OFF_AR}.</p>;
  const crawled = (d.bot_pages || []).filter((x) => x.label !== OTHER);
  // بوت محجوب في robots.txt ومع ذلك جلب صفحات: يُعلَّم
  const ignored = bots.filter((b) => b.label !== OTHER && robotsOf(b.label) === 'disallow' && Number(b.views || 0) > 0);
  return (
    <>
      <p className="vs-answer" data-testid="vs-answer"><b>{botsAnswer(d, on)}</b></p>
      <details className="vs-more"><summary>كيف يعمل؟</summary><p className="la-muted vs-note">{SCOPE_NOTE}، ويعرض كل الفئات بصرف النظر عن مرشح الفئة. {BOTS_JS_LINE} {LIMITS_LINE}</p></details>
      <section className="la-card">
        <h3>البوتات والوكلاء بالاسم</h3>
        {!on ? <Empty compact title={COLLECTOR_OFF_AR} hint={COLLECTOR_HOW_AR} />
          : !bots.length ? <Empty compact title="لا بوتات ولا وكلاء مصنفون في هذه المدة" /> : (
          <>
            {ignored.length > 0 && <p className="vs-note vs-warn" role="note">زحف رغم حجبه في <bdi dir="ltr">robots.txt</bdi>: {ignored.map((b) => b.label).join('، ')}</p>}
            <TableWrap><table className="la-table vs-bots" tabIndex={0} aria-label="البوتات والوكلاء">
              <thead><tr><th scope="col">الاسم</th><th scope="col">الفئة</th><th scope="col">النوع</th><th scope="col">سياسة الزحف</th><SortTh k="visits" label="الزيارات" sort={f.sort} keys={keys} set={set} /><SortTh k="views" label="المشاهدات" sort={f.sort} keys={keys} set={set} /><SortTh k="paths" label="صفحات" sort={f.sort} keys={keys} set={set} /></tr></thead>
              <tbody>{bots.map((b) => {
                const pol = b.label === OTHER ? null : robotsOf(b.label);
                return (
                  <tr key={`${b.class}-${b.label}-${b.ai_kind}`}>
                    <td>{b.label === OTHER ? OTHER_AR : <bdi dir="ltr">{b.label === b.class ? 'بلا اسم معلن' : b.label}</bdi>}</td>
                    <td>{b.class ? <button type="button" className="la-link" onClick={() => pick('class', b.class)}>{CLASS_AR[b.class]}</button> : ''}</td>
                    <td>{AI_KIND_AR[b.ai_kind] || ''}</td>
                    <td>{pol === 'disallow' ? ROBOTS_BLOCKED_AR : pol === 'allow' ? 'مسموح' : ''}</td>
                    <td className="tnum">{cellText(b.visits, b.small)}</td><td className="tnum">{cellText(b.views, b.small)}</td><td className="tnum">{b.paths ?? ''}</td>
                  </tr>
                );
              })}</tbody>
            </table></TableWrap>
            {(d.bots || []).length >= BOTS_CAP && <p className="la-muted vs-note">يعرض أعلى {BOTS_CAP}.</p>}
          </>
        )}
      </section>
      <div className="la-grid2">
        <section className="la-card"><h3>ما زحفته البوتات المعلنة والوكلاء</h3>
          {!on ? off : !(d.bot_pages || []).length ? <p className="la-muted">لا صفحات في هذه المدة.</p> : (
            <>
              <DimRows dim="" rows={d.bot_pages.map((x) => ({ ...x, visits: x.views }))} total={sum(d.bot_pages, 'views')} ltr />
              {crawled.length >= BOT_PAGES_CAP && <p className="la-muted vs-note">يعرض أعلى {BOT_PAGES_CAP}.</p>}
            </>
          )}
        </section>
        <section className="la-card"><h3>أسباب الاشتباه</h3>
          {!on ? off : !(d.reasons || []).length ? <p className="la-muted">لا زيارات مشتبهة في هذه المدة.</p> : <DimRows dim="reason" rows={d.reasons} total={sum(d.reasons, 'visits')} />}
        </section>
      </div>
      <Crawl c={d.crawl} />
    </>
  );
}

// قناة الزحف اليومية: مصدرها analytics_crawl_daily وحده (سير crawl-daily)، فلا تقيدها حالة الجامع ولا مرشحات الجمهور
function Crawl({ c }) {
  const bots = c?.bots || [];
  const pages = (c?.pages || []).filter((x) => x.label !== OTHER || !x.small);
  const ignored = bots.filter((b) => b.label !== OTHER && robotsOf(b.label) === 'disallow' && Number(b.page_requests || 0) > 0);
  const nameOf = (b) => (b.label === OTHER ? OTHER_AR : <bdi dir="ltr">{b.label === b.class ? 'بلا اسم معلن' : b.label}</bdi>);
  return (
    <section className="la-card" data-testid="vs-crawl">
      <h3>{CRAWL_TITLE}</h3>
      <p className="la-muted vs-note">{CRAWL_NOTE}{c?.last ? ` آخر يوم مسجل ${dateOnly(String(c.last).slice(0, 10))}.` : ''}</p>
      {c?.error ? <Empty compact title={CRAWL_ERR_AR} hint="بقية التقرير سليم؛ أعد المحاولة بعد قليل." />
        : !c || !c.since ? <Empty compact title={CRAWL_OFF_AR} hint="يبدأ بعد تطبيق ترحيل قناة الزحف وأول تشغيل لسير Daily crawl counts." />
        : !bots.length ? <p className="la-muted">لا طلبات بوتات مسجلة في هذه المدة.</p> : (
        <>
          {ignored.length > 0 && <p className="vs-note vs-warn" role="note">طلب صفحات رغم حجبه في <bdi dir="ltr">robots.txt</bdi>: {ignored.map((b) => b.label).join('، ')}</p>}
          <TableWrap><table className="la-table vs-bots" tabIndex={0} aria-label={CRAWL_TITLE}>
            <thead><tr><th scope="col">الاسم</th><th scope="col">الفئة</th><th scope="col">النوع</th><th scope="col">سياسة الزحف</th><th scope="col">الطلبات</th><th scope="col">صفحات</th><th scope="col">أيام</th></tr></thead>
            <tbody>{bots.map((b) => {
              const pol = b.label === OTHER ? null : robotsOf(b.label);
              return (
                <tr key={`${b.class}-${b.label}-${b.cf_category || ''}`}>
                  <td>{nameOf(b)}</td>
                  {/* نص لا زر: مرشح الجمهور لا يقيد هذا القسم (analytics_crawl_report بالموقع والمدة وحدهما) */}
                  <td>{CLASS_AR[b.class] || ''}</td>
                  <td>{AI_KIND_AR[b.ai_kind] || ''}</td>
                  <td>{pol === 'disallow' ? ROBOTS_BLOCKED_AR : pol === 'allow' ? 'مسموح' : ''}</td>
                  <td className="tnum">{cellText(b.requests, b.small)}</td><td className="tnum">{b.paths ?? ''}</td><td className="tnum">{b.days ?? ''}</td>
                </tr>
              );
            })}</tbody>
          </table></TableWrap>
          {pages.length > 0 && (
            <>
              <h4>أكثر ما طُلب من البوتات المعلنة والوكلاء</h4>
              <DimRows dim="" rows={pages.map((x) => ({ ...x, visits: x.requests }))} total={sum(pages, 'requests')} ltr />
            </>
          )}
        </>
      )}
    </section>
  );
}

function Security({ d, f, set, on }) {
  const rej = d.rejections || [];
  const dc0 = (d.datacenter || []).filter((x) => x.small || x.known > 0);
  const dcAll = sum(dc0.filter((x) => !x.small), 'dc'), known = sum(dc0.filter((x) => !x.small), 'known');
  const s = sortOf(f.sort, ['day', 'dc']);
  const dc = [...dc0].sort((a, b) => {
    const x = s.key === 'dc' ? Number(a.dc ?? -1) : String(a.day), y = s.key === 'dc' ? Number(b.dc ?? -1) : String(b.day);
    return (x < y ? -1 : x > y ? 1 : 0) * (s.desc ? -1 : 1);
  });
  return (
    <>
      <p className="vs-answer" data-testid="vs-answer"><b>{securityAnswer(d, on)}</b></p>
      <p className="la-muted vs-note">{SCOPE_NOTE}.</p>
      <div className="stats-grid vs-stats">
        <Stat label="طلبات مرفوضة" value={sum(rej, 'n')} sub="عند الجامع، بلا هوية" pending={!on} />
        <Stat label="أعلى دقيقة" value={Math.max(0, ...(d.rejections_daily || []).map((x) => Number(x.peak_minute || 0)))} sub="مرفوض في دقيقة واحدة، تقريبي" pending={!on} />
        <Stat label="من مراكز البيانات" value={known ? `${pct(dcAll, known)}٪` : NA} sub="من الزيارات معروفة الشبكة" pending={!on} />
        <Stat label="ساعات شاذة" value={(d.anomalies || []).length} sub="زيارات أعلى كثيرًا من المعتاد في آخر 4 أسابيع" />
      </div>
      <div className="la-grid2">
        <section className="la-card"><h3>المرفوض بالسبب</h3>
          {!on ? <p className="la-muted">{PENDING_AR}</p> : !rej.length ? <p className="la-muted">لا مرفوض في هذه المدة.</p> : <DimRows dim="reject" rows={rej.map((r) => ({ label: r.label, visits: Number(r.n), extra: r.last ? `آخره ${dateOnly(String(r.last).slice(0, 10))}` : '' }))} total={sum(rej, 'n')} />}
        </section>
        <section className="la-card"><h3>الساعات الشاذة</h3>
          {!(d.anomalies || []).length ? <p className="la-muted">لا ساعات بزيارات أعلى كثيرًا من المعتاد في آخر 4 أسابيع.</p> : (
            <ul className="vs-list" role="list">{d.anomalies.map((a) => <li key={a.hour}><span className="tnum">{riyadhWhen(a.hour)}</span><b className="tnum">{a.visits}</b><bdi className="la-muted tnum">المعتاد {a.median}</bdi></li>)}</ul>
          )}
        </section>
      </div>
      <section className="la-card"><h3>مراكز البيانات يومًا بيوم</h3>
        {!on ? <p className="la-muted">{PENDING_AR}</p> : !dc.length ? <p className="la-muted">لا بيانات شبكة في هذه المدة (تبدأ مع الجامع).</p> : (
          <TableWrap><table className="la-table" tabIndex={0} aria-label="مراكز البيانات يومًا بيوم">
            <thead><tr><SortTh k="day" label="اليوم" sort={f.sort} keys={['day', 'dc']} set={set} /><SortTh k="dc" label="من مراكز البيانات" sort={f.sort} keys={['day', 'dc']} set={set} /><th scope="col">النسبة</th></tr></thead>
            <tbody>{dc.map((x) => <tr key={x.day}><td>{dateOnly(String(x.day).slice(0, 10))}</td><td className="tnum">{cellText(x.dc, x.small)}</td><td className="tnum"><bdi dir="ltr">{x.small ? NA : `${pct(x.dc, x.known)}٪`}</bdi></td></tr>)}</tbody>
          </table></TableWrap>
        )}
      </section>
      <details className="vs-more"><summary>كيف يعمل؟</summary><p className="la-muted vs-note">طلبات المسح التي لا تنفذ JavaScript (مثل /wp-login.php و/.env) لا تصل الجامع؛ مكانها سجلات حافة Cloudflare، وتُضاف هنا بعد منح الرمز صلاحية قراءة التحليلات.</p></details>
    </>
  );
}

// تغير الصف عن الفترة السابقة (prev_by)، بلا لون للصغير ولا للمخفي في أي من الفترتين
function Change({ dl }) {
  if (!dl) return null;
  const tone = deltaTone(dl);
  return <bdi dir="ltr" className={`la-muted tnum vs-change${tone ? ` vs-${tone}` : ''}`} title={`الفترة السابقة ${dl.prev}`}>{changeText(dl)}</bdi>;
}

// صفوف بعد بنسبة من مجموعها، والنقر يجعل القيمة مرشحًا حين يقبلها الخادم (filterable بقواعده نفسها)
function DimRows({ dim, rows, total, pick, ltr = false, prevMap, filterDim = dim }) {
  return (
    <ul className="vs-list" role="list">{(rows || []).map((r) => {
      const name = labelOf(dim, r.label);
      const can = pick && (filterDim ? filterable(filterDim, r.label) : r.label !== OTHER && r.label != null && r.label !== '');
      const text = ltr && r.label !== OTHER ? <bdi dir="ltr">{name}</bdi> : <span>{name}</span>;
      return (
        <li key={String(r.label)}>
          {can ? <button type="button" className="la-link vs-pick" aria-label={`رشّح: ${name}`} onClick={() => pick(r.label)}>{text}</button> : text}
          {r.extra ? <span className="la-muted vs-extra">{r.extra}</span> : null}
          {prevMap ? <Change dl={rowChange(r, prevMap)} /> : null}
          <Share n={r.visits} total={total} small={r.small} />
        </li>
      );
    })}</ul>
  );
}

// المقام إجمالي الزيارات (total) لا مجموع الصفوف الظاهرة، فلا تبدو قناة 100% وهي جزء؛ وبلا total مجموع الصفوف
// pending: البعد لا مصدر له قبل تفعيل الجامع، فلا «غير معروف 100%» ولا «لا بيانات»
function DimList({ title, dim, rows, pick, ltr = false, empty, total: t0, pending = false, top = TOP, prevMap, teaser = false }) {
  const [all, setAll] = useState(false);
  const list = rows || [];
  const total = Number(t0) > 0 ? Number(t0) : sum(list, 'visits');
  const shown = all ? list : list.slice(0, top);
  return (
    <>
      <h3>{title}</h3>
      {pending ? <p className="la-muted">{PENDING_AR}</p> : !list.length ? <p className="la-muted">{empty || 'لا بيانات في هذه المدة.'}</p> : (
        <>
          <DimRows dim={dim} rows={shown} total={total} ltr={ltr} pick={(v) => pick(dim, v)} prevMap={prevMap} />
          {!teaser && list.length > top && <button type="button" className="btn-sm ghost" aria-expanded={all} onClick={() => setAll(!all)}>{all ? `أفضل ${top}` : `عرض الكل (${list.length})`}</button>}
        </>
      )}
    </>
  );
}

function Landing({ rows, pick, total: t0, on = true, prevMap }) {
  const [all, setAll] = useState(false);
  const list = rows || [];
  const total = Number(t0) > 0 ? Number(t0) : sum(list, 'visits');
  const shown = all ? list : list.slice(0, TOP);
  return (
    <>
      <h3>صفحات الهبوط</h3>
      {on && list.some((x) => x.engaged != null) && <p className="la-muted vs-note">نسبة التفاعل من كل زيارات الصفحة.</p>}
      {!list.length ? <p className="la-muted">لا صفحات هبوط في هذه المدة.</p> : (
        <>
          <DimRows dim="" filterDim="landing" rows={shown.map((x) => ({ ...x, extra: on && x.engaged != null && x.label !== OTHER ? `تفاعل ${pct(x.engaged, x.visits)}٪` : '' }))} total={total} ltr pick={(v) => pick('landing', v)} prevMap={prevMap} />
          {list.length > TOP && <button type="button" className="btn-sm ghost" aria-expanded={all} onClick={() => setAll(!all)}>{all ? `أفضل ${TOP}` : `عرض الكل (${list.length})`}</button>}
        </>
      )}
    </>
  );
}

function PagesV2({ pages: raw, site, pick, total: t0, prevMap, sort, set }) {
  const [all, setAll] = useState(false);
  const keys = ['visits', 'views'];
  const pages = sortRows(raw, sort, keys);
  const total = Number(t0) > 0 ? Number(t0) : sum(pages, 'visits');
  const list = all ? pages : pages.slice(0, TOP);
  return (
    <section className="la-card">
      <h3>أكثر الصفحات زيارة</h3>
      {!pages.length ? <Empty compact title="لا صفحات في هذه المدة" /> : (
        <>
          <p className="la-muted vs-note">النقر على الصفحة يرشح بالقسم الذي يبدأ بها.</p>
          <TableWrap><table className="la-table vs-pages" tabIndex={0} aria-label="أكثر الصفحات زيارة">
            <thead><tr><th scope="col">الصفحة</th>{!site && <th scope="col">الموقع</th>}<SortTh k="visits" label="الزيارات" sort={sort} keys={keys} set={set} /><SortTh k="views" label="المشاهدات" sort={sort} keys={keys} set={set} /><th scope="col">التغير</th></tr></thead>
            <tbody>{list.map((p) => (
              <tr key={p.label === OTHER ? OTHER : p.site + p.path}>
                <td>{p.label === OTHER ? OTHER_AR : filterable('path', p.path) ? <button type="button" className="la-link vs-pick" aria-label={`رشّح بالقسم ${p.path}`} onClick={() => pick('path', p.path)}><bdi dir="ltr">{p.path}</bdi></button> : <bdi dir="ltr">{p.path}</bdi>}</td>
                {!site && <td>{p.label === OTHER ? '' : siteName(p.site)}</td>}<td><Share n={p.visits} total={total} small={p.small} /></td><td className="tnum">{cellText(p.views, p.small)}</td>
                <td>{p.label === OTHER ? '' : <Change dl={rowChange(p, prevMap, `${p.site}\u0000${p.path}`)} />}</td>
              </tr>
            ))}</tbody>
          </table></TableWrap>
          {raw.filter((p) => p.label !== OTHER).length >= PAGES_CAP && <p className="la-muted vs-note">يعرض أعلى {PAGES_CAP} صفحة.</p>}
          {pages.length > TOP && <button type="button" className="btn-sm ghost" aria-expanded={all} onClick={() => setAll(!all)}>{all ? `أفضل ${TOP}` : `عرض الكل (${pages.length})`}</button>}
        </>
      )}
    </section>
  );
}

// منشئ روابط UTM: واتساب ولينكدإن والبريد لا ترسل مُحيلًا، فالرابط الموسوم وحده يفصلها عن «المباشر»
function UtmBuilder({ on = true }) {
  const [v, setV] = useState({ base: UTM_DEFAULT_BASE, source: 'whatsapp', medium: 'social', campaign: '', content: '' });
  const [copied, setCopied] = useState(false);
  const url = utmUrl(v.base, v);
  const measured = measuredBase(v.base);
  const translit = ['source', 'medium', 'campaign', 'content'].some((k) => utmTransliterated(v[k]));
  const field = (k, label, ph) => (
    <label className="vs-utm-field"><span>{label}</span><input className="filter-select" dir="ltr" value={v[k]} placeholder={ph} onChange={(e) => { setCopied(false); setV({ ...v, [k]: e.target.value }); }} /></label>
  );
  return (
    <section className="la-card vs-utm" aria-labelledby="vs-utm-t">
      <h3 id="vs-utm-t">منشئ روابط الحملات (UTM)</h3>
      <p className="la-muted vs-note">واتساب ولينكدإن والبريد لا ترسل مصدرها، فتظهر «مباشرًا». شارك الرابط الموسوم لتظهر حملتك باسمها.</p>
      {!on && <p className="la-muted vs-note" data-testid="vs-utm-off">الحملات تُسجَّل بأسمائها حين يُفعَّل الجامع، فشارك الروابط الموسومة من الآن.</p>}
      <div className="la-row vs-utm-presets" role="group" aria-label="قوالب جاهزة">
        {UTM_PRESETS.map(([s, m, l]) => <button key={s} type="button" className={`btn-sm ghost${v.source === s ? ' on' : ''}`} onClick={() => setV({ ...v, source: s, medium: m })}>{l}</button>)}
      </div>
      <div className="la-grid2 vs-utm-grid">
        <label className="vs-utm-field"><span>الصفحة</span>
          <select className="filter-select" value={UTM_BASES.some(([u]) => u === v.base) ? v.base : ''} onChange={(e) => { setCopied(false); setV({ ...v, base: e.target.value || v.base }); }}>
            {UTM_BASES.map(([u, l]) => <option key={u} value={u}>{l}</option>)}
            {!UTM_BASES.some(([u]) => u === v.base) && <option value="">صفحة أخرى</option>}
          </select>
        </label>
        {field('base', 'رابط الصفحة', UTM_DEFAULT_BASE)}
        {field('source', 'المصدر', 'whatsapp')}
        {field('medium', 'الوسيط', 'social')}
        {field('campaign', 'الحملة', 'cohort-2027')}
        {field('content', 'المحتوى (اختياري)', 'group-a')}
      </div>
      {v.base && !measured && <p className="vs-note vs-warn" role="note" data-testid="vs-utm-unmeasured">هذه الصفحة خارج المواقع المقيسة، فلا تُسجَّل زيارات حملتها.</p>}
      {translit && <p className="la-muted vs-note" data-testid="vs-utm-latin">الحروف غير اللاتينية تُكتب لاتينية في الرابط، فاكتب الحملة بالإنجليزية إن أردت اسمًا محددًا.</p>}
      {url ? (
        <div className="la-row vs-utm-out"><code dir="ltr" className="vs-utm-url">{url}</code>
          <button type="button" className="btn-sm" onClick={() => {
            // writeText وعد: «نُسخ» بعد نجاحه وحده، والفشل يقول ذلك
            Promise.resolve().then(() => navigator.clipboard.writeText(url)).then(() => setCopied(true), () => setCopied('fail'));
          }}>{copied === true ? 'نُسخ' : copied === 'fail' ? 'تعذّر النسخ، انسخه يدويًا' : 'انسخ الرابط'}</button></div>
      ) : <p className="la-muted" role="status">اختر صفحة من مواقعنا، وأدخل مصدرًا ووسيطًا وحملة.</p>}
    </section>
  );
}

// هيكل التحميل الأول: بطاقات بارتفاع بطاقات التقرير نفسها (خمس إحصاءات ورسم ولوحتان) فلا تقفز الصفحة حين يصل الرد.
// يعلن التحميل مرة واحدة نصًا مقروءًا، والباقي مخفي عن قارئ الشاشة.
export function VisitsSkeleton() {
  return (
    <div className="vs-skel" data-testid="vs-skeleton" role="status" aria-busy="true">
      <span className="sr-only">جارٍ التحميل</span>
      <div className="stats-grid vs-stats" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((i) => <div key={i} className="stat-card"><span className="sk" /><div className="stat-value"><span className="sk sk-lg" /></div><span className="sk" /></div>)}
      </div>
      <section className="la-card vs-chart-card" aria-hidden="true"><span className="sk" /></section>
      <div className="la-grid2" aria-hidden="true">
        <section className="la-card vs-skel-panel"><span className="sk" /><span className="sk" /><span className="sk" /></section>
        <section className="la-card vs-skel-panel"><span className="sk" /><span className="sk" /><span className="sk" /></section>
      </div>
    </div>
  );
}

// الشكل السابق (قبل ترحيل 20261130100000): كما كانت الصفحة
function LegacyReport({ d, days, site }) {
  const daily = fillDays(d.daily, d.days || days);
  const visits = sum(daily, 'visits');
  const views = sum(daily, 'views');
  return (
    <>
      <div className="stats-grid vs-stats">
        <div className="stat-card"><div className="stat-label">الزيارات</div><div className="stat-value tnum">{visits}</div><div className="stat-sub">الزيارة تبويب متصفح لا شخص</div></div>
        <div className="stat-card"><div className="stat-label">مشاهدات الصفحات</div><div className="stat-value tnum">{views}</div><div className="stat-sub">كل الصفحات</div></div>
        <div className="stat-card"><div className="stat-label">صفحات لكل زيارة</div><div className="stat-value tnum">{visits ? (views / visits).toFixed(1) : '0'}</div><div className="stat-sub">عمق التصفح</div></div>
        <div className="stat-card"><div className="stat-label">متوسط يومي</div><div className="stat-value tnum">{Math.round(visits / daily.length)}</div><div className="stat-sub">زيارة في اليوم</div></div>
      </div>
      <section className="la-card vs-chart-card">
        <h3>الزيارات يومًا بيوم</h3>
        {visits ? <DailyChart daily={daily} /> : <Empty compact title="لا زيارات في هذه المدة" hint="جرّب مدة أطول أو موقعًا آخر." />}
      </section>
      <div className="la-grid2">
        <Pages pages={mergePages(d.pages)} site={site} />
        <section className="la-card">
          <Sources refs={mergeRefs(d.referrers)} />
          <Devices devices={d.devices || []} />
        </section>
      </div>
    </>
  );
}

// ── الرسم: أعمدة حتى 30 يومًا، وخط بمساحة عند 90. محور بأعلى قيمة، وتاريخا البداية والنهاية، وتلميح باللمس والمؤشر
// والأسهم (التركيز على الرسم كله، لا 90 محطة تبويب)، وبديل نصي و«عرض كجدول» ──
// اليوم المخفي (أقل من 5 زيارات، small) أثر باهت بارتفاع ثابت لا صفر، وتلميحه وجدوله «أقل من 5»، ومفتاحه تحت الرسم
const W = 600, H = 150, STUB = 6;
function DailyChart({ daily }) {
  const [at, setAt] = useState(null);
  const [kb, setKb] = useState(false);
  const [table, setTable] = useState(false);
  const ref = useRef(null);
  const n = daily.length;
  const max = Math.max(1, ...daily.map((x) => x.visits));
  const peak = daily.reduce((a, x) => (x.visits > a.visits ? x : a), daily[0]);
  const step = W / n;
  const anySmall = daily.some((x) => x.small);
  // RTL: اليوم الأول على اليمين
  const xOf = (i) => W - (i + 0.5) * step;
  const yOf = (v) => H - (v / max) * (H - 6);
  const area = n > 32;
  const pick = (clientX) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r || !r.width) return;
    const i = Math.floor(((r.right - clientX) / r.width) * n);
    setAt(Math.min(n - 1, Math.max(0, i)));
  };
  const onKey = (e) => {
    const k = { ArrowLeft: 1, ArrowRight: -1, Home: -n, End: n }[e.key];
    if (k == null) return;
    e.preventDefault();
    setKb(true);
    setAt((i) => Math.min(n - 1, Math.max(0, (i ?? n - 1) + k)));
  };
  const cur = at == null ? null : daily[at];
  const vText = (x) => (x.small ? SMALL_AR : x.visits);
  const summary = `الزيارات اليومية من ${dateOnly(daily[0].day)} إلى ${dateOnly(daily[n - 1].day)}، أعلاها ${max} في ${dateOnly(peak.day)}${anySmall ? '، وأيام أقل من 5 مخفية' : ''}`;
  const line = daily.map((x, i) => `${xOf(i).toFixed(1)},${yOf(x.visits).toFixed(1)}`).join(' ');
  return (
    <>
      <p className="sr-only" aria-live="polite">{kb && cur ? `${weekDay(cur.day)}: ${vText(cur)} زيارة${cur.small ? '' : `، ${cur.views} مشاهدة`}` : ''}</p>
      <p className="vs-tip tnum">{cur ? (cur.small ? <>{weekDay(cur.day)}: <b>{SMALL_AR}</b> زيارات</> : <>{weekDay(cur.day)}: <b>{cur.visits}</b> زيارة، {cur.views} مشاهدة</>) : <span className="la-muted">المس الرسم أو مرّر عليه، أو ركّز عليه واستعمل الأسهم</span>}</p>
      <div className="vs-chart">
        <span className="vs-axis-max tnum" aria-hidden="true">{max}</span>
        <svg ref={ref} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={summary} tabIndex={0}
          onPointerMove={(e) => { setKb(false); pick(e.clientX); }} onPointerDown={(e) => { setKb(false); pick(e.clientX); }} onPointerLeave={(e) => e.pointerType === 'mouse' && setAt(null)}
          onKeyDown={onKey} onFocus={() => { setKb(true); setAt((i) => i ?? n - 1); }} onBlur={() => { setKb(false); setAt(null); }}>
          <line x1="0" x2={W} y1={H - 0.5} y2={H - 0.5} className="vs-base" />
          <line x1="0" x2={W} y1={6} y2={6} className="vs-grid" />
          {area ? (
            <>
              <polygon className="vs-area" points={`${xOf(0)},${H} ${line} ${xOf(n - 1)},${H}`} />
              <polyline className="vs-line" points={line} />
            </>
          ) : daily.map((x, i) => (x.small ? null
            : <rect key={x.day} className={`vs-bar${i === at ? ' is-on' : ''}`} x={xOf(i) - step * 0.38} width={step * 0.76} y={yOf(x.visits)} height={H - yOf(x.visits)} />
          ))}
          {daily.map((x, i) => (x.small ? <rect key={`s${x.day}`} className={`vs-bar-small${i === at ? ' is-on' : ''}`} data-small="1" x={xOf(i) - step * 0.38} width={step * 0.76} y={H - STUB} height={STUB}><title>{SMALL_AR}</title></rect> : null))}
          {/* العمود المختار يكفيه لونه، والخط لما لا عمود له: المساحة واليوم الخالي */}
          {cur && (area || (!cur.small && !cur.visits)) && <line className="vs-cursor" x1={xOf(at)} x2={xOf(at)} y1="0" y2={H} />}
        </svg>
        <div className="vs-axis-x la-muted" aria-hidden="true"><span>{dateOnly(daily[0].day)}</span><span>{dateOnly(daily[n - 1].day)}</span></div>
      </div>
      {anySmall && <p className="la-muted vs-legend" data-testid="vs-legend"><span className="vs-swatch" aria-hidden="true" /> يوم بأقل من 5 زيارات: عدده مخفي</p>}
      <button type="button" className="btn-sm ghost vs-astable" aria-expanded={table} onClick={() => setTable(!table)}>{table ? 'أخفِ الجدول' : 'عرض كجدول'}</button>
      {table && (
        <TableWrap><table className="la-table vs-table" tabIndex={0} aria-label="الزيارات يومًا بيوم">
          <thead><tr><th scope="col">اليوم</th><th scope="col">الزيارات</th><th scope="col">المشاهدات</th></tr></thead>
          <tbody>{[...daily].reverse().map((x) => <tr key={x.day}><td>{dateOnly(x.day)}</td><td className="tnum">{x.small ? SMALL_AR : x.visits}</td><td className="tnum">{x.small ? SMALL_AR : x.views}</td></tr>)}</tbody>
        </table></TableWrap>
      )}
    </>
  );
}

// عدد ونسبة مع شريط خلفي بالنسبة من المجموع (لا من أكبر قيمة)
// الخلية المخفية (أقل من 5) بلا رقم ولا نسبة ولا شريط
const Share = ({ n, total, small = false }) => (small || n == null
  ? <span className="vs-share"><b className="la-muted">{SMALL_AR}</b></span>
  : <span className="vs-share"><span className="vs-share-bar" aria-hidden="true" style={{ width: `${pct(n, total)}%` }} /><b className="tnum">{n}</b><bdi dir="ltr" className="la-muted tnum">{pct(n, total)}٪</bdi></span>);

function Pages({ pages, site }) {
  const [all, setAll] = useState(false);
  const total = sum(pages, 'visits');
  const list = all ? pages : pages.slice(0, TOP);
  return (
    <section className="la-card">
      <h3>أكثر الصفحات زيارة</h3>
      {!pages.length ? <Empty compact title="لا صفحات في هذه المدة" /> : (
        <>
          <TableWrap><table className="la-table vs-pages" tabIndex={0} aria-label="أكثر الصفحات زيارة">
            <thead><tr><th scope="col">الصفحة</th>{!site && <th scope="col">الموقع</th>}<th scope="col">الزيارات</th><th scope="col">المشاهدات</th></tr></thead>
            <tbody>{list.map((p) => (
              <tr key={p.site + p.path}><td><bdi dir="ltr">{p.path}</bdi></td>{!site && <td>{siteName(p.site)}</td>}<td><Share n={p.visits} total={total} /></td><td className="tnum">{p.views}</td></tr>
            ))}</tbody>
          </table></TableWrap>
          {pages.length > TOP && <button type="button" className="btn-sm ghost" aria-expanded={all} onClick={() => setAll(!all)}>{all ? `أفضل ${TOP}` : `عرض الكل (${pages.length})`}</button>}
        </>
      )}
    </section>
  );
}

function Sources({ refs }) {
  const [all, setAll] = useState(false);
  const total = sum(refs, 'visits');
  const list = all ? refs : refs.slice(0, TOP);
  return (
    <>
      <h3>من أين يأتون</h3>
      {!refs.length ? <Empty compact title="لا مصادر في هذه المدة" /> : (
        <>
          <ul className="vs-list" role="list">{list.map((r) => <li key={r.label}>{r.label === DIRECT ? <span>{r.label}</span> : <bdi dir="ltr">{r.label}</bdi>}<Share n={r.visits} total={total} /></li>)}</ul>
          {refs.length > TOP && <button type="button" className="btn-sm ghost" aria-expanded={all} onClick={() => setAll(!all)}>{all ? `أفضل ${TOP}` : `عرض الكل (${refs.length})`}</button>}
        </>
      )}
    </>
  );
}

function Devices({ devices }) {
  const total = sum(devices, 'visits');
  return (
    <>
      <h3>بأي جهاز</h3>
      {!total ? <p className="la-muted">لا أجهزة في هذه المدة.</p> : (
        <p className="vs-devices tnum">{[...devices].sort((a, b) => b.visits - a.visits).map((r, i) => <React.Fragment key={r.label || i}>{i > 0 && '، '}{DEVICE[r.label] || r.label || 'غير معروف'} <bdi dir="ltr">{pct(r.visits, total)}٪</bdi></React.Fragment>)}</p>
      )}
    </>
  );
}
