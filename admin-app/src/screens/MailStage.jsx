// ════════════════════════════════════════════════════════════════
// مشهد «البريد» وأجزاؤه (التصميم الذي اعتمده المالك 2026-12-24)
// ════════════════════════════════════════════════════════════════
// يعرض ولا يحكم: الحصة وحالتها من admin.mail-center، والتوقف من حكم صحة البريد نفسه (ops-health.js).
import React, { useEffect, useRef } from 'react';
import { Stage } from '../Stage.jsx';
import { navigate } from '../route.js';
import { countAr } from '../../../supabase/functions/leaders-api/labels.js';
import { RULE_TABS } from '../notify-rules.js';
import '../mail.css';

// لكل تبويب رابطه: #/leaders/mailcenter (الحالة، والرابط القديم كما هو) و/lost و/journey و/send. و«قواعد التنبيهات» (/routing) صفحة بابها رابط الرأس،
// ولها ثلاثة تبويبات: /routing (الإدارة، وهو الرابط القديم) و/routing-people و/routing-experts
export const MAIL_TABS = [['status', 'الحالة'], ['lost', 'لم تصل'], ['journey', 'رحلة كل رسالة'], ['send', 'أرسل تنبيهًا']];
export const isRules = (id) => RULE_TABS.some(([k]) => k === id);
export const mailTab = (id) => (['lost', 'send', 'journey'].includes(id) || isRules(id) ? id : 'status');

export const msgs = (n) => countAr(n, 'رسالة واحدة', 'رسالتان', 'رسائل', 'رسالة');
const FIX = ['', 'أصلحها', 'أصلح الاثنتين', 'أصلح الثلاث', 'أصلح الأربع', 'أصلح الخمس', 'أصلح الست', 'أصلح السبع', 'أصلح الثماني', 'أصلح التسع', 'أصلح العشر'];
const STOPPED = ['mail_key', 'codes_failing'];

/** ما لم يصل ويحتاج فعلًا: العناوين المرتدة، وما تعذّر إرساله بعد محاولاته. المنتظر دوره ليس منه */
export const undelivered = (d) => [
  ...(d?.bounced?.items || []).map((x) => ({ key: `b${x.id}`, kind: 'bounced', x })),
  ...(d?.queue || []).filter((m) => m.state === 'gave_up').map((x) => ({ key: `q${x.id}`, kind: 'gave_up', x })),
];

// «يعمل» لا يُقال إلا بحكم صحة مقروء: بلا حكم (مراقب، أو لم يُقرأ) يُقال المتبقي وحده، وبعداد غير مقروء لا يُعرف المتبقي
function sayOf(b, { stopped, works, counted }) {
  if (stopped) return 'البريد متوقف الآن';
  if (b.state === 'full') return 'بلغ البريد سقف اليوم';
  if (!counted) return 'عداد البريد غير مقروء الآن';
  const left = `بقيت ${countAr(b.remaining, 'رسالة واحدة', 'رسالتان', 'رسائل', 'رسالة')} ${b.state === 'share' ? 'لرموز الدخول' : 'لليوم'}`;
  return works ? `البريد يعمل، و${left}` : left;
}

// أربعة عشر يومًا من الأقدم إلى اليوم، واليوم وحده بالذهبي، وما حُجب أو رُفض فوق عموده
function Days({ rows, b }) {
  const max = Math.max(1, ...rows.map((d) => d.sent + d.blocked + d.failed));
  const h = (n) => ({ blockSize: `${(n / max) * 100}%` });
  return (
    <div role="img" aria-label={`البريد في آخر ${rows.length} يومًا، واليوم أُرسل ${b.sent} من ${b.cap}`}>
      <div className="ml-days">
        {rows.map((d) => (
          <span key={d.day} title={`${d.day}: أُرسل ${d.sent}${d.blocked ? `، وحُجب ${d.blocked}` : ''}${d.failed ? `، ورُفض ${d.failed}` : ''}`}>
            {d.failed + d.blocked > 0 && <em style={h(d.failed + d.blocked)} />}
            <i style={h(d.sent)} />
          </span>
        ))}
      </div>
      <p className="ml-days-cap"><span>قبل أسبوعين</span><span>اليوم <bdi>{b.sent}</bdi> من <bdi>{b.cap}</bdi></span></p>
    </div>
  );
}

