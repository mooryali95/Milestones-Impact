// ════════════════════════════════════════════════════════════════
// الوثيقة داخل الصفحة: إطار بارتفاع محتواها يعزل تنسيقها عن الصفحة، ولا تمرير داخل تمرير
// ════════════════════════════════════════════════════════════════
// مصدر واحد لقارئ رابط المشاركة (SharedInitiative) وصفحة قرار المستشار (ExpertDecision) ووثيقة الإدارة ووضع الفحص.
// html من documentHtml بخيار embed. jump: يسمع قفزات لوحة الفجوات (doc-scroll.js)
import React, { useEffect, useRef } from 'react';
import { listenDocScroll } from './doc-scroll.js';

export default function DocFrame({ html, title = 'وثيقة المبادرة', className = 'si-frame', jump = true, fit: fitOn = true }) {
  const ref = useRef(null);
  const fit = () => { if (!fitOn) return; const f = ref.current; const h = f?.contentDocument?.documentElement?.scrollHeight; if (h) f.style.height = `${h + 8}px`; };
  useEffect(() => {
    const f = ref.current;
    if (!f) return undefined;
    const t = setInterval(fit, 800);
    const stop = setTimeout(() => clearInterval(t), 8000);
    window.addEventListener('resize', fit);
    return () => { clearInterval(t); clearTimeout(stop); window.removeEventListener('resize', fit); };
  }, [html]);
  useEffect(() => (jump ? listenDocScroll(() => ref.current?.contentDocument, window, fit) : undefined), [jump]);
  return <iframe ref={ref} className={className} title={title} srcDoc={html} onLoad={fit} data-testid="doc-frame" />;
}
