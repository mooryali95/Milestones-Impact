// ════════════════════════════════════════════════════════════════
// تحكم القاعة الحية: المكوّن المشترك بين لوحة الإدارة وبوابة الخبير (المرحلة 9)
// ════════════════════════════════════════════════════════════════
// يقود القاعة مرحلة مرحلة (الدخول، التدريب، التقسيم، الجولة، الكشف) أو يفتحها ذاتية، ويقسّم الفرق
// ويسند القائد والشخصية ويغلقها. التحديث كل ثانيتين بسؤال خفيف عن رقم النسخة ما دامت قاعة قائمة،
// وكل 15 ثانية بلا قاعة (POLL_MS).
// لا يعرف من ينادي: call(key, body) تربطه اللوحة بإجراءات admin.hall-* والبوابة بـxp.hall-*، والخادم
// يقيّد الخبير بدفعاته. أصناف CSS تُمرَّر (ui) لأن للتطبيقين نظامي أنماط مختلفين.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import HallView, { TEAM_AR, TEAM_COLOR, Q_AR, OPT_AR, CONF_AR } from './HallView.jsx';
import { HALL_SPLIT_AR, HALL_STAGE_AR, hallWorkshopLabel, publicView } from '../../supabase/functions/leaders-api/hall.js';
import { useHallTimer, timerLabel } from './HallTimer.jsx';
import { POLL_FAIL_LIMIT } from '../../leaders-app/src/hallPoll.js';

export const POLL_MS = Object.freeze({ live: 2000, idle: 15000 });
// الحضور يتقادم بالوقت بلا نسخة جديدة، فيُقرأ كاملًا كل عشرة أسئلة (20 ثانية) لا بالنسخة وحدها
const FULL_EVERY = 10;
// بعد كل خطوة تُعرض على الجميع: نقرة ثانية سهوًا لا تصير خطوة ثانية
export const HOLD_MS = 1500;
// ثابت لا يُنشأ مع كل رسم: toast في تبعيات التحميل
const NOOP = () => {};
const STEPS = ['enter', 'train', 'split', 'round', 'reveal'];
export const HALL_UI_ADMIN = { card: 'la-card', row: 'la-row', muted: 'la-muted', chip: 'la-chip', link: 'la-link', btn: 'btn-sm primary', ghost: 'btn-sm ghost', fields: 'la-adj-row', ok: 'ok' };
// أصناف تطبيق القادة في ملف صغير (hall-ui.js) فيستوردها من يحمّل المكوّن كسولًا دون حمله
export { HALL_UI_APP } from './hall-ui.js';

