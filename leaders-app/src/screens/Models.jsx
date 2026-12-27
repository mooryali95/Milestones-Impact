import { flushSync } from 'react-dom';
// ════════════════════════════════════════════════════════════════
// النماذج التعليمية وإنجازاتي داخل كتاب القائد
// ════════════════════════════════════════════════════════════════
// كل نموذج أداة عمل يملؤها المشارك على مشروعه الحقيقي: مسودة تُحفظ،
// ثم تسليم يمنح نقاط النموذج مرة واحدة، ثم تقييم المستشار وملاحظاته.
import { useHistoryLayer } from '../history-layer.js';
import React, { createContext, Fragment, useContext, useEffect, useId, useMemo, useRef, useState } from 'react';
import { call } from '../api.js';
import { DEV_PLAN_FIELD } from '../../../supabase/functions/leaders-api/doc-loop.js';
import { askConfirm } from '../ConfirmDialog.jsx';
import { ErrorBox, isoLtr } from '../ui.jsx';
import { importView } from '../reload-view.js';
import { drafts, useUnsavedGuard } from '../unsaved.js';
import { createAutosave, restoreBackup } from '../autosave.js';
import { canStart, GUIDANCE_AR, GUIDANCE_PREFS, guidanceView, guideFor, nearExample, readGuidancePref, starterFor, takeWhyOnce, untouchedStarters, writeGuidancePref } from '../guide.js';
import AskExpert from './AskExpert.jsx';
import { askContext, openConsult, useConsultReady } from '../consult.js';
import { FieldAsk, GateLine } from './Assistant.jsx';
import { fieldFilled, isEmail, latinDigits, POINTS, RANKS, viewTable } from '../../../supabase/functions/leaders-api/logic.js';
import { columnKind, fieldKind, reasonOf, REASONS } from '../../../supabase/functions/leaders-api/doc-quality.js';
import { APPROVAL_POINTS, cardReadLineAr, cardSubmittedLineAr, dateAr, SCOPE_TITLES } from '../../../supabase/functions/leaders-api/capstone.js';
import { DIMENSIONS, levelOf } from '../labels.js';
import { Annotated } from '../Term.jsx';
import { DEP_AR, DEP_TYPES, depAr, formatDeps, parseDeps } from '../../../supabase/functions/leaders-api/schedule.js';
import logoDark from '../milestone-impact.svg';
import { CHAPTER_STATUS_AR, chapterLockedAr, CONSULT_TEXT, DOC_TERMS_AR, doerAr, modelStatusAr, pointsAr, REVIEWER_AR, rubricLevelAr } from '../../../supabase/functions/leaders-api/labels.js';
import { isGateModel } from '../../../supabase/functions/leaders-api/model-review.js';
import { hintForType } from '../../../supabase/functions/leaders-api/initiative-type.js';
import { pastDueFields } from '../../../supabase/functions/leaders-api/learning-agreement.js';
import { preSubmitHints } from '../presubmit.js';
import { finishAr } from '../../../supabase/functions/leaders-api/doc-summary.js';
import ChapterChecks from './ChapterChecks.jsx';
import { errorItems, isDestructive, saveStateOf, UNDO_MS } from '../form-ux.js';
import { CARD_NAME_MAX, cardProblems, cardWeekDatesAr, isSendRequired, sameAnswers, sponsorHint } from '../../../supabase/functions/leaders-api/card-checks.js';
import { CARD_CHECKS_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { chapterSteps, dropAutoCode, firstOpen, nextCode, orderFields, readWriteView, rowParts, rowStarted, rowTitle, saveWriteView, stepOf } from '../chapter-steps.js';
import ChapterWriter, { ExampleRead, RowFields } from './ChapterWriter.jsx';
import { onPhone } from '../on-phone.js';
import EcoTopic from '../EcoTopic.jsx';
import ChapterThread from '../ChapterThread.jsx';

// «بوابتان، والباقي ملاحظات» (قرار المالك 2026-11-23): التسليم يُحتسب فورًا، والبطاقة وحدها تنتظر الاعتماد.
// النص من مصدره (labels.js modelStatusAr) بمن يراجع: المستشار، وبلاه فريق البرنامج
const TONE = { draft: 'warn', submitted: 'gold', returned: 'bad', reviewed: 'ok' };
const chipOf = (status, key, reviewer) => ({ t: modelStatusAr(status, { gate: isGateModel(key), reviewer }), c: TONE[status] || '' });
const SOURCE = { chapter: 'إتمام باب', model: 'تقديم نموذج', review: 'تميّز من المستشار', bonus: 'مكافأة', lab: 'إتقان أداة في المختبر', lab_bonus: 'تميّز في المختبر', capstone: 'اعتماد المبادرة وأثرها', tracking: 'متابعة تنفيذ المبادرة', commitment: 'التزام بعد ورشة', commitment_review: 'مراجعة التزام' };
const date = (d) => (d ? new Date(d).toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'short' }) : '');

// id للحقل الذي تسمّيه <label htmlFor>، وlabelId لما لا تسمّيه label (مجموعة الاختيار والجدول) فيُسمّى بـaria-labelledby
// ما كتبه المشارك قبل ربط الحقل بالبطاقة (keep): يبقى ويُعرض بجانب المصدر إن اختلف عنه، ولا يُمحى
const keptNote = (f, value, source) => {
  const v = String(value ?? '').trim();
  return f.keep && v && v !== String(source ?? '').trim() ? <small className="muted mf-kept">ما كتبته سابقًا: «{v}»</small> : null;
};

function Field({ f, value, onChange, locked, initiative, objective, sponsor = null, imp, id, labelId, modelKey, level, describedBy = undefined, required = false, invalid = false, row = null, gaps = null }) {
  // حقل اسم المشروع مصدره بطاقة المبادرة: يُعرض ولا يُكتب هنا
  if (f.bind === 'initiative') {
    return (
      <div className="mf-bound">
        <input id={id} className="input" disabled value={initiative || value || ''} placeholder="—" />
        {!initiative && <small className="muted">اكتب اسم المبادرة في «بطاقة المبادرة» فيظهر هنا وفي كل فصول وثيقتك.</small>}
        {initiative && keptNote(f, value, initiative)}
      </div>
    );
  }
  // راعي المبادرة من البطاقة (اتفاق التعلم): يُقرأ ولا يُكتب مرتين، واختياري كما في البطاقة
  if (f.bind === 'sponsor') {
    return (
      <div className="mf-bound">
        <input id={id} className="input" disabled value={sponsor || value || ''} placeholder="—" />
        <small className="muted">{sponsor ? 'من «الراعي» في بطاقة المبادرة. تعدّله هناك.' : 'إن ذكرت راعيًا في «بطاقة المبادرة» ظهر هنا. ليس شرطًا.'}</small>
        {sponsor && keptNote(f, value, sponsor)}
      </div>
    );
  }
  // الهدف الأكبر من البطاقة (bind: 'objective'، نواة التأسيسي م3): يُقرأ ولا يُكتب مرتين
  if (f.bind === 'objective') {
    return (
      <div className="mf-bound">
        <textarea id={id} className="input" disabled rows={2} value={objective || value || ''} placeholder="—" />
        <small className="muted">{objective ? 'من «الهدف الأكبر» في بطاقة المبادرة. تعدّله هناك.' : 'اكتب «الهدف الأكبر» في بطاقة المبادرة فيظهر هنا.'}</small>
      </div>
    );
  }
  if (f.type === 'select') {
    return (
      <div className="seg-opts" role="radiogroup" aria-labelledby={labelId} aria-describedby={describedBy} aria-required={required || undefined} aria-invalid={invalid || undefined}>
        {f.options.map((o) => (
          <button key={o} type="button" role="radio" aria-checked={value === o} disabled={locked} className={value === o ? 'on' : ''} onClick={() => onChange(o)}>{o}</button>
        ))}
      </div>
    );
  }
  if (f.type === 'table') {
    const cols = f.columns || [];
    // الجدول يعرض من البداية الحد الأدنى الذي يطلبه (تقييم سفراء T4: المعالم تطلب 4 وتعرض 3، والمخاطر تطلب 3 وتعرض صفًا).
    // الصفوف الفارغة المكمِّلة للعرض وحده: لا تُكتب في الإجابة حتى يكتب فيها، فلا يتغير المحفوظ ولا الحكم على الإكمال
    const saved = Array.isArray(value) ? value : [];
    const rows = [...saved, ...Array.from({ length: Math.max(0, (f.min_rows || 1) - saved.length) }, () => cols.map(() => ''))];
    // دلالة العمود (doc-quality.js columnKind، المصدر نفسه الذي يحكم الوثيقة): col_kinds في تعريف الحقل أولًا، ثم اسم العمود
    const kinds = cols.map((c, i) => columnKind(c, i, f));
    // أعمدة المشارك الظاهرة بعناوينها (beginnerColumns في logic.js): الصف المخزن كامل، والمخفي يبقى في مكانه دون أن يُمس
    const view = Array.isArray(f.cols_view) ? f.cols_view : cols.map((_, i) => i);
    const head = (ci) => f.col_labels?.[ci] || cols[ci];
    const extra = (ci) => Array.isArray(f.cols_req) && !f.cols_req.includes(ci);
    // الخانة القصيرة (مبلغ أو تاريخ أو رقم 1 إلى 5 أو رمز) تجاور أختها في البطاقة
    const short = (ci) => kinds[ci] !== 'text' || SHORT_COL.test(String(cols[ci]));
    const set = (ri, ci, v) => onChange(rows.map((r, i) => (i === ri ? cols.map((_, j) => (j === ci ? v : r[j] ?? '')) : r)));
    // بعد الإضافة ينتقل التركيز إلى أول خانة في الصف الجديد
    const addRow = (e) => {
      const wrap = e.currentTarget.closest('.mtable-wrap');
      // flushSync: يُرسم الصف قبل نقل التركيز، بلا مهلة زمنية تتذبذب على الأجهزة البطيئة
      flushSync(() => onChange([...rows, cols.map(() => '')]));
      wrap?.querySelector('tbody tr:last-child :is(textarea, input, button:not(.mt-x))')?.focus();
    };
    // صف واحد في شاشته (chapter-steps.js): الخلايا نفسها بأنواعها، ولا يُكتب في الإجابة صف بعده لم يُكتب
    if (row != null) {
      const put = (ci, v) => {
        const next = [...saved]; while (next.length <= row) next.push(cols.map(() => ''));
        next[row] = cols.map((_, j) => (j === ci ? v : next[row][j] ?? ''));
        const code = ci === rowParts(f).main?.ci && String(v).trim() ? nextCode(f, next, row, modelKey) : null;
        if (code) next[row][code.ci] = code.value;
        onChange(dropAutoCode(f, next, row, ci, modelKey));
      };
      const cells = <RowFields f={f} r={rows[row] || cols.map(() => '')} labelId={labelId} gaps={gaps} onPut={put}
        cell={(p, label) => <>
          <Cell kind={p.kind} locked={locked} value={rows[row]?.[p.ci] || ''} label={label} onChange={(v) => put(p.ci, v)} />
          {modelKey === 'schedule' && String(p.column).includes('يعتمد') && <DepCell value={rows[row]?.[p.ci] || ''} own={String(rows[row]?.[0] || '').trim()} codes={rows.map((x) => String(x[0] || '').trim()).filter(Boolean)} names={Object.fromEntries(rows.map((x) => [String(x[0] || '').trim(), rowTitle(f, x)]))} level={level} locked={locked} label={label} onChange={(v) => put(p.ci, v)} />}
        </>} />;
      if (locked) return cells;
      // استيراد الصفوف وهيكل البداية لجدول لم يُكتب، والتنبيه على صف الهيكل كما أُدرج: كما في الجدول كاملًا
      const blank = row === 0 && !saved.some(rowStarted);
      const raw = saved[row] && untouchedStarters(modelKey, f.key, [saved[row]]) > 0;
      return <>
        {cells}
        {blank && imp && <div className="wr-links"><ImportRows imp={imp} rows={saved} onChange={onChange} /></div>}
        {blank && canStart(modelKey, f.key, cols, value) && <div className="wr-links"><button type="button" className="btn ghost mt-add" onClick={() => onChange(starterFor(modelKey, f.key, cols))}>ابدأ من هيكل</button></div>}
        {raw && <p className="wr-warn" role="status">صف من الهيكل كما أُدرج. أكمل خاناته من واقع مبادرتك أو احذفه.</p>}
      </>;
    }
    // أكثر من أربعة أعمدة: صف = بطاقة على كل عرض، والأقل يصير بطاقات حين يضيق عرض الورقة (@container في styles.css)
    return (
      <div className="mtable-wrap" role="region" aria-label={`جدول: ${f.label}`}>
        <table className={`mtable mtable-cards${view.length > 4 ? ' mtable-cards-always' : ''}`} aria-labelledby={labelId} aria-describedby={describedBy}>
          <thead><tr><th scope="col">#</th>{view.map((ci) => <th scope="col" key={cols[ci]} className={extra(ci) ? 'mt-opt' : undefined}>{head(ci)}</th>)}{!locked && <th scope="col"><span className="sr-only">إجراءات</span></th>}</tr></thead>
          <tbody>
            {rows.map((r, ri) => (
              <tr key={ri}>
                <td className="mt-n"><span className="mt-n-w">صف </span>{ri + 1}</td>
                {view.map((ci) => { const c = cols[ci]; return (
                  <td key={c} data-label={head(ci)} className={[extra(ci) && 'mt-opt', short(ci) && 'mt-short'].filter(Boolean).join(' ') || undefined}><Cell kind={kinds[ci]} locked={locked} value={r[ci] || ''} label={`${head(ci)} ${ri + 1}`} onChange={(v) => set(ri, ci, v)} />
                    {/* علاقات الأنشطة في الجدول الزمني (schedule.js): أداة اختيار تكتب الصيغة، ووصفها العربي تحت الخلية */}
                    {modelKey === 'schedule' && String(c).includes('يعتمد') && (
                      <DepCell value={r[ci] || ''} own={String(r[0] || '').trim()} codes={rows.map((x) => String(x[0] || '').trim()).filter(Boolean)} names={Object.fromEntries(rows.map((x) => [String(x[0] || '').trim(), rowTitle(f, x)]))} level={level} locked={locked}
                        label={`${c} ${ri + 1}`} onChange={(v) => set(ri, ci, v)} />
                    )}
                  </td>
                ); })}
                {/* الصف الوحيد لا يُحذف، فلا يُعرض له زر باهت */}
                {!locked && <td className="mt-del">{rows.length > 1 && <button type="button" className="mt-x" aria-label={`احذف الصف ${ri + 1}`}
                  onClick={(e) => {
                    // الحذف لا يُضيّع التركيز: ينتقل إلى «أضف صفًا» في الجدول نفسه، و«تراجع» في شريط الحفظ
                    const wrap = e.currentTarget.closest('.mtable-wrap');
                    flushSync(() => onChange(rows.filter((_, i) => i !== ri)));
                    wrap?.querySelector('.mt-add')?.focus();
                  }}>×</button>}</td>}
              </tr>
            ))}
          </tbody>
        </table>
        {!locked && (
          <div className="mt-acts">
            <button type="button" className="btn ghost mt-add" aria-label={`أضف صفًا إلى: ${f.label}`} onClick={addRow}>أضف صفًا</button>
            {imp && <ImportRows imp={imp} rows={rows} onChange={onChange} />}
            {/* هيكل البداية: يُدرج في الجدول الفارغ وحده، ويعدّله المشارك (guide.js، 4ج) */}
            {canStart(modelKey, f.key, cols, value) && <button type="button" className="btn ghost mt-add" onClick={() => onChange(starterFor(modelKey, f.key, cols))}>ابدأ من هيكل</button>}
          </div>
        )}
        {!locked && untouchedStarters(modelKey, f.key, value) > 0 && <p className="alert warn small" role="status">{untouchedStarters(modelKey, f.key, value) === 1 ? 'صف من الهيكل' : `${untouchedStarters(modelKey, f.key, value)} صفوف من الهيكل`} كما أُدرج. أكمل خاناته من واقع مبادرتك أو احذفه.</p>}
      </div>
    );
  }
  // الوقاية عند الإدخال (التصور المعتمد، المرحلة 5): التاريخ بأداة اختيار، والرقم بأرقام وحدها، والعبث يُنبَّه إليه بلطف.
  // القيمة القديمة تُقرأ كما هي ولا تُمس؛ إن لم تصلح ظهر سببها ليصلحها المشارك بنفسه
  const kind = fieldKind(f);
  const why = !locked && value ? reasonOf(f, value) : null;
  const hintId = `${id}-hint`;
  const note = why && why !== 'empty' && why !== 'too_short' ? <small id={hintId} className="alert warn small mf-quality">{REASONS[why]}</small> : null;
  const desc = [describedBy, note ? hintId : null].filter(Boolean).join(' ') || undefined;
  const aria = { 'aria-required': required || undefined, 'aria-invalid': invalid || undefined };
  if (f.type === 'textarea') return <><textarea id={id} className="input" rows={4} disabled={locked} value={value || ''} aria-describedby={desc} {...aria} onChange={(e) => onChange(e.target.value)} />{note}</>;
  if (kind === 'date') {
    // موعد يُطلب قادمًا (future، اتفاق التعلم): تنبيه عند الاختيار، والخادم يرفض التسليم بموعد مضى (pastDueFields)
    return <><WhenInput id={id} value={value} locked={locked} onChange={onChange} describedBy={desc} />{note}{!locked && f.future && <PastNote f={f} value={value} />}</>;
  }
  // الرقم والمبلغ: لا يُمحى شيء أثناء الكتابة («50 ألف ريال» نص قديم صالح)، والتنبيه وحده يرشد
  if (kind === 'number' || kind === 'money') {
    return <><input id={id} className="input" inputMode="decimal" disabled={locked} value={value || ''} placeholder="مثل 50000 أو 50 ألف" aria-describedby={desc} {...aria} onChange={(e) => onChange(e.target.value)} />{note}</>;
  }
  return <><input id={id} className="input" disabled={locked} value={value || ''} aria-describedby={desc} {...aria} onChange={(e) => onChange(e.target.value)} />{note}</>;
}

