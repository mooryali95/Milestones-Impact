// ════════════════════════════════════════════════════════════════
// «قواعد التنبيهات» في البريد: من يصله ماذا، بثلاثة تبويبات (الإدارة، المشاركون، الخبراء)، لكل منها رابطه وحفظه
// ════════════════════════════════════════════════════════════════
// تبويب «الإدارة» هنا: الفهرس والقرار من _shared/notify-routing.js نفسه الذي تقرر به الدوال، فما يُعرض ما يجري فعلًا.
// القراءة للتبويبات الثلاثة من admin.notify-routing، وصحة القنوات من admin.ops-health (ops-watch.js) بالحكم نفسه.
// الحفظ عبر admin.settings-save للمالك وحده: الخادم يرفض إطفاء صف مقفل ويكتب السجل ويرسل بريدًا أمنيًا للملاك بما تغير.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { dateTime, L } from '../leaders.js';
import { LoadError, Spinner, useUI } from '../ui.jsx';
import { useLeaveGuard } from '../leave-guard.js';
import { StagePage } from '../Stage.jsx';
import { navigate } from '../route.js';
import { useOpsHealth } from '../ops-watch.js';
import { RulesHead } from './MailStage.jsx';
import DecisionQueueDefaults from './DecisionQueueDefaults.jsx';
import ParticipantAlerts from './ParticipantAlerts.jsx';
import { Chev, Columns, Flow, Hour, NotReady, Panel, SaveDock, Updated } from './NotifyParts.jsx';
import {
  CHANNEL_SHORT, channelsAr, draftValue, editsLine, eventsAr, flowCap, flowOf, pendingAr, PRESET_HINT, previewState, ruleEdits, ruleGroups, ruleTab, stable,
} from '../notify-rules.js';
import { agoAr, slackLabel } from '../../../supabase/functions/leaders-api/ops-health.js';
import { CHANNEL_AR, CHANNELS, DEFAULT_PRESET, EVENTS, paymentFallback, PRESETS, TIER_AR } from '../../../supabase/functions/_shared/notify-routing.js';
import { unitAr } from '../../../supabase/functions/leaders-api/count-ar.js';

const dayAt = (iso) => agoAr(iso) || dateTime(iso);

function Channels({ h, failed }) {
  if (failed) return <p className="stg-m">تعذّرت قراءة صحة القنوات الآن.</p>;
  if (!h) return <Spinner />;
  const { slack: s, alerts: a } = h;
  if (!s && !a) return <p className="stg-m">لم تصل حال القنوات.</p>;
  const fine = s?.configured && !(s.error_at && !(Date.parse(s.ok_at || 0) >= Date.parse(s.error_at)));
  return (
    <dl className="stg-dl nt-chs">
      {s && <div><dt>Slack</dt><dd className={fine ? 'is-ok' : 'is-bad'}>{!fine ? 'لا يعمل' : s.ok_at ? `يعمل، آخر نجاح ${dayAt(s.ok_at)}` : 'يعمل، ولم يُنشر شيء بعد'}</dd>
        {!s.configured ? <small>غير مضبوط{s.missing?.length > 0 && <>: ينقص {s.missing.map((m, i) => <React.Fragment key={m}>{i > 0 && ' و'}<bdi>{m}</bdi></React.Fragment>)}</>}، فالمهم يصل بالبريد والملخص ببريد واحد يوميًا</small>
          : (s.error || !fine) && <small>{!fine && (s.ok_at ? `آخر نجاح ${dayAt(s.ok_at)}، و` : 'لم يُنشر شيء بعد، و')}آخر خطأ{s.error_at ? ` ${dayAt(s.error_at)}` : ''}: {slackLabel(s.error)}</small>}</div>}
      {a && <div><dt>بريد التنبيه</dt><dd className={a.email ? '' : 'is-bad'}>{a.email ? 'مضبوط' : 'غير مضبوط'}</dd>
        {!a.email && <small>لا يصلك بريد تنبيه. أضف <bdi>LEADERS_ALERT_EMAIL</bdi></small>}</div>}
      {a && <div><dt>رابط التنبيه</dt><dd>{a.webhook ? 'مضبوط' : 'غير مضبوط، وهو اختياري'}</dd></div>}
    </dl>
  );
}

