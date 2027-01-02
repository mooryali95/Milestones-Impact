// ════════════════════════════════════════════════════════════════
// ملف المشارك: المشهد والملخص (التصميم الذي اعتمده المالك 2026-12-24)
// ════════════════════════════════════════════════════════════════
// المشهد: الاسم وفعله، ومساره معينات (ممتلئ: تم، نصف: الآن، فارغ: لم يبدأ)، والتبويبات. والملخص: مبادرته وتغيّر قياسه، وبجانبهما
// حقائقه وآخر ما جرى له. كله من admin.participant، ومعه وثيقة المبادرة (admin.capstone) وتقرير الأثر (admin.impact) بمصدريهما
import React, { useEffect, useMemo, useState } from 'react';
import '../person-stage.css';
import { date, dateOnly, dayMonth, DIM, DIMS, L, LVL, trackOfPlacements } from '../leaders.js';
import { countAr, participantStatusAr, PROVISIONAL_MARK_AR, trackName, pointsAr } from '../../../supabase/functions/leaders-api/labels.js';
import { currentStages } from '../../../supabase/functions/leaders-api/journey-map.js';
import { journeyPhases } from '../../../supabase/functions/leaders-api/stage-move.js';
import { Stage } from '../Stage.jsx';
import QueueNav from '../QueueNav.jsx';
import { useUI } from '../ui.jsx';
import { FileFlags } from './PersonFile.jsx';
import { openDoc } from './Capstones.jsx';
import { seenAt, tabBadges, tabOf, TABS } from './PersonShell.jsx';
import { stageMeta, stageDoneOn } from './PersonJourney.jsx';

/** بدأ بمستوى مبدئي ولم تُقرأ إجابته بعد: قارئها لا يرى نتيجة القياس قبلها، وقد يكون هو فاتح الملف، فلا مستوى ولا مسار ولا درجة
 * خارج بطاقة المستوى (LevelCard)، وفيها تُعرض بطلبه */
export const resultHidden = (r) => !!r?.profile?.provisional && !!r?.level_proof?.hidden;

// ملاحظة المرحلة الحالية تحت اسمها: عند من هي الآن، وإلا موعد نهايتها
const isInitiative = (s) => s.key === 'project' || !!s.items?.some((x) => x.kind === 'capstone');
// الوثيقة المسلَّمة تنتظر الفريق: تُقال تحت مرحلة المبادرة وحدها، لا تحت مرحلة أخرى تسير الآن
const docHere = (r) => r.now?.waiting_on?.who === 'admin' && r.capstone?.status === 'submitted' && !!r.journey?.some(isInitiative);
function nowNote(r, stage) {
  const who = r.now?.waiting_on?.who;
  if (who === 'admin' && (!docHere(r) || stage.items?.some((x) => x.status === 'submitted'))) return 'عندك الآن';
  if (who === 'participant') return 'عند المشارك';
  return stage.window?.to ? `حتى ${dayMonth(stage.window.to)}` : 'الآن';
}

/** مسار المشارك مرحلةً مرحلة بترتيب رحلته (journeyPhases)، وما يسير معًا نشطًا حالي كله (currentStages). لا تاريخ لما لا يُعرف تاريخه */
export function personPath(r) {
  const journey = r?.journey || [];
  const now = currentStages(journey).stages;
  const keys = new Set(now.map((s) => s.key));
  return journeyPhases(journey).phases.flatMap((ph) => ph.stages).map((s) => {
    const st = keys.has(s.key) ? 'now' : s.status === 'done' ? 'done' : 'next';
    const at = st === 'done' ? stageDoneOn(s) : s.window?.from;
    return { key: s.key, title: s.title_ar, st, meta: stageMeta(s), note: st !== 'done' && docHere(r) && isInitiative(s) ? 'الوثيقة عندك' : st === 'now' ? nowNote(r, s) : at ? dayMonth(at) : '' };
  });
}

