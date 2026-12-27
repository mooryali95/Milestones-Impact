// ════════════════════════════════════════════════════════════════
// لجنة التحكيم في الدفعة (التصور 2026-12-06، المرحلة الثانية): تبويب في «الفريق والمجموعات» (CohortTeam.jsx)
// ════════════════════════════════════════════════════════════════
// سطر الحالة، والإعدادات الأربعة وملاحظة الدفعة (والثابت تحت «متقدم» مطويًا)، وإعلان الدعوة، والأعضاء بالمتطوعين وقائمة
// الانتظار وقبولهم ورفضهم، والترشيح من فريق الدفعة، والرئيس، ورقابة «مسند/مسلَّم/متأخر/لم يُفتح» وعدالة الحمل، والتوزيع الآلي
// بمعاينة أولًا، وتصدير CSV. كل منطق في الخادم (panel-admin.ts) ومن مصدر واحد (panel-admin.js).
import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { L, dateOnly } from '../leaders.js';
import { PickList } from '../Daily.jsx';
import ExportButton from '../ExportButton.jsx';
import { Icon } from '../nav-icons.jsx';
import { Lanes, Lead, Marks, Sheet } from '../team-parts.jsx';
import { initiativesAr, initiativesGenAr, judgeLoadAr, panelLanes, panelSay, seatsLeftAr } from '../team.js';
import { Spinner, useUI } from '../ui.jsx';
import { countAr } from '../../../supabase/functions/leaders-api/labels.js';
import { MEMBER_STATUS_AR, PANEL_STATE_AR } from '../../../supabase/functions/leaders-api/panel-admin.js';
import { PANEL_DEFAULTS, PANEL_QUORUM } from '../../../supabase/functions/leaders-api/panel.js';

const CALL_AR = { open: 'مفتوحة', full: 'المقاعد ممتلئة', closed: 'مغلقة' };
const PLAN_MAX = 50;
const tasksAr = (n) => countAr(n, 'إسناد واحد', 'إسنادان', 'إسنادات', 'إسنادًا');

// تصدير الإسنادات بالزر الموحد (لا CSV في اللوحة): الصفوف تُجلب عند الطلب وحده، فلا يُسجَّل تصدير بمجرد الفتح
const EXPORT_COLS = [
  { key: 'participant', label: 'المشارك', width: 26, get: (x) => x.participant }, { key: 'expert', label: 'المحكّم', width: 22, get: (x) => x.expert },
  { key: 'status', label: 'الحالة', width: 12, get: (x) => x.status }, { key: 'assigned_at', label: 'أُسند', width: 14, get: (x) => dateOnly(x.assigned_at) },
  { key: 'opened_at', label: 'فُتح', width: 14, get: (x) => dateOnly(x.opened_at) }, { key: 'due_date', label: 'الاستحقاق', width: 14, get: (x) => dateOnly(x.due_date) },
  { key: 'score', label: 'الدرجة', width: 10, get: (x) => x.score },
];

