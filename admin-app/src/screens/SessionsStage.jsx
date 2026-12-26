// ════════════════════════════════════════════════════════════════
// رأس «الحضور والجلسات» و«كل الجلسات» (التصميم المعتمد 2026-12-24)
// ════════════════════════════════════════════════════════════════
// الرأس: ما ينتظر تأكيد الحضور بجملة، وأسبوع بأيامه السبعة. واليوم يُختار فتظهر جلساته تحته. «كل الجلسات»: القادمة وفعلها، وحضور آخر
// جلستين، وبجوارها ما ينتظر تأكيد الحضور. الحساب كله في sessions-now.js، والأفعال كلها من Activities.jsx فلا مسار ثانٍ لأي منها.
import React from 'react';
import { dayOnly, monthName, riyadhDay, riyadhTime, weekDay } from '../dates.js';
import { attendanceButton } from '../attendance-button.js';
import { Stage, StagePage } from '../Stage.jsx';
import { ActionError } from '../ui.jsx';
import { headSay, lastHeld, monthOf, nextEvent, noteOf, spanAr, undatedAr, whenDay } from '../sessions-now.js';
import { SESSION_LINK_LATER_AR } from '../../../supabase/functions/leaders-api/logic.js';
import { SESSION_MODE_AR } from '../../../supabase/functions/leaders-api/labels.js';

const joinAr = (xs) => xs.filter(Boolean).join('، ');
const dayName = (d) => weekDay(d).split('،')[0];
const WAIT_MAX = 6;

/** الأسبوع في الرأس: اليوم بلونه، واليوم الذي فيه جلسات زر يعرضها */
function Week({ week, picked, onPick }) {
  return (
    <ol className="ses-wk">{week.map((d) => {
      const body = (<>
        <span>{dayName(d.day)}</span><b>{Number(d.day.slice(8))}</b>
        {d.lines.map((x) => <span key={x.key} className="ses-ln"><em>{x.title}</em><small className={x.warn ? 'is-warn' : undefined}>{x.note}</small></span>)}
        {d.cut > 0 && <small className="ses-cut">و{d.cut === 1 ? 'واحدة أخرى' : `${d.cut} أخرى`}</small>}
      </>);
      return (
        <li key={d.day} className={[d.today && 'is-today', d.day === picked && 'is-on', !d.n && 'is-empty'].filter(Boolean).join(' ') || undefined} aria-current={d.today ? 'date' : undefined}>
          {d.n ? <button type="button" aria-pressed={d.day === picked} onClick={() => onPick(d.day === picked ? null : d.day)}>{body}</button> : <div>{body}</div>}
        </li>
      );
    })}</ol>
  );
}

export function SessionsHead({ busy, failed, waiting, events, week, today, now, tab, onTab, counts, bare, shift, onShift, month, onMonth, picked, onPick, onFirst, adding, onAdd, canWrite }) {
  const first = canWrite && waiting.length > 0;
  const add = canWrite && !busy && !failed && !bare && <button type="button" className={first ? 'stg-go2' : 'stg-go'} aria-expanded={adding} onClick={onAdd}>أضف جلسة</button>;
  return (
    <Stage className={`ses-stage${tab === 'all' ? ' is-all' : ''}`} title="الحضور والجلسات" busy={busy} linksClose
      say={busy ? 'تُقرأ الجلسات…' : failed ? 'تعذّرت قراءة الجلسات' : headSay({ waiting: waiting.length, events, today, now })}
      sub={busy || failed ? null : `الأسبوع من ${dayOnly(week[0].day)} إلى ${dayOnly(week[6].day)}`}
      act={first ? <button type="button" className="stg-go" onClick={onFirst}>{waiting.length === 1 ? 'سجّل حضورها' : 'ابدأ بالأقدم'}</button> : add}
      act2={first ? add : null}
      links={busy || failed ? null : <>
        <button type="button" onClick={() => onShift(shift - 1)}>الأسبوع الماضي</button>
        {shift !== 0 && <button type="button" onClick={() => onShift(0)}>هذا الأسبوع</button>}
        <button type="button" onClick={() => onShift(shift + 1)}>الأسبوع التالي</button>
        <button type="button" onClick={() => onMonth(month ? null : week[3].day.slice(0, 7))}>{month ? 'أخفِ الشهر' : 'اعرض الشهر'}</button>
      </>}
      fig={busy || failed ? null : <Week week={week} picked={picked} onPick={onPick} />}
      tabs={busy || failed ? null : [
        { key: 'all', label: 'كل الجلسات' },
        { key: 'workshops', label: 'الجلسات الجماعية' },
        { key: 'coaching', label: 'الجلسات الفردية والاستشارة', n: counts.coaching || null },
      ]} on={tab} onTab={onTab} tabsLabel="أنواع الجلسات" />
  );
}