// خلية الجدول بإرشاد الحقول نفسه: عمود التاريخ بتاريخ أو أسبوع، وعمود المبلغ بأرقام (دون محو ما يُكتب)، والعبث يُنبَّه إليه.
// السبب من reasonOf بنوع العمود، كما تقرؤه الوثيقة؛ القيمة القديمة لا تُمس
function Cell({ kind, locked, value, label, onChange }) {
  const hintId = useId();
  const why = !locked && value ? reasonOf(kind, value) : null;
  const note = why && why !== 'empty' && why !== 'too_short' ? <small id={hintId} className="alert warn small mf-quality">{REASONS[why]}</small> : null;
  const desc = note ? hintId : undefined;
  if (kind === 'date') return <><WhenInput value={value} locked={locked} onChange={onChange} label={label} describedBy={desc} compact />{note}</>;
  return (
    <>
      <textarea rows={1} disabled={locked} value={value} aria-label={label} aria-describedby={desc} inputMode={kind === 'amount' ? 'decimal' : undefined}
        placeholder={kind === 'amount' ? 'مثل 50000' : undefined} onChange={(e) => onChange(e.target.value)} />
      {note}
    </>
  );
}

// ── موعد البداية والنهاية: تاريخ من التقويم، أو «الأسبوع N» ومداه «الأسبوع 3–5» (الزمن النسبي، اعتمده المالك 2026-11-24) ──
// يُفتح على صيغة القيمة المخزنة؛ النص القديم غير المقروء يُعرض كما هو ولا يُمس حتى يختار المشارك بديله
const WEEK_VAL = /^(?:ال)?(?:أسبوع|اسبوع|week|wk|w)\s*[:.]?\s*(\d{1,3})(?:\s*[-–—]\s*(\d{1,3}))?$/i;
// مرساة الأسابيع (م6.4): بداية الدفعة من الخادم (cohort_start)، فيُعرض تاريخ الأسبوع بجانب رقمه. بلاها يبقى الرقم وحده
const WeekAnchor = createContext(null);
// تأكيد المدير الاختياري (L-13 المرحلة 2): بريد واحد برابط، وإعادة واحدة. لا يوقف التسليم ولا الرحلة
function ManagerConfirm({ mc, submitted, onChange }) {
  const [name, setName] = useState(mc.suggest?.name || '');
  const [email, setEmail] = useState(mc.suggest?.email || '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (mc.status === 'confirmed') return <p className="alert ok small" role="status" data-testid="agreement-confirmed">✓ أكّده مديرك{mc.name ? ` (${mc.name})` : ''}، و+{pointsAr(mc.points || 10)} أضيفت إلى رصيدك.</p>;
  if (!submitted) return <p className="muted small" data-testid="agreement-manager-later">بعد التسليم تستطيع أن ترسله لمديرك ليؤكده بنقرة، وهذا اختياري.</p>;
  const send = async () => {
    setBusy(true); setErr('');
    const r = await call('agreement.invite', { name, email });
    setBusy(false);
    if (r.success) onChange(r.confirm); else setErr(r.message);
  };
  const open = mc.can_send || mc.can_resend;
  return (
    <div className="card stack small" data-testid="agreement-manager">
      <b>اطلب تأكيد مديرك <small className="mf-opt">(اختياري)</small></b>
      {/* نتيجة الإرسال تُعلن لقارئ الشاشة */}
      <div role="status" aria-live="polite">
        {mc.status === 'pending' && <p className="muted">أُرسل الرابط{mc.name ? ` إلى ${mc.name}` : ''}، وننتظر تأكيده. اكتمل بندك بالتسليم.</p>}
        {mc.status === 'expired' && <p className="muted">انقضى الرابط دون تأكيد. اكتمل بندك بالتسليم{mc.can_resend ? '، ولك أن ترسله مرة أخرى' : ''}.</p>}
      </div>
      {mc.status === 'none' && <p className="muted">يصل مديرك بريد واحد فيه ملخص الاتفاق وزر «أوافق على دعم هذا الاتفاق». بتأكيده تأخذ +{pointsAr(mc.points || 10)}.</p>}
      {open ? <>
        <label className="stack">اسم مديرك<input className="input" autoComplete="off" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} /></label>
        <label className="stack">بريد مديرك<input className="input" type="email" dir="ltr" autoComplete="email" inputMode="email" value={email} maxLength={254} onChange={(e) => setEmail(e.target.value)} /></label>
        {err && <div className="alert err" role="alert">{err}</div>}
        <div className="row"><button type="button" className="btn ghost sm" aria-busy={busy} disabled={busy || !email.trim()} onClick={send}>{busy ? 'يُرسل…' : mc.can_resend ? 'أعد الإرسال (مرة واحدة)' : 'أرسل لمديرك'}</button></div>
      </> : mc.status !== 'none' && <p className="muted">استُعملت إعادة الإرسال.</p>}
    </div>
  );
}

function PastNote({ f, value }) {
  const anchor = useContext(WeekAnchor);
  return pastDueFields([f], { [f.key]: value }, Date.now(), anchor).length ? <small className="alert warn small" role="status">اختر موعدًا بعد اليوم.</small> : null;
}
function WhenInput({ id, value, locked, onChange, label = undefined, compact = false, describedBy = undefined }) {
  const anchor = useContext(WeekAnchor);
  const v = latinDigits(String(value || '')).trim();
  const wk = v.match(WEEK_VAL);
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '';
  // الأسبوع هو الأصل (الزمن النسبي): يُفتح على التاريخ إن كان المخزن تاريخًا فقط
  const [mode, setMode] = useState(iso ? 'date' : 'week');
  const [from, setFrom] = useState(wk ? wk[1] : '');
  const [to, setTo] = useState(wk?.[2] || '');
  // ما كُتب هنا آخر مرة: إن تغيّرت القيمة من خارج الخانة (حُذف صف قبلها أو تُراجع عنه) تعود الخانة إلى المخزن لا إلى ما كان فيها
  const sent = useRef(v);
  useEffect(() => {
    if (v === sent.current) return;
    sent.current = v; setMode(iso ? 'date' : 'week'); setFrom(wk?.[1] || ''); setTo(wk?.[2] || '');
  }, [v]);
  const send = (x) => { sent.current = x; onChange(x); };
  const writeWeek = (a, b) => { if (a) send(b && b !== a ? `الأسبوع ${a}–${b}` : `الأسبوع ${a}`); else if (wk) send(''); };
  const legacy = v && !iso && !wk;
  return (
    <div className={`mf-date${compact ? ' mf-date-cell' : ''}`}>
      <div className="seg-opts" role="radiogroup" aria-label={label ? `صيغة ${label}` : 'صيغة الموعد'}>
        <button type="button" role="radio" aria-checked={mode === 'date'} className={mode === 'date' ? 'on' : ''} disabled={locked} onClick={() => setMode('date')}>تاريخ</button>
        <button type="button" role="radio" aria-checked={mode === 'week'} className={mode === 'week' ? 'on' : ''} disabled={locked} onClick={() => setMode('week')}>أسبوع</button>
      </div>
      {mode === 'date'
        ? <input id={id} className="input" type="date" disabled={locked} value={iso} aria-label={label} aria-describedby={describedBy} onChange={(e) => send(e.target.value)} />
        : <span className="row">
            <label>الأسبوع <input id={id} className="input" inputMode="numeric" disabled={locked} value={from} aria-label={label ? `${label}: الأسبوع` : 'الأسبوع'} aria-describedby={describedBy} onChange={(e) => { const n = latinDigits(e.target.value).replace(/\D/g, ''); setFrom(n); writeWeek(n, to); }} /></label>
            <label>إلى <input className="input" inputMode="numeric" disabled={locked} value={to} aria-label={label ? `${label}: حتى الأسبوع (اختياري)` : 'حتى الأسبوع (اختياري)'} aria-describedby={describedBy} onChange={(e) => { const n = latinDigits(e.target.value).replace(/\D/g, ''); setTo(n); writeWeek(from, n); }} /></label>
          </span>}
      {/* التاريخ الحقيقي بجانب الأسبوع من بداية الدفعة، بمداه كاملًا (N8، card-checks.js) */}
      {mode === 'week' && wk && cardWeekDatesAr(v, anchor) && <small className="muted" data-testid="week-anchor">{cardWeekDatesAr(v, anchor)}</small>}
      {legacy && <small className="muted">المكتوب سابقًا: «{value}». يبقى كما هو حتى تختار تاريخًا أو أسبوعًا.</small>}
    </div>
  );
}

