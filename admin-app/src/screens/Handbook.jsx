// ════════════════════════════════════════════════════════════════
// استوديو كتاب القائد: الأبواب، والنماذج التعليمية، والمعاينة كمشارك، والتقييم
// ════════════════════════════════════════════════════════════════
// المحرران (الباب والنموذج) بمعاينة حية كما يراها المشارك. الكتابة عبر
// admin.save / admin.delete / admin.reorder، والتقييم عبر admin.review-submission.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CARD_REVIEW_CRITERIA, CHARTER_KEY, DOC_TARGET_MINUTES, cardTeamActionOpen, docMinutes, docOverTarget, lockedFieldKeys, modelFields } from '../../../supabase/functions/leaders-api/capstone.js';
import { workMinutes } from '../../../supabase/functions/leaders-api/logic.js';
import { hintForType, INITIATIVE_TYPES } from '../../../supabase/functions/leaders-api/initiative-type.js';
import { chapterNoteOnly, readingList } from '../../../supabase/functions/leaders-api/model-review.js';
import { DIM, DIMS, L, LVL, SUB_ST, date } from '../leaders.js';
import { LVLS, reorderIds, shortTitle } from '../methodology.js';
import {
  FTYPE, HB_TOOLS, HB_VIEWS, MASTER, RANK, SCOPE_VIEW, SUB_FILTER,
  applyTool, chapterLabs, chapterLint, clearDraft, lintHandbookMd, lintQuiz, draftKey, readDraft, writeDraft, filterHandbookMd, masterBook, maxPoints, nextSort, parseQuiz, ratingLabel, splitList, tierLabel, tiered, words,
} from '../handbook.js';
import Md from '../Md.jsx';
import ExportButton from '../ExportButton.jsx';
import FilterBar, { SortTh, useFilters } from '../FilterBar.jsx';
import { applyFilters, sortRows } from '../filters.js';
import { Empty, Move, moveKeys, NoMatch, Spinner, StatusChip, useBackClose, useBeforeUnload, useEscape, useGuardedClose, useUI } from '../ui.jsx';
import { ScreenHead } from '../PageHeader.jsx';
import { useUnsavedFlag } from '../../../shared/ui/unsaved-registry.js';
import { keepSpot, saveQueue, takeSpot } from '../review-queue.js';
import { CHAPTER_READY, CHAPTER_READY_TONE, chapterReady, countAr, DECIDER_AR, DIM_ROMAN, LEVELS as LEVEL_TITLES, levelFrom, RETURN_COUNT_AR, RUBRIC_SCALE, TERMS, TRACK_COUNT } from '../../../supabase/functions/leaders-api/labels.js';
import { REPO_EDIT_AR } from '../../../supabase/functions/leaders-api/content-lock.js';

const pad = (n) => String(n).padStart(2, '0');
// العدد بتمييزه («بابان» و«5 أبواب» و«12 بابًا»)، والإطار باسمه العربي ورقمه من labels.js وحده
export const chaptersAr = (n) => (n ? countAr(n, 'باب واحد', 'بابان', 'أبواب', 'بابًا') : 'لا أبواب');
export const modelsAr = (n) => (n ? countAr(n, 'نموذج واحد', 'نموذجان', 'نماذج', 'نموذجًا') : 'لا نماذج');

// نقل الباب أو النموذج (المرحلة 18): مكون Move المشترك (ui.jsx) بهدف 32px وtitle يسمي الباب، وAlt مع الأسهم على الصف
// (moveKeys)، وإعلان الموضع الجديد. الكتابة عبر admin.reorder القائم، ويُحفظ الترتيب الجديد بـsaveQueue، وkeepSpot يحفظ موضع القائمة فلا يقفز التمرير بعد إعادة التحميل
export const SPOT_SCOPE = 'handbook';
function RowMove({ rows, entity, id, kind, name, index, total, reload, canWrite, keysRef }) {
  const { toast } = useUI();
  const onMove = async (dir) => {
    const ids = reorderIds(rows, entity, id, dir);
    if (!ids) return null;
    const r = await L('admin.reorder', { entity, ids });
    if (!r.success) { toast(r.message); return null; }
    saveQueue(ids, `${kind} ${name}`, { scope: 'handbook' });
    keepSpot(typeof window === 'undefined' ? 0 : window.scrollY, id, SPOT_SCOPE);
    spotDir = dir;
    reload();
    return ids.indexOf(id) + 1;
  };
  return <Move name={`${kind} ${name}`} onMove={onMove} canWrite={canWrite} first={index === 0} last={index === total - 1} total={total} keysRef={keysRef} />;
}
// بعد إعادة التحميل: يعود التمرير إلى موضعه، والتركيز إلى صف ما نُقل إن لم يكن التركيز داخله
// اتجاه آخر نقل: يعود التركيز إلى زر الاتجاه نفسه، فإن صار معطلًا فإلى عنوان الصف
let spotDir = 0;
function useSpot(dep) {
  useEffect(() => {
    const s = takeSpot(SPOT_SCOPE);
    if (!s) return;
    window.scrollTo?.({ top: s.y });
    const row = s.id && document.querySelector(`[data-hb-row="${CSS.escape ? CSS.escape(s.id) : s.id}"]`);
    if (row && !row.contains(document.activeElement)) {
      const btn = row.querySelectorAll('.la-move-btn')[spotDir > 0 ? 1 : 0];
      const to = btn && btn.getAttribute('aria-disabled') !== 'true' ? btn : row.querySelector('.hb-main') || btn;
      to?.focus({ preventScroll: true });
    }
    spotDir = 0;
  }, [dep]);
}

// إطار المحررين: نافذة كبيرة فوق الصفحة، Esc يغلقها. الحفظ ينتظر رده (busy) فلا تُرسله نقرتان مرتين
function Studio({ label, onClose, children, onSubmit, two }) {
  useEscape(onClose);
  useBackClose(onClose);
  return (
    <div className="mid-ov" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className={`hb-editor hb-ed${two ? ' two' : ''}`} role="dialog" aria-modal="true" aria-label={label} onSubmit={(e) => { e.preventDefault(); onSubmit?.(e.nativeEvent.submitter?.value); }}>
        {children}
      </form>
    </div>
  );
}

function LevelSeg({ value, onChange, disabled }) {
  return (
    <div className="hb-seg" role="radiogroup" aria-label="يظهر لمن مستواه">
      {LVLS.map((l) => (
        <label key={l}><input type="radio" name="min_level" value={l} checked={value === l} disabled={disabled} onChange={() => onChange(l)} /><span>{levelFrom(l)}</span></label>
      ))}
    </div>
  );
}

function QuizView({ qs, reflection, right = 'الصحيحة' }) {
  return (
    <>
      {reflection && <div className="pv-reflect"><b>سؤال للتأمل</b>{reflection}</div>}
      {qs.map((q, i) => (
        <div key={i} className="pv-q"><b><span>{i + 1}</span>{q.q}</b>
          {q.options.map((o, j) => <div key={j} className={`pv-o${j === q.answer ? ' right' : ''}`}>{o}{j === q.answer && <small> {right}</small>}</div>)}
          {q.why && <p className="pv-why">{q.why}</p>}
        </div>
      ))}
    </>
  );
}

// حماية التعديل: مسودة تلقائية، وعرض استعادتها عند الفتح، وتأكيد قبل الإغلاق
// دون حفظ، وتنبيه المتصفح عند مغادرة الصفحة والتعديلات قائمة
function useGuard(key, v, setV, stale = null) {
  const { confirm, toast } = useUI();
  const base = useRef(JSON.stringify(v));
  const dirty = JSON.stringify(v) !== base.current;
  useEffect(() => {
    const d = readDraft(key);
    if (!d || JSON.stringify(d) === base.current) return;
    // مسودة كُتبت على نسخة أقدم من الأصل (تغيّر بعدها بإصدار): استعادتها تُرجع ما تغيّر، فلا تُعرض
    const why = stale?.(d);
    if (why) { clearDraft(key); toast(why); return; }
    confirm('توجد مسودة لم تُحفظ من آخر تعديل هنا. استعادتها؟', { ok: 'استعادة المسودة' }).then((ok) => (ok ? setV(d) : clearDraft(key)));
  }, []); // eslint-disable-line
  useEffect(() => {
    if (!dirty) return undefined;
    const t = setTimeout(() => writeDraft(key, v), 600);
    return () => clearTimeout(t);
  }, [v, dirty, key]);
  useUnsavedFlag(dirty);
  useBeforeUnload(dirty);
  const guardClose = async (close) => {
    if (!dirty || await confirm('لديك تعديلات لم تُحفظ. إغلاق دون حفظ؟ تبقى مسودتها في هذا المتصفح.', { danger: true, ok: 'إغلاق دون حفظ' })) close();
  };
  return { dirty, guardClose, done: () => clearDraft(key) };
}

// ملاحظات الباب أسفل المحرر: الخطأ يمنع الحفظ، والتنبيه يدل على سهو، والنقر ينقل إلى موضعه
function LintBar({ items, onPick }) {
  if (!items.length) return null;
  return (
    <ul className="hb-lint" aria-label="ملاحظات على الباب">{items.map((x, i) => (
      <li key={i} className={x.level}><button type="button" onClick={() => onPick(x)}>
        <b>{x.level === 'error' ? 'خطأ' : 'تنبيه'} · {x.line ? `السطر ${x.line}` : `السؤال ${x.q}`}</b> {x.msg}</button></li>
    ))}</ul>
  );
}