/** «أضف جلسة»: لكل نوع مكانه، ولا نموذج ثانٍ. جلسات الدفعة تُصمَّم من رحلتها (قرار المالك 2026-12-01) */
export function AddSession({ cohorts, coaching, href, onManual, reqTitle }) {
  return (
    <section className="ses-add" aria-labelledby="ses-add-h">
      <h2 id="ses-add-h" tabIndex={-1}>أضف جلسة</h2>
      <div className="ses-ways">
        <div><h3>جماعية لدفعة</h3><p>تُصمَّم أيامها من رحلة الدفعة.</p>
          {cohorts.length ? <ul>{cohorts.map((c) => <li key={c.id}><a className="stg-act" href={href(c.id)}>{c.name}</a></li>)}</ul> : <p>لا دفعات مفتوحة الآن.</p>}</div>
        <div><h3>فردية بلا حجز</h3><p>جلسة انعقدت أو اتُّفق عليها خارج منصة المواعيد.</p>
          {coaching.length ? <ul>{coaching.map((r) => <li key={r.id}><button type="button" className="stg-act" onClick={() => onManual(r)}>{reqTitle(r)}</button></li>)}</ul> : <p>لا متطلب جلسات فردية في الرحلة.</p>}</div>
        <div><h3>مستشار مع عدة مشاركين</h3><p>من ملف الدفعة: حدّد المشاركين ثم «جلسة مع مستشار».</p><ul><li><a className="stg-act" href="#/leaders/programs">افتح البرامج والدفعات</a></li></ul></div>
      </div>
    </section>
  );
}

const modeAr = (e) => (e.type === 'coaching' ? 'جلسة فردية' : SESSION_MODE_AR[e.mode]);
const byAr = (e) => (e.who ? `مع ${e.who}` : '');

/** أسطر الجلسات: الوقت، والاسم ومن معها، وحالها، وفعل واحد */
function Rows({ list, now, canWrite, acts }) {
  return (
    <ul className="stg-rows ses-rows">{list.map((e) => {
      const n = noteOf(e, now);
      const started = Date.parse(e.at) <= now;
      const act = e.type === 'coaching' ? <button type="button" className="stg-act" onClick={() => acts.open(e)}>افتح</button>
        : started ? <button type="button" className="stg-act" onClick={() => acts.sheet(e)}>{canWrite ? 'ورقة الحضور' : 'من حضر'}</button>
          : <button type="button" className="stg-act" onClick={() => acts.open(e)}>افتح</button>;
      return (
        <li key={e.key}>
          <time dateTime={e.at}>{riyadhTime(e.at)}</time>
          <p className="stg-n">{e.title}<small>{joinAr([modeAr(e), e.cohort, byAr(e)])}</small></p>
          <p className={n.warn ? 'stg-late' : 'stg-m'}>{started ? n.note : 'لم تبدأ'}</p>
          {act}
        </li>
      );
    })}</ul>
  );
}

const Days = ({ days, ...x }) => days.map((d) => (
  <section key={d.day} className="ses-day" aria-labelledby={`ses-d-${d.day}`}>
    <h3 id={`ses-d-${d.day}`}>{weekDay(d.day)}</h3>
    <Rows list={d.list} {...x} />
  </section>
));

/** حضور جلسة بخطوط: لكل متوقع خط، والمفرّغ من لم يُسجَّل حضوره. فوق الأربعين شريط واحد */
function Ticks({ got, of }) {
  if (!of) return <span />;
  if (of > 40) return <span className="ses-bar" aria-hidden="true"><i style={{ inlineSize: `${(got / of) * 100}%` }} /></span>;
  return <span className="ses-tk" aria-hidden="true">{Array.from({ length: of }, (_, i) => <i key={i} className={i < got ? undefined : 'no'} />)}</span>;
}

