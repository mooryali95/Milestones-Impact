// ════════════════════════════════════════════════════════════════
// طلبات التواصل: الطلب المفتوح رسالة تُقرأ ويُرد عليها في مكانها، والقائمة عمود بجوارها يُتنقل فيه بالأسهم (درج على الهاتف)
// ════════════════════════════════════════════════════════════════
import { PageHeader } from '../PageHeader.jsx';
import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { call, fmtDate } from '../api.js';
import { relDate, riyadhFull, timeOnly } from '../dates.js';
import ExportButton from '../ExportButton.jsx';
import FilterBar, { useFilters } from '../FilterBar.jsx';
import { awaitingAr, CONTACT_FIELDS, CONTACT_KEYS, CONTACT_SORT_AR, CONTACT_TABS, contactsHead, filterContacts, INTEREST_AR, interestShort, isLate, mailto, PAGE_SIZE, pageList, rowState, SOURCE_AR, STATUS_AR, tabCounts } from '../contacts.js';
import { Icon } from '../icons.jsx';
import { parseRoute, pathOf, readQuery, writeQuery } from '../route.js';
import { Stage, StagePage } from '../Stage.jsx';
import { Empty, LoadError, NoMatch, useCopy, useEscape, useUI, useWide } from '../ui.jsx';
import { announceContacts } from '../pending.js';
import { whatsappUrl } from '../../../supabase/functions/leaders-api/payments-ledger.js';

// يبقى الطلب مفتوحًا هذه المدة قبل أن يُعلَّم مقروءًا: المرور بالأسهم لا يعلّم شيئًا ولا يرسل طلبًا لكل صف
export const READ_AFTER_MS = 1500;
export const READ_ONLY_AR = 'للقراءة فقط: لا تملك تغيير حالة الطلب في هذه الجلسة.';

// زر نسخ بأيقونة ظاهرة دائمًا. الإعلان «نُسخ البريد» دون عرض البريد
function CopyBtn({ text, what }) {
  const copy = useCopy();
  return (
    <button type="button" className="icon-btn" aria-label={`نسخ ${what}`} title={`نسخ ${what}`} onClick={() => copy(text, `نُسخ ${what}`, { reveal: false })}>
      <Icon name="copy" />
    </button>
  );
}

// مسودة الرد تبقى في هذا التبويب حتى يُرسل: التنقل بين الطلبات أو الصفحات لا يمحو ما كُتب
const draftKey = (id) => `la.ct.reply.${id}`;
const readDraft = (id) => { try { return sessionStorage.getItem(draftKey(id)) || ''; } catch { return ''; } };
const saveDraft = (id, t) => { try { if (t.trim()) sessionStorage.setItem(draftKey(id), t); else sessionStorage.removeItem(draftKey(id)); } catch { /* تخزين ممتلئ أو ممنوع */ } };

function Reply({ r, waits, onSent, onStatus }) {
  const { toast } = useUI();
  const [text, setText] = useState(() => readDraft(r.id));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const box = useRef(null);
  const errId = useId();
  const type = (t) => { setText(t); saveDraft(r.id, t); if (err) setErr(''); };
  const send = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (!text.trim()) { setErr('اكتب ردك أولًا.'); return box.current?.focus(); }
    setBusy(true);
    const res = await call('reply-contact', { id: r.id, text });
    setBusy(false);
    if (!res.success) return setErr(res.message || 'تعذّر إرسال الرد، ونصك باقٍ هنا. حاول مرة أخرى.');
    type('');
    toast(res.marked === false ? 'أُرسل الرد، ولم تتغير الحالة. غيّرها من «غيّر الحالة».' : 'أُرسل الرد بالبريد');
    onSent(r.id, res.marked !== false);
  };
  return (
    <form className="msg-reply" onSubmit={send}>
      <textarea ref={box} dir={text.trim() ? 'auto' : 'rtl'} rows={4} value={text} maxLength={4000} disabled={busy} onChange={(e) => type(e.target.value)} placeholder="اكتب ردك…" aria-label={`ردك على ${r.name}`} aria-invalid={!!err || undefined} aria-describedby={err ? errId : undefined} />
      {err && <p id={errId} className="stg-late" role="alert">{err}</p>}
      <div className="stg-line-acts">
        <button type="submit" className="stg-do" disabled={busy}>{busy ? 'يُرسل الرد…' : 'أرسل الرد'}</button>
        {waits && <button type="button" className="stg-act" onClick={() => onStatus(r.id, 'replied')}>تم الرد خارج اللوحة</button>}
      </div>
    </form>
  );
}