function EventRow({ e, canEdit, onSet }) {
  const none = !CHANNELS.some((c) => e.want[c]);
  return (
    <li data-event={e.key} className={e.custom ? 'custom' : ''}>
      <p>{e.label} <small>{TIER_AR[e.tier]}{e.custom && <>، <em>معدّل</em></>}{e.was && <>، <em>كان في {channelsAr(e.was)}</em></>}{none && '، في السجل وحده'}</small></p>
      {CHANNELS.map((c) => {
        if (!e.allow.includes(c)) return <span key={c} className="nt-c is-no"><span className="sr-only">{CHANNEL_AR[c]} غير متاح لهذا الحدث</span></span>;
        if (e.locked && c === 'email') return <span key={c} className="nt-c is-ever"><span className="nt-cn">{CHANNEL_SHORT[c]} </span>دائمًا<span className="sr-only">، ولا يمكن إيقافه</span></span>;
        return (
          <label key={c} className="nt-c"><span className="nt-cn">{CHANNEL_SHORT[c]}</span>
            <input type="checkbox" checked={!!e.want[c]} disabled={!canEdit} aria-label={`${e.label}: ${CHANNEL_AR[c]}`} onChange={(x) => onSet(e, c, x.target.checked)} />
          </label>
        );
      })}
    </li>
  );
}

function Group({ g, open, onOpen, canEdit, onSet }) {
  return (
    <section className={`nt-g${open ? ' is-open' : ''}`}>
      <button type="button" className="nt-gh" aria-expanded={open} aria-controls={`nt-g-${g.key}`} onClick={onOpen}>
        <span className="nt-gn">{g.label} <small>{eventsAr(g.rows.length)}{g.custom > 0 && <>، <em>{g.custom === 1 ? 'واحد معدّل' : g.custom === 2 ? 'اثنان معدّلان' : `${g.custom} معدّلة`}</em></>}</small></span>
        {CHANNELS.map((c) => <span key={c} className={`nt-sum${g.sum[c] ? '' : ' is-0'}`}><span className="nt-cn">{CHANNEL_SHORT[c]} </span><b>{g.sum[c]}</b></span>)}
        <Chev />
      </button>
      <ul id={`nt-g-${g.key}`} hidden={!open}>{open && g.rows.map((e) => <EventRow key={e.key} e={e} canEdit={canEdit} onSet={onSet} />)}</ul>
    </section>
  );
}

