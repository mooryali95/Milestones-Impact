// ════════════════════════════════════════════════════════════════
// بنك المحتوى: مقاطع وملفات وروابط تُرفع مرة وتُوسم لمن هي
// ════════════════════════════════════════════════════════════════
// منهج كل مسار من المسارات الـ27 يتركب وحده من الوسوم، ويعرضه نشاط «منهج المسار» في الرحلة. الرف يري ما يغطيه البنك وما
// ينقصه، والجانب ما يراه صاحب مسار بالدالة نفسها التي تصل بها المواد إليه (curriculumFor وhandbookModulesFor في الخادم).
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { L } from '../leaders.js';
import { contentFields, contentToForm, reorderIds } from '../methodology.js';
import { audienceParts, bankLine, barsOf, chaptersBy, isOff, isOpt, itemsAr, kindAr, minutesAr, minutesParts, shelfAr, shelfKey, shelfOf, trackName } from '../content-bank.js';
import { LoadError, moveAnnounce, Spinner, useUI } from '../ui.jsx';
import { Stage, StagePage } from '../Stage.jsx';
import { keepSpot } from '../review-queue.js';
import { del, KeyRow, save, SPOT_SCOPE, useEditor, useSpot } from './methodology-kit.jsx';
import { MoreMenu } from './PersonShell.jsx';
import '../content-bank.css';

const Head = (p) => <Stage title="بنك المحتوى" id="bk-h" className="bk" {...p} />;

function Shelf({ groups, items }) {
  const bar = barsOf(items);
  return (
    <>
      <div className={`bk-shelf${items.length ? '' : ' is-none'}`} role="img" aria-label={shelfAr(groups)}>
        {groups.map((g) => {
          const n = g.list.length, idle = !!n && g.off === n;
          return (
            <div key={g.dim || 'all'} style={{ '--n': Math.max(2, n) }} className={g.dim && items.length && (!n || idle) ? 'is-bare' : undefined}>
              <p>{n ? g.list.map((c) => {
                const { h, cut } = bar(c);
                return <i key={c.id} style={{ '--h': `${h}%` }} title={[c.title_ar, minutesAr(c), isOpt(c) && 'اختيارية', isOff(c) && 'موقوفة'].filter(Boolean).join('، ')}
                  className={[isOff(c) ? 'is-off' : isOpt(c) && 'is-opt', cut && 'is-cut'].filter(Boolean).join(' ') || undefined} />;
              }) : <em>فارغ</em>}</p>
              <span>{g.label}{n > 0 && <> <b>{n}</b></>}{idle && <em>{n === 1 ? 'موقوفة' : 'كلها موقوفة'}</em>}</span>
            </div>
          );
        })}
      </div>
      {items.length > 0 && <p className="bk-key" aria-hidden="true">{shelfKey(items)}</p>}
    </>
  );
}

function HowItWorks() {
  const box = useRef(null);
  // على الهاتف يُفتح تحت المشهد كله، فيُنقل إليه من طلبه
  useEffect(() => { box.current?.focus(); }, []);
  return (
    <section className="bk-how" id="bk-how" ref={box} tabIndex={-1} aria-label="كيف يعمل بنك المحتوى">
      <ol>
        <li><b>ارفعها مرة واحدة</b><span>تحدد لمن هي، فتظهر تلقائيًا لكل مسار يناسبها.</span></li>
        <li><b>اعرضها في الرحلة</b><span>أضف نشاط «منهج المسار» في أي مرحلة من «الرحلة والمتطلبات»، فيعرض لكل مشارك مواد مساره، ويكتمل بمشاهدتها وفتحها فعلًا.</span></li>
        <li><b>أبواب الكتاب في مكانها</b><span>تبقى في «تحرير الكتاب والاختبارات».</span></li>
      </ol>
    </section>
  );
}

function Minutes({ c }) {
  const { n, unit } = minutesParts(c);
  return n ? <p className="stg-v">{n}<small>{unit}</small></p> : <p className="stg-v is-word">{unit}</p>;
}