// الطلب المفتوح: من أين ومتى، ثم صاحبه، ثم رسالته، ثم وسائل التواصل معه، ثم الرد. واحد للعمود الواسع وللدرج على الهاتف
function Letter({ r, canWrite, onStatus, onSent, TitleTag = 'h2', titleId }) {
  const { confirm } = useUI();
  const link = mailto(r);
  const wa = whatsappUrl(r.phone);
  const waits = r.status === 'new' || r.status === 'read';
  const [again, setAgain] = useState(false);
  useEffect(() => setAgain(false), [r.id]);
  // بعد الإرسال يزول النموذج: التركيز إلى ما حل مكانه
  const done = useRef(null);
  const sent = useRef(false);
  useEffect(() => { if (sent.current && done.current) { sent.current = false; done.current.focus(); } });
  const byMail = async () => {
    window.open(link, '_blank', 'noopener');
    if (!waits || !canWrite) return;
    if (await confirm('هل أرسلت الرد؟', { ok: 'نعم، علّمه «تم الرد»' })) onStatus(r.id, 'replied');
  };
  return (
    <>
      <p className="stg-m">{INTEREST_AR[r.interest] || r.interest || 'طلب تواصل'}، <time dateTime={r.created_at} title={riyadhFull(r.created_at)}>{fmtDate(r.created_at)}</time>، من {SOURCE_AR[r.product] || r.product || 'مصدر غير محدد'}</p>
      <TitleTag id={titleId} className="msg-who">{r.name}{r.organization ? `، ${r.organization}` : ''}</TitleTag>
      {isLate(r) && <p className="stg-late">ينتظر الرد منذ {awaitingAr(r)}</p>}
      {/* نص فقط: لا تتحول الروابط داخل الرسالة إلى روابط قابلة للنقر */}
      {r.message ? <div className="ct-msg" dir="auto" data-contact-message>{r.message}</div> : <p className="ct-msg stg-m">لم يكتب رسالة.</p>}
      {r.context && <div className="msg-ctx"><h3>السياق الإضافي</h3><p dir="auto">{r.context}</p></div>}
      <div className="msg-reach">
        {r.email ? <span><bdi dir="ltr">{r.email}</bdi><CopyBtn text={r.email} what="البريد" /></span> : <span className="stg-m">البريد للإدارة الكاتبة وحدها</span>}
        {r.phone ? <span><bdi dir="ltr">{r.phone}</bdi><CopyBtn text={r.phone} what="الجوال" /></span> : !r.email && <span className="stg-m">الجوال للإدارة الكاتبة وحدها</span>}
        {link && <button type="button" className="stg-act" onClick={byMail}>رد من بريدك</button>}
        {wa && <a className="stg-act" href={wa} target="_blank" rel="noreferrer">واتساب</a>}
      </div>
      {r.email && !link && <p className="stg-m">البريد غير صالح للرد المباشر، فانسخه وتحقق منه.</p>}
      {canWrite && link && (waits || again
        ? <Reply key={r.id} r={r} waits={waits} onSent={(...a) => { sent.current = true; setAgain(false); onSent(...a); }} onStatus={onStatus} />
        : <div className="msg-done stg-line-acts"><p ref={done} tabIndex={-1}>{r.status === 'replied' ? 'تم الرد على هذا الطلب.' : 'الطلب مؤرشف.'}</p><button type="button" className="stg-act" onClick={() => setAgain(true)}>اكتب ردًا آخر</button></div>)}
      <details className="msg-status" key={`s${r.id}`}>
        <summary>غيّر الحالة</summary>
        <div className="stg-line-acts" role="group" aria-label="حالة الطلب">
          {Object.keys(STATUS_AR).filter((s) => s !== 'new').map((s) => (
            <button key={s} type="button" className={`status-btn ${s}${r.status === s ? ' active' : ''}`} aria-pressed={r.status === s} onClick={() => onStatus(r.id, s)}>{STATUS_AR[s]}</button>
          ))}
          {r.status !== 'new' && <button type="button" className="status-btn" onClick={() => onStatus(r.id, 'new', false, true)}>علّمه غير مقروء</button>}
        </div>
      </details>
    </>
  );
}

