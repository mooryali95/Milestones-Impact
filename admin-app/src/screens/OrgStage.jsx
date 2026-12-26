// ════════════════════════════════════════════════════════════════
// الجهات: مشهد القائمة وأسطرها، ومشهد ملف الجهة (بلغة الصفحات التي اعتمدها المالك 2026-12-24)
// ════════════════════════════════════════════════════════════════
// كل جهة سطر يجيب أربعة أسئلة: من هي، وكم شُغل من مقاعدها، وأين وصل مشاركوها، وما ينتظرك منها. والأرقام كلها من
// ملخص الخادم نفسه (org-sponsor-view.js وorg-hub.js)، فلا عدّ ثانٍ هنا.
import React from 'react';
import '../orgs.css';
import { date, domainsOf, FUNNEL, inviteUrl, L, orgColor } from '../leaders.js';
import { countAr, participantsAr, PROVISIONAL_STATUS_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { Stage } from '../Stage.jsx';
import { NUMBER_DEFS, seatsUsedOf } from '../org-hub.js';
import { barPct } from '../ui.jsx';
import { closedSeatsText, contractNote, decideRequestsLink, orgAlert, registerParts, requestsHref, seatsHint, waitingOf } from '../org-sponsor-view.js';
import { MoreMenu } from './PersonShell.jsx';

const joinAr = (parts) => parts.filter(Boolean).map((p, i) => <React.Fragment key={i}>{i > 0 && '، '}{p}</React.Fragment>);
const orgsAr = (n) => countAr(n, 'جهة واحدة', 'جهتان', 'جهات', 'جهة');
export const approveHref = (id) => `#/leaders/participants?org=${encodeURIComponent(id)}&status=pending_approval`;

/** القمع أعمدةً: كل مرحلة عمود طوله من المسجلين، ورقمها فوقه واسمها تحته. المقام مكتوب في التسمية لا مضمر في الطول */
export const FUNNEL_UNIT = 'من المسجلين';
export function Funnel({ f, big }) {
  const top = f.registered || 0;
  return (
    <ol className={`og-steps${big ? ' is-big' : ''}`} aria-label="أين وصل مشاركوها">
      {FUNNEL.map(([k, l]) => {
        const n = f[k] || 0;
        return (
          <li key={k}><div role="meter" aria-label={`${l} ${FUNNEL_UNIT}: ${n} من ${top}`} aria-valuemin={0} aria-valuemax={Math.max(1, top)} aria-valuenow={Math.min(n, top)}
            aria-valuetext={`${n} من ${top} مسجلًا`} title={k === 'registered' ? NUMBER_DEFS.registered : k === 'approved' ? NUMBER_DEFS.approved : undefined}>
            <i aria-hidden="true"><s style={{ height: `${barPct(n, top)}%` }} /></i><b>{n}</b><span>{l}</span>
          </div></li>
        );
      })}
    </ol>
  );
}

/** المقاعد: المشغول منها (seats_used) على شريط بطول العقد، وتحته حال العقد وما لا يُمنح من باقيها نصًا ظاهرًا (زر السطر يغطيه فلا يظهر
 * تلميح). وبلا مقاعد في العقد يُقال ذلك */
export function Seats({ org, members }) {
  const used = seatsUsedOf(org, members);
  const note = contractNote(org?.sponsor), closed = closedSeatsText(org), hint = seatsHint(org?.sponsor);
  const over = org?.seats && used > org.seats;
  return (
    <div className="og-seats">
      {org?.seats ? (<>
        <span className={`og-bar${used >= org.seats ? ' is-full' : ''}`} role="meter" aria-label={`المقاعد المشغولة: ${used} من ${org.seats}`} aria-valuemin={0} aria-valuemax={org.seats} aria-valuenow={Math.min(used, org.seats)}
          aria-valuetext={`${used} من ${org.seats} مقعدًا`}><i style={{ width: `${barPct(used, org.seats)}%` }} /></span>
        <p title={NUMBER_DEFS.seats}><b>{used}</b> من {countAr(org.seats, 'مقعد واحد', 'مقعدين', 'مقاعد', 'مقعدًا')}{over && <span className="stg-late">، فوقها {used - org.seats}</span>}</p>
      </>) : <p>بلا حد مقاعد في العقد</p>}
      {note && <p className="stg-late">{note}{closed ? `، ${closed}` : ''}</p>}
      {hint && <p>{hint}</p>}
    </div>
  );
}

// ── القائمة ──
export const ORG_PRESETS = [
  { key: 'waiting', label: 'تنتظرك', test: (o) => waitingOf(o).n > 0 },
  { key: 'sponsor-pending', label: 'رعاية معلّقة', test: (o) => waitingOf(o).sponsorship > 0 },
  { key: 'no-coord', label: 'مسؤولها لم يدخل', test: (o) => o.status !== 'inactive' && ['none', 'contact', 'invited', 'lapsed'].includes(o.access?.state) },
  { key: 'quiet', label: 'بلا نشاط', test: (o) => o.stats.total > 0 && !o.stats.active_week },
  { key: 'full', label: 'اكتملت مقاعدها', test: (o) => o.seats && seatsUsedOf(o, o.stats.total) >= o.seats },
  { key: 'empty', label: 'بلا مشاركين', test: (o) => !o.stats.total },
  { key: 'off', label: 'موقوفة', test: (o) => o.status === 'inactive' },
];
export const NONE_TAB = 'none';
export const ALL_TAB = 'all';

/** التبويبات: الكل، ثم من بلا جهة، ثم ما فيه أحد من العروض. والمختار يبقى ولو فرغ */
// brief (الهاتف): «الكل، بلا جهة، تنتظرك» والمختار، والبقية في «تصفية»
export function orgTabs({ total, counts, unassigned, on, brief = false }) {
  return [
    { key: ALL_TAB, label: 'الكل', n: total },
    ...(unassigned || on === NONE_TAB ? [{ key: NONE_TAB, label: 'بلا جهة', n: unassigned }] : []),
    ...ORG_PRESETS.filter((p) => on === p.key || (counts[p.key] && (!brief || p.key === 'waiting'))).map((p) => ({ key: p.key, label: p.label, n: counts[p.key] || 0 })),
  ];
}

/** الفعل الذهبي واحد: ما ينتظر قرارك أولًا، ثم من بقي بلا جهة، ثم جهة جديدة */
export function OrgsHead({ list, un, counts, tabs, on, onTab, onAdd }) {
  // الجملة عن الجهات العاملة، فأعدادها منها وحدها لا من الموقوفة
  const working = list.filter((o) => o.status !== 'inactive'), live = working.length;
  const inOrgs = working.reduce((a, o) => a + o.stats.total, 0);
  const seats = working.reduce((a, o) => a + (o.seats || 0), 0);
  const filled = working.reduce((a, o) => a + (o.seats ? seatsUsedOf(o, o.stats.total) : 0), 0);
  const link = (text, key) => <button type="button" className="stg-in-link is-late" onClick={() => onTab(key)}>{text}</button>;
  const lines = [
    seats > 0 && <span title={NUMBER_DEFS.seats}>شُغل {filled} من {countAr(seats, 'مقعد واحد', 'مقعدين', 'مقاعد', 'مقعدًا')} في عقودها</span>,
    counts.waiting > 0 && link(countAr(counts.waiting, 'جهة واحدة تنتظر قرارك', 'جهتان تنتظران قرارك', 'جهات تنتظر قرارك', 'جهة تنتظر قرارك'), 'waiting'),
    un.total > 0 && link(countAr(un.total, 'مشارك واحد بلا جهة', 'مشاركان بلا جهة', 'مشاركين بلا جهة', 'مشاركًا بلا جهة'), NONE_TAB),
  ].filter(Boolean);
  const act = counts.waiting > 0 && on !== 'waiting' ? ['راجع ما ينتظرك', () => onTab('waiting')]
    : onAdd && un.total > 0 && on !== NONE_TAB ? ['اربط من بلا جهة', () => onTab(NONE_TAB)]
      : onAdd && !counts.waiting ? ['+ جهة جديدة', onAdd] : null;
  const say = !live ? 'لا جهة تعمل الآن' : `${orgsAr(live)} ${live === 1 ? 'تعمل' : live === 2 ? 'تعملان' : 'تعمل'}، ${inOrgs ? `فيها ${participantsAr(inOrgs)}` : 'بلا مشاركين بعد'}`;
  return (
    <Stage low title="الجهات" className="ogs" aria="orgs" say={<span title={NUMBER_DEFS.registered}>{say}</span>} sub={lines.length > 0 ? joinAr(lines) : null}
      links={onAdd && act?.[1] !== onAdd ? <button type="button" onClick={onAdd}>+ جهة جديدة</button> : null}
      act={act && <button type="button" className="stg-go" onClick={act[1]}>{act[0]}</button>}
      tabs={tabs} on={on} onTab={onTab} tabsLabel="عروض الجهات" />
  );
}

// حالة مسؤول الجهة في سطرها (orgAccessState في الخادم): ما لم يدخل، تظهر حاله وما يُفعل
const ACCESS = {
  none: 'بلا مسؤول',
  contact: 'مسؤولها بلا حساب، لم تصله دعوة',
  invited: 'دُعي مسؤولها ولم يدخل بعد',
  lapsed: 'حساب مسؤولها موقوف أو منتهٍ',
};
function AccessLine({ o, canWrite, onEdit, toast }) {
  const a = o.access;
  if (!a || a.state === 'active' || o.status === 'inactive') return null;
  const resend = async () => {
    const r = await L('admin.coordinator-invite', { organization_id: o.id, id: a.id });
    toast(r.success ? `أُعيدت الدعوة إلى ${a.email}` : r.message, !r.success && 'error');
  };
  const [text, run] = a.state === 'invited' ? ['أعد الدعوة', resend] : [a.state === 'contact' ? 'فعّل حسابه وادعه' : 'أضف مسؤولًا', () => onEdit(o)];
  return (
    <p className="og-access">{ACCESS[a.state]}{a.state === 'invited' && a.invited_at ? ` (${date(a.invited_at)})` : ''}
      {canWrite && <button type="button" className="stg-act" aria-label={`${text}: ${o.name}`} onClick={run}>{text}</button>}</p>
  );
}

function Waiting({ o }) {
  const w = waitingOf(o), req = decideRequestsLink(o), s = o.stats;
  return (
    <div className="og-wait" title={w.text || undefined}>
      {w.approvals > 0 && <a className="stg-act" href={approveHref(o.id)}>{countAr(w.approvals, 'مسار ينتظر اعتمادك', 'مساران ينتظران اعتمادك', 'مسارات تنتظر اعتمادك', 'مسارًا ينتظر اعتمادك')}</a>}
      {req && <a className="stg-act" href={req.href}>{req.label}</a>}
      {!w.n && <p>لا شيء ينتظرك</p>}
      <p>{s.active_week ? countAr(s.active_week, 'مشارك نشط هذا الأسبوع', 'نشط مشاركان هذا الأسبوع', 'نشطوا هذا الأسبوع', 'نشطوا هذا الأسبوع') : s.total ? 'بلا نشاط هذا الأسبوع' : ''}</p>
    </div>
  );
}

export function OrgRows({ rows, canWrite, phoneUi, onOpen, onEdit, copy, toast }) {
  return (
    <>
      <div className="og-cap" aria-hidden="true"><span>الجهة</span><span>مقاعدها</span><ol>{FUNNEL.map(([k, l]) => <li key={k}>{l}</li>)}</ol><span>عندك</span></div>
      <ul className="stg-rows og-rows" role="list" aria-label="الجهات">
        {rows.map((o) => {
          const extra = (registerParts(o)?.parts || []).filter((x) => !['inside', 'pending'].includes(x.key));
          return (
            <li key={o.id} data-org={o.id} className={o.status === 'inactive' ? 'is-off' : undefined} style={{ '--org': orgColor(o) }}>
              <div className="stg-n og-name">
                <button type="button" className="stg-open og-open" aria-label={`${o.name}: لوحة الجهة`} onClick={() => onOpen(o.id)}>{o.name}</button>
                {(o.sector || o.status === 'inactive') && <small>{[o.sector, o.status === 'inactive' && 'موقوفة'].filter(Boolean).join('، ')}</small>}
                <AccessLine o={o} canWrite={canWrite} onEdit={onEdit} toast={toast} />
              </div>
              <div className="og-hold">
                <Seats org={o} members={o.stats.total} />
                {extra.length > 0 && <p className="og-extra">{joinAr(extra.map((x) => <a key={x.key} href={x.href}>{x.n} {x.label}</a>))}</p>}
              </div>
              <Funnel f={o.stats} />
              <Waiting o={o} />
              <div className="og-more">
                {phoneUi && canWrite && <button type="button" className="stg-act og-edit" aria-label={`تحرير جهة «${o.name}»`} onClick={() => onEdit(o)}>تحرير</button>}
                <MoreMenu label={`إجراءات: جهة «${o.name}»`} items={[
                  { label: 'نسخ رابط الدعوة', run: () => copy(inviteUrl(o), 'نُسخ رابط الدعوة') },
                  !phoneUi && canWrite && { label: 'تحرير', run: () => onEdit(o) },
                ]} />
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}

// ── ملف الجهة ──
/** سطر «سجّل»: كيف يجتمع عدد المسجلين، وكل جزء يفتح تبويب الرعاية مصفّى بفئته. onPick: في صفحة الجهة نفسها لا تُعاد
 * الصفحة بتغيّر العنوان، فتفتحه هي (والنقر لنافذة أخرى يبقى للرابط) */
export function RegisterLine({ o, onPick }) {
  const r = registerParts(o);
  if (!r || !r.parts.length) return null;
  const go = (key) => (e) => {
    if (!onPick || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    onPick(key);
  };
  return (
    <p className="og-register" title={NUMBER_DEFS.registered}>{r.total} مسجلًا: {r.parts.map((x, i) => (
      <React.Fragment key={x.key}>{i ? ' · ' : ''}<a href={x.href} onClick={go(x.key)}>{x.n} {x.label}</a></React.Fragment>
    ))}</p>
  );
}

/** تنبيه رأس الجهة (سجل الرعاية): العقد غير سارٍ أو المقاعد ممتلئة أو رعاية معلّقة، ومعه رابط طلباتها مصفّاة بالجهة */
export function OrgAlert({ o, s, bare }) {
  const a = orgAlert(s);
  if (!a) return null;
  return <p className="og-alert" role="status"><span className="stg-late">{a.text}</span>{a.requests && !bare && <> <a className="stg-go2" href={alertHref(o, a)}>{alertText(a)}</a></>}</p>;
}
const alertHref = (o, a) => `${requestsHref(o.id)}${a.settle ? '&pick=1' : ''}`;
const alertText = (a) => (a.settle ? 'ثبّت المعلقين' : 'راجع طلبات الرعاية');

export function OrgHead({ o, summary, fn, members, seatsUsed, links, tabs, on, onTab, onBack, onPart }) {
  const isNone = o.id === 'none';
  const a = orgAlert(summary);
  const act = a?.requests ? [alertText(a), alertHref(o, a)] : fn.pending_approval > 0 && !isNone ? ['اعتمد المسارات المنتظرة', approveHref(o.id)] : null;
  const rest = [
    fn.pending_approval > 0 && countAr(fn.pending_approval, 'مسار واحد بانتظار الاعتماد', 'مساران بانتظار الاعتماد', 'مسارات بانتظار الاعتماد', 'مسارًا بانتظار الاعتماد'),
    fn.provisional > 0 && `${fn.provisional} ${PROVISIONAL_STATUS_AR}`,
    fn.withdrawn > 0 && `${fn.withdrawn} منسحب أو موقوف`,
  ].filter(Boolean);
  const who = [o.sector, o.contact_name, o.contact_email && <a key="m" href={`mailto:${o.contact_email}`} dir="ltr">{o.contact_email}</a>, o.status === 'inactive' && <span key="s" className="stg-late">موقوفة</span>,
    'companion_allowed' in o && !isNone && <span key="c" className="og-companion">المرافق: {o.companion_allowed === false ? 'غير مسموح' : 'مسموح'}</span>];
  return (
    <Stage title="الجهات" className="ogf" aria="org" brief={!!tabs && on !== tabs[0].key} back={{ label: 'كل الجهات', onClick: onBack }} links={links}
      say={isNone ? (members ? `${participantsAr(members)} بلا جهة` : 'لا أحد بلا جهة') : o.name} sub={isNone ? 'حدّدهم في القائمة وانقلهم إلى جهتهم' : joinAr(who)}
      more={<>
        {!isNone && <Seats org={{ ...o, sponsor: undefined, seats_used: seatsUsed }} members={members} />}
        {!isNone && seatsHint(summary) && <p className="og-hint">{seatsHint(summary)}</p>}
        <OrgAlert o={o} s={summary} bare />
      </>}
      act={act && <a className="stg-go" href={act[1]}>{act[0]}</a>}
      fig={<><Funnel f={fn} big />{(rest.length > 0 || !isNone) && <div className="og-under">{rest.length > 0 && <p>{joinAr(rest)}</p>}{!isNone && <RegisterLine o={{ ...o, sponsor: summary }} onPick={onPart} />}</div>}</>}
      tabs={tabs} on={on} onTab={onTab} tabsLabel="أقسام صفحة الجهة" />
  );
}

/** رابط الدعوة وحملاته ومواقع الجهة، في العمود الجانبي */
export function InviteBox({ o, canWrite, copy, campaign, setCampaign, onCampaign }) {
  const sites = domainsOf(o);
  return (
    <section aria-labelledby="og-inv">
      <h2 id="og-inv">رابط الدعوة</h2>
      <p className="og-url" dir="ltr">{inviteUrl(o)}</p>
      <button type="button" className="stg-act" onClick={() => copy(inviteUrl(o), 'نُسخ رابط الدعوة')}>انسخ الرابط</button>
      <p className="stg-m">من يسجّل به يُنسب إلى الجهة، ويبقى انتسابه محفوظًا 30 يومًا حتى يسجّل.</p>
      <div className="stg-sec">
        <h2>رابط لحملة</h2>
        <form className="og-camp" onSubmit={(e) => { e.preventDefault(); onCampaign(); }}>
          <input dir="ltr" aria-label="اسم الحملة" placeholder="whatsapp, email…" maxLength={40} value={campaign} onChange={(e) => setCampaign(e.target.value)} />
          <button className="stg-act">نسخ رابط الحملة</button>
        </form>
      </div>
      <div className="stg-sec">
        <h2>مواقعها</h2>
        {sites.length ? <ul className="og-sites">{sites.map((x) => <li key={x} dir="ltr">{x}</li>)}</ul>
          : <p className="stg-m">لا مواقع مرتبطة{canWrite ? '. أضف موقعها من «تحرير» ليُنسب زواره إليها' : ''}</p>}
      </div>
    </section>
  );
}