// سطر المحكّم: اسمه وحاله، وعلامة لكل مبادرة أُسندت إليه، وقبوله أو رفضه ظاهران، والرئاسة والإزالة خلف ⋯
function Judge({ m, canWrite, busy, full, onAct }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const name = m.expert?.full_name || 'خبير بلا اسم';
  const waits = ['volunteered', 'invited'].includes(m.status);
  const status = (m.waiting ? MEMBER_STATUS_AR.waiting : MEMBER_STATUS_AR[m.status] || '').replace('/', ' أو ');
  const rest = Math.max(0, (m.assigned || 0) - (m.submitted || 0) - (m.late || 0));
  return (
    <li className="tm-row tm-judge">
      <div className="tm-who-is"><h3>{name}</h3><p>{m.chair ? 'رئيس اللجنة' : <span className={waits ? 'is-warn' : undefined}>{status}</span>}</p></div>
      {m.status !== 'accepted' && !m.assigned ? <div /> : (
        <div className="tm-load"><Marks parts={[{ n: m.submitted, tone: 't0' }, { n: m.late, tone: 'bad' }, { n: rest, tone: 't2' }]} solid={m.assigned > 30} /><p>{judgeLoadAr(m)}</p></div>
      )}
      <div className="stg-line-acts">
        {canWrite && waits && <button type="button" className="stg-act" disabled={busy || full} title={full ? 'شُغلت المقاعد كلها' : undefined} aria-label={`اقبل ${name}`} onClick={() => onAct('accept', m.expert_id)}>اقبل</button>}
        {canWrite && m.status === 'volunteered' && <button type="button" className="stg-act quiet" disabled={busy} aria-label={`ارفض ${name}`} onClick={() => onAct('decline', m.expert_id)}>ارفض</button>}
      </div>
      {canWrite && m.status === 'accepted' && (
        <>
          <button type="button" className="tm-dots" aria-expanded={open} aria-controls={id} aria-label={`إجراءات ${name}`} onClick={() => setOpen((x) => !x)}><Icon name="dots" /></button>
          <div id={id} className="tm-more" hidden={!open}>
            <div className="stg-line-acts">
              {!m.chair && <button type="button" className="stg-act" disabled={busy} onClick={() => onAct('chair', m.expert_id)}>اجعله الرئيس</button>}
              <button type="button" className="stg-act quiet" disabled={busy} aria-label={`أزل ${name} من اللجنة`} onClick={() => onAct('remove', m.expert_id)}>أزل من اللجنة</button>
            </div>
          </div>
        </>
      )}
    </li>
  );
}