// المسارات الكثيرة تُكتب ثلاثة أولها، والبقية بفعل مسمى في السطر نفسه: من لا يحرر لا يفتح النموذج ليقرأها
function Details({ c, tracks }) {
  const [open, setOpen] = useState(false);
  const short = audienceParts(c, tracks, 3), full = audienceParts(c, tracks), more = short.join() !== full.join();
  const codes = [...(c.track_keys || []), ...(c.exclude_tracks || [])].join(' ');
  const line = [kindAr(c.kind), ...(open ? full : short), isOpt(c) && 'اختيارية'].filter(Boolean).join('، ');
  return <small title={codes || undefined}>{isOff(c) && <><em>موقوفة</em>، </>}{line}{more && <> <button type="button" className="bk-rest" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'اختصر' : 'كل المسارات'}</button></>}</small>;
}

function Row({ c, i, total, tracks, canWrite, onEdit, onMove }) {
  return (
    <KeyRow rowId={String(c.id)} className={isOff(c) ? 'is-off' : undefined}>
      {(keys) => {
        keys.current = canWrite ? (dir) => onMove(c, dir) : null;
        return (
          <>
            <Minutes c={c} />
            <div className="stg-n">
              {canWrite ? <button type="button" className="stg-open" onClick={() => onEdit(c)}>{c.title_ar}</button> : c.title_ar}
              <Details c={c} tracks={tracks} />
            </div>
            <div className="bk-acts">
              {c.url && <a className="stg-act" href={c.url} target="_blank" rel="noopener noreferrer" aria-label={`افتحها: ${c.title_ar}`}>افتحها</a>}
              {canWrite && <MoreMenu label={`أفعال أخرى: ${c.title_ar}`} items={[
                { label: 'تحرير', run: () => onEdit(c) },
                i > 0 && { label: 'نقل لأعلى', run: () => onMove(c, -1) },
                i < total - 1 && { label: 'نقل لأسفل', run: () => onMove(c, 1) },
              ]} />}
            </div>
          </>
        );
      }}
    </KeyRow>
  );
}

function Preview({ tracks, catalog }) {
  const [track, setTrack] = useState('');
  const [d, setD] = useState(null);
  const last = useRef(0);
  const read = useCallback(async () => {
    if (!track) return;
    const mine = ++last.current;
    const r = await L('admin.curriculum', { track });
    // رد مسار سابق لا يكتب فوق المختار بعده
    if (mine === last.current) setD(r || { success: false });
  }, [track]);
  // ومع كل حفظ أو نقل (كتالوج جديد) تُقرأ من جديد، والمعروض باق حتى يصل
  useEffect(() => { read(); }, [read, catalog]);
  const pick = (k) => { last.current += 1; setD(null); setTrack(k); };
  return (
    <>
      <h2>كما يراه صاحب مسار</h2>
      <label className="bk-sel">
        <select value={track} onChange={(e) => pick(e.target.value)} aria-label="المسار">
          <option value="">اختر مسارًا</option>
          {tracks.map((t) => <option key={t.key} value={t.key} title={t.key}>{trackName(t.key, tracks)}</option>)}
        </select>
      </label>
      {!track && <p className="stg-m bk-hint">{tracks.length ? 'تظهر هنا مواده وأبواب كتابه كما تصله، وما لا يخص مستواه لا يظهر' : 'لم تصل أسماء المسارات'}</p>}
      {track && (!d ? <Spinner /> : !d.success ? <LoadError message={d.message} onRetry={() => { setD(null); read(); }} /> : (
        <>
          {!Array.isArray(d.items) ? <p className="stg-late bk-hint">لم تصل مواد هذا المسار</p> : !d.items.length ? <p className="stg-m bk-hint">لا مواد لهذا المسار بعد</p> : (
            <>
              <p className="bk-sum">{d.items.length > 2 ? <><b>{d.items.length}</b> {itemsAr(d.items.length).replace(/^\d+ /, '')}</> : <b>{itemsAr(d.items.length)}</b>}</p>
              <ol className="bk-ol">{d.items.map((x) => <li key={x.id}>{x.title_ar}</li>)}</ol>
            </>
          )}
          {!Array.isArray(d.chapters) ? <p className="stg-late bk-hint">لم تصل أبواب كتابه</p> : !d.chapters.length ? <p className="stg-m bk-hint">لا أبواب في كتابه بعد</p> : (
            <details className="bk-book"><summary>أبواب كتابه {d.chapters.length}</summary>
              {chaptersBy(d.chapters).map((g, i) => <div key={g.dim || i}>{g.label && <p className="stg-m">{g.label}</p>}<ol>{g.list.map((c) => <li key={c.id}>{c.title}</li>)}</ol></div>)}
            </details>
          )}
        </>
      ))}
    </>
  );
}

