// ════════════════════════════════════════════════════════════════
// شهادات المشاركة: الإعداد العام، والسجل بالإلغاء وإعادة الإصدار
// ════════════════════════════════════════════════════════════════
// الإصدار تلقائي باعتماد التقييم الختامي بنجاح وتأكيد المشارك اسمه (D05 و7.3). من هنا: ضبط ما يظهر على الشهادات
// الجديدة، ومعاينتها، وإلغاء شهادة، أو إعادة إصدارها لتصحيح الاسم.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { date, L } from '../leaders.js';
import { Empty, LoadError, NoMatch, Spinner, useEscape, useGuardedClose, useUI } from '../ui.jsx';
import { useLeaveGuard } from '../leave-guard.js';
import { StagePage } from '../Stage.jsx';
import { CertPreview, openCertificate, SignatoryChoice } from '../cert.jsx';
import ExportButton from '../ExportButton.jsx';
import PublicProfiles from '../PublicProfiles.jsx';
import FilterBar, { useFilters } from '../FilterBar.jsx';
import { applyFilters, isFiltered, presetCounts, sortRows } from '../filters.js';
import { SITES } from '../../../supabase/functions/_shared/sites.js';
import { latinDigits } from '../../../supabase/functions/leaders-api/logic.js';
import { CertHead, CertRows, certTab, HeldRows, inTab, ST, verifyLink } from './CertStage.jsx';