export function MailHead({ d, verdict, canWrite, tab, onView }) {
  const b = d?.budget;
  const bad = undelivered(d).length;
  const waiting = (d?.queue || []).filter((m) => m.state === 'waiting').length;
  const stopped = !!verdict?.issues.some((i) => i.level === 'red' && STOPPED.includes(i.key));
  const tight = b && b.state !== 'ok' ? d.budget_ar : null;
  const lost = bad > 0 && <em>{countAr(bad, 'رسالة لم تصل', 'رسالتان لم تصلا', 'رسائل لم تصل', 'رسالة لم تصل')}</em>;
  const wait = waiting > 0 && countAr(waiting, 'رسالة تنتظر دورها', 'رسالتان تنتظران دورهما', 'رسائل تنتظر دورها', 'رسالة تنتظر دورها');
  const count = (lost || wait) && <>{lost}{lost && wait && '، و'}{wait}</>;
  // فعل ذهبي واحد: إصلاح ما لم يصل، وإلا إرسال تنبيه. ولا يدعو زر إلى التبويب المفتوح نفسه
  const act = !canWrite ? null : bad > 0 ? (tab !== 'lost' && <button type="button" className="stg-go" onClick={() => onView('lost')}>{FIX[bad] || 'أصلحها كلها'}</button>)
    : (tab !== 'send' && <button type="button" className="stg-go" onClick={() => onView('send')}>أرسل تنبيهًا</button>);
  return (
    <Stage title="البريد" className="ml" id="ml-h" aria="mc" busy={!d}
      links={<><button type="button" onClick={() => onView('routing')}>قواعد التنبيهات</button><button type="button" onClick={() => navigate({ ctx: 'leaders', tab: 'mail' })}>قوالب البريد</button></>}
      say={!d ? 'لحظة، يُقرأ البريد' : b ? sayOf(b, { stopped, works: !!verdict, counted: d.counter_ok !== false }) : 'البريد'}
      sub={b ? tight || count || 'لا رسالة تحتاج إصلاحًا' : null} more={tight && count && <p className="stg-sub">{count}</p>}
      act={b && act} fig={b && d.series?.length ? <Days rows={d.series} b={b} /> : null}
      tabs={MAIL_TABS.map(([key, label]) => ({ key, label, n: key === 'lost' && bad ? bad : undefined }))} on={tab} onTab={(k) => onView(k)} tabsLabel="أقسام البريد" />
  );
}

/** صفحة فرعية من البريد: مشهد قصير يرجع إليه */
export const MailSub = ({ say, sub, id }) => (
  <Stage title="البريد" low className="ml" id={id} say={say} sub={sub} back={{ label: 'البريد', onClick: () => navigate({ ctx: 'leaders', tab: 'mailcenter' }) }} />
);

/**
 * رأس «قواعد التنبيهات»: الحال جملة، والحفظ يظهر مع أول تعديل مكان «لا تعديل بعد»، فلا يتحرك ما تحته.
 * save: زر الحفظ (الاسم وtype وonClick)، وundo، وwhy: ما يمنع الحفظ لمن لا يحفظ.
 */
export function RulesHead({ tab, onTab, say, sub, more, fig, dirty = false, canEdit = false, busy = false, save, undo, why, loading = false }) {
  // بعد الحفظ أو التراجع يختفي زره، فينتقل تركيزه إلى الحال التي حلت مكانه بدل أن يضيع
  const rest = useRef(null);
  const was = useRef(dirty);
  useEffect(() => {
    if (was.current && !dirty && document.activeElement === document.body) rest.current?.focus({ preventScroll: true });
    was.current = dirty;
  }, [dirty]);
  return <>
    {/* جملة الرأس تتبدل مع كل تعديل، فاسم الصفحة هنا ثابت لقارئ الشاشة */}
    <h2 className="sr-only">قواعد التنبيهات: {RULE_TABS.find(([k]) => k === tab)[1]}</h2>
    <Stage title="البريد" className="ml nt" id="nt-h" aria="nt" busy={loading} say={<>{say}</>} sub={sub} more={more} fig={fig}
      back={{ label: 'البريد', onClick: () => navigate({ ctx: 'leaders', tab: 'mailcenter' }) }}
      act={dirty ? <button className="stg-go" {...save} disabled={busy}>{busy ? 'لحظة…' : save.children}</button> : (why || canEdit) && <p className="nt-rest" ref={rest} tabIndex={-1}>{why || 'لا تعديل بعد'}</p>}
      act2={dirty && <button type="button" className="stg-go2" disabled={busy} onClick={undo}>تراجع</button>}
      tabs={RULE_TABS.map(([key, label]) => ({ key, label }))} on={tab} onTab={onTab} tabsLabel="لمن هذه القواعد" />
  </>;
}