// ══ محرر الباب ══
export function ChapterEditor({ m, dim, catalog, canWrite, onClose }) {
  const { toast } = useUI();
  const d = m?.dimension || dim;
  // _at: آخر تحديث للباب حين فُتح المحرر، يُحفظ مع المسودة فلا تُستعاد مسودة كُتبت على نص أقدم
  const [v, setV] = useState({ title_ar: m?.title_ar || '', min_level: m?.min_level || 'beginner', body_md: m?.body_md || '', reflection_ar: m?.reflection_ar || '', quiz_md: m?.quiz_md || '', _at: m?.updated_at || '' });
  const guard = useGuard(draftKey('chapter', m, d), v, setV, (dr) => ((dr._at || '') !== (m?.updated_at || '')
    ? 'كانت لك مسودة على هذا الباب كُتبت قبل تحديثه (صدر إصدار جديد)، فلم تُستعد كي لا تُرجع ما تغيّر. أعد تعديلك على النص الحالي.' : null));
  const [pane, setPane] = useState('content');
  const [view, setView] = useState(m?.min_level || 'beginner');
  const [scope, setScope] = useState('project');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState('');
  const ta = useRef(null);
  const qa = useRef(null);
  const set = (k) => (e) => setV({ ...v, [k]: e.target.value });
  const qs = parseQuiz(v.quiz_md);
  const bodyLint = lintHandbookMd(v.body_md, v.min_level);
  const quizLint = lintQuiz(v.quiz_md);
  const scoped = /^:::.*scope=/m.test(v.body_md);
  const labs = chapterLabs(catalog, m);
  // المرحلة 4 (الخطوة 3): المتن والتأمل يُرسلان مقترحًا يُعتمد ثم يدخل إصدارًا، والعنوان وحده يُحفظ مباشرة
  const contentChanged = !!m && (v.body_md !== (m.body_md || '') || v.reflection_ar.trim() !== (m.reflection_ar || '').trim());
  const titleChanged = !!m && v.title_ar.trim() !== (m.title_ar || '').trim();
  // ينقل المؤشر إلى السطر أو السؤال ويمرر إليه
  const pick = (x) => {
    const isLine = !!x.line;
    setPane(isLine ? 'content' : 'review');
    requestAnimationFrame(() => {
      const el = isLine ? ta.current : qa.current;
      if (!el) return;
      const lines = el.value.split('\n');
      const at = isLine ? x.line - 1 : lines.findIndex((l, k) => /^س\s*[:：]/.test(l.trim()) && lines.slice(0, k + 1).filter((y) => /^س\s*[:：]/.test(y.trim())).length === x.q);
      const pos = lines.slice(0, Math.max(0, at)).reduce((a, l) => a + l.length + 1, 0);
      el.focus();
      el.setSelectionRange(pos, pos + (lines[at] || '').length);
      el.scrollTop = Math.max(0, (at - 3) * (parseFloat(getComputedStyle(el).lineHeight) || 28));
    });
  };

  const tool = (t) => {
    const el = ta.current;
    const r = applyTool(v.body_md, el.selectionStart, el.selectionEnd, t);
    setV({ ...v, body_md: r.value });
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(r.caret, r.caret); });
  };
  const submit = async (btn) => {
    if (btn === 'cancel') return guard.guardClose(() => onClose());
    if (busy) return;
    if (!v.title_ar.trim()) return setErr('عنوان الباب مطلوب');
    const blockErr = bodyLint.find((x) => x.level === 'error');
    if (blockErr) { pick(blockErr); return setErr(`لا يُحفظ الباب وفيه خطأ في الكتل: السطر ${blockErr.line}، ${blockErr.msg}`); }
    // D01: الاختبار والمستوى محتوى مُقاس من المستودع، فلا يُرسلان. الأبواب الجديدة وحذفها من المستودع كذلك.
    // المتن وسؤال التأمل: مقترح لكل قسم تغيّر (admin.book-proposal-edit)، يراه المراجعون في الكتاب الأم ويعتمده المدير العام
    if (!titleChanged && !contentChanged) return setErr('لم يتغير شيء بعد');
    if (contentChanged && reason.trim().length < 10) return setErr('اكتب سبب التعديل (10 أحرف على الأقل): ما الذي يتحسن، ولمن');
    setBusy(true);
    const msgs = [];
    if (titleChanged) {
      const r = await L('admin.save', { entity: 'handbook_modules', row: { id: m.id, title_ar: v.title_ar.trim() } });
      if (!r.success) { setBusy(false); return setErr(r.message); }
      msgs.push('حُفظ العنوان');
    }
    if (contentChanged) {
      const r = await L('admin.book-proposal-edit', { module_id: m.id, body_md: v.body_md, reflection_ar: v.reflection_ar, base_body_md: m.body_md || '', base_reflection_ar: m.reflection_ar || '', reason: reason.trim(), submit: btn !== 'draft' });
      if (!r.success) { setBusy(false); return setErr(r.message); }
      msgs.push(`${btn === 'draft' ? 'حُفظ مسودةَ مقترح' : 'عُرض على اللجنة'}: ${r.sections.join('، ')}`);
    }
    setBusy(false);
    guard.done();
    toast(msgs.join(' · '));
    onClose(true);
  };

  return (
    <Studio label={m ? `تحرير الباب: ${m.title_ar}` : 'باب جديد'} onClose={() => guard.guardClose(() => onClose())} onSubmit={submit}>
      <header className="hb-ed-head">
        <div className="hb-ed-name"><small>{DIM[d]}{labs.length > 0 && <span className="hb-ed-labs"> · مختبرات أسفل الباب: {labs.map((l) => l.title_ar).join('، ')}</span>}</small>
          <input aria-label="عنوان الباب" placeholder="عنوان الباب" value={v.title_ar} onChange={set('title_ar')} readOnly={!canWrite} /></div>
        <div className="hb-ed-lvl"><small>يظهر لمن مستواه (من المستودع)</small><LevelSeg value={v.min_level} onChange={() => {}} disabled /></div>
        <div className="hb-ed-btns">
          {canWrite && contentChanged && <button className="btn-sm ghost" value="draft" disabled={busy}>احفظه مسودة</button>}
          {canWrite && <button className="btn-sm primary" value="save" disabled={busy}>{contentChanged ? 'اعرض التعديل على اللجنة' : 'حفظ العنوان'}</button>}
          <button className="btn-sm ghost" value="cancel" formNoValidate>إغلاق</button>
        </div>
      </header>
      <nav className="hb-ed-tabs">
        <button type="button" className={pane === 'content' ? 'on' : ''} onClick={() => setPane('content')}>المحتوى {bodyLint.length > 0 && <i className="hb-warn">· {bodyLint.length} ملاحظة</i>}</button>
        <button type="button" className={pane === 'review' ? 'on' : ''} onClick={() => setPane('review')}>التأمل والاختبار {qs.length > 0 && <i>({qs.length})</i>} {quizLint.length > 0 && <i className="hb-warn">· {quizLint.length} ملاحظة</i>}</button>
      </nav>
      {pane === 'content' ? (
        <div className="hb-ed-pane" data-p="content">
          {canWrite && <div className="hb-ed-tools">{HB_TOOLS.map((t) => <button key={t[1]} type="button" className={t[2] === 'block' ? 'blk' : ''} onClick={() => tool(t)}>{t[1]}</button>)}</div>}
          <div className="hb-ed-panes">
            <div className="hb-ed-src"><div className="hb-ed-cap">المحتوى</div>
              <textarea ref={ta} aria-label="محتوى الباب" spellCheck={false} readOnly={!canWrite} value={v.body_md} onChange={set('body_md')}
                placeholder="اكتب محتوى الباب هنا. استخدم الأزرار أعلاه للعناوين والبنود والفقرات المخصصة لكل مستوى." /></div>
            <div className="hb-ed-out">
              <div className="hb-ed-cap">كما يقرؤه المشارك
                <span className="hb-seg sm">{LVLS.map((l) => <button key={l} type="button" className={view === l ? 'on' : ''} onClick={() => setView(l)}>{LVL[l]}</button>)}</span>
                {scoped && <span className="hb-seg sm" aria-label="نطاق العمل">{SCOPE_VIEW.map(([k, l]) => <button key={k} type="button" className={scope === k ? 'on' : ''} onClick={() => setScope(k)}>{l}</button>)}</span>}
                <span className="hb-ed-wc">{words(filterHandbookMd(v.body_md, view, scope))} كلمة لهذا القارئ</span></div>
              <article className="hb-page"><h3 className="hb-page-t">{v.title_ar || 'عنوان الباب'}</h3>
                <div className="la-md">{RANK[view] < RANK[v.min_level]
                  ? <p className="la-muted">هذا الباب لا يظهر لمستوى {LVL[view]}؛ هو {levelFrom(v.min_level)}.</p>
                  : filterHandbookMd(v.body_md, view, scope) ? <Md text={filterHandbookMd(v.body_md, view, scope)} /> : <p className="la-muted">لا محتوى بعد.</p>}</div>
              </article>
            </div>
          </div>
        </div>
      ) : (
        <div className="hb-ed-pane" data-p="review">
          <div className="hb-ed-panes">
            <div className="hb-ed-src qz-src">
              <label>سؤال التأمل<textarea rows={2} readOnly={!canWrite} value={v.reflection_ar} onChange={set('reflection_ar')} placeholder="سؤال يربط الباب بعمل المشارك الحقيقي" /></label>
              <div className="qz-head"><b>الاختبار القصير</b></div>
              <p className="la-note" role="note">الاختبار {REPO_EDIT_AR}. يُعدَّل ملف الباب في supabase/content/handbook ثم يُولَّد الترحيل.</p>
              <textarea ref={qa} className="qz-md" aria-label="أسئلة الاختبار" spellCheck={false} readOnly value={v.quiz_md} />
            </div>
            <div className="hb-ed-out"><div className="hb-ed-cap">كما يراه المشارك بعد الباب</div>
              <article className="hb-page qz-out">
                <QuizView qs={qs} reflection={v.reflection_ar.trim()} />
                {!qs.length && <p className="la-muted">لا اختبار لهذا الباب بعد. يُضاف في ملف الباب بالمستودع مع ترحيله.</p>}
                <p className="la-muted">أقصى نقاط الباب: {maxPoints(qs.length, !!v.reflection_ar.trim())} · تُخلط الخيارات لكل مشارك، فلا يدل موضع الخيار على صحته</p>
              </article></div>
          </div>
        </div>
      )}
      <div className="hb-ed-foot">
        {canWrite && <p className="la-note" role="note">تعديل المتن أو سؤال التأمل يُرسل مقترحًا لكل قسم تغيّر، يراه المراجعون في «الكتاب الأم» ويعتمده المدير العام، ثم يدخل الإصدار التالي. لا يتغير ما يقرؤه المشاركون بالحفظ. العنوان وحده يُحفظ مباشرة.</p>}
        {canWrite && contentChanged && <label className="hb-ed-reason">سبب التعديل<textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="ما الذي يتحسن، ولمن. يظهر للجنة مع الفرق" /></label>}
        <LintBar items={pane === 'content' ? bodyLint : quizLint} onPick={pick} />
        {err && <div className="la-err" role="alert">{err}</div>}
      </div>
    </Studio>
  );
}

