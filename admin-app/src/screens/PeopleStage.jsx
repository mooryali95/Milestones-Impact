// ════════════════════════════════════════════════════════════════
// المشاركون: مشهد الصفحة (التصميم المعتمد 2026-12-24)
// ════════════════════════════════════════════════════════════════
// جملة واحدة، وفعل ذهبي واحد، وصورة الرحلة: كل خط مشارك في محطته، والمتوقف بلون آخر. الأعداد كلها من عروض القائمة نفسها
// (PRESETS في Participants.jsx) ومن محطة كل مشارك (people-line.js)، فلا عدد في المشهد يخالف ما يفتحه.
import React from 'react';
import { Stage } from '../Stage.jsx';
import { stationOf } from '../people-line.js';
import { PROGRAM_VIEW } from '../today.js';
import { countAr } from '../../../supabase/functions/leaders-api/labels.js';
import '../people-stage.css';

export const DONE_VIEW = 'done';
const TABS = [['needs', 'ينتظرون قرارك'], ['idle', 'متوقفون'], [PROGRAM_VIEW, 'في الرحلة'], [DONE_VIEW, 'أنهوا'], ['', 'الكل']];
/** عرض له تبويب في المشهد؛ ما سواه في «تصفية» */
export const isTab = (view) => TABS.some(([k]) => k === (view || ''));

// الثلاث الأولى قبل القبول، والبقية في البرنامج، والأخيرة لمن اعتُمدت مبادرته وبقي في الرحلة
export const STOPS = Object.freeze(['الملف', 'القياس', 'القبول', 'البطاقة', 'الوثيقة', 'الاعتماد', 'اكتملت']);
const LINES = 26;
/** كم مشاركًا في كل محطة، وكم منهم متوقف بقاعدة تبويب «متوقفون» نفسها. من خرج أو أنهى أو لم تُقرأ مرحلته لا يُرسم
    @param {any[]} people @param {(p: any) => boolean} isIdle */
export function stopsOf(people, isIdle) {
  const out = STOPS.map((label, i) => ({ label, before: i < 3, n: 0, late: 0 }));
  for (const p of people) {
    const { done, now, unknown } = stationOf(p);
    if (unknown || (now == null && (done < 6 || !isLive(p)))) continue;
    const at = out[now ?? 6];
    at.n += 1;
    if (isIdle(p)) at.late += 1;
  }
  return out;
}
const isLive = (p) => !['withdrawn', 'suspended', 'completed', 'graduated'].includes(p.status);

function Stops({ stops }) {
  const per = Math.max(1, Math.ceil(Math.max(...stops.map((s) => s.n)) / LINES));
  const late = stops.some((s) => s.late);
  return (
    <div className="ppl-fig">
      <ol aria-label="كم مشاركًا في كل محطة">
        {stops.map((s) => (
          <li key={s.label} className={s.before ? 'is-before' : undefined}>
            <span className="ppl-bar" aria-hidden="true" style={{ '--n': Math.ceil(s.n / per), '--late': s.late ? Math.ceil(s.late / per) : 0 }} />
            <b>{s.n}</b> <span>{s.label}</span>{s.late > 0 && <span className="sr-only">، منهم {s.late} متوقف</span>}
          </li>
        ))}
      </ol>
      <p aria-hidden="true">{per === 1 ? 'كل خط مشارك' : `كل خط ${countAr(per, 'مشارك', 'مشاركان', 'مشاركين', 'مشاركًا')}`}{late && <>، <em>والمتوقف بلون آخر</em></>}</p>
    </div>
  );
}

const inAr = (n) => countAr(n, 'مشارك واحد في الرحلة الآن', 'مشاركان في الرحلة الآن', 'مشاركين في الرحلة الآن', 'مشاركًا في الرحلة الآن');
const idleAr = (n) => (n === 1 ? 'واحد توقف تقدمه' : n === 2 ? 'اثنان توقف تقدمهما' : `${n} توقف تقدمهم`);
const needAr = (n) => (n === 1 ? 'واحد ينتظر قرارك' : n === 2 ? 'اثنان ينتظران قرارك' : `${n} ينتظرون قرارك`);

/** @param {{ people: any[]|null, failed?: boolean, counts: Record<string, number>, view: string, onTab: (k: string) => void, isIdle: (p: any) => boolean, first?: any, onAdd?: (() => void)|null, links?: any }} p */
export default function PeopleStage({ people, failed, counts, view, onTab, isIdle, first, onAdd, links }) {
  if (failed) return <Stage low title="المشاركون" say="تعذّرت قراءة المشاركين" />;
  if (!people) return <Stage title="المشاركون" busy say="نقرأ المشاركين" />;
  if (!people.length) return <Stage low title="المشاركون" say="لا مشاركين بعد" links={links} act={onAdd && <button type="button" className="stg-go" onClick={onAdd}>أضف مشاركًا</button>} />;
  const idle = counts.idle || 0, needs = counts.needs || 0, live = counts[PROGRAM_VIEW] || 0;
  return (
    <Stage title="المشاركون" className="ppl-stg" links={links} say={live ? inAr(live) : 'لا أحد في الرحلة الآن'}
      sub={idle || needs ? <>{idle > 0 && <button type="button" className="stg-in-link is-late" onClick={() => onTab('idle')}>{idleAr(idle)}</button>}{idle > 0 && needs > 0 && '، و'}{needs > 0 && needAr(needs)}</> : 'لا أحد متوقف، ولا شيء ينتظر قرارك'}
      act={first && <button type="button" className="stg-go" onClick={first.onClick}>ابدأ بمن ينتظرك</button>}
      fig={<Stops stops={stopsOf(people, isIdle)} />}
      tabs={TABS.map(([key, label]) => ({ key, label, n: counts[key] ?? 0 }))} on={isTab(view) ? view : null} onTab={onTab} tabsLabel="المشاركون بحالهم" />
  );
}