export default function ContentBank({ catalog, reload, canWrite }) {
  const { toast } = useUI();
  const [edit, editor] = useEditor(reload);
  const [how, setHow] = useState(false);
  const [said, setSaid] = useState('');
  const moving = useRef(false);
  useSpot(catalog);
  const known = Array.isArray(catalog?.content_items);
  const items = useMemo(() => (known ? catalog.content_items : []), [catalog, known]);
  const tracks = catalog?.tracks || [];
  const groups = useMemo(() => shelfOf(items), [items]);

  const links = <button type="button" aria-expanded={how} aria-controls="bk-how" onClick={() => setHow(!how)}>كيف يعمل؟</button>;
  if (!known) return <><Head low say="لم تصل مواد البنك" /><StagePage><LoadError onRetry={reload} /></StagePage></>;

  const open = (c) => edit({
    title: c.id ? 'تحرير مادة' : 'مادة جديدة', fields: contentFields(tracks), values: contentToForm(c),
    onSave: save('content_items', c.id ? { id: c.id } : { sort: items.filter((x) => (x.dimension || null) === (c.dimension || null)).length + 1 }),
    onDelete: c.id ? del('content_items', c.id) : undefined,
  });
  const add = (dimension) => open({ kind: 'video', dimension, required: true, active: true, min_pct: 90 });
  const move = async (c, dir) => {
    const ids = reorderIds(items, 'content_items', c.id, dir);
    if (!ids || moving.current) return;
    moving.current = true;
    setSaid('');
    try {
      const r = await L('admin.reorder', { entity: 'content_items', ids });
      if (!r?.success) { toast(r?.message || 'لم يُحفظ الترتيب، حاول مرة أخرى', 'error'); return; }
      keepSpot(window.scrollY, String(c.id), SPOT_SCOPE);
      setSaid(moveAnnounce(c.title_ar, ids.indexOf(c.id) + 1, ids.length));
      await reload();
    } finally { moving.current = false; }
  };

  const { say, sub } = bankLine(items, groups);
  return (
    <>
      <Head say={say} sub={sub} links={links} linksClose fig={<Shelf groups={groups} items={items} />}
        act={canWrite && <button type="button" className="stg-go" onClick={() => add(null)}>أضف مادة</button>} />
      <StagePage className="bk-pg" sideLabel="كما يراه صاحب مسار" side={<Preview tracks={tracks} catalog={catalog} />}>
        {how && <HowItWorks />}
        {groups.map((g) => (
          <section key={g.dim || 'all'} className="bk-sec" aria-labelledby={`bk-${g.dim || 'all'}`}>
            <div className="stg-h">
              <h2 id={`bk-${g.dim || 'all'}`}>{g.label}</h2>
              {canWrite && <button type="button" className="stg-act" aria-label={`أضف مادة: ${g.label}`} onClick={() => add(g.dim)}>أضف مادة</button>}
            </div>
            {g.list.length ? (
              <ul className="stg-rows">{g.list.map((c, i) => <Row key={c.id} c={c} i={i} total={g.list.length} tracks={tracks} canWrite={canWrite} onEdit={open} onMove={move} />)}</ul>
            ) : <p className="bk-none">لا مواد بعد</p>}
          </section>
        ))}
        <p className="sr-only" role="status">{said}</p>
      </StagePage>
      {editor}
    </>
  );
}
