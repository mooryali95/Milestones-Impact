// ════════════════════════════════════════════════════════════════
// مركز البريد: كم بقي من الحصة، ما الذي لم يصل وكيف يُصلح، ولماذا لم يصل بريد عنوان بعينه
// ════════════════════════════════════════════════════════════════
// قراءة من admin.mail-center (العداد الموحد leaders.mail_events وطابور mail_queue). القرار في الخادم
// (_shared/mail-budget.js)؛ هنا العرض وأفعال المدير: أرسل الآن، انسخ النص، أرسلتها بنفسي، رابط دخول يدوي.
// المشهد وتبويباته في MailStage.jsx، و«قواعد التنبيهات» (NotifyRouting.jsx) صفحة منه: أين يصل كل إشعار للإدارة.
import React, { useCallback, useEffect, useState } from 'react';
import { dateTime, L } from '../leaders.js';
import { Empty, Spinner, useUI } from '../ui.jsx';
import { DELIVERY_AR, deliveryAr, etaAr, KIND_AR, SOURCE_AR, STATUS_AR } from '../../../supabase/functions/leaders-api/mail-center.js';
import NotifyRouting from './NotifyRouting.jsx';
import MailJourney from './MailJourney.jsx';
import Broadcast from './Broadcast.jsx';
import { isRules, MAIL_TABS, MailHead, mailTab, msgs, undelivered } from './MailStage.jsx';
import EmailInput from '../../../shared/ui/EmailInput.jsx';
import { OpsHealthCard } from '../OpsHealth.jsx';
import { useOpsHealth } from '../ops-watch.js';
import { StagePage } from '../Stage.jsx';
import { navigate, readQuery } from '../route.js';

export { MAIL_TABS, mailTab };
// «يُتوقع إرساله» للمنتظر: الممسَك بميزة مخفية لا موعد له، والمؤرخ الذي يمضي موعده قبل دوره يُترك
export const etaCell = (m) => (m.state !== 'waiting' ? '·' : m.held ? 'ممسَك حتى تُظهَر ميزته' : m.eta_expires ? `يُترك: يمضي موعده قبل ${etaAr(m.eta)}` : etaAr(m.eta));
const copy = async (text, toast, ok) => {
  try { await navigator.clipboard.writeText(text); toast(ok); } catch { toast('تعذّر النسخ: انسخ النص يدويًّا', 'error'); }
};
const TONE = { sent: '', failed: 'is-bad', blocked: 'is-bad' };

