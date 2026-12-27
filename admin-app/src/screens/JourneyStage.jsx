// ════════════════════════════════════════════════════════════════
// المرحلة المفتوحة في محور الرحلة: قواعدها وأنشطتها وأيام ورشها، وفي وضع التعديل خياراتها
// ════════════════════════════════════════════════════════════════
// كل خيار هنا يكتب في المسودة نفسها التي يكتبها العداد والسحب (دوال CohortJourney.jsx)، والحفظ بنافذة الأثر وحدها.
import React, { useEffect, useId, useRef, useState } from 'react';
import { useEscape } from '../ui.jsx';
import { dayOnly, riyadhDay, riyadhTime } from '../dates.js';
import { dayActions, dayParts, dayPlace } from '../cohort-journey-view.js';
import { peopleAr } from '../team.js';
import { fromUnit, inUnit, stepDays } from '../cohort-journey.js';
import { PLAN_DAYS_MAX, planDaysMin } from '../../../supabase/functions/leaders-api/stage-windows.js';
import { addDays, daysBetween } from '../../../supabase/functions/leaders-api/milestones.js';
import { durationAr } from '../../../supabase/functions/leaders-api/journey.js';
import { countAr } from '../../../supabase/functions/leaders-api/labels.js';

export const NO_ATTEND_AR = 'هذه المرحلة ليس في برنامجها نشاط حضور.';
export const GUIDED_HINT_AR = 'تُضاف إليها ورشة إلزامية أو اختيارية، وبأول ورشة يُنشأ لها نشاط «ورش إضافية» في برنامج الدفعة.';
const clean = (t) => String(t || '').replace(/[.،\s]+$/, '');
const Svg = ({ d }) => <svg className="jx-ico" viewBox="0 0 20 20" aria-hidden="true"><path d={d} /></svg>;

// طبقة الهاتف ترفع خط الحقول إلى 16 على الأقل وتأخذ منه الأكبر، والرقم هنا هو المقروء
const NUM = { '--adm-fs-self': 'var(--num)' };

/** العداد: ناقص والرقم وزائد. الرقم حقل يُكتب، والوحدة للصفحة كلها */
function Step({ id, title, what, days, unit, min, max, edited, describedby, onSet }) {
  const [text, setText] = useState(null);
  const set = (d) => { setText(null); onSet(Math.max(min, Math.min(max, d))); };
  const unitAr = unit === 'weeks' ? 'بالأسابيع' : 'بالأيام';
  return (
    <div className={`jx-step${edited ? ' is-edited' : ''}`} role="group" aria-label={`${what} ${title}`}>
      <button type="button" aria-label={`أنقص ${what} ${title}`} disabled={days <= min} onClick={() => set(stepDays(days, unit, -1, min, max))}><Svg d="M5 10h10" /></button>
      <input id={id} type="text" inputMode="numeric" dir="ltr" autoComplete="off" aria-label={`${what} ${title} ${unitAr}`} aria-describedby={describedby} style={NUM} value={text ?? String(inUnit(days, unit))}
        onChange={(e) => {
          const v = e.target.value, d = fromUnit(v, unit);
          if (d == null || v.trim() === '') { setText(v); return; }
          onSet(Math.max(min, Math.min(max, d)));
          // خارج المدى: يُحصر في المسودة، فيعرض الحقل ما حُفظ فعلًا لا ما كُتب
          setText(d > max || d < 0 ? null : v);
        }}
        onBlur={() => setText(null)} />
      <button type="button" aria-label={`زد ${what} ${title}`} disabled={days >= max} onClick={() => set(stepDays(days, unit, 1, min, max))}><Svg d="M5 10h10M10 5v10" /></button>
    </div>
  );
}

/** آخر السطر في وضع التعديل: عداد المدة، أو سبب أنه لا يُعد */
export function PlanStep({ s, row, plan }) {
  if (!row || s.lane === 'service') return <p className="jx-n is-text" />;
  if (row.off) return <p className="jx-n is-text">{row.edited ? 'توقفت الآن' : ''}</p>;
  if (row.pinned) return <p className="jx-n is-text"><b>{row.days_ar}</b><small>مثبتة بتاريخ</small></p>;
  if (row.track && row.until !== 'days') return <p className="jx-n is-text"><b>{row.days_ar}</b><small>{row.until_options[row.until]}</small></p>;
  return <Step id={`cj-days-${s.key}`} title={s.title} what="مدة" days={row.days} unit={plan.unit} min={planDaysMin(plan.stageOf(s.key) || {})} max={PLAN_DAYS_MAX} edited={row.source === 'cohort'} onSet={(d) => plan.onDays(s.key, d)} />;
}

