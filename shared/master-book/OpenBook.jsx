// ════════════════════════════════════════════════════════════════
// الكتاب الأم المفتوح (المرحلة 3 من تصور الكتب، بدأها المالك 2026-12-28): قارئ كتاب القائد نفسه بأدوات المراجعة
// ════════════════════════════════════════════════════════════════
// الصفحة والتقليب والموضع والاختيار من BookText.jsx، والورق والمشهد من book-reader.css، فلا قارئ ثانٍ. والبيانات والصلاحيات والرابط
// والنوافذ (التعليقات والمقترحات والاعتماديات والإصدار) في shared/master-book/MasterBook.jsx كما كانت.
// في اللوحة رأسه ترويستها وقائمة أفعالها (ui.Head وui.Menu)، وعند الخبير وعضو اللجنة رأس الكتاب نفسه وطريق عودته (بلا ui.Head).
// كل قسم زر واحد بجانب عنوانه يفتح أدواته، والتعليق المفتوح على جملة يظهر عندها في هامش الصفحة.
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { chapterImage, coverImage, inlineHtml, partImage } from '../../src/lib/brand/book.js';
import { countAr, LEVEL_AR } from '../../supabase/functions/leaders-api/labels.js';
import { bookSections, chapterVisible, markTiers, outOfSeat, tierVisible } from '../../supabase/functions/leaders-api/master-book.js';
import { REFLECTION } from '../../supabase/functions/leaders-api/book-proposals.js';
import { chapterDeps } from './deps.js';
import { canResume, FONTS, inHScroll, isMarked, normalizeAr, searchBook, SIZES, SPACINGS, THEMES } from './reader.js';
import { dateAr, LEVELS, PART, PARTS, QuizReview, SCOPES, sectionsOf, SIZE_AR } from './MasterBook.jsx';
import BookText, { bookText, sectionLabel } from '../../leaders-app/src/screens/BookText.jsx';
import '../../leaders-app/src/book-notes.css';
import './open-book.css';

const LIVE = ['draft', 'review', 'approved'];
const openAr = (n) => countAr(n, 'تعليق مفتوح', 'تعليقان مفتوحان', 'تعليقات مفتوحة', 'تعليقًا مفتوحًا');
const Ic = ({ d }) => <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
const FIND = 'M11 4.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM16 16l5 5', MARK = 'M7 4h10v16l-5-4-5 4z', TALK = 'M4 5h16v11H11l-4 4v-4H4z', FULL = 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5';
const levelAr = (k) => `المستوى ال${LEVEL_AR[k]}`;
const attr = (t) => String(t).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** متن الباب بمستوى العرض: أقسامه الظاهرة وحدها، وكل فقرة خُصت بمستوى يسبقها اسمه وبجانبها خط ذهبي */
export function masterText(md, level = 'all') {
  const secs = bookSections(md).map((s) => ({ ...s, parts: s.parts.filter((p) => tierVisible(p.tier, level)) })).filter((s) => s.parts.length);
  const src = secs.flatMap((s) => s.parts.map((p) => (p.tier ? `::: ${p.tier}\n${p.md}\n:::` : p.md))).join('\n\n');
  const t = bookText(markTiers(src));
  const html = t.html.replace(/<p><b>◆ ([^<]*)<\/b><\/p>([\s\S]*?)<p><b>◇[^<]*<\/b><\/p>/g, (all, name, body) => {
    let named = false;
    return body.split(/(<h3>[\s\S]*?<\/h3>)/).map((x) => {
      if (!x || x.startsWith('<h3>')) return x;
      const tag = named ? '' : `<span class="ob-lv">${name}</span>`;
      named = true;
      return `<div class="ob-tier">${tag}${x}</div>`;
    }).join('');
  });
  return { html, key: t.key, keys: secs.filter((s) => s.title).map((s) => s.key) };
}
/** زر أدوات القسم بجانب عنوانه: عدد ما ينتظر عليه، وبلا عدد حين لا شيء */
export const withTools = (html, keys, countOf) => {
  let i = -1;
  return html.replace(/<h3>([\s\S]*?)<\/h3>/g, (all, t) => {
    i += 1;
    const n = countOf(keys[i]);
    return `<h3>${t}<button type="button" class="ob-h${n ? ' has' : ''}" data-ob="${i}" aria-haspopup="dialog" aria-label="${attr(`أدوات القسم: ${sectionLabel(keys[i])}${n ? `، ${n} بانتظار النظر` : ''}`)}">${n || '<i></i><i></i><i></i>'}</button></h3>`;
  });
};

