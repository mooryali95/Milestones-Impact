// ════════════════════════════════════════════════════════════════
// المدفوعات: الإيرادات والتحويل والعمليات والاستحقاقات والإعدادات، دون الرجوع إلى لوحة Creem
// ════════════════════════════════════════════════════════════════
// المصدر: admin.payments (payments + entitlements + payment_events). الحق لا يُكتب إلا من إشعار Creem
// الموقّع أو منحة إدارية مسجّلة، والمطابقة تستعلم Creem مباشرة لدفعة فات إشعارها.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { date, dateTime, L } from '../leaders.js';
import SponsorBulk from '../SponsorBulk.jsx';
import { stayNote } from '../cohort-guard.js';
import { canPick, heldOf, sameOrg, togglePick } from '../sponsor-bulk.js';
import { ActionError, Empty, LoadError, NoMatch, Spinner, useUI } from '../ui.jsx';
import { useLeaveGuard } from '../leave-guard.js';
import ExportButton from '../ExportButton.jsx';
import PaymentFile, { PAY_ST } from './PaymentFile.jsx';
import { heldLive, isAbandoned, isHeld, NOTIFY, payNoteAr, overpaidOf, priceInputCents } from '../../../supabase/functions/leaders-api/payments-ledger.js';
import FilterBar, { useFilters } from '../FilterBar.jsx';
import { Stage, StagePage } from '../Stage.jsx';
import { HeldBar, MonthLine } from '../PayStage.jsx';
import { amountAr, amountOf, heldGap, heldWhyAr, isOpenEnded, isRefunded, monthAr, monthLine, monthOf, monthSay, unitOf } from '../payments-view.js';
import { daysSince, relDate } from '../dates.js';
import { Days, PickBox, PickList } from '../Daily.jsx';
import { INBOX_KINDS } from '../../../supabase/functions/leaders-api/inbox.js';
import { workingDaysSince } from '../../../supabase/functions/leaders-api/working-days.js';
import { PRODUCT_WARN } from '../../../supabase/functions/_shared/creem-product.js';
import { applyFilters, sortRows } from '../filters.js';
import TableWrap from '../TableWrap.jsx';
import { parseRoute, pathOf, readQuery, writeQuery } from '../route.js';
import { unitAr, countAr } from '../../../supabase/functions/leaders-api/count-ar.js';

// فتح التبويب برابط (#/leaders/payments?tab=requests&org=…): زر «راجع طلبات الرعاية» في صفحة الجهة
const PAY_TABS = ['payments', 'requests', 'entitlements', 'sponsors', 'settings'];
export const payStart = (q = readQuery()) => { const u = new URLSearchParams(q); const t = u.get('tab'); return { tab: PAY_TABS.includes(t) ? t : 'payments', org: u.get('org') || '', ...(u.get('pick') === '1' ? { pick: true } : {}) }; };

const money = (c, cur = 'USD') => `${cur === 'USD' ? '$' : ''}${((c || 0) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })}${cur === 'USD' ? '' : ` ${cur}`}`;
const ITEM = { assessment: 'القياس المبدئي', program: 'إكمال البرنامج' };
const SRC = { paid: 'دفع', admin: 'منحة إدارية', grandfathered: 'إعفاء سابق', sponsor: 'رعاية جهة' };
const when = (d) => dateTime(d) || '·';

// ما يقوله Creem عن المنتج (آخر فحص في creem_check): الفوترة والعملة والضريبة والوضع، وتحذيرات صريحة.
// سعر المنتج في Creem معلومة فقط: السعر المعتمد هو سعر الإعداد (custom_price)
const PRICE_MSG = 'اكتب السعر رقمًا بالدولار، مثل 99 أو 99.50';
const MODE_AR = { test: 'اختبار', live: 'حي' };
const unreachable = (c) => c?.state === 'unreachable';
function CreemLine({ c, id }) {
  if (!id) return null;
  if (!c || c.id !== id) return <p className="pay-creem la-muted small" data-creem="unknown">لم يُتحقق من هذا المنتج في Creem بعد.</p>;
  if (unreachable(c)) return <p className="pay-creem small" data-creem="unreachable"><span className="la-chip warn">تعذّر التحقق من Creem الآن</span> يُحفظ السعر كما هو، وأعد التحقق بعد قليل.</p>;
  const warns = c.warnings || [];
  return (
    <div className={`pay-creem small ${warns.length ? 'bad' : 'ok'}`} data-creem={warns.length ? 'warn' : 'ok'}>
      {c.state === 'ok' && (
        <p>
          <span>{c.billing === 'recurring' ? 'اشتراك متكرر' : c.billing === 'onetime' ? 'دفع لمرة واحدة' : 'نوع الفوترة غير معروف'}</span>
          {' · '}<bdi dir="ltr">{c.currency || '?'}</bdi>
          {' · '}<span>{c.tax_mode === 'inclusive' ? 'شامل الضريبة' : c.tax_mode === 'exclusive' ? 'يُضاف عليه الضريبة' : 'نمط الضريبة غير معروف'}</span>
          {' · '}<span>{MODE_AR[c.mode] ? `وضع ${MODE_AR[c.mode]}` : 'الوضع غير معروف'}</span>
        </p>
      )}
      {warns.map((w) => <p key={w} className="pay-creem-warn" role="alert" data-warn={w}>✗ {PRODUCT_WARN[w] || w}</p>)}
      {c.state === 'ok' && c.price_cents != null && <p className="la-muted" data-creem-price>سعر المنتج في Creem لم يعد مستعملًا، وهو <bdi dir="ltr">{money(c.price_cents, c.currency || 'USD')}</bdi></p>}
    </div>
  );
}

