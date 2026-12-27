// ════════════════════════════════════════════════════════════════
// محور الرحلة: كل مرحلة سطر على زمن الدفعة، ومن يقف فيها أو عداد مدتها في آخره
// ════════════════════════════════════════════════════════════════
// يرسم نموذج timelineAxis وjourneyLanes بلا حساب تاريخ. وللسحب في وضع التعديل طرف واحد ظاهر على آخر كل شريط: بالفأرة يغيّر
// المدة، وبلوحة المفاتيح يلتقط ويحرك البداية أو المدة، وجسم الشريط يُسحب لبداية ما «يسير مع» أو يُفلت على مرحلة أخرى.
// ووضع إضافة ورشة يجعل كل سطر ممرًا يُختار منه يوم. الحركة تُحسب عند المضيف (CohortJourney.jsx)، وهنا قياس المؤشر وحده.
import React, { useEffect, useRef, useState } from 'react';
import { axisTicks, hereAria, labelPlace, lateAr, windowAr } from '../cohort-journey-view.js';

// عتبة بدء السحب بالبكسل، ولا سحب بالمؤشر على محور أضيق من هذا
const DRAG_THRESHOLD = 4;
const DRAG_MIN_WIDTH = 560;
const at = (n) => ({ insetInlineStart: `${n}%` });

// النسبة على المحور باتجاه الزمن (مع RTL)، من مساحة الرسم في السطر نفسه
const pctOf = (el, x) => {
  const b = el.getBoundingClientRect();
  const rtl = getComputedStyle(el).direction === 'rtl';
  return ((rtl ? b.right - x : x - b.left) / (b.width || 1)) * 100;
};

function Bar({ row, s, today, drag, bar, label, bodyDown }) {
  const { side, over } = labelPlace(row, label, today);
  const done = today == null || s.status !== 'active' ? null : Math.min(100, Math.max(0, ((today - row.at) / (row.width || 1)) * 100));
  const style = { ...at(row.at), width: `${row.width}%`, ...(done == null ? {} : { '--in': `${done}%` }) };
  return (
    <>
      <i className={`jx-bar${bar ? ' is-drag' : ''}${drag?.key === row.key ? ' is-held' : ''}`} data-stage={bar ? row.key : undefined} style={style} aria-hidden="true" onPointerDown={bodyDown} />
      {row.dots.map((d, i) => <u key={`${d.date}-${i}`} className={`${d.required ? '' : 'is-opt'}${d.outside ? ' is-out' : ''}`} style={at(d.at)} aria-hidden="true" />)}
      {label && <span className={`jx-len is-${side}${over ? ' is-over' : ''}`} style={side === 'after' ? at(row.at + row.width) : side === 'before' ? { insetInlineEnd: `${100 - row.at}%` } : at(row.at)}>{label}</span>}
    </>
  );
}

/** @param {{
 *  groups: { key: string, title: string, note?: string, testid?: string, zone: string, rows: any[] }[], axis: any, model: any,
 *  open: string[], onToggle: (k: string) => void, panel: (s: any) => any, end: (s: any) => any, endLabel: string,
 *  edit?: any, add?: any, lenAr: (s: any) => string }} props
 * edit: السحب { bars, drag, hintId, live, onStart, onMove, onEnd, onCancel, onToggle, onBlur, onKey }
 * add: وضع الإضافة { on, can, range, startDay, day, dayAt, onPick, onToggle } */
