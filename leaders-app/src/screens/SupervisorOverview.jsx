// ════════════════════════════════════════════════════════════════
// «الإشراف» في بوابة الخبير (المراحل S1 إلى S3، قرار المالك 2026-12-21): صفحة المشرف العام وحده
// ════════════════════════════════════════════════════════════════
// بترتيبها: ما ينتظر بلا محكّم، ثم المراجعون وما عندهم و«ذكّره»، ثم البنود: يحبس المشارك، للقراءة، للعلم. من يحمل كل بند
// من سلّم الملكية (ownership.js). تُطلب مرة (xp.overview)، والتصفية وما يخرج بقرار يُحسبان هنا بلا طلب (overviewRefine).
// كل بند يُفتح بمحتواه أولًا (SupervisorDecision)، وقراره يُرسل بنافذة التراجع القائمة، ونتيجته على صفه في مكانه.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { xpCall } from '../api.js';
import UndoToast from '../../../shared/ui/UndoToast.jsx';
import { createUndoSend, flushOnLeave, UNDO_MS } from '../../../shared/ui/undo-send.js';
import { dateTimeAr } from '../../../supabase/functions/leaders-api/capstone.js';
import { COUNT_KINDS } from '../../../supabase/functions/leaders-api/expert-counts.js';
import { ITEM_KIND_AR, XP_COUNTS_AR, XP_SUP_AR as T } from '../../../supabase/functions/leaders-api/labels.js';
import { OVERVIEW_KINDS, overviewRefine, remindOpen, waitingAr } from '../../../supabase/functions/leaders-api/supervisor-view.js';
import Scope from '../Scope.jsx';
import { Skel } from '../ui.jsx';
import { RowMsg, SegRadio } from './ExpertPortal.jsx';
import SupervisorDecision, { holderText } from './SupervisorDecision.jsx';
import { PhoneRow, PlainRow } from './PhoneRow.jsx';
import { openFolds } from '../step.jsx';
import { usePhone } from '../xp-sheet.js';
import { XP_SUP_PHONE_AR as P } from '../xp-people-text.js';

const CAP = 10;
const GONE_MS = 6000;
const BLANK = Object.freeze({ cohort: '', org: '', judge: '', kind: '' });
const GROUPS = ['blocking', 'reading', 'fyi'];
const UNDO_KIND = { approve: 'accept', return: 'return', read: 'read', reassign: 'reassign' };
export const itemKey = (x) => `${x.kind}:${x.id}`;
const DEFS = { blocking: () => XP_COUNTS_AR.blockingDef(COUNT_KINDS.model_gate.sla, COUNT_KINDS.capstone.sla), reading: () => XP_COUNTS_AR.readingDef, fyi: () => XP_COUNTS_AR.fyiDef };

function Row({ x, st, me, onOpen, onUndo, onNow }) {
  const key = itemKey(x);
  if (st?.state === 'done' || st?.state === 'sending') return <li className="xs-row is-said" data-xs-row={key} data-testid="xs-row"><p className="small" role="status" data-testid="xs-result"><b><bdi>{x.participant}</bdi></b> · {st.state === 'done' ? T.done[st.action] : T.sending}</p></li>;
  if (st?.state === 'wait') return <li className="xs-row is-said" data-xs-row={key} data-testid="xs-row"><p className="small"><b><bdi>{x.participant}</bdi></b> · {x.kind_ar}</p><UndoToast kind={UNDO_KIND[st.action]} left={st.left} onUndo={() => onUndo(key)} onNow={onNow} /></li>;
  return (
    <li className="xs-row" data-xs-row={key} data-testid="xs-row">
      <div className="xs-main">
        <span><b><bdi>{x.participant}</bdi></b> <small className="muted">{x.kind_ar}{x.sub && x.sub !== x.kind_ar ? ` · ${x.sub}` : ''}</small></span>
        <Scope x={x} was={x.org} />
        <small className="muted">{[holderText(x, me), x.waiting_ar ? T.waits(x.waiting_ar) : null].filter(Boolean).join(' · ')}</small>
      </div>
      {x.late > 0 && <span className="chip warn" data-testid="xs-late">{x.late_ar}</span>}
      <button type="button" className="btn ghost sm" aria-label={T.openFor(x.kind_ar, x.participant)} onClick={() => onOpen(key)} data-testid="xs-open">{T.open}</button>
      <RowMsg m={st?.text ? { text: st.text, err: st.state === 'err' } : null} testid="xs-row-msg" />
    </li>
  );
}

