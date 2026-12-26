// ════════════════════════════════════════════════════════════════
// شريط «منذ آخر زيارة» أعلى تبويب «المتابعة» (تصور تشغيل الدفعة 2026-11-19، المرحلة 3، القسم 4.6)
// ════════════════════════════════════════════════════════════════
// ما تغيّر في الدفعة منذ آخر مرة نظر فيها هذا المدير: سطور مجمعة، كل سطر يصفّي الجدول تحته بأصحابه. لا حساب للمرحلة ولا
// للتأخر هنا: السطور من صفوف «المتابعة» نفسها بلحظاتها (cohortChanges في cohort-changes.js)، فتبديل «منذ» بلا طلب جديد.
// وقت آخر زيارة من الخادم (visit في رد admin.cohort-journey)، لكل مدير ولكل دفعة. لا يتقدم بفتح التبويب: يتقدم بعد أن
// يُعرض هذا الشريط والصفحة ظاهرة (admin.cohort-visit)، وما عُرض يبقى معروضًا في الزيارة نفسها، و«اعتبرها مقروءة» تفرغه.
// التصميم (اعتمده المالك 2026-12-26): سطر واحد نصي، وتغيير المدة و«اعتبرها مقروءة» خلف «غيّر المدة».
// إن تعذّرت قراءة وقت آخر زيارة (visit.failed من الخادم): آخر سبعة أيام بجملة تقول ذلك، وبلا تقدم ولا زر «اعتبرها مقروءة».
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { dateTime, L } from '../leaders.js';
import { cohortChanges, DEFAULT_SINCE_DAYS, SINCE_OPTIONS, sinceFor } from '../../../supabase/functions/leaders-api/cohort-changes.js';

// ما يُرى من السطور قبل «المزيد»، فلا يُدفع الجدول إلى أسفل
const LINES = 3;
const LEAD_AR = { visit: 'منذ آخر زيارة', yesterday: 'منذ أمس', week: `في آخر ${DEFAULT_SINCE_DAYS} أيام` };
const EMPTY_AR = { visit: 'لا جديد منذ آخر زيارة', yesterday: 'لا جديد منذ أمس', week: `لا جديد في آخر ${DEFAULT_SINCE_DAYS} أيام` };

/** @param {{ cohortId: string, rows: any[], map: any, at: string, visit: any, picked: string, onPick: (line: any|null) => void, onRead?: (at: string) => void }} p
 *  onRead: حُفظت «اعتبرها مقروءة»، فيقدّم صاحب القراءة «منذ» فيها */
export default function CohortSince({ cohortId, rows, map, at, visit, picked, onPick, onRead }) {
  const stored = !!visit && !visit.failed;
  const [opt, setOpt] = useState('visit');
  // «اعتبرها مقروءة» في هذه الجلسة: «منذ» يصير لحظة القراءة المعروضة، فيفرغ الشريط بلا إعادة تحميل
  const [readAt, setReadAt] = useState(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState(false);
  const [err, setErr] = useState('');
  const now = Date.parse(at) || Date.now();
  const base = readAt || (stored ? visit.since : null);
  const since = sinceFor(opt, { visit: base, now });
  const ch = useMemo(() => cohortChanges(rows, { since, now, stages: map?.stages || [] }), [rows, map, since, now]);

  // التقدم بعد العرض: مرة لكل قراءة، وحين تكون الصفحة ظاهرة فعلًا (تبويب في الخلفية لا يُعدّ قراءة)
  const sent = useRef('');
  useEffect(() => {
    if (!stored || !at) return undefined;
    const go = () => {
      if (document.visibilityState !== 'visible' || sent.current === at) return;
      sent.current = at;
      L('admin.cohort-visit', { cohort_id: cohortId, at, op: 'seen' });
    };
    go();
    document.addEventListener('visibilitychange', go);
    return () => document.removeEventListener('visibilitychange', go);
  }, [cohortId, at, stored]);

  const markRead = async () => {
    setBusy(true); setErr('');
    const r = await L('admin.cohort-visit', { cohort_id: cohortId, at, op: 'read' });
    setBusy(false);
    if (!r?.success) { setErr(r?.message || 'تعذّر الحفظ، أعد المحاولة'); return; }
    setReadAt(at); setOpt('visit'); onPick(null); onRead?.(at);
  };

  const note = !stored ? `تعذّرت قراءة وقت آخر زيارة الآن، فنعرض آخر ${DEFAULT_SINCE_DAYS} أيام. حدّث الصفحة لإعادة المحاولة.`
    : opt === 'visit' && !base ? `أول زيارة لك لهذه الدفعة، فنعرض آخر ${DEFAULT_SINCE_DAYS} أيام.` : null;
  // بلا وقت زيارة معروف يُعرض آخر سبعة أيام، فيُسمى السطر بها لا بالزيارة
  const span = opt === 'visit' && !base ? 'week' : opt;
  const lines = all ? ch.lines : ch.lines.slice(0, LINES);
  const rest = ch.lines.length - LINES;
  return (
    <section className="cs" aria-labelledby="cs-h" data-testid="cohort-since">
      <div className="cs-row">
        <h3 id="cs-h" className={ch.lines.length ? undefined : 'sr-only'}>{LEAD_AR[span]}</h3>
        {!ch.lines.length ? <p className="cs-empty" role="status" data-testid="cs-empty">{EMPTY_AR[span]}</p> : (
          <ul className="cs-lines" role="list">
            {lines.map((l) => (
              <li key={l.key}>
                <button type="button" className={`cs-line k-${l.kind}${picked === l.key ? ' on' : ''}`} aria-pressed={picked === l.key} data-kind={l.kind} onClick={() => onPick(picked === l.key ? null : l)}>{l.text}</button>
              </li>
            ))}
          </ul>
        )}
        {rest > 0 && <button type="button" className="cs-quiet" aria-expanded={all} onClick={() => setAll((x) => !x)}>{all ? 'أقل' : `المزيد (${rest})`}</button>}
        <button type="button" className="cs-quiet" aria-expanded={open} aria-controls="cs-span" onClick={() => setOpen((x) => !x)}>غيّر المدة</button>
      </div>
      {!stored && <p className="cs-when" role="status">{note}</p>}
      {err && <p className="la-err" role="alert">{err}</p>}
      <div id="cs-span" className="cs-span" hidden={!open}>
        <div className="cs-opts" role="group" aria-label="اعرض ما تغيّر منذ">
          {SINCE_OPTIONS.map(([k, l]) => (
            <button key={k} type="button" className={`cs-opt${opt === k ? ' on' : ''}`} aria-pressed={opt === k} onClick={() => { setOpt(k); onPick(null); }}>{l}</button>
          ))}
        </div>
        {stored && <button type="button" className="stg-act cs-read" onClick={markRead} disabled={busy || (opt === 'visit' && !ch.lines.length && !!base)}>{busy ? 'يُحفظ…' : 'اعتبرها مقروءة'}</button>}
        {stored && <p className="cs-when">{note || <>ما تغيّر منذ <bdi>{dateTime(since)}</bdi>.</>}</p>}
      </div>
    </section>
  );
}
