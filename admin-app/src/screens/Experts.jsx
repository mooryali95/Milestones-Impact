// ════════════════════════════════════════════════════════════════
// الخبراء: الشبكة بفلاترها، وطلبات الانضمام، وملف الخبير بأدواره وحالته
// ════════════════════════════════════════════════════════════════
// المرحلة الأولى من نظام الخبراء: الملف والأدوار والاعتماد. الإسناد والجلسات
// والساعات والتقييم تُبنى فوقه في المراحل التالية. سعر الساعة للإدارة وحدها.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { date, L } from '../leaders.js';
import { ActionError, Empty, LoadError, Missing, NoMatch, Spinner, useUI } from '../ui.jsx';
import { useLeaveGuard } from '../leave-guard.js';
import { Stage, StagePage } from '../Stage.jsx';
import ExportButton from '../ExportButton.jsx';
import FilterBar, { useFilters } from '../FilterBar.jsx';
import { applyFilters, decodeState, isFiltered, presetCounts, recallState, sortRows } from '../filters.js';
import { attentionCount, RequestsBoard, requestView } from './ExpertMatch.jsx';
import { readQuery, writeQuery } from '../route.js';
import { COACH_STATUS_ADMIN as COACH_AR, countAr, DIM_AR, EXPERT_ROLE_AR, EXPERT_STATUS, LEVEL_AR, RATE_TO_EXPERT } from '../../../supabase/functions/leaders-api/labels.js';
import { COMMITTEE_AR, committeeApplication, committeeApplicationAr, CONTENT_TRACK_AR, contentOnly, expertService } from '../../../supabase/functions/leaders-api/committees.js';
import { MIN_RATINGS } from '../../../supabase/functions/leaders-api/logic.js';
import { cohortStateAr } from '../methodology.js';
import { periodAr, scopeText } from '../team.js';
import EmailInput from '../../../shared/ui/EmailInput.jsx';
import { useRead } from './OverviewBoard.jsx';
import { BacklogFailed, Coverage, ExpertHead, ExpertRows } from './ExpertStage.jsx';
import { agoAr, ALL_VIEW, DEFAULT_SORT, EXPERT_VIEWS, expertSorts, expertTabs, isView, rolesAr, sortOptions } from '../expert-rows.js';
import { yearsExpAr } from '../../../supabase/functions/leaders-api/labels.js';

const ROLES = Object.entries(EXPERT_ROLE_AR);
const LANG = { ar: 'العربية', en: 'English' };
const ACT = { apply: 'قدّم طلب الانضمام', create: 'أُضيف', update: 'عُدّل الملف', invite: 'أُرسلت الدعوة', active: 'اعتُمد', paused: 'أُوقف مؤقتًا', suspended: 'أُوقف', rejected: 'لم يُقبل' };
// الحالات التالية المسموحة من كل حالة، بنص الزر (يطابق MOVES في experts.ts)
const NEXT = {
  applied: [['active', 'اعتماد', 'primary'], ['rejected', 'عدم القبول', 'ghost']],
  invited: [['active', 'اعتماد', 'primary'], ['rejected', 'إلغاء الدعوة', 'ghost']],
  active: [['paused', 'إيقاف مؤقت', 'ghost'], ['suspended', 'إيقاف', 'danger']],
  paused: [['active', 'إعادة التفعيل', 'primary'], ['suspended', 'إيقاف', 'danger']],
  suspended: [['active', 'إعادة التفعيل', 'primary']],
  rejected: [['active', 'اعتماد', 'primary']],
};
const EMPTY = { full_name: '', email: '', phone: '', title: '', bio: '', linkedin_url: '', roles: [], dimensions: [], levels: [], sectors: '', languages: ['ar'], weekly_hours: '', years_experience: '', hourly_rate: '', admin_note: '', committees: [] };

function Toggles({ value, options, onChange, disabled }) {
  const on = new Set(value || []);
  return (
    <div className="ex-toggles">{options.map(([k, l]) => (
      <label key={k} className={`ex-tg${on.has(k) ? ' on' : ''}`}>
        <input type="checkbox" checked={on.has(k)} disabled={disabled} onChange={() => { const n = new Set(on); if (n.has(k)) n.delete(k); else n.add(k); onChange([...n]); }} />{l}
      </label>
    ))}</div>
  );
}