// عرض الإطار وارتفاعه لا الشاشة: القائمة الجانبية تأخذ من عرضها، وملء الشاشة يعيده
function useBox(ref) {
  const [box, setBox] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const read = () => setBox((b) => (b.w === el.clientWidth && b.h === el.clientHeight ? b : { w: el.clientWidth, h: el.clientHeight }));
    read();
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(read) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, [ref]);
  return box;
}

export default function OpenBook(p) {
  const { w, h } = useBox(p.root);
  const spread = w >= 940 && h >= 560;
  const cls = `page book br ob${spread ? ' ob-two' : ' ob-flow'}${w && w < 760 ? ' ob-phone' : ''}`;
  const style = { '--ob-w': `${w || 1000}px` };
  const [panel, setPanel] = useState(null);
  const close = useCallback(() => setPanel(null), []);
  const total = p.data.counts.total;
  const onOpen = (c, section = null) => { setPanel(null); p.go(p.data.chapters.findIndex((x) => x.id === c.id), section); };
  const shared = { ...p, spread, phone: w > 0 && w < 760, cls, style, setPanel, total };
  return (
    <>
      {p.view === 'shelf' ? <Home {...shared} /> : <Read {...shared} />}
      {panel && <Panel {...p} kind={panel.kind} at={panel.at} keys={panel.keys} onOpen={onOpen} onClose={close} setPanel={setPanel} />}
    </>
  );
}

