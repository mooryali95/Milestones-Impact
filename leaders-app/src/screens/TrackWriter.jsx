// متابعة الشهر سؤالًا سؤالًا (تصور «شكل يناسب كل صفحة»، المرحلة 3): عرض وحده، والقيم وحفظها وتأكيدها في Tracking.jsx.
// ما تحقق أو أُلغي في شهر سابق لا يُسأل عنه، ويبقى في الخلاصة ويُعدَّل منها. ولا يُمنع التالي: ما لم يتغير يبقى «لم يتغير».
import React, { useEffect, useRef, useState } from 'react';
import { CalmChoice, CalmHead, CalmScreen, WriteTop } from '../calm.jsx';
import { PRACTICE_AR, PRACTICE_MAX } from '../../../supabase/functions/leaders-api/doc-loop.js';
import { dateAr } from '../../../supabase/functions/leaders-api/capstone.js';

const SAME = 'لم يتغير';
const NOTE_FOR = ['at_risk', 'late', 'dropped'];
// الموعد من الوثيقة: تاريخ أو نص كتبه القائد («الأسبوع 6»)
export const dueAr = (d) => (/^\d{4}-\d{2}-\d{2}/.test(d) ? dateAr(d) : d);
const noteLabel = (status) => (status === 'dropped' ? 'سبب الإلغاء ومن قرّره' : 'السبب وما ستفعله');

export function trackSteps(t, cp) {
  return [
    ...t.state.milestones.filter((m) => !['done', 'dropped'].includes(m.status)).map((x) => ({ id: `m:${x.key}`, kind: 'milestone', x })),
    ...t.state.benefits.map((x) => ({ id: `b:${x.key}`, kind: 'benefit', x })),
    { id: 'narrative', kind: 'text', rows: 4, max: 2000, q: cp ? 'ما الذي تغيّر فعلًا في الجهة، وما دليله؟' : 'ما الذي جرى هذا الشهر؟' },
    ...(cp ? [{ id: 'practice', kind: 'text', rows: 3, max: PRACTICE_MAX, q: PRACTICE_AR.label, hint: PRACTICE_AR.hint }] : []),
    { id: 'blockers', kind: 'text', rows: 3, max: 1000, q: 'ما الذي يعيقك؟' },
    { id: 'support', kind: 'text', rows: 3, max: 1000, q: 'ما الذي تحتاجه من صاحب القرار أو مستشارك؟' },
    { id: 'end', kind: 'end' },
  ];
}

