// ════════════════════════════════════════════════════════════════
// تبويب «الرحلة» في ملف الدفعة: الرحلة كاملة في نظرة واحدة (R1)، ومكان تعديل مدة كل مرحلة لهذه الدفعة (R2a)
// ════════════════════════════════════════════════════════════════
// ثلاث طبقات من أعلى لأسفل: الرأس (البداية والنهاية والمدة واليوم)، والخط الزمني الحي (JourneyTimeline نفسه)، وبطاقات
// المراحل بالمحاور، والمراحل التي «تسير معًا» ممرات تحت بعضها. ثم خريطة الرحلة (R0) بأعداد الناس.
// وضع التحرير (R2a): عداد مدة في كل بطاقة (أيام أو أسابيع، القرار 9)، والخط والبطاقات معاينة حية للمسودة، ثم «راجع
// واحفظ» تفتح نافذة الأثر من الخادم (admin.cohort-plan op=preview)، والحفظ والتراجع والسجل بالإجراء نفسه. هذا التبويب
// كاتب خطة الدفعة الوحيد (القرار 23). لا حساب تاريخ هنا: المسودة من planEdit وتواريخها من cohortPlan (cohort-journey.js).
// والإيقاف (R2b): مفتاح «أوقف لهذه الدفعة» في كل بطاقة، مقفل بسببه للمحمية ولمرجع «تبدأ مع»، والموقوفة باهتة في مكانها
// وتعود بنقرة. ونافذة الأثر تسمي من ينتقل والقواعد التي سقط شرطها والمعالم المستبعدة، وفيها «أبلغ المشاركين» (القرار 13)
// وسؤال من تجاوز مرحلة تعود (القرار 12).
// والتوازي (R3a): «تسير مع» وإزاحة من بداية المرجع في كل بطاقة، وتنبيه التجاوز، والممر في الخط يبدأ بإزاحته.
// وأيام الورشة (W3، تصور 2026-11-18 ب5.4): في بطاقة كل مرحلة فيها حضور جلسات أيامها لهذه الدفعة بموعدها ومكانها وطريقتها
// وحضورها وسعتها، و«+ يوم أو ورشة» والتحرير والإلغاء بنموذج «الحضور والجلسات» وadmin.workshop-save نفسيهما (مسار كتابة واحد).
// وغير الإلزامية (T0): «عند الحاجة» أو «اختيارية» بإطار متقطع في الخط والبطاقة.
// والسحب (D1، ب5.3): في وضع التحرير لمن يكتب، سحب الشريط في الخط يكتب في المسودة نفسها التي تكتبها العدادات (dropToEdit ثم
// mergeEdit ثم planDraft)، والحفظ بنافذة الأثر نفسها. البداية للممر والمسار (الإزاحة)، والطرف للمدة أو نهاية المسار، والإفلات
// على مرحلة أخرى «تسير مع»، والإفلات في «مسارات مستمرة» يُرفض برابط «غيّرها في البرنامج». بلا مكتبة، والعدادات بديل دائم.
// وورشة من الخط (تصور تشغيل الدفعة 2026-11-19، المرحلة 4): زر «+ ورشة على الخط» في المحور الزمني الكامل وفي اللوحة يدخل وضع إضافة
// صريحًا، وفيه نقرة على يوم في صف مرحلة (أو الأسهم ثم Enter) تفتح نموذج الجلسة نفسه معبأً بالمرحلة والتاريخ بتوقيت الرياض، ثم
// تأكيد قبل الحفظ بـadmin.workshop-save نفسه. خارج الوضع نقرة الشريط تفتح بطاقته وحدها، وفي وضع تحرير الخطة (السحب) لا وضع
// إضافة. والنموذج يحمل المدرب (من خبراء الدفعة) و«أرسل الدعوة عند الحفظ» و«أبلغ المدعوين بالتغيير». والمرحلة بلا نشاط حضور
// لا تُضاف فيها جلسة (القرار 5: لا جلسة بلا نشاط): تُقال الجملة ويُعرض ما يمكن.
// البيانات: admin.cohort-definition وadmin.milestones وadmin.cohort-journey وadmin.cohort-workshops للقراءة، وadmin.cohort-plan للخطة.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { L } from '../leaders.js';
import { Spinner, useEscape, useUI } from '../ui.jsx';
import { withRubricReason } from '../rubric-reason.js';
import Form from '../Form.jsx';
import { Attendance, inviteSession, QrScreen, sessionFields } from './Activities.jsx';
import { cancelResultAr, countingConfirm, countingField, countingValue, deleteConfirm, EACH_EFFECT_AR, leaveAsk, leaveConfirm, leaveKind, extraEffectAr, GUIDED_EFFECT_AR, mailConfirm, needsCountingPreview, OPTIONAL_EFFECT_AR, OUTSIDE_SAVE_AR, saveBody, savedAr, stageWorkshopReqs, workshopDays } from '../workshop-days.js';
import { ADD_MINUTES, addScale, outsideWindow, sessionTimes } from '../timeline-add.js';
import { dateOnly, dateTime, riyadhWhen as whenRiyadh } from '../dates.js';
import JourneyTimeline from '../../../shared/ui/JourneyTimeline.jsx';
import JourneyMap from '../../../shared/ui/JourneyMap.jsx';
import JourneyAxis from '../../../shared/ui/JourneyAxis.jsx';
import {
  blockedNotes,
  applyDrop, cohortTimeline, datesPatch, impactTail, endsOffer, dragGhostAr, dropToEdit, fromUnit, historyRows, mergeEdit, impactAr, inUnit, journeyHeader, journeyKpis, journeyLanes, membersAr, planBody, planCohort, planDraft,
  planLock, stepDays, suggestDays, TAB_TIMELINE_OMIT, unitFor, unpinPatch,
} from '../cohort-journey.js';
import { PLAN_DAYS_MAX, planDaysMin, planOffKeys } from '../../../supabase/functions/leaders-api/stage-windows.js';
import { outsideSessions, scalePos, timelineAxis } from '../../../supabase/functions/leaders-api/journey-timeline.js';
import { addDays, daysBetween } from '../../../supabase/functions/leaders-api/milestones.js';
import { countAr } from '../../../supabase/functions/leaders-api/labels.js';
import { durationAr } from '../../../supabase/functions/leaders-api/journey.js';
import { foldOffSprints, isSprint } from '../../../supabase/functions/leaders-api/sprint.js';
import JourneyWizard, { genSummaryAr } from './JourneyWizard.jsx';
import DaysGrid from './DaysGrid.jsx';
import '../cohort-journey.css';

export const NO_ATTEND_AR = 'هذه المرحلة ليس في برنامجها نشاط حضور.';
export const GUIDED_HINT_AR = 'تُضاف إليها ورشة إلزامية أو اختيارية، وبأول ورشة يُنشأ لها نشاط «ورش إضافية» في برنامج الدفعة.';
const GENERAL_EDIT_AR = 'جلسة عامة لكل دفعات البرنامج: ما تغيّره هنا أو تحذفه يسري على كل الدفعات.';
const editsAr = (n) => countAr(n, 'تعديل واحد', 'تعديلان', 'تعديلات', 'تعديلًا');

// الخريطة تُحسب من رحلة كل عضو على الخادم: تلقائيًا للدفعة الصغيرة، وللمفتوحة أو الكبيرة بطلب صريح (R0)
export const JOURNEY_AUTO_MAX = 300;

// عداد المدة في البطاقة: [-] الرقم بوحدته [+]، والوحدة أيام أو أسابيع، ومصدر المدة، و«ارجع لمدة البرنامج».
// المثبتة بتاريخ لا تتبع مدتها: العداد مقفل وسببه مكتوب، وتاريخاها يُغيَّران من حقلي التاريخ تحته، و«اتبع المدد» يحررها وحدها
function PlanControl({ s, row, stage, onDays, onUnpin }) {
  const [unit, setUnit] = useState(() => unitFor(row.days));
  const [text, setText] = useState(null);
  const min = planDaysMin(stage || {});
  const id = `cj-days-${s.key}`;
  const set = (d) => { setText(null); onDays(s.key, Math.max(min, Math.min(PLAN_DAYS_MAX, d))); };
  if (row.pinned) {
    return (
      <p className="cj-plan locked" id={id}><span className="cj-lock" aria-hidden="true" />
        <span>مثبتة بتاريخ ({row.days_ar})، فلا تتحرك بتغيير ما قبلها. غيّر تاريخيها من الحقلين، أو
          {' '}<button type="button" className="la-link" aria-label={`اجعلها تتبع المدد: ${s.title}`} onClick={() => onUnpin(s.key)}>اجعلها تتبع المدد</button>.</span>
      </p>
    );
  }
  const value = text ?? String(inUnit(row.days, unit));
  return (
    <div className={`cj-plan${row.edited ? ' edited' : ''}`} role="group" aria-label={`مدة ${s.title}`}>
      <div className="cj-step">
        <button type="button" aria-label={`أنقص مدة ${s.title}`} disabled={row.days <= min} onClick={() => set(stepDays(row.days, unit, -1, min))}>−</button>
        <input id={id} type="text" inputMode="numeric" dir="ltr" aria-label={`مدة ${s.title} ب${unit === 'weeks' ? 'الأسابيع' : 'الأيام'}`} value={value}
          onChange={(e) => { setText(e.target.value); const d = fromUnit(e.target.value, unit); if (d != null && e.target.value.trim() !== '') onDays(s.key, Math.max(min, Math.min(PLAN_DAYS_MAX, d))); }}
          onBlur={() => setText(null)} />
        <select aria-label={`وحدة مدة ${s.title}`} value={unit} onChange={(e) => { setUnit(e.target.value); setText(null); }}>
          <option value="days">أيام</option><option value="weeks">أسابيع</option>
        </select>
        <button type="button" aria-label={`زد مدة ${s.title}`} disabled={row.days >= PLAN_DAYS_MAX} onClick={() => set(stepDays(row.days, unit, 1, min))}>+</button>
      </div>
      <span className="cj-plan-meta">
        <b>{row.days_ar}</b>
        <small className={row.source === 'cohort' ? 'own' : ''}>{row.source_ar}</small>
        {row.was_ar && <small className="cj-was">{row.was_ar}</small>}
        {row.source === 'cohort' && <button type="button" className="la-link" onClick={() => onDays(s.key, null)}>ارجع لمدة البرنامج</button>}
      </span>
    </div>
  );
}

