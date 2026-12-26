// ════════════════════════════════════════════════════════════════
// صندوق «ينتظرني»: كل ما ينتظر قرار الإدارة في قائمة واحدة، الأقدم أولًا
// ════════════════════════════════════════════════════════════════
// من admin.inbox (inbox.js على الخادم): تسعة أنواع بعمرها ووجهتها. الرقاقات تفلتر بالنوع، والمتأخر عن مهلة نوعه
// معلَّم. وما عند المراجع أو المشرف من بنود المراجعة في «عند غيرك» أسفله (InboxElsewhere)، خارج كل عدد. رده هو رد عدّادات التبويبات نفسه (pending.js، «العدّ الواحد»)، فلا يختلف عدّاد عن الصندوق.
// «اعتمد الجاهزين معًا» لقبول المشاركين في سطره من الرئيسية (HomeQueue في HomeStage.jsx)، لا هنا، فلا يتكرر الفعل في مكانين.
import { INBOX_LADDER_AR, QUEUE_KIND_AR } from '../../../supabase/functions/leaders-api/labels.js';
import React, { useEffect, useState } from 'react';
import { L } from '../leaders.js';
import { ActionError, LoadError, Spinner, useUI } from '../ui.jsx';
import { navigate, readQuery } from '../route.js';
import { useSessionDraft } from '../session-draft.js';
import { openInboxItem } from '../inbox-open.js';
import { isNative, reviewQuery } from '../review-flow.js';
import { REVIEW_TAB } from '../leaders-tabs.js';
import { refreshPending, useInbox } from '../pending.js';
import { ageAr, INBOX_KINDS } from '../../../supabase/functions/leaders-api/inbox.js';
import InboxElsewhere from './InboxElsewhere.jsx';
import { INBOX_VIEWS, inboxView, STALE_DAYS } from '../today.js';
import { waitingAr } from '../home.js';
import { evidencePreview, reviewClass } from '../../../supabase/functions/leaders-api/review-class.js';

// view: عرض تقود إليه أرقام مكتب اليوم («المتجاوز للمهلة» أو «المنتظر منذ أكثر من 7 أيام»)، فلتر فوق فلتر النوع.
// بلا view يبقى الصندوق كما كان؛ onView يمسحه («اعرض الكل»)
// طلبات المتطلبات (النوع requirement) تُعتمد هنا دفعة واحدة: معرّف البند «المشارك:المتطلب» (admin.ts inbox)، وكل اعتماد
// يمر بـ admin.review نفسه الذي كان في طابور المتطلبات (يُسجَّل ويُبلَّغ المشارك)، واحدًا تلو الآخر، للمدير ذي الكتابة وحده.
// انتقل من «طابور المتطلبات» المحذوف (تصور تبويبات الإدارة 2026-11-24) فلا تضيع القدرة ولا يتكرر البند في مكانين
export const reqKey = (i) => { const [participant_id, requirement_id] = String(i.id).split(':'); return { participant_id, requirement_id }; };

const reqName = (i) => `${i.title}${i.sub ? ` (${i.sub})` : ''}`;
const namesAr = (list, max = 3) => list.slice(0, max).map(reqName).join('، ') + (list.length > max ? ` و${list.length - max} غيرها` : '');
// التأكيد يسمّي من يُعتمد له: أول ثلاثة والعدد
export const reqConfirmAr = (list) => `اعتماد ${list.length} من المتطلبات: ${namesAr(list)}؟ يصل كل مشارك بريد باعتماد متطلبه.`;
// النتيجة تسمّي ما لم يُحفظ
export const reqDoneAr = (n, failed) => (!failed.length ? `اعتُمد ${n}` : `اعتُمد ${n - failed.length} من ${n}، ولم يُحفظ: ${namesAr(failed)}`);

// اسم النوع هنا هو اسم سطره في الرئيسية (QUEUE_KIND_AR)، فلا يحمل الطابور الواحد اسمين
const kindName = (k) => QUEUE_KIND_AR[k] || INBOX_KINDS[k]?.label || k;
// ملاحظات الإعادة قبل إرسالها: المفتوح منها، ونص كل بند بمعرّفه
const NO_NOTES = { open: null, notes: {} };