function Path({ path, onStage }) {
  if (!path.length) return null;
  // ما زاد على 11 مرحلة لا يتسع لأسمائه: تظهر الحالية وحدها كما على الهاتف، والبقية بأسمائها عند الوقوف عليها
  return (
    <ol className={`psn-path${path.length > 11 ? ' is-many' : ''}`} style={{ '--n': path.length }} aria-label="مسار الرحلة" data-testid="journey-path">
      {path.map((s, i) => (
        <li key={s.key} className={`is-${s.st}${i > path.length / 2 ? ' is-late-half' : ''}`} aria-current={s.st === 'now' ? 'step' : undefined}>
          <button type="button" onClick={() => onStage(s.key)} title={`${s.title}: ${s.meta}`} aria-label={`${i + 1}. ${s.title}: ${s.st === 'now' ? 'الحالية' : s.meta}`}>
            <i aria-hidden="true" /><span>{s.title}{s.note && <small>{s.note}</small>}</span>
          </button>
        </li>
      ))}
    </ol>
  );
}

// المسار باسمه الذي أرسله الخادم إن كان لهذا الرمز، وإلا بمستوياته. ورمزه تلميح وحده
const trackText = (r, key) => { const t = r.profile?.track; return `المسار: ${t?.key === key && t.title ? t.title : trackName(key).replaceAll(' · ', '، ')}`; };

const STG_NAV = Object.freeze({ nav: 'psn-q', at: 'psn-q-at', row: 'psn-q-row', btn: 'psn-q-btn', link: 'stg-back', muted: 'psn-q-out' });

export function PersonHead({ r, org, tab, onTab, onStage, primary, onPrimary, menu, canWrite, onPreview, pos, onBack, onNav, listLabel, onFollow }) {
  const p = r.participant;
  const cohort = r.program?.cohort;
  const track = resultHidden(r) ? null : trackOfPlacements(p.placements) || r.profile?.track?.key;
  const path = useMemo(() => personPath(r), [r]);
  const n = tabBadges(r);
  const verdict = r.now?.verdict;
  const place = [
    p.job_title && <span key="j">{p.job_title}</span>,
    org ? <a key="o" title="الجهة الراعية: افتح ملفها" href={`#/leaders/orgs/${encodeURIComponent(org.id)}`}>{org.short_name || org.name}</a> : p.organization_name && <span key="o">{p.organization_name}</span>,
    cohort?.id && <a key="c" href={`#/leaders/programs/${encodeURIComponent(cohort.id)}`}>{cohort.is_default ? 'الدفعة المفتوحة' : cohort.name}</a>,
  ].filter(Boolean);
  const act = primary && !primary.quiet && primary.tab !== tab;
  return (
    <Stage id="pf-name" className="psn" low brief={tab !== 'summary'} title="المشاركون" aria="pf"
      nav={<QueueNav pos={pos} onBack={onBack} onNav={onNav} skin={STG_NAV} outside="" backLabel={listLabel || 'المشاركون'} allLabel={listLabel || 'المشاركون'} />}
      links={<>
        {p.email && <a href={`mailto:${p.email}`} title={p.email} aria-label={`أرسل رسالة إلى ${p.email}`}>أرسل رسالة</a>}
        {onFollow && <button type="button" id="fu-open" onClick={onFollow}>موعد متابعة</button>}
        {canWrite && <button type="button" onClick={onPreview}>عاين بعين الخبير</button>}
        {menu}
      </>}
      say={p.full_name}
      sub={<>{place.map((x, i) => <React.Fragment key={x.key}>{i > 0 && '، '}{x}</React.Fragment>)}</>}
      more={<div className="psn-line">
        <span>{participantStatusAr({ status: p.status, level_provisional: r.profile?.provisional }) || p.status}</span>
        {track && <span title={track}>{trackText(r, track)}</span>}
        {p.is_test && <span className="is-warn" title="خارج النظرة العامة وأعداد الجهات ولوحتها والمالية وتقرير الأثر، وحساب عادي في كل ما سواها">حساب اختبار</span>}
        {!canWrite && <span>عرض فقط</span>}
        <FileFlags flags={r.flags} quiet />
        {['stuck', 'late'].includes(verdict?.state) && (
          <span className={verdict.state === 'stuck' ? 'is-late' : 'is-warn'} role="status" data-testid="now-verdict">{verdict.tab ? <button type="button" onClick={() => onTab(tabOf(verdict.tab))}>{verdict.text}</button> : verdict.text}</span>
        )}
      </div>}
      act={act && (primary.href ? <a className="stg-go" href={primary.href}>{primary.label}</a> : <button type="button" className="stg-go" onClick={onPrimary}>{primary.label}</button>)}
      act2={primary?.quiet && primary.tab !== tab && <button type="button" className="stg-go2" onClick={onPrimary}>{primary.label}</button>}
      fig={path.length > 0 && <Path path={path} onStage={onStage} />}
      tabs={TABS.map(([key, label]) => ({ key, label, n: n[key], hint: n[key] == null ? '' : key === 'log' ? `${n[key]} في ملفه` : n[key] === '!' ? 'بانتظار قرارك' : `${n[key]} بانتظارك` }))}
      on={tab} onTab={onTab} tabsLabel="أقسام ملف المشارك" />
  );
}

