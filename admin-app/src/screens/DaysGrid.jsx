// ════════════════════════════════════════════════════════════════
// شبكة الأيام (باني الرحلة v4، المرحلة 1 «الندوة»): في تبويب «الرحلة» بملف الدفعة
// ════════════════════════════════════════════════════════════════
// المجموعات صفوف والأيام أعمدة. مولّد واحد لمجموعة (البداية، أيام الأسبوع، العدد، النمط، المدرب، السعة، الرابط، هدف لكل يوم)،
// و«كرّر لمجموعة»، وتحرير اليوم (نقل موعده، هدفه، إلغاؤه وإعادته). لا حذف من هنا: اليوم يُلغى ويبقى حضوره.
// المولّد مقترح: يُعاد تشغيله بأي مدخلات، فما لم يبدأ يُنقل، وما بدأ أو فيه حضور يبقى، والزائد يُلغى. المعاينة قبل كل حفظ.
// البيانات: admin.days-grid للقراءة، وadmin.days-generate وadmin.days-copy وadmin.days-edit للكتابة (nadwa-days.ts).
import React, { useEffect, useMemo, useState } from 'react';
import { L } from '../leaders.js';
import { Spinner, useUI } from '../ui.jsx';
import { cellState, DAY_MODE_AR, dayWhenAr, generatorBody, gridModel, nextSunday, WEEKDAYS_AR } from '../days-grid.js';
import '../days-grid.css';

const localOf = (iso) => (iso ? new Date(Date.parse(iso) + 3 * 36e5).toISOString().slice(0, 16) : '');
const fromLocal = (v) => (v ? new Date(`${v}:00+03:00`).toISOString() : '');