function Drawer({ r, onClose, ...rest }) {
  useEscape(onClose);
  const box = useRef(null);
  useEffect(() => { box.current?.querySelector('.stg-back')?.focus(); }, []);
  return (
    <aside ref={box} className="msg-sheet stg-pg" role="dialog" aria-modal="true" aria-label={`تفاصيل طلب ${r.name}`}>
      <button type="button" className="stg-back" onClick={onClose}><Icon name="chevron" className="ico-prev" />كل الطلبات</button>
      <Letter r={r} {...rest} />
    </aside>
  );
}

// أعمدة التصدير (الزر الموحد). البريد والجوال والرسالة حساسة: لا تُختار افتراضيًا، ويُنبَّه عند اختيارها
export const CONTACT_COLS = [
  { key: 'name', label: 'الاسم', width: 24, get: (r) => r.name }, { key: 'org', label: 'الجهة', width: 24, get: (r) => r.organization },
  { key: 'email', label: 'البريد', width: 30, get: (r) => r.email, sensitive: true }, { key: 'phone', label: 'الجوال', width: 16, get: (r) => r.phone, sensitive: true },
  { key: 'interest', label: 'نوع الطلب', width: 20, get: (r) => INTEREST_AR[r.interest] || r.interest },
  { key: 'source', label: 'المصدر', width: 16, get: (r) => SOURCE_AR[r.product] || r.product },
  { key: 'message', label: 'الرسالة', width: 60, get: (r) => r.message, sensitive: true }, { key: 'date', label: 'التاريخ', width: 20, get: (r) => fmtDate(r.created_at) },
  { key: 'status', label: 'الحالة', width: 12, get: (r) => STATUS_AR[r.status] || r.status },
];

// الطلب المفتوح برقمه والصفحة في العنوان (open وpage) مع الفلاتر: يبقيان بعد التحديث، ويُفتح طلب بعينه من رابط
const inUrl = (k) => new URLSearchParams(readQuery()).get(k);
const withOpen = (open, page) => {
  const q = new URLSearchParams(readQuery());
  if (open != null) q.set('open', open); else q.delete('open');
  if (page > 1) q.set('page', page); else q.delete('page');
  return q.toString();
};