// تاريخا المرحلة: البداية تنقلها بمدتها، والنهاية تغيّر مدتها. ما يرفضه الحارس يُكتب سببه ولا تتغير المسودة
const fullDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && v >= '2000-01-01';
function useDates(s, row, onDates) {
  const [text, setText] = useState(null);
  const [err, setErr] = useState('');
  const d = row.dates;
  // المسودة تغيرت من غير هذين الحقلين (عداد أو سحب أو إلغاء): يعرضان ما فيها
  useEffect(() => { setText(null); setErr(''); }, [d?.from, d?.to]);
  if (!d) return null;
  const from = text?.from ?? d.from, to = text?.to ?? d.to;
  const apply = (next) => {
    setText(next);
    if (!fullDay(next.from) || !fullDay(next.to)) { setErr(''); return; }
    if (next.from === d.from && next.to === d.to) { setText(null); setErr(''); return; }
    const r = onDates(s.key, next.from, next.to);
    setErr(r?.reject ? clean(r.reject.msg) : '');
    if (!r?.reject) setText(null);
  };
  const len = Math.max(0, daysBetween(d.from, d.to));
  const hint = row.with ? `تسير مع «${d.with_title}»، فبدايتها من ${dayOnly(d.with_min)} إلى ${dayOnly(d.with_max)}.`
    : row.pinned ? 'مثبتة بتاريخيها، وما بعدها يُزاح منها.' : 'تغيير البداية يثبّتها بتاريخها فيُزاح ما بعدها منها، وتغيير النهاية يغيّر مدتها وحدها.';
  return { d, from, to, err, hint, onFrom: (v) => apply({ from: v, to: fullDay(v) ? addDays(v, len) : to }), onTo: (v) => apply({ from, to: v }) };
}
function DateField({ id, label, name, value, min, max, bad, describedby, onChange }) {
  return (
    <div><dt><label htmlFor={id}>{label}</label></dt>
      <dd className="jx-date"><span aria-hidden="true">{fullDay(value) ? dayOnly(value) : 'اختر تاريخًا'}</span>
        <input id={id} type="date" dir="ltr" aria-label={name} value={value} min={min} max={max} aria-describedby={describedby} aria-invalid={!!bad} onChange={(e) => onChange(e.target.value)} /></dd></div>
  );
}

