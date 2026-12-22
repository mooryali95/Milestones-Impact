// ════════════════════════════════════════════════════════════════
// وضع الفحص ملء الشاشة: الوثيقة في جانب ولوحة الفجوات في الآخر، والنقر على فجوة يقفز إلى موضعها
// ════════════════════════════════════════════════════════════════
// حوار واحد للإدارة (GapInspect.jsx) ومساحة القرار في بوابة الخبير (ExpertDecision.jsx). اللوحة تأتي من مستدعيه بدورها هو،
// فلا يعرف الحوار ما يراه كل دور. Esc يغلقه، وإعادة التركيز إلى زره على مستدعيه
import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import DocFrame from './DocFrame.jsx';
import { docScrollTo } from './doc-scroll.js';
import { GAP_PANEL_AR } from '../../supabase/functions/leaders-api/labels.js';

const CH = 'gap-inspect';
const jump = docScrollTo(CH);
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), iframe, [tabindex]:not([tabindex="-1"])';

/** @param {{ html: string, err?: string, name?: string, side: (jump: any) => any, onClose: () => void, btn?: string, muted?: string }} p */
export default function DocInspect({ html, err = '', name = '', side, onClose, btn = 'btn-sm ghost', muted = 'la-muted' }) {
  const closeRef = useRef(null);
  const box = useRef(null);
  useEffect(() => {
    closeRef.current?.focus();
    // حوار مشروط: Tab يدور داخله، والصفحة خلفه خاملة (inert) فلا يصلها التركيز ولا قارئ الشاشة
    const key = (e) => {
      if (e.key === 'Escape') { onClose(); return; }
      if (e.key !== 'Tab' || !box.current) return;
      const els = [...box.current.querySelectorAll(FOCUSABLE)].filter((el) => !el.closest('[hidden]'));
      if (!els.length) return;
      const first = els[0];
      const last = els[els.length - 1];
      const inside = box.current.contains(document.activeElement);
      if (e.shiftKey && (document.activeElement === first || !inside)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || !inside)) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', key);
    const was = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const app = document.getElementById('root');
    const wasInert = app?.inert;
    if (app) app.inert = true;
    return () => { document.removeEventListener('keydown', key); document.body.style.overflow = was; if (app) app.inert = !!wasInert; };
  }, []);
  return createPortal(
    <div ref={box} className="gap-inspect" role="dialog" aria-modal="true" aria-labelledby="gap-inspect-h" data-testid="gap-inspect">
      <header className="gap-inspect-head">
        <h2 id="gap-inspect-h">{GAP_PANEL_AR.inspectTitle}{name ? `: ${name}` : ''}</h2>
        <button ref={closeRef} type="button" className={btn} onClick={onClose} data-testid="gap-inspect-close">{GAP_PANEL_AR.inspectClose}</button>
      </header>
      <div className="gap-inspect-body">
        <section className="gap-inspect-doc" aria-label={GAP_PANEL_AR.docView}>
          {html ? <DocFrame html={html} className="gap-inspect-frame" fit={false} channel={CH} /> : <p className={muted} role="status">{err || GAP_PANEL_AR.rendering}</p>}
        </section>
        <aside className="gap-inspect-side" aria-label={GAP_PANEL_AR.title}>
          {side(html ? jump : null)}
        </aside>
      </div>
    </div>, document.body);
}
