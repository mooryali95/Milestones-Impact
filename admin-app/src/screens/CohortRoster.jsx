// ════════════════════════════════════════════════════════════════
// تبويب «المشاركون» في ملف الدفعة (تصور تشغيل الدفعة 2026-11-19، المرحلة 1): صف لكل عضو، للقراءة
// ════════════════════════════════════════════════════════════════
// يجيب «من أين وصل ومن يحتاجني»: المرحلة الحالية كما يراها العضو (مرحلتان معًا تُسميان معًا، والمسار المستمر بجانبها)، ومنذ متى،
// وسبب التوقف وعلى من الدور، والتقدم والحضور والاستشارة وآخر نشاط. الصفوف من admin.cohort-journey نفسها (roster) محسوبة مع
// خريطة الرحلة في حلقة واحدة، فالضغط على مرحلة في الخريطة يفتح هنا عدد صفوفها نفسه. لا حساب هنا (cohort-roster.js يعرّف
// الفلاتر والفرز والتصدير). الحدود حدود الخريطة: تلقائيًا حتى 300 عضو، وبزر للأكبر، والخادم يرفض فوق 1500.
// الخصوصية: للإدارة وحدها. الفلاتر لا تُكتب في عنوان الصفحة (url=false)، ونص بحث يشبه رقمًا لا يُحفظ للزيارة التالية ولا في
// عرض محفوظ (shareable في filters.js). والإجراءات الجماعية هي القائمة نفسها لمن يكتب (تذكير، اعتماد، حالة، دفعة) بحد 50.
// التصميم (اعتمده المالك 2026-12-26): بحث و«تصفية» و«تصدير» في سطر، وستة أعمدة، وفعل واحد في الصف، وما عداه في شريط المحددين.
// «سجّل حضورهم في جلسة» (المرحلة 2): المحددون يُفتحون في ورقة الحضور القائمة (Attendance) لجلسة منعقدة من جلسات الدفعة، معلَّمين
// مسبقًا، بالمسار نفسه والتحقق نفسه على الخادم. لا قائمة جلسات هنا: خانة اختيار ثم الورقة.
// «جلسة مع مستشار» (المرحلة 5): المحددون يُفتحون في نافذة الجلسة الجماعية (GroupSessionCreate) بمعاينة الخادم لكل واحد، والجلسة بعد حفظها
// تُدار من «الحضور والجلسات». لمجموعة جاهزة من مجموعات الدفعة: صفِّ بفلتر «المجموعات» ثم حدّد الكل.
import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { date, L, STATUS, weekTime } from '../leaders.js';
import { Empty, NoMatch, Spinner, useEscape, useUI, useWide } from '../ui.jsx';
import { Dlg, PickBox, SelDock } from '../Daily.jsx';
import { formatRoute } from '../route.js';
import { REVIEW_TAB } from '../leaders-tabs.js';
import { reviewQuery } from '../review-flow.js';
import { Attendance } from './Activities.jsx';
import { GroupSessionCreate } from './GroupSession.jsx';
import ExportButton from '../ExportButton.jsx';
import ParticipantsExportButton from '../ParticipantsExport.jsx';
import FilterBar, { SortTh, useFilters } from '../FilterBar.jsx';
import { applyFilters, presetCounts, sortRows } from '../filters.js';
import { phoneMatches } from '../../../supabase/functions/leaders-api/search-text.js';
import { BULK_MAX, EnrollDialog, StatusDialog, useBulkCohorts } from '../BulkPeople.jsx';
import { NudgeSheet } from './Nudges.jsx';
import BulkApprove from './BulkApprove.jsx';
import { openFromList, queueLabel } from '../review-queue.js';
import { membersAr } from '../cohort-journey.js';
import {
  closedAr, consultAr, heldSessions, presetsShown, ROSTER_KEYS, ROSTER_PRESETS, ROSTER_SORTS, rosterExportCols, rosterOrder, rosterSorts, rosterSpec, rowOf, seenAr, wentAr,
} from '../cohort-roster.js';
import { backHere, seedBroadcast } from '../broadcast-seed.js';
import { BROADCAST_MAX } from '../../../supabase/functions/leaders-api/broadcast.js';
import { FINAL_DECISION_AR } from '../../../supabase/functions/leaders-api/final.js';
import CohortSince from './CohortSince.jsx';
import { useFollowMarks } from '../follow-up.js';
import { FollowMark, MarksFailed } from './FollowUp.jsx';
import '../cohort-journey.css';