// kind: النوع المختار، من الرابط (Waiting.jsx) فيبقى بعد فتح بند والرجوع. بلا onKind يبقى الاختيار هنا
export default function Inbox({ contacts = 0, contactsLate = 0, canWrite, view = '', onView, kind: kindIn, onKind }) {
  // الرد من مخزن العدّادات نفسه (pending.js): طلب واحد لـ admin.inbox يرسم الصندوق وعدّادات التبويبات معًا،
  // ويُحدَّث معها (كل دقيقتين والصفحة ظاهرة، وفور «mi:pending»)
  const [d, load] = useInbox();
  const [kindHere, setKindHere] = useState('');
  const kind = onKind ? (INBOX_KINDS[kindIn] ? kindIn : '') : kindHere, setKind = onKind || setKindHere;
  const { toast, confirm } = useUI();
  const [picked, setPicked] = useState(() => new Set());
  const [busy, setBusy] = useState(null);
  // ما لم يُحفظ من اعتماد أو إعادة، على بنده حتى تنجح المحاولة: { [id]: { message, bulk, back } }
  const [fails, setFails] = useState({});
  const failOn = (id, x) => setFails((f) => { const n = { ...f }; if (x) n[id] = x; else delete n[id]; return n; });
  // تغيير النوع أو العرض يمسح التحديد: لا يُعتمد ما لم يعد ظاهرًا
  useEffect(() => { setPicked(new Set()); }, [kind, view]);
  // دليل المتطلب من مصدر طابور المتطلبات نفسه (admin.reviews › submitted.evidence_path)، يُطلب حين يكون في الصندوق متطلب
  const [evidence, setEvidence] = useState({});
  // حالة تحميل الأدلة: تعذّرها يُقال بسطر وزر إعادة، ويعطّل الاعتماد الجماعي حتى تُحمَّل، فلا يُعتمد متطلب لم تُر أدلته
  // (تصور المرحلة 1، البند 3). كان معالج الخطأ فارغًا فتختفي الروابط بصمت
  const [evidenceState, setEvidenceState] = useState('loading');
  const [evidenceTry, setEvidenceTry] = useState(0);
  const hasReq = canWrite !== false && !!d?.success && (d.items || []).some((i) => i.kind === 'requirement');
  useEffect(() => {
    if (!hasReq) return undefined;
    let live = true;
    const failed = () => live && setEvidenceState('failed');
    L('admin.reviews', {}).then((r) => {
      if (!live) return;
      if (!r?.success) { failed(); return; }
      // لكل متطلب دليله وصنفه (تصور المرحلة 2، 2.4): ذاتي يُعتمد جماعيًا، وبدليل منفردًا بعد رؤية دليله المضمّن
      setEvidence(Object.fromEntries((r.submitted || []).map((x) => [`${x.participant_id}:${x.requirement_id}`,
        { path: x.evidence_path || null, preview: evidencePreview(x), cls: reviewClass(x.stage_requirements?.kind, x) }])));
      setEvidenceState('ok');
    }, failed);
    return () => { live = false; };
  }, [hasReq, d, evidenceTry]);
  // «أعد بملاحظة»: الإعادة بكلفة الاعتماد نفسها، بملاحظة إلزامية تصل المشارك (admin.review بحالة returned)
  // المكتوب مسودة في النافذة (session-draft.js): يعود مع بنده لمن غادر قبل الإرسال
  const [draft, setDraft, { restored }] = useSessionDraft('inbox.return', NO_NOTES);
  const [retBusy, setRetBusy] = useState(false);
  const [typed, setTyped] = useState(false);
  const note = draft.notes[draft.open] || '';
  const setNote = (v) => { setTyped(true); failOn(draft.open, null); setDraft((x) => ({ ...x, notes: { ...x.notes, [x.open]: v } })); };
  const openNote = (id) => { setTyped(false); setDraft((x) => ({ ...x, open: id })); };
  const dropNote = (id) => setDraft((x) => { const notes = { ...x.notes }; delete notes[id]; const open = x.open === id ? null : x.open; return open || Object.keys(notes).length ? { open, notes } : NO_NOTES; });
  // الدليل يُفتح بطلب صريح يُسجَّل (admin.evidence-url)، للمدير وحده
  const openEvidence = async (i) => {
    const r = await L('admin.evidence-url', { participant_id: reqKey(i).participant_id, path: evidence[i.id]?.path });
    if (r.success) window.open(r.url, '_blank', 'noopener'); else toast(r.message, 'error');
  };
  if (!d) return <section className="inbox"><Spinner /></section>;
  if (!d.success) return <section className="inbox"><LoadError message={d.message} onRetry={load} /></section>;
  // رد بلا قائمة (خادم أقدم من الواجهة) يُعامل كصندوق فارغ، لا كعطل في الصفحة
  const items = d.items || [], counts = d.counts || {}, total = d.total || 0;
  // أعداد الأنواع من العرض المختار، وبلا عرض من عدّ الخادم. والنوع المختار يبقى ظاهرًا ولو فرغ، فيُلغى من مكانه
  const inView = inboxView(items, view);
  const shown = kind ? inView.filter((i) => i.kind === kind) : inView;
  const countOf = (k) => (INBOX_VIEWS[view] ? inView.filter((i) => i.kind === k).length : counts[k] || 0);
  const kinds = Object.keys(INBOX_KINDS).filter((k) => countOf(k) > 0 || k === kind);
  // ما يُقرَّر هنا يُفتح في شاشة المراجعة على بنده، وما قراره في صفحته يُفتح فيها مباشرة. وما عند غيرك يُفتح للاطلاع
  const review = (i) => navigate({ ctx: 'leaders', tab: REVIEW_TAB, query: `${reviewQuery(i)}&from=waiting${onKind && readQuery() ? `&list=${encodeURIComponent(readQuery())}` : ''}` });
  const open = (i) => (isNative(i.kind) ? review(i) : openInboxItem(i));
  const at = INBOX_VIEWS[view] ? view : '';
  const writer = canWrite !== false;
  // الجماعي للذاتي الإقرار وحده، وصنفه من الأدلة المحمّلة: قبل تحميلها لا يُعرف فلا يُحدَّد شيء (والخادم يحرس بعلم bulk)
  const reqShown = shown.slice(0, 60).filter((i) => i.kind === 'requirement' && evidenceState === 'ok' && evidence[i.id]?.cls === 'self');
  const hasReqShown = shown.slice(0, 60).some((i) => i.kind === 'requirement');
  // الاعتماد على المحدد الظاهر وحده (تقاطع التحديد مع المعروض)
  const pickedReq = reqShown.filter((i) => picked.has(i.id));
  const allReq = reqShown.length > 0 && reqShown.every((i) => picked.has(i.id));
  const togglePick = (id) => setPicked((x) => { const n = new Set(x); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const approveReqs = async () => {
    const list = pickedReq;
    if (!list.length || !(await confirm(reqConfirmAr(list), { ok: 'اعتمدها' }))) return;
    const failed = [];
    try {
      for (const [n, i] of list.entries()) {
        setBusy(`${n + 1}/${list.length}`);
        const r = await L('admin.review', { ...reqKey(i), status: 'done', bulk: true }).catch(() => null);
        if (!r?.success) failed.push(i);
        failOn(i.id, r?.success ? null : { message: r?.message || 'تعذّر الاتصال بالخادم', bulk: true });
      }
    } finally {
      // الفاشل يبقى محددًا لإعادة المحاولة، ويُمسح الناجح وحده
      setBusy(null); setPicked(new Set(failed.map((i) => i.id)));
      refreshPending();
    }
    toast(reqDoneAr(list.length, failed));
  };
  // اعتماد متطلب واحد بعد رؤية دليله (بلا علم bulk). إعادة ما فشل في الجماعي تُبقي علمه، فيحرسه الخادم كما حرسه أول مرة
  const approveOne = async (i, bulk = false) => {
    setBusy('1/1');
    const r = await L('admin.review', { ...reqKey(i), status: 'done', ...(bulk ? { bulk: true } : {}) }).catch(() => null);
    setBusy(null);
    if (!r?.success) { failOn(i.id, { message: r?.message || 'تعذّر الاتصال بالخادم', bulk }); return; }
    failOn(i.id, null); dropNote(i.id);
    setPicked((x) => { const n = new Set(x); n.delete(i.id); return n; });
    toast('اعتُمد المتطلب');
    refreshPending();
  };
  const sendReturn = async (id) => {
    const text = (draft.notes[id] || '').trim();
    if (!id || !text) return;
    setRetBusy(true);
    const r = await L('admin.review', { ...reqKey({ id }), status: 'returned', note: text }).catch(() => null);
    setRetBusy(false);
    if (!r?.success) { failOn(id, { message: r?.message || 'تعذّر الاتصال بالخادم', back: true }); return; }
    failOn(id, null); dropNote(id);
    setPicked((x) => { const n = new Set(x); n.delete(id); return n; });
    toast('أُعيد المتطلب للمشارك بملاحظتك');
    refreshPending();
  };
  return (
    <section className="inbox" aria-labelledby="inbox-h">
      <h2 id="inbox-h">{total ? waitingAr(total, d.capped?.length || d.skipped?.length ? '+' : '') : 'لا شيء ينتظرك'}</h2>
      {onView && total > 0 && <div className="la-pills" role="group" aria-label="منذ متى">
        {[['', 'كلها', total], ['late', 'المتأخر', inboxView(items, 'late').length], ['stale', `أكثر من ${STALE_DAYS} أيام`, inboxView(items, 'stale').length]].filter(([k, , n]) => !k || n > 0 || view === k)
          .map(([k, l, n]) => <button key={k} type="button" className={`la-pill${at === k ? ' on' : ''}`} aria-pressed={at === k} onClick={() => onView(k)}>{l} <b>{n}</b></button>)}
      </div>}
      {!total ? <p>كل القرارات محسومة.</p> : (
        <>
          <div className="la-pills" role="group" aria-label="نوع البند">
            <button type="button" className={`la-pill${!kind ? ' on' : ''}`} aria-pressed={!kind} onClick={() => setKind('')}>كل الأنواع</button>
            {kinds.map((k) => <button key={k} type="button" className={`la-pill${kind === k ? ' on' : ''}`} aria-pressed={kind === k} onClick={() => setKind(kind === k ? '' : k)}>{kindName(k)} <b>{countOf(k)}</b></button>)}
          </div>
          {INBOX_VIEWS[view] && (
            <p className="inbox-view" role="status">يُعرض {INBOX_VIEWS[view].label} وحده ({shown.length}). {onView && <button type="button" className="la-link" onClick={() => onView('')}>اعرض الكل</button>}</p>
          )}
          {writer && reqShown.length > 0 && (
            <div className="la-row inbox-req" role="group" aria-label="اعتماد المتطلبات">
              <label className="la-check"><input type="checkbox" checked={allReq} onChange={() => setPicked(allReq ? new Set() : new Set(reqShown.map((i) => i.id)))} /> <span>حدد المتطلبات ذاتية الإقرار المعروضة ({reqShown.length})</span></label>
              {pickedReq.length > 0 && <button type="button" className="btn-sm primary" disabled={!!busy || evidenceState !== 'ok'} onClick={approveReqs}>{busy ? `جارٍ الاعتماد ${busy}` : `اعتمد ${pickedReq.length}`}</button>}
            </div>
          )}
          {writer && hasReqShown && evidenceState === 'failed' && (
            <p className="la-err" role="alert">تعذّر تحميل الأدلة، فالاعتماد الجماعي معطّل حتى تُحمَّل. <button type="button" className="btn-sm ghost" onClick={() => { setEvidenceState('loading'); setEvidenceTry((n) => n + 1); }}>أعد المحاولة</button></p>
          )}
          <ul className="inbox-list">
            {shown.slice(0, 60).map((i) => (
              <li key={`${i.kind}-${i.id}`} className={i.late ? 'late' : i.soon ? 'soon' : ''}>
                {writer && reqShown.includes(i) && <label className="inbox-pick"><input type="checkbox" aria-label={`تحديد ${i.sub || 'المتطلب'} لـ ${i.title}`} checked={picked.has(i.id)} onChange={() => togglePick(i.id)} /></label>}
                <button type="button" className="la-link" onClick={() => open(i)}>{i.title || INBOX_KINDS[i.kind].label}</button>
                <span className={`la-chip ${i.late ? 'bad' : i.soon ? 'warn' : ''}`} title={i.kind_ar}>{kindName(i.kind)}{i.late ? ' · متأخر' : i.soon ? ' · قريب' : ''}</span>
                {i.sub && <small className="la-muted">{i.sub}</small>}
                {i.why_ar && <small className="la-muted">{i.why_ar}</small>}
                {i.kind === 'requirement' && evidence[i.id]?.path && <button type="button" className="la-link" onClick={() => openEvidence(i)}>الدليل</button>}
                {i.kind === 'requirement' && evidence[i.id]?.preview && (
                  <small className="inbox-evidence">{evidence[i.id].preview.file ? `ملف: ${evidence[i.id].preview.file}` : `«${evidence[i.id].preview.text}»`}</small>
                )}
                {writer && i.kind === 'requirement' && evidence[i.id]?.cls !== 'self' && <button type="button" className="btn-sm primary" disabled={!!busy || evidenceState !== 'ok'} onClick={() => approveOne(i)}>اعتمد</button>}
                {writer && i.kind === 'requirement' && draft.open !== i.id && <button type="button" className="la-link" disabled={!!busy || retBusy} onClick={() => openNote(i.id)}>أعد بملاحظة</button>}
                <small className="inbox-age">{ageAr(i.days)}</small>
                {writer && draft.open === i.id && (
                  <div className="inbox-return">
                    <textarea rows={2} maxLength={1000} aria-label={`ملاحظة للمشارك ${i.title} عن ${i.sub || 'المتطلب'}`} placeholder="ما الذي يصححه المشارك؟ تصله ملاحظتك بالبريد" value={note} onChange={(e) => setNote(e.target.value)} />
                    <button type="button" className="btn-sm primary" disabled={!note.trim() || retBusy} onClick={() => sendReturn(i.id)}>أرسل الإعادة</button>
                    <button type="button" className="btn-sm ghost" disabled={retBusy} onClick={() => { failOn(i.id, null); dropNote(i.id); }}>إلغاء</button>
                    {restored && !typed && note && <small className="la-muted" role="status">استعدنا مسودتك</small>}
                  </div>
                )}
                {fails[i.id] && <ActionError message={fails[i.id].message} busy={!!busy || retBusy} onRetry={() => (fails[i.id].back ? sendReturn(i.id) : approveOne(i, fails[i.id].bulk))} />}
              </li>
            ))}
          </ul>
          {kind && !shown.length && <p className="la-muted">لا شيء من هذا النوع الآن.</p>}
          {shown.length > 60 && <p className="la-muted small">يُعرض أقدم 60 من {shown.length}. اختر نوعًا لتضييق القائمة.</p>}
        </>
      )}
      <InboxElsewhere box={d.elsewhere} onOpen={(i) => openInboxItem(i)} open={view === 'away'} />
      {/* طلبات التواصل من دالة أخرى (admin-api): عددها من عدّاد السياق نفسه، وبابها شاشتها */}
      {contactsLate > 0 && <p className="inbox-contacts"><a className="la-link" href="#/contacts?late=1">طلبات تواصل تأخر الرد عليها</a> <b>{contactsLate}</b></p>}
      {contacts > 0 && <p className="inbox-contacts"><a className="la-link" href="#/contacts?status=open&late=0">طلبات تواصل تنتظر الرد</a> <b>{contacts}</b></p>}
      {/* نوع بلغ حد قراءته: عدده هنا ليس كل ما عنده، فيُقال ولا يُقطع صامتًا */}
      {d.capped?.length > 0 && <p className="la-muted small" data-testid="inbox-capped">{INBOX_LADDER_AR.capped(d.capped.map(kindName))}</p>}
      {d.skipped?.length > 0 && <p className="la-muted small">تعذّرت قراءة: {d.skipped.map(kindName).join('، ')}.</p>}
    </section>
  );
}
