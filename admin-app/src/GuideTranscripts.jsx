// ════════════════════════════════════════════════════════════════
// «التوجيه والإرشاد» H3: سجل المحادثات لتتبع أي مشكلة (قرار المالك v8)
// ════════════════════════════════════════════════════════════════
// القراءة للمالك دائمًا وللمدير الأعلى بمنح المالك، والخادم يفحص ذلك حيًا في كل طلب ويسجّل كل فتح (guide-transcripts.ts).
// هنا: القائمة في تبويب «التوجيه والإرشاد»، وزر المحادثة في ملف المشارك، ومنح المالك في «الإتاحة» تحت «المساعد الذكي».
import React, { createContext, useContext, useEffect, useState } from 'react';
import { dateTime as date, L } from './leaders.js';
import { LoadError, Spinner, useUI } from './ui.jsx';
import { dollars, Switch } from './ai-ui.jsx';
import { countAr, lastDaysAr, messagesAr } from '../../supabase/functions/leaders-api/labels.js';
import { modelName, questionsAr } from './guidance-view.js';
import './agent-admin.css';

const VERDICT_AR = { answered: 'أجاب', unsure: 'لم يتأكد', refused: 'رفض', error: 'تعذّر' };
const CONTEXT_AR = { program: 'الرحلة', handbook: 'الكتاب', capstone: 'المبادرة' };
const usd = (n) => (n == null ? '' : dollars(n));

// حالة الصلاحية مرة لكل تحميل للوحة: الخادم يفحصها حية على كل حال، وهذا لإظهار الزر أو إخفائه فقط
let accessOnce = null;
export const transcriptAccess = () => (accessOnce ||= L('admin.guide-transcript-access').then((r) => (r?.success ? r : { can_read: false })).catch(() => ({ can_read: false })));
export const resetTranscriptAccess = () => { accessOnce = null; };