// ── البيت: موضعه من الكتاب في صفحة، والمحتويات في التي تقابلها ──
function Home({ ui, data, prefs, marks, lastAt, missing, acts, readAct, propsAct, review, onAll, go, total, cls, style, phone, setPanel, parts: order, seat, onClose }) {
  const kept = lastAt >= 0 ? data.chapters[lastAt] : null;
  // أجزاء مقعد العضو أولًا (order من MasterBook.jsx)، فيبدأ من جزئه. والإدارة بالترتيب الثابت
  const parts = order.filter((x) => data.chapters.some((c) => c.dimension === x.key));
  const next = kept || data.chapters.find((c) => c.dimension === parts[0]?.key) || data.chapters[0];
  const away = (k) => k !== 'draft' && outOfSeat(data.viewer, { dimension: k });
  const [part, setPart] = useState(null);
  const key = part || next?.dimension || parts[0]?.key;
  const list = data.chapters.filter((c) => c.dimension === key);
  const waiting = data.viewer.decide && review > 0 && propsAct;
  // القراءة والتعليقات والبحث في الكتاب نفسه، فلا تتكرر في «إجراءات»
  const rest = acts.filter((a) => a !== readAct && !(waiting && a === propsAct) && !/^(التعليقات|الفهرس)/.test(a.label));
  const n = data.chapters.filter((c) => !c.draft).length;
  const art = next && (
    <section className="br-art" style={{ backgroundImage: `url("${kept ? chapterImage(kept.id) || partImage(kept.dimension) : coverImage}")` }}>
      <div className="br-cap">
        <small>{kept ? `توقفت هنا${prefs.pos?.section ? `، قسم ${sectionLabel(prefs.pos.section)}` : ''}` : next === data.chapters[0] ? 'من أول الكتاب' : 'من أول جزئك'}</small>
        <h2>{next.title}</h2>
        <button type="button" className="br-bt br-go" onClick={kept ? readAct.run : () => go(data.chapters.indexOf(next))}>{canResume(data.chapters, prefs.pos) ? 'تابع القراءة' : 'افتح الكتاب'}</button>
      </div>
    </section>
  );
  const facts = (
    <>
      <span>الإصدار: <b>{data.version || 'لم يصدر بعد'}</b></span>
      <span>{countAr(n, 'باب واحد', 'بابان', 'أبواب', 'بابًا')}</span>
      <span>{total ? openAr(total) : 'لا تعليقات مفتوحة'}</span>
      <span>تقرأ بصفتك: <b>{data.viewer.name}</b>{data.viewer.role ? ` (${data.viewer.role})` : ''}</span>
      {seat && <span className="ob-seat">{seat.label}: <b>{seat.text}</b></span>}
    </>
  );
  return (
    <div className="ob-home">
      {ui.Head && <div className="mb-shelf compact ob-head">
        <ui.Head title="مراجعة الكتاب وإصداره" desc="الكتاب الأم هو المرجع الواحد لبرنامج القادة، ومنه تُشتق نسخة كل مشارك بحسب مستواه ونطاق عمله."
          actions={<>
            {waiting && <button type="button" className="mb-btn" onClick={propsAct.run}>{propsAct.label}</button>}
            <ui.Menu text={ui.menuText} label="الكتاب الأم" items={rest} />
            {ui.full && !ui.full.on && <button type="button" className="btn-sm ghost" data-full onClick={ui.full.open}>ملء الشاشة</button>}
          </>}
          status={<p className="mb-status">{facts}</p>} />
      </div>}
      <div className={cls} style={style}>
        {!ui.Head && <>
          <header className="book-hero br-hd"><h1>الكتاب الأم</h1>{onClose && <button type="button" className="br-lk" onClick={onClose}>→ {ui.back || 'رجوع'}</button>}</header>
          <p className="ob-say ob-facts">{facts}</p>
        </>}
        {missing && <p className="ob-say" role="alert">الرابط لباب غير متاح لك، أو لم يعد في الكتاب. اختر بابًا من المحتويات.</p>}
        {!data.comments_ready && <p className="ob-say">التعليقات تُفعَّل بعد تطبيق ترحيلها على الإنتاج. القراءة متاحة الآن.</p>}
        {phone && art}
        <div className="br-tabs" role="tablist" aria-label="أجزاء الكتاب">
          {parts.map((x) => <button key={x.key} type="button" role="tab" aria-selected={key === x.key} onClick={() => setPart(x.key)}>{x.title}</button>)}
        </div>
        <div className="br-bk br-home">
          {!phone && art}
          <nav className="br-toc" aria-label="محتويات الكتاب">
            <h2>{key === 'draft' ? 'المسودات' : 'المحتويات'}{key && <small>{PART[key] || 'معروضة على لجنة المحتوى'}{away(key) && <b className="ob-away">خارج إطارك</b>}</small>}</h2>
            {!next && <p className="ob-none">لا أبواب في الكتاب بعد. تظهر هنا حين تُضاف.</p>}
            <ol>{list.map((c) => {
              const k = data.counts.byModule[c.id] || 0, r = data.proposal_counts?.byModule?.[c.id] || 0;
              const here = c.id === kept?.id;
              return (
                <li key={c.id}><button type="button" className={`toc-ch${here ? ' on' : ''}${chapterVisible(c, prefs.level) ? '' : ' done'}`} onClick={() => go(data.chapters.findIndex((x) => x.id === c.id), here ? prefs.pos.section || null : null)}>
                  <span>{c.title}</span><i aria-hidden="true" />
                  <em>{here ? 'توقفت هنا' : k ? openAr(k) : r ? countAr(r, 'مقترح', 'مقترحان', 'مقترحات', 'مقترحًا') : c.draft ? c.status : c.min_level && c.min_level !== 'beginner' ? `من ${levelAr(c.min_level)}` : ''}</em>
                </button></li>
              );
            })}</ol>
          </nav>
        </div>
        <nav className="br-tools" aria-label="أدوات الكتاب">
          <button type="button" className="br-lk" onClick={() => setPanel({ kind: 'find' })}>ابحث في الكتاب</button>
          <button type="button" className="br-lk" onClick={onAll}>التعليقات {total > 0 && <em>{total}</em>}</button>
          {marks.length > 0 && <button type="button" className="br-lk" onClick={() => setPanel({ kind: 'marks' })}>علاماتي <em>{marks.length}</em></button>}
          {!ui.Head && rest.map((a) => <button key={a.label} type="button" className="br-lk" onClick={a.run}>{a.label}</button>)}
        </nav>
      </div>
    </div>
  );
}