/** خيارات المرحلة في وضع التعديل: تاريخاها، ومع من تسير، ومتى، ومدة البرنامج، والإيقاف */
export function StageOptions({ s, row, plan, foldOf, rules }) {
  const dates = useDates(s, row, plan.onDates);
  const id = `cj-dates-${s.key}`;
  const why = `cj-off-${s.key}-why`;
  const service = s.lane === 'service';
  const refTitle = row.with ? (row.with_options.find((o) => o.key === row.with)?.title || row.with) : '';
  const own = row.par_source === 'cohort';
  const desc = dates ? `${id}-hint${dates.err ? ` ${id}-err` : ''}` : undefined;
  return (
    <div className="jx-opts">
      <div className="jx-opts-in">
        {!row.off && !service && (
          <dl>
            {dates && <>
              <DateField id={`${id}-from`} label="تبدأ" name={`تبدأ ${s.title}`} value={dates.from} min={row.with ? dates.d.with_min : dates.d.min} max={row.with ? dates.d.with_max : undefined} bad={dates.err} describedby={desc} onChange={dates.onFrom} />
              <DateField id={`${id}-to`} label="تنتهي" name={`تنتهي ${s.title}`} value={dates.to} min={fullDay(dates.from) ? dates.from : dates.d.min} bad={dates.err} describedby={desc} onChange={dates.onTo} />
            </>}
            {!row.with_lock && (row.with_options.length > 0 || row.with) && (
              <div><dt><label htmlFor={`cj-with-${s.key}`}>{row.track ? 'يبدأ' : 'تسير'}</label></dt>
                <dd><select id={`cj-with-${s.key}`} aria-label={`${row.track ? 'يبدأ' : 'تسير'} ${s.title}`} value={row.with || ''} onChange={(e) => plan.onWith(s.key, e.target.value || false)}>
                  {!row.track && <option value="">بعد ما قبلها</option>}
                  {row.with_options.map((o) => <option key={o.key} value={o.key}>مع {o.title}</option>)}
                  {row.with && !row.with_options.some((o) => o.key === row.with) && <option value={row.with}>مع {refTitle}</option>}
                </select></dd></div>
            )}
            {row.with && !row.with_lock && (
              <div><dt id={`cj-offset-${s.key}-max`}>بعد بدايتها، وأقصاها {row.track ? `${row.offset_max} يومًا` : row.offset_max ? durationAr(row.offset_max) : 'صفر'}</dt>
                <dd><Step id={`cj-offset-${s.key}`} title={s.title} what="إزاحة" days={row.offset} unit={plan.unit} min={0} max={row.offset_max} describedby={`cj-offset-${s.key}-max`} onSet={(d) => plan.onOffset(s.key, d)} /></dd></div>
            )}
            {row.track && (
              <div><dt><label htmlFor={`cj-until-${s.key}`}>يمتد</label></dt>
                <dd><select id={`cj-until-${s.key}`} aria-label={`يمتد ${s.title}`} value={row.until} onChange={(e) => plan.onUntil(s.key, e.target.value)}>
                  {Object.entries(row.until_options).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
                </select></dd></div>
            )}
            {row.source === 'cohort' && !row.pinned && (
              <div><dt>مدة البرنامج {durationAr(row.program_days) || 'صفر'}</dt>
                <dd><button type="button" className="stg-act" aria-label={`ارجع إلى مدة البرنامج: ${s.title}`} onClick={() => plan.onDays(s.key, null)}>ارجع إليها</button></dd></div>
            )}
            {row.pinned && (
              <div><dt>مثبتة بتاريخيها</dt>
                <dd><button type="button" className="stg-act" aria-label={`اجعلها تتبع المدد: ${s.title}`} onClick={() => plan.onUnpin(s.key)}>اجعلها تتبع المدد</button></dd></div>
            )}
            {(own || row.until_source === 'cohort') && (
              <div><dt>{own ? (row.track ? 'بدايته لهذه الدفعة' : 'توازيها لهذه الدفعة') : 'نهايته لهذه الدفعة'}</dt>
                <dd><button type="button" className="stg-act" aria-label={`ارجع لقاعدة البرنامج: ${s.title}`} onClick={() => { if (own) plan.onWith(s.key, null); if (row.until_source === 'cohort') plan.onUntil(s.key, null); }}>ارجع لقاعدة البرنامج</button></dd></div>
            )}
          </dl>
        )}
        {row.off && <p className="stg-m">{foldOf?.(s.key) || (service ? 'لا يحجزها أحد ما دامت موقوفة، وما سبق محفوظ.' : 'لا تاريخ لها في هذه الدفعة، وما بعدها يبدأ في مكانها. من يقف فيها ينتقل إلى ما بعدها، وما أنجزه محفوظ.')}</p>}
        {service && !row.off && <p className="stg-m">{s.avail_ar}. {s.note_ar}</p>}
        <button type="button" id={`cj-off-${s.key}`} className={`stg-act${row.off ? '' : ' quiet'} jx-off`} disabled={!!row.block} aria-describedby={row.block ? why : undefined}
          aria-label={`${row.off ? 'أعدها' : 'أوقفها'} لهذه الدفعة: ${s.title}`} onClick={() => plan.onOff(s.key, !row.off)}>{row.off ? 'أعدها لهذه الدفعة' : 'أوقفها لهذه الدفعة'}</button>
      </div>
      {row.block && <p id={why} className="jx-hint-s">{row.block.msg}</p>}
      {dates && !row.off && (dates.err ? <p id={`${id}-err`} className="is-bad" role="alert">{dates.err}. لم تتغير المسودة.</p> : null)}
      {dates && !row.off && <p id={`${id}-hint`} className="jx-hint-s">{dates.hint}</p>}
      {!row.off && row.with && <p className="jx-hint-s">تُفتح مع بداية «{refTitle}»، والمدة بعدها للتواريخ وحدها.</p>}
      {!row.off && row.track && <p className="jx-hint-s">يسير بجانب المراحل، فلا يؤخر ما بعده ولا يطيل الرحلة.</p>}
      {!row.off && row.was_ar && row.was_ar !== `كانت ${durationAr(row.program_days)}` && <p className="jx-hint-s">{row.was_ar}.</p>}
      {!row.off && row.over && <p className="is-warn" role="note">{clean(row.over.msg)}. التجاوز مسموح، والمجموعة تنتهي بأطول أعضائها.</p>}
      {rules}
    </div>
  );
}

/** قائمة أفعال سطر: زر النقاط واسمه، وتُغلق بالاختيار وبمفتاح Esc وبالنقر خارجها */
export function RowMenu({ label, items, onPick }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null), btn = useRef(null);
  const id = useId();
  useEscape(() => { setOpen(false); btn.current?.focus(); }, open);
  useEffect(() => {
    if (!open) return undefined;
    const out = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', out);
    return () => document.removeEventListener('pointerdown', out);
  }, [open]);
  if (!items.length) return <span />;
  return (
    <div className="jx-more" ref={box} onBlur={(e) => { if (open && e.relatedTarget && !box.current?.contains(e.relatedTarget)) setOpen(false); }}>
      <button type="button" ref={btn} className="jx-dots" aria-label={label} aria-expanded={open} aria-controls={id} onClick={() => setOpen((x) => !x)}><Svg d="M4.5 10h.01M10 10h.01M15.5 10h.01" /></button>
      {open && <div className="jx-menu" id={id}>{items.map((x) => <button key={x.key} type="button" className={x.danger ? 'is-danger' : undefined} title={x.title} aria-label={x.aria} onClick={() => { setOpen(false); btn.current?.focus(); onPick(x.key); }}>{x.label}</button>)}</div>}
    </div>
  );
}

