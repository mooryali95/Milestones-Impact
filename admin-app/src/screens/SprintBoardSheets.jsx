// نوافذ لوحة السبرنتات: «انقل»، و«أضف»، ومن يتلقى السبرنت، و«راجع وانشر». كلها لوحة وسطى على الحاسوب ودرج سفلي على الهاتف،
// والتركيز محبوس فيها ويعود إلى ما فتحها (useModalFocus)، وEsc يغلقها. لا حساب هنا: كله من sprint-board.js
import React, { useEffect, useState } from 'react';
import { L } from '../leaders.js';
import { LoadError, Spinner, useEscape } from '../ui.jsx';
import { SPRINT_DIM_AR } from '../../../supabase/functions/leaders-api/sprint.js';
import { countAr, TRACK_COUNT } from '../../../supabase/functions/leaders-api/labels.js';
import { diffHas, rulesRows } from './ProgramDiff.jsx';
import { homeOf, levelAr, libraryOf, PARTS, refusal, sprintName, titleOf, TRACK_KEYS, tracksAr, trackOf, unitCount, unitPlural } from '../sprint-board.js';

export function Sheet({ title, lead = null, onClose, children, foot = null, wide = false, testid }) {
  useEscape(onClose);
  return (
    <div className="mid-ov sb-ov" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`sb-sheet${wide ? ' wide' : ''}`} role="dialog" aria-modal="true" aria-labelledby="sb-sheet-h" data-testid={testid}>
        <header><h3 id="sb-sheet-h">{title}</h3><button type="button" className="sb-x" aria-label="إغلاق" onClick={onClose}>×</button></header>
        {lead && <p className="sb-lead">{lead}</p>}
        <div className="sb-sheet-body">{children}</div>
        {foot && <footer>{foot}</footer>}
      </div>
    </div>
  );
}

/** وجهات العنصر كلها، وما لا يُقبل يُقال سببه تحته ويبقى زره مفتوحًا لأن نقره يعرض الحل */
export function MoveSheet({ d, ctx, an, what, onMove, onNudge, onClose }) {
  const home = homeOf(d, what);
  const inside = home && what.type !== 'stack';
  return (
    <Sheet title={`انقل «${titleOf(d, ctx, what)}»`} onClose={onClose} testid="sb-move">
      <div className="sb-opts">
        {d.sprints.map((s, i) => {
          const here = s.uid === home;
          const no = here ? null : refusal(d, ctx, an, what, s.uid).no;
          return (
            <button key={s.uid} type="button" className="sb-opt" disabled={here} aria-current={here || undefined} onClick={() => { onClose(); onMove(what, s.uid); }}>
              <span>{i + 1}. {sprintName(d, i)}</span>{here && <small>هنا الآن</small>}{no && <small className="why">{no}</small>}
            </button>
          );
        })}
        {what.type !== 'part' && (
          <button type="button" className="sb-opt" disabled={!home} aria-current={!home || undefined} onClick={() => { onClose(); onMove(what, null); }}>
            <span>المكتبة</span><small>{home ? 'خارج البرنامج، ويعود متى شئت' : 'هنا الآن'}</small>
          </button>
        )}
      </div>
      {inside && (
        <div className="sb-row sb-nudge">
          <button type="button" className="btn-sm ghost" onClick={() => onNudge(what, -1)}>قدّمه في مكانه</button>
          <button type="button" className="btn-sm ghost" onClick={() => onNudge(what, 1)}>أخّره في مكانه</button>
        </div>
      )}
    </Sheet>
  );
}

/** أسماء بلا تكرار: المكرر مرة وعدده، «جلسات التوجيه (2)» */
export function countedAr(list) {
  const m = new Map();
  for (const t of list) m.set(t, (m.get(t) || 0) + 1);
  return [...m].map(([t, n]) => (n > 1 ? `${t} (${n})` : t)).join('، ');
}