// canWrite من حكم الخادم (App.jsx writeState): جلسة للقراءة فقط لا تُرسل تغيير حالة، ولا يعلّم فتحُ الطلب مقروءًا (كتابة يرفضها الخادم 403)
export default function Contacts({ canWrite = true }) {
  const { toast } = useUI();
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [updated, setUpdated] = useState(null);
  const [f, setF, clearF, replaceF] = useFilters(CONTACT_KEYS, {}, { scope: 'contacts', defaults: { status: 'open' } });
  const [page, setPage] = useState(() => Math.max(1, Math.trunc(Number(inUrl('page'))) || 1));
  const [openId, setOpenId] = useState(() => inUrl('open'));
  const [focusId, setFocusId] = useState(null);
  const [live, setLive] = useState('');
  const wide = useWide();
  const listRef = useRef(null);
  const pendingFocus = useRef(null);   // 'first' | 'last' بعد تقليب الصفحة بالأسهم
  const markedRef = useRef(null);      // آخر طلب عُلّم (أو أُعيد غير مقروء) في هذا الفتح
  const rowsRef = useRef(rows);
  rowsRef.current = rows;

  // التحميل الأول يعرض هيكل صفوف، والتحديث بعده في الخلفية: لا يمسح الصفوف ولا يغلق الطلب المفتوح
  const load = useCallback(async () => {
    setError('');
    setBusy(true);
    const res = await call('list-contacts');
    setBusy(false);
    if (!res.success) { setRows((r) => r || []); return setError(res.message || 'تعذّر تحميل البيانات'); }
    setRows(res.contacts || []);
    setUpdated(new Date());
  }, []);
  useEffect(() => { load(); }, [load]);
  // عدد الجديد على القائمة الجانبية يتبع ما في الشاشة، ومنه تغيير الحالة
  useEffect(() => { if (rows) announceContacts(rows); }, [rows]);

  const all = rows || [];
  const firstLoad = !rows;
  const list = useMemo(() => filterContacts(all, f), [all, f]);
  const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  const cur = Math.min(page, pages);
  const shown = list.slice((cur - 1) * PAGE_SIZE, cur * PAGE_SIZE);
  // أي تغيير في الفلترة أو الفرز يعيد إلى الصفحة الأولى، لا الفتح نفسه
  const lastF = useRef(f);
  useEffect(() => { if (lastF.current !== f) { lastF.current = f; setPage(1); } }, [f]);
  // بعد كتابة الفلاتر عنوانها (useFilters) يُضاف إليه الطلب المفتوح والصفحة
  useEffect(() => { if (parseRoute(window.location.hash).ctx === 'contacts') writeQuery(withOpen(openId, page)); }, [f, openId, page]);
  const counts = tabCounts(all);
  // «جديد» و«مقروء» من التصفية جزء من «بلا رد»، فيبقى تبويبه مضاءً والرقاقة تقول أيهما
  const isTab = CONTACT_TABS.some(([k]) => k === (f.status || ''));
  const tab = isTab ? f.status || '' : 'open';
  const inTab = isTab ? counts[tab] : all.filter((r) => r.status === f.status).length;

  // تغيير الحالة: تحديث متفائل ثم تراجع إن فشل الخادم
  const setStatus = async (id, status, silent = false, force = false) => {
    const prev = all.find((r) => r.id === id)?.status;
    if (prev === status) return;
    if (!canWrite) return silent ? undefined : toast(READ_ONLY_AR);
    if (force) markedRef.current = id;   // «غير مقروء» يدوي: لا يعيده المؤقت مقروءًا ما دام مفتوحًا
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, status } : r)));
    const res = await call('update-contact', { id, fields: { status } });
    if (!res.success) {
      setRows((rs) => rs.map((r) => (r.id === id ? { ...r, status: prev } : r)));
      return toast(res.message || 'خطأ في تحديث الحالة', 'error');
    }
    if (!silent) toast(`تم تغيير الحالة إلى: ${STATUS_AR[status]}`);
  };
  const sent = (id, marked) => { if (marked) setRows((rs) => rs.map((r) => (r.id === id ? { ...r, status: 'replied' } : r))); };
  const opened = openId == null ? undefined : all.find((r) => String(r.id) === String(openId));
  // رابط لطلب لم يعد موجودًا: يُقال، ولا يُعرض غيره مكانه كأنه هو
  useEffect(() => { if (rows && !error && openId != null && !opened) { setOpenId(null); toast('لم نجد هذا الطلب بين الطلبات', 'error'); } }, [rows, error, openId]); // eslint-disable-line
  // الشاشة الواسعة لا تترك مكان الرسالة خاليًا: أول القائمة معروض حتى يُختار غيره، وعرضه وحده لا يعلّمه مقروءًا
  const reading = opened || (wide ? shown[0] : null);

  // التعليم بالمقروء مؤجل: بعد READ_AFTER_MS من بقاء الطلب مفتوحًا، ومرة واحدة لكل فتح
  useEffect(() => {
    if (!openId || !canWrite || !rows) return undefined;   // من الرابط: العدّ يبدأ حين يظهر الطلب لا قبل قراءته
    markedRef.current = null;
    const t = setTimeout(() => {
      const r = (rowsRef.current || []).find((x) => String(x.id) === String(openId));
      if (r && r.status === 'new' && markedRef.current !== r.id) { markedRef.current = r.id; setStatus(r.id, 'read', true); }
    }, READ_AFTER_MS);
    return () => clearTimeout(t);
  }, [openId, canWrite, !rows]); // eslint-disable-line

  const focusRow = (id) => { setFocusId(id); requestAnimationFrame(() => {
    // خرج من التبويب (أُرشف أو رُد عليه): أول صف بعده، وإن فرغت القائمة فتبويبها
    const l = listRef.current;
    (l?.querySelector(`[data-ct-id="${CSS.escape(String(id))}"]`) || l?.querySelector('[data-ct-id]') || document.querySelector('.stg-tabs [aria-pressed="true"]'))?.focus();
  }); };
  // الدرج على الهاتف خطوة في سجل المتصفح، فالرجوع يغلقه ويعود إلى القائمة. والعمود الواسع يبدّل العنوان بلا خطوة لكل صف
  const open = (r) => {
    if (!wide && String(r.id) !== String(openId)) window.history.pushState({ ...window.history.state, ctOpen: true }, '', `${pathOf()}?${withOpen(r.id, page)}`);
    setOpenId(r.id); setFocusId(r.id); setLive(`الطلب ${r.name}${r.organization ? `، ${r.organization}` : ''}`);
  };
  const shut = () => { const id = openId; setOpenId(null); if (id != null) focusRow(opened?.id ?? id); };
  const close = () => { if (window.history.state?.ctOpen) window.history.back(); else shut(); };
  const onPop = useRef(null);
  useEffect(() => {
    onPop.current = () => {
      if (parseRoute(window.location.hash).ctx !== 'contacts') return;
      const id = inUrl('open');
      if (String(id ?? '') === String(openId ?? '')) return;
      if (id == null) shut(); else setOpenId(id);
    };
  });
  useEffect(() => { const on = () => onPop.current(); window.addEventListener('popstate', on); return () => window.removeEventListener('popstate', on); }, []);

  // بعد تقليب الصفحة بالسهم: افتح أول صف أو آخره في الصفحة الجديدة
  useEffect(() => {
    if (!pendingFocus.current || !shown.length) return;
    const r = pendingFocus.current === 'first' ? shown[0] : shown[shown.length - 1];
    pendingFocus.current = null;
    open(r);
    if (wide) focusRow(r.id);   // على الضيق يفتح الدرج (حوار) ويأخذ التركيز، فلا نسحبه إلى صف خلفه
  }, [cur]); // eslint-disable-line

  // الأسهم (وj وk) تنقل بين الصفوف المعروضة وتفتح ما تصل إليه، وتقلب الصفحة عند الحدود
  const onKey = (e) => {
    if (!wide || e.altKey || e.ctrlKey || e.metaKey || !e.target.matches?.('.ct-open')) return;   // التنقل بالأسهم والرسالة ظاهرة بجوار القائمة وحده
    const down = e.key === 'ArrowDown' || e.key === 'j';
    const up = e.key === 'ArrowUp' || e.key === 'k';
    if (!down && !up) return;
    e.preventDefault();
    const i = shown.findIndex((r) => String(r.id) === e.target.dataset.ctId);
    const j = i < 0 ? 0 : i + (down ? 1 : -1);
    if (j >= shown.length) { if (cur < pages) { pendingFocus.current = 'first'; setPage(cur + 1); } return; }
    if (j < 0) { if (cur > 1) { pendingFocus.current = 'last'; setPage(cur - 1); } return; }
    open(shown[j]);
    focusRow(shown[j].id);
  };
  // الصف ذو التركيز الدائر: المختار، أو أول صف ظاهر
  const tabId = shown.some((r) => r.id === focusId) ? focusId : shown[0]?.id;
  const head = contactsHead(all);
  const nothing = !firstLoad && !list.length && !error;
  const filtered = !!(f.q || f.source || f.late || !isTab);

  const listing = (
    <div className="msg-list">
      <FilterBar calm scope="contacts" state={f} set={setF} clear={() => { clearF(); if (isTab) setF({ status: f.status }); }} replace={replaceF} fields={CONTACT_FIELDS} sorts={CONTACT_SORT_AR} quiet={isTab ? ['status'] : []}
        known={!firstLoad} shown={list.length} total={inTab} noun="طلب" placeholder="ابحث بالاسم أو الجهة" />
      {error && <LoadError message={error} onRetry={load} stale={all.length > 0} />}
      <ul ref={listRef} role="list" onKeyDown={onKey} aria-label="الطلبات" aria-busy={busy}>
        {firstLoad ? [0, 1, 2, 3].map((i) => <li key={i} aria-hidden="true"><span className="sk" /></li>)
          : shown.map((r) => {
            const isNew = r.status === 'new';
            const st = rowState(r);
            return (
              <li key={r.id} className={`${reading?.id === r.id ? 'ct-on' : ''}${isNew ? ' ct-new' : ''}`}>
                {/* الفتح بزر صريح بتركيز دائر: Tab يدخل القائمة مرة والأسهم تتنقل داخلها */}
                <button type="button" className="ct-open" data-ct-id={r.id} tabIndex={r.id === tabId ? 0 : -1} aria-current={reading?.id === r.id ? 'true' : undefined} onClick={() => open(r)}>
                  {isNew && <span className="sr-only">جديد: </span>}{r.name}
                </button>
                <span className={`msg-st ${st.tone}`}>{st.text}</span>
                <small>{(r.message || '').trim().slice(0, 90) || r.organization || interestShort(r.interest)}</small>
                <time dateTime={r.created_at} title={riyadhFull(r.created_at)}>{relDate(r.created_at)}</time>
              </li>
            );
          })}
      </ul>
      {pages > 1 && (
        <nav className="pagination" aria-label="الصفحات">
          <span>{(cur - 1) * PAGE_SIZE + 1} إلى {Math.min(cur * PAGE_SIZE, list.length)} من {list.length}</span>
          <div className="page-btns">
            <button type="button" className="page-btn" disabled={cur === 1} onClick={() => setPage(cur - 1)} aria-label="السابقة"><Icon name="chevron" className="ico-prev" /></button>
            {pageList(cur, pages).map((p, i) => (p === '…'
              ? <span key={`g${i}`} className="page-gap">…</span>
              : <button type="button" key={p} className={`page-btn${p === cur ? ' active' : ''}`} aria-current={p === cur ? 'page' : undefined} onClick={() => setPage(p)}>{p}</button>))}
            <button type="button" className="page-btn" disabled={cur === pages} onClick={() => setPage(cur + 1)} aria-label="التالية"><Icon name="chevron" className="ico-next" /></button>
          </div>
        </nav>
      )}
      {nothing && !wide && <Nothing all={all.length} filtered={filtered} tab={tab} onAll={() => setF({ status: '' })} />}
    </div>
  );
  return (
    <div className="dash-body stg-body">
      <PageHeader title="طلبات التواصل" />
      <Stage low title="طلبات التواصل" busy={firstLoad} say={firstLoad ? 'نقرأ الطلبات' : error && !all.length ? 'تعذّرت قراءة الطلبات' : head.late ? <>{head.text}، <em className="stg-late">{head.late}</em></> : head.text}
        links={<>
          <ExportButton scope="contacts" meta={{ kind: 'CNT', title: 'طلبات التواصل', sheet: 'الطلبات', file: 'Contacts' }} columns={CONTACT_COLS} all={all} filtered={list} noun="طلب" />
          <button type="button" onClick={load} aria-busy={busy} disabled={busy} title={updated ? `آخر تحديث: ${timeOnly(updated)}` : undefined}>{busy && !firstLoad ? 'جارٍ التحديث…' : 'تحديث'}</button>
        </>}
        tabs={CONTACT_TABS.map(([key, label]) => ({ key, label, n: firstLoad ? null : counts[key] }))} on={tab} onTab={(k) => { setOpenId(null); setF({ status: k }); }} tabsLabel="الطلبات بحالتها" />
      <div className="sr-only" aria-live="polite" aria-atomic="true">{live}</div>
      {wide ? (
        <StagePage className="msg" sideLabel="قائمة الطلبات" side={listing}>
          {reading ? <article className="msg-letter" aria-labelledby="msg-who"><Letter r={reading} canWrite={canWrite} onStatus={setStatus} onSent={sent} titleId="msg-who" /></article>
            : nothing ? <Nothing all={all.length} filtered={filtered} tab={tab} onAll={() => setF({ status: '' })} /> : null}
        </StagePage>
      ) : <StagePage className="msg">{listing}</StagePage>}
      {opened && !wide && <Drawer r={opened} onClose={close} canWrite={canWrite} onStatus={setStatus} onSent={sent} />}
    </div>
  );
}

// القائمة الخالية تقول سببها: لا طلبات أصلًا، أو لا شيء يطابق البحث، أو التبويب نفسه خالٍ
function Nothing({ all, filtered, tab, onAll }) {
  if (!all) return <Empty compact title="لا طلبات تواصل بعد" hint="يظهر هنا كل طلب يصل من الموقع أو صفحة القادة أو مقياس الجاهزية." />;
  if (filtered) return <NoMatch what="طلبات" />;
  return <div className="msg-none"><p>{tab === 'open' ? 'لا طلب ينتظر ردك الآن.' : 'لا طلبات هنا.'}</p><button type="button" className="stg-act" onClick={onAll}>اعرض كل الطلبات</button></div>;
}
