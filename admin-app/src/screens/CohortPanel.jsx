// ════════════════════════════════════════════════════════════════
// لجنة التحكيم في الدفعة (التصور 2026-12-06، المرحلة الثانية): تبويب في «الفريق والمجموعات» (CohortTeam.jsx)
// ════════════════════════════════════════════════════════════════
// سطر الحالة، والإعدادات الأربعة وملاحظة الدفعة (والثابت تحت «متقدم» مطويًا)، وإعلان الدعوة، والأعضاء بالمتطوعين وقائمة
// الانتظار وقبولهم ورفضهم، والترشيح من فريق الدفعة، والرئيس، ورقابة «مسند/مسلَّم/متأخر/لم يُفتح» وعدالة الحمل، والتوزيع الآلي
// بمعاينة أولًا، وتصدير CSV. كل منطق في الخادم (panel-admin.ts) ومن مصدر واحد (panel-admin.js).
import React, { useCallback, useEffect, useState } from 'react';
import { L, dateOnly } from '../leaders.js';
import ExportButton from '../ExportButton.jsx';
import TableWrap from '../TableWrap.jsx';
import { Empty, Spinner, useUI } from '../ui.jsx';
import { MEMBER_STATUS_AR, PANEL_STATE_AR } from '../../../supabase/functions/leaders-api/panel-admin.js';
import { PANEL_DEFAULTS } from '../../../supabase/functions/leaders-api/panel.js';

const CALL_AR = { open: 'الدعوة مفتوحة', full: 'المقاعد ممتلئة', closed: 'الدعوة مغلقة' };

// تصدير الإسنادات بالزر الموحد (لا CSV في اللوحة): الصفوف تُجلب عند الطلب وحده، فلا يُسجَّل تصدير بمجرد الفتح
const EXPORT_COLS = [
  { key: 'participant', label: 'المشارك', width: 26, get: (x) => x.participant }, { key: 'expert', label: 'المحكّم', width: 22, get: (x) => x.expert },
  { key: 'status', label: 'الحالة', width: 12, get: (x) => x.status }, { key: 'assigned_at', label: 'أُسند', width: 14, get: (x) => dateOnly(x.assigned_at) },
  { key: 'opened_at', label: 'فُتح', width: 14, get: (x) => dateOnly(x.opened_at) }, { key: 'due_date', label: 'الاستحقاق', width: 14, get: (x) => dateOnly(x.due_date) },
  { key: 'score', label: 'الدرجة', width: 10, get: (x) => x.score },
];