// ── الملخص ──
// قراءة هادئة: ما تعذّر منها يقول ذلك بزر إعادة، ولا يوقف بقية الملخص
function useRead(action, id) {
  const [d, setD] = useState(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    let live = true;
    setD(null);
    L(action, { participant_id: id }).then((x) => { if (live) setD(x || { success: false }); }).catch(() => { if (live) setD({ success: false }); });
    return () => { live = false; };
  }, [action, id, n]);
  return [d, () => setN((x) => x + 1)];
}
const Failed = ({ what, again }) => <p className="stg-m">تعذّرت قراءة {what}. <button type="button" className="stg-act" onClick={again}>أعد المحاولة</button></p>;
const Wait = () => <span className="sk psn-sk" aria-hidden="true" />;

function InitiativeLead({ id, onTab }) {
  const { toast } = useUI();
  const [d, again] = useRead('admin.capstone', id);
  const name = d?.success ? d.doc?.meta?.initiative : '';
  return (
    <section aria-labelledby="psn-cap-h" aria-busy={!d || undefined}>
      <h2 id="psn-cap-h">المبادرة</h2>
      {!d ? <Wait /> : !d.success ? (d.code === 'locked' ? <p className="stg-m">تُفتح وثيقة مبادرته حين تُفتح رحلته.</p> : <Failed what="المبادرة" again={again} />) : <>
        <p className="psn-lead">{name || 'لم يسمِّ مبادرته بعد'}</p>
        {d.doc?.summary && <p className="psn-text">{d.doc.summary}</p>}
        <p className="stg-line-acts">
          {name && <button type="button" className="stg-act" onClick={() => openDoc(d.doc, toast, 'working', null, undefined, d.pdf)}>اقرأ الوثيقة</button>}
          <button type="button" className={`stg-act${name ? ' quiet' : ''}`} onClick={() => onTab('initiative')}>فصولها وحالها</button>
        </p>
      </>}
    </section>
  );
}

/** أسطر التغيّر: من القياس القبلي إلى البعدي في كل بُعد. بلا بعدي: القياس الأول وحده، ولا تغيّر يُدّعى */
export function gainRows(impact, latest) {
  const dims = impact?.dimensions;
  if (dims?.length) {
    return { kind: 'change', rows: DIMS.map((k) => dims.find((x) => x.dimension === k)).filter((x) => x?.composite_pre != null && x?.composite_post != null)
      .map((x) => ({ key: x.dimension, from: Math.round(x.composite_pre), to: Math.round(x.composite_post) })) };
  }
  const rows = DIMS.map((k) => ({ key: k, to: latest?.assessment_results?.find((x) => x.dimension === k)?.evaluation?.composite })).filter((x) => x.to != null).map((x) => ({ ...x, to: Math.round(x.to) }));
  return { kind: rows.length ? 'first' : 'none', rows };
}