const TYPE_AR = [['reads', 'أبواب الكتاب'], ['docs', 'فصول الوثيقة والنماذج'], ['labs', 'أدوات المختبر'], ['gone', 'أُخرج من البرنامج']];
/** المكتبة: مكونات جديدة، وما لم يوضع بعد. تبقى مفتوحة فيُضاف أكثر من عنصر */
export function AddSheet({ d, ctx, uid, onAdd, onClose }) {
  const [q, setQ] = useState('');
  const [last, setLast] = useState([]);   // ما أُضيف منذ فُتحت: اللوحة خلفها مغطاة فلا تُرى الإضافة
  const lib = libraryOf(d, ctx);
  const hit = (t) => !q.trim() || String(t).includes(q.trim());
  const i = d.sprints.findIndex((s) => s.uid === uid);
  const groups = TYPE_AR.map(([k, t]) => [t, lib[k].filter((x) => hit(x.title))]).filter(([, l]) => l.length);
  const parts = PARTS.filter((p) => hit(p.title));
  const add = (x, title) => { onAdd(x, uid); setLast((l) => [...l, title]); };
  return (
    <Sheet title={`أضف إلى «${sprintName(d, i)}»`} onClose={onClose} testid="sb-add" foot={<><button type="button" className="btn-sm primary" onClick={onClose}>تم</button><span className="sb-added" role="status">{last.length > 0 && `أُضيف: ${countedAr(last)}`}</span></>}>
      <input type="search" className="sb-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث" aria-label="ابحث في المكتبة" />
      {parts.length > 0 && <section><h4>مكوّن جديد</h4><div className="sb-parts">{parts.map((p) => <button key={p.kind} type="button" className="sb-part" onClick={() => add({ type: 'part', key: p.kind }, p.title)}>{p.title}</button>)}</div></section>}
      {groups.map(([t, list]) => (
        <section key={t}><h4>{t} <small>{list.length}</small></h4>
          <div className="sb-parts">{list.map((x) => <button key={x.uid} type="button" className="sb-part" onClick={() => add(x, x.title)}>{x.title}{x.dim && <small>{SPRINT_DIM_AR[x.dim]}</small>}</button>)}</div>
        </section>
      ))}
      {!parts.length && !groups.length && <p className="la-muted">لا شيء بهذا الاسم. قد يكون موضوعًا في البرنامج أصلًا.</p>}
    </Sheet>
  );
}

const DIMS = Object.entries(SPRINT_DIM_AR);
const trackAr = (k) => DIMS.map(([, t], j) => `${t} ${levelAr(Number(k[j * 2 + 1]) - 1)}`).join('، ');
/** من يتلقى السبرنت: بالحساب، أو للجميع، أو مسارات تُختار بمستوياتها أو واحدًا واحدًا */
export function WhoSheet({ d, an, uid, onSet, onClose }) {
  const i = d.sprints.findIndex((s) => s.uid === uid);
  const [mode, setMode] = useState(d.settings.auto ? 'auto' : an.fors[i] ? 'pick' : 'all');
  const [list, setList] = useState(() => an.fors[i] || TRACK_KEYS);
  const has = new Set(list);
  const toggle = (keys) => setList(keys.every((k) => has.has(k)) ? list.filter((k) => !keys.includes(k)) : [...new Set([...list, ...keys])]);
  const save = () => { onClose(); onSet(uid, mode === 'auto' ? 'auto' : mode === 'all' ? null : list); };
  const radio = (v, t, help) => (
    <label className={`sb-opt${mode === v ? ' on' : ''}`}><input type="radio" name="sb-who" checked={mode === v} onChange={() => setMode(v)} /><span>{t}</span><small className="why">{help}</small></label>
  );
  return (
    <Sheet wide title={`من يتلقى «${sprintName(d, i)}»`} onClose={onClose} testid="sb-who"
      foot={<><button type="button" className="btn-sm primary" disabled={mode === 'pick' && !list.length} onClick={save}>اعتمد</button>{mode === 'pick' && <span className="la-muted" role="status">{list.length ? `${tracksAr(list.length)} من ${TRACK_COUNT}` : 'اختر مسارًا واحدًا على الأقل'}</span>}</>}>
      <div className="sb-opts">
        {radio('auto', 'تلقائي بالساعات', 'من تطول وثيقته يأخذ عددًا أكبر، ولا يتجاوز أحد سقف الساعات. يسري على البرنامج كله.')}
        {radio('all', 'للجميع', `المسارات الـ${TRACK_COUNT} كلها.`)}
        {radio('pick', 'مسارات بعينها', 'ومن لا يتلقاه ينضم محتواه المشترك إلى ما قبله.')}
      </div>
      {mode === 'pick' && (
        <>
          <div className="sb-levels">{DIMS.map(([dim, t], j) => (
            <div key={dim} role="group" aria-label={t}><b>{t}</b>{[0, 1, 2].map((l) => {
              const keys = TRACK_KEYS.filter((k) => Number(k[j * 2 + 1]) === l + 1);
              const n = keys.filter((k) => has.has(k)).length;
              return <button key={l} type="button" className="sb-chip" aria-pressed={n === 9 ? 'true' : n ? 'mixed' : 'false'} onClick={() => toggle(keys)}>{levelAr(l)}</button>;
            })}</div>
          ))}</div>
          <div className="sb-cube">{[0, 1, 2].map((l) => (
            <div key={l}><b>القيادة {levelAr(l)}</b>
              <div className="sb-cube-g" role="group" aria-label={`القيادة ${levelAr(l)}`}>{[0, 1, 2].flatMap((m) => [0, 1, 2].map((x) => {
                const k = trackOf([m, x, l]);
                return <button key={k} type="button" aria-pressed={has.has(k)} aria-label={trackAr(k)} title={trackAr(k)} onClick={() => toggle([k])}>{levelAr(m)[0]}·{levelAr(x)[0]}</button>;
              }))}</div>
            </div>
          ))}</div>
          <p className="la-muted sb-hint">في كل خانة: المشاريع ثم الأثر. {[0, 1, 2].map((l) => `${levelAr(l)[0]} ${levelAr(l)}`).join('، ')}.</p>
        </>
      )}
    </Sheet>
  );
}

