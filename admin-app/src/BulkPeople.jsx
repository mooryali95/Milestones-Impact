// الإجراءان الجماعيان على مشاركين محددين: تغيير الحالة والنقل إلى دفعة (admin.status وadmin.cohort-enroll، الإجراءان نفساهما
// اللذان في ملف المشارك). مكوّن واحد تستدعيه قائمة المشاركين وتبويب «المتابعة» في ملف الدفعة، فلا يُكتب الإجراء مرتين.
// كلٌّ منهما نافذة تُفتح من شريط المحددين.
// الحد 50 في المرة (يطابق BULK_MAX في admin.ts، والخادم هو الحكم).
import React, { useEffect, useState } from 'react';
import { L, STATUS } from './leaders.js';
import { useUI } from './ui.jsx';
import { Dlg } from './Daily.jsx';
import { asksOrg, enrollCohort, movedAny, tellEnroll } from './cohort-guard.js';
import { STATUS_REASON_MIN, statusNeedsReason } from '../../supabase/functions/leaders-api/notice-rules.js';
import { participantsAr } from '../../supabase/functions/leaders-api/labels.js';

export const BULK_MAX = 50;
const overMax = () => `الحد ${BULK_MAX} مشاركًا في المرة الواحدة`;

/** الدفعات التي يُنقل إليها: غير المفتوحة وغير المغلقة. لمن يكتب وحده */
export function useBulkCohorts(canWrite) {
  const [cohorts, setCohorts] = useState([]);
  useEffect(() => { if (canWrite) L('admin.programs', {}).then((x) => setCohorts(x.success ? (x.cohorts || []).filter((c) => !c.is_default && c.status !== 'closed') : [])); }, [canWrite]);
  return cohorts;
}

/** أسماء في نافذة: الاسم وسطر تحته، وفتح الملف. القائمة الطويلة أولها يكفي للمراجعة السريعة، والباقي بضغطة */
const FEW = 12;
export function Names({ rows, line, onOpen = null, warn = false, className }) {
  const [all, setAll] = useState(false);
  return (
    <>
      <ul className={className}>
        {(all ? rows : rows.slice(0, FEW)).map((x) => {
          const text = line?.(x);
          const name = x.full_name || x.name || x.email;
          return (
            <li key={x.id}>
              <div><p className="dy-n">{name}</p>{text && <p className={`dy-s${warn ? ' dy-warn' : ''}`}>{text}</p>}</div>
              {onOpen && <button type="button" className="dy-txt is-do" aria-label={`افتح الملف: ${name}`} onClick={() => onOpen(x.id)}>افتح الملف</button>}
            </li>
          );
        })}
      </ul>
      {!all && rows.length > FEW && <button type="button" className="dy-txt is-do" onClick={() => setAll(true)}>اعرض الكل ({rows.length})</button>}
    </>
  );
}

// يعود true حين تغيّرت الحالة، فتُغلق النافذة. والتراجع عن التأكيد أو السبب يبقيها باختيارها
function useStatusChange(ids, onDone) {
  const { toast, confirm, prompt } = useUI();
  const [statusTo, setStatusTo] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async () => {
    if (busy) return false;
    if (!statusTo) return toast('اختر الحالة');
    if (ids.length > BULK_MAX) return toast(overMax());
    if (!(await confirm(`تغيير حالة ${participantsAr(ids.length)} إلى «${STATUS[statusTo]}»؟`, { danger: statusNeedsReason(statusTo), ok: 'تغيير الحالة' }))) return false;
    let reason;
    if (statusNeedsReason(statusTo)) {
      reason = await prompt(`سبب الإيقاف أو الانسحاب (يُحفظ في ملف كل واحد من الـ${ids.length} ويُبلَّغ به بالبريد):`);
      if (reason === null) return false;
      if (String(reason).trim().length < STATUS_REASON_MIN) return toast('اكتب السبب بوضوح');
    }
    setBusy(true);
    const r = await L('admin.status', { participant_ids: ids, status: statusTo, ...(reason ? { reason } : {}) }).finally(() => setBusy(false));
    if (!r.success) return toast(r.message, 'error');
    toast(`غُيّرت حالة ${r.done ?? ids.length}${r.skipped ? `، وتُخطّي ${r.skipped} على الحالة نفسها` : ''}`);
    setStatusTo('');
    onDone(r);
    return true;
  };
  return { statusTo, setStatusTo, busy, run };
}

const StatusOptions = () => Object.entries(STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>);

const OverMax = ({ n }) => (n > BULK_MAX ? <p className="dy-warn" role="note">{overMax()}. قلّل التحديد ثم أعد المحاولة.</p> : null);

