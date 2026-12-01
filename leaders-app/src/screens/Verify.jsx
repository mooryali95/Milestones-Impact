// ════════════════════════════════════════════════════════════════
// التحقق العام من شهادة: leaders.sunkvalue.com/v/<الرقم>
// ════════════════════════════════════════════════════════════════
// صفحة مفتوحة بلا دخول، يصلها من يمسح رمز QR على الشهادة. تعرض حالة
// الشهادة وما يثبتها وحده: الاسم والبرنامج والدفعة والجهة وتاريخ الإصدار والرقم. لا لقطة ولا توقيع ولا قرار
// تقييم، فلا تُعرض الشهادة كاملة هنا؛ نسختها الرسمية عند صاحبها.
import { CONTACT_EMAIL, DOC_VERIFY_AR } from '../../../supabase/functions/leaders-api/labels.js';
import React, { useEffect, useState } from 'react';
import { call } from '../api.js';

// D05: غير السارية تُعرض حالتها وحدها؛ الخادم لا يرسل لقطتها، فلا اسم ولا تفاصيل شخصية
const STATE = {
  valid: 'شهادة صحيحة وسارية',
  suspended: 'شهادة معلّقة حتى يُستكمل اعتماد التقييم الختامي',
  revoked: 'شهادة ملغاة',
  replaced: 'استُبدلت بإصدار أحدث',
  invalid: 'بيانات الشهادة لا تطابق توقيعها',
  missing: 'لا توجد شهادة بهذا الرقم',
};
// المرحلة 2 (تصور سهولة الاستخدام): الحالة شارة بأيقونة ونص ولون حالة من --st-*، فلا يُعتمد على اللون وحده (WCAG 1.4.1)
const BADGE = {
  valid: { tone: 'ok', icon: '✓' },
  registered: { tone: 'ok', icon: '✓' },
  suspended: { tone: 'warn', icon: '!' },
  revoked: { tone: 'bad', icon: '×' },
  invalid: { tone: 'bad', icon: '×' },
  missing: { tone: 'bad', icon: '?' },
  replaced: { tone: 'info', icon: '↻' },
  withheld: { tone: 'info', icon: 'i' },
};
function State({ k, children, ...rest }) {
  const b = BADGE[k] || BADGE.withheld;
  return <p className={`vf-state ${k} t-${b.tone}`} {...rest}><i aria-hidden="true">{b.icon}</i>{children}</p>;
}
// جولة الجوال: العنوان قصير، والتفصيل سطر صغير تحته
const NOTE = {
  invalid: <>لا تعتمد عليها، وراسل <bdi className="ltr">{CONTACT_EMAIL}</bdi> للتأكد.</>,
  missing: <>تأكد من الرقم كما هو مطبوع على الشهادة، مثل <bdi className="ltr">MI-LDR-2026-XXXXXX</bdi>.</>,
};
// خطأ الشبكة: الرسالة وزر يعيد الطلب نفسه
function Retry({ message, onRetry }) {
  return <div className="vf-retry stack" role="alert"><p className="muted">{message}</p><button type="button" className="btn sm" onClick={onRetry}>أعد المحاولة</button></div>;
}
const fmt = (d) => (d ? new Date(d).toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { year: 'numeric', month: 'long', day: 'numeric' }) : '');

// صيغ المسار المدعومة: /v/<الرقم> (الرابط الرسمي في الشهادة ورمزها) و/v/cert/<الرقم> و/v/certificate/<الرقم>، بشرطة ختامية أو بدونها
export const serialFromPathname = (pathname) => {
  let parts;
  try { parts = decodeURIComponent(pathname || '').split('/'); } catch { parts = String(pathname || '').split('/'); }
  parts = parts.map((x) => x.trim()).filter(Boolean);
  if (parts[0]?.toLowerCase() === 'v') parts.shift();
  if (/^(cert|certificate)$/i.test(parts[0] || '')) parts.shift();
  return (parts[0] || '').toUpperCase();
};
export const serialFromPath = () => serialFromPathname(location.pathname);

function CertificateVerify() {
  const [serial, setSerial] = useState(serialFromPath);
  const [q, setQ] = useState(serial);
  const [r, setR] = useState(null);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    if (!serial) return;
    setR(null);
    call('cert.verify', { serial }).then(setR);
  }, [serial, tries]);

  const search = (e) => {
    e.preventDefault();
    const s = q.trim().toUpperCase();
    history.replaceState(null, '', `/v/${encodeURIComponent(s)}`);
    setSerial(s);
  };

  const state = !r ? null : !r.success ? null : !r.found ? 'missing' : r.status;
  const c = r?.certificate;
  return (
    <div className="vf">
      <h1 className="eyebrow" style={{ textAlign: 'center' }}>التحقق من الشهادات · <span lang="en">Certificate verification</span></h1>
      <div className="vf-card" aria-live="polite" data-tour="verify">
        {serial && !r && <div className="spinner" aria-label="جارٍ التحقق" style={{ margin: '20px auto' }} />}
        {r && !r.success && <Retry message={r.message} onRetry={() => setTries((n) => n + 1)} />}
        {state && <>
          <State k={state}>{STATE[state]}</State>
          {NOTE[state] && <p className="small muted vf-note">{NOTE[state]}</p>}
          {state === 'replaced' && r.replacement && <p className="small"><a href={`/v/${r.replacement}`}>اعرض الإصدار الأحدث</a></p>}
          {c && <>
            <p className="vf-name">{c.name_ar}</p>
            {c.name_en && <p className="vf-en">{c.name_en}</p>}
            <dl>
              <dt>رقم الشهادة</dt><dd className="ltr" style={{ textAlign: 'start' }}>{c.serial}</dd>
              <dt>البرنامج</dt><dd>{c.program_ar}{c.track_ar ? ` · ${c.track_ar}` : ''}</dd>
              {c.cohort_ar && <><dt>الدفعة</dt><dd>{c.cohort_ar}</dd></>}
              {c.org?.name && <><dt>الجهة</dt><dd>{c.org.name}</dd></>}
              <dt>تاريخ الإصدار</dt><dd>{fmt(c.issued_at)}</dd>
              {r.revoked_at && <><dt>{state === 'replaced' ? 'تاريخ الاستبدال' : 'تاريخ الإلغاء'}</dt><dd>{fmt(r.revoked_at)}</dd></>}
              <dt>الجهة المصدِرة</dt><dd>Milestone Impact</dd>
            </dl>
          </>}
        </>}
        <form className="vf-search" onSubmit={search}>
          <label className="sr-only" htmlFor="vf-q">رقم الشهادة</label>
          <input id="vf-q" className="input ltr" value={q} onChange={(e) => setQ(e.target.value)} placeholder="MI-LDR-2026-XXXXXX" />
          <button className="btn sm ghost">تحقّق</button>
        </form>
      </div>
    </div>
  );
}

