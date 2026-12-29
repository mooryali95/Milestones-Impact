// ════════════════════════════════════════════════════════════════
// المكتبة: تبويب في «كتابي» وصفحة في بوابة الخبير (XpLibrary.jsx)، وصفحتان من الكتاب نفسه (المرحلة 4 من تصور الكتب، اعتمدها المالك 2026-12-28)
// ════════════════════════════════════════════════════════════════
// القائمة والقارئ فقط. النصوص في library.js، والصفحة والتقليب والموضع من BookText.jsx، والبحث والعلامات وشكل النص من BookPanel.jsx.
// الموضع والعلامات على جهاز صاحبها مع تفضيلات كتابه، ولا يُرسل من هذه الصفحة شيء.
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { GROUPS, libraryOf, searchLibrary } from '../library.js';
import { isMarked, toggleMark } from '../../../shared/master-book/reader.js';
import BookText, { sectionLabel } from './BookText.jsx';
import BookPanel from './BookPanel.jsx';

const Ic = ({ d }) => <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
// ما له حال مراجعة (أدلة اللوحة) يسبق في نتائج البحث ما يُقرأ للمثال
const place = (texts, find) => ({ find, hint: 'كلمة أو عبارة', busy: '', one: 'هذا النص', search: async (q) => ({ success: true, hits: searchLibrary([...texts].sort((a, b) => !!b.state - !!a.state), q) }) });

export default function Library({ toc, me, ...rest }) {
  const texts = useMemo(() => libraryOf({ examples: toc.library?.examples, sector: me.participant.sector, policy: me.final_policy, card: toc.card }), [toc, me]);
  return <LibraryView {...rest} items={texts} groups={GROUPS} />;
}

// open: { id, section } النص المفتوح، أو null للقائمة. تملكه الصفحة التي تعرض المكتبة لأن الرجوع في المتصفح يمر بها
// items: النصوص بترتيب حاجتها، ومعها بند يفتح شاشة غير نص (open: true، الكتاب الأم) فيُبلَّغ به onScreen. state: حال النص بدل حجمه، وlabel: اسم أقصر في القائمة (اللوحة)
// frame: { cls, style, root } حين تُعرض داخل إطار لا على الشاشة كلها (مكتبة اللوحة)، وroot ما يُمرَّر فيه النص. first: ما يسبق أول نص
export function LibraryView({ items, groups, title = 'المكتبة', first = 'اقرأه أولًا', frame = null, find = 'ابحث في المكتبة', backLabel = 'المكتبة', onScreen = null, open, onOpen, phone, spread, prefs, keep, shield = false, stamp, tabs = null, consult = null, head = null }) {
  const texts = useMemo(() => items.filter((t) => !t.open), [items]);
  const [panel, setPanel] = useState(null);
  // فتح نص أو إغلاقه بزر الرجوع في المتصفح يغلق لوحته معه
  useLayoutEffect(() => { setPanel(null); }, [open?.id]);
  const marks = prefs.marks.filter((m) => texts.some((t) => t.id === m.id));
  const text = open && texts.find((t) => t.id === open.id);
  const go = (id, section = '') => { setPanel(null); onOpen({ id, section, n: Date.now() }); };
  const shared = { place: place(texts, find), list: texts, marks, prefs, onPrefs: keep, onOpen: go, onClose: () => setPanel(null) };
  if (text) return <Reader key={text.id} {...{ text, open, spread, prefs, keep, shield, stamp, consult, panel, setPanel, shared, frame, backLabel }} onBack={() => onOpen(null)} />;

  const at = texts.find((t) => t.id === prefs.lib?.id) || null;
  const top = at || items[0];
  const enter = (t) => (t.open ? onScreen?.(t) : go(t.id, t.id === at?.id ? prefs.lib.section : ''));
  const art = (
    <section className="br-art" style={{ backgroundImage: `url("${top.art}")` }}>
      <div className="br-cap">
        <small>{!at ? first : prefs.lib.section ? `توقفت عند «${sectionLabel(prefs.lib.section)}»` : 'توقفت هنا'}</small>
        <h2>{top.title}</h2>
        <button type="button" className="br-bt br-go" onClick={() => enter(top)}>{at ? 'تابع القراءة' : top.open ? 'افتح الكتاب' : 'ابدأ القراءة'}</button>
      </div>
    </section>
  );
  return (
    <div className={`page book br${frame ? ` ${frame.cls}` : ''}`} style={frame?.style}>
      {head}
      {phone && art}
      {tabs}
      <div className="br-bk br-home">
        {!phone && art}
        <nav className="br-toc br-lib" aria-label="المكتبة">
          <h2>{title}</h2>
          {Object.entries(groups).map(([g, name]) => {
            const list = items.filter((t) => t.group === g);
            return list.length > 0 && (
              <section key={g} aria-label={name}><h3>{name}</h3>
                <ol>{list.map((t) => (
                  <li key={t.id}><button type="button" className={`toc-ch${t.id === at?.id ? ' on' : ''}`} data-lib={t.id} onClick={() => enter(t)}><span>{t.label || t.title}</span><i aria-hidden="true" /><em className={t.due ? 'due' : undefined}>{t.state || (t.id === at?.id ? 'توقفت هنا' : t.unit)}</em></button></li>
                ))}</ol>
              </section>
            );
          })}
        </nav>
      </div>
      <nav className="br-tools" aria-label="أدوات المكتبة">
        <button type="button" className="br-lk" onClick={() => setPanel('find')}>{find}</button>
        {marks.length > 0 && <button type="button" className="br-lk" onClick={() => setPanel('marks')}>علاماتي <em>{marks.length}</em></button>}
        {consult}
      </nav>
      {panel && <BookPanel kind={panel} {...shared} />}
    </div>
  );
}