export function Spread({ an, unit }) {
  const max = Math.max(...an.spread.map(([, n]) => n));
  return (
    <dl className="sb-spread">{an.spread.map(([n, k]) => (
      <div key={n}><dt>{unitCount(n, unit)}</dt><dd><i style={{ inlineSize: `${(k / max) * 100}%` }} /></dd><dd>{tracksAr(k)}</dd></div>
    ))}</dl>
  );
}

/** الفرق بلغة اللوحة: السبرنتات أولًا، ثم المحتوى بلا تكرار، وما طال يُطوى. وما سواها من المراحل يتغير ترتيبه بتغير العدد،
 * فيُقال في سطر وحده ولا يُخفى */
export function SprintDiff({ diff, board, unit }) {
  const mine = new Set(board.stages.filter((s) => s.rules?.sprint).map((s) => s.key));
  const names = (l) => (l || []).map((x) => x.title || x.code || x.key);
  const st = (k, sprint) => names((diff.stages?.[k] || []).filter((x) => mine.has(x.key) === sprint));
  const many = unitPlural(unit);
  const rows = [[`${many} أُضيفت`, st('added', true)], [`${many} حُذفت`, st('removed', true)], [`${many} تغيّرت`, st('changed', true)],
    ['محتوى أُضيف', names(diff.added)], ['محتوى خرج', names(diff.removed)], ['محتوى انتقل أو تغيّر', names(diff.changed)],
    ['مراحل أخرى أُضيفت', st('added', false)], ['مراحل أخرى أُوقفت', st('removed', false)], ['مراحل أخرى تغيّر ترتيبها أو إعدادها', st('changed', false)],
    ...rulesRows(diff).map(([t, l]) => [t, names(l)])].filter(([, l]) => l.length);
  if (!rows.length) return <p className="la-muted">لا فرق في المحتوى ولا المراحل ولا المعالم ولا قواعد التقييم.</p>;
  return <ul className="la-diff">{rows.map(([t, l]) => <li key={t}>{l.length > 8 ? <details><summary><b>{t}:</b> {l.length}</summary>{countedAr(l)}</details> : <><b>{t}:</b> {countedAr(l)}</>}</li>)}</ul>;
}

