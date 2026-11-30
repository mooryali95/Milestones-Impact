// ════════════════════════════════════════════════════════════════
// شارة «حساب تجريبي» وأدوات التخطي (تصور الحساب التجريبي 2026-11-19، المرحلة 1، البندان 4.3 و4.6)
// ════════════════════════════════════════════════════════════════
// وحساب الدفعة (المرحلة 2) يسمّي دفعته بجانب الشارة، فيعرف المقدِّم والحاضرون رحلة أي دفعة تُعرض.
// شريط ثابت تحت الترويسة في كل شاشة من الحساب التجريبي، لا يُغلق، سواء فُتح الحساب من لوحة الإدارة أو برابط تجربة
// (ولرابط التجربة سطر «وقد يراه غيرك» لأن الحساب واحد مشترك). فيه «تخطَّ هذه المرحلة» و«افتح كل المراحل»، ورابط صغير
// «أعد من البداية» بتأكيد في الشريط نفسه. الأزرار
// يطلبان من الخادم، والخادم هو الحارس (للحساب التجريبي وحده، على صف صاحب الجلسة): إخفاؤهما هنا ليس الحماية.
// نص الشارة وحكم المرحلة الحالية من demo-stage.js، المصدر نفسه الذي يقرؤه الخادم.
import React, { useEffect, useRef, useState } from 'react';
import { call } from './api.js';
import { TOUR_CLOSED, TOUR_RESUME, tourClosed } from './LiveTour.jsx';
import { gateDone } from './gates.js';
import { demoCohortLabel, DEMO_BADGE_LINE_AR, DEMO_NAME_AR, DEMO_RESTART_AR, DEMO_RESTART_ASK_AR, DEMO_RESTART_ASK_SHARED_AR, DEMO_SHARED_LINE_AR, demoLockedStages, demoSkipTarget } from '../../supabase/functions/leaders-api/demo-stage.js';

/** ما يعرضه الشريط لهذا الحساب الآن: المرحلة التي يتخطاها الزر، وهل بقي ما يُفتح */
export function demoBarState(me) {
  const approved = !!me?.profile?.approved;
  const target = demoSkipTarget({ profileDone: gateDone(me, 'profile'), approved, journey: me?.journey || [] });
  return { target, canOpenAll: target.kind === 'stage' && demoLockedStages(me?.journey).length > 0, allOpen: approved && demoLockedStages(me?.journey).length === 0 };
}

export default function DemoBar({ me, shared, onUpdate, onRestart }) {
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  // «أعد من البداية» بتأكيد في الشريط نفسه: سطر بما يُمسح وما يبقى، ثم زران
  const [asking, setAsking] = useState(false);
  // على الهاتف الشريط سطر واحد، وأدواته خلف «الأدوات» (شكوى المالك 2026-11-30: الشريط كان يأكل ربع الشاشة)
  const [more, setMore] = useState(false);
  // «الجولة الحيّة» في الأدوات حين أُغلقت الجولة وحدها، فتُستأنف من هنا
  const [closed, setClosed] = useState(tourClosed);
  useEffect(() => { const on = () => setClosed(true); window.addEventListener(TOUR_CLOSED, on); return () => window.removeEventListener(TOUR_CLOSED, on); }, []);
  // ارتفاع الشريط الفعلي في --demo-h، فتثبت بطاقة «خط الوثيقة» تحته مفتوحًا ومطويًا وعلى كل العروض
  const box = useRef(null);
  useEffect(() => {
    const el = box.current; const root = document.documentElement;
    if (!el) return undefined;
    const set = () => root.style.setProperty('--demo-h', `${el.offsetHeight}px`);
    set();
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(set) : null;
    ro?.observe(el);
    return () => { ro?.disconnect(); root.style.removeProperty('--demo-h'); };
  }, []);
  const { target, canOpenAll, allOpen } = demoBarState(me);
  // اسم الدفعة التي أُنشئ لها الحساب (المرحلة 2): من دفعة الحساب نفسها كما يراها أي عضو (me.cohort). الحساب العام بلا اسم
  const cohort = demoCohortLabel(me?.cohort?.name);
  const run = async (action) => {
    setBusy(action); setErr('');
    const r = await call(action);
    setBusy('');
    if (r.success) { onUpdate(r); if (action === 'demo.restart') { setAsking(false); onRestart?.(); } } else setErr(r.message || 'تعذّر التنفيذ، حاول مرة أخرى');
  };
  return (
    <div ref={box} className={`demo-bar${more || asking ? ' open' : ''}`} role="region" aria-label={DEMO_NAME_AR} data-testid="demo-bar">
      <div className="demo-bar-in">
        <p className="demo-bar-id">
          <b className="demo-badge" data-testid="demo-badge">{DEMO_NAME_AR}</b>
          {cohort && <b className="demo-cohort" data-testid="demo-cohort">{cohort}</b>}
          <button type="button" className="demo-more" data-testid="demo-more" aria-expanded={more || asking} onClick={() => setMore((v) => !v)}>{more || asking ? 'الأدوات ⌃' : 'الأدوات ⌄'}</button>
          <span className="demo-line">{DEMO_BADGE_LINE_AR}{shared ? `، ${DEMO_SHARED_LINE_AR}` : ''}.</span>
          {!asking && <button type="button" className="demo-restart" disabled={!!busy} onClick={() => { setErr(''); setAsking(true); }}>{DEMO_RESTART_AR}</button>}
        </p>
        {asking ? (
          <div className="demo-ask" role="alertdialog" aria-label={DEMO_RESTART_AR} data-testid="demo-restart-ask">
            <span>{shared ? DEMO_RESTART_ASK_SHARED_AR : DEMO_RESTART_ASK_AR}</span>
            <button type="button" className="demo-btn" disabled={!!busy} onClick={() => run('demo.restart')}>{busy === 'demo.restart' ? 'لحظة…' : 'نعم، أعد من البداية'}</button>
            <button type="button" className="demo-btn ghost" disabled={!!busy} onClick={() => setAsking(false)}>تراجع</button>
          </div>
        ) : (
        <div className="demo-tools">
          {target.kind !== 'none' && <span className="demo-cur" data-testid="demo-current">المرحلة الحالية: <b>{target.title}</b></span>}
          {target.kind === 'none' && <span className="demo-cur" data-testid="demo-current">تخطيت كل المراحل</span>}
          {target.kind !== 'none' && <button type="button" className="demo-btn" disabled={!!busy} onClick={() => run('demo.skip-stage')}>{busy === 'demo.skip-stage' ? 'لحظة…' : 'تخطَّ هذه المرحلة'}</button>}
          {canOpenAll && <button type="button" className="demo-btn ghost" disabled={!!busy} onClick={() => run('demo.open-all')}>{busy === 'demo.open-all' ? 'لحظة…' : 'افتح كل المراحل'}</button>}
          {closed && <button type="button" className="demo-btn ghost" onClick={() => { window.dispatchEvent(new CustomEvent(TOUR_RESUME)); setClosed(false); setMore(false); }}>استأنف الجولة الحيّة</button>}
          {!canOpenAll && allOpen && target.kind === 'stage' && <span className="demo-open-note" data-testid="demo-all-open">كل المراحل مفتوحة</span>}
        </div>
        )}
        {err && <p className="demo-err" role="alert">{err}</p>}
      </div>
    </div>
  );
}