/** أيام الورشة في المرحلة: سطر لكل يوم بتاريخه وحضوره وفعله المنتظر، وبقية أفعاله في قائمته */
export function StageDays({ s, days, act }) {
  const id = `cj-days-in-${s.key}`;
  const today = riyadhDay(new Date());
  // «إلزامية» تُكتب حين يكون بينها اختيارية، وإلا فكلها إلزامية ويسمعها قارئ الشاشة وحده
  const mixed = days.rows.some((r) => r.counting.optional);
  const marks = (r) => [days.reqs.length > 1 ? r.req_title : '', !r.active ? 'ملغى لهذه الدفعة' : '', r.general ? 'لكل دفعات البرنامج' : ''].filter(Boolean);
  return (
    <section className="jx-days" id={id} tabIndex={-1} aria-labelledby={`${id}-h`}>
      <header className="jx-h">
        <h4 id={`${id}-h`}>{days.head_ar}<span className={days.tone === 'warn' ? 'is-warn' : undefined}>، {days.count_ar}</span></h4>
        {act.canWrite && <button type="button" className="stg-act jx-day-add" aria-label={`أضف يومًا أو ورشة في ${s.title}`} onClick={() => act.add(days, s)}>أضف يومًا</button>}
      </header>
      {act.error && <p className="load-err" role="alert">{act.error}. <button type="button" className="btn-sm" onClick={act.retry}>أعد المحاولة</button></p>}
      {!days.rows.length ? <p className="stg-m jx-none">{act.canWrite ? days.empty_ar : 'لا أيام بعد.'}</p> : (
        <ul>
          {days.rows.map((r) => {
            const p = dayParts(r, today);
            const { main, rest } = dayActions(r, { canWrite: act.canWrite, today });
            const run = (k) => act[k](r);
            const over = act.sprintOf?.(s.key) ? `خارج تاريخي «${s.title}»${s.window_ar ? ` (${s.window_ar})` : ''}. الحضور يُحسب، وانقل اليوم أو عدّل المدة.` : 'خارج نافذة المرحلة لهذه الدفعة. الحضور يُحسب، وراجع الموعد أو مدة المرحلة.';
            return (
              <li key={r.id} className={[r.active ? '' : 'is-off', p.today ? 'is-today' : ''].filter(Boolean).join(' ') || undefined} data-day={r.id}>
                <p className="jx-d">{p.big && <b>{p.big}</b>}<small className={r.undated ? 'is-warn' : undefined}>{p.small}</small></p>
                <div>
                  <b>{r.title}</b>
                  <small>{[r.undated ? '' : p.today ? `حتى ${riyadhTime(r.raw.ends_at)}` : `${riyadhTime(r.raw.starts_at)} إلى ${riyadhTime(r.raw.ends_at)}`, dayPlace(r), r.trainer_ar, r.qr ? '' : r.verify_ar].filter(Boolean).join('، ')}</small>
                  <small className={marks(r).length || mixed ? undefined : 'sr-only'}>{marks(r).map((t) => `${t}، `).join('')}<span data-testid="day-counting" className={r.counting.optional ? 'optional' : undefined} title={r.counting.title}>{r.counting.text}</span></small>
                  {r.over && <small className="is-warn" role="note">{r.over_ar}</small>}
                  {r.outside && <small className="is-warn jx-out" role="note">{over}</small>}
                </div>
                <p className="jx-at">{r.expected == null ? '' : r.started ? <><b>{r.attended}</b> من {r.expected} حضروا</> : <><b>{r.expected}</b> {countAr(r.expected, 'متوقع', 'متوقعان', 'متوقعون', 'متوقعًا').replace(/^\d+\s*/, '')}</>}
                  {r.capacity_ar && <small className={r.over ? 'is-warn' : undefined}>{r.capacity_ar}</small>}</p>
                {main ? <button type="button" className={`stg-act${main.gold ? '' : ' quiet'}`} title={main.title} aria-label={`${main.aria}: ${r.title}`} onClick={() => run(main.key)}>{main.label}</button> : <span />}
                <RowMenu label={`أفعال أخرى: ${r.title}`} items={rest.map((x) => ({ ...x, aria: `${x.aria}: ${r.title}` }))} onPick={run} />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** مرحلة بلا نشاط حضور (المسار الموجّه): الزر يفتح نموذج الورشة نفسه، والحفظ يضيف نشاط «ورش إضافية» إلى برنامج الدفعة */
export function NoAttend({ s, act }) {
  const id = `cj-noattend-${s.key}`;
  return (
    <section className="jx-days" id={`cj-days-in-${s.key}`} tabIndex={-1} aria-labelledby={`${id}-h`} data-testid={id}>
      <header className="jx-h">
        <h4 id={`${id}-h`}>ورش {s.title}</h4>
        <button type="button" className="stg-act jx-day-add" aria-describedby={`${id}-why`} aria-label={`أضف ورشة في ${s.title}`} onClick={() => act.guided(s)}>أضف ورشة</button>
      </header>
      <p className="stg-m jx-none" id={`${id}-why`}>{NO_ATTEND_AR} {GUIDED_HINT_AR} <button type="button" className="stg-act" onClick={() => act.noAttend(s)}>ما الذي يمكن فعله؟</button></p>
    </section>
  );
}

/** قواعد المرحلة كما تُقرأ: مع من تسير، ومتى تُفتح، وإلى أين تمتد */
export const rulesOf = (s, group) => [group?.together ? group.note_ar : '', s.with_ar, s.until_ar ? `${s.until_ar}، ولا يؤخر ما بعده` : '', s.due_ar, s.offset_ar, s.rule_ar,
  s.window_source === 'schedule' ? s.window_source_ar : ''].filter((t, i, a) => t && a.indexOf(t) === i);

/** حقائق المرحلة في وضع العرض: قواعدها، وأنشطتها غير الحضور، ومن أنهاها، و«عدّل التاريخين» */
export function StageFacts({ s, row, group, lead, acts, hasDays, foldOf, onJourney, onEditDates }) {
  if (s.off) return <div className="jx-facts"><p className="stg-m">{s.lane === 'service' ? 'موقوفة لهذه الدفعة، فلا يحجزها أحد. ' : foldOf?.(s.key) || 'لا تاريخ لها في هذه الدفعة، وما بعدها يبدأ في مكانها. من يقف فيها ينتقل إلى ما بعدها، وما أنجزه محفوظ.'}</p><p className="stg-m">{s.acts.text}</p></div>;
  const service = s.lane === 'service';
  return (
    <div className="jx-facts">
      {service ? <p className="stg-m">{[s.note_ar, s.max_ar].filter(Boolean).join(' ')}</p> : rulesOf(s, group).map((t) => <p key={t} className="stg-m">{t}</p>)}
      {s.today_ar && !lead && <p className="stg-m">{s.today_ar}</p>}
      {(acts.length > 0 || !hasDays) && <h4>{hasDays ? 'أنشطتها الأخرى' : 'أنشطتها'}</h4>}
      {acts.length > 0 ? <ul>{acts.map((a) => <li key={a.id}>{onJourney ? <button type="button" title={a.kind_ar} aria-label={`${a.title}، افتحه في رحلة البرنامج`} onClick={() => onJourney()}>{a.title}</button> : a.title}</li>)}</ul> : !hasDays && <p className="stg-m">{s.acts.text}</p>}
      {s.acts.shown < s.acts.total && <p className="stg-m">{s.acts.text}</p>}
      {service && !s.usage && <p className="stg-m">من استفاد منها يظهر مع أعداد المشاركين.</p>}
      {s.people?.done > 0 && <p className="stg-m jx-done">أنهى المرحلة {peopleAr(s.people.done)}</p>}
      {row?.source === 'cohort' && !row.pinned && <p className="stg-m">{row.source_ar}</p>}
      {onEditDates && row?.dates && <button type="button" className="stg-act" aria-label={`عدّل التاريخين: ${s.title}`} onClick={() => onEditDates(s.key)}>عدّل التاريخين</button>}
    </div>
  );
}
