// ════════════════════════════════════════════════════════════════
// لوحات لوحة الجهة المرسومة: موقع كل دفعة على مراحلها، والأثر قبل وبعد، وسطور المبادرات
// ════════════════════════════════════════════════════════════════
// تعرض ولا تحسب: الأعداد من journey_maps وimpact وoutcomes كما أرسلها الخادم (org-board.js)
import { askDay, askLine, ORG_ASK_AR } from '../../../supabase/functions/leaders-api/org-ask.js';
import React, { useEffect, useState } from 'react';
import { at, boardOf, DONE, spanOf } from '../org-board.js';
import { RowLink } from '../step.jsx';
import { DIM_AR, fmtNum, fmtPct, ORG_STUCK_REASON_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { ORG_VIEW_AR as V } from '../../../supabase/functions/leaders-api/org-view-text.js';

const B = V.board, F = V.brief;
const SHOWN = 24;
const NARROW = '(max-width: 760px)';
export const Dm = ({ tone = '' }) => <i className={`od${tone ? ` is-${tone}` : ''}`} aria-hidden="true" />;

/** عرض الهاتف في لوحة الجهة: به وحده يتبدل ترتيب «نظرة عامة» وشكل لوحة المراحل */
export function useNarrow() {
  const get = () => typeof matchMedia === 'function' && matchMedia(NARROW).matches;
  const [on, setOn] = useState(get);
  useEffect(() => {
    if (typeof matchMedia !== 'function') return undefined;
    const m = matchMedia(NARROW), f = () => setOn(m.matches);
    m.addEventListener?.('change', f);
    return () => m.removeEventListener?.('change', f);
  }, []);
  return on;
}

const say = (p) => [p.name, p.stuck && ORG_STUCK_REASON_AR[p.stuck.reason], p.stuck && V.since(p.stuck.days)].filter(Boolean).join('، ');
function Cell({ c, onPerson }) {
  const shown = c.people.slice(0, SHOWN);
  const plain = Math.max(0, Math.min(SHOWN - shown.length, c.n - c.people.length));
  const rest = c.n - shown.length - plain;
  return (
    <div className="ob-dots">
      {/* العدد لقارئ الشاشة مرة، والمعيّنات رسمه. ومن له اسم وإذن يفتح رحلته */}
      <span className="sr-only">{c.n ? B.cell(c.n) : '0'}</span>
      {shown.map((p) => (onPerson
        ? <button key={p.id} type="button" className="ob-p" aria-label={say(p)} title={say(p)} onClick={() => onPerson(p.id)}><Dm tone={p.stuck ? 'bad' : ''} /></button>
        : <span key={p.id} className="ob-p" title={say(p)}><Dm tone={p.stuck ? 'bad' : ''} /></span>))}
      {Array.from({ length: plain }, (_, i) => <span key={i} className="ob-p"><Dm tone={c.key === DONE ? 'done' : ''} /></span>)}
      {rest > 0 && <small>{B.more(rest)}</small>}
      {c.now && <small className="ob-now">{B.now}</small>}
    </div>
  );
}

/** «المطلوب من جهتك»: أين البرنامج من تقويم الدفعة، وسؤاله، واليوم الحي القادم، وطلب واحد. بلا اسم ولا عدد (org-ask.js).
 *  failed: دفعة معروضة تعذّرت قراءة المطلوب لها، فيُقال ذلك وتُعاد قراءته ولا يختفي القسم كأن لا شيء مطلوب */
export function OrgAsks({ asks, failed = false, onRetry = null }) {
  const [busy, setBusy] = useState(false);
  if (!asks?.length && !failed) return null;
  const retry = async () => { setBusy(true); try { await onRetry(); } finally { setBusy(false); } };
  return (
    <section className="card ob-ask" aria-labelledby="ob-ask-h" data-testid="org-ask">
      <h2 id="ob-ask-h" className="op-h">{ORG_ASK_AR.title}</h2>
      {asks.map((a) => (
        <div key={a.cohort_id}>
          {asks.length > 1 && <p className="small muted">{a.cohort}</p>}
          <p className="ob-ask-need"><b>{a.need}</b></p>
          <p className="small">{askLine(a)}{a.ask ? ` ${a.ask}` : ''}{a.day && !a.need.includes(askDay(a.day)) ? <span className="muted"> {ORG_ASK_AR.day} القادم {askDay(a.day)}.</span> : null}</p>
        </div>
      ))}
      {failed && <div data-testid="org-ask-failed">
        <p role="alert">{asks.length ? ORG_ASK_AR.failedRest : ORG_ASK_AR.failed}</p>
        {onRetry && <button type="button" className="btn ghost sm op-lk" disabled={busy} onClick={retry}>{busy ? ORG_ASK_AR.trying : ORG_ASK_AR.retry}</button>}
      </div>}
    </section>
  );
}

const filled = (t) => {
  const on = t.cols.map((c) => c.n > 0);
  return on.includes(true) ? { ...t, cols: t.cols.filter((_, i) => on[i]), rows: t.rows.map((r) => ({ ...r, cells: r.cells.filter((_, i) => on[i]) })) } : t;
};
/** لوحة المراحل. حتى أربع مراحل: دفعة في كل سطر. وأكثر منها (أو على الهاتف): مرحلة في كل سطر لكل دفعة، فلا تضيق الأعمدة
 *  @param {{ d: any, stuck: Map<string, any>, cohort?: string|null, onPerson?: ((id: string) => void)|null, children?: any }} p */
export function StageBoard({ d, stuck, cohort = null, onPerson = null, children = null }) {
  const narrow = useNarrow();
  const all = boardOf(d, stuck, cohort);
  if (!all.length) return children;
  // الهاتف: مرحلة لا أحد فيها من أي دفعة لا تُرسم، وتبقى بموعدها في «تفاصيل المراحل ومواعيدها»
  const tables = narrow ? all.map(filled) : all;
  const any = tables.some((t) => t.rows.some((r) => r.cells.some((c) => c.people.some((p) => p.stuck))));
  const open = narrow ? null : onPerson;
  return (
    <section className="ob" aria-labelledby="ob-h" data-testid="org-board">
      <header className="ov-hd"><h2 id="ob-h" className="op-h" tabIndex={-1}>{B.title}</h2>
        <p className="ob-key" aria-hidden="true"><span><Dm />{B.moving}</span>{any && <span><Dm tone="bad" />{B.stuck}</span>}{(!narrow || tables.some((t) => t.cols.some((c) => c.key === DONE))) && <span><Dm tone="done" />{B.done}</span>}</p></header>
      {tables.map((t) => (t.cols.length <= (narrow ? 4 : 5) ? (
        <table key={t.key} className="ob-t" style={{ '--cols': t.cols.length }}>
          <caption className="sr-only">{B.title}</caption>
          <thead><tr><td />{t.cols.map((c) => <th key={c.key} scope="col">{c.title}<b>{c.n}</b></th>)}</tr></thead>
          <tbody>{t.rows.map((r) => (
            <tr key={r.id} data-cohort={r.id}><th scope="row">{r.name}<small>{B.cell(r.members)}</small></th>
              {r.cells.map((c) => <td key={c.key} data-stage={c.key} className={c.now ? 'is-now' : undefined}><Cell c={c} onPerson={open} /></td>)}</tr>
          ))}</tbody>
        </table>
      ) : t.rows.map((r) => (
        <table key={`${t.key}|${r.id}`} className="ob-t is-list" data-cohort={r.id}>
          <caption>{r.name}<small>{B.cell(r.members)}</small></caption>
          <tbody>{r.cells.map((c) => (
            <tr key={c.key} className={c.now ? 'is-now' : undefined}><th scope="row">{c.title}</th><td data-stage={c.key} className="ob-n" aria-hidden="true">{c.n}</td><td><Cell c={c} onPerson={open} /></td></tr>
          ))}</tbody>
        </table>
      ))))}
      {/* شجرة واحدة للعرضين، فتدوير الجهاز لا يغلق ما فُتح ولا يعيد الدفعة المختارة */}
      {children && <div className={narrow ? 'stp ov-lines' : undefined}><details className={narrow ? 'stp-row' : 'ob-full'} data-row="maps" data-testid="org-board-full">
        <summary>{narrow ? <h2 className="stp-rt">{B.full}</h2> : B.full}</summary><div className={narrow ? 'stp-body' : undefined}>{children}</div></details></div>}
    </section>
  );
}

const DIMS = [['milestone', 'Milestone'], ['impact', 'Impact'], ['leadership', 'Leadership']];
const signed = (x) => (x == null ? '·' : x > 0 ? `+${x}` : `${x}`);
/** قبل وبعد لكل إطار على مقياس واحد. full: بالقيمتين وعدد من تحسن تحسنًا موثوقًا */
export function BeforeAfter({ cohort, full = false, label = undefined }) {
  const rows = DIMS.map(([k, en]) => ({ k, en, ...(cohort?.[k] || {}) })).filter((r) => cohort?.[r.k]);
  const s = spanOf(rows);
  if (!rows.length) return null;
  return (
    <ul className={`oba${full ? ' is-full' : ''}`} aria-label={label}>{rows.map((r) => (
      <li key={r.k} data-dim={r.k}>
        <span className="oba-n">{DIM_AR[r.k]}{full && <small>{F.reliable(r.reliable_up ?? 0, r.n ?? 0)}</small>}</span>
        <div className="oba-ax" aria-hidden="true">{s && r.pre != null && r.post != null && <>
          <u style={{ insetInlineStart: `${Math.min(at(r.pre, s), at(r.post, s))}%`, width: `${Math.abs(at(r.post, s) - at(r.pre, s))}%` }} />
          <s style={{ insetInlineStart: `${at(r.pre, s)}%` }} /><s className="is-post" style={{ insetInlineStart: `${at(r.post, s)}%` }} />
          {full && <><em style={{ insetInlineStart: `${at(r.pre, s)}%` }}>{r.pre}</em><em className="is-post" style={{ insetInlineStart: `${at(r.post, s)}%` }}>{r.post}</em></>}
        </>}</div>
        <span className="sr-only">{F.before} {r.pre ?? '·'}، {F.after} {r.post ?? '·'}</span>
        <b className={r.diff < 0 ? 'oba-d is-down' : 'oba-d'}><bdi dir="ltr">{signed(r.diff)}</bdi></b>
      </li>
    ))}</ul>
  );
}
export const BeforeAfterKey = () => <p className="ob-key" aria-hidden="true"><span><Dm tone="open" />{F.before}</span><span><Dm />{F.after}</span></p>;

/** موجز الأثر في «نظرة عامة»: يظهر حين يُعرض الأثر كاملًا في عرضه، بلا كتم */
const impactShown = (im) => !!im?.cohort && !im.suppressed && im.counts?.paired > 0;
export function ImpactBrief({ im, href, onOpen }) {
  if (!impactShown(im)) return null;
  return (
    <section aria-labelledby="ov-im-h" data-testid="org-brief-impact">
      <header className="ov-hd"><h2 id="ov-im-h" className="op-h">{F.impact}</h2><a className="link" href={href} onClick={onOpen}>{F.impactMore}</a></header>
      <BeforeAfter cohort={im.cohort} />
      <p className="small muted">{F.impactNote(im.counts.paired)}</p>
    </section>
  );
}

/** موجز المبادرات: ما ينتظر المراجعة وما تأخر، وكلفة المعتمد، وتحقق المنافع */
export function InitiativesBrief({ list, outcomes, href, onOpen }) {
  if (!list?.length) return null;
  const review = list.filter((x) => x.waiting), late = review.filter((x) => x.waiting.over).length;
  const cost = list.filter((x) => x.status === 'approved').reduce((a, x) => a + (x.cost || 0), 0);
  return (
    <section aria-labelledby="ov-in-h" data-testid="org-brief-initiatives">
      <header className="ov-hd"><h2 id="ov-in-h" className="op-h">{F.initiatives}</h2><a className="link" href={href} onClick={onOpen}>{F.all}</a></header>
      <dl className="ov-ls">
        <div><dt>{F.review}</dt><dd>{review.length}{late > 0 && <small className="op-bad">{late === review.length ? F.late : `${late} ${F.late}`}</small>}</dd></div>
        <div><dt>{F.cost}</dt><dd>{cost ? `${fmtNum(Math.round(cost))} ${F.sar}` : '·'}</dd></div>
        <div><dt>{F.benefits}</dt><dd>{outcomes?.realization != null ? fmtPct(outcomes.realization) : <small className="muted">{F.none}</small>}</dd></div>
      </dl>
    </section>
  );
}

/** الهاتف: الأثر والمبادرات سطران يفتحان عرضيهما، ولكل منهما قيمته بالكلام. وما لا يُعرض أثره لا سطر له.
 *  scoped: دفعة مختارة، والأثر محسوب للجهة كلها، فلا قيمة تُقرأ كأنها للدفعة */
export function BriefLines({ im, scoped = false, list, impact, initiatives, children = null }) {
  const rows = impactShown(im) ? DIMS.filter(([k]) => im.cohort[k]?.diff != null).map(([k]) => ({ name: DIM_AR[k], diff: im.cohort[k].diff })) : [];
  const review = (list || []).filter((x) => x.waiting), late = review.filter((x) => x.waiting.over).length;
  return (
    <div className="stp ov-lines" data-testid="org-lines">
      {impactShown(im) && <RowLink title={F.impact} value={scoped ? null : F.impactSay(rows)} onClick={impact.onOpen} data-testid="org-line-impact" />}
      {list?.length > 0 && <RowLink title={F.initiatives} value={late ? F.lateSay(late) : review.length ? F.reviewSay(review.length) : F.totalSay(list.length)} onClick={initiatives.onOpen} data-testid="org-line-initiatives" />}
      {children}
    </div>
  );
}