// «رسالة لم تصل إلى أحد؟»: عنوان واحد، ما جرى له، وما العمل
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
    if (!(await confirm(`إنشاء رابط دخول إلى حساب ${who.full_name}؟ يصلح مرة واحدة ولدقائق، ويُسجَّل باسمك في سجل التدقيق. أرسله لصاحب الحساب وحده.`, { ok: 'أنشئ الرابط' }))) return;
    setBusy(true);
    const x = await L('admin.mail-login-link', { participant_id: who.id, reason: 'البريد لا يصل' });
    setBusy(false);
    if (x.success) setLink(x); else toast(x.message, 'error');
  };
  const wa = who?.phone && link ? `https://wa.me/${String(who.phone).replace(/[^\d]/g, '').replace(/^0(5\d{8})$/, '966$1')}?text=${encodeURIComponent(`رابط دخولك إلى برنامج القادة (صالح ${link.minutes} دقيقة ولمرة واحدة):\n${link.url}`)}` : null;
  return (
    <section className="ml-trace" aria-labelledby="ml-trace-h">
      <h2 id="ml-trace-h" className="ml-ask">رسالة لم تصل إلى أحد؟</h2>
      <form onSubmit={run}>
        <EmailInput type="email" dir="ltr" aria-label="بريد من لم تصله" placeholder="اكتب عنوان البريد" value={email} onChange={(e) => setEmail(e.target.value)} />
        <button className="stg-do" disabled={busy || !email.trim()}>{busy ? 'لحظة…' : 'ابحث'}</button>
      </form>
      {r && !r.success && <p className="la-err" role="alert">{r.message}</p>}
      {r?.success && (
        <div className="ml-found">
          <div className={`ml-verdict is-${r.diagnosis.tone}`} role="status">
            <b>{r.diagnosis.title}</b>
            <p>{r.diagnosis.advice}</p>
          </div>
          <div className="stg-line-acts">
            {who ? <><span><b><bdi>{who.full_name}</bdi></b>{who.last_login_at ? `، آخر دخول ${dateTime(who.last_login_at)}` : '، لم يدخل بعد'}</span>
              <button type="button" className="stg-act" onClick={() => onPerson(who.id)}>افتح ملفه</button>
              {isSuper && canWrite && <button type="button" className="stg-act" disabled={busy} onClick={makeLink}>أنشئ رابط دخول</button>}</>
              : <span className="stg-m">{r.account.expert ? <>خبير: <bdi>{r.account.expert.full_name}</bdi></> : r.account.coordinator ? <>مسؤول جهة: <bdi>{r.account.coordinator.full_name}</bdi></> : 'لا حساب مشارك بهذا العنوان'}</span>}
          </div>
          {link && (
            <div className="ml-link" role="status">
              <p><b>رابط الدخول جاهز</b>، صالح {link.minutes} دقيقة ولمرة واحدة</p>
              <code dir="ltr">{link.url}</code>
              <div className="stg-line-acts">
                <button type="button" className="stg-act" onClick={() => copy(link.url, toast, 'نُسخ الرابط')}>انسخ الرابط</button>
                {wa && <a className="stg-act" href={wa} target="_blank" rel="noopener noreferrer">أرسله بواتساب</a>}
              </div>
            </div>
          )}
          {r.waiting.length > 0 && <p className="stg-late">{r.waiting.length === 1 ? 'رسالة له تنتظر دورها' : `${msgs(r.waiting.length)} له تنتظر دورها`} في «لم تصل».</p>}
          {r.events.length > 0 && (
            <ul className="stg-rows ml-events" aria-label="ما أرسلته المنصة إليه">
              {r.events.map((e) => (
                <li key={e.id}>
                  <time className="stg-m">{dateTime(e.created_at)}</time>
                  <p className="stg-n">{e.subject || KIND_AR[e.kind] || e.kind}<small>{KIND_AR[e.kind] || e.kind} من {SOURCE_AR[e.source] || e.source}</small></p>
                  <span className={TONE[e.status] || ''}>{STATUS_AR[e.status] || e.status}</span>
                  <span className={e.delivery ? `is-${e.delivery.tone}` : 'stg-m'}>{e.delivery ? e.delivery.label : e.status === 'sent' ? (r.delivery_readable ? 'لا يُعرف هل وصل' : 'حالة التسليم لم تُفعَّل') : ''}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

// رسالة منتظرة: نصها كما كانت ستصل، مع النسخ والإرسال اليدوي
function QueueBody({ id }) {
  const { toast } = useUI();
  const [m, setM] = useState(null);
  useEffect(() => { L('admin.mail-queue-body', { id }).then(setM); }, [id]);
  if (!m) return <Spinner />;
  if (!m.success) return <p className="la-err" role="alert">{m.message}</p>;
  return (
    <div className="ml-body">
      <iframe className="ml-frame" title={`نص الرسالة: ${m.subject}`} srcDoc={m.html} sandbox="" />
      <div className="stg-line-acts">
        <button type="button" className="stg-act" onClick={() => copy(m.text, toast, 'نُسخ نص الرسالة')}>انسخ النص</button>
        <button type="button" className="stg-act" onClick={() => copy(m.to, toast, 'نُسخ العنوان')}>انسخ العنوان</button>
        <a className="stg-act" href={m.mailto}>افتحها في بريدي</a>
      </div>
    </div>
  );
}

// ما لم يصل: سببه، ورسالته وصاحبها، وفعل إصلاحه الأول
const reasonOf = ({ kind, x }) => (kind === 'bounced' ? deliveryAr(x.delivery)[0] : `تعذّر الإرسال${x.attempts > 1 ? ` بعد ${x.attempts} محاولات` : ''}`);
const WhoOf = ({ x }) => (x.who ? <><bdi>{x.who.name}</bdi> <span dir="ltr">{x.who.email}</span></> : x.to_email ? <span dir="ltr">{x.to_email}</span> : <>عنوان على <bdi>{x.to_domain || 'نطاق غير معروف'}</bdi></>);
function Fix({ it, a, all = false }) {
  const { x, kind } = it;
  if (!a.canWrite) return null;
  if (kind === 'gave_up') return <button type="button" className="stg-act" disabled={a.busy} onClick={() => a.sendNow(x)}>أرسل الآن</button>;
  const open = x.who && (x.who.kind === 'participant' ? () => a.onPerson(x.who.id) : () => navigate({ ctx: 'leaders', tab: 'experts', id: x.who.id }));
  return <>
    {open && <button type="button" className="stg-act" onClick={open}>{x.delivery === 'complained' ? 'افتح ملفه' : 'صحّح العنوان'}</button>}
    {(all || !open) && <button type="button" className={`stg-act${open ? ' quiet' : ''}`} disabled={a.busy} onClick={() => a.retry(x)}>أعد المحاولة</button>}
  </>;
}

function Three({ items, a, onAll }) {
  return (
    <section className="ml-three" aria-label="ما لم يصل">
      <ul>
        {items.slice(0, 3).map((it) => (
          <li key={it.key}>
            <h3>{reasonOf(it)}</h3>
            <p>{it.x.subject || 'رسالة بلا عنوان'}</p>
            <small><WhoOf x={it.x} /></small>
            <Fix it={it} a={a} />
          </li>
        ))}
      </ul>
      {items.length > 3 && <button type="button" className="stg-act" onClick={onAll}>اعرضها كلها ({items.length})</button>}
    </section>
  );
}

function QueueRow({ m, a, open, onOpen }) {
  return (
    <li data-queue={m.id}>
      <p className="stg-n">{m.subject}<small>{m.to_email && <><span dir="ltr">{m.to_email}</span>، </>}{KIND_AR[m.kind] || m.kind}، {dateTime(m.created_at)}</small></p>
      <span data-eta>{m.state === 'waiting' ? <><span className="stg-m">يُتوقع إرساله </span>{etaCell(m)}</> : <span className={m.state === 'gave_up' ? 'is-bad' : 'stg-m'}>{m.state === 'gave_up' ? reasonOf({ x: m }) : m.state === 'stale' ? 'فات أوانه' : 'أُغلق يدويًّا'}</span>}</span>
      {a.canWrite && (
        <div className="stg-line-acts">
          {m.state !== 'cancelled' && <button type="button" className="stg-act" disabled={a.busy} onClick={() => a.sendNow(m)}>أرسل الآن</button>}
          <button type="button" className="stg-act quiet" onClick={onOpen} aria-expanded={open}>النص</button>
          {m.state === 'waiting' && <button type="button" className="stg-act quiet" disabled={a.busy} onClick={() => a.closeIt(m)}>أرسلتها بنفسي</button>}
        </div>
      )}
      {open && <QueueBody id={m.id} />}
    </li>
  );
}

// تفعيل إشعارات التسليم من المزوّد (admin.mail-center: delivery): تظهر خطواته حتى يُضبط سر التوقيع
const HookSteps = ({ hook }) => (
  <details className="ml-how"><summary>حالة التسليم لم تُفعَّل، فلا يُعرف ما ارتدّ. كيف تُفعَّل؟</summary>
    <ol className="ml-steps">
      <li>في لوحة <bdi dir="ltr">Resend</bdi> افتح <bdi dir="ltr">Webhooks</bdi> وأضف هذا العنوان:<code dir="ltr">{hook.url}</code></li>
      <li>اختر هذه الأحداث وحدها:<code dir="ltr">{(hook.events || []).join(', ')}</code></li>
      <li>انسخ سر التوقيع إلى أسرار الدوال في <bdi dir="ltr">Supabase</bdi> بهذا الاسم:<code dir="ltr">{hook.secret}</code></li>
    </ol>
  </details>
);

// «لم تصل»: ما يحتاج إصلاحًا، ثم ما ينتظر دوره، ثم ما تُرك أو أُغلق، ثم سجل المحجوب والمرفوض
function Lost({ d, a, reload }) {
  const [open, setOpen] = useState(null);
  const list = (rows) => <ul className="stg-rows ml-queue">{rows.map((m) => <QueueRow key={m.id} m={m} a={a} open={open === m.id} onOpen={() => setOpen(open === m.id ? null : m.id)} />)}</ul>;
  const by = (...s) => d.queue.filter((m) => s.includes(m.state));
  const failed = by('gave_up'), waiting = by('waiting'), left = by('stale', 'cancelled');
  const b = d.bounced, hook = d.delivery;
  return (
    <StagePage className="ml-pg">
      {b && (
        <section data-section="bounced" aria-labelledby="ml-bounced-h">
          <div className="stg-h"><h2 id="ml-bounced-h">عناوين لا تستقبل</h2><button type="button" className="stg-act" onClick={reload}>حدّث</button></div>
          {!b.ready ? <p className="stg-m">تظهر بعد تطبيق ترحيل حالة التسليم.</p>
              : hook && !hook.hook && !d.provider.readable ? <HookSteps hook={hook} />
                : !hook && !d.provider.readable ? <p className="stg-late" role="note">مفتاح المزوّد لا يقرأ حالة التسليم الآن، فلا يُعرف ما ارتدّ.</p>
              : b.items.length === 0 && <Empty compact title="لا عنوان مرتد" hint={hook?.hook ? (hook.last_at ? `آخر حالة وصلت ${dateTime(hook.last_at)}.` : 'لم تصل حالة أي رسالة بعد.') : 'تُقرأ حالة التسليم كل ساعة.'} />}
          {b.ready && b.items.length > 0 && <>
            <p className="stg-m">توقف بريد التنبيهات إليها، وتصل أصحابها في المنصة. رموز الدخول ورسائل الحساب والدفع لا تتوقف.</p>
            {(hook?.hook || d.provider.readable) && hook?.last_at && <p className="stg-m">آخر حالة وصلت {dateTime(hook.last_at)}.</p>}
            <ul className="stg-rows ml-queue">
              {b.items.map((x) => (
                <li key={x.id} data-bounced={x.id}>
                  <p className="stg-n">{x.who ? <bdi>{x.who.name}</bdi> : <>عنوان على <bdi>{x.to_domain || 'نطاق غير معروف'}</bdi></>}<small>{x.who && <><span dir="ltr">{x.who.email}</span>، </>}{x.subject ? `«${x.subject}» ` : ''}{dateTime(x.at)}</small></p>
                  <span className={`is-${deliveryAr(x.delivery)[1]}`}>{deliveryAr(x.delivery)[0]}</span>
                  <div className="stg-line-acts"><Fix it={{ kind: 'bounced', x }} a={a} all /></div>
                </li>
              ))}
            </ul>
          </>}
        </section>
      )}
      {failed.length > 0 && <section className="stg-sec" aria-labelledby="ml-failed-h"><h2 id="ml-failed-h">تعذّر إرسالها</h2>{list(failed)}</section>}
      <section className={b || failed.length ? 'stg-sec' : ''} aria-labelledby="ml-wait-h" data-section="waiting">
        <div className="stg-h"><h2 id="ml-wait-h">تنتظر دورها</h2>{!b && <button type="button" className="stg-act" onClick={reload}>حدّث</button>}</div>
        {waiting.length === 0 ? <Empty compact title="لا رسائل منتظرة" hint="كل ما طُلب إرساله خرج." /> : list(waiting)}
        <details className="ml-how"><summary>متى تخرج الرسالة المنتظرة؟</summary><p>الإشعار الذي يحجبه السقف ينتظر هنا حتى يُرسل، ويخرج آليًّا الأقدم أولًا: مع تصفير الحصة 03:00 بتوقيت الرياض، ومن 22:17 بما بقي من حصة اليوم، يومًا بعد يوم. لا يُترك إلا المؤرخ الذي مضى موعده (تذكير جلسة بدأت، دعوة تقييم أُغلق، عرض خدمة انتهت مهلته). لك أن ترسله الآن، أو تنسخ نصه وترسله بنفسك ثم تغلقه. رمز الدخول لا ينتظر: صاحبه يطلبه من جديد، أو تنشئ له رابطًا من البحث في «الحالة».</p></details>
      </section>
      {left.length > 0 && <section className="stg-sec" aria-labelledby="ml-left-h"><h2 id="ml-left-h">تُركت أو أُغلقت في آخر 7 أيام</h2>{list(left)}</section>}
      {d.lost.length > 0 && (
        <details className="ml-how ml-log">
          <summary>سجل ما حُجب أو رُفض ({d.lost.length})، بلا عناوين</summary>
          <ul className="stg-rows ml-events">
            {d.lost.map((e) => (
              <li key={e.id}>
                <time className="stg-m">{dateTime(e.at)}</time>
                <p className="stg-n">{e.subject || KIND_AR[e.kind] || e.kind}<small>{KIND_AR[e.kind] || e.kind} من {SOURCE_AR[e.source] || e.source}</small></p>
                <span className="is-bad">{STATUS_AR[e.status]}</span>
                <span className="stg-m" dir="ltr">{e.to_domain || ''}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </StagePage>
  );
}

const Split = ({ of, names, total }) => (
  <ul className="ml-split">{Object.entries(of).map(([k, n]) => <li key={k}><span>{names[k] || k}</span><b>{n}</b><i style={{ inlineSize: `${(n / total) * 100}%` }} /></li>)}</ul>
);

// تفصيل اليوم: الحصة، وما الذي خرج، وحال المزوّد
function Today({ d }) {
  const b = d.budget, p = d.provider;
  const sender = p.domains.some((x) => x.sender);
  const ok = (on, yes, no) => <span className={on ? '' : 'is-bad'}>{on ? yes : no}</span>;
  return (
    <section className="ml-today" aria-label="تفصيل اليوم">
      <div>
        <h2>حصة اليوم</h2>
        <dl className="stg-dl">
          <div><dt>الإشعارات</dt><dd>{b.nonCode} من {b.nonCodeLimit}</dd></div>
          <div><dt>رموز الدخول والتنبيهات</dt><dd>{b.codes}</dd></div>
          <div><dt>حجبها السقف</dt><dd>{d.blocked_24h}</dd></div>
          <div><dt>رفضها المزوّد</dt><dd className={d.failed_24h ? 'is-bad' : ''}>{d.failed_24h}</dd></div>
          {d.next_free_at && <div><dt>تُصفَّر الحصة</dt><dd>{dateTime(d.next_free_at)}</dd></div>}
        </dl>
        <details className="ml-how"><summary>كيف تُحسب الحصة؟</summary><p>المنصة تعد البريد بيوم المزوّد نفسه، ويُصفَّر 03:00 بتوقيت الرياض، وسقفها دون حصته. ما بعد حد الإشعارات محجوز لرموز الدخول. وما ينتظر يخرج من 22:17 بتوقيت الرياض بما بقي من حصة اليوم، ويبقى 10 لرموز الدخول ليلًا، والباقي ينتقل إلى ما بعد 03:00.</p></details>
      </div>
      <div>
        <h2>ما خرج اليوم</h2>
        {b.sent === 0 ? <p className="stg-m">لم يُرسل شيء اليوم.</p> : <>
          <Split of={d.by_kind} names={KIND_AR} total={b.sent} />
          <h3>من أين</h3>
          <Split of={d.by_source} names={SOURCE_AR} total={b.sent} />
        </>}
      </div>
      <div>
        <h2>مزوّد البريد <span dir="ltr">Resend</span></h2>
        <dl className="stg-dl">
          {p.readable ? <>
            {p.domains.length === 0 && <div><dt>النطاق</dt><dd className="is-bad">لا نطاق مضاف عند المزوّد</dd></div>}
            {p.domains.map((x) => <div key={x.name}><dt dir="ltr">{x.name}</dt><dd>{ok(x.status === 'verified', 'موثّق', `غير موثّق (${x.status})`)}{x.sender && <small>نطاق الإرسال</small>}</dd></div>)}
            {!sender && p.domains.length > 0 && <div><dt>نطاق الإرسال</dt><dd className="is-bad">عنوان المرسل ليس على نطاق من هذه</dd></div>}
          </> : <div><dt>قراءته</dt><dd className="is-bad">{p.reason}</dd></div>}
          {p.usage && Object.entries(p.usage).map(([k, v]) => <div key={`u${k}`}><dt>استهلاك الحساب <bdi>{k}</bdi></dt><dd dir="ltr">{v}</dd></div>)}
          {Object.entries(p.quota).map(([k, v]) => <div key={`q${k}`}><dt>يعلنه المزوّد <bdi>{k}</bdi></dt><dd dir="ltr">{v}</dd></div>)}
          <div><dt>التنبيه عند 70٪ من السقف</dt><dd>{ok(d.alert_channel, 'يصلك', 'غير مضبوط')}</dd></div>
          <div><dt>البحث بالعنوان</dt><dd>{ok(d.traceable, `يحفظ ${d.retention_days} يومًا`, 'ينتظر ترحيل قسم «البريد»')}</dd></div>
        </dl>
        {!d.alert_channel && <p className="stg-note">اضبط بوت سلاك (<bdi>LEADERS_SLACK_BOT_TOKEN</bdi> و<bdi>LEADERS_SLACK_CHANNEL</bdi>) أو رابطًا في <bdi>LEADERS_ALERT_WEBHOOK</bdi> ليصلك تنبيه عند اقتراب السقف.</p>}
        <p className="stg-note">حالات التسليم: {Object.values(DELIVERY_AR).slice(0, 3).map(([l]) => l).join('، ')}، وغيرها كما يعلنها المزوّد.</p>
      </div>
    </section>
  );
}

export default function MailCenter({ canWrite, isSuper = false, onPerson, view = null, onView = () => {} }) {
  const tab = mailTab(view);
  // «قواعد التنبيهات» صفحة بنفسها: لا تحتاج أرقام البريد ولا تبويباته
  return isRules(tab) ? <NotifyRouting view={tab} onView={onView} /> : <Center canWrite={canWrite !== false} isSuper={isSuper} onPerson={onPerson} tab={tab} onView={onView} />;
}

function Center({ canWrite, isSuper, onPerson, tab, onView }) {
  const { toast, confirm } = useUI();
  const [d, setD] = useState(null);
  const [busy, setBusy] = useState(false);
  const { verdict } = useOpsHealth(canWrite);
  const load = useCallback(async () => setD(await L('admin.mail-center')), []);
  useEffect(() => { load(); }, [load]);
  const act = async (action, id, ok, extra = {}) => {
    setBusy(true);
    const r = await L(action, { id, ...extra });
    setBusy(false);
    toast(r.success ? ok : r.message, !r.success && 'error');
    if (r.success) load();
  };
  const a = {
    canWrite, busy, onPerson,
    sendNow: async (m) => { if (await confirm(`إرسال «${m.subject}» إلى ${m.to_email} الآن؟ تُحسب من حصة اليوم.`, { ok: 'أرسل الآن' })) act('admin.mail-queue-send', m.id, 'أُرسلت'); },
    closeIt: async (m) => { if (await confirm(`إغلاق «${m.subject}»؟ لن تُرسل آليًّا بعد الآن. اختر هذا إن أرسلتها بنفسك أو لم تعد لازمة.`, { ok: 'أغلقها' })) act('admin.mail-queue-cancel', m.id, 'أُغلقت', { manual: true }); },
    retry: async (x) => { if (await confirm(x.who?.name ? `إعادة البريد إلى ${x.who.name}؟ تأكد أولًا أن عنوانه صحيح. إن ارتدّت الرسالة التالية يتوقف من جديد.` : 'إعادة البريد إلى هذا العنوان؟ إن ارتدّت الرسالة التالية يتوقف من جديد.', { ok: 'أعد البريد' })) act('admin.mail-bounce-retry', x.id, 'يصله البريد من الرسالة التالية'); },
  };
  const ready = d?.success && d.budget;
  const failed = d && !d.success && <p className="la-err" role="alert">{d.message} <button type="button" className="stg-act" onClick={load}>حاول مرة أخرى</button></p>;
  const bad = undelivered(d);
  return (
    <>
      <MailHead d={d} verdict={verdict} canWrite={canWrite} tab={tab} onView={onView} />
      <div role="tabpanel" id={`mc-panel-${tab}`} aria-labelledby={`mc-tab-${tab}`}>
        {tab === 'send' ? <Broadcast canWrite={canWrite} />
          : tab === 'journey' ? <MailJourney canWrite={canWrite} onView={onView} />
            : tab === 'lost' ? (ready ? <Lost d={d} a={a} reload={load} /> : <StagePage className="ml-pg">{failed || <Spinner />}</StagePage>)
              : (
                <StagePage className="ml-pg">
                  {canWrite ? <Trace canWrite={canWrite} isSuper={isSuper} onPerson={onPerson} />
                    : <section className="ml-trace"><h2 className="ml-ask">رسالة لم تصل إلى أحد؟</h2><p className="stg-m">البحث بعنوان ونصوص الرسائل المنتظرة لمن له صلاحية التعديل، لأنها قد تحمل روابط دخول.</p></section>}
                  {ready && bad.length > 0 && <Three items={bad} a={a} onAll={() => onView('lost')} />}
                  {ready && !d.counter_ok && <p className="la-err" role="alert">العداد غير مقروء الآن: رموز الدخول والتنبيهات تمر، وما سواها ينتظر.</p>}
                  {/* صحة البريد والتنبيه (للمدير ذي الكتابة): هنا وحدها (المصدر الواحد، تصور تبويبات الإدارة 2026-11-24)،
                      وشريطها الأحمر في App.jsx يفتح هذه الصفحة، و«الرئيسية» و«صحة المنصة» تقرآن حكمها سطرًا */}
                  <OpsHealthCard enabled={canWrite} isSuper={isSuper} />
                  {ready ? <Today d={d} /> : failed || <Spinner />}
                </StagePage>
              )}
      </div>
    </>
  );
}
