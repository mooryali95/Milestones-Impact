// ════════════════════════════════════════════════════════════════
// تقييم 360 في اللوحة: حالة الدورات ونسب الاستجابة بلا نتيجة فرد، وإغلاق نافذة مبكرًا
// ════════════════════════════════════════════════════════════════
// (تصور 2026-11-11، اعتمده المالك) للتطوير وحده. الحدود والمهل من «الإعدادات العامة» (المجموعة feedback360).
// الأعداد من groupCounts نفسها التي يرى بها المشارك والمستشار (feedback360.js).
import React, { useCallback, useEffect, useState } from 'react';
import { date, L } from '../leaders.js';
import { LoadError, Spinner, useEscape, useUI } from '../ui.jsx';
import { readQuery, writeQuery } from '../route.js';
import { Report360Panel } from '../../../src/lib/Report360.jsx';
import { CYCLE_STATUS_AR } from '../../../supabase/functions/leaders-api/feedback360.js';
import { DECIDER_AR, FEEDBACK_GROUP_AR, FEEDBACK_OPEN_AR } from '../../../supabase/functions/leaders-api/labels.js';
import TableWrap from '../TableWrap.jsx';

// الحالة المرشَّحة من العنوان، فتبقى بعد التحديث والرجوع والمشاركة
const statusOfQuery = () => { const s = new URLSearchParams(readQuery()).get('status') || ''; return Object.hasOwn(CYCLE_STATUS_AR, s) ? s : ''; };
const WAVE_AR = { t1: 'الأولى', t2: 'الثانية' };
const countsAr = (c) => Object.entries(c || {}).filter(([, x]) => x.invited).map(([g, x]) => `${FEEDBACK_GROUP_AR[g]} ${x.submitted}/${x.invited}`).join(' · ') || '—';

// تقرير فرد للدعم الفني: يُحمَّل عند الطلب فيُسجَّل كل فتح على الخادم (admin.f360-report)، ومعه الملاحظات
// بمعرّف صاحبها لا اسمه لحجب ما يكشفه أو يسيء. التركيز وحبسه من useModalFocus (ui.jsx)، وEsc من useEscape
function ReportDialog({ c, onClose }) {
  const { toast } = useUI();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(() => L('admin.f360-report', { cycle_id: c.id }).then((r) => (r.success ? setData(r) : setError(r.message))), [c.id]);
  useEffect(() => { load(); }, [load]);
  useEscape(onClose);
  const hide = async (n) => {
    const r = await L('admin.f360-comment', { rater_id: n.rater_id, hidden: !n.hidden });
    toast(r.success ? (r.hidden ? 'حُجبت الملاحظة' : 'أُظهرت الملاحظة') : r.message, !r.success && 'error');
    if (r.success) load();
  };
  return (
    <Report360Panel title={`تقرير 360 · ${c.participant}`} data={data} error={error} onClose={onClose}>
      {data?.notes?.length > 0 && (
        <section className="la-card" aria-label="مراجعة الملاحظات" style={{ marginTop: 16 }}>
          <h3>مراجعة الملاحظات</h3>
          <p className="la-muted">احجب ملاحظة تكشف صاحبها أو تسيء. الحجب يُسجَّل، ويسري على ما يراه المشارك والمستشار.</p>
          {data.notes.map((n, i) => (
            <div key={n.rater_id} className="la-row between">
              <div>{Object.entries(n.open).map(([k, t]) => <p key={k}><small className="la-muted">{FEEDBACK_OPEN_AR[k]}</small> {t}</p>)}</div>
              <button type="button" className="btn-sm ghost" aria-label={`${n.hidden ? 'أظهر' : 'احجب'} الملاحظة ${i + 1}`} onClick={() => hide(n)}>{n.hidden ? 'أظهر' : 'احجب'}</button>
            </div>
          ))}
        </section>
      )}
    </Report360Panel>
  );
}

