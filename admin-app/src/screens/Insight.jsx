// ════════════════════════════════════════════════════════════════
// مواضع التعثر: أين توقف المشاركون (بالجهة وبالدفعة)، وحِمل الخبراء، وماذا تغيّر
// ════════════════════════════════════════════════════════════════
// قراءة فقط. الحساب كله في الخادم (insight.js): لا تعريف هنا لمرحلة ولا لحِمل ولا لنص حدث، وقواعد العرض في insight-view.js.
// كل رقم في المجرى والجدول رابط إلى قائمة المشاركين بالفلتر نفسه، فالرقم وما وراءه مصدر واحد.
// التصميم اعتمده المالك في 2026-12-26: مجرى واحد يتفرع عند كل محطة، والذهبي وحده لما ينتظر الإدارة.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { L } from '../leaders.js';
import { encodeState, rememberState } from '../filters.js';
import { Empty, LoadError, Spinner } from '../ui.jsx';
import { stageFilter } from '../../../supabase/functions/leaders-api/insight.js';
import { ADMIN_NAV_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { parseRoute, readQuery, writeQuery } from '../route.js';
import { metricDef, MetricLabel, metricValue } from '../MetricInfo.jsx';
import { Stage, StagePage } from '../Stage.jsx';
import { changesSay, loadSay, pipelineSay, reviewAr, showStuckAr, STOP_AR } from '../insight-view.js';
import InsightFlow from './InsightFlow.jsx';
import InsightMatrix, { pipelineRows } from './InsightMatrix.jsx';
import InsightLoad, { useLoadFilters } from './InsightLoad.jsx';
import InsightLog, { useChanges } from './InsightLog.jsx';
import '../insight.css';

export { pipelineRows };
const VIEWS = [['org', 'بالجهة'], ['cohort', 'بالدفعة'], ['experts', 'حِمل الخبراء'], ['changes', 'ماذا تغيّر']];
// التبويب في الرابط (‎?tab=changes‎) فيُحفظ ويُرسل. «بالجهة» بلا سؤال، ورابط الدفعة (‎?cohort=‎) يفتح «بالدفعة»
const tabFromQuery = () => { const t = new URLSearchParams(readQuery()).get('tab'); return VIEWS.some(([k]) => k === t) ? t : null; };
const writeTab = (v) => writeQuery(v === 'org' ? '' : `tab=${v}`);
const scopeOf = (group, key) => (key === 'all' ? {} : { [group]: key });
const viewHref = (group, key, view) => `#/leaders/participants?${encodeState({ view, ...scopeOf(group, key) })}`;
const listHref = (group, key, stage) => `#/leaders/participants?${encodeState({ ...scopeOf(group, key), ...(stage ? stageFilter(stage) : {}) })}`;

// الدفعة من الرابط (#/leaders/insight?cohort=<id>، من بطاقة «أين توقفوا» في ملف الدفعة): تُفتح «بالدفعة» عليها وحدها
export const cohortFromQuery = (qs = readQuery()) => new URLSearchParams(qs).get('cohort') || null;
// صف الدفعة المختارة من «بالدفعة»، أو null إن لم تُختر أو خلت أو أُغلقت
export const focusedGroup = (byCohort, focus) => (focus ? (byCohort?.groups || []).find((g) => g.key === focus) || null : null);
// دفعات فلتر «ماذا تغيّر»: دفعات «بالدفعة» بأسمائها، بلا «بلا دفعة» (لا أعضاء يُسأل عنهم السجل)
export const changeCohorts = (d) => (d?.success ? (d.by_cohort?.groups || []).filter((g) => g.key !== 'none') : []);

export default function Insight({ onPerson, onExpert, onTab }) {
  // دفعة من الرابط تفتح «بالدفعة» عليها، ولا تغيّر القسم المحفوظ للزيارة التالية
  const [focus, setFocus] = useState(() => cohortFromQuery());
  const [view, setView] = useState(() => { const t = tabFromQuery(); if (focus || t) return focus ? 'cohort' : t; try { const kept = sessionStorage.getItem('mi_admin_insight_view'); return VIEWS.some(([k]) => k === kept) ? kept : 'org'; } catch { return 'org'; } });
  // القسم المحفوظ من زيارة سابقة يُكتب في الرابط، فالرابط يقول ما يُعرض
  useEffect(() => { if (!focus) writeTab(view); }, []); // eslint-disable-line
  const now = useRef(view);
  useEffect(() => { now.current = view; });
  const [d, setD] = useState(null);
  const load = useCallback(async () => { setD(null); setD(await L('admin.insight', {})); }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    // الرابط هو المصدر: دفعة فيه تُفتح عليها، وغيابها (رجوع إلى #/leaders/insight أو حذفها من الرابط) يعيد كل الدفعات
    // وتبويب الرابط يُتبع كذلك. عنوان صفحة أخرى (مغادرة الشاشة) لا يُقرأ هنا
    const on = () => {
      if (parseRoute(window.location.hash).tab !== 'insight') return;
      const c = cohortFromQuery(), v = c ? 'cohort' : tabFromQuery() || now.current;
      setFocus(c); setView(v);
      if (!c) writeTab(v);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const pick = (v) => { setView(v); if (v !== 'cohort' && focus) setFocus(null); if (v !== 'cohort' || !focus) writeTab(v); try { sessionStorage.setItem('mi_admin_insight_view', v); } catch { /* اختياري */ } };
  // الزر يختفي مع الاختيار، فيعود التركيز إلى التبويب الذي هو فيه
  const clearFocus = () => { setFocus(null); writeTab('cohort'); document.getElementById('ins-tab-cohort')?.focus(); };
  const flt = useLoadFilters();
  const log = useChanges(view === 'changes');
  const cohorts = useMemo(() => changeCohorts(d), [d]);

  const ready = d?.success ? d : null, failed = !!d && !d.success;
  const focused = ready ? focusedGroup(ready.by_cohort, focus) : null;
  const lost = !!ready && !!focus && !focused;
  // المشهد للدفعة المختارة وحدها إن وُجدت، وإلا للجميع
  const t = ready && !lost ? focused || ready.by_org.total : null;
  // أصحاب الرقم: كلهم، أو أهل الدفعة المختارة
  const [by, who] = focused ? ['cohort', focused.key] : ['org', 'all'];

  const pipeline = () => {
    if (failed) return { say: 'تعذّرت قراءة مواضع التعثر' };
    if (!ready) return { say: 'نقرأ أين توقف المشاركون', busy: true };
    const more = focus && (
      <p className="ins-pick" role="status">
        <span>{focused ? <>الدفعة: <b>{focused.name}</b>{focused.org ? `، ${focused.org}` : ''}</> : 'لا مشاركين في هذه الدفعة بعد، أو لم تعد موجودة.'}</span>
        <button type="button" className="stg-go2" onClick={clearFocus}>كل الدفعات</button>
      </p>
    );
    if (lost) return { say: 'لا أرقام لهذه الدفعة', more };
    // أرقام القاموس كما ردها الخادم (metrics.js)، والمجهول لا يُقال
    const waiting = metricValue(t.metrics, 'awaiting_admin'), registered = metricValue(t.metrics, 'registered');
    const { gold, rest } = pipelineSay({ total: t.total, waiting, stuck: t.stuck });
    // «بانتظار قرار إداري» محطتان في قائمتين: الفعل يفتح القبول، وإن خلا يفتح من ينتظر بدء دفعته
    const { approval, placed } = t.stages;
    return {
      say: <>{gold && <em className="ins-gold" data-metric="awaiting_admin">{gold}</em>}{rest}</>, more,
      act2: t.stuck > 0 && <a className="stg-go2" href={viewHref(by, who, 'stuck')}>{showStuckAr(t.stuck)}<span className="sr-only">، من لم يُنهِ القياس</span></a>,
      act: approval > 0 ? <a className="stg-go" href={listHref(by, who, 'approval')}>{reviewAr(approval)}</a> : placed > 0 ? <a className="stg-go" href={listHref(by, who, 'placed')}>اعرض من {STOP_AR.placed}</a> : null,
      // «المسجلون» رابط بلا فلتر: ما تُرك في قائمة المشاركين يُمحى، فلا تفتح على فلتر قديم وعدد غير هذا
      fig: t.total > 0 && <InsightFlow total={t} registered={registered} stageHref={(k) => listHref(by, who, k)} allHref={listHref(by, who)} onAll={who === 'all' ? () => rememberState('participants', {}) : undefined} />,
    };
  };
  const experts = () => {
    if (failed) return { say: 'تعذّرت قراءة حِمل الخبراء' };
    if (!ready) return { say: 'نقرأ حِمل الخبراء', busy: true };
    const free = ready.experts.some((e) => e.state === 'free');
    // الفعل نفسه يعيد الجميع في مكانه، فلا يسقط التركيز
    return { say: loadSay(ready.experts), act: free && <button type="button" className={flt.onlyFree ? 'stg-go2' : 'stg-go'} onClick={() => flt.free(!flt.onlyFree)}>{flt.onlyFree ? 'اعرض كل الخبراء' : 'اعرض من لديه متسع'}</button> };
  };
  const changes = () => {
    if (!log.d) return { say: 'نقرأ السجل', busy: true };
    return log.d.success ? changesSay(log.all, { more: log.d.more, filtered: log.filtered }) : { say: 'تعذّرت قراءة السجل' };
  };
  const counts = ready && { org: ready.by_org.groups.length, cohort: ready.by_cohort.groups.length, experts: ready.experts.length };
  const flow = view === 'org' || view === 'cohort';
  const head = flow ? pipeline() : view === 'experts' ? experts() : changes();
  // «اعرض السبعة» قبل الذهبي في المشهد، كترتيبهما على الشاشة
  const { act, act2, ...stage } = head;
  return (
    <div className="ins">
      <Stage title="مواضع التعثر" id="ins-h" className="ins-stage" low brief={!flow} aria="ins" tabsLabel="أقسام مواضع التعثر" on={view} onTab={pick}
        tabs={VIEWS.map(([key, label]) => ({ key, label, n: counts?.[key] }))} {...stage} act={act2 || act} act2={act2 ? act : null}
        links={<button type="button" data-testid="analytics-moved" aria-label={ADMIN_NAV_AR.analyticsOpen} onClick={() => onTab?.('analytics')}>{ADMIN_NAV_AR.analytics}</button>} />
      <div role="tabpanel" id={`ins-panel-${view}`} aria-labelledby={`ins-tab-${view}`}>
        <StagePage className="ins-pg">
          {view === 'changes' ? <InsightLog log={log} onPerson={onPerson} cohorts={cohorts} />
            : !d ? <Spinner />
              : failed ? <LoadError message={d.message} onRetry={load} />
                : view === 'experts' ? <InsightLoad experts={ready.experts} flt={flt} onExpert={onExpert} />
                  : lost ? null
                    : !t.total ? <Empty title="لا مشاركين بعد" hint="يظهر هنا توزيعهم على مراحل الرحلة حين يسجّل أولهم." />
                      : (
                        <>
                          <InsightMatrix key={view} data={view === 'org' ? ready.by_org : ready.by_cohort} group={view} noun={view === 'org' ? 'الجهة' : 'الدفعة'} only={focused?.key || null} listHref={(key, stage) => listHref(view, key, stage)} />
                          <details className="ins-how"><summary>كيف تُحسب هذه الأرقام؟</summary>
                            <dl>
                              <div><dt><MetricLabel k="registered" /></dt><dd>{metricDef('registered')}</dd></div>
                              <div><dt><MetricLabel k="awaiting_admin" /></dt><dd>{metricDef('awaiting_admin')}</dd></div>
                              <div><dt>لم يُنهوا القياس</dt><dd>لم يكملوا الملف، أو لم يبدؤوا القياس، أو بدؤوه ولم يُنهوه.</dd></div>
                              <div><dt>اعتُمد مسارهم</dt><dd>نسبتهم من القائمين، بلا الموقوفين والمنسحبين، ومن مستواه مبدئي لا يُعد حتى يثبت.</dd></div>
                              <div><dt>نشطون هذا الأسبوع</dt><dd>من دخل المنصة في آخر 7 أيام، ونسبتهم من القائمين.</dd></div>
                            </dl>
                          </details>
                        </>
                      )}
        </StagePage>
      </div>
    </div>
  );
}
