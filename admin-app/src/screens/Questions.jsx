// ══ أسئلة القياس وجودتها ══
// تقرأ من admin.catalog، وتكتب عبر admin.save وadmin.reorder ثم تعيد تحميل الكتالوج.
// التصميم اعتمده المالك في 2026-12-26: البنك كله مرسوم في المشهد، والأسئلة قائمة هادئة، وواحد منها مفتوح بخياراته ودرجاته
import React, { useEffect, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { DIM, DIMS, L } from '../leaders.js';
import { INST_FIELDS, QUESTIONS_LOCK_AR, Q_SAFE, TIER, reorderIds } from '../methodology.js';
import ItemQuality from './ItemQuality.jsx';
import { LoadError, Move, moveKeys, useUI, useWide } from '../ui.jsx';
import { keepSpot, saveQueue } from '../review-queue.js';
import { readQuery, writeQuery } from '../route.js';
import { Stage, StagePage } from '../Stage.jsx';
import { bankFig, byCompetency, postNote, scoreAr, TIER_TAB, toolAr, toolSay, topScore, TRANSFER_NOTE } from '../measure-view.js';
import { markDir, save, SPOT_SCOPE, useEditor, useSpot } from './methodology-kit.jsx';
import '../questions.css';

// النقل بمكون Move المشترك (ui.jsx، المرحلة 18): اسمه يقول ما يُنقل، ويعلن الموضع الجديد، ولمن يملك canWrite فقط.
// Alt مع الأسهم على السؤال (moveKeys)، ويُحفظ الترتيب بـsaveQueue والموضع بـkeepSpot فلا يقفز التمرير بعد إعادة التحميل
function RowMove({ catalog, entity, id, name, reload, canWrite, keysRef, onMoved }) {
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
    onMoved();
    reload();
    return ids.indexOf(id) + 1;
  };
  return <Move name={name} onMove={onMove} canWrite={canWrite} first={i === 0} last={i === ids0.length - 1} total={ids0.length} keysRef={keysRef} />;
}

// الأسئلة مجمعة بالجانب، والجانب الذي لا سؤال له في الأداة لا يظهر: «انتقال التعلم» للبعدي وحده، فكان عنوانه يظهر فارغًا في القبلي
export const tierGroups = (qs) => Object.entries(TIER).map(([t, title]) => ({ t, title, qs: qs.filter((q) => q.tier === t) })).filter((g) => g.qs.length);

// البنك كله: علامة لكل سؤال مفعّل، والذهبي ما تعرضه الورقة
function Bank({ qs, dim, tier }) {
  const f = bankFig(qs);
  if (!f.tiers.length) return null;
  return (
    <div className={`msr-bank ${f.dense}`} role="img" aria-label={f.alt} style={{ '--msr-cols': f.tiers.map((x) => `minmax(min-content, ${x.max}fr)`).join(' ') }}>
      <div className="msr-bank-h"><i />{f.tiers.map((x) => <span key={x.t} className={x.t === tier ? 'on' : undefined}>{x.label}</span>)}</div>
      {f.rows.map((r) => (
        <div key={r.d} className={r.d === dim ? 'on' : undefined}>
          <b>{r.label}</b>
          {f.tiers.map((x, i) => <p key={x.t} className={r.d === dim && x.t === tier ? 'on' : undefined} style={{ '--n': x.max }}>{Array.from({ length: r.cells[i] }, (_, k) => <i key={k} />)}</p>)}
        </div>
      ))}
    </div>
  );
}