// تاريخا المرحلة في بطاقتها: بداية ونهاية بحقلي تاريخ، للمثبتة بتاريخ وغيرها. يكتبان في المسودة نفسها (datesPatch ثم mergeEdit)،
// فالخط والبطاقات معاينة حية، والحفظ بـ«راجع واحفظ» ونافذة الأثر. تغيير البداية ينقل المرحلة بمدتها، وتغيير النهاية يغيّر مدتها.
// ما يرفضه الحارس (planDatesResolve: قبل بداية الدفعة، أو خارج مدى مرجع «تسير مع») يُكتب سببه تحت الحقلين ولا تتغير المسودة
const fullDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && v >= '2000-01-01';
function DatesControl({ s, row, onDates }) {
  const [text, setText] = useState(null);
  const [err, setErr] = useState('');
  const d = row.dates;
  // المسودة تغيرت من غير هذين الحقلين (عداد أو سحب أو إلغاء): يعرضان ما فيها
  useEffect(() => { setText(null); setErr(''); }, [d?.from, d?.to]);
  if (!d) return null;
  const from = text?.from ?? d.from, to = text?.to ?? d.to;
  const id = `cj-dates-${s.key}`;
  const apply = (next) => {
    setText(next);
    if (!fullDay(next.from) || !fullDay(next.to)) { setErr(''); return; }
    if (next.from === d.from && next.to === d.to) { setText(null); setErr(''); return; }
    const r = onDates(s.key, next.from, next.to);
    setErr(r?.reject ? String(r.reject.msg).replace(/[.،\s]+$/, '') : '');
    if (!r?.reject) setText(null);
  };
  // البداية تنقل المرحلة بمدتها (النهاية تتبعها)، والنهاية تغيّر المدة
  const len = Math.max(0, daysBetween(d.from, d.to));
  const hint = row.with ? `تسير مع «${d.with_title}»: بدايتها من ${dateOnly(d.with_min)} إلى ${dateOnly(d.with_max)}.`
    : row.pinned ? 'مثبتة بتاريخيها، وما بعدها يُزاح منها.' : 'تغيير البداية يثبّتها بتاريخها فيُزاح ما بعدها منها، وتغيير النهاية يغيّر مدتها وحدها.';
  return (
    <fieldset className={`cj-plan cj-dates${row.edited ? ' edited' : ''}${err ? ' bad' : ''}`} id={id}>
      <legend>تاريخا {s.title}</legend>
      <label htmlFor={`${id}-from`}><span>تبدأ</span>
        <input id={`${id}-from`} type="date" dir="ltr" aria-label={`تبدأ ${s.title}`} value={from} min={row.with ? d.with_min : d.min} max={row.with ? d.with_max : undefined} aria-describedby={`${id}-hint${err ? ` ${id}-err` : ''}`} aria-invalid={!!err}
          onChange={(e) => apply({ from: e.target.value, to: fullDay(e.target.value) ? addDays(e.target.value, len) : to })} />
      </label>
      <label htmlFor={`${id}-to`}><span>تنتهي</span>
        <input id={`${id}-to`} type="date" dir="ltr" aria-label={`تنتهي ${s.title}`} value={to} min={fullDay(from) ? from : d.min} aria-describedby={`${id}-hint${err ? ` ${id}-err` : ''}`} aria-invalid={!!err}
          onChange={(e) => apply({ from, to: e.target.value })} />
      </label>
      <small id={`${id}-hint`} className="cj-dates-hint">{hint}</small>
      {err && <p id={`${id}-err`} className="cj-dates-err" role="alert"><span aria-hidden="true">!</span>{err}. لم تتغير المسودة.</p>}
    </fieldset>
  );
}

// «تسير مع» لهذه الدفعة (R3a): قائمة بالمراحل السابقة في المحور (planWithCandidates) أو «لا شيء»، ومعها عداد الإزاحة
// «تبدأ بعد N من بدايتها» بأيام أو أسابيع، من 0 إلى مدة المرجع (البند 4.6). الإزاحة تخطيط للتواريخ وحدها: الفتح يبقى مع
// بداية المرجع (القرار 6). وتنبيه التجاوز إن انتهت بعد مرجعها: مسموح، والمجموعة تطول به
function WithControl({ s, row, onWith, onOffset }) {
  const [unit, setUnit] = useState(() => unitFor(row.offset));
  const [text, setText] = useState(null);
  if (row.with_lock || (!row.with_options.length && !row.with)) return null;
  const sel = `cj-with-${s.key}`;
  const id = `cj-offset-${s.key}`;
  const max = row.offset_max;
  const setOff = (d) => { setText(null); onOffset(s.key, Math.max(0, Math.min(max, d))); };
  const value = text ?? String(inUnit(row.offset, unit));
  const own = row.par_source === 'cohort';
  const refTitle = row.with ? (row.with_options.find((o) => o.key === row.with)?.title || row.with) : '';
  return (
    <div className={`cj-plan cj-par${row.edited ? ' edited' : ''}`} role="group" aria-label={`توازي ${s.title}`}>
      <label className="cj-par-with" htmlFor={sel}>
        <span>{row.track ? 'يبدأ مع' : 'تسير مع'}</span>
        <select id={sel} value={row.with || ''} onChange={(e) => onWith(s.key, e.target.value || false)}>
          {!row.track && <option value="">لا شيء (تبدأ بعد ما قبلها)</option>}
          {row.with_options.map((o) => <option key={o.key} value={o.key}>{o.title}</option>)}
          {row.with && !row.with_options.some((o) => o.key === row.with) && <option value={row.with}>{refTitle}</option>}
        </select>
      </label>
      {row.with && (
        <div className="cj-par-off">
          <span id={`${id}-l`}>تبدأ بعد</span>
          <div className="cj-step">
            <button type="button" aria-label={`أنقص إزاحة ${s.title}`} disabled={row.offset <= 0} onClick={() => setOff(stepDays(row.offset, unit, -1, 0, max))}>−</button>
            <input id={id} type="text" inputMode="numeric" dir="ltr" aria-label={`إزاحة ${s.title} عن بداية «${refTitle}» ب${unit === 'weeks' ? 'الأسابيع' : 'الأيام'}`} value={value}
              aria-describedby={`${id}-max`}
              onChange={(e) => {
                const d = fromUnit(e.target.value, unit);
                if (d == null || e.target.value.trim() === '') { setText(e.target.value); return; }
                onOffset(s.key, Math.max(0, Math.min(max, d)));
                // خارج المدى: يُحصر في المسودة، فيعرض الحقل ما حُفظ فعلًا لا ما كُتب
                setText(d > max || d < 0 ? null : e.target.value);
              }}
              onBlur={() => setText(null)} />
            <select aria-label={`وحدة إزاحة ${s.title}`} value={unit} onChange={(e) => { setUnit(e.target.value); setText(null); }}>
              <option value="days">أيام</option><option value="weeks">أسابيع</option>
            </select>
            <button type="button" aria-label={`زد إزاحة ${s.title}`} disabled={row.offset >= max} onClick={() => setOff(stepDays(row.offset, unit, 1, 0, max))}>+</button>
          </div>
          <span>من بدايتها</span>
          <small id={`${id}-max`} className="cj-par-max">{row.track ? `مسار مستمر: يبدأ بعد أي عدد أيام من بداية «${refTitle}»، حتى ${max} يومًا` : <>أقصاها مدة «{refTitle}»: {max ? durationAr(max) : 'صفر'}</>}</small>
        </div>
      )}
      <span className="cj-plan-meta">
        <small className={own ? 'own' : ''}>{own ? 'معدّل لهذه الدفعة' : 'من البرنامج'}</small>
        {row.with && <small>{row.track ? `يُفتح مع بداية «${refTitle}»، والإزاحة تخطيط للتواريخ` : `الإزاحة تخطيط للتواريخ: تُفتح مع بداية «${refTitle}»`}</small>}
        {own && <button type="button" className="la-link" onClick={() => onWith(s.key, null)}>ارجع لقاعدة البرنامج</button>}
      </span>
    </div>
  );
}