export default function DaysGrid({ c, canWrite = false, onChanged = () => {} }) {
  const { toast, confirm } = useUI();
  const [open, setOpen] = useState(false);
  const [r, setR] = useState(null);
  const [retry, setRetry] = useState(0);
  const [req, setReq] = useState('');
  const [gen, setGen] = useState(null);
  const [cell, setCell] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    let live = true;
    L('admin.days-grid', { cohort_id: c.id, ...(req ? { requirement_id: req } : {}) }).then((x) => { if (live) setR(x || { success: false }); });
    return () => { live = false; };
  }, [open, c.id, req, retry]);
  const model = useMemo(() => gridModel(r), [r]);
  const reload = () => { setRetry((n) => n + 1); onChanged(); };

  // معاينة ثم تأكيد ثم حفظ، لكل كتابة بالمولد أو بالتكرار
  const run = async (action, body) => {
    setBusy(true);
    const pv = await L(action, { ...body, preview: true });
    setBusy(false);
    if (!pv?.success) return toast(pv?.message || 'تعذّرت المعاينة');
    const yes = await confirm(`سيحدث: ${pv.summary}.`, { ok: 'احفظ', lines: ['ما بدأ أو فيه حضور يبقى كما هو، ولا يُحذف يوم أبدًا.'] });
    if (!yes) return null;
    setBusy(true);
    const out = await L(action, body);
    setBusy(false);
    if (!out?.success) return toast(out?.message || 'تعذّر الحفظ');
    toast(`حُفظ: ${out.summary}`);
    setGen(null);
    reload();
    return out;
  };

  if (!open) {
    return (
      <section className="dg" aria-labelledby="dg-h">
        <h3 className="cj-h" id="dg-h">شبكة الأيام</h3>
        <p className="la-muted">أيام التدريب لكل مجموعة: ولّدها بنقرة، وكرّرها لمجموعة أخرى، وعدّل أي يوم بعدها. <button type="button" className="btn-sm ghost" data-testid="dg-open" onClick={() => setOpen(true)}>اعرض شبكة الأيام</button></p>
      </section>
    );
  }
  const base = { cohort_id: c.id, requirement_id: r?.requirement_id };
  return (
    <section className="dg" aria-labelledby="dg-h" data-testid="days-grid">
      <h3 className="cj-h" id="dg-h">شبكة الأيام</h3>
      {!r ? <Spinner /> : !r.success ? (
        <p className="la-err" role="alert">{r.message || 'تعذّرت قراءة الأيام'} <button type="button" className="la-link" onClick={() => setRetry((n) => n + 1)}>أعد المحاولة</button></p>
      ) : !r.ready ? <p className="la-muted" role="note">{r.message}</p>
        : !r.requirements.length ? <p className="la-muted">لا نشاط حضور في برنامج هذه الدفعة بعد. أضفه من البرنامج أولًا.</p>
        : !r.groups.length ? <p className="la-muted">لا مجموعات في هذه الدفعة بعد. أنشئها من «الفريق والمجموعات»، ثم ولّد أيامها هنا.</p>
        : <>
          {r.requirements.length > 1 && (
            <label className="dg-field">نشاط الحضور
              <select value={r.requirement_id || ''} onChange={(e) => setReq(e.target.value)}>
                {r.requirements.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
              </select>
            </label>
          )}
          <p className="la-muted small">{r.cohort.day_counting ? 'العد بالأيام مفعّل: يُطالب كل مشارك بأيام مجموعته، ويُحتسب حضوره مع مجموعة أخرى في اليوم نفسه إن وُجدت سعة أو سجّله المشرف.' : 'العد بالأيام يُفعَّل لهذه الدفعة بأول توليد. حتى ذلك يبقى العد كما هو.'}</p>
          <div className="dg-scroll">
            <table className="dg-table">
              <thead><tr><th scope="col">المجموعة</th>{model.columns.map((k) => <th key={k} scope="col">{k}</th>)}{canWrite && <th scope="col"><span className="sr-only">إجراءات</span></th>}</tr></thead>
              <tbody>
                {model.rows.map((row) => (
                  <tr key={row.group.id} data-testid="dg-row">
                    <th scope="row">{row.group.name}<small>{row.count ? ` ${row.count} أيام` : ' بلا أيام'}</small></th>
                    {model.columns.map((k) => {
                      const d = row.cells[k];
                      const st = cellState(d);
                      return (
                        <td key={k} className={`dg-cell ${st.tone}`}>
                          {d ? (
                            <button type="button" className="dg-cellbtn" disabled={!canWrite} onClick={() => setCell({ ...d, start: localOf(d.starts_at), end: localOf(d.ends_at), goal: d.day_goal_ar || '' })}>
                              <b>{dayWhenAr(d.starts_at)}</b><small>{DAY_MODE_AR[d.mode] || ''} · {st.label}</small>
                              {d.day_goal_ar && <small className="dg-goal">{d.day_goal_ar}</small>}
                            </button>
                          ) : <span className="la-muted small">{st.label}</span>}
                        </td>
                      );
                    })}
                    {canWrite && (
                      <td className="dg-acts">
                        <button type="button" className="btn-sm primary" data-testid="dg-gen" onClick={() => setGen({ group_id: row.group.id, start: nextSunday(), weekdays: [0], count: 3, time: '09:00', hours: 6, mode: 'in_person', capacity: '', title: 'يوم التدريب', goals: '' })}>{row.count ? 'أعد التوليد' : 'ولّد الأيام'}</button>
                        {row.count > 0 && r.groups.length > 1 && (
                          <select aria-label={`كرّر أيام ${row.group.name} لمجموعة`} data-testid="dg-copy" value="" disabled={busy}
                            onChange={(e) => e.target.value && run('admin.days-copy', { ...base, from_group_id: row.group.id, to_group_id: e.target.value, shift_days: 0 })}>
                            <option value="">كرّر لمجموعة</option>
                            {r.groups.filter((g) => g.id !== row.group.id).map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                          </select>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {model.empty && <p className="la-muted">لا أيام بعد. ولّد أيام المجموعة الأولى، ثم «كرّر لمجموعة» لبقية المجموعات.</p>}
        </>}

      {gen && (
        <form className="dg-form" data-testid="dg-form" onSubmit={(e) => { e.preventDefault(); run('admin.days-generate', generatorBody(gen, base)); }}>
          <h4>مولّد الأيام: {r.groups.find((g) => g.id === gen.group_id)?.name}</h4>
          <p className="la-muted small">مقترح تعدّله بعده كما تشاء: يومًا بيوم من الشبكة، أو بإعادة التوليد. ما بدأ أو فيه حضور لا يتغير.</p>
          <div className="dg-grid">
            <label className="dg-field">تاريخ البداية<input type="date" required value={gen.start} onChange={(e) => setGen({ ...gen, start: e.target.value })} /></label>
            <label className="dg-field">عدد الأيام<input type="number" min="1" max="30" required value={gen.count} onChange={(e) => setGen({ ...gen, count: e.target.value })} /></label>
            <label className="dg-field">الوقت<input type="time" required value={gen.time} onChange={(e) => setGen({ ...gen, time: e.target.value })} /></label>
            <label className="dg-field">المدة بالساعات<input type="number" min="0.5" max="12" step="0.5" value={gen.hours} onChange={(e) => setGen({ ...gen, hours: e.target.value })} /></label>
            <label className="dg-field">النمط
              <select value={gen.mode} onChange={(e) => setGen({ ...gen, mode: e.target.value })}>
                <option value="in_person">{DAY_MODE_AR.in_person}</option><option value="online">{DAY_MODE_AR.online}</option>
              </select>
            </label>
            {gen.mode === 'online'
              ? <label className="dg-field">الرابط (اختياري)<input type="url" placeholder="https://" value={gen.join_url || ''} onChange={(e) => setGen({ ...gen, join_url: e.target.value })} /></label>
              : <label className="dg-field">المكان (اختياري)<input value={gen.location_ar || ''} onChange={(e) => setGen({ ...gen, location_ar: e.target.value })} /></label>}
            <label className="dg-field">السعة (اختياري)<input type="number" min="1" max="10000" value={gen.capacity} onChange={(e) => setGen({ ...gen, capacity: e.target.value })} /></label>
            <label className="dg-field">المدرب (اختياري)
              <select value={gen.expert_id || ''} onChange={(e) => setGen({ ...gen, expert_id: e.target.value })}>
                <option value="">بلا مدرب مسمى</option>
                {r.trainers.map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
              </select>
            </label>
            <label className="dg-field">عنوان اليوم<input value={gen.title} onChange={(e) => setGen({ ...gen, title: e.target.value })} /></label>
          </div>
          <fieldset className="dg-week"><legend>أيام الأسبوع</legend>
            {WEEKDAYS_AR.map((w, i) => (
              <label key={w}><input type="checkbox" checked={gen.weekdays.includes(i)} onChange={(e) => setGen({ ...gen, weekdays: e.target.checked ? [...gen.weekdays, i] : gen.weekdays.filter((x) => x !== i) })} /> {w}</label>
            ))}
          </fieldset>
          <label className="dg-field wide">هدف كل يوم (سطر لكل يوم، اختياري)<textarea rows={3} value={gen.goals} onChange={(e) => setGen({ ...gen, goals: e.target.value })} /></label>
          <div className="la-row">
            <button type="button" className="btn-sm ghost" onClick={() => setGen(null)}>ألغِ</button>
            <button type="submit" className="btn-sm primary" disabled={busy}>عاين واحفظ</button>
          </div>
        </form>
      )}

      {cell && (
        <form className="dg-form" data-testid="dg-cell-form" onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const out = await L('admin.days-edit', { id: cell.id, starts_at: fromLocal(cell.start), ends_at: fromLocal(cell.end), day_goal_ar: cell.goal });
          setBusy(false);
          if (!out?.success) return toast(out?.message || 'تعذّر الحفظ');
          toast('حُفظ اليوم'); setCell(null); reload();
          return null;
        }}>
          <h4>{cell.day_key}: {cell.title_ar}</h4>
          <div className="dg-grid">
            <label className="dg-field">يبدأ<input type="datetime-local" required value={cell.start} onChange={(e) => setCell({ ...cell, start: e.target.value })} /></label>
            <label className="dg-field">ينتهي<input type="datetime-local" required value={cell.end} onChange={(e) => setCell({ ...cell, end: e.target.value })} /></label>
            <label className="dg-field wide">هدف اليوم<input value={cell.goal} maxLength={300} onChange={(e) => setCell({ ...cell, goal: e.target.value })} /></label>
          </div>
          <div className="la-row">
            <button type="button" className="btn-sm ghost" onClick={() => setCell(null)}>أغلق</button>
            <button type="button" className="btn-sm ghost" disabled={busy} onClick={async () => {
              const off = cell.active !== false;
              if (off && !(await confirm(`يُلغى ${cell.day_key} لهذه المجموعة: يختفي من رحلتهم، ويبقى ما سُجّل فيه من حضور. يُعاد بنقرة.`, { ok: 'ألغِ اليوم', danger: true }))) return;
              const out = await L('admin.days-edit', { id: cell.id, active: !off });
              if (!out?.success) return toast(out?.message || 'تعذّر الحفظ');
              toast(off ? 'أُلغي اليوم' : 'أُعيد اليوم'); setCell(null); reload();
            }}>{cell.active === false ? 'أعد اليوم' : 'ألغِ اليوم'}</button>
            <button type="submit" className="btn-sm primary" disabled={busy}>احفظ</button>
          </div>
        </form>
      )}
    </section>
  );
}
