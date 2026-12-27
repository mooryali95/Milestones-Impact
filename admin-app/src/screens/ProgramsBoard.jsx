// ════════════════════════════════════════════════════════════════
// البرامج والدفعات: خط الأشهر في الرأس، وعمود لكل دفعة، ثم البرامج وما بقي قبل الدفعة القادمة (التصميم المعتمد 2026-12-24)
// ════════════════════════════════════════════════════════════════
// عرض وحده: الأفعال والنوافذ في Programs.jsx، والمواضع والجمل في cohort-board.js، والجاهزية من cohort-hub.js، والنبض من CohortPulse.jsx.
import React from 'react';
import { Stage } from '../Stage.jsx';
import { Empty, StatusChip } from '../ui.jsx';
import { LVL } from '../leaders.js';
import { date, dayOnly } from '../dates.js';
import { cohortStateAr } from '../methodology.js';
import { COHORT_STATUS } from '../../../supabase/functions/leaders-api/cohort-running.js';
import { hubSummary, DEPUTY_PENDING_AR } from '../cohort-hub.js';
import { boardSay, endOf, inDaysAr, monthsFigure, startsIn } from '../cohort-board.js';
import { canSaveVersion, versionState } from '../program-state.js';
import { countAr, PROGRAM_VERSION_STATE, PROGRAM_VERSION_STATE_TONE, VERSION_FLOW_AR } from '../../../supabase/functions/leaders-api/labels.js';
import CohortPulse, { PulseNote } from './CohortPulse.jsx';
import { MoreMenu } from './PersonShell.jsx';
import '../programs.css';

const cohortsAr = (n) => countAr(n, 'دفعة واحدة', 'دفعتان', 'دفعات', 'دفعة');
const joinAr = (parts) => parts.filter(Boolean).join('، ');

// خط الأشهر زينة تُقرأ بالعين: كل ما فيه نص في عمود الدفعة تحته، فيُخفى عن قارئ الشاشة
function Months({ f, today }) {
  return (
    <div className="pg-gt" aria-hidden="true">
      {f.months.map((m) => <span key={m.key} className="pg-mo" style={{ insetInlineStart: `${m.at}%` }}>{m.label}</span>)}
      {f.rows.map((r) => (
        <div key={r.id} className="pg-ro">
          {/* اسم الدفعة عند بدايتها، ومن تبدأ في آخر الخط يُكتب اسمها عند نهايتها فلا يخرج عن الشاشة */}
          <b style={r.s > 58 ? { insetInlineEnd: `${100 - r.e}%` } : { insetInlineStart: `${r.s}%` }}>{r.name}</b>
          <i style={{ insetInlineStart: `${r.s}%`, width: `${r.e - r.s}%` }} />
          {r.g > 0 && <i className="is-past" style={{ insetInlineStart: `${r.s}%`, width: `${r.g}%` }} />}
          {r.marks.map((m) => <span key={m.at} className={`pg-dm is-${m.state}`} title={m.title} style={{ insetInlineStart: `${m.at}%` }} />)}
        </div>
      ))}
      <div className={`pg-now${f.now < 12 ? ' at-start' : f.now > 88 ? ' at-end' : ''}`} style={{ insetInlineStart: `${f.now}%` }}><em>اليوم {dayOnly(today)}</em></div>
    </div>
  );
}

export function BoardHead({ programs, cohorts, split, today, canWrite, onCohort, onProgram, how, onHow, onDemo, notes }) {
  const f = monthsFigure(split.current, today);
  const act = !canWrite ? null : programs ? <button type="button" className="stg-go" onClick={onCohort}>أنشئ دفعة</button> : <button type="button" className="stg-go" onClick={onProgram}>أنشئ برنامجًا</button>;
  return (
    <Stage low title="البرامج والدفعات" className="pg-stage" fig={f && <Months f={f} today={today} />}
      say={boardSay({ programs, cohorts, running: split.running, next: split.next })} sub={notes} act={act}
      links={<>
        {canWrite && programs > 0 && <button type="button" onClick={onProgram}>برنامج جديد</button>}
        {onHow && <button type="button" aria-expanded={how} aria-controls="pg-how" onClick={onHow}>كيف تعمل المنظومة</button>}
        <button type="button" onClick={onDemo}>شاهد كيف تُبنى رحلة</button>
      </>} />
  );
}