export default function Feedback360({ canWrite, onPerson }) {
  const { toast, confirm, prompt } = useUI();
  const [d, setD] = useState(null);
  const [status, setStatus] = useState(statusOfQuery);
  const [view, setView] = useState(null);
  const load = useCallback(() => L('admin.f360', status ? { status } : {}).then(setD), [status]);
  useEffect(() => { load(); }, [load]);
  // رابط آخر إلى الصفحة نفسها وهي مفتوحة (من البحث أو «ينتظرني») يحمل حاله
  useEffect(() => { const on = () => setStatus(statusOfQuery()); window.addEventListener('hashchange', on); return () => window.removeEventListener('hashchange', on); }, []);
  const pickStatus = (s) => { setStatus(s); writeQuery(s ? `status=${s}` : ''); };
  if (!d) return <Spinner />;
  if (!d.success) return <LoadError message={d.message} onRetry={load} />;
  const close = async (c) => {
    if (!(await confirm(`تُغلق نافذة ${c.participant} الآن، ويُبلَّغ مستشاره أن التقرير جاهز. متابعة؟`, { ok: 'أغلق النافذة' }))) return;
    const r = await L('admin.f360-close', { cycle_id: c.id });
    toast(r.success ? 'أُغلقت النافذة' : r.message, !r.success && 'error');
    if (r.success) load();
  };
  // سلطة الإدارة الكاملة (قرار المالك 2026-11-30): اعتماد القائمة أو إعادتها وتسليم التقرير، ويُنسب للمشارك إلى «فريق البرنامج»
  const decide = async (c, decision) => {
    const note = decision === 'return' ? await prompt(`ما الذي يعدّله ${c.participant} في قائمة مقيّميه؟`, '') : '';
    if (decision === 'return' && !note) return;
    if (decision === 'approve' && !(await confirm(`تُعتمد قائمة ${c.participant} وتُرسل الدعوات لمقيّميه الآن باسم فريق البرنامج. متابعة؟`, { ok: 'اعتمد وأرسل' }))) return;
    const r = await L('admin.f360-decide', { cycle_id: c.id, decision, note });
    toast(r.success ? (decision === 'approve' ? 'اعتُمدت القائمة' : 'أُعيدت القائمة للمشارك') : r.message, !r.success && 'error');
    if (r.success) load();
  };
  const release = async (c) => {
    if (!(await confirm(`يُسلَّم تقرير 360 إلى ${c.participant} الآن باسم فريق البرنامج. متابعة؟`, { ok: 'سلّم التقرير' }))) return;
    const r = await L('admin.f360-release', { cycle_id: c.id });
    toast(r.success ? 'سُلّم التقرير' : r.message, !r.success && 'error');
    if (r.success) load();
  };
  const t = d.totals;
  return (
    <div>
      {!d.ready && <div className="la-card la-muted" role="status">جدول دورات 360 لم يُرحَّل بعد، فلا دورات.</div>}
      <div className="la-card">
        <><p className="la-muted">للتطوير وحده، ولا تظهر هنا نتيجة فرد.</p><details className="la-more small muted"><summary>كيف يعمل؟</summary><p>للتطوير وحده: لا يدخل التقييم الختامي ولا الشهادة ولا ما تراه الجهة عن الفرد. لا تظهر هنا نتيجة فرد؛ فتح تقرير فرد للدعم الفني يُسجَّل باسمك.</p></details></>
        {t && <p>{t.cycles} دورة · {t.open} مفتوحة · استجابة {t.response_pct == null ? '—' : `${t.response_pct}%`} ({t.submitted} من {t.invited})</p>}
        <label className="la-row">الحالة
          <select value={status} onChange={(e) => pickStatus(e.target.value)}>
            <option value="">الكل</option>
            {Object.entries(CYCLE_STATUS_AR).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
      </div>
      <div className="la-card">
        {!d.cycles.length ? <p className="la-muted">لا دورات.</p> : (
          <TableWrap><table className="la-table la-cards">
            <thead><tr><th scope="col">المشارك</th><th scope="col">الموجة</th><th scope="col">الحالة</th><th scope="col">المجموعات (أرسل/دُعي)</th><th scope="col">الإغلاق</th><th scope="col">إجراء</th></tr></thead>
            <tbody>
              {d.cycles.map((c) => (
                <tr key={c.id}>
                  <td><button type="button" className="btn-sm ghost" onClick={() => onPerson?.(c.participant_id)}>{c.participant}</button>{c.is_test && <span className="la-chip">اختبار</span>}</td>
                  <td data-label="الموجة">{WAVE_AR[c.wave]}</td>
                  <td data-label="الحالة"><span>{c.status_ar}{(c.released_as || c.approved_as) && <small className="la-muted"> · من قرر: {DECIDER_AR[c.released_as || c.approved_as]}</small>}</span></td>
                  <td data-label="المجموعات">{countsAr(c.counts)}</td>
                  <td data-label="الإغلاق">{date(c.closes_at)}</td>
                  <td className="la-row">{canWrite && c.status === 'open' && <button className="btn-sm ghost" onClick={() => close(c)}>أغلق الآن</button>}
                    {canWrite && c.status === 'approval' && <><button className="btn-sm" onClick={() => decide(c, 'approve')}>اعتمد القائمة</button><button className="btn-sm ghost" onClick={() => decide(c, 'return')}>أعدها بملاحظة</button></>}
                    {canWrite && c.status === 'closed' && <button className="btn-sm ghost" onClick={() => release(c)}>سلّم التقرير</button>}
                    {canWrite && ['closed', 'released'].includes(c.status) && <button className="btn-sm ghost" onClick={() => setView(c)} aria-label={`تقرير ${c.participant}`}>التقرير</button>}</td>
                </tr>
              ))}
            </tbody>
          </table></TableWrap>
        )}
      </div>
      {view && <ReportDialog c={view} onClose={() => setView(null)} />}
    </div>
  );
}