// حقول المطابقة: للرحلة وحدها، فلا تُطلب ممن يخدم في اللجان وحدها ولا تُعرض في ملفه (تقليل البيانات)
const MATCH_EMPTY = { roles: [], levels: [], sectors: '', weekly_hours: '', hourly_rate: '' };
// المكتوب للمقارنة بالمحفوظ: ترتيب الخيارات المختارة ليس تعديلًا
const snap = (v, journey) => JSON.stringify([journey, Object.keys(v).sort().map((k) => [k, Array.isArray(v[k]) ? [...v[k]].sort() : v[k] ?? ''])]);
// نموذج الملف: الإضافة والتعديل بالحقول نفسها. خدمتاه من سجله الواحد (expertService): الرحلة بأدوارها، واللجان بعضويتها
function ExpertForm({ initial, isNew, canWrite, onSaved, onCancel, guard }) {
  const { toast, confirm } = useUI();
  const [v, setV] = useState(() => ({ ...EMPTY, ...initial, sectors: (initial?.sectors || []).join('، '), hourly_rate: initial?.hourly_rate ?? '', weekly_hours: initial?.weekly_hours ?? '', years_experience: initial?.years_experience ?? '' }));
  // خدمة الرحلة ظاهرة للجديد ولمن له دور، ومخفية لعضو اللجنة بلا دور حتى تُختار
  const [journey, setJourney] = useState(() => (isNew ? true : !contentOnly(initial)));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const now = snap(v, journey);
  const clean = useRef(now);
  const leave = useLeaveGuard(() => canWrite && now !== clean.current, confirm, 'في ملف الخبير');
  // ما يبدّل النموذج داخل الصفحة نفسها (تبويب في الشبكة) يسأل بالحارس نفسه
  useEffect(() => { if (guard) guard.current = leave; return () => { if (guard) guard.current = null; }; }, [guard, leave]);
  useEffect(() => { setErr(''); }, [now]);
  const set = (k) => (e) => setV({ ...v, [k]: e.target.value });
  // رفع خدمة الرحلة عن خبير له أدوار يمسح حقول المطابقة عند الحفظ ويُخرجه من ترشيحاتها وتكليفاتها، فيُسأل قبله
  const toggleJourney = async (on) => {
    if (!on && !isNew && (initial?.roles || []).length
      && !(await confirm('رفع خدمة الرحلة يمسح أدواره ومستوياته وقطاعاته وساعاته وسعره عند الحفظ، ويُخرجه من ترشيحات الرحلة وتكليفاتها. متابعة؟', { danger: true, ok: 'رفع خدمة الرحلة' }))) return;
    setJourney(on);
  };
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    const r = await L('admin.expert-save', { ...v, ...(journey ? {} : MATCH_EMPTY), ...(isNew ? {} : { id: initial.id }) });
    setBusy(false);
    if (!r.success) { setErr(r.message); return; }
    setErr('');
    clean.current = now;
    toast(isNew ? (r.invited ? 'أُضيف الخبير وأُرسلت دعوته' : 'أُضيف الخبير') : r.committees_ready === false ? 'حُفظ الملف. عضوية اللجنة تُحفظ بعد تطبيق ترحيلها' : 'حُفظ الملف');
    onSaved(r.expert);
  };
  return (
    <form className="ex-form" onSubmit={save}>
      <fieldset disabled={!canWrite || busy}>
        <h3>الهوية</h3>
        <div className="ex-grid">
          <label className="of-field"><span className="of-label">الاسم *</span><input required autoFocus={isNew} value={v.full_name} onChange={set('full_name')} maxLength={120} /></label>
          <label className="of-field"><span className="of-label">البريد {isNew ? '*' : ''}</span><EmailInput dir="ltr" type="email" required={isNew} disabled={!isNew} value={v.email} onChange={set('email')} /></label>
          <label className="of-field"><span className="of-label">المسمى المهني</span><input value={v.title || ''} onChange={set('title')} maxLength={160} placeholder="مثل: مستشار إدارة محافظ، PMP" /></label>
          <label className="of-field"><span className="of-label">الجوال</span><input dir="ltr" value={v.phone || ''} onChange={set('phone')} /></label>
          <label className="of-field"><span className="of-label">LinkedIn</span><input dir="ltr" value={v.linkedin_url || ''} onChange={set('linkedin_url')} placeholder="https://www.linkedin.com/in/…" /></label>
          <label className="of-field"><span className="of-label">سنوات الخبرة</span><input inputMode="numeric" value={v.years_experience} onChange={set('years_experience')} /></label>
        </div>
        <label className="of-field"><span className="of-label">نبذة عن الخبرة</span><textarea rows={4} value={v.bio || ''} onChange={set('bio')} maxLength={3000} /></label>

        <h3>الخدمة <small className="la-muted">· الأدوار للرحلة، والعضوية للكتاب الأم. يُعتمد بأحدهما أو بهما</small></h3>
        <label className="ex-tg-line"><input type="checkbox" checked={journey} onChange={(e) => toggleJourney(e.target.checked)} /> يخدم في رحلة المشاركين <small className="la-muted">(يُرشَّح ويُكلَّف بأدواره، ويوافق على سرية بيانات المشاركين عند أول دخول)</small></label>
        {!isNew && <label className="ex-tg-line"><input type="checkbox" checked={v.clean_download === true} onChange={(e) => setV({ ...v, clean_download: e.target.checked })} data-testid="ex-clean-download" /> تحميل بلا وسم <small className="la-muted">(يحمّل وثائق مشاركيه دون وسم حالتها، ويُسجَّل كل تحميل)</small></label>}
        <span className="of-label">لجان الحوكمة <small className="la-muted">· من يراجع المحتوى والقياس ويعتمده. المصدر الوحيد لعضوية اللجنتين، ويقرأ أعضاؤهما الكتاب الأم</small></span>
        <Toggles value={v.committees || []} options={Object.entries(COMMITTEE_AR)} onChange={(committees) => setV({ ...v, committees })} />

        <h3>{journey ? 'الأدوار والتخصص' : 'التخصص'}</h3>
        {journey && <>
          <span className="of-label">الأدوار</span>
          <Toggles value={v.roles} options={ROLES.map(([k, [l]]) => [k, l])} onChange={(roles) => setV({ ...v, roles })} />
        </>}
        <div className="ex-grid">
          <div><span className="of-label">{journey ? 'الأبعاد' : 'الإطار الذي يراجعه'}</span><Toggles value={v.dimensions} options={Object.entries(DIM_AR)} onChange={(dimensions) => setV({ ...v, dimensions })} />
            {(v.committees || []).includes('content') && <small className="la-muted">مقعده في لجنة المحتوى يُقرأ من هنا، فلا يُكتب مرتين. ويلزم إطار واحد على الأقل قبل الاعتماد.</small>}</div>
          {journey && <div><span className="of-label">المستويات التي يخدمها</span><Toggles value={v.levels} options={Object.entries(LEVEL_AR)} onChange={(levels) => setV({ ...v, levels })} /></div>}
          <div><span className="of-label">اللغات</span><Toggles value={v.languages} options={Object.entries(LANG)} onChange={(languages) => setV({ ...v, languages })} /></div>
          {journey && <label className="of-field"><span className="of-label">القطاعات</span><input value={v.sectors} onChange={set('sectors')} placeholder="حكومي، طاقة، صحة" /><small className="la-muted">افصل بينها بفاصلة</small></label>}
        </div>

        {journey && <>
          <h3>الطاقة والتكلفة <small className="la-muted">· للإدارة وحدها، لا تظهر للخبير ولا للمشارك</small></h3>
          <div className="ex-grid">
            <label className="of-field"><span className="of-label">الساعات المتاحة أسبوعيًا</span><input inputMode="numeric" value={v.weekly_hours} onChange={set('weekly_hours')} /></label>
            <label className="of-field"><span className="of-label">سعر الساعة (ريال)</span><input inputMode="decimal" value={v.hourly_rate} onChange={set('hourly_rate')} placeholder="0 للمتطوع" /><small className="la-muted">يُحسب منه تكلفة كل خدمة ولو كان متطوعًا</small></label>
          </div>
        </>}
        <label className="of-field"><span className="of-label">ملاحظة داخلية</span><textarea rows={2} value={v.admin_note || ''} onChange={set('admin_note')} maxLength={2000} /></label>
      </fieldset>
      <ActionError message={err} />
      {canWrite && <div className="stg-line-acts ex-save"><button className="stg-do" disabled={busy}>{busy ? 'لحظة…' : isNew ? 'أضف وأرسل الدعوة' : 'حفظ الملف'}</button>
        {onCancel && <button type="button" className="stg-act quiet" onClick={async () => { if (await leave()) onCancel(); }}>إلغاء</button>}</div>}
    </form>
  );
}