// السؤال المفتوح: خياراته ودرجاتها، وتلميحه، ونقله. في الجانب على العريض، وتحت سؤاله على الهاتف
function Detail({ q, id, titled, catalog, reload, canWrite, keys, onHelp, onMoved }) {
  const top = topScore(q.options), order = reorderIds(catalog.questions, 'questions', q.id, 0) || [];
  return (
    <div className="msr-d" id={id} data-mt-row={q.id} onKeyDown={moveKeys(keys)}>
      {titled && <h2>{q.text_ar}</h2>}
      <ul aria-label="الخيارات ودرجاتها">
        {(q.options || []).map((o, i) => <li key={i} className={top > 0 && Number(o.score) === top ? 'is-top' : undefined}><span>{o.label}</span><b>{scoreAr(o)}</b></li>)}
      </ul>
      {!(q.options || []).length && <p className="stg-m">بلا خيارات.</p>}
      <p className="stg-m">{q.help_ar ? `التلميح تحته: ${q.help_ar}` : 'بلا تلميح تحته.'}</p>
      {canWrite && (
        <div className="msr-acts">
          <button type="button" className="stg-act" onClick={onHelp}>{q.help_ar ? 'حرّر التلميح' : 'اكتب تلميحًا'}</button>
          <RowMove catalog={catalog} reload={reload} canWrite={canWrite} entity="questions" id={q.id} name="السؤال" keysRef={keys} onMoved={onMoved} />
          <span className="msr-at">موضعه {order.indexOf(q.id) + 1} من {order.length} في الأداة</span>
        </div>
      )}
    </div>
  );
}