const COLS = 5;
// كل رقم ووحدته لا يفترقان بين سطرين
const NBSP = '\u00a0';
const joinAr = (xs) => xs.filter(Boolean).join('، ');

// «تصدير»: أزرار الملف والتحديث في قائمة. تُغلق بإخفاء أزرارها لا بإزالتها: نافذة كل زر جزء منه وتبقى مفتوحة بعد الإغلاق
function FileMenu({ children }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const id = useId();
  useEffect(() => {
    if (!open) return undefined;
    const out = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', out);
    return () => document.removeEventListener('pointerdown', out);
  }, [open]);
  useEscape(() => { setOpen(false); box.current?.querySelector('[aria-expanded]')?.focus(); }, open);
  const pick = (e) => { if (e.target.closest(`[id="${id}"] > button:not([aria-disabled="true"])`)) { box.current?.querySelector('[aria-expanded]')?.focus(); setOpen(false); } };
  return (
    <span className="cr-file" ref={box}>
      <button type="button" className="flt-more" aria-expanded={open} aria-controls={id} onClick={() => setOpen((x) => !x)}>تصدير</button>
      <span id={id} className={`cr-file-in${open ? ' open' : ''}`} onClick={pick}>{children}</span>
    </span>
  );
}

// اختيار الجلسة لـ«سجّل حضورهم في جلسة»: جلسات الدفعة المنعقدة من admin.activities، ثم تُفتح ورقة حضور المختارة
function PickSession({ c, count, onPick, onClose }) {
  const [list, setList] = useState(null);
  const [id, setId] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let live = true;
    setList(null);
    L('admin.activities', {}).then((r) => {
      if (!live) return;
      const held = r?.success ? heldSessions(r, c) : null;
      setList(held || { error: r?.message || 'تعذّرت قراءة جلسات الدفعة' });
      if (held?.length) setId(held[0].id);
    });
    return () => { live = false; };
  }, [c, retry]);
  const ready = Array.isArray(list) && list.length > 0;
  return (
    <Dlg title={`سجّل حضور ${count === 1 ? 'المحدد' : `المحددين (${count})`} في جلسة`} onClose={onClose} testid="cr-pick-session"
      sub={ready ? 'تُفتح ورقة حضورها والمحددون معلَّمون فيها. من سجّل حضوره بنفسه يبقى كما هو.' : undefined}
      foot={<>
        {ready && <button type="button" className="dy-gold" onClick={() => onPick(id)} disabled={!id}>افتح ورقة الحضور</button>}
        <button type="button" className="dy-txt" onClick={onClose}>إلغاء</button>
      </>}>
      {!list ? <Spinner /> : list.error ? <p className="la-err" role="alert">{list.error} <button type="button" className="dy-txt is-do" onClick={() => setRetry((n) => n + 1)}>أعد المحاولة</button></p>
        : !list.length ? <p className="dy-s">لا جلسة منعقدة لهذه الدفعة بعد. تظهر هنا الجلسة المؤرخة بعد أن يبدأ موعدها.</p> : (
          <label className="dy-field">الجلسة
            <select value={id} onChange={(e) => setId(e.target.value)}>
              {list.map((s) => <option key={s.id} value={s.id}>{joinAr([s.title, weekTime(s.starts_at), s.general && 'عامة'])}</option>)}
            </select>
          </label>
        )}
    </Dlg>
  );
}