// الإعداد العام: يسري على كل الشهادات الجديدة، وما تخصّصه جهة يعلوه لمشاركيها. read: قراءة admin.cert-settings من الصفحة
const modelKey = (s) => JSON.stringify(Object.entries({ ...s, hours: String(s.hours ?? ''), signatory: s.signatory || null }).sort(([a], [b]) => (a < b ? -1 : 1)));
function Model({ read, canWrite, onSaved }) {
  const { toast, confirm } = useUI();
  const [s, setS] = useState(read.settings);
  const [mode, setMode] = useState(read.settings.signatory ? 'custom' : 'none');
  const [busy, setBusy] = useState(false);
  const extra = read.customized_orgs || 0, auto = read.computed_hours || null;
  const set = (k) => (e) => setS({ ...s, [k]: e.target.value });
  const draft = () => ({ ...s, signatory: mode === 'custom' ? s.signatory || { name: '', title: '' } : null });
  const dirty = canWrite && modelKey(draft()) !== modelKey(read.settings);
  useLeaveGuard(dirty, confirm, 'في نموذج الشهادة');
  const save = async () => {
    setBusy(true);
    const r = await L('admin.cert-settings-save', { settings: draft() });
    setBusy(false);
    toast(r.success ? 'حُفظت الإعدادات، وتسري على الشهادات الجديدة' : r.message, !r.success && 'error');
    if (r.success) { setS(r.settings); onSaved(r.settings); }
  };
  return (
    <section className="crx-model">
      <div className="ce-split">
      <div className="ce-form">
      <h2>نموذج الشهادة العام</h2>
      <p className="stg-m">يسري على كل الشهادات الجديدة ولا يغيّر ما صدر، وما تخصّصه جهة يعلوه لمشاركيها{extra ? ` (${extra} جهة مخصّصة الآن)` : ''}.</p>
      <label className="of-switch crx-auto"><input type="checkbox" checked={s.enabled} disabled={!canWrite} onChange={(e) => setS({ ...s, enabled: e.target.checked })} />
        <span>{s.enabled ? 'الإصدار التلقائي مفعّل' : 'الإصدار التلقائي متوقف'}</span></label>
      <fieldset disabled={!canWrite} className="ce-grid">
        <label className="of-field"><span className="of-label">اسم البرنامج</span><input value={s.program_ar} onChange={set('program_ar')} maxLength={200} /></label>
        <label className="of-field"><span className="of-label">اسم البرنامج بالإنجليزية</span><input dir="ltr" value={s.program_en} onChange={set('program_en')} maxLength={200} /></label>
        <label className="of-field"><span className="of-label">الساعات التدريبية</span><input inputMode="numeric" value={s.hours ?? ''} onChange={(e) => setS({ ...s, hours: latinDigits(e.target.value).replace(/\D/g, '') })} placeholder={auto?.hours && !auto.missing?.length ? `تلقائيًا: ${auto.hours}` : 'اختياري'} />
          <small className="la-muted">{auto?.missing?.length ? `لا تُحسب الساعات تلقائيًا حتى تُكتب مدة هذه الأنشطة: ${auto.missing.join('، ')}. حتى ذلك تبقى فارغة على الشهادة ما لم تكتبها هنا.` : auto?.hours ? `فارغ = ${auto.hours} ساعة محسوبة من جلسات البرنامج وأيامه، وتتبعها إن تغيرت.` : 'فارغ = تُحسب من مدد الجلسات والأيام في أنشطة البرنامج.'}</small></label>
      </fieldset>
      <h3 className="ce-sub">الموقّع <small>بجانب ختم Milestone الثابت</small></h3>
      <SignatoryChoice mode={mode} onMode={setMode} value={s.signatory} onChange={(signatory) => setS({ ...s, signatory })} disabled={!canWrite} />
      {(dirty || busy) && <button type="button" className="stg-do" onClick={save} disabled={busy}>{busy ? 'جارٍ الحفظ…' : 'احفظ النموذج'}</button>}
      <details className="crx-how" open={!s.enabled || undefined}><summary>متى تصدر الشهادة؟</summary>
        <ul>
          {/* النص يطابق الخادم (certificates.ts: onFinalApproved): كان يقول إنها تصدر بتغيير الحالة، وهي لا تصدر به (البند 9.2) */}
          <li>تُصدر تلقائيًا حين يُعتمد التقييم الختامي بقرار «اجتاز» أو «اجتاز بملاحظات»، ويؤكد المشارك اسمه كما سيُطبع، ثم يُقفل الاسم. تغيير الحالة يدويًا لا يصدر شهادة.</li>
          {/* النص يطابق الخادم (onFinalApproved): التوقف يحجب ولا يؤجل، وإعادة التفعيل لا تصدر ما فات */}
          <li>إيقاف الإصدار التلقائي يحجب شهادة كل من يُعتمد تقييمه أثناء التوقف، وإعادة تفعيله لا تصدر ما حُجب. ومن لم تصدر شهادته يظهر في «لم تصدر» بطريق إصدارها.</li>
        </ul>
      </details>
      </div>
      <CertPreview body={{ settings: draft() }} label="معاينة نموذج الشهادة" />
      </div>
    </section>
  );
}

function Reissue({ c, onClose, onDone }) {
  const [start] = useState(() => ({ name_ar: c.name_ar || '', name_en: c.name_en || '', reason: '' }));
  const [v, setV] = useState(start);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  // صندوقها .mid-box مثل نافذة التأكيد، فكان شرط Esc القديم يتجاهلها؛ Esc الآن للعليا وحدها (ui.jsx)
  const close = useGuardedClose(JSON.stringify(v) !== JSON.stringify(start), () => onClose());
  useEscape(close);
  const go = async (e) => {
    e.preventDefault();
    if (!v.reason.trim()) return setErr('اكتب سبب إعادة الإصدار');
    setBusy(true);
    const r = await L('admin.certificate-reissue', { id: c.id, ...v });
    setBusy(false);
    if (r.success) onDone(r.certificate?.serial); else setErr(r.message);
  };
  return (
    <div className="mid-ov" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <form className="mid-box ce-reissue" role="dialog" aria-modal="true" aria-label="إعادة إصدار الشهادة" onSubmit={go}>
        <p className="mid-msg">إعادة إصدار <span dir="ltr">{c.serial}</span>{c.program_ar && ` · ${c.program_ar}`}</p>
        <p className="la-muted">تُعلَّم الحالية «مستبدلة» وتشير صفحة تحققها إلى الجديدة، ويصل المشارك بريد بالشهادة الجديدة.</p>
        <label className="of-field"><span className="of-label">الاسم</span><input value={v.name_ar} onChange={(e) => setV({ ...v, name_ar: e.target.value })} /></label>
        <label className="of-field"><span className="of-label">الاسم بالإنجليزية</span><input dir="ltr" value={v.name_en} onChange={(e) => setV({ ...v, name_en: e.target.value })} /></label>
        <label className="of-field"><span className="of-label">السبب *</span><input value={v.reason} onChange={(e) => setV({ ...v, reason: e.target.value })} placeholder="مثل: تصحيح إملاء الاسم" /></label>
        {err && <small className="of-err" role="alert">{err}</small>}
        <div className="mid-act">
          <button className="mid-btn ok" disabled={busy}>{busy ? 'لحظة…' : 'إعادة الإصدار'}</button>
          <button type="button" className="mid-btn" onClick={close}>إلغاء</button>
        </div>
      </form>
    </div>
  );
}