const money = (n) => `${Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 })} ريال`;

// سجل الخدمات: من الجلسات المرتبطة بالخبير، ومراجعاته من حسابه في لوحة الإدارة بالبريد نفسه. الرقم كبير واسمه تحته
const Fact = ({ v, label, note }) => <div><dt>{label}</dt><dd>{v}</dd>{note && <dd className="note">{note}</dd>}</div>;
function Service({ s, rate }) {
  if (!s) return null;
  const r = s.reviews || {};
  const reviews = (r.requirements || 0) + (r.models || 0) + (r.capstones || 0);
  return (
    <section className="stg-sec ex-service" aria-labelledby="ex-sv">
      <h2 id="ex-sv">ما قدّمه</h2>
      <dl className="ex-facts">
        <Fact v={s.hours} label="ساعة قدّمها" />
        <Fact v={s.participants} label="مشارك خدمه" />
        <Fact v={s.attended} label="جلسة منعقدة" note={s.no_show ? `وغاب المشارك عن ${s.no_show}` : null} />
        <Fact v={s.upcoming} label="جلسة قادمة" />
        <Fact v={reviews} label="مراجعة" note={reviews ? [r.models && countAr(r.models, 'نموذج واحد', 'نموذجان', 'نماذج', 'نموذجًا'), r.capstones && countAr(r.capstones, 'وثيقة مبادرة', 'وثيقتا مبادرة', 'وثائق مبادرات', 'وثيقة مبادرة'), r.requirements && countAr(r.requirements, 'متطلب واحد', 'متطلبان', 'متطلبات', 'متطلبًا')].filter(Boolean).join('، ') : null} />
        {/* التكلفة للإدارة وحدها، من سعر ساعته */}
        {s.cost != null ? <Fact v={money(s.cost)} label="التكلفة المحسوبة" note={rate == null ? 'حدّد سعر الساعة' : `${money(rate)} للساعة`} />
          : <Fact v={<Missing reason={rate == null ? 'لم يُحدَّد سعر الساعة' : 'لم تُحسب التكلفة'} />} label="التكلفة المحسوبة" />}
      </dl>
      {s.recent?.length ? (<>
        <h3>آخر الجلسات</h3>
        <ul className="stg-tl">{s.recent.map((x) => <li key={x.id}><time>{date(x.starts_at)}</time><span>{x.group ? `جلسة جماعية، ${countAr(x.count, 'مدعو واحد', 'مدعوان', 'مدعوين', 'مدعوًا')}` : x.participant_id ? <a className="stg-act" href={`#/leaders/participants/${encodeURIComponent(x.participant_id)}`}>{x.participants?.full_name || 'مشارك'}</a> : (x.participants?.full_name || 'مشارك')}<small>{COACH_AR[x.status] || x.status}</small></span></li>)}</ul>
      </>) : <p className="stg-m">لا جلسات مرتبطة به بعد. تُربط تلقائيًا حين يطابق اسم المدرب في الحجز بريده أو اسمه، أو حين تختاره عند تسجيل جلسة يدوية.</p>}
    </section>
  );
}