export default function HallControl({ cohortId, call, canWrite = true, toast = NOOP, confirm, ui = HALL_UI_ADMIN }) {
  const [v, setV] = useState(null);
  const [busy, setBusy] = useState(false);
  const [sel, setSel] = useState(null);
  const [form, setForm] = useState({ mode: 'live', topic_id: '', workshop_session_id: '' });
  const [q, setQ] = useState('');
  const [only, setOnly] = useState('all');
  const [pick, setPick] = useState('');       // جملة اختيرت ولم تُعرض بعد
  const [role, setRole] = useState(null);     // نص الشخصية وهي تُسند
  const [need, setNeed] = useState(false);    // فتح بلا موضوع
  const [held, setHeld] = useState(false);
  const hold = useRef(0);
  const main = useRef(null);
  const topicBox = useRef(null);
  const panel = useRef(null);
  const bar = useRef(null);
  const polls = useRef(0);
  const now = useRef(null);                   // آخر حالة، لما يُسأل عنه ثم يُنفَّذ بعد لحظات
  now.current = v;
  const ver = useRef(0);
  const fails = useRef(0);
  // تسلسل الإجراءات: سؤال دوري تزامن مع إجراء (أُرسل قبل اكتماله) يحمل حالة أقدم من نتيجة الإجراء فيُهمل،
  // وإلا أعاد القاعة المغلقة مفتوحة حتى السؤال التالي (التُقط في CI بعد عودة Actions، 2026-11-11)
  const seq = useRef(0);
  const u = ui;

  const load = useCallback(async (force) => {
    if (!cohortId) return;
    const at = seq.current;
    const r = await call('state', { cohort_id: cohortId, since: force || (polls.current += 1) % FULL_EVERY === 0 ? 0 : ver.current });
    if (at !== seq.current) return;
    // إخفاق عابر في السؤال الدوري يصلحه السؤال التالي؛ يُبلَّغ عند أول تحميل، أو حين يتوالى (مرة لا كل ثانيتين)
    if (!r.success) { fails.current += 1; if (force || fails.current === POLL_FAIL_LIMIT) toast(r.message, true); return; }
    fails.current = 0;
    if (r.unchanged) return;
    ver.current = r.session?.version || 0;
    setV(r);
  }, [cohortId, call, toast]);
  useEffect(() => { ver.current = 0; setV(null); setPick(''); setSel(null); load(true); }, [load]);
  // الإيقاع من الحال: قاعة قائمة تُتبع كل ثانيتين، وبلا قاعة يكفي سؤال متباعد يكشف قاعة فُتحت من مكان آخر
  const every = v?.session && v.session.stage !== 'closed' ? POLL_MS.live : POLL_MS.idle;
  useEffect(() => { const t = setInterval(() => { if (!document.hidden) load(); }, every); return () => clearInterval(t); }, [load, every]);

  useEffect(() => () => clearTimeout(hold.current), []);
  // الزر الرئيسي يتبدّل في مكانه مع الجملة والكشف، ولو جاءا من جهاز آخر: لحظة لا يقبل فيها نقرة قُصد بها ما قبله
  const face = `${v?.session?.id || ''}:${v?.sentence?.id || ''}:${!!v?.revealed}`;
  const faced = useRef(face);
  useEffect(() => {
    if (faced.current === face) return;
    const first = faced.current.startsWith(':');
    faced.current = face;
    if (first) return;
    setHeld(true); clearTimeout(hold.current); hold.current = setTimeout(() => setHeld(false), HOLD_MS);
  }, [face]);
  // من يُختار من العرض لوحه أسفل الصفحة: يُنقل إليه البصر والتركيز. وفي ملء الشاشة لا يتحرك شيء
  useEffect(() => { setRole(null); if (sel && !document.fullscreenElement) { panel.current?.focus({ preventScroll: true }); panel.current?.scrollIntoView?.({ block: 'nearest' }); } }, [sel]);

  const act = async (key, body, ok) => {
    const from = document.activeElement;
    setBusy(true);
    seq.current += 1;
    const r = await call(key, body);
    seq.current += 1;
    setBusy(false);
    // الزر يُعطَّل أثناء الطلب فيسقط تركيزه: يعود إليه، نجح الفعل أو تعذّر. وإن زال الزر فإلى الخطوة التالية بعد خطوة، وإلى اللوح بعد إسناد
    setTimeout(() => { if (!document.activeElement || document.activeElement === document.body) (from?.isConnected && !from.disabled ? from : key === 'step' ? main.current : key === 'assign' ? panel.current : bar.current)?.focus?.({ preventScroll: true }); }, 0);
    // toast(نص، خطأ؟): البوابة تعرض الخطأ تنبيهًا لا نجاحًا (اللوحة تتجاهل المعامل الثاني)
    if (!r.success) return toast(r.message, true);
    if (ok) toast(ok);
    // نتيجة كتابة الحضور عند الإغلاق تُقال للخبير صريحة: كم كُتب، أو لماذا لم يُكتب
    if (key === 'close' && r.attendance) {
      const t = r.attendance;
      toast(t.written ? `أُغلقت القاعة، وحضور ${t.written} مشاركًا مكتوب في «${t.workshop}»`
        : t.reason === 'no_workshop' ? 'أُغلقت القاعة. لم تُربط بجلسة ورشة، فلم يُكتب حضور؛ سجّله من ورقة الحضور'
          : t.reason === 'no_rounds' ? 'أُغلقت القاعة. لم تُكشف جولة، فلم يُكتب حضور؛ سجّله من ورقة الحضور'
            : t.reason === 'not_written' ? 'أُغلقت القاعة، وتعذّر حفظ الحضور؛ سجّله من ورقة الحضور'
              : 'أُغلقت القاعة، ولم يُكتب حضور: لم يُجب أحد عن 60% من الجولات. سجّله من ورقة الحضور', t.reason === 'not_written');
    }
    ver.current = r.session?.version || 0; setV(r);
    if (key === 'assign') setRole(null);
    // الجملة المختارة تبقى مع إسناد قائد أو تمديد وقت، وتزول حين تُعرض جملة
    if (body.sentence_id || body.next) setPick('');
  };
  const left = useHallTimer(v);
  // اختيار من قائمة موضوع آخر (دفعة أخرى، أو قاعة أُعيد فتحها) لا يُعرض
  const picked = (v?.sentences || []).some((x) => x.id === pick) ? pick : '';
  // التأكيد لوح التطبيق المضيف (confirm: askConfirm في القادة، useUI().confirm في الإدارة)، وزره يحمل الفعل.
  // بلا لوح لا يُنفَّذ الفعل الراجع: الأمان أن يبقى ما يراه المشاركون كما هو
  const sure = (text, ok) => (confirm ? confirm(text, { danger: true, ok }) : Promise.resolve(false));
  // الرجوع إلى مرحلة سابقة وإعادة التقسيم يغيّران ما يراه الخمسون في لحظة، فيُؤكَّدان
  const running = v?.session?.stage === 'round' && !!v?.sentence && !v?.revealed;
  // الكشف لا رجوع فيه: يُسأل عنه ما دامت الإجابة مفتوحة لمن لم يجب، ولا يُسأل بعد انتهاء الوقت أو اكتمال الإجابات
  const reveal = async () => {
    if (held) return;
    const asked = v.sentence?.id, self = v.session.mode === 'self';
    // المسار الذاتي لا يقفل الإجابة بالوقت، فالكشف فيه يُسأل عنه دائمًا
    if (v.sentence && !v.revealed && (self || left !== 0) && v.answered < v.total
      && !(await sure(`أجاب ${v.answered} من ${v.total}${left && !self ? `، وبقي من الوقت ${timerLabel(left)}` : ''}. بعد الكشف لا تُقبل إجابة، ولا رجوع عنه. متابعة؟`, 'اكشف المفتاح'))) return;
    if (now.current?.sentence?.id !== asked || now.current?.revealed !== v.revealed) { toast('تغيّرت الجملة المعروضة من جهاز آخر، فلم يُكشف شيء. راجعها ثم اكشف.', true); return; }
    act('step', { session_id: v.session.id, stage: 'reveal' });
  };
  const next = () => { if (!held) act('step', { session_id: v.session.id, next: true }, 'جولة جديدة وقائد جديد'); };
  const show = async () => {
    if (held) return;
    if (!picked) return;
    if (running && v.session.mode !== 'self' && !(await sure('لم يُكشف مفتاح الجملة المعروضة. الانتقال إلى غيرها يوقف إجابتها عند الجميع، ولا تُحسب في الحضور. متابعة؟', 'اعرض الجملة المختارة'))) return;
    act('step', { session_id: v.session.id, sentence_id: picked, stage: 'round' });
  };
  const close = async () => {
    const a = v.session.mode === 'live' && v.attendance;
    const att = !a ? '' : !a.workshop ? ' ولا يُكتب حضور، فالقاعة لم تُربط بجلسة ورشة.' : !a.rounds ? ' ولا يُكتب حضور، فلم تُكشف جولة.' : ` ويُكتب حضور ${a.eligible} من ${a.total} في «${a.workshop.title}».`;
    if (await sure(`تُغلق القاعة عند كل المشاركين. تبقى الإجابات والفرق محفوظة.${att}`, 'أغلق القاعة')) act('close', { session_id: v.session.id });
  };
  const big = () => {
    const el = document.querySelector('.hall-screen');
    const no = () => toast('هذا المتصفح لا يعرض ملء الشاشة. افتح القاعة من حاسوب موصول بشاشة العرض.', true);
    if (!el?.requestFullscreen) return no();
    return Promise.resolve(el.requestFullscreen()).catch(no);
  };
  const goStage = async (k) => {
    if (k === v.session.stage) return;
    if (k === 'reveal') { reveal(); return; }
    if (STEPS.indexOf(k) < STEPS.indexOf(v.session.stage) && !(await sure(`ترجع القاعة من «${HALL_STAGE_AR[v.session.stage]}» إلى «${HALL_STAGE_AR[k]}» عند كل المشاركين. متابعة؟`, `ارجع إلى «${HALL_STAGE_AR[k]}»`))) return;
    act('step', { session_id: v.session.id, stage: k });
  };
  const doSplit = async (k) => {
    const seated = (v.people || []).filter((p) => p.team).length;
    const auto = k === 'mixed' || k === 'level';
    // كل طرق التقسيم تنقل القاعة إلى مرحلته، ولو كانت جولة جارية
    const stop = running && v.session.mode !== 'self' ? 'الجولة جارية، والتقسيم يوقف إجابتها عند الجميع. ' : STEPS.indexOf(v.session.stage) > STEPS.indexOf('split') ? 'ترجع القاعة إلى «التقسيم» عند كل المشاركين. ' : '';
    if (auto && !seated && v.previous) { if (!(await sure(`${stop}للدفعة فرق من جلسة سابقة، والتوزيع الآلي يستبدلها بفرق وطاولات جديدة. لإبقائها تراجع واختر «أبقِ الفرق السابقة». متابعة؟`, 'أعد التوزيع'))) return; }
    else if (seated && auto) { if (!(await sure(`${stop}${seated} مشاركًا في فرقهم وطاولاتهم الآن. التوزيع الآلي يعيد توزيعهم جميعًا ويغيّر طاولاتهم. متابعة؟`, 'أعد التوزيع'))) return; }
    else if (stop && !(await sure(`${stop}متابعة؟`, 'انتقل إلى التقسيم'))) return;
    act('split', { session_id: v.session.id, method: k }, k === 'choose' ? 'يختار المشاركون فرقهم الآن من جوالاتهم' : 'وُزّعت الفرق والطاولات');
  };

  // فرق الجلسة السابقة تُعرض على الخبير ما لم يوزّع في هذه الجلسة ولم تبدأ جولاتها، والمشارك لا يراها حتى تُبقى
  const keep = async () => {
    if (STEPS.indexOf(v.session.stage) > STEPS.indexOf('split') && !(await sure(`${running ? 'الجولة جارية، والتقسيم يوقف إجابتها عند الجميع. ' : 'ترجع القاعة إلى «التقسيم» عند كل المشاركين. '}متابعة؟`, 'انتقل إلى التقسيم'))) return;
    act('split', { session_id: v.session.id, method: 'keep' }, 'بقيت الفرق السابقة، ويراها المشاركون الآن');
  };

  if (!cohortId) return null;
  if (!v) return <p className={u.muted}>جارٍ التحميل…</p>;
  const sess = v.session;
  const sid = sess?.id;
  const person = sel && v.people?.find((p) => p.id === sel);
  // الخادم يقول إن كانت إدارة القاعة ممنوحة لخبير الدفعة: من لا يملكها يرى حالها بلا أزرار تُرفض
  const can = canWrite && v.can_control !== false;
  const topics = v.topics || [];
  const topic = form.topic_id || (topics.length === 1 ? topics[0].id : '');
  const openHall = () => {
    if (!topic) { setNeed(true); topicBox.current?.focus(); return; }
    act('open', { cohort_id: cohortId, mode: form.mode, topic_id: topic, ...(form.workshop_session_id ? { workshop_session_id: form.workshop_session_id } : {}) }, 'فُتحت القاعة');
  };
  const list = v.sentences || [];
  const last = !!v.sentence && list.length > 0 && list[list.length - 1].id === v.sentence.id;

  return (
    <div className="hall-admin">
      {sess && <div className={`${u.row} between`}><span className={`${u.chip} ${u.ok}`}>{sess.mode === 'self' ? 'المسار الذاتي' : 'القاعة الحية'}</span>
        <span className="hall-code">رمز الدخول <b dir="ltr">{sess.code}</b></span></div>}

      {!can && canWrite && <p className={u.muted}>إدارة القاعة لهذه الدفعة عند إدارة البرنامج.{sess ? ' ترى حالها هنا.' : ''}</p>}

      {!sess && !can && <p>لا قاعة مفتوحة لهذه الدفعة</p>}
      {!sess && can && (
        <section className={u.card}>
          <h3>لا قاعة مفتوحة لهذه الدفعة</h3>
          <div className={u.fields}>
            <label className="field"><span>النمط</span>
              <select className="input" aria-label="نمط القاعة" value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value })}>
                <option value="live">القاعة الحية: تقودها مرحلة مرحلة على شاشة العرض</option>
                <option value="self">المسار الذاتي: تبقى الفرق، والجمل مفتوحة للعمل دون اجتماع</option>
              </select></label>
            <label className="field"><span>موضوع «كاتون» للجلسة</span>
              <select ref={topicBox} className="input" aria-label="موضوع الجلسة" aria-required="true" aria-invalid={(need && !topic) || undefined} aria-describedby={need && !topic ? 'hall-need' : undefined}
                value={topic} disabled={!topics.length} onChange={(e) => setForm({ ...form, topic_id: e.target.value })}>
                <option value="">{topics.length ? 'اختر الموضوع' : 'لا موضوع منشورًا'}</option>
                {topics.map((t) => <option key={t.id} value={t.id}>{t.title_ar}</option>)}
              </select>
              {!topics.length ? <small className={u.muted}>القاعة على موضوع منشور من بنك «كاتون». يُنشر من لوحة الإدارة، ثم تُفتح.</small>
                : need && !topic && <small id="hall-need" className="hall-need" role="alert">اختر موضوع الجلسة أولًا: منه تأتي جمل الجولات.</small>}</label>
          </div>
          {form.mode === 'live' && (
            <label className="field"><span>جلسة الورشة التي يُكتب فيها الحضور</span>
              <select className="input" aria-label="جلسة الورشة" value={form.workshop_session_id} onChange={(e) => setForm({ ...form, workshop_session_id: e.target.value })}>
                <option value="">{(v.workshops || []).some((w) => w.open) ? 'الجلسة الجارية الآن (تلقائيًا)' : 'بلا جلسة: لا يُكتب حضور من القاعة'}</option>
                {(v.workshops || []).map((w) => <option key={w.id} value={w.id}>{hallWorkshopLabel(w)}</option>)}
              </select>
              <small className={u.muted}>عند الإغلاق يُكتب حضور من شارك في 60% من الجولات المكشوفة، فيكتمل بند الورشة في رحلته.</small></label>
          )}
          <button className={u.btn} disabled={busy || !topics.length} onClick={openHall}>افتح القاعة</button>
        </section>
      )}

      {sess && (
        <>
          <div className="hall-stage-bar">
            {sess.mode === 'live' && STEPS.map((k, i) => (
              <button key={k} className={`step${sess.stage === k ? ' on' : ''}`} ref={sess.stage === k ? bar : undefined} aria-current={sess.stage === k ? 'step' : undefined} disabled={!can || busy || (k === 'reveal' && !v.sentence)}
                onClick={() => goStage(k)}><b>{i + 1}</b>{HALL_STAGE_AR[k]}</button>
            ))}
            <span className="grow" />
            {can && <button className={u.ghost} onClick={big}>اعرض على الشاشة الكبيرة</button>}
          </div>

          {/* شاشة العرض بما يراه المشاركون: لا أحكام أفراد ولا توزيع قبل الكشف، فتُعرض على البروجكتر بأمان */}
          <div className="hall-screen"><HallView view={publicView(v)} onPerson={(p) => setSel(p.id)} timer={timerLabel(left)} /></div>
          {can && !v.revealed && v.sentence && v.distribution && (
            <p className={u.muted} aria-live="polite">لك وحدك قبل الكشف: أجاب {v.answered} من {v.total} · صحيحة {(v.distribution.true1 || 0) + (v.distribution.true2 || 0) + (v.distribution.true3 || 0)} · خاطئة {(v.distribution.false1 || 0) + (v.distribution.false2 || 0) + (v.distribution.false3 || 0)}. لا يظهر هذا على شاشة العرض.</p>
          )}

          {can && (
            <div className="hall-controls">
              <section className={u.card}>
                <h4>التقسيم</h4>
                <div className={`${u.row} wrap`}>{Object.entries(HALL_SPLIT_AR).map(([k, l]) => (
                  <button key={k} className={sess.split_method === k ? u.btn : u.ghost} disabled={busy} onClick={() => doSplit(k)}>{l}</button>
                ))}</div>
                {v.previous > 0 && !['mixed', 'level'].includes(sess.split_method) && (
                  <div className="hall-before">
                    <p>فرق الجلسة السابقة: {Object.keys(v.teams).map((t) => [TEAM_AR[t], v.people.filter((p) => p.was === t).length]).filter(([, n]) => n).map(([l, n]) => `${l} ${n}`).join(' · ')}. لا يراها المشاركون حتى تبقيها أو تبدأ الجولة بلا توزيع.</p>
                    <button className={u.ghost} disabled={busy} onClick={keep}>أبقِ الفرق السابقة</button>
                  </div>
                )}
                <small className={u.muted}>التوزيع الآلي على الحاضرين: أربعة فرق، وكل فريق طاولات من خمسة إلى سبعة. القيادة أصغر الفرق، وقائد الجولة يتبدّل مع كل جولة، والمتأخر يُلحق بأصغر طاولة.</small>
              </section>
              <section className={u.card}>
                <h4>الجملة</h4>
                {!list.length && <p className={u.muted}>فُتحت هذه القاعة بلا موضوع، فلا جمل فيها. أغلقها وافتحها بموضوع.</p>}
                <select className="input" aria-label="الجملة المعروضة" value={picked || v.sentence?.id || ''} onChange={(e) => setPick(e.target.value)} disabled={busy || !list.length}>
                  <option value="">اختر الجملة</option>
                  {list.map((x) => <option key={x.id} value={x.id}>{x.sort}. {Q_AR[x.question]}{x.text_ar ? ` · ${x.text_ar.length > 60 ? `${x.text_ar.slice(0, 60)}…` : x.text_ar}` : ''}</option>)}
                </select>
                <div className={u.row}>
                  {picked && picked !== v.sentence?.id
                    ? <button className={u.btn} disabled={busy} aria-disabled={held || undefined} onClick={show}>اعرض الجملة المختارة</button>
                    : v.sentence && !v.revealed
                      ? <button ref={main} className={u.btn} disabled={busy} aria-disabled={held || undefined} onClick={reveal}>اكشف المفتاح</button>
                      : v.sentence && !last && <button ref={main} className={u.btn} disabled={busy} aria-disabled={held || undefined} onClick={next}>الجملة التالية ↞</button>}
                </div>
                {v.revealed && last && <p className={u.muted}>هذه آخر جملة في الموضوع. أغلق القاعة حين تنتهي.</p>}
                {left != null && !v.revealed && sess.mode !== 'self' && (
                  <div className={u.row} role="timer" aria-label="وقت الإجابة">
                    <b className={`hall-clock${left === 0 ? ' over' : ''}`}>{timerLabel(left)}</b>
                    <button className={u.ghost} disabled={busy} onClick={() => act('step', { session_id: sid, extend: 30 }, 'مُدّد الوقت 30 ثانية')}>+30 ثانية</button>
                  </div>
                )}
                {left === 0 && !v.revealed && sess.mode !== 'self' && <small className={u.muted}>أُقفلت الإجابة. اكشف المفتاح أو مدّد الوقت.</small>}
                {v.revealed && v.sentence?.explain_ar && <p className={u.muted}>{v.sentence.explain_ar}</p>}
              </section>
              <section className={u.card}>
                <h4>الحضور</h4>
                <div className="hall-teams">{Object.entries(v.teams).map(([t, x]) => (
                  <span key={t}><i style={{ background: TEAM_COLOR[t] }} />{TEAM_AR[t]}: {x.present}/{x.count}</span>
                ))}<span>بلا فريق: {v.people.filter((p) => !p.team).length}</span><span>✋ {v.people.filter((p) => p.hand).length}</span></div>
                {sess.mode === 'live' && v.attendance && (
                  <p className={u.muted}>{!v.attendance.workshop ? 'لم تُربط القاعة بجلسة ورشة، فلن يُكتب منها حضور.'
                    : !v.attendance.rounds ? `الحضور يُكتب في «${v.attendance.workshop.title}» عند الإغلاق، لمن يشارك في 60% من الجولات المكشوفة.`
                      : `لو أُغلقت الآن: حضور ${v.attendance.eligible} من ${v.attendance.total} في «${v.attendance.workshop.title}» (أجابوا عن ${v.attendance.need} من ${v.attendance.rounds} جولات على الأقل).`}</p>
                )}
                <button className={u.link} disabled={busy} onClick={close}>إغلاق القاعة</button>
              </section>
            </div>
          )}

          {(() => {
            const FILTERS = [['all', 'الكل', () => true], ['hand', '✋ رفعوا أيديهم', (p) => p.hand], ['pending', 'لم يجيبوا', (p) => p.present && !p.answered], ['away', 'خارج القاعة', (p) => !p.present], ['free', 'بلا فريق', (p) => !p.team]];
            const term = q.trim();
            const rows = v.people.filter((p) => FILTERS.find((f) => f[0] === only)[2](p) && (!term || p.name.includes(term)));
            return (
              <section className={`${u.card} hall-list`} aria-label="المشاركون في القاعة">
                <div className={`${u.row} wrap`}>
                  <h4>المشاركون <small className={u.muted}>· {rows.length} من {v.people.length}</small></h4>
                  <input className="input hall-search" type="search" aria-label="ابحث باسم المشارك" placeholder="ابحث بالاسم" value={q} onChange={(e) => setQ(e.target.value)} />
                </div>
                <div className={`${u.row} wrap`} role="group" aria-label="تصفية المشاركين">{FILTERS.map(([k, l, f]) => (
                  <button key={k} className={only === k ? u.btn : u.ghost} aria-pressed={only === k} onClick={() => setOnly(k)}>{l}{k !== 'all' ? ` ${v.people.filter(f).length}` : ''}</button>
                ))}</div>
                <ul className="hall-rows">{rows.map((p) => (
                  <li key={p.id}><button className={`hall-row${sel === p.id ? ' on' : ''}`} onClick={() => setSel(p.id)}>
                    <i style={{ background: p.team ? TEAM_COLOR[p.team] : 'transparent' }} /><b>{p.name}</b>
                    <span className={u.muted}>{[p.team ? TEAM_AR[p.team] : 'بلا فريق', p.table ? `طاولة ${p.table}` : null, p.leader ? 'القائد ♔' : null, p.hand ? '✋' : null, !p.present ? 'خارج القاعة' : null].filter(Boolean).join(' · ')}</span>
                  </button></li>
                ))}</ul>
                {!rows.length && <p className={u.muted}>لا أحد بهذه التصفية.</p>}
              </section>
            );
          })()}

          {person && (
            <aside ref={panel} tabIndex={-1} className={`${u.card} hall-person`} aria-label={person.name}>
              <div className={`${u.row} between`}><h3>{person.name}</h3><button className={u.link} onClick={() => setSel(null)}>إغلاق</button></div>
              <p className={u.muted}>{[person.title, person.org].filter(Boolean).join(' · ')}</p>
              <p>{person.team ? TEAM_AR[person.team] : person.was ? `بلا فريق · كان في ${TEAM_AR[person.was]}` : 'بلا فريق'}{person.table ? ` · طاولة ${person.table}` : ''}{person.leader ? ' · قائد الجولة ♔' : ''}{person.persona ? ` · يتقمّص: ${sess.persona_ar || ''}` : ''}</p>
              {(person.choice || person.stances?.length > 0) && <p>
                {person.choice ? `حكمه: ${person.choice === 'true' ? 'صحيحة' : 'خاطئة'}${person.confidence ? ` (${CONF_AR[person.confidence]})` : ''}` : 'بلا حكم'}
                {person.stances?.length ? ` · موقفه: ${person.stances.map((k) => OPT_AR[k]).join('، ')}` : ''}{person.note ? ` · «${person.note}»` : ''}</p>}
              {can && <div className={`${u.row} wrap`}>
                {Object.keys(TEAM_AR).filter((t) => t !== 'persona').map((t) => (
                  <button key={t} className={person.team === t ? u.btn : u.ghost} onClick={() => act('assign', { session_id: sid, participant_id: person.id, team: t })}>{TEAM_AR[t]}</button>
                ))}
                <button className={u.ghost} onClick={() => act('assign', { session_id: sid, participant_id: person.id, leader: true }, 'صار قائد الجولة')}>اجعله القائد ♔</button>
                {person.persona
                  ? <button className={u.ghost} onClick={() => act('assign', { session_id: sid, participant_id: person.id, persona: false })}>أنهِ الشخصية</button>
                  : <button className={u.ghost} aria-expanded={role != null} onClick={() => setRole(role == null ? sess.persona_ar || 'راعي المشروع' : null)}>الشخصية الافتراضية</button>}
              </div>}
              {can && role != null && !person.persona && (
                <form className={u.row} onSubmit={(e) => { e.preventDefault(); if (role.trim()) act('assign', { session_id: sid, participant_id: person.id, persona: true, persona_ar: role.trim() }, 'أُسندت الشخصية'); }}>
                  <label className="field"><span>أي شخصية يتقمّص؟ مثل راعي المشروع أو صانع القرار</span>
                    <input className="input" autoFocus maxLength={200} value={role} onChange={(e) => setRole(e.target.value)} /></label>
                  <button className={u.btn} disabled={busy || !role.trim()}>أسند الشخصية</button>
                </form>
              )}
            </aside>
          )}
        </>
      )}
    </div>
  );
}
