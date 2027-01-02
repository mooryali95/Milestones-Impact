// ════════════════════════════════════════════════════════════════
// نموذج الجهة: أربعة أقسام، تحقق فوري، ومنطقة حذف محمية
// ════════════════════════════════════════════════════════════════
// الحفظ يكتب الجهة ثم منسقها (إن فُعّل حساب الاطلاع) في خطوة واحدة للمدير.
// الحذف لا يتم إلا بعد عرض أثره وكتابة اسم الجهة، والإيقاف هو البديل المقترح.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { domainsOf, inviteUrl, L, orgColor, isSuperAdminUser } from '../leaders.js';
import { session } from '../api.js';
import { hostOf, INVITE_CODE_RE, INVITE_CODE_RULE_AR, orgDomainIssue } from '../../../supabase/functions/leaders-api/domains.js';
import { dateHint, DateRead, useEscape, useUI, useUnsavedGuard } from '../ui.jsx';
import { usePhoneUi } from '../mobile-ui.js';
import { CertOverride, Field } from '../cert.jsx';
import { orgProgram, orgProgramLine } from '../../../supabase/functions/leaders-api/logic.js';
import { ORG_VIEW_AR } from '../../../supabase/functions/leaders-api/org-view-text.js';
import '../cohort-editor.css';
import EmailInput from '../../../shared/ui/EmailInput.jsx';
import { advisorChoices, ORG_DEFAULT_ADVISOR_AR, ORG_DEFAULT_ADVISOR_HELP_AR, ORG_DEFAULT_ADVISOR_NONE_AR, orgDefaultGains, orgDefaultResultAr } from '../team.js';
import { unitAr, countAr } from '../../../supabase/functions/leaders-api/count-ar.js';

export const SWATCHES = ['#12414E', '#0B272F', '#A97A2E', '#2E7D5B', '#1F5FA8', '#7A3E9D', '#A8322D', '#B26B00', '#4A6A72', '#00897B'];
const HEX = /^#[0-9A-Fa-f]{6}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
// نطاق الجهة بقواعد الخادم نفسها (domains.js): لا لاحقة عامة ولا بريد عام
const host = (s) => (orgDomainIssue(s) ? null : hostOf(s));

// prevCode: رمز الجهة المحفوظ. يُفحص الرمز حين يُكتب أو يُغيَّر فقط، كما في الخادم، فالرمز الأقصر القائم يبقى صالحًا
export function validateOrg(v, coord, prevCode = '') {
  const e = {};
  if (!v.name.trim()) e.name = 'اسم الجهة مطلوب';
  else if (v.name.length > 200) e.name = 'الاسم أطول من 200 حرف';
  if (v.short_name.length > 40) e.short_name = '40 حرفًا على الأكثر';
  if (v.seats !== '' && (!Number.isInteger(Number(v.seats)) || Number(v.seats) < 0)) e.seats = 'عدد صحيح موجب';
  if (v.contract !== '' && v.contract != null && !(Number(v.contract) >= 0)) e.contract = 'مبلغ صحيح';
  if (v.color && !HEX.test(v.color)) e.color = 'لون بصيغة #RRGGBB';
  if (v.invite_code && v.invite_code !== prevCode && !INVITE_CODE_RE.test(v.invite_code)) e.invite_code = INVITE_CODE_RULE_AR;
  if (coord.enabled) {
    if (!EMAIL.test(coord.email.trim())) e.coord_email = 'بريد صحيح مطلوب لحساب الاطلاع';
  } else if (coord.email && !EMAIL.test(coord.email.trim())) e.coord_email = 'البريد غير صحيح';
  return e;
}

// سطر الحالة عند الحفظ مع حقول غير صالحة: لا يكون الحفظ صامتًا (تدقيق الهاتف)
export function saveErrorLine(n) {
  if (!n) return '';
  const what = n === 1 ? 'حقلًا واحدًا' : n === 2 ? 'حقلين' : `${n} ${unitAr(n, 'حقول', 'حقلًا')}`;
  return `تعذّر الحفظ: راجع ${what}`;
}

// طلب حفظ المنسق: لحساب جديد، أو حين تتغير بياناته؛ لا يُرسل مع كل حفظ للجهة
export function coordNeedsSave(coord, initialCoord, coordinator) {
  if (!coord.enabled) return false;
  if (!coordinator) return true;
  return ['email', 'full_name', 'phone'].some((k) => (coord[k] || '').trim() !== (initialCoord[k] || '').trim()) || !initialCoord.enabled;
}

// على اللمس لا يُفتح التحرير بلوحة مفاتيح تغطي النموذج
const isTouch = () => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;