// تقييم المشاركين للخبير: للإدارة كاملًا وحيًّا، والمشارك لا يراه، والخبير يرى ملخصه بعد MIN_RATINGS
// بنافذة دورية (r.own، expertOwnRating)، وتنبيه حين يهبط متوسط آخر التقييمات (r.drop، ratingDrop)
function Ratings({ r }) {
  if (!r) return null;
  const s = r.summary;
  return (
    <section className="stg-sec ex-ratings" aria-labelledby="ex-rt">
      <h2 id="ex-rt">تقييم المشاركين</h2>
      <p className="stg-m">{countAr(s.count, 'تقييم واحد', 'تقييمان', 'تقييمات', 'تقييمًا')}، لا يراه المشارك، {r.own?.visible ? `يرى الخبير ملخص ${r.own.count} منها` : `ويُعرض للخبير بعد ${MIN_RATINGS}`}{r.given ? `، وقيّم هو ${countAr(r.given, 'مشاركًا واحدًا', 'مشاركَين', 'مشاركين', 'مشاركًا')}` : ''}</p>
      {r.drop && <p className="stg-late" role="status">هبط متوسط آخر {r.drop.last} تقييمات إلى {r.drop.avg} من 5. راجع ملاحظاتها مع الخبير.</p>}
      {!s.count ? <p className="stg-m">لا تقييمات بعد. يُطلب من المشارك تقييم كل جلسة منعقدة وكل خدمة مكتملة.</p> : <>
        <dl className="ex-facts">
          <Fact v={s.avg} label="المتوسط من 5" />
          {Object.entries(RATE_TO_EXPERT).map(([k, l]) => <Fact key={k} v={r.criteria[k] ?? <Missing reason="لم يُقيَّم" />} label={l} />)}
        </dl>
        {r.comments.length > 0 && <ul className="stg-tl">{r.comments.map((c, i) => <li key={i}><time>{date(c.created_at)}</time><span>«{c.comment}»<small>{c.overall} من 5</small></span></li>)}</ul>}
      </>}
    </section>
  );
}

// تكليفاته من المصادر الثلاثة (مستشار دفعة، خبير مجموعة، عضو فريق): قراءة فقط، والتحرير من «الفريق والمجموعات» في الدفعة
function Assignments({ list, stale = false }) {
  if (!list) return null;
  return (
    <section className="ex-assign" aria-labelledby="ex-assign-h">
      <h2 id="ex-assign-h">تكليفاته</h2>
      {stale && <p className="stg-m">لا يخدم في الرحلة الآن، فهذه التكليفات معطّلة: لا يراها مشاركوها مستشارًا ولا يصل إليهم. أزلها من «الفريق والمجموعات» في الدفعة.</p>}
      {!list.length ? <p className="stg-m">لا تكليف له في أي دفعة. يُكلَّف من «الفريق والمجموعات» في الدفعة، أو من صفحة الجهة.</p> : (
        <ul className="stg-rows ex-asg">{list.map((a) => (
          <li key={a.cohort_id}><div className="stg-n">{[a.org, a.cohort].filter(Boolean).join('، ')}<small>{scopeText(a)}</small></div>
            <p className="stg-m">{[cohortStateAr(a), periodAr(a)].filter(Boolean).join('، ')}</p></li>
        ))}</ul>
      )}
    </section>
  );
}

