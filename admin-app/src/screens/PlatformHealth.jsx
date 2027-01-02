// ════════════════════════════════════════════════════════════════
// الإعداد › صحة المنصة: بيت واحد لجاهزية الإطلاق وفحوص المنصة وحالة النظام وبيئة التجربة
// ════════════════════════════════════════════════════════════════
// تصور تبويبات الإدارة 2026-11-24 (المرحلة أ، القسم 0.1): نُقلت هذه البطاقات من «نظرة عامة» كما هي، و«نظرة عامة» تقرأ
// حكمها وحده سطرًا في شريط «يحتاج انتباهك» (today.js exceptionRows). القاعدة: لا يُصلح بند هنا؛ تُعرض الحال ويُنقل
// المدير إلى مكان الإصلاح. صحة البريد والتنبيه بطاقتها في مركز البريد، وهنا حكمها سطرًا برابط إليها.
// كل مكوّن مجال هنا يُرسم من هذه الشاشة وحدها (حارسه single-source.test.js).
import React, { useEffect, useState } from 'react';
import { L } from '../leaders.js';
import { refresh as refreshOps, useOpsHealth } from '../ops-watch.js';
import { Spinner, useUI } from '../ui.jsx';
import { Stage, StagePage } from '../Stage.jsx';
import { DemoLinks, resetConfirmAr, useDemoLinks } from '../DemoLinks.jsx';
import { readinessSummary } from '../org-hub.js';
import { date, dateTime } from '../dates.js';
import { exceptionRows, orgsReadinessRows, phAnchor, systemNotes, UNDELIVERED_AR } from '../today.js';
import { tabAllowed } from '../leaders-tabs.js';
import { anchorOf, parseRoute } from '../route.js';
import { countAr, NO_REVIEWER_VIEW } from '../../../supabase/functions/leaders-api/labels.js';
import '../health.css';
import { unitAr } from '../../../supabase/functions/leaders-api/count-ar.js';

// وجهة بند الجاهزية الناقص: اسم الجهة أو الدفعة يفتح ملفها، والبرنامج قائمة البرامج (لا ملف لكل برنامج)
const refHref = (r) => (r.kind === 'org' ? `#/leaders/orgs/${encodeURIComponent(r.id)}` : r.kind === 'program' ? '#/leaders/programs' : `#/leaders/programs/${encodeURIComponent(r.id)}`);

// حالة النظام: ترحيلات لم تُطبَّق بوسم بوابة النشر، وأسرار ناقصة، واقتراب البريد من سقفه اليومي، وما تعذّرت قراءته منها.
// الوسم من الخادم (pending_migrations، المصدر نفسه لبوابات المراحل): المؤجل بقرار لا يُطلب تطبيقه. خادم قبل الحقل يُقرأ كما كان
function SystemState({ h }) {
  if (!h?.success) return <section id="ph-system" tabIndex={-1} className="hx-line is-warn" role="status" aria-label="حالة النظام"><h3>حالة النظام</h3><p>تعذّرت قراءتها الآن، فلا يُعرف إن كانت سليمة. أعد الفحص بعد قليل.</p></section>;
  if (!systemNotes(h)) return <section id="ph-system" tabIndex={-1} className="hx-line" aria-label="حالة النظام"><h3>حالة النظام</h3><p>سليمة: الترحيلات مطبقة والأسرار مضبوطة.</p></section>;
  const near = h.mail.today >= h.mail.cap * 0.8;
  const pending = h.pending_migrations || (h.missing_migrations || []).map((name) => ({ name, gate: 'blocking' }));
  const gate = (g) => pending.filter((m) => m.gate === g);
  const files = (list) => list.map((m) => <code key={m.name}>{m.name}.sql</code>);
  return (
    <section id="ph-system" tabIndex={-1} className={`hx-line ${gate('blocking').length ? 'is-bad' : 'is-warn'}`} role="status" aria-label="حالة النظام">
      <h3>حالة النظام</h3>
      <div>
        {h.migrations_ledger === false && <p>تعذّرت قراءة سجل الترحيلات، فلا يُعرف ما لم يُطبَّق.</p>}
        {h.mail.today == null && <p>تعذّرت قراءة عداد البريد: لا يخرج الآن إلا الرموز والتنبيه، والتذكيرات في الطابور.</p>}
        {gate('blocking').length > 0 && <p>ترحيلات لم تُطبَّق على الإنتاج، تُطبَّق بسير migrate.yml بأسمائها قبل نشر الدوال: {files(gate('blocking'))}</p>}
        {gate('tolerant').length > 0 && <p>ترحيلات لم تُطبَّق تعمل الدوال قبلها وبعدها، تُطبَّق بسير migrate.yml في أقرب نافذة: {files(gate('tolerant'))}</p>}
        {gate('deferred').length > 0 && <p>ترحيلات مؤجلة بقرار، لا تُطبَّق قبل رفع التأجيل: {gate('deferred').map((m) => <span key={m.name}><code>{m.name}.sql</code>{m.note ? ` (${m.note})` : ''} </span>)}</p>}
        {h.missing_secrets.length > 0 && <p>أسرار ناقصة في دالة leaders-api: {h.missing_secrets.map((k) => <code key={k}>{k}</code>)}</p>}
        {near && <p>رسائل الرموز اليوم {h.mail.today} من {h.mail.cap}. عند السقف يتوقف إرسال الرموز حتى الغد، ويبقى الدخول بمفتاح المرور.</p>}
      </div>
    </section>
  );
}

