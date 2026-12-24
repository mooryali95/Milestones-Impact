// ════════════════════════════════════════════════════════════════
// مركز البريد: كم بقي من الحصة، ما الذي لم يُرسل، ولماذا لم يصل بريد عنوان بعينه
// ════════════════════════════════════════════════════════════════
// قراءة من admin.mail-center (العداد الموحد leaders.mail_events وطابور mail_queue). القرار في الخادم
// (_shared/mail-budget.js)؛ هنا العرض وأفعال المدير: أرسل الآن، انسخ النص، أرسلتها بنفسي، رابط دخول يدوي.
// وقسم «التوجيه» (NotifyRouting.jsx): أين يصل كل إشعار للإدارة، فيجتمع هنا ما يُرسل وأين يُرسل.
import React, { useCallback, useEffect, useState } from 'react';
import { dateTime, L } from '../leaders.js';
import { Empty, Spinner, useUI } from '../ui.jsx';
import { DELIVERY_AR, deliveryAr, etaAr, KIND_AR, SOURCE_AR, STATUS_AR } from '../../../supabase/functions/leaders-api/mail-center.js';
import NotifyRouting from './NotifyRouting.jsx';
import MailJourney from './MailJourney.jsx';
import Broadcast from './Broadcast.jsx';
import EmailInput from '../../../shared/ui/EmailInput.jsx';
import { OpsHealthCard } from '../OpsHealth.jsx';
import { readQuery } from '../route.js';

const QUEUE_ST = { waiting: ['ينتظر الحصة', 'warn'], gave_up: ['تعذّر بعد محاولات', 'bad'], stale: ['فات أوانه', ''], cancelled: ['أُغلق يدويًّا', ''] };
// «يُتوقع إرساله» للمنتظر: الممسَك بميزة مخفية لا موعد له، والمؤرخ الذي يمضي موعده قبل دوره يُترك
export const etaCell = (m) => (m.state !== 'waiting' ? '·' : m.held ? 'ممسَك حتى تُظهَر ميزته' : m.eta_expires ? `يُترك: يمضي موعده قبل ${etaAr(m.eta)}` : etaAr(m.eta));
const EV_TONE = { sent: 'ok', failed: 'bad', blocked: 'warn' };
const copy = async (text, toast, ok) => {
  try { await navigator.clipboard.writeText(text); toast(ok); } catch { toast('تعذّر النسخ: انسخ النص يدويًّا'); }
};

// مقياس الحصة: المُرسل من السقف، وحدّ الإشعارات داخله
function Gauge({ b }) {
  const share = b.cap ? Math.round((b.nonCodeLimit / b.cap) * 100) : 0;
  return (
    <div className="mc-gauge" role="img" aria-label={`أُرسل ${b.sent} من ${b.cap} اليوم`}>
      <div className="mc-gauge-bar"><i className={b.state} style={{ inlineSize: `${b.pct}%` }} /><em style={{ insetInlineStart: `${share}%` }} title="حد الإشعارات: ما بعده محجوز لرموز الدخول" /></div>
      <div className="mc-gauge-scale"><span>0</span><span>حد الإشعارات {b.nonCodeLimit}</span><span>{b.cap}</span></div>
    </div>
  );
}

function Series({ rows }) {
  const max = Math.max(1, ...rows.map((d) => d.sent + d.blocked + d.failed));
  return (
    <div className="mc-series" role="img" aria-label="البريد اليومي لآخر 14 يومًا">
      {rows.map((d) => (
        <span key={d.day} title={`${d.day}: أُرسل ${d.sent}${d.blocked ? ` · حُجب ${d.blocked}` : ''}${d.failed ? ` · رُفض ${d.failed}` : ''}`}>
          {d.failed > 0 && <i className="bad" style={{ blockSize: `${(d.failed / max) * 100}%` }} />}
          {d.blocked > 0 && <i className="warn" style={{ blockSize: `${(d.blocked / max) * 100}%` }} />}
          <i className="ok" style={{ blockSize: `${Math.max(d.sent ? 3 : 0, (d.sent / max) * 100)}%` }} />
        </span>
      ))}
    </div>
  );
}