// خدمتاه بجملة: مشتقة من أدواره وعضويته، لا تُخزَّن
const serviceAr = (e) => {
  const s = expertService(e);
  const cs = (e.committees || []).map((k) => COMMITTEE_AR[k]).filter(Boolean).join(' و');
  if (s.journey && s.content) return `يخدم في الرحلة وفي ${cs}`;
  if (s.content) return `عضو ${cs}، يقرأ الكتاب الأم ولا يخدم في الرحلة`;
  if (s.journey) return 'يخدم في رحلة المشاركين';
  return 'لم تُحدَّد خدمته بعد';
};
// من يخدمهم الآن في دفعاته المفتوحة: مستشارًا، أو بطلب خدمة مقبول حين لا يكون مستشارهم
const servesNow = (list) => (list || []).reduce((n, a) => n + (a.serves || Math.max(0, ...(a.individual || []).map((r) => r.count || 0))), 0);
const PROFILE_TABS = [['work', 'عمله'], ['file', 'ملفه'], ['log', 'السجل']];
const Row = ({ k, children }) => <div><dt>{k}</dt><dd>{children}</dd></div>;
function Profile({ id, canWrite, onBack }) {
  const { toast, confirm } = useUI();
  const [d, setD] = useState(null);
  // القسم المفتوح في العنوان (?view=) كملف الدفعة: التحديث والرابط يفتحانه. وبلا قسم يُختار بحسب حالة الخبير
  const [tab, setTab] = useState(() => { const v = new URLSearchParams(readQuery()).get('view'); return PROFILE_TABS.some(([k]) => k === v) ? v : ''; });
  const pickTab = (k) => { setTab(k); writeQuery(`view=${k}`); };
  // النموذج يُعاد من المحفوظ بعد حفظه وحده: اعتماد أو دعوة أثناء التعديل لا يمحو ما كُتب
  const [rev, setRev] = useState(0);
  const load = useCallback(async () => setD(await L('admin.expert', { id })), [id]);
  useEffect(() => { load(); }, [load]);
  const back = { label: 'كل الخبراء', onClick: onBack };
  if (!d) return <Stage low title="الخبراء" back={back} busy say="نقرأ ملف الخبير" />;
  if (!d.success) return <><Stage low title="الخبراء" back={back} say="تعذّرت قراءة ملف الخبير" /><StagePage><LoadError message={d.message} onRetry={load} /></StagePage></>;
  const e = d.expert;
  const move = async (to, label) => {
    if (['suspended', 'rejected'].includes(to) && !(await confirm(`${label}: ${e.full_name}؟`, { danger: true, ok: label }))) return;
    if (to === 'paused') {
      const n = servesNow(d.assignments);
      if (!(await confirm(`إيقاف ${e.full_name} مؤقتًا؟${n ? ` يخدم ${countAr(n, 'مشاركًا واحدًا', 'مشاركَين', 'مشاركين', 'مشاركًا')} الآن.` : ''}`, { danger: true, ok: label, lines: ['لا يُرشَّح لطلب جديد حتى يُعاد تفعيله'] }))) return;
    }
    const r = await L('admin.expert-set-status', { id: e.id, status: to });
    toast(r.success ? `${EXPERT_STATUS[to]}` : r.message, !r.success && 'error');
    if (r.success) load();
  };
  const invite = async () => { const r = await L('admin.expert-invite', { id: e.id }); toast(r.success ? 'أُرسلت الدعوة' : r.message, !r.success && 'error'); if (r.success) load(); };
  // الفعل الذهبي ما يُدخله العمل (اعتماد أو إعادة تفعيل)، وما يوقفه رابط هادئ في الرأس
  const moves = canWrite ? NEXT[e.status] || [] : [];
  const main = moves.find(([, , tone]) => tone === 'primary');
  const waiting = e.status === 'applied';
  // من ينتظر قرارك يُقرأ ملفه أولًا، ومن يعمل يُقرأ عمله
  const fileFirst = ['applied', 'invited', 'rejected'].includes(e.status) || (contentOnly(e) && !(d.assignments || []).length);
  const on = tab || (fileFirst ? 'file' : 'work');
  return (
    <div className="ex-profile">
      <Stage low id="ex-name" className="xpt" title="الخبراء" back={back} aria="xf" say={e.full_name}
        sub={<>{[e.title, e.years_experience != null ? yearsExpAr(e.years_experience) : null].filter(Boolean).join('، ')}{(e.title || e.years_experience != null) && '، '}{waiting ? <em>قدّم طلبه {agoAr(e.created_at)}</em> : EXPERT_STATUS[e.status]}</>}
        more={committeeApplication(e) && <p className="stg-sub ex-app">{CONTENT_TRACK_AR}: {committeeApplicationAr(e).replace(' · ', '، ')}</p>}
        act={main && <button type="button" className="stg-go" onClick={() => move(main[0], main[1])}>{main[1]}</button>}
        links={canWrite && <>
          {['applied', 'invited', 'active', 'paused'].includes(e.status) && <button type="button" onClick={invite}>{e.status === 'applied' ? 'أرسل الدعوة' : 'أعد الدعوة'}</button>}
          {moves.filter((x) => x !== main).map(([to, l]) => <button key={to} type="button" onClick={() => move(to, l)}>{l}</button>)}
        </>}
        tabs={PROFILE_TABS.map(([key, label]) => ({ key, label }))} on={on} onTab={pickTab} tabsLabel="أقسام ملف الخبير" />
      <StagePage className="xn-file" sideLabel="بياناته" side={<dl className="stg-dl">
        <Row k="البريد"><bdi dir="ltr">{e.email}</bdi></Row>
        {e.phone && <Row k="الجوال"><bdi dir="ltr">{e.phone}</bdi></Row>}
        <Row k="خدمته">{serviceAr(e)}</Row>
        {rolesAr(e) && <Row k="أدواره">{rolesAr(e)}</Row>}
        <Row k="انضم">{e.source === 'admin' ? 'أضافته الإدارة' : committeeApplication(e) ? CONTENT_TRACK_AR : 'طلب انضمام'}، {date(e.created_at)}</Row>
        {e.approved_at && <Row k="اعتُمد">{date(e.approved_at)}</Row>}
      </dl>}>
        <div role="tabpanel" id={`xf-panel-${on}`} aria-labelledby={`xf-tab-${on}`}>
          {on === 'work' && <>
            {/* عضو اللجنة بلا دور: لا تكليف ولا خدمات ولا تقييم ولا تكلفة في ملفه، فهي للرحلة. وتكليف بقي له من قبل يظهر لتُزيله الإدارة */}
            {contentOnly(e) && ((d.assignments || []).length > 0 ? <Assignments list={d.assignments} stale /> : <p className="stg-m">{serviceAr(e)}، فلا تكليف له في الدفعات.</p>)}
            {!contentOnly(e) && <>
              <Assignments list={d.assignments} />
              <Service s={d.service} rate={e.hourly_rate} />
              <Ratings r={d.ratings} />
            </>}
          </>}
          {/* النموذج يبقى مرسومًا ومخفيًا خارج تبويبه، فلا يضيع ما كُتب فيه ولم يُحفظ */}
          <div hidden={on !== 'file'}><ExpertForm key={rev} initial={e} canWrite={canWrite} onSaved={async () => { await load(); setRev((n) => n + 1); }} /></div>
          {on === 'log' && <ul className="stg-tl">{d.activity.length ? d.activity.map((x, i) => <li key={i}><time>{date(x.created_at)}</time><span>{ACT[x.action.replace('expert.', '')] || x.action}<small>{x.actor}</small></span></li>) : <li className="stg-m">لا شيء</li>}</ul>}
        </div>
      </StagePage>
    </div>
  );
}