// استيراد صفوف من جدول نموذج آخر (مصدرها الوحيد)، لقطة يعدّلها المشارك بعدها
// ── علاقة نشاط بسابقه: النوع بالمستوى، فالتأسيسي يرى «بعد انتهاء» وحدها، والمتقدم يضيف التأخير والتقديم ──
const DEP_LEVEL = { beginner: ['FS'], intermediate: DEP_TYPES, advanced: DEP_TYPES };
function DepCell({ value, own, codes, names = {}, level, locked, label, onChange }) {
  const [open, setOpen] = useState(false);
  const types = DEP_LEVEL[level] || DEP_TYPES;
  const others = codes.filter((c) => c.toUpperCase() !== own.toUpperCase());
  const [pick, setPick] = useState({ code: '', type: 'FS', lag: 0 });
  const deps = parseDeps(value);
  const add = () => {
    if (!pick.code) return;
    onChange(formatDeps([...deps.filter((d) => d.code !== pick.code.toUpperCase()), { code: pick.code.toUpperCase(), type: pick.type, lag: Number(pick.lag) || 0 }]));
    setOpen(false); setPick({ code: '', type: 'FS', lag: 0 });
  };
  return (
    <div className="dep-cell">
      {deps.length > 0 && <ul className="dep-list">{deps.map((d) => <li key={d.code}>{depAr(d)}</li>)}</ul>}
      {!locked && others.length > 0 && (open ? (
        <div className="dep-pop" role="group" aria-label={`علاقة جديدة: ${label}`}>
          <label><span>النشاط السابق</span><select value={pick.code} onChange={(e) => setPick({ ...pick, code: e.target.value })}><option value="">اختر</option>{others.map((c) => <option key={c} value={c}>{names[c] ? `${c}: ${names[c]}` : c}</option>)}</select></label>
          {types.length > 1 && <label><span>العلاقة</span><select value={pick.type} onChange={(e) => setPick({ ...pick, type: e.target.value })}>{types.map((t) => <option key={t} value={t}>{DEP_AR[t].title} ({t})</option>)}</select></label>}
          {level === 'advanced' && <label><span>تأخير (+) أو تقديم (−) بالأيام</span><input type="number" value={pick.lag} onChange={(e) => setPick({ ...pick, lag: e.target.value })} /></label>}
          <small className="muted">{DEP_AR[pick.type].hint}</small>
          <div className="row"><button type="button" className="btn gold sm" disabled={!pick.code} onClick={add}>أضف</button><button type="button" className="link small" onClick={() => setOpen(false)}>إلغاء</button></div>
        </div>
      ) : <button type="button" className="link small dep-add" onClick={() => setOpen(true)}>+ علاقة</button>)}
    </div>
  );
}

export function SchedulePreview({ f, rows }) {
  const [lib, setLib] = useState(null);
  // المعاينة إضافة لا تمنع الكتابة: تعذّر ملف الرسوم سطر بإعادة محاولة، والجدول يعمل كما هو
  const [libErr, setLibErr] = useState(false);
  const loadLib = () => { setLibErr(false); importView(() => import('../../../src/lib/brand/visuals.js')).then(setLib, () => setLibErr(true)); };
  useEffect(() => { loadLib(); }, []);
  if (libErr && f) return <section className="sched-preview" aria-label="معاينة المخطط الزمني"><ErrorBox message="تعذّر تحميل معاينة المخطط الآن. جدولك لا يتأثر، وحاول مرة أخرى." onRetry={loadLib} /></section>;
  if (!lib || !f) return null;
  const v = lib.ganttFromTable(f.columns, Array.isArray(rows) ? rows : []);
  if (!v.svg) return null;
  return (
    <section className="sched-preview" aria-label="معاينة المخطط الزمني">
      <span className="mg-cap">معاينة حية: مخطط جانت بعلاقات أنشطته ومساره الحرج</span>
      {v.stats.cycle && <p className="alert err small" role="alert">حلقة في العلاقات بين {v.stats.cycle.join('، ')}: لا يُحسب المسار الحرج حتى تُحذف إحداها.</p>}
      <div className="viz-scroll" dangerouslySetInnerHTML={{ __html: v.svg }} />
      {v.missing.length > 0 && <p className="small muted">{v.missing.join('. ')}.</p>}
    </section>
  );
}

function ImportRows({ imp, rows, onChange }) {
  const n = imp.rows?.length || 0;
  const has = rows.some((r) => r.some((c) => String(c || '').trim()));
  // المصدر فارغ بعد (تقييم سفراء T3: «لا يوجد استيراد»): الزر موجود ويظهر حين يُملأ المصدر، فالسطر يقول ذلك صراحة وبالترتيب
  if (!n) return <small className="muted" data-testid="import-empty">زر الاستيراد يظهر هنا حين تكتب صفوف «{imp.title || 'النموذج المصدر'}»: اكتبها هناك أولًا، ثم ارجع لتستوردها بضغطة بدل كتابتها مرتين.</small>;
  const go = async () => {
    if (has && !(await askConfirm(`يستبدل الاستيراد الصفوف الحالية بـ ${n} صفًا من «${imp.title}». متابعة؟`, { ok: 'استبدل الصفوف', danger: true }))) return;
    onChange(imp.rows.map((r) => [...r]));
  };
  return <button type="button" className="btn ghost mt-add" onClick={go}>⇣ استورد {n} صفًا من «{imp.title}»</button>;
}

// هل اكتمل الحقل؟ قاعدة الخادم نفسها (fieldFilled). الحقل الاختياري لا يُحسب ناقصًا،
// وحقل اسم المبادرة يكتمل من بطاقة المبادرة كما يملؤه الخادم عند التسليم (bindAnswers)
const filledOf = (f, v, initiative, objective = null) => f.required === false || (f.bind === 'initiative' && !!initiative) || (f.bind === 'objective' && !!objective) || fieldFilled(f, v);
// تنبيه جودة ظاهر في الحقل (القاعدة نفسها التي تُظهر .mf-quality): الحقل «يُراجع» لا «مكتمل» حتى يُصلح
const flagged = (why) => !!why && why !== 'empty' && why !== 'too_short';
export function hasIssue(f, v) {
  if (!v || f.bind || f.type === 'select') return false;
  if (f.type === 'table') {
    const cols = f.columns || [];
    return Array.isArray(v) && v.some((r) => Array.isArray(r) && r.some((c, i) => String(c ?? '').trim() && flagged(reasonOf(columnKind(cols[i], i, f), c))));
  }
  return flagged(reasonOf(f, v));
}
// سطر الإرشاد الوحيد تحت السؤال: معنى الحقل من دليله (fields.json عبر guideFor، بمستوى المشارك) إن وُجد، وإلا تلميح الحقل
export const guideLine = (f, g) => (g?.meaning ? g.meaning : f.hint || null);
// الخانة القصيرة في بطاقة الصف: رقم 1 إلى 5 أو نسبة أو رمز أو درجة
const SHORT_COL = /\(1 إلى 5\)|%|^الرمز|^الاحتمال|^الدرجة|^الوزن/;
const codeOf = (m) => `${(DIMENSIONS.find((x) => x.key === m.dimension)?.short || 'M')[0]}-${String(m.sort || 1).padStart(2, '0')}`;
// علامات النموذج الجيد: إرشاد للمشارك، ومرآتها فحص ما قبل التسليم (presubmit.js)، والمراجع يكتب ملاحظاته
const RUBRIC = [
  ['الاكتمال', 'كل حقل مملوء بما يكفي ليُفهم دون شرح شفهي.'],
  ['التحديد', 'أرقام وتواريخ وأسماء أدوار، لا عبارات عامة.'],
  ['الارتباط بمبادرتك', 'مبني على مبادرة تقودها من واقع تعرفه وتستطيع تنفيذها، حقيقية كانت أو افتراضية واقعية.'],
  ['جودة القرار', 'يظهر فيه منطقك: لماذا هذا الترتيب، وما الذي ستفعله بالنتيجة.'],
];
const STEPS = ['افهم النموذج', 'طبّقه على مبادرتك', 'قدّمه', 'الملاحظات'];

// مثال الحقل من المبادرة المحلولة لقطاع المشارك: نص مقتبس، أو أول صفوف الجدول
// f: حقل المشارك، فيُعرض الجدول بأعمدته الظاهرة وعناوينها (أعمدة التأسيسي) كما يكتبه هو
function FieldExample({ ex, f = null }) {
  if (!ex) return null;
  const view = Array.isArray(ex.value) && f?.columns ? viewTable(f, ex.value) : null;
  const rows = Array.isArray(ex.value) ? (view ? view.rows : ex.value).slice(0, 3) : null;
  const columns = view ? view.labels || view.columns : ex.columns || [];
  const cap = `مثال من ${ex.sector_title}${ex.initiative ? ` («${ex.initiative}»)` : ''}`;
  return (
    <div className="mf-ex">
      <b>{cap}:</b>
      {rows ? (
        <div className="mf-ex-t"><table className={columns.length > 4 ? 'wide' : undefined}><caption className="sr-only">{cap}</caption><thead><tr>{columns.map((c) => <th scope="col" key={c}>{c}</th>)}</tr></thead>
          <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} data-label={columns[j]}>{isoLtr(String(c))}</td>)}</tr>)}</tbody></table></div>
      ) : <q>{isoLtr(String(ex.value))}</q>}
    </div>
  );
}

// تلميح الحقل في سياق المبادرة (أين تُنفَّذ): يظهر حين يختلف الجواب باختلاف السياق (anatomy.json contexts)
function ContextNote({ c }) {
  return c ? <p className="mf-ctx"><b>في سياقك ({c.label}):</b> {c.note}</p> : null;
}

// دليل الحقل بمستوى المشارك (guide.js): المعنى سطر الإرشاد الوحيد تحت السؤال (guideLine)، والباقي طيّة واحدة «مثال وأخطاء شائعة»
// مطوية حتى تُطلب: المثال المحلول أولًا، ثم «تجنّب»، ثم سؤال التحدي والسياق. والمتقدم يجد المثال فيها عند الطلب
// tool: صفحة الأداة التي تخدم الفصل (T3، Capstone.jsx chapterTool): سطر في آخر الدليل يفتحها على «كيف تبنيها»
const FieldGuideBody = ({ g, f = null, tool = null }) => (g || tool ? <>
      <FieldExample ex={g?.volunteer} f={f} />
      <FieldExample ex={g?.example} />
      {g?.mistake && <p className="mf-avoid"><b>تجنّب:</b> {g.mistake}</p>}
      {g && g.mode !== 'open' && g.challenge && <p className="mf-q"><b>{g.mode === 'expert' ? 'اختبر جوابك:' : 'ارفع جودته:'}</b> {g.challenge}</p>}
      <ContextNote c={g?.context} />
      {tool && <p className="mf-tool"><button type="button" className="link small" data-tool-open={tool.id} onClick={() => tool.open('how')}>التفصيل في الكتاب: {tool.title}</button></p>}
</> : null);
function FieldGuide({ g, f = null, tool = null }) {
  if (!g) return null;
  const hasEx = !!(g.volunteer || g.example);
  const title = hasEx ? 'مثال وأخطاء شائعة' : 'أخطاء شائعة';
  return (
    <details className="mf-guide">
      <summary>{title}{f?.label && <span className="sr-only">: {f.label}</span>}</summary>
      <FieldGuideBody f={f} g={g} tool={tool} />
    </details>
  );
}

// مفتاح «الإرشاد»: تلقائي (بالمستوى) أو مختصر أو كامل، يُحفظ على الجهاز (guide.js)
function GuidanceSwitch({ pref, onChange }) {
  return (
    <div className="gd-switch" role="group" aria-label="الإرشاد">
      <span aria-hidden="true">الإرشاد:</span>
      {GUIDANCE_PREFS.map((k) => <button key={k} type="button" aria-pressed={pref === k} onClick={() => onChange(k)}>{GUIDANCE_AR[k]}</button>)}
    </div>
  );
}
// «متى تستخدمه» والخطوات والمصدر بصورة المستوى (guidanceView): ظاهرة، أو الخطوات مطوية، أو كلها في «المرجع المنهجي»
function MethodRef({ m, v, withSteps, withWhen = true }) {
  const steps = withSteps && (m.steps_ar || m.source_ar) ? (
    <>{m.steps_ar && <><h4>الخطوات</h4><ol>{m.steps_ar.split('\n').filter(Boolean).map((x, i) => <li key={i}>{x}</li>)}</ol></>}
      {m.source_ar && <p className="model-src">{m.source_ar}</p>}</>
  ) : null;
  const when = withWhen && m.when_ar ? <p className="ws-when"><b>متى تستخدمه:</b> {m.when_ar}</p> : null;
  if (!when && !steps) return null;
  if (v.methodFold) return <details className="mf-guide gd-ref" data-testid="method-ref"><summary>المرجع المنهجي</summary>{when}{steps}</details>;
  return <>{when}{steps && (v.stepsOpen ? <div className="gd-steps" data-testid="method-steps">{steps}</div>
    : <details className="mf-guide gd-steps" data-testid="method-steps"><summary>الخطوات والمصدر</summary>{steps}</details>)}</>;
}