// once: تحت بطاقة المستوى وفيها درجات القياس الأول، فلا تُعاد. يبقى سطر واحد حتى يصل البعدي، ثم المقارنة كاملة
export function Gains({ id, latest, onTab = null, once = false }) {
  const [d, again] = useRead('admin.impact', id);
  const me = d?.success ? (d.list || []).find((x) => x.id === id) : null;
  const { kind, rows } = gainRows(me, latest);
  const change = kind === 'change';
  if (once && !change) {
    if (!d) return null;
    return (
      <div className="psn-once" data-testid="psn-once">
        {!d.success ? <Failed what="التغيّر في القياس" again={again} />
          : me?.comparable === false ? <p className="stg-m">القياسان غير قابلين للمقارنة{me.reason ? `: ${me.reason}` : ''}.</p>
            : <p className="stg-m">يظهر التغيّر هنا حين يصل القياس البعدي.</p>}
      </div>
    );
  }
  return (
    <section className="stg-sec" aria-labelledby="psn-gain-h" aria-busy={!d || undefined}>
      <h2 id="psn-gain-h">{!d || change ? 'التغيّر في القياس' : 'القياس المبدئي'}</h2>
      {!d ? <Wait /> : <>
        {!d.success && <Failed what="التغيّر في القياس" again={again} />}
        {rows.length > 0 ? (
          <ul className="psn-gains">{rows.map((x) => {
            const by = change ? x.to - x.from : null;
            return (
              <li key={x.key} className={by < 0 ? 'is-down' : undefined}>
                <span>{DIM[x.key]}</span>
                <b><bdi dir="ltr">{change ? `${by > 0 ? '+' : by < 0 ? '−' : ''}${Math.abs(by)}` : x.to}</bdi></b>
                <span className="psn-bar" aria-hidden="true"><i style={{ inlineSize: `${change ? Math.min(x.from, x.to) : x.to}%` }} />{change && <u style={{ inlineSize: `${Math.abs(by)}%` }} />}</span>
                <small>{change ? `من ${x.from} إلى ${x.to}` : 'من 100'}</small>
              </li>
            );
          })}</ul>
        ) : d.success && <p className="stg-m">لم يسلّم قياسًا بعد.</p>}
        {kind === 'first' && d.success && <p className="stg-note">يظهر التغيّر حين يسلّم القياس البعدي.</p>}
        {me?.comparable === false && <p className="stg-note">القياسان غير قابلين للمقارنة{me.reason ? `: ${me.reason}` : ''}.</p>}
        {onTab && rows.length > 0 && <button type="button" className="stg-act" onClick={() => onTab('measure')}>المستوى وتفصيل القياس</button>}
      </>}
    </section>
  );
}

