// ════════════════════════════════════════════════════════════════
// صفحة قرار وثيقة المبادرة للمستشار: /x/c/<معرف المشارك> (تقرير خبراء الوثيقة، المرحلة 3)
// ════════════════════════════════════════════════════════════════
// ثلاث مناطق في الحاسوب الواسع: الطابور (WorkQueue.jsx)، والوثيقة، ثم ما تغيّر والفجوات والقرار لاصقًا بجوارها. وفي الجوال عمود
// واحد بتبويبات «الوثيقة، ما تغيّر، القرار» وأفعال القرار في شريط أسفله. بريد «بانتظار مراجعتك» يفتحها مباشرة (decisionPath).
// والهاتف (620px فأقل): الوثيقة هي الصفحة، وزر أسفلها يفتح القرار خطوات فوقها (DecisionPhone.jsx)، فالعودة إليها في موضعها.
// الطابور طابور «صندوقك» (بطاقات ووثائق)، فـ«قرر ثم التالي» وزر ] يفتحان ما يلي أيًا كان نوعه. الخادم يتحقق من كل شيء كما كان.
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { xpCall } from '../api.js';
import DocFrame from '../DocFrame.jsx';
import DocInspect from '../../../shared/ui/DocInspect.jsx';
import { capstoneEmbedHtml } from '../capstone-render.js';
import { docTarget, postDocScroll } from '../../../shared/ui/doc-scroll.js';
import { CapstoneReviewForm, DocJourney, FrameworkCriteria, openInitiative, reviewContext, VersionChanges } from './CapstoneReview.jsx';
import { workPos } from '../xp-queue.js';
import { Scope, useWorkQueue, WorkBar, WorkList } from './WorkQueue.jsx';
import { arrowStep, nextInQueue } from '../../../supabase/functions/leaders-api/decision-form.js';
import { dateAr, dateTimeAr } from '../../../supabase/functions/leaders-api/capstone.js';
import { cardApprovedAr, XP_QUEUE_AR, XP_SUP_AR, XP_WORK_AR as T } from '../../../supabase/functions/leaders-api/labels.js';
import { dismissSheets } from '../ConfirmDialog.jsx';
import { Row, RowLink } from '../step.jsx';
import { trapTab, usePhone, useSheetHistory, useSheetShell } from '../xp-sheet.js';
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