const roleLabels = Object.fromEntries(ROLES.map(([k, [l]]) => [k, l]));
const EXPERT_COLS = [
  // البريد والجوال غير مختارين افتراضيًا (sensitive)، كالمشاركين: يُصدَّران إن اختارهما المدير صراحة
  { key: 'name', label: 'الخبير', width: 26, get: (e) => e.full_name }, { key: 'email', label: 'البريد', width: 30, sensitive: true, get: (e) => e.email },
  { key: 'phone', label: 'الجوال', width: 18, sensitive: true, get: (e) => e.phone },
  { key: 'title', label: 'المسمى', width: 26, get: (e) => e.title }, { key: 'roles', label: 'الأدوار', width: 24, get: (e) => (e.roles || []).map((k) => roleLabels[k] || k) },
  { key: 'dims', label: 'الأبعاد', width: 24, get: (e) => (e.dimensions || []).map((k) => DIM_AR[k] || k) },
  { key: 'levels', label: 'المستويات', width: 20, get: (e) => (e.levels || []).map((k) => LEVEL_AR[k] || k) },
  { key: 'committees', label: 'اللجان', width: 20, get: (e) => (e.committees || []).map((k) => COMMITTEE_AR[k] || k) },
  { key: 'sectors', label: 'القطاعات', width: 24, get: (e) => e.sectors || [] },
  { key: 'hours', label: 'ساعات أسبوعيًا', width: 14, get: (e) => e.weekly_hours },
  { key: 'given', label: 'ساعات قدّمها', width: 14, get: (e) => e.stats?.hours || 0 }, { key: 'served', label: 'مشاركون خدمهم', width: 14, get: (e) => e.stats?.participants || 0 },
  { key: 'status', label: 'الحالة', width: 14, get: (e) => EXPERT_STATUS[e.status] }, { key: 'joined', label: 'أُضيف', width: 16, get: (e) => date(e.created_at) },
];

// الشبكة بعد رابط لعرض اللوحة: عرض اللوحة يُرفع منها، وتعود فلاتر الجلسة التي تركها المدير (وعرضها إن كان للشبكة)
export function gridAfterBoardLink(state, kept) {
  const k = kept || {};
  const back = Object.fromEntries(Object.keys(state).filter((key) => k[key] != null).map((key) => [key, String(k[key])]));
  return { ...state, ...back, view: isView(k.view) ? k.view : '' };
}

// ما ليس قائمة خبراء من تبويبات الصفحة، وتبويبه في الرابط ?tab=. والقوائم في ?view= (EXPERT_VIEWS)
export const SIDE_TABS = ['requests', 'committees'];
// التبويب المفتوح: الصريح في الرابط، ثم رابط لطلبات الإسناد (?view=attention من «ينتظرني»، و?view=requests من البريد)، ثم القائمة
// المختارة، وإلا من يعملون الآن. وما يحتاج تدخلًا يقوله رأس الصفحة وفعله الذهبي، فلا تقفز الصفحة إليه من نفسها
export const requestLink = (view) => view === 'requests' || !!requestView(view ? `view=${view}` : '');
export function expertTab({ tab = '', view = '' } = {}) {
  if (SIDE_TABS.includes(tab)) return tab;
  if (requestLink(view)) return 'requests';
  return isView(view) ? view : 'active';
}
// الطاقة غير المحددة: حقل مخفي في شريط الشبكة يبلغه رابط «لم تُحدد ساعات متاحة»
const noCapacity = (e) => e.weekly_hours == null || e.weekly_hours === '';
const CAP_FIELD = { key: 'cap', label: 'الطاقة', hidden: true, get: (e) => (noCapacity(e) ? 'none' : 'set'), options: [['none', 'لم تُحدد طاقته']] };