// «لماذا لم يصل البريد؟»: عنوان واحد، ما جرى له، وما العمل
// من ملف المشارك (?who=المعرّف) يُبحث عنه فور الفتح
function Trace({ canWrite, isSuper, onPerson }) {
  const { toast, confirm } = useUI();
  const [email, setEmail] = useState('');
  const [r, setR] = useState(null);
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState(null);
  const look = async (q) => {
    setBusy(true); setLink(null);
    const x = await L('admin.mail-trace', q);
    setR(x); setBusy(false);
    if (x.success && x.email) setEmail(x.email);
  };
  const run = (e) => { e.preventDefault(); if (email.trim()) look({ email: email.trim() }); };
  useEffect(() => {
    const who = new URLSearchParams(readQuery()).get('who');
    if (who) look({ participant_id: who });
  }, []); // eslint-disable-line
  const who = r?.success ? r.account.participant : null;
  const makeLink = async () => {
    if (!(await confirm(`إنشاء رابط دخول إلى حساب ${who.full_name}؟ يصلح مرة واحدة ولدقائق، ويُسجَّل باسمك في سجل التدقيق. أرسله لصاحب الحساب وحده.`))) return;
    setBusy(true);
    const x = await L('admin.mail-login-link', { participant_id: who.id, reason: 'البريد لا يصل' });
    setBusy(false);
    if (x.success) setLink(x); else toast(x.message);
  };
  const wa = who?.phone && link ? `https://wa.me/${String(who.phone).replace(/[^\d]/g, '').replace(/^0(5\d{8})$/, '966$1')}?text=${encodeURIComponent(`رابط دخولك إلى برنامج القادة (صالح ${link.minutes} دقيقة ولمرة واحدة):\n${link.url}`)}` : null;
  return (
    <section className="la-card mc-trace">
      <h3>لماذا لم يصل البريد؟</h3>
      <p className="la-muted small">اكتب بريد من يشتكي. يظهر ما أرسلته المنصة إليه، وهل خرج، وهل وصل إلى خادمه، وما العمل.</p>
      <form className="la-row" onSubmit={run}>
        <EmailInput type="email" dir="ltr" aria-label="بريد المشتكي" placeholder="name@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        <button className="btn-sm primary" disabled={busy || !email.trim()}>{busy ? 'لحظة…' : 'ابحث'}</button>
      </form>
      {r && !r.success && <p className="la-err" role="alert">{r.message}</p>}
      {r?.success && (
        <div className="mc-result">
          <div className={`mc-verdict ${r.diagnosis.tone}`} role="status">
            <b>{r.diagnosis.title}</b>
            <p>{r.diagnosis.advice}</p>
          </div>
          <div className="la-row mc-who">
            {who ? <><span>الحساب: <b>{who.full_name}</b>{who.last_login_at ? ` · آخر دخول ${dateTime(who.last_login_at)}` : ' · لم يدخل بعد'}</span>
              <button className="btn-sm ghost" onClick={() => onPerson(who.id)}>ملفه</button>
              {isSuper && canWrite && <button className="btn-sm ghost" disabled={busy} onClick={makeLink}>أنشئ رابط دخول</button>}</>
              : <span className="la-muted">{r.account.expert ? `خبير: ${r.account.expert.full_name}` : r.account.coordinator ? `مسؤول جهة: ${r.account.coordinator.full_name}` : 'لا حساب مشارك بهذا العنوان'}</span>}
          </div>
          {link && (
            <div className="mc-link" role="status">
              <b>رابط الدخول جاهز</b> <small className="la-muted">صالح {link.minutes} دقيقة ولمرة واحدة</small>
              <code dir="ltr">{link.url}</code>
              <div className="la-row">
                <button className="btn-sm primary" onClick={() => copy(link.url, toast, 'نُسخ الرابط')}>انسخ الرابط</button>
                {wa && <a className="btn-sm ghost" href={wa} target="_blank" rel="noopener noreferrer">أرسله بواتساب</a>}
              </div>
            </div>
          )}
          {r.waiting.length > 0 && <p className="la-chip warn">{r.waiting.length} رسالة له تنتظر في صندوق «لم يُرسل» أسفل الصفحة</p>}
          {r.events.length > 0 && (
            <div className="la-table-wrap">
              <table className="la-table">
                <thead><tr><th scope="col">الوقت</th><th scope="col">الرسالة</th><th scope="col">عندنا</th><th scope="col">عند خادمه</th></tr></thead>
                <tbody>
                  {r.events.map((e) => (
                    <tr key={e.id}>
                      <td>{dateTime(e.created_at)}</td>
                      <td>{e.subject || KIND_AR[e.kind] || e.kind}<br /><small className="la-muted">{KIND_AR[e.kind] || e.kind} · {SOURCE_AR[e.source] || e.source}</small></td>
                      <td><span className={`la-chip ${EV_TONE[e.status] || ''}`}>{STATUS_AR[e.status] || e.status}</span></td>
                      <td>{e.delivery ? <span className={`la-chip ${e.delivery.tone === 'info' ? '' : e.delivery.tone}`}>{e.delivery.label}</span> : <small className="la-muted">{e.status === 'sent' ? (r.delivery_readable ? 'غير متاح' : 'لم يُفعَّل') : '·'}</small>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

// رسالة منتظرة: نصها كما كانت ستصل، مع النسخ والإرسال اليدوي
function QueueBody({ id, onClose }) {
  const { toast } = useUI();
  const [m, setM] = useState(null);
  useEffect(() => { L('admin.mail-queue-body', { id }).then(setM); }, [id]);
  if (!m) return <Spinner />;
  if (!m.success) return <p className="la-err">{m.message}</p>;
  return (
    <div className="mc-body">
      <div className="la-row between">
        <div><small className="la-muted">إلى <span dir="ltr">{m.to}</span></small><h4>{m.subject}</h4></div>
        <button className="btn-sm ghost" onClick={onClose}>إغلاق</button>
      </div>
      <iframe className="mg-frame" title={`نص الرسالة: ${m.subject}`} srcDoc={m.html} sandbox="" />
      <div className="la-row">
        <button className="btn-sm ghost" onClick={() => copy(m.text, toast, 'نُسخ نص الرسالة')}>انسخ النص</button>
        <button className="btn-sm ghost" onClick={() => copy(m.to, toast, 'نُسخ العنوان')}>انسخ العنوان</button>
        <a className="btn-sm ghost" href={m.mailto}>افتحها في بريدي</a>
      </div>
    </div>
  );
}

// العناوين المرتدة (mail-delivery.ts): توقف عنها بريد التنبيهات وبقي في المنصة، ورمز الدخول لا يتوقف
function Bounced({ b, readable, hook, canWrite, busy, onPerson, onRetry }) {
  return (
    <section className="la-card" data-section="bounced">
      <h3>عناوين مرتدة <small className="la-muted">· {b.items.length}</small></h3>
      <p className="la-muted small">توقف بريد التنبيهات إليها، وتصل أصحابها في المنصة. رموز الدخول ورسائل الحساب والدفع لا تتوقف.</p>
      {!b.ready ? <p className="la-muted">تظهر بعد تطبيق ترحيل حالة التسليم.</p>
        : !readable ? (
          <details className="la-more small"><summary>حالة التسليم لم تُفعَّل، فلا يُعرف ما ارتدّ. كيف تُفعَّل؟</summary>
            <ol style={{ listStyle: 'decimal', paddingInlineStart: '1.4em', overflowWrap: 'anywhere' }}>
              <li>في لوحة <bdi dir="ltr">Resend</bdi> افتح <bdi dir="ltr">Webhooks</bdi> وأضف هذا العنوان:<br /><code dir="ltr">{hook?.url}</code></li>
              <li>اختر هذه الأحداث وحدها:<br /><code dir="ltr">{(hook?.events || []).join(', ')}</code></li>
              <li>انسخ سر التوقيع إلى أسرار الدوال في <bdi dir="ltr">Supabase</bdi> بهذا الاسم:<br /><code dir="ltr">{hook?.secret}</code></li>
            </ol>
          </details>
        ) : <p className="la-muted small">{hook?.last_at ? <>آخر حالة وصلت: {dateTime(hook.last_at)}</> : 'لم تصل حالة أي رسالة بعد.'}</p>}
      {b.ready && (b.items.length === 0 ? (readable && <Empty compact title="لا عنوان مرتد" hint="يظهر هنا كل عنوان ترتدّ رسالته." />) : (
        <div className="la-table-wrap">
          <table className="la-table">
            <thead><tr><th scope="col">الشخص</th><th scope="col">ما جرى</th><th scope="col">آخر رسالة</th><th scope="col"><span className="sr-only">أفعال</span></th></tr></thead>
            <tbody>
              {b.items.map((x) => (
                <tr key={x.id} data-bounced={x.id}>
                  <td>{x.who ? <><bdi>{x.who.name}</bdi><br /><small className="la-muted" dir="ltr">{x.who.email}</small></> : <span className="la-muted">عنوان على <bdi>{x.to_domain || 'نطاق غير معروف'}</bdi></span>}</td>
                  <td><span className={`la-chip ${deliveryAr(x.delivery)[1]}`}>{deliveryAr(x.delivery)[0]}</span></td>
                  <td>{x.subject || '·'}<br /><small className="la-muted">{dateTime(x.at)}</small></td>
                  <td className="la-row">
                    {x.who?.kind === 'participant' && <button className="btn-sm ghost" onClick={() => onPerson(x.who.id)}>ملفه</button>}
                    {canWrite && <button className="btn-sm primary" disabled={busy} onClick={() => onRetry(x)}>أعد المحاولة</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </section>
  );
}

// تبويبات المركز (المرحلة 3 من تدقيق اللوحة): الحالة والتشخيص، وقواعد التوجيه، ورحلة البريد (طابور القرار، المرحلة ج).
// لكل منها رابط: #/leaders/mailcenter (الحالة، والرابط القديم كما هو) و#/leaders/mailcenter/routing و#/leaders/mailcenter/journey
export const MAIL_TABS = [['status', 'الحالة والتشخيص'], ['send', 'أرسل تنبيهًا'], ['routing', 'قواعد التوجيه'], ['journey', 'رحلة البريد']];
export const mailTab = (id) => (['send', 'routing', 'journey'].includes(id) ? id : 'status');

function MailTabs({ tab, onTab }) {
  const key = (e) => {
    const i = MAIL_TABS.findIndex(([k]) => k === tab);
    const to = { ArrowLeft: i + 1, ArrowRight: i - 1, Home: 0, End: MAIL_TABS.length - 1 }[e.key];
    if (to == null) return;
    e.preventDefault();
    const k = MAIL_TABS[(to + MAIL_TABS.length) % MAIL_TABS.length][0];
    onTab(k);
    setTimeout(() => document.getElementById(`mc-tab-${k}`)?.focus(), 0);
  };
  return (
    <div className="pf-tabs mc-tabs" role="tablist" aria-label="أقسام مركز البريد" onKeyDown={key}>
      {MAIL_TABS.map(([k, l]) => (
        <button key={k} id={`mc-tab-${k}`} type="button" role="tab" aria-selected={tab === k} aria-controls={`mc-panel-${k}`} tabIndex={tab === k ? 0 : -1} onClick={() => onTab(k)}>{l}</button>
      ))}
    </div>
  );
}

export default function MailCenter({ canWrite, isSuper = false, onPerson, view = null, onView = () => {} }) {
  const tab = mailTab(view);
  if (tab !== 'status') {
    return (
      <div className="mc">
        <MailTabs tab={tab} onTab={onView} />
        <div role="tabpanel" id={`mc-panel-${tab}`} aria-labelledby={`mc-tab-${tab}`}>
          {tab === 'send' ? <Broadcast canWrite={canWrite !== false} /> : tab === 'routing' ? <NotifyRouting /> : <MailJourney canWrite={canWrite} onView={onView} />}
        </div>
      </div>
    );
  }
  return <MailStatus canWrite={canWrite} isSuper={isSuper} onPerson={onPerson} tabs={<MailTabs tab={tab} onTab={onView} />} />;
}

function MailStatus({ canWrite, isSuper, onPerson, tabs }) {
  const { toast, confirm } = useUI();
  const [d, setD] = useState(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(null);
  const load = useCallback(async () => setD(await L('admin.mail-center')), []);
  useEffect(() => { load(); }, [load]);
  // صحة البريد والتنبيه (للمدير ذي الكتابة): بطاقتها هنا وحدها (المصدر الواحد، تصور تبويبات الإدارة 2026-11-24)،
  // وشريطها الأحمر في App.jsx يفتح هذه الصفحة، و«نظرة عامة» و«صحة المنصة» تقرآن حكمها سطرًا
  const card = <OpsHealthCard enabled={canWrite !== false} isSuper={isSuper} />;
  if (!d) return <>{card}<Spinner /></>;
  if (!d.success) return <>{card}<div className="la-err" role="alert">{d.message} <button className="btn-sm ghost" onClick={load}>حاول مرة أخرى</button></div></>;
  const b = d.budget;
  const act = async (action, id, ok, extra = {}) => {
    setBusy(true);
    const r = await L(action, { id, ...extra });
    setBusy(false);
    toast(r.success ? ok : r.message);
    if (r.success) { setOpen(null); load(); }
  };
  const sendNow = async (m) => { if (await confirm(`إرسال «${m.subject}» إلى ${m.to_email} الآن؟ تُحسب من حصة اليوم.`)) act('admin.mail-queue-send', m.id, 'أُرسلت'); };
  const closeIt = async (m) => { if (await confirm(`إغلاق «${m.subject}»؟ لن تُرسل آليًّا بعد الآن. اختر هذا إن أرسلتها بنفسك أو لم تعد لازمة.`)) act('admin.mail-queue-cancel', m.id, 'أُغلقت', { manual: true }); };
  const retry = async (x) => { if (await confirm(x.who?.name ? `إعادة البريد إلى ${x.who.name}؟ تأكد أولًا أن عنوانه صحيح. إن ارتدّت الرسالة التالية يتوقف من جديد.` : 'إعادة البريد إلى هذا العنوان؟ إن ارتدّت الرسالة التالية يتوقف من جديد.')) act('admin.mail-bounce-retry', x.id, 'يصله البريد من الرسالة التالية'); };
  const waiting = d.queue.filter((m) => m.state === 'waiting');
  const senderDomain = d.provider.domains.find((x) => x.sender);
  return (
    <div className="mc">
      {tabs}
      <div role="tabpanel" id="mc-panel-status" aria-labelledby="mc-tab-status" className="mc-panel">
      {/* السؤال الأكثر أولًا: «لماذا لم يصل البريد؟» كان بعد شاشة كاملة من الأرقام (تحليل الإدارة 2026-12-23) */}
      {canWrite && <Trace canWrite={canWrite} isSuper={isSuper} onPerson={onPerson} />}
      {card}
      <div className={`pay-hero mc-hero ${b.state}`}>
        <div>
          <p className="pay-eyebrow">البريد · اليوم</p>
          <b className="pay-total" dir="ltr">{b.remaining}</b>
          <span className="la-muted">رسالة باقية من {b.cap} · أُرسل {b.sent}</span>
          <span className={`la-chip ${b.state === 'ok' ? 'ok' : b.state === 'warn' ? 'warn' : 'bad'}`}>{d.budget_ar}</span>
          {d.next_free_at && <span className="la-muted">تُصفَّر الحصة {dateTime(d.next_free_at)}</span>}
        </div>
        <div><Gauge b={b} /><Series rows={d.series} /></div>
      </div>
      {!d.counter_ok && <p className="la-err" role="alert">العداد غير مقروء الآن: رموز الدخول والتنبيهات تمر، وما سواها ينتظر.</p>}

      <div className="pay-kpis">
        <span><b>{b.codes}</b>رموز دخول وتنبيهات</span>
        <span><b>{b.nonCode}</b>إشعارات، وبقي لها {b.nonCodeLeft}</span>
        <span><b>{waiting.length}</b>تنتظر في الصندوق</span>
        <span><b>{d.blocked_24h}</b>حُجبت بالسقف اليوم</span>
        <span><b>{d.failed_24h}</b>رفضها المزوّد اليوم</span>
      </div>

      {!canWrite && <section className="la-card"><h3>لماذا لم يصل البريد؟</h3><p className="la-muted">البحث بعنوان ونصوص الرسائل المنتظرة لمن له صلاحية التعديل، لأنها قد تحمل روابط دخول.</p></section>}

      <section className="la-card">
        <div className="la-row between"><h3>لم يُرسل <small className="la-muted">· كل ما ينتظر، وما تُرك في آخر 7 أيام</small></h3><button className="btn-sm ghost" onClick={load}>حدّث</button></div>
        <><p className="la-muted small">ما يحجبه السقف ينتظر هنا ويخرج آليًا الأقدم أولًا.</p><details className="la-more small muted"><summary>كيف يعمل؟</summary><p>الإشعار الذي يحجبه السقف ينتظر هنا حتى يُرسل، ويخرج آليًّا الأقدم أولًا: مع تصفير الحصة 03:00 بتوقيت الرياض، ومن 22:17 بما بقي من حصة اليوم، يومًا بعد يوم. لا يُترك إلا المؤرخ الذي مضى موعده (تذكير جلسة بدأت، دعوة تقييم أُغلق، عرض خدمة انتهت مهلته). لك أن ترسله الآن، أو تنسخ نصه وترسله بنفسك ثم تغلقه. رمز الدخول لا ينتظر: صاحبه يطلبه من جديد، أو تنشئ له رابطًا من البحث أعلاه.</p></details></>
        {d.queue.length === 0 ? <Empty compact title="لا رسائل منتظرة" hint="كل ما طُلب إرساله خرج." /> : (
          <div className="la-table-wrap">
            <table className="la-table">
              <thead><tr><th scope="col">منذ</th><th scope="col">إلى</th><th scope="col">الرسالة</th><th scope="col">الحالة</th><th scope="col">يُتوقع إرساله</th><th scope="col"><span className="sr-only">أفعال</span></th></tr></thead>
              <tbody>
                {d.queue.map((m) => {
                  const [st, tone] = QUEUE_ST[m.state] || [m.state, ''];
                  return (
                    <React.Fragment key={m.id}>
                      <tr>
                        <td>{dateTime(m.created_at)}</td>
                        <td dir="ltr">{m.to_email || '·'}</td>
                        <td>{m.subject}<br /><small className="la-muted">{KIND_AR[m.kind] || m.kind}{m.attempts ? ` · ${m.attempts} محاولة` : ''}</small></td>
                        <td><span className={`la-chip ${tone}`}>{st}</span></td>
                        <td data-eta>{etaCell(m)}</td>
                        <td className="la-row">
                          {canWrite && <button className="btn-sm ghost" onClick={() => setOpen(open === m.id ? null : m.id)} aria-expanded={open === m.id}>النص</button>}
                          {canWrite && m.state !== 'cancelled' && <button className="btn-sm primary" disabled={busy} onClick={() => sendNow(m)}>أرسل الآن</button>}
                          {canWrite && m.state === 'waiting' && <button className="btn-sm ghost" disabled={busy} onClick={() => closeIt(m)}>أرسلتها بنفسي</button>}
                        </td>
                      </tr>
                      {open === m.id && <tr><td colSpan={6}><QueueBody id={m.id} onClose={() => setOpen(null)} /></td></tr>}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {d.lost.length > 0 && (
          <details className="mc-lost">
            <summary>سجل ما حُجب أو رُفض ({d.lost.length}) · بلا عناوين</summary>
            <div className="la-table-wrap">
              <table className="la-table">
                <thead><tr><th scope="col">الوقت</th><th scope="col">النوع</th><th scope="col">الرسالة</th><th scope="col">النطاق</th><th scope="col">ما جرى</th></tr></thead>
                <tbody>
                  {d.lost.map((e) => (
                    <tr key={e.id}><td>{dateTime(e.at)}</td><td>{KIND_AR[e.kind] || e.kind}<br /><small className="la-muted">{SOURCE_AR[e.source] || e.source}</small></td>
                      <td>{e.subject || '·'}</td><td dir="ltr">{e.to_domain || '·'}</td><td><span className={`la-chip ${EV_TONE[e.status]}`}>{STATUS_AR[e.status]}</span></td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        )}
      </section>

      {d.bounced && <Bounced b={d.bounced} readable={d.provider.readable || !!d.delivery?.hook} hook={d.delivery} canWrite={canWrite !== false} busy={busy} onPerson={onPerson} onRetry={retry} />}

      <div className="la-grid2">
        <section className="la-card">
          <h3>توزيع اليوم</h3>
          {b.sent === 0 ? <Empty compact title="لم يُرسل شيء اليوم" /> : <>
            <ul className="mc-split">{Object.entries(d.by_kind).map(([k, n]) => <li key={k}><span>{KIND_AR[k] || k}</span><i style={{ inlineSize: `${(n / b.sent) * 100}%` }} /><b>{n}</b></li>)}</ul>
            <h4>من أين</h4>
            <ul className="mc-split">{Object.entries(d.by_source).map(([k, n]) => <li key={k}><span>{SOURCE_AR[k] || k}</span><i style={{ inlineSize: `${(n / b.sent) * 100}%` }} /><b>{n}</b></li>)}</ul>
          </>}
        </section>
        <section className="la-card">
          <h3>المزوّد <span dir="ltr">Resend</span></h3>
          {d.provider.readable ? (
            <ul className="pay-health">
              {d.provider.domains.length === 0 && <li className="bad"><b>✗</b><span>النطاق</span><small className="la-muted">لا نطاق مضاف عند المزوّد</small></li>}
              {d.provider.domains.map((x) => <li key={x.name} className={x.status === 'verified' ? 'ok' : 'bad'}><b>{x.status === 'verified' ? '✓' : '✗'}</b><span dir="ltr">{x.name}</span><small className="la-muted">{x.status === 'verified' ? 'موثّق' : `غير موثّق (${x.status})`}{x.sender ? ' · نطاق الإرسال' : ''}</small></li>)}
              {!senderDomain && d.provider.domains.length > 0 && <li className="bad"><b>✗</b><span>نطاق الإرسال</span><small className="la-muted">عنوان المرسل ليس على نطاق من هذه</small></li>}
            </ul>
          ) : <p className="la-muted">{d.provider.reason}</p>}
          {d.provider.usage && Object.keys(d.provider.usage).length > 0 && <p className="la-muted small">استهلاك الحساب عند المزوّد: {Object.entries(d.provider.usage).map(([k, v]) => <span key={k} dir="ltr" className="mc-q">{k}: {v}</span>)}</p>}
          <><p className="la-muted small">يُصفَّر العدّاد 03:00 بتوقيت الرياض، وما ينتظر يخرج من 22:17.</p><details className="la-more small muted"><summary>كيف يعمل؟</summary><p>المنصة تعد البريد بيوم المزوّد نفسه، ويُصفَّر 03:00 بتوقيت الرياض، وسقفها دون حصته. ما ينتظر يخرج من 22:17 بتوقيت الرياض بما بقي من حصة اليوم، ويبقى 10 لرموز الدخول ليلًا، والباقي ينتقل إلى ما بعد 03:00.</p></details></>
          {Object.keys(d.provider.quota).length > 0 && <p className="la-muted small">ما يعلنه المزوّد: {Object.entries(d.provider.quota).map(([k, v]) => <span key={k} dir="ltr" className="mc-q">{k}: {v}</span>)}</p>}
          <ul className="pay-health">
            <li className={d.alert_channel ? 'ok' : 'bad'}><b>{d.alert_channel ? '✓' : '✗'}</b><span>قناة التنبيه</span><small className="la-muted">{d.alert_channel ? 'تنبيه عند 70% من السقف وعند رفض المزوّد' : 'غير مضبوطة: اضبط بوت سلاك (LEADERS_SLACK_BOT_TOKEN وLEADERS_SLACK_CHANNEL) أو رابطًا في LEADERS_ALERT_WEBHOOK ليصلك تنبيه عند اقتراب السقف'}</small></li>
            <li className={d.traceable ? 'ok' : 'bad'}><b>{d.traceable ? '✓' : '✗'}</b><span>البحث بالعنوان</span><small className="la-muted">{d.traceable ? 'السجل يحمل بصمة العنوان، ويُحفظ ' + d.retention_days + ' يومًا' : 'ينتظر ترحيل مركز البريد'}</small></li>
          </ul>
          <p className="la-muted small">حالات التسليم: {Object.values(DELIVERY_AR).slice(0, 3).map(([l]) => l).join('، ')}، وغيرها كما يعلنها المزوّد.</p>
        </section>
      </div>
      </div>
    </div>
  );
}
