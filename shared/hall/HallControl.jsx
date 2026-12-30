// ════════════════════════════════════════════════════════════════
// تحكم القاعة الحية: المكوّن المشترك بين لوحة الإدارة وبوابة الخبير (المرحلة 9)
// ════════════════════════════════════════════════════════════════
// يقود القاعة مرحلة مرحلة (الدخول، التدريب، التقسيم، الجولة، الكشف) أو يفتحها ذاتية، ويقسّم الفرق
// ويسند القائد والشخصية ويغلقها. التحديث كل ثانيتين بسؤال خفيف عن رقم النسخة ما دامت قاعة قائمة،
// وكل 15 ثانية بلا قاعة (POLL_MS).
// لا يعرف من ينادي: call(key, body) تربطه اللوحة بإجراءات admin.hall-* والبوابة بـxp.hall-*، والخادم
// يقيّد الخبير بدفعاته. أصناف CSS تُمرَّر (ui) لأن للتطبيقين نظامي أنماط مختلفين.
import React, { useEffect, useRef, useState } from 'react';
import HallView, { TEAM_AR, TEAM_COLOR, Q_AR, OPT_AR, CONF_AR } from './HallView.jsx';
import { HALL_SPLIT_AR, HALL_STAGE_AR, hallWorkshopLabel, publicView } from '../../supabase/functions/leaders-api/hall.js';
import { timerLabel } from './HallTimer.jsx';
import { STEPS, useHall } from './useHall.js';

// ثابت لا يُنشأ مع كل رسم: toast في تبعيات التحميل
const NOOP = () => {};
export const HALL_UI_ADMIN = { card: 'la-card', row: 'la-row', muted: 'la-muted', chip: 'la-chip', link: 'la-link', btn: 'btn-sm primary', ghost: 'btn-sm ghost', fields: 'la-adj-row', ok: 'ok' };

export default function HallControl({ cohortId, call, canWrite = true, toast = NOOP, confirm, ui = HALL_UI_ADMIN }) {
  const [sel, setSel] = useState(null);
  const [form, setForm] = useState({ mode: 'live', topic_id: '', workshop_session_id: '' });
  const [q, setQ] = useState('');
  const [only, setOnly] = useState('all');
  const [role, setRole] = useState(null);     // نص الشخصية وهي تُسند
  const [need, setNeed] = useState(false);    // فتح بلا موضوع
  const topicBox = useRef(null);
  const panel = useRef(null);
  const bar = useRef(null);
  const u = ui;
  const { v, busy, held, left, picked, setPick, main, act, reveal, next, show, close, goStage, doSplit, keep } = useHall({
    cohortId, call, toast, confirm, focusOf: (key) => (key === 'assign' ? panel.current : bar.current), onActed: (key) => { if (key === 'assign') setRole(null); } });
  useEffect(() => { setSel(null); }, [cohortId]);
  // من يُختار من العرض لوحه أسفل الصفحة: يُنقل إليه البصر والتركيز. وفي ملء الشاشة لا يتحرك شيء
  useEffect(() => { setRole(null); if (sel && !document.fullscreenElement) { panel.current?.focus({ preventScroll: true }); panel.current?.scrollIntoView?.({ block: 'nearest' }); } }, [sel]);
  const big = () => {
    const el = document.querySelector('.hall-screen');
    const no = () => toast('هذا المتصفح لا يعرض ملء الشاشة. افتح القاعة من حاسوب موصول بشاشة العرض.', true);
    if (!el?.requestFullscreen) return no();
    return Promise.resolve(el.requestFullscreen()).catch(no);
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
                      ? <button ref={main} className={u.btn} disabled={busy} aria-disabled={held || undefined} onClick={() => reveal()}>اكشف المفتاح</button>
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
