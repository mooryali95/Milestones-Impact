// أدوات المختبر صفوفًا: متوسط أفضل نتيجة رقمًا، ومن أتقنها شريطًا، ومفتاح التشغيل، ولمن تظهر
import React, { useRef, useState } from 'react';
import { L } from '../leaders.js';
import { ActionError, Empty } from '../ui.jsx';
import SquareSwitch from '../SquareSwitch.jsx';
import { cueSay, masteryBar, toolLines, triesAr } from '../lab-view.js';
import { AUDIENCES, MASTERY } from '../../../supabase/functions/leaders-api/lab.js';

// التغيير يراه المشاركون فورًا: نتيجته في صفه هو، «حُفظ» وتراجع، أو سبب التعذّر وإعادته
// لكل صف حاله (بمعرّفه)، فلا يضيع تعديل صف لأن صفًا قبله يُحفظ
export function useItemSaves(reload) {
  const [waits, setWaits] = useState({});
  const [notes, setNotes] = useState({});
  const save = async (it, patch, undone = false) => {
    if (waits[it.id]) return;
    const undo = Object.fromEntries(Object.keys(patch).map((k) => [k, it[k]]));
    setWaits((w) => ({ ...w, [it.id]: patch })); setNotes((n) => ({ ...n, [it.id]: null }));
    const r = await L('admin.lab-item', { id: it.id, ...patch });
    if (r.success) await reload();
    setWaits((w) => { const n = { ...w }; delete n[it.id]; return n; });
    setNotes((n) => ({ ...n, [it.id]: r.success ? { undo: undone ? null : undo } : { patch, undone, error: r.message || 'تعذّر الحفظ' } }));
  };
  return { waits, notes, save };
}

function Numbers({ it, items, mastery }) {
  const s = it.stats, bar = masteryBar(it, items);
  if (!s) return <p className="lx-none stg-m">لم تصل أرقامها</p>;
  if (!bar) return <p className="lx-none stg-m">لم يجرّبها أحد بعد</p>;
  return (
    <>
      <p className="stg-v lx-avg">{s.avg_best != null && <>{s.avg_best}<span className="lx-pc">%</span></>}<small className="lx-lab">متوسط أفضل نتيجة</small></p>
      <div className="lx-who">
        <i aria-hidden="true" style={{ '--w': `${bar.width}%`, '--v': `${bar.done}%` }} />
        <p><span className="lx-lab">أتقنها <span className="sr-only">({mastery}٪ فأكثر) </span></span>{s.mastered ?? 0} من {s.people}</p>
        {s.attempts > 0 && <p className="stg-m">{triesAr(s.attempts)}</p>}
      </div>
    </>
  );
}

function Tool({ item, items, data, saves, canWrite, onOpen }) {
  const wait = saves.waits[item.id], note = saves.notes[item.id];
  const it = wait ? { ...item, ...wait } : item;
  const row = useRef(null);
  const cues = Array.isArray(it.length_cues) ? it.length_cues : [];
  const audiences = data.audiences || AUDIENCES;
  const mastery = data.mastery ?? MASTERY;
  // القفل أثناء الحفظ يُسقط التركيز عن الحقل الذي غُيّر، فيعود إليه بعده ما لم ينتقل صاحبه
  const change = async (patch, undone = false) => {
    const sel = 'active' in patch ? '[role="switch"]' : 'select';
    await saves.save(it, patch, undone);
    setTimeout(() => { if (!document.activeElement || document.activeElement === document.body) row.current?.querySelector(sel)?.focus({ preventScroll: true }); }, 0);
  };
  return (
    <li ref={row} data-tool={it.id} className={it.active ? undefined : 'is-off'}>
      <div className="lx-tool">
        <h2 className="stg-n">{it.title_ar}</h2>
        {toolLines(it).map((l) => <p key={l} className="stg-m">{l}</p>)}
        {/* خطوات يكشف طول خيارها الصحيح الإجابة (labLengthCues، تقييم سفراء R1): للمراجعة قبل الدفعة القادمة */}
        {cues.length > 0 && <p className="lx-cue" title={cues.map((c) => `الخطوة ${c.step}: ${c.prompt}`).join('\n')}>{cueSay(cues.length)}</p>}
        <span className={`lx-sel${canWrite ? '' : ' is-still'}`}>
          <select value={it.audience ?? ''} disabled={!canWrite || !!wait} onChange={(e) => change({ audience: e.target.value })} aria-label={`لمن تظهر ${it.title_ar}`}>
            {!(it.audience in audiences) && <option value={it.audience ?? ''}>لم يصل لمن تظهر</option>}
            {Object.entries(audiences).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </span>
      </div>
      <Numbers it={it} items={items} mastery={mastery} />
      <SquareSwitch checked={!!it.active} disabled={!canWrite || !!wait} label={`تفعيل ${it.title_ar}`} onChange={(active) => change({ active })} />
      <div className="lx-acts">
        <div role="status" className="stg-m">{wait ? 'جارٍ الحفظ…' : note && !note.error ? <>حُفظ{note.undo && <button type="button" className="stg-act" onClick={() => change(note.undo, true)} aria-label={`تراجع عن تعديل ${it.title_ar}`}>تراجع</button>}</> : null}</div>
        <button type="button" className="stg-act" data-lab-open={`preview:${it.id}`} onClick={() => onOpen(it.id, 'preview')} aria-label={`عاين ${it.title_ar} كمشارك`}>عاين كمشارك</button>
        <button type="button" className="stg-act" data-lab-open={`cards:${it.id}`} onClick={() => onOpen(it.id, 'cards')} aria-label={`حلّل بطاقات ${it.title_ar}`}>حلّل البطاقات</button>
        {note?.error && <ActionError message={note.error} onRetry={() => change(note.patch, note.undone)} />}
      </div>
    </li>
  );
}

export function LabTools({ data, items, saves, canWrite, onOpen }) {
  if (!items.length) return <Empty compact title="لا أدوات في المختبر بعد" hint="تظهر هنا أدوات العمل ومواقف المحاكاة بعد إضافتها إلى المحتوى، مع من جرّبها ومن أتقنها." />;
  return (
    <>
      <div className="lx-h" aria-hidden="true"><span>الأداة</span><span>متوسط أفضل نتيجة</span><span>أتقنها، {data.mastery ?? MASTERY}٪ فأكثر</span><span>مفعّلة</span></div>
      <ul className="stg-rows lx-tools" aria-label="أدوات المختبر">
        {items.map((it) => <Tool key={it.id} item={it} items={items} data={data} saves={saves} canWrite={canWrite} onOpen={onOpen} />)}
      </ul>
    </>
  );
}