// من أنهى برنامج الدفعة وانتقل إلى غيرها (graduates من الخادم): سطر يُفتح على أسمائهم، خارج الجدول وعدده لأنهم ليسوا أعضاء جارين
function Graduates({ list, onPerson }) {
  if (!list?.length) return null;
  return (
    <details className="dy-fold" data-testid="cohort-graduates">
      <summary>أتمّوا البرنامج وانتقلوا ({list.length})</summary>
      <ul className="cr-grads">
        {list.map((g) => <li key={g.id}><button type="button" className="dy-txt is-do" onClick={() => onPerson?.(g.id)}>{g.name || 'بلا اسم'}</button> <span>{joinAr([FINAL_DECISION_AR[g.decision], g.completed_at && date(g.completed_at)])}</span></li>)}
      </ul>
    </details>
  );
}

export default function CohortRoster({ c, canWrite = false, stage = '', show = '', src, onPerson, onJourney, href = '' }) {
  // القراءة واحدة للرأس و«المتابعة» وهذا الجدول (useCohortMap في CohortPage.jsx)
  const { want, ask, r, reload, onRead } = src;
  // url=false: للتبويب عنوانه (?view=follow)، فلا يكتب فوقه شريط الفلترة ولا يصل نص البحث إلى العنوان أبدًا
  const [f, setF, clearF, replaceF] = useFilters(ROSTER_KEYS, show ? { view: show } : stage ? { stage } : {}, { scope: `cohort-roster-${c.id}`, url: false });
  const [picked, setPicked] = useState(() => new Set());
  // سطر من شريط «منذ آخر زيارة» ضُغط: الجدول يُصفّى بأصحابه (بمعرّفاتهم)، فوق الفلاتر لا بدلها
  const [only, setOnly] = useState(null);
  const [nudging, setNudging] = useState(null);
  const [bulkApprove, setBulkApprove] = useState(null);
  // null، أو { ids, names } لاختيار الجلسة، ثم معها session لورقة الحضور
  const [attend, setAttend] = useState(null);
  // معرّفات المحددين لنافذة «جلسة مع مستشار»
  const [consult, setConsult] = useState(null);
  // 'status' أو 'enroll': نافذة الإجراء على المحددين
  const [dlg, setDlg] = useState('');
  const wide = useWide();
  const { toast } = useUI();
  const cohorts = useBulkCohorts(canWrite);

  useEffect(() => { setOnly(null); }, [r]);

  const map = r?.success ? r.journey_map : null;
  const all = useMemo(() => (r?.success ? rosterOrder(r.journey_map, r.roster || []) : []), [r]);
  const marks = useFollowMarks(all.length > 0);
  const spec = useMemo(() => rosterSpec(map, all), [map, all]);
  const sorts = useMemo(() => rosterSorts(map), [map]);
  const shown = useMemo(() => { const rows = sortRows(applyFilters(all, spec, f), sorts, f.sort); return only ? rows.filter((m) => only.ids.has(m.id)) : rows; }, [all, spec, sorts, f, only]);
  // ضغط السطر يمسح الفلاتر أولًا، فيظهر أصحابه كلهم لا من وافق منهم فلترًا قديمًا
  const pickLine = (l) => { if (l) clearF(); setOnly(l ? { key: l.key, text: l.text, ids: new Set(l.ids) } : null); };
  const counts = useMemo(() => presetCounts(all, ROSTER_PRESETS), [all]);
  const exportCols = useMemo(() => rosterExportCols({ date }), []);
  // جهة الدفعة في رأس الملف، فلا تُعاد تحت كل اسم حين تكون جهتهم كلهم
  const oneOrg = !!c.organization_id && new Set(all.map((m) => m.organization_name || '')).size === 1;

  // فتح العضو على رحلته، وترتيب ما يظهر الآن يُحفظ لـ«السابق والتالي» في ملفه (review-queue.js)
  const open = (id) => {
    openFromList(id, { ids: shown.map((m) => m.id), label: queueLabel(ROSTER_PRESETS, f.view) || `متابعة ${c.name}`, tab: 'journey' });
    onPerson?.(id);
  };
  const toggle = (id) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const allOn = shown.length > 0 && shown.every((m) => picked.has(m.id));
  const clearPicked = () => setPicked(new Set());
  const toggleAll = () => setPicked((s) => { const n = new Set(s); shown.forEach((m) => (allOn ? n.delete(m.id) : n.add(m.id))); return n; });
  const pickedIds = all.filter((m) => picked.has(m.id)).map((m) => m.id);
  const pickedPending = all.filter((m) => picked.has(m.id) && m.status === 'pending_approval').map((m) => m.id);
  const done = (r) => { if (r?.code !== 'partial_move') setPicked(new Set()); reload(); };
  const startAttend = () => {
    const ids = pickedIds.slice(0, BULK_MAX);
    setAttend({ ids, names: Object.fromEntries(all.filter((m) => ids.includes(m.id)).map((m) => [m.id, m.name])) });
  };
  const people = `#/leaders/participants?cohort=${encodeURIComponent(c.id)}`;

  if (!want) {
    return (
      <div className="cr dy" data-testid="cohort-roster">
        <p className="dy-s">{c.is_default ? 'الدفعة المفتوحة تضم كل من ليس في دفعة، ' : `في الدفعة ${membersAr(Number(c.members) || 0)}، `}وتُحسب المتابعة من رحلة كل عضو.</p>
        <p className="stg-line-acts"><button type="button" className="stg-act" onClick={() => ask()}>اعرض المتابعة</button>
          <a className="stg-act quiet" href={people}>أو افتح قائمة المشاركين لهذه الدفعة</a></p>
      </div>
    );
  }
  if (!r) return <div className="cr dy" data-testid="cohort-roster" aria-busy="true"><Spinner /><p className="dy-s cr-wait" role="status">تُحسب مرحلة كل عضو من رحلته…</p></div>;
  if (!r.success) {
    return (
      <div className="cr dy" data-testid="cohort-roster">
        <p className="la-err" role="alert">{r.message || 'تعذّرت قراءة أعضاء الدفعة'}</p>
        <p className="stg-line-acts"><button type="button" className="stg-act" onClick={reload}>أعد المحاولة</button><a className="stg-act quiet" href={people}>افتح قائمة المشاركين لهذه الدفعة</a></p>
      </div>
    );
  }
  if (!all.length) {
    return (
      <div className="cr dy" data-testid="cohort-roster">
        <Empty title="لا أعضاء في هذه الدفعة بعد" hint="يظهر هنا كل من يدخل الدفعة برابط التسجيل أو بالنقل إليها، ومع كل عضو مرحلته وما ينقصه." />
        <p><a className="stg-act quiet" href={people}>قائمة المشاركين لهذه الدفعة</a></p>
        <Graduates list={r.graduates} onPerson={onPerson} />
      </div>
    );
  }

  const closed = closedAr(all);
  const dated = map?.cohort?.starts_on && !map?.cohort?.is_default;
  const over = picked.size > BULK_MAX;
  // «ذكّر» رسالة جاهزة بخطوة كل واحد، وهذا نص يكتبه المدير في نموذج «البريد» نفسه
  const notifyPicked = () => {
    const to = seedBroadcast(pickedIds, backHere(c.name));
    if (to) window.location.hash = to; else toast(`الحد ${BROADCAST_MAX} مستلم في الإرسال الواحد`);
  };
  const remind = { key: 'remind', label: over ? `ذكّر أول ${BULK_MAX}` : 'ذكّر', onClick: () => setNudging({ ids: pickedIds.slice(0, BULK_MAX) }),
    title: over ? `التذكير ${BULK_MAX} في كل مرة: يُذكَّر أول ${BULK_MAX} من المحددين، ثم حدّد الباقين` : 'بريد يسمّي لكل واحد مرحلته وخطوته التالية، بمعاينة قبل الإرسال' };
  const remindBtn = <button type="button" className={pickedPending.length ? undefined : 'stg-go'} onClick={remind.onClick} title={remind.title}>{remind.label}</button>;
  return (
    <div className="cr dy" data-testid="cohort-roster">
      <CohortSince cohortId={c.id} rows={all} map={map} at={r.at} visit={r.visit} picked={only?.key || ''} onPick={pickLine} onRead={onRead} />
      <FilterBar calm scope={`cohort-roster-${c.id}`} state={f} set={setF} clear={clearF} replace={replaceF} fields={spec.fields} presets={presetsShown(counts, f.view)} counts={counts}
        shown={shown.length} total={all.length} noun="عضو" placeholder={wide ? 'ابحث بالاسم أو البريد أو الجوال' : 'ابحث بالاسم'} sorts={ROSTER_SORTS}
        actions={<FileMenu>
          <ExportButton scope="cohort-roster" meta={{ kind: 'CRS', title: `متابعة ${c.name}`, sheet: 'المتابعة', file: 'CohortFollowUp' }} columns={exportCols} contact={canWrite}
            all={all} filtered={shown} selected={all.filter((m) => picked.has(m.id))} noun="عضو" />
          {/* التنزيل الموحد بنطاق الدفعة (participants-export.ts): الدفعة كلها حين لا فلتر، وإلا المعروضون باسمها. التصدير أعلاه باقٍ */}
          <ParticipantsExportButton all={all} filtered={shown} selected={all.filter((m) => picked.has(m.id))} contact={canWrite}
            narrow={{ scope: 'cohort', id: c.id, name: c.name, exact: shown.length === all.length }} file="Cohort" title={`بيانات مشاركي ${c.name}`} />
          <button className="refresh-btn" type="button" onClick={reload}>تحديث</button>
        </FileMenu>} />

      {/* تذكير عضو من صفه لا يمس ما حُدد غيره */}
      {nudging && <NudgeSheet ids={nudging.ids} onClose={(sent) => { if (sent && !nudging.row) setPicked(new Set()); setNudging(null); }} />}
      {bulkApprove && <BulkApprove ids={bulkApprove} onPerson={onPerson} onClose={(changed) => { setBulkApprove(null); if (changed) done(); }} />}
      {attend && !attend.session && <PickSession c={c} count={attend.ids.length} onPick={(session) => setAttend((a) => ({ ...a, session }))} onClose={() => setAttend(null)} />}
      {attend?.session && <Attendance id={attend.session} cohortId={c.id} canWrite={canWrite} preselect={attend.ids} names={attend.names} onClose={(changed) => { setAttend(null); if (changed) done(); }} />}
      {consult && <GroupSessionCreate c={c} ids={consult} onClose={(saved) => { setConsult(null); if (saved) done(); }} />}
      {dlg === 'status' && <StatusDialog ids={pickedIds} onDone={done} onClose={() => setDlg('')} />}
      {dlg === 'enroll' && <EnrollDialog ids={pickedIds} cohorts={cohorts.filter((x) => x.id !== c.id)} onDone={done} onClose={() => setDlg('')} />}
      {only && <p className="cs-only" role="status" data-testid="cs-only"><span>يُعرض: <b>{only.text}</b></span> <button type="button" className="stg-act" onClick={() => setOnly(null)}>اعرض الكل</button></p>}
      <MarksFailed marks={marks} />
      <div className="table-wrap"><table className="cr-table">
        <caption className="sr-only">أعضاء دفعة {c.name}: مرحلة كل عضو وسبب توقفه وعلى من الدور</caption>
        <thead><tr>
          {canWrite && <th className="cr-c-pick"><PickBox aria-label="تحديد الكل" checked={allOn} some={shown.some((m) => picked.has(m.id))} onChange={toggleAll} /></th>}
          <SortTh k="name" state={f} set={setF} className="cr-c-name">العضو</SortTh><SortTh k="stage" state={f} set={setF} className="cr-c-where">أين وصل</SortTh><SortTh k="progress" state={f} set={setF} className="cr-c-progress">التقدم</SortTh>
          <SortTh k="attendance" state={f} set={setF} className="cr-c-went">الحضور</SortTh><SortTh k="seen" state={f} set={setF} className="cr-c-seen">آخر دخول</SortTh>
          {canWrite && <th scope="col" className="cr-c-act"><span className="sr-only">الفعل</span></th>}
        </tr></thead>
        <tbody>
          {!shown.length ? <tr className="cr-none"><td colSpan={COLS + (canWrite ? 2 : 0)}><NoMatch what="أعضاء" /></td></tr> : shown.map((m) => {
            const row = rowOf(m, { acts: canWrite });
            const about = joinAr([m.job_title, !oneOrg && m.organization_name, m.group && `مجموعة ${m.group}`]);
            const went = wentAr(m), seen = seenAr(m, date), used = consultAr(m);
            const waits = canWrite && m.status === 'pending_approval';
            return (
              <tr key={m.id} tabIndex={0} className={m.late ? 'cr-late' : ''} onClick={() => open(m.id)} onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) open(m.id); }}>
                {canWrite && <td className="cr-c-pick" onClick={(e) => e.stopPropagation()}><PickBox aria-label={`تحديد ${m.name}`} checked={picked.has(m.id)} onChange={() => toggle(m.id)} /></td>}
                <td className="cr-c-name" data-label="العضو"><p className="dy-n">{m.name}</p>
                  {about && <p className="dy-s">{about}</p>}
                  {/* وُجد برقمه: الرقم ظاهر تحت الاسم، فيُعرف لماذا ظهر الصف */}
                  {phoneMatches(f.q, m.phone) && <p className="dy-s pt-phone"><bdi dir="ltr">{m.phone}</bdi></p>}</td>
                <td className="cr-c-where" data-label="أين وصل">
                  {row.line && <p className="dy-w">{row.line}</p>}
                  {row.more.map((t) => <p key={t} className="dy-s">{t}</p>)}
                  {(row.late || row.since || row.turns.length > 0) && <p className="dy-s">{row.late && <span className="is-late">{row.late}</span>}{row.late && (row.since || row.turns.length > 0) && '، '}{joinAr([row.since, ...row.turns])}</p>}
                  {m.tracks?.length > 0 && <p className="dy-s">مسار مستمر: {joinAr(m.tracks)}</p>}
                  {m.onboarding && <p className="dy-s">{m.onboarding.label}: {m.onboarding.remaining}</p>}
                  {m.state === 'out' && m.stage == null && STATUS[m.status] && <p className="dy-s">خارج البرنامج</p>}
                  <FollowMark list={marks.people[m.id]} />
                  {/* أرقام الصف على الهاتف سطر واحد، وأعمدتها هناك مخفية */}
                  <p className="dy-s cr-meta">{joinAr([m.progress != null && `التقدم ${m.progress}٪`, went && (m.attendance.total ? `الحضور ${went}` : went), used && `الاستشارة ${m.consult.used} من ${m.consult.max}`, seen && (seen === 'لم يدخل' ? seen : `الدخول ${seen}`)].map((t) => t && t.replace(/ /g, NBSP)))}</p></td>
                <td className="cr-c-progress" data-label="التقدم">{m.progress != null && <span className="cr-meter"><i aria-hidden="true" style={{ '--v': `${m.progress}٪` }} /><bdi dir="ltr">{m.progress}٪</bdi></span>}</td>
                <td className="cr-c-went" data-label="الحضور">{went}{used && <p className="dy-s">{`استشارة ${m.consult.used} من ${m.consult.max}`.replace(/ /g, NBSP)}</p>}</td>
                <td className="cr-c-seen" data-label="آخر دخول"><span title={date(m.last_active_at || m.last_login_at) || undefined}>{seen}</span></td>
                {canWrite && <td className="cr-c-act" onClick={(e) => e.stopPropagation()}>{waits
                  ? <a className="stg-act" href={formatRoute({ ctx: 'leaders', tab: REVIEW_TAB, query: reviewQuery({ kind: 'approval', id: m.id }) })} aria-label={`راجع طلب ${m.name}`}>راجع</a>
                  : (m.turns || []).includes('participant') && <button type="button" className="stg-act" aria-label={`ذكّر ${m.name}`} onClick={() => setNudging({ ids: [m.id], row: true })}>ذكّر</button>}</td>}
              </tr>
            );
          })}
        </tbody>
      </table></div>
      <p className="cr-note"><span>{dated ? 'المتأخر من تجاوز نهاية مرحلته بأكثر من ثلاثة أيام.' : 'المتأخر من تجاوز مدة مرحلته بأكثر من ثلاثة أيام.'}</span>{closed && <span data-testid="cr-closed">{closed}</span>}
        {onJourney && <button type="button" className="stg-act quiet" onClick={onJourney}>خريطة الرحلة</button>}<a className="stg-act quiet" href={href || people}>قائمة المشاركين لهذه الدفعة</a></p>
      <Graduates list={r.graduates} onPerson={onPerson} />
      {canWrite && picked.size > 0 && (
        <SelDock n={picked.size} testid="cr-bulk" onClear={wide ? clearPicked : null} note={over ? `${BULK_MAX} في كل مرة` : undefined}
          act={pickedPending.length ? <button type="button" className="stg-go" onClick={() => setBulkApprove(pickedPending.slice(0, BULK_MAX))}
            title="يُعتمد المتسق بمستواه المحسوب، ويُستبقى من عليه إشارة">{pickedPending.length === picked.size ? 'اعتمد الجاهز' : `اعتمد الجاهز (${pickedPending.length})`}</button> : remindBtn}
          more={[
            !wide && pickedPending.length > 0 && remind,
            { key: 'notify', label: 'أرسل تنبيهًا', onClick: notifyPicked, title: 'رسالة تكتبها أنت للمحددين، بمعاينة قبل الإرسال' },
            { key: 'attend', label: over ? `سجّل حضور أول ${BULK_MAX} في جلسة` : 'سجّل حضورهم في جلسة', onClick: startAttend, title: over ? `${BULK_MAX} في كل مرة: يُفتح أول ${BULK_MAX} من المحددين في ورقة الحضور` : 'تختار جلسة منعقدة من جلسات الدفعة، ثم تراجع ورقة حضورها وتحفظ مرة واحدة' },
            { key: 'consult', label: over ? `جلسة مع مستشار لأول ${BULK_MAX}` : 'جلسة مع مستشار', onClick: () => setConsult(pickedIds.slice(0, BULK_MAX)), title: over ? `${BULK_MAX} في كل مرة: يُفتح أول ${BULK_MAX} من المحددين` : 'جلسة واحدة مع مستشار من خبراء الدفعة للمحددين، بمعاينة قبل الحفظ' },
            { key: 'status', label: 'غيّر الحالة', onClick: () => setDlg('status') },
            cohorts.some((x) => x.id !== c.id) && { key: 'enroll', label: 'انقل إلى دفعة أخرى', onClick: () => setDlg('enroll'), title: 'المشارك يدخل دفعة جهته تلقائيًا. هذا للاستثناء: فرد في دفعة جهة، أو نقل بين دفعتين' },
            !wide && { key: 'clear', label: 'إلغاء التحديد', onClick: clearPicked },
          ]}>
          {wide && pickedPending.length > 0 && remindBtn}
        </SelDock>
      )}
    </div>
  );
}