// حقل بعنصر إدخال واحد يُلفّ بـ label فيُربط اسمه به تلقائيًا؛
// والمجموعات (ألوان، نطاقات، عدّاد، مفتاح) تُعلَّم بـ group فتأخذ role=group
// شعار الجهة للشهادة: يُفرَّغ ويُفحص في المتصفح، ويُختار بين الأصلي والأحادي
function LogoField({ value, onChange }) {
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);
  const pick = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(f.type)) return setRes({ error: 'الصيغ المقبولة: PNG أو JPG أو WEBP أو SVG' });
    setBusy(true);
    try {
      const { processLogo } = await import('../../../src/lib/brand/logo.js');
      const r = await processLogo(f, { maxSide: 900 });
      setRes(r);
      onChange(r.report.some((x) => /أحادية اللون/.test(x.text)) ? r.mono : r.dataUrl);
    } catch { setRes({ error: 'تعذّرت قراءة الصورة' }); }
    setBusy(false);
  };
  return (
    <div className="of-logo">
      <div className="of-logo-prev">{value ? <img src={value} alt="شعار الجهة" /> : <span>لا شعار</span>}</div>
      <div className="of-logo-side">
        <label className="btn-sm ghost of-logo-btn">{busy ? 'جارٍ المعالجة…' : value ? 'استبدال الشعار' : 'رفع الشعار'}
          <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" onChange={pick} hidden /></label>
        {value && <button type="button" className="btn-sm ghost" onClick={() => { onChange(null); setRes(null); }}>إزالة</button>}
        {res?.dataUrl && <div className="of-logo-pick" role="radiogroup" aria-label="نسخة الشعار">
          <button type="button" role="radio" aria-checked={value === res.dataUrl} className={value === res.dataUrl ? 'on' : ''} onClick={() => onChange(res.dataUrl)}>بألوانه</button>
          <button type="button" role="radio" aria-checked={value === res.mono} className={value === res.mono ? 'on' : ''} onClick={() => onChange(res.mono)}>أحادي اللون</button>
        </div>}
        {res?.error && <small className="of-err" role="alert">{res.error}</small>}
        {res?.report && <ul className="of-logo-report">{res.report.map((x) => <li key={x.text} className={x.level}>{x.text}</li>)}</ul>}
      </div>
    </div>
  );
}

// شهادة الجهة: يُكتب ما يختلف عن الإعداد العام فقط، والفارغ يُورث منه.
// المحفوظ في organizations.cert هو التخصيص وحده، فلا تتكرر قيم العام.
function OrgCertificate({ org, cert, onChange, global, canReissue }) {
  const { toast, prompt } = useUI();
  const reissueAll = async () => {
    const reason = await prompt(`إعادة إصدار كل الشهادات السارية لمشاركي ${org.name} بالإعداد المحفوظ؟ تبقى الأرقام القديمة في صفحة التحقق مشيرة إلى الجديدة، ويصل كل مشارك بريد. اكتب السبب:`, 'تحديث إعداد شهادة الجهة', { ok: 'إعادة الإصدار' });
    if (!reason?.trim()) return;
    const r = await L('admin.certificate-reissue-org', { organization_id: org.id, reason });
    toast(r.success ? (r.count ? `أُعيد إصدار ${r.count} شهادة` : 'لا شهادات سارية لهذه الجهة') : r.message, !r.success && 'error');
  };
  return (
    <CertOverride cert={cert} onChange={onChange} base={global} what="الجهة"
      hint="ما تتركه فارغًا يُؤخذ من البرنامج ثم الإعداد العام، فيصدر كل مشاركي الجهة بنموذج واحد."
      preview={{ organization_id: org?.id, cert }}
      extra={canReissue && <button type="button" className="btn-sm ghost" onClick={reissueAll}>إعادة إصدار شهادات الجهة…</button>} />
  );
}

function Domains({ list, onChange }) {
  const [draft, setDraft] = useState('');
  const [bad, setBad] = useState('');
  const add = () => {
    const parts = draft.split(/[\s,،]+/).filter(Boolean);
    const ok = []; let wrong = '';
    let why = '';
    parts.forEach((p) => { const h = host(p); if (h) ok.push(h); else { wrong = p; why = orgDomainIssue(p); } });
    if (ok.length) onChange([...new Set([...list, ...ok])].slice(0, 20));
    setBad(wrong ? `«${wrong}»: ${why}` : '');
    setDraft(wrong);
  };
  return (
    <>
      <div className="of-chips">
        {list.map((d) => (
          <span key={d} className="of-chip" dir="ltr">{d}<button type="button" aria-label={`حذف ${d}`} onClick={() => onChange(list.filter((x) => x !== d))}>×</button></span>
        ))}
        <input dir="ltr" aria-label="أضف موقعًا" placeholder={list.length ? 'موقع آخر…' : 'mi.example.sa ثم Enter'} value={draft}
          onChange={(e) => setDraft(e.target.value)} onBlur={() => draft && add()}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(); } else if (e.key === 'Backspace' && !draft && list.length) onChange(list.slice(0, -1)); }} />
      </div>
      {bad && <small className="of-err" role="alert">{bad}</small>}
    </>
  );
}

// قسم نادر الاستعمال مطوي بملخص قيمته (المرحلة 5 من تصور الهاتف): يبقى محتواه في الصفحة فلا تضيع تعديلاته،
// ويُفتح وحده إن كان فيه خطأ بعد محاولة الحفظ فلا يُخفى خطأ عن صاحبه
// fold=false (خارج طبقة الهاتف): قسم عادي مفتوح كما كان على الحاسوب، بلا طي ولا ملخص
function Fold({ title, summary, force = false, fold = true, children }) {
  const [open, setOpen] = useState(false);
  const shown = open || force;
  if (!fold) return <section className="of-sec"><h4>{title}</h4>{children}</section>;
  return (
    <details className="of-sec of-fold" open={shown} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary><h4>{title}</h4>{!shown && summary ? <span className="of-fold-sum">{summary}</span> : null}</summary>
      {children}
    </details>
  );
}

