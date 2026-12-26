// ════════════════════════════════════════════════════════════════
// ملف الدفعة برابطه (#/leaders/programs/<id>): المكان الواحد لكل ما يخص الدفعة (التصميم المعتمد 2026-12-24)
// ════════════════════════════════════════════════════════════════
// الرأس: اسمها ومحطاتها بأعداد من جاوز كلًّا منها، وفعل واحد. «المتابعة»: من لم يكمل مرحلة اليوم وأرقامها وما يأتي. «المشاركون»: صف لكل عضو
// (CohortRoster.jsx). «المواعيد»: جلساتها. «الفريق» و«الرحلة»: الشاشتان القائمتان نفساهما. «الإعداد»: جاهزيتها بندًا بندًا مع زر الضبط
// (cohort-hub.js)، ثم كل إعداداتها. النوافذ نفسها التي في القائمة وفي صفحة الجهة، فلا مدخل ثانٍ لأي إعداد.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { L } from '../leaders.js';
import { dayOnly, riyadhDay, riyadhTime } from '../dates.js';
import { cohortStateAr } from '../methodology.js';
import { Empty, Spinner, useCopy, useUI } from '../ui.jsx';
import { Stage, StagePage } from '../Stage.jsx';
import { teamCount } from '../team.js';
import { DEPUTY_PENDING_AR, hubSummary, KIND_AR } from '../cohort-hub.js';
import { COHORT_TABS, cohortTab, followShow, followStage, tabQuery } from '../cohort-journey.js';
import { attention, comingUp, leftAr, mainAct, nobodyIn, peopleAr, remindable, rowAr, soFar, splitDays, stations } from '../cohort-now.js';
import { startsIn, todayIso } from '../cohort-board.js';
import { readQuery, useRoute, writeQuery } from '../route.js';
import { countAr, SESSION_MODE_AR, VERSION_LOCK_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { checkinOpen, isUndated, SESSION_LINK_LATER_AR, SESSION_TBD_AR } from '../../../supabase/functions/leaders-api/logic.js';
import { Attendance, QrScreen } from './Activities.jsx';
import CohortDemo from './CohortDemo.jsx';
import CohortJourney, { JOURNEY_AUTO_MAX } from './CohortJourney.jsx';
import CohortRoster from './CohortRoster.jsx';
import CohortTeam from './CohortTeam.jsx';
import { NudgeSheet } from './Nudges.jsx';
import { BULK_MAX } from '../BulkPeople.jsx';
import { useLeaveGuard } from '../leave-guard.js';
import '../cohort-page.css';

const IN_TEAM = 'في نمط العمل', IN_PLAN = 'في الرحلة';
const joinAr = (xs) => xs.filter(Boolean).join('، ');
const ROWS = 5;
// نص بند الجاهزية من الخادم بتواريخه المخزنة (2026-09-10) وفواصله النقطية: يُعرض بتواريخ مقروءة وفاصلة
const plain = (t) => String(t || '').replace(/\d{4}-\d{2}-\d{2}/g, (d) => dayOnly(d)).replaceAll(' · ', '، ');

/** رحلة الدفعة (admin.cohort-journey) مرة واحدة للرأس و«المتابعة» و«المشاركون» و«الرحلة». تلقائيًا حتى 300 عضو، وبزر للأكبر وللمفتوحة */
export function useCohortMap(c) {
  const auto = !c.is_default && (Number(c.members) || 0) <= JOURNEY_AUTO_MAX;
  const [want, setWant] = useState(auto);
  const [r, setR] = useState(null);
  // آخر قراءة نجحت تبقى في الرأس و«المتابعة» أثناء التحديث، فلا تعود المحطات إلى تواريخها ثم أعدادها
  const [last, setLast] = useState(null);
  const [n, setN] = useState(0);
  useEffect(() => { setWant(auto); }, [c.id, auto]);
  useEffect(() => {
    let live = true;
    setR(null);
    // ردّ دفعة سابقة يصل بعد الانتقال إلى غيرها لا يكتب فوقها
    if (want) L('admin.cohort-journey', { cohort_id: c.id }).then((x) => { if (live) { setR(x || { success: false }); if (x?.success) setLast({ id: c.id, r: x }); } });
    return () => { live = false; };
    // c نفسها لا معرّفها: كائن الدفعة لا يتبدل إلا بعد إعادة قراءة admin.programs (حفظ التواريخ أو ترقية النسخة أو الفريق)، فتُقرأ الرحلة معها
  }, [c, want, n]);
  const reload = useCallback(() => setN((x) => x + 1), []);
  // «اعتبرها مقروءة» حُفظت: «منذ» يتقدم في القراءة المحفوظة هنا، فلا يعود ما قُرئ جديدًا بعد تبديل التبويب
  const onRead = useCallback((at) => setR((x) => (x?.visit && x.at === at ? { ...x, visit: { ...x.visit, since: at } } : x)), []);
  const ask = useCallback(() => setWant(true), []);
  const kept = r || (last?.id === c.id ? last.r : null);
  return useMemo(() => ({ want, ask, r, kept, reload, onRead }), [want, ask, r, kept, reload, onRead]);
}

// جلسات الدفعة: تعريفها يسمي متطلبات الحضور، ثم أيامها بالمتوقع والحاضر، كما يقرؤها تبويب «الرحلة»
function useCohortDays(c, on) {
  const [d, setD] = useState(null);
  const [n, setN] = useState(0);
  useEffect(() => { setD(null); }, [c.id]);
  useEffect(() => {
    if (!on) return undefined;
    let live = true;
    (async () => {
      const def = await L('admin.cohort-definition', { cohort_id: c.id });
      if (!live) return;
      if (def?.success === false) { setD({ error: def.message || 'تعذّرت قراءة مواعيد الدفعة' }); return; }
      const ids = (def?.requirements || []).filter((r) => r.kind === 'workshop' && r.id && r.active !== false && !r.hidden).map((r) => r.id);
      const r = ids.length ? await L('admin.cohort-workshops', { cohort_id: c.id, requirement_ids: ids }) : { success: true, sessions: [] };
      if (live) setD(r?.success ? { rows: (r.sessions || []).filter((s) => ids.includes(s.requirement_id)) } : { error: r?.message || 'تعذّرت قراءة مواعيد الدفعة' });
    })();
    return () => { live = false; };
    // ومع كل قراءة جديدة للدفعة كذلك: بنودها المخفية ونسختها تغيّر جلساتها، وما قُرئ يبقى ظاهرًا حتى يصل الجديد
  }, [c, on, n]);
  return [d, () => setN((x) => x + 1)];
}

// محطات الرأس: ممتلئ مضى، ونصف الآن، وفارغ لم يبدأ، وتحت كل محطة من جاوزها أو يوم بدايتها. ضغطها يفتح من يقف عندها
function Path({ list, onStage }) {
  return (
    <ol className={`co-path${list.length > 10 ? ' is-many' : ''}`} style={{ '--n': list.length }} aria-label="مراحل الدفعة" data-testid="cohort-path">
      {list.map((s, i) => (
        <li key={s.key} className={`is-${s.st}${i > list.length / 2 ? ' is-late-half' : ''}`} aria-current={s.st === 'now' ? 'step' : undefined}>
          {s.here > 0
            ? <button type="button" onClick={() => onStage(s.key)} title={`${s.title}: ${peopleAr(s.here)} هنا الآن`}><i aria-hidden="true" /><span>{s.title}<small>{s.note}</small></span></button>
            : <div title={joinAr([s.title, s.note])}><i aria-hidden="true" /><span>{s.title}<small>{s.note}</small></span></div>}
        </li>
      ))}
    </ol>
  );
}

function Behind({ focus, canWrite, onPerson, onRemind }) {
  const [all, setAll] = useState(false);
  const rows = all ? focus.rows : focus.rows.slice(0, ROWS);
  const more = focus.rows.length - rows.length;
  return (
    <section className="co-behind" aria-labelledby="co-behind">
      <div className="stg-h"><h2 id="co-behind">{focus.rows.length || focus.kind === 'late' ? focus.title : `اكتمل ${focus.stage.title}`}</h2>{focus.rows.length > 0 && <span className="stg-m">{leftAr(focus.left)}</span>}</div>
      {!focus.rows.length ? <p className="stg-m">{focus.kind === 'late' ? 'لا أحد متأخر عن موعد مرحلته.' : 'جاوزها كل المشاركين.'}</p> : (
        <ul className="stg-rows co-rows">
          {rows.map((m) => {
            const t = rowAr(m, focus.stage);
            return (
              <li key={m.id}>
                <div className="stg-n"><button type="button" className="stg-open" onClick={() => onPerson(m.id)}>{m.name}</button>{t.where && <small>{t.where}</small>}</div>
                <p className="stg-m">{t.needs}</p>
                <p className={m.late ? 'stg-late' : 'stg-m'}>{joinAr([m.late && 'متأخر', t.since])}</p>
                {canWrite && (m.turns || []).includes('participant') ? <button type="button" className="stg-act" aria-label={`ذكّر ${m.name}`} onClick={() => onRemind([m.id])}>ذكّر</button> : <span />}
              </li>
            );
          })}
        </ul>
      )}
      {(more > 0 || all) && focus.rows.length > ROWS && <button type="button" className="stg-act" aria-expanded={all} onClick={() => setAll((x) => !x)}>{all ? 'اعرض أقل' : `اعرض الكل (${focus.rows.length})`}</button>}
    </section>
  );
}

function SoFar({ list }) {
  if (!list.length) return null;
  return (
    <section className="stg-sec" aria-labelledby="co-sofar">
      <h2 id="co-sofar">الدفعة حتى الآن</h2>
      <dl className="co-nums">{list.map((x) => <div key={x.key}><dt>{x.label}</dt><dd><bdi dir="ltr">{x.n}{x.pct && <small>%</small>}</bdi></dd></div>)}</dl>
    </section>
  );
}

function Side({ c, hub, next, daysError, onDays, onTeam }) {
  return (
    <>
      <section aria-labelledby="co-next">
        <h2 id="co-next">القادم</h2>
        {!next ? <p className="stg-m" role="status">نقرأ المواعيد</p> : next.length ? (
          <ul className="stg-tl">{next.map((x) => <li key={x.key}><span className="stg-at">{x.when}</span><div>{x.title}{x.sub && <small>{x.sub}</small>}</div></li>)}</ul>
        ) : !daysError && <p className="stg-m">لا موعد قادم مسجل.</p>}
        {daysError && <p className="stg-note">{daysError}</p>}
        <button type="button" className="stg-act" onClick={onDays}>كل المواعيد</button>
      </section>
      <section className="stg-sec" aria-labelledby="co-team">
        <h2 id="co-team">الفريق</h2>
        <dl className="stg-dl">
          <div><dt>مستشار الدفعة</dt><dd>{c.advisor_name || (c.advisor_expert_id ? 'معيّن' : 'لم يُعيَّن بعد')}</dd></div>
          <div><dt>خبراء الفريق</dt><dd>{teamCount(c) || 'لا أحد بعد'}</dd></div>
          {c.deputy_pending === true && <div><dt>النائب</dt><dd className="stg-late" data-testid="deputy-pending-chip">{DEPUTY_PENDING_AR.chip}</dd></div>}
        </dl>
        {hub.deputyNote && <p className="stg-note" role="note" data-testid="deputy-pending-note">{hub.deputyNote}</p>}
        <button type="button" className="stg-act" onClick={onTeam}>افتح الفريق</button>
      </section>
    </>
  );
}

function DayRow({ s, past, onAtt, onQr }) {
  const undated = isUndated(s);
  const off = s.active === false;
  const known = s.expected != null;
  // جلسة بدأت ولم تنته: في «القادمة» بمن حضر حتى الآن، ورمزها يبقى ما دام التسجيل مفتوحًا
  const running = !past && !undated && Date.parse(s.starts_at) <= Date.now();
  return (
    <li data-day={s.id}>
      <div className="co-when">{undated ? <b>{SESSION_TBD_AR}</b> : <><b>{dayOnly(riyadhDay(s.starts_at))}</b><small>{riyadhTime(s.starts_at)}</small></>}</div>
      <div className="stg-n"><b>{s.title_ar}</b><small>{joinAr([s.mode === 'online' ? `${SESSION_MODE_AR.online}${s.join_url ? '' : `، ${SESSION_LINK_LATER_AR}`}` : s.location_ar || 'المكان لم يُحدد بعد', s.trainer && `مع ${s.trainer}`, !s.cohort_id && 'لكل الدفعات'])}</small></div>
      <p className={off ? 'stg-late' : 'stg-m'}>{off ? 'ملغى لهذه الدفعة' : !known ? '' : past || running ? joinAr([running && 'جارية الآن', `حضر ${s.attended} من ${s.expected}`]) : `المتوقع ${s.expected}`}</p>
      <div className="co-acts">
        {!off && s.verify === 'qr' && !undated && (!past || checkinOpen(s)) && <button type="button" className="stg-act quiet" aria-label={`رمز الحضور: ${s.title_ar}`} onClick={() => onQr(s.id)}>رمز الحضور</button>}
        {known && <button type="button" className="stg-act" aria-label={`قائمة الحضور: ${s.title_ar}`} onClick={() => onAtt(s.id)}>قائمة الحضور</button>}
      </div>
    </li>
  );
}

function Days({ d, retry, canWrite, onAtt, onQr, onJourney, href }) {
  if (!d) return <Spinner />;
  if (d.error) return <p className="la-err" role="alert">{d.error} <button type="button" className="la-link" onClick={retry}>أعد المحاولة</button></p>;
  const g = splitDays(d.rows);
  const part = (id, title, rows, past) => rows.length > 0 && (
    <section className="co-days" aria-labelledby={id}><div className="stg-h"><h2 id={id}>{title}</h2><span className="stg-m">{countAr(rows.length, 'موعد واحد', 'موعدان', 'مواعيد', 'موعدًا')}</span></div>
      <ul className="stg-rows">{rows.map((s) => <DayRow key={s.id} s={s} past={past} onAtt={onAtt} onQr={onQr} />)}</ul></section>
  );
  return (
    <>
      {!d.rows.length && <Empty title="لا مواعيد لهذه الدفعة بعد" hint="أضف أيام الورش من تبويب «الرحلة»، فتظهر هنا بحضورها." />}
      {part('co-d-next', 'القادمة', g.next, false)}
      {part('co-d-tbd', 'بلا موعد بعد', g.undated, false)}
      {part('co-d-past', 'ما مضى', g.past, true)}
      <div className="stg-line-acts co-foot">
        <button type="button" className="stg-act" onClick={onJourney}>{canWrite ? 'أضف يومًا أو عدّله من الرحلة' : 'أيامها في الرحلة'}</button>
        <a className="stg-act quiet" href={href}>كل الجلسات والحضور</a>
      </div>
    </>
  );
}

export const ACTION_LABEL = {
  edit: 'تحرير الدفعة', plan: 'افتح الرحلة', team: 'افتح الفريق', participants: 'المشاركون', approve: 'اعتمدهم',
  org: 'افتح الجهة', other: 'افتح الدفعة الأحدث', journey: 'حرّر الرحلة', upgrade: 'رقِّ النسخة', pin: 'اربطها بنسخة', activities: 'أضف جلسة',
};
// ما يفتحه من يطّلع ولا يكتب
export const OPEN_TO_ALL = new Set(['participants', 'approve', 'org', 'other', 'journey', 'activities', 'team', 'plan']);

// بنود الجاهزية: معيّن ممتلئ لما تم وفارغ لما بقي، وفعل البند من on
function ReadyList({ items, on, canWrite }) {
  return (
    <ol className="cohort-setup">
      {items.map((x) => (
        <li key={x.key} className={x.ok ? 'ok' : 'no'}>
          <i className={`pg-dm ${x.ok ? 'is-full' : 'is-empty'}`} aria-hidden="true" />
          <div><b>{x.title}{!x.ok && <span className="sr-only">، ناقص</span>}</b><span>{plain(x.detail)}</span></div>
          {x.action && on[x.action] && (canWrite || OPEN_TO_ALL.has(x.action))
            && <button type="button" className={`stg-act${x.ok ? ' quiet' : ''}`} onClick={() => on[x.action](x)}>{ACTION_LABEL[x.action]}</button>}
        </li>
      ))}
    </ol>
  );
}

function Setup({ c, hub, canWrite, on, orgName, progName, version, copy }) {
  const { items, link, kind } = hub;
  // ما يُضبط للدفعة نفسها، ثم ما يُضبط في برنامجها أو جهتها ويسري عليها
  const tiles = [
    ['الأساسيات', 'الاسم والجهة والبرنامج والمدة والحالة، والرحلة بندًا بندًا (الظاهر والمخفي)، وصيغة كل نشاط، والنسخة والمستويات', on.edit, true],
    ['الرؤية', 'ما يراه مستشار الدفعة والخبير المسند من مشاركيها', on.vis, true],
    ['هويتها في الوثيقة', 'ما يظهر على وثيقة مبادرات هذه الدفعة', on.ident, true],
    ['رحلة البرنامج', `مراحل «${progName(c.program_id)}» ومتطلباته. ${c.program_version_id ? 'تعديلها مسودة لا تصل هذه الدفعة حتى تُنشر نسخة.' : 'تعديلها يصل إلى هذه الدفعة فورًا لأنها غير مثبتة على نسخة'}`, on.journey, false],
    // الأصل: التحديث الآمن يصل تلقائيًا (قرار المالك 2026-11-23)، وهذا خيار الدفعة أن تبقى على نسختها
    ...(c.program_version_id && c.status !== 'closed' && 'version_locked' in c ? [[c.version_locked ? VERSION_LOCK_AR.unlock : VERSION_LOCK_AR.title, c.version_locked ? VERSION_LOCK_AR.on : VERSION_LOCK_AR.off, on.lock, true]] : []),
    ['الشهادة', 'شهادة البرنامج، وتضيف الجهة شعارها فوقها', on.cert, true],
    ['التقييم الختامي', 'معايير الحكم على المشروع والاجتياز في البرنامج', on.final, true],
    ['وثيقة المبادرة', 'حد الجاهزية والتحسينات والراعي والفحوص المانعة والمهلة في البرنامج، والوقت المحسوب لكل مستوى', on.capstone, true],
    ...(kind === 'org' ? [['الجهة', `بيانات «${orgName(c.organization_id)}» ورابطها ومسؤولها وعقدها`, on.org, false]] : []),
  ];
  return (
    <div className="co-setup">
      <section aria-labelledby="co-ready">
        <div className="stg-h"><h2 id="co-ready">الجاهزية</h2><span className="stg-m">{hubSummary(hub)}، {items.filter((x) => x.ok).length} من {items.length}</span></div>
        <ReadyList items={items} on={on} canWrite={canWrite} />
      </section>
      <section className="stg-sec" aria-labelledby="co-about">
        <h2 id="co-about">عن الدفعة</h2>
        {/* دخول المسجلين آليًا يقوله رابط التسجيل أدناه، فلا يُكرر هنا */}
        {!link && <p className="cohort-kind">{KIND_AR[kind]}</p>}
        <dl className="stg-dl co-about">
          <div><dt>البرنامج</dt><dd>{progName(c.program_id)}</dd></div>
          <div><dt>النسخة</dt><dd>{version ? `النسخة ${version.number}` : <span className="stg-late">{'غير مثبتة'}</span>}{c.version_locked && <span data-testid="version-locked">، {VERSION_LOCK_AR.chip}</span>}</dd></div>
          <div><dt>الحالة</dt><dd>{cohortStateAr(c)}</dd></div>
          <div><dt>الأعضاء</dt><dd>{joinAr([`${c.members ?? 0}${Number(c.capacity) > 0 ? ` من ${c.capacity}` : ''}`, c.enrolled ? `${c.enrolled} بإلحاق يدوي` : ''])}</dd></div>
          {/* اتفاق التعلم مع المدير (المرحلة 3): أعداد الدفعة من admin.programs، بلا نص من الاتفاق. تعذّر العد يخفي السطر */}
          {c.agreements && Number(c.agreements.of) > 0 && (
            <div data-testid="cohort-agreements"><dt>اتفاق التعلم مع المدير</dt><dd>سلّمه {c.agreements.submitted} من {c.agreements.of}، وأكّده المدير لـ{c.agreements.confirmed}</dd></div>
          )}
        </dl>
        {link && (
          <div className="cohort-link">
            <div><b>رابط التسجيل</b><span>من يسجّل به يدخل هذه الدفعة تلقائيًا، بلا إلحاق يدوي.</span></div>
            <code dir="ltr">{link}</code>
            <button type="button" className="stg-act" onClick={() => copy(link, 'نُسخ رابط التسجيل')}>نسخ</button>
          </div>
        )}
      </section>
      <section className="stg-sec" aria-labelledby="co-all">
        <h2 id="co-all">كل إعداداتها</h2>
        <div className="cohort-tiles">
          {tiles.filter(([, , fn, write]) => fn && (canWrite || !write)).map(([t, d, fn]) => (
            <button key={t} type="button" className="cohort-tile" onClick={() => fn()}><b>{t}</b><span>{d}</span></button>
          ))}
        </div>
      </section>
      {canWrite && <div className="stg-sec"><CohortDemo key={c.id} c={c} canWrite={canWrite} /></div>}
    </div>
  );
}

export default function CohortPage({ c, hub, canWrite, orgName, progName, version, onBack, on: given, notice = null }) {
  const copy = useCopy();
  const { confirm } = useUI();
  // المختار في العنوان ?view= فيُفتح الرابط عليه ويبقى بعد التحديث
  const route = useRoute();
  const [tab, setTab] = useState(() => cohortTab(readQuery()));
  // محطة ضُغطت في الرأس أو الخريطة: يُفتح «المشاركون» مفلترًا بها (من الرابط أو من الضغط)، ونقرة التبويب نفسه تفتحه بفلاتره المحفوظة
  const [stage, setStage] = useState(() => followStage(readQuery()));
  // والعرض السريع الذي يحمله الرابط (?show=late من تنبيه المتأخرين): يُقرأ مرة عند الفتح، ونقرة أي تبويب تسقطه
  const [show, setShow] = useState(() => followShow(readQuery()));
  useEffect(() => {
    const read = () => { setTab(cohortTab(readQuery())); setStage(followStage(readQuery())); setShow(followShow(readQuery())); };
    // البحث أو رابط يفتح الدفعة نفسها على تبويب آخر: يُسأل عما لم يُحفظ كما تسأل ضغطة التبويب، والبقاء يعيد العنوان
    if (cohortTab(readQuery()) === tab || !dirty.current) { read(); return; }
    leave().then((ok) => { if (ok) read(); else writeQuery(tabQuery(tab, stage)); });
  }, [route, c.id]); // eslint-disable-line
  const jm = useCohortMap(c);
  const [days, retryDays] = useCohortDays(c, tab === 'now' || tab === 'dates');
  const [nudge, setNudge] = useState(null);
  const [att, setAtt] = useState(null);
  const [qr, setQr] = useState(null);
  // ما لم يُحفظ في «الفريق» (نمط العمل) أو «الرحلة» (المدد)، باسمه: مغادرة التبويب تسأل كما تسأل نافذته
  const dirty = useRef('');
  const mark = useCallback((what) => (x) => { dirty.current = x ? what : ''; }, []);
  const teamDirty = useMemo(() => mark(IN_TEAM), [mark]);
  const planDirty = useMemo(() => mark(IN_PLAN), [mark]);
  // القائمة الجانبية ورجوع المتصفح وإغلاقه: السؤال نفسه قبل أن تُفكَّك الصفحة
  useLeaveGuard(() => dirty.current === IN_TEAM, confirm, IN_TEAM);
  useLeaveGuard(() => dirty.current === IN_PLAN, confirm, IN_PLAN);
  const leave = async () => {
    if (dirty.current && !(await confirm(`لديك تعديلات لم تُحفظ ${dirty.current}. المتابعة دون حفظ؟`, { danger: true, ok: 'متابعة دون حفظ' }))) return false;
    dirty.current = '';
    return true;
  };
  // ما يغادر الصفحة من رأسها (الرجوع والجهة والاعتماد والروابط) يسأل السؤال نفسه
  const leaving = (fn) => async () => { if (await leave()) fn(); };
  const followLink = async (e) => {
    if (!dirty.current || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    const to = e.currentTarget.getAttribute('href');
    if (await leave()) window.location.hash = to;
  };
  const openTab = async (k, focus = false, st = '') => {
    if (k !== tab && !(await leave())) return;
    setTab(k); setStage(k === 'follow' ? st : ''); setShow('');
    writeQuery(tabQuery(k, st));
    if (focus) document.getElementById(`cohort-tab-${k}`)?.focus();
  };
  const top = (k, st) => { openTab(k, true, st || ''); window.scrollTo({ top: 0 }); };
  // خطة المراحل في تبويب «الرحلة» (القرار 23)، والفريق في تبويبه: بنود الجاهزية تفتحهما، لا نافذة ثانية
  const on = { ...given, plan: () => top('journey'), team: () => top('team'), follow: (st) => top('follow', st) };
  const { missing, link, kind } = hub;
  const today = todayIso();
  const map = jm.kept?.success ? jm.kept.journey_map : null;
  const roster = map ? jm.kept.roster || [] : null;
  const path = useMemo(() => stations(map, c.line, today), [map, c.line, today]);
  const focus = useMemo(() => (map ? attention(map, roster, today) : null), [map, roster, today]);
  const members = Number(c.members) || 0;
  const wait = startsIn(c, today);
  // دفعة لم تعمل بعد وفي إعدادها نقص: ما بقي منه هو المتابعة نفسها
  const early = missing > 0 && (!members || !!wait);
  const act = mainAct({ missing, pending: Number(c.pending_approval) || 0, members, started: !wait, focus, canWrite, max: BULK_MAX });
  // «الفريق» و«الرحلة» لكل منهما فعله الذهبي في ورقته (cohort-page.css)، ففعل الرأس فيهما نص. وفريق الدفعة المفتوحة لا يُضاف إليه
  const ownGold = tab === 'journey' || (tab === 'team' && !c.is_default);
  const run = () => (act.key === 'setup' ? top('setup') : act.key === 'approve' ? leaving(on.approve)() : setNudge(act.ids));
  const org = c.is_default ? 'من ليس له جهة' : orgName(c.organization_id) || 'أفراد';
  const span = [dayOnly(c.starts_on), dayOnly(c.ends_on || c.line?.end)].filter(Boolean);
  const tabs = COHORT_TABS.map(([key, label]) => ({ key, label, ...(key === 'follow' ? { n: members } : key === 'setup' && missing ? { n: missing, hint: hubSummary(hub) } : {}) }));
  const next = days || !c.id ? comingUp({ sessions: days?.rows, map, line: c.line, today }) : null;
  const panel = { role: 'tabpanel', id: `cohort-panel-${tab}`, 'aria-labelledby': `cohort-tab-${tab}` };
  const demand = members > 0 && !jm.want;
  return (
    <div className="cohort-page">
      <Stage title="ملف الدفعة" className="co-stage" brief={tab !== 'now'} back={{ label: 'البرامج والدفعات', onClick: leaving(onBack) }} aria="cohort" tabsLabel="أقسام ملف الدفعة" tabs={tabs} on={tab} onTab={(k) => openTab(k)}
        say={c.name} fig={path.length > 0 && <Path list={path} onStage={(k) => top('follow', k)} />}
        sub={<>{kind === 'org' && on.org ? <button type="button" className="stg-in-link" onClick={leaving(on.org)}>{org}</button> : org}، {members ? peopleAr(members) : 'لا أحد فيها بعد'}{span.length > 0 && <>، <span className="co-span">من {span.join(' إلى ')}</span></>}{!canWrite && '، عرض فقط'}</>}
        act={act && !ownGold && <button type="button" className="stg-go" onClick={run}>{act.label}</button>}
        act2={act && ownGold && <button type="button" className="stg-go2" onClick={run}>{act.label}</button>}
        links={<>
          {link && <button type="button" onClick={() => copy(link, 'نُسخ رابط التسجيل')}>انسخ رابط التسجيل</button>}
          {canWrite && <button type="button" onClick={on.edit}>حرّر الدفعة</button>}
          <button type="button" onClick={on.exports}>صدّر المبادرات</button>
          <a href={`#/leaders/insight?cohort=${encodeURIComponent(c.id)}`} onClick={followLink}>أين توقفوا</a>
        </>} />
      {notice && (
        <div className={`co-notice ${notice.kind}`} role="status" data-version-notice={notice.kind}>
          <span>{notice.text}</span>
          {canWrite && on[notice.action] && <button type="button" className="stg-act" onClick={notice.action === 'journey' ? leaving(on.journey) : on[notice.action]}>{notice.button}</button>}
        </div>
      )}
      <div {...panel}>
        {tab === 'now' ? (
          <StagePage sideLabel="القادم والفريق" side={<Side c={c} hub={hub} next={next} daysError={days?.error} onDays={() => top('dates')} onTeam={() => top('team')} />}>
            {early && <section className="co-setup" aria-labelledby="co-left"><div className="stg-h"><h2 id="co-left">بقي قبل أن تعمل الدفعة</h2></div><ReadyList items={hub.items.filter((x) => !x.ok)} on={on} canWrite={canWrite} /></section>}
            {missing > 0 && !early && <p className="co-strip">{hubSummary(hub)} <button type="button" className="stg-act" onClick={() => top('setup')}>أكمل الإعداد</button></p>}
            {!members ? (early ? <p className="stg-sec stg-m">{KIND_AR[kind]}، ولا أحد فيها بعد.</p> : <Empty title="لا أعضاء في هذه الدفعة بعد" hint={KIND_AR[kind]} />)
              : demand ? <p className="stg-m">{c.is_default ? 'الدفعة المفتوحة تضم كل من ليس في دفعة، ' : `في الدفعة ${peopleAr(members)}، `}وتُحسب المتابعة من رحلة كل مشارك. <button type="button" className="stg-act" onClick={jm.ask}>اعرض المتابعة</button></p>
                : !jm.kept ? <div aria-busy="true"><Spinner /><p className="stg-m co-wait" role="status">نقرأ رحلة كل مشارك</p></div>
                  : !map ? <p className="la-err" role="alert">{jm.kept.message || 'تعذّرت قراءة أعضاء الدفعة'} <button type="button" className="la-link" onClick={jm.reload}>أعد المحاولة</button></p>
                    : nobodyIn(roster) ? <p className="stg-m">{nobodyIn(roster)}</p>
                      : <><Behind focus={focus} canWrite={canWrite} onPerson={on.person} onRemind={setNudge} /><SoFar list={soFar(roster)} /></>}
          </StagePage>
        ) : (
          <StagePage className={`co-in is-${tab}`}>
            {tab === 'follow' ? <CohortRoster key={`${c.id}:${stage}:${show}`} c={c} canWrite={canWrite} stage={stage} show={show} src={jm} onPerson={on.person} onJourney={() => openTab('journey', true)} href={`#/leaders/participants?cohort=${encodeURIComponent(c.id)}`} />
              : tab === 'dates' ? <Days d={days} retry={retryDays} canWrite={canWrite} onAtt={setAtt} onQr={setQr} onJourney={() => top('journey')} href={`#/leaders/activities?cohort=${encodeURIComponent(c.id)}`} />
                : tab === 'team' ? <CohortTeam key={c.id} inline cohort={c} canWrite={canWrite} onChange={on.reload} onDirty={teamDirty} />
                  : tab === 'journey' ? <CohortJourney c={c} canWrite={canWrite} on={on} onSaved={on.reload} src={jm} onDirty={planDirty} />
                    : <Setup c={c} hub={hub} canWrite={canWrite} on={on} orgName={orgName} progName={progName} version={version} copy={copy} />}
          </StagePage>
        )}
      </div>
      {nudge && <NudgeSheet ids={nudge} onClose={(sent) => { setNudge(null); if (sent) jm.reload(); }} />}
      {qr && <QrScreen id={qr} onClose={() => { setQr(null); retryDays(); }} onSheet={canWrite ? () => { setAtt(qr); setQr(null); } : null} />}
      {att && <Attendance id={att} cohortId={c.id} canWrite={canWrite} onClose={(changed) => { setAtt(null); retryDays(); if (changed) jm.reload(); }} />}
    </div>
  );
}
