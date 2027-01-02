// ════════════════════════════════════════════════════════════════
// المشاركون: مشهد الصفحة (التصميم المعتمد 2026-12-24)
// ════════════════════════════════════════════════════════════════
// جملة واحدة، وفعل ذهبي واحد، وصورة الرحلة: كل خط مشارك في محطته، والمتوقف بلون آخر. الأعداد كلها من عروض القائمة نفسها
// (PRESETS في Participants.jsx) ومن محطة كل مشارك (people-line.js)، فلا عدد في المشهد يخالف ما يفتحه.
import React from 'react';
import { Stage } from '../Stage.jsx';
import { stationOf } from '../people-line.js';
import { PROGRAM_VIEW } from '../today.js';
import { isStopped } from '../../../supabase/functions/leaders-api/now.js';
import { countAr } from '../../../supabase/functions/leaders-api/labels.js';
import '../people-stage.css';

export const DONE_VIEW = 'done';
const TABS = [['needs', 'ينتظرون قرارك'], ['idle', 'متوقفون'], [PROGRAM_VIEW, 'في الرحلة'], [DONE_VIEW, 'أنهوا'], ['', 'الكل']];
/** عرض له تبويب في المشهد؛ ما سواه في «تصفية» */
export const isTab = (view) => TABS.some(([k]) => k === (view || ''));

// الثلاث الأولى قبل القبول، والبقية في البرنامج، والأخيرة لمن اعتُمدت مبادرته وبقي في الرحلة
export const STOPS = Object.freeze(['الملف', 'القياس', 'المسار', 'البطاقة', 'الوثيقة', 'المبادرة', 'اكتملت']);
const LINES = 26;
/** محطة المشارك في الصورة وفي مرشح «المحطة» معًا، فما يُعد في المحطة هو ما تفتحه. null: خرج أو أنهى أو لم تُقرأ مرحلته */
export function stopOf(p) {
  const { done, now, unknown } = stationOf(p);
  return unknown || (now == null && (done < 6 || !isLive(p))) ? null : now ?? 6;
}
/** كم مشاركًا في كل محطة، وكم منهم متوقف بقاعدة تبويب «متوقفون» نفسها. من خرج أو أنهى أو لم تُقرأ مرحلته لا يُرسم
    @param {any[]} people */
export function stopsOf(people) {
  const out = STOPS.map((label, i) => ({ label, before: i < 3, n: 0, late: 0 }));
  for (const p of people) {
    const i = stopOf(p);
    if (i == null) continue;
    const at = out[i];
    at.n += 1;
    if (isStopped(p)) at.late += 1;
  }
  return out;
}
const isLive = (p) => !['withdrawn', 'suspended', 'completed', 'graduated'].includes(p.status);

function Stops({ stops, at, onStop }) {
  const per = Math.max(1, Math.ceil(Math.max(...stops.map((s) => s.n)) / LINES));
  const late = stops.some((s) => s.late);
  return (
    <div className="ppl-fig">
      <ol aria-label="كم مشاركًا في كل محطة">
        {stops.map((s, i) => (
          <li key={s.label} className={s.before ? 'is-before' : undefined}>
            <span className="ppl-bar" aria-hidden="true" style={{ '--n': Math.ceil(s.n / per), '--late': s.late ? Math.ceil(s.late / per) : 0 }} />
            {/* المحطة بعددها زر يفتح من فيها. الفارغة نص */}
            {s.n > 0 ? <button type="button" aria-pressed={at === String(i)} onClick={() => onStop(at === String(i) ? '' : String(i))}><b>{s.n}</b> <span>{s.label}</span></button> : <><b>{s.n}</b> <span>{s.label}</span></>}{s.late > 0 && <span className="sr-only">، منهم {s.late} متوقف</span>}
          </li>
        ))}
      </ol>
      <p aria-hidden="true">{per === 1 ? 'كل خط مشارك' : `كل خط ${countAr(per, 'مشارك', 'مشاركان', 'مشاركين', 'مشاركًا')}`}{late && <>، <em>والمتوقف بلون آخر</em></>}</p>
    </div>
  );
}

// رقم المشهد مجموع المحطات تحته، ومن في الرحلة منهم في السطر التالي
const inAr = (n) => countAr(n, 'مشارك واحد في الطريق الآن', 'مشاركان في الطريق الآن', 'مشاركين في الطريق الآن', 'مشاركًا في الطريق الآن');
const liveAr = (n) => (n === 1 ? 'واحد في الرحلة' : n === 2 ? 'اثنان في الرحلة' : `${n} في الرحلة`);
const idleAr = (n) => (n === 1 ? 'واحد توقف تقدمه' : n === 2 ? 'اثنان توقف تقدمهما' : `${n} توقف تقدمهم`);
const needAr = (n) => (n === 1 ? 'واحد ينتظر قرارك' : n === 2 ? 'اثنان ينتظران قرارك' : `${n} ينتظرون قرارك`);

/** @param {{ people: any[]|null, failed?: boolean, counts: Record<string, number>, view: string, onTab: (k: string) => void, first?: any, onAdd?: (() => void)|null, links?: any }} p */
export default function PeopleStage({ people, failed, counts, view, stop = '', onTab, onStop = () => {}, first, onAdd, links }) {
  if (failed) return <Stage low title="المشاركون" say="تعذّرت قراءة المشاركين" />;
  if (!people) return <Stage title="المشاركون" busy say="نقرأ المشاركين" />;
  if (!people.length) return <Stage low title="المشاركون" say="لا مشاركين بعد" links={links} act={onAdd && <button type="button" className="stg-go" onClick={onAdd}>أضف مشاركًا</button>} />;
  const idle = counts.idle || 0, needs = counts.needs || 0, live = counts[PROGRAM_VIEW] || 0;
  const stops = stopsOf(people), way = stops.reduce((n, s) => n + s.n, 0);
  const parts = [live > 0 && [PROGRAM_VIEW, liveAr(live), ''], idle > 0 && ['idle', idleAr(idle), ' is-late'], needs > 0 && ['needs', needAr(needs), '']].filter(Boolean);
  return (
    <Stage title="المشاركون" className="ppl-stg" links={links} say={way ? inAr(way) : 'لا أحد في الطريق الآن'}
      sub={idle || needs ? parts.map(([k, text, tone], i) => <React.Fragment key={k}>{i > 0 && '، '}<span className="ppl-part">{i > 0 && 'و'}<button type="button" className={`stg-in-link${tone}`} onClick={() => onTab(k)}>{text}</button></span></React.Fragment>) : 'لا أحد متوقف ولا أحد ينتظر قرارك الآن.'}
      act={first && <button type="button" className="stg-go" onClick={first.onClick}>ابدأ بمن ينتظرك</button>}
      fig={<Stops stops={stops} at={stop} onStop={onStop} />}
      tabs={TABS.map(([key, label]) => ({ key, label, n: counts[key] ?? 0 }))} on={isTab(view) ? view : null} onTab={onTab} tabsLabel="المشاركون بحالهم" />
  );
}