export function HowItWorks() {
  return (
    <section className="pg-how" id="pg-how" aria-label="كيف تعمل المنظومة">
      <ol>
        <li><b>البرنامج</b><span>ماذا يمر به القائد: المراحل والمتطلبات. يُبنى مرة ويُستعمل لأكثر من دفعة.</span></li>
        <li><b>الدفعة</b><span>لمن ومتى وكيف: الجهة، والمدة، وخطة المراحل، والمستشار والفريق. لكل دفعة ملف واحد فيه كل إعداداتها.</span></li>
        <li><b>المشاركون</b><span>يدخلون الدفعة تلقائيًا: من سجّل برابط جهة يدخل دفعتها المفتوحة أو الجارية، ومن سجّل بلا جهة يدخل الدفعة المفتوحة. الإلحاق اليدوي للاستثناءات فقط.</span></li>
      </ol>
    </section>
  );
}

// ما تتبعه الدفعة: برنامجها ونسخته ومستواها. والترقية فعل بجوار النسخة حين يوجد أحدث منها
function Follows({ c, v, latest, progName, canWrite, onUpgrade }) {
  return (
    <small>{joinAr([progName, v ? `النسخة ${v.number}` : '', c.level_mode === 'uniform' && `متجانس ${LVL[c.content_level]}`, c.project_mode === 'group' && 'مشروع جماعي'])}
      {!v && <span className="pg-warn" title="تتبع البرنامج كما هو: كل تعديل على رحلته يصل إلى أعضائها فورًا">، غير مثبتة</span>}
      {latest && (!v || latest.id !== v.id) && canWrite && <> <button type="button" className="pg-in" onClick={() => onUpgrade(c)}>{v ? 'رقِّ إلى' : 'اربط بالنسخة'} {latest.number}</button></>}
    </small>
  );
}

function CohortActs({ c, on, menu, label = 'افتحها' }) {
  return (
    <div className="pg-acts">
      <button type="button" className="stg-act" aria-label={`${label}: ملف الدفعة «${c.name}»`} onClick={() => on.open(c)}>{label}</button>
      <button type="button" className="stg-act quiet" aria-label={`تصدير المبادرات: الدفعة «${c.name}»`} onClick={() => on.exports(c)}>تصدير المبادرات</button>
      <MoreMenu layer label={`إجراءات أخرى للدفعة «${c.name}»`} items={menu(c)} />
    </div>
  );
}

export function CohortColumns({ rows, today, pulse, x, on, menu, canWrite, empty }) {
  if (!rows.length) return empty;
  return (
    <>
      <ul className="pg-cos">
        {rows.map((c) => {
          const h = x.hub(c), days = startsIn(c, today), end = endOf(c), n = c.members ?? c.enrolled ?? 0;
          const gap = h.missing || h.unchecked;
          return (
            <li key={c.id} data-cohort={c.id}>
              <h3><button type="button" onClick={() => on.open(c)}>{c.name}</button></h3>
              <small>{c.is_default ? 'من ليس له جهة' : x.orgName(c.organization_id) || 'أفراد'}</small>
              <Follows c={c} v={x.versionOf(c)} latest={x.latestOf(c.program_id)} progName={x.progName(c.program_id)} canWrite={canWrite} onUpgrade={on.upgrade} />
              <p className="pg-n" title={`من يتبع الدفعة فعلًا: المسجّل فيها صراحة ومن انضم بجهتها.${c.enrolled > 0 && c.enrolled !== c.members ? ` منهم ${c.enrolled} بتسجيل صريح.` : ''}`}><b>{n}</b><span>{n === 0 ? 'لا مشارك بعد' : countAr(n, 'مشارك', 'مشاركان', 'مشاركين', 'مشاركًا').replace(/^\d+ /, '')}</span></p>
              <div className="pg-st">
                <p>{days ? inDaysAr(days) : c.line?.now || cohortStateAr(c)}</p>
                {/* مرحلة اليوم من الجدول تقول إنها جارية، ويبقى معها أن التسجيل مفتوح */}
                {(end || days || c.line?.now) && <small>{joinAr([(days ? c.status !== 'running' : c.line?.now && c.status === 'open') && COHORT_STATUS[c.status], end && (days ? `من ${dayOnly(c.starts_on)} إلى ${dayOnly(end)}` : `تنتهي ${dayOnly(end)}`), !end && days && `من ${dayOnly(c.starts_on)}`])}</small>}
                <CohortPulse t={pulse} id={c.id} />
                {gap ? <small className="pg-warn">{hubSummary(h)}{h.missing ? ' للجاهزية' : ''}</small> : days ? <small>مكتملة الإعداد</small> : null}
                {c.deputy_pending === true && <small className="pg-warn">{DEPUTY_PENDING_AR.chip}</small>}
              </div>
              <CohortActs c={c} on={on} menu={menu} label={days && h.missing ? 'أكمل التجهيز' : 'افتحها'} />
            </li>
          );
        })}
      </ul>
      <PulseNote t={pulse} />
    </>
  );
}

