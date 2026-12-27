// ════════════════════════════════════════════════════════════════
// شبكة الأيام (باني الرحلة v4، المرحلة 1 «الندوة»): في تبويب «الرحلة» بملف الدفعة
// ════════════════════════════════════════════════════════════════
// المجموعات صفوف والأيام أعمدة. مولّد واحد لمجموعة (البداية، أيام الأسبوع، العدد، النمط، المدرب، السعة، الرابط، هدف لكل يوم)،
// و«كرّر لمجموعة»، وتحرير اليوم (نقل موعده، هدفه، إلغاؤه وإعادته). لا حذف من هنا: اليوم يُلغى ويبقى حضوره.
// المولّد مقترح: يُعاد تشغيله بأي مدخلات، فما لم يبدأ يُنقل، وما بدأ أو فيه حضور يبقى، والزائد يُلغى. المعاينة قبل كل حفظ.
// نقل اليوم وإلغاؤه (المرحلة د): معاينة من يتأثر وما يتعارض، واختيار البريد، وسبب المضي رغم التعارض يُسجَّل.
// البيانات: admin.days-grid للقراءة، وadmin.days-generate وadmin.days-copy وadmin.days-edit للكتابة (nadwa-days.ts).
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { L } from '../leaders.js';
import { Spinner, useUI } from '../ui.jsx';
import { cellState, DAY_MODE_AR, daysAr, dayWhenAr, generatorBody, generatorFromDays, gridModel, mailAsk, mailDoneAr, previewLines, WEEKDAYS_AR } from '../days-grid.js';
import '../days-grid.css';

const localOf = (iso) => (iso ? new Date(Date.parse(iso) + 3 * 36e5).toISOString().slice(0, 16) : '');
const fromLocal = (v) => (v ? new Date(`${v}:00+03:00`).toISOString() : '');