export default function CohortPanel({ cohort, canWrite = true, onChanged = () => {} }) {
  const { toast, confirm } = useUI();
  const [d, setD] = useState(null);
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState('');
  const [plan, setPlan] = useState(null);
  const [pick, setPick] = useState('');
  const [ex, setEx] = useState(null);
  const load = useCallback(async () => {
    const r = await L('admin.panel-get', { cohort_id: cohort.id });
    if (!r.success) { setD({ error: r.message }); return; }
    setD(r);
    setForm({ seats: r.settings.seats, per_initiative: r.settings.per_initiative, review_days: r.settings.review_days, brief_note: r.settings.brief_note || '' });
  }, [cohort.id]);
  useEffect(() => { load(); }, [load]);
  const run = async (key, action, body, done) => {
    if (busy) return;
    setBusy(key);
    const r = await L(action, { cohort_id: cohort.id, ...body });
    setBusy('');
    if (!r.success) { toast(r.message, 'error'); return null; }
    if (done) toast(done);
    onChanged();
    await load();
    return r;
  };
  if (!d) return <Spinner />;
  if (d.error) return <Empty title={d.error} compact />;
  const s = d.settings;
  const toggle = async () => {
    const off = s.enabled;
    if (!(await confirm(off
      ? 'تُطفأ اللجنة: يُلغى الإسناد المفتوح، وما سُلّم تُجمَّع نتيجته، وما لم يُسلَّم فيه شيء يعود إلى المقرّر الواحد. ما سُجّل يبقى. متابعة؟'
      : 'تُفعَّل لجنة التحكيم في هذه الدفعة. لا يتغير شيء قبل قبول أعضاء وإسناد مبادرات. متابعة؟', { ok: off ? 'أطفئ اللجنة' : 'فعّل اللجنة', danger: off }))) return;
    run('toggle', 'admin.panel-set', { enabled: !off }, off ? 'أُطفئت اللجنة' : 'فُعّلت اللجنة');
  };
  const save = (e) => {
    e.preventDefault();
    run('save', 'admin.panel-set', { seats: Number(form.seats), per_initiative: Number(form.per_initiative), review_days: Number(form.review_days), brief_note: form.brief_note }, 'حُفظت الإعدادات');
  };
  // member_action لا action: اسم الطلب نفسه حقل action (leaders.js) فيحل محله
  const member = async (action, m) => {
    const ask = { decline: 'يُرفض تطوعه.', remove: 'يُزال من اللجنة، ويعود ما أُسند إليه ولم يسلّمه إلى المجمع، وما سلّمه يبقى.' }[action];
    if (ask && !(await confirm(`${ask} متابعة؟`, { danger: true, ok: action === 'remove' ? 'أزله من اللجنة' : 'ارفض التطوع' }))) return;
    run(`${action}:${m}`, 'admin.panel-member', { member_action: action, expert_id: m }, 'تم');
  };
  const dry = async () => {
    const r = await run('dry', 'admin.panel-assign', { mode: 'auto', dry_run: true });
    if (r) setPlan(r);
  };
  const apply = async () => {
    if (!(await confirm(`يُسند ${plan.plan.length} تحكيمًا كما في المعاينة، ويصل كل محكّم ما أُسند إليه. متابعة؟`, { ok: 'وزّع' }))) return;
    const r = await run('apply', 'admin.panel-assign', { mode: 'auto', dry_run: false, expect_plan: plan.plan.map((p) => ({ version_id: p.version_id, expert_id: p.expert_id })) }, null);
    if (r) { toast(`أُسند ${r.assigned}${r.failed?.length ? `، وتعذّر ${r.failed.length}` : ''}`); setPlan(null); }
  };
  const prepare = async () => {
    const r = await L('admin.panel-export', { cohort_id: cohort.id });
    if (!r.success) return toast(r.message, 'error');
    setEx(r.rows);
  };
  return (
    <div className="stack" data-testid="cohort-panel" data-enabled={s.enabled ? '1' : '0'}>
      <p data-testid="panel-line"><b>لجنة التحكيم:</b> {d.line}</p>
      {Object.keys(d.states || {}).length > 0 && (
        <p className="la-muted small" data-testid="panel-states">{Object.entries(d.states).map(([k, n]) => `${PANEL_STATE_AR[k] || k}: ${n}`).join(' · ')}</p>
      )}
      {canWrite && <div className="la-row"><button type="button" className={`btn-sm ${s.enabled ? 'ghost' : 'primary'}`} disabled={!!busy} onClick={toggle}>{s.enabled ? 'أطفئ اللجنة' : 'فعّل اللجنة'}</button></div>}
      {s.enabled && form && (
        <form className="stack" onSubmit={save} data-testid="panel-settings">
          <div className="la-row">
            <label>مقاعد المجمع <input className="la-input" type="number" min={1} max={6} value={form.seats} disabled={!canWrite} onChange={(e) => setForm({ ...form, seats: e.target.value })} /></label>
            <label>المحكّمون لكل مبادرة <input className="la-input" type="number" min={1} max={6} value={form.per_initiative} disabled={!canWrite} onChange={(e) => setForm({ ...form, per_initiative: e.target.value })} /></label>
            <label>مهلة كل مبادرة (أيام) <input className="la-input" type="number" min={1} max={60} value={form.review_days} disabled={!canWrite} onChange={(e) => setForm({ ...form, review_days: e.target.value })} /></label>
          </div>
          {d.warnings?.includes('per_initiative_over_seats') && <p className="small" role="status">تنبيه: المحكّمون لكل مبادرة أكثر من المقاعد، فتُسند كل مبادرة لمن هو موجود.</p>}
          <label>ملاحظة الدفعة في الموجز <textarea className="la-input" rows={2} maxLength={2000} value={form.brief_note} disabled={!canWrite} onChange={(e) => setForm({ ...form, brief_note: e.target.value })} /></label>
          <details className="small la-muted"><summary>متقدم</summary>
            النصاب 1 · التجميع بالمتوسط · مهلة إضافية {PANEL_DEFAULTS.grace_days} يومان · عتبة التباين {PANEL_DEFAULTS.spread_threshold} من 100 · طاقة المحكّم المشتقة الآن {d.capacity}
          </details>
          {canWrite && <div className="la-row"><button type="submit" className="btn-sm" disabled={!!busy}>{busy === 'save' ? 'لحظة…' : 'احفظ الإعدادات'}</button></div>}
        </form>
      )}
      {s.enabled && (
        <section className="stack" aria-label="الدعوة">
          <p className="small">{CALL_AR[d.call]} · بقي {d.seats_left} من {s.seats} مقاعد{s.call_announced_at ? ` · أُعلنت ${String(s.call_announced_at).slice(0, 10)}` : ''}</p>
          {canWrite && (
            <div className="la-row">
              <button type="button" className="btn-sm" data-testid="panel-call" disabled={!!busy || !d.call_allowed} title={d.call_allowed ? '' : 'أُعلنت اليوم'}
                onClick={() => run('call', 'admin.panel-call', {}, 'أُعلنت الدعوة لفريق الدفعة')}>{d.call_allowed ? 'أعلن الدعوة' : 'أُعلنت اليوم'}</button>
              {d.pool?.length > 0 && (
                <>
                  <select className="la-input" aria-label="رشّح خبيرًا من فريق الدفعة" value={pick} onChange={(e) => setPick(e.target.value)}>
                    <option value="">رشّح خبيرًا من فريق الدفعة…</option>
                    {d.pool.map((e) => <option key={e.id} value={e.id}>{e.full_name}</option>)}
                  </select>
                  <button type="button" className="btn-sm ghost" disabled={!pick || !!busy} onClick={() => { run('invite', 'admin.panel-member', { member_action: 'invite', expert_id: pick }, 'رُشّح الخبير'); setPick(''); }}>رشّح</button>
                </>
              )}
            </div>
          )}
        </section>
      )}
      {d.members.length > 0 && (
        <TableWrap><table className="la-table" data-testid="panel-members">
          <thead><tr><th>الخبير</th><th>الحالة</th><th>مسند</th><th>مسلَّم</th><th>متأخر</th><th>لم يُفتح</th><th /></tr></thead>
          <tbody>{d.members.map((m) => (
            <tr key={m.expert_id}>
              <td>{m.expert?.full_name || '—'}{m.chair ? ' (رئيس اللجنة)' : ''}</td>
              <td>{m.waiting ? MEMBER_STATUS_AR.waiting : MEMBER_STATUS_AR[m.status] || m.status}</td>
              <td>{m.assigned}</td><td>{m.submitted}</td><td>{m.late}</td><td>{m.unopened}</td>
              <td>{canWrite && (
                <span className="la-row">
                  {['volunteered', 'invited'].includes(m.status) && <button type="button" className="btn-sm" disabled={!!busy || d.seats_left < 1} onClick={() => member('accept', m.expert_id)}>اقبل</button>}
                  {m.status === 'volunteered' && <button type="button" className="btn-sm ghost" disabled={!!busy} onClick={() => member('decline', m.expert_id)}>ارفض</button>}
                  {m.status === 'accepted' && !m.chair && <button type="button" className="btn-sm ghost" disabled={!!busy} onClick={() => member('chair', m.expert_id)}>اجعله الرئيس</button>}
                  {m.status === 'accepted' && <button type="button" className="btn-sm ghost" disabled={!!busy} onClick={() => member('remove', m.expert_id)}>أزل</button>}
                </span>
              )}</td>
            </tr>
          ))}</tbody>
        </table></TableWrap>
      )}
      {d.accepted > 0 && <p className="la-muted small" data-testid="panel-load">عدالة الحمل: أعلى {d.load.max} · أدنى {d.load.min} · الطاقة المشتقة {d.capacity}</p>}
      {s.enabled && canWrite && (
        <div className="la-row">
          <button type="button" className="btn-sm" data-testid="panel-dry" disabled={!!busy || d.accepted < 1} onClick={dry}>{busy === 'dry' ? 'لحظة…' : 'وزّع آليًا (معاينة)'}</button>
          {ex ? <ExportButton scope="panel" meta={{ kind: 'PNL', title: `لجنة التحكيم: ${cohort.name}`, sheet: 'الإسنادات', file: 'Panel' }} columns={EXPORT_COLS} contact={false} all={ex} noun="إسناد" />
            : <button type="button" className="btn-sm ghost" disabled={!!busy} onClick={prepare}>حضّر التصدير</button>}
        </div>
      )}
      {plan && (
        <section className="stack" data-testid="panel-plan" aria-label="معاينة التوزيع">
          <p className="small">معاينة: {plan.plan.length} إسنادًا على {plan.docs} مبادرة{plan.short ? ` · ${plan.short} تنقصها محكّمون فتُقيَّم بمن هو موجود` : ''}</p>
          {plan.plan.length > 0 && <ul className="small">{plan.plan.slice(0, 50).map((p) => <li key={`${p.version_id}:${p.expert_id}`}>{p.participant} ← {p.expert}</li>)}</ul>}
          <div className="la-row">
            {plan.plan.length > 0 && <button type="button" className="btn-sm primary" disabled={!!busy} onClick={apply}>{busy === 'apply' ? 'لحظة…' : 'طبّق التوزيع'}</button>}
            <button type="button" className="btn-sm ghost" onClick={() => setPlan(null)}>إلغاء</button>
          </div>
        </section>
      )}
    </div>
  );
}