export default function CohortPanel({ cohort, canWrite = true, onChanged = () => {}, tabs, quiet = false }) {
  const { toast, confirm } = useUI();
  const [d, setD] = useState(null);
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState('');
  const [plan, setPlan] = useState(null);
  const [pick, setPick] = useState('');
  const [ex, setEx] = useState(null);
  // قبول متطوع يعيد القراءة: إعدادات عُدّلت ولم تُحفظ تبقى كما هي، والأخيرة طلبًا هي المعتمدة
  const seq = useRef(0);
  const read = useRef(null);
  const load = useCallback(async () => {
    const mine = ++seq.current;
    const r = await L('admin.panel-get', { cohort_id: cohort.id });
    if (mine !== seq.current) return;
    if (!r.success) { setD({ error: r.message || 'تعذّرت قراءة اللجنة' }); return; }
    setD(r);
    const before = read.current;
    const now = { seats: r.settings.seats, per_initiative: r.settings.per_initiative, review_days: r.settings.review_days, brief_note: r.settings.brief_note || '' };
    read.current = now;
    setForm((cur) => (!before || !cur || Object.keys(now).every((k) => String(cur[k]) === String(before[k])) ? now : cur));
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
  if (!d) return <Sheet tabs={tabs} tab="panel"><Spinner /></Sheet>;
  if (d.error) return <Sheet tabs={tabs} tab="panel"><p className="tm-err" role="alert">{d.error} <button type="button" className="stg-act" onClick={() => { setD(null); load(); }}>حاول مرة أخرى</button></p></Sheet>;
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
    if (!(await confirm(`يُطبَّق ${tasksAr(plan.plan.length)} كما في المعاينة، ويصل كل محكّم ما أُسند إليه. متابعة؟`, { ok: 'وزّع' }))) return;
    const r = await run('apply', 'admin.panel-assign', { mode: 'auto', dry_run: false, expect_plan: plan.plan.map((p) => ({ version_id: p.version_id, expert_id: p.expert_id })) }, null);
    if (r) { toast(`أُسند ${r.assigned}${r.failed?.length ? `، وتعذّر ${r.failed.length}` : ''}`); setPlan(null); }
  };
  const prepare = async () => {
    const r = await L('admin.panel-export', { cohort_id: cohort.id });
    if (!r.success) return toast(r.message, 'error');
    setEx(r.rows);
  };
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const judges = d.members.filter((m) => m.status !== 'declined').length;
  const fair = d.accepted > 1 && d.load && d.items > 0;
  const lanes = s.enabled ? panelLanes(d, PANEL_STATE_AR) : [];
  const left = Math.max(0, (d.initiatives || 0) - (d.items || 0));
  // ذهبي واحد: تطبيق المعاينة المفتوحة، وإلا أول ما ينقص اللجنة (تفعيل، فمحكّمون، فإسناد). ومن ينتظر القبول يُقبل أو يُرفض في سطره
  const waits = d.members.some((m) => m.status === 'volunteered');
  const first = !canWrite || plan?.plan.length ? '' : !s.enabled ? 'on' : waits ? '' : !d.accepted ? (d.call_allowed ? 'call' : '') : left ? 'dry' : '';
  const go = quiet ? 'stg-act' : 'stg-go';
  const callBtn = canWrite && <button type="button" className={first === 'call' ? go : 'stg-act'} data-testid="panel-call" disabled={!!busy || !d.call_allowed}
    onClick={() => run('call', 'admin.panel-call', {}, 'أُعلنت الدعوة لفريق الدفعة')}>{d.call_allowed ? 'أعلن الدعوة' : 'أُعلنت اليوم'}</button>;
  const dryBtn = s.enabled && canWrite && <button type="button" className={first === 'dry' ? go : 'stg-act'} data-testid="panel-dry" disabled={!!busy || !d.accepted} onClick={dry}>{busy === 'dry' ? 'لحظة…' : 'عاين التوزيع الآلي'}</button>;
  const num = (k, label, max) => (
    <label className="tm-num"><span>{label}</span><input type="number" inputMode="numeric" required min={1} max={max} value={form[k]} disabled={!canWrite} onChange={set(k)} /></label>
  );
  const side = s.enabled && form && (
    <>
      <section aria-labelledby="ct-call">
        <h2 id="ct-call">الدعوة إلى التحكيم</h2>
        {CALL_AR[d.call] && <p className="tm-val">{CALL_AR[d.call]}</p>}
        <p className="stg-m">{seatsLeftAr(d.seats_left, s.seats)}{s.call_announced_at ? `، وأُعلنت ${dateOnly(s.call_announced_at)}` : ''}</p>
        {first !== 'call' && callBtn}
        {canWrite && d.pool?.length > 0 && (
          <div className="tm-pool">
            <PickList label="رشّح خبيرًا من فريق الدفعة" value={pick} onChange={setPick}>
              <option value="">رشّح خبيرًا من الفريق</option>
              {d.pool.map((e) => <option key={e.id} value={e.id}>{e.full_name}</option>)}
            </PickList>
            {pick && <button type="button" className="stg-act" disabled={!!busy} onClick={() => { run('invite', 'admin.panel-member', { member_action: 'invite', expert_id: pick }, 'رُشّح الخبير'); setPick(''); }}>رشّح</button>}
          </div>
        )}
      </section>
      <section className="stg-sec" aria-labelledby="ct-pset">
        <h2 id="ct-pset">الإعدادات</h2>
        <form onSubmit={save} data-testid="panel-settings">
          {num('seats', 'مقاعد اللجنة', 6)}
          {num('per_initiative', 'المحكّمون لكل مبادرة', 6)}
          {num('review_days', 'مهلة كل مبادرة بالأيام', 60)}
          {d.warnings?.includes('per_initiative_over_seats') && <p className="tm-warn" role="status">المحكّمون لكل مبادرة أكثر من المقاعد، فتُسند كل مبادرة لمن هو موجود.</p>}
          <label className="tm-brief"><span>ملاحظة الدفعة في الموجز</span><textarea rows={2} maxLength={2000} value={form.brief_note} disabled={!canWrite} onChange={set('brief_note')} /></label>
          {canWrite && <button type="submit" className="stg-act" disabled={!!busy}>{busy === 'save' ? 'لحظة…' : 'احفظ الإعدادات'}</button>}
          <details className="tm-adv"><summary>القواعد الثابتة</summary>
            <p>يكفي {countAr(PANEL_QUORUM, 'محكّم واحد', 'محكّمان', 'محكّمين', 'محكّمًا')} لتُحسب النتيجة، وهي متوسط الدرجات. بعد المهلة {countAr(PANEL_DEFAULTS.grace_days, 'يوم إضافي واحد', 'يومان إضافيان', 'أيام إضافية', 'يومًا إضافيًا')}، ويُنبَّه إلى تباين الدرجات من {PANEL_DEFAULTS.spread_threshold} من 100.{!fair && d.capacity > 0 && ` والمتوقع الآن لكل محكّم ${initiativesAr(d.capacity)}.`}</p>
          </details>
        </form>
      </section>
      {canWrite && <section className="stg-sec"><button type="button" className="stg-act quiet" disabled={!!busy} onClick={toggle}>أطفئ اللجنة</button></section>}
    </>
  );
  return (
    <Sheet tabs={tabs} tab="panel" side={side} sideLabel="دعوة اللجنة وإعداداتها">
      <div data-testid="cohort-panel" data-enabled={s.enabled ? '1' : '0'}>
        <Lead {...panelSay(d)} data-testid="panel-line">
          {first === 'on' && <button type="button" className={go} disabled={!!busy} onClick={toggle}>فعّل اللجنة</button>}
          {first === 'call' && callBtn}
          {first === 'dry' && dryBtn}
        </Lead>
        {lanes.length > 0 && <Lanes lanes={lanes} label="المبادرات بحال تحكيمها" data-testid="panel-states" />}
        {plan && (
          <section className="stg-sec" data-testid="panel-plan" aria-labelledby="ct-plan">
            <h2 id="ct-plan">معاينة التوزيع</h2>
            <p className="stg-m">{plan.plan.length ? `${tasksAr(plan.plan.length)} على ${countAr(plan.docs, 'مبادرة واحدة', 'مبادرتين', 'مبادرات', 'مبادرة')}. لم يُطبَّق شيء بعد.` : 'لا مبادرة تنتظر الإسناد.'}</p>
            {plan.short > 0 && <p className="tm-warn">ينقص المحكّمون في {initiativesGenAr(plan.short)}، فيقيّمها من هو موجود.</p>}
            {plan.plan.length > 0 && <ul className="tm-plan">{plan.plan.slice(0, PLAN_MAX).map((p) => <li key={`${p.version_id}:${p.expert_id}`}><b>{p.participant}</b><span>يحكّمه {p.expert}</span></li>)}</ul>}
            {plan.plan.length > PLAN_MAX && <p className="stg-m">وبعدها {tasksAr(plan.plan.length - PLAN_MAX)} أخرى.</p>}
            <div className="stg-line-acts tm-save">
              {plan.plan.length > 0 && <button type="button" className={go} disabled={!!busy} onClick={apply}>{busy === 'apply' ? 'لحظة…' : 'طبّق التوزيع'}</button>}
              <button type="button" className="stg-act quiet" onClick={() => setPlan(null)}>{plan.plan.length ? 'ألغِ المعاينة' : 'أغلق المعاينة'}</button>
            </div>
          </section>
        )}
        {(s.enabled || d.members.length > 0) && (
          <section className="stg-sec" aria-labelledby="ct-judges">
            <div className="stg-h"><h2 id="ct-judges">المحكّمون <b className="tm-c">{judges || ''}</b></h2>
              {s.enabled && canWrite && (
                <div className="stg-line-acts">
                  {first !== 'dry' && d.accepted > 0 && dryBtn}
                  {ex ? <ExportButton scope="panel" meta={{ kind: 'PNL', title: `لجنة التحكيم: ${cohort.name}`, sheet: 'الإسنادات', file: 'Panel' }} columns={EXPORT_COLS} contact={false} all={ex} noun="إسناد" className="stg-act" />
                    : d.items !== 0 && <button type="button" className="stg-act" disabled={!!busy} onClick={prepare}>حضّر التصدير</button>}
                </div>
              )}</div>
            {d.members.length > 0
              ? <ul className="tm-rows" data-testid="panel-members">{d.members.map((m) => <Judge key={m.expert_id} m={m} canWrite={canWrite} busy={!!busy} full={d.seats_left < 1} onAct={member} />)}</ul>
              : <p className="stg-m">يظهر هنا من تطوّع أو رُشّح من فريق الدفعة.</p>}
            {fair && <p className="stg-m tm-fair" data-testid="panel-load">أكثرهم حملًا عليه {initiativesAr(d.load.max)}، وأقلهم {d.load.min ? initiativesAr(d.load.min) : 'بلا إسناد'}، والمتوقع لكل محكّم {initiativesAr(d.capacity)}.</p>}
          </section>
        )}
      </div>
    </Sheet>
  );
}
