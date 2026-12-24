// ════════════════════════════════════════════════════════════════
// صندوق «ينتظرني»: كل ما ينتظر قرار الإدارة في قائمة واحدة، الأقدم أولًا
// ════════════════════════════════════════════════════════════════
// من admin.inbox (inbox.js على الخادم): تسعة أنواع بعمرها ووجهتها. الرقاقات تفلتر بالنوع، والمتأخر عن مهلة نوعه
// معلَّم. وما عند المراجع أو المشرف من بنود المراجعة في «عند غيرك» أسفله (InboxElsewhere)، خارج كل عدد. رده هو رد عدّادات التبويبات نفسه (pending.js، «العدّ الواحد»)، فلا يختلف عدّاد عن الصندوق.
// «اعتمد الجاهزين معًا» لقبول المشاركين في سطره من الرئيسية (HomeQueue في HomeStage.jsx)، لا هنا، فلا يتكرر الفعل في مكانين.
import { INBOX_LADDER_AR } from '../../../supabase/functions/leaders-api/labels.js';
import React, { useEffect, useState } from 'react';
import { L } from '../leaders.js';
import { LoadError, Spinner, useUI } from '../ui.jsx';
import { navigate } from '../route.js';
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

export default function Inbox({ contacts = 0, contactsLate = 0, canWrite, view = '', onView }) {
  // الرد من مخزن العدّادات نفسه (pending.js): طلب واحد لـ admin.inbox يرسم الصندوق وعدّادات التبويبات معًا،
  // ويُحدَّث معها (كل دقيقتين والصفحة ظاهرة، وفور «mi:pending»)
  const [d, load] = useInbox();
  const [kind, setKind] = useState('');
  const { toast, confirm } = useUI();
  const [picked, setPicked] = useState(() => new Set());
  const [busy, setBusy] = useState(null);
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
  // «أعد مع ملاحظة»: الإعادة بكلفة الاعتماد نفسها، بملاحظة إلزامية تصل المشارك (admin.review بحالة returned)
  const [ret, setRet] = useState(null);
  // الدليل يُفتح بطلب صريح يُسجَّل (admin.evidence-url)، للمدير وحده
  const openEvidence = async (i) => {
    const r = await L('admin.evidence-url', { participant_id: reqKey(i).participant_id, path: evidence[i.id]?.path });
    if (r.success) window.open(r.url, '_blank', 'noopener'); else toast(r.message);
  };
  if (!d) return <section className="inbox"><Spinner /></section>;
  if (!d.success) return <section className="inbox"><LoadError message={d.message} onRetry={load} /></section>;
  // رد بلا قائمة (خادم أقدم من الواجهة) يُعامل كصندوق فارغ، لا كعطل في الصفحة
  const items = d.items || [], counts = d.counts || {}, total = d.total || 0;
  const shown = inboxView(kind ? items.filter((i) => i.kind === kind) : items, view);
  const kinds = Object.keys(INBOX_KINDS).filter((k) => counts[k] > 0);
  // ما يُقرَّر هنا يُفتح في شاشة المراجعة على بنده، وما قراره في صفحته يُفتح فيها مباشرة. وما عند غيرك يُفتح للاطلاع
  const review = (i) => navigate({ ctx: 'leaders', tab: REVIEW_TAB, query: `${reviewQuery(i)}&from=waiting` });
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
    if (!list.length || !(await confirm(reqConfirmAr(list)))) return;
    const failed = [];
    try {
      for (const [n, i] of list.entries()) {
        setBusy(`${n + 1}/${list.length}`);
        const r = await L('admin.review', { ...reqKey(i), status: 'done', bulk: true }).catch(() => null);
        if (!r?.success) failed.push(i);
      }
    } finally {
      // الفاشل يبقى محددًا لإعادة المحاولة، ويُمسح الناجح وحده
      setBusy(null); setPicked(new Set(failed.map((i) => i.id)));
      refreshPending();
    }
    toast(reqDoneAr(list.length, failed));
  };
  // اعتماد متطلب واحد بعد رؤية دليله (بلا علم bulk)
  const approveOne = async (i) => {
    setBusy('1/1');
    const r = await L('admin.review', { ...reqKey(i), status: 'done' }).catch(() => null);
    setBusy(null);
    if (!r?.success) { toast(r?.message || 'تعذّر الاعتماد، حاول مرة أخرى'); return; }
    setPicked((x) => { const n = new Set(x); n.delete(i.id); return n; });
    toast('اعتُمد المتطلب');
    refreshPending();
  };
  const sendReturn = async () => {
    const note = ret?.note.trim();
    if (!note) return;
    setRet({ ...ret, busy: true });
    const r = await L('admin.review', { ...reqKey({ id: ret.id }), status: 'returned', note }).catch(() => null);
    if (!r?.success) { setRet({ ...ret, busy: false }); toast(r?.message || 'تعذّرت الإعادة، حاول مرة أخرى'); return; }
    setRet(null);
    setPicked((x) => { const n = new Set(x); n.delete(ret.id); return n; });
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
            {kinds.map((k) => <button key={k} type="button" className={`la-pill${kind === k ? ' on' : ''}`} aria-pressed={kind === k} onClick={() => setKind(kind === k ? '' : k)}>{INBOX_KINDS[k].label} <b>{counts[k]}</b></button>)}
          </div>
          {INBOX_VIEWS[view] && (
            <p className="inbox-view" role="status">يُعرض {INBOX_VIEWS[view].label} وحده ({shown.length}). {onView && <button type="button" className="la-link" onClick={() => onView('')}>اعرض الكل</button>}</p>
          )}
          {writer && reqShown.length > 0 && (
            <div className="la-row inbox-req" role="group" aria-label="اعتماد المتطلبات">
              <label className="la-check"><input type="checkbox" checked={allReq} onChange={() => setPicked(allReq ? new Set() : new Set(reqShown.map((i) => i.id)))} /> <span>حدد المتطلبات ذاتية الإقرار المعروضة ({reqShown.length})</span></label>
              <button type="button" className="btn-sm primary" disabled={!pickedReq.length || !!busy || evidenceState !== 'ok'} onClick={approveReqs}>{busy ? `جارٍ الاعتماد ${busy}` : `اعتمد المحدد${pickedReq.length ? ` (${pickedReq.length})` : ''}`}</button>
            </div>
          )}
          {writer && hasReqShown && evidenceState === 'failed' && (
            <p className="la-err" role="alert">تعذّر تحميل الأدلة، فالاعتماد الجماعي معطّل حتى تُحمَّل. <button type="button" className="btn-sm ghost" onClick={() => { setEvidenceState('loading'); setEvidenceTry((n) => n + 1); }}>أعد المحاولة</button></p>
          )}
          <ul className="inbox-list">
            {shown.slice(0, 60).map((i) => (
              <li key={`${i.kind}-${i.id}`} className={i.late ? 'late' : i.soon ? 'soon' : ''}>
                {writer && reqShown.includes(i) && <input type="checkbox" aria-label={`تحديد ${i.sub || 'المتطلب'} لـ ${i.title}`} checked={picked.has(i.id)} onChange={() => togglePick(i.id)} />}
                <button type="button" className="la-link" onClick={() => open(i)}>{i.title || INBOX_KINDS[i.kind].label}</button>
                <span className={`la-chip ${i.late ? 'bad' : i.soon ? 'warn' : ''}`}>{i.kind_ar}{i.late ? ' · متأخر' : i.soon ? ' · قريب' : ''}</span>
                {i.sub && <small className="la-muted">{i.sub}</small>}
                {i.why_ar && <small className="la-muted">{i.why_ar}</small>}
                {i.kind === 'requirement' && evidence[i.id]?.path && <button type="button" className="la-link" onClick={() => openEvidence(i)}>الدليل</button>}
                {i.kind === 'requirement' && evidence[i.id]?.preview && (
                  <small className="inbox-evidence">{evidence[i.id].preview.file ? `ملف: ${evidence[i.id].preview.file}` : `«${evidence[i.id].preview.text}»`}</small>
                )}
                {writer && i.kind === 'requirement' && evidence[i.id]?.cls !== 'self' && <button type="button" className="btn-sm primary" disabled={!!busy || evidenceState !== 'ok'} onClick={() => approveOne(i)}>اعتمد</button>}
                {writer && i.kind === 'requirement' && ret?.id !== i.id && <button type="button" className="la-link" disabled={!!busy} onClick={() => setRet({ id: i.id, note: '' })}>أعد مع ملاحظة</button>}
                <small className="inbox-age">{ageAr(i.days)}</small>
                {ret?.id === i.id && (
                  <div className="inbox-return">
                    <textarea rows={2} maxLength={1000} aria-label={`ملاحظة للمشارك ${i.title} عن ${i.sub || 'المتطلب'}`} placeholder="ما الذي يصححه المشارك؟ تصله ملاحظتك بالبريد" value={ret.note} onChange={(e) => setRet({ ...ret, note: e.target.value })} />
                    <button type="button" className="btn-sm primary" disabled={!ret.note.trim() || !!ret.busy} onClick={sendReturn}>أرسل الإعادة</button>
                    <button type="button" className="btn-sm ghost" disabled={!!ret.busy} onClick={() => setRet(null)}>إلغاء</button>
                  </div>
                )}
              </li>
            ))}
          </ul>
          {shown.length > 60 && <p className="la-muted small">يُعرض أقدم 60 من {shown.length}. اختر نوعًا لتضييق القائمة.</p>}
        </>
      )}
      <InboxElsewhere box={d.elsewhere} onOpen={(i) => openInboxItem(i)} open={view === 'away'} />
      {/* طلبات التواصل من دالة أخرى (admin-api): عددها من عدّاد السياق نفسه، وبابها شاشتها */}
      {contactsLate > 0 && <p className="inbox-contacts"><a className="la-link" href="#/contacts?late=1">طلبات تواصل تأخر الرد عليها</a> <b>{contactsLate}</b></p>}
      {contacts > 0 && <p className="inbox-contacts"><a className="la-link" href="#/contacts?status=new&late=0">طلبات تواصل جديدة من الموقع</a> <b>{contacts}</b></p>}
      {/* نوع بلغ حد قراءته: عدده هنا ليس كل ما عنده، فيُقال ولا يُقطع صامتًا */}
      {d.capped?.length > 0 && <p className="la-muted small" data-testid="inbox-capped">{INBOX_LADDER_AR.capped(d.capped.map((k) => INBOX_KINDS[k]?.label || k))}</p>}
      {d.skipped?.length > 0 && <p className="la-muted small">تعذّرت قراءة: {d.skipped.map((k) => INBOX_KINDS[k]?.label || k).join('، ')}.</p>}
    </section>
  );
}
