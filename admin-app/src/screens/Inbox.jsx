// ════════════════════════════════════════════════════════════════
// صندوق «ينتظرني»: كل ما ينتظر قرار الإدارة في قائمة واحدة، الأقدم أولًا
// ════════════════════════════════════════════════════════════════
// من admin.inbox (inbox.js على الخادم): أنواع الصندوق بعمرها ووجهتها، ما تأخر عن مهلة نوعه أولًا ثم ما هو في وقته، وقائمة
// النوع تصفّي. وما عند المراجع أو المشرف من بنود المراجعة في «عند غيرك» في العمود الجانبي (InboxElsewhere)، خارج كل عدد.
// رده هو رد عدّادات التبويبات نفسه (pending.js، «العدّ الواحد»)، فلا يختلف عدّاد عن الصندوق.
// ما معه دليل يُراجع في شاشة المراجعة حيث يُرى دليله ويُعتمد أو يُعاد (قرار المالك 2026-12-26)، وما لا يحتاج دليلًا يُعتمد من سطره.
// «اعتمد الجاهزين معًا» لقبول المشاركين في سطره من الرئيسية (HomeQueue في HomeStage.jsx)، لا هنا، فلا يتكرر الفعل في مكانين.
import { INBOX_LADDER_AR, QUEUE_KIND_AR, rowKindAr } from '../../../supabase/functions/leaders-api/labels.js';
import React, { useEffect, useState } from 'react';
import { L } from '../leaders.js';
import { ActionError, useUI } from '../ui.jsx';
import { formatRoute, navigate, readQuery } from '../route.js';
import { useSessionDraft } from '../session-draft.js';
import { openInboxItem } from '../inbox-open.js';
import { inQueue, reviewQuery } from '../review-flow.js';
import { REVIEW_TAB, TAB_LABEL } from '../leaders-tabs.js';
import { refreshPending, useInbox } from '../pending.js';
import { badgeTabOf, INBOX_KINDS } from '../../../supabase/functions/leaders-api/inbox.js';
import InboxElsewhere from './InboxElsewhere.jsx';
import { INBOX_VIEWS, inboxView, STALE_DAYS, todayNumbers } from '../today.js';
import { contactsAct, contactsHref, firstOf, headAr, headSub, repliesAr, sectionDone, verbAr } from '../home.js';
import { HOME_AR } from '../BackHome.jsx';
import { Days, PickBox, PickList, SelDock } from '../Daily.jsx';
import { Stage, StagePage } from '../Stage.jsx';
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
const MAX = 60;
const goHome = () => { window.location.hash = '#/leaders/overview'; };

// سطر البند: جهته تحت اسمه، ثم ما هو وما يعرّفه. ما له اسم يخصه (متطلب، نموذج) يتقدم اسمه على نوعه
const NAMED = new Set(['requirement', 'model']);
function rowWords(i, ev, evidenceOk) {
  // خادم أقدم بلا org: جهة طلب الانضمام في sub
  const org = i.org || (i.kind === 'approval' ? i.sub : '');
  const sub = i.kind === 'approval' ? '' : i.sub;
  const name = rowKindAr(i.kind);
  const named = NAMED.has(i.kind) && sub;
  const proof = i.kind !== 'requirement' || !evidenceOk ? '' : ev?.preview?.file ? 'معه دليل' : ev?.preview ? 'معه إجابة' : ev?.cls === 'self' ? 'بلا دليل' : '';
  return { org, what: named ? sub : name, why: [i.soon && 'موعده قريب', named ? name : sub !== name && sub, proof, i.why_ar].filter(Boolean).join('، ') };
}

function Replies({ contacts, late, canWrite }) {
  const n = contacts + late;
  const [head, tail] = repliesAr(n, late);
  return (
    <section className="stg-sec" aria-labelledby="wt-rep-h" data-testid="inbox-contacts">
      <h2 id="wt-rep-h">طلبات التواصل</h2>
      <p>{head}{tail && <>، <span className="stg-late">{tail}</span></>}</p>
      <a className="stg-act" href={contactsHref()}>{contactsAct(n, late, canWrite)}</a>
    </section>
  );
}