/** ما مضى: سطر لكل دفعة، بالأفعال نفسها */
export function PastCohorts({ rows, x, on, menu, canWrite }) {
  if (!rows.length) return null;
  return (
    <section className="stg-sec pg-past" aria-labelledby="pg-past-h">
      <h2 id="pg-past-h">دفعات انتهت</h2>
      <ul className="stg-rows">
        {rows.map((c) => (
          <li key={c.id} data-cohort={c.id}>
            <div className="stg-n"><button type="button" className="stg-open" onClick={() => on.open(c)}>{c.name}</button>
              <Follows c={c} v={x.versionOf(c)} latest={null} progName={joinAr([c.is_default ? 'من ليس له جهة' : x.orgName(c.organization_id) || 'أفراد', x.progName(c.program_id)])} canWrite={canWrite} onUpgrade={on.upgrade} /></div>
            <span className="stg-m">{countAr(c.members ?? c.enrolled ?? 0, 'مشارك واحد', 'مشاركان', 'مشاركين', 'مشاركًا')}</span>
            <span className="stg-m">{joinAr([cohortStateAr(c), c.ends_on && dayOnly(c.ends_on)])}</span>
            <CohortActs c={c} on={on} menu={menu} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function Versions({ p, canWrite, on, reach }) {
  const last = p.versions[0];
  return (
    <div className="pg-log">
      <dl className="prog-meta stg-dl">
        <div><dt>المتطلبات</dt><dd>{p.requirements}</dd></div>
        <div><dt>آخر نسخة</dt><dd>{last ? `${last.number}، ${last.label}، ${date(last.created_at)}` : p.requirements ? 'تُحفظ مع أول دفعة' : 'لا نسخة ولا دفعة حتى تُبنى رحلته'}</dd></div>
        {p.unpinned_cohorts > 0 && <div><dt>الدفعات</dt><dd>{p.unpinned_cohorts === 1 ? 'دفعة غير مثبتة' : `${cohortsAr(p.unpinned_cohorts)} غير مثبتة`}</dd></div>}
      </dl>
      <p className={`la-reach${reach.on ? '' : ' none'}`}>{reach.text}</p>
      {p.description_ar && <p className="stg-m">{p.description_ar}</p>}
      {versionState(p) === 'draft' && <p className="stg-m">{VERSION_FLOW_AR.draft}</p>}
      {p.versions.length ? (
        <ul className="pg-vers">
          {p.versions.map((v) => (
            <li key={v.id}>
              <p><b>{v.number}. {v.label}</b><small>{joinAr([date(v.created_at), v.created_by, v.cohorts && cohortsAr(v.cohorts), v.live_cohorts > 0 && 'قيد الاستعمال'])}</small></p>
              <span className="stg-line-acts">
                <button type="button" className="stg-act" onClick={() => on.compare(v)}>قارن بالحالي</button>
                {canWrite && <button type="button" className="stg-act" onClick={() => on.restore(v)}>استرجع</button>}
                {canWrite && <button type="button" className="stg-act" onClick={() => on.copy(p.id, v.id)}>برنامج جديد منها</button>}
              </span>
            </li>
          ))}
        </ul>
      ) : <p className="stg-m">{p.requirements ? 'لا نسخة بعد. تُحفظ النسخة 1 مع أول دفعة على البرنامج، أو احفظها الآن.' : 'لا نسخة بعد. ابنِ رحلة البرنامج أولًا، ثم تُحفظ نسخته الأولى مع أول دفعة أو بـ«احفظ نسخة».'}</p>}
    </div>
  );
}

/** سطر البرنامج: اسمه ونسخته ومن يعمل بها، وحالته حين تطلب شيئًا، والباقي في «سجل النسخ» */
export function ProgramRows({ list, cohorts, canWrite, open, onOpen, on, menu, reach }) {
  return (
    <ul className="pg-progs">
      {list.map((p) => {
        const st = versionState(p), last = p.versions[0], used = cohorts.filter((c) => c.program_id === p.id && c.status !== 'closed').length;
        return (
          <li key={p.id} data-program={p.id} className={open === p.id ? 'is-open' : undefined}>
            <div className="pg-pr">
              <div className="stg-n"><span className="prog-name">{p.name}</span>
                <small>{joinAr([p.is_default && 'الافتراضي', last && `النسخة ${last.number}`, used ? `${last ? 'تعمل به' : 'عليه'} ${cohortsAr(used)}` : 'لا دفعة عليه الآن'])}</small></div>
              <span className="pg-pa">
                <button type="button" className="stg-act" onClick={() => on.edit(p)}>{p.sprints ? 'لوحة السبرنتات' : 'حرّر الرحلة'}</button>
                <button type="button" className="stg-act" onClick={() => onOpen(open === p.id ? null : p.id)} aria-expanded={open === p.id} aria-label={`سجل النسخ (${p.versions.length}) لبرنامج «${p.name}»`}>سجل النسخ</button>
                {canWrite && <MoreMenu label={`إجراءات أخرى لبرنامج «${p.name}»`} items={menu(p)} />}
              </span>
              {/* الحالة تُكتب حين تطلب شيئًا، والمحفوظ بلا سطر */}
              {st !== 'saved' && <p className="pg-ps"><StatusChip status={st} labels={PROGRAM_VERSION_STATE} tones={PROGRAM_VERSION_STATE_TONE} className="ver-chip" />
                {st === 'draft' && <span id={`draft-note-${p.id}`}>في البرنامج تعديل لم يُنشر<span className="sr-only">. {VERSION_FLOW_AR.draft}</span></span>}
                {canWrite && canSaveVersion(st) && <button type="button" className="stg-act" aria-label={`احفظ نسخة لبرنامج «${p.name}»`} aria-describedby={st === 'draft' ? `draft-note-${p.id}` : undefined} onClick={() => on.save(p)}>احفظ نسخة</button>}</p>}
            </div>
            {open === p.id && <Versions p={p} canWrite={canWrite} on={on} reach={reach(p)} />}
          </li>
        );
      })}
    </ul>
  );
}

export function NoPrograms({ onNew, onDemo }) {
  return <Empty compact title="لا برامج فعالة" hint="البرنامج يحدد المراحل والمتطلبات التي يمر بها القائد.">{onNew && <button className="stg-act" type="button" onClick={onNew}>أنشئ برنامجًا</button>}{onDemo && <button className="stg-act" type="button" onClick={onDemo}>شاهد كيف تُبنى رحلة</button>}</Empty>;
}

/** ما بقي قبل الدفعة القادمة: بنود جاهزيتها نفسها، الناقص أولًا وفعله بجانبه */
export function BeforeNext({ c, items, act }) {
  const list = [...items.filter((i) => !i.ok), ...items.filter((i) => i.ok)];
  return (
    <section aria-labelledby="pg-next-h" className="pg-next">
      <h2 id="pg-next-h">قبل «{c.name}»</h2>
      <ul>
        {list.map((i) => {
          const go = !i.ok && act(i);
          return (
            <li key={i.key} title={i.detail}>
              <span className={`pg-dm is-${i.ok ? 'full' : 'empty'}`} aria-hidden="true" />
              <span>{i.title}<span className="sr-only">{i.unchecked ? '، لم يُفحص' : i.ok ? '، مكتمل' : '، ناقص'}</span></span>
              {go ? <button type="button" className="stg-act" onClick={go.run}>{go.label}</button> : i.unchecked && <span className="stg-m">لم يُفحص</span>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