// ── التحقق العام من وثيقة مبادرة معتمدة: /v/doc/<البصمة> (رمز QR في صفحة اعتمادها) ──
// ما يُعرض هو ما على غلاف الوثيقة وحده (الرقم، والمبادرة، والجهة، والبرنامج، وتاريخ الاعتماد)، بلا محتوى ولا أسماء أشخاص
export const fingerprintFromPath = () => decodeURIComponent(location.pathname.replace(/^\/v\/doc\/?/, '')).trim().toUpperCase();

export function DocumentVerify() {
  const [fp, setFp] = useState(fingerprintFromPath);
  const [q, setQ] = useState(fp);
  const [r, setR] = useState(null);
  const [tries, setTries] = useState(0);
  useEffect(() => { if (!fp) return; setR(null); call('doc.verify', { fingerprint: fp }).then(setR); }, [fp, tries]);
  const search = (e) => {
    e.preventDefault();
    const s = q.trim().toUpperCase();
    if (!s) return;
    history.replaceState(null, '', `/v/doc/${encodeURIComponent(s)}`);
    setFp(s);
  };
  const d = r?.document;
  return (
    <div className="vf">
      <h1 className="eyebrow" style={{ textAlign: 'center' }}>التحقق من وثائق المبادرات · <span lang="en">Document verification</span></h1>
      <div className="vf-card" aria-live="polite">
        {!fp && <p className="vf-empty muted">اكتب البصمة المطبوعة في صفحة اعتماد الوثيقة، مثل <bdi className="ltr">1A2B-3C4D-5E6F-7A8B</bdi>.</p>}
        {fp && !r && <div className="spinner" aria-label="جارٍ التحقق" style={{ margin: '20px auto' }} />}
        {r && !r.success && <Retry message={r.message} onRetry={() => setTries((n) => n + 1)} />}
        {r?.success && !r.found && <>
          <State k="missing">لا وثيقة معتمدة بهذه البصمة</State>
          <p className="small muted vf-note">تأكد منها كما هي مطبوعة في صفحة الاعتماد، مثل <bdi className="ltr">1A2B-3C4D-5E6F-7A8B</bdi>. النسخة الحية غير المعتمدة لا تُتحقق.</p>
        </>}
        {d && r.withheld && <>
          <State k="withheld" data-verify="withheld">{DOC_VERIFY_AR.withheld}</State>
          <dl>
            <dt>البصمة</dt><dd className="ltr" style={{ textAlign: 'start' }}>{d.fingerprint}</dd>
            <dt>الجهة المصدِرة</dt><dd>{d.issuer}</dd>
          </dl>
        </>}
        {d && !r.withheld && <>
          <State k="registered" data-verify="registered">{DOC_VERIFY_AR.registered}</State>
          {d.initiative && <p className="vf-name">{d.initiative}</p>}
          <dl>
            {d.form && <><dt>الوثيقة</dt><dd>{d.form}</dd></>}
            <dt>رقم الوثيقة</dt><dd className="ltr" style={{ textAlign: 'start' }}>{d.ref}</dd>
            <dt>البصمة</dt><dd className="ltr" style={{ textAlign: 'start' }}>{d.fingerprint}</dd>
            {d.org && <><dt>الجهة</dt><dd>{d.org}</dd></>}
            {d.program && <><dt>البرنامج</dt><dd>{d.program}</dd></>}
            <dt>تاريخ الاعتماد</dt><dd>{fmt(d.approved_at)}</dd>
            <dt>الجهة المصدِرة</dt><dd>{d.issuer}</dd>
          </dl>
          <p className="small muted">إن اختلفت البصمة المطبوعة عن هذه، فالنسخة التي بين يديك ليست المعتمدة.</p>
        </>}
        <form className="vf-search" onSubmit={search}>
          <label className="sr-only" htmlFor="vf-fp">البصمة</label>
          <input id="vf-fp" className="input ltr" value={q} onChange={(e) => setQ(e.target.value)} placeholder="1A2B-3C4D-5E6F-7A8B" />
          <button className="btn sm ghost">تحقّق</button>
        </form>
      </div>
    </div>
  );
}

export default function Verify() {
  return location.pathname.startsWith('/v/doc/') ? <DocumentVerify /> : <CertificateVerify />;
}