// ══ النموذج التعليمي: دليله وحقوله كما يراها المشارك ══
function ModelGuide({ m }) {
  return (
    <div className="mp-hero"><span className="mp-icon">{m.icon || '◆'}</span>
      <div><small>{DIM[m.dimension]} · {levelFrom(m.min_level)}</small><h3>{m.title_ar}</h3><p>{m.summary_ar || ''}</p></div>
      <span className="mp-pts"><b>{m.points}</b>نقطة</span>
    </div>
  );
}
function ModelSteps({ m }) {
  return (
    <div className="mp-guide">
      {m.when_ar && <><h4>متى تستخدمه</h4><p>{m.when_ar}</p></>}
      {m.steps_ar && <><h4>الخطوات</h4><ol>{String(m.steps_ar).split('\n').filter(Boolean).map((x, i) => <li key={i}>{x}</li>)}</ol></>}
      {m.source_ar && <p className="mp-src">{m.source_ar}</p>}
    </div>
  );
}
function ModelForm({ m, answers = {} }) {
  return (
    <div className="mp-form">{(m.fields || []).map((f, k) => {
      const v = answers[f.key];
      let input;
      if (f.type === 'select') input = <div className="mp-seg">{(f.options || []).map((o) => <span key={o} className={v === o ? 'on' : ''}>{o}</span>)}</div>;
      else if (f.type === 'table') {
        const rows = Array.isArray(v) && v.length ? v : Array.from({ length: f.min_rows || 1 }, () => []);
        // عمل مشارك: العمود المخفي للتأسيسي (columns_beginner) لا يُعرض إن بقي فارغًا في كل الصفوف، والمكتوب فيه يبقى ظاهرًا (قاعدة «لا فقد»)
        const cb = Array.isArray(f.columns_beginner) && Array.isArray(v) && v.length ? f.columns_beginner : null;
        const shown = (f.columns || []).map((c, j) => j).filter((j) => !cb || cb.includes(j) || rows.some((r) => String((r || [])[j] ?? '').trim()));
        input = (
          <div className="mp-table-wrap"><table className="mp-table">
            <thead><tr><th>#</th>{shown.map((j) => <th key={f.columns[j]}>{f.columns[j]}</th>)}</tr></thead>
            <tbody>{rows.map((r, i) => <tr key={i}><td>{i + 1}</td>{shown.map((j) => <td key={f.columns[j]}>{(r || [])[j] || ''}</td>)}</tr>)}</tbody>
          </table></div>
        );
      } else input = <div className={`mp-in${f.type === 'textarea' ? ' big' : ''}`}>{v || ''}</div>;
      return <React.Fragment key={f.key || k}>{f.group && f.group !== m.fields[k - 1]?.group && <h5 className="mp-group">{f.group}</h5>}
        <div className="mp-f"><b>{f.label}{f.required === false ? ' (اختياري)' : ''}</b>{f.hint && <small>{f.hint}</small>}{input}</div></React.Fragment>;
    })}</div>
  );
}