export default function Experts({ canWrite, expertId, onOpen, onPerson }) {
  const [d, setD] = useState(null);
  const [reqs, setReqs] = useState(null);
  const [adding, setAdding] = useState(null);
  const [again, setAgain] = useState(0);
  // رابط إلى طلبات الإسناد يُقرأ قبل شريط القائمة الذي يقرأ العنوان نفسه، وما تركه المدير في القائمة يُحفظ قبل أن يكتب الشريط
  // حالة الرابط فوقه، فيعود إليها
  const [entry] = useState(() => { const view = expertId ? '' : decodeState(readQuery(), ['view']).view; return { link: requestLink(view), view: requestView(expertId ? '' : readQuery()), kept: requestLink(view) ? recallState('experts') : null }; });
  const [f, setF, clearF, replaceF] = useFilters(['q', 'view', 'role', 'dim', 'level', 'source', 'committee', 'cap', 'sort', 'tab'], {}, { scope: 'experts', hold: !!expertId });   // ?view= في ملف الخبير لقسمه، لا للقائمة
  // عرض طلبات الإسناد ليس عرضًا للقائمة: يُستبدل بتبويبه، ويبقى التبويب في الرابط
  useEffect(() => { if (entry.link) replaceF((s) => ({ ...gridAfterBoardLink(s, entry.kept), tab: 'requests' })); }, []); // eslint-disable-line
  const load = useCallback(async () => setD(await L('admin.experts')), []);
  const loadReqs = useCallback(async () => setReqs(await L('admin.expert-requests')), []);
  useEffect(() => { if (!expertId) { load(); loadReqs(); } }, [load, loadReqs, expertId]);

  if (expertId) return <Profile key={expertId} id={expertId} canWrite={canWrite} onBack={() => onOpen(null)} />;
  return <Network {...{ canWrite, onOpen, onPerson, d, load, reqs, loadReqs, adding, setAdding, f, setF, clearF, replaceF, again, setAgain }} reqView={entry.view} />;
}

