// ════════════════════════════════════════════════════════════════
// صفحة قرار وثيقة المبادرة للمستشار: /x/c/<معرف المشارك> (تقرير خبراء الوثيقة، المرحلة 3)
// ════════════════════════════════════════════════════════════════
// ثلاث مناطق في الحاسوب الواسع: الطابور (WorkQueue.jsx)، والوثيقة، ثم ما تغيّر والفجوات والقرار لاصقًا بجوارها. وفي الجوال عمود
// واحد بتبويبات «الوثيقة، ما تغيّر، القرار» وأفعال القرار في شريط أسفله. بريد «بانتظار مراجعتك» يفتحها مباشرة (decisionPath).
// الطابور طابور «صندوقك» (بطاقات ووثائق)، فـ«قرر ثم التالي» وزر ] يفتحان ما يلي أيًا كان نوعه. الخادم يتحقق من كل شيء كما كان.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { xpCall } from '../api.js';
import DocFrame from '../DocFrame.jsx';
import DocInspect from '../../../shared/ui/DocInspect.jsx';
import { capstoneEmbedHtml } from '../capstone-render.js';
import { postDocScroll } from '../../../shared/ui/doc-scroll.js';
import { CapstoneReviewForm, DocJourney, FrameworkCriteria, openInitiative, reviewContext, VersionChanges } from './CapstoneReview.jsx';
import { Scope, useWorkQueue, WorkBar, WorkList } from './WorkQueue.jsx';
import { arrowStep, nextInQueue } from '../../../supabase/functions/leaders-api/decision-form.js';
import { dateAr, dateTimeAr } from '../../../supabase/functions/leaders-api/capstone.js';
import { cardApprovedAr, XP_QUEUE_AR, XP_SUP_AR, XP_WORK_AR as T } from '../../../supabase/functions/leaders-api/labels.js';
import { downloadDoneAr, downloadErrorAr, isIOS } from '../../../src/lib/brand/download-errors.js';