function Danger({ org, onDone, onSuspend }) {
  const { toast } = useUI();
  const [impact, setImpact] = useState(null);
  const [typed, setTyped] = useState('');
  const [open, setOpen] = useState(false);
  useEffect(() => { if (open && !impact) L('admin.org-impact', { id: org.id }).then(setImpact); }, [open, impact, org.id]);
  const blocked = impact?.success && (impact.participants > 0 || impact.reports > 0);
  const remove = async () => {
    const r = await L('admin.delete', { entity: 'organizations', id: org.id });
    if (r.success) { toast('حُذفت الجهة'); onDone('deleted'); } else toast(r.message, 'error');
  };
  return (
    <section className="of-danger">
      <div className="of-danger-head">
        <div><b>منطقة الخطر</b><small>الإيقاف يعطّل الرابط وحساب مسؤول الجهة ويحفظ البيانات. الحذف نهائي.</small></div>
        <div className="la-row">
          {org.status !== 'inactive' && <button type="button" className="btn-sm ghost" onClick={onSuspend}>إيقاف الجهة</button>}
          <button type="button" className="btn-sm danger" aria-expanded={open} onClick={() => setOpen(!open)}>حذف الجهة…</button>
        </div>
      </div>
      {open && (
        <div className="of-danger-body">
          {!impact ? <small>جارٍ حساب الأثر…</small> : blocked ? (
            <p className="of-err">لا يمكن حذفها الآن: لها <b>{impact.participants}</b> مشارك و<b>{impact.reports}</b> تقرير. انقل المشاركين من لوحة الجهة إلى جهة أخرى، أو أوقف الجهة بدل حذفها.</p>
          ) : (
            <>
              <p>لا مشاركين ولا تقارير مرتبطة.{impact.coordinator ? ' سيُحذف حساب مسؤول الجهة وجلساته.' : ''} اكتب اسم الجهة للتأكيد:</p>
              <input aria-label="اكتب اسم الجهة للتأكيد" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={org.name} />
              <button type="button" className="btn-sm danger" disabled={typed.trim() !== org.name.trim()} onClick={remove}>حذف نهائي</button>
            </>
          )}
        </div>
      )}
    </section>
  );
}

// تنبيه لا يمنع: نطاق البريد يختلف عن نطاقات الجهة (خطأ إملائي شائع مثل manozma/manzoma يُضيع الدعوة)
function domainHint(email, domains) {
  const d = String(email || '').split('@')[1]?.toLowerCase();
  if (!d || !domains?.length || domains.some((x) => d === x || d.endsWith(`.${x}`))) return undefined;
  return `⚠ نطاق البريد «${d}» ليس من نطاقات الجهة (${domains.join('، ')}). تأكد من كتابته، فالدعوة تُرسل إليه.`;
}

// مفتاح المرافق الذكي يُرسل بعد ترحيل 20261115230000 وحده: العمود في صف الجهة المقروء (أو في أي جهة للجهة الجديدة)
export const companionKnown = (org, ready = false) => ready || !!(org && 'companion_allowed' in org);
// تذكير المنسق (ترحيل 20261116090000): يُرسل الإعداد بعد وجود عموده في صف الجهة المقروء، وجهة جديدة تأخذ الافتراضي (مفعّل)
export const coordNudgesKnown = (org) => !!(org && 'coord_nudges' in org);