function List({ items, rows, label, ...on }) {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, CAP);
  return (
    <>
      <ul className="plain xs-items" aria-label={label}>{shown.map((x) => <Row key={itemKey(x)} x={x} st={rows[itemKey(x)]} {...on} />)}</ul>
      {items.length > shown.length && <button type="button" className="btn ghost sm" onClick={() => setAll(true)} data-testid="xs-more">{T.showAll(items.length)}</button>}
    </>
  );
}

// «ذكّره» ونتيجته في صف المراجع: لا يُعرض إلا لمن عنده متأخر، ويُعطَّل بسببه إن ذُكّر خلال يوم
function Remind({ j, st, onRemind }) {
  const at = st?.at || j.reminded_at;
  const open = remindOpen(at);
  return (
    <span className="xs-remind">
      {j.remind > 0 && open && <button type="button" className="btn ghost sm" disabled={st?.busy} onClick={() => onRemind(j)} aria-label={`${T.remind}: ${j.name}`} title={T.remindOnce} data-testid="xs-remind">{st?.busy ? T.reminding : T.remind}</button>}
      {at && <small className="muted" role={st?.at ? 'status' : undefined} data-testid="xs-reminded">{st?.at ? `${T.reminded} ` : ''}{T.remindedAt(dateTimeAr(at))}</small>}
      {st?.err && <small className="xs-err" role="alert">{st.err}</small>}
    </span>
  );
}