function Next({ e, today, now, canWrite, trainers, acts }) {
  const start = Date.parse(e.at);
  const open = start - 36e5 <= now;
  const s = e.raw;
  const kicker = joinAr([whenDay(e.at, today), spanAr(e), modeAr(e), e.mode === 'in_person' ? e.place : '']);
  const buttons = [];
  const push = (k, label, fn) => buttons.push({ k, label, fn });
  if (e.type === 'workshop') {
    const sheet = !attendanceButton(s, { canWrite, now }).disabled;
    if (e.verify === 'qr' && open) push('qr', 'اعرض رمز الحضور', () => acts.qr(e));
    if (sheet) push('sheet', canWrite ? 'افتح ورقة الحضور' : 'من حضر', () => acts.sheet(e));
    if (canWrite && s.cohort_id && !s.expert_id && trainers(s).length) push('trainer', 'سمِّ المدرب', () => acts.edit(e, 'expert_id'));
    if (canWrite && s.cohort_id && !s.invited_at && start > now) push('invite', 'أرسل دعوة الجلسة', () => acts.invite(e));
    if (e.verify === 'qr' && !open) push('qr', 'اعرض رمز الحضور', () => acts.qr(e));
    if (canWrite) push('edit', 'عدّل الجلسة', () => acts.edit(e));
  } else if (e.type === 'group') {
    if (start <= now) push('sheet', 'افتح ورقة الحضور', () => acts.sheet(e));
    push('open', 'المدعوون والتفاصيل', () => acts.open(e));
  } else push('open', 'افتح الجلسة', () => acts.open(e));
  return (
    <section className="ses-next" aria-labelledby="ses-next-h">
      <p className="stg-m">{kicker}</p>
      <h2 id="ses-next-h">{joinAr([e.title, e.cohort])}</h2>
      <p className="stg-m">{joinAr([byAr(e) || (e.type === 'workshop' && s.cohort_id && !s.expert_id ? 'بلا مدرب مسمى' : ''), e.mode === 'online' && e.type === 'workshop' && !s.join_url ? SESSION_LINK_LATER_AR : '', e.type === 'workshop' && s.invited_at ? 'أُرسلت دعوتها' : ''])}</p>
      <div className="stg-line-acts">
        {buttons.map((b, i) => <button key={b.k} type="button" className={i ? 'stg-act' : 'stg-do'} onClick={b.fn}>{b.label}</button>)}
        {e.link && <a className="stg-act" href={e.link} target="_blank" rel="noopener noreferrer">رابط الجلسة</a>}
      </div>
    </section>
  );
}

/** ما لم يُسجَّل يُقال في صف جلسته ويبقى حتى ينجح */
export const MarkFailed = ({ s }) => <ActionError lead="لم يُسجَّل، أعد المحاولة" message={s?.failed} />;

function Side({ waiting, events, next, now, canWrite, undated, acts, sideRef }) {
  const later = events.filter((e) => Date.parse(e.at) > now && e.key !== next?.key).slice(0, 5);
  return (<>
    {waiting.length > 0 ? (
      <section aria-labelledby="ses-wait-h">
        <h2 id="ses-wait-h">تأكيد الحضور</h2>
        <ul className="ses-wait" ref={sideRef}>{waiting.slice(0, WAIT_MAX).map((x) => (
          <li key={x.key}>
            <time dateTime={x.at || undefined}>{x.at ? `${dayName(riyadhDay(x.at))} ${dayOnly(riyadhDay(x.at))}، ${riyadhTime(x.at)}` : 'بلا موعد'}</time>
            <b>{x.title}</b>
            <small>{joinAr([x.type === 'group' ? x.raw.cohort : '', x.who ? `مع ${x.who}` : ''])}</small>
            <div className="stg-line-acts">{x.type === 'group' ? <button type="button" className="stg-act" onClick={() => acts.sheet(x)}>{canWrite ? 'ورقة الحضور' : 'من حضر'}</button>
              : canWrite && <>
                <button type="button" className="stg-act" aria-label={`حضر ${x.title}`} disabled={acts.markState(x.raw)?.busy} onClick={() => acts.mark(x.raw, 'attended')}>حضر</button>
                <button type="button" className="stg-act quiet" aria-label={`لم يحضر ${x.title}`} disabled={acts.markState(x.raw)?.busy} onClick={() => acts.mark(x.raw, 'no_show')}>لم يحضر</button>
                <button type="button" className="stg-act quiet" aria-label={`أُلغيت جلسة ${x.title}`} disabled={acts.markState(x.raw)?.busy} onClick={() => acts.mark(x.raw, 'cancelled')}>أُلغيت</button>
              </>}</div>
            {x.type !== 'group' && <MarkFailed s={acts.markState(x.raw)} />}
          </li>
        ))}</ul>
        {waiting.length > WAIT_MAX && <button type="button" className="stg-act" onClick={() => acts.tab('coaching')}>كل ما ينتظر التأكيد ({waiting.length})</button>}
      </section>
    ) : (
      <section aria-labelledby="ses-later-h">
        <h2 id="ses-later-h">بعدها</h2>
        {later.length ? <ul className="ses-wait">{later.map((e) => <li key={e.key}><time dateTime={e.at}>{dayName(riyadhDay(e.at))} {dayOnly(riyadhDay(e.at))}، {riyadhTime(e.at)}</time><b>{e.title}</b><small>{joinAr([e.cohort, byAr(e)])}</small></li>)}</ul>
          : <p className="stg-m">لا جلسات أخرى لها موعد.</p>}
      </section>
    )}
    {undated > 0 && <section className="stg-sec"><p className="stg-m">{undatedAr(undated)}</p><button type="button" className="stg-act" onClick={() => acts.tab('workshops')}>{undated === 1 ? 'حدّد موعدها' : 'حدّد مواعيدها'}</button></section>}
  </>);
}