export const DECISION_PAGE_AR = Object.freeze({
  title: 'وثيقة', more: 'المزيد', go: 'انتقل إلى القرار', again: 'عد إلى القرار', doc: '→ الوثيقة', journey: 'مسيرة الوثيقة', read: 'المعايير والفجوات',
  next: 'التالي في قائمتك', prev: 'السابق في قائمتك',
  sending: 'يُرسل قرارك بعد ثوانٍ. للتراجع عد إليه.',
});
const D = DECISION_PAGE_AR;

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
  const phone = usePhone();
  // الهاتف: «القرار» و«ما تغيّر» صفحة فوق الوثيقة لها مدخل في سجل المتصفح، فزر الرجوع يعود إلى الوثيقة في موضعها
  const sheet = phone && tab !== 'doc' && !!r?.success;
  // ما تحتها خامل (inert) ما دامت مفتوحة، فلا يصله اللمس ولا قارئ الشاشة. بلا aria-modal: راصد النوافذ العام يعيد التركيز بتمرير، فيضيع موضع القراءة
  const under = sheet ? { inert: '' } : {};
  const rail = useRef(null);
  const spot = useRef({});
  const goBtn = useRef(null);
  const [began, setBegan] = useState(false);
  // قرار أُكّد وأُغلقت صفحته قبل انتهاء العدّ: سطر يقوله فوق الزر، وإن تعذّر حفظه فُتحت صفحته على سببه
  const [waits, setWaits] = useState(false);
  const now = useRef({});
  now.current = { sheet, phone };
  const openSheet = (k) => { setTab(k); if (k === 'decide') setBegan(true); };
  const closeSheet = () => { if (rail.current) spot.current[tab] = rail.current.scrollTop; setTab('doc'); };
  useSheetHistory(sheet, () => { dismissSheets(); closeSheet(); });
  useSheetShell(sheet);
  // تحديث الصفحة وهي مفتوحة يبقي مدخلها بلا ورقة: يُستهلك، فلا يقع عليه الرجوع بعد القرار
  useEffect(() => { try { if (history.state?.xpSheet) history.back(); } catch { /* لا سجل */ } }, []);
  useLayoutEffect(() => {
    if (!sheet) return undefined;
    if (rail.current) rail.current.scrollTop = spot.current[tab] || 0;
    (rail.current?.querySelector(`#xd-pane-${tab} h2[tabindex="-1"]`) || rail.current?.querySelector('.bl-back'))?.focus({ preventScroll: true });
    const box = rail.current;
    // التركيز يعود إلى زر القرار حين تُغلق، إن كان فيها أو ضاع بإخفائها
    return () => { setTimeout(() => { const el = document.activeElement; if (el === document.body || box?.contains(el)) goBtn.current?.focus({ preventScroll: true }); }, 0); };
  }, [sheet, tab]);
  // مغادرة الصفحة والصفحة العلوية مفتوحة: يُستهلك مدخلها أولًا، فلا يقع الرجوع عليه بدل مدخل الصفحة
  // وحالها يُقرأ الآن لا لحظة التأكيد: قد يُدار الهاتف بينهما
  const leave = (go) => {
    if (!now.current.sheet) { go(); return; }
    let done = false;
    const once = () => { if (done) return; done = true; window.removeEventListener('popstate', once); clearTimeout(t); go(); };
    const t = setTimeout(once, 400);
    window.addEventListener('popstate', once);
    closeSheet();
  };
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
  const pane = (k) => (phone ? { hidden: k !== 'doc' && tab !== k, 'aria-label': T.tabs.find(([x]) => x === k)[1] } : narrow ? { role: 'tabpanel', 'aria-labelledby': `xd-tab-${k}` } : { 'aria-label': T.tabs.find(([x]) => x === k)[1] });
  const load = () => {
    const n = ++ask.current;
    const put = (x) => { if (ask.current === n) setGot({ pid, r: x }); };
    setGot(null); setMsg('');
    return xpCall('xp.capstone-doc', { participant_id: pid }).then(put, (e) => put({ success: false, message: e.message }));
  };
  useEffect(() => {
    load(); setTab('doc'); setInspect(false); setBegan(false); setWaits(false); spot.current = {};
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
  // قائمة مواضع: أول ما رُسم منها في الوثيقة
  const jump = (to) => {
    const drawn = document.querySelector('.xd-doc iframe')?.contentDocument;
    const target = Array.isArray(to) ? to.find((x) => docTarget(drawn, x)) || to[0] : to;
    if (narrow && tab !== 'doc') { if (sheet) closeSheet(); else setTab('doc'); setTimeout(() => postDocScroll(target), 80); return; }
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
    <section className={phone ? 'stack xd-changes' : 'card stack xd-changes'} aria-label={T.tabs[1][1]} data-testid="xd-changes">
      {phone && <h2 className="dp-title" tabIndex={-1}>{T.tabs[1][1]}</h2>}
      {r?.changes ? <VersionChanges changes={r.changes} onJump={html ? jump : null} hidden={hiddenKeys} /> : <p className="small muted">{T.noChanges}</p>}
      <DocJourney pid={pid} onJump={html ? jump : null} hidden={hiddenKeys} />
    </section>
  );
  const at = workPos(rows, key);
  const about = `${D.title} ${name}${r?.cohort_name ? `، ${r.cohort_name}` : ''}`;
  // الهاتف: ما سوى القراءة والقرار في سطر «المزيد» واحد
  const phoneLinks = r?.success ? (
    <div className="xd-more">
      {r.changes && <RowLink title={T.tabs[1][1]} onClick={() => openSheet('changes')} data-testid="xd-open-changes" />}
      <Row id="more" title={D.more}>
        {html && <button type="button" className="stp-row stp-go" ref={inspectBtn} onClick={() => setInspect(true)} data-testid="xd-inspect"><span>{T.inspect}</span></button>}
        <RowLink title={T.popup} onClick={async () => { const m = await openInitiative(pid); if (m) setMsg(m); }} />
        <RowLink title={dl.busy === 'pdf' ? T.loading : T.download} disabled={!!dl.busy} onClick={() => download(false)} data-testid="xd-download" />
        {r.clean_download && <RowLink title={dl.busy === 'clean' ? T.loading : T.clean} disabled={!!dl.busy} onClick={() => download(true)} data-testid="xd-download-clean" />}
        {!r.changes && <RowLink title={D.journey} onClick={() => openSheet('changes')} data-testid="xd-open-changes" />}
        {onFile && <RowLink title={T.file} onClick={() => onFile(pid)} />}
        {at?.next && <RowLink title={D.next} value={at.next.name} onClick={() => onOpen(at.next)} />}
        {at?.prev && <RowLink title={D.prev} value={at.prev.name} onClick={() => onOpen(at.prev)} />}
      </Row>
    </div>
  ) : null;
  return (
    <div className={`page xd${phone ? ' stp' : ''}`} data-tab={phone ? 'doc' : tab} data-testid="expert-decision">
      <header className="xd-head" {...under}>
        <WorkBar rows={rows} current={key} onOpen={onOpen} onBack={onBack} backLabel={backLabel} />
        <div className="xd-title">
          <h1 className="as-h3" ref={title} tabIndex={-1}>{phone ? D.title : T.title}{name ? <>{phone ? ' ' : ': '}<bdi>{name}</bdi></> : null}</h1>
          {r?.success && <Scope x={r} />}
          {r?.doc?.meta?.submitted_at && <small className="muted">{T.submitted(dateTimeAr(r.doc.meta.submitted_at))}</small>}
          {/* البطاقة معتمدة ومتى ومن بصفته (تصور البطاقة والوثيقة، المرحلة 4): من خطوة البطاقة في capstonePath عبر file.ts */}
          {r?.card_approval && <small className="muted" data-testid="xd-card-approved">{cardApprovedAr({ date: r.card_approval.at ? dateAr(r.card_approval.at) : '', role: r.card_approval.by_role })}</small>}
        </div>
        {phone ? phoneLinks : <span className="row wrap xd-links">
          {html && <button type="button" className="link small" ref={inspectBtn} onClick={() => setInspect(true)} data-testid="xd-inspect">{T.inspect}</button>}
          <button type="button" className="link small" onClick={async () => { const m = await openInitiative(pid); if (m) setMsg(m); }}>{T.popup}</button>
          {r?.success && <button type="button" className="link small" disabled={!!dl.busy} onClick={() => download(false)} data-testid="xd-download">{dl.busy === 'pdf' ? T.loading : T.download}</button>}
          {r?.success && r.clean_download && <button type="button" className="link small" disabled={!!dl.busy} onClick={() => download(true)} data-testid="xd-download-clean">{dl.busy === 'clean' ? T.loading : T.clean}</button>}
          {onFile && <button type="button" className="link small" onClick={() => onFile(pid)}>{T.file}</button>}
        </span>}
      </header>
      {msg && <p className="alert err small" role="alert">{msg}</p>}
      {dl.note && <p className="alert ok small" role="status" data-testid="xd-download-done">{dl.note}</p>}
      {/* تبويبات الجوال: الوثيقة، وما تغيّر، والقرار. في الحاسوب تظهر الأقسام الثلاثة معًا فلا تُرسم */}
      {!phone && <div className="xd-tabs" role="tablist" aria-label={T.tabsAria} onKeyDown={tabKeys}>
        {T.tabs.map(([k, l]) => <button key={k} type="button" role="tab" id={`xd-tab-${k}`} aria-selected={tab === k} aria-controls={`xd-pane-${k}`} tabIndex={tab === k ? 0 : -1} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}
      </div>}
      {r && !r.success && <p className="alert err" role="alert">{r.message}</p>}
      {/* الشبكة قائمة والوثيقة تُحمَّل: القائمة لا تختفي وتعود، ولا يضيع موضع التركيز */}
      {(!r || r.success || rows.length > 1) && (
        <div className={`xd-grid${rows.length > 1 ? ' has-queue' : ''}`} aria-busy={!r || undefined}>
          <WorkList rows={rows} current={key} onOpen={onOpen} />
          {!r && <p className="small muted xd-wait" role="status">{T.loading}</p>}
          {r?.success && <><section className="xd-doc" id="xd-pane-doc" {...pane('doc')} {...under}>
            {html ? <DocFrame html={html} className="xd-frame" /> : <p className="small muted">{T.rendering}</p>}
          </section>
          {/* عنصر واحد للهاتف والحاسوب، فتدوير الجهاز لا يعيد تركيب النموذج */}
          <aside ref={rail} className={sheet ? 'xd-sheet bl-on stp' : phone ? 'xd-sheet' : 'xd-rail'} aria-label={T.decision} hidden={phone && !sheet} {...(sheet ? { role: 'dialog', onKeyDown: (e) => { if (e.key === 'Escape') { e.stopPropagation(); closeSheet(); } else trapTab(e, e.currentTarget); } } : {})}>
            {phone && <button type="button" className="link bl-back" onClick={closeSheet} data-testid="xd-back-doc">{D.doc}</button>}
            <div id="xd-pane-changes" className="xd-pane-changes" {...(narrow ? pane('changes') : {})}>{changes}</div>
            <section className={phone ? 'xd-decide' : 'card stack xd-decide'} id="xd-pane-decide" {...pane('decide')}>
              {waiting
                ? <CapstoneReviewForm pid={pid} loaded={r} showChanges={false} onJump={html ? jump : null} globalKeys hasNext={!!next} onNext={next ? () => onOpen(next) : null} onReload={load}
                  steps={about}
                  onTrack={(state, { left }) => { if (!left) { setWaits(state === 'wait'); if (state === 'failed' && now.current.phone && !now.current.sheet) openSheet('decide'); } if (state === 'wait') settled?.hold(key); else if (state === 'saved') { settled?.done(key); if (left) onLate?.(); } else settled?.drop(key); }}
                  onLost={(x) => onLost?.(XP_SUP_AR.lost(name, x?.message || XP_QUEUE_AR.retry))}
                  onDone={(m, o) => leave(() => (o?.andNext && next && !o?.stale ? onOpen(next, m) : onBack(m)))} />
                : !phone && <p className="small muted" data-testid="xd-not-waiting">{T.notWaiting}</p>}
            </section>
          </aside></>}
        </div>
      )}
      {phone && r?.success && (waiting
        ? <div className="stp-act" {...under}>{waits && !sheet && <p className="stp-note" role="status" data-testid="xd-sending">{D.sending}</p>}<button type="button" className="btn gold" ref={goBtn} onClick={() => openSheet('decide')} data-testid="xd-go">{r.can_decide === false ? D.read : began ? D.again : D.go}</button></div>
        : <p className="small muted" data-testid="xd-not-waiting">{T.notWaiting}</p>)}
      {/* الفحص ملء الشاشة بالحوار المشترك مع الإدارة: الوثيقة والفجوات بدور الخبير كما يحسبه الخادم (reviewContext) */}
      {inspect && html && <DocInspect html={html} name={name} onClose={() => { setInspect(false); requestAnimationFrame(() => inspectBtn.current?.focus()); }} btn="btn ghost sm" muted="muted"
        side={(go) => <FrameworkCriteria x={reviewContext(r)} onJump={go} />} />}
    </div>
  );
}