function Reader({ text, open, spread, prefs, keep, shield, stamp, consult, panel, setPanel, shared, frame, backLabel, onBack }) {
  const ref = useRef(null), line = useRef(null);
  const [spot, setSpot] = useState(open.section || '');
  const [said, setSaid] = useState('');
  const keys = useMemo(() => text.sections.map((s) => s.key).filter(Boolean), [text]);
  useEffect(() => { (frame?.root.current || window).scrollTo({ top: 0 }); }, []); // eslint-disable-line
  useEffect(() => { if (!said) return undefined; const t = setTimeout(() => setSaid(''), 3200); return () => clearTimeout(t); }, [said]);
  // قسم آخر من النص المفتوح نفسه: من البحث أو العلامات
  const n = useRef(open.n);
  useEffect(() => { if (n.current !== open.n) { n.current = open.n; ref.current?.goto(open.section); } }, [open]);
  const onSpot = useCallback((section, part = 0) => {
    line.current?.style.setProperty('--br-at', String(part));
    setSpot(section);
    keep((p) => (p.lib?.id === text.id && p.lib.section === section ? {} : { lib: { id: text.id, section } }));
  }, [text, keep]);
  const here = { id: text.id, section: spot };
  const marked = isMarked(prefs.marks, here);
  const mark = () => { keep((p) => ({ marks: toggleMark(p.marks, here) })); setSaid(marked ? 'أزيلت العلامة' : 'وُضعت علامة هنا'); };
  return (
    <div className={`page book br br-r br-libr${frame ? ` ${frame.cls}` : ''}`} style={frame?.style} data-lib-text={text.id}>
      <header className="br-bar">
        <button type="button" className="br-toc-go" onClick={onBack}>→ {backLabel}</button>
        <button type="button" className="br-x" onClick={() => setPanel('find')}><Ic d="M11 4.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM16 16l5 5" />ابحث</button>
        <h1 className="sr-only">{text.title}</h1>
        <button type="button" className="br-now" aria-haspopup="dialog" onClick={() => setPanel('here')}><span>{sectionLabel(spot) || text.title}</span></button>
        <button type="button" className="br-x" aria-pressed={marked} onClick={mark}><Ic d="M7 4h10v16l-5-4-5 4z" />{marked ? 'أزل العلامة' : 'ضع علامة'}</button>
        <button type="button" onClick={() => setPanel('text')} aria-label="شكل النص"><span className="br-aa" aria-hidden="true"><small>أ</small>أ</span></button>
        {consult}
        {!spread && <i ref={line} className="br-line" aria-hidden="true" />}
      </header>
      <div className={`br-bk br-open${spread ? ' br-two' : ''}`}>
        {marked && <span className="br-ribbon" aria-hidden="true" />}
        <BookText ref={ref} id={text.id} label={text.title} html={text.html} keys={keys} prefs={prefs} spread={spread} start={open.section} shield={shield} watermark={stamp} scroller={frame?.root} onSpot={onSpot}
          onMove={(d) => { if (d > 0) setSaid('هذه آخر صفحة'); }}
          opening={<header className="br-op" style={{ backgroundImage: `url("${text.art}")` }}><small>{text.kicker}</small><h2>{text.title}</h2>{text.size && <small>{text.size}</small>}</header>}
          foot={(pg) => <footer className="br-pg"><span>{pg.at + 1} من {pg.n}</span></footer>} />
        {spread && <><button type="button" className="br-turn r" aria-label="الصفحة السابقة" onClick={() => ref.current?.turn(-1)}><Ic d="m9 5 7 7-7 7" /></button>
          <button type="button" className="br-turn l" aria-label="الصفحة التالية" onClick={() => ref.current?.turn(1)}><Ic d="m15 5-7 7 7 7" /></button></>}
      </div>
      {!spread && <div className="br-foot"><button type="button" className="br-lk" onClick={onBack}>→ {backLabel}</button></div>}
      {panel && <BookPanel kind={panel} {...shared} here={{ id: text.id, at: Math.max(0, keys.indexOf(spot)), heads: keys, marked, onMark: () => { mark(); setPanel(null); }, onFind: () => setPanel('find') }} />}
      {said && <div className={frame ? 'ob-toast' : 'toast pts-toast'} role="status">{said}</div>}
    </div>
  );
}