// ── القراءة: كتاب مفتوح بصفحتين حيث يتسع الإطار، وتمرير متصل حيث ضاق ──
function Read({ ui, data, root, idx, prefs, patch, onMark, onSpot, land, landN, prev, next, step, go, toShelf, copied, onAll, onThread, onProposals, total, spread, cls, style, setPanel }) {
  const ch = data.chapters[idx];
  const part = PARTS.find((x) => x.key === ch.dimension);
  const inPart = data.chapters.filter((c) => c.dimension === ch.dimension);
  const no = inPart.findIndex((c) => c.id === ch.id) + 1;
  const textRef = useRef(null), box = useRef(null), line = useRef(null);
  const [ended, setEnded] = useState(false);
  const [spot, setSpot] = useState('');
  const [pick, setPick] = useState(null);
  const [said, setSaid] = useState('');
  const body = useMemo(() => masterText(ch.md, prefs.level), [ch.md, prefs.level]);
  const active = (data.proposals || []).filter((x) => x.module_id === ch.id && LIVE.includes(x.status));
  const waits = useCallback((key) => (data.counts.bySection[`${ch.id}|${key}`] || 0) + (data.proposals || []).filter((x) => x.module_id === ch.id && LIVE.includes(x.status) && x.section === key).length, [data, ch.id]);
  const html = useMemo(() => withTools(body.html, body.keys, waits), [body, waits]);
  const notes = useMemo(() => (data.comments || []).filter((c) => c.module_id === ch.id && c.quote && !c.deleted && c.status !== 'resolved')
    .map((c) => ({ id: c.id, kind: 'ask', section: c.section || '', quote: c.quote, hash: '', prefix: '', suffix: '', label: `تعليق ${c.author_name}`, fresh: false })), [data.comments, ch.id]);
  const visible = chapterVisible(ch, prefs.level);
  useEffect(() => { setEnded(false); setPick(null); setSpot(land.section || ''); }, [ch.id]);
  // قسم من الباب المفتوح نفسه: من البحث أو اللوحة أو التعليقات. والباب الجديد يهبط عليه BookText وحده
  const was = useRef({ id: ch.id, n: landN });
  useEffect(() => {
    const same = was.current.id === ch.id && was.current.n !== landN;
    was.current = { id: ch.id, n: landN };
    if (same) { setEnded(false); requestAnimationFrame(() => textRef.current?.goto(land.section)); }
  }, [landN, ch.id]);
  const tell = useCallback((section, at = 0) => {
    line.current?.style.setProperty('--br-at', String(at));
    setSpot(section); onSpot(ch.id, section);
  }, [ch.id, onSpot]);
  useEffect(() => { if (!said) return undefined; const t = setTimeout(() => setSaid(''), 3200); return () => clearTimeout(t); }, [said]);
  const onPick = useCallback((a, o = {}) => setPick(a && { a, ...o }), []);
  const onNote = (id) => { const c = data.comments.find((x) => x.id === id); if (c) { setPick(null); onThread({ section: c.section || '' }); } };
  const tools = (section) => setPanel({ kind: 'here', at: section, keys: body.keys });
  const here = { id: ch.id, section: spot };
  const marked = isMarked(prefs.marks, here);
  const n = data.counts.byModule[ch.id] || 0;
  const copyText = async () => { try { await navigator.clipboard.writeText(pick.a.quote); setSaid('نُسخ المقطع'); } catch { setSaid('تعذّر النسخ'); } setPick(null); };
  // السحب أفقيًا على الهاتف يقلب الباب، كما كان
  const touch = useRef(null);
  const swipe = spread ? {} : {
    onTouchStart: (e) => { const t = e.touches[0]; touch.current = inHScroll(e.target, box.current) ? null : { x: t.clientX, y: t.clientY, at: Date.now() }; },
    onTouchEnd: (e) => {
      const s = touch.current, t = e.changedTouches[0]; touch.current = null;
      if (s && Math.abs(t.clientX - s.x) > 80 && Math.abs(t.clientX - s.x) > Math.abs(t.clientY - s.y) * 2 && Date.now() - s.at < 600) step(t.clientX < s.x ? -1 : 1);
    },
  };
  return (
    <div className={`${cls} br-r`} style={style} onClickCapture={(e) => { const b = e.target.closest?.('[data-ob]'); if (b) { e.preventDefault(); e.stopPropagation(); setPick(null); tools(body.keys[Number(b.dataset.ob)] || ''); } }}>
      <header className="br-bar">
        <button type="button" className="br-toc-go" onClick={toShelf} aria-label="المحتويات">→ <span>المحتويات</span></button>
        <button type="button" className="br-x" onClick={() => setPanel({ kind: 'find' })}><Ic d={FIND} />ابحث</button>
        <h1 className="sr-only">{ch.title}</h1>
        <button type="button" className="br-now" aria-haspopup="dialog" onClick={() => tools(spot)}><span>{sectionLabel(spot) || ch.title}</span></button>
        <button type="button" className="br-x" aria-pressed={marked} onClick={() => { onMark(here); setSaid(marked ? 'أزيلت العلامة' : 'وُضعت علامة هنا'); }}><Ic d={MARK} />{marked ? 'أزل العلامة' : 'ضع علامة'}</button>
        <button type="button" onClick={onAll} aria-label={`كل التعليقات${total ? `، ${openAr(total)}` : ''}`}><Ic d={TALK} />{total > 0 && <b>{total}</b>}</button>
        <button type="button" onClick={() => setPanel({ kind: 'view' })} aria-label="إعدادات القراءة" aria-haspopup="dialog"><span className="br-aa" aria-hidden="true"><small>أ</small>أ</span></button>
        {ui.full && !ui.full.on && <button type="button" data-full onClick={ui.full.open} aria-label="ملء الشاشة" title="ملء الشاشة"><Ic d={FULL} /></button>}
        {!spread && <i ref={line} className="br-line" aria-hidden="true" />}
      </header>
      {(prefs.level !== 'all' || ch.draft) && (
        <p className="ob-say">
          {ch.draft ? 'مسودة معروضة على لجنة المحتوى، وليست جزءًا من الكتاب الذي يقرؤه المشاركون.'
            : visible ? `تقرأ الباب كما يراه ${levelAr(prefs.level)}.` : `هذا الباب لا يظهر في ${levelAr(prefs.level)}، ويبدأ من ${levelAr(ch.min_level)}. يُعرض هنا للمراجعة.`}
          {prefs.level !== 'all' && <button type="button" className="br-lk br-gold" onClick={() => patch({ level: 'all' })}>اعرض كل المستويات</button>}
        </p>
      )}
      <div ref={box} className={`br-bk br-open${spread ? ' br-two' : ''}`} hidden={spread && ended} {...swipe}>
        {marked && <span className="br-ribbon" aria-hidden="true" />}
        <BookText ref={textRef} id={`${ch.id}|${prefs.level}`} label={ch.title} html={html} keys={body.keys} prefs={prefs} spread={spread} shield={false} watermark="" scroller={root}
          notes={notes} pick={pick?.a || null} onPick={onPick} onNote={onNote} onTurn={() => setPick(null)} start={land.section || ''} seek="" onSpot={tell}
          onMove={(d) => (d > 0 ? (ended ? next !== null && step(1) : setEnded(true)) : ended ? setEnded(false) : step(-1))}
          opening={(
            <header className="br-op" style={{ backgroundImage: `url("${chapterImage(ch.id) || partImage(ch.dimension)}")` }}>
              <small>{ch.draft ? `مسودة، ${ch.status}` : part?.title}</small><h2>{ch.title}</h2>
              <small>{[body.keys.length > 1 && countAr(body.keys.length, 'قسم', 'قسمان', 'أقسام', 'قسمًا'), !ch.draft && (ch.min_level === 'beginner' || !ch.min_level ? 'لكل المستويات' : `من ${levelAr(ch.min_level)}`), n > 0 && openAr(n)].filter(Boolean).join('، ')}</small>
            </header>
          )}
          foot={(pg) => <footer className="br-pg"><span>{pg.at + 1} من {pg.n}</span></footer>} />
        {pick && !pick.dragging && <PickMenu pick={pick} textRef={textRef} box={box} spread={spread}>
          {data.viewer.write && <button type="button" className="go" onClick={() => { onThread({ section: pick.a.section, quote: pick.a.quote }); setPick(null); }}>علّق على المقطع</button>}
          {!ch.draft && data.viewer.propose && pick.a.section && <button type="button" onClick={() => { onProposals({ section: pick.a.section }); setPick(null); }}>اقترح تعديل القسم</button>}
          <button type="button" onClick={copyText}>انسخ</button>
        </PickMenu>}
        {spread && <><button type="button" className="br-turn r" aria-label="الصفحة السابقة" onClick={() => textRef.current?.turn(-1)}><Ic d="m9 5 7 7-7 7" /></button>
          <button type="button" className="br-turn l" aria-label="الصفحة التالية" onClick={() => textRef.current?.turn(1)}><Ic d="m15 5-7 7 7 7" /></button></>}
      </div>
      {(!spread || ended) && (
        <section className="br-bk br-end ob-end" aria-label="ختام الباب">
          {spread && <button type="button" className="br-lk br-ink br-back" onClick={() => setEnded(false)}>→ عد إلى صفحات الباب</button>}
          <div className="ob-endin">
            <div>
              <h2>ختام الباب</h2>
              {body.key && <p className="rv-key"><small>الفكرة المحورية</small><span dangerouslySetInnerHTML={{ __html: inlineHtml(body.key) }} /></p>}
              {ch.updated_at && <p className="ob-when">آخر تعديل {dateAr(ch.updated_at)}</p>}
            </div>
            <div>
              {ch.reflection && <div className="ob-ask"><small>سؤال التأمل</small><p>{ch.reflection}</p>
                {!ch.draft && (data.viewer.propose || active.some((x) => x.section === REFLECTION)) && <button type="button" className="br-lk br-ink" onClick={() => onProposals({ section: REFLECTION })}>اقترح تعديل السؤال</button>}</div>}
              <QuizReview md={ch.quiz_md} />
              <button type="button" className="br-bt" onClick={() => onThread({ section: '' })}>{data.counts.bySection[`${ch.id}|`] ? `التعليقات على الباب كله (${data.counts.bySection[`${ch.id}|`]})` : 'علّق على الباب كله'}</button>
            </div>
          </div>
        </section>
      )}
      <nav className="br-foot" aria-label="التنقل بين الأبواب">
        <button type="button" className="br-lk" onClick={() => (prev === null ? toShelf() : step(-1))}>{prev === null ? 'المحتويات' : <>السابق<span>{data.chapters[prev].title}</span></>}</button>
        <ol className="br-spine" aria-label={`الباب ${no} من ${inPart.length} في هذا الجزء`}>{PARTS.filter((x) => x.key !== 'draft').map((x) => <li key={x.key}>{data.chapters.filter((c) => c.dimension === x.key).map((c) => <i key={c.id} className={c.id === ch.id ? 'on' : ''} />)}</li>)}</ol>
        {next !== null ? <button type="button" className="br-lk br-nx" onClick={() => step(1)}>التالي<span>{data.chapters[next].title}</span></button> : <span className="br-nx">{prefs.scope === 'part' ? 'آخر الجزء' : 'آخر الكتاب'}</span>}
      </nav>
      <p className={said || copied ? 'ob-toast' : 'sr-only'} role="status">{said || (copied && <>{copied.text}{copied.url && <> <bdi dir="ltr">{copied.url}</bdi></>}</>)}</p>
    </div>
  );
}