function Judges({ list, me, picked, onPick, reminds, onRemind }) {
  return (
    <section className="card stack" aria-labelledby="xs-judges" data-testid="xs-judges">
      <h2 className="as-h3" id="xs-judges">{T.judges}</h2>
      <table className="xs-table">
        <thead><tr>{Object.entries(T.cols).map(([k, l]) => <th key={k} scope="col">{l}</th>)}</tr></thead>
        <tbody>
          {list.map((j) => {
            const mine = j.id === me;
            const name = mine ? T.you : j.name || T.unnamed;
            return (
              <tr key={j.id} className={picked === j.id ? 'on' : ''} data-testid="xs-judge">
                <th scope="row"><button type="button" className="link" aria-pressed={picked === j.id} aria-label={T.filterBy(name)} onClick={() => onPick(picked === j.id ? '' : j.id)}><bdi>{name}</bdi></button></th>
                <td data-l={T.cols.open}>{j.pending}</td>
                <td data-l={T.cols.overdue} className={j.late ? 'bad' : ''}>{j.late}</td>
                <td data-l={T.cols.oldest}>{j.pending ? waitingAr(j.oldest_days) : T.noItems}</td>
                <td data-l={T.cols.load}>{T.loadAr(j.participants)}</td>
                <td className="xs-td-remind">{mine ? null : <Remind j={j} st={reminds[j.id]} onRemind={onRemind} />}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

// المراجعون على الهاتف: سطر لكل مراجع بما عنده، و«ذكّره» آخر سطر من تأخر، ومن لا بند عنده مطوي
function JudgeRows({ list, me, picked, onPick, reminds, onRemind }) {
  const line = (j) => {
    const mine = j.id === me;
    const name = mine ? T.you : j.name || T.unnamed;
    return (
      <li key={j.id} className={`xs-row${picked === j.id ? ' on' : ''}`} data-testid="xs-judge">
        <div className="xs-main">
          <button type="button" className="xs-who" aria-pressed={picked === j.id} aria-label={T.filterBy(name)} onClick={() => onPick(picked === j.id ? '' : j.id)}><b><bdi>{name}</bdi></b></button>
          <small className="muted">{P.judge(j, j.pending ? waitingAr(j.oldest_days) : '', mine)}{j.late > 0 && <>، <b className="bad">{P.late(j.late)}</b></>}</small>
        </div>
        {!mine && <Remind j={j} st={reminds[j.id]} onRemind={onRemind} />}
      </li>
    );
  };
  const free = list.filter((j) => !j.pending && !j.reading && !reminds[j.id]);
  return (
    <section className="card stack" aria-labelledby="xs-judges" data-testid="xs-judges">
      <h2 className="as-h3" id="xs-judges">{T.judges}</h2>
      <ul className="plain xs-items">{list.filter((j) => !free.includes(j)).map(line)}</ul>
      {free.length > 0 && <PlainRow id="free" title={P.free} value={free.length}><ul className="plain xs-items">{free.map(line)}</ul></PlainRow>}
    </section>
  );
}

export default function SupervisorOverview({ openKey = null, onOpen, onClose, onDecision, onFile, onLost }) {
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [f, setF] = useState(BLANK);
  // rows: حال كل صف قُرّر فيه { state: wait|sending|done|err, action, left, text }، وgone ما خرج من القائمة
  const [rows, setRows] = useState({});
  const [gone, setGone] = useState(() => new Set());
  const [reminds, setReminds] = useState({});
  const pending = useRef(null);
  const live = useRef(true);
  // ما لم يُحفظ بعد مغادرة الصفحة يُقال في الشاشة التي انتقل إليها (onLost)، فلا صف هنا يحمله
  const lost = useRef(onLost);
  lost.current = onLost;
  const timers = useRef([]);
  const head = useRef(null);
  const phone = usePhone();
  // تحديث القائمة يبقيها معروضة حتى يصل الجديد، وتعذّره لا يمسحها
  const load = useCallback(async () => {
    setErr('');
    const r = await xpCall('xp.overview');
    if (!live.current) return;
    if (r?.success) { setD(r); setGone(new Set()); setRows((m) => Object.fromEntries(Object.entries(m).filter(([, v]) => v.state === 'wait' || v.state === 'sending'))); } else setErr(r?.message || T.busy);
  }, []);
  useEffect(() => { live.current = true; load(); return () => { live.current = false; }; }, [load]);
  // مغادرة الشاشة أو الصفحة تُرسل القرار المعلّق (undo-send.js)
  useEffect(() => { const off = flushOnLeave(window, () => pending.current); return () => { off(); pending.current?.flush?.(); timers.current.forEach(clearTimeout); }; }, []);
  useEffect(() => { head.current?.focus({ preventScroll: true }); }, []);

  const doneKeys = useMemo(() => new Set([...gone, ...Object.keys(rows).filter((k) => rows[k].state === 'done')]), [gone, rows]);
  const counted = useMemo(() => overviewRefine(d, f, doneKeys), [d, f, doneKeys]);
  const shown = useMemo(() => overviewRefine(d, f, gone), [d, f, gone]);
  const chips = useMemo(() => {
    const all = overviewRefine(d, { ...f, kind: '' }, doneKeys).items;
    const n = (k) => all.filter((x) => x.kind === k).length;
    return [['', `${T.all} (${all.length})`], ...Object.keys(OVERVIEW_KINDS).filter((k) => n(k) || f.kind === k).map((k) => [k, `${ITEM_KIND_AR[k].name} (${n(k)})`])];
  }, [d, f, doneKeys]);

  const setRow = (k, v) => { if (live.current) setRows((m) => { const n = { ...m }; if (v) n[k] = v; else delete n[k]; return n; }); };
  // بعد إغلاق اللوحة يعود التركيز إلى صف البند، وبعد القرار إلى الصف الذي يليه
  const openRow = (k, then) => requestAnimationFrame(() => requestAnimationFrame(() => { const el = document.querySelector(`[data-xs-row="${CSS.escape(k)}"]`); openFolds(el); then?.(el); }));
  const focusRow = (k) => openRow(k, (el) => el?.querySelector('button')?.focus());
  const nextOf = (k) => { const l = [...document.querySelectorAll('[data-xs-row]')].map((el) => el.getAttribute('data-xs-row')); return l[l.indexOf(k) + 1] || l[l.indexOf(k) - 1] || null; };

  const item = openKey ? (d?.items || []).find((x) => itemKey(x) === openKey) || null : null;
  const close = () => { onClose(); if (openKey) focusRow(openKey); };
  const decide = (action, body) => {
    const k = itemKey(item);
    const x = { kind: item.kind, id: item.id };
    const name = item.participant;
    const next = nextOf(k);
    pending.current?.flush?.();
    const p = createUndoSend({
      ms: UNDO_MS,
      onTick: (left) => setRow(k, { state: 'wait', action, left }),
      send: async ({ keepalive }) => {
        setRow(k, { state: 'sending', action });
        const r = await xpCall('xp.overview-act', { kind: x.kind, id: x.id, decision: action, ...body }, keepalive ? { keepalive: true } : null).catch(() => null);
        if (pending.current === p) pending.current = null;
        if (!r?.success) { const text = r?.message || T.failed; if (live.current) setRow(k, { state: 'err', action, text }); else lost.current?.(T.lost(name, text)); return r || { success: false }; }
        setRow(k, { state: 'done', action });
        timers.current.push(setTimeout(() => { if (!live.current) return; setGone((s) => new Set([...s, k])); setRow(k, null); }, GONE_MS));
        return r;
      },
    });
    pending.current = p;
    p.start();
    onClose();
    openRow(k); // بند فُتح من رابطه وقسمه مطوي: صفه بعدّاد التراجع ظاهر
    if (next) focusRow(next);
  };
  const undo = (k) => { if (pending.current?.cancel()) { pending.current = null; setRow(k, null); focusRow(k); } };
  const remind = async (j) => {
    setReminds((m) => ({ ...m, [j.id]: { busy: true } }));
    const r = await xpCall('xp.overview-remind', { expert_id: j.id }).catch(() => null);
    if (live.current) setReminds((m) => ({ ...m, [j.id]: r?.success ? { at: r.reminded_at || new Date().toISOString() } : { err: r?.message || T.busy } }));
  };

  const none = shown.items.filter((x) => x.bucket === 'blocking' && x.unreviewed);
  const groups = GROUPS.map((b) => [b, shown.items.filter((x) => x.bucket === b && !(b === 'blocking' && x.unreviewed))]);
  const left = (items) => items.filter((x) => rows[itemKey(x)]?.state !== 'done').length;
  const supervised = (d?.people || []).filter((p) => !p.judge_id || p.judge_fallback).length;
  const on = { rows, me: d?.me, onOpen, onUndo: undo, onNow: () => pending.current?.flush() };
  const filtered = Object.values(f).some(Boolean);
  // نطاق لا بند فيه على الهاتف: سطر واحد يقول ذلك بدل عدد صفر وتصفية بلا ما يُصفّى
  const nothing = phone && !filtered && !shown.items.length;
  const sel = (k, label, opts) => opts?.length > 1 && (
    <label className="stack small">{label}
      <select value={f[k]} onChange={(e) => setF((v) => ({ ...v, [k]: e.target.value }))} data-testid={`xs-f-${k}`}>
        <option value="">{T.all}</option>{opts.map((o) => <option key={o.id} value={o.id}>{o.name || T.unnamed}</option>)}
      </select></label>
  );
  const Reviewers = phone ? JudgeRows : Judges;
  const part = (items, label) => <List items={items} label={label} {...on} />;
  return (
    <div className="xs" data-testid="xp-supervision">
      <header>
        <h1 className="as-h2" ref={head} tabIndex={-1}>{T.title}</h1>
        {!phone && <p className="muted">{T.hint}</p>}
        {/* «للعلم» هنا بنوده المعروضة وحدها: من بلا محكّم معدودون في قسمهم أدناه */}
        {d && nothing && <p className="xpp-clear" data-testid="xs-empty"><b>{T.empty}</b></p>}
        {d && !nothing && <p className="small" data-testid="xs-total"><b>{XP_COUNTS_AR.blocking(counted.blocking, counted.blocking_late)}</b>{phone && '.'} <span className={phone ? 'sr-only' : 'muted'}>· {XP_COUNTS_AR.reading(counted.reading)} · {XP_COUNTS_AR.fyi(counted.fyi - (counted.fyi_by?.supervised || 0))}</span></p>}
        {phone && d && !nothing && <p className="small muted">{P.asRole}</p>}
      </header>
      {err && <div className="alert err" role="alert">{err} <button type="button" className="btn ghost sm" onClick={load}>{T.retry}</button></div>}
      {!d && !err && <div className="card" role="status" aria-busy="true"><span className="sr-only">{T.loading}</span><Skel h={14} w="40%" /><Skel h={12} style={{ marginTop: 10 }} /><Skel h={12} style={{ marginTop: 10 }} /></div>}
      {d && (
        <>
          {(!phone || none.length > 0 || supervised > 0) && <section className="card stack xs-none" aria-labelledby="xs-none" data-testid="xs-none">
            <h2 className="as-h3" id="xs-none">{T.noJudge} <span className={`xpp-count${left(none) ? '' : ' quiet'}`}><bdi>{left(none)}</bdi></span></h2>
            <p className="small muted">{T.noJudgeHint(supervised)}{supervised && !none.length ? ` ${T.noJudgeEmpty}` : ''}</p>
            {none.length > 0 && part(none, T.noJudge)}
          </section>}
          {counted.judges.some((j) => j.id) && <Reviewers list={counted.judges.filter((j) => j.id)} me={d.me} picked={f.judge} onPick={(judge) => setF((v) => ({ ...v, judge }))} reminds={reminds} onRemind={remind} />}
          {!nothing && <PhoneRow id="filters" title={P.filter} open={filtered} value={filtered ? P.shown(shown.items.length) : T.all} data-testid="xs-filter-row"><section className="xs-filters" aria-label={T.filters}>
            {chips.length > 2 && <SegRadio label={T.kind} testid="xs-kinds" className="xpp-seg xs-kinds" value={f.kind} options={chips} onChange={(kind) => setF((v) => ({ ...v, kind }))} />}
            <details className="xs-more-f">
              <summary>{T.more}</summary>
              <div className="xs-selects">{sel('judge', T.judge, d.options.judges)}{sel('cohort', T.cohort, d.options.cohorts)}{sel('org', T.org, d.options.orgs)}</div>
            </details>
            {filtered && <button type="button" className="link small" onClick={() => setF(BLANK)} data-testid="xs-clear">{T.clear}</button>}
          </section></PhoneRow>}
          {groups.map(([b, items]) => items.length > 0 && (
            <PhoneRow key={b} id={b} title={T.groups[b]} value={left(items)} open={b === 'blocking' || filtered || items.some((x) => rows[itemKey(x)])}><section className="card stack" aria-labelledby={`xs-g-${b}`} data-testid={`xs-g-${b}`}>
              <h2 className="as-h3 xf-dup" id={`xs-g-${b}`}>{T.groups[b]} <span className="xpp-count quiet"><bdi>{left(items)}</bdi></span></h2>
              {!phone && <p className="small muted">{DEFS[b]()}</p>}
              {part(items, T.groups[b])}
            </section></PhoneRow>
          ))}
          {!shown.items.length && !nothing && <p className="xpp-clear" data-testid="xs-empty"><b>{filtered ? T.emptyFilter : T.empty}</b></p>}
          {phone && shown.items.length > 0 && <PlainRow id="sup-defs" title={P.help}>{groups.filter(([, items]) => items.length).map(([b]) => <p key={b} className="small muted">{DEFS[b]()}</p>)}</PlainRow>}
        </>
      )}
      {item && <SupervisorDecision item={item} onClose={close} onDecide={decide} onDecision={onDecision} onFile={onFile} onGone={() => { onClose(); load(); }} />}
      {openKey && d && !item && <GoneNote onClose={onClose} />}
    </div>
  );
}

// رابط بند لم يعد في القائمة (قُرّر أو خرج من النطاق): سطر واضح ومخرج، لا لوحة فارغة
function GoneNote({ onClose }) {
  return <div className="alert warn" role="alert" data-testid="xs-gone">{T.gone} <button type="button" className="link small" onClick={onClose}>{T.close}</button></div>;
}