export default function TrackWriter({ t, v, cp, title, setM, setB, setV, busy, err, info, onSave, onBack, onFull }) {
  const steps = trackSteps(t, cp);
  const [at, setAt] = useState(steps[0].id);
  // سطر من الخلاصة قد يفتح معلمًا لا يُسأل عنه في الترتيب، فيعود منه إليها
  const off = at.startsWith('m:') && !steps.some((s) => s.id === at) ? { id: at, kind: 'milestone', x: t.state.milestones.find((m) => `m:${m.key}` === at) } : null;
  const i = off ? steps.length - 1 : Math.max(0, steps.findIndex((s) => s.id === at));
  const s = off || steps[i];
  const options = [{ id: '', label: SAME }, ...Object.entries(t.statuses).map(([id, label]) => ({ id, label }))];
  // ما يظهر بعد الاختيار (السبب أو التاريخ) يُمرَّر إليه فوق الشريط الثابت، والتركيز باقٍ على الاختيار
  const shown = useRef(null);
  const picked = s.kind === 'milestone' ? v.milestones[s.x.key].status : null;
  const chose = useRef(false);
  useEffect(() => { if (chose.current) shown.current?.scrollIntoView?.({ block: 'nearest' }); chose.current = false; }, [picked, at]);
  const go = (n) => setAt(steps[n].id);
  const side = off ? null : i > 0 ? { label: 'السابق', onClick: () => go(i - 1) } : null;
  const next = off ? { label: 'عد إلى الخلاصة', onClick: () => setAt('end') } : { label: i === steps.length - 2 ? 'راجع ما كتبته' : 'التالي', onClick: () => go(i + 1) };
  const head = <WriteTop back={{ label: 'المتابعة', go: onBack }} frac={s.kind === 'end' ? 1 : (i + 0.5) / steps.length} where={s.kind === 'end' || off ? null : `${title} · ${i + 1} من ${steps.length - 1}`} note="لا يُحفظ حتى تؤكده" />;
  const frame = (props, children) => <div className="wr tr-write" data-step={s.kind}><CalmScreen at={s.id} look={s.kind === 'end' ? 'review' : 'write'} head={head} {...props}>{i === 0 && !off && info && <p className="calm-soft" role="status">{info}</p>}{children}</CalmScreen></div>;
  const links = <p className="wr-links"><button type="button" className="wr-link" onClick={onFull} data-write-full>النموذج كاملًا</button></p>;

  if (s.kind === 'end') {
    const said = t.state.milestones.map((m) => ({ m, r: v.milestones[m.key] }));
    const line = (id, name, text, sub) => <section key={id}><h3>{name}</h3><p className="wr-text">{text}</p>{sub && <p className="wr-meta">{sub}</p>}<button type="button" className="wr-link" aria-label={`عدّل: ${name}`} onClick={() => setAt(id)}>عدّل</button></section>;
    return frame({ note: err, side, action: { label: busy ? 'لحظة…' : cp ? 'أرسل المراجعة للراعي' : 'احفظ التحديث', busy, onClick: onSave } }, <>
      <div className="wr-title"><small>{title}</small><CalmHead>هذا ما سيُسجَّل</CalmHead></div>
      <div className="wr-read">
        {said.map(({ m, r }) => line(`m:${m.key}`, m.title, t.statuses[r.status] || SAME, [r.status === 'done' && r.date && dueAr(r.date), NOTE_FOR.includes(r.status) && r.note].filter(Boolean).join(' · ')))}
        {t.state.benefits.map((b) => line(`b:${b.key}`, b.title, v.benefits[b.key].value || 'لم تُقَس هذا الشهر', v.benefits[b.key].evidence))}
        {steps.filter((x) => x.kind === 'text' && String(v[x.id] || '').trim()).map((x) => line(x.id, x.q, v[x.id]))}
      </div>
    </>);
  }
  if (s.kind === 'milestone') {
    const { x } = s, r = v.milestones[x.key];
    return frame({ side, action: next }, <>
      <CalmHead id="tw-q">{x.title}: كيف حاله؟</CalmHead>
      {(x.due || x.criterion) && <p className="calm-soft">{[x.due && `المستهدف ${dueAr(x.due)}`, x.criterion].filter(Boolean).join(' · ')}</p>}
      <CalmChoice name={`tw-${x.key}`} labelledby="tw-q" value={r.status} options={options} onChange={(status) => { chose.current = true; setM(x.key, { status }); }} />
      {r.status === 'done' && <label ref={shown} className="wr-part"><span className="wr-l">متى تحقق؟</span><input className="input" type="date" value={r.date} onChange={(e) => setM(x.key, { date: e.target.value })} /></label>}
      {NOTE_FOR.includes(r.status) && <label ref={shown} className="wr-part"><span className="wr-l">{noteLabel(r.status)}</span><textarea className="input" rows={2} value={r.note} onChange={(e) => setM(x.key, { note: e.target.value })} /></label>}
      {links}
    </>);
  }
  if (s.kind === 'benefit') {
    const { x } = s, r = v.benefits[x.key];
    return frame({ side, action: next }, <>
      <CalmHead><label htmlFor="tw-v">كم بلغت المنفعة: {x.title}؟</label></CalmHead>
      <p className="calm-soft">{[x.indicator, `خط الأساس ${x.baseline || 'غير مكتوب'}`, `المستهدف ${x.target || 'غير مكتوب'}`, x.realization != null && `آخر تحقق ${Math.round(x.realization * 100)}%`].filter(Boolean).join(' · ')}</p>
      <input id="tw-v" className="input" inputMode={x.numeric ? 'decimal' : undefined} value={r.value} onChange={(e) => setB(x.key, { value: e.target.value })} />
      <label className="wr-part"><span className="wr-l">رابط الدليل (اختياري)</span><input className="input" dir="ltr" value={r.evidence} onChange={(e) => setB(x.key, { evidence: e.target.value })} /></label>
      {links}
    </>);
  }
  return frame({ side, action: next }, <>
    <CalmHead><label htmlFor="tw-t">{s.q}</label></CalmHead>
    <textarea id="tw-t" className="input" rows={s.rows} maxLength={s.max} value={v[s.id] || ''} onChange={(e) => setV({ ...v, [s.id]: e.target.value })} />
    {s.hint && <p className="calm-soft">{s.hint}</p>}
    {links}
  </>);
}
