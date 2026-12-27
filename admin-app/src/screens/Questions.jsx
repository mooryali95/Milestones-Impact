// ══ أسئلة القياس وجودتها ══
// تقرأ من admin.catalog، وتكتب عبر admin.save وadmin.reorder ثم تعيد تحميل الكتالوج
import React, { useEffect, useState } from 'react';
import { DIM, DIMS, L } from '../leaders.js';
import { INST_FIELDS, QUESTIONS_LOCK_AR, Q_SAFE, TIER, reorderIds } from '../methodology.js';
import ItemQuality from './ItemQuality.jsx';
import { Move, useUI } from '../ui.jsx';
import { keepSpot, saveQueue } from '../review-queue.js';
import { readQuery, writeQuery } from '../route.js';
import { KeyRow, markDir, save, SPOT_SCOPE, useEditor, useSpot } from './methodology-kit.jsx';

// النقل بمكون Move المشترك (ui.jsx، المرحلة 18): هدف 32px وtitle يسمي ما يُنقل، وإعلان الموضع الجديد، ولمن يملك canWrite فقط.
// Alt مع الأسهم على الصف (KeyRow وmoveKeys)، ويُحفظ الترتيب بـsaveQueue والموضع بـkeepSpot فلا يقفز التمرير بعد إعادة التحميل
function RowMove({ catalog, entity, id, name, reload, canWrite, keysRef }) {
  const { toast } = useUI();
  const ids0 = reorderIds(catalog[entity], entity, id, 0) || [];
  const i = ids0.indexOf(id);
  const onMove = async (dir) => {
    const ids = reorderIds(catalog[entity], entity, id, dir);
    if (!ids) return null;
    const r = await L('admin.reorder', { entity, ids, program_id: catalog.program_id });
    if (!r.success) { toast(r.message, 'error'); return null; }
    saveQueue(ids, name, { scope: 'method' });
    keepSpot(typeof window === 'undefined' ? 0 : window.scrollY, id, SPOT_SCOPE);
    markDir(dir);
    reload();
    return ids.indexOf(id) + 1;
  };
  return <Move name={name} onMove={onMove} canWrite={canWrite} first={i === 0} last={i === ids0.length - 1} total={ids0.length} keysRef={keysRef} />;
}

// الأسئلة مجمعة بالجانب، والجانب الذي لا سؤال له في الأداة لا يظهر: «انتقال التعلم» للبعدي وحده، فكان عنوانه يظهر فارغًا في القبلي
export const tierGroups = (qs) => Object.entries(TIER).map(([t, title]) => ({ t, title, qs: qs.filter((q) => q.tier === t) })).filter((g) => g.qs.length);

export function Assessment({ catalog, reload, canWrite }) {
  const [edit, editor] = useEditor(reload);
  useSpot(catalog);
  const insts = [...catalog.instruments].sort((a, b) => (a.kind + b.version).localeCompare(b.kind + a.version));
  // الأداة والإطار و«جودة الأسئلة» في العنوان، فالتحديث والرجوع والرابط المنسوخ تعود إلى المكان نفسه
  const [asked] = useState(() => new URLSearchParams(readQuery()));
  const first = insts.find((i) => i.active && i.kind === 'baseline') || insts[0];
  const [instId, setInstId] = useState(() => (insts.find((i) => i.key === asked.get('tool')) || first)?.id);
  const [dim, setDim] = useState(() => (DIMS.includes(asked.get('dim')) ? asked.get('dim') : 'milestone'));
  const [quality, setQuality] = useState(() => asked.get('view') === 'quality');
  useEffect(() => {
    const q = new URLSearchParams();
    const tool = insts.find((i) => String(i.id) === String(instId));
    if (tool && tool !== first) q.set('tool', tool.key);
    if (dim !== 'milestone') q.set('dim', dim);
    if (quality) q.set('view', 'quality');
    writeQuery(q.toString());
  }, [instId, dim, quality]); // eslint-disable-line
  const inst = insts.find((i) => i.id === instId) || insts[0];
  if (!inst) return <p className="la-muted">لا أدوات قياس.</p>;
  const locked = catalog.locked_instruments.includes(inst.id);
  const qs = catalog.questions.filter((q) => q.instrument_id === inst.id && q.dimension === dim).sort((a, b) => a.sort - b.sort);
  const count = (d) => catalog.questions.filter((q) => q.instrument_id === inst.id && q.dimension === d && q.active).length;


  return (
    <>
      <div className="la-row">
        <select value={inst.id} onChange={(e) => setInstId(e.target.value)} aria-label="أداة القياس">
          {insts.map((i) => <option key={i.id} value={i.id}>{i.title_ar} · {i.key}{i.active ? ' (فعّال)' : ''}</option>)}
        </select>
        {canWrite && <>
          <button className="btn-sm ghost" onClick={() => edit({ title: 'أداة القياس', fields: INST_FIELDS, values: inst, onSave: save('instruments', { id: inst.id }) })}>المقدمة والمدة</button>
        </>}
        <button className="btn-sm ghost" aria-pressed={quality} onClick={() => setQuality(!quality)}>جودة الأسئلة</button>
      </div>
      {quality && <ItemQuality instrumentId={inst.id} />}
      <div className="la-note" role="note">{QUESTIONS_LOCK_AR}{locked ? ' ولهذا الإصدار نتائج سابقة.' : ''}</div>
      <nav className="la-subtabs" aria-label="الأطر">
        {DIMS.map((d) => <button key={d} className={dim === d ? 'on' : ''} aria-current={dim === d ? 'true' : undefined} onClick={() => setDim(d)}>{DIM[d]} <small>{count(d)}</small></button>)}
      </nav>
      {!qs.length && <p className="la-muted">لا أسئلة لهذا الإطار في هذه الأداة.</p>}
      {tierGroups(qs).map(({ t, title, qs: list }) => (
        <React.Fragment key={t}>
          <h4 className="la-phase">{title}</h4>
          <ol className="la-qs">
            {list.map((q) => (
              <KeyRow key={q.id} rowId={q.id} className={q.active ? '' : 'off'}>{(qkeys) => (<>
                <div className="la-row between">
                  <span><code>{q.code}</code> {q.text_ar}</span>
                  <span className="la-row">
                    <RowMove catalog={catalog} reload={reload} canWrite={canWrite} entity="questions" id={q.id} name={`السؤال ${q.code}`} keysRef={qkeys} />
                    {canWrite && <button className="la-link" onClick={() => edit({
                      title: `سؤال ${q.code}`, fields: Q_SAFE, values: q,
                      onSave: save('questions', { id: q.id }), onDelete: null,
                    })}>التلميح</button>}
                  </span>
                </div>
                <div className="la-qopts">{(q.options || []).map((o, i) => <span key={i} className={Number(o.score) > 0 ? 'good' : ''}>{o.label} <b>{o.score}</b></span>)}</div>
              </>)}</KeyRow>
            ))}
          </ol>
        </React.Fragment>
      ))}
      {editor}
    </>
  );
}