export default function DaysGrid({ c, canWrite = false, onChanged = () => {} }) {
  const { toast, confirm, prompt } = useUI();
  const [open, setOpen] = useState(false);
  const [r, setR] = useState(null);
  const [retry, setRetry] = useState(0);
  const [req, setReq] = useState('');
  const [gen, setGen] = useState(null);
  const [cell, setCell] = useState(null);
  const [busy, setBusy] = useState(false);
  const [copyTo, setCopyTo] = useState(null);
  const formH = useRef(null);
  // النموذج يفتح تحت الشبكة: ينتقل التركيز إلى عنوانه فيصله قارئ الشاشة والجوال
  useEffect(() => { if (gen || cell || copyTo) formH.current?.focus(); }, [gen?.group_id, cell?.id, copyTo?.to]);

  useEffect(() => {
    if (!open) return undefined;
    let live = true;
    L('admin.days-grid', { cohort_id: c.id, ...(req ? { requirement_id: req } : {}) }).then((x) => { if (live) setR(x || { success: false }); });
    return () => { live = false; };
  }, [open, c.id, req, retry]);
  const model = useMemo(() => gridModel(r), [r]);
  const reload = () => { setRetry((n) => n + 1); onChanged(); };

  // التعارض بعد التأكيد: سبب المضي يُكتب في السجل، وبلا سبب لا حفظ
  const overrideOf = async (pv) => {
    if (!pv?.conflicts?.length) return {};
    const why = await prompt('يتعارض الموعد مع جلسة أخرى أو أيام محجوبة. اكتب سببًا للمضي من 3 أحرف فأكثر، يُحفظ في السجل', '');
    if (why == null) return 'cancelled';
    return why.trim().length >= 3 ? { override_reason: why.trim() } : null;
  };
  // معاينة ثم تأكيد ثم حفظ، لكل كتابة بالمولد أو بالتكرار
  const run = async (action, body) => {
    setBusy(true);
    const pv = await L(action, { ...body, preview: true });
    setBusy(false);
    if (!pv?.success) return toast(pv?.message || 'تعذّرت المعاينة', 'error');
    const yes = await confirm(`سيحدث: ${pv.summary}.`, { ok: 'احفظ', lines: ['ما بدأ أو فيه حضور يبقى كما هو، ولا يُحذف يوم أبدًا.', ...previewLines({ conflicts: pv.conflicts })] });
    if (!yes) return null;
    const over = await overrideOf(pv);
    if (over === 'cancelled') return null;
    if (!over) return toast('لم يُحفظ: سبب المضي من 3 أحرف فأكثر', 'error');
    setBusy(true);
    const out = await L(action, { ...body, ...over });
    setBusy(false);
    if (!out?.success) return toast(out?.message || 'تعذّر الحفظ', 'error');
    toast(`حُفظ: ${out.summary}`);
    setGen(null);
    setCopyTo(null);
    reload();
    return out;
  };

  // نقل اليوم أو إلغاؤه أو إعادته أو تحريره: معاينة من الخادم (من يتأثر وما يتعارض)، ثم تأكيد باختيار البريد، ثم الحفظ
  const commitDay = async (body) => {
    setBusy(true);
    const pv = await L('admin.days-edit', { ...body, preview: true });
    setBusy(false);
    if (!pv?.success) return toast(pv?.message || 'تعذّرت المعاينة', 'error');
    let mail = 'send';
    if (pv.kind && pv.kind !== 'edit') {
      const q = pv.kind === 'cancel' ? `يُلغى ${cell.day_key} لهذه المجموعة: يختفي موعده من رحلتهم وتقويمهم، ويبقى ما سُجّل فيه من حضور. يُعاد بنقرة.`
        : pv.kind === 'restore' ? `يُعاد ${cell.day_key} لهذه المجموعة.` : `يُنقل ${cell.day_key} إلى ${dayWhenAr(body.starts_at || cell.starts_at)}، بمفتاحه وما سُجّل فيه.`;
      const ask = mailAsk(pv);
      const res = await confirm(q, { ok: pv.kind === 'cancel' ? 'ألغِ اليوم' : pv.kind === 'restore' ? 'أعد اليوم' : 'انقل', danger: pv.kind === 'cancel', lines: previewLines(pv),
        ...(ask ? { check: { label: 'أبلغ المتأثرين بالبريد', help: 'بلا بريد: لا يصلهم شيء، ويبقى الموعد القديم في تقاويمهم', checked: true } } : {}) });
      if (!res) return null;
      if (ask && !res.checked) mail = 'silent';
    } else if (pv.conflicts?.length && !(await confirm('الموعد يتعارض مع جلسة أخرى أو أيام محجوبة.', { ok: 'تابع', lines: previewLines(pv) }))) return null;
    const over = await overrideOf(pv);
    if (over === 'cancelled') return null;
    if (!over) return toast('لم يُحفظ: سبب المضي من 3 أحرف فأكثر', 'error');
    setBusy(true);
    const out = await L('admin.days-edit', { ...body, mail, ...over });
    setBusy(false);
    if (!out?.success) return toast(out?.message || 'تعذّر الحفظ', 'error');
    const said = mailDoneAr(out.mail);
    toast(`${out.kind === 'cancel' ? 'أُلغي اليوم' : out.kind === 'restore' ? 'أُعيد اليوم' : out.kind === 'move' ? 'نُقل اليوم' : 'حُفظ اليوم'}${said ? `. ${said}` : ''}`);
    setCell(null); reload();
    return out;
  };

  if (!open) {
    return (
      <section className="dg" aria-labelledby="dg-h">
        <h2 id="dg-h">أيام كل مجموعة</h2>
        <p className="stg-m">{canWrite ? 'ولّد أيام المجموعة أو كرّرها لغيرها.' : 'مواعيد أيام التدريب لكل مجموعة.'}</p>
        <button type="button" className="stg-act" data-testid="dg-open" onClick={() => setOpen(true)}>اعرض شبكة الأيام</button>
      </section>
    );
  }
  const base = { cohort_id: c.id, requirement_id: r?.requirement_id };
  return (
    <section className="dg is-open" aria-labelledby="dg-h" data-testid="days-grid">
      <div className="stg-h"><h2 id="dg-h">شبكة الأيام</h2><button type="button" className="stg-act quiet" onClick={() => { setOpen(false); setGen(null); setCell(null); setCopyTo(null); }}>أخفِ شبكة الأيام</button></div>
      {!r ? <Spinner /> : !r.success ? (
        <p className="load-err" role="alert">{r.message || 'تعذّرت قراءة الأيام'}. <button type="button" className="btn-sm" onClick={() => setRetry((n) => n + 1)}>أعد المحاولة</button></p>
      ) : !r.ready ? <p className="stg-m" role="note">{r.message}</p>
        : !r.requirements.length ? <p className="stg-m">لا نشاط حضور في برنامج هذه الدفعة بعد. أضفه من البرنامج أولًا.</p>
        : !r.groups.length ? <p className="stg-m">لا مجموعات في هذه الدفعة بعد. أنشئها من «الفريق والمجموعات»، ثم ولّد أيامها هنا.</p>
        : <>
          {r.requirements.length > 1 && (
            <label className="dg-field">نشاط الحضور
              <select value={r.requirement_id || ''} onChange={(e) => setReq(e.target.value)}>
                {r.requirements.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
              </select>
            </label>
          )}
          <p className="stg-m">{r.by_day ? 'العد بالأيام مفعّل: يُطالب كل مشارك بأيام مجموعته، ويُحتسب حضوره مع مجموعة أخرى في اليوم نفسه إن وُجدت سعة أو سجّله المشرف.' : 'العد بالأيام يعمل لهذا النشاط متى وُجدت فيه أيام. حتى ذلك يبقى العد كما هو.'}</p>
          <div className="dg-scroll">
            <table className="dg-table">
              <thead><tr><th scope="col">المجموعة</th>{model.columns.map((k) => <th key={k} scope="col">{k}</th>)}{canWrite && <th scope="col"><span className="sr-only">إجراءات</span></th>}</tr></thead>
              <tbody>
                {model.rows.map((row) => (
                  <tr key={row.group.id} data-testid="dg-row">
                    <th scope="row">{row.group.name}<small>{row.count ? ` ${daysAr(row.count)}` : ' بلا أيام'}</small></th>
                    {model.columns.map((k) => {
                      const d = row.cells[k];
                      const st = cellState(d);
                      return (
                        <td key={k} data-day={k} className={`dg-cell ${st.tone}`}>
                          {d ? (() => {
                            const inner = <><b>{dayWhenAr(d.starts_at)}</b><small>{[DAY_MODE_AR[d.mode], st.label].filter(Boolean).join('، ')}</small>
                              {d.day_goal_ar && <small className="dg-goal">{d.day_goal_ar}</small>}</>;
                            // بلا صلاحية كتابة: نص مقروء لا زر معطل، فيصله لوح المفاتيح وقارئ الشاشة
                            return canWrite ? (
                              <button type="button" className="dg-cellbtn" onClick={() => { setGen(null); setCopyTo(null); setCell({ ...d, start: localOf(d.starts_at), end: localOf(d.ends_at), goal: d.day_goal_ar || '', title: d.title_ar || '', capacity: d.capacity == null ? '' : String(d.capacity), join_url: d.join_url || '', location_ar: d.location_ar || '', expert_id: d.expert_id || '' }); }}>{inner}</button>
                            ) : <div className="dg-cellbtn">{inner}</div>;
                          })() : <span className="stg-m">{st.label}</span>}
                        </td>
                      );
                    })}
                    {canWrite && (
                      <td><div className="dg-acts">
                        <button type="button" className="stg-act" data-testid="dg-gen" onClick={() => { setCell(null); setCopyTo(null); setGen(generatorFromDays(row.group.id, r.days)); }}>{row.count ? 'أعد التوليد' : 'ولّد الأيام'}</button>
                        {row.count > 0 && (
                          <button type="button" className="stg-act quiet" data-testid="dg-add" disabled={busy} onClick={() => run('admin.days-add', { ...base, group_id: row.group.id })}>أضف يومًا</button>
                        )}
                        {row.count > 0 && r.groups.length > 1 && (
                          <select aria-label={`كرّر أيام ${row.group.name} لمجموعة`} data-testid="dg-copy" value="" disabled={busy}
                            onChange={(e) => { if (e.target.value) { setGen(null); setCell(null); setCopyTo({ from: row.group.id, to: e.target.value, shift: '7' }); } }}>
                            <option value="">كرّر لمجموعة</option>
                            {r.groups.filter((g) => g.id !== row.group.id).map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                          </select>
                        )}
                      </div></td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {model.empty && <p className="stg-m">لا أيام بعد. ولّد أيام المجموعة الأولى، ثم «كرّر لمجموعة» لبقية المجموعات.</p>}
        </>}

      {copyTo && (
        <form className="dg-form" data-testid="dg-copy-form" onSubmit={(e) => { e.preventDefault(); run('admin.days-copy', { ...base, from_group_id: copyTo.from, to_group_id: copyTo.to, shift_days: Number(copyTo.shift) || 0 }); }}>
          <h3 ref={formH} tabIndex={-1}>كرّر أيام {r.groups.find((g) => g.id === copyTo.from)?.name} إلى {r.groups.find((g) => g.id === copyTo.to)?.name}</h3>
          <p className="stg-m">الأيام نفسها بمفاتيحها وأهدافها. الإزاحة تنقل مواعيدها بعدد أيام، فلا تلتقي مجموعتان في القاعة نفسها في اليوم نفسه.</p>
          <div className="dg-grid">
            <label className="dg-field">إزاحة بالأيام<input type="number" min="-365" max="365" step="1" value={copyTo.shift} onChange={(e) => setCopyTo({ ...copyTo, shift: e.target.value })} /></label>
          </div>
          <div className="dg-foot">
            <button type="button" className="stg-act quiet" onClick={() => setCopyTo(null)}>ألغِ</button>
            <button type="submit" className="stg-do" disabled={busy}>عاين واحفظ</button>
          </div>
        </form>
      )}

      {gen && (
        <form className="dg-form" data-testid="dg-form" onSubmit={(e) => { e.preventDefault(); run('admin.days-generate', generatorBody(gen, base)); }}>
          <h3 ref={formH} tabIndex={-1}>مولّد الأيام: {r.groups.find((g) => g.id === gen.group_id)?.name}</h3>
          <p className="stg-m">مقترح تعدّله بعده كما تشاء: يومًا بيوم من الشبكة، أو بإعادة التوليد. ما بدأ أو فيه حضور لا يتغير.</p>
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
          <div className="dg-foot">
            <button type="button" className="stg-act quiet" onClick={() => setGen(null)}>ألغِ</button>
            <button type="submit" className="stg-do" disabled={busy}>عاين واحفظ</button>
          </div>
        </form>
      )}

      {cell && (
        <form className="dg-form" data-testid="dg-cell-form" onSubmit={async (e) => {
          e.preventDefault();
          const body = { id: cell.id, cohort_id: c.id, day_goal_ar: cell.goal, title_ar: cell.title, mode: cell.mode, join_url: cell.join_url, location_ar: cell.location_ar, capacity: cell.capacity, expert_id: cell.expert_id };
          // يوم بلا موعد يُحفظ هدفه ونمطه بلا موعد: يُرسل الموعد إن مُلئ وحده
          if (cell.start || cell.end) Object.assign(body, { starts_at: fromLocal(cell.start), ends_at: fromLocal(cell.end) });
          await commitDay(body);
          return null;
        }}>
          <h3 ref={formH} tabIndex={-1}>{cell.day_key}: {cell.title_ar}</h3>
          {(cell.attended > 0 || (cell.starts_at && Date.parse(cell.starts_at) <= Date.now())) && <p className="stg-m" role="note">بدأ هذا اليوم أو فيه حضور: يُعدَّل هدفه وعنوانه ومدربه، ولا يُنقل ولا يُلغى.</p>}
          <div className="dg-grid">
            <label className="dg-field">يبدأ<input type="datetime-local" required={!!(cell.starts_at || cell.end)} value={cell.start} onChange={(e) => setCell({ ...cell, start: e.target.value })} /></label>
            <label className="dg-field">ينتهي<input type="datetime-local" required={!!(cell.starts_at || cell.start)} value={cell.end} onChange={(e) => setCell({ ...cell, end: e.target.value })} /></label>
            <label className="dg-field">عنوان اليوم<input required maxLength={160} value={cell.title} onChange={(e) => setCell({ ...cell, title: e.target.value })} /></label>
            <label className="dg-field">النمط
              <select value={cell.mode === 'online' ? 'online' : 'in_person'} onChange={(e) => setCell({ ...cell, mode: e.target.value })}>
                <option value="in_person">{DAY_MODE_AR.in_person}</option><option value="online">{DAY_MODE_AR.online}</option>
              </select>
            </label>
            {cell.mode === 'online'
              ? <label className="dg-field">الرابط (اختياري)<input type="url" placeholder="https://" value={cell.join_url} onChange={(e) => setCell({ ...cell, join_url: e.target.value })} /></label>
              : <label className="dg-field">المكان (اختياري)<input value={cell.location_ar} onChange={(e) => setCell({ ...cell, location_ar: e.target.value })} /></label>}
            <label className="dg-field">السعة (اختياري)<input type="number" min="1" max="10000" value={cell.capacity} onChange={(e) => setCell({ ...cell, capacity: e.target.value })} /></label>
            <label className="dg-field">المدرب (اختياري)
              <select value={cell.expert_id} onChange={(e) => setCell({ ...cell, expert_id: e.target.value })}>
                <option value="">بلا مدرب مسمى</option>
                {r.trainers.map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
              </select>
            </label>
            <label className="dg-field wide">هدف اليوم<input value={cell.goal} maxLength={300} onChange={(e) => setCell({ ...cell, goal: e.target.value })} /></label>
          </div>
          <div className="dg-foot">
            <button type="button" className="stg-act quiet" onClick={() => setCell(null)}>أغلق</button>
            <button type="button" className="stg-act quiet" data-testid="dg-cancel-day" disabled={busy} onClick={() => commitDay({ id: cell.id, cohort_id: c.id, active: cell.active === false })}>{cell.active === false ? 'أعد اليوم' : 'ألغِ اليوم'}</button>
            <button type="submit" className="stg-do" disabled={busy}>{cell.start !== localOf(cell.starts_at) || cell.end !== localOf(cell.ends_at) ? 'انقل' : 'احفظ'}</button>
          </div>
        </form>
      )}
    </section>
  );
}