const CERT_COLS = [
  { key: 'serial', label: 'الرقم', width: 22, get: (c) => c.serial }, { key: 'name', label: 'الاسم', width: 26, get: (c) => c.name_ar },
  { key: 'name_en', label: 'الاسم بالإنجليزية', width: 26, get: (c) => c.name_en }, { key: 'program', label: 'البرنامج', width: 30, get: (c) => c.program_ar }, { key: 'org', label: 'الجهة', width: 24, get: (c) => c.org_name },
  { key: 'issued', label: 'الإصدار', width: 16, get: (c) => date(c.issued_at) }, { key: 'status', label: 'الحالة', width: 12, get: (c) => ST[c.status]?.[0] || c.status },
  { key: 'reason', label: 'سبب الإلغاء', width: 30, get: (c) => c.revoke_reason }, { key: 'link', label: 'رابط التحقق', width: 44, get: verifyLink },
];
const CERT_SORTS = { serial: (c) => c.serial, name: (c) => c.name_ar, org: (c) => c.org_name, issued: (c) => c.issued_at, status: (c) => ST[c.status]?.[0] };

const CERT_ORDER = [['', 'الأحدث إصدارًا'], ['issued', 'الأقدم إصدارًا'], ['name', 'الاسم'], ['org', 'الجهة'], ['serial', 'الرقم']];

