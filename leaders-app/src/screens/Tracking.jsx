// ════════════════════════════════════════════════════════════════
// متابعة تنفيذ المبادرة وأثرها بعد اعتماد وثيقتها
// ════════════════════════════════════════════════════════════════
// المعالم والمنافع من الوثيقة المعتمدة نفسها، فلا تُكتب مرة ثانية. القائد
// يحدّث كل شهر حالة المعالم وما تحرك من المؤشرات، وعند اليوم 90 و180
// يقيس كل المنافع ويؤكدها راعي المبادرة. الملخص من الخادم وحده.
import React, { useEffect, useState } from 'react';
import { call } from '../api.js';
import { askConfirm } from '../ConfirmDialog.jsx';
import { drafts, useUnsavedGuard } from '../unsaved.js';
import TrackWriter, { dueAr } from './TrackWriter.jsx';
import { readWriteView, saveWriteView } from '../chapter-steps.js';
import { onPhone } from '../on-phone.js';
import ChooseExpert from './ChooseExpert.jsx';
import { openConsult, trackingContext, useConsultReady } from '../consult.js';
import { CONSULT_TEXT, fmtPct } from '../../../supabase/functions/leaders-api/labels.js';
import { TRACKING_EMPTY } from '../labels.js';
import { CHECKPOINT_STATUS_AR } from '../../../supabase/functions/leaders-api/tracking.js';
import { PRACTICE_AR, PRACTICE_MAX } from '../../../supabase/functions/leaders-api/doc-loop.js';
import { DEMO_FOR_SHOW_AR, DEMO_TRACKING_NOTE_AR } from '../../../supabase/functions/leaders-api/demo-stage.js';

const HEALTH_CHIP = { green: 'ok', amber: 'warn', red: 'bad', stale: 'warn', pending: '', closed: 'ok' };
/** حال المعالم في جملة: «وصل 3 من 5 معالم، وتأخر واحد.» */
export function trackSayAr({ total, done, late = 0 }) {
  const tail = late ? `، وتأخر ${late === 1 ? 'واحد' : late === 2 ? 'اثنان' : late}` : '';
  if (total === 1) return done ? 'وصل المَعلم الوحيد.' : late ? 'تأخر المَعلم الوحيد.' : 'لم يصل المَعلم الوحيد بعد.';
  const all = total === 2 ? 'مَعلمين' : total <= 10 ? `${total} معالم` : `${total} مَعلمًا`;
  return `${done ? `وصل ${done} من ${all}` : `لم يصل بعد أي من ${all}`}${tail}.`;
}
const pct = (v) => (v == null ? '·' : fmtPct(v));
const monthName = (p) => (p ? new Date(`${p}-01T00:00:00Z`).toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { month: 'long', year: 'numeric' }) : '');

function draftFrom(t, current) {
  const s = t.state;
  const src = current || {};
  return {
    milestones: Object.fromEntries(s.milestones.map((m) => [m.key, { status: src.milestones?.[m.key]?.status || m.status || '', date: src.milestones?.[m.key]?.date || m.actual || '', note: src.milestones?.[m.key]?.note || '' }])),
    benefits: Object.fromEntries(s.benefits.map((b) => [b.key, { value: src.benefits?.[b.key]?.value ?? '', note: src.benefits?.[b.key]?.note || '', evidence: src.benefits?.[b.key]?.evidence || '' }])),
    narrative: src.narrative || '', blockers: src.blockers || '', support: src.support || '', practice: src.practice || '',
  };
}