// أدوات المقطع المختار بجانبه، وأسفل الإطار في التمرير المتصل
function PickMenu({ pick, textRef, box, spread, children }) {
  const ref = useRef(null);
  const [at, setAt] = useState(null);
  useLayoutEffect(() => {
    if (!spread) { setAt(null); return; }
    const r = textRef.current?.rect(), b = box.current?.getBoundingClientRect(), m = ref.current;
    if (!r || !b || !m) return;
    const w = m.offsetWidth, tall = m.offsetHeight, mid = (r.left + r.right) / 2 - b.left;
    const left = Math.max(8, Math.min(b.width - w - 8, mid - w / 2));
    const up = r.bottom - b.top + tall + 14 > b.height;
    setAt({ up, style: { left, top: up ? Math.max(8, r.top - b.top - tall - 12) : r.bottom - b.top + 12, '--bn-tip': `${mid - left}px` } });
  }, [pick, spread]);
  useEffect(() => { if (pick.focus) ref.current?.querySelector('button')?.focus(); }, [pick]);
  return <div ref={ref} className={`bn-mn${spread ? '' : ' bn-bar'}${at?.up ? ' up' : ''}`} style={at?.style} role="toolbar" aria-label="أدوات المقطع">{children}</div>;
}

const TITLE = { find: 'ابحث في الكتاب', marks: 'علاماتي', view: 'إعدادات القراءة' };
function Panel({ kind, at, keys, data, idx, view, prefs, patch, marks, onMark, onOpen, onClose, setPanel, onThread, onDeps, onProposals, onCopyLink }) {
  const ref = useRef(null);
  const ch = data.chapters[idx];
  useLayoutEffect(() => {
    const d = ref.current;
    if (!d.open) { if (d.showModal) d.showModal(); else d.setAttribute('open', ''); }
    d.querySelector('.br-q')?.focus();
    return () => { if (d.open) d.close?.(); };
  }, []);
  const then = (f) => () => { onClose(); f(); };
  const section = kind === 'here' ? at : '';
  const talk = data.counts.bySection[`${ch?.id}|${section}`] || 0;
  const live = (data.proposals || []).filter((x) => x.module_id === ch?.id && x.section === section && LIVE.includes(x.status)).length;
  const refs = kind === 'here' && section && !ch.draft ? chapterDeps({ chapter: ch, section, deps: data.deps, counts: data.counts }).refs.length : 0;
  const whole = kind === 'here' && data.deps !== undefined && !ch.draft ? chapterDeps({ chapter: ch, deps: data.deps, counts: data.counts }).total : null;
  const spot = { id: ch?.id, section };
  const marked = isMarked(prefs.marks, spot);
  return (
    <dialog ref={ref} className="br-pn ob-pn" aria-labelledby="ob-pn-t" onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <header><h2 id="ob-pn-t">{kind === 'here' ? sectionLabel(section) || ch.title : TITLE[kind]}</h2><button type="button" className="br-lk" onClick={onClose}>أغلق</button></header>
      {kind === 'here' && (
        <>
          <div className="br-acts">
            {section && <button type="button" className="br-lk" onClick={then(() => onThread({ section }))}>{talk ? <>التعليقات <em>{talk}</em></> : 'علّق على القسم'}</button>}
            {section && !ch.draft && (live > 0 || data.viewer.propose) && <button type="button" className="br-lk" onClick={then(() => onProposals({ section }))}>{live ? <>المقترحات <em>{live}</em></> : 'اقترح تعديلًا'}</button>}
            {refs > 0 && <button type="button" className="br-lk" onClick={then(() => onDeps({ section }))}>ما يعتمد عليه <em>{refs}</em></button>}
            <button type="button" className="br-lk" onClick={then(() => onMark(spot))}>{marked ? 'أزل العلامة' : 'ضع علامة'}</button>
          </div>
          {keys.length > 1 && <><h3>أقسام الباب</h3><ol className="br-secs">{keys.map((k) => {
            const n = (data.counts.bySection[`${ch.id}|${k}`] || 0);
            return <li key={k}><button type="button" aria-current={k === section ? 'true' : undefined} onClick={() => onOpen(ch, k)}>{sectionLabel(k)}{n > 0 && <em>{openAr(n)}</em>}</button></li>;
          })}</ol></>}
          <h3>الباب كله</h3>
          <div className="br-acts">
            {whole !== null && <button type="button" className="br-lk" onClick={then(() => onDeps({ section: null }))}>ما يعتمد على هذا الباب {whole > 0 && <em>{whole}</em>}</button>}
            <button type="button" className="br-lk" onClick={then(onCopyLink)}>انسخ رابط الباب</button>
            <button type="button" className="br-lk" onClick={() => setPanel({ kind: 'find' })}>ابحث في الكتاب</button>
            {marks.length > 0 && <button type="button" className="br-lk" onClick={() => setPanel({ kind: 'marks' })}>علاماتي <em>{marks.length}</em></button>}
          </div>
        </>
      )}
      {kind === 'find' && <Find data={data} only={view === 'read' && prefs.scope === 'part' ? ch?.dimension : null} onOpen={onOpen} />}
      {kind === 'marks' && (
        <ul className="br-hits ob-marks">{marks.map((m) => (
          <li key={`${m.id}|${m.section}`}><button type="button" onClick={() => onOpen(m.chapter, m.section || null)}><b>{sectionLabel(m.section) || m.chapter.title}</b>{m.section && <small>{m.chapter.title}</small>}</button>
            <button type="button" className="ob-un" aria-label={`أزل العلامة: ${sectionLabel(m.section) || m.chapter.title}`} onClick={() => { onMark(m); if (marks.length < 2) onClose(); }}>أزلها</button></li>
        ))}</ul>
      )}
      {kind === 'view' && (
        <div className="br-aas">
          <Pick label="المستوى" name="level" title="اعرض الكتاب كما يراه مستوى" value={prefs.level} onPick={(level) => patch({ level })} items={LEVELS} />
          <Pick label="النطاق" name="scope" title="نطاق القراءة" value={prefs.scope} onPick={(scope) => patch({ scope })} items={SCOPES} />
          <Pick label="الحجم" name="size" value={prefs.size} onPick={(size) => patch({ size })} items={SIZES.map((n) => [n, <span key={n} style={{ fontSize: `${n}px` }}>أ</span>, SIZE_AR[n]])} />
          <Pick label="الورق" name="theme" value={prefs.theme} onPick={(theme) => patch({ theme })} items={THEMES} />
          <Pick label="الأسطر" name="spacing" value={prefs.spacing} onPick={(spacing) => patch({ spacing })} items={SPACINGS} />
          <Pick label="الخط" name="font" value={prefs.font} onPick={(font) => patch({ font })} items={FONTS} />
        </div>
      )}
    </dialog>
  );
}
function Pick({ label, name, title, value, items, onPick }) {
  return (
    <fieldset role="radiogroup" aria-label={title || label}>
      <legend>{label}</legend>
      <div>{items.map(([k, t, aria]) => <label key={k}><input type="radio" name={`ob-${name}`} checked={value === k} aria-label={typeof aria === 'string' ? aria : undefined} onChange={() => onPick(k)} /><span>{t}</span></label>)}</div>
    </fieldset>
  );
}
// البحث في عناوين الكتاب ومتنه، وقبله فهرسه كاملًا بأقسام كل باب
function Find({ data, only, onOpen }) {
  const [q, setQ] = useState('');
  const asked = normalizeAr(q).length >= 2;
  const pool = only ? data.chapters.filter((c) => c.dimension === only) : data.chapters;
  const hits = useMemo(() => {
    if (!asked) return [];
    const named = pool.filter((c) => normalizeAr(c.title).includes(normalizeAr(q).trim())); // عنوان الباب أولًا
    return [...named.map((c) => ({ c, s: {} })), ...searchBook(pool, q, sectionsOf).filter((h) => h.s.title || !named.includes(h.c))];
  }, [q, only, data]);
  return (
    <>
      <input className="br-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={only ? 'كلمة أو عبارة من هذا الجزء' : 'كلمة أو عبارة من الكتاب'} aria-label="بحث في الكتاب" />
      <p className="br-st" role="status">{asked ? (hits.length ? countAr(hits.length, 'موضع واحد', 'موضعان', 'مواضع', 'موضعًا') : 'لا نتائج') : ''}</p>
      {asked ? (
        <ul className="br-hits">{hits.map(({ c, s, snip }, i) => (
          <li key={i}><button type="button" onClick={() => onOpen(c, s.title ? s.key : null)}><b>{s.title ? sectionLabel(s.key) : c.title}</b><small>{s.title ? c.title : PART[c.dimension]}</small>{snip && <span>{snip.before}<mark>{snip.match}</mark>{snip.after}</span>}</button></li>
        ))}</ul>
      ) : PARTS.filter((x) => pool.some((c) => c.dimension === x.key)).map((x) => (
        <section key={x.key} className="ob-out"><h3>{x.title}</h3>
          {pool.filter((c) => c.dimension === x.key).map((c) => (
            <details key={c.id}><summary>{c.title}{data.counts.byModule[c.id] > 0 && <em>{openAr(data.counts.byModule[c.id])}</em>}</summary>
              <ol className="br-secs"><li><button type="button" onClick={() => onOpen(c)}>من أول الباب</button></li>{sectionsOf(c).filter((s) => s.title).map((s) => <li key={s.key}><button type="button" onClick={() => onOpen(c, s.key)}>{sectionLabel(s.key)}</button></li>)}</ol>
            </details>
          ))}
        </section>
      ))}
    </>
  );
}