const formOf = (s) => ({ assessment_product: s.assessment_product || '', program_product: s.program_product || '', assessment: (s.assessment_cents / 100).toString(), program: (s.program_cents / 100).toString(), eco: String(s.eco_discount_pct ?? 0) });
function PaySettings({ d, canWrite, reload, onBack, guard }) {
  const { toast, confirm } = useUI();
  const s = d.settings;
  const [v, setV] = useState(() => formOf(s));
  const [notify, setNotify] = useState(() => ({ ...(s.notify || {}) }));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  // المحفوظ يُقارن بما يُرسل: «99.00» و«99» سعر واحد
  const kept = formOf(s);
  const same = (k) => v[k] === kept[k] || priceInputCents(v[k]) === s[`${k}_cents`];
  const dirty = canWrite && (!same('assessment') || !same('program')
    || v.assessment_product.trim() !== kept.assessment_product || v.program_product.trim() !== kept.program_product
    || (s.eco_discount_pct != null && (v.eco.trim() === '' || Number(v.eco) !== Number(s.eco_discount_pct)))
    || Object.keys({ ...s.notify, ...notify }).some((k) => !!notify[k] !== !!s.notify?.[k]));
  const leave = useLeaveGuard(dirty, confirm, 'في الأسعار');
  // رجوع المتصفح من الإعدادات إلى تبويب آخر لا يغيّر المسار، فتسأل الصفحة من هنا
  useEffect(() => { if (guard) guard.current = leave; return () => { if (guard) guard.current = null; }; }, [guard, leave]);
  const discard = useCallback(() => { setV(formOf(s)); setNotify({ ...(s.notify || {}) }); setBad({}); setErr(''); }, [s]);
  const saved = useRef(false);
  useEffect(() => { if (saved.current) { saved.current = false; discard(); } }, [s, discard]);
  useEffect(() => { setErr(''); }, [v, notify]);
  const [check, setCheck] = useState(s.creem_check || null);
  // حقل سعر فارغ أو غير رقمي لا يُرسل صفرًا صامتًا: يُوقف الحفظ برسالة عند الحقل (priceInputCents المصدر الواحد للتحويل)
  const [bad, setBad] = useState({});
  const anyUnreachable = (c) => unreachable(c?.assessment) || unreachable(c?.program);
  const verify = async () => {
    setBusy(true);
    const r = await L('admin.payment-settings', { verify_only: true });
    setBusy(false);
    if (r.success) setCheck(r.creem_check || null);
    toast(r.success ? (anyUnreachable(r.creem_check) ? 'تعذّر التحقق من Creem الآن' : 'تحققنا من Creem') : r.message, !r.success && 'error');
  };
  const save = async (enabled) => {
    const cents = { assessment: priceInputCents(v.assessment), program: priceInputCents(v.program) };
    const wrong = { assessment: cents.assessment == null, program: cents.program == null };
    setBad(wrong);
    if (wrong.assessment || wrong.program) { toast(PRICE_MSG); return; }
    const moved = Object.keys(ITEM).filter((k) => cents[k] !== s[`${k}_cents`]);
    const lines = moved.map((k) => `سعر ${ITEM[k]} الجديد ${amountAr(cents[k])}`);
    if (enabled && !s.enabled && !(await confirm('تفعيل الدفع يجعل القياس والبرنامج مدفوعين لكل مشارك جديد غير مرعي من جهة. المشاركون الحاليون معفون. تفعّل؟', { lines, ok: 'فعّل الدفع' }))) return;
    if (enabled === s.enabled && moved.length && !(await confirm(moved.length === 1 ? `${lines[0]} يسري على كل عملية دفع تُفتح بعد الآن` : 'السعران الجديدان يسريان على كل عملية دفع تُفتح بعد الآن', { lines: moved.length > 1 ? lines : [], ok: 'احفظ السعر' }))) return;
    setErr('');
    setBusy(true);
    const r = await L('admin.payment-settings', { enabled, assessment_product: v.assessment_product, program_product: v.program_product,
      assessment_cents: cents.assessment, program_cents: cents.program, notify,
      ...(s.eco_discount_pct == null ? {} : { eco_discount_pct: Math.round(Number(v.eco)) }) });
    if (!r.success) setBusy(false);   // والناجح يبقى مشغولًا حتى يُقرأ المحفوظ، فلا يُضغط الزر على القيم القديمة
    if (r.success && r.creem_check) setCheck(r.creem_check);
    const note = r.success && anyUnreachable(r.creem_check) ? '. تعذّر التحقق من Creem الآن' : '';
    if (!r.success && enabled === s.enabled) setErr(r.message);
    else toast(r.success ? (enabled && !s.enabled ? (r.grandfathered ? `الدفع مفعّل، وأُعفي ${countAr(r.grandfathered, 'مشارك قائم واحد', 'مشاركان قائمان', 'مشاركين قائمين', 'مشاركًا قائمًا')}` : 'الدفع مفعّل') : 'حُفظت الإعدادات') + note : r.message, !r.success && 'error');
    if (r.success) { saved.current = true; try { await reload(); } finally { setBusy(false); } }
  };
  // الإيقاف وحده يُرسل: ما عُدّل في الصفحة ولم يُحفظ يبقى فيها، والأسعار المحفوظة لا تتغير
  const stop = async () => {
    if (!(await confirm('إيقاف الدفع؟ يدخل كل مشارك جديد القياس والبرنامج مجانًا حتى تعيد تشغيله', { danger: true, ok: 'أوقف الدفع' }))) return;
    setBusy(true);
    const r = await L('admin.payment-settings', { enabled: false });
    setBusy(false);
    toast(r.success ? 'أُوقف الدفع، ويمر الجميع مجانًا' : r.message, !r.success && 'error');
    if (r.success) reload();
  };
  const h = d.health;
  const row = (ok, label, hint) => <li className={ok ? 'ok' : 'bad'}><b>{ok ? '✓' : '✗'}</b><span>{label}</span>{hint && <small className="la-muted">{hint}</small>}</li>;
  return (
    <>
      <Stage low plain title="الأسعار والإعدادات" back={{ label: 'المدفوعات', onClick: async () => { if (await leave()) onBack(); } }}
        say={s.enabled ? 'الدفع مفعّل' : 'الدفع مطفأ، ويمر الجميع مجانًا'}
        act={canWrite && !s.enabled && <button type="button" className="stg-go" disabled={busy} onClick={() => save(true)}>فعّل الدفع</button>}
        act2={canWrite && s.enabled && <button type="button" className="stg-go2" disabled={busy} onClick={stop}>أوقف الدفع (يمر الجميع مجانًا)</button>} />
      <StagePage className="pay-pg pay-set" sideLabel="الربط مع Creem" side={<>
        <h2>الربط مع <bdi>Creem</bdi></h2>
        <ul className="pay-health">
          {row(h.api_key, 'مفتاح Creem', h.api_key ? (h.mode === 'test' ? 'وضع الاختبار' : 'وضع الإنتاج') : 'أضف CREEM_API_KEY في أسرار الدالة')}
          {s.enabled && h.mode === 'test' && row(false, 'المفتاح تجريبي والدفع مفعّل', 'عمليات الدفع التجريبية تمنح وصولًا حقيقيًا بلا تحصيل. بدّل المفتاح وسرّ الإشعارات إلى الحيّين قبل استقبال مشاركين')}
          {row(h.webhook_secret, 'سرّ الإشعارات', h.webhook_secret ? 'موجود' : 'أضف CREEM_WEBHOOK_SECRET')}
          {row(!!h.last_event, 'آخر إشعار', h.last_event ? `${h.last_event.type}، ${when(h.last_event.received_at)}` : 'لم يصل إشعار بعد')}
          {row(!h.failed_events, 'معالجة الإشعارات', h.failed_events ? `${h.failed_events} إشعار تعذّرت معالجته من آخر 20` : 'سليمة')}
        </ul>
        <p className="la-muted small">رابط الإشعارات في Creem: <code dir="ltr">{h.webhook_url}</code></p>
        {canWrite && <button type="button" className="stg-act" disabled={busy} onClick={verify} data-verify-creem>تحقق من Creem</button>}
      </>}>
        <h2>الأسعار</h2>
        <div className="pay-prices">
          <div>
            <label>سعر القياس (USD)<input dir="ltr" inputMode="decimal" value={v.assessment} disabled={!canWrite} aria-invalid={bad.assessment || undefined} onChange={(e) => setV({ ...v, assessment: e.target.value })} />{bad.assessment && <small className="la-err" role="alert" data-price-error="assessment">{PRICE_MSG}</small>}</label>
            <label>معرّف منتج القياس<input dir="ltr" value={v.assessment_product} disabled={!canWrite} onChange={(e) => setV({ ...v, assessment_product: e.target.value })} /></label>
            <div className="pay-creem-cell" data-product="assessment"><CreemLine c={check?.assessment} id={s.assessment_product} /></div>
          </div>
          <div>
            <label>سعر البرنامج (USD)<input dir="ltr" inputMode="decimal" value={v.program} disabled={!canWrite} aria-invalid={bad.program || undefined} onChange={(e) => setV({ ...v, program: e.target.value })} />{bad.program && <small className="la-err" role="alert" data-price-error="program">{PRICE_MSG}</small>}</label>
            <label>معرّف منتج البرنامج<input dir="ltr" value={v.program_product} disabled={!canWrite} onChange={(e) => setV({ ...v, program_product: e.target.value })} /></label>
            <div className="pay-creem-cell" data-product="program"><CreemLine c={check?.program} id={s.program_product} /></div>
          </div>
        </div>
      {s.eco_discount_pct != null && (
        <div className="pay-form" data-eco-discount>
          <label>خصم القادم من منصة على البرنامج (%)<input dir="ltr" inputMode="numeric" value={v.eco} disabled={!canWrite} onChange={(e) => setV({ ...v, eco: e.target.value })} /></label>
          <p className="la-muted small">لمن دخل المنظومة أول مرة من المخطِّط أو <bdi>SSPDF</bdi> أو المصفوفة. صفر يطفئ الخصم، والقياس خارجه.</p>
        </div>
      )}
      <p className="la-muted small" data-price-help>هذا هو السعر الذي يراه المشارك، وهو ما يخصمه Creem قبل الضريبة. لا يُستعمل سعر المنتج في Creem.</p>
        <div className="stg-sec">
          <h2>بريد الدفع</h2>
      <><p className="la-muted small">كل بريد مغلق حتى تفتحه، والمفتوح يُرسل آليًا.</p><details className="la-more small muted"><summary>كيف يعمل؟</summary><p>كل بريد مغلق حتى تفتحه. المفتوح يُرسل آليًّا ويُحسب من سقف البريد اليومي. تذكير من لم يكمل الدفع فعل يدوي من صفحة العملية ولا مفتاح له.</p></details></>
      <div className="pay-notify">
        {/* تنبيه الإدارة عند كل دفعة انتقل إلى «التوجيه» في مركز البريد (صفا الدفعة والاسترداد). يبقى مخزنه كما هو
            ويُرسل مع الحفظ بلا تغيير، فالقراءة الاحتياطية له لا تتبدل بحفظ هذه الشاشة */}
        {Object.entries(NOTIFY).filter(([k]) => k !== 'owner').map(([k, n]) => (
          <label key={k} className="la-check"><input type="checkbox" checked={!!notify[k]} disabled={!canWrite} onChange={(e) => setNotify({ ...notify, [k]: e.target.checked })} /> <span><b>{n.label}</b><br /><small className="la-muted">{n.hint}</small></span></label>
        ))}
      </div>
      <p className="la-muted small" data-moved="owner">إشعار الإدارة بكل عملية دفع واسترداد في «قواعد التنبيهات» بقسم «البريد»: سطر فوري في Slack ويدخل الملخص اليومي.{s.notify?.owner ? ' والمفتاح القديم مفتوح، فيصل معه بريد حتى يُحفظ صفاهما هناك.' : ''}</p>
        </div>
        {/* الزران بعد أول تعديل وحده، فيُعرف أن شيئًا لم يُحفظ بعد */}
        {err && <ActionError message={err} />}
        {dirty && (
          <div className="pay-save">
            <button type="button" className="stg-do" disabled={busy} onClick={() => save(s.enabled)}>احفظ</button>
            <button type="button" className="stg-act quiet" disabled={busy} onClick={discard}>تجاهل التعديل</button>
          </div>
        )}
      </StagePage>
    </>
  );
}