function Network({ canWrite, onOpen, onPerson, d, load, reqs, loadReqs, adding, setAdding, f, setF, clearF, replaceF, again, setAgain, reqView }) {
  // ما ينتظر قرار كل خبير يُقرأ في سطره، والصفحة لا تنتظره
  const waiting = useRead('admin.expert-backlog', again);
  const backlog = useMemo(() => Object.fromEntries((waiting?.success ? waiting.experts || [] : []).map((b) => [b.id, b])), [waiting]);
  const all = d?.experts || [];
  const fields = useMemo(() => [
    { key: 'dim', label: 'الأبعاد', near: 'التخصص', get: (e) => e.dimensions, options: Object.entries(DIM_AR) },
    { key: 'role', label: 'الأدوار', near: 'الدور', get: (e) => e.roles, options: ROLES.map(([k, [l]]) => [k, l]) },
    { key: 'level', label: 'المستويات', near: 'المستوى', get: (e) => e.levels, options: Object.entries(LEVEL_AR) },
    { key: 'source', label: 'المصادر', get: (e) => e.source, options: [['application', 'طلب انضمام'], ['admin', 'أضافته الإدارة']] },
    { key: 'committee', label: 'اللجان', get: (e) => e.committees || [], options: Object.entries(COMMITTEE_AR) },
    CAP_FIELD,
  ], []);
  const on = expertTab(f);
  // التبويب ليس فلترًا: لا يدخل التصفية ولا «امسح الكل». و«الكل» بلا عرض
  const filt = useMemo(() => ({ ...f, tab: '', view: on === ALL_VIEW ? '' : on }), [f, on]);
  const match = useCallback((state) => applyFilters(all, { fields, presets: EXPERT_VIEWS, text: (e) => [e.full_name, e.email, e.title, ...(e.sectors || [])].join(' ') }, state), [all, fields]);
  const rows = useMemo(() => sortRows(match(filt), expertSorts(backlog), f.sort || DEFAULT_SORT[on] || ''), [match, filt, backlog, f.sort, on]);
  const counts = useMemo(() => presetCounts(all, EXPERT_VIEWS), [all]);
  const attention = reqs?.success ? attentionCount(reqs.requests) : null;
  // نموذج «خبير جديد» مفتوح وفيه ما كُتب: يُسأل قبل أن يحل محله تبويب
  const formGuard = useRef(null);
  const drop = async () => { if (adding && formGuard.current && !(await formGuard.current())) return false; setAdding(null); return true; };
  const pickTab = async (t) => { if (!(await drop())) return; setF(SIDE_TABS.includes(t) ? { tab: t } : { tab: '', view: t }); };
  const toList = async (patch) => { if (!(await drop())) return; setF({ tab: '', view: 'active', ...patch }); };
  const clearList = () => { const { tab, view } = f; clearF(); setF({ tab, view }); };
  const list = !SIDE_TABS.includes(on);
  // البحث في قائمة واحدة، ومن لم يُوجد فيها قد يكون في غيرها: يُقال ويُفتح
  const elsewhere = list && on !== ALL_VIEW && !rows.length && d?.success ? match({ ...filt, view: '' }).length : 0;
  return (
    <div className="ex">
      <ExpertHead d={d} attention={attention} reqsReady={!!reqs} reqsFailed={!!reqs && !reqs.success} backlog={waiting} on={on} onTab={pickTab} tabs={expertTabs({ counts, total: all.length, attention, on, known: !!d?.success })}
        onOver={() => toList({ sort: '' })} onLate={() => toList({ view: ALL_VIEW, sort: '-late' })} onAdd={canWrite && !adding ? () => setAdding({}) : null}
        links={<>
          {canWrite && !adding && <button type="button" onClick={() => setAdding({})}>ادعُ خبيرًا</button>}
          <ExportButton scope="experts" meta={{ kind: 'EXP', title: 'شبكة الخبراء', sheet: 'الخبراء', file: 'Experts' }} columns={EXPERT_COLS} all={all} filtered={rows} noun="خبير" />
        </>} />
      <StagePage className="xn-pg">
        {adding ? (<>
          <h2>{adding.committees ? `عضو جديد في ${adding.committees.map((k) => COMMITTEE_AR[k]).join(' و')}` : 'خبير جديد'}</h2>
          <ExpertForm isNew initial={adding} canWrite={canWrite} guard={formGuard} onCancel={() => setAdding(null)} onSaved={(e) => { setAdding(null); onOpen(e.id); }} />
        </>) : (
          <div role="tabpanel" id={`ex-panel-${on}`} aria-labelledby={`ex-tab-${on}`}>
            {on === 'requests' ? <RequestsBoard canWrite={canWrite} onPerson={onPerson} view={reqView} data={reqs} onReload={loadReqs} />
              : !d ? <Spinner /> : !d.success ? <LoadError message={d.message} onRetry={load} />
                : on === 'committees' ? <Coverage d={d} canWrite={canWrite} onOpen={onOpen} onAdd={(k) => setAdding({ committees: [k] })} onRole={(role) => toList({ role })} onNoCapacity={() => toList({ cap: 'none' })} />
                  : !all.length ? <Empty title="لا خبراء بعد" hint="أضف أول خبير، أو شارك رابط «انضم كخبير»." /> : (<>
                    <FilterBar scope="experts" calm state={{ ...f, tab: '' }} set={setF} clear={clearList} replace={(n) => replaceF(typeof n === 'function' ? (s) => ({ ...n(s), tab: s.tab }) : { ...n, tab: f.tab })} fields={fields} inline={['dim', 'role', 'level', 'sort']} quiet={['view']}
                      shown={rows.length} total={on === ALL_VIEW ? all.length : counts[on]} noun="خبير" placeholder="ابحث بالاسم أو البريد أو المسمى أو القطاع" sorts={sortOptions(on)}
                      capped={d.capped ? { limit: d.limit } : null} />
                    <BacklogFailed d={waiting} onRetry={() => setAgain((n) => n + 1)} />
                    {rows.length ? <ExpertRows rows={rows} backlog={backlog} onOpen={onOpen} sort={f.sort} ratingsFailed={d.ratings_failed} />
                      : elsewhere > 0 ? <p className="xn-none" role="status">لا أحد هنا يطابق ما اخترته. <button type="button" className="stg-act" onClick={() => setF({ view: ALL_VIEW })}>اعرض {countAr(elsewhere, 'خبيرًا واحدًا', 'خبيرين', 'خبراء', 'خبيرًا')} في الكل</button></p>
                        : isFiltered({ ...f, tab: '', view: '', sort: '' }) ? <NoMatch what="خبراء" /> : <p className="xn-none" role="status">{EMPTY_VIEW[on]}</p>}
                    <details className="xn-how"><summary>كيف ينضم الخبير؟</summary><p>ينضم الخبير بدعوة منك أو بطلب من صفحة «انضم كخبير» بمساريها: خبير الرحلة، وخبير المحتوى (طلب عضوية لجنة). لا يُسند إليه شيء ولا يُفتح له الكتاب قبل اعتماده.</p></details>
                  </>)}
          </div>
        )}
      </StagePage>
    </div>
  );
}
// القائمة الفارغة بلا تصفية: خبر، لا «لا نتائج»
const EMPTY_VIEW = { active: 'لا خبير يعمل الآن.', applied: 'لا طلب انضمام ينتظرك.', invited: 'لا دعوة معلّقة.', off: 'لا خبير متوقف.' };