function ModelEditor({ m, dim, catalog, canWrite, onClose }) {
  const { toast, confirm } = useUI();
  const d = m?.dimension || dim;
  const [v, setV] = useState(() => ({
    title_ar: m?.title_ar || '', icon: m?.icon || '◆', points: m?.points ?? 30, active: m?.active !== false, min_level: m?.min_level || 'beginner',
    summary_ar: m?.summary_ar || '', when_ar: m?.when_ar || '', steps_ar: m?.steps_ar || '', source_ar: m?.source_ar || '',
    capstone_sort: m?.capstone_sort ?? '', scopes: m?.scopes || [],
    fields: JSON.parse(JSON.stringify(m?.fields || [{ key: 'project', label: 'اسم المشروع', type: 'text', required: true, bind: 'initiative' }])),
  }));
  // جداول النماذج الأخرى: مصدر يستورد منه هذا النموذج صفوفه بدل إعادة كتابتها
  const sources = (catalog.learning_models || []).filter((x) => x.id !== m?.id && (x.fields || []).some((f) => f.type === 'table'));
  // نطاق واحد على الأقل يبقى مختارًا، والثلاثة معًا تعني «للجميع» فتُحفظ فارغة
  const toggle = (list, k) => {
    const all = SCOPE_VIEW.map(([x]) => x);
    const cur = list.length ? list : all;
    const next = cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k];
    return !next.length ? cur : next.length === all.length ? [] : next;
  };
  // مفاتيح الحقول المحفوظة (م4): المفتاح لا يُحرَّر من هنا، والمقفل منها (فحص أو استيراد) لا يُحذف، وما يُحذف غيره يُؤكَّد
  const savedKeys = useMemo(() => new Set((m?.fields || []).map((f) => f.key)), [m]);
  const locked = useMemo(() => (m ? lockedFieldKeys(m.key, catalog.learning_models || []) : {}), [m, catalog]);
  const [dropKeys, setDropKeys] = useState([]);
  // المعاينة بحسب المستوى والنطاق (م4): الحقول كما تظهر لمعتمد اليوم، ووقت الفصل والوثيقة كلها والمستهدف
  const [pv, setPv] = useState({ level: 'beginner', scope: 'project', type: '' });
  const guard = useGuard(draftKey('model', m, d), v, setV);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setV({ ...v, [k]: e.target.value });
  const setField = (i, patch) => setV({ ...v, fields: v.fields.map((f, k) => (k === i ? { ...f, ...patch } : f)) });
  const moveField = (i, dir) => {
    const j = i + dir;
    if (j < 0 || j >= v.fields.length) return;
    const fs = [...v.fields];
    [fs[i], fs[j]] = [fs[j], fs[i]];
    setV({ ...v, fields: fs });
  };
  const submit = async (btn) => {
    if (btn === 'cancel') return guard.guardClose(() => onClose());
    // كل نقرة على «حفظ النموذج» لنموذج جديد كانت تُنشئ صفًا (مفتاحه من الوقت)، فتتكرر النماذج على اتصال بطيء
    if (busy) return;
    let r;
    if (btn === 'delete') {
      if (!(await confirm(`حذف النموذج "${m.title_ar}"؟`, { danger: true }))) return;
      setBusy(true);
      r = await L('admin.delete', { entity: 'learning_models', id: m.id });
    } else {
      if (!v.title_ar.trim()) return setErr('اسم النموذج مطلوب');
      const row = { ...v, title_ar: v.title_ar.trim(), icon: v.icon.trim(), points: Number(v.points) || 0 };
      Object.assign(row, m ? { id: m.id } : { dimension: d, sort: nextSort(catalog.learning_models || [], d) });
      setBusy(true);
      r = await L('admin.save', { entity: 'learning_models', row, drop_keys: dropKeys.filter((k) => !v.fields.some((f) => f.key === k)) });
    }
    setBusy(false);
    if (!r.success) return setErr(r.message);
    guard.done();
    toast(btn === 'delete' ? 'حُذف النموذج' : 'حُفظ النموذج');
    onClose(true);
  };
  const live = { ...v, dimension: d };
  // لحظة الحفظ نفسها لا تاريخ UTC: تاريخ اليوم وحده يُلزم بعد 21:00 UTC من اعتُمد مساره قبل الحفظ في يوم الرياض نفسه
  const today = new Date().toISOString();
  // إلزامي: الحقل الجديد مطلوب من الجميع، والقائم «إلزامي للجدد فقط» افتراضيًا (required_after بتاريخ اليوم) فلا تنخفض جاهزية من بدأ
  const setRequired = (i, f, on) => {
    if (!on) return setField(i, { required: false, required_after: undefined });
    if (savedKeys.has(f.key) && f.required === false) return setField(i, { required: false, required_after: f.required_after || today });
    return setField(i, { required: true, required_after: undefined });
  };
  const removeField = async (i, f) => {
    if (locked[f.key]) return toast(`لا يُحذف هذا الحقل: ${locked[f.key]}`);
    if (savedKeys.has(f.key) && !(await confirm(`حذف الحقل «${f.label}»؟ إن كان للمشاركين إجابات فيه فستختفي من وثائقهم، ويطلب الحفظ تأكيدك.`, { danger: true }))) return;
    if (savedKeys.has(f.key)) setDropKeys((x) => [...new Set([...x, f.key])]);
    setV({ ...v, fields: v.fields.filter((_, k) => k !== i) });
  };
  const preview = useMemo(() => {
    const levels = { milestone: pv.level, impact: pv.level, leadership: pv.level };
    const since = new Date().toISOString();
    // المعاينة بنوع المبادرة (م6): التأسيسي يرى مثال النوع في التلميح، وبلا نوع المثال العام
    const fields = modelFields(live, levels, pv.scope, null, null, since).map((f) => (pv.level === 'beginner' && pv.type ? { ...f, hint: hintForType(f.hint, f, pv.type) } : f));
    const others = (catalog.learning_models || []).filter((x) => x.id !== m?.id);
    const all = live.capstone_sort === '' || live.capstone_sort == null ? others : [...others, { ...live, id: m?.id || 'new', key: m?.key || 'new', capstone_sort: Number(live.capstone_sort) }];
    const doc = docMinutes(all, levels, pv.scope, null, since, null);
    return { fields, minutes: workMinutes(fields), doc, target: DOC_TARGET_MINUTES[pv.level], over: docOverTarget(doc, pv.level) };
  }, [live, pv, catalog, m]);

  return (
    <Studio label={m ? `تحرير النموذج: ${m.title_ar}` : 'نموذج جديد'} onClose={() => guard.guardClose(() => onClose())} onSubmit={submit} two>
      <header className="hb-ed-head">
        <div className="hb-ed-name"><small>{DIM[d]} · نموذج تعليمي</small>
          <input aria-label="اسم النموذج" placeholder="اسم النموذج" value={v.title_ar} onChange={set('title_ar')} readOnly={!canWrite} /></div>
        <div className="hb-ed-lvl"><small>يظهر لمن مستواه</small><LevelSeg value={v.min_level} onChange={(l) => setV({ ...v, min_level: l })} disabled={!canWrite} /></div>
        <div className="hb-ed-btns">
          {canWrite && <button className="btn-sm primary" value="save" disabled={busy}>حفظ النموذج</button>}
          <button className="btn-sm ghost" value="cancel" formNoValidate>إغلاق</button>
          {canWrite && m && <button className="hb-del" value="delete" formNoValidate disabled={busy}>حذف</button>}
        </div>
      </header>
      <fieldset className="hb-ed-panes" disabled={!canWrite}>
        <div className="hb-ed-src me-src">
          <div className="me-grid">
            <label>الأيقونة<input value={v.icon} maxLength={2} onChange={set('icon')} /></label>
            <label>النقاط عند التسليم<input type="number" min="0" max="500" value={v.points} onChange={set('points')} /></label>
            <label className="me-check"><input type="checkbox" checked={v.active} onChange={(e) => setV({ ...v, active: e.target.checked })} /> ظاهر للمشاركين</label>
          </div>
          <div className="me-cap">
            <label>ترتيبه فصلًا في وثيقة المبادرة داخل وحدته<input type="number" min="1" max="999" placeholder="فارغ: ليس فصلًا" value={v.capstone_sort} onChange={set('capstone_sort')} /></label>
            <div className="me-scopes" role="group" aria-label="نطاقات العمل التي يظهر لها"><small>يظهر لنطاق</small>
              {SCOPE_VIEW.map(([k, l]) => <label key={k}><input type="checkbox" checked={!v.scopes.length || v.scopes.includes(k)}
                onChange={() => setV({ ...v, scopes: toggle(v.scopes, k) })} /> {l}</label>)}</div>
            <small className="la-muted">النموذج نفسه فصل في وثيقة المبادرة ومتطلب في الرحلة، فما يكتبه المشارك مرة يظهر في كل مكان.</small>
          </div>
          <label>الوصف المختصر<textarea rows={2} value={v.summary_ar} onChange={set('summary_ar')} /></label>
          <label>متى يستخدمه<textarea rows={2} value={v.when_ar} onChange={set('when_ar')} /></label>
          <label>الخطوات (سطر لكل خطوة)<textarea rows={4} value={v.steps_ar} onChange={set('steps_ar')} /></label>
          <label>المصدر الملهم<input value={v.source_ar} placeholder="مستلهم من …" onChange={set('source_ar')} /></label>
          <div className="fb">
            <div className="fb-head"><b>حقول النموذج</b>
              <button type="button" className="btn-sm ghost" onClick={() => setV({ ...v, fields: [...v.fields, { key: `f${Date.now().toString(36)}`, label: 'حقل جديد', type: 'textarea', required: true }] })}>+ حقل</button></div>
            <div className="fb-list">{v.fields.map((f, i) => (
              <div key={f.key || i} className="fb-row">
                <span className="fb-n">{i + 1}</span>
                <input aria-label={`عنوان الحقل ${i + 1}`} value={f.label} placeholder="عنوان الحقل" onChange={(e) => setField(i, { label: e.target.value })} />
                <select aria-label={`نوع الحقل ${i + 1}`} value={f.type} onChange={(e) => setField(i, { type: e.target.value })}>{Object.entries(FTYPE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
                <input aria-label={`تلميح الحقل ${i + 1}`} value={f.hint || ''} placeholder="تلميح (اختياري)" onChange={(e) => setField(i, { hint: e.target.value })} />
                {f.type === 'select' && <input aria-label={`خيارات الحقل ${i + 1}`} defaultValue={(f.options || []).join('، ')} placeholder="الخيارات مفصولة بفاصلة" onChange={(e) => setField(i, { options: splitList(e.target.value) })} />}
                {f.type === 'table' && <>
                  <input aria-label={`أعمدة الحقل ${i + 1}`} defaultValue={(f.columns || []).join('، ')} placeholder="الأعمدة مفصولة بفاصلة" onChange={(e) => setField(i, { columns: splitList(e.target.value) })} />
                  <input aria-label={`أقل عدد صفوف للحقل ${i + 1}`} type="number" min="1" max="30" value={f.min_rows || 1} onChange={(e) => setField(i, { min_rows: Number(e.target.value) || 1 })} />
                  <input aria-label={`أقل عدد صفوف للتأسيسي في الحقل ${i + 1}`} type="number" min="1" max="30" placeholder="للتأسيسي" title="أقل عدد صفوف للمستوى التأسيسي إن كان أخف" value={f.min_rows_beginner || ''} onChange={(e) => setField(i, { min_rows_beginner: Number(e.target.value) || undefined })} />
                  {/* أعمدة التأسيسي (تخفيف المبادرة للتأسيسي): أرقام الأعمدة الظاهرة من 1، وعناوينها بلغة بسيطة بالترتيب نفسه */}
                  <input aria-label={`أعمدة التأسيسي في الحقل ${i + 1}`} placeholder="أعمدة التأسيسي: 1، 3" title="أرقام الأعمدة الظاهرة للتأسيسي، من 1. فارغ: كل الأعمدة"
                    defaultValue={(f.columns_beginner || []).map((x) => x + 1).join('، ')} onChange={(e) => { const n = splitList(e.target.value).map((x) => Number(x) - 1).filter((x) => Number.isInteger(x) && x >= 0); setField(i, { columns_beginner: n.length ? n : undefined }); }} />
                  <input aria-label={`عناوين أعمدة التأسيسي في الحقل ${i + 1}`} placeholder="عناوينها للتأسيسي مفصولة بفاصلة" defaultValue={(f.labels_beginner || []).join('، ')} onChange={(e) => setField(i, { labels_beginner: splitList(e.target.value) })} />
                </>}
                <label className="fb-req"><input type="checkbox" checked={f.required !== false || !!f.required_after} onChange={(e) => setRequired(i, f, e.target.checked)} /> إلزامي</label>
                {savedKeys.has(f.key) && f.required_after && <select aria-label={`من يُلزم بالحقل ${i + 1}`} value="new" onChange={(e) => e.target.value === 'all' && setField(i, { required: true, required_after: undefined })}>
                  <option value="new">للجدد فقط (من {String(f.required_after).slice(0, 10)})</option><option value="all">للجميع</option></select>}
                {/* إلزام بشرط (مصفوفة الوثيقة بحسب المستوى): تأشير «إلزامي» يجعله مطلوبًا من الجميع ويلغي الشرط فعليًا */}
                {f.required === false && (f.required_from || f.required_after) && <small className="fb-cond" title="تأشير «إلزامي» يجعله مطلوبًا من الجميع">{[f.required_from && `مطلوب ${levelFrom(f.required_from)}`, f.required_after && `مطلوب للمعتمدين بعد ${String(f.required_after).slice(0, 10)}`].filter(Boolean).join('، و')}</small>}
                <div className="fb-more">
                  <small className="la-muted" title={locked[f.key] || 'المفتاح ثابت بعد الحفظ'}>المفتاح: <code>{f.key}</code>{locked[f.key] ? ` · ${locked[f.key]}` : ''}</small>
                  <input aria-label={`مجموعة الحقل ${i + 1}`} value={f.group || ''} placeholder="عنوان مجموعة يسبقه (اختياري)" onChange={(e) => setField(i, { group: e.target.value || undefined })} />
                  <input aria-label={`سؤال الحقل للتأسيسي ${i + 1}`} value={f.label_beginner || ''} placeholder="سؤال مباشر للتأسيسي (اختياري)" onChange={(e) => setField(i, { label_beginner: e.target.value || undefined })} />
                  <input aria-label={`لماذا نسأل للتأسيسي ${i + 1}`} value={f.hint_beginner || ''} placeholder="لماذا نسأل، للتأسيسي (اختياري)" onChange={(e) => setField(i, { hint_beginner: e.target.value || undefined })} />
                  {/* مثال لكل نوع مبادرة للتأسيسي (م6): يحل محل المثال العام في التلميح، وما فرغ يرجع إليه */}
                  {INITIATIVE_TYPES.map((t) => <input key={t.key} aria-label={`مثال ${t.label} للحقل ${i + 1}`} value={f.examples_by_type?.[t.key] || ''} placeholder={`مثال لمبادرة ${t.label} (اختياري)`}
                    onChange={(e) => { const ex = { ...(f.examples_by_type || {}), [t.key]: e.target.value || undefined }; setField(i, { examples_by_type: Object.values(ex).some(Boolean) ? ex : undefined }); }} />)}
                  {f.required === false && <>
                    <select aria-label={`مطلوب من مستوى للحقل ${i + 1}`} value={f.required_from || ''} onChange={(e) => setField(i, { required_from: e.target.value || undefined })}>
                      <option value="">اختياري لكل المستويات</option>
                      {LVLS.filter((l) => l !== 'beginner').map((l) => <option key={l} value={l}>مطلوب {levelFrom(l)}</option>)}</select>
                    <input aria-label={`مطلوب للمعتمدين بعد تاريخ للحقل ${i + 1}`} type="date" title="مطلوب لمن اعتُمد مساره في هذا اليوم أو بعده" value={String(f.required_after || '').slice(0, 10)}
                      onChange={(e) => setField(i, { required_after: e.target.value || undefined })} />
                  </>}
                  <select aria-label={`مستوى الحقل ${i + 1}`} value={f.min_level || 'beginner'} onChange={(e) => setField(i, { min_level: e.target.value })}>
                    {LVLS.map((l) => <option key={l} value={l}>{levelFrom(l)}</option>)}</select>
                  <span className="me-scopes" role="group" aria-label={`نطاقات الحقل ${i + 1}`}>{SCOPE_VIEW.map(([k, l]) => <label key={k}><input type="checkbox" checked={!(f.scopes || []).length || f.scopes.includes(k)}
                    onChange={() => setField(i, { scopes: toggle(f.scopes || [], k) })} /> {l}</label>)}</span>
                  <label title="يظهر لمن محور الأولوية في مساره هو محور هذا النموذج"><input type="checkbox" checked={f.track === true} onChange={(e) => setField(i, { track: e.target.checked || undefined })} /> تعمق المسار فقط</label>
                  {f.type === 'text' && <label><input type="checkbox" checked={f.bind === 'initiative'} onChange={(e) => setField(i, { bind: e.target.checked ? 'initiative' : undefined })} /> يأخذ اسم المبادرة من بطاقتها</label>}
                  {f.type === 'table' && <select aria-label={`استيراد الحقل ${i + 1}`} value={f.import ? `${f.import.model}|${f.import.field}` : ''}
                    onChange={(e) => { const [model, field] = e.target.value.split('|'); setField(i, { import: model ? { model, field } : undefined }); }}>
                    <option value="">بلا استيراد</option>
                    {sources.flatMap((x) => x.fields.filter((t) => t.type === 'table').map((t) => <option key={`${x.key}|${t.key}`} value={`${x.key}|${t.key}`}>يستورد من {x.title_ar}: {t.label}</option>))}</select>}
                </div>
                <span className="fb-acts">
                  <button type="button" aria-label={`رفع الحقل ${i + 1}`} onClick={() => moveField(i, -1)}>▲</button>
                  <button type="button" aria-label={`خفض الحقل ${i + 1}`} onClick={() => moveField(i, 1)}>▼</button>
                  <button type="button" aria-label={`حذف الحقل ${i + 1}`} disabled={!!locked[f.key]} title={locked[f.key] || undefined} onClick={() => removeField(i, f)}>×</button>
                </span>
              </div>
            ))}</div>
          </div>
        </div>
        <div className="hb-ed-out"><div className="hb-ed-cap">كما يراه المشارك</div>
          <div className="me-pv" role="group" aria-label="المعاينة بحسب المستوى والنطاق">
            <select aria-label="مستوى المعاينة" value={pv.level} onChange={(e) => setPv({ ...pv, level: e.target.value })}>{LVLS.map((l) => <option key={l} value={l}>{LEVEL_TITLES.find((x) => x.key === l)?.title || l}</option>)}</select>
            <select aria-label="نطاق المعاينة" value={pv.scope} onChange={(e) => setPv({ ...pv, scope: e.target.value })}>{SCOPE_VIEW.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
            {pv.level === 'beginner' && <select aria-label="نوع المبادرة في المعاينة" value={pv.type} onChange={(e) => setPv({ ...pv, type: e.target.value })}>
              <option value="">الأمثلة العامة</option>{INITIATIVE_TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}</select>}
            <small>هذا الفصل نحو {preview.minutes} دقيقة · الوثيقة كلها {preview.doc} من {preview.target} دقيقة مستهدفة</small>
            {preview.over && <small className="la-err" role="status">الوثيقة لهذا المستوى تتجاوز الوقت المستهدف بأكثر من 20%</small>}
          </div>
          <article className="hb-page mp"><ModelGuide m={live} /><ModelSteps m={live} /><ModelForm m={{ ...live, fields: preview.fields }} /></article></div>
      </fieldset>
      {err && <div className="la-err" role="alert">{err}</div>}
    </Studio>
  );
}

// ══ تقييم عمل مشارك ══
export function Submission({ id, canWrite, onClose }) {
  const { toast } = useUI();
  const [x, setX] = useState(null);
  const [rating, setRating] = useState(0);
  const [keep, setKeep] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [bonus, setBonus] = useState(0);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [why, setWhy] = useState('');
  // ما كتبه المقيّم ولم يعتمده: Esc والنقر خارجها و«إغلاق» تسأل قبل أن يضيع
  const close = useGuardedClose(!!x && (rating !== (x.rating || 0) || feedback !== (x.feedback_ar || '') || String(bonus) !== String(x.bonus || 0)), () => onClose(), { back: false }); // الرجوع يتولاه إطار Studio
  useEffect(() => {
    L('admin.submission', { id }).then((r) => {
      if (!r.success) { toast(r.message); return onClose(); }
      setX(r.submission); setRating(r.submission.rating || 0); setKeep(false); setFeedback(r.submission.feedback_ar || ''); setBonus(r.submission.bonus || 0);
    });
  }, [id]); // eslint-disable-line
  if (!x) return <div className="mid-ov"><Spinner /></div>;
  const m = x.learning_models;
  const gate = m.key === CHARTER_KEY;
  const submit = async (btn) => {
    if (btn === 'cancel') return close();
    if (busy) return;
    // البطاقة اعتماد يحتاج تقديرًا، والنموذج العادي ملاحظة: التقدير فيه اختياري («بوابتان، والباقي ملاحظات»)
    if (btn === 'reviewed' && gate && !rating) return setErr('اختر مستوى من السلّم');
    if (btn === 'returned' && !feedback.trim()) return setErr('اكتب ملاحظاتك ليعرف المشارك ما يطوّره');
    // فصل في وثيقة المبادرة: ملاحظة لا إعادة («الوثيقة الحية»، chapterNoteOnly)، والخادم يحكم بالقاعدة نفسها
    if (btn === 'returned' && chapterNoteOnly(m)) btn = 'reviewed';
    setBusy(true);
    const r = await L('admin.review-submission', { id: x.id, status: btn, rating: rating || undefined, feedback, bonus, ...(btn === 'returned' && !gate ? { keep_counted: keep } : {}) });
    setBusy(false);
    if (!r.success) return setErr(r.message);
    toast(btn === 'reviewed' ? (gate ? 'اعتُمدت البطاقة' : 'حُفظت الملاحظة') : (gate ? 'أُعيدت للمشارك' : (keep ? 'أُعيد للمشارك ليعدّله، ويبقى محتسبًا' : 'أُعيد للمشارك ليعدّله، وعُلّق احتسابه حتى يعيد تسليمه')));
    onClose(true);
  };
  // البطاقة المتأخرة عند المستشار أكثر من يومي عمل: «اعتمد نيابةً أو أعد الإسناد» بسبب مكتوب يُسجَّل في التدقيق (admin.card-action)
  const teamAct = async (action) => {
    if (busy) return;
    if (why.trim().length < 10) return setErr('اكتب سبب الإجراء (عشرة أحرف على الأقل)');
    if (action === 'approve' && !rating) return setErr('اختر مستوى من السلّم');
    setBusy(true);
    const r = await L('admin.card-action', { id: x.id, card_action: action, reason: why, feedback });
    setBusy(false);
    if (!r.success) return setErr(r.message);
    toast(action === 'approve' ? 'اعتُمدت البطاقة نيابةً عن المستشار' : 'أُعيد إسناد البطاقة إلى الفريق');
    onClose(true);
  };
  return (
    <Studio label={`تقييم عمل ${x.participants.full_name}`} onClose={close} onSubmit={submit} two>
      <header className="hb-ed-head">
        <div className="hb-ed-name"><small>{m.title_ar} · {DIM[m.dimension]}</small><b className="sub-who">{x.participants.full_name}</b>
          <small className="sub-meta">{[x.participants.job_title, x.participants.organization_name].filter(Boolean).join(' · ')} · سُلّم {date(x.submitted_at)}{x.decided_by && <span data-testid="sub-decided-by"> · من قرر: {DECIDER_AR[x.decided_by]}</span>}</small></div>
        <div className="hb-ed-btns"><span className={`la-chip ${SUB_ST[x.status]?.[1] || ''}`}>{SUB_ST[x.status]?.[0] || ''}</span><button className="btn-sm ghost" value="cancel" formNoValidate>إغلاق</button></div>
      </header>
      <div className="hb-ed-panes sub-panes">
        <div className="hb-ed-out"><div className="hb-ed-cap">عمل المشارك</div><article className="hb-page mp"><ModelForm m={m} answers={x.answers || {}} /></article></div>
        <aside className="sub-review">
          <h4>{gate ? 'اعتمادك' : 'ملاحظتك'}</h4>
          {!gate && <p className="la-muted">التسليم محتسب للمشارك منذ سلّمه. اكتب ملاحظة إن شئت، أو اطلب تعديلًا يفتحه له دون أن يوقف رحلته، واختر هل يبقى محتسبًا حتى يعيده.</p>}
          {/* بطاقة المبادرة: اعتمادها قرار على اختيار المبادرة نفسها، قبل أن يبني المشارك وثيقته عليها */}
          {m.key === CHARTER_KEY && (
            <div className="sub-gate" role="note">
              <b>اعتماد البطاقة قرار على اختيار المبادرة</b>
              <ul>{CARD_REVIEW_CRITERIA.map((c) => <li key={c}>{c}</li>)}</ul>
              <small>إن لم تتحقق فأعدها بملاحظة تسمّي ما ينقص. المشارك لا يسلّم وثيقته قبل اعتمادها.</small>
            </div>
          )}
          {/* اعتماد الإدارة نيابةً متاح في أي وقت بسبب يُسجَّل (قرار المالك 2026-11-30)، وإعادة الإسناد بعد تأخرها يومي عمل */}
          {canWrite && gate && x.status === 'submitted' && (
            <div className="sub-gate" role="note" {...(cardTeamActionOpen(x) ? { 'data-card-overdue': '' } : {})} data-card-team>
              <b>{cardTeamActionOpen(x) ? 'تأخرت عند المستشار أكثر من يومي عمل' : 'قرار الإدارة في البطاقة'}</b>
              <label>سبب الإجراء (يُسجَّل في التدقيق)<textarea rows={2} value={why} onChange={(e) => setWhy(e.target.value)} /></label>
              <div className="la-row"><button type="button" className="btn-sm" disabled={busy} onClick={() => teamAct('approve')}>اعتمد نيابةً</button>{cardTeamActionOpen(x) && <button type="button" className="btn-sm ghost" disabled={busy} onClick={() => teamAct('reassign')}>أعد الإسناد إلى الفريق</button>}</div>
            </div>
          )}
          {/* D08: السلّم الرباعي الواحد بأسمائه ومراسيه من labels.js، بدل النجوم الخمس */}
          <div className="sub-scale" role="radiogroup" aria-label="التقييم">{RUBRIC_SCALE.levels.map((l) => (
            <label key={l.n} className={rating === l.n ? 'on' : ''}><input type="radio" name="rating" value={l.n} checked={rating === l.n} disabled={!canWrite} onChange={() => setRating(l.n)} />
              <b>{l.ar}</b><small>{l.anchor_ar}</small></label>
          ))}</div>
          <label>{gate ? 'ملاحظاتك للمشارك' : 'ملاحظتك للمشارك (اختيارية)'}<textarea rows={7} readOnly={!canWrite} value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder="ما الذي أجاده، وما الذي يطوّره في هذا النموذج؟" /></label>
          <label>نقاط تميّز إضافية (اختياري)<input type="number" min="0" max="100" readOnly={!canWrite} value={bonus} onChange={(e) => setBonus(e.target.value)} /></label>
          <p className="la-muted">نقاط النموذج ({m.points}) مُنحت عند التسليم. نقاط التميّز تُضاف {gate ? 'عند الاعتماد' : 'مع الملاحظة'} فقط.</p>
          {/* H9: عند طلب التعديل يختار المراجع تعليق الاحتساب (الافتراضي) أو إبقاءه */}
          {canWrite && !gate && !chapterNoteOnly(m) && (
            <fieldset className="sub-keep" role="radiogroup" aria-label="الاحتساب عند طلب التعديل">
              <label><input type="radio" name="keep" checked={!keep} onChange={() => setKeep(false)} /> {RETURN_COUNT_AR.suspend}</label>
              <label><input type="radio" name="keep" checked={keep} onChange={() => setKeep(true)} /> {RETURN_COUNT_AR.keep}</label>
            </fieldset>
          )}
          {canWrite && (gate
            ? <><button className="btn-sm primary" value="reviewed" disabled={busy}>اعتماد البطاقة</button><button className="btn-sm ghost" value="returned" disabled={busy}>إعادة للتطوير مع الملاحظات</button></>
            : <><button className="btn-sm primary" value="reviewed" disabled={busy}>حفظ الملاحظة</button><button className="btn-sm ghost" value="returned" disabled={busy}>يحتاج تعديلًا</button></>)}
          {err && <div className="la-err" role="alert">{err}</div>}
        </aside>
      </div>
    </Studio>
  );
}

// ══ القوائم ══
// صف الباب (المرحلة 18): شارة جاهزية واحدة بنبرة StatusChip، ورقمان بارزان (الكلمات ومن أتمّه)، والبقية في سطر ثانٍ خافت.
// «فقرات مخصصة» أيقونة مسماة لا نص. Alt مع الأسهم على الصف تنقله (لمن يملك canWrite)
function ChapterRow({ m, i, list, mods, s, catalog, reload, canWrite, open }) {
  const keys = useRef(null);
  const n = words(m.body_md);
  const q = parseQuiz(m.quiz_md).length;
  const lint = chapterLint(m);
  const errs = lint.filter((x) => x.level === 'error').length;
  const labs = chapterLabs(catalog, m).length;
  return (
    <li className={`hb-ch${n ? '' : ' empty'}`} data-hb-row={m.id} onKeyDown={moveKeys(keys)}>
      <span className="hb-num">{pad(i + 1)}</span>
      <button className="hb-main" onClick={() => open({ kind: 'chapter', m })}>
        <span className="hb-title"><b>{m.title_ar}</b> <StatusChip status={chapterReady(n, q)} labels={CHAPTER_READY} tones={CHAPTER_READY_TONE} />
          {tiered(m.body_md) && <span className="hb-tiered" role="img" aria-label="فقرات مخصصة لكل مستوى" title="فقرات مخصصة لكل مستوى">◧</span>}</span>
        <span className="hb-nums">
          <span><b>{n ? n.toLocaleString('ar') : 0}</b> كلمة</span>
          <span><b>{(s.done || 0).toLocaleString('ar')}</b> أتمّه</span>
        </span>
        <span className="hb-meta">
          <span>{levelFrom(m.min_level)}</span>
          {q > 0 && <span>اختبار {q} أسئلة</span>}
          {labs > 0 && <span>{labs} مختبر</span>}
          {lint.length > 0 && <span className="hb-warn">{errs ? `${errs} خطأ · ` : ''}{lint.length - errs ? `${lint.length - errs} تنبيه` : ''}</span>}
          {s.done > 0 && <span>متوسط {Math.round((s.score / Math.max(1, s.total)) * 100)}%</span>}
        </span>
      </button>
      <span className="hb-acts"><RowMove rows={mods} entity="handbook_modules" id={m.id} kind="الباب" name={m.title_ar} index={i} total={list.length} reload={reload} canWrite={canWrite} keysRef={keys} />
        <button className="btn-sm ghost" onClick={() => open({ kind: 'chapter', m })}>{canWrite ? 'تحرير' : 'قراءة'}</button>
      </span>
    </li>
  );
}

function Chapters({ catalog, reload, canWrite, open }) {
  const mods = catalog.handbook_modules || [];
  const cs = (id) => catalog.book_stats?.chapters?.[id] || {};
  useSpot(catalog);

  return DIMS.map((d) => {
    const list = mods.filter((m) => m.dimension === d).sort((a, b) => a.sort - b.sort);
    return (
      <section key={d} className="hb-dim">
        <header><span className="tx-roman">{DIM_ROMAN[d]}</span><div><small>{TERMS.framework}</small><b>{DIM[d]}</b></div>
          <span className="hb-dim-n">{chaptersAr(list.length)}</span>
</header>
        {list.length ? <ol className="hb-list">{list.map((m, i) => (
          <ChapterRow key={m.id} m={m} i={i} list={list} mods={mods} s={cs(m.id)} catalog={catalog} reload={reload} canWrite={canWrite} open={open} />
        ))}</ol> : <p className="la-muted hb-none">لا أبواب في هذا الإطار بعد.</p>}
      </section>
    );
  });
}

function ModelRow({ m, i, items, list, x, reload, canWrite, open, onReview }) {
  const keys = useRef(null);
  return (
    <li className={`hb-ch${m.active ? '' : ' empty'}`} data-hb-row={m.id} onKeyDown={moveKeys(keys)}>
      <span className="hb-num hb-icon">{m.icon || '◆'}</span>
      <button className="hb-main" onClick={() => open({ kind: 'model', m })}>
        <b>{m.title_ar}{!m.active && <small className="la-chip"> موقوف</small>}</b>
        <span className="hb-meta"><span>{levelFrom(m.min_level)}</span><span>{m.points} نقطة</span><span>{(m.fields || []).length} حقول</span>
          {x.submitted || x.reviewed || x.draft
            ? <span className="hb-stat">مسودات {x.draft || 0} · مسلّمة {x.submitted || 0} · مقيّمة {x.reviewed || 0}{x.rated ? ` · متوسط ${(x.rating / x.rated).toFixed(1)} من ${RUBRIC_SCALE.levels.length}` : ''}</span>
            : <span>لا أعمال بعد</span>}</span>
      </button>
      <span className="hb-acts"><RowMove rows={list} entity="learning_models" id={m.id} kind="النموذج" name={m.title_ar} index={i} total={items.length} reload={reload} canWrite={canWrite} keysRef={keys} />
        {x.submitted > 0 && <button className="btn-sm primary" onClick={() => onReview(m.id)}>قيّم {x.submitted}</button>}
        {canWrite && <button className="btn-sm ghost" onClick={() => open({ kind: 'model', m })}>تحرير</button>}</span>
    </li>
  );
}

function Models({ catalog, reload, canWrite, open, onReview }) {
  const list = catalog.learning_models || [];
  const ms = catalog.book_stats?.models || {};
  useSpot(catalog);
  return DIMS.map((d) => {
    const items = list.filter((m) => m.dimension === d).sort((a, b) => a.sort - b.sort);
    return (
      <section key={d} className="hb-dim">
        <header><span className="tx-roman">{DIM_ROMAN[d]}</span><div><small>{TERMS.framework}</small><b>{DIM[d]}</b></div>
          <span className="hb-dim-n">{modelsAr(items.length)}</span>
          {canWrite && <button className="tx-btn gold" onClick={() => open({ kind: 'model', dim: d })}>+ نموذج جديد</button>}</header>
        {items.length ? <ol className="hb-list">{items.map((m, i) => (
          <ModelRow key={m.id} m={m} i={i} items={items} list={list} x={ms[m.id] || {}} reload={reload} canWrite={canWrite} open={open} onReview={onReview} />
        ))}</ol> : <p className="la-muted hb-none">لا نماذج في هذا الإطار بعد.</p>}
      </section>
    );
  });
}

// المعاينة: الكتاب الأم كاملًا (الافتراضي) أو أي من الكتب الـ27 كما يصل مساره
function Preview({ catalog, canWrite, open }) {
  const tracks = catalog.tracks || [];
  const [track, setTrack] = useState(MASTER);
  const [scope, setScope] = useState('');
  const [fetched, setFetched] = useState(null);
  const [cur, setCur] = useState({});
  const master = track === MASTER;
  useEffect(() => { if (master) return; setFetched(null); L('admin.book-preview', { track, scope: scope || undefined }).then(setFetched); }, [track, scope]);
  useEffect(() => setCur({}), [track]);
  const labsOf = (c) => c.labs || chapterLabs(catalog, c).map((l) => ({ key: l.key, title: `${l.title_ar}${l.min_level !== 'beginner' ? ` (${levelFrom(l.min_level)})` : ''}` }));
  const r = master ? masterBook(catalog.handbook_modules, catalog.learning_models) : fetched;
  if (!r) return <Spinner />;
  if (!r.success) return <div className="la-err" role="alert">{r.message}</div>;
  const chs = r.chapters;
  const model = cur.model && r.models.find((m) => m.id === cur.model);
  const ch = !model && !cur.all && (chs.find((c) => c.id === cur.ch) || chs[0]);
  const editCh = (c) => open({ kind: 'chapter', m: (catalog.handbook_modules || []).find((x) => x.id === c.id) });
  const editModel = () => open({ kind: 'model', m: (catalog.learning_models || []).find((x) => x.id === model.id) });
  const page = (c) => (
    <React.Fragment key={c.id}>
      <div className="pv-acts"><span className="la-muted">{DIM[c.dimension]} · {levelFrom(c.min_level)}</span>{canWrite && <button className="btn-sm ghost" onClick={() => editCh(c)}>تحرير الباب واختباره</button>}</div>
      <article className="hb-page"><h3 className="hb-page-t">{c.title}</h3><div className="la-md"><Md text={c.md} tierLabel={master ? tierLabel : undefined} /></div></article>
      <section className="pv-review">
        {labsOf(c).length > 0 && <p className="pv-labs"><b>المختبرات أسفل هذا الباب:</b> {labsOf(c).map((l) => l.title).join('، ')}</p>}
        <h4>مراجعة الباب كما يراها المشارك</h4>
        {!c.reflection && <p className="hb-warn">لا سؤال تأمل لهذا الباب.</p>}
        <QuizView qs={c.quiz} reflection={c.reflection} right="الإجابة الصحيحة" />
        {!c.quiz.length && <p className="hb-warn">لا اختبار لهذا الباب بعد.</p>}
        <p className="la-muted">أقصى نقاط هذا الباب: {maxPoints(c.quiz.length, !!c.reflection)}</p>
      </section>
    </React.Fragment>
  );
  return (
    <>
      <div className="pv-bar">
        <label>الكتاب <select value={track} onChange={(e) => setTrack(e.target.value)}>
          <option value={MASTER}>الكتاب الأم كاملًا</option>
          <optgroup label={`الكتب الـ${TRACK_COUNT} بحسب المسار`}>{tracks.map((t) => <option key={t.key} value={t.key}>{t.key} · {shortTitle(t.title_ar)}</option>)}</optgroup>
        </select></label>
        {!master && <label>نطاق العمل <select value={scope} onChange={(e) => setScope(e.target.value)}>
          <option value="">لم يحدده المشارك (يرى كل النطاقات)</option>
          {SCOPE_VIEW.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select></label>}
        {master
          ? <span className="la-muted">الأصل الذي تُبنى منه الكتب الـ{TRACK_COUNT}: كل الأبواب بكل مستوياتها ونطاقاتها، والفقرات الموسومة تصل من ذُكر فقط. أي تعديل فيه يصل الكتب الـ{TRACK_COUNT} كلها، فلا نسخة ثانية</span>
          : <span className="la-row">{DIMS.map((d) => <span key={d} className={`la-lvl ${r.levels[d]}`} title={DIM[d]}>{DIM_ROMAN[d]} {LVL[r.levels[d]]}</span>)}</span>}
        <span className="la-muted">{chaptersAr(chs.length)} · {modelsAr(r.models.length)} · الإجابات الصحيحة ظاهرة لك فقط</span>
        {master && <button className={`btn-sm ${cur.all ? '' : 'ghost'}`} onClick={() => setCur(cur.all ? {} : { all: true })}>{cur.all ? 'باب باب' : 'الكتاب متصلًا'}</button>}
        {master && <a className="btn-sm ghost" href="#/leaders/book">افتحه في الكتاب الأم (المراجعة والتعليق)</a>}
      </div>
      <div className="pv">
        <nav className="pv-toc" aria-label="فهرس المعاينة">
          {DIMS.map((d) => {
            const items = chs.filter((c) => c.dimension === d);
            return items.length > 0 && (
              <div key={d} className="pv-part"><div className="pv-part-h"><span>{DIM_ROMAN[d]}</span>{DIM[d]}</div>
                {items.map((c, i) => <button key={c.id} className={ch && c.id === ch.id ? 'on' : ''} onClick={() => setCur({ ch: c.id })}><i>{pad(i + 1)}</i>{c.title}{!c.quiz.length && <small className="hb-warn"> بلا اختبار</small>}</button>)}</div>
            );
          })}
          <div className="pv-part"><div className="pv-part-h"><span>✦</span>النماذج التعليمية</div>
            {r.models.length ? r.models.map((m) => <button key={m.id} className={model?.id === m.id ? 'on' : ''} onClick={() => setCur({ model: m.id })}><i>{m.icon || '◆'}</i>{m.title_ar}</button>) : <p className="la-muted">لا نماذج لهذا المسار</p>}</div>
        </nav>
        <div className="pv-main">
          {model ? <>
            <div className="pv-acts">{canWrite && <button className="btn-sm ghost" onClick={editModel}>تحرير النموذج</button>}</div>
            <article className="hb-page mp"><ModelGuide m={model} /><ModelSteps m={model} /><ModelForm m={model} /></article>
          </> : cur.all ? chs.map(page) : ch ? page(ch) : <p className="la-muted">لا أبواب لهذا المسار.</p>}
        </div>
      </div>
    </>
  );
}

const REVIEW_COLS = [
  { key: 'who', label: 'المشارك', width: 26, get: (x) => x.participants?.full_name }, { key: 'email', label: 'البريد', width: 30, get: (x) => x.participants?.email },
  { key: 'org', label: 'الجهة', width: 24, get: (x) => x.participants?.organization_name }, { key: 'model', label: 'النموذج', width: 30, get: (x) => x.learning_models?.title_ar },
  { key: 'dim', label: 'الإطار', width: 24, get: (x) => DIM[x.learning_models?.dimension] }, { key: 'at', label: 'سُلّم', width: 16, get: (x) => date(x.submitted_at) },
  { key: 'status', label: 'الحالة', width: 16, get: (x) => SUB_ST[x.status]?.[0] || x.status }, { key: 'rating', label: 'التقييم', width: 18, get: (x) => ratingLabel(x.rating) },
  { key: 'bonus', label: 'نقاط إضافية', width: 12, get: (x) => x.bonus || 0 }, { key: 'reviewed', label: 'قُيّم', width: 16, get: (x) => date(x.reviewed_at) },
];
const REVIEW_SORTS = {
  who: (x) => x.participants?.full_name, model: (x) => x.learning_models?.title_ar, at: (x) => x.submitted_at,
  status: (x) => SUB_ST[x.status]?.[0] || x.status, rating: (x) => x.rating,
};
// الأعمال كلها مرة واحدة والفلترة في المتصفح (شريط الفلترة الموحد)، وتبدأ بما ينتظر التقييم
function Reviews({ catalog, canWrite, model, onSaved }) {
  const [f, setF, clearF, replaceF] = useFilters(['q', 'status', 'model', 'sort'], model ? { status: 'submitted', model } : {}, { scope: 'reviews', defaults: { status: 'submitted' } });
  const [r, setR] = useState(null);
  const [sub, setSub] = useState(null);
  const load = () => { setR(null); L('admin.submissions', {}).then(setR); };
  useEffect(load, []); // eslint-disable-line
  const all = (r?.success && r.submissions) || [];
  const fields = useMemo(() => [
    { key: 'status', label: 'الحالات', aria: 'حالة التقديم', get: (x) => x.status, options: SUB_FILTER.filter(([k]) => k) },
    { key: 'model', label: 'النماذج', aria: 'النموذج', get: (x) => x.model_id, options: (catalog.learning_models || []).map((m) => [m.id, m.title_ar]) },
  ], [catalog]);
  const rows = useMemo(() => sortRows(applyFilters(all, { fields, text: (x) => [x.participants?.full_name, x.participants?.email, x.participants?.organization_name, x.learning_models?.title_ar].join(' ') }, f), REVIEW_SORTS, f.sort), [all, f, fields]);
  return (
    <>
    {r?.success && <ReadingList items={all} noAdvisor={r.no_advisor || []} canWrite={canWrite} open={setSub} onDone={() => { load(); onSaved(); }} />}
    <section className="la-card">
      <FilterBar scope="reviews" state={f} set={setF} clear={clearF} replace={replaceF} fields={fields}
        shown={rows.length} total={all.length} noun="عمل" placeholder="ابحث بالمشارك أو الجهة أو النموذج"
        capped={r?.capped ? { limit: r.limit } : null}
        actions={<ExportButton scope="reviews" meta={{ kind: 'SUB', title: 'أعمال النماذج التعليمية', sheet: 'الأعمال', file: 'Submissions' }} columns={REVIEW_COLS} all={all} filtered={rows} noun="عمل" />} />
      {!r ? <Spinner /> : !r.success ? <div className="la-err" role="alert">{r.message}</div> : (
        <div className="table-wrap"><table className="data-table">
          <thead><tr><SortTh k="who" state={f} set={setF}>المشارك</SortTh><SortTh k="model" state={f} set={setF}>النموذج</SortTh><SortTh k="at" state={f} set={setF}>سُلّم</SortTh><SortTh k="status" state={f} set={setF}>الحالة</SortTh><SortTh k="rating" state={f} set={setF}>التقييم</SortTh><th /></tr></thead>
          <tbody>{rows.length ? rows.map((x) => (
            <tr key={x.id}>
              <td><b>{x.participants?.full_name || ''}</b><br /><small className="la-muted">{x.participants?.organization_name || x.participants?.email || ''}</small></td>
              <td>{x.learning_models?.title_ar || ''}<br /><small className="la-muted">{DIM[x.learning_models?.dimension] || ''}</small></td>
              <td>{date(x.submitted_at)}</td>
              <td><span className={`la-chip ${SUB_ST[x.status]?.[1] || ''}`}>{SUB_ST[x.status]?.[0] || x.status}</span></td>
              <td className="stars-c">{ratingLabel(x.rating)}{x.bonus ? <small> +{x.bonus}</small> : null}</td>
              <td><button className={`btn-sm ${x.status === 'submitted' ? 'primary' : 'ghost'}`} onClick={() => setSub(x.id)}>{x.status === 'submitted' ? 'قيّم' : 'عرض'}</button></td>
            </tr>
          )) : <tr><td colSpan={6}>{all.length ? <NoMatch what="أعمال" /> : <Empty compact title="لا أعمال مسلَّمة بعد" hint="يظهر هنا كل نموذج يسلّمه مشارك، وما ينتظر تقييمك أولًا." />}</td></tr>}</tbody>
        </table></div>
      )}
      {sub && <Submission id={sub} canWrite={canWrite} onClose={(saved) => { setSub(null); if (saved) { load(); onSaved(); } }} />}
    </section>
    </>
  );
}

// «للقراءة» («بوابتان، والباقي ملاحظات»): ما سُلّم ولم يُقرأ، مجمّعًا بالمشارك والأحدث أولًا، و«قرأتها كلها» لكل مشارك.
// البطاقات بوابة تُعتمد واحدةً واحدة فتظهر أولًا. «بلا مستشار»: مراجعتهم عند فريق البرنامج (model-review.js readingList)
function ReadingList({ items, noAdvisor, canWrite, open, onDone }) {
  const { toast } = useUI();
  const [busy, setBusy] = useState('');
  const { groups, gates } = useMemo(() => readingList(items, new Set(noAdvisor)), [items, noAdvisor]);
  const orphan = groups.filter((g) => g.team).length + new Set(gates.filter((x) => noAdvisor.includes(x.participant_id)).map((x) => x.participant_id)).size;
  if (!groups.length && !gates.length) return null;
  const readAll = async (g) => {
    if (busy) return;
    setBusy(g.id);
    const res = await L('admin.review-bulk', { participant_id: g.id });
    setBusy('');
    if (!res.success) return toast(res.message);
    toast(`عُلّم ${countAr(res.marked || 0, 'نموذج واحد', 'نموذجان', 'نماذج', 'نموذجًا')} مقروءًا`);
    onDone();
  };
  return (
    <section className="la-card hb-read" aria-label="للقراءة">
      <header className="row between"><h3>للقراءة <small className="la-muted">· {groups.reduce((n, g) => n + g.items.length, 0)}</small></h3>
        {orphan > 0 && <span className="la-chip warn">بلا مستشار: {orphan}</span>}</header>
      <p className="la-muted">التسليم محتسب للمشارك منذ سلّمه. اقرأ واكتب ملاحظة أو اطلب تعديلًا حين تراه لازمًا؛ ومن بلا مستشار فمراجعته عند فريق البرنامج.</p>
      {gates.length > 0 && <div className="hb-read-gates"><b>بطاقات بانتظار الاعتماد</b>
        <ul>{gates.map((x) => <li key={x.id}>{x.participants?.full_name} · {date(x.submitted_at)}{noAdvisor.includes(x.participant_id) ? ' · بلا مستشار' : ''} <button className="btn-sm primary" onClick={() => open(x.id)}>اعتمد أو أعد</button></li>)}</ul></div>}
      {groups.map((g) => (
        <div key={g.id} className="hb-read-p">
          <div className="row between"><span><b>{g.name}</b>{g.org && <small className="la-muted"> · {g.org}</small>}{g.team && <small className="la-chip warn"> بلا مستشار</small>}</span>
            {canWrite && <button className="btn-sm ghost" disabled={!!busy} onClick={() => readAll(g)}>{busy === g.id ? 'لحظة…' : 'قرأتها كلها'}</button>}</div>
          <ul>{g.items.map((x) => <li key={x.id}><button className="link" onClick={() => open(x.id)}>{x.learning_models?.title_ar || ''}</button> <small className="la-muted">{date(x.submitted_at)}</small></li>)}</ul>
        </div>
      ))}
    </section>
  );
}

export default function Handbook({ catalog, reload, canWrite }) {
  const [view, setView] = useState('chapters');
  const [editing, setEditing] = useState(null);
  const [subModel, setSubModel] = useState('');
  const mods = catalog.handbook_modules || [];
  const models = catalog.learning_models || [];
  const bs = catalog.book_stats || { chapters: {}, models: {}, points: {}, to_review: 0 };
  const done = Object.values(bs.chapters || {}).reduce((a, c) => a + c.done, 0);
  const sc = Object.values(bs.chapters || {}).reduce((a, c) => [a[0] + c.score, a[1] + c.total], [0, 0]);
  const close = (saved) => { setEditing(null); if (saved) reload(); };
  const p = { catalog, reload, canWrite, open: setEditing };
  const wait = (bs.to_review || 0) + (bs.to_approve || 0);
  const keysOf = HB_VIEWS.map(([k]) => k);
  const tabKey = (ev) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(ev.key)) return;
    ev.preventDefault();
    const i = keysOf.indexOf(view);
    const next = keysOf[ev.key === 'Home' ? 0 : ev.key === 'End' ? keysOf.length - 1 : (i + (ev.key === 'ArrowLeft' ? 1 : -1) + keysOf.length) % keysOf.length];
    setView(next);
    ev.currentTarget.querySelector(`#hb-tab-${next}`)?.focus();
  };

  return (
    <>
      {/* الترويسة الموحدة (المرحلة 18) بدل البطل الداكن: العنوان وسطر وصفه، وسطر الحالة ما ينتظر القراءة، ثم الأرقام بالبطاقة الموحدة */}
      <ScreenHead title="كتاب القائد" desc="الكتاب التفاعلي والنماذج التعليمية: تحرير المحتوى والاختبارات، ومعاينة الكتاب لكل مسار، وتقييم الأعمال."
        status={wait ? <StatusChip status="wait" labels={{ wait: `${wait} بانتظار القراءة أو الاعتماد` }} tones={{ wait: 'warn' }} /> : null} />
      <div className="stats-grid hb-stats">
        <div className="stat-card"><div className="stat-label">الأبواب</div><div className="stat-value">{mods.length}</div><div className="stat-sub">{modelsAr(models.length)} تعليمية</div></div>
        <div className="stat-card"><div className="stat-label">إتمام الأبواب</div><div className="stat-value">{done}</div>{sc[1] > 0 && <div className="stat-sub">دقة {Math.round((sc[0] / sc[1]) * 100)}%</div>}</div>
        <div className="stat-card"><div className="stat-label">بدأ يجمع النقاط</div><div className="stat-value">{bs.points?.participants || 0}</div>{bs.points?.avg ? <div className="stat-sub">متوسط {bs.points.avg}</div> : null}</div>
        <div className={`stat-card${bs.to_review ? ' s-warn' : ''}`}><div className="stat-label">للقراءة</div><div className="stat-value">{bs.to_review || 0}</div>{bs.to_approve ? <div className="stat-sub">{bs.to_approve} بطاقة للاعتماد</div> : null}</div>
      </div>
      {/* تبويبات ملتصقة تحت --la-head-h بنمط role=tablist: الأسهم وHome وEnd تتنقل، والتبويب المختار وحده في ترتيب Tab */}
      <div className="la-subtabs hb-tabs" role="tablist" aria-label="أقسام الكتاب" onKeyDown={tabKey}>
        {HB_VIEWS.map(([k, l]) => (
          <button key={k} id={`hb-tab-${k}`} type="button" role="tab" aria-selected={view === k} aria-controls="hb-panel" tabIndex={view === k ? 0 : -1}
            className={view === k ? 'on' : ''} onClick={() => setView(k)}>{l}{k === 'reviews' && wait ? <small> ({wait})</small> : null}</button>
        ))}
      </div>
      <div id="hb-panel" role="tabpanel" aria-labelledby={`hb-tab-${view}`}>
      {view === 'models' ? <Models {...p} onReview={(id) => { setSubModel(id); setView('reviews'); }} />
        : view === 'preview' ? <Preview {...p} />
          : view === 'reviews' ? <Reviews key={subModel} catalog={catalog} canWrite={canWrite} model={subModel} onSaved={reload} />
            : <Chapters {...p} />}
      </div>
      {editing?.kind === 'chapter' && <ChapterEditor m={editing.m} dim={editing.dim} catalog={catalog} canWrite={canWrite} onClose={close} />}
      {editing?.kind === 'model' && <ModelEditor m={editing.m} dim={editing.dim} catalog={catalog} canWrite={canWrite} onClose={close} />}
    </>
  );
}
