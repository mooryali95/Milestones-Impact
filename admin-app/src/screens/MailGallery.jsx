// ════════════════════════════════════════════════════════════════
// قوالب البريد: الرسالة هي الصفحة كما تصل، والعائلات تبويبات، والقائمة لعائلة واحدة، مع «أرسل نسخة لي»
// ════════════════════════════════════════════════════════════════
// المعاينة من الخادم بالدوال نفسها التي تُرسل (MAIL_GALLERY في core.ts)، فلا نسخة ثانية للقالب هنا.
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { L } from '../leaders.js';
import { LoadError, Spinner, useUI } from '../ui.jsx';
import { navigate, readQuery, writeQuery } from '../route.js';
import { Stage, StagePage } from '../Stage.jsx';
import { Icon } from '../nav-icons.jsx';
import { countAr } from '../../../supabase/functions/leaders-api/labels.js';
import { familiesOf, galleryLine, nextMail, searchMails } from '../mail-gallery.js';
import { letterHeight } from '../letter-height.js';
import '../mail-gallery.css';

const keyInUrl = () => new URLSearchParams(readQuery()).get('key');
const Head = (p) => <Stage title="البريد" low className="mg" id="mg-h" back={{ label: 'البريد', onClick: () => navigate({ ctx: 'leaders', tab: 'mailcenter' }) }} {...p} />;

