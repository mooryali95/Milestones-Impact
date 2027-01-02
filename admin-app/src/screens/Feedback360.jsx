// ════════════════════════════════════════════════════════════════
// تقييم 360 في اللوحة: حالة الدورات ونسب الاستجابة بلا نتيجة فرد، وإغلاق نافذة مبكرًا
// ════════════════════════════════════════════════════════════════
// (تصور 2026-11-11، اعتمده المالك) للتطوير وحده. الحدود والمهل من «الإعدادات العامة» (المجموعة feedback360).
// الأعداد من groupCounts نفسها التي يرى بها المشارك والمستشار (feedback360.js). المشهد يقول ما ينتظر الإدارة، وتبويباته حالات
// الدورة، ولكل صف فعل واحد ظاهر بحسب حاله وبقية أفعاله في ⋯. التقرير في Feedback360Report.jsx، والحساب في f360-view.js
import React, { useCallback, useEffect, useState } from 'react';
import '../f360-stage.css';
import { date, isSuperAdmin, L } from '../leaders.js';
import { LoadError, Spinner, useUI } from '../ui.jsx';
import { readQuery, writeQuery } from '../route.js';
import { CYCLE_AR, CYCLE_LIMIT, CYCLE_TABS, cyclesIn, firstTab, groupsAr, HINT_AR, listed, ratersAr, responseOf, sayOf, TAB_KEYS } from '../f360-view.js';
import { Stage, StagePage } from '../Stage.jsx';
import { countAr, DECIDER_AR } from '../../../supabase/functions/leaders-api/labels.js';
import Feedback360Report from './Feedback360Report.jsx';
import { MoreMenu } from './PersonShell.jsx';

// الحالة المرشَّحة من العنوان، فتبقى بعد التحديث والرجوع والمشاركة
const tabOfQuery = () => { const s = new URLSearchParams(readQuery()).get('status') || ''; return TAB_KEYS.includes(s) ? s : null; };
const WAVE_AR = { t1: 'الموجة الأولى', t2: 'الموجة الثانية' };
const TITLE = 'تقييم 360';

function Row({ c, all, act, more, onPerson }) {
  const name = c.participant || 'مشارك بلا اسم';
  const decider = DECIDER_AR[c.released_as || c.approved_as], groups = groupsAr(c);
  return (
    <li>
      <p className="stg-v f3-n">{c.invited > 0 && (listed(c) ? <>{c.invited} <small>{ratersAr(c.invited).replace(/^\d+ /, '')}</small></> : <><span className="sr-only">أرسل </span>{c.submitted ?? 0} <small>من {c.invited}</small></>)}</p>
      <p className="stg-n"><button type="button" className="stg-open" onClick={() => onPerson?.(c.participant_id)}>{name}</button><small>{[WAVE_AR[c.wave], c.is_test && 'حساب اختبار'].filter(Boolean).join('، ')}</small></p>
      <p className="f3-what">{all && <span>{CYCLE_AR[c.status] || c.status_ar}</span>}{groups.length > 0 && <span>{groups.map((g, i) => <React.Fragment key={g}><i>{g}{i < groups.length - 1 && '،'}</i> </React.Fragment>)}</span>}
        <small>{[c.closes_at && `الإغلاق ${date(c.closes_at)}`, decider && `من قرر: ${decider}`].filter(Boolean).map((t, i) => <React.Fragment key={t}>{i > 0 && '، '}<i>{t}</i></React.Fragment>)}</small></p>
      <div className="f3-acts">
        {act && <button type="button" className="stg-act" aria-label={act.label === 'التقرير' ? `تقرير ${name}` : `${act.label}: ${name}`} onClick={act.run}>{act.label}</button>}
        {more.length > 0 && <MoreMenu label={`إجراءات أخرى: ${name}`} items={more} />}
      </div>
    </li>
  );
}