/** ما يفعله النشر بكل دفعة قبل الضغط: من تنتقل إلى النسخة الجديدة، ومن تبقى على نسختها ولماذا */
function PublishEffect({ fx }) {
  if (!fx) return <section><h4>أثره على الدفعات</h4><Spinner /></section>;
  if (!fx.success) return <section><h4>أثره على الدفعات</h4><p className="la-muted">تعذّر حساب الأثر الآن. لا يضيع تقدم أحد، وما فيه خلاف يبقى على نسخته حتى تراجعه.</p></section>;
  const list = [...(fx.cohorts || [])].sort((a, b) => Number(a.upgrades) - Number(b.upgrades));
  if (!list.length) return null;
  return (
    <section data-testid="sb-effect">
      <h4>أثره على الدفعات</h4>
      <ul className="sb-effect">
        {list.map((c) => (
          <li key={c.id} className={c.upgrades ? 'go' : 'stay'}>
            <b>{c.name}</b><span>{c.upgrades ? 'تنتقل إلى النسخة الجديدة' : 'تبقى على نسختها'}</span>
            {c.reason && <small>{c.reason}</small>}
          </li>
        ))}
      </ul>
      <p className="la-muted">لا يضيع تقدم أحد في الحالتين.</p>
    </section>
  );
}

/** «راجع وانشر»: الفرق عن آخر نسخة (admin.program) وعدد كل مسار، ثم النسخة نفسها (admin.program-version) */
export function PublishSheet({ pid, board, d, an, onDone, onClose, onCohort }) {
  const [r, setR] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(null);
  // أثر النشر على كل دفعة من حساب الترقية نفسه على الخادم. تعذّره يُقال ولا يمنع النشر، فقاعدة النشر هي نفسها
  const [fx, setFx] = useState(null);
  const [again, setAgain] = useState(0);
  useEffect(() => {
    let on = true;
    L('admin.program', { id: pid }).then((x) => on && setR(x));
    L('admin.program-effect', { id: pid }).then((x) => on && setFx(x || { success: false }));
    return () => { on = false; };
  }, [pid, again]);
  const next = (r?.latest?.number || 0) + 1;
  const same = !!r?.latest && r.success && !!r.unsaved && !diffHas(r.unsaved) && !r.capstone_unsaved;
  const publish = async () => {
    setBusy(true); setError('');
    const x = await L('admin.program-version', { id: pid, label: `النسخة ${next}` });
    setBusy(false);
    if (!x.success) { setError(x.message || 'تعذّر النشر'); return; }
    setDone(x); onDone(x);
  };
  const running = (board.cohorts || []).filter((c) => c.status !== 'closed').length;
  const warns = an.issues.filter((x) => x.level !== 'error');
  const go = <button type="button" className="btn-sm primary" onClick={onCohort}>أنشئ دفعة</button>;
  return (
    <Sheet wide title={done ? 'نُشر البرنامج' : 'راجع وانشر'} onClose={onClose} testid="sb-publish"
      foot={done || same ? <>{go}<button type="button" className="btn-sm ghost" onClick={onClose}>تم</button></>
        : <button type="button" className="btn-sm primary" disabled={!r?.success || busy} onClick={publish}>{busy ? 'ينشر…' : `انشر النسخة ${next}`}</button>}>
      {!r ? <Spinner /> : !r.success ? <LoadError message={r.message} onRetry={() => { setR(null); setAgain((n) => n + 1); }} /> : done ? (
        <p role="status">النسخة {done.version?.number ?? next} جاهزة للدفعات. {done.upgraded?.length ? `رُقّيت تلقائيًا: ${done.upgraded.map((n) => `«${n}»`).join('، ')}.` : ''} {done.held?.length ? `باقية على نسختها: ${done.held.map((x) => `«${x.name}» (${x.reason})`).join('، ')}.` : ''}</p>
      ) : (
        <>
          {same ? <p className="sb-good" role="status">البرنامج منشور كما هو (النسخة {r.latest.number})، ولا تعديل بعده.</p>
            : r.latest ? <section><h4>ما تغيّر منذ النسخة {r.latest.number}</h4><SprintDiff diff={r.unsaved || {}} board={board} unit={d.settings.unit} /></section>
              : <p>هذه النسخة الأولى من «{board.program.name}».</p>}
          <section><h4>كم يتلقى كل مسار</h4><Spread an={an} unit={d.settings.unit} /></section>
          {warns.length > 0 && <section><h4>للانتباه</h4><ul className="la-diff">{warns.map((x, i) => <li key={i}>{x.msg}</li>)}</ul></section>}
          {running > 0 && !same && <PublishEffect fx={fx} />}
          {error && <div className="la-err" role="alert">{error}</div>}
        </>
      )}
    </Sheet>
  );
}