/** إطار الرسالة بطولها على عرضه، ويُعاد قياسه حين يتغير العرض */
function Letter({ html, title }) {
  const box = useRef(null);
  const [h, setH] = useState(0);
  useLayoutEffect(() => {
    const el = box.current;
    let w = 0;
    const fit = () => { if (el.clientWidth && el.clientWidth !== w) { w = el.clientWidth; setH(letterHeight(html, w)); } };
    fit();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [html]);
  return <iframe ref={box} className="mg-frame" style={h ? { height: h } : undefined} title={title} srcDoc={html} sandbox="" />;
}

export default function MailGallery({ canWrite }) {
  const { toast } = useUI();
  const [d, setD] = useState(null);
  // القالب المختار في العنوان: يبقى بعد التحديث ويُرسل رابطه، ورابط يُلصق والصفحة مفتوحة يفتح رسالته
  const [pick, setPick] = useState(keyInUrl);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const list = useRef(null), letter = useRef(null), subject = useRef(null), find = useRef(null);
  const load = () => { setD(null); L('admin.mail-gallery').then((r) => setD(r?.success && !Array.isArray(r.mails) ? { success: false, message: 'لم تصل قائمة الرسائل' } : r || { success: false })); };
  useEffect(load, []);
  useEffect(() => {
    const on = () => { const k = keyInUrl(); if (k) setPick(k); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const families = useMemo(() => familiesOf(d?.success ? d.mails : []), [d]);
  const fam = families.find((f) => f.list.some((x) => x.key === pick)) || families[0];
  const m = fam?.list.find((x) => x.key === pick) || fam?.list[0];
  // رسالة من الرابط أو من «التالية» قد تكون أسفل قائمة طويلة: تُظهرها القائمة بتمريرها وحدها
  useEffect(() => {
    const box = list.current, on = box?.querySelector('[aria-pressed="true"]');
    if (!on || box.scrollHeight <= box.clientHeight) return;
    const b = box.getBoundingClientRect(), r = on.getBoundingClientRect();
    if (r.top < b.top + r.height * 2 || r.bottom > b.bottom) box.scrollTop += r.top - b.top - b.height / 2;
  }, [m?.key]);

  if (!d) return <><Head busy say="لحظة، تُقرأ الرسائل" /><StagePage><Spinner /></StagePage></>;
  if (!d.success) return <><Head say={<>قوالب البريد</>} /><StagePage><LoadError message={d.message} onRetry={load} /></StagePage></>;
  const total = families.reduce((n, f) => n + f.list.length, 0);
  if (!m) return <><Head say={<>{galleryLine(0)}</>} /><StagePage><button type="button" className="stg-act" onClick={load}>حاول مرة أخرى</button></StagePage></>;

  const open = (key) => {
    setPick(key);
    const u = new URLSearchParams(readQuery()); u.set('key', key); writeQuery(u.toString());
    // من آخر رسالة طويلة إلى أول التي بعدها
    if (letter.current?.getBoundingClientRect().top < 0) letter.current.scrollIntoView();
  };
  const send = async () => {
    setBusy(true);
    const r = await L('admin.mail-send-test', { key: m.key });
    setBusy(false);
    toast(r.success ? `أُرسلت نسخة تجريبية إلى ${r.to || 'بريدك'}` : r.message || 'لم تُرسل النسخة، حاول مرة أخرى', !r.success && 'error');
  };
  const searching = !!q.trim();
  const hits = searchMails(families, q);
  const shown = searching ? hits : fam.list;
  const next = nextMail(families, hits, m.key);
  return (
    <>
      {/* عنصر لا نص: الجملة حال الصفحة، واسمها «قوالب البريد» يبقى عنوانها الأول */}
      <Head say={<>{galleryLine(total)}</>} aria="mg"
        act={canWrite && <button type="button" className="stg-go" disabled={busy} onClick={send}>{busy ? 'لحظة…' : 'أرسل نسخة لي'}</button>}
        tabs={families.map((f) => ({ key: f.key, label: f.label, n: f.list.length }))} on={fam.key} tabsLabel="عائلات الرسائل"
        onTab={(k) => { setQ(''); if (k !== fam.key) open(families.find((f) => f.key === k).list[0].key); }} />
      <div className="stg-pg has-side mg-pg">
        <div className="stg-main" ref={list}>
          <div className="mg-find">
            <Icon name="search" />
            <input ref={find} type="search" aria-label="ابحث في كل الرسائل" placeholder="ابحث في كل الرسائل" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') setQ(''); }} />
          </div>
          <div id={`mg-panel-${fam.key}`} role="tabpanel" aria-labelledby={`mg-tab-${fam.key}`}>
            <div className="mg-pick">
              <select aria-label="اختر رسالة" value={m.key} onChange={(e) => open(e.target.value)}>
                {fam.list.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
              </select>
              <span><bdi>{fam.list.indexOf(m) + 1}</bdi> من <bdi>{fam.list.length}</bdi></span>
            </div>
            <div className="mg-count">
              <p role="status">{searching && (hits.length ? countAr(hits.length, 'رسالة واحدة', 'رسالتان', 'رسائل', 'رسالة') : 'لا رسالة بهذا الاسم أو العنوان')}</p>
              {searching && <button type="button" className="stg-act" onClick={() => { setQ(''); find.current?.focus(); }}>امسح البحث</button>}
            </div>
            <ul className="mg-list" role="list" aria-label={searching ? 'نتائج البحث' : fam.label}>
              {shown.map((x) => <li key={x.key}><button type="button" aria-pressed={x.key === m.key} onClick={() => open(x.key)}>{x.label}{searching && <small>{x.familyAr}</small>}</button></li>)}
            </ul>
          </div>
        </div>
        <section className="stg-side" aria-label={`معاينة: ${m.label}`} ref={letter}>
          <div className="mg-subj">
            <p className="stg-m">العنوان في صندوق الوارد</p>
            <h2 ref={subject} tabIndex={-1}>{m.subject || 'لم يصل عنوان هذه الرسالة'}</h2>
          </div>
          {m.html ? <Letter key={m.key} title={`معاينة: ${m.label}`} html={m.html} /> : <p className="mg-subj mg-none">لم يصل نص هذه الرسالة</p>}
          <div className="mg-after">
            {m.html && <p>الأسماء والمواعيد هنا للتجربة، ومع كل رسالة نسخة نصية لبرامج البريد التي لا تعرض التنسيق</p>}
            {next && <button type="button" className="stg-act" onClick={() => { open(next.key); subject.current?.focus({ preventScroll: true }); }}>التالية: {next.label}</button>}
          </div>
        </section>
      </div>
    </>
  );
}
