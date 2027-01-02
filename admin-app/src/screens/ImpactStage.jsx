// ════════════════════════════════════════════════════════════════
// الأثر والتحليل: المشهد وأشكاله (التصميم الذي اعتمده المالك 2026-12-24)
// ════════════════════════════════════════════════════════════════
// تعرض ولا تحسب: كل رقم كما رده الخادم (admin.impact وadmin.overview). الفرق بلا أزواج لا يُعرض، ولا يُرسم خط بلا طرفيه.
import React from 'react';
import { DIM, DIMS } from '../leaders.js';
import { Stage } from '../Stage.jsx';
import { countAr } from '../../../supabase/functions/leaders-api/labels.js';
import { OrgSelect } from './Participants.jsx';
import '../impact.css';
import { unitAr } from '../../../supabase/functions/leaders-api/count-ar.js';

export const VERDICT = {
  confirmed: ['تغير مؤكد', 'ok'], emerging: ['مؤشرات أولية', 'warn'], none: ['لا دليل كافٍ', ''], decline: ['تراجع يحتاج مراجعة', 'bad'],
};
// حكم مجهول من الخادم لا يكسر الشاشة
export const verdictOf = (key) => VERDICT[key] || ['لا حكم', ''];
export const sign = (x) => (x == null || !Number.isFinite(Number(x)) ? '·' : x > 0 ? `+${x}` : `${x}`);
const isNum = (x) => x != null && Number.isFinite(Number(x));

// التبويب ومكانه في العنوان: قسما «قياس الأثر» و«التحليل العام» في القائمة صفحة واحدة، ولكل تبويب رابطه
export const TABS = [
  ['measure', 'قياس الأثر', 'impact', ''], ['path', 'مسار المشاركين', 'analytics', ''], ['levels', 'المستويات', 'analytics', 'tab=levels'],
  ['initiatives', 'المبادرات', 'impact', 'tab=initiatives'], ['voice', 'آراء المشاركين', 'impact', 'tab=voice'],
];
export const RULES = ['rules', 'إعدادات الحكم', 'impact', 'tab=rules'];
export function tabOf(section, query) {
  const want = new URLSearchParams(query).get('tab');
  if (section === 'analytics') return want === 'levels' ? 'levels' : 'path';
  return ['initiatives', 'voice', 'rules'].includes(want) ? want : 'measure';
}

// أسماء متقاربة القيم لا تتراكب: يُدفع كل اسم عن سابقه بقدر سطر، وطرف الخط يتبع رقمه فلا يُقرأ خط على رقم غيره
const GAP = 17;
function spread(items) {
  const sorted = [...items].sort((a, b) => a.y - b.y);
  sorted.forEach((x, i) => { if (i) x.y = Math.max(x.y, sorted[i - 1].y + GAP); });
  const over = sorted.length ? sorted[sorted.length - 1].y - 94 : 0;
  if (over > 0) for (let i = sorted.length - 1, lim = 94; i >= 0; i--, lim = sorted[i + 1].y - GAP) sorted[i].y = Math.min(sorted[i].y, lim);
  return items;
}

/** قبل البرنامج يمينًا وبعده يسارًا، وخط لكل إطار. الذهبي لأكبر ارتفاع وحده */
function Slope({ cohort }) {
  const rows = DIMS.map((d) => ({ d, a: cohort?.[d]?.pre, b: cohort?.[d]?.post })).filter((x) => isNum(x.a) && isNum(x.b));
  if (!rows.length) return null;
  const all = rows.flatMap((x) => [Number(x.a), Number(x.b)]);
  const lo = Math.min(...all), span = Math.max(1, Math.max(...all) - lo);
  const y = (v) => 92 - ((v - lo) / span) * 82;
  const best = rows.reduce((m, x) => (x.b - x.a > (m ? m.b - m.a : 0) ? x : m), null);
  const from = spread(rows.map((x) => ({ d: x.d, v: x.a, y: y(x.a) }))), to = spread(rows.map((x) => ({ d: x.d, v: x.b, y: y(x.b) })));
  return (
    <div className="im-fig">
      <div className="im-slope" aria-hidden="true">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          {rows.map((x, i) => <path key={x.d} className={x === best ? 'is-best' : ''} d={`M100 ${from[i].y}L0 ${to[i].y}`} vectorEffect="non-scaling-stroke" />)}
        </svg>
        {from.map((x) => <span key={x.d} className="im-from" style={{ '--y': `${x.y}%` }}><em>{DIM[x.d]}</em><b>{x.v}</b></span>)}
        {to.map((x) => <span key={x.d} className="im-to" style={{ '--y': `${x.y}%` }}><b>{x.v}</b></span>)}
        <span className="im-cap is-from">قبل</span><span className="im-cap is-to">بعد</span>
      </div>
      <ul className="im-ends">{rows.map((x) => (
        <li key={x.d}>{DIM[x.d]} <b><span className="sr-only">قبل </span>{x.a}</b><i aria-hidden="true" /><b><span className="sr-only">بعد </span>{x.b}</b></li>
      ))}</ul>
    </div>
  );
}

