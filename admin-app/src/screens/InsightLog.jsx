// ════════════════════════════════════════════════════════════════
// ماذا تغيّر: سجل التدقيق كله مجمّعًا بأيامه
// ════════════════════════════════════════════════════════════════
// الفلترة على الخادم (المجال والفاعل والمدة والدفعة) لأن السجل أكبر من أن يُحمَّل كله، والبحث فيما وصل منه.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { dateTime, L } from '../leaders.js';
import ExportButton from '../ExportButton.jsx';
import FilterBar, { useFilters } from '../FilterBar.jsx';
import { applyFilters } from '../filters.js';
import { openFromList } from '../review-queue.js';
import { ActionError, Empty, LoadError, Spinner } from '../ui.jsx';
import { timeOnly } from '../dates.js';
import { areaAr, byAr, byDay, eventAr } from '../insight-view.js';
import { ACTOR_AR, CHANGE_AREAS } from '../../../supabase/functions/leaders-api/insight.js';
import { PERSON_QUEUE_AR } from '../../../supabase/functions/leaders-api/labels.js';

const COLS = [
  { key: 'at', label: 'الوقت', width: 22, get: (c) => dateTime(c.at) }, { key: 'area', label: 'المجال', width: 16, get: areaAr }, { key: 'text', label: 'ما حدث', width: 36, get: eventAr },
  { key: 'who', label: 'المشارك', width: 26, get: (c) => c.who }, { key: 'by', label: 'من', width: 28, get: byAr }, { key: 'detail', label: 'تفصيل', width: 40, get: (c) => c.detail },
];
const DAYS = '7';

/** السجل وفلاتره. في الشاشة لا في التبويب لأن جملة المشهد تُكتب منه، ولا يُطلب إلا والتبويب مفتوح (on) */
export function useChanges(on) {
  const [f, setF, clearF, replaceF] = useFilters(['q', 'area', 'actor', 'days', 'cohort'], {}, { scope: 'insight-changes', url: false, defaults: { days: DAYS } });
  const [d, setD] = useState(null);
  const [busy, setBusy] = useState(false);
  const [tries, setTries] = useState(0);
  const [moreErr, setMoreErr] = useState('');
  const query = useCallback((before) => L('admin.changes', { area: f.area || undefined, actor_type: f.actor || undefined, days: f.days ? Number(f.days) : undefined, cohort_id: f.cohort || undefined, ...(before ? { before } : {}) }), [f.area, f.actor, f.days, f.cohort]);
  // تغيّرت الفلاتر أثناء «حمّل الأقدم»: ما يصل لقائمة أخرى، فلا يُلحق بهذه ولا يُكتب تعذره فوقها ولا يعطل زرها
  const list = useRef(0);
  useEffect(() => {
    if (!on) return undefined;
    let live = true;
    list.current += 1;
    setD(null); setMoreErr(''); setBusy(false);
    query().then((r) => { if (live) setD(r); });
    return () => { live = false; };
  }, [on, query, tries]);
  const more = async () => {
    const mine = list.current;
    setBusy(true);
    const r = await query(d.next);
    if (mine !== list.current) return;
    setBusy(false);
    setMoreErr(r.success ? '' : r.message || 'تعذّر الاتصال بالخادم');
    if (r.success) setD({ ...r, changes: [...d.changes, ...r.changes] });
  };
  return { f, setF, clearF, replaceF, d, busy, more, moreErr, retry: () => setTries((n) => n + 1), all: (d?.success && d.changes) || [], filtered: !!(f.area || f.actor || f.cohort) };
}

/** cohorts: دفعات «بالدفعة» نفسها. فلتر الدفعة يعرض ما جرى على أعضائها وما فعلوه، وما جرى عليها وعلى جلساتها */
export default function InsightLog({ log, onPerson, cohorts = [] }) {
  const { f, setF, clearF, replaceF, d, busy, more, moreErr, retry, all } = log;
  const fields = useMemo(() => [
    { key: 'days', label: 'المدة', all: 'كل المدة', near: 'كل المدة', get: () => f.days, options: [['1', 'آخر يوم'], [DAYS, 'آخر 7 أيام'], ['30', 'آخر 30 يومًا'], ['90', 'آخر 90 يومًا']] },
    { key: 'area', label: 'المجالات', near: 'كل المجالات', aria: 'المجال', get: (c) => c.area, options: Object.entries(CHANGE_AREAS) },
    { key: 'cohort', label: 'الدفعات', near: 'كل الدفعات', aria: 'الدفعة', get: () => f.cohort, options: cohorts.map((c) => [c.key, c.name]) },
    { key: 'actor', label: 'الفاعلين', near: 'كل الفاعلين', aria: 'الفاعل', get: (c) => c.actor_type, options: Object.entries(ACTOR_AR) },
  ], [f.days, f.cohort, cohorts]);
  const rows = applyFilters(all, { fields: [], text: (c) => [eventAr(c), c.who, byAr(c), c.detail, areaAr(c)].join(' ') }, { q: f.q });
  // تعذّر التحميل ليس «لا أحداث»: الرسالة وزرها وحدهما
  if (d && !d.success) return <LoadError message={d.message} onRetry={retry} />;
  const open = (id) => { openFromList(id, { ids: rows.map((x) => x.participant_id), label: PERSON_QUEUE_AR.changes }); onPerson(id); };
  return (
    <>
      <div className="ins-tools">
        <FilterBar calm inline={['days', 'area', 'cohort', 'actor']} quiet={f.days === DAYS ? ['days'] : []} scope="insight-changes" state={f} set={setF} clear={clearF} replace={replaceF} fields={fields} shown={rows.length} total={all.length} known={!!d} noun="حدث" placeholder="ابحث في الأحداث المعروضة"
          actions={<ExportButton scope="insight-changes" className="stg-act" meta={{ kind: 'LOG', title: 'سجل التغييرات', sheet: 'السجل', file: 'Changes' }} columns={COLS} all={all} filtered={rows} noun="حدث" />} />
      </div>
      {!d ? <Spinner /> : !rows.length ? <Empty compact title={all.length ? 'لا أحداث لهذا البحث' : 'لا أحداث في هذه المدة'} hint="وسّع المدة أو غيّر المجال." /> : byDay(rows).map((day) => (
        <section key={day.key} className="ins-day">
          <h2>{day.name}</h2>
          <ol>
            {day.rows.map((c) => {
              const text = eventAr(c);
              return (
                <li key={c.id}>
                  <time dateTime={c.at} title={dateTime(c.at)}>{timeOnly(c.at)}</time>
                  <p className="stg-n">{c.participant_id ? <><button type="button" onClick={() => open(c.participant_id)}>{c.who || 'ملف المشارك'}</button> <small>{[text, c.detail].filter(Boolean).join('، ')}</small></> : <>{text}{c.detail && <> <small>{c.detail}</small></>}</>}</p>
                  <div className="ins-where"><p>{areaAr(c)}</p><p className="stg-m"><bdi>{byAr(c)}</bdi></p></div>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
      <ActionError lead="تعذّر تحميل الأقدم" message={moreErr} onRetry={more} busy={busy} />
      {d?.success && d.more && !moreErr && <button className="stg-act ins-more" type="button" disabled={busy} onClick={more}>{busy ? 'جارٍ التحميل…' : 'حمّل الأقدم'}</button>}
    </>
  );
}