export default function OrgForm({ org, coordinator, onClose, companionReady = false }) {
  const { toast, confirm } = useUI();
  const initial = useMemo(() => ({
    name: org?.name || '', name_en: org?.name_en || '', logo: org?.logo || null, cert_cobrand: org?.cert_cobrand !== false, cert: org?.cert || {}, short_name: org?.short_name || '', sector: org?.sector || '', status: org?.status || 'active',
    color: org?.color || SWATCHES[0], seats: org?.seats ?? '', contract: org?.contract_cents != null ? String(org.contract_cents / 100) : '', show_value: org?.show_value !== false,
    contract_starts: org?.contract_starts || '', contract_ends: org?.contract_ends || '', invite_code: org?.invite_code || '', domains: domainsOf(org), notes: org?.notes || '',
    companion_allowed: org?.companion_allowed !== false, coord_nudges: org?.coord_nudges !== false,
    default_advisor_expert_id: org?.default_advisor_expert_id || '',
  }), [org]);
  const initialCoord = useMemo(() => ({
    enabled: !!coordinator, email: coordinator?.email || org?.contact_email || '', full_name: coordinator?.full_name || org?.contact_name || '',
    phone: coordinator?.phone || org?.contact_phone || '',
  }), [org, coordinator]);
  const [v, setV] = useState(initial);
  // جهة جديدة حُفظت ثم تعثّرت خطوة بعدها (الدفعة أو المنسق): يبقى معرّفها، فالحفظ ثانية يكمل الجهة نفسها ولا يُنشئ أخرى
  const [made, setMade] = useState({ id: null, cohort: false });
  const [coord, setCoord] = useState(initialCoord);
  // جهة جديدة: كتابة بريد المنسق تفعّل حسابه ودعوته، ما لم يُطفئ المفتاح صراحة (كان مطفأً فيُحفظ البريد ولا يصل صاحبه شيء)
  const [accountTouched, setAccountTouched] = useState(false);
  const [touched, setTouched] = useState({});
  const [busy, setBusy] = useState(false);
  const [serverErr, setServerErr] = useState('');
  const formRef = useRef(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!attempt) return;
    const bad = formRef.current?.querySelector('.of-field.bad');
    if (!bad) return;
    bad.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
    bad.querySelector('input, select, textarea, button')?.focus({ preventScroll: true });
  }, [attempt]);
  // جهة جديدة: برنامجها ودفعتها من المصدر الواحد (البرنامج يعرّف الرحلة، والدفعة تخصّصها للجهة)
  const [programs, setPrograms] = useState([]);
  const [plan, setPlan] = useState({ cohort: true, program_id: '', starts_on: '' });
  const [orgCohorts, setOrgCohorts] = useState([]);
  // برنامج الجهة للقراءة (P4): مشتق من دفعاتها بترتيب pickCohort (orgProgram)، ويُحرَّر من ملف الدفعة وحده
  const [orgProg, setOrgProg] = useState(null);
  useEffect(() => {
    L('admin.programs').then((r) => {
      if (!r.success) return;
      const live = (r.programs || []).filter((p) => !p.archived_at);
      setPrograms(live);
      setPlan((x) => ({ ...x, program_id: x.program_id || live.find((p) => p.is_default)?.id || live[0]?.id || '' }));
      if (org?.id) {
        setOrgCohorts((r.cohorts || []).filter((c) => c.organization_id === org.id));
        setOrgProg(orgProgram(r.cohorts || [], r.programs || [], org.id));
      }
    });
  }, [org?.id]);
  // المستشار الافتراضي للجهة: خبراء الرحلة المعتمدون (advisorChoices)، والمحفوظ يبقى في القائمة ولو لم يعد يخدم ليظهر كما هو
  const [experts, setExperts] = useState([]);
  useEffect(() => { L('admin.experts').then((r) => r?.success && setExperts(r.experts || [])); }, []);
  const advisors = advisorChoices(experts);
  const savedAdvisor = initial.default_advisor_expert_id && !advisors.some((x) => x.id === initial.default_advisor_expert_id)
    ? (experts.find((x) => x.id === initial.default_advisor_expert_id) || { id: initial.default_advisor_expert_id, full_name: 'المستشار المحفوظ' }) : null;
  const [showNotes, setShowNotes] = useState(!!initial.notes);
  const [globalCert, setGlobalCert] = useState(null);
  useEffect(() => { L('admin.cert-settings').then((r) => r.success && setGlobalCert(r.settings)); }, []);

  const errors = validateOrg(v, coord, org?.invite_code || '');
  const dirty = JSON.stringify(v) !== JSON.stringify(initial) || JSON.stringify(coord) !== JSON.stringify(initialCoord);
  const err = (k) => (touched[k] || touched.all ? errors[k] : null);
  const set = (k) => (e) => { setV({ ...v, [k]: e.target.value }); setTouched({ ...touched, [k]: true }); };
  const setC = (k) => (e) => {
    const next = { ...coord, [k]: e.target.value };
    if (k === 'email' && !org && !accountTouched) next.enabled = !!e.target.value.trim();
    setCoord(next); setTouched({ ...touched, [`coord_${k}`]: true });
  };
  const contactOnly = !coord.enabled && !coordinator && !!coord.email.trim();
  // إلغاء حساب المنسق القائم للمدير العام وحده (الخادم يرفضه لغيره)، فلا يُطفأ المفتاح لغيره ليوحي بإلغاء لن يتم،
  // ويُدَل على «إيقاف الحساب» المسموح له (تدقيق الجاهزية، admin-core-3)
  const me = session.load()?.user;
  const keepAccount = !!coordinator && !isSuperAdminUser(me);

  // الإغلاق دون حفظ (Esc والرجوع و«إلغاء») يسأل عن التعديلات، وبعد الحفظ يُغلق مباشرة
  const phoneUi = usePhoneUi();
  const guardedClose = useUnsavedGuard(dirty, () => onClose(false));
  const close = (saved) => (saved ? onClose(saved) : guardedClose());
  useEscape(guardedClose);
  // الانتقال إلى ملف الدفعة يغلق النموذج، فيُسأل قبله إن كان فيه تعديل كأي إغلاق
  const goCohort = async (e) => {
    e.preventDefault();
    const to = e.currentTarget.getAttribute('href');
    if (dirty && !(await confirm('لديك تعديلات لم تُحفظ. إغلاق دون حفظ؟', { danger: true, ok: 'إغلاق دون حفظ' }))) return;
    onClose(false);
    window.location.hash = to;
  };

  const save = async (e, patch) => {
    e?.preventDefault();
    setTouched({ all: true });
    const next = { ...v, ...patch };
    if (Object.keys(validateOrg(next, coord, org?.invite_code || '')).length) { setAttempt((n) => n + 1); return; }
    // بريد منسق بلا حساب: لا تصله دعوة ولا رابط التسجيل، فيُنبَّه الحافظ قبل الحفظ إن كان البريد جديدًا
    if (contactOnly && (!org || coord.email.trim().toLowerCase() !== (org.contact_email || '')) && !(await confirm(`لن يصل إلى ${coord.email.trim()} أي بريد: يُحفظ جهة اتصال فقط، بلا دعوة ولا رابط تسجيل للموظفين. الحفظ هكذا؟`, { ok: 'احفظ بلا دعوة' }))) return;
    // ضبط مستشار افتراضي لجهة قائمة يُكتب على دفعاتها المفتوحة التي بلا مستشار: يُقال قبل الحفظ ما سيتغير
    const advisorChanged = next.default_advisor_expert_id !== (org?.default_advisor_expert_id || '');
    const gains = advisorChanged && next.default_advisor_expert_id ? orgDefaultGains(orgCohorts) : [];
    if (org && gains.length) {
      const who = advisors.find((x) => x.id === next.default_advisor_expert_id)?.full_name || 'المستشار';
      if (!(await confirm(`سيُكتب ${who} مستشارًا على ${countAr(gains.length, 'دفعة واحدة', 'دفعتين', 'دفعات', 'دفعة')} بلا مستشار: ${gains.map((c) => c.name).join('، ')}. لا يُستبدل مستشار عيّنته لدفعة. المتابعة؟`, { ok: 'احفظ' }))) return;
    }
    setBusy(true); setServerErr('');
    const known = org?.id || made.id;
    const row = {
      name: next.name.trim(), name_en: next.name_en.trim() || null, logo: next.logo, cert_cobrand: next.cert_cobrand, cert: next.cert, short_name: next.short_name.trim() || null, sector: next.sector.trim() || null, status: next.status,
      color: next.color, seats: next.seats === '' ? null : Number(next.seats),
      contract_cents: next.contract === '' ? null : Math.round(Number(next.contract) * 100), show_value: next.show_value,
      contract_starts: next.contract_starts || null, contract_ends: next.contract_ends || null, domains: next.domains.join(','), notes: next.notes.trim() || null,
      contact_name: coord.full_name.trim() || null, contact_email: coord.email.trim().toLowerCase() || null, contact_phone: coord.phone.trim() || null,
      ...(next.invite_code || !known ? { invite_code: next.invite_code.trim().toLowerCase() || null } : {}),
      ...(companionKnown(org, companionReady) ? { companion_allowed: next.companion_allowed } : {}),
      ...(coordNudgesKnown(org) ? { coord_nudges: next.coord_nudges } : {}),
      ...(advisorChanged ? { default_advisor_expert_id: next.default_advisor_expert_id || null } : {}),
    };
    const r = await L('admin.save', { entity: 'organizations', row: { ...(known ? { id: known } : {}), ...row } });
    if (!r.success) { setBusy(false); return setServerErr(r.message || 'تعذّر الحفظ'); }
    const orgId = known || r.row?.id || r.id;
    if (!org && orgId && orgId !== made.id) setMade((m) => ({ ...m, id: orgId }));
    let note = ['تم الحفظ', orgDefaultResultAr(r.default_advisor)].filter(Boolean).join('، ');
    if (!org && orgId && plan.cohort && plan.program_id && !made.cohort) {
      const c = await L('admin.cohort-save', { name: `دفعة ${row.name}`, organization_id: orgId, program_id: plan.program_id, status: 'open', ...(plan.starts_on ? { starts_on: plan.starts_on } : {}) });
      if (!c.success) { setBusy(false); return setServerErr(`حُفظت الجهة، لكن دفعتها لم تُنشأ: ${c.message}. صحّح وأعد الحفظ فتُكمل الجهة نفسها، أو أنشئها من صفحة الجهة.`); }
      setMade((m) => ({ ...m, id: orgId, cohort: true }));
    }
    if (orgId && coordNeedsSave(coord, initialCoord, coordinator)) {
      const c = await L('admin.coordinator-save', { organization_id: orgId, email: coord.email, full_name: coord.full_name, phone: coord.phone });
      if (!c.success) { setBusy(false); return setServerErr(`حُفظت الجهة، لكن حساب مسؤول الجهة لم يُحفظ: ${c.message}`); }
      if (c.invited) note = `تم الحفظ، وأُرسلت الدعوة إلى ${coord.email}`;
    } else if (!coord.enabled && coordinator && orgId) {
      // لا يُعلن الإلغاء إلا بعد أن يؤكده الخادم: كان يُعلن ولو رفضه، فيبقى المنسق مطّلعًا على بيانات المشاركين
      const c = await L('admin.coordinator-remove', { organization_id: orgId });
      if (!c.success) { setBusy(false); return setServerErr(`حُفظت الجهة، لكن حساب مسؤول الجهة لم يُلغَ: ${c.message}`); }
      note = 'تم الحفظ، وأُلغي حساب مسؤول الجهة';
    }
    setBusy(false);
    toast(note);
    onClose(true);
  };
  const suspend = async () => {
    if (!(await confirm(`إيقاف ${org.name}؟ يتعطل رابط التسجيل وحساب مسؤول الجهة، وتبقى البيانات كما هي.`, { ok: 'إيقاف' }))) return;
    await save(null, { status: 'inactive' });
  };

  // ملخصات الأقسام المطوية: قيمتها الحالية في سطر، فلا يُفتح القسم إلا لتغييرها
  const foldErr = (...ks) => ks.some((k) => !!err(k));
  const identitySummary = `${v.logo ? 'شعار مرفوع' : 'بلا شعار'}، والعلامة المشتركة ${v.cert_cobrand ? 'مفعّلة' : 'معطّلة'}`;
  const contractSummary = `${v.contract === '' ? 'السعر المعلن' : `${v.contract} USD للمشارك`}${v.contract_starts || v.contract_ends ? `، ${v.contract_starts || '…'} إلى ${v.contract_ends || '…'}` : ''}`;
  const preview = inviteUrl({ invite_code: v.invite_code || 'يُولَّد-تلقائيًا' });
  const mark = (v.short_name || v.name || '؟').slice(0, 2);

  // ترتيب الأقسام وطيّ النادرة منها في طبقة الهاتف وحدها (العلم مشغّل وعرض الهاتف)؛ ما سواها ترتيب الحاسوب كما هو
  const secCoord = (
          <section className="of-sec">
            <h4>مسؤول الجهة</h4>
            <div className="of-grid">
              <Field label="الاسم"><input value={coord.full_name} onChange={setC('full_name')} /></Field>
              <Field label="البريد" error={err('coord_email')} hint={domainHint(coord.email, v.domains)}><EmailInput type="email" dir="ltr" value={coord.email} onChange={setC('email')} aria-invalid={!!err('coord_email')} /></Field>
              <Field label="الجوال"><input dir="ltr" inputMode="tel" value={coord.phone} onChange={setC('phone')} /></Field>
              <Field group label="حساب الاطلاع" wide hint={`${coord.enabled
                ? (coordinator && coordinator.email === coord.email.trim().toLowerCase() ? 'الحساب قائم. تغيير البريد ينقل الوصول وينهي جلسات البريد القديم.' : 'عند الحفظ يُنشأ الحساب، ويصل مسؤول الجهة بريد ترحيب فيه رابط تسجيل الموظفين ولوحة الجهة.')
                : contactOnly ? '⚠ لم يصل هذا البريد شيء: المسؤول جهة اتصال فقط. فعّل الحساب لتُرسل له الدعوة ورابط التسجيل.' : 'بلا حساب: المسؤول جهة اتصال فقط.'}${keepAccount
                ? ' إلغاء الحساب للمدير العام وحده، ولقطع وصول مسؤول الجهة الآن أوقف حسابه من «لوحة الجهة».' : ''}`}>
                <label className="of-switch"><input type="checkbox" checked={coord.enabled} disabled={keepAccount} onChange={(e) => { setAccountTouched(true); setCoord({ ...coord, enabled: e.target.checked }); }} />
                  <span>يرى لوحة الجهة وتقاريرها ويصله ملخص أسبوعي</span></label>
              </Field>
            </div>
          </section>
  );
  const secInvite = (
          <section className="of-sec">
            <h4>الدعوة والانتساب</h4>
            <div className="of-grid">
              <Field group label="المقاعد المتعاقد عليها" hint="اتركه فارغًا إن لم يُحدد" error={err('seats')}>
                <div className="of-stepper">
                  <button type="button" aria-label="إنقاص" onClick={() => setV({ ...v, seats: Math.max(0, Number(v.seats || 0) - 1) })}>−</button>
                  <input inputMode="numeric" value={v.seats} onChange={(e) => setV({ ...v, seats: e.target.value.replace(/\D/g, '') })} aria-label="عدد المقاعد" />
                  <button type="button" aria-label="زيادة" onClick={() => setV({ ...v, seats: Number(v.seats || 0) + 1 })}>+</button>
                </div>
              </Field>
              <Field label="رمز رابط التسجيل" hint={org ? 'تغييره يعطّل الرابط القديم' : 'اتركه فارغًا ليُولَّد تلقائيًا'} error={err('invite_code')}>
                <input dir="ltr" value={v.invite_code} onChange={(e) => { setV({ ...v, invite_code: e.target.value.toLowerCase() }); setTouched({ ...touched, invite_code: true }); }} placeholder="مثل moe-leaders-2026" />
              </Field>
              <div className="of-link wide"><small>رابط التسجيل</small><code dir="ltr">{preview}</code></div>
              <Field group label="نطاقات الجهة" hint="من يصل من موقعها، أو يسجّل ببريد وظيفي عليها (مثل name@moe.gov.sa)، يُربط بها ويُعفى تلقائيًا. النطاقات العامة كـ gmail لا تربط أحدًا. اكتب النطاق واضغط Enter." wide>
                <Domains list={v.domains} onChange={(domains) => setV({ ...v, domains })} />
              </Field>
            </div>
          </section>
  );
  const secProgram = (
          <section className="of-sec">
            <h4>البرنامج والدفعة{org && phoneUi && <small className="of-ro">للقراءة، ويُحرَّر من ملف الدفعة</small>}</h4>
            {org ? (<>
              {orgProg && (
                <p className="of-program" aria-label="برنامج الجهة"><b>برنامج الجهة:</b> «{orgProg.program_name}» <small className="la-muted">{orgProgramLine(orgProg)} يُغيَّر من ملف الدفعة، ودفعة الجهة الجديدة تُقترح عليه.</small>{' '}
                  <a className="la-link" href={`#/leaders/programs/${encodeURIComponent(orgProg.cohort_id)}`} onClick={goCohort}>افتح ملف الدفعة</a></p>
              )}
              <p className="la-muted small">{orgCohorts.length
                ? `دفعات الجهة: ${orgCohorts.map((c) => c.name).join('، ')}. الرحلة والحضور والمستشار والجدول تُضبط من «ملف الدفعة» (صفحة الجهة ← الرحلة والدفعة).`
                : 'لا دفعة للجهة بعد، فمشاركوها في الدفعة المفتوحة. أنشئها من صفحة الجهة ← «أنشئ دفعة لهذه الجهة».'}</p>
            </>) : (
              <div className="of-grid">
                <Field label="البرنامج" hint="يعرّف الرحلة: المراحل والمتطلبات">
                  <select value={plan.program_id} onChange={(e) => setPlan({ ...plan, program_id: e.target.value })}>
                    {programs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </Field>
                <Field label="تبدأ الدفعة" hint="اختياري؛ يُضبط الجدول منه"><input type="date" {...dateHint(plan.starts_on)} value={plan.starts_on} onChange={(e) => setPlan({ ...plan, starts_on: e.target.value })} /><DateRead v={plan.starts_on} /></Field>
                <Field label="دفعة خاصة بالجهة" hint="تُخصَّص منها رحلة الجهة وحضورها ومستشارها، ويُسكَّن فيها مشاركوها تلقائيًا" wide>
                  <label className="of-check"><input type="checkbox" checked={plan.cohort} onChange={(e) => setPlan({ ...plan, cohort: e.target.checked })} /> أنشئ دفعة للجهة على هذا البرنامج</label>
                </Field>
              </div>
            )}
          </section>
  );
  // المستشار الافتراضي للجهة قسم وحده: «البرنامج والدفعة» لجهة قائمة للقراءة، وهذا يُحرَّر من النموذج في الإنشاء والتحرير
  const secAdvisor = (
          <section className="of-sec">
            <h4>المستشار</h4>
            <Field label={ORG_DEFAULT_ADVISOR_AR} hint={ORG_DEFAULT_ADVISOR_HELP_AR} wide>
              <select aria-label={ORG_DEFAULT_ADVISOR_AR} data-org-default-advisor value={v.default_advisor_expert_id} onChange={(e) => setV({ ...v, default_advisor_expert_id: e.target.value })}>
                <option value="">{ORG_DEFAULT_ADVISOR_NONE_AR}</option>
                {savedAdvisor && <option value={savedAdvisor.id}>{savedAdvisor.full_name} (لا يخدم في الرحلة الآن)</option>}
                {advisors.map((x) => <option key={x.id} value={x.id}>{x.full_name}</option>)}
              </select>
            </Field>
          </section>
  );
  const secIdentity = (
          <Fold fold={phoneUi} title="الهوية" summary={identitySummary} force={foldErr('color')}>
            <Field group label="لون الجهة" error={err('color')} wide>
              <div className="of-swatches" role="radiogroup" aria-label="لون الجهة">
                {SWATCHES.map((c) => <button key={c} type="button" role="radio" aria-checked={v.color === c} aria-label={c} className={v.color === c ? 'on' : ''} style={{ background: c }} onClick={() => setV({ ...v, color: c })} />)}
                <label className="of-custom" title="لون مخصص"><input type="color" value={HEX.test(v.color) ? v.color : '#12414E'} onChange={set('color')} aria-label="لون مخصص" /><span dir="ltr">{v.color}</span></label>
              </div>
            </Field>
            <Field group label="شعار الجهة" hint="يُفرَّغ من خلفيته آليًا ويُفحص للطباعة. الأفضل PNG شفاف أو SVG." wide>
              <LogoField value={v.logo} onChange={(logo) => setV({ ...v, logo })} />
            </Field>
            <Field group label="العلامة المشتركة على الشهادات" hint={v.cert_cobrand ? 'يظهر شعار الجهة بجانب شعار Milestone Impact' : 'شعار Milestone Impact وحده'} wide>
              <label className="of-switch"><input type="checkbox" checked={v.cert_cobrand} onChange={(e) => setV({ ...v, cert_cobrand: e.target.checked })} />
                <span>{v.cert_cobrand ? 'مفعّلة' : 'معطّلة'}</span></label>
            </Field>
          </Fold>
  );
  const secContract = (
          <Fold fold={phoneUi} title="العقد والقيمة" summary={contractSummary} force={foldErr('contract')}>
            <div className="of-grid">
              <Field label="السعر التعاقدي للمشارك (USD)" hint="قيمة رحلة المشارك المرعي من هذه الجهة. فارغ = السعر المعلن. تغييره يسري على من يُربط بعده فقط" error={err('contract')}>
                <input dir="ltr" inputMode="decimal" value={v.contract} onChange={(e) => setV({ ...v, contract: e.target.value.replace(/[^\d.]/g, '') })} placeholder="مثل 1000" />
              </Field>
              <Field label="إظهار القيمة للمشارك" hint="إن أُطفئ يرى «رحلتك مغطاة من جهتك» دون رقم">
                <label className="of-check"><input type="checkbox" checked={v.show_value} onChange={(e) => setV({ ...v, show_value: e.target.checked })} /> اعرض القيمة مشطوبة</label>
              </Field>
              <Field label="بداية العقد"><input type="date" {...dateHint(v.contract_starts)} value={v.contract_starts} onChange={(e) => setV({ ...v, contract_starts: e.target.value })} /><DateRead v={v.contract_starts} /></Field>
              <Field label="نهاية العقد"><input type="date" {...dateHint(v.contract_ends)} value={v.contract_ends} onChange={(e) => setV({ ...v, contract_ends: e.target.value })} /><DateRead v={v.contract_ends} /></Field>
            </div>
          </Fold>
  );
  const secCompanion = (
          <Fold fold={phoneUi} title="المرافق الذكي" summary={v.companion_allowed ? 'مسموح' : 'غير مسموح'} force={false}>
            <Field group label="السماح بالمرافق الذكي لمشاركي الجهة" hint={v.companion_allowed ? 'يظهر المرافق لمشاركي الجهة متى فُعّل في دفعتهم' : 'لا يظهر المرافق لأي مشارك من الجهة، أيًا كان إعداد الدفعة'} wide>
              <label className="of-switch"><input type="checkbox" checked={v.companion_allowed} onChange={(e) => setV({ ...v, companion_allowed: e.target.checked })} />
                <span>{v.companion_allowed ? 'مسموح' : 'غير مسموح'}</span></label>
            </Field>
            <><p className="la-muted small">يعمل حين تسمح به الجهة ويُفعَّل في الدفعة.</p><details className="la-more small muted"><summary>كيف يعمل؟</summary><p>المرافق الذكي داخل تطبيق القادة يعمل حين تسمح به الجهة ويُفعَّل في الدفعة، والأفراد بلا جهة مسموح لهم افتراضيًا. مساعد الموقع العام متاح لكل زائر ولا يتأثر بهذا الإعداد.</p></details></>
            {!companionKnown(org, companionReady) && <p className="la-muted small">يُحفظ هذا الإعداد بعد تطبيق ترحيل 20261115230000.</p>}
          </Fold>
  );
  const secNudges = coordNudgesKnown(org) && (
            <Fold fold={phoneUi} title="تذكير مسؤول الجهة لمشاركيها" summary={v.coord_nudges ? 'مسموح' : 'موقوف'} force={false}>
              <Field group label="السماح لمسؤول الجهة بتذكير مشاركيها" hint={v.coord_nudges ? `يظهر التذكير في «${ORG_VIEW_AR.stuckTitle}» ببوابة الجهة، بتوقيع الجهة وحد يومي` : 'لا يذكّر مسؤول هذه الجهة أحدًا، ويبقى تذكير الإدارة والمرشد'}>
                <label className="of-switch"><input type="checkbox" checked={v.coord_nudges} onChange={(e) => setV({ ...v, coord_nudges: e.target.checked })} />
                  <span>{v.coord_nudges ? 'مسموح' : 'موقوف'}</span></label>
              </Field>
              <p className="la-muted small">تذكير واحد بنص البرنامج، يمر بالحد المشترك مع الإدارة والمرشد فلا يتكرر على المشارك، ويُكتب في سجل تذكيراته.</p>
            </Fold>
          );
  const secCert = (
          <Fold fold={phoneUi} title="شهادة الجهة" summary={Object.keys(v.cert || {}).length ? 'إعداد خاص بالجهة' : 'الإعداد العام'} force={false}>
            <OrgCertificate org={org} cert={v.cert} global={globalCert} onChange={(cert) => setV({ ...v, cert })} canReissue={!!org && !dirty} />
          </Fold>
  );

  return (
    <div className="mid-ov of-ov" onMouseDown={(e) => e.target === e.currentTarget && close(false)}>
      <form ref={formRef} className="of" role="dialog" aria-modal="true" aria-label={org ? `جهة: ${org.name}` : 'جهة جديدة'} onSubmit={save} noValidate>
        <header className="of-head">
          <span className="la-org-mark" style={{ '--org': orgColor(v) }}>{mark}</span>
          <div><small>{org ? 'تحرير جهة' : 'جهة جديدة'}</small><h3>{v.name || 'بلا اسم بعد'}</h3></div>
          <button type="button" className="modal-close" aria-label="إغلاق" onClick={() => close(false)}>✕</button>
        </header>

        <div className="of-body">
          <section className="of-sec">
            <h4>بيانات الجهة</h4>
            <div className="of-grid">
              <Field label="اسم الجهة *" error={err('name')} wide><input autoFocus={!(org && isTouch())} value={v.name} onChange={set('name')} maxLength={200} aria-invalid={!!err('name')} /></Field>
              <Field label="الاسم بالإنجليزية" hint="للسطر الإنجليزي في الشهادة" wide><input dir="ltr" value={v.name_en} onChange={set('name_en')} maxLength={200} /></Field>
              <Field label="اسم مختصر" hint="يظهر في الشارات والجداول" error={err('short_name')}><input value={v.short_name} onChange={set('short_name')} maxLength={40} /></Field>
              <Field label="القطاع"><input value={v.sector} onChange={set('sector')} placeholder="حكومي، خاص، غير ربحي…" /></Field>
              <Field group label="الحالة" hint={v.status === 'active' ? 'رابط التسجيل وحساب مسؤول الجهة يعملان' : 'الرابط والحساب معطّلان، والبيانات محفوظة'} wide>
                <label className="of-switch"><input type="checkbox" checked={v.status === 'active'} onChange={(e) => setV({ ...v, status: e.target.checked ? 'active' : 'inactive' })} />
                  <span>{v.status === 'active' ? 'نشطة' : 'موقوفة'}</span></label>
              </Field>
            </div>
          </section>

          {phoneUi
            ? <>{secCoord}{secInvite}{secProgram}{secAdvisor}{secIdentity}{secContract}{secCompanion}{secNudges}{secCert}</>
            : <>{secIdentity}{secNudges}{secCompanion}{secCert}{secProgram}{secAdvisor}{secContract}{secInvite}{secCoord}</>}

          <section className="of-sec">
            {showNotes ? (
              <Field label="ملاحظات داخلية" hint="لا تظهر لمسؤول الجهة" wide><textarea rows={3} value={v.notes} onChange={set('notes')} /></Field>
            ) : <button type="button" className="la-link" onClick={() => setShowNotes(true)}>+ ملاحظات داخلية</button>}
          </section>

          {org && <Danger org={org} onDone={onClose} onSuspend={suspend} />}
        </div>

        <footer className="of-foot">
          {serverErr && <div className="la-err" role="alert">{serverErr}</div>}
          <div className="of-status la-err" aria-live="polite">{touched.all ? saveErrorLine(Object.keys(errors).length) : ''}</div>
          <div className="la-row">
            <button className="btn-sm primary" type="submit" disabled={busy || (org && !dirty)}>{busy ? 'جارٍ الحفظ…' : org ? 'حفظ التعديلات' : 'إنشاء الجهة'}</button>
            <button className="btn-sm ghost" type="button" onClick={() => close(false)}>إلغاء</button>
            {dirty && <small className="la-muted">تعديلات غير محفوظة</small>}
          </div>
        </footer>
      </form>
    </div>
  );
}