// kind: النوع المختار، من الرابط (Waiting.jsx) فيبقى بعد فتح بند والرجوع. بلا onKind يبقى الاختيار هنا
export default function Inbox({ contacts = 0, contactsLate = 0, canWrite, view = '', onView, kind: kindIn, onKind, section: sectionIn = '', onSection }) {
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
  const stage = { id: 'inbox-h', title: 'القائمة الكاملة', low: true, back: { label: HOME_AR, onClick: goHome } };
  if (!d) return <Stage {...stage} busy say="نقرأ ما ينتظرك" />;
  if (!d.success) return <Stage {...stage} say={<>تعذّرت قراءة ما ينتظرك</>} sub={d.message} act={<button type="button" className="stg-go" onClick={load}>حاول مرة أخرى</button>} />;
  // رد بلا قائمة (خادم أقدم من الواجهة) يُعامل كصندوق فارغ، لا كعطل في الصفحة
  // section: قسم من القائمة (عدده فتحها)، فتبقى بنود أنواعه وحدها، بالتقسيم والعدد اللذين يقرؤهما الشريط نفسه (badgeTabOf وby_tab).
  // واسم في الرابط لا نوع له يُهمل، فتظهر القائمة كلها
  const section = Object.keys(INBOX_KINDS).some((k) => badgeTabOf(k) === sectionIn) ? sectionIn : '';
  const inSection = (k) => !section || badgeTabOf(k) === section;
  const items = (d.items || []).filter((i) => inSection(i.kind)), counts = Object.fromEntries(Object.entries(d.counts || {}).filter(([k]) => inSection(k)));
  const total = section ? d.by_tab?.[section]?.n ?? Object.values(counts).reduce((a, b) => a + b, 0) : d.total || 0;
  const capped = (d.capped || []).filter(inSection), skipped = (d.skipped || []).filter(inSection);
  // أعداد الأنواع من العرض المختار، وبلا عرض من عدّ الخادم. والنوع المختار يبقى ظاهرًا ولو فرغ، فيُلغى من مكانه
  const inView = inboxView(items, view);
  const shown = kind ? inView.filter((i) => i.kind === kind) : inView;
  const countOf = (k) => (INBOX_VIEWS[view] ? inView.filter((i) => i.kind === k).length : counts[k] || 0);
  const kinds = Object.keys(INBOX_KINDS).filter((k) => countOf(k) > 0 || k === kind);
  // المتأخر أولًا، فلا يحجبه حد العرض خلف ما لا مهلة له
  const late = shown.filter((i) => i.late), rest = shown.filter((i) => !i.late);
  const listed = [...late, ...rest].slice(0, MAX);
  // ما يُقرَّر هنا يُفتح في شاشة المراجعة على بنده، وما قراره في صفحته يُفتح فيها مباشرة. وما عند غيرك يُفتح للاطلاع
  const toReview = (i) => ({ ctx: 'leaders', tab: REVIEW_TAB, query: `${reviewQuery(i)}&from=waiting${onKind && readQuery() ? `&list=${encodeURIComponent(readQuery())}` : ''}` });
  // ورقة الحضور هي العمل نفسه، فسطرها يفتحها بضغطة واحدة ولا يمر بشاشة قبلها
  const queued = (i) => inQueue(i) && i.kind !== 'attendance_check';
  const open = (i) => (queued(i) ? navigate(toReview(i)) : openInboxItem(i));
  const at = INBOX_VIEWS[view] ? view : '';
  const writer = canWrite !== false;
  // الجماعي للذاتي الإقرار وحده، وصنفه من الأدلة المحمّلة: قبل تحميلها لا يُعرف فلا يُحدَّد شيء (والخادم يحرس بعلم bulk)
  const reqShown = listed.filter((i) => i.kind === 'requirement' && evidenceState === 'ok' && evidence[i.id]?.cls === 'self');
  const hasReqShown = listed.some((i) => i.kind === 'requirement');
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
  const nums = todayNumbers(d, null);
  const plus = capped.length || skipped.length ? '+' : '';
  // يُبدأ بأقدم المعروض، فلا يفتح الزر بندًا خارج النوع المختار
  const first = firstOf(shown.length ? shown : items);
  const top = headSub(total, section ? d.by_tab?.[section]?.late ?? items.filter((i) => i.late).length : nums.late, firstOf(items), plus);
  // قسم خلا وفي القائمة غيره: باسمه وما بقي في سواه، وفعله العودة إلى القائمة كلها
  const done = section && !total ? sectionDone(TAB_LABEL[section], d.total || 0, nums.late, { plus, plusAll: d.capped?.length || d.skipped?.length ? '+' : '' }) : null;
  const tabs = onView && total > 0 ? [['', 'كلها', total], ['late', 'المتأخر', inboxView(items, 'late').length], ['stale', `أكثر من ${STALE_DAYS} أيام`, inboxView(items, 'stale').length]]
    .filter(([k, , n]) => !k || n > 0 || view === k).map(([key, label, n]) => ({ key, label, n })) : undefined;
  const row = (i) => {
    const ev = evidence[i.id], x = rowWords(i, ev, evidenceState === 'ok');
    const self = writer && reqShown.includes(i);
    const noting = writer && draft.open === i.id;
    return (
      <li key={`${i.kind}-${i.id}`} data-kind={i.kind} className={i.late ? 'is-late' : i.soon ? 'is-soon' : ''}>
        {self && <span className="wt-pick"><PickBox aria-label={`تحديد ${i.sub || 'المتطلب'} لـ ${i.title}`} checked={picked.has(i.id)} onChange={() => togglePick(i.id)} /></span>}
        <Days n={i.days} />
        <div className="wt-who">
          <p className="dy-n"><button type="button" onClick={() => open(i)}>{i.title || INBOX_KINDS[i.kind].label}</button></p>
          {x.org && <p className="dy-s">{x.org}</p>}
        </div>
        <div className="wt-what">
          <p className="dy-w">{x.what}</p>
          {x.why && <p className="dy-s">{x.why}</p>}
        </div>
        {self ? (
          <div className="dy-a wt-two">
            <button type="button" className="stg-act" disabled={!!busy || retBusy} onClick={() => approveOne(i)}>اعتمد</button>
            {!noting && <button type="button" className="stg-act quiet" disabled={!!busy || retBusy} onClick={() => openNote(i.id)}>أعد بملاحظة</button>}
          </div>
        ) : <div className="dy-a" aria-hidden="true"><span className="stg-act">{queued(i) && writer ? 'راجع' : verbAr(i.kind, canWrite)}</span></div>}
        {noting && (
          <div className="dy-full wt-note">
            <textarea rows={2} maxLength={1000} aria-label={`ملاحظة للمشارك ${i.title} عن ${i.sub || 'المتطلب'}`} placeholder="ما الذي يصححه المشارك؟ تصله ملاحظتك بالبريد" value={note} onChange={(e) => setNote(e.target.value)} />
            <button type="button" className="stg-act" disabled={!note.trim() || retBusy} onClick={() => sendReturn(i.id)}>أرسل الإعادة</button>
            <button type="button" className="stg-act quiet" disabled={retBusy} onClick={() => { failOn(i.id, null); dropNote(i.id); }}>إلغاء</button>
            {restored && !typed && note && <small className="stg-m" role="status">استعدنا مسودتك</small>}
          </div>
        )}
        {fails[i.id] && <div className="dy-full wt-fail"><ActionError message={fails[i.id].message} busy={!!busy || retBusy} onRetry={() => (fails[i.id].back ? sendReturn(i.id) : approveOne(i, fails[i.id].bulk))} /></div>}
      </li>
    );
  };
  const group = (id, name, all, isLate) => {
    const mine = listed.filter((i) => !!i.late === isLate);
    return mine.length > 0 && (
      <section aria-labelledby={id}>
        <h2 id={id} className={`dy-h${isLate ? ' is-late' : ''}`}>{name} <b>{all.length}</b></h2>
        <ul role="list" className="dy-list wt-list">{mine.map(row)}</ul>
      </section>
    );
  };
  const away = d.elsewhere?.total > 0 && <InboxElsewhere box={d.elsewhere} onOpen={(i) => openInboxItem(i)} open={view === 'away'} />;
  const replies = contacts + contactsLate > 0 && <Replies contacts={contacts} late={contactsLate} canWrite={canWrite} />;
  const aside = !section && (away || replies) && <>{away}{replies}</>;
  const notes = <>
    {/* نوع بلغ حد قراءته: عدده هنا ليس كل ما عنده، فيُقال ولا يُقطع صامتًا */}
    {capped.length > 0 && <p className="stg-note" data-testid="inbox-capped">{INBOX_LADDER_AR.capped(capped.map(kindName))}</p>}
    {skipped.length > 0 && <p className="stg-note">تعذّرت قراءة: {skipped.map(kindName).join('، ')}.</p>}
  </>;
  return (
    <div className="dy wt">
      <Stage {...stage} say={<>{done ? done.say : headAr(total, plus)}</>} sub={done ? <>{done.rest}{done.late && <span className="stg-late">{done.late}</span>}</> : top.late ? <><span className="stg-late">{top.late}</span>{top.rest}</> : top.rest}
        more={section && !done && <p className="stg-sub wt-in">من قسم «{TAB_LABEL[section]}» وحده. <button type="button" className="stg-in-link" onClick={onSection}>اعرض القائمة كلها</button></p>}
        act={done ? <button type="button" className="stg-go" onClick={onSection}>اعرض القائمة كلها</button> : first && <a className="stg-go" href={`${formatRoute({ ctx: 'leaders', tab: REVIEW_TAB })}?${toReview(first).query}`}>{!writer ? 'اعرض الأقدم' : total === 1 ? 'ابدأ به' : 'ابدأ بالأقدم'}</a>}
        tabs={tabs} on={at} onTab={onView} tabsLabel="منذ متى" />
      {/* لا قرار ينتظر: ما عند غيرك وطلبات التواصل هما الصفحة، فلا عمود جانبي بجوار فراغ */}
      {!total ? (aside || plus) && <StagePage className="wt-calm">{aside}{notes}</StagePage> : (
        <StagePage side={aside || null} sideLabel="ما عند غيرك وطلبات التواصل">
          <div className="dy-bar">
            <PickList label="نوع البند" value={kind} onChange={setKind}>
              <option value="">كل الأنواع</option>
              {kinds.map((k) => <option key={k} value={k}>{kindName(k)} ({countOf(k)})</option>)}
            </PickList>
            {writer && reqShown.length > 0 && (
              <span className="dy-end"><PickBox checked={allReq} some={pickedReq.length > 0} onChange={() => setPicked(allReq ? new Set() : new Set(reqShown.map((i) => i.id)))}>حدد ما لا يحتاج دليلًا ({reqShown.length})</PickBox></span>
            )}
          </div>
          {INBOX_VIEWS[view] && <p className="sr-only" role="status">يُعرض {INBOX_VIEWS[view].label} وحده ({shown.length}).</p>}
          {writer && hasReqShown && evidenceState === 'failed' && (
            <p className="wt-err" role="alert">تعذّر تحميل الأدلة، فلا اعتماد من هنا حتى تُحمَّل. <button type="button" className="stg-act" onClick={() => { setEvidenceState('loading'); setEvidenceTry((n) => n + 1); }}>أعد المحاولة</button></p>
          )}
          {group('wt-late', 'تأخرت', late, true)}
          {group('wt-rest', 'في وقتها', rest, false)}
          {!shown.length && <p className="wt-none">{kind ? 'لا شيء من هذا النوع الآن.' : 'لا شيء في هذا العرض الآن.'} <button type="button" className="stg-act" onClick={() => { if (kind) setKind(''); else onView?.(''); }}>{kind ? 'كل الأنواع' : 'اعرض الكل'}</button></p>}
          {shown.length > MAX && <p className="stg-note">يُعرض {MAX} من {shown.length}، المتأخر أولًا ثم الأقدم. اختر نوعًا لتضييق القائمة.</p>}
          {notes}
        </StagePage>
      )}
      {pickedReq.length > 0 && (
        <SelDock label="اعتماد المتطلبات" n={pickedReq.length} onClear={busy ? undefined : () => setPicked(new Set())}
          act={<button type="button" className="stg-go" disabled={!!busy || evidenceState !== 'ok'} onClick={approveReqs}>{busy ? `جارٍ الاعتماد ${busy}` : `اعتمد ${pickedReq.length}`}</button>} />
      )}
    </div>
  );
}