export default function Certificates({ canWrite, onPerson, orgs = [] }) {
  const { toast, prompt } = useUI();
  const [d, setD] = useState(null);
  const [cfg, setCfg] = useState(null);
  const [held, setHeld] = useState([]);
  const [pages, setPages] = useState(null);
  const [reissue, setReissue] = useState(null);
  const [busy, setBusy] = useState(false);
  const [f, setF, clearF, replaceF] = useFilters(['q', 'view', 'org', 'issued', 'sort', 'tab'], {}, { scope: 'certs' });
  const on = certTab(f);
  // النموذج يبقى حاضرًا بعد فتحه، فلا يضيع ما كُتب فيه ولم يُحفظ بالتنقل بين التبويبات
  const [seenModel, setSeenModel] = useState(on === 'model');
  const load = useCallback(async () => setD(await L('admin.certificates', {})), []);
  const loadCfg = useCallback(async () => { const r = await L('admin.cert-settings'); setCfg(r); if (r.success) setHeld(r.held || []); }, []);
  const loadPages = useCallback(async () => setPages(await L('admin.public-profiles', {})), []);
  useEffect(() => { load(); loadCfg(); loadPages(); }, [load, loadCfg, loadPages]);
  useEffect(() => { if (on === 'model') setSeenModel(true); }, [on]);
  const pick = (t) => setF(t === 'valid' ? { tab: '', view: '' } : t === 'off' ? { tab: '', view: 'off' } : { tab: t });

  // إفراغ الحالة داخل «ملغاة ومستبدلة» يعرضها كلها ويبقى فيها، ولا يقفز إلى السارية
  const stay = (p) => (on === 'off' && 'view' in p && !p.view ? { ...p, view: 'off' } : p);

  const open = (c) => openCertificate(async () => {
    const r = await L('admin.certificate', { id: c.id });
    if (!r.success) { toast(r.message, 'error'); return null; }
    return r.certificate.snapshot;
  }, c.status);
  // من لم تصدر شهادته واسمه مؤكد: تصدر من تقييمه المعتمد نفسه، ولو انتقل بعده إلى برنامج آخر
  const issue = async (h) => {
    setBusy(true);
    const r = await L('admin.certificate-issue-held', { participant_id: h.participant_id });
    toast(r.message, !r.success && 'error');
    if (r.success) { await loadCfg(); load(); }
    setBusy(false);
  };
  const revoke = async (c) => {
    const reason = await prompt(`سبب إلغاء شهادة ${c.name_ar} رقم ${c.serial}${c.program_ar ? ` في «${c.program_ar}»` : ''}؟ ستظهر صفحة تحققها «ملغاة».`, '', { danger: true, ok: 'إلغاء الشهادة', no: 'أبقِها سارية', need: 'اكتب السبب أولًا' });
    if (!reason?.trim()) return;
    const r = await L('admin.certificate-revoke', { id: c.id, reason });
    toast(r.success ? 'أُلغيت الشهادة' : r.message, !r.success && 'error');
    if (r.success) load();
  };
  const copy = (c) => { navigator.clipboard?.writeText(verifyLink(c)); toast('نُسخ رابط التحقق'); };

  const all = d?.certificates || [];
  const fields = useMemo(() => [
    { key: 'org', label: 'الجهات', near: 'الجهة', get: (c) => c.organization_id || orgs.find((o) => o.name === c.org_name)?.id || 'none', options: [...orgs.map((o) => [o.id, o.name]), ['none', 'بدون جهة']] },
    { key: 'issued', label: 'الإصدار', all: 'أي تاريخ إصدار', type: 'period', get: (c) => c.issued_at },
  ], [orgs]);
  const presets = useMemo(() => Object.entries(ST).map(([k, [l]]) => ({ key: k, label: l, main: true, test: (c) => c.status === k })), []);
  const mine = useMemo(() => all.filter((c) => inTab(c, on)), [all, on]);
  const counts = useMemo(() => presetCounts(all, presets), [all, presets]);
  // التبويب ليس فلترًا: السارية و«ملغاة ومستبدلة» قائمتان، والحالة داخل الثانية فلتر
  const flt = useMemo(() => ({ ...f, tab: '', view: ['off', 'valid'].includes(f.view) ? '' : f.view }), [f]);
  const match = useCallback((rows, state) => applyFilters(rows, { fields, presets, text: (c) => [c.serial, c.name_ar, c.name_en, c.org_name, c.program_ar].join(' ') }, state), [fields, presets]);
  const rows = useMemo(() => sortRows(match(mine, flt), CERT_SORTS, f.sort), [match, mine, flt, f.sort]);
  const list = on === 'valid' || on === 'off';
  // البحث في قائمة واحدة، ومن لم توجد شهادته فيها قد تكون في الأخرى: يُقال ويُفتح
  const other = list && !rows.length && f.q ? match(all.filter((c) => !inTab(c, on)), { ...flt, view: '' }).length : 0;
  // المؤشرات من الخادم بمرشح الإحصاءات (بلا حساب العرض وحسابات الاختبار)، لا من صفوف السجل التي تُظهر الاختبار بشارته.
  // الخادم قبل نشر هذا التحديث لا يرسلها: تُعدّ من الصفوف كما كانت
  const st = d?.stats || (d?.success ? { total: all.length, valid: counts.valid || 0, suspended: counts.suspended || 0, revoked: counts.revoked || 0, replaced: counts.replaced || 0 } : null);
  const waiting = (pages?.profiles || []).filter((p) => !p.hidden_at && !p.reviewed_at).length;
  return (
    <div className="crx-all">
      <CertHead st={st} checks={d?.checks || 0} failed={d && !d.success} held={held} enabled={cfg?.success ? cfg.settings.enabled !== false : undefined} pages={waiting}
        last={all.find((c) => c.status === 'valid' && !c.is_test) || null} on={on} onTab={pick} onOpen={open}
        links={<>
          <ExportButton scope="certs" meta={{ kind: 'CRT', title: 'سجل الشهادات', sheet: 'الشهادات', file: 'Certificates' }} columns={CERT_COLS} all={all} filtered={list ? rows : all} noun="شهادة" />
          <a href={`${SITES.leaders}/v`} target="_blank" rel="noopener noreferrer">تحقق من رقم</a>
        </>} />
      <StagePage className="crx-pg">
        <div role="tabpanel" id={`ce-panel-${on}`} aria-labelledby={`ce-tab-${on}`}>
          {list && (!d ? <Spinner /> : !d.success ? <LoadError message={d.message} onRetry={load} />
            : !mine.length ? (on === 'off' ? <p className="stg-m">لا شهادة ملغاة ولا مستبدلة.</p>
              : <Empty title="لا شهادات بعد" hint="تصدر تلقائيًا باعتماد التقييم الختامي بنجاح وتأكيد المشارك اسمه، وتظهر هنا مع رابط تحقق لكل منها." />) : (<>
              <FilterBar scope="certs" calm state={flt} set={(p) => setF(stay(p))} clear={() => { clearF(); setF({ view: on === 'off' ? 'off' : '' }); }}
                replace={(n) => replaceF(typeof n === 'function' ? (s) => stay({ ...n(s), tab: s.tab }) : stay({ ...n, tab: f.tab }))}
                fields={fields} presets={on === 'off' ? presets.filter((p) => p.key !== 'valid') : []} counts={counts}
                shown={rows.length} total={mine.length} noun="شهادة" placeholder="ابحث بالاسم أو رقم الشهادة" sorts={CERT_ORDER} />
              {rows.length ? <CertRows rows={rows} canWrite={canWrite} onPerson={onPerson} onOpen={open} onCopy={copy} onReissue={setReissue} onRevoke={revoke} />
                : other > 0 ? <p className="stg-m" role="status">لا شهادة هنا تطابق بحثك، وفي {on === 'off' ? 'السارية' : '«ملغاة ومستبدلة»'} ما يطابقه. <button type="button" className="stg-act" onClick={() => setF({ view: on === 'off' ? '' : 'off' })}>اعرضه</button></p>
                  : isFiltered(flt) ? <NoMatch what="شهادات" /> : null}
            </>))}
          {on === 'held' && (!cfg ? <Spinner /> : !cfg.success ? <LoadError message={cfg.message} onRetry={loadCfg} />
            : held.length ? <HeldRows held={held} canWrite={canWrite} enabled={cfg.settings.enabled !== false} busy={busy} onPerson={onPerson} onIssue={issue} />
              : <p className="stg-m">كل من اعتُمد تقييمه الختامي بنجاح صدرت شهادته.</p>)}
          {on === 'pages' && <PublicProfiles d={pages} reload={loadPages} canWrite={canWrite} onPerson={onPerson} />}
          {on === 'model' && (!cfg ? <Spinner /> : !cfg.success && <LoadError message={cfg.message} onRetry={loadCfg} />)}
        </div>
        {seenModel && cfg?.success && <div hidden={on !== 'model'}><Model read={cfg} canWrite={canWrite} onSaved={(settings) => setCfg((c) => ({ ...c, settings }))} /></div>}
      </StagePage>
      {reissue && <Reissue c={reissue} onClose={() => setReissue(null)} onDone={(serial) => { setReissue(null); toast(`صدرت الشهادة ${serial || ''}`); load(); }} />}
    </div>
  );
}
