// ════════════════════════════════════════════════════════════════
// صفحة المبادرة: المشهد وعموده الجانبي (التصميم الذي اعتمده المالك 2026-12-24)
// ════════════════════════════════════════════════════════════════
// المشهد: اسم المبادرة ولمن هي وعند من الآن، ومسارها معينات (ممتلئ: تم، نصف: الآن، فارغ: لم يبدأ)، وتبويباتها.
// والجانب: أرقامها، وما تغيّر منذ النسخة السابقة، وما يحتاج انتباهًا. كله من admin.capstone، واسم الخبير من صف القائمة نفسه.
import React from 'react';
import '../person-stage.css';
import '../cap-detail.css';
import { date, dayMonth } from '../leaders.js';
import { COMPLETENESS_AR, countAr, fmtPct, FULLY_COMPLETE_AR, METRIC_TIP_AR, READINESS_AR, READINESS_AT_SUBMIT_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { daysAr } from '../../../supabase/functions/leaders-api/journey.js';
import { docCompleteness, fullyComplete, readinessShown } from '../../../supabase/functions/leaders-api/doc-summary.js';
import { approvalLineAr } from '../../../supabase/functions/leaders-api/capstone-path.js';
import { CHANGE_STATE_AR } from '../../../supabase/functions/leaders-api/capstone-versions.js';
import { checkTarget, openDocAt } from '../../../shared/ui/doc-scroll.js';
import { waitedDays } from '../initiative-step.js';
import { Stage } from '../Stage.jsx';
import { DocLevelMeter } from '../ui.jsx';

export const CAP_TABS = Object.freeze([['decision', 'القرار'], ['chapters', 'الفصول'], ['checks', 'الفحوص'], ['versions', 'النسخ والسجل'], ['after', 'بعد الاعتماد']]);
export const CAP_NAV = Object.freeze({ nav: 'psn-q', at: 'psn-q-at', row: 'psn-q-row', btn: 'psn-q-btn', link: 'stg-back', muted: 'psn-q-out' });

const forDays = (at) => { const n = waitedDays(at); return n > 0 ? ` منذ ${n === 2 ? 'يومين' : daysAr(n)}` : ''; };

/** عند من المبادرة الآن، بكلمات قليلة. hot: تنتظر قرارًا من الفريق. row: صف القائمة، ومنه هل لها خبير يقرر */
export function capTurn(d, row = null) {
  const s = d?.decision_state;
  // قرار على الدرجة (تظلّم أو رأي ثانٍ) يسبق ما بعده، فلا يُقال «عند المشارك» وهي عند الإدارة
  if (d?.grade_wait) return { hot: true, grade: true, blocked: d.grade_same?.state === 'blocked', text: `${d.grade_wait.kind === 'appeal' ? 'التظلّم من درجتها' : 'رأيها الثاني'} ينتظر ${d.grade_same?.state === 'blocked' ? 'شخصًا آخر من الإدارة' : 'قرارك'}${forDays(d.grade_wait.at)}` };
  if (!s) return null;
  if (s.waiting_on === 'reviewer' || s.waiting_on === 'admin') {
    const what = s.stage === 'draft' ? 'بطاقتها تنتظر' : s.stage === 'approved' ? 'تحديثها ينتظر' : 'تنتظر';
    const expert = s.waiting_on === 'reviewer' && row?.reviewer?.state === 'assigned';
    return { hot: true, expert, text: `${what} ${expert ? 'قرار المراجع' : 'قرارك'}${forDays(s.since)}` };
  }
  if (s.waiting_on === 'participant') return { text: `عند المشارك${forDays(s.since)}` };
  if (s.waiting_on === 'sponsor') return { text: `عند الراعي${forDays(s.since)}` };
  return s.stage === 'approved' && s.since && !d.approval ? { text: `اعتُمدت ${date(s.since)}` } : null;
}

const SHORT_AR = { card: 'البطاقة', chapters: 'الفصول', submitted: 'التقديم', accepted: 'المراجعة', sponsor: 'الراعي', approved: 'الاعتماد' };
const STATE_AR = { done: 'تمت', current: 'الآن', todo: 'لم تبدأ' };

/** خطوات المشهد: خطوات الخادم (d.path) بأسمائها القصيرة وملاحظة تحت كل اسم، ثم التنفيذ بعد الاعتماد */
export function capPath(d, row = null) {
  const path = Array.isArray(d?.path) ? d.path : [];
  if (!path.length) return [];
  const s = d.decision_state;
  const turn = capTurn(d, row);
  const at = !turn ? '' : turn.hot ? (turn.expert ? 'عند المراجع' : turn.blocked ? 'عند شخص آخر من الإدارة' : 'عندك الآن') : s.waiting_on === 'sponsor' ? 'عند الراعي' : s.waiting_on === 'participant' ? 'عند المشارك' : '';
  const comp = docCompleteness(d.sections, { status: d.capstone?.status });
  const on = (x) => (x.at ? dayMonth(x.at) : '');
  const note = (x) => {
    if (x.key === 'chapters' && comp.total) return `${comp.done} من ${comp.total}`;
    if (x.state === 'done') return x.key === 'card' && x.at ? `اعتُمدت ${dayMonth(x.at)}` : on(x);
    if (x.state === 'current') return at;
    return x.key === 'approved' && s?.stage === 'submitted' ? 'بعد القرار' : '';
  };
  const approved = d.capstone?.status === 'approved';
  const run = d.doc?.tracking?.summary;
  return [
    ...path.map((x) => ({ key: x.key, title: SHORT_AR[x.key] || x.label, full: x.label, st: x.state === 'current' ? 'now' : x.state === 'done' ? 'done' : 'next', note: note(x) })),
    { key: 'run', title: 'التنفيذ', full: 'التنفيذ', st: approved ? 'now' : 'next', note: approved ? (run?.day ? `اليوم ${run.day}` : 'بدأ') : 'بعد الاعتماد', tab: true },
  ];
}

function Path({ path, open, onStep }) {
  // Escape من الخطوة المفتوحة يغلق لوحها والتركيز باقٍ عليها، كما من داخل اللوح نفسه
  const esc = (e) => { const s = e.key === 'Escape' && open && path.find((x) => x.key === open); if (s) { e.stopPropagation(); onStep(s); document.getElementById(`ist-step-${s.key}`)?.focus(); } };
  return (
    <ol className="psn-path" onKeyDown={esc} style={{ '--n': path.length }} aria-label="مسار المبادرة" data-testid="initiative-stepper">
      {path.map((s, i) => (
        <li key={s.key} className={`is-${s.st}${i > path.length / 2 ? ' is-late-half' : ''}`} aria-current={s.st === 'now' ? 'step' : undefined} data-step={s.key}>
          <button type="button" id={`ist-step-${s.key}`} onClick={() => onStep(s)} aria-expanded={s.tab ? undefined : open === s.key} aria-controls={!s.tab && open === s.key ? 'ist-panel' : undefined}
            aria-label={`${s.full}: ${STATE_AR[s.st === 'now' ? 'current' : s.st === 'done' ? 'done' : 'todo']}${s.note ? `، ${s.note}` : ''}`}>
            <i aria-hidden="true" /><span>{s.title}{s.note && <small>{s.note}</small>}</span>
          </button>
        </li>
      ))}
    </ol>
  );
}

/** @param {any} p */
export function CapHead({ d, row, name, nav, links, act, act2, tab, onTab, step, onStep, headRef }) {
  const m = d.doc.meta;
  const turn = capTurn(d, row);
  const path = capPath(d, row);
  const failed = (d.checks || []).filter((x) => !x.ok).length;
  const upd = d.capstone?.status === 'approved' && d.core_update?.sent;
  const n = { checks: failed ? { n: failed, hint: `${failed} لم تنجح` } : null, after: upd ? { n: 1, hint: 'تحديث ينتظر القرار' } : null };
  const place = [m.participant?.name, m.org?.name, m.scope_title, m.track?.title].filter(Boolean);
  return (
    <Stage id="cap-name" className="psn cpd" low title="المبادرات" aria="cap" nav={nav} links={links} act={act} act2={act2} headRef={headRef} say={name}
      sub={<>{place.join('، ')}{turn && <>{place.length > 0 && '، '}{turn.hot ? <em data-testid="cps-next">{turn.text}</em> : <span data-testid="cps-next">{turn.text}</span>}</>}</>}
      more={d.approval && <p className="psn-line" data-testid="cap-approval">{approvalLineAr(d.approval, d.approval.at ? date(d.approval.at) : '')}</p>}
      fig={path.length > 0 && <Path path={path} open={step} onStep={onStep} />}
      tabs={CAP_TABS.map(([key, label]) => ({ key, label, ...n[key] }))} on={tab} onTab={onTab} tabsLabel="أقسام المبادرة" />
  );
}

const Row = ({ k, id, title, children }) => <div data-testid={id} title={title}><dt>{k}</dt><dd>{children}</dd></div>;

/** العمود الجانبي في «القرار»: الأرقام، ثم ما تغيّر، ثم ما يحتاج انتباهًا. near: عدد الحقول القريبة من المثال المحلول */
export function CapSide({ d, reviewer, near = 0, onTab }) {
  const c = d.capstone || {};
  const comp = docCompleteness(d.sections, { status: c.status });
  const left = d.returns_left;
  const failed = (d.checks || []).filter((x) => !x.ok);
  const ch = c.status === 'submitted' ? d.changes?.chapters || [] : [];
  return (<>
    <dl className="stg-dl">
      {c.status === 'approved' && fullyComplete(c.status, comp) && <Row k="الوثيقة" id="cap-complete">{FULLY_COMPLETE_AR}</Row>}
      <Row k={READINESS_AR} id="cap-ready" title={METRIC_TIP_AR.readiness(d.ready_min)}>{fmtPct(d.readiness)}{!readinessShown(c.status) && <small>{READINESS_AT_SUBMIT_AR}</small>}</Row>
      {comp.total > 0 && <Row k={COMPLETENESS_AR} id="cap-completeness" title={METRIC_TIP_AR.completeness}>{comp.done} من {comp.total}</Row>}
      {d.doc?.review_levels?.level && <Row k="مستوى الوثيقة" title={METRIC_TIP_AR.level}><DocLevelMeter level={d.doc.review_levels.level} bare /></Row>}
      {reviewer && <Row k="المراجع" id="cap-reviewer">{reviewer}</Row>}
      {c.revisions > 0 && <Row k="مرات التحسين">{c.revisions}</Row>}
      {left && <Row k="الإعادة المتاحة" id="cap-returns-left">{left.left} من {left.max}</Row>}
      {c.score != null && <Row k="درجة المعيار">{c.score} من 100</Row>}
    </dl>
    {ch.length > 0 && (
      <section className="stg-sec" aria-labelledby="cap-new-h">
        <h2 id="cap-new-h">تغيّر منذ النسخة السابقة</h2>
        <ul className="cpd-new">{ch.slice(0, 4).map((x) => (
          <li key={x.key}><b>{x.title}</b><span>{x.fields?.length ? x.fields.slice(0, 2).map((f) => f.label).join('، ') + (x.fields.length > 2 ? ` و${countAr(x.fields.length - 2, 'حقل آخر', 'حقلان آخران', 'حقول أخرى', 'حقلًا آخر')}` : '') : CHANGE_STATE_AR[x.state]}</span></li>
        ))}</ul>
        <button type="button" className="stg-act" onClick={() => onTab('versions')}>{ch.length > 4 ? `كل التغييرات، ${ch.length} فصول` : 'اقرأ التغييرات'}</button>
      </section>
    )}
    {(failed.length > 0 || near > 0) && (
      <section className="stg-sec" aria-labelledby="cap-look-h">
        <h2 id="cap-look-h">يحتاج انتباهك</h2>
        <ul className="cpd-look">
          {failed.slice(0, 4).map((x) => { const t = checkTarget(x.key, d.sections); return <li key={x.key}><button type="button" className="stg-late" data-testid="look-jump" onClick={() => (t ? openDocAt(t) : onTab('checks'))}>{x.title}</button></li>; })}
          {near > 0 && <li><button type="button" className="stg-late" onClick={() => onTab('checks')}>{countAr(near, 'جواب واحد قريب', 'جوابان قريبان', 'أجوبة قريبة', 'جوابًا قريبًا')} من المثال المحلول</button></li>}
        </ul>
        {failed.length > 4 && <button type="button" className="stg-act" onClick={() => onTab('checks')}>كل الفحوص</button>}
      </section>
    )}
  </>);
}