// عمود الاستجابة: للتبويب المفتوح، بالمجموعات من الأعداد نفسها في الصفوف
function Response({ r }) {
  return (
    <section aria-labelledby="f3-resp">
      <h2 id="f3-resp">استجابة المقيّمين</h2>
      <p className="stg-v f3-pct"><bdi dir="ltr">{r.pct}٪</bdi></p>
      <p className="stg-m">أرسل {r.submitted} من {r.invited}</p>
      <ul className="f3-groups">
        {r.groups.map((g) => (
          <li key={g.key}><p><span>{g.label}</span><b>{g.submitted} من {g.invited}</b></p><i aria-hidden="true"><i style={{ inlineSize: `${(g.submitted / g.invited) * 100}%` }} /></i></li>
        ))}
      </ul>
    </section>
  );
}

export default function Feedback360({ canWrite, onPerson }) {
  const { toast, confirm, prompt } = useUI();
  const [d, setD] = useState(null);
  const [picked, setPicked] = useState(tabOfQuery);
  const [part, setPart] = useState(null); // حالة واحدة قُرئت وحدها حين تبلغ القائمة حدها
  const [view, setView] = useState(null);
  const load = useCallback(() => L('admin.f360', {}).then(setD), []);
  useEffect(() => { load(); }, [load]);
  // رابط آخر إلى الصفحة نفسها وهي مفتوحة (من البحث أو «ينتظرني») يحمل حاله
  useEffect(() => { const on = () => setPicked(tabOfQuery()); window.addEventListener('hashchange', on); return () => window.removeEventListener('hashchange', on); }, []);

  const cycles = d?.success && Array.isArray(d.cycles) ? d.cycles : null;
  const full = cycles?.length >= CYCLE_LIMIT;
  const tab = picked || (cycles ? firstTab(cycles) : 'all');
  const alone = full && tab !== 'all';
  useEffect(() => {
    if (!alone) return undefined;
    let live = true;
    setPart(null);
    L('admin.f360', { status: tab }).then((r) => { if (live) setPart({ tab, r }); });
    return () => { live = false; };
  }, [alone, tab, d]);
  const pick = (k) => { setPicked(k); writeQuery(`status=${k}`); };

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
  // محو مقيّم بطلبه: بالبريد الذي كتب منه، ويُقال أثره قبل التنفيذ بالأعداد وحدها، فلا يُعرض من قيّم
  const erase = async () => {
    const email = await prompt('ما البريد الذي أرسل منه المقيّم طلب الحذف؟', '', { need: 'اكتب البريد', ok: 'ابحث' });
    if (!email) return;
    const f = await L('admin.f360-rater-find', { email });
    if (!f.success) { toast(f.message, 'error'); return; }
    const rest = f.impact > 0 && `له في قياس الأثر ${countAr(f.impact, 'تقدير واحد', 'تقديران', 'تقديرات', 'تقديرًا')}، ولا يشمل هذا الحذف قياس الأثر.`;
    const named = f.agreements > 0 && 'واسمه وبريده في اتفاق تعلم أُرسل إليه، ولا يشمله هذا الحذف.';
    if (!f.cycles && !f.archived) { toast(['لا تقدير لهذا البريد في تقييم 360.', rest, named].filter(Boolean).join(' '), 'error'); return; }
    const early = f.cycles - f.reported;
    const lines = [f.cycles > 0 && `يُحذف اسمه وبريده وتقديره وملاحظاته من ${countAr(f.cycles, 'دورة واحدة', 'دورتين', 'دورات', 'دورة')}.`,
      early > 0 && f.reported > 0 && 'ما لم يُعدّ تقريره يُحسب بدونه.', early > 0 && !f.reported && 'لم يُعدّ التقرير بعد، فيُحسب بدونه.',
      f.reported > 0 && 'ما أُعدّ تقريره تبقى متوسطاته كما هي.', f.manager && 'هو المدير المباشر، فيُحذف عموده من التقرير.', f.archived > 0 && 'وتُحذف نسخته المحفوظة في سجل دمج الحسابات.', rest, named].filter(Boolean);
    if (!(await confirm(`تُحذف بيانات ${f.email} نهائيًا؟`, { danger: true, ok: 'احذف نهائيًا', lines }))) return;
    const r = await L('admin.f360-rater-erase', { email: f.email });
    toast(r.success ? 'حُذفت بيانات المقيّم من تقييم 360' : r.message, !r.success && 'error');
    if (r.success) load();
  };
  // [الفعل الظاهر، وبقية الأفعال] بحسب الحال، ولمن يكتب وحده
  const actsOf = (c) => {
    const report = { label: 'التقرير', run: () => setView(c) };
    const of = canWrite && {
      approval: [{ label: 'اعتمد القائمة', run: () => decide(c, 'approve') }, { label: 'أعدها بملاحظة', run: () => decide(c, 'return') }],
      open: [{ label: 'أغلق الآن', run: () => close(c) }],
      closed: [{ label: 'سلّم التقرير', run: () => release(c) }, report],
      released: [report],
    }[c.status];
    return of || [];
  };

  const own = alone && part?.tab === tab ? part.r : null; // رد حالة أخرى لا يُعرض لحظة تحت هذه
  const source = alone ? (own?.success && Array.isArray(own.cycles) ? own.cycles : null) : cycles;
  const rows = source && cyclesIn(source, tab);
  const failed = [d, own].find((r) => r && !(r.success && Array.isArray(r.cycles)));
  const resp = rows && responseOf(rows);
  const oldest = canWrite && rows?.length > 0 && { approval: ['اعتمد الأقدم', () => decide(rows[0], 'approve')], closed: ['سلّم الأقدم', () => release(rows[0])] }[tab];
  return (
    <>
      <Stage low className="f3-stage" title={TITLE} busy={!rows && !failed} say={failed ? 'تعذّرت قراءة الدورات' : rows ? sayOf(tab, rows.length, canWrite) : 'نقرأ الدورات'}
        sub="للتطوير وحده، ولا تظهر هنا نتيجة فرد" act={oldest && <button type="button" className="stg-go" onClick={oldest[1]}>{oldest[0]}</button>}
        tabs={CYCLE_TABS.map(([key, label]) => ({ key, label, n: (!full && cycles && cyclesIn(cycles, key).length) || null }))} on={tab} onTab={pick} tabsLabel="حالة الدورة" aria="f3" />
      <StagePage className="f3-pg" sideLabel="الاستجابة وطريقة العمل" side={<>
        {resp && <Response r={resp} />}
        <section className={resp ? 'stg-sec' : undefined} aria-labelledby="f3-how">
          <h2 id="f3-how">كيف يعمل؟</h2>
          <p className="stg-m">للتطوير وحده: لا يدخل التقييم الختامي ولا الشهادة ولا ما تراه الجهة عن الفرد. لا تظهر هنا نتيجة فرد؛ فتح تقرير فرد للدعم الفني يُسجَّل باسمك.</p>
        </section>
        {canWrite && isSuperAdmin() && (
          <section className="stg-sec" aria-labelledby="f3-erase">
            <h2 id="f3-erase">طلب حذف من مقيّم</h2>
            <p className="stg-m">يراسلك المقيّم من بريده، فتُحذف بياناته وتبقى متوسطات ما أُعدّ من التقارير.</p>
            <button type="button" className="stg-act f3-erase" onClick={erase}>احذف بيانات مقيّم</button>
          </section>)}</>}>
        <div role="tabpanel" id={`f3-panel-${tab}`} aria-labelledby={`f3-tab-${tab}`}>
          {d?.success && d.ready === false && <p className="stg-m" role="status">جدول دورات 360 لم يُرحَّل بعد، فلا دورات.</p>}
          {failed ? <LoadError message={failed.success ? 'لم تصل الدورات.' : failed.message} onRetry={load} /> : !rows ? <Spinner /> : <>
            {full && <p className="stg-m f3-cap">{`المعروض أحدث ${CYCLE_LIMIT} دورة. افتح حالة بعينها لترى ما فيها.`}</p>}
            {rows.length > 0 ? <ul className="stg-rows f3-rows">{rows.map((c) => { const [act, ...more] = actsOf(c); return <Row key={c.id} c={c} all={tab === 'all'} act={act} more={more} onPerson={onPerson} />; })}</ul>
              : d.ready !== false && HINT_AR[tab] && <p className="stg-m">{HINT_AR[tab]}</p>}
          </>}
        </div>
      </StagePage>
      {view && <Feedback360Report c={view} onClose={() => setView(null)} />}
    </>
  );
}