const pairsAr = (n, two = 'مشاركان') => countAr(n, 'مشارك واحد أكمل القياسين', `${two} أكملا القياسين`, 'مشاركين أكملوا القياسين', 'مشاركًا أكملوا القياسين');
/** الجملة من حال القياس: فرق المؤشر الكلي حين توجد أزواج، وإلا أين وصل القياس وما ينقصه */
export function ImpactHead({ r, postOff, orgs, org, setOrg, on, onTab, onReport, onRetry, onGlossary, onAssessment }) {
  const failed = r && !r.success;
  const c = r?.counts || {}, o = r?.overall;
  const paired = c.paired || 0, moved = paired > 0 && isNum(o?.diff);
  const pairs = pairsAr(paired);
  const base = c.baseline ? countAr(c.baseline, 'مشارك واحد أجرى القياس المبدئي', 'مشاركان أجريا القياس المبدئي', 'مشاركين أجروا القياس المبدئي', 'مشاركًا أجروا القياس المبدئي') : 'لم يُجرِ أحد القياس المبدئي بعد';
  const report = <button type="button" className="stg-go" onClick={onReport}>اعرض التقرير</button>;
  const n = Math.abs(Number(o?.diff));
  return (
    <Stage title="الأثر والتحليل" className="im" id="im-h" busy={!r}
      num={moved ? sign(o.diff) : undefined} unit={moved ? `${unitAr(n, 'نقاط', 'نقطة')} بعد البرنامج` : undefined}
      say={!r ? 'نقرأ القياس' : failed ? 'تعذّر حساب قياس الأثر' : paired ? pairs : 'لا مقارنة بعد'}
      sub={failed ? r.message : !r ? undefined : moved ? `متوسط ${pairsAr(o.n || paired, 'مشاركَين')}` : paired ? undefined : postOff ? `${base}، والقياس البعدي غير مفعّل` : `${base}، وتظهر المقارنة حين يُكمل مشارك القياسين`}
      more={<div className="im-scope"><OrgSelect orgs={orgs} value={org} onChange={setOrg} /></div>}
      act={!r ? null : failed ? <button type="button" className="stg-go" onClick={onRetry}>أعد المحاولة</button>
        : paired ? report : postOff ? <button type="button" className="stg-go" onClick={onAssessment}>راجع القياس البعدي وفعّله</button> : null}
      links={<>
        {r?.success && !paired && <button type="button" onClick={onReport}>تقرير للطباعة</button>}
        <a href="#/leaders/certs">الشهادات</a>
        <button type="button" onClick={onGlossary}>تعريفات الأرقام</button>
        <button type="button" onClick={() => onTab('rules')}>إعدادات الحكم</button>
      </>}
      fig={paired > 0 ? <Slope cohort={r.cohort} /> : null}
      tabs={TABS.map(([key, label]) => ({ key, label }))} on={on} onTab={onTab} tabsLabel="أقسام الأثر والتحليل" />
  );
}

/** توزيع الأحكام: شريط واحد بنسبها، وأسماؤها بأعدادها. ما عدده صفر لا يُذكر */
export function Verdicts({ v }) {
  const rows = Object.entries(VERDICT).map(([k, [l]]) => [k, l, Number(v?.[k]) || 0]).filter((x) => x[2] > 0);
  if (!rows.length) return '·';
  return (
    <>
      <span className="im-vbar" aria-hidden="true">{rows.map(([k, , n]) => <i key={k} data-v={k} style={{ flexGrow: n }} />)}</span>
      <span className="im-vkey">{rows.map(([k, l, n]) => <span key={k} data-v={k}>{l} <b>{n}</b></span>)}</span>
    </>
  );
}

/** أشرطة أفقية رفيعة: [اسم، قيمة، نص القيمة]. top: مقياس ثابت (100 للنسب) وإلا أكبر قيمة */
export function Lines({ rows, top }) {
  const max = top || Math.max(1, ...rows.map((r) => r[1]));
  return (
    <ul className="im-lines" role="list">{rows.map(([l, n, sub]) => (
      <li key={l}><span>{l}</span><i aria-hidden="true"><u style={{ inlineSize: `${Math.min(100, (n / max) * 100).toFixed(1)}%` }} /></i><b>{sub ?? n}</b></li>
    ))}</ul>
  );
}

const DROP = {
  profiled: (n) => countAr(n, 'واحد لم يكمل ملفه', 'اثنان لم يكملا ملفيهما', 'لم يكملوا ملفاتهم', 'لم يكملوا ملفاتهم'),
  assessed: (n) => countAr(n, 'واحد لم ينهِ القياس', 'اثنان لم ينهيا القياس', 'لم ينهوا القياس', 'لم ينهوا القياس'),
  approved: (n) => countAr(n, 'واحد لم يُعتمد بعد', 'اثنان لم يُعتمدا بعد', 'لم يُعتمدوا بعد', 'لم يُعتمدوا بعد'),
  completed: (n) => countAr(n, 'واحد ما زال في الرحلة', 'اثنان ما زالا في الرحلة', 'ما زالوا في الرحلة', 'ما زالوا في الرحلة'),
};
/** من التسجيل إلى التخرج: عمود لكل محطة بارتفاع من بلغها، وتحته من توقف قبلها */
export function Steps({ f, names }) {
  const top = Math.max(1, ...names.map(([k]) => f[k] || 0));
  return (
    <ol className="im-steps">{names.map(([k, l], i) => {
      const n = f[k] || 0, lost = i ? (f[names[i - 1][0]] || 0) - n : 0;
      return <li key={k} data-k={k}><b>{n}</b><i aria-hidden="true" style={{ '--h': n / top }} /><p>{l}{lost > 0 && <small>{DROP[k]?.(lost)}</small>}</p></li>;
    })}</ol>
  );
}

/** تحميل القسم: يحجز ارتفاعه ويُعلن مرة واحدة */
export const Loading = ({ rows = 6 }) => <div className="im-load" role="status"><span className="sr-only">جارٍ التحميل</span>{Array.from({ length: rows }, (_, i) => <span key={i} className="sk" aria-hidden="true" />)}</div>;