// جاهزية الإطلاق: كل بند ناقص يحمل رابطه إلى حيث يُصلح (where وrefs من admin.health)، والمكتمل مطوي تحت عدده
function Readiness({ items }) {
  const all = items || [];
  if (!all.length) return null;
  const todo = all.filter((x) => !x.ok);
  const done = all.filter((x) => x.ok);
  return (
    <section id="ph-launch" tabIndex={-1} className="hx-ready" aria-label="جاهزية الإطلاق" data-missing={todo.length}>
      <h2>جاهزية الإطلاق</h2>
      <p className="hx-of"><b>{done.length}</b> من {all.length}</p>
      {todo.length > 0 && (
        <ul>
          {todo.map((x) => (
            <li key={x.key} data-key={x.key}>
              <span>{x.label}</span>
              {x.refs?.length > 0 && <span className="hx-refs">{x.refs.map((r) => <a key={r.id} className="stg-act" href={refHref(r)}>{r.name}</a>)}</span>}
              {x.where && !x.unchecked && !x.refs?.length && <a className="stg-act" href={`#/leaders/${x.where}`} aria-label={`اضبطه: ${x.label}`}>اضبطه</a>}
            </li>
          ))}
        </ul>
      )}
      {done.length > 0 && (
        <details className="hx-done">
          <summary>{countAr(done.length, 'بند مكتمل', 'بندان مكتملان', 'بنود مكتملة', 'بندًا مكتملًا')}</summary>
          <ul>{done.map((x) => <li key={x.key}>{x.label}</li>)}</ul>
        </details>
      )}
    </section>
  );
}

// جاهزية الجهات: سطر لكل جهة فعّالة بما بقي فيها (org-hub.js نفسه الذي في رأس صفحتها)، ويفتح صفحتها
function OrgsReadiness({ orgs }) {
  const rows = orgsReadinessRows(orgs);
  if (!rows.length) return null;
  const ready = rows.filter((x) => !x.r.missing && !x.r.unchecked).length;
  const open = rows.filter((x) => x.r.missing || x.r.unchecked);
  const done = rows.filter((x) => !x.r.missing && !x.r.unchecked);
  const link = (o) => <a href={`#/leaders/orgs/${encodeURIComponent(o.id)}`}><b>{o.name}</b></a>;
  return (
    <section id="ph-orgs" tabIndex={-1} className="hx-ready stg-sec" aria-label="جاهزية الجهات">
      <h2>جاهزية الجهات</h2>
      <p className="hx-of"><b>{ready}</b> من {rows.length} جاهزة</p>
      {open.length > 0 && (
        <ul>
          {open.map(({ o, r }) => (
            <li key={o.id}>{link(o)}
              <small>{r.missing > 0 ? r.items.filter((x) => !x.ok && !x.unchecked).map((x) => x.title).join('، ') : readinessSummary(r)}</small></li>
          ))}
        </ul>
      )}
      {done.length > 0 && (
        <details className="hx-done">
          <summary>{countAr(done.length, 'جهة جاهزة', 'جهتان جاهزتان', 'جهات جاهزة', 'جهة جاهزة')}</summary>
          <ul>{done.map(({ o }) => <li key={o.id}>{link(o)}</li>)}</ul>
        </details>
      )}
    </section>
  );
}

