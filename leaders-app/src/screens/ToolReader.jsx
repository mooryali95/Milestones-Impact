// ════════════════════════════════════════════════════════════════
// صفحة الأداة من الحقل (تصور استقبال الأدوات v2، T3، اعتمده المالك 2026-12-12)
// ════════════════════════════════════════════════════════════════
// تُرسم بدالة رسم الكتاب نفسها (Handbook.jsx render) على لوحة بالعلامة المائية التي يعيدها الخادم، بلا نص في الصفحة، وتُحجب عند
// فقدان التركيز كالكتاب. تهبط على مرساة البند المطلوب (sectionTop) وتعلّمه، وفوقها من أي فصل جاءت وطريق العودة.
// الخادم يرشّح المتن بمستوى المشارك ويرفض ما لا يخصه (tools.ts)؛ هنا العرض وحده.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { call } from '../api.js';
import { BookSkeleton, ErrorBox } from '../ui.jsx';
import { dimOf } from '../labels.js';
import { loadLogo, PART, PART_EN, render, sectionTop } from './Handbook.jsx';
import { prepareToolMd } from '../tool-reader.js';

export default function ToolReader({ me, target, onReturn = null, onBack = null }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [shield, setShield] = useState(false);
  const [mark, setMark] = useState(null);
  const canvasRef = useRef(null);
  const wrapRef = useRef(null);
  const landed = useRef(false);

  useEffect(() => {
    let live = true;
    call('tools.get', { tool_id: target.tool_id, via: 'field' }).then((r) => {
      if (!live) return;
      if (!r.success) return setError(r.message || 'تعذّر فتح الأداة');
      setData({ tool: r.tool, watermark: r.watermark, ...prepareToolMd(r.tool.md) });
    });
    return () => { live = false; };
  }, [target.tool_id]);

  const paint = useCallback(async () => {
    if (!data || !canvasRef.current || !wrapRef.current) return;
    try { await Promise.all([`400 16px "Noto Naskh Arabic"`, `700 16px "Noto Naskh Arabic"`, `700 30px "Amiri"`].map((f) => document.fonts.load(f))); } catch { /* الخط الاحتياطي */ }
    const logo = await loadLogo();
    const dim = data.tool.dimension;
    const heads = render(canvasRef.current, { title: data.tool.title, md: data.md }, data.watermark, Math.min(wrapRef.current.clientWidth, 820), {
      name: me?.participant?.full_name || '', part: `${PART[dim]} · ${dimOf(dim).title}`, partEn: PART_EN[dim], no: '◆', word: '', kicker: `${PART_EN[dim]}  ·  Toolkit`, folio: '',
    }, logo);
    if (landed.current) return;
    landed.current = true;
    const top = target.anchor ? sectionTop(heads || [], data.anchors[target.anchor]) : null;
    if (top != null && canvasRef.current) {
      const y = canvasRef.current.getBoundingClientRect().top + window.scrollY + top - 96;
      window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
      setMark({ top, at: Date.now() });
    } else {
      canvasRef.current?.closest('.book-page')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [data, me, target.anchor]);

  useEffect(() => {
    paint();
    const onResize = () => paint();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [paint]);

  // الحجب كالكتاب: فقدان التركيز يغطي الصفحة، والقائمة السياقية لا تُفتح عليها
  useEffect(() => {
    const hide = () => setShield(true);
    const show = () => setShield(false);
    const onVis = () => (document.hidden ? hide() : show());
    const block = (e) => { if (!e.target.closest?.('textarea, input')) e.preventDefault(); };
    window.addEventListener('blur', hide);
    window.addEventListener('focus', show);
    document.addEventListener('visibilitychange', onVis);
    document.addEventListener('contextmenu', block);
    return () => {
      window.removeEventListener('blur', hide);
      window.removeEventListener('focus', show);
      document.removeEventListener('visibilitychange', onVis);
      document.removeEventListener('contextmenu', block);
    };
  }, []);

  return (
    <div className="book" data-tool-reader={target.tool_id}>
      <div className="book-reader" ref={wrapRef}>
        <div className="book-seek" role="status" data-seek="tool">
          <div className="grow">
            {target.from && <small>من فصل «{target.from}» في وثيقة مبادرتك</small>}
            <b>{data ? `أداة: ${data.tool.title}` : 'صفحة الأداة'}</b>
          </div>
          {onReturn && <button type="button" className="btn ghost sm" onClick={onReturn}>{target.from ? `عد إلى «${target.from}»` : 'عد'}</button>}
          {!onReturn && onBack && <button type="button" className="btn ghost sm" onClick={onBack}>عد</button>}
        </div>
        {error && <ErrorBox message={error} />}
        {!data && !error && <BookSkeleton />}
        <div hidden={!data} className={`book-page hb-sheet${shield ? ' shield' : ''}`}>
          <canvas ref={canvasRef} role="img" aria-label={data?.tool.title || 'صفحة الأداة'} aria-describedby="tl-text-note" />
          {mark && <span key={mark.at} className="hb-seek-mark" style={{ top: `${mark.top}px` }} data-seek-mark aria-hidden="true" />}
          <p id="tl-text-note" className="sr-only">صفحة الأداة مرسومة صورةً لا يقرؤها قارئ الشاشة.</p>
          {shield && <div className="hb-cover">عد إلى الصفحة لمتابعة القراءة</div>}
        </div>
      </div>
    </div>
  );
}