function AdminRules({ d, tab, onTab, onSaved }) {
  const { toast, confirm } = useUI();
  const base = useMemo(() => paymentFallback(d.settings, d.legacy_payment_owner, d.saved), [d]);
  const [draft, setDraft] = useState(base);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  // بالمحتوى لا بالكائن: قراءة جديدة بالقيم نفسها لا تمحو ما عُدّل هنا بعد الحفظ
  useEffect(() => { setDraft(base); }, [stable(base)]); // eslint-disable-line
  const ops = useOpsHealth(true);
  const edits = useMemo(() => ruleEdits(base, draftValue(draft)), [base, draft]);
  const dirty = edits.length > 0;
  useLeaveGuard(dirty, confirm, 'في قواعد التنبيهات');
  const groups = useMemo(() => ruleGroups(base, draftValue(draft)), [base, draft]);
  // يُفتح أولًا ما فيه معدّل، والباقي سطر بمجموعه. والطيّ عرض وحده: المطوي يبقى في المسودة كما هو
  const [open, setOpen] = useState(() => new Set(ruleGroups(base, base).filter((g) => g.custom).map((g) => g.key)));
  const flip = (k) => setOpen((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const canEdit = !!d.owner && !!d.ready;
  const state = previewState(ops.data);
  const flow = useMemo(() => flowOf({ counts: d.counts, partial: d.count_errors?.length > 0, saved: base, draft: draftValue(draft), state, days: d.days }), [d, base, draft, state]);
  const custom = groups.reduce((n, g) => n + g.custom, 0);
  const setCell = (e, c, on) => setDraft((cur) => ({ ...cur, rows: { ...cur.rows, [e.key]: { ...e.want, [c]: on } } }));
  // الزر يغيب بفعله، فينتقل التركيز إلى أول قسم بدل أن يضيع
  const reset = (x) => { x.currentTarget.closest('.nt-gs').querySelector('.nt-gh')?.focus({ preventScroll: true }); setDraft((cur) => ({ ...cur, rows: {} })); };
  const save = async () => {
    if (!(await confirm('حفظ توجيه الإشعارات؟ يصل الملاك جميعًا بريد أمني بما تغير، ويُسجَّل الحفظ في سجل التدقيق.', { ok: 'احفظ القواعد' }))) return;
    setBusy(true); setErr('');
    const values = draftValue(draft);
    const r = await L('admin.settings-save', { group: 'notifications', values });
    setBusy(false);
    if (!r.success) { setErr(r.message); toast(r.message, 'error'); return; }
    toast(r.notice?.mailed ? `حُفظت القواعد، وأُرسل البريد الأمني إلى ${r.notice.mailed} من الملاك` : 'حُفظت القواعد');
    onSaved({ settings: values, saved: true });
  };
  const act = { type: 'button', onClick: save, children: 'احفظ القواعد' };
  const label = PRESETS[draft.preset].label;
  const all = eventsAr(EVENTS.length);
  const why = !d.owner ? <span data-owner-only>الحفظ للمالك وحده. ترى هنا ما يجري الآن.</span> : null;
  const side = <>
    <h2>الملخص اليومي</h2>
    <Hour big label="ساعة الملخص اليومي بتوقيت الرياض" value={draft.digest_hour} disabled={!canEdit} onChange={(h) => setDraft((cur) => ({ ...cur, digest_hour: h }))} />
    <p className="stg-m">كل يوم بتوقيت الرياض</p>
    <section className="stg-sec"><h2>القنوات</h2><Channels h={ops.data} failed={ops.failed} /></section>
    <div className="stg-sec">
      <details className="nt-how"><summary>كيف يعمل؟</summary>
        <p>الحرج بالبريد وSlack معًا، والمهم في Slack فورًا والبريد احتياطه إن لم يصل، والمعلوماتي في الملخص اليومي. وما كُتب بجواره «دائمًا» (الأمان والمال والحذف وطلبات التواصل) بريده لا يُطفأ، ويُضاف إليه Slack والملخص فقط. والحدث بلا أي قناة يبقى في السجل. رموز الدخول وبريد المشاركين لا يمر بهذا الجدول.</p>
        <p>الملخص اليومي سلسلة واحدة في Slack، ولا يُنشر فارغًا، وإن لم يصل فبريد واحد بدله. ورابط التنبيه إن ضُبط يُعد قناة Slack حين يصل، وبريد التنبيه يصله الحرج والمقفل دائمًا.</p>
        <p>الخط الأوضح في الرسم لنصف أحداث الدرجة فأكثر، والمتقطع تعديل لم يُحفظ. {flow.total == null ? 'ولم تصل الأعداد.' : `والأعداد من ${eventsAr(flow.total)} في سجل التنبيهات والإشعارات، وهي تقدير${state === 'ok' ? ' على فرض أن Slack يعمل' : ''}: فترات التهدئة تخفض الفعلي عنه.`}</p>
      </details>
      <Updated u={d.updated} at={dateTime} />
    </div>
  </>;
  return (
    <section aria-labelledby="nt-h" data-section="routing" data-rules>
      <RulesHead tab={tab} onTab={onTab} dirty={dirty} canEdit={canEdit} busy={busy} why={why} undo={() => { setDraft(base); setErr(''); }}
        say={dirty ? pendingAr(edits.length) : `التنبيهات على الإعداد «${label}»`}
        sub={dirty ? editsLine(edits) : `${all}، ${custom === 0 ? 'ولا معدّل بينها' : `منها ${custom === 1 ? 'واحد معدّل' : custom === 2 ? 'اثنان معدّلان' : countCustom(custom)} عنه`}`}
        save={act} fig={<Flow f={flow} cap={flowCap(d, flow, state)} />} />
      <Panel tab={tab} busy={busy}>
        <StagePage className="nt-pg" side={side} sideLabel="موعد الملخص والقنوات">
          {err && <p className="la-err" role="alert">{err}</p>}
          <NotReady ready={d.ready} text="مخزن الإعدادات لم يُرحَّل بعد، فيعمل «متوازن» ولا يُحفظ تعديل." />
          {d.legacy_payment_owner && !d.saved && <p className="nt-note is-warn">مفتاح «تنبيه الإدارة عند كل عملية دفع» القديم مفتوح، فتنبيه عملية الدفع واستردادها بالبريد مع Slack. عدّلهما هنا واحفظ ليحل المركز محله.</p>}
          {d.count_errors?.length > 0 && <p className="nt-note">تعذّرت قراءة بعض المصادر ({d.count_errors.join('، ')})، {flow.now ? 'فالأعداد في الرسم ناقصة' : 'فلا أعداد في الرسم'}.</p>}
          {d.capped && flow.now && <p className="nt-note">بلغ السجل سقف القراءة، فالأعداد الفعلية أكبر مما في الرسم.</p>}
          <Columns name="nt-preset" label="الإعداد الجاهز" note={DEFAULT_PRESET} value={draft.preset} disabled={!canEdit}
            options={Object.entries(PRESETS).map(([k, p]) => [k, p.label, PRESET_HINT[k]])} onChange={(k) => setDraft((cur) => ({ ...cur, preset: k }))} />
          <div className="nt-gs">
            <div className="nt-cap-row">
              <span>{canEdit && custom > 0 && <button type="button" className="stg-act" onClick={reset}>أعد المعدّل إلى «{label}»</button>}</span>
              {CHANNELS.map((c) => <span key={c} aria-hidden="true">{CHANNEL_SHORT[c]}</span>)}
            </div>
            {groups.map((g) => <Group key={g.key} g={g} open={open.has(g.key)} onOpen={() => flip(g.key)} canEdit={canEdit} onSet={setCell} />)}
          </div>
          {dirty && <SaveDock say={pendingAr(edits.length)} save={act} busy={busy} />}
        </StagePage>
      </Panel>
    </section>
  );
}
const countCustom = (n) => (`${n} ${unitAr(n, 'معدّلة', 'معدّلًا')}`);

const toRoute = (id) => navigate({ ctx: 'leaders', tab: 'mailcenter', id });

export default function NotifyRouting({ view = 'routing', onView = toRoute }) {
  const tab = ruleTab(view);
  const [d, setD] = useState(null);
  // قراءة بدأت قبل حفظ أحدث منها لا تعيد القديم فوقه
  const turn = useRef(0);
  const load = useCallback(async () => {
    turn.current += 1;
    const mine = turn.current;
    const r = await L('admin.notify-routing');
    if (mine === turn.current) setD(r);
  }, []);
  // ما حُفظ يصير المحفوظ فورًا، فلا يسأل تنبيه المغادرة عنه قبل أن تعود القراءة
  const onSaved = (patch) => { setD((cur) => ({ ...cur, ...patch })); load(); };
  useEffect(() => { load(); }, [load]);
  // لكل تبويب رأسه ومسودته، فيُركَّب من جديد عند التبديل: من بدّله بلوحة المفاتيح يبقى تركيزه على التبويب المفتوح
  const moved = useRef(false);
  const onTab = (k) => { moved.current = true; onView(k); };
  useEffect(() => {
    if (moved.current) document.getElementById(`nt-tab-${tab}`)?.focus({ preventScroll: true });
    moved.current = false;
  }, [tab]);
  const part = { routing: d?.settings, 'routing-people': d?.participant_alerts, 'routing-experts': d?.decision_queue }[tab];
  const got = d?.success && (tab === 'routing' ? !!PRESETS[part?.preset] && !!part.rows && Number.isInteger(part.digest_hour) : part?.values && typeof part.values === 'object');
  if (!got) {
    return (
      <section data-rules>
        <RulesHead tab={tab} onTab={onTab} loading={!d} say={d ? 'تعذّرت قراءة هذه القواعد' : 'لحظة، تُقرأ القواعد'} />
        <Panel tab={tab}><StagePage className="nt-pg">{d ? <LoadError message={d.success ? 'لم تصل هذه القواعد في الرد، وما حُفظ منها يعمل كما هو' : d.message} onRetry={() => { setD(null); load(); }} /> : <Spinner />}</StagePage></Panel>
      </section>
    );
  }
  const p = { tab, onTab, ready: !!d.ready, onSaved };
  if (tab === 'routing-people') return <ParticipantAlerts alerts={part} days={d.days} {...p} />;
  if (tab === 'routing-experts') return <DecisionQueueDefaults dq={part} owner={!!d.owner} {...p} />;
  return <AdminRules d={d} {...p} />;
}