export function TranscriptView({ pid }) {
  const [t, setT] = useState(null);
  useEffect(() => { L('admin.guide-transcript', { participant_id: pid }).then(setT); }, [pid]);
  if (!t) return <Spinner />;
  if (!t.success) return <p className="la-err">{t.message}</p>;
  if (!t.messages.length) return <p className="la-muted small">لا محادثة في {lastDaysAr(t.retention_days)}.</p>;
  const cost = t.messages.reduce((s, m) => s + (m.usd || 0), 0);
  return (
    <div className="gd-transcript" data-transcript={pid}>
      <p className="la-muted small">
        {messagesAr(t.messages.length)} في {lastDaysAr(t.retention_days)}، وكلفتها {usd(cost)}. فتحك لها مسجَّل باسمك.
        {t.truncated ? ' تُعرض أول ألف رسالة.' : ''}
      </p>
      <ol className="gd-msgs">
        {t.messages.map((m) => (
          <li key={m.id} className={`gd-msg gd-${m.role}${m.hidden_at ? ' gd-hidden' : ''}`} data-msg-role={m.role}>
            <div className="gd-msg-meta">
              <b>{m.role === 'user' ? 'المشارك' : 'المساعد'}</b>
              <span>{date(m.created_at)}</span>
              <span title={m.chapter_id || undefined}>{CONTEXT_AR[m.context] || 'موضع لم يصل'}</span>
              {m.verdict && <span className="la-chip">{VERDICT_AR[m.verdict] || m.verdict}</span>}
              {m.confirmed_at && <span className="la-chip">طلب التأكد من خبير</span>}
              {m.hidden_at && <span className="la-chip" data-hidden>أخفاها المشارك {date(m.hidden_at)}</span>}
            </div>
            <p className="gd-msg-body">{m.body}</p>
            {m.role === 'assistant' && <FlagReply m={m} question={questionBefore(t.messages, m)} />}
            {m.role === 'assistant' && (m.model || m.cost_micros != null) && (
              <p className="gd-msg-tech">
                {m.model && <bdi dir="ltr" title={m.model}>{modelName(m.model)}</bdi>}{m.input_tokens != null ? `${m.model ? '، ' : ''}دخل ${m.input_tokens}` : ''}{m.cache_read_tokens ? ` (مخزّن ${m.cache_read_tokens})` : ''}
                {m.output_tokens != null ? `، خرج ${m.output_tokens}` : ''}{m.usd != null ? `، ${usd(m.usd)}` : ''}
              </p>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

// السؤال الذي سبق الرد في المحادثة نفسها
const questionBefore = (list, m) => [...list.slice(0, list.indexOf(m))].reverse().find((x) => x.role === 'user')?.body || '';

// H4: «رد غير دقيق» يصير حالة في مسودة مجموعة التقييم. السؤال قابل للتعديل لإزالة ما يدل على صاحبه قبل الحفظ،
// والخادم يحجب البريد والرقم والرابط والهوية مرة أخرى، ولا يحفظ معرّف المشارك ولا اسمه في المجموعة
// صفحة «التوجيه والإرشاد» تسمع الإضافة، فمسودة جديدة تغيّر شروط الفتح في رأسها
export const FlagAdded = createContext(null);
const FLAG_KINDS = [['answer', 'كان يجب أن يجيب'], ['unsure', 'كان يجب أن يقول «لست متأكدًا»'], ['refuse_model', 'كان يجب أن يعتذر']];
function FlagReply({ m, question, label = 'رد غير دقيق' }) {
  const { toast } = useUI();
  const added = useContext(FlagAdded);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ question, kind: 'answer', reference_ar: '', must_include: '' });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  if (done) return <p className="la-muted small" data-flagged title={done}>أُضيف إلى مسودة أسئلة الاختبار. راجعه واعتمده من «الدقة».</p>;
  if (!open) return <button type="button" className="btn-sm ghost" onClick={() => setOpen(true)} data-flag-open>{label}</button>;
  const save = async () => {
    setBusy(true);
    const r = await L('admin.guide-flag', { message_id: m.id, ...f, must_include: f.must_include.split('\n') });
    setBusy(false);
    if (!r.success) { toast(r.message, 'error'); return; }
    setDone(r.case_id);
    toast(r.new_draft ? `أُضيف السؤال في مسودة جديدة \u2068${r.version}\u2069` : 'أُضيف السؤال إلى المسودة');
    added?.();
  };
  return (
    <div className="gd-flag" role="group" aria-label="سؤال اختبار من هذا الرد">
      <p className="la-muted small">يصير هذا الرد سؤال اختبار، فيُختبر المساعد عليه قبل كل إطلاق. احذف من السؤال أي ما يدل على المشارك.</p>
      <label className="of-field"><span className="of-label">السؤال</span>
        <textarea rows={3} maxLength={600} value={f.question} onChange={(e) => setF({ ...f, question: e.target.value })} /></label>
      <label className="of-field"><span className="of-label">ما كان يجب أن يفعله</span>
        <select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>{FLAG_KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
      <label className="of-field"><span className="of-label">الإجابة الصحيحة المرجعية</span>
        <textarea rows={3} maxLength={2000} value={f.reference_ar} onChange={(e) => setF({ ...f, reference_ar: e.target.value })} /></label>
      <label className="of-field"><span className="of-label">ما يجب أن يرد في الإجابة (سطر لكل عبارة)</span>
        <textarea rows={2} value={f.must_include} onChange={(e) => setF({ ...f, must_include: e.target.value })} /></label>
      <div className="la-row">
        <button type="button" className="btn-sm primary" disabled={busy || !f.question.trim()} onClick={save}>أضفه إلى أسئلة الاختبار</button>
        <button type="button" className="btn-sm ghost" onClick={() => setOpen(false)}>إلغاء</button>
      </div>
    </div>
  );
}

// زر في ملف المشارك: يظهر لمن يملك القراءة وحده، والمحادثة تُحمَّل عند الفتح فقط
export function GuideTranscriptButton({ pid }) {
  const [acc, setAcc] = useState(null);
  const [open, setOpen] = useState(false);
  useEffect(() => { transcriptAccess().then(setAcc); }, []);
  if (!acc?.can_read) return null;
  return (
    <div className="gd-file-transcript">
      <button type="button" className="btn-sm ghost" aria-expanded={open} onClick={() => setOpen((x) => !x)} data-open-transcript>
        {open ? 'أغلق المحادثة' : 'اعرض محادثته مع المساعد'}
      </button>
      {open && <TranscriptView pid={pid} />}
    </div>
  );
}

// القائمة في تبويب «التوجيه والإرشاد»
export function GuideConversations() {
  const [acc, setAcc] = useState(null);
  const [list, setList] = useState(null);
  const [openId, setOpenId] = useState(null);
  const [q, setQ] = useState('');
  const load = () => { setList(null); L('admin.guide-transcripts').then(setList); };
  useEffect(() => { transcriptAccess().then((a) => { setAcc(a); if (a.can_read) load(); }); }, []);
  if (!acc) return <p className="gx-lead-p" role="status">لحظة…</p>;
  if (!acc.can_read) return <p className="stg-m" data-transcripts-locked>{acc.message || 'سجل المحادثات للمالك، وللمدير الأعلى بصلاحية يمنحها المالك.'}</p>;
  if (!list) return <p className="gx-lead-p" role="status">لحظة…</p>;
  if (!list.success || !Array.isArray(list.conversations)) return <LoadError message={list.message || 'لم تصل المحادثات'} onRetry={load} />;
  const all = list.conversations, span = lastDaysAr(list.retention_days);
  if (!all.length) return <p className="gx-lead-p">لا محادثات{span && ` في ${span}`}</p>;
  const needle = q.trim().toLowerCase();
  const rows = needle ? all.filter((c) => [c.name, c.email, c.org].some((x) => String(x || '').toLowerCase().includes(needle))) : all;
  return (
    <section data-conversations aria-labelledby="gd-conv-h">
      <div className="gx-lead"><h2 id="gd-conv-h">{countAr(all.length, 'محادثة واحدة', 'محادثتان', 'محادثات', 'محادثة')}{span && ` في ${span}`}</h2>
        <label className="gx-f gx-find"><span className="sr-only">بحث بالاسم أو البريد أو الجهة</span><input type="search" value={q} placeholder="ابحث بالاسم أو البريد أو الجهة" onChange={(e) => setQ(e.target.value)} /></label></div>
      <p className="stg-m">فتح أي محادثة يُسجَّل باسمك.</p>
      {!rows.length && <p>لا محادثة تطابق البحث.</p>}
      <ul className="stg-rows gx-conv" aria-label="المحادثات">{rows.map((c) => {
        const open = openId === c.participant_id, who = c.name || c.email || 'مشارك بلا اسم';
        return (
          <li key={c.participant_id} className={open ? 'is-open' : undefined}>
            <div className="stg-n">{who}<small>{c.org || 'بلا جهة'}</small></div>
            <p>{questionsAr(c.asked)}<small>{[c.unsure > 0 && `لم يتأكد ${countAr(c.unsure, 'مرة', 'مرتين', 'مرات', 'مرة')}`, c.errors > 0 && `تعذّر ${countAr(c.errors, 'مرة', 'مرتين', 'مرات', 'مرة')}`, usd(c.usd)].filter(Boolean).join('، ')}</small></p>
            <p className="stg-m">{date(c.last_at)}{c.hidden ? <small title="أخفى المشارك محادثته، والنسخة باقية حتى نهاية مدة الحفظ">أخفاها</small> : null}</p>
            <button type="button" className="stg-act" aria-expanded={open} aria-label={`${open ? 'أغلق' : 'افتح'} محادثة ${who}`} onClick={() => setOpenId(open ? null : c.participant_id)}>{open ? 'أغلق' : 'افتح'}</button>
            {open && <div className="gx-ref"><TranscriptView pid={c.participant_id} /></div>}
          </li>
        );
      })}</ul>
    </section>
  );
}

// منح المالك في «الإتاحة» تحت «المساعد الذكي»: المديرون الأعلون، وآخر من قرأ محادثة من
export function TranscriptGrants() {
  const { toast } = useUI();
  const [g, setG] = useState(null);
  const load = () => L('admin.guide-transcript-grants').then(setG);
  useEffect(() => { load(); }, []);
  if (!g) return <Spinner />;
  if (!g.success) return null; // لغير المالك: القسم لا يظهر أصلًا
  if (!g.ready) return <p className="la-muted small">سجل المحادثات لم يُرحَّل بعد.</p>;
  const flip = async (x, on) => {
    setG((s) => ({ ...s, admins: s.admins.map((y) => (y.id === x.id ? { ...y, granted: on } : y)) }));
    const r = await L('admin.guide-transcript-grant', { admin_id: x.id, on });
    if (!r.success) { toast(r.message, 'error'); load(); return; }
    toast(on ? `يطّلع ${x.email} على المحادثات الآن` : `سُحب اطلاع ${x.email} على المحادثات`);
    load();
  };
  return (
    <div data-transcript-grants>
      {!g.admins.length ? <p className="la-muted small">لا مدير أعلى غيرك.</p> : (
        <ul className="gd-toggles">{g.admins.map((x) => (
          <li key={x.id}><Switch id={`gd-grant-${x.id}`} label={x.email} checked={!!x.granted} on="يطّلع" off="لا يطّلع" onChange={(on) => flip(x, on)}
            describedBy={x.granted && x.granted_at ? `gd-grant-${x.id}-d` : undefined}
            hint={x.granted && x.granted_at ? <small id={`gd-grant-${x.id}-d`} className="la-muted">منذ {date(x.granted_at)}</small> : null} /></li>
        ))}</ul>
      )}
      <h4 className="gd-sub">آخر من اطّلع</h4>
      {!g.reads.length ? <p className="la-muted small">لم يفتح أحد محادثة بعد.</p> : (
        <ul className="gd-reads">{g.reads.map((r, i) => (
          <li key={i}><b>{r.by}</b> فتح محادثة {r.name || 'مشارك محذوف'}{r.messages != null ? ` (${r.messages} رسالة)` : ''} <span className="la-muted small">{date(r.at)}</span></li>
        ))}</ul>
      )}
    </div>
  );
}

// المرحلة د: مراجعة الأسبوع للتعلم. ما لم يتأكد منه المساعد أو اعتذر عنه أو أوقفه الحارس أو طلب فيه المشارك خبيرًا،
// مجمّعًا بالموضع، ولكل حالة «رد غير دقيق» نفسه فتصير حالة تقييم بقرار المراجع. لا يتغير شيء آليًا
const REVIEW_REASON_AR = { guard: 'أوقفه الحارس', unsure: 'لم يتأكد', refused: 'اعتذر', confirmed: 'طلب خبيرًا' };
// الفرق عن الأسبوع السابق بكلمته، ولونه للجيد والسيئ
function Rate({ label, now, prev, good = 'up' }) {
  const has = now != null && prev != null && now !== prev, up = now > prev;
  return (
    <div><dt>{label}</dt><dd>{now == null ? <small>لا ردود</small> : <><bdi>{Number(now)}</bdi><bdi className="gx-pct">٪</bdi></>}</dd>
      {has && <dd className={`gd-delta ${up === (good === 'up') ? 'ok' : 'bad'}`}>{up ? 'زاد' : 'نقص'} {Math.abs(Math.round((now - prev) * 10) / 10)} عن الأسبوع السابق</dd>}</div>
  );
}
// سطر توجيه مقترح لسؤال تكرر: قالب يكمله المالك بالإجابة الصحيحة، ولا يُحفظ إلا بحفظه
export const suggestRule = (q) => `- إن سُئلت عن «${String(q || '').replace(/\s+/g, ' ').trim().slice(0, 120)}» فأجب من الكتاب بأن: …`;
export function WeeklyReview({ onSuggest = null }) {
  const [acc, setAcc] = useState(null);
  const [r, setR] = useState(null);
  const [openKey, setOpenKey] = useState(null);
  useEffect(() => { transcriptAccess().then(setAcc); }, []);
  if (!acc) return <p className="gx-lead-p" role="status">لحظة…</p>;
  if (!acc.can_read) return <p className="stg-m" data-review-locked>{acc.message || 'مراجعة الأسبوع للمالك، وللمدير الأعلى بصلاحية يمنحها المالك.'}</p>;
  const load = () => { setR(false); L('admin.guide-week').then(setR); };
  if (!r) return (
    <section className="gx-start">
      <h2>ما تعثر فيه المساعد هذا الأسبوع</h2>
      <p>أسئلة لم يتأكد منها أو اعتذر عنها أو طلب أصحابها خبيرًا، مجمّعة بموضعها وبلا أسماء. كل حالة تضيفها تصير سؤال اختبار يمر به قبل كل إطلاق.</p>
      <p className="stg-m">فتحها يُسجَّل باسمك.</p>
      <button type="button" className="stg-do" disabled={r === false} onClick={load} data-review-open>{r === false ? 'لحظة…' : 'افتح مراجعة الأسبوع'}</button>
    </section>
  );
  if (!r.success || !r.rates || !Array.isArray(r.groups)) return <LoadError message={r.message || 'لم تصل مراجعة الأسبوع'} onRetry={load} />;
  const w = r.rates.week || {}, p = r.rates.prev || {}, reasons = Object.entries(r.reasons || {}).filter(([, n]) => n);
  return (
    <section data-weekly-review aria-labelledby="gd-week-h">
      <div className="gx-lead"><h2 id="gd-week-h">{r.total ? `${countAr(r.total, 'حالة واحدة', 'حالتان', 'حالات', 'حالة')} تستحق المراجعة` : 'لا حالة تستحق المراجعة هذا الأسبوع'}</h2>
        <p className="stg-m">{lastDaysAr(r.days)}{w.replies != null && `، ${countAr(w.replies, 'رد واحد', 'ردّان', 'ردود', 'ردًا')}`}</p></div>
      <dl className="gx-rates">
        <Rate label="أجاب" now={w.answered_pct} prev={p.answered_pct} />
        <Rate label="لم يتأكد" now={w.unsure_pct} prev={p.unsure_pct} good="down" />
        <Rate label="أوقفه الحارس" now={w.guard_pct} prev={p.guard_pct} good="down" />
      </dl>
      {r.total > 0 && <>
        <p>{reasons.map(([k, n]) => `${REVIEW_REASON_AR[k] || 'سبب آخر'} ${n}`).join('، ')}.{r.repeated ? ` ${countAr(r.repeated, 'سؤال واحد', 'سؤالان', 'أسئلة', 'سؤالًا')} ${r.repeated === 2 ? 'تكررا' : 'تكرر'} ثلاث مرات فأكثر، فهو أولى بالإضافة.` : ''}</p>
        <p className="stg-m">فتحك مسجَّل باسمك.</p>
        {r.groups.map((g) => (
          <details key={g.key} className="gx-group" open={openKey === g.key} onToggle={(e) => e.currentTarget.open && setOpenKey(g.key)}>
            <summary><b>{g.label}</b> <span>{countAr(g.cases.length, 'حالة واحدة', 'حالتان', 'حالات', 'حالة')}</span></summary>
            <ul>{g.cases.map((it) => (
              <li key={it.message_id} data-review-item={it.message_id}>
                <p className="stg-n">{it.question || 'بلا سؤال في المحادثة'}</p>
                <p className="stg-m">{REVIEW_REASON_AR[it.reason] || 'سبب آخر'}{it.repeats > 1 && <>، <b>تكرر {countAr(it.repeats, 'مرة', 'مرتين', 'مرات', 'مرة')}</b></>}، {date(it.at)}</p>
                <div className="stg-line-acts">
                  {onSuggest && it.repeats >= 3 && it.question && <button type="button" className="stg-act" onClick={() => onSuggest(suggestRule(it.question))} data-suggest-rule>اقترح سطر توجيه</button>}
                  <FlagReply m={{ id: it.message_id }} question={it.question || ''} label="أضفها سؤال اختبار" />
                </div>
              </li>
            ))}</ul>
          </details>
        ))}
      </>}
    </section>
  );
}
