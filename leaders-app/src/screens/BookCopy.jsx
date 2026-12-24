// ════════════════════════════════════════════════════════════════
// «نسختك من الكتاب» (اعتمد المالك تصوره 2026-12-24): ملف PDF جاهز ينزل أو يُشارك، بدل صفحة طباعة
// ════════════════════════════════════════════════════════════════
// الملف يبنيه book-file.js ويولّده مولّد PDF القائم. لا حجم ولا عدد صفحات قبل أن يصل الملف: يُقرآن منه لا يُقدّران.
// رقم النسخة يُحفظ في الجلسة وحدها: إعادة المحاولة والمقاس الآخر يعيدانه إلى الخادم، فلا يُحسبان نسخة جديدة (handbookExport).
import React, { useEffect, useMemo, useRef, useState } from 'react';
import '../book-copy.css';
import { call } from '../api.js';
import { POPUP_BLOCKED } from '../ui.jsx';
import { BOOK_COUNT_AR, BOOK_FILE_AR as T, DOC_EXPORT_FAILED_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { saveBlob } from '../../../src/lib/brand/pdf.js';
import { pdfServer } from '../../../src/lib/brand/pdf-source.js';
import { makeBookFile } from '../../../src/lib/brand/book-file.js';
import { writeBook } from '../../../src/lib/brand/book.js';
import { isIOS } from '../../../src/lib/brand/download-errors.js';
import { prepareToolMd } from '../tool-reader.js';
import COVER from '../../../src/assets/book/cover.webp';

const refStore = (owner) => {
  const k = `mi_book_ref_${owner}`;
  return { get: () => { try { return sessionStorage.getItem(k) || ''; } catch { return ''; } }, set: (v) => { try { sessionStorage.setItem(k, v); } catch { /* التخزين ممنوع: نسخة جديدة في المرة التالية */ } } };
};
const smallScreen = () => typeof matchMedia === 'function' && matchMedia('(max-width: 820px)').matches;
const asFile = (f) => new File([f.blob], `${f.name}.pdf`, { type: 'application/pdf' });
const canShare = (f) => { try { return !!navigator.canShare?.({ files: [asFile(f)] }); } catch { return false; } };

export default function BookCopy({ parts, chapters, name, owner, onBack }) {
  const [phone, setPhone] = useState(smallScreen);
  const [only, setOnly] = useState(null);
  const [choosing, setChoosing] = useState(false);
  const [step, setStep] = useState(null); // { text, pct } أثناء التجهيز
  const [file, setFile] = useState(null); // { blob, name, pages, key }
  const [fail, setFail] = useState(null); // { text, print }
  const [saved, setSaved] = useState(false);
  const busy = useRef(false);
  const live = useRef(true);
  const book = useRef(null);
  const head = useRef(null);
  const store = useMemo(() => refStore(owner), [owner]);
  useEffect(() => { live.current = true; head.current?.focus({ preventScroll: true }); window.scrollTo(0, 0); return () => { live.current = false; }; }, []);

  const mine = parts.filter((p) => chapters.some((c) => c.dimension === p.key));
  const count = chapters.filter((c) => !only || c.dimension === only).length;
  const key = `${phone ? 'phone' : 'print'}:${only || ''}`;
  const ready = file?.key === key ? file : null;
  const share = ready && (isIOS() || smallScreen()) && canShare(ready);

  const make = async () => {
    if (busy.current) return; // ضغطة ثانية لا تطلب ملفًا ثانيًا
    busy.current = true;
    const show = (fn) => { if (live.current) fn(); };
    setFail(null); setSaved(false); setStep({ text: T.asking, pct: null });
    try {
      const r = await call('handbook.export', { ref: store.get() });
      if (!r?.success) return show(() => setFail({ text: r?.message || DOC_EXPORT_FAILED_AR }));
      store.set(r.book.ref);
      // ملحق الأدوات: مراسيه ووسوم أرقامه وإحالاته تُهيأ للملف كما للوحة (tool-reader.js)
      book.current = { ...r.book, tool_pages: (r.book.tool_pages || []).map((t) => ({ ...t, md: prepareToolMd(t.md).md })) };
      const out = await makeBookFile(book.current, parts, { edition: phone ? 'phone' : 'print', only, server: await pdfServer(), onProgress: (text, pct = null) => show(() => setStep({ text, pct })) });
      if (!live.current) return;
      const f = { ...out, key };
      setFile(f);
      // الحاسوب ينزّله وحده. الهاتف ينتظر ضغطة: لا يفتح نافذة المشاركة بغيرها
      if (!isIOS() && !(smallScreen() && canShare(f))) { saveBlob(f.blob, { title: f.name }); setSaved(true); }
    } catch (e) {
      console.warn('book file:', e?.code || e?.message || e);
      show(() => setFail({ text: navigator.onLine === false || e instanceof TypeError ? T.offline : T.failed, print: !!book.current }));
    } finally {
      busy.current = false;
      show(() => setStep(null));
    }
  };
  const save = async () => {
    if (share) {
      try { await navigator.share({ files: [asFile(ready)], title: ready.name }); setSaved(true); } catch (e) { if (e?.name !== 'AbortError') saveBlob(ready.blob, { title: ready.name }); }
      return;
    }
    // iPhone بلا مشاركة ملفات: يُفتح الملف في نافذة، فزر المشاركة فيها يحفظه
    saveBlob(ready.blob, { title: ready.name }, isIOS() ? window.open('', '_blank') : null);
    setSaved(true);
  };
  const print = () => {
    const win = window.open('', '_blank');
    if (!win || !writeBook(win, book.current, parts)) setFail({ text: POPUP_BLOCKED, print: true });
  };

  const option = (group, on, pick, title, note) => (
    <label className="bc-opt" key={title}>
      <input type="radio" name={group} checked={on} disabled={!!step} onChange={() => { pick(); setFail(null); setSaved(false); }} />
      <span><b>{title}</b>{note && <small>{note}</small>}</span>
    </label>
  );
  return (
    <section className="bc" aria-labelledby="bc-title">
      <div className="bc-in">
        <button type="button" className="bc-back" onClick={onBack}><i aria-hidden="true" />{T.back}</button>
        <div className="bc-vol" aria-hidden="true"><div className="bc-cover" style={{ backgroundImage: `url(${COVER})` }}><b>كتاب القائد</b><span>{T.copyOf(name)}</span></div></div>
        <div className="bc-say">
          <h1 id="bc-title" tabIndex={-1} ref={head}>{T.title}</h1>
          <p className="bc-lead">{`${BOOK_COUNT_AR.chapters(count)} على مستواك، ${T.lead}`}</p>
          <fieldset className="bc-set"><legend className="sr-only">{T.size4}</legend>
            {option('bc-size', phone, () => setPhone(true), T.phone, T.phoneNote)}
            {option('bc-size', !phone, () => setPhone(false), T.print, T.printNote)}
          </fieldset>
          {choosing && (
            <fieldset className="bc-set bc-parts"><legend>{T.what}</legend>
              {option('bc-part', !only, () => setOnly(null), T.whole)}
              {mine.map((p) => option('bc-part', only === p.key, () => setOnly(p.key), p.title))}
            </fieldset>
          )}
          <div className="bc-do">
            {step ? null : ready
              ? <button type="button" className="bc-go" onClick={save}>{share ? T.save : saved ? T.downloadAgain : T.download}</button>
              : <button type="button" className="bc-go" onClick={make}>{fail ? T.again : T.make}</button>}
            {!step && !choosing && mine.length > 1 && <button type="button" className="bc-link" onClick={() => setChoosing(true)}>{T.onePart}</button>}
            {!step && fail?.print && <button type="button" className="bc-link" onClick={print}>{T.printWindow}</button>}
          </div>
          <div className="bc-state" role="status">
            {step && <><span>{step.text}</span><i className={`bc-bar${step.pct == null ? ' is-open' : ''}`}><i style={step.pct == null ? undefined : { width: `${step.pct}%` }} /></i></>}
            {!step && ready && <span>{[saved && !share ? T.saved : `${T.ready}:`, [ready.pages && T.pages(ready.pages), T.size((ready.blob.size / 1e6).toFixed(1))].filter(Boolean).join('، ')].join(' ')}</span>}
          </div>
          {fail && <p className="bc-fail" role="alert">{fail.text}</p>}
          <p className="bc-rule">{T.rule}</p>
        </div>
      </div>
    </section>
  );
}