export function AllSessions({ data, events, waiting, today, now, week, shift, month, onMonthMove, picked, undated, canWrite, acts, sideRef, note, top }) {
  const list = { now, canWrite, acts };
  const next = nextEvent(events, now);
  const held = lastHeld(events, now);
  const trainers = (s) => data.cohort_trainers?.[s.cohort_id] || [];
  const inWeek = week.map((d) => ({ day: d.day, list: events.filter((e) => riyadhDay(e.at) === d.day) })).filter((d) => d.list.length);
  const one = picked && inWeek.find((d) => d.day === picked);
  const days = month ? monthOf(events, month) : null;
  // فترة لم تُقرأ كاملة (note): لا يُقال إنها بلا جلسات، بل إنه لا يظهر منها شيء هنا
  const none = (when) => <p className="stg-m">{note ? `لا تظهر هنا جلسات في هذا ${when}.` : `لا جلسات في هذا ${when}.`}</p>;
  let main;
  if (month) {
    main = (<section aria-labelledby="ses-m-h">
      <div className="stg-h"><h2 id="ses-m-h">{monthName(month)} {month.slice(0, 4)}</h2>
        <span className="stg-line-acts"><button type="button" className="stg-act" onClick={() => onMonthMove(-1)}>الشهر السابق</button><button type="button" className="stg-act" onClick={() => onMonthMove(1)}>الشهر التالي</button></span></div>
      {days.length ? <Days days={days} {...list} /> : none('الشهر')}
    </section>);
  } else if (one) {
    main = <section aria-labelledby="ses-o-h"><div className="stg-h"><h2 id="ses-o-h">{weekDay(one.day)}</h2></div><Rows list={one.list} {...list} /></section>;
  } else if (shift !== 0) {
    main = <section aria-labelledby="ses-w-h"><h2 id="ses-w-h">جلسات الأسبوع</h2>{inWeek.length ? <Days days={inWeek} {...list} /> : none('الأسبوع')}</section>;
  } else {
    main = (<>
      {next && <Next e={next} today={today} now={now} canWrite={canWrite} trainers={trainers} acts={acts} />}
      {!next && !top && <p className="stg-m">{canWrite ? 'صمّم أيام الدفعة من رحلتها، أو أضف جلسة من الأعلى.' : 'تظهر الجلسات هنا حين تُضاف مواعيدها.'}</p>}
      {held.length > 0 && <section className="stg-sec" aria-labelledby="ses-held-h">
        <h2 id="ses-held-h">{held.length === 1 ? 'الحضور في آخر جلسة' : 'الحضور في آخر جلستين'}</h2>
        <ul className="stg-rows ses-held">{held.map((h) => (
          <li key={h.key}>
            <p className="stg-n"><button type="button" className="stg-open" onClick={() => acts.sheet(h.raw)}>{h.title}</button><small>{joinAr([dayName(h.day), dayOnly(h.day), h.cohort])}</small></p>
            <Ticks got={h.got} of={h.of} />
            <p>{h.of ? `${h.got} من ${h.of}` : h.got}</p>
          </li>
        ))}</ul>
        {held.some((h) => h.of > h.got) && <p className="stg-note">الخط المفرّغ: لم يُسجَّل حضوره.</p>}
      </section>}
    </>);
  }
  return (
    <StagePage className="ses-pg" sideLabel={waiting.length ? 'تأكيد الحضور' : 'الجلسات التالية'}
      side={(waiting.length > 0 || undated > 0 || events.some((e) => Date.parse(e.at) > now)) && <Side waiting={waiting} events={events} next={shift === 0 && !month && !one ? next : null} now={now} canWrite={canWrite} undated={undated} acts={acts} sideRef={sideRef} />}>
      {top}{main}{note && <p className="stg-note">{note}</p>}
    </StagePage>
  );
}
