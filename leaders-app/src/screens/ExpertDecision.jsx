// ════════════════════════════════════════════════════════════════
// صفحة قرار وثيقة المبادرة للمستشار: /x/c/<معرف المشارك> (تقرير خبراء الوثيقة، المرحلة 3)
// ════════════════════════════════════════════════════════════════
// الوثيقة والمعيار والقرار في صفحة واحدة بدل نافذة منبثقة ونموذج في بطاقة لوحة. في الحاسوب الوثيقة في عمودها والقرار لاصق
// بجوارها، وفي الجوال تبويبات «الوثيقة، ما تغيّر، القرار». بريد «بانتظار مراجعتك» يفتحها مباشرة (decisionPath).
// القائمة من xp.reviews نفسها (الأقدم أولًا)، فـ«قرر ثم التالي» وزر ] يفتحان التالية فيها. الخادم يتحقق من كل شيء كما كان.
import React, { useEffect, useMemo, useState } from 'react';
import { xpCall } from '../api.js';
import DocFrame from '../DocFrame.jsx';
import { capstoneEmbedHtml } from '../capstone-render.js';
import { postDocScroll } from '../../../shared/ui/doc-scroll.js';
import { CapstoneReviewForm, DocJourney, openInitiative, VersionChanges } from './CapstoneReview.jsx';
import { arrowStep, nextInQueue } from '../../../supabase/functions/leaders-api/decision-form.js';
import { dateAr, dateTimeAr } from '../../../supabase/functions/leaders-api/capstone.js';
import { cardApprovedAr } from '../../../supabase/functions/leaders-api/labels.js';
import { downloadDoneAr, downloadErrorAr, isIOS } from '../../../src/lib/brand/download-errors.js';

export const DECIDE_TABS = Object.freeze([['doc', 'الوثيقة'], ['changes', 'ما تغيّر'], ['decide', 'القرار']]);
export const DECIDE_AR = Object.freeze({
  back: '→ لوحتك',
  title: 'قرار وثيقة المبادرة',
  popup: 'افتحها في نافذة للطباعة ↗',
  next: 'التالية ←',
  at: (i, n) => `${i} من ${n} في قائمتك`,
  notWaiting: 'هذه الوثيقة ليست بانتظار قرارك الآن، فلا قرار عليها هنا.',
  file: 'ملف المشارك',
  noChanges: 'لا نسخة سابقة تُقارن بها، فهذا أول تقديم لها.',
  loading: 'لحظة…',
  rendering: 'تُجهَّز الوثيقة…',
  download: 'تحميل PDF',
  clean: 'تحميل نسخة نظيفة',
});

// تحميل الخبير (وثيقة المبادرة، المرحلة 4، 2026-12-09): الوثيقة النهائية موسومة بحالتها، وبلا وسم بإذن المدير وحده.
// الخادم (xp.capstone-doc-export) يفحص الإذن ويسجل كل طلب ويربط تذكرة المولّد بنوع النسخة
export async function expertDownload(pid, clean = false) {
  const ios = isIOS();
  const win = ios ? window.open('', '_blank') : null;
  try {
    const r = await xpCall('xp.capstone-doc-export', { participant_id: pid, clean });
    if (!r?.success) { win?.close(); return { err: r?.message || 'تعذّر التحميل' }; }
    const [{ finalDocument, EXPORT_PRESETS }, { downloadBest }, { stampByStage }] = await Promise.all([import('../../../src/lib/brand/institutional.js'), import('../../../src/lib/brand/pdf.js'), import('../../../src/lib/brand/stage-stamp.js')]);
    const out = stampByStage(finalDocument(r.doc, clean ? { ...EXPORT_PRESETS.send, qr: false } : EXPORT_PRESETS.send), r.stage, { clean });
    const how = await downloadBest(out.meta, out.body, { server: r.pdf, win });
    return { ok: downloadDoneAr(how, !!r.pdf, ios) };
  } catch (e) {
    win?.close();
    return { err: downloadErrorAr(e) };
  }
}

// عرض الجوال (تبويبات) بالحد نفسه الذي في CSS (.xd-tabs عند 900px وما دونها): دلالة التبويب لا تُعلن في الحاسوب حيث لا تبويب
const NARROW_Q = '(max-width: 900px)';
function useNarrow() {
  const mq = () => { try { return window.matchMedia(NARROW_Q); } catch { return null; } };
  const [narrow, setNarrow] = useState(() => !!mq()?.matches);
  useEffect(() => {
    const m = mq();
    if (!m) return undefined;
    const on = () => setNarrow(m.matches);
    on();
    m.addEventListener?.('change', on);
    return () => m.removeEventListener?.('change', on);
  }, []);
  return narrow;
}