// نهاية المسار المستمر لهذه الدفعة (T1): نهاية الرحلة (نهاية الدفعة في ملفها)، أو مدته، أو نهاية طور، أو نهاية مرحلة.
// يكتب until في المسودة نفسها، ونافذة الأثر تسمي تغير امتداده قبل الحفظ
function UntilControl({ s, row, onUntil }) {
  const id = `cj-until-${s.key}`;
  const own = row.until_source === 'cohort';
  return (
    <div className={`cj-plan cj-until${row.edited ? ' edited' : ''}`} role="group" aria-label={`نهاية ${s.title}`}>
      <label className="cj-par-with" htmlFor={id}>
        <span>يمتد حتى</span>
        <select id={id} value={row.until} onChange={(e) => onUntil(s.key, e.target.value)}>
          {Object.entries(row.until_options).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
        </select>
      </label>
      <span className="cj-plan-meta">
        <small className={own ? 'own' : ''}>{own ? 'معدّلة لهذه الدفعة' : 'من البرنامج'}</small>
        <small>يسير بجانب المراحل، فلا يؤخر ما بعده ولا يطيل الرحلة</small>
        {own && <button type="button" className="la-link" onClick={() => onUntil(s.key, null)}>ارجع لقاعدة البرنامج</button>}
      </span>
    </div>
  );
}

// مفتاح «أوقف لهذه الدفعة» (R2b): مفتاح تبديل بحالته، والمحمية ومرجع «تبدأ مع» مقفلة وسببها مكتوب تحته ومربوط به،
// والموقوفة التي تبدأ مع مرجع موقوف لا تُعاد قبله (القرار 22)
function OffSwitch({ s, row, onOff }) {
  const id = `cj-off-${s.key}`;
  const why = `${id}-why`;
  const disabled = !!row.block;
  return (
    <div className={`cj-off${row.off ? ' on' : ''}${disabled ? ' locked' : ''}`}>
      <button type="button" role="switch" id={id} className="cj-switch" aria-checked={row.off} disabled={disabled}
        aria-describedby={disabled ? why : undefined} onClick={() => onOff(s.key, !row.off)}>
        <span className="cj-switch-track" aria-hidden="true"><span className="cj-switch-knob" /></span>
        <span className="cj-switch-label">أوقف لهذه الدفعة</span>
      </button>
      {disabled && <small id={why} className="cj-off-why"><span className="cj-lock" aria-hidden="true" />{row.block.msg}</small>}
      {row.off && !disabled && <small className="cj-off-why">موقوفة في هذه المسودة: تختفي من الخط ويُزاح ما بعدها. أعدها بالمفتاح نفسه.</small>}
    </div>
  );
}

// أيام الورشة في البطاقة (W3): العداد «X من Y محددة»، وصف لكل يوم، وأدوات الكتابة لمن يكتب وحده (canWrite)
function StageDays({ s, days, act }) {
  const id = `cj-days-${s.key}`;
  return (
    <section className="cj-days" id={id} tabIndex={-1} aria-labelledby={`${id}-h`}>
      <header className="cj-days-head">
        <h6 id={`${id}-h`}>{days.head_ar}</h6>
        <span className={`cj-days-count tone-${days.tone}`}>{days.count_ar}</span>
        {act.canWrite && <button type="button" className="btn-sm primary cj-day-add" aria-label={`يوم أو ورشة في ${s.title}`} onClick={() => act.add(days, s)}>+ يوم أو ورشة</button>}
      </header>
      {act.error && <p className="cj-alert" role="alert"><span aria-hidden="true">!</span><span>{act.error} <button type="button" className="la-link" onClick={act.retry}>أعد المحاولة</button></span></p>}
      {!days.rows.length ? <p className="la-muted cj-days-none">{days.empty_ar}</p> : (
        <ul className="cj-day-list">
          {days.rows.map((r) => (
            <li key={r.id} className={`cj-day${r.active ? '' : ' off'}${r.held ? ' held' : ''}${r.undated ? ' tbd' : ''}`} data-day={r.id}>
              <div className="cj-day-main">
                <b className="cj-day-t">{r.title}</b>
                <span className={`cj-tag cj-counting${r.counting.optional ? ' optional' : ''}`} title={r.counting.title} data-testid="day-counting">{r.counting.text}</span>
                {!r.active && <span className="cj-tag">ملغى لهذه الدفعة</span>}
                {r.general && <span className="cj-tag" title="جلسة عامة تظهر لكل دفعات البرنامج">لكل الدفعات</span>}
                {days.reqs.length > 1 && <small className="cj-day-req">{r.req_title}</small>}
              </div>
              <p className="cj-day-meta">
                <span className={r.undated ? 'cj-warn' : ''}>{r.when_ar}</span>
                <span>{r.place_ar}</span>
                <span>{r.verify_ar}</span>
                {r.trainer_ar && <span className="cj-day-trainer">{r.trainer_ar}</span>}
              </p>
              {(r.counts_ar || r.capacity_ar) && (
                <p className="cj-day-nums">
                  {r.counts_ar && <span>{r.counts_ar}</span>}
                  {r.capacity_ar && <span className={r.over ? 'over' : ''}>{r.capacity_ar}</span>}
                </p>
              )}
              {r.over && <p className="cj-day-warn" role="note"><span aria-hidden="true">!</span>{r.over_ar}</p>}
              {r.outside && <p className="cj-day-warn" role="note"><span aria-hidden="true">!</span>{act.sprintOf?.(s.key) ? `خارج تاريخي «${s.title}»${s.window_ar ? ` (${s.window_ar})` : ''}. الحضور يُحسب، وانقل اليوم أو عدّل المدة.` : 'خارج نافذة المرحلة لهذه الدفعة. الحضور يُحسب، وراجع الموعد أو مدة المرحلة.'}</p>}
              <div className="la-row cj-day-acts">
                {r.qr && r.active && <button type="button" className="btn-sm ghost" onClick={() => act.qr(r)}>اعرض رمز الحضور</button>}
                {r.expected != null && <button type="button" className="la-link" onClick={() => act.attendance(r)}>قائمة الحضور</button>}
                {act.canWrite && r.can_invite && <button type="button" className="la-link" title="بريد بالموعد والمكان وملف تقويم لأعضاء الدفعة. التذكير قبل يوم وقبل ساعة يُرسل آليًا." onClick={() => act.invite(r)}>{r.invited ? 'أُرسلت الدعوة' : 'أرسل الدعوة'}</button>}
                {act.canWrite && <button type="button" className="la-link" aria-label={`حرّر: ${r.title}`} onClick={() => act.edit(r)}>حرّر</button>}
                {act.canWrite && (r.active
                  ? <button type="button" className="la-link danger" aria-label={`ألغِ اليوم: ${r.title}`} onClick={() => act.cancel(r)}>ألغِ اليوم</button>
                  : <button type="button" className="la-link" aria-label={`أعده: ${r.title}`} onClick={() => act.restore(r)}>أعده</button>)}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// rows: صف كل مرحلة في خطة الدفعة (planDraft) دائمًا، وplan: أدوات التحرير في وضع التحرير وحده
// days: أيام الورشة لهذه المرحلة (workshopDays) إن كان فيها حضور جلسات، وact: أدواتها
// onEditDates: خارج وضع التحرير لمن يكتب، «عدّل التاريخين» يدخل وضع التحرير ويضع التركيز في حقل بداية هذه المرحلة
// مرحلة بلا نشاط حضور (المسار الموجّه، قرار المالك 2026-11-21): الزر يفتح نموذج الورشة نفسه، والحفظ يضيف نشاط «ورش إضافية»
// إلى برنامج الدفعة بنسخة تُثبَّت عليها. الجملة تحته تقول ذلك قبل النقر، و«ما الذي يمكن فعله؟» يعرض الطريقين
function NoAttend({ s, act }) {
  const id = `cj-noattend-${s.key}`;
  return (
    <section className="cj-days cj-noattend" id={`cj-days-${s.key}`} tabIndex={-1} aria-labelledby={`${id}-h`} data-testid={`cj-noattend-${s.key}`}>
      <header className="cj-days-head">
        <h6 id={`${id}-h`}>أيام وورش {s.title}</h6>
        <button type="button" className="btn-sm ghost cj-day-add" aria-describedby={`${id}-why`} aria-label={`ورشة في ${s.title}`} onClick={() => act.guided(s)}>+ ورشة</button>
      </header>
      <p className="la-muted cj-days-none" id={`${id}-why`}>{NO_ATTEND_AR} {GUIDED_HINT_AR} <button type="button" className="la-link" onClick={() => act.noAttend(s)}>ما الذي يمكن فعله؟</button></p>
    </section>
  );
}

function StageCard({ s, rows = null, plan = null, days = null, act = null, onEditDates = null, foldOf = null }) {
  const head = `cj-st-${s.key}`;
  const row = rows?.[s.key];
  const off = !!(s.off || row?.off);
  return (
    <article id={`cj-stage-${s.key}`} tabIndex={-1} className={`cj-card${s.status ? ` st-${s.status}` : ''}${s.optional ? ` opt md-${s.mode}` : ''}${s.lead ? '' : ' lane'}${row?.edited ? ' edited' : ''}${off ? ' off' : ''}`} aria-labelledby={head}>
      <header className="cj-card-head">
        <h5 id={head}>{s.title}</h5>
        {s.lane === 'track' && <span className="cj-tag cj-lane">{s.lane_ar}</span>}
        <span className="cj-dur">{s.label}</span>
        {!plan && !off && row?.source === 'cohort' && <span className="cj-tag own">معدّلة لهذه الدفعة</span>}
        {s.mode_ar && <span className="cj-tag cj-mode">{s.mode_ar}</span>}
        {s.status_ar && <span className={`cj-state ${s.status}`}><i aria-hidden="true" />{s.status_ar}</span>}
      </header>
      {plan && row && <OffSwitch s={s} row={row} onOff={plan.onOff} />}
      {plan && row && !off && (!row.track || row.until === 'days') && <PlanControl s={s} row={row} stage={plan.stageOf(s.key)} onDays={plan.onDays} onUnpin={plan.onUnpin} />}
      {plan && row && !off && <DatesControl s={s} row={row} onDates={plan.onDates} />}
      {plan && row && !off && <WithControl s={s} row={row} onWith={plan.onWith} onOffset={plan.onOffset} />}
      {plan && row?.track && !off && <UntilControl s={s} row={row} onUntil={plan.onUntil} />}
      {plan && row?.over && !off && <p className="cj-over" role="note"><span aria-hidden="true">!</span>{row.over.msg}. التجاوز مسموح، والمجموعة تنتهي بأطول أعضائها.</p>}
      {off ? <p className="cj-window"><small>{foldOf?.(s.key) || 'لا نافذة لها في هذه الدفعة، وما بعدها يبدأ في مكانها. من يقف فيها ينتقل إلى ما بعدها، وما أنجزه محفوظ.'}</small></p>
        : s.window_ar ? (
          <p className="cj-window"><b>{s.window_ar}</b><small>{s.window_source_ar}</small>
            {!plan && onEditDates && row?.dates && <button type="button" className="la-link cj-dates-open" aria-label={`عدّل التاريخين: ${s.title}`} onClick={() => onEditDates(s.key)}>عدّل التاريخين</button>}</p>
        ) : <p className="cj-window"><small>بلا تواريخ: {s.label}</small></p>}
      {(s.with_ar || s.offset_ar || s.rule_ar || s.until_ar) && (
        <ul className="cj-rules">
          {s.with_ar && <li className="cj-with">{s.with_ar}</li>}
          {s.until_ar && <li className="cj-until-ar">{s.until_ar}، ولا يؤخر ما بعده</li>}
          {s.due_ar && <li className="cj-due">{s.due_ar}</li>}
          {s.offset_ar && <li className="cj-offset">{s.offset_ar}</li>}
          {s.rule_ar && <li>{s.rule_ar}</li>}
        </ul>
      )}
      {s.today_ar && <p className="cj-today">{s.today_ar}</p>}
      <dl className="cj-facts">
        <div><dt>الأنشطة</dt><dd>{s.acts.text}{s.undated && <small className="cj-warn"> · موعد يُحدد لاحقًا</small>}</dd></div>
        {s.people && (
          <div><dt>الناس</dt><dd>
            {s.people.here ? `${s.people.here} الآن` : 'لا أحد الآن'}
            {s.people.late > 0 && <small className="cj-warn"> · {s.people.late} تجاوز موعدها</small>}
            {s.people.done > 0 && <small> · أنهاها {s.people.done}</small>}
          </dd></div>
        )}
      </dl>
      {s.milestones.length > 0 && (
        <ul className="cj-ms" aria-label={`معالم ${s.title}`}>
          {s.milestones.map((m) => (
            <li key={m.id} className={m.excluded ? 'excluded' : m.due ? '' : 'none'}>
              <span className="cj-ms-flag" aria-hidden="true" />
              <span className="cj-ms-t"><b>{m.title}</b><small>{m.anchor_ar}</small></span>
              <span className="cj-ms-due"><b>{m.due_ar}</b>{m.source_ar && <small>{m.source_ar}</small>}</span>
              {m.late > 0 && <span className="cj-ms-late">{m.late} متأخر</span>}
            </li>
          ))}
        </ul>
      )}
      {days && act && !off && <StageDays s={s} days={days} act={act} />}
      {!days && act?.canWrite && act.noAttend && !plan && !off && <NoAttend s={s} act={act} />}
    </article>
  );
}

// بطاقة الخدمة (T2، ب5.2): إتاحتها وحد جلساتها، ومؤشر الاستخدام بدل الحالة («استفاد 7 من 20»). لا نافذة ولا مدة ولا عدادات:
// طبيعتها وإتاحتها من البرنامج، وإيقافها لهذه الدفعة بمفتاحها
function ServiceCard({ s, rows = null, plan = null }) {
  const head = `cj-st-${s.key}`;
  const row = rows?.[s.key];
  // المسودة تحكم إن وُجدت (إيقاف أو إعادة قبل الحفظ)، وإلا المحفوظ (s.off: خدمة موقوفة لهذه الدفعة)
  const off = row ? !!row.off : !!s.off;
  return (
    <article id={`cj-stage-${s.key}`} tabIndex={-1} className={`cj-card svc${off ? ' off' : ''}`} aria-labelledby={head} data-testid={`cj-service-${s.key}`}>
      <header className="cj-card-head">
        <h5 id={head}>{s.title}</h5>
        <span className="cj-tag cj-svc">{s.lane_ar}</span>
        {s.mode_ar && <span className="cj-tag cj-mode">{s.mode_ar}</span>}
      </header>
      {plan && row && <OffSwitch s={s} row={row} onOff={plan.onOff} />}
      <p className="cj-window"><b>{off ? 'موقوفة لهذه الدفعة' : s.avail_ar}</b><small>{s.note_ar}</small></p>
      <dl className="cj-facts">
        <div><dt>الأنشطة</dt><dd>{s.acts.text}{s.max_ar && <small> · {s.max_ar}</small>}</dd></div>
        <div><dt>الاستخدام</dt><dd className="cj-usage">{off ? 'لا حجز ما دامت موقوفة' : s.usage ? s.usage.text : 'يظهر بعد قراءة الخريطة'}</dd></div>
      </dl>
    </article>
  );
}

// نافذة المرحلة بلا نشاط حضور: الجملة، ثم «أضفها هنا» (المسار الموجّه: يُنشأ نشاط «ورش إضافية» بالحفظ)، ثم «أضفها في مرحلة
// أخرى» بأسماء المراحل التي فيها نشاط حضور. لا يُنشأ شيء قبل حفظ النموذج
function NoAttendDialog({ stage, others, picked, onHere, onStage, onClose }) {
  useEscape(onClose);
  return (
    <div className="mid-ov" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="la-form mi-form cj-noattend-dlg" role="dialog" aria-modal="true" aria-labelledby="cj-na-h" data-testid="cj-noattend-dialog">
        <h3 id="cj-na-h">لا ورشة في «{stage.title}» الآن</h3>
        <p>{NO_ATTEND_AR} كل ورشة تتبع نشاط حضور في مرحلتها، فمنه تظهر للمشارك في رحلته ويُحسب حضورها.</p>
        <section aria-labelledby="cj-na-h2"><h4 id="cj-na-h2">أضفها في هذه المرحلة</h4>
          <p className="la-muted">{GUIDED_HINT_AR} تختار في النموذج هل هي إلزامية أم اختيارية، وترى أثرها بالأرقام قبل الحفظ.</p>
          <button type="button" className="btn-sm primary" data-testid="cj-na-here" onClick={onHere}>أضف ورشة في «{stage.title}»{picked?.label ? `، ${picked.label}` : ''}</button>
        </section>
        <section aria-labelledby="cj-na-o"><h4 id="cj-na-o">أو أضفها في مرحلة أخرى</h4>
          {others.length ? (
            <ul className="cj-na-list">
              {others.map((o) => <li key={o.key}><button type="button" className="btn-sm ghost" onClick={() => onStage(o)}>{o.title}{picked?.label ? `، ${picked.label}` : ''}</button></li>)}
            </ul>
          ) : <p className="la-muted">لا مرحلة في برنامج هذه الدفعة فيها نشاط حضور بعد.</p>}
        </section>
        <div className="la-row"><button type="button" className="btn-sm ghost" onClick={onClose}>أغلق</button></div>
      </div>
    </div>
  );
}

// نافذة الأثر قبل الحفظ (البند 4.2 هـ): ما تغيّر سطرًا سطرًا، ومن يتأثر، والمعالم، والبريد، من الخادم وحده
// «أبلغ المشاركين» (القرار 13) مطفأ افتراضيًا، ومن تجاوز مرحلة تعود (القرار 12) «اعفِ من تجاوزها» افتراضيًا
function ImpactDialog({ r, busy, canSave, lock, onSave, onClose, opts, setOpts }) {
  useEscape(onClose);
  const lines = r?.impact ? impactAr(r.impact, { notify: opts.notify }) : [];
  const changes = lines.filter((x) => x.kind === 'change');
  const reen = lines.filter((x) => x.kind === 'reenable');
  const rest = lines.filter((x) => x.kind !== 'change' && x.kind !== 'reenable');
  const members = r?.impact?.notify?.members || 0;
  return (
    <div className="mid-ov" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="la-form mi-form cj-impact" role="dialog" aria-modal="true" aria-labelledby="cj-impact-h">
        <h3 id="cj-impact-h">راجع أثر التعديل قبل الحفظ</h3>
        {!r ? <Spinner /> : !r.success ? <p className="la-err" role="alert">{r.message}</p> : (
          <>
            <section aria-labelledby="cj-imp-c"><h4 id="cj-imp-c">ما يتغير</h4>
              {changes.length ? <ul className="cj-imp-list">{changes.map((x) => <li key={x.key} className={`change${x.off ? ` off-${x.off}` : ''}`}>{x.text}</li>)}</ul>
                : <p className="la-muted">لا تغيير في المدد أو التواريخ.</p>}
            </section>
            <section aria-labelledby="cj-imp-w"><h4 id="cj-imp-w">الأثر</h4>
              <ul className="cj-imp-list">{rest.map((x) => <li key={x.key} className={x.kind}>{x.text}</li>)}</ul>
            </section>
            {reen.length > 0 && (
              <fieldset className="cj-imp-choice">
                <legend>من تجاوز مرحلة تعود</legend>
                <ul className="cj-imp-list">{reen.map((x) => <li key={x.key} className="warn">{x.text}</li>)}</ul>
                <label><input type="radio" name="cj-reenable" checked={opts.reenable !== 'apply'} disabled={!canSave} onChange={() => setOpts((o) => ({ ...o, reenable: 'exempt' }))} />
                  <span><b>اعفِ من تجاوزها</b><small>تُعد لهم مكتملة بإعفاء يظهر في ملفهم، فلا يُقفل عليهم ما بعدها. الموصى به</small></span></label>
                <label><input type="radio" name="cj-reenable" checked={opts.reenable === 'apply'} disabled={!canSave} onChange={() => setOpts((o) => ({ ...o, reenable: 'apply' }))} />
                  <span><b>أعدها عليهم</b><small>تصير نشطة عليهم، وقد تقفل ما بعدها حتى يكملوها</small></span></label>
              </fieldset>
            )}
            {members > 0 && canSave && (
              <label className="cj-imp-notify">
                <input type="checkbox" checked={!!opts.notify} onChange={(e) => setOpts((o) => ({ ...o, notify: e.target.checked }))} />
                <span><b>أبلغ المشاركين المتأثرين بالمواعيد الجديدة</b>
                  <small>ملاحظة «تغيّرت مواعيد رحلتك» في ملف {members === 1 ? 'المشارك' : `${members} مشاركين`} في الرحلة، وتصلهم ببريد الملاحظات المعتاد. مطفأ ما لم تختره</small></span>
              </label>
            )}
            {r.impact.issues?.length > 0 && (
              <section aria-labelledby="cj-imp-i"><h4 id="cj-imp-i">تنبيهات الخطة</h4>
                <ul className="cj-imp-list">{r.impact.issues.map((x) => <li key={`${x.code}-${x.stage}`} className="warn">{x.msg}</li>)}</ul>
              </section>
            )}
            {lock && <p className="cj-alert" role="note"><span aria-hidden="true">!</span>{lock.msg}</p>}
            {!canSave && !lock && <p className="la-muted">صلاحيتك للعرض فقط: ترى الأثر ولا تحفظه.</p>}
          </>
        )}
        <div className="la-row">
          {canSave && r?.success && <button type="button" className="btn-sm primary" disabled={busy || !r.changed} onClick={onSave}>{busy ? 'جارٍ الحفظ…' : 'احفظ الخطة'}</button>}
          <button type="button" className="btn-sm ghost" onClick={onClose}>عُد للتعديل</button>
        </div>
      </div>
    </div>
  );
}

/** @param {{ c: any, canWrite?: boolean, on?: Record<string, any>, onSaved?: () => void }} props
 *  on: أزرار ملف الدفعة نفسها (edit وjourney)، فلا مدخل ثانٍ لأي إعداد. onSaved: بعد حفظ الخطة أو التراجع (تحديث قائمة الدفعات) */
export default function CohortJourney({ c, canWrite = false, on = {}, onSaved = () => {} }) {
  const { toast, confirm, prompt } = useUI();
  const [d, setD] = useState(null);
  const [retry, setRetry] = useState(0);
  const auto = !c.is_default && (Number(c.members) || 0) <= JOURNEY_AUTO_MAX;
  const [want, setWant] = useState(auto);
  const [map, setMap] = useState(null);
  const [mapRetry, setMapRetry] = useState(0);
  // خطة الدفعة كما قرأها التبويب أو حفظها، والمسودة في وضع التحرير ({ days, follow })، ونافذة الأثر، وسطر «حُفظ. تراجع»
  const [cp, setCp] = useState(null);
  const [edit, setEdit] = useState(null);
  const [review, setReview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [savedNote, setSavedNote] = useState(false);
  const [history, setHistory] = useState(null);
  const [saveOpts, setSaveOpts] = useState({ notify: false, reenable: 'exempt' });
  // أيام الورشة (W3): جلسات متطلبات الحضور لهذه الدفعة من admin.cohort-workshops، ونموذج اليوم وشاشتا الرمز والحضور
  const [ws, setWs] = useState(null);
  const [wsRetry, setWsRetry] = useState(0);
  const [dayForm, setDayForm] = useState(null);
  const [qr, setQr] = useState(null);
  const [att, setAtt] = useState(null);
  // ورشة من الخط (المرحلة 4): وضع الإضافة الصريح، ونافذة المرحلة بلا نشاط حضور
  const [addMode, setAddMode] = useState(false);
  const [noAttend, setNoAttend] = useState(null);
  // «ابنِ الرحلة آليًا» (مولد الرحلة): المعالج مفتوح أو لا
  const [gen, setGen] = useState(false);

  useEffect(() => {
    let live = true;
    setD(null); setEdit(null); setSavedNote(false); setHistory(null);
    Promise.all([L('admin.cohort-definition', { cohort_id: c.id }), L('admin.milestones', { program_id: c.program_id, cohort_id: c.id })]).then(([def, ms]) => {
      if (!live) return;
      // فشل قراءة المعالم يُقال صراحة، فلا يُخلط بـ«برنامج بلا معالم»
      const msBad = !ms || ms.success === false;
      setCp(def?.cohort_plan || null);
      setD(def?.success === false ? { error: def.message || 'تعذّرت قراءة رحلة الدفعة' }
        : { def, milestones: msBad ? [] : ms.milestones || [], msError: msBad ? ms?.message || 'تعذّرت قراءة معالم البرنامج' : '' });
    });
    return () => { live = false; };
  }, [c.id, c.program_id, retry]);
  useEffect(() => { setWant(auto); }, [c.id, auto]);
  useEffect(() => {
    let live = true;
    setMap(null);
    // ردّ دفعة سابقة يصل بعد الانتقال إلى غيرها لا يكتب فوقها
    if (want) L('admin.cohort-journey', { cohort_id: c.id }).then((r) => { if (live) setMap(r); });
    return () => { live = false; };
  }, [c.id, want, mapRetry]);

  // متطلبات الحضور بجلسات في تعريف الدفعة: تُقرأ أيامها مرة، ثم بعد كل حفظ يوم دون إعادة رسم التبويب
  const wsReqs = useMemo(() => (d?.def?.requirements || []).filter((r) => r.kind === 'workshop' && r.id && r.active !== false && !r.hidden).map((r) => r.id).join(','), [d]);
  useEffect(() => { setWs(null); }, [c.id]);
  useEffect(() => {
    let live = true;
    // بلا متطلب حضور بعد تُقرأ كذلك (بقائمة فارغة): منها خبراء الدفعة وهل رُحّل وسم الورشة الاختيارية، للمسار الموجّه
    L('admin.cohort-workshops', { cohort_id: c.id, requirement_ids: wsReqs ? wsReqs.split(',') : [] }).then((r) => { if (live) setWs(r || { success: false }); });
    return () => { live = false; };
  }, [c.id, wsReqs, wsRetry]);
  // الخط يرسم الأيام من القراءة نفسها، فيظهر اليوم الجديد نقطة على شريط مرحلته فور حفظه
  const wsList = ws?.success && Array.isArray(ws.sessions) ? ws.sessions : null;
  const defShown = useMemo(() => (d?.def && wsList ? { ...d.def, sessions: wsList } : d?.def), [d, wsList]);
  const cohort = useMemo(() => planCohort(c, cp), [c, cp]);
  const draft = useMemo(() => (d?.def ? planDraft({ def: d.def, cohort, edit }) : null), [d, cohort, edit]);
  // المعاينة الحية: الخط والبطاقات من المسودة نفسها، فيُرى أثر كل نقرة قبل الحفظ
  const shown = draft ? draft.cohort : cohort;
  const jm = map?.success ? map.journey_map : null;
  const model = useMemo(() => (defShown ? cohortTimeline(defShown, shown, new Date()) : null), [defShown, shown]);
  const lanes = useMemo(() => (model ? journeyLanes(model, { def: d.def, cohort: shown, milestones: d.milestones, map: jm }) : null), [model, d, shown, jm]);
  const head = model ? journeyHeader(model, shown) : null;
  const outside = useMemo(() => outsideSessions(model), [model]);
  const shut = useMemo(() => (defShown ? blockedNotes({ stages: defShown.stages, sessions: defShown.sessions, cohort: shown, blocked: defShown.blocked, today: new Date().toISOString().slice(0, 10) }) : []), [defShown, shown]);
  // المحور الزمني الكامل من نموذج الخط نفسه (نوافذه ومواعيده)، فيتبع المسودة كما يتبعها
  const axis = useMemo(() => timelineAxis(model), [model]);
  const kpis = model ? journeyKpis(model, lanes, jm, { msError: !!d?.msError }) : [];
  const mapFailed = want && map && !map.success;
  const lock = planLock(cohort);
  const ends = d?.def ? endsOffer({ def: d.def, cohort: shown, canWrite, lock }) : null;
  const tail = model ? impactTail(model, d?.def, shown) : '';
  const stageOf = (k) => (d?.def?.stages || []).find((x) => x.key === k);
  // السبرنت الموقوف لا يسقط محتواه: إلى أين ينطوي، بقاعدة الطي نفسها على المسودة المعروضة
  const foldOf = (k) => {
    if (!isSprint(stageOf(k))) return '';
    const to = foldOffSprints(d.def.stages || [], [{ id: k, kind: 'reading', stage_key: k }], planOffKeys(shown?.schedule || {})).find((r) => r.folded_from)?.stage_key;
    return to ? `لا تاريخ له في هذه الدفعة، وما بعده يبدأ في مكانه. قراءته ووثائقه وأدلته تنتقل إلى «${stageOf(to)?.title_ar || to}»، وما أنجزه المشارك محفوظ.` : '';
  };
  const hasSprints = (d?.def?.stages || []).some((s) => s.active !== false && isSprint(s));
  // العدادات والسحب يدمجان بالدالة نفسها (mergeEdit): الإيقاف والنهاية ما يطابق المحفوظ منهما لا يبقى تعديلًا، وتغيير
  // المرجع يعيد إزاحته إلى قاعدته (planEdit)، وnull يعيد قاعدة البرنامج
  const put = (patch) => setEdit((e) => mergeEdit(e, patch, cohort.schedule || {}));
  const onDays = (k, v) => put({ days: { [k]: v } });
  const onOff = (k, v) => put({ off: { [k]: v } });
  const onWith = (k, v) => put({ with: { [k]: v } });
  const onOffset = (k, v) => put({ offset: { [k]: v } });
  const onUntil = (k, v) => put({ until: { [k]: v } });
  // التواريخ المباشرة: تُحل إلى تعديل (datesPatch) ثم تُفحص بالمسودة نفسها كما يُفحص السحب (applyDrop)، فالمرفوض لا يغيّرها
  const onDates = (k, start, end) => {
    const res = datesPatch({ def: d.def, draft, key: k, start, end });
    if (res.reject) return { reject: res.reject };
    const check = applyDrop({ def: d.def, cohort, edit, patch: res.patch });
    if (check.reject) return { reject: check.reject };
    setEdit(check.edit);
    return {};
  };
  const onUnpin = (k) => put(unpinPatch(k));
  const planCtl = edit && draft ? { rows: draft.rows, onDays, onOff, onWith, onOffset, onUntil, onDates, onUnpin, stageOf } : null;
  // «عدّل التاريخين» في بطاقة خارج وضع التحرير: يدخله، ثم يوضع التركيز في حقل بداية تلك المرحلة بعد أن يُرسم
  const [focusDates, setFocusDates] = useState(null);
  const editDates = canWrite && !lock ? (k) => { setEdit((e) => e || { days: {}, off: {}, with: {}, offset: {}, until: {} }); setFocusDates(k); } : null;
  useEffect(() => {
    if (!focusDates || !edit) return;
    const el = document.getElementById(`cj-dates-${focusDates}-from`);
    if (el) { el.scrollIntoView({ block: 'center' }); el.focus({ preventScroll: true }); }
    setFocusDates(null);
  }, [focusDates, edit]);

  // ── السحب في الخط (D1): لمن يكتب في وضع التحرير وحده، والخطة غير مقفلة. الحركة تُحسب من مقياس الخط عند الالتقاط ──
  const [drag, setDrag] = useState(null);
  const [dragNote, setDragNote] = useState(null);
  const [dragLive, setDragLive] = useState('');
  const canDrag = !!(edit && draft && canWrite && !lock && model && !model.empty && model.scale);
  useEffect(() => { if (!canDrag) setDrag(null); }, [canDrag]);
  // خارج وضع التحرير لا يبقى سبب رفض ولا سطر قديم: الدخول التالي يبدأ بالتلميح الافتراضي (وهو وصف كل مقبض)
  useEffect(() => { if (!edit) { setDragNote(null); setDragLive(''); } }, [edit]);
  const titleAt = (k) => [...(model?.stages || []), ...(model?.tracks || [])].find((x) => x.key === k)?.title || stageOf(k)?.title_ar || k;
  // الحركة إلى تعديل، ثم فحصه بالمسودة نفسها، ثم الشبح بتواريخه: ما يُرفض يُرسم أحمر بسببه
  const evalDrag = (g) => {
    const res = dropToEdit({ scale: model.scale, draft, key: g.key, kind: g.kind, shift: g.shift || 0, pct: g.kbd ? null : g.pct ?? 0, over: g.over || null,
      snap: g.kbd ? 'exact' : 'near', stage: stageOf(g.key), title: titleAt });
    const check = res.patch ? applyDrop({ def: d.def, cohort, edit, patch: res.patch }) : null;
    const reject = res.reject || check?.reject || null;
    const sp = model.scale.spans[g.key];
    const [a, b] = res.ghost || sp;
    const at = scalePos(model.scale.slots, a);
    const label = reject ? reject.msg : dragGhostAr((check?.draft || draft).rows[g.key], titleAt(g.key));
    return { ...g, res, check, reject, ghost: { at, width: Math.max(1, scalePos(model.scale.slots, Math.max(a, b)) - at), label, bad: !!reject } };
  };
  // committed: لوحة المفاتيح كتبت جزءًا من الحركة في المسودة قبل أن تنتقل من البداية إلى المدة أو العكس، وorig ما كانت عليه عند الالتقاط
  const finishDrag = (g) => {
    setDrag(null);
    if (!g) return;
    if (g.reject) {
      if (g.committed) setEdit(g.orig);
      setDragNote({ ...g.reject, key: g.key });
      // السبب في التنبيه (role=alert) وحده، فلا يُقرأ مرتين
      setDragLive('لم يتغير شيء.');
      return;
    }
    setDragNote(null);
    if (g.check?.edit) setEdit(g.check.edit);
    if (g.check?.edit || g.committed) setDragLive(`${g.ghost.label}. التعديل في المسودة، واحفظه بـ«راجع واحفظ».`);
    else setDragLive('لم يتغير شيء.');
  };
  const cancelDrag = () => {
    const g = dragRef.current;
    setDrag(null);
    if (g?.committed) { setEdit(g.orig); setDragLive('أُلغي السحب، وعادت المسودة كما كانت قبل الالتقاط.'); } else setDragLive('أُلغي السحب، ولم يتغير شيء.');
  };
  // لوحة المفاتيح: الحركة بما تحرك فعلًا بعد الحدود (applied)، فالسهم المعاكس يعيدها من أول ضغطة
  const kbdEval = (g) => { const n = evalDrag(g); const a = n.res?.applied; return a == null ? n : { ...n, shift: a }; };
  const bars = canDrag ? Object.fromEntries([...model.stages, ...(model.tracks || [])].filter((x) => draft.rows[x.key] && !draft.rows[x.key].off)
    .map((x) => [x.key, { edge_ar: draft.rows[x.key].track ? 'اسحب الطرف لتغيير نهايته (يلتصق بنهاية الطور والرحلة)' : 'اسحب الطرف لتغيير المدة' }])) : null;
  const dragRef = useRef(null);
  dragRef.current = drag;
  // بعد أن تُكتب الحركة السابقة في المسودة تتجدد المسودة والمقياس، فتُحسب الحركة الجديدة عليهما
  useEffect(() => {
    const g = dragRef.current;
    if (!g?.kbd || !g.rebase || !canDrag) return;
    const n = kbdEval({ ...g, rebase: false });
    setDrag(n);
    setDragLive(`الحركة السابقة في المسودة. ${n.ghost.label}`);
  }, [draft]); // eslint-disable-line
  const editable = canDrag ? {
    bars, drag, hintId: 'cj-drag-hint', live: dragLive,
    onStart: ({ key, kind }) => { setDragNote(null); setDrag(evalDrag({ key, kind, pct: 0 })); },
    onMove: ({ pct, over }) => { const g = dragRef.current; if (g && !g.kbd) setDrag(evalDrag({ ...g, pct, over })); },
    onEnd: ({ pct, over }) => { const g = dragRef.current; if (g && !g.kbd) finishDrag(evalDrag({ ...g, pct, over })); },
    onCancel: cancelDrag,
    // لوحة المفاتيح (WCAG 2.5.7): نقرة المقبض تلتقط وتُفلت (Enter ومسافة، ونقرة قارئ الشاشة في وضع التصفح، وهي click لا keydown)،
    // والأسهم يومًا وShift أسبوعًا، وAlt للمدة، وEsc يلغي. RTL: اليسار لاحق
    onToggle: (key) => {
      const g = dragRef.current;
      if (g?.kbd && g.key === key) { finishDrag(g); return; }
      setDragNote(null);
      setDrag(evalDrag({ key, kind: 'move', shift: 0, kbd: true, orig: edit }));
      setDragLive(`التقطت «${titleAt(key)}». الأسهم تحرك بدايتها يومًا وShift أسبوعًا، وAlt مع الأسهم يغير المدة، والحركتان تجتمعان، وEnter يُفلت، وEsc يلغي.`);
    },
    // التركيز يغادر المقبض الملتقط (Tab أو نقرة في غيره أو «راجع واحفظ»): يُلغى الالتقاط، فلا يبقى شبح لا يطابق المسودة
    onBlur: (key) => { const g = dragRef.current; if (g?.kbd && g.key === key) cancelDrag(); },
    onKey: (key, e) => {
      const g = dragRef.current;
      const picked = g?.kbd && g.key === key;
      if (!picked) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancelDrag(); return; }
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      const rtl = getComputedStyle(e.currentTarget).direction === 'rtl';
      const later = rtl ? e.key === 'ArrowLeft' : e.key === 'ArrowRight';
      const step = (later ? 1 : -1) * (e.shiftKey ? 7 : 1);
      const kind = e.altKey ? 'end' : 'move';
      if (g.kind !== kind && g.shift && g.check?.edit) {
        // من البداية إلى المدة أو العكس: الحركة السابقة تُكتب في المسودة أولًا، والجديدة تُحسب عليها بعد أن تتجدد (أثر rebase)
        setEdit(g.check.edit);
        setDrag({ ...g, kind, shift: step, rebase: true, committed: true, check: null, res: null, reject: null });
        return;
      }
      const dropped = g.kind !== kind && g.shift && g.reject ? g.reject.msg : '';
      const n = kbdEval({ ...g, kind, shift: (g.kind === kind ? g.shift || 0 : 0) + step });
      setDrag(n);
      setDragLive(dropped ? `لم تُحسب الحركة السابقة: ${String(dropped).replace(/[.،\s]+$/, '')}. ${n.ghost.label}` : n.ghost.label);
    },
  } : null;
  // القفز إلى البطاقة: التركيز البرمجي بعد نقرة الفأرة لا يُظهر :focus-visible، فإبراز قصير يدل على البطاقة
  const flashT = useRef(0);
  useEffect(() => () => clearTimeout(flashT.current), []);
  const toCard = (k) => {
    const el = document.getElementById(`cj-stage-${k}`);
    if (!el) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    el.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
    el.focus({ preventScroll: true });
    document.querySelectorAll('.cj-card.flash').forEach((x) => x.classList.remove('flash'));
    el.classList.add('flash');
    clearTimeout(flashT.current);
    flashT.current = window.setTimeout(() => el.classList.remove('flash'), 1600);
  };
  // النقر على نشاط: الورشة إلى أيامها في بطاقة مرحلتها (W3، «من بطاقة المرحلة لا من تبويب منفصل»)، وغيرها إلى رحلة البرنامج
  const openAct = (a) => {
    if (a.kind !== 'workshop') { on.journey?.(); return; }
    toCard(a.stage);
    const box = document.getElementById(`cj-days-${a.stage}`);
    (box?.querySelector('.cj-day-add') || box)?.focus?.({ preventScroll: true });
  };
  const actLabel = (a) => (a.kind !== 'workshop' ? 'افتحه في رحلة البرنامج' : a.undated ? 'أضف موعده' : 'افتح مواعيده');

  // ── أيام الورشة: النموذج والتحقق من «الحضور والجلسات» نفسه (sessionFields)، والحفظ بـadmin.workshop-save وحده ──
  const capacity = !!ws?.capacity_ready;
  const wsError = ws && !ws.success ? `${ws.message || 'تعذّرت قراءة الأيام'}، فلا تظهر الأعداد والسعة` : '';
  const daysOf = (st) => (d?.def ? workshopDays({ def: d.def, stage: st, sessions: wsList, model, cohortId: c.id }) : null);
  const savedDay = (msg) => (r) => { if (r?.success) { toast(savedAr(msg, r)); setWsRetry((n) => n + 1); } return r; };
  const dayRow = (r) => ({ title_ar: r.raw.title_ar, mode: r.raw.mode || 'in_person', location_ar: r.raw.location_ar || null, join_url: r.raw.join_url || null, starts_at: r.raw.starts_at || null, ends_at: r.raw.ends_at || null });
  // مدرب الجلسة من خبراء هذه الدفعة (admin.cohort-workshops): الحقل بعد وصول قراءتها. والجلسة العامة بلا مدرب
  const trainers = ws?.success ? ws.trainers || [] : null;
  // وسم الورشة أول النموذج: اختيار صريح بلا قيمة مسبقة، و«اختيارية» معطلة قبل ترحيل عمودها (optional_ready)
  // الجلسة العامة (لكل الدفعات) لا يتغير وسمها من بطاقة دفعة: أثره على دفعات البرنامج كلها
  const optionalReady = ws?.success ? ws.optional_ready !== false : true;
  const fieldsFor = (original = null, general = false) => [...(general ? [] : [countingField({ ready: optionalReady })]), ...sessionFields([], null, { capacity, trainersOf: trainers && !general ? () => trainers : null, mail: general ? null : { original, cohortId: c.id } })];
  const defReq = (id) => (d?.def?.requirements || []).find((r) => r.id === id) || null;
  // بعد أول ورشة في مرحلة بلا نشاط حضور: التعريف تغيّر (نشاط جديد ونسخة جديدة)، فيُعاد بلا إعادة رسم التبويب
  const reloadDef = () => L('admin.cohort-definition', { cohort_id: c.id }).then((def) => { if (def?.success !== false) { setCp(def?.cohort_plan || null); setD((x) => (x && !x.error ? { ...x, def } : x)); } });
  // يوم جديد في مرحلة: من زر البطاقة (بلا موعد مقترح)، أو من الخط الزمني (picked: اليوم تحت المؤشر، from: 'axis' أو 'board').
  // النموذج نفسه والحفظ نفسه. من الخط: تأكيد دائم قبل الحفظ يسمي المرحلة والموعد وهل تخرج دعوة
  // guided: مرحلة بلا نشاط حضور (days فارغ): الحفظ بمفتاح المرحلة، والخادم ينشئ نشاط «ورش إضافية» بنسخته
  const openAdd = (days, st, picked = null) => {
    const guided = !days;
    if (guided) days = { reqs: [], rows: [] };
    const reqOf = (v) => days.reqs.find((r) => r.id === v.requirement_id) || days.reqs[0] || null;
    // بند حضور واحد في المرحلة يكفي، وأكثر من واحد يُسأل «لأي نشاط؟» (ب5.4)
    const pick = days.reqs.length > 1 ? [{ name: 'requirement_id', label: 'لأي نشاط؟', type: 'select', options: Object.fromEntries(days.reqs.map((r) => [r.id, r.title])) }] : [];
    const times = picked?.date ? sessionTimes(picked.date, Number(defReq(days.reqs[0]?.id)?.config?.minutes) || ADD_MINUTES) : { starts_at: null, ends_at: null };
    const fromLine = !!picked;
    const base = guided ? { cohort_id: c.id, stage_key: st.key } : { cohort_id: c.id };
    const bodyOf = (v) => saveBody(guided ? v : { ...v, requirement_id: v.requirement_id || days.reqs[0].id }, base);
    setDayForm({
      title: fromLine || guided ? `ورشة في «${st.title}»${picked?.date ? `، ${picked.label}` : ''}` : `يوم أو ورشة في «${st.title}»`,
      fields: [...pick, ...fieldsFor()],
      // الوسم بلا قيمة مسبقة: يختاره المدير
      values: { active: true, mode: 'in_person', counting: '', ...(guided ? { title_ar: 'ورشة' } : { requirement_id: days.reqs[0].id, title_ar: `اليوم ${days.rows.length + 1}` }), invite: true, ...times },
      saveLabel: fromLine ? 'أضف الورشة' : 'حفظ',
      // سطر الأثر قبل الحفظ (القرار 6)، والموعد بتوقيت الرياض، و«خارج نافذة المرحلة» بيوم الرياض كما يحسبه الخط بعد الحفظ
      notes: (v) => [
        guided ? { text: GUIDED_EFFECT_AR } : null,
        // ما يعنيه الوسم المختار في هذا النشاط بعينه (القرار 6 باقٍ للإلزامية في نشاط بعدد أيام من البرنامج)
        v.counting === 'optional' ? { text: OPTIONAL_EFFECT_AR }
          : v.counting === 'mandatory' ? { text: guided || reqOf(v)?.each ? EACH_EFFECT_AR : extraEffectAr(reqOf(v)) } : null,
        v.starts_at && fromLine ? { text: `الموعد بتوقيت الرياض: ${whenRiyadh(v.starts_at)}. عدّله من حقلي البدء والانتهاء.` } : null,
        v.starts_at && outsideWindow(model, st.key, new Date(v.starts_at).getTime()) ? { text: OUTSIDE_SAVE_AR, tone: 'warn' } : null,
      ],
      confirmSave: (out) => {
        const when = out.starts_at ? `${whenRiyadh(out.starts_at)} بتوقيت الرياض` : 'بلا موعد بعد (يُحدد لاحقًا)';
        const line = { text: `تُضاف «${out.title_ar || 'الورشة'}» إلى «${st.title}»، ${when}، وتظهر للمشاركين في رحلتهم. ${out.invite === true ? 'وتُرسل دعوتها بالبريد إلى أعضاء الدفعة الآن، ومعها ملف تقويم.' : 'لا يُرسل بريد الآن.'} متابعة؟`,
          ok: out.invite === true ? 'أضف وأرسل الدعوة' : 'أضف الورشة' };
        // المعاينة من الخادم حين ترفع الورشة المطلوب (إلزامية في نشاط ورش إضافية أو في مرحلة بلا نشاط حضور): أثرها بالأرقام قبل الحفظ
        return countingConfirm(L, bodyOf(out), { base: fromLine || guided ? line : mailConfirm(out), preview: needsCountingPreview({ counting: out.counting, req: defReq(out.requirement_id || days.reqs[0]?.id), guided }), counting: out.counting, title: out.title_ar });
      },
      onSave: (v) => withRubricReason((more) => L('admin.workshop-save', { ...bodyOf(v), ...more }), prompt).then(savedDay(fromLine || guided ? 'أُضيفت الورشة وتظهر للمشاركين في رحلتهم' : 'أُضيف اليوم ويظهر للمشاركين في رحلتهم')).then((r) => { if (r?.success && guided) reloadDef(); return r; }),
    });
  };
  // أيام خرجت عن تاريخي سبرنتها (بعد تعديل مدة أو بداية): تُنقل كلها إلى نوافذها بكاتب الأيام نفسه، بمعاينة وتأكيد
  const refit = async () => {
    const w = cohort.identity?.template?.inputs?.advanced?.weekdays;
    const body = { cohort_id: c.id, scope: 'sprints', ...(Array.isArray(w) && w.length ? { weekdays: w } : {}) };
    setBusy(true);
    const pv = await L('admin.days-generate', { ...body, preview: true });
    setBusy(false);
    if (!pv?.success) { toast(pv?.message || 'تعذّرت المعاينة'); return; }
    if (!(pv.days || []).some((x) => x.op !== 'keep')) { toast('هذه الأيام لا تُنقل آليًا: بدأت، أو فيها حضور، أو لا مجموعة لها، أو لا تتسع لها المدة. عدّلها من بطاقاتها'); return; }
    if (!(await confirm(`سيحدث: ${pv.summary}.`, { ok: 'احفظ', lines: ['ما بدأ أو فيه حضور يبقى كما هو، ولا يُحذف يوم أبدًا. لا يُرسل بريد.'] }))) return;
    let extra = {};
    if (pv.conflicts?.length) {
      const why = await prompt('يتعارض موعد مع جلسة أخرى أو أيام محجوبة. اكتب سببًا للمضي من 3 أحرف فأكثر، يُحفظ في السجل', '');
      if (why == null) return;
      extra = { override_reason: why };
    }
    setBusy(true);
    const r = await L('admin.days-generate', { ...body, ...extra });
    setBusy(false);
    toast(r?.success ? `حُفظت الأيام: ${r.summary}` : r?.message || 'تعذّر حفظ الأيام');
    if (r?.success) setWsRetry((n) => n + 1);
  };
  const dayAct = {
    sprintOf: (k) => isSprint(stageOf(k)),
    canWrite, error: wsError, retry: () => setWsRetry((n) => n + 1),
    add: (days, st) => openAdd(days, st),
    noAttend: (st) => setNoAttend({ stage: { key: st.key, title: st.title }, picked: null }),
    guided: (st) => openAdd(null, { key: st.key, title: st.title }),
    // الجلسة العامة يسري تحريرها وحذفها على كل دفعات البرنامج، فيُقال ذلك في العنوان وتحت أول حقل كما يقوله الإلغاء
    edit: (r) => setDayForm({
      title: r.general ? `تحرير «${r.title}» (جلسة عامة لكل الدفعات)` : `تحرير «${r.title}»`,
      fields: r.general ? fieldsFor(r.raw, true).map((f, i) => (i ? f : { ...f, help: GENERAL_EDIT_AR })) : fieldsFor(r.raw),
      // «أبلغ المدعوين بالتغيير» يظهر معلَّمًا حين يتغير موعد جلسة مدعوة أو مكانها، وتأكيد الحفظ يسأل قبل أن يخرج بريد
      values: { ...r.raw, notify_change: true, counting: countingValue(r.raw) },
      // تغيير الوسم لاحقًا: معاينة أثره بالأرقام من الخادم، ثم تأكيد، ثم الحفظ بالتأكيد نفسه
      // إلغاء اليوم أو إعادته من مربع «مفعّلة»: السؤال نفسه بعدد من يُبلَّغ من الخادم (leaveConfirm)، وإلا تأكيد الوسم والبريد كما كان
      confirmSave: (out) => (leaveKind(r.raw, out) ? leaveConfirm(L, saveBody(out, { id: r.id }), { title: out.title_ar, counting: out.counting })
        : countingConfirm(L, saveBody(out, { id: r.id }), { base: mailConfirm(out), preview: needsCountingPreview({ original: r.raw, counting: out.counting }), counting: out.counting, title: out.title_ar, changed: true })),
      onSave: (v) => L('admin.workshop-save', saveBody(v, { id: r.id })).then(savedDay(v.counting_confirm ? 'حُفظ اليوم بوسمه الجديد' : 'حُفظ اليوم')),
      confirmDelete: () => deleteConfirm(L, r.id, r.title),
      onDelete: r.attended ? undefined : (o = {}) => L('admin.workshop-delete', { id: r.id, ...(o.notify_cancel === false ? { notify_cancel: false } : {}) }).then((res) => { if (res?.success) { toast(['حُذف اليوم', cancelResultAr(res.cancel)].filter(Boolean).join('، ')); setWsRetry((n) => n + 1); } return res; }),
    }),
    // الإلغاء: قبل التأكيد يُقرأ من الخادم كم مشاركًا يُبلَّغ ومن يُسحب اكتماله، وللمدير ألا يبلّغ (قرار المالك 2026-11-22)
    cancel: async (r) => {
      const row = { ...dayRow(r), active: false, id: r.id };
      const pv = await L('admin.workshop-save', { row, preview: true });
      if (!pv.success) { toast(pv.message || 'تعذّرت معاينة الإلغاء، فلم يُلغَ شيء'); return; }
      // خادم أقدم من اللوحة لحظة النشر لا يعيد المعاينة: لا بريد منه، فيُقال ذلك
      const ask = leaveAsk(pv.leave || { kind: 'cancel', notify: null, skipped: null }, r.title);
      const all = r.general ? '\nوهو جلسة عامة، فيُلغى لكل دفعات البرنامج.' : '';
      const yes = await confirm(`${ask.text}${all}`, { danger: true, ok: ask.ok, lines: ask.lines, check: ask.check || null });
      if (!yes) return;
      const res = await L('admin.workshop-save', { row, ...(ask.check && yes.checked === false ? { notify_cancel: false } : {}) });
      if (!res.success) toast(res.message); else savedDay('أُلغي اليوم')(res);
    },
    // الإعادة: يوم أُعلن ثم أُلغي يسأل قبلها هل يُدعى أعضاؤه من جديد (بالعدد)، وغيره يعود بنقرته كما كان
    restore: async (r) => {
      const row = { ...dayRow(r), active: true, id: r.id };
      let again = false;
      if (r.raw.invited_at) {
        const pv = await L('admin.workshop-save', { row, preview: true });
        if (!pv.success) { toast(pv.message || 'تعذّرت معاينة الإعادة، فلم يتغير شيء'); return; }
        const ask = leaveAsk(pv.leave, r.title);
        if (ask) {
          const yes = await confirm(ask.text, { ok: ask.ok, lines: ask.lines, check: ask.check });
          if (!yes) return;
          again = yes.checked === true;
        }
      }
      const res = await L('admin.workshop-save', { row, ...(again ? { reinvite: true } : {}) });
      if (!res.success) toast(res.message); else savedDay('أُعيد اليوم ويظهر للمشاركين')(res);
    },
    invite: async (r) => { if (await inviteSession(r.raw, { confirm, toast })) setWsRetry((n) => n + 1); },
    qr: (r) => setQr(r.id),
    attendance: (r) => setAtt(r.id),
  };

  // ── ورشة من الخط (المرحلة 4): وضع إضافة صريح لمن يكتب خارج وضع تحرير الخطة. النقرة تسلّم المرحلة واليوم، والوضع ينتهي بها
  // (نقرة واحدة لكل دخول)، ثم النموذج فالتأكيد فالحفظ. المرحلة بلا نشاط حضور تفتح نافذتها بدل النموذج ──
  const canAdd = canWrite && !edit && !!d?.def && !!model && !model.empty;
  useEffect(() => { if (!canAdd) setAddMode(false); }, [canAdd]);
  // Esc ينهي وضع الإضافة أينما كان التركيز، وبترتيب النوافذ نفسه: نموذج مفتوح فوقه يُغلق أولًا
  useEscape(() => setAddMode(false), addMode);
  const scaleAdd = useMemo(() => (canAdd ? addScale(model, axis) : null), [canAdd, model, axis]);
  const addStages = useMemo(() => (scaleAdd ? [...model.stages, ...(model.tracks || [])].map((x) => ({ key: x.key, title: x.title, ok: stageWorkshopReqs(d.def, x.key).length > 0 })) : []), [scaleAdd, model, d]);
  const pickDay = (key, info) => {
    const st = addStages.find((x) => x.key === key);
    if (!st) return;
    setAddMode(false);
    const picked = scaleAdd.dated ? info : { ...info, date: null };
    if (!st.ok) { setNoAttend({ stage: st, picked }); return; }
    openAdd(daysOf(st), st, picked);
  };
  const addBase = scaleAdd ? { on: addMode, onToggle: () => setAddMode((x) => !x), can: Object.fromEntries(addStages.map((x) => [x.key, x.ok])), range: scaleAdd.range, startDay: scaleAdd.startDay, onPick: pickDay } : null;
  const addAxis = addBase ? { ...addBase, dayAt: scaleAdd.axis.dayAt, day: scaleAdd.axis.day } : null;
  const addBoard = addBase ? { ...addBase, dayAt: scaleAdd.board.dayAt, day: scaleAdd.board.day } : null;

  // راجع واحفظ: الأثر من الخادم وحده (planImpact على رحلة كل عضو)، ثم الحفظ بما بُنيت عليه المسودة
  const openReview = async () => {
    setReview({ r: null });
    setSaveOpts({ notify: false, reenable: 'exempt' });
    const r = await L('admin.cohort-plan', planBody(cohort, edit, 'preview'));
    setReview({ r });
  };
  const applySaved = (r, msg) => {
    // ما يعيده الحفظ من أعمدة الدفعة (الخطة ونهايتها، وما كتبه مولد الرحلة) فوق ما قُرئ
    const { id: _id, ...cols } = r.cohort;
    setCp((x) => ({ ...(x || {}), ...cols }));
    setEdit(null); setReview(null); setHistory(null);
    setMapRetry((n) => n + 1);
    toast(msg);
    onSaved();
  };
  const save = async () => {
    setBusy(true);
    const r = await L('admin.cohort-plan', planBody(cohort, edit, 'save', saveOpts));
    setBusy(false);
    if (!r.success) { setReview((x) => ({ ...x, r: { ...(x?.r || {}), success: false, message: r.message } })); return; }
    if (r.unchanged) { setEdit(null); setReview(null); toast('لا تغيير في الخطة'); return; }
    setSavedNote(true);
    const extra = [r.exempted ? `وأُعفي ${r.exempted} من مرحلة تجاوزوها` : '', r.notified ? `وأُبلغ ${r.notified} بالمواعيد الجديدة` : saveOpts.notify && r.notified === null ? 'وتعذّر إبلاغ المشاركين، فأبلغهم من ملفاتهم' : ''].filter(Boolean).join('، ');
    applySaved(r, `حُفظت خطة الدفعة. التواريخ والمعالم تتبعها الآن${extra ? `، ${extra}` : ''}`);
  };
  const undo = async () => {
    setBusy(true);
    const r = await L('admin.cohort-plan', { cohort_id: c.id, op: 'undo', ...(cohort.updated_at ? { base_updated_at: cohort.updated_at } : {}) });
    setBusy(false);
    if (!r.success) { toast(r.message); return; }
    setSavedNote(false);
    applySaved(r, 'تراجعت الخطة إلى ما كانت عليه قبل آخر حفظ');
  };
  const loadHistory = async () => {
    setHistory({ loading: true });
    const r = await L('admin.cohort-plan', { cohort_id: c.id, op: 'history' });
    setHistory(r.success ? { rows: historyRows(r.history), can_undo: !!r.can_undo } : { error: r.message || 'تعذّرت قراءة سجل الخطة' });
  };
  const suggest = () => {
    const sug = suggestDays((d.def.stages || []).filter((x) => x.active !== false).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0)), cohort.starts_on, cohort.ends_on, draft?.schedule || cohort.schedule, d.def.blocked || []);
    setEdit((e) => ({ ...(e || {}), days: { ...(e?.days || {}), ...sug } }));
  };

  if (!d) return <div className="cj"><Spinner /></div>;
  if (d.error) return <div className="cj"><p className="la-err" role="alert">{d.error} <button type="button" className="la-link" onClick={() => setRetry((n) => n + 1)}>أعد المحاولة</button></p></div>;

  const version = d.def.version;
  const editing = !!edit;
  return (
    <div className={`cj${editing ? ' editing' : ''}`}>
      <header className="cj-hero" aria-labelledby="cj-title">
        <div className="cj-hero-txt">
          <p className="cj-eyebrow">رحلة الدفعة · {version ? `النسخة ${version.number} المثبتة (${version.label})` : 'البرنامج كما هو الآن'}{editing ? ' · معاينة قبل الحفظ' : ''}</p>
          <h3 id="cj-title" className="sr-only">رحلة الدفعة</h3>
          {head.kind === 'dated' ? (
            <p className="cj-title">تبدأ الدفعة <b>{head.start_ar}</b>، وتنتهي الرحلة <b>{head.end_ar}</b> <span className="cj-total">({head.total})</span></p>
          ) : <p className="cj-title">{head.text}</p>}
          {head.kind === 'undated' && canWrite && on.edit && <button type="button" className="cj-hero-btn" onClick={on.edit}>حدد تاريخ البداية</button>}
        </div>
        {head.kind === 'dated' && (
          <div className={`cj-now${head.today ? ' live' : ''}`} role="status">
            <span className="cj-now-dot" aria-hidden="true" />
            <span><small>{head.today ? head.today.label : 'الآن'}</small><b>{head.now}</b></span>
          </div>
        )}
      </header>

      {kpis.length > 0 && (
        <dl className="cj-kpis" aria-label="الرحلة بالأرقام">
          {kpis.map((k) => <div key={k.key} className={k.tone ? `tone-${k.tone}` : ''}><dt>{k.label}</dt><dd>{k.value}</dd></div>)}
        </dl>
      )}
      {tail ? <p className="la-muted" role="note" data-testid="cj-impact-tail">{tail}</p> : head.over_ar && <p className="cj-alert" role="note"><span aria-hidden="true">!</span>{head.over_ar}</p>}
      {head.gap_ar && <p className="cj-alert" role="note" data-testid="chain-gap"><span aria-hidden="true">!</span>{head.gap_ar}</p>}
      {/* «اجعل نهاية الدفعة …» (4.2 أ): يضع نهاية السلسلة في المسودة وحدها، والحفظ بنافذة الأثر وحارس البريد كبقية الخطة */}
      {ends && !(tail && ends.code === 'over_end') && (
        <p className="cj-ends" data-testid="cj-ends">
          <button type="button" className="btn-sm primary" onClick={() => put({ ends_on: ends.end })}>{ends.label}</button>
          <small>{ends.code === 'over_end' ? 'أو قصّر مرحلة.' : 'أو اقترح مددًا تملأ مدة الدفعة.'} لا يُحفظ شيء قبل «راجع واحفظ»، وتسمي نافذة الأثر المعالم التي يتغير موعدها.</small>
        </p>
      )}
      {draft.ends && (
        <p className="cj-ends on" role="note" data-testid="cj-ends-draft">
          <span>في المسودة: نهاية الدفعة <b>{dateOnly(draft.ends.after)}</b> بدل {draft.ends.before ? dateOnly(draft.ends.before) : 'بلا تاريخ'}.</span>
          <button type="button" className="la-link" onClick={() => put({ ends_on: draft.ends.before })}>أبقِ النهاية كما كانت</button>
        </p>
      )}
      {/* أيام ورش خارج نافذة مرحلتها (4.2 د): من علامة الخط نفسه، تنبيه لا منع، والنقر يفتح بطاقة المرحلة */}
      {outside.length > 0 && (
        <div className="cj-alert" role="note" data-testid="cj-outside"><span aria-hidden="true">!</span>
          <span>{outside.length === 1 ? (isSprint(stageOf(outside[0].stage)) ? `يوم حضور خارج تاريخي «${outside[0].stage_title}»` : 'يوم ورشة خارج نافذة مرحلته') : `${countAr(outside.length, 'يوم', 'يومان', 'أيام', 'يومًا')} ورش خارج نافذة مراحلها`}. الحضور يُحسب، وراجع الموعد أو مدة المرحلة:
            <ul className="cj-outside">{outside.map((x) => <li key={x.session}><button type="button" className="la-link" onClick={() => toCard(x.stage)}>{x.text}</button></li>)}</ul>
            {hasSprints && canWrite && !editing && outside.some((x) => isSprint(stageOf(x.stage))) && <button type="button" className="btn-sm ghost" disabled={busy} onClick={refit} data-testid="cj-refit">انقلها داخل تواريخها</button>}</span>
        </div>
      )}
      {/* الأيام المحجوبة: ما حُفظ قبلها أو وُضع باليد يبقى مكانه ويُقال */}
      {shut.length > 0 && (
        <div className="cj-alert" role="note" data-testid="cj-blocked"><span aria-hidden="true">!</span>
          <span>في الأيام المحجوبة:
            <ul className="cj-outside">{shut.map((x) => <li key={x.key}>{x.stage ? <button type="button" className="la-link" onClick={() => toCard(x.stage)}>{x.text}</button> : x.text}</li>)}</ul></span>
        </div>
      )}
      {d.msError && (
        <p className="cj-alert" role="alert"><span aria-hidden="true">!</span>
          <span>{d.msError}، فلا تظهر المعالم في البطاقات. <button type="button" className="la-link" onClick={() => setRetry((n) => n + 1)}>أعد المحاولة</button></span></p>
      )}
      {mapFailed && (
        <p className="cj-alert" role="note"><span aria-hidden="true">!</span>
          <span>تعذّرت قراءة أعداد الناس، فلا تظهر في البطاقات. <button type="button" className="la-link" onClick={() => setMapRetry((n) => n + 1)}>أعد المحاولة</button></span></p>
      )}

      {/* شريط الخطة: الدخول إلى التحرير، أو سبب القفل، و«حُفظ. تراجع» صالح حتى الحفظ التالي، والسجل */}
      <section className="cj-planbar" aria-label="خطة الدفعة">
        <div className="cj-planbar-txt">
          <b>خطة الدفعة</b>
          <span>{lock ? lock.msg
            : draft.changed || draft.off ? [
              draft.changed ? `${countAr(draft.changed, 'مرحلة واحدة', 'مرحلتان', 'مراحل', 'مرحلة')} بمدة خاصة بهذه الدفعة` : '',
              draft.off ? `${countAr(draft.off, 'مرحلة واحدة موقوفة', 'مرحلتان موقوفتان', 'مراحل موقوفة', 'مرحلة موقوفة')} لهذه الدفعة` : '',
            ].filter(Boolean).join('، و') + '، والباقي من البرنامج.'
              : 'كل المدد من البرنامج. عدّل مدة أي مرحلة لهذه الدفعة وحدها أو أوقفها أو اجعلها تسير مع غيرها، ويُزاح ما بعدها.'}</span>
        </div>
        <div className="la-row">
          {!editing && !lock && <button type="button" className="btn-sm primary" onClick={() => setEdit({ days: {}, off: {}, with: {}, offset: {}, until: {} })}>عدّل المدد</button>}
          {!editing && !lock && canWrite && !cohort.is_default && <button type="button" className="btn-sm ghost" onClick={() => setGen(true)} data-testid="cj-gen-open">ابنِ الرحلة آليًا</button>}
          {savedNote && canWrite && !editing && <span className="cj-saved" role="status">حُفظ. <button type="button" className="la-link" disabled={busy} onClick={undo}>تراجع</button></span>}
          <button type="button" className="la-link" aria-expanded={!!history} onClick={() => (history ? setHistory(null) : loadHistory())}>سجل الخطة</button>
        </div>
        {draft.pinned > 0 && !lock && (
          <p className="cj-pinned" role="note">
            {countAr(draft.pinned, 'مرحلة واحدة مثبتة', 'مرحلتان مثبتتان', 'مراحل مثبتة', 'مرحلة مثبتة')} بتاريخ من الجدول السابق، فلا تتبع المدد ولا تتحرك بتغيير ما قبلها.
            {' '}<button type="button" className="btn-sm ghost" disabled={!!edit?.follow} onClick={() => setEdit((e) => ({ ...(e || { days: {} }), follow: true }))}>حرّر التواريخ لتتبع المدد</button>
            {edit?.follow && draft.anchored.length > 0 && <small className="cj-anchored"> بقيت بداية {draft.anchored.map((k) => `«${stageOf(k)?.title_ar || k}»`).join(' و')} مثبتة، لأن بينها وبين ما قبلها فجوة أو تداخلًا، فلا يتحرك تاريخ بالتحرير.</small>}
          </p>
        )}
        {history && (
          <div className="cj-history">
            {history.loading ? <Spinner /> : history.error ? <p className="la-err" role="alert">{history.error}</p>
              : !history.rows.length ? <p className="la-muted">لم تُحفظ خطة لهذه الدفعة بعد: كل المدد من البرنامج أو الجدول السابق.</p>
                : <ol>{history.rows.map((h) => <li key={h.id} className={h.undo ? 'undo' : ''}><b>{h.text}</b><small>{dateTime(h.at)}{h.by ? ` · ${h.by}` : ''}</small></li>)}</ol>}
            {history.can_undo && canWrite && !lock && <button type="button" className="btn-sm ghost" disabled={busy} onClick={undo}>تراجع عن آخر حفظ</button>}
          </div>
        )}
      </section>

      {editing && (
        <p className="cj-ro" role="note">
          تعديل المدد والتواريخ والإيقاف والتوازي لهذه الدفعة وحدها، والبرنامج لا يتغير. الخط والبطاقات تعرض التواريخ الجديدة قبل الحفظ، ونافذة الأثر تسمي من يتأثر قبل أن يُحفظ شيء.
          {cohort.starts_on && cohort.ends_on && <> <button type="button" className="la-link" onClick={suggest}>اقترح مددًا تملأ مدة الدفعة</button></>}
        </p>
      )}

      {axis && <JourneyAxis axis={axis} id="ja-cohort" onStage={toCard} add={addAxis} />}
      {!model.empty && <JourneyTimeline key={c.id} id="jt-cohort" model={model} onOpen={openAct} openLabel={actLabel} onStage={toCard} omitCards={TAB_TIMELINE_OMIT} editable={editable} add={addBoard}
        usage={lanes.services ? Object.fromEntries(lanes.services.filter((x) => x.usage).map((x) => [x.key, x.usage.text])) : null} />}
      {dragNote && (
        <p className="cj-alert cj-drag-note" role="alert" data-testid="cj-drag-note"><span aria-hidden="true">!</span>
          <span>{String(dragNote.msg).replace(/[.،\s]+$/, '')}. لم تتغير المسودة.{dragNote.program && on.journey && <> <button type="button" className="la-link" onClick={() => on.journey()}>غيّرها في البرنامج</button></>}
            {' '}<button type="button" className="la-link" onClick={() => {
              // التركيز إلى الشريط المرفوض قبل أن يختفي الزر، وإلا إلى الخط نفسه، فلا يسقط إلى أول الصفحة
              const k = dragNote.key;
              const el = (k && document.querySelector(`[data-grip="${CSS.escape(k)}"]`)) || document.querySelector('.jt-scroll');
              el?.focus?.();
              setDragNote(null);
            }}>حسنًا</button></span></p>
      )}

      {lanes.phases.length > 0 && (
        <section className="cj-stages" aria-labelledby="cj-stages-h">
          <h3 id="cj-stages-h" className="cj-h">المراحل</h3>
          {lanes.phases.map((p) => (
            <section key={p.key} className={`cj-phase ph-${p.key}`} aria-labelledby={`cj-ph-${p.key}`}>
              <header className="cj-phase-head"><h4 id={`cj-ph-${p.key}`}>{p.title}</h4><small>{p.label}</small></header>
              <div className="cj-groups">
                {p.groups.map((g) => (g.together ? (
                  <div key={g.key} className="cj-group together" role="group" aria-label={`مراحل تسير معًا: ${g.note_ar}`}>
                    <p className="cj-group-note"><span>تسير معًا</span>{g.note_ar}</p>
                    <div className="cj-lanes">{g.stages.map((s) => <StageCard key={s.key} s={s} rows={draft.rows} plan={planCtl} days={daysOf(s)} act={dayAct} onEditDates={editDates} foldOf={foldOf} />)}</div>
                  </div>
                ) : <div key={g.key} className={`cj-group${g.off ? ' off' : ''}`}>{g.stages.map((s) => <StageCard key={s.key} s={s} rows={draft.rows} plan={planCtl} days={daysOf(s)} act={dayAct} onEditDates={editDates} foldOf={foldOf} />)}</div>))}
              </div>
            </section>
          ))}
          {lanes.tracks?.length > 0 && (
            <section className="cj-phase cj-tracks" aria-labelledby="cj-tracks-h" data-testid="cj-tracks">
              <header className="cj-phase-head"><h4 id="cj-tracks-h">مسارات مستمرة</h4><small>تسير بجانب المراحل، فلا تؤخر ما بعدها ولا تُعد في مراحل الرحلة</small></header>
              <div className="cj-groups">
                {lanes.tracks.map((s) => <div key={s.key} className="cj-group track"><StageCard s={s} rows={draft.rows} plan={planCtl} days={daysOf(s)} act={dayAct} /></div>)}
              </div>
            </section>
          )}
          {lanes.services?.length > 0 && (
            <section className="cj-phase cj-services" aria-labelledby="cj-services-h" data-testid="cj-services">
              <header className="cj-phase-head"><h4 id="cj-services-h">الخدمات</h4><small>يطلبها من يريد حتى نهاية الرحلة، فلا تأخذ منها أيامًا ولا تُعد في مراحلها</small></header>
              <div className="cj-groups">
                {lanes.services.map((s) => <div key={s.key} className="cj-group svc"><ServiceCard s={s} rows={draft.rows} plan={planCtl} /></div>)}
              </div>
            </section>
          )}
          {lanes.cohort_milestones.length > 0 && (
            <section className="cj-phase cj-cohort-ms" aria-labelledby="cj-cms-h">
              <header className="cj-phase-head"><h4 id="cj-cms-h">معالم الدفعة</h4><small>مرتبطة بتاريخ الدفعة لا بمرحلة</small></header>
              <ul className="cj-ms">
                {lanes.cohort_milestones.map((m) => (
                  <li key={m.id} className={m.due ? '' : 'none'}>
                    <span className="cj-ms-flag" aria-hidden="true" />
                    <span className="cj-ms-t"><b>{m.title}</b><small>{m.anchor_ar}</small></span>
                    <span className="cj-ms-due"><b>{m.due_ar}</b>{m.source_ar && <small>{m.source_ar}</small>}</span>
                    {m.late > 0 && <span className="cj-ms-late">{m.late} متأخر</span>}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </section>
      )}

      {/* شريط الحفظ: يظهر عند وجود تعديل، ويبقى في أسفل الشاشة فلا يضيع بين البطاقات */}
      {editing && (
        <div className="cj-savebar" role="region" aria-label="حفظ الخطة">
          {/* منطقة الإعلان الوحيدة في وضع التحرير: سطر واحد لكل تغيير بدل إعلان لكل بطاقة تزاح تواريخها */}
          <span aria-live="polite">{draft.errors.length ? draft.errors[0].msg : draft.edits ? `${editsAr(draft.edits)} غير ${draft.edits === 1 ? 'محفوظ' : draft.edits === 2 ? 'محفوظين' : 'محفوظة'}${head.kind === 'dated' ? `، وتنتهي الرحلة ${head.end_ar}` : ''}${draft.ends ? `، ونهاية الدفعة ${dateOnly(draft.ends.after)}` : ''}` : 'لا تعديل بعد'}</span>
          <div className="la-row">
            <button type="button" className="btn-sm ghost" onClick={() => setEdit(null)}>ألغِ</button>
            <button type="button" className="btn-sm primary" disabled={!draft.edits || draft.errors.length > 0} onClick={openReview}>راجع واحفظ</button>
          </div>
        </div>
      )}
      {dayForm && <Form {...dayForm} onClose={() => setDayForm(null)} />}
      {noAttend && (
        <NoAttendDialog stage={noAttend.stage} picked={noAttend.picked} others={addStages.filter((x) => x.ok)} onClose={() => setNoAttend(null)}
          onHere={() => { const { stage, picked } = noAttend; setNoAttend(null); openAdd(null, stage, picked?.label ? picked : null); }}
          onStage={(o) => { const p = noAttend.picked; setNoAttend(null); openAdd(daysOf(o), o, p || { date: null, label: '' }); }} />
      )}
      {qr && <QrScreen id={qr} onClose={() => { setQr(null); setWsRetry((n) => n + 1); }} onSheet={canWrite ? () => { setAtt(qr); setQr(null); } : null} />}
      {att && <Attendance id={att} cohortId={c.id} canWrite={canWrite} onClose={() => { setAtt(null); setWsRetry((n) => n + 1); }} />}
      {gen && <JourneyWizard def={d.def} cohort={cohort} onClose={() => setGen(false)}
        onSaved={(r) => { setGen(false); setSavedNote(true); applySaved(r, `بُنيت الرحلة${r.days_groups ? ' وأيامها في شبكة الأيام' : ''}: ${genSummaryAr(r.generated_summary) || 'راجعها وعدّل ما تشاء من هذا التبويب'}`); }} />}
      {review && <ImpactDialog r={review.r} busy={busy} canSave={canWrite && !lock} lock={lock} onSave={save} onClose={() => setReview(null)} opts={saveOpts} setOpts={setSaveOpts} />}

      {/* شبكة الأيام (باني الرحلة v4، المرحلة 1): أيام التدريب لكل مجموعة، والحفظ يحدّث الخط أعلاه */}
      {!c.is_default && <DaysGrid c={c} canWrite={canWrite} onChanged={() => setWsRetry((n) => n + 1)} />}

      {/* خريطة الرحلة (R0): المكوّن نفسه الذي في صفحة الجهة وبوابتها، ومنها أعداد الناس في البطاقات أعلاه */}
      <section className="cohort-journey" aria-labelledby="cj-h">
        <h3 className="cj-h" id="cj-h">خريطة الرحلة</h3>
        {!want ? (
          <p className="la-muted">{c.is_default ? 'الدفعة المفتوحة تضم كل من ليس في دفعة، ' : `في الدفعة ${membersAr(Number(c.members) || 0)}، `}
            وتُحسب الخريطة من رحلة كل عضو. <button type="button" className="btn-sm ghost" onClick={() => setWant(true)}>اعرض خريطة الرحلة</button></p>
        ) : !map ? <Spinner /> : !map.success ? (
          <p className="la-err" role="alert">{map.message || 'تعذّرت قراءة خريطة الرحلة'} <button type="button" className="la-link" onClick={() => setMapRetry((n) => n + 1)}>أعد المحاولة</button></p>
        )
          : !jm?.stages?.length ? <p className="la-muted">لا مراحل معرّفة لبرنامج هذه الدفعة بعد.</p>
          : <>
            {!jm.totals?.total && <p className="la-muted">لا أعضاء في الرحلة بعد، فالأعداد كلها صفر.</p>}
            {jm.cohort?.starts_on && !jm.cohort?.is_default && <p className="la-muted small">«متأخر» هنا من تجاوز اليوم موعد نهاية مرحلته على جدول الدفعة بعد مهلة ثلاثة أيام، أيًا كان يوم دخوله إليها.</p>}
            <JourneyMap map={jm} embedded onPeople={on.follow} />
          </>}
      </section>
    </div>
  );
}