/** حقائق العمود الجانبي: [مفتاح، اسم، قيمة، شرح، تبويبها، نبرة]. ما لا يُعرف لا سطر له، إلا ما يُفعل فيه شيء */
export function facts(r) {
  const p = r.participant;
  const now = r.now;
  const w = now?.waiting_on;
  // المستوى من ملفه (profile): admin.participant لا يحمل التسكين نفسه. ومن لم يُعتمد ولم تُفتح رحلته بمبدئي لا يُقال مستواه
  const known = r.profile?.approved || r.profile?.provisional;
  const lv = known ? [...new Set((r.profile.dimensions || []).map((x) => x.level).filter(Boolean))] : [];
  const track = known ? r.profile.track?.key : null;
  const mark = r.profile?.provisional ? ' (' + PROVISIONAL_MARK_AR + ')' : '';
  const expert = (r.expert_requests || []).find((x) => x.status === 'accepted' && x.expert)?.expert || (r.sessions || []).find((x) => x.expert)?.expert;
  const att = (r.attendance || []).length, book = (r.book || []).length, came = (r.sessions || []).filter((s) => s.status === 'attended').length;
  const journey = r.journey || [];
  const seen = seenAt(p);
  return [
    // ما ينتظر الإدارة يقوله الزر الذهبي وملاحظة المسار، فلا يُكرر هنا إلا لمن لا مسار له بعد
    (w?.who === 'participant' || (w?.who && !journey.length)) && ['waiting', 'بانتظار', w.text, w.since ? `منذ ${dayMonth(w.since)}` : '', tabOf(w.tab), w.who === 'admin' || now.verdict?.state === 'late' ? 'warn' : now.verdict?.state === 'stuck' ? 'late' : ''],
    now?.next?.at && ['next', 'التالي', now.next.text, dayMonth(now.next.at), tabOf(now.next.tab, true), ''],
    now?.stage?.week && ['week', 'أسبوع الدفعة', `${now.stage.week}${now.stage.of ? ` من ${now.stage.of}` : ''}`, '', null, ''],
    ['level', 'المستوى', resultHidden(r) ? 'يثبت من عمله' : track ? (lv.length === 1 ? LVL[lv[0]] : trackName(track)) + mark : 'لم يُعتمد بعد', '', 'measure', ''],
    ['expert', 'الخبير', expert || 'لم يُسند', '', 'sessions', ''],
    ['attendance', 'الحضور', att || came ? [att && countAr(att, 'ورشة واحدة', 'ورشتان', 'ورش', 'ورشة'), came && countAr(came, 'جلسة واحدة', 'جلستان', 'جلسات', 'جلسة')].filter(Boolean).join('، ') : 'لا حضور بعد', '', 'sessions', ''],
    ['book', 'كتاب القائد', book ? countAr(book, 'باب واحد', 'بابان', 'أبواب', 'بابًا') : 'لم يبدأ', r.points?.total ? pointsAr(r.points.total) : '', 'learning', ''],
    ['activity', 'آخر نشاط', now?.last_activity?.text || (seen ? date(seen) : 'لم يدخل بعد'), p.last_login_at && seen && date(p.last_login_at) !== date(seen) ? `آخر دخول ${date(p.last_login_at)}` : '', 'log', now?.last_activity?.tone || ''],
  ].filter(Boolean);
}

export function PersonSide({ r, onTab }) {
  const last = (r.timeline || []).slice(0, 3);
  return (
    <>
      <dl className="stg-dl psn-facts" data-testid="now-strip">
        {facts(r).map(([k, label, value, sub, tab, tone]) => (
          <div key={k} data-now={k} className={tone}>
            <dt>{label}</dt>
            <dd>{tab ? <button type="button" onClick={() => onTab(tab)} aria-label={`${label}: ${value}، افتح ${TABS.find(([t]) => t === tab)?.[1] || ''}`}>{value}</button> : value}{sub && <small>{sub}</small>}</dd>
          </div>
        ))}
      </dl>
      <section className="stg-sec" aria-labelledby="psn-last-h">
        <h2 id="psn-last-h">آخر ما جرى</h2>
        {last.length ? <ul className="stg-tl">{last.map((t, i) => <li key={`${t.at}-${i}`}><time dateTime={t.at} title={dateOnly(t.at)}>{dayMonth(t.at)}</time><span>{t.text}{t.detail && t.kind === 'event' && <small>{t.detail}</small>}</span></li>)}</ul> : <p className="stg-m">لا أحداث بعد.</p>}
        <button type="button" className="stg-act" onClick={() => onTab('log')}>السجل كاملًا</button>
      </section>
    </>
  );
}

const Folded = ({ onTab }) => (
  <section className="stg-sec" aria-labelledby="psn-gain-h" data-testid="psn-folded">
    <h2 id="psn-gain-h">القياس المبدئي</h2>
    <p className="stg-m">نتيجة قياسه مطوية حتى تُقرأ إجابته.</p>
    <button type="button" className="stg-act" onClick={() => onTab('measure')}>المستوى وتفصيل القياس</button>
  </section>
);

export function PersonSummary({ r, latest, onTab }) {
  const id = r.participant.id;
  return <><InitiativeLead id={id} onTab={onTab} />{resultHidden(r) ? <Folded onTab={onTab} /> : <Gains id={id} latest={latest} onTab={onTab} />}</>;
}