// تحميل الخبير (وثيقة المبادرة، المرحلة 4، 2026-12-09): الوثيقة النهائية موسومة بحالتها، وبلا وسم بإذن المدير وحده.
// الخادم (xp.capstone-doc-export) يفحص الإذن ويسجل كل طلب ويربط تذكرة المولّد بنوع النسخة
export async function expertDownload(pid, clean = false) {
  const ios = isIOS();
  const win = ios ? window.open('', '_blank') : null;
  try {
    const r = await xpCall('xp.capstone-doc-export', { participant_id: pid, clean });
    if (!r?.success) { win?.close(); return { err: r?.message || T.downloadFailed }; }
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

// settled وonLost وonLate: من اللوحة. ما قُرّر لا يعود منتظرًا في القائمة، وما لم يُحفظ بعد المغادرة يُقال باسم صاحبه
export default function ExpertDecision({ pid, onBack, onOpen, onFile, backLabel = undefined, settled = null, onLost = null, onLate = null }) {
  // الرد لصاحبه وحده: got يحمل معرّف المشارك، فلا يُعرض مستند غيره ولا نموذج قراره ولو سبق ردٌّ ردًّا
  const [got, setGot] = useState(null);
  const r = got?.pid === pid ? got.r : null;
  const ask = useRef(0);
  const [made, setMade] = useState(null);
  const html = r && made?.r === r ? made.html : '';
  const [inspect, setInspect] = useState(false);
  const key = `doc:${pid}`;
  const rows = useWorkQueue(pid, key, settled);
  const [tab, setTab] = useState('doc');
  const [msg, setMsg] = useState('');
  const [dl, setDl] = useState({ busy: '', note: '' });
  const inspectBtn = useRef(null);
  const title = useRef(null);
  const opened = useRef(false);
  const narrow = useNarrow();
  const download = async (clean) => { setDl({ busy: clean ? 'clean' : 'pdf', note: '' }); const x = await expertDownload(pid, clean); setDl({ busy: '', note: x.ok || '' }); if (x.err) setMsg(x.err); };
  // تبويب واحد في ترتيب التنقل (roving tabindex)، والأسهم باتجاه الصفحة تنقل وتختار
  const tabKeys = (e) => {
    const step = arrowStep(e.key, (() => { try { return getComputedStyle(e.currentTarget).direction !== 'ltr'; } catch { return true; } })());
    if (!step) return;
    e.preventDefault();
    const n = T.tabs.length;
    const at = Math.max(0, T.tabs.findIndex(([k]) => k === tab));
    const to = step === 'first' ? 0 : step === 'last' ? n - 1 : (at + step + n) % n;
    setTab(T.tabs[to][0]);
    e.currentTarget.querySelectorAll('[role="tab"]')[to]?.focus();
  };
  // دلالة اللوح: تبويب في الجوال، وقسم مسمّى في الحاسوب
  const pane = (k) => (narrow ? { role: 'tabpanel', 'aria-labelledby': `xd-tab-${k}` } : { 'aria-label': T.tabs.find(([x]) => x === k)[1] });
  const load = () => {
    const n = ++ask.current;
    const put = (x) => { if (ask.current === n) setGot({ pid, r: x }); };
    setGot(null); setMsg('');
    return xpCall('xp.capstone-doc', { participant_id: pid }).then(put, (e) => put({ success: false, message: e.message }));
  };
  useEffect(() => {
    load(); setTab('doc'); setInspect(false);
    try { window.scrollTo(0, 0); } catch { /* بيئة بلا تمرير */ }
    // الانتقال في الطابور يأخذ عنوانَ الجديد التركيزُ، لا أول فتح للصفحة برابطها
    if (opened.current || history.state?.xpFromList) title.current?.focus({ preventScroll: true });
    opened.current = true;
    return () => { ask.current += 1; };
  }, [pid]);
  useEffect(() => {
    if (!r?.success || !r.doc) return undefined;
    let on = true;
    capstoneEmbedHtml(r.doc, { keepReadiness: true, kind: 'reader', annex: true, empties: true }).then((x) => { if (on) setMade({ r, html: x.html || '' }); if (on && x.blocked) setMsg(x.message || ''); }, () => null);
    return () => { on = false; };
  }, [r]);
  // رابط دليل في لوحة الفجوات (م4): في الجوال ينتقل إلى تبويب الوثيقة أولًا ثم يقفز بعد ظهورها
  const jump = (target) => {
    if (narrow && tab !== 'doc') { setTab('doc'); setTimeout(() => postDocScroll(target), 80); return; }
    postDocScroll(target);
  };
  const hiddenKeys = (r?.doc?.sections || []).filter((x) => x.draft_hidden).map((x) => x.key);
  // «التالي» بعد القرار: ما يلي هذه في الطابور ثم ما قبلها، بطاقةً كان أو وثيقة
  const next = useMemo(() => { const k = nextInQueue(rows.map((x) => x.key), key); return rows.find((x) => x.key === k) || null; }, [rows, key]);
  const status = r?.doc?.meta?.status || null;
  const name = r?.doc?.meta?.participant?.name || rows.find((x) => x.key === key)?.name || '';
  // بانتظار قراره: الحالة من الوثيقة، وإلا فالمعيار الذي لا يرسله الخادم إلا للمراجع الفعلي والوثيقة بانتظار قراره
  const waiting = status === 'submitted' || (!status && Array.isArray(r?.rubric));
  // ما تغيّر ومسيرة الوثيقة في عمود واحد: تبويب في الجوال، وفوق القرار في الحاسوب
  const changes = (
    <section className="card stack xd-changes" aria-label={T.tabs[1][1]} data-testid="xd-changes">
      {r?.changes ? <VersionChanges changes={r.changes} onJump={html ? jump : null} hidden={hiddenKeys} /> : <p className="small muted">{T.noChanges}</p>}
      <DocJourney pid={pid} onJump={html ? jump : null} hidden={hiddenKeys} />
    </section>
  );
  return (
    <div className="page xd" data-tab={tab} data-testid="expert-decision">
      <header className="xd-head">
        <WorkBar rows={rows} current={key} onOpen={onOpen} onBack={onBack} backLabel={backLabel} />
        <div className="xd-title">
          <h1 className="as-h3" ref={title} tabIndex={-1}>{T.title}{name ? <>: <bdi>{name}</bdi></> : null}</h1>
          {r?.success && <Scope x={r} />}
          {r?.doc?.meta?.submitted_at && <small className="muted">{T.submitted(dateTimeAr(r.doc.meta.submitted_at))}</small>}
          {/* البطاقة معتمدة ومتى ومن بصفته (تصور البطاقة والوثيقة، المرحلة 4): من خطوة البطاقة في capstonePath عبر file.ts */}
          {r?.card_approval && <small className="muted" data-testid="xd-card-approved">{cardApprovedAr({ date: r.card_approval.at ? dateAr(r.card_approval.at) : '', role: r.card_approval.by_role })}</small>}
        </div>
        <span className="row wrap xd-links">
          {html && <button type="button" className="link small" ref={inspectBtn} onClick={() => setInspect(true)} data-testid="xd-inspect">{T.inspect}</button>}
          <button type="button" className="link small" onClick={async () => { const m = await openInitiative(pid); if (m) setMsg(m); }}>{T.popup}</button>
          {r?.success && <button type="button" className="link small" disabled={!!dl.busy} onClick={() => download(false)} data-testid="xd-download">{dl.busy === 'pdf' ? T.loading : T.download}</button>}
          {r?.success && r.clean_download && <button type="button" className="link small" disabled={!!dl.busy} onClick={() => download(true)} data-testid="xd-download-clean">{dl.busy === 'clean' ? T.loading : T.clean}</button>}
          {onFile && <button type="button" className="link small" onClick={() => onFile(pid)}>{T.file}</button>}
        </span>
      </header>
      {msg && <p className="alert err small" role="alert">{msg}</p>}
      {dl.note && <p className="alert ok small" role="status" data-testid="xd-download-done">{dl.note}</p>}
      {/* تبويبات الجوال: الوثيقة، وما تغيّر، والقرار. في الحاسوب تظهر الأقسام الثلاثة معًا فلا تُرسم */}
      <div className="xd-tabs" role="tablist" aria-label={T.tabsAria} onKeyDown={tabKeys}>
        {T.tabs.map(([k, l]) => <button key={k} type="button" role="tab" id={`xd-tab-${k}`} aria-selected={tab === k} aria-controls={`xd-pane-${k}`} tabIndex={tab === k ? 0 : -1} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}
      </div>
      {r && !r.success && <p className="alert err" role="alert">{r.message}</p>}
      {/* الشبكة قائمة والوثيقة تُحمَّل: القائمة لا تختفي وتعود، ولا يضيع موضع التركيز */}
      {(!r || r.success || rows.length > 1) && (
        <div className={`xd-grid${rows.length > 1 ? ' has-queue' : ''}`} aria-busy={!r || undefined}>
          <WorkList rows={rows} current={key} onOpen={onOpen} />
          {!r && <p className="small muted xd-wait" role="status">{T.loading}</p>}
          {r?.success && <><section className="xd-doc" id="xd-pane-doc" {...pane('doc')}>
            {html ? <DocFrame html={html} className="xd-frame" /> : <p className="small muted">{T.rendering}</p>}
          </section>
          <aside className="xd-rail" aria-label={T.decision}>
            <div id="xd-pane-changes" className="xd-pane-changes" {...(narrow ? pane('changes') : {})}>{changes}</div>
            <section className="card stack xd-decide" id="xd-pane-decide" {...pane('decide')}>
              {waiting
                ? <CapstoneReviewForm pid={pid} loaded={r} showChanges={false} onJump={html ? jump : null} globalKeys hasNext={!!next} onNext={next ? () => onOpen(next) : null} onReload={load}
                  onTrack={(state, { left }) => { if (state === 'wait') settled?.hold(key); else if (state === 'saved') { settled?.done(key); if (left) onLate?.(); } else settled?.drop(key); }}
                  onLost={(x) => onLost?.(XP_SUP_AR.lost(name, x?.message || XP_QUEUE_AR.retry))}
                  onDone={(m, o) => (o?.andNext && next && !o?.stale ? onOpen(next, m) : onBack(m))} />
                : <p className="small muted" data-testid="xd-not-waiting">{T.notWaiting}</p>}
            </section>
          </aside></>}
        </div>
      )}
      {/* الفحص ملء الشاشة بالحوار المشترك مع الإدارة: الوثيقة والفجوات بدور الخبير كما يحسبه الخادم (reviewContext) */}
      {inspect && html && <DocInspect html={html} name={name} onClose={() => { setInspect(false); requestAnimationFrame(() => inspectBtn.current?.focus()); }} btn="btn ghost sm" muted="muted"
        side={(go) => <FrameworkCriteria x={reviewContext(r)} onJump={go} />} />}
    </div>
  );
}