// owner: معرّف المشارك، يميّز مسودته في الجلسة عن مسودة حساب آخر في التبويب نفسه
// onDue: ما يقوله سطرها وهي مطوية في صفحة الوثيقة. needs (اعتراض، أو رابط انتهى، أو ما كُتب ولم يُحفظ) يفتحها، وdue يسمّي المستحق
// archive: مبادرة برنامج سابق تُتابع إلى نهاية مدتها، بالشاشة نفسها ومن أرشيفها (previous_tracking)
export default function Tracking({ owner = '', onDue = null, archive = null }) {
  const [d, setD] = useState(null);
  const [v, setV] = useState(null);
  // النموذج كما فُتح، لمعرفة هل تغيّر فيه شيء
  const [base, setBase] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  // النموذج مغلق، أو مفتوح لتحديث الشهر («update») أو لمراجعة الأثر («checkpoint»)
  const [open, setOpen] = useState('');
  const consultOn = useConsultReady();
  // سؤالًا سؤالًا أو النموذج كاملًا: الاختيار نفسه في الفصول، محفوظ على الجهاز
  const [write, setWrite] = useState(() => readWriteView(onPhone()));
  const view = (x) => { saveWriteView(x); setWrite(x); };
  const apply = (r) => { setD(r); if (r.success && r.tracking) setV(draftFrom(r.tracking, r.current)); };
  const key = archive ? `tracking:${owner}:${archive}` : `tracking:${owner}`;
  const which = archive ? { archive_id: archive } : {};
  useEffect(() => {
    call('tracking.get', which).then((r) => {
      apply(r);
      // ما تُرك في النموذج حين غادر الشاشة يعود لشهره نفسه، ما دام التحديث ممكنًا (p-capstone-3، تدقيق 2026-11-11)
      const saved = drafts.take(key);
      const s = r.success ? r.tracking?.summary : null;
      const locked = r.current?.verify && ['pending', 'confirmed'].includes(r.current.verify.status);
      if (!saved?.v || !s || saved.period !== s.current || !s.can_update || locked || !['update', 'checkpoint'].includes(saved.mode)
        || (saved.mode === 'checkpoint' && !s.due.checkpoint)) return;
      setV(draftFrom(r.tracking, saved.v)); setBase(''); setOpen(saved.mode);
      setMsg({ info: 'أعدنا ما كتبته قبل أن تغادر الصفحة، ولم يُحفظ بعد. راجعه ثم احفظه.' });
    });
  }, []);
  // التحديث الشهري يُحفظ بزر واحد، وحفظ مراجعة الأثر يرسل إلى الراعي، فلا يُحفظ آليًا: إغلاق الصفحة وفي النموذج
  // تعديل يحذّر، ومغادرة الشاشة داخل التطبيق تبقي ما كُتب مسودة في الجلسة تعود عند الرجوع
  const dirty = !!open && !!v && JSON.stringify(v) !== base;
  useUnsavedGuard(dirty, () => drafts.save(key, { period: d?.tracking?.summary?.current, mode: open, v }));

  const due = d?.success ? d.tracking?.summary?.due : null;
  const waits = ['pending', 'confirmed'].includes(d?.current?.verify?.status);
  const needs = !!due?.resubmit || !!open;
  useEffect(() => { onDue?.(needs ? 'needs' : !waits && (due?.checkpoint || due?.update) ? 'due' : null); }, [needs, waits, due?.checkpoint, due?.update]);

  if (!d) return <section className="card"><div className="spinner" /></section>;
  if (!d.success) return null;
  const t = d.tracking;
  const s = t?.summary;
  // ردّ ناجح بلا متابعة (عقد منقوص): حالة فارغة هادئة بدل انهيار القسم وتكرار «حاول مرة أخرى»
  if (!s) return <section className="card stack" data-testid="tracking-empty"><h2>{TRACKING_EMPTY.title}</h2><p className="small muted">{TRACKING_EMPTY.body}</p></section>;
  const checkpoint = s.due.checkpoint ? t.checkpoints.find((c) => c.key === s.due.checkpoint) : null;
  // مراجعة اعترض عليها الراعي أو لم يعد رابطه صالحًا: تُصحَّح في صفها وتُرسل من جديد، ولو كان من شهر سابق
  const redo = s.due.resubmit ? t.updates.find((u) => u.checkpoint === s.due.checkpoint) || null : null;
  const verifying = d.current?.verify && ['pending', 'confirmed'].includes(d.current.verify.status);
  const editable = s.can_update && !verifying;
  const cp = open === 'checkpoint' ? checkpoint : null;
  const start = (mode) => {
    const first = draftFrom(t, mode === 'checkpoint' && redo ? redo : d.current);
    setV(first); setBase(JSON.stringify(first)); setMsg(null); setOpen(mode);
  };
  const monthLabel = d.current ? `عدّل تحديث ${monthName(s.current)}` : `حدّث متابعة ${monthName(s.current)}`;
  const setM = (k, patch) => setV({ ...v, milestones: { ...v.milestones, [k]: { ...v.milestones[k], ...patch } } });
  const setB = (k, patch) => setV({ ...v, benefits: { ...v.benefits, [k]: { ...v.benefits[k], ...patch } } });

  const save = async () => {
    if (cp && !(await askConfirm(`تُرسل «${cp.title}» إلى راعي المبادرة ليؤكد الأرقام، ولا تُعدَّل حتى يرد. متابعة؟`, { ok: 'أرسل إلى الراعي' }))) return;
    setBusy(true); setMsg(null);
    const r = await call('tracking.save', { ...v, ...which, checkpoint: !!cp });
    setBusy(false);
    if (!r.success) return setMsg({ err: r.message });
    apply(r);
    setOpen('');
    setMsg(r.mail_failed ? { warn: 'حُفظت المراجعة، وتعذّر إرسال الرابط إلى الراعي الآن. أعد إرسالها بعد قليل.' }
      : { ok: r.invited ? 'أُرسلت المراجعة، ووصل الراعي رابط تأكيد الأرقام.' : 'حُفظ تحديث هذا الشهر.' });
  };

  const close = () => { setOpen(''); setV(draftFrom(t, d.current)); setMsg(null); };
  // في الأسئلة «→» رجوع لا «إلغاء»: لا يضيع به ما كُتب بلا سؤال
  const leave = async () => { if (!dirty || (await askConfirm('لم تحفظ ما كتبته في هذه المتابعة. تتركه؟', { ok: 'اتركه', danger: true }))) close(); };
  if (open && v && write === 'step') {
    return <section className="tr"><TrackWriter t={t} v={v} cp={cp} title={cp ? cp.title : `متابعة ${monthName(s.current)}`} setM={setM} setB={setB} setV={setV} busy={busy} err={msg?.err} info={msg?.info}
      onSave={save} onBack={leave} onFull={() => view('full')} /></section>;
  }

  return (
    <section className={`card tr${d.simulated ? ' tr-demo' : ''}`}>
      <div className="tr-head">
        <div>
          {/* الحساب التجريبي: مفتوحة للعرض بلا اعتماد حقيقي (tracking.ts: demoLoad)، فتقول ذلك صراحة */}
          {d.simulated ? <span className="chip demo-skip" data-testid="tracking-demo">{DEMO_FOR_SHOW_AR}</span> : <span className="mg-cap">بعد الاعتماد</span>}
          <h2>متابعة التنفيذ والأثر</h2>
          {d.simulated && <p className="small demo-note" data-testid="tracking-demo-note">{DEMO_TRACKING_NOTE_AR}</p>}
          <p className="muted small">{d.simulated ? 'الخطة من وثيقتك كما هي الآن.' : 'الخطة من وثيقتك المعتمدة.'} حدّث كل شهر حالة المعالم وقيم المؤشرات. في اليوم 90 و180 تقيس كل المنافع ويؤكدها راعي المبادرة.</p>
        </div>
        <span className={`chip ${HEALTH_CHIP[s.health] || ''}`}>{s.health_title}</span>
      </div>

      {s.milestones.total > 0 && <p className="tr-say" data-testid="tracking-say">{trackSayAr(s.milestones)}</p>}
      <div className="tr-kpis">
        <div><b>{s.day}</b><small>{d.simulated ? 'يومًا منذ فتحها للعرض' : 'يومًا منذ الاعتماد'}</small></div>
        {s.milestones.on_time != null && <div><b>{pct(s.milestones.on_time)}</b><small>معالم في موعدها · {s.milestones.done} من {s.milestones.total} تحققت</small></div>}
        {s.benefits.realization != null && <div><b>{pct(s.benefits.realization)}</b><small>تحقق المنافع · {s.benefits.measured} من {s.benefits.total} مقيسة</small></div>}
        <div><b>{s.updates}</b><small>تحديث شهري</small></div>
      </div>

      <ol className="tr-cps">{s.checkpoints.map((c) => <li key={c.key} className={c.status}><b>{c.title}</b><small>{c.verify_title || CHECKPOINT_STATUS_AR[c.status]}</small></li>)}</ol>
      {msg?.warn ? <div className="alert err" role="alert">{msg.warn}</div>
        : redo?.verify?.status === 'disputed' ? <div className="alert err">اعترض الراعي على أرقام «{checkpoint.title}»: «{redo.verify.note}». صحّحها ثم أرسل المراجعة من جديد.</div>
          : redo && <div className="alert info">لم يؤكد الراعي أرقام «{checkpoint.title}»، ورابطه لم يعد صالحًا. أرسل المراجعة من جديد ليصله رابط آخر.</div>}
      {msg?.ok && <div className="alert ok" role="status">{msg.ok}</div>}

      {editable && !open && (
        <div className="row">
          <button className={`btn ${checkpoint || s.due.update ? 'gold' : 'ghost'}`} onClick={() => start(checkpoint ? 'checkpoint' : 'update')}>
            {checkpoint ? `${redo ? 'أعد إرسال' : 'ابدأ'} ${checkpoint.title}` : monthLabel}
          </button>
          {/* المراجعة المعادة من شهر سابق لا تحجب تحديث الشهر الجاري */}
          {redo && redo.period !== s.current && <button className="btn ghost" onClick={() => start('update')}>{monthLabel}</button>}
        </div>
      )}
      {verifying && <p className="muted small">{d.current.verify.status === 'confirmed' ? 'أكّد الراعي أرقام هذه المراجعة.' : 'المراجعة عند الراعي ليؤكد الأرقام، ولا تُعدَّل حتى يرد.'}</p>}

      {open && v && (
        <div className="tr-form">
          {msg?.info && <div className="alert info" role="status">{msg.info}</div>}
          {cp && <div className="alert info">{cp.title}: اكتب القيمة الحالية لكل منفعة، وما تغيّر فعلًا في الجهة ودليله. يصل الراعي رابطًا يؤكد به الأرقام.</div>}
          <p className="row"><button type="button" className="link small" data-write-step onClick={() => view('step')}>اكتبه سؤالًا سؤالًا</button></p>
          <h3>المعالم</h3>
          {t.state.milestones.map((m) => (
            <div key={m.key} className="tr-row">
              <div className="tr-t"><b>{m.title}</b><small>{m.due ? `المستهدف ${dueAr(m.due)}` : ''}{m.criterion ? ` · ${m.criterion}` : ''}</small></div>
              <select className="input" aria-label={`حالة ${m.title}`} value={v.milestones[m.key].status} onChange={(e) => setM(m.key, { status: e.target.value })}>
                <option value="">لم يتغير</option>{Object.entries(t.statuses).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
              {v.milestones[m.key].status === 'done' && <input className="input" type="date" aria-label={`تاريخ تحقق ${m.title}`} value={v.milestones[m.key].date} onChange={(e) => setM(m.key, { date: e.target.value })} />}
              {['at_risk', 'late', 'dropped'].includes(v.milestones[m.key].status) && <input className="input" aria-label={`ملاحظة ${m.title}`} placeholder={v.milestones[m.key].status === 'dropped' ? 'سبب الإلغاء ومن قرّره' : 'السبب وما تفعله'} value={v.milestones[m.key].note} onChange={(e) => setM(m.key, { note: e.target.value })} />}
            </div>
          ))}
          {!t.state.milestones.length && <p className="muted small">لا معالم في الوثيقة المعتمدة.</p>}

          <h3>المنافع</h3>
          {t.state.benefits.map((b) => (
            <div key={b.key} className="tr-row">
              <div className="tr-t"><b>{b.title}</b><small>{b.indicator || ''} · خط الأساس {b.baseline || '·'} · المستهدف {b.target || '·'}{b.realization != null ? ` · آخر تحقق ${Math.round(b.realization * 100)}%` : ''}</small></div>
              <input className="input" aria-label={`القيمة الحالية لـ${b.title}`} placeholder="القيمة الحالية" inputMode={b.numeric ? 'decimal' : undefined} value={v.benefits[b.key].value} onChange={(e) => setB(b.key, { value: e.target.value })} />
              <input className="input" dir="ltr" aria-label={`رابط دليل ${b.title}`} placeholder="رابط الدليل (اختياري)" value={v.benefits[b.key].evidence} onChange={(e) => setB(b.key, { evidence: e.target.value })} />
            </div>
          ))}

          <label className="field"><span>{cp ? 'ما الذي تغيّر فعلًا في الجهة، وما دليله' : 'ما جرى هذا الشهر'}</span>
            <textarea className="input" rows={4} maxLength={2000} value={v.narrative} onChange={(e) => setV({ ...v, narrative: e.target.value })} /></label>
          {/* ممارسة خطة التطوير في نقطتي المراجعة وحدهما (المرحلة 5): يصل خطة القائد بالمتابعة، واختياري */}
          {cp && <label className="field" data-testid="practice"><span>{PRACTICE_AR.label}</span><small className="muted">{PRACTICE_AR.hint}</small>
            <textarea className="input" rows={2} maxLength={PRACTICE_MAX} value={v.practice || ''} onChange={(e) => setV({ ...v, practice: e.target.value })} /></label>}
          <div className="tr-two">
            <label className="field"><span>ما يعيقك</span><textarea className="input" rows={2} maxLength={1000} value={v.blockers} onChange={(e) => setV({ ...v, blockers: e.target.value })} /></label>
            <label className="field"><span>ما تحتاجه من صاحب القرار أو مستشارك</span><textarea className="input" rows={2} maxLength={1000} value={v.support} onChange={(e) => setV({ ...v, support: e.target.value })} /></label>
          </div>
          {msg?.err && <div className="alert err">{msg.err}</div>}
          <div className="row">
            <button className="btn gold" disabled={busy} onClick={save}>{busy ? 'لحظة…' : cp ? 'أرسل المراجعة للراعي' : 'احفظ التحديث'}</button>
            <button className="btn ghost" disabled={busy} onClick={close}>إلغاء</button>
          </div>
        </div>
      )}

      {t.updates.length > 0 && (
        <details className="tr-log">
          <summary>سجل التحديثات ({t.updates.length})</summary>
          <ul>{t.updates.map((u) => (
            <li key={u.id}><b>{monthName(u.period)}</b>{u.checkpoint_title && <span className="chip gold">{u.checkpoint_title}</span>}{u.verify && <small> · {u.verify.title}</small>}
              {u.narrative && <p>{u.narrative}</p>}{u.practice && <p><b className="small">{PRACTICE_AR.title}:</b> {u.practice}</p>}</li>
          ))}</ul>
        </details>
      )}
      {/* ما يحتاجه القائد في تحديثه يصير طلب استشارة بنقرة، لا ملاحظة تُقرأ فقط. م2: سطر يفتح المدخل الواحد «استشارة» بسياق
          المتابعة (ما كتب أنه يحتاجه أول طلبه، وحالة طلباته في «متابعاتك» هناك)، وبدونه طلب الخبير مضمّنًا كما كان */}
      {consultOn ? (
        <div className="cs-entry" data-consult-entry="tracking">
          <p className="small">{d.current?.support ? <><b>{CONSULT_TEXT.entry.support}:</b> {d.current.support}</> : CONSULT_TEXT.entry.tracking}</p>
          <button type="button" className="btn ghost sm" aria-haspopup="dialog" onClick={() => openConsult({ context: trackingContext(d.current?.support) })}>{CONSULT_TEXT.entry.button}</button>
        </div>
      ) : <ChooseExpert context="tracking" title={d.current?.support ? 'اطلب خبيرًا لما تحتاجه' : 'استشارة أثناء التنفيذ'} note={d.current?.support || ''} />}
    </section>
  );
}