export default function JourneyAxis({ groups, axis, model, open, onToggle, panel, end, endLabel, edit = null, editing = false, add = null, lenAr }) {
  const root = useRef(null);
  const press = useRef(null);
  // نقرة تأتي بعد سحب بالمؤشر على الطرف ليست التقاطًا بلوحة المفاتيح
  const dragged = useRef(false);
  const [pick, setPick] = useState(null);
  const adding = !!add?.on;
  useEffect(() => { if (!adding) setPick(null); }, [adding]);
  const drag = edit?.drag || null;
  // Esc يلغي السحب بالمؤشر أينما كان التركيز، ولا يصل إلى غيره
  useEffect(() => {
    if (!drag || drag.kbd) return undefined;
    const esc = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); press.current = null; edit.onCancel?.(); } };
    window.addEventListener('keydown', esc, true);
    return () => window.removeEventListener('keydown', esc, true);
  }, [drag, edit]);
  const { ticks, flip } = axisTicks(axis);
  const today = axis?.today?.at ?? null;
  const rowOf = new Map((axis?.rows || []).map((r) => [r.key, r]));

  const overAt = (x, y, own) => {
    const el = document.elementFromPoint(x, y);
    if (!el || !root.current?.contains(el)) return { zone: null, key: null };
    const k = el.closest('[data-row]')?.getAttribute('data-row') || null;
    return { zone: el.closest('[data-zone]')?.getAttribute('data-zone') || null, key: k && k !== own ? k : null };
  };
  const down = (e, k, kind) => {
    const box = e.currentTarget.closest('.jx-ax');
    if (!edit?.bars?.[k] || !box || (e.pointerType === 'mouse' && e.button !== 0) || root.current.getBoundingClientRect().width < DRAG_MIN_WIDTH) return;
    e.preventDefault();
    e.stopPropagation();
    dragged.current = false;
    try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch { /* بلا التقاط: يكفي التتبع */ }
    press.current = { k, kind, x: e.clientX, y: e.clientY, box, p0: pctOf(box, e.clientX), on: false, id: e.pointerId, grip: kind === 'end' };
  };
  const move = (e) => {
    const p = press.current;
    if (!p || p.id !== e.pointerId) return;
    if (!p.on) {
      if (Math.hypot(e.clientX - p.x, e.clientY - p.y) < DRAG_THRESHOLD) return;
      p.on = true;
      edit.onStart?.({ key: p.k, kind: p.kind });
    }
    edit.onMove?.({ pct: pctOf(p.box, e.clientX) - p.p0, over: overAt(e.clientX, e.clientY, p.k) });
  };
  const up = (e) => {
    const p = press.current;
    if (!p || p.id !== e.pointerId) return;
    press.current = null;
    if (!p.on) return;
    dragged.current = p.grip;
    edit.onEnd?.({ pct: pctOf(p.box, e.clientX) - p.p0, over: overAt(e.clientX, e.clientY, p.k) });
  };
  const cancel = () => { if (press.current?.on) edit.onCancel?.(); press.current = null; };

  const kbdDay = (key) => (pick?.key === key ? pick.info : add.day(add.startDay(key)));
  const laneKey = (key, e) => {
    const [lo, hi] = add.range(key);
    let next = null;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const rtl = getComputedStyle(e.currentTarget).direction === 'rtl';
      next = kbdDay(key).day + ((rtl ? e.key === 'ArrowLeft' : e.key === 'ArrowRight') ? 1 : -1) * (e.shiftKey ? 7 : 1);
    } else if (e.key === 'Home') next = lo;
    else if (e.key === 'End') next = hi;
    if (next == null) return;
    e.preventDefault();
    setPick({ key, info: add.day(next), kbd: true });
  };
  const lane = (s) => (
    <>
      <button type="button" className={`jx-lane${add.can?.[s.key] ? '' : ' is-off'}`} data-add-lane={s.key}
        aria-label={`${add.can?.[s.key] ? 'أضف ورشة في' : 'لا نشاط حضور في'} «${s.title}»${pick?.key === s.key ? `، ${pick.info.label}` : ''}. الأسهم تغيّر اليوم، ومفتاح Enter يفتح النموذج`}
        onPointerMove={(e) => setPick({ key: s.key, info: add.dayAt(pctOf(e.currentTarget, e.clientX)) })}
        onPointerLeave={() => setPick((h) => (h?.kbd ? h : null))}
        onFocus={() => setPick((h) => (h?.key === s.key ? h : { key: s.key, info: add.day(add.startDay(s.key)), kbd: true }))}
        onBlur={() => setPick((h) => (h?.key === s.key ? null : h))}
        onKeyDown={(e) => laneKey(s.key, e)}
        // نقرة المؤشر باليوم تحته، ونقرة لوحة المفاتيح (بلا موضع) باليوم المختار بالأسهم
        onClick={(e) => add.onPick(s.key, e.detail > 0 && (e.clientX || e.clientY) ? add.dayAt(pctOf(e.currentTarget, e.clientX)) : kbdDay(s.key))} />
      {pick?.key === s.key && <span className={`jx-mark${pick.info.at > 60 ? ' is-before' : ''}`} style={pick.info.at > 60 ? { insetInlineEnd: `${100 - pick.info.at}%` } : at(pick.info.at)} aria-hidden="true" data-testid="ja-add-mark">{pick.info.label}</span>}
    </>
  );
  const grip = (s, row) => {
    const bar = edit?.bars?.[s.key];
    if (!bar) return null;
    const held = drag?.key === s.key && drag.kbd;
    return (
      <button type="button" className={`jx-grip${held ? ' is-on' : ''}`} style={at(row.at + row.width)} data-grip={s.key} data-edge={s.key} aria-pressed={!!held} title={bar.edge_ar}
        aria-label={`حرّك «${s.title}»: Enter يلتقط، والأسهم يومًا وShift أسبوعًا، وAlt مع الأسهم للمدة، وEsc يلغي`}
        aria-describedby={edit.hintId} onKeyDown={(e) => edit.onKey?.(s.key, e)} onPointerDown={(e) => down(e, s.key, 'end')}
        onClick={() => { const was = dragged.current; dragged.current = false; if (!was) edit.onToggle?.(s.key); }} onBlur={() => edit.onBlur?.(s.key)} />
    );
  };

  const line = (s, first, phase) => {
    const row = rowOf.get(s.key);
    const isOpen = open.includes(s.key);
    const g = drag?.key === s.key ? drag.ghost : null;
    const when = s.off ? 'موقوفة لهذه الدفعة' : s.lane === 'service' ? s.avail_ar : [windowAr(model, s.key), s.mode_ar].filter(Boolean).join('، ');
    return (
      <li key={s.key} id={`cj-stage-${s.key}`} data-row={s.key} tabIndex={-1} aria-labelledby={`cj-st-${s.key}`} data-testid={s.lane === 'service' ? `cj-service-${s.key}` : undefined}
        className={[first ? 'is-first' : '', s.off ? 'is-off' : s.status === 'active' ? 'is-now' : s.status === 'done' ? 'is-done' : '', s.optional && !s.off ? 'is-opt' : '', isOpen ? 'is-open' : ''].filter(Boolean).join(' ') || undefined}>
        <p className="jx-ph">{first ? phase : ''}</p>
        <h3>
          <button type="button" id={`cj-st-${s.key}`} aria-expanded={isOpen} aria-controls={`cj-in-${s.key}`} onClick={() => onToggle(s.key)}>{s.title}</button>
          <small>{when}{s.status_ar && !s.off && <span className="sr-only">، {s.status_ar}</span>}</small>
          {s.undated && !s.off && <small className="is-warn">موعد يُحدد لاحقًا</small>}
        </h3>
        <div className="jx-ax" onPointerMove={edit ? move : undefined} onPointerUp={edit ? up : undefined} onPointerCancel={edit ? cancel : undefined} onLostPointerCapture={edit ? up : undefined}>
          {row && !s.off && <Bar row={row} s={s} today={today} drag={drag} bar={edit?.bars?.[s.key]} label={g ? '' : lenAr(s)}
            bodyDown={edit?.bars?.[s.key] ? (e) => { if (e.pointerType !== 'touch') down(e, s.key, 'move'); } : undefined} />}
          {row && !s.off && grip(s, row)}
          {g && <>
            <i className={`jx-ghost${g.bad ? ' bad' : ''}`} style={{ ...at(g.at), width: `${g.width}%` }} data-testid="jt-ghost" aria-hidden="true" />
            <span className={`jx-ghost-t${g.bad ? ' bad' : ''}`} style={g.at > 50 ? { insetInlineEnd: 0 } : at(g.at)} aria-hidden="true">{g.label}</span>
          </>}
          {adding && row && !s.off && lane(s)}
        </div>
        {end(s)}
        {isOpen && <div className="jx-in" id={`cj-in-${s.key}`}>{panel(s)}</div>}
      </li>
    );
  };
  const phased = groups.filter((g) => g.zone === 'stages');
  const lanes = groups.filter((g) => g.zone !== 'stages');
  return (
    <div className={`jx${editing ? ' is-edit' : ''}${adding ? ' is-adding' : ''}${drag ? ' is-dragging' : ''}`} ref={root} data-testid="cj-axis" data-days={axis?.days} style={today == null ? undefined : { '--now': `${today}%` }}>
      <div className="jx-top" aria-hidden="true">
        <div className="jx-ax">{ticks.map((t) => <span key={t.at} style={at(t.at)}>{t.label}</span>)}</div>
        <p>{endLabel}</p>
      </div>
      {today != null && <div className="jx-now" aria-hidden="true"><div className="jx-ax"><b style={at(today)}><span className={flip ? 'is-after' : undefined}>اليوم</span></b></div></div>}
      <ol className="jx-rows" aria-label="مراحل الرحلة" data-zone="stages">
        {phased.flatMap((g) => g.rows.map((s, i) => line(s, i === 0, g.title)))}
      </ol>
      {lanes.map((g) => (
        <section key={g.key} className="jx-group" aria-labelledby={`cj-g-${g.key}`} data-testid={g.testid} data-zone={g.zone}>
          <h3 className="jx-gh" id={`cj-g-${g.key}`}>{g.title}<small>{g.note}</small></h3>
          <ol className="jx-rows">{g.rows.map((s) => line(s, false, ''))}</ol>
        </section>
      ))}
      {edit && <p className="jx-hint" id={edit.hintId} aria-live="polite">{edit.live || 'اسحب طرف الشريط لتغيير المدة. ومن لوحة المفاتيح قف على الطرف واضغط Enter ثم الأسهم.'}</p>}
      {adding && <p className="sr-only" aria-live="polite">{pick?.kbd ? `${groups.flatMap((g) => g.rows).find((s) => s.key === pick.key)?.title || ''}، ${pick.info.label}` : ''}</p>}
    </div>
  );
}

/** عدد الواقفين في المرحلة: زر يفتح «المشاركون» مفلترًا بها. بلا خريطة مقروءة لا رقم */
export function HereCount({ s, onPeople }) {
  if (s.lane === 'service') return <p className="jx-n is-use">{s.off ? '' : s.usage ? <><b>{s.usage.used}</b><small>{s.usage.text}</small></> : ''}</p>;
  if (!s.people) return <p className="jx-n" />;
  const inner = <><b>{s.people.here}</b>{s.people.late > 0 && <small>{lateAr(s.people.late)}</small>}</>;
  return <p className="jx-n">{onPeople ? <button type="button" aria-label={hereAria(s.title, s.people)} onClick={() => onPeople(s.key)}>{inner}</button> : inner}</p>;
}