// الفحوص التشغيلية (admin.platform-health): الأحكام والنصوص من الخادم (platform-health.js) كما هي، وسطر علاج لكل خلل
const PH_LEVEL_AR = { ok: 'سليم', warn: 'يحتاج انتباهًا', bad: 'خلل', unknown: 'غير معروف' };
function PlatformChecks({ r }) {
  if (!r) return null;
  if (!r.success) return <p id="ph-checks" tabIndex={-1} className="stg-late">تعذّرت قراءة فحوص المنصة الآن.</p>;
  if (!Array.isArray(r.checks) || !r.checks.length) return null;
  return (
    <section id="ph-checks" tabIndex={-1} aria-label="الفحوص التشغيلية" data-level={r.level}>
      <ul>
        {r.checks.map((c) => (
          <li key={c.key} id={phAnchor(`ph-${c.key}`)} tabIndex={-1} className={`hx-line ph-row is-${c.level}`} data-level={c.level}>
            <h3>{c.label}</h3>
            <div>
              <p><b className="hx-state">{PH_LEVEL_AR[c.level]}</b> <span>{c.line}</span></p>
              {c.remedy && <p className="hx-remedy">{c.remedy}</p>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

// آخر 30 يومًا من سجل التنبيهات (platform-health.js alertHistory): عمود لكل يوم، بلا نسبة تشغيل لا يعرفها الخادم
const DAY_CLASS = { 0: 'is-ok', 1: 'is-warn', 2: 'is-bad' };
const DAY_AR = { 0: 'بلا تنبيه', 1: 'تنبيه', 2: 'تنبيه حرج' };
const DAY_MS = 864e5;
export const agoDays = (i) => (i === 0 ? 'اليوم' : i === 1 ? 'أمس' : i === 2 ? 'قبل يومين' : `قبل ${i} ${unitAr(i, 'أيام', 'يومًا')}`);
export const cleanDays = (n) => countAr(n, 'يوم بلا تنبيه', 'يومان بلا تنبيه', 'أيام بلا تنبيه', 'يومًا بلا تنبيه');
function History({ rows, at }) {
  if (!Array.isArray(rows) || !rows.length) return null;
  const now = Date.parse(at);
  const unknown = rows.some((x) => x.days.includes(null));
  return (
    <section className="hx-hist" aria-labelledby="hx-hist">
      <div className="hx-hh"><h2 id="hx-hist">آخر 30 يومًا</h2><p aria-hidden="true">أيام بلا تنبيه</p></div>
      <ul>
        {rows.map((x) => {
          const n = x.days.length;
          const back = n - 1 - x.days.findLastIndex((d) => d > 0);
          return (
            <li key={x.key} data-service={x.key}>
              <div><h3>{x.label}</h3>
                <p className={x.last && back === 0 ? (x.last.critical ? 'is-bad' : 'is-warn') : ''}>{x.last ? `${x.last.label}، ${agoDays(back)}` : 'بلا تنبيه'}</p></div>
              <div className="hx-days" role="img" aria-label={`${x.label}: ${cleanDays(x.clean)} من ${n}`}>
                {x.days.map((d, i) => <i key={i} className={DAY_CLASS[d] || ''} title={`${date(new Date(now - (n - 1 - i) * DAY_MS).toISOString())}: ${DAY_AR[d] || 'غير معروف'}`} />)}
              </div>
              <p className="hx-clean"><b>{x.clean}</b> {unitAr(x.clean, 'أيام', 'يومًا')}</p>
            </li>
          );
        })}
      </ul>
      <p className="hx-key"><span><i className="is-ok" />يوم بلا تنبيه</span><span><i className="is-warn" />تنبيه</span><span><i className="is-bad" />تنبيه حرج</span>{unknown && <span><i />غير معروف</span>}</p>
    </section>
  );
}

// تنبيهات أعطال لم تصل أي قناة (core.ts missedAlerts): تظهر هنا حتى تصل مجموعةً في الساعة التالية، ولكل منها مكان إصلاحه
// مكان الإصلاح، وإن كان هذه الصفحة نفسها (لا شاشة للتنبيه) فالخطوة نصًا بدل زر لا يفتح شيئًا
function LostFix({ x, owner }) {
  const { tab } = parseRoute(x.screen);
  if (tab === 'health') return <span className="hx-remedy">{x.fix}</span>;
  return tabAllowed(tab, owner) ? <a className="stg-act" href={x.screen}>{x.button}</a> : <span className="hx-remedy">يصلحه المدير العام</span>;
}

function Undelivered({ list, owner }) {
  if (!Array.isArray(list) || !list.length) return null;
  return (
    <section id="ph-undelivered" tabIndex={-1} className={`hx-line hx-lost ${list.some((x) => x.critical) ? 'is-bad' : 'is-warn'}`} aria-label={UNDELIVERED_AR} data-testid="ph-undelivered">
      <h3>{UNDELIVERED_AR}</h3>
      <div>
        <ul>{list.map((x) => <li key={`${x.kind} ${x.screen}`}><span><b>{x.title}</b> <small>{dateTime(x.since)}</small></span><LostFix x={x} owner={owner} /></li>)}</ul>
        <p className="hx-remedy">نعيد إرسالها كل ساعة حتى تصل. إن بقيت هنا فقناة التنبيه نفسها متعطلة: راجع البريد وSlack.</p>
      </div>
    </section>
  );
}

// صحة البريد والتنبيه: بطاقتها الكاملة في مركز البريد (المصدر الواحد)، وهنا حكمها سطرًا برابط إليها
function MailVerdict({ enabled }) {
  const { verdict, failed } = useOpsHealth(enabled);
  if (!enabled) return null;
  const lv = failed ? 'unread' : verdict?.level;
  const text = failed ? 'تعذّرت قراءة صحة البريد والتنبيه الآن.' : !verdict ? 'جارٍ الفحص…' : verdict.title;
  return (
    <section className={`hx-line ${lv === 'red' ? 'is-bad' : lv && lv !== 'green' ? 'is-warn' : ''}`} aria-label="البريد والتنبيه" data-level={lv || 'checking'}>
      <h3>البريد والتنبيه</h3><p>{text}</p>
      <a className="stg-act" href="#/leaders/mailcenter">افتح البريد</a>
    </section>
  );
}

// وثائق مقدَّمة بلا مراجع (تصور صدق حالة المراجع، المرحلة 1): العدد من قائمة الوثائق نفسها (reviewer.state = none)،
// والبطاقة تفتح عرض «بلا مراجع» هناك. لا شيء يُعرض حين لا وثيقة يتيمة أو تعذّرت القراءة
export function NoReviewerCard({ n }) {
  if (!n) return null;
  return (
    <section id="ph-no-reviewer" tabIndex={-1} className="hx-line is-warn" aria-label="وثائق بلا مراجع" data-level="warn" data-testid="ph-no-reviewer">
      <h3>وثائق بلا مراجع</h3><p>{countAr(n, 'وثيقة واحدة مقدَّمة', 'وثيقتان مقدَّمتان', 'وثائق مقدَّمة', 'وثيقة مقدَّمة')} لا مستشار لها ولا مشرف افتراضي</p>
      <a className="stg-act" href={`#/leaders/capstones?view=${NO_REVIEWER_VIEW}`}>عيّن من يراجعها</a>
    </section>
  );
}

// حسابات «قد يكون مكررًا» (حماية التكرار، duplicates.ts): العدد من admin.health، والبطاقة تفتح عرضها في المشاركين
export function DuplicatesCard({ n }) {
  if (!n) return null;
  return (
    <section id="ph-duplicates" tabIndex={-1} className="hx-line is-warn" aria-label="حسابات قد تكون مكررة" data-level="warn" data-testid="ph-duplicates">
      <h3>قد يكون مكررًا</h3><p>{countAr(n, 'حساب واحد', 'حسابان', 'حسابات', 'حسابًا')} باسم مطابق في الجهة والدفعة نفسيهما</p>
      <a className="stg-act" href="#/leaders/participants?view=dup">راجعها</a>
    </section>
  );
}

// الحساب التجريبي للورش: يفتح تطبيق المشارك من شاشة الدخول مع جولة الخطوات، ويُعاد إلى البداية بضغطة
function DemoCard() {
  const { toast, confirm } = useUI();
  const [busy, setBusy] = useState(false);
  // روابط التجربة: تُسمّى النشطة منها في تأكيد إعادة الضبط، فالحساب واحد يشتركون فيه
  const links = useDemoLinks();
  const openDemo = async () => {
    // النافذة تُفتح فورًا بضغطة المستخدم، ثم يُكتب فيها الرابط، فلا يمنعها المتصفح
    const w = window.open('', '_blank');
    setBusy(true);
    const r = await L('admin.demo-open');
    setBusy(false);
    if (!r.success) { w?.close(); return toast(r.message, 'error'); }
    if (w) w.location.href = r.url; else location.href = r.url;
  };
  const reset = async () => {
    // القائمة تُقرأ من جديد قبل السؤال: رابط أنشأه مدير آخر للتو يُذكر باسمه
    const now = await links.load();
    if (!(await confirm(resetConfirmAr(now?.success ? now.links : links.state?.links), { danger: true, ok: 'أعده إلى البداية' }))) return;
    setBusy(true);
    const r = await L('admin.demo-reset');
    setBusy(false);
    toast(r.success ? 'أُعيد الحساب التجريبي إلى البداية' : r.message, !r.success && 'error');
  };
  return (
    <section className="hx-demo">
      <p className="stg-m">للورش: جولة حيّة كاملة بحساب لا يدخل الإحصاءات.</p>
      <div className="stg-line-acts">
        <button type="button" className="stg-do" disabled={busy} onClick={openDemo}>افتح الحساب التجريبي</button>
        <button type="button" className="stg-act quiet" disabled={busy} onClick={reset}>أعِده إلى البداية</button>
      </div>
      <details className="hx-done"><summary>كيف يعمل؟</summary><p>للورش: يفتح المنصة من شاشة الدخول، وجولة حيّة بثماني عشرة خطوة تضيء كل عنصر وتشرح المنظومة كاملة. في أعلى شاشاته شريط «حساب تجريبي» وفيه «تخطَّ هذه المرحلة» و«افتح كل المراحل»، فتُعرض الرحلة كلها في جلسة واحدة. لا يدخل الإحصاءات ولا يصله بريد ولا تصدر له شهادة.</p></details>
      <DemoLinks state={links.state} load={links.load} />
    </section>
  );
}

// جملة المشهد من الأحكام نفسها: العطل باسمه إن كان واحدًا، ولا يُقال «كل شيء يعمل» عما لم يُقرأ
export function healthSay({ rows, level, unread, checking = false }) {
  const bad = rows.filter((x) => x.level === 'bad');
  if (bad.length === 1 && bad[0].key === 'ph-undelivered') return UNDELIVERED_AR;
  if (bad.length === 1) return rows.length > 1 || unread || checking ? `عطل في ${bad[0].where}` : `كل شيء يعمل عدا ${bad[0].where}`;
  if (bad.length) return countAr(bad.length, '', 'عطلان يحتاجان إصلاحًا', 'أعطال تحتاج إصلاحًا', 'عطلًا يحتاج إصلاحًا');
  if (level === 'checking') return 'لحظة، تُفحص المنصة';
  if (unread) return 'المنصة تعمل، وبعض فحوصها لم يُقرأ';
  return rows.length ? 'المنصة تعمل' : 'كل شيء يعمل';
}

export default function PlatformHealth({ orgs = [], orgsLoaded = true, canWrite, isOwner = false, reloadOrgs = null }) {
  const writer = canWrite !== false;
  const ops = useOpsHealth(writer);
  const [d, setD] = useState(null);
  const [n, setN] = useState(0);
  const [orphans, setOrphans] = useState(0);
  useEffect(() => {
    let live = true;
    if (writer) L('admin.capstones', { status: 'submitted' }).then((r) => live && setOrphans((r?.capstones || []).filter((x) => x.reviewer?.state === 'none').length), () => {});
    setD(null);
    Promise.all([
      L('admin.health').catch(() => null),
      L('admin.platform-health').catch(() => ({ success: false })),
    ]).then(([h, ph]) => live && setD({ h, ph, at: new Date().toISOString() }));
    return () => { live = false; };
  }, [n]);
  // الرابط العميق من «ما يحتاج انتباهك» (‎#/leaders/health#ph-launch‎): بعد وصول الفحوص يُنقل إلى البند ويُركَّز عليه.
  // المرساة غير الموجودة (بند سلم منذ فتح الرابط) تُبقي الصفحة في أعلاها، فلا تنقل إلى غير ما سُمّي
  useEffect(() => {
    if (!d) return undefined;
    const go = () => {
      const a = anchorOf(window.location.hash);
      const el = a && document.getElementById(a);
      if (el) { el.scrollIntoView?.({ block: 'start' }); el.focus?.({ preventScroll: true }); }
    };
    go();
    // تغيّر المرساة وحدها لا يعيد تركيب الشاشة: يُتابع hashchange
    window.addEventListener('hashchange', go);
    return () => window.removeEventListener('hashchange', go);
  }, [d]);
  // «أعد الفحص» يسأل كل مصادر الحكم: الحالة والفحوص، وصحة البريد، والجهات
  const recheck = () => { setN((x) => x + 1); if (writer) refreshOps(); reloadOrgs?.(); };
  const again = <button type="button" onClick={recheck}>أعد الفحص</button>;
  if (!d) return <><Stage title="صحة المنصة" low id="hx-h" busy say="لحظة، تُفحص المنصة" /><StagePage className="hx-pg"><Spinner /></StagePage></>;
  const { h, ph } = d;
  const rows = exceptionRows({ ops: writer ? ops : null, h, orgs, canWrite: writer, ph });
  const checking = (writer && !ops.verdict && !ops.failed) || (writer && !orgsLoaded);
  const level = rows.some((x) => x.level === 'bad') ? 'bad' : rows.length ? 'warn' : checking ? 'checking' : 'ok';
  const unread = !h?.success || !ph?.success || (writer && ops.failed) || ph?.undelivered === null || (ph?.checks || []).some((c) => c.level === 'unknown');
  const top = rows[0];
  const more = rows.filter((x) => x.level !== 'bad').length;
  // الفعل الذهبي يفتح الأشد: في هذه الصفحة يُنقل إليه وفوقه علاجه، وغيره شاشته
  const here = top?.href.startsWith('#/leaders/health');
  const jump = () => { const el = document.getElementById(anchorOf(top.href)); if (el) { el.scrollIntoView?.({ block: 'center' }); el.focus?.({ preventScroll: true }); } };
  return (
    <div className="ph-page" data-level={level}>
      <Stage title="صحة المنصة" low id="hx-h" links={again} say={healthSay({ rows, level, unread, checking })}
        sub={<>{more > 0 && <><em>{countAr(more, 'أمر واحد يحتاج انتباهك', 'أمران يحتاجان انتباهك', 'أمور تحتاج انتباهك', 'أمرًا يحتاج انتباهك')}</em>، </>}آخر فحص {dateTime(d.at)}</>}
        act={top && <a className="stg-go" href={top.href} onClick={here ? (e) => { e.preventDefault(); jump(); } : undefined}>{here ? 'افتح خطوات الإصلاح' : `افتح ${top.where}`}</a>} />
      <StagePage className="hx-pg" sideLabel="الجاهزية"
        side={writer && (h?.readiness?.length > 0 || orgsReadinessRows(orgs).length > 0) ? <><Readiness items={h?.readiness} /><OrgsReadiness orgs={orgs} /></> : null}
        after={writer && <details id="ph-demo" className="hx-env stg-sec"><summary>بيئة التجربة <small>الحساب التجريبي وروابط التجربة</small></summary><DemoCard /></details>}>
        <History rows={ph?.history} at={d.at} />
        <div className="hx-now stg-sec">
          <h2>حالها الآن</h2>
          <Undelivered list={ph?.undelivered} owner={isOwner} />
          <PlatformChecks r={ph} />
          <MailVerdict enabled={writer} />
          <SystemState h={h} />
          {writer && <NoReviewerCard n={orphans} />}
          <DuplicatesCard n={h?.suspected_duplicates} />
        </div>
      </StagePage>
    </div>
  );
}