// حقول الفلترة وأعمدة الفرز لشريط الفلترة الموحد
const payAt = (p) => p.paid_at || p.created_at;
// علامات على العملية تُرشَّح من «تصفية»: من فتح صفحة الدفع ولم يكمل (isAbandoned)، والمدفوع أعلى من المطلوب (overpaidOf)، والمسترد جزئيًا
// (الدفعة تبقى مدفوعة وحقها قائم، والمسترد في refund_cents)
const MARKS = { abandoned: isAbandoned, overpaid: (p) => !!overpaidOf(p), partial: (p) => p.status === 'paid' && p.refund_cents > 0 };
// المال الحقيقي على عملية تجريبية يُعدّ فعليًا، فلا تخفيه «فعلي» وهو ينتظر قرارًا
const PAY_FIELDS = [
  { key: 'item', label: 'البنود', chip: 'البند', aria: 'البند', get: (p) => p.item, options: Object.entries(ITEM) },
  { key: 'month', label: 'الأشهر', chip: 'الشهر', aria: 'الشهر', get: (p) => monthOf(payAt(p)), options: [] },
  { key: 'mode', label: 'الأوضاع', chip: 'الوضع', aria: 'الوضع', all: 'فعلي وتجريبي', get: (p) => (heldLive(p) ? 'live' : p.mode), options: [['live', 'فعلي'], ['test', 'تجريبي']] },
  { key: 'status', label: 'الحالات', chip: 'الحالة', aria: 'الحالة', get: (p) => p.status, options: Object.entries(PAY_ST).map(([k, [l]]) => [k, l]) },
  { key: 'mark', label: 'العلامات', bare: true, aria: 'علامة', get: (p) => Object.keys(MARKS).filter((k) => MARKS[k](p)), options: [['abandoned', 'لم يكملوا الدفع'], ['overpaid', 'أعلى من المطلوب'], ['partial', 'مستردة جزئيًا']] },
];
// تبويبات القائمة: حال العملية. فارغ: لم يُختر بعد، فتُفتح المعلّقة إن وُجدت وإلا المدفوعة
const PAY_VIEWS = [['held', 'معلّقة', isHeld], ['paid', 'مدفوعة', (p) => p.status === 'paid'], ['open', 'لم تكتمل', isOpenEnded], ['refunded', 'مستردة', isRefunded], ['all', 'الكل', () => true]];
// حالة محفوظة قبل التبويبات: اسم عرضها صار علامة، وما رُشّح بلا تبويب كان على القائمة كلها. وكل ترشيح هنا يكتب تبويبه معه (setPay)
const NARROW = ['q', 'status', 'item', 'month', 'mark'];
export const payView = (s) => (MARKS[s.view] ? { ...s, view: 'all', mark: s.view } : !s.view && NARROW.some((k) => s[k]) ? { ...s, view: 'all' } : s);
const PAY_SORT_AR = [['', 'الترتيب المعتاد'], ['-at', 'الأحدث أولًا'], ['at', 'الأقدم أولًا'], ['-amount', 'الأعلى مبلغًا'], ['who', 'بالاسم'], ['item', 'بالبند'], ['status', 'بالحالة']];
const PAGE = 40;
const heldAr = (n) => (n === 1 ? 'قرّر في العملية المعلّقة' : n === 2 ? 'قرّر في عمليتين معلّقتين' : `قرّر في ${n} ${unitAr(n, 'عمليات', 'عملية')} معلّقة`);
const PAY_SORTS = { at: payAt, who: (p) => p.participants?.full_name || p.email, item: (p) => ITEM[p.item], amount: (p) => p.amount_cents || 0, status: (p) => PAY_ST[p.status]?.[0] || p.status };
const ENT_FIELDS = [
  { key: 'item', label: 'البنود', aria: 'البند', get: (e) => e.item, options: Object.entries(ITEM) },
  { key: 'source', label: 'المصادر', aria: 'المصدر', get: (e) => e.source, options: Object.entries(SRC) },
  { key: 'state', label: 'الحالات', aria: 'الحالة', get: (e) => (e.revoked_at ? 'revoked' : 'live'), options: [['live', 'ساري'], ['revoked', 'مسحوب']] },
];
const ENT_SORTS = { who: (e) => e.participants?.full_name, item: (e) => ITEM[e.item], source: (e) => SRC[e.source] || e.source, at: (e) => e.created_at, state: (e) => (e.revoked_at ? 1 : 0) };
const PAY_COLS = [
  { key: 'at', label: 'التاريخ', width: 20, get: (p) => dateTime(p.paid_at || p.created_at) }, { key: 'who', label: 'المشارك', width: 26, get: (p) => p.participants?.full_name },
  { key: 'email', label: 'البريد', width: 30, get: (p) => p.email, sensitive: true, contact: true }, { key: 'item', label: 'البند', width: 18, get: (p) => ITEM[p.item] },
  { key: 'amount', label: 'المبلغ', width: 12, get: (p) => (p.amount_cents || 0) / 100 }, { key: 'currency', label: 'العملة', width: 10, get: (p) => p.currency },
  { key: 'status', label: 'الحالة', width: 12, get: (p) => PAY_ST[p.status]?.[0] || p.status }, { key: 'mode', label: 'الوضع', width: 10, get: (p) => (p.mode === 'test' ? 'اختبار' : 'إنتاج') },
  { key: 'subtotal', label: 'قبل الضريبة', width: 12, get: (p) => (p.subtotal_cents == null ? '' : p.subtotal_cents / 100) }, { key: 'tax', label: 'الضريبة', width: 10, get: (p) => (p.tax_cents == null ? '' : p.tax_cents / 100) },
  { key: 'refund', label: 'المسترد', width: 10, get: (p) => (p.refund_cents == null ? '' : p.refund_cents / 100) }, { key: 'country', label: 'بلد الدفع', width: 10, get: (p) => p.country },
  { key: 'customer', label: 'الاسم كما دفع', width: 24, get: (p) => p.customer_name }, { key: 'phone', label: 'الجوال', width: 16, get: (p) => p.participants?.phone, sensitive: true, contact: true },
  { key: 'txn', label: 'رقم المعاملة', width: 24, get: (p) => p.transaction_id }, { key: 'expected', label: 'المطلوب إن زاد المدفوع', width: 14, get: (p) => (overpaidOf(p) ? overpaidOf(p).expected / 100 : '') }, { key: 'admin_note', label: 'ملاحظة الإدارة', width: 40, get: (p) => p.admin_note },
  { key: 'order', label: 'رقم الطلب', width: 24, get: (p) => p.order_id }, { key: 'checkout', label: 'صفحة الدفع', width: 24, get: (p) => p.checkout_id },
];
const ENT_SORT_AR = [['', 'الترتيب المعتاد'], ['-at', 'الأحدث أولًا'], ['at', 'الأقدم أولًا'], ['who', 'بالاسم'], ['item', 'بالبند'], ['source', 'بالمصدر'], ['state', 'بالحالة']];
const ENT_COLS = [
  { key: 'who', label: 'المشارك', width: 26, get: (e) => e.participants?.full_name }, { key: 'email', label: 'البريد', width: 30, get: (e) => e.participants?.email, sensitive: true, contact: true },
  { key: 'item', label: 'البند', width: 18, get: (e) => ITEM[e.item] }, { key: 'source', label: 'المصدر', width: 16, get: (e) => SRC[e.source] || e.source },
  { key: 'by', label: 'منحه', width: 22, get: (e) => e.granted_by }, { key: 'at', label: 'التاريخ', width: 16, get: (e) => date(e.created_at) },
  { key: 'state', label: 'الحالة', width: 10, get: (e) => (e.revoked_at ? 'مسحوب' : 'ساري') },
];