// nav: شريط التنقل بين فصول وثيقة المبادرة حين يُفتح النموذج فصلًا منها (InitiativeMap.jsx)
// chapter: فصل في «الوثيقة الحية» (Capstone.jsx): { where، nextId، nextTitle، unitLast، onNext(id) }. الفصل غير البطاقة يُنهى ولا يُقدَّم:
// «أنهيت الفصل ← التالي» يحتسبه ونقاطه فورًا وينتقل، وملاحظة الخبير سطر في أعلاه لا قفل (اعتمده المالك 2026-11-25)
// owner: معرّف المشارك، يميّز نسخة الجلسة الاحتياطية لما لم يُحفظ عن حساب آخر في التبويب نفسه
// الفصل للكتابة أولًا على الهاتف (تقرير خبراء الوثيقة، المرحلة 2): وضع التركيز افتراضي داخل فصول الوثيقة على الشاشة الضيقة،
// وزره باقٍ يعيد الخط. العرض نفسه في spine.css (900px)
export function ModelView({ id, name, onBack, onPoints, backLabel = 'مكتبة النماذج', nav = null, chapter = null, leaveRef = null, owner = '' }) {
  const [focus, setFocus] = useState(() => !!chapter && onPhone());
  // سؤالًا سؤالًا أو الفصل كاملًا (chapter-steps.js): اختيار المستخدم على جهازه، وat الشاشة الحالية (بلا قيمة: أول ما بقي)
  const [write, setWrite] = useState(() => readWriteView(onPhone()));
  const [at, setAt] = useState(null);
  const [extra, setExtra] = useState(null);
  const start = useRef(null);
  const [d, setD] = useState(null);
  const [answers, setAnswers] = useState({});
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState(null);
  // حالة الحفظ كلها من وحدة الحفظ التلقائي (autosave.js): غير محفوظ، وجارٍ، وخطأ تُعاد محاولته، ووقت آخر حفظ
  const [auto0, setAutoState] = useState({ dirty: false, saving: false, error: false, retrying: false, savedAt: null });
  const { dirty, savedAt, saving, retrying } = auto0;
  const saveErr = auto0.error;
  // إعلان الحفظ لقارئ الشاشة (تقرير خبراء الوثيقة، المرحلة 1): الخطأ والاستعادة وحدهما. كان سطر الحالة حيًا فيقرأ مع كل توقف في
  // الكتابة «غير محفوظة» ثم «جارٍ الحفظ» ثم «محفوظ»، والسطر الظاهر باقٍ كما هو. والحفظ اليدوي تعلنه رسالته (msg.ok)
  const [saveNote, setSaveNote] = useState('');
  const hadSaveErr = useRef(false);
  useEffect(() => {
    if (saveErr) { if (!hadSaveErr.current) setSaveNote(retrying ? 'لم يُحفظ بعد، ونعيد المحاولة تلقائيًا. ما كتبته باقٍ في هذه الصفحة.' : 'لم يُحفظ، وما كتبته باقٍ في هذه الصفحة.'); hadSaveErr.current = true; return; }
    if (hadSaveErr.current && savedAt) { hadSaveErr.current = false; setSaveNote('حُفظ ما كتبته بعد انقطاع.'); }
  }, [saveErr, savedAt]);
  const answersRef = useRef({});
  const baseRef = useRef(null);
  const returnedRef = useRef(null);
  // N9: تأكيد إعادة إرسال البطاقة المعادة بلا تعديل، وأخطاء البطاقة من الخادم (card_invalid)
  const [resend, setResend] = useState(false);
  const [serverCard, setServerCard] = useState(null);
  const autoRef = useRef(false);
  const keepRef = useRef(false);
  const editRef = useRef(false);
  const submittingRef = useRef(false);
  const backupKey = owner ? `model:${owner}:${id}` : null;
  const modelIdRef = useRef(null);
  const [saver] = useState(() => createAutosave({
    save: (answers, { keepalive }) => call('models.save', { id: modelIdRef.current, answers, submit: false }, keepalive ? { keepalive: true } : null),
    // نموذج مقدَّم أو معتمد لا يُحفظ آليًا: تعديله يُرسل بزر «تحديث التقديم» أو «احفظ الآن» كما كان
    enabled: () => autoRef.current,
    // وما تعذّر حفظه منه يُعاد كما تقول الشاشة
    retryable: () => editRef.current,
    onChange: setAutoState,
    onSaved: (r) => { if (r.submission) { baseRef.current = r.submission.updated_at || baseRef.current; setD((x) => (x ? { ...x, submission: r.submission } : x)); } },
  }));
  const [attempt, setAttempt] = useState(0);
  const [asking, setAsking] = useState(false);
  // م2: «اسأل عن هذا» يفتح المدخل الواحد «استشارة» بسياق الفصل، وبدونه يبقى «عندي سؤال هنا» مضمّنًا كما كان
  const consultOn = useConsultReady();
  // تلميحات ما قبل التسليم: تُعرض مرة، و«سلّم على أي حال» يمضي. لا تمنع التسليم أبدًا
  const [hints, setHints] = useState(null);
  // كل رد جديد على الإنهاء يُرى: يُمرَّر إليه فوق شريط الحفظ الثابت ويأخذ التركيز فيُقرأ لقارئ الشاشة أيضًا
  const replyRef = useRef(null);
  useEffect(() => {
    if (!hints && !msg && !resend) return;
    const el = replyRef.current;
    if (!el) return;
    el.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
    el.focus?.({ preventScroll: true });
  }, [hints, msg, resend]);
  // فشل الحفظ (التلقائي أو اليدوي) يُقال ولا يُسكت عنه، وبجانبه «أعد المحاولة» (saveErr أعلاه)
  // بعد محاولة الإنهاء تُعلَّم الحقول المطلوبة الناقصة (aria-invalid)
  const [tried, setTried] = useState(false);
  // الحفظ التلقائي الجاري الآن (saving أعلاه، حالة الحفظ نفسها): يُقرأ في شريط الحفظ «جارٍ الحفظ»
  // ملخص الأخطاء (GOV.UK error summary): يظهر بعد محاولة إنهاء فيها مطلوب ناقص، ويأخذ التركيز في كل محاولة
  const [sumTry, setSumTry] = useState(0);
  const sumRef = useRef(null);
  useEffect(() => { if (sumTry) { sumRef.current?.focus({ preventScroll: true }); sumRef.current?.scrollIntoView({ block: 'center' }); } }, [sumTry]);
  // «تم الحذف · تراجع» بعد حذف داخل النموذج: يعيد القيمة السابقة كما هي عبر مسار الحفظ نفسه، ويتوقف عدّه ما دام عليه المؤشر أو التركيز
  const [undo, setUndo] = useState(null);
  const [undoHold, setUndoHold] = useState(false);
  useEffect(() => {
    if (!undo) { if (undoHold) setUndoHold(false); return undefined; }
    if (undoHold) return undefined;
    const t = setTimeout(() => setUndo(null), UNDO_MS);
    return () => clearTimeout(t);
  }, [undo, undoHold]);
  // شريط الحفظ الثابت لا يغطي الحقل المركَّز: ارتفاعه الفعلي حشوة تمرير للصفحة (scroll-padding-bottom في styles.css)
  const barRef = useRef(null);
  useEffect(() => {
    const el = barRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const root = document.documentElement;
    // وعلى الهاتف يقف فوق شريط التنقل السفلي بارتفاعه الفعلي (مع الحافة الآمنة) لا بتقدير
    const tab = document.querySelector('.tabbar');
    const ro = new ResizeObserver(() => {
      root.style.setProperty('--ws-bar-h', `${el.offsetHeight}px`);
      if (tab) root.style.setProperty('--tabbar-h', `${tab.offsetHeight}px`);
    });
    ro.observe(el); if (tab) ro.observe(tab);
    return () => { ro.disconnect(); root.style.removeProperty('--ws-bar-h'); root.style.removeProperty('--tabbar-h'); };
  }, [d]);
  const uid = useId();
  const [pref, setPrefState] = useState(readGuidancePref);
  const setPref = (k) => { setPrefState(k); writeGuidancePref(k); };
  // «نعرض إرشادًا أكثر هنا…» مرة واحدة حين تكون الصورة تأسيسية بسبب البُعد وحده
  const [why, setWhy] = useState(false);
  useEffect(() => {
    const md = d?.model;
    if (md && !why && guidanceView(md.level, pref, md.top_level).byDimension) setWhy(takeWhyOnce());
  }, [d?.model, pref, why]);

  useEffect(() => {
    call('models.get', { id }).then((r) => {
      if (!r.success) return setMsg({ err: r.message });
      setMsg(null);
      modelIdRef.current = r.model?.id || null;
      setD(r);
      const loaded = r.submission?.answers || {};
      // N9: البطاقة المعادة كما أُعيدت، يُقارن بها قبل الإرسال (والتعديل المتراجع عنه يُعد بلا تغيير)
      returnedRef.current = r.submission?.unchanged_since_return ? loaded : null;
      answersRef.current = loaded; setAnswers(loaded);
      saver.reset(loaded, r.submission?.updated_at ? new Date(r.submission.updated_at) : null);
      baseRef.current = r.submission?.updated_at || null;
      // ما بقي في الجلسة لم يؤكد الخادم حفظه حين أُغلق الفصل: يعود ويُحفظ، ما لم يُحفظ على الخادم بعده ما هو أحدث
      const back = backupKey ? restoreBackup(drafts.take(backupKey), r.submission) : null;
      const st = r.submission?.status;
      const sentOpen = (st === 'submitted' || (st === 'reviewed' && !isGateModel(r.model?.key))) && !chapter?.deferred;
      if (back && !r.capstone?.locked && (!r.submission || ['draft', 'returned'].includes(st) || sentOpen)) {
        answersRef.current = back; setAnswers(back); saver.edit(back);
        if (sentOpen) saver.flush({ force: true });
        setMsg({ ok: 'أعدنا ما كتبته قبل أن تغادر هذا الفصل، ونحفظه الآن.' });
      }
    });
  }, [id, attempt]);

  const s = d?.submission;
  // فصل في وثيقة مسلّمة أو معتمدة: يُقرأ ولا يُعدَّل حتى تعود الوثيقة
  const capLocked = !!d?.capstone?.locked;
  const auto = d && !capLocked && (!s || s.status === 'draft' || s.status === 'returned');
  autoRef.current = !!auto;
  // مغادرة الشاشة داخل التطبيق قبل أن يلحقها الحفظ: يُرسل فورًا بطلب يكمل بعد الإغلاق، وتبقى نسخة في الجلسة تعود عند
  // فتح الفصل إن لم يصل الحفظ. وإغلاق الصفحة وفيها ما لم يُحفظ يحذّر
  useUnsavedGuard(dirty && !!auto, () => {
    if (backupKey) drafts.save(backupKey, { base: baseRef.current, answers: answersRef.current });
    saver.flush({ keepalive: true });
  });
  // سؤالًا سؤالًا لا زر «احفظ الآن» في الشاشة: ما قُدّم ثم عُدّل يُحفظ حفظًا صريحًا عند المغادرة كما يحفظه «التالي»، ولا يُحفظ أثناء الكتابة
  const editable = !!d && !capLocked && !(s?.status === 'reviewed' && isGateModel(d.model.key)) && !chapter?.deferred;
  const keep = !auto && write === 'step' && editable;
  keepRef.current = keep; editRef.current = editable;
  useUnsavedGuard(dirty && keep, () => {
    if (backupKey) drafts.save(backupKey, { base: baseRef.current, answers: answersRef.current });
    saver.flush({ keepalive: true, force: true });
  });
  // إخفاء الصفحة (تبديل التطبيق على الهاتف، قفل الشاشة، إغلاق التبويب) يرسل ما لم يُحفظ فورًا، وعودة الاتصال تعيد ما تعذّر
  useEffect(() => {
    const away = () => { if (autoRef.current && saver.state().dirty) saver.flush({ keepalive: true }); else if (keepRef.current && saver.state().dirty) saver.flush({ keepalive: true, force: true }); };
    const vis = () => { if (document.visibilityState === 'hidden') away(); };
    const back = () => saver.online();
    saver.start();
    window.addEventListener('pagehide', away);
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('online', back);
    return () => {
      window.removeEventListener('pagehide', away);
      document.removeEventListener('visibilitychange', vis);
      window.removeEventListener('online', back);
      saver.stop();
    };
  }, []);
  // حفظ صريح قبل التنقل بين الفصول والرجوع إلى الوثيقة (Capstone.jsx): ينتظر الحفظ الجاري ثم يحفظ أحدث نسخة،
  // وفشله يُظهر خطأ الحفظ ويمنع الانتقال
  if (leaveRef) leaveRef.current = async () => (auto ? saver.flush() : keep && saver.state().dirty ? saver.flush({ force: true }) : true);
  // مغادرة الحقل إلى خارج الورقة تحفظ الآن لا بعد المهلة
  const blurSave = (e) => {
    if (!auto || !saver.state().dirty) return;
    if (e.relatedTarget && e.currentTarget.contains(e.relatedTarget)) return;
    saver.flush();
  };

  // فشل التحميل: إعادة المحاولة والرجوع، لا رسالة وحدها (فحص الجاهزية p-entry-5)
  if (!d) {
    return msg ? (
      <div className="stack">
        <ErrorBox message={msg.err} onRetry={() => { setMsg(null); setAttempt((n) => n + 1); }} />
        {onBack && <div className="row"><button className="link small" onClick={onBack}>→ {backLabel}</button></div>}
      </div>
    ) : <div className="center-load"><div className="spinner" /></div>;
  }
  const m = d.model;
  // بطاقة المبادرة وحدها تُقفل باعتمادها؛ النموذج المقروء يبقى قابلًا للتعديل (الخادم يحكم بالقاعدة نفسها)
  const locked = (s?.status === 'reviewed' && isGateModel(d.model.key)) || capLocked || !!chapter?.deferred;
  const initiative = d.initiative;
  const dim = DIMENSIONS.find((x) => x.key === m.dimension);
  const req = m.fields.filter((f) => f.required !== false);
  const filled = req.filter((f) => filledOf(f, answers[f.key], initiative, d.objective)).length;
  const pct = req.length ? Math.round((filled / req.length) * 100) : 100;
  const step = !s || s.status === 'draft' ? (filled ? 1 : 0) : s.status === 'returned' ? 1 : s.status === 'submitted' ? 2 : 3;

  const gate = isGateModel(m.key);
  const who = REVIEWER_AR[d.reviewer] || REVIEWER_AR.advisor;
  // فصل في الوثيقة الحية: يُنهى ولا يُقدَّم، وملاحظة الخبير لا تقفله
  const living = !!d.capstone && !gate;
  const finished = living && s && ['submitted', 'reviewed'].includes(s.status) && !dirty;
  const noteOpen = living && s?.feedback_ar && (!s.updated_at || !s.reviewed_at || Date.parse(s.updated_at) <= Date.parse(s.reviewed_at) + 1000);
  const readByExpert = living && s?.status === 'reviewed' && !s.feedback_ar;
  // الناقص بحكم filledOf نفسه الذي يحسب «الحقول المطلوبة» ويُفعّل الإنهاء
  const missing = errorItems(req, answers, (f, v) => filledOf(f, v, initiative, d.objective));
  // فحوص البطاقة عند الإرسال للاعتماد (N5 إلى N7): المصدر نفسه الذي يحكم به الخادم (card-checks.js)، والمسودة لا تُفحص
  const cardErrs = gate && !locked ? (serverCard || cardProblems(m.fields, answers, { cohortStart: d.cohort_start })) : [];
  const save = async (submit, anyway = false) => {
    if (submit) setTried(true);
    if (submit && (missing.length || cardErrs.length)) { setHints(null); setResend(false); setSumTry((n) => n + 1); return; }
    // N9: إعادة إرسال البطاقة المعادة كما هي تنبيه لا منع
    if (submit && gate && !anyway && s?.status === 'returned' && returnedRef.current && sameAnswers(answersRef.current, returnedRef.current)) { setHints(null); setResend(true); return; }
    setResend(false);
    if (submit && !anyway) {
      const h = preSubmitHints(m.fields, answers, { initiative });
      if (h.length) { setHints(h); return; }
    }
    setHints(null);
    // حارس فوري: busy حالة لا تمنع نقرة ثانية قبل إعادة الرسم، فيُرسل التقديم مرتين
    if (submit && submittingRef.current) return;
    if (submit) submittingRef.current = true;
    setBusy(submit ? 'submit' : 'save'); setMsg(null);
    // «احفظ الآن» بمسار الحفظ التلقائي نفسه (طلب واحد في الطريق، أحدث نسخة). والتقديم ينتظر الحفظ الجاري ويوقف الجدولة
    // حتى يرد، فلا يصل حفظ مسودة أقدم بعده
    let r;
    if (submit) { try { r = await saver.exclusive(() => call('models.save', { id: m.id, answers: answersRef.current, submit: true })); } finally { submittingRef.current = false; } }
    else r = (await saver.flush({ force: true })) ? { success: true } : (saver.lastError() || { success: false });
    setBusy('');
    if (!r.success && r.code === 'card_invalid' && Array.isArray(r.problems)) { setServerCard(r.problems); setSumTry((n) => n + 1); return; }
    if (!r.success) return setMsg({ err: r.message || 'تعذّر الحفظ، حاول مرة أخرى' });
    if (r.submission) { baseRef.current = r.submission.updated_at || baseRef.current; setD((x) => ({ ...x, submission: r.submission })); }
    if (submit && living) {
      onPoints(r);
      if (chapter?.nextId) return chapter.onNext(chapter.nextId, r.gained);
      return setMsg({ ok: r.gained ? `أنهيت الفصل، و+${pointsAr(r.gained)} أضيفت إلى رصيدك.` : 'أنهيت الفصل.' });
    }
    const counted = gate ? cardSubmittedLineAr(d.card_gate, who) : `ويُحتسب في رحلتك الآن، وتظهر هنا ملاحظات ${who} حين يكتبها.`;
    setMsg({ ok: submit ? (r.gained ? `قُدّم النموذج، و+${pointsAr(r.gained)} أضيفت إلى رصيدك. ${counted}` : `قُدّم النموذج، ${counted}`) : 'حُفظت المسودة.' });
    if (submit) onPoints(r);
  };
  const set = (k, v, restoring = false) => {
    const prev = answers[k];
    if (!restoring && isDestructive(prev, v)) setUndo({ k, prev, at: Date.now() });
    else if (undo?.k === k) setUndo(null); // تعديل بعد الحذف في الحقل نفسه: التراجع لا يمحو ما كُتب بعده
    if (serverCard) setServerCard(null); // بعد التعديل يعود الحكم للفحص الحي بالمصدر نفسه
    const next = { ...answersRef.current, [k]: v };
    answersRef.current = next;
    setAnswers(next); saver.edit(next);
  };
  const restore = () => {
    if (!undo) return;
    const { k, prev } = undo;
    setUndo(null); setUndoHold(false);
    // سؤالًا سؤالًا: يعود إلى الصف المستعاد نفسه
    const cur = answersRef.current[k];
    const ri = stepping && Array.isArray(prev) ? prev.findIndex((r, i) => JSON.stringify(r) !== JSON.stringify(cur?.[i])) : -1;
    flushSync(() => set(k, prev, true));
    if (ri >= 0) setAt(`r:${k}:${ri}`); else goTo(k);
  };
  // شاشات الكتابة: ما بُدئ وفيه رد أو تسليم أو قفل يُفتح على المعاينة، وما سواه على أول ما بقي
  const order = orderFields(m.fields);
  const stepping = write === 'step';
  const isFull = (f) => filledOf(f, answers[f.key], initiative, d.objective);
  const steps = chapterSteps({ list: order.list, at: order.at, answers, extra, scope: m.key === 'initiative-charter' && !d.work_scope && !locked });
  // وفصل كل حقوله اختيارية ولم يُكتب فيه شيء يبدأ بأول أسئلته لا بمعاينة فارغة
  if (stepping && (start.current == null || !steps.some((x) => x.id === start.current))) {
    const wrote = steps.some((x) => x.f && (x.kind === 'row' ? rowStarted(answers[x.f.key]?.[x.ri]) : String(answers[x.f.key] ?? '').trim()));
    start.current = locked || noteOpen || (s && s.status !== 'draft') ? 'end' : firstOpen(steps, answers, isFull) || (!wrote && steps.find((x) => x.f)?.id) || 'end';
  }
  const switchView = (v) => {
    const here = steps.find((x) => x.id === at)?.f?.key;
    saveWriteView(v); setWrite(v);
    if (v === 'step') { start.current = null; setAt(null); window.scrollTo({ top: 0 }); return; }
    requestAnimationFrame(() => { const el = here && document.getElementById(`${uid}-${here}-box`); if (el) el.scrollIntoView({ block: 'start' }); else window.scrollTo({ top: 0 }); });
  };
  const showSum = sumTry > 0 && (missing.length > 0 || cardErrs.length > 0);
  const saveState = saveStateOf({ capLocked, locked, saveErr, saving: saving || busy === 'save', dirty, savedAt });
  // ينقل التركيز إلى أول عنصر قابل للكتابة في الحقل (ويفتح طيّته إن كان فيها)
  const goTo = (key) => {
    if (stepping) { setAt(stepOf(steps, key, answersRef.current) || 'end'); return; }
    const box = document.getElementById(`${uid}-${key}-box`);
    if (!box) return;
    const fold = box.closest('details'); if (fold) fold.open = true;
    box.scrollIntoView({ block: 'start' });
    box.querySelector('input:not([disabled]), textarea:not([disabled]), .seg-opts button:not([disabled])')?.focus({ preventScroll: true });
  };
  // داخل فصول الوثيقة لا عمود جانبي: الورقة بالعرض كاملًا كوضع التركيز، والإرشاد في الورقة نفسها
  const side = !chapter && !nav;
  const gv = guidanceView(m.level, pref, m.top_level);
  // المتقدم يعود له العمود للحقول: لا جانب إن لم يبق فيه إلا ما طُوي في «المرجع المنهجي»
  const aside = side && (((m.steps_ar || m.source_ar) && !gv.methodFold) || (s && s.status !== 'draft' && !living));

  // ما يخص الحقل الواحد في الشكلين (الفصل كاملًا، وسؤالًا سؤالًا): حكمه وسطر إرشاده، وما يسبق خانته وما يليها
  const bitsOf = (f) => {
    const full = filledOf(f, answers[f.key], initiative, d.objective);
    // ثلاث حالات: فارغ، ثم يُراجع (فيه تنبيه جودة)، ثم مكتمل. ✓ للمكتمل وحده
    const review = full && !locked && hasIssue(f, answers[f.key]);
    // الحقل الاختياري الفارغ ليس ناقصًا، لكنه لم يُكتب: لا علامة له حتى يُملأ
    const ok = full && !review && filledOf({ ...f, required: true }, answers[f.key], initiative, d.objective);
    const g = locked ? null : guideFor(m.key, f.key, m.level, d.sector, { ...d.examples, context: (m.key === 'initiative-charter' ? answers.context : null) ?? d.examples?.context ?? null });
    // نوع المبادرة (م6): مثال النوع يحل محل المثال العام في سطر الإرشاد للتأسيسي، ويرجع إلى العام إن غاب أو مع «أخرى»
    const line = m.level === 'beginner' ? hintForType(guideLine(f, g), f, m.key === 'initiative-charter' ? answers.initiative_type : d.examples?.initiative_type) : guideLine(f, g);
    // التسمية مربوطة بالحقل: htmlFor لحقل الكتابة، وaria-labelledby لمجموعة الاختيار والجدول (فحص الجاهزية p-entry-8)
    const fid = `${uid}-${f.key}`;
    const single = f.bind === 'initiative' || !['select', 'table'].includes(f.type);
    const err = showSum && !full;
    // فحوص البطاقة بجانب حقلها بعد محاولة الإرسال، وعدّاد الاسم وتلميح الراعي أثناء الكتابة (N5 إلى N7)
    const cc = showSum ? cardErrs.filter((x) => x.key === f.key) : [];
    const sendReq = gate && isSendRequired(f);
    const nameLen = gate && f.key === 'title' && !f.bind ? [...String(answers[f.key] ?? '').trim()].length : null;
    const spHint = gate && !locked && f.key === 'sponsor' ? sponsorHint(answers[f.key]) : null;
    const desc = [err && `${fid}-e`, cc.length && `${fid}-cc`, nameLen != null && `${fid}-n`, spHint && `${fid}-sp`, line && `${fid}-d`].filter(Boolean).join(' ') || undefined;
    return { full, review, ok, g, line, fid, single, err, cc, sendReq, nameLen, spHint, desc };
  };
  const above = (f, { fid, nameLen }) => <>
      {nameLen != null && !locked && <p id={`${fid}-n`} className={`small ${nameLen > CARD_NAME_MAX ? 'mf-err' : 'muted'}`} data-testid="name-counter" aria-live="polite">{CARD_CHECKS_AR.nameCounter(nameLen, CARD_NAME_MAX)}. {CARD_CHECKS_AR.nameExample}</p>}
      {/* خطة التطوير موصولة بالقياس (المرحلة 5): أضعف جدارتين من قياسه المبدئي اقتراحًا، والنص له */}
      {!locked && m.key === DEV_PLAN_FIELD.chapter && f.key === DEV_PLAN_FIELD.field && d.dev_hint?.line_ar && <p className="alert info small" data-testid="dev-hint">{d.dev_hint.line_ar}</p>}
      {/* موضوع مقترح يحمله العضو من منصة أخرى (eco-topic.js): فوق عنوان الميثاق وحده، والكتابة بضغطته */}
      {!locked && m.key === 'initiative-charter' && f.key === 'title' && <EcoTopic current={answers[f.key]} onTake={(v) => set(f.key, v)} />}
  </>;
  const below = (f, { fid, spHint }) => <>
      {/* المثال للتعلم لا للنقل: تنبيه لا يمنع، ويراه المستشار في مراجعة الوثيقة أيضًا (example-check.js) */}
      {!locked && nearExample(m.key, f.key, answers[f.key]) && <p className="alert warn small">هذا قريب جدًا من المثال المحلول. اكتبه من واقع مبادرتك، فالمستشار يرى هذا التنبيه أيضًا.</p>}
      {/* بريد الراعي اختياري، لكن الناقص منه لا يصله طلب التأييد: يُنبَّه عند الكتابة لا في فحوص الوثيقة لاحقًا */}
      {spHint && <p id={`${fid}-sp`} className="alert warn small" data-testid="sponsor-hint">{spHint}</p>}
      {f.key === 'sponsor_email' && String(answers[f.key] || '').trim() && !isEmail(String(answers[f.key]).trim()) && <p className="alert err small" role="alert">هذا البريد غير مكتمل، فلن يصل الراعي طلب التأييد. صحّحه أو اتركه فارغًا.</p>}
  </>;
  // رد الإنهاء (تنبيه ما قبل الإنهاء أو رسالة الخادم) يُعرض هنا ويُمرَّر إليه ويأخذ التركيز: كان يظهر بعيدًا فوق شريط
  // الحفظ الثابت فيبدو أن «أنهيت» لا يفعل شيئًا (ملاحظة المالك 2026-11-30 على الحساب التجريبي) 
  const reply = (
    <div ref={replyRef} tabIndex={-1} className="ws-reply">
    {msg?.err && <div className="alert err" role="alert">{msg.err}</div>}
    {resend && (
      <div className="alert warn small" role="alertdialog" aria-labelledby={`${uid}-rs`} data-testid="resend-unchanged">
        {s?.feedback_ar && <><b>{CARD_CHECKS_AR.unchangedTitle}</b><p>{s.feedback_ar}</p></>}
        <p id={`${uid}-rs`}><b>{CARD_CHECKS_AR.unchangedAsk}</b></p>
        <div className="row"><button type="button" className="btn gold sm" disabled={!!busy} onClick={() => save(true, true)}>{CARD_CHECKS_AR.unchangedSend}</button>
          <button type="button" className="btn ghost sm" onClick={() => setResend(false)}>{CARD_CHECKS_AR.unchangedBack}</button></div>
      </div>
    )}
    {msg?.ok && <div className="alert ok" role="status">{msg.ok}</div>}
    {hints && (
      <div className="alert info small" role="status">
        <b>{living ? 'قبل أن تنهي الفصل:' : 'قبل التقديم:'}</b>
        <ul>{hints.map((h) => <li key={h.key}>{h.text}</li>)}</ul>
        <div className="row"><button type="button" className="btn gold sm" disabled={!!busy} onClick={() => save(true, true)}>{living ? 'أنهيته على أي حال' : 'قدّم على أي حال'}</button>
          <button type="button" className="btn ghost sm" onClick={() => setHints(null)}>أراجعها أولًا</button></div>
      </div>
    )}
    </div>
  );
  const rubric = (
    <details className="mf-guide ws-rubric">
      <summary>كيف يُقرأ عملك</summary>
      <p className="muted small">{gate ? `${cardReadLineAr(d.card_gate, who)} وقبل التقديم نذكّرك بما قد ينقص منها.` : living ? 'يُحتسب الفصل ونقاطه حين تنهيه، وقبلها نذكّرك بما قد ينقص منه.' : `يُحتسب تقديمك فورًا، ويقرؤه ${who} ويكتب لك ملاحظاته. وقبل التقديم نذكّرك بما قد ينقص منها.`}</p>
      {/* معيار الوثيقة داخل الفصل (المرحلة 2): أبعاد إطار الفصل بمرساة أعلى مستوى لمستواك، كما يحسبها الخادم (chapterLevel.criteria) */}
      {chapter?.criteria?.length > 0 && (
        <div className="ws-criteria" data-testid="chapter-criteria">
          <p className="small"><b>هذا الفصل دليل على معيار الوثيقة:</b></p>
          <ul className="mrubric">{chapter.criteria.map((c) => <li key={c.key}><b>{c.title}</b>{chapter.topLevel ? `${chapter.topLevel}: ` : ''}{c.anchor}</li>)}</ul>
        </div>
      )}
      <ul className="mrubric">{RUBRIC.map(([t, x]) => <li key={t}><b>{t}</b>{x}</li>)}</ul>
    </details>
  );
  const saveText = {
    'cap-locked': 'فصل في وثيقة مقدَّمة للمراجعة',
    locked: 'البطاقة معتمدة ومغلقة',
    saving: 'جارٍ الحفظ…',
    // الإخفاق العابر تُعاد محاولته تلقائيًا (autosave.js)، فيُقال ذلك؛ والزر يعيدها الآن
    error: <span className="ws-save-err" data-retrying={retrying ? 'true' : 'false'}>{retrying ? 'لم يُحفظ بعد، ونعيد المحاولة تلقائيًا. ما كتبته باقٍ في هذه الصفحة.' : 'لم يُحفظ، وما كتبته باقٍ في هذه الصفحة.'} <button type="button" className="link small" disabled={!!busy} onClick={() => save(false)}>أعد المحاولة</button></span>,
    dirty: 'تعديلات غير محفوظة…',
    saved: `محفوظ ${savedAt?.toLocaleTimeString('ar-SA-u-nu-latn', { hour: '2-digit', minute: '2-digit' })}`,
    idle: 'يُحفظ تلقائيًا أثناء الكتابة',
  };
  const notes = <>
    {/* سلسلة ملاحظات الفصل (المرحلة 7): من حمولة الوثيقة (chapter.thread)، ترد عليها هنا. بلا سلسلة: الملاحظة الواحدة كما كانت */}
    {/* قبل الترحيل (threadsReady=false) السلسلة هي الملاحظة الواحدة نفسها، فتخضع لشرط noteOpen القائم: تختفي بعد تعديل الفصل */}
    {chapter?.thread?.length > 0 && (chapter.threadsReady || noteOpen) && <ChapterThread thread={chapter.thread} ready={!!chapter.threadsReady} locked={capLocked} title={m.title_ar} onSent={() => chapter.onThread?.()} />}
    {noteOpen && !(chapter?.thread?.length > 0) && (
      <div className="card ch-note" role="note" data-expert-note>
        <b>{DOC_TERMS_AR.advisorNote}</b>
        <p>{s.feedback_ar}</p>
        <small className="muted">لا تقفل الفصل: عدّل ما تراه، وتُغلق الملاحظة حين تعدّل بعدها.</small>
      </div>
    )}
  </>;
  const scopePick = (
    <div className="seg-opts" role="radiogroup" aria-labelledby={`${uid}-scope`}>
      {Object.entries(SCOPE_TITLES).map(([k, t]) => (
        <button key={k} type="button" role="radio" aria-checked={false} disabled={!!busy}
          onClick={() => call('profile.save', { fields: { work_scope: k } }).then((r) => (r.success ? setD({ ...d, work_scope: k }) : setMsg({ err: r.message })))}>{t}</button>
      ))}
    </div>
  );

  const deferredNote = chapter?.deferred && <p className="alert info" role="status"><b>{chapter.deferred.deferred_ar}{chapter.deferred.opens_at ? ` (${dateAr(chapter.deferred.opens_at)})` : ''}.</b> {chapter.deferred.lock_ar || 'هذا الفصل يُكتب بعد التنفيذ، ولا يُحفظ فيه شيء قبل فتحه.'} ولا يُحسب في جاهزية التقديم الأول لوثيقتك.</p>;
  const chapterNotes = chapter && nav?.props?.sections && <ChapterChecks sections={nav.props.sections} checks={nav.props.checks} current={nav.props.current} items={chapter.checks || null} onOpen={nav.props.onOpen || null} />;
  const askNode = d.capstone && !locked && (consultOn
    ? <button type="button" className="wr-link" aria-haspopup="dialog" data-consult-entry="model" onClick={() => openConsult({ context: askContext({ chapterTitle: m.title_ar, dimension: m.dimension, from: 'model' }) })}>{CONSULT_TEXT.entry.ask}</button>
    : !asking && <button type="button" className="wr-link" onClick={() => setAsking(true)}>{CONSULT_TEXT.entry.ask}</button>);
  const undoSlot = (
    <div className="ws-undo-slot" role="status" aria-live="polite" onMouseEnter={() => setUndoHold(true)} onMouseLeave={() => setUndoHold(false)} onFocus={() => setUndoHold(true)} onBlur={() => setUndoHold(false)}>
      {undo && <div className="alert ws-undo" data-testid="undo-toast" key={undo.at}><span>تم الحذف</span><button type="button" className="btn ghost sm" onClick={restore}>تراجع</button></div>}
    </div>
  );
  // مغادرة السؤال تحفظه: المسودة بالحفظ التلقائي، والمقدَّم بحفظ صريح كزر «احفظ الآن» (لا يُحفظ آليًا)
  const settle = () => (dirty && !locked ? (auto ? (saver.flush(), true) : saver.flush({ force: true })) : true);
  const pts = !s || s.status === 'draft' ? ` · ${pointsAr(m.points)}` : '';
  const sent = !!s && ['submitted', 'reviewed'].includes(s.status) && !dirty;
  const finish = { busy: !!busy, onClick: () => save(true), attrs: { 'data-finish': '' } };
  const endAction = locked || (sent && !(living && chapter?.nextId)) ? { label: `العودة إلى ${backLabel}`, onClick: onBack, done: true }
    : sent ? { label: `التالي: ${chapter.nextTitle} ←`, onClick: () => chapter.onNext(chapter.nextId, 0), done: true }
      : { ...finish, label: busy === 'submit' ? 'لحظة…' : living ? `${finishAr({ unitLast: !!chapter?.unitLast, hasNext: !!chapter?.nextId })}${pts}` : s?.status === 'submitted' ? 'تحديث التقديم' : gate ? 'أرسل البطاقة للاعتماد' : `تقديم${pts}` };

  const view = stepping ? (
    <ChapterWriter m={m} steps={steps} at={(steps.some((x) => x.id === at) ? at : null) || (steps.some((x) => x.id === start.current) ? start.current : 'end')} go={setAt} answers={answers} order={order} uid={uid}
      bits={bitsOf} above={above} below={below} isFull={isFull} hasIssue={hasIssue} locked={locked} cardErrs={cardErrs} end={endAction} undo={undoSlot} reply={reply} scope={scopePick} onBlur={blurSave}
      state={saveState} stateText={saveText[saveState]} back={{ label: backLabel, go: async () => { if ((await settle()) !== false) onBack(); } }} onNext={settle} onFull={async () => { if ((await settle()) !== false) switchView('full'); }}
      onAddRow={(f, ri) => { setExtra({ key: f.key, ri }); setAt(`r:${f.key}:${ri}`); }}
      onDropRow={(f, ri) => { setExtra(null); set(f.key, answersRef.current[f.key].filter((_, k) => k !== ri)); setAt(`r:${f.key}:${Math.max(0, ri - 1)}`); }}
      input={(f, b, more) => <Field f={f} modelKey={m.key} level={m.level} id={b.single ? b.fid : undefined} labelId={`${b.fid}-l`} describedBy={b.desc} required={f.required !== false} locked={locked}
        value={answers[f.key]} onChange={(v) => set(f.key, v, more?.row != null && String(answers[f.key]?.[more.row]?.[rowParts(f).main?.ci] ?? '').trim().length === 1)} initiative={initiative} objective={d.objective} sponsor={d.sponsor || null} imp={d.imports?.[f.key]} {...more} />}
      status={(f) => (chapter?.newFields?.includes(f.key) ? <p className="wr-new">جديد في مستواك</p> : null)}
      bound={(f) => (f.bind === 'initiative' ? initiative : f.bind === 'sponsor' ? d.sponsor : f.bind === 'objective' ? d.objective : null)}
      readerAr={gate ? `هذه بطاقتك كما يقرؤها ${who}` : `هكذا يقرؤه ${who}`}
      intro={<>{d.intro_ar && <p className="calm-soft" data-testid="model-intro">{d.intro_ar}</p>}{d.rater_note_ar && <p className="calm-soft" data-testid="model-rater-note">{d.rater_note_ar}</p>}</>}
      help={(f, b) => ((b.g && (b.g.volunteer || b.g.example || b.g.mistake || b.g.challenge)) || chapter?.book || m.when_ar ? <>
        <ExampleRead ex={b.g?.volunteer} f={f} /><ExampleRead ex={b.g?.example} f={f} />
        <FieldGuideBody g={b.g ? { ...b.g, volunteer: null, example: null } : null} tool={chapter?.tool || null} />
        <MethodRef m={m} v={{ ...gv, methodFold: true }} withSteps />
        {chapter?.book}
      </> : null)}
      ask={(f) => (f && !locked ? <FieldAsk chapter={m.title_ar} field={f.label} link={CONSULT_TEXT.entry.ask} fallback={askNode || null} /> : askNode)} retry={asking && !consultOn ? <AskExpert chapterTitle={m.title_ar} dimension={m.dimension} onClose={() => setAsking(false)} /> : null}
      notes={notes} checks={chapterNotes || null}
      notice={<>
        {d.capstone && capLocked && <p className="calm-soft" data-testid={d.capstone.outside ? 'chapter-outside' : undefined}>{d.capstone.outside ? d.capstone.outside_ar : chapterLockedAr(d.capstone.status)}</p>}
        {deferredNote}
        {readByExpert && <p className="calm-soft">{DOC_TERMS_AR.readByAdvisor}</p>}
        {!living && s && s.status !== 'draft' && <div className="wr-status"><b>{chipOf(s.status, m.key, d.reviewer).t}</b>{s.feedback_ar && <p>{s.feedback_ar}</p>}</div>}
      </>}
      preview={m.key === 'schedule' ? <SchedulePreview f={m.fields.find((x) => x.key === 'activities')} rows={answers.activities} /> : null}
      extras={<>{d.manager_confirm?.enabled && <ManagerConfirm mc={d.manager_confirm} submitted={!!d.submission && d.submission.status !== 'draft'} onChange={(mc) => setD((x) => ({ ...x, manager_confirm: mc }))} />}
        {!locked && <GateLine />}{!locked && rubric}</>} />
  ) : (
    <div className={`model${focus ? ' focus' : ''}`}>
      <div className="wr-full"><button className="link small" onClick={onBack}>→ {backLabel}</button>{!locked && <button type="button" className="link small" onClick={() => switchView('step')} data-write-step>اكتبه سؤالًا سؤالًا</button>}</div>
      {chapter && (
        <div className="ch-where" data-chapter-where>
          <small>{chapter.where}</small>
          <span className="ws-prog"><span className="bar"><i style={{ width: `${pct}%` }} /></span></span>
          <small className="muted">{filled} من {req.length} حقول</small>
          {readByExpert && <span className="chip ok">{DOC_TERMS_AR.readByAdvisor}</span>}
          <button type="button" className="link small" aria-pressed={focus} onClick={() => setFocus((x) => !x)}>{focus ? 'اعرض خط الوثيقة' : 'وضع التركيز'}</button>
        </div>
      )}
      {/* إحالة الفصل إلى الكتاب أو المثال المحلول، في رأس الفصل (Capstone.jsx chapterBookNode، المرحلة 1ب) */}
      {chapter?.book && <div className="ch-book-row" data-chapter-book>{chapter.book}</div>}
      {notes}
      {/* ملاحظات التحسين التي تعدّها شارة هذا الفصل في الخط، بعينها (chapterChecks): من chapter.checks إن مرّرها الأب ({ active, waiting })، وإلا من فحوص الخط وفصوله نفسها. ChapterChecks.jsx بلا أنماط فلا يجرّ الخط إلى كتاب القائد */}
      {chapter && nav?.props?.sections && <ChapterChecks sections={nav.props.sections} checks={nav.props.checks} current={nav.props.current} items={chapter.checks || null} onOpen={nav.props.onOpen || null} />}
      {/* outside: خارج ما طُلب تعديله في الوثيقة المعادة (طلب التعديل، الوثيقة الحية المرحلة الثانية)، والنص من الخادم */}
      {d.capstone && capLocked && <p className="alert info small" data-testid={d.capstone.outside ? 'chapter-outside' : undefined}>{d.capstone.outside ? d.capstone.outside_ar : chapterLockedAr(d.capstone.status)}</p>}
      {d.capstone && !capLocked && !chapter && !d.capstone.updating && <p className="alert info small">هذا فصل في وثيقة مبادرتك. ما تكتبه هنا يظهر في الوثيقة كما هو.</p>}
      {!living && (
        <ol className="mstepper">
          {STEPS.map((t, i) => <li key={t} className={i < step ? 'past' : i === step ? 'now' : ''}><span>{i < step ? '✓' : i + 1}</span>{t}</li>)}
        </ol>
      )}
      <header className="model-hero">
        <span className="model-icon">{m.icon || '◆'}</span>
        <div>
          <small><span lang="en">{dim?.short}</span> · {dim?.title} · من مستوى {levelOf(m.min_level).title} · <span className="mcode">{codeOf(m)}</span></small>
          <h2>{m.title_ar}</h2>
          <p>{m.summary_ar}</p>
          {/* اتفاق التعلم: سطر بحسب بدء التدريب (agreementIntroAr في الخادم) */}
          {/* بعد التسليم لا يُطلب منه أن يتفق: السطر للمسودة وما قبلها وحدهما */}
          {d.intro_ar && (!d.submission || d.submission.status === 'draft') && <p className="model-intro" data-testid="model-intro">{d.intro_ar}</p>}
          {/* ومن يرى السلوكين (المرحلة 3): مدير قياس الأثر وحده، سطر واحد من الخادم */}
          {d.rater_note_ar && <p className="muted small" data-testid="model-rater-note">{d.rater_note_ar}</p>}
        </div>
        <span className="model-pts"><b>{m.points}</b>نقطة</span>
      </header>

      <div className={`model-grid${aside ? '' : ' solo'}`}>
        <form className="model-form wsheet" onBlur={blurSave} onSubmit={(e) => { e.preventDefault(); save(true); }}>
          {/* ترويسة الورقة للطباعة: داخل فصول الوثيقة على الهاتف لا تُعرض على الشاشة (spine.css)، فيبدأ الفصل بأول حقل */}
          <header className="ws-head">
            <img src={logoDark} alt="Milestone Impact" />
            <div><span>ورقة عمل · {codeOf(m)}</span><b>{m.title_ar}</b></div>
            <dl><dt>القائد</dt><dd>{name}</dd><dt>التاريخ</dt><dd>{new Date().toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' })}</dd></dl>
          </header>
          {/* «دليل الاستخدام» بصورة المستوى (guidanceView): «متى تستخدمه» في رأس الورقة والخطوات في الجانب، أو كلها في «المرجع المنهجي» */}
          {showSum && (
            <div className="alert err-summary" role="alert" tabIndex={-1} ref={sumRef} aria-labelledby={`${uid}-es`} data-testid="error-summary">
              <h3 id={`${uid}-es`}>{missing.length ? 'يوجد ما يحتاج إكمالًا' : CARD_CHECKS_AR.summary}</h3>
              <ul>{missing.map((f) => <li key={f.key}><a href={`#${uid}-${f.key}-box`} onClick={(e) => { e.preventDefault(); goTo(f.key); }}>{f.label}</a></li>)}
                {cardErrs.map((x, k) => <li key={`cc${k}`} data-testid="card-check-item"><a href={`#${uid}-${x.key}-box`} onClick={(e) => { e.preventDefault(); goTo(x.key); }}>{m.fields.find((f) => f.key === x.key)?.label || x.key}: {x.text}</a></li>)}</ul>
            </div>
          )}
          {!locked && <GuidanceSwitch pref={pref} onChange={(k) => { setPref(k); setWhy(false); }} />}
          {!locked && why && gv.byDimension && <p className="small muted gd-why" role="note" data-testid="guidance-why">نعرض إرشادًا أكثر هنا لأن هذا البعد جديد عليك <button type="button" className="link small gd-less" onClick={() => { setPref('brief'); setWhy(false); }}>أقل</button></p>}
          <MethodRef m={m} v={gv} withSteps={!side || gv.methodFold} />
          {!locked && <GateLine />}
          {/* نطاق العمل عند بدء البطاقة (متابعة التخفيف): يُحفظ بإجراء الملف القائم، وحارس التقديم في canSubmit باقٍ */}
          {m.key === 'initiative-charter' && !d.work_scope && !locked && (
            <div className="mf mf-select ws-scope" role="group" aria-labelledby={`${uid}-scope`}>
              <label id={`${uid}-scope`}><span><b>ما نطاق مبادرتك؟</b><small>مشروع واحد، أو برنامج من مشاريع مترابطة، أو محفظة مبادرات. به تتحدد فصول وثيقتك، وتغيّره من ملفك لاحقًا.</small></span></label>
              {scopePick}
            </div>
          )}
          {deferredNote}
          {(() => {
            // «تعمّق إن شئت» (group في تعريف الحقل) مطوية افتراضًا: ما بعد أول حقل له مجموعة، ما لم يكن فيها مطلوب ناقص أو إجابة
            const renderField = (f, i) => {
            const b = bitsOf(f), { ok, review, g, line, fid, single, err, cc, sendReq, full, desc } = b;
            return (
              <Fragment key={f.key}>
              {/* عنوان مجموعة يسبق الحقل (group في تعريفه)، مثل «تعمّق إن شئت» قبل الحقول الاختيارية في البطاقة */}
              {f.group && <p className="mf-group">{f.group}</p>}
              <div className={`mf mf-${f.type}${ok ? ' ok' : ''}${review ? ' review' : ''}${err || cc.length ? ' err' : ''}`} id={`${fid}-box`} data-field={f.key}>
                <label id={`${fid}-l`} htmlFor={single ? fid : undefined}><span className="mf-n" aria-hidden="true">{ok ? '✓' : i + 1}</span><span><b><Annotated text={f.label} />{f.required === false && !f.bind && (sendReq ? <small className="mf-opt mf-send-req" data-testid="send-required"> ({CARD_CHECKS_AR.sendRequired})</small> : <small className="mf-opt"> (اختياري)</small>)}{chapter?.newFields?.includes(f.key) && <span className="chip gold sp-new"> جديد في مستواك</span>}<span className="sr-only">{ok ? '، مكتمل' : review ? '، يُراجع' : '، فارغ'}</span></b>{line && <small id={`${fid}-d`} className="mf-line">{isoLtr(line)}</small>}</span></label>
                {err && <p id={`${fid}-e`} className="mf-err" data-testid="field-error"><span className="sr-only">خطأ: </span>أكمل هذا الحقل المطلوب.</p>}
                {cc.length > 0 && <div id={`${fid}-cc`} className="mf-err" data-testid="card-check-error">{cc.map((x, k) => <p key={k}><span className="sr-only">خطأ: </span>{x.text}</p>)}</div>}
                {above(f, b)}
                {!locked && <FieldGuide f={f} g={g} tool={chapter?.tool || null} />}
                {/* داخل المبادرة وحدها (AssistantContext): المساعد نفسه بسياق اسم الحقل، والمسودة لا تُرسل */}
                {!locked && <FieldAsk chapter={m.title_ar} field={f.label} compact={gv.askIcon} />}
                <Field f={f} modelKey={m.key} level={m.level} id={single ? fid : undefined} labelId={`${fid}-l`} describedBy={desc}
                  required={f.required !== false} invalid={(tried && !full) || cc.length > 0} locked={locked} value={answers[f.key]} onChange={(v) => set(f.key, v)} initiative={initiative} objective={d.objective} sponsor={d.sponsor || null} imp={d.imports?.[f.key]} />
                {below(f, b)}
              </div>
              </Fragment>
            );
                      };
            // ما ليس من نواة التأسيسي (deepen من fieldsFor، م3) يُنقل إلى أول المطوي، تحت «تعمّق إن شئت» إن لم يكن للفصل مجموعة (orderFields)
            const { list, at, title: deepTitle, first } = order;
            if (at < 0) return list.map(renderField);
            const rest = list.slice(at);
            const open = rest.some((f) => (f.required !== false && !filledOf(f, answers[f.key], initiative, d.objective)) || fieldFilled(f, answers[f.key]));
            return <>
              {list.slice(0, at).map(renderField)}
              <details className="mf-fold" open={open || undefined} data-testid="deep-fold">
                <summary className="mf-group">{deepTitle} <small className="muted">({rest.length})</small></summary>
                {rest.map((f, j) => renderField(j === 0 || f === first ? { ...f, group: null } : f, at + j))}
              </details>
            </>;
          })()}
          {/* الجدول الزمني يُرى وهو يُكتب: جانت بعلاقاته ومساره الحرج من صفوف الجدول نفسها (visuals.js) */}
          {m.key === 'schedule' && <SchedulePreview f={m.fields.find((x) => x.key === 'activities')} rows={answers.activities} />}
          {reply}
          {/* تأكيد المدير لاتفاق التعلم: اختياري لا يوقف شيئًا، يظهر بعد التسليم (agreement-confirm.ts) */}
          {d.manager_confirm?.enabled && <ManagerConfirm mc={d.manager_confirm} submitted={!!d.submission && d.submission.status !== 'draft'} onChange={(mc) => setD((x) => ({ ...x, manager_confirm: mc }))} />}
          {/* علامات النموذج الجيد: طيّة واحدة قرب الإنهاء، مرآتها فحص ما قبل التسليم (presubmit.js) */}
          {!locked && rubric}
          {/* زر الإنهاء لا يُعطَّل للنقص (GOV.UK): الناقص بأسمائه هنا قبل المحاولة، وبعدها ملخص الأخطاء أعلى الورقة بدلًا منه */}
          {/* قائمة الناقص روابط تنقل التركيز إلى الحقل، كاملة بلا قطع */}
          {!locked && !finished && !showSum && filled < req.length && <p className="small muted" role="status" aria-live="off" data-testid="finish-blocker">للإنهاء أكمل الحقول المطلوبة: {missing.map((f, k) => (
            <Fragment key={f.key}>{k > 0 && '، '}<a href={`#${uid}-${f.key}-box`} className="ws-goto" onClick={(e) => { e.preventDefault(); goTo(f.key); }}>{f.label}</a></Fragment>
          ))}</p>}
          <div className="ws-bar" ref={barRef} data-testid="save-bar">
            {/* السابق والتالي المختصر على الهاتف (Capstone.jsx)، فوق شريط التبويب ولا يُرى مع لوحة المفاتيح */}
            {chapter?.compactNav}
            {/* منطقة حية دائمة يُكتب فيها «تم الحذف» فيُقرأ بلطف، وزر «تراجع» في متناول لوحة المفاتيح ضمن الشريط */}
            <div className="ws-undo-slot" role="status" aria-live="polite" onMouseEnter={() => setUndoHold(true)} onMouseLeave={() => setUndoHold(false)} onFocus={() => setUndoHold(true)} onBlur={() => setUndoHold(false)}>
              {undo && <div className="alert ws-undo" data-testid="undo-toast" key={undo.at}><span>تم الحذف</span><button type="button" className="btn ghost sm" onClick={restore}>تراجع</button></div>}
            </div>
            <div className="ws-prog">
              <span data-testid="req-count">الحقول المطلوبة: <b>{filled}</b> من {req.length}</span>
              <span className="bar"><i style={{ width: `${pct}%` }} /></span>
              <p className="sr-only" role="status" aria-live="polite" data-testid="save-announce">{saveNote}</p>
              <small data-testid="save-state" data-state={saveState}>{saveText[saveState]}</small>
            </div>
            {!locked && (
              <div className="row model-acts">
                <button type="button" className="btn ghost sm" disabled={!!busy} onClick={() => save(false)}>{busy === 'save' ? 'لحظة…' : 'احفظ الآن'}</button>
                {living && finished && chapter?.nextId
                  ? <button type="button" className="btn gold" disabled={!!busy} onClick={() => chapter.onNext(chapter.nextId, 0)}>التالي: {chapter.nextTitle} ←</button>
                  : living
                    ? <button className="btn gold" disabled={!!busy} data-finish>{busy === 'submit' ? 'لحظة…' : <>{finishAr({ unitLast: !!chapter?.unitLast, hasNext: !!chapter?.nextId })}{(!s || s.status === 'draft') && <span className="ws-pts">{` · ${pointsAr(m.points)}`}</span>}</>}</button>
                    : <button className="btn gold" disabled={!!busy}>{busy === 'submit' ? 'لحظة…' : s?.status === 'submitted' ? 'تحديث التقديم' : `تقديم · ${pointsAr(m.points)}`}</button>}
              </div>
            )}
          </div>
        </form>
        {/* الجانب بعد الورقة في DOM (الورقة أولًا على الهاتف): الخطوات والمصدر وحالة التقديم، خارج الفصول وحدها */}
        {aside && (
          <aside className="model-guide">
            {(m.steps_ar || m.source_ar) && !gv.methodFold && (
              <section>
                <span className="mg-cap">دليل الاستخدام</span>
                <MethodRef m={m} v={gv} withSteps withWhen={false} />
              </section>
            )}
            {s && s.status !== 'draft' && !living && (
              <section className="mg-status">
                <div className={`chip ${chipOf(s.status, m.key, d.reviewer).c}`}>{chipOf(s.status, m.key, d.reviewer).t}</div>
                {s.rating && <div className="model-rate"><span>{rubricLevelAr(s.rating)}</span>{s.bonus ? <b>+{pointsAr(s.bonus)} تميّز</b> : null}</div>}
                {s.feedback_ar && <blockquote className="model-fb"><b>ملاحظات {s.decided_by ? doerAr(s.decided_by) : who}</b>{s.feedback_ar}</blockquote>}
              </section>
            )}
          </aside>
        )}
      </div>
      {/* «لديّ سؤال عن هذا الفصل» في فصول الوثيقة (4د): إلى خبير يعرف الفصل، بدور يناسب نوع الحاجة. م2: إلى المدخل الواحد بسياق الفصل
          ونوع الحاجة في طريق الخبير (NeedPicker)، وبدونه نافذة «عندي سؤال هنا» في الصفحة كما كانت */}
      {d.capstone && !locked && consultOn && (
        <p className="row"><button type="button" className="btn ghost sm" aria-haspopup="dialog" data-consult-entry="model"
          onClick={() => openConsult({ context: askContext({ chapterTitle: m.title_ar, dimension: m.dimension, from: 'model' }) })}>{CONSULT_TEXT.entry.ask}</button>
        <small className="muted">{CONSULT_TEXT.entry.ask_hint}</small></p>
      )}
      {d.capstone && !locked && !consultOn && (asking
        ? <AskExpert chapterTitle={m.title_ar} dimension={m.dimension} onClose={() => setAsking(false)} />
        : <p className="row"><button type="button" className="btn ghost sm" onClick={() => setAsking(true)}>لديّ سؤال عن هذا الفصل</button><small className="muted">خبير في هذا الفصل يرد عليك بعد قراءة وثيقتك.</small></p>)}
    </div>
  );
  const anchored = <WeekAnchor.Provider value={d.cohort_start || null}>{view}</WeekAnchor.Provider>;
  return nav && !stepping ? <div className={`ch-layout${focus ? ' focus' : ''}`}>{nav}{anchored}</div> : anchored;
}

// الحالات من المصدر الواحد (CHAPTER_STATUS_AR)
const FILTERS = [['all', 'الكل'], ['new', CHAPTER_STATUS_AR.empty], ['draft', CHAPTER_STATUS_AR.draft], ['submitted', CHAPTER_STATUS_AR.submitted], ['reviewed', CHAPTER_STATUS_AR.reviewed]];
const stateOf = (m) => (!m.submission ? 'new' : m.submission.status === 'returned' ? 'draft' : m.submission.status);

export function Models({ name, onPoints, openKey = null, onCapstone = null, owner = '' }) {
  const [d, setD] = useState(null);
  const [open, setOpen] = useState(null);
  const [filter, setFilter] = useState('all');
  const load = () => call('models.list').then((r) => setD(r));
  useEffect(() => { load(); }, []);
  // الإحالة إلى نموذج بعينه تفتحه مرة عند أول تحميل؛ ونموذج من فصول الوثيقة يُفتح في «مبادرتي» حيث يُكتب
  const aimed = useRef(false);
  useEffect(() => {
    if (!openKey || aimed.current || !d?.success) return;
    aimed.current = true;
    const m = d.models.find((x) => x.key === openKey);
    if (m?.capstone && onCapstone) onCapstone();
    else if (m) setOpen(m.id);
  }, [d, openKey]);

  // النموذج المفتوح مدخل في سجل المتصفح (history-layer.js): الرجوع يعيد إلى المكتبة ولا يغادر الكتاب
  useHistoryLayer('model', open, (v) => { if (open && !v) load(); setOpen(v); });

  if (open) return <ModelView id={open} name={name} owner={owner} onBack={() => { setOpen(null); load(); }} onPoints={onPoints} />;
  if (!d) return <div className="center-load"><div className="spinner" /></div>;
  if (!d.success) return <div className="alert err">{d.message}</div>;
  const all = d.models;
  const count = (k) => (k === 'all' ? all.length : all.filter((m) => stateOf(m) === k).length);
  const rated = all.filter((m) => m.submission?.rating);
  const avg = rated.length ? (rated.reduce((a, m) => a + m.submission.rating, 0) / rated.length).toFixed(1) : null;
  const earned = all.filter((m) => m.submission && m.submission.status !== 'draft').reduce((a, m) => a + m.points + (m.submission.bonus || 0), 0);
  const avail = all.reduce((a, m) => a + m.points, 0);

  return (
    <div className="models">
      <section className="models-intro">
        <div>
          <span className="book-eyebrow" lang="en">The Practice Library</span>
          <h2>مكتبة النماذج التعليمية</h2>
          <p className="muted">أدوات عمل مستلهمة من مراجع عالمية مثل PMBOK وPRINCE2 ونظرية التغيير، مكيّفة لمسارك. تطبّق كل نموذج على مبادرتك، ويُحتسب حين تقدّمه، ويقرؤه {REVIEWER_AR[d.reviewer] || REVIEWER_AR.advisor} ويكتب لك ملاحظاته.</p>
        </div>
        <div className="models-kpis">
          <span><b>{count('submitted') + count('reviewed')}<small>/{all.length}</small></b>مقدَّمة</span>
          <span><b>{earned}<small>/{avail}</small></b>نقطة من النماذج</span>
          <span><b>{avg || '—'}</b>متوسط تقييمك</span>
        </div>
      </section>
      <nav className="mfilter">
        {FILTERS.map(([k, l]) => <button key={k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>{l}<i>{count(k)}</i></button>)}
      </nav>
      {DIMENSIONS.map((dim) => {
        const items = all.filter((m) => m.dimension === dim.key && (filter === 'all' || stateOf(m) === filter));
        if (!items.length) return null;
        return (
          <section key={dim.key} className="models-part">
            <h3><span lang="en">{dim.short}</span>{dim.title}</h3>
            <div className="models-grid">
              {items.map((m) => {
                const st = m.submission ? chipOf(m.submission.status, m.key, d.reviewer) : null;
                const pr = m.progress || { filled: 0, total: 0 };
                const p = pr.total ? Math.round((pr.filled / pr.total) * 100) : 0;
                return (
                  <button key={m.id} className={`mcard${st ? ` is-${m.submission.status}` : ''}`} onClick={() => setOpen(m.id)}>
                    <span className="mcard-top">
                      <span className="model-icon sm">{m.icon || '◆'}</span>
                      <span className="mcard-code">{codeOf(m)}</span>
                      <span className="chip gold">{m.points} نقطة</span>
                    </span>
                    <b>{m.title_ar}</b>
                    {m.capstone && <span className="mcard-cap">فصل في وثيقة المبادرة</span>}
                    <span className="mcard-sum">{m.summary_ar}</span>
                    <span className="mcard-prog"><span className="bar"><i style={{ width: `${m.submission && m.submission.status !== 'draft' && m.submission.status !== 'returned' ? 100 : p}%` }} /></span><small>{m.fields_n || pr.total} حقول · من {levelOf(m.min_level).title}</small></span>
                    <span className="mcard-foot">
                      {st ? <span className={`chip ${st.c}`}>{st.t}</span> : <span className="chip">لم تبدأ</span>}
                      {m.submission?.rating ? <span className="mcard-level">{rubricLevelAr(m.submission.rating)}</span> : <span className="mcard-go">افتح ←</span>}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
      {!all.some((m) => filter === 'all' || stateOf(m) === filter) && <p className="muted">لا نماذج في هذا التصنيف.</p>}
    </div>
  );
}

export function Wins() {
  const [d, setD] = useState(null);
  useEffect(() => { call('achievements').then(setD); }, []);
  if (!d) return <div className="center-load"><div className="spinner" /></div>;
  if (!d.success) return <div className="alert err">{d.message}</div>;
  return (
    <div className="wins">
      <section className="wins-ladder">
        <h2>سلّم الألقاب</h2>
        <ol>
          {RANKS.map(({ title: t, min }, i) => (
            <li key={t} className={i < d.rank.index ? 'past' : i === d.rank.index ? 'now' : ''}>
              <span className="wl-dot">{i < d.rank.index ? '✓' : i + 1}</span>
              <b>{t}</b><small>{min} نقطة</small>
            </li>
          ))}
        </ol>
        <ul className="muted small wins-how">
          <li>إتمام الباب: {POINTS.chapter} · الإجابة الصحيحة: {POINTS.perCorrect} · التأمل: {POINTS.reflection} ومع «أين ستطبقه؟» {POINTS.reflection + POINTS.reflectionApplied}</li>
          <li>تقديم النموذج التعليمي: حسب النموذج</li>
          <li>إتقان أداة في المختبر: حسب الأداة</li>
          <li>اعتماد وثيقة المبادرة: {APPROVAL_POINTS}</li>
          <li>تميّز يمنحه مستشارك</li>
        </ul>
      </section>
      <section className="wins-log">
        <h2>سجل نقاطك <span className="muted">{d.total} نقطة</span></h2>
        {d.ledger.length ? (
          <ul>
            {d.ledger.map((r, i) => (
              <li key={i}><span className="wl-pts">+{r.points}</span><div><b>{r.note || SOURCE[r.source]}</b><small>{SOURCE[r.source]} · {date(r.created_at)}</small></div></li>
            ))}
          </ul>
        ) : <p className="muted">ابدأ بأول باب في الكتاب، وستظهر نقاطك هنا.</p>}
      </section>
    </div>
  );
}