export function Assessment({ catalog, reload, canWrite }) {
  const [edit, editor] = useEditor(reload);
  useSpot(catalog);
  const all = catalog.questions || [];
  const insts = [...(catalog.instruments || [])].sort((a, b) => (a.kind + b.version).localeCompare(b.kind + a.version));
  // الأداة والإطار و«جودة الأسئلة» في العنوان، فالتحديث والرجوع والرابط المنسوخ تعود إلى المكان نفسه
  const [asked] = useState(() => new URLSearchParams(readQuery()));
  const first = insts.find((i) => i.active && i.kind === 'baseline') || insts[0];
  const [instId, setInstId] = useState(() => (insts.find((i) => i.key === asked.get('tool')) || first)?.id);
  const [dim, setDim] = useState(() => (DIMS.includes(asked.get('dim')) ? asked.get('dim') : 'milestone'));
  const [quality, setQuality] = useState(() => asked.get('view') === 'quality');
  const [tier, setTier] = useState(null);
  const [picked, setPicked] = useState(null);
  const wide = useWide('(min-width: 821px)');
  const keys = useRef(null), head = useRef(null), turned = useRef(false);
  const detailId = useId();
  useEffect(() => {
    const q = new URLSearchParams();
    const tool = insts.find((i) => String(i.id) === String(instId));
    if (tool && tool !== first) q.set('tool', tool.key);
    if (dim !== 'milestone') q.set('dim', dim);
    if (quality) q.set('view', 'quality');
    writeQuery(q.toString());
  }, [instId, dim, quality]); // eslint-disable-line
  // زر التبديل يختفي مع شاشته، فينتقل التركيز إلى جملة الشاشة الجديدة
  useEffect(() => { if (turned.current) { window.scrollTo?.({ top: 0 }); head.current?.focus({ preventScroll: true }); } }, [quality]);
  const turn = (on) => { turned.current = true; setQuality(on); };
  const inst = insts.find((i) => i.id === instId) || insts[0];
  if (!inst) {
    const lost = !catalog.instruments;
    return (
      <>
        <Stage title="أسئلة القياس" low say={lost ? 'لم تصل أدوات القياس' : 'لا أدوات قياس'} />
        {lost && <StagePage><LoadError message="الرد وصل بلا أدوات" onRetry={reload} /></StagePage>}
      </>
    );
  }
  const locked = (catalog.locked_instruments || []).includes(inst.id);
  const own = all.filter((q) => q.instrument_id === inst.id);
  const qs = own.filter((q) => q.dimension === dim).sort((a, b) => a.sort - b.sort);
  const tiers = tierGroups(qs);
  const group = tiers.find((g) => g.t === tier) || tiers[0];
  // على العريض سؤال مفتوح دائمًا، وعلى الهاتف ما يُختار وحده
  const open = group?.qs.find((q) => q.id === picked) || (wide ? group?.qs[0] : null);
  const count = (d) => own.filter((q) => q.dimension === d && q.active).length;
  const pick = (i) => { setInstId(i); setTier(null); setPicked(null); };
  const tool = (
    <select className="filter-select msr-tool" value={inst.id} title={`${toolAr(inst, insts)}\n${inst.key}`} onChange={(e) => pick(e.target.value)} aria-label="أداة القياس">
      {insts.map((i) => <option key={i.id} value={i.id}>{toolAr(i, insts)}</option>)}
    </select>
  );
  if (quality) return <ItemQuality instrumentId={inst.id} tool={tool} headRef={head} onBack={() => turn(false)} />;

  const help = (q) => { setPicked(q.id); edit({ title: 'تلميح السؤال', fields: Q_SAFE, values: q, onSave: save('questions', { id: q.id }), onDelete: null }); };
  // النقل من سؤال غير مفتوح يفتحه أولًا، فيُرى ما نُقل ويُعلن موضعه من مكانه
  const rowKeys = (q) => moveKeys((dir) => { if (!canWrite) return; if (open?.id !== q.id) flushSync(() => setPicked(q.id)); keys.current?.(dir); });
  const detail = (titled) => <Detail key={open.id} q={open} id={detailId} titled={titled} catalog={catalog} reload={reload} canWrite={canWrite} keys={keys} onHelp={() => help(open)} onMoved={() => setPicked(open.id)} />;
  if (!catalog.questions) return <><Stage title="أسئلة القياس" low say="لم تصل أسئلة الأداة" more={tool} /><StagePage><LoadError message="الرد وصل بلا أسئلة" onRetry={reload} /></StagePage></>;
  const lock = <p className="msr-lock" role="note">{QUESTIONS_LOCK_AR}{locked ? ' ولهذا الإصدار نتائج سابقة.' : ''}</p>;
  const note = postNote(inst, own), groups = group ? byCompetency(group.qs) : [], plain = groups.length === 1 && !groups[0].title;
  return (
    <>
      <Stage title="أسئلة القياس" className="msr" headRef={head} say={toolSay(inst, own)} more={<>{tool}{note && <p className="stg-sub">{note}</p>}</>}
        act={<button type="button" className="stg-go" onClick={() => turn(true)}>راجع جودة الأسئلة</button>}
        act2={canWrite && <button type="button" className="stg-go2" onClick={() => edit({ title: 'أداة القياس', fields: INST_FIELDS, values: inst, onSave: save('instruments', { id: inst.id }) })}>المقدمة والمدة</button>}
        fig={own.some((q) => q.active) && <Bank qs={own} dim={dim} tier={group?.t} />}
        tabs={DIMS.map((d) => ({ key: d, label: DIM[d], n: count(d) }))} tabsLabel="الأطر" on={dim} onTab={(d) => { setDim(d); setTier(null); setPicked(null); }} />
      <StagePage className="msr-pg" sideLabel={wide && open ? 'السؤال المفتوح' : 'من يعدّل الأسئلة'} side={<div className="msr-stay">{wide && open && detail(true)}{lock}</div>}>
        {!group && <p className="stg-m">لا أسئلة لهذا الإطار في هذه الأداة.</p>}
        {group && (
          <>
            <div className="msr-tiers" role="group" aria-label="جوانب القياس">
              {tiers.map((g) => <button key={g.t} type="button" title={g.title} aria-pressed={g.t === group.t} onClick={() => { setTier(g.t); setPicked(null); }}>{TIER_TAB[g.t]} <b>{g.qs.filter((q) => q.active).length}</b></button>)}
            </div>
            {group.t === 'transfer' && <p className="stg-m msr-tn">{TRANSFER_NOTE}</p>}
            <ul className={`msr-l${plain ? ' is-plain' : ''}`} aria-label={`أسئلة ${TIER_TAB[group.t]} في ${DIM[dim]}`}>
              {groups.map((g) => (
                <li key={g.title}>
                  {!plain && (g.title ? <h3>{g.title}</h3> : <h3 className="msr-none">بلا جدارة مسماة</h3>)}
                  <ul>
                    {g.qs.map((q) => {
                      const on = open?.id === q.id;
                      return (
                        <li key={q.id} className={on ? 'is-on' : undefined}>
                          <button type="button" className="msr-q" title={q.code} aria-expanded={on} aria-controls={on ? detailId : undefined} onKeyDown={rowKeys(q)}
                            onClick={() => setPicked(on && !wide ? null : q.id)}>{q.text_ar}{!q.active && <small>موقوف، لا يُعرض على المشارك</small>}</button>
                          {on && !wide && detail(false)}
                        </li>
                      );
                    })}
                  </ul>
                </li>
              ))}
            </ul>
          </>
        )}
      </StagePage>
      {editor}
    </>
  );
}