export default function Payments({ canWrite, onPerson, payId = null, onOpen = () => {} }) {
  const { toast, confirm } = useUI();
  const [d, setD] = useState(null);
  const [start] = useState(() => payStart());
  const [tab, setTab] = useState(start.tab);
  const [more, setMore] = useState(PAGE);
  // الشريطان (العمليات والحقوق) داخل تبويبات الشاشة، فلا يكتبان في العنوان. العمليات تبدأ بالفعلي
  const [raw, setF, clearF, replaceF] = useFilters(['q', 'view', 'status', 'mode', 'item', 'month', 'mark', 'sort'], {}, { scope: 'payments', defaults: { mode: 'live' }, safe: { mode: 'live' }, url: false });
  const f = useMemo(() => payView(raw), [raw]);
  const [ef, setEf, clearEf, replaceEf] = useFilters(['q', 'item', 'source', 'state', 'sort'], {}, { scope: 'entitlements', url: false });
  const load = useCallback(async () => setD(await L('admin.payments')), []);
  // والرجوع من صفحة العملية يعيد القراءة: ما قُرِّر فيها لا يبقى في القائمة كما كان
  const listing = !payId;
  useEffect(() => { load(); }, [load, listing]);
  // طلبات الرعاية التي تنتظر، لعدد تبويبها: من قراءة التبويب نفسه إن كان مفتوحًا، وتعذّرها يعني لا عدد
  const [waiting, setWaiting] = useState(null);
  const countReq = useCallback((r) => { if (r?.success && Array.isArray(r.requests)) setWaiting(r.requests.filter((x) => x.status === 'pending').length); }, []);
  const inReq = tab === 'requests';
  useEffect(() => { if (listing && !inReq) L('admin.sponsor-requests').then(countReq, () => {}); }, [listing, inReq, countReq]);

  // التبويب في العنوان (?tab= للأقسام و?view= لحال العملية)، ولكل تبويب خطوة في سجل المتصفح: التحديث والرابط والرجوع تفتحه نفسه
  const [first] = useState(raw.view);
  const at = useRef({ q: payId ? '' : readQuery(), pay: payId });
  const now = useRef(null);
  now.current = { tab, view: raw.view, setF };
  const leaveSet = useRef(null);
  const show = (q) => {
    const v = new URLSearchParams(q).get('view');
    const next = payStart(q).tab;
    setTab(next);
    const to = PAY_VIEWS.some(([key]) => key === v) ? v : first;
    if (next === 'payments' && to !== now.current.view) now.current.setF({ view: to });
  };
  const go = (q) => { at.current.q = q; if (q !== readQuery()) window.location.hash = q ? `${pathOf()}?${q}` : pathOf(); };
  useEffect(() => {
    if (!payId && new URLSearchParams(readQuery()).get('view')) show(readQuery());
    const on = async () => {
      const r = parseRoute(window.location.hash);
      if (r.tab && r.tab !== 'payments') return;
      const from = at.current.pay;
      at.current.pay = r.id;
      if (r.id) return;
      const q = readQuery();
      // الرجوع من صفحة العملية بزرها: القائمة كما تُركت، وعنوانها معها
      if (from && !q) { writeQuery(at.current.q); return; }
      if (q === at.current.q) return;
      if (now.current.tab === 'settings' && payStart(q).tab !== 'settings' && leaveSet.current && !(await leaveSet.current())) { writeQuery('tab=settings'); return; }
      at.current.q = q;
      show(q);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []); // eslint-disable-line

  const allPay = (d?.success && d.payments) || [];
  const allEnt = (d?.success && d.entitlements) || [];
  const months = useMemo(() => [...new Set(allPay.map((p) => monthOf(payAt(p))).filter(Boolean))].sort().reverse(), [allPay]);
  const fields = PAY_FIELDS.map((x) => (x.key === 'month' ? { ...x, options: months.map((k) => [k, monthAr(k, new Date().getFullYear())]) } : x));
  const inMode = useMemo(() => applyFilters(allPay, { fields: PAY_FIELDS }, { mode: f.mode }), [allPay, f.mode]);
  const count = Object.fromEntries(PAY_VIEWS.map(([key, , test]) => [key, inMode.filter(test).length]));
  const view = PAY_VIEWS.some(([key]) => key === f.view) ? f.view : count.held ? 'held' : 'paid';
  const inView = inMode.filter(PAY_VIEWS.find(([key]) => key === view)[2]);
  const rows = useMemo(() => sortRows(applyFilters(inView, { fields: PAY_FIELDS, text: (p) => [p.email, p.participants?.full_name, p.order_id, p.checkout_id].join(' ') }, f), PAY_SORTS, f.sort), [allPay, f, view]);
  useEffect(() => { setMore(PAGE); }, [f, view, ef, tab]);
  // «الأسعار والإعدادات» و«رعاية الجهات» صفحة كاملة تحل محل هذه: التركيز إلى زر رجوعها، وعند الرجوع إلى الرابط الذي فتحها
  const page = tab === 'settings' || tab === 'sponsors' ? tab : '';
  const was = useRef(page);
  useEffect(() => {
    const from = was.current;
    was.current = page;
    if (from === page) return;
    const el = page ? document.querySelector('.stg-back') : document.querySelector(`[data-page="${from}"]`);
    (el?.getClientRects().length || page ? el : document.querySelector('.stg-more'))?.focus();
  }, [page]);
  const ents = useMemo(() => sortRows(applyFilters(allEnt, { fields: ENT_FIELDS, text: (e) => [e.participants?.full_name, e.participants?.email].join(' ') }, ef), ENT_SORTS, ef.sort), [allEnt, ef]);

  if (payId) return <PaymentFile id={payId} canWrite={canWrite} onBack={() => onOpen(null)} onPerson={onPerson} />;
  if (!d) return <Stage title="المدفوعات" busy say="نقرأ المدفوعات" />;
  if (!d.success) return <><Stage low title="المدفوعات" say="تعذّرت قراءة المدفوعات" /><StagePage><LoadError message={d.message} onRetry={load} /></StagePage></>;
  const k = d.kpis;

  const reconcile = async (p) => {
    const r = await L('admin.payment-reconcile', { id: p.id });
    toast(r.success ? `حالة Creem: ${r.status || 'غير معروفة'}` : r.message, !r.success && 'error');
    if (r.success) load();
  };
  const revoke = async (e) => {
    if (!(await confirm(`سحب حق ${ITEM[e.item]} من ${e.participants?.full_name || 'المشارك'}؟ يتوقف الوصول حتى الدفع أو المنح من جديد. لا يُسترد المبلغ من هنا.`, { danger: true, ok: 'اسحب الحق' }))) return;
    const r = await L('admin.payment-grant', { participant_id: e.participant_id, item: e.item, revoke: true });
    toast(r.success ? 'سُحب الحق' : r.message, !r.success && 'error'); if (r.success) load();
  };

  const open = (key) => { setTab(key); go(`tab=${key}`); };
  const back = () => { setTab('payments'); go(raw.view && raw.view !== first ? `view=${raw.view}` : ''); };
  if (tab === 'settings') return <PaySettings d={d} canWrite={canWrite} reload={load} onBack={back} guard={leaveSet} />;
  if (tab === 'sponsors') return <Sponsors list={d.sponsors || []} onBack={back} />;
  const m = monthLine(allPay);
  const [say, versus] = monthSay(m).split('، ');
  const held = inMode.filter(isHeld).sort((x, y) => Date.parse(payAt(x)) - Date.parse(payAt(y)));
  const off = !d.settings?.enabled;
  const live = allPay.filter((p) => p.mode === 'live' && p.status === 'paid');
  const tabs = PAY_VIEWS.map(([key, label]) => ({ key, label, n: count[key] }));
  tabs.splice(4, 0, { key: 'entitlements', label: 'الحقوق' }, { key: 'requests', label: 'طلبات الرعاية', ...(waiting == null ? {} : { n: waiting }) });
  const pickTab = (key) => { if (key === 'entitlements' || key === 'requests') return open(key); setTab('payments'); setF({ ...f, view: key }); return go(`view=${key}`); };
  const setPay = (p) => setF({ ...f, view, ...p });
  const isList = tab === 'payments';

  return (
    <>
      <Stage title="المدفوعات" num={amountOf(m.total)} unit={unitOf(m.total)} className="pay-stg"
        sub={<>{say}{versus && <>،<br />{versus}</>}{off && <><br /><em>الدفع مطفأ، ويمر الجميع مجانًا</em></>}</>}
        act={canWrite && !inReq && held.length > 0 && <button type="button" className="stg-go" onClick={() => onOpen(held[0].id)}>{heldAr(held.length)}</button>}
        fig={(m.total > 0 || m.beforeTotal > 0) && <MonthLine m={m} />}
        links={<>
          <button type="button" data-page="settings" onClick={() => open('settings')}>الأسعار والإعدادات</button>
          <button type="button" data-page="sponsors" onClick={() => open('sponsors')}>رعاية الجهات</button>
          {isList && <ExportButton scope="payments" meta={{ kind: 'PAY', title: 'عمليات الدفع', sheet: 'العمليات', file: 'Payments' }} columns={PAY_COLS} all={allPay} filtered={rows} noun="عملية" />}
          {tab === 'entitlements' && <ExportButton scope="entitlements" meta={{ kind: 'ENT', title: 'الحقوق', sheet: 'الحقوق', file: 'Entitlements' }} columns={ENT_COLS} all={allEnt} filtered={ents} noun="حق" />}
        </>}
        tabs={tabs} on={isList ? view : tab} onTab={pickTab} tabsLabel="المدفوعات بحالها" />
      <StagePage className="pay-pg">
        {isList && (
          <>
            <FilterBar calm scope="payments" state={f} set={setPay} clear={() => { clearF(); setF({ view }); }} replace={(s) => replaceF(payView(s))} fields={fields} sorts={PAY_SORT_AR} quiet={['view', ...(f.mode === 'live' ? ['mode'] : [])]}
              shown={rows.length} total={inView.length} noun="عملية" placeholder="ابحث بالاسم أو البريد أو رقم الطلب" />
            {view === 'held' ? <Held rows={rows} canWrite={canWrite} onOpen={onOpen} />
              : <PayRows rows={rows.slice(0, more)} view={view} canWrite={canWrite} onOpen={onOpen} onCheck={reconcile} />}
            {view !== 'held' && rows.length > more && <button type="button" className="stg-act" onClick={() => setMore(more + PAGE)}>اعرض {Math.min(PAGE, rows.length - more)} بعدها</button>}
            {!rows.length && (!allPay.length ? <Empty compact title="لا عمليات دفع بعد" hint="تظهر هنا كل عملية لحظة بدئها، وتتأكد بإشعار Creem." />
              : inView.length ? <NoMatch what="عمليات" /> : <p className="pay-none">{view === 'held' ? 'لا عملية دفع تنتظر قرارك.' : 'لا عمليات هنا.'}</p>)}

            {view === 'held' && live.length > 0 && (
              <section className="stg-sec">
                <div className="stg-h"><h2>آخر ما دُفع</h2><button type="button" className="stg-act" onClick={() => pickTab('paid')}>اعرض الكل</button></div>
                <PayRows rows={sortRows(live, PAY_SORTS, '-at').slice(0, 4)} view="paid" onOpen={onOpen} />
              </section>
            )}

            {['held', 'paid', 'all'].includes(view) && d.review?.length > 0 && (
              <section className="stg-sec pay-review">
                <h2>دفعوا ثم ارتبطوا بجهة راعية</h2>
                <p className="stg-note">رعاية الجهة تغطي هذه الرسوم. الاسترداد قرارك ويتم من Creem، ويظهر هنا «مسترد» حين يصل إشعاره.</p>
                <ul className="stg-rows pay-rows">{d.review.map((p) => (
                  <li key={p.id}>
                    <span className="stg-v"><bdi dir="ltr">{amountOf(p.amount_cents)}</bdi>{p.currency && p.currency !== 'USD' && <small>{p.currency}</small>}</span>
                    <div className="stg-n"><button type="button" className="stg-open" onClick={() => onPerson?.(p.participant_id)}>{p.participants?.full_name || p.email}</button></div>
                    <span className="stg-m">{ITEM[p.item]}</span><time className="stg-m" dateTime={p.paid_at}>{relDate(p.paid_at)}</time>
                  </li>
                ))}</ul>
              </section>
            )}

            {allPay.length > 0 && k && (
              <section className="stg-sec">
                <h2>منذ البداية</h2>
                <dl className="pay-all">
                  <div><dt>الإيراد المؤكد</dt><dd>{amountOf(k.revenue_cents)}<small>{unitOf(k.revenue_cents)}</small></dd></div>
                  <div><dt>المسترد</dt><dd>{amountOf(k.refunds_cents)}<small>{unitOf(k.refunds_cents)}</small></dd></div>
                  <div><dt>دفعوا القياس</dt><dd>{k.assessment_paid}</dd></div>
                  <div><dt>دفعوا البرنامج</dt><dd>{k.program_paid}{k.conversion != null && <small>{k.conversion}٪ ممن دفعوا القياس</small>}</dd></div>
                  <div><dt>منح إدارية</dt><dd>{k.grants}</dd></div>
                </dl>
              </section>
            )}
          </>
        )}

        {tab === 'entitlements' && (
          <>
        <FilterBar calm scope="entitlements" state={ef} set={setEf} clear={clearEf} replace={replaceEf} fields={ENT_FIELDS} sorts={ENT_SORT_AR}
          shown={ents.length} total={allEnt.length} noun="حق" placeholder="ابحث بالاسم أو البريد" />
          <p className="la-muted small">رعاية الجهة تُثبَّت هنا لحظة سريانها فلا تسقط إن أُوقفت الجهة لاحقًا. للمنح اليدوي افتح ملف المشارك.</p>
          {ents.length ? (
            <ul className="stg-rows pay-rows pay-ents" role="list" aria-label="الحقوق">
              {ents.slice(0, more).map((e) => (
                <li key={e.id} className={e.revoked_at ? 'off' : undefined}>
                  <div className="stg-n"><button type="button" className="stg-open" onClick={() => onPerson?.(e.participant_id)}>{e.participants?.full_name || e.participants?.email || 'بلا اسم'}</button><small><bdi dir="ltr">{e.participants?.email}</bdi></small></div>
                  <div className="stg-m">{ITEM[e.item]}<small>{SRC[e.source] || e.source}{e.granted_by && e.source === 'admin' && <>، <bdi dir="ltr">{e.granted_by}</bdi></>}</small></div>
                  <div className="pay-end">
                    {e.revoked_at ? <span className="stg-late">مسحوب</span> : canWrite ? <button type="button" className="stg-act quiet" onClick={() => revoke(e)}>اسحبه</button> : <span className="stg-m">ساري</span>}
                    <time className="stg-m" dateTime={e.created_at}>{relDate(e.created_at)}</time>
                  </div>
                </li>
              ))}
            </ul>
          ) : allEnt.length ? <NoMatch what="حقوق" /> : <Empty compact title="لا حقوق مثبتة بعد" hint="يظهر هنا حق كل مشارك في البرنامج: من دفعه، أو من رعاية جهته، أو من منحة يدوية." />}
          {ents.length > more && <button type="button" className="stg-act" onClick={() => setMore(more + PAGE)}>اعرض {Math.min(PAGE, ents.length - more)} بعدها</button>}
          </>
        )}

        {tab === 'requests' && <SponsorRequests canWrite={canWrite} onPerson={onPerson} onChange={load} onRead={countReq} startOrg={start.org} startPick={!!start.pick} />}
      </StagePage>
    </>
  );
}

// المعلّقة: وصل مالها ولم يُفتح بها شيء. كل واحدة بما ينقصها، والقرار في صفحتها
function Held({ rows, canWrite, onOpen }) {
  return (
    <ul className="pay-held" role="list">
      {rows.map((p) => {
        const g = heldGap(p);
        return (
          <li key={p.id} data-pay={p.id}>
            <p className="stg-m">{ITEM[p.item]}، {relDate(payAt(p))}</p>
            <h3>{p.participants?.full_name || p.email}</h3>
            <p className="stg-late">{heldWhyAr(p)}</p>
            <HeldBar p={p} />
            <p className="stg-m">{g ? <><bdi>{amountOf(g.paid)}</bdi> من <bdi>{amountOf(g.need)}</bdi></> : <>المطلوب {amountAr(p.amount_cents, p.currency)}</>}</p>
            <button type="button" className="stg-act" onClick={() => onOpen(p.id)} aria-label={`${canWrite ? 'قرّر فيها' : 'اعرضها'}: ${p.participants?.full_name || p.email}`}>{canWrite ? 'قرّر فيها' : 'اعرضها'}</button>
          </li>
        );
      })}
    </ul>
  );
}

// أسطر العمليات: المبلغ وصاحبه وبنده ومتى. الحالة تُكتب حين لا يقولها التبويب
function PayRows({ rows, view, canWrite, onOpen, onCheck }) {
  const saysState = view === 'all' || view === 'open';
  return (
    <ul className="stg-rows pay-rows" role="list" aria-label="العمليات">
      {rows.map((p) => {
        const over = overpaidOf(p);
        const heldNow = isHeld(p);
        const marks = [
          saysState && p.status !== 'paid' && <span key="s" className={heldNow ? 'stg-late' : undefined}>{heldNow ? 'معلّقة لقرارك' : PAY_ST[p.status]?.[0] || p.status}</span>,
          p.mode === 'test' && <span key="t">تجريبية</span>,
          p.status === 'paid' && p.refund_cents > 0 && <span key="r">استُرد منها {amountOf(p.refund_cents)}</span>,
          over && <span key="o" data-overpaid className="stg-late">أعلى من المطلوب: {amountOf(over.paid)} بدل {amountOf(over.expected)}</span>,
          p.note && !heldNow && !over && saysState && <span key="n">{payNoteAr(p.note, p.currency || 'USD')}</span>,
        ].filter(Boolean);
        return (
          <li key={p.id} data-pay={p.id}>
            <span className="stg-v"><bdi dir="ltr">{amountOf(p.amount_cents)}</bdi>{p.currency && p.currency !== 'USD' && <small>{p.currency}</small>}</span>
            <div className="stg-n"><button type="button" className="stg-open" title="افتح العملية" onClick={() => onOpen(p.id)}>{p.participants?.full_name || p.customer_name || p.email}</button>
              {p.participants?.full_name && saysState && <small><bdi dir="ltr">{p.email}</bdi></small>}</div>
            <div className="stg-m">{ITEM[p.item]}{marks.length > 0 && <small>{marks.map((x, i) => <React.Fragment key={x.key}>{i > 0 && '، '}{x}</React.Fragment>)}</small>}</div>
            <div className="pay-end">
              {!heldNow && ['pending', 'expired'].includes(p.status) && canWrite && onCheck && <button type="button" className="stg-act" onClick={() => onCheck(p)}>تحقق من Creem</button>}
              <time className="stg-m" dateTime={payAt(p)} title={when(payAt(p))}>{relDate(payAt(p))}</time>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

// قيمة ما غطّته كل جهة بأسعار اليوم، للفوترة وتقارير الجهات
function Sponsors({ list, onBack }) {
  return (
    <>
      <Stage low plain title="رعاية الجهات" back={{ label: 'المدفوعات', onClick: onBack }} say={list.length ? 'ما غطّته كل جهة لمشاركيها' : 'لا مشاركين مرعيين بعد'} sub="بأسعار اليوم، وتفيد في الفوترة وتقارير الجهات" />
      <StagePage className="pay-pg">
        {list.length ? (
          <TableWrap><table className="la-table">
            <thead><tr><th>الجهة</th><th>مشاركون مرعيون</th><th>قيمة المغطّى</th></tr></thead>
            <tbody>{list.map((g) => <tr key={g.id}><td>{g.name}</td><td>{g.participants}</td><td><bdi dir="ltr">{money(g.cents)}</bdi></td></tr>)}</tbody>
          </table></TableWrap>
        ) : <p className="pay-none">تظهر هنا كل جهة ترعى مشاركيها وقيمة ما غطّته.</p>}
      </StagePage>
    </>
  );
}

// طلبات الرعاية: من كتب اسم جهة دون رمز. الاقتراحات للإدارة وحدها، والقرار يصل المشارك ببريد
// سبب انتظار طلب المقعد أو العقد، كما يحكمه القبول في الخادم (sponsor.ts exceptionFor): القبول هنا استثناء لهذا المشارك وحده،
// يُثبَّت إعفاؤه موسومًا ولا تتغير تواريخ العقد. بلا استثناء: داخل المدة وفي العقد متسع
export function heldWhy(x) {
  const c = x.contract || {};
  if (x.exception === 'after') return { chip: 'خارج مدة العقد', label: `قبول استثنائي: العقد منتهٍ منذ ${c.ends ? date(c.ends) : '—'}، يُثبَّت إعفاؤه ويُوسَم خارج المدة، ولا تتغير مدة العقد لغيره` };
  if (x.exception === 'before') return { chip: 'العقد لم يبدأ', label: `قبول استثنائي: العقد يبدأ في ${c.starts ? date(c.starts) : '—'}، يُثبَّت إعفاؤه ويُوسَم خارج المدة، ولا تتغير مدة العقد لغيره` };
  if (x.exception === 'over_seats') return { chip: 'اكتملت مقاعد العقد', label: `قبول استثنائي: مقاعد العقد ممتلئة (${c.used ?? '—'} من ${c.seats ?? '—'})، يُضاف له مقعد ويُوسَم فوق المقاعد` };
  if (x.kind === 'seats') return { chip: 'تحرر مقعد', label: 'سبب قبول المقعد (يُحفظ في السجل)' };
  return x.kind === 'contract' ? { chip: 'العقد ساري الآن', label: '' } : null;
}

// نموذج القبول لطلب المقعد أو العقد: السبب مطلوب (خمسة أحرف فأكثر) حين يكون القبول استثناءً أو مقعدًا
export function ApproveHeld({ x, onSubmit, onCancel }) {
  const w = heldWhy(x) || { label: '' };
  const [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false);
  const need = !!w.label;
  const ok = !need || why.trim().length >= 5;
  return (
    <form className="pay-why" onSubmit={async (e) => { e.preventDefault(); if (!ok || busy) return; setBusy(true); try { await onSubmit(why.trim()); } finally { setBusy(false); } }}>
      {need ? (
        <label>{w.label}
          <textarea rows={2} autoFocus value={why} onChange={(e) => setWhy(e.target.value)} placeholder="سبب القبول (مطلوب)" aria-label="سبب القبول" />
        </label>
      ) : <p>العقد ساري الآن وفيه متسع: يُقبل قبولًا معتادًا.</p>}
      <div className="pay-why-a">
        <button type="submit" className="dy-gold" disabled={!ok || busy}>{x.exception ? 'اقبل استثناءً' : 'اقبل وأعفِ'}</button>
        <button type="button" className="stg-act quiet" onClick={onCancel}>إلغاء</button>
      </div>
    </form>
  );
}

const REQ_ST = { pending: ['قيد المراجعة', 'warn'], approved: ['رُبط بجهته', 'ok'], rejected: ['مرفوض', 'bad'], cancelled: ['ألغاه المشارك', ''] };
// ما أغلقه النظام لأن حقه مغطى من غير الجهة (closeSeatRequests): ليس إلغاءً من المشارك
export const reqStatus = (x) => (x.status === 'cancelled' && x.decided_by === 'seats' ? ['أُغلق: مغطّى بغير الجهة', ''] : REQ_ST[x.status] || ['', '']);
// جهة الطلب: جهة المقعد أو العقد المطلوب، أو جهة المشارك المرتبط بها
/** جهة الفلتر غير نشطة (لا تأتي في d.orgs): اسمها من الطلبات إن وُجد، فيظهر الفلتر الفعلي ويمكن مسحه */
export const inactiveOrgName = (requests, id) => {
  const r = (requests || []).find((x) => reqOrgOf(x) === id && (x.organization_name || x.participants?.organization_name));
  return `${r ? (r.organization_name || r.participants.organization_name) : 'جهة غير نشطة'} (غير نشطة)`;
};
export const reqOrgOf = (x) => x.organization_id || x.participants?.organization_id || null;
// المتأخر بمهلة الصندوق نفسها، فلا يحمرّ هنا ما هو في وقته هناك
const lateReq = (x) => x.status === 'pending' && workingDaysSince(x.created_at) > INBOX_KINDS.sponsor.sla;
// البريد الطويل ينكسر عند @ لا في وسط كلمة
const mailOf = (m) => { const [a, b] = String(m || '').split('@'); return <bdi dir="ltr">{a}{b && <><wbr />@{b}</>}</bdi>; };
const askedAt = (x) => Date.parse(x.created_at) || 0;
export function SponsorRequests({ canWrite, onPerson, onChange, onRead, startOrg = '', startPick = false }) {
  const { toast, confirm, prompt } = useUI();
  const [d, setD] = useState(null);
  const [org, setOrg] = useState(startOrg);
  const [pick, setPick] = useState({});
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState(null);
  // قرار واحد لعدة طلبات من جهة واحدة (sponsor-bulk.js). startPick: من زر «ثبّت المعلقين» في صفحة الجهة بعد تمديد عقدها
  const [picked, setPicked] = useState([]);
  const load = useCallback(async () => { const r = await L('admin.sponsor-requests'); setD(r); onRead?.(r); return r; }, [onRead]);
  useEffect(() => { load().then((r) => { if (startPick && startOrg && r?.success) setPicked(heldOf(r.requests, startOrg)); }); }, [load, startPick, startOrg]);
  if (!d) return <Spinner />;
  if (!d.success) return <LoadError message={d.message} onRetry={load} />;
  const list = d.requests.filter((x) => (all || x.status === 'pending') && (!org || reqOrgOf(x) === org));
  // الأقدم أولًا فيما ينتظر، وما انتهى بعده بأحدثه
  const pending = list.filter((x) => x.status === 'pending').sort((a, b) => askedAt(a) - askedAt(b));
  const ended = list.filter((x) => x.status !== 'pending').sort((a, b) => askedAt(b) - askedAt(a));
  // ما حُسم أو أُخفي بالتصفية لا يبقى محددًا
  const chosen = canWrite ? list.filter((x) => picked.includes(x.id) && canPick(x)) : [];
  const ids = chosen.map((x) => x.id);
  const pickable = canWrite && list.some(canPick);
  const heldOrg = chosen[0]?.organization_id || org || (new Set(list.filter(canPick).map((x) => x.organization_id)).size === 1 ? list.find(canPick)?.organization_id : '');
  const rest = heldOrg ? heldOf(list, heldOrg) : [];
  const nameOf = (id) => d.orgs.find((o) => o.id === id)?.name || inactiveOrgName(d.requests, id);
  const isSeat = (x) => x.kind === 'seats' || x.kind === 'contract';
  const orgFor = (x) => (isSeat(x) ? x.organization_id : pick[x.id] ?? x.suggestions[0]?.id);
  // الذهبي واحد: قرار أقدم طلب ما دام جاهزًا، ويختفي ما دام نموذج قبول أو تحديد مفتوحًا
  const next = !open && !ids.length && pending[0] && orgFor(pending[0]) ? pending[0].id : null;
  const decide = async (x, approve, given) => {
    const held = isSeat(x);
    const orgId = orgFor(x);
    let reason = '';
    if (approve && held) {
      // طلب المقعد أو العقد: القبول من نموذجه (ApproveHeld) بسببه المكتوب، استثناءً لهذا المشارك وحده إن كان خارج المدة أو فوق المقاعد
      if (given === undefined) { setOpen(x.id); return; }
      reason = given;
    } else if (approve) {
      const org = d.orgs.find((o) => o.id === orgId);
      if (!org) { toast('اختر الجهة أولًا'); document.querySelector(`[data-req="${x.id}"] select`)?.focus(); return; }
      if (!(await confirm(`ربط ${x.participants?.full_name} برعاية «${org.name}» وإعفاؤه من الرسوم؟`, { ok: 'اربطه وأعفه' }))) return;
    } else {
      const who = x.participants?.full_name || 'المشارك';
      reason = held ? await prompt(`رفض طلب ${who} وتركه للدفع الفردي؟ يصله السبب إن كتبته`, '', { danger: true, ok: 'دفع فردي' })
        : await prompt(`رفض طلب ${who}؟ يصله السبب إن كتبته`, '', { danger: true, ok: 'ارفض الطلب' });
      if (reason === null) return;
    }
    const r = await L('admin.sponsor-decide', { id: x.id, approve, organization_id: orgId, reason });
    toast(r.success ? (approve ? [x.exception ? 'قُبل استثناءً وأُعفي' : 'رُبط بجهته وأُعفي', stayNote(r)].filter(Boolean).join('. ') : 'رُفض الطلب') : r.message, !r.success && 'error');
    if (r.success) { setOpen(null); load(); onChange?.(); window.dispatchEvent(new Event('leaders:sponsor-decided')); }
  };
  const one = (x) => {
    const who = x.participants?.full_name || 'المشارك';
    const wait = x.status === 'pending';
    const org = orgFor(x) || '';
    const near = x.suggestions?.find((g) => g.id === org);
    const [st, tone] = reqStatus(x);
    const form = wait && canWrite && !ids.length && open === x.id;
    return (
      <li key={x.id} data-req={x.id} className={lateReq(x) ? 'is-late' : undefined}>
        {pickable && <div className="pay-rq-pick">{canPick(x) && <PickBox aria-label={`حدد ${x.participants?.full_name || ''}`} checked={ids.includes(x.id)} disabled={!sameOrg(ids, x, list)}
          title={sameOrg(ids, x, list) ? undefined : 'القرار الواحد لجهة واحدة'} onChange={() => setPicked(togglePick(ids, x, list))} />}</div>}
        <div className="pay-rq-age" title={when(x.created_at)}>{wait ? <Days n={daysSince(x.created_at)} /> : <time className="dy-s" dateTime={x.created_at}>{relDate(x.created_at)}</time>}</div>
        <div className="pay-rq-who">
          <p className="dy-n"><button type="button" onClick={() => onPerson?.(x.participant_id)}>{who}</button></p>
          <p className="dy-s">{mailOf(x.participants?.email)}</p>
        </div>
        <div className="pay-rq-typed">
          <small className="pay-rq-l">كُتبت</small>
          <div><p className="dy-w">{x.typed_name}</p>{x.contact_email && <p className="dy-s">مسؤول الجهة<br />{mailOf(x.contact_email)}</p>}</div>
        </div>
        <div className="pay-rq-match">
          {isSeat(x) ? <p className={wait ? 'dy-warn' : 'dy-s'}>{wait ? (heldWhy(x)?.chip || '') : x.kind === 'seats' ? 'اكتملت مقاعد العقد' : 'خارج مدة العقد'}</p>
            : wait ? (
              <><small className="pay-rq-l">الجهة</small>
                <div><PickList label={`الجهة التي يُربط بها ${x.participants?.full_name || ''}`} value={org} title={org ? nameOf(org) : undefined} disabled={!canWrite} onChange={(v) => setPick({ ...pick, [x.id]: v })}>
                  <option value="">اختر الجهة</option>
                  {x.suggestions.length > 0 && <optgroup label="الأقرب">{x.suggestions.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</optgroup>}
                  <optgroup label="كل الجهات">{d.orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</optgroup>
                </PickList>
                {near && <p className="dy-s">تطابق {Math.round(near.score * 100)}٪</p>}</div></>
            ) : x.reason ? <p className="dy-s">{x.reason}</p> : null}
        </div>
        <div className="dy-a">
          {!wait || !canWrite ? <span className={tone ? `is-${tone}` : 'dy-s'}>{st}</span> : !ids.length && !form && <>
            <button type="button" className={next === x.id ? 'dy-gold' : 'stg-act'} onClick={() => decide(x, true)}>{x.exception ? 'اقبل استثناءً' : isSeat(x) ? 'اقبل وأعفِ' : 'اربط وأعفِ'}</button>
            <button type="button" className="stg-act quiet" onClick={() => decide(x, false)}>{isSeat(x) ? 'دفع فردي' : 'ارفض'}</button>
          </>}
        </div>
        {form && <div className="dy-full"><ApproveHeld x={x} onSubmit={(why) => decide(x, true, why)} onCancel={() => setOpen(null)} /></div>}
      </li>
    );
  };
  const rows = (xs, label) => <ul className={`dy-list${pickable ? ' has-pick' : ''}`} role="list" aria-label={label}>{xs.map(one)}</ul>;
  return (
    <section className="dy pay-rq">
      <div className="dy-bar">
        <PickList label="الجهة" value={org} onChange={setOrg} title={org ? nameOf(org) : undefined}>
          <option value="">كل الجهات</option>
          {d.orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          {org && !d.orgs.some((o) => o.id === org) && <option value={org}>{inactiveOrgName(d.requests, org)}</option>}
        </PickList>
        <PickBox checked={all} onChange={(e) => setAll(e.target.checked)}>اعرض المنتهية</PickBox>
        {pickable && rest.length > 1 && ids.length < rest.length && <button type="button" className="stg-act dy-end" onClick={() => setPicked(rest)}>حدد معلقي «{nameOf(heldOrg)}» كلهم ({rest.length})</button>}
      </div>
      <SponsorBulk rows={chosen} orgName={nameOf(heldOrg)} onClear={() => setPicked([])}
        onDone={(r) => { setPicked(r.failed.map((f) => f.id)); setOpen(null); load(); onChange?.(); window.dispatchEvent(new Event('leaders:sponsor-decided')); }} />
      {pending.length > 0 && ended.length > 0 && <h2 className="dy-h">تنتظر القرار <b>{pending.length}</b></h2>}
      {pending.length > 0 && rows(pending, 'طلبات تنتظر القرار')}
      {ended.length > 0 && <h2 className="dy-h">المنتهية <b>{ended.length}</b></h2>}
      {ended.length > 0 && rows(ended, 'الطلبات المنتهية')}
      {pending.some((x) => !isSeat(x)) && <p className="dy-s pay-rq-note">الجهة المقترحة هي الأقرب للاسم المكتوب ونطاق البريد، ولا يراها المشارك.</p>}
      {!list.length && <Empty compact title={all ? 'لا طلبات رعاية' : 'لا طلبات رعاية قيد المراجعة'} hint="يظهر هنا من كتب جهة راعية عند التسجيل ولم تُطابق جهة مسجلة." />}
    </section>
  );
}

// بطاقة في ملف المشارك: حقوقه ومنحها أو سحبها
export function PersonAccess({ participantId, canWrite, name = '' }) {
  const { toast, confirm } = useUI();
  const [d, setD] = useState(null);
  // حقوق هذا المشارك وحده (admin-core-12)، لا لوحة المدفوعات كلها
  const load = useCallback(async () => setD(await L('admin.payments', { participant_id: participantId })), [participantId]);
  useEffect(() => { load(); }, [load]);
  if (!d) return <span className="la-muted">لحظة…</span>;
  // لا صمت عند التعذر: السطر الفارغ كان يُقرأ «لم يدفع»
  if (!d.success) return <span role="alert">تعذّرت قراءة الدفع. <button type="button" className="btn-sm ghost" onClick={load}>حاول مرة أخرى</button></span>;
  // ما بدأ ولم يكتمل لا يُعرض إلا إن لم يدفع لهذا البند بعده
  const pays = (d.payments || []).filter((x) => x.status !== 'expired');
  const mine = d.entitlements.filter((e) => e.participant_id === participantId && !e.revoked_at);
  const has = (i) => mine.find((e) => e.item === i);
  const grant = async (item) => {
    if (!(await confirm(`منح ${name || 'هذا المشارك'} «${ITEM[item]}» دون دفع؟`, { ok: 'امنح', lines: ['السحب من صفحة المدفوعات، تبويب الحقوق'] }))) return;
    const r = await L('admin.payment-grant', { participant_id: participantId, item, note: 'منحة من ملف المشارك' });
    toast(r.success ? 'مُنح الحق' : r.message, !r.success && 'error'); if (r.success) load();
  };
  return (
    <div className="pay-person">
      {Object.entries(ITEM).map(([i, l]) => (
        <span key={i}>{l}: {has(i) ? <b>{SRC[has(i).source]}</b> : <>
          <span className="la-muted">غير مدفوع</span>{canWrite && <button className="btn-sm ghost" onClick={() => grant(i)}>امنح</button>}</>}</span>
      ))}
      {pays.length > 0 && (
        <ul className="pay-person-list" aria-label="عمليات الدفع">
          {pays.map((x) => (
            <li key={x.id}><a className="la-link" href={`#/leaders/payments/${encodeURIComponent(x.id)}`}>{ITEM[x.item] || x.item}: <b dir="ltr">{money(x.amount_cents, x.currency || undefined)}</b></a>
              {' '}<span>{(PAY_ST[x.status] || [x.status])[0]}</span> <span className="la-muted">{date(x.paid_at || x.created_at)}{x.mode === 'test' ? '، تجريبية' : ''}</span></li>
          ))}
        </ul>
      )}
    </div>
  );
}