/** نافذة «غيّر الحالة» للمحددين. onDone: تغيّر شيء على الخادم، وonClose: أُغلقت (وتُستدعى بعد النجاح أيضًا) */
export function StatusDialog({ ids, onDone, onClose }) {
  const { statusTo, setStatusTo, busy, run } = useStatusChange(ids, onDone);
  return (
    <Dlg title={`غيّر حالة ${participantsAr(ids.length)}`} busy={busy} onClose={onClose} testid="status-dialog"
      foot={<>
        <button type="button" className="dy-gold" onClick={async () => { if (await run()) onClose(); }} disabled={!statusTo || busy || ids.length > BULK_MAX}>{busy ? 'تُغيّر…' : 'غيّر الحالة'}</button>
        <button type="button" className="dy-txt" onClick={onClose} disabled={busy}>إلغاء</button>
      </>}>
      <label className="dy-field">الحالة الجديدة
        <select aria-label="تغيير حالة المحددين" value={statusTo} onChange={(e) => setStatusTo(e.target.value)}>
          <option value="">اختر الحالة</option>{StatusOptions()}
        </select>
      </label>
      {statusNeedsReason(statusTo) && <p className="dy-s dy-note">يُطلب منك السبب بعد هذا، ويصل كل واحد بالبريد.</p>}
      <OverMax n={ids.length} />
    </Dlg>
  );
}

// يعود true حين اكتمل النقل. والمتوقف في منتصفه يستدعي onDone (القائمة تُقرأ من جديد) ويعود false، فيبقى الاختيار ليُنقل الباقون
function useEnroll(ids, cohorts, onDone, orgOf) {
  const { toast, confirm } = useUI();
  const [cohortTo, setCohortTo] = useState('');
  const [enrolling, setEnrolling] = useState(false);
  const run = async () => {
    if (enrolling) return false;
    const c = cohorts.find((x) => x.id === cohortTo);
    if (!c) return toast('اختر الدفعة');
    if (ids.length > BULK_MAX) return toast(overMax());
    if (!asksOrg(c, ids, orgOf) && !(await confirm(`نقل ${participantsAr(ids.length)} إلى دفعة «${c.name}»؟ لا حاجة لهذا لمن انضم برابط جهة الدفعة: يدخلها تلقائيًا. من كان ملحقًا يدويًا بدفعة أخرى يُسحب منها.`, { ok: 'انقلهم' }))) return false;
    setEnrolling(true);
    const r = await enrollCohort({ cohort_id: c.id, participant_ids: ids }, confirm).finally(() => setEnrolling(false));
    await tellEnroll(r, c.name, { toast, confirm });
    // القائمة تُقرأ من جديد، فيظهر عمود الدفعة والتصدير بالدفعة الجديدة
    if (movedAny(r)) { if (r.success) setCohortTo(''); onDone(r); }
    return !!r?.success;
  };
  return { cohortTo, setCohortTo, enrolling, run };
}

/** نافذة «انقل إلى دفعة أخرى» للمحددين. onDone(r) بعد كل نقل ولو توقف في منتصفه (r.code === 'partial_move')، وonClose بعد اكتماله */
export function EnrollDialog({ ids, cohorts, onDone, onClose, orgOf }) {
  const { cohortTo, setCohortTo, enrolling, run } = useEnroll(ids, cohorts, onDone, orgOf);
  return (
    <Dlg title={`انقل ${participantsAr(ids.length)} إلى دفعة أخرى`} sub="للاستثناء فقط. دخول دفعة الجهة تلقائي." busy={enrolling} onClose={onClose} testid="enroll-dialog"
      foot={<>
        <button type="button" className="dy-gold" onClick={async () => { if (await run()) onClose(); }} disabled={!cohortTo || enrolling || ids.length > BULK_MAX}>{enrolling ? 'يُنقل…' : ids.length === 1 ? 'انقل' : 'انقلهم'}</button>
        <button type="button" className="dy-txt" onClick={onClose} disabled={enrolling}>إلغاء</button>
      </>}>
      {cohorts.length ? (
        <label className="dy-field">الدفعة
          <select aria-label="نقل المحددين إلى دفعة أخرى (استثناء)" value={cohortTo} onChange={(e) => setCohortTo(e.target.value)}>
            <option value="">اختر الدفعة</option>{cohorts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
      ) : <p className="dy-note">لا دفعة أخرى مفتوحة للنقل إليها.</p>}
      <OverMax n={ids.length} />
    </Dlg>
  );
}