export default function ExpertDecision({ pid, onBack, onOpen, onFile }) {
  const [r, setR] = useState(null);
  const [html, setHtml] = useState('');
  const [queue, setQueue] = useState([]);
  const [tab, setTab] = useState('doc');
  const [msg, setMsg] = useState('');
  const [dl, setDl] = useState({ busy: '', note: '' });
  const narrow = useNarrow();
  const download = async (clean) => { setDl({ busy: clean ? 'clean' : 'pdf', note: '' }); const x = await expertDownload(pid, clean); setDl({ busy: '', note: x.ok || '' }); if (x.err) setMsg(x.err); };
  // تبويب واحد في ترتيب التنقل (roving tabindex)، والأسهم باتجاه الصفحة تنقل وتختار
  const tabKeys = (e) => {
    const step = arrowStep(e.key, (() => { try { return getComputedStyle(e.currentTarget).direction !== 'ltr'; } catch { return true; } })());
    if (!step) return;
    e.preventDefault();
    const n = DECIDE_TABS.length;
    const at = Math.max(0, DECIDE_TABS.findIndex(([k]) => k === tab));
    const to = step === 'first' ? 0 : step === 'last' ? n - 1 : (at + step + n) % n;
    setTab(DECIDE_TABS[to][0]);
    e.currentTarget.querySelectorAll('[role="tab"]')[to]?.focus();
  };
  // دلالة اللوح: تبويب في الجوال، وقسم مسمّى في الحاسوب
  const pane = (k) => (narrow ? { role: 'tabpanel', 'aria-labelledby': `xd-tab-${k}` } : { 'aria-label': DECIDE_TABS.find(([x]) => x === k)[1] });
  const load = () => {
    setR(null); setHtml(''); setMsg('');
    return xpCall('xp.capstone-doc', { participant_id: pid }).then((x) => setR(x), (e) => setR({ success: false, message: e.message }));
  };
  useEffect(() => { load(); setTab('doc'); try { window.scrollTo(0, 0); } catch { /* بيئة بلا تمرير */ } }, [pid]);
  // القائمة نفسها التي في اللوحة (xp.reviews): ترتيبها وموضع هذه الوثيقة منها، وما يليها
  useEffect(() => { let on = true; xpCall('xp.reviews', { part: 'queue' }).then((d) => { if (on && d?.success) setQueue((d.capstones || []).map((c) => ({ id: c.participant_id, name: c.participants?.full_name || '' }))); }, () => null); return () => { on = false; }; }, [pid]);
  useEffect(() => {
    if (!r?.success || !r.doc) return undefined;
    let on = true;
    capstoneEmbedHtml(r.doc, { keepReadiness: true, kind: 'reader', annex: true, empties: true }).then((x) => { if (on) setHtml(x.html || ''); if (on && x.blocked) setMsg(x.message || ''); }, () => null);
    return () => { on = false; };
  }, [r]);
  // رابط دليل في لوحة الفجوات (م4): في الجوال ينتقل إلى تبويب الوثيقة أولًا ثم يقفز بعد ظهورها
  const jump = (target) => {
    if (narrow && tab !== 'doc') { setTab('doc'); setTimeout(() => postDocScroll(target), 80); return; }
    postDocScroll(target);
  };
  const hiddenKeys = (r?.doc?.sections || []).filter((x) => x.draft_hidden).map((x) => x.key);
  const ids = queue.map((q) => q.id);
  const next = useMemo(() => nextInQueue(ids, pid), [ids.join(','), pid]);
  const at = ids.indexOf(pid);
  const status = r?.doc?.meta?.status || null;
  const name = r?.doc?.meta?.participant?.name || queue.find((q) => q.id === pid)?.name || '';
  // بانتظار قراره: الحالة من الوثيقة، وإلا فالمعيار الذي لا يرسله الخادم إلا للمراجع الفعلي والوثيقة بانتظار قراره
  const waiting = status === 'submitted' || (!status && Array.isArray(r?.rubric));
  // ما تغيّر ومسيرة الوثيقة في عمود واحد: تبويب في الجوال، وفوق القرار في الحاسوب
  const changes = (
    <section className="card stack xd-changes" aria-label="ما تغيّر" data-testid="xd-changes">
      {r?.changes ? <VersionChanges changes={r.changes} onJump={html ? jump : null} hidden={hiddenKeys} /> : <p className="small muted">{DECIDE_AR.noChanges}</p>}
      <DocJourney pid={pid} onJump={html ? jump : null} hidden={hiddenKeys} />
    </section>
  );
  return (
    <div className="page xd" data-tab={tab} data-testid="expert-decision">
      <header className="xd-head">
        <button type="button" className="link small" onClick={() => onBack()}>{DECIDE_AR.back}</button>
        <div className="xd-title">
          <h1 className="as-h3">{DECIDE_AR.title}{name ? <>: <bdi>{name}</bdi></> : null}</h1>
          <small className="muted">
            {at >= 0 ? DECIDE_AR.at(at + 1, ids.length) : null}
            {r?.doc?.meta?.submitted_at ? `${at >= 0 ? ' · ' : ''}قُدّمت ${dateTimeAr(r.doc.meta.submitted_at)}` : null}
          </small>
          {/* البطاقة معتمدة ومتى ومن بصفته (تصور البطاقة والوثيقة، المرحلة 4): من خطوة البطاقة في capstonePath عبر file.ts */}
          {r?.card_approval && <small className="muted" data-testid="xd-card-approved">{cardApprovedAr({ date: r.card_approval.at ? dateAr(r.card_approval.at) : '', role: r.card_approval.by_role })}</small>}
        </div>
        <span className="row">
          <button type="button" className="link small" onClick={async () => { const m = await openInitiative(pid); if (m) setMsg(m); }}>{DECIDE_AR.popup}</button>
          {r?.success && <button type="button" className="link small" disabled={!!dl.busy} onClick={() => download(false)} data-testid="xd-download">{dl.busy === 'pdf' ? DECIDE_AR.loading : DECIDE_AR.download}</button>}
          {r?.success && r.clean_download && <button type="button" className="link small" disabled={!!dl.busy} onClick={() => download(true)} data-testid="xd-download-clean">{dl.busy === 'clean' ? DECIDE_AR.loading : DECIDE_AR.clean}</button>}
          {onFile && <button type="button" className="link small" onClick={() => onFile(pid)}>{DECIDE_AR.file}</button>}
          {next && <button type="button" className="btn ghost sm" onClick={() => onOpen(next)} data-testid="xd-next" title="الوثيقة التالية (])">{DECIDE_AR.next}</button>}
        </span>
      </header>
      {msg && <p className="alert err small" role="alert">{msg}</p>}
      {dl.note && <p className="alert ok small" role="status" data-testid="xd-download-done">{dl.note}</p>}
      {/* تبويبات الجوال: الوثيقة، وما تغيّر، والقرار. في الحاسوب تظهر الأقسام الثلاثة معًا فلا تُرسم */}
      <div className="xd-tabs" role="tablist" aria-label="أقسام صفحة القرار" onKeyDown={tabKeys}>
        {DECIDE_TABS.map(([k, l]) => <button key={k} type="button" role="tab" id={`xd-tab-${k}`} aria-selected={tab === k} aria-controls={`xd-pane-${k}`} tabIndex={tab === k ? 0 : -1} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}
      </div>
      {!r ? <p className="small muted">{DECIDE_AR.loading}</p> : !r.success ? <p className="alert err" role="alert">{r.message}</p> : (
        <div className="xd-grid">
          <section className="xd-doc" id="xd-pane-doc" {...pane('doc')}>
            {html ? <DocFrame html={html} className="xd-frame" /> : <p className="small muted">{DECIDE_AR.rendering}</p>}
          </section>
          <aside className="xd-rail" aria-label="القرار">
            <div id="xd-pane-changes" className="xd-pane-changes" {...(narrow ? pane('changes') : {})}>{changes}</div>
            <section className="card stack xd-decide" id="xd-pane-decide" {...pane('decide')}>
              {waiting
                ? <CapstoneReviewForm pid={pid} loaded={r} showChanges={false} onJump={html ? jump : null} globalKeys hasNext={!!next} onNext={next ? () => onOpen(next) : null} onReload={load}
                  onDone={(m, o) => (o?.andNext && next && !o?.stale ? onOpen(next, m) : onBack(m))} />
                : <p className="small muted" data-testid="xd-not-waiting">{DECIDE_AR.notWaiting}</p>}
            </section>
          </aside>
        </div>
      )}
    </div>
  );
}

