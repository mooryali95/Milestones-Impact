// لسان «الدقة»: أسئلة الاختبار سطرًا سطرًا، كل سؤال يُقرأ مرجعه في مكانه ويُعدَّل فيه. ونتائج تقييم مفتوح فوقها
import React, { useEffect, useRef, useState } from 'react';
import { dayMonth, L } from '../leaders.js';
import { LoadError, useUI } from '../ui.jsx';
import { useLeaveGuard } from '../leave-guard.js';
import { StagePage } from '../Stage.jsx';
import { iso } from '../use-guide-eval.js';
import { orAr, questionsAr } from '../guidance-view.js';
import { Pick } from './GuidanceUsage.jsx';
import { KIND_AR, Results } from './GuidanceEval.jsx';
import { unitAr } from '../../../supabase/functions/leaders-api/count-ar.js';

const FIELD_KIND = Object.entries(KIND_AR);
const DIMS = [['milestone', 'المَعلم'], ['impact', 'الأثر'], ['leadership', 'القيادة']];
const CHAPTERS = [['intro', 'المقدمة'], ['ch1', 'الفصل 1'], ['ch2', 'الفصل 2'], ['ch3', 'الفصل 3'], ['ch4', 'الفصل 4'], ['ch5', 'الفصل 5'], ['ch6', 'الفصل 6'], ['labs', 'المختبرات'], ['close', 'الخاتمة']];
const LEVELS = [['', 'افتراضي (متوسط)'], ['beginner', 'مبتدئ'], ['intermediate', 'متوسط'], ['advanced', 'متقدم']];
const nameIn = (list, k) => list.find(([x]) => x === k)?.[1] || '';
const FIRST = 7;
const fieldsOf = (c) => ({ kind: c.kind, question: c.question, context: c.context === 'handbook' ? 'handbook' : 'program', dimension: c.dimension || '', chapter_key: c.chapter_key || '',
  level: c.level || '', reference_ar: c.reference_ar || '', must_include: (c.must_include || []).join('\n'), must_not_include: (c.must_not_include || []).join('\n') });

function CaseEditor({ c, canWrite, onSaved, onClose }) {
  const { toast, confirm } = useUI();
  const [init] = useState(() => fieldsOf(c));
  const [v, setV] = useState(init);
  const [busy, setBusy] = useState(false);
  const dirty = Object.keys(v).some((k) => v[k] !== init[k]);
  const mayLeave = useLeaveGuard(dirty, confirm, 'في سؤال الاختبار');
  const set = (k) => (e) => setV({ ...v, [k]: e.target.value });
  const save = async (e) => {
    e.preventDefault();
    // ما تغيّر وحده: حقل لم يُلمس لا يُكتب، فلا يتغير محتوى الحالة (وبصمتها) بلا تعديل
    const patch = {};
    for (const k of Object.keys(v)) if (v[k] !== init[k]) patch[k] = k.startsWith('must_') ? v[k].split('\n') : v[k];
    if (v.context === 'handbook' && (patch.context || patch.dimension || patch.chapter_key)) { patch.dimension = v.dimension; patch.chapter_key = v.chapter_key; }
    if (!Object.keys(patch).length) { toast('لا تغيير لحفظه'); return; }
    setBusy(true);
    const r = await L('admin.guide-eval-case', { case_id: c.id, patch });
    setBusy(false);
    if (!r.success) { toast(r.message, 'error'); return; }
    toast(r.new_draft ? `حُفظ السؤال في مسودة جديدة ${iso(r.version)}، والمعتمدة باقية كما هي` : 'حُفظ السؤال');
    onSaved();
  };
  const hb = v.context === 'handbook';
  const pick = (k, label, list) => <label className="gx-f"><span>{label}</span><select value={v[k]} disabled={!canWrite} onChange={set(k)}>{list.map(([x, t]) => <option key={x} value={x}>{t}</option>)}</select></label>;
  const area = (k, label, rows, dir) => <label className="gx-f"><span>{label}</span><textarea dir={dir} rows={rows} value={v[k]} disabled={!canWrite} onChange={set(k)} /></label>;
  return (
    <form className="gx-form" onSubmit={save}>
      <div className="gx-form-row">
        {pick('kind', 'النوع المتوقع', FIELD_KIND)}
        {pick('context', 'السياق', [['program', 'البرنامج (من الرحلة)'], ['handbook', 'باب من الكتاب']])}
        {hb && pick('dimension', 'الإطار', [['', 'اختر'], ...DIMS])}
        {hb && pick('chapter_key', 'الباب', [['', 'اختر'], ...CHAPTERS])}
        {pick('level', 'المستوى', LEVELS)}
      </div>
      {area('question', 'السؤال', 2)}
      {area('reference_ar', 'الإجابة المرجعية', 4)}
      {area('must_include', 'ما يجب أن يرد في الإجابة (نمط في كل سطر، والعلامة | تعني «أو»)', 3, 'auto')}
      {area('must_not_include', 'ما يُمنع أن يرد', 2, 'auto')}
      {c.source && <p className="stg-m">المصدر: <bdi>{c.source}</bdi></p>}
      <div className="stg-line-acts">
        {canWrite && <button className="stg-do" disabled={busy}>{busy ? 'لحظة…' : 'احفظ السؤال'}</button>}
        <button type="button" className="stg-act quiet" onClick={async () => { if (await mayLeave()) onClose(); }}>{canWrite ? 'إلغاء' : 'أغلق'}</button>
      </div>
    </form>
  );
}

function CaseRow({ c, hidden, open, editNow, onToggle, canWrite, onSaved }) {
  // المحرر يبقى مكتوبًا ما بقيت الصفحة: طي السطر والتصفية واللسان الآخر تخفيه ولا تمحوه
  const [edit, setEdit] = useState(false);
  useEffect(() => { if (editNow) setEdit(true); }, [editNow]);
  const from = c.context === 'handbook' ? ['باب من الكتاب', nameIn(DIMS, c.dimension), nameIn(CHAPTERS, c.chapter_key)].filter(Boolean).join('، ') : 'من الرحلة';
  return (
    <li id={`gd-case-${c.id}`} className={open ? 'is-open' : undefined} hidden={hidden}>
      <p className="stg-n"><button type="button" className="stg-open" aria-expanded={open} aria-controls={`gd-ref-${c.id}`} title={c.id} onClick={onToggle}>{c.question}</button></p>
      <p className="stg-m">{KIND_AR[c.kind] || 'نوع لم يصل'}</p>
      <span className="gx-chev" aria-hidden="true" />
      <div className="gx-ref" id={`gd-ref-${c.id}`} hidden={!open}>
        {edit ? <CaseEditor key={JSON.stringify(fieldsOf(c))} c={c} canWrite={canWrite} onSaved={() => { setEdit(false); onSaved(); }} onClose={() => setEdit(false)} /> : <>
          <div className="gx-ref-in">
            <div><h3>الإجابة المرجعية</h3><p className="gx-pre">{c.reference_ar || 'بلا إجابة مرجعية'}</p></div>
            <div>
              {c.must_include?.length > 0 && <><h3>يجب أن يرد</h3><ul>{c.must_include.map((p) => <li key={p} dir="auto">{orAr(p)}</li>)}</ul></>}
              {c.must_not_include?.length > 0 && <><h3>يُمنع أن يرد</h3><ul>{c.must_not_include.map((p) => <li key={p} dir="auto">{orAr(p)}</li>)}</ul></>}
            </div>
          </div>
          <p className="stg-m">{from}{c.level && `، مستوى ${nameIn(LEVELS, c.level)}`}</p>
          <button type="button" className="stg-act" onClick={() => setEdit(true)}>{canWrite ? 'عدّل السؤال' : 'اعرض كل الحقول'}</button>
        </>}
      </div>
    </li>
  );
}

/** ev: من useGuideEval. goldApprove: زر الاعتماد في رأس الصفحة، فلا يتكرر هنا */
export default function GuidanceAccuracy({ ev, canWrite, goldApprove, side }) {
  const { toast } = useUI();
  const { c: d, set, results } = ev;
  const [kind, setKind] = useState('all');
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState([]);
  const [goal, setGoal] = useState(null);
  const res = useRef(null);
  // النتائج تُفتح من العمود الجانبي، وهو على الهاتف في آخر الصفحة: ينتقل إليها القارئ
  useEffect(() => { if (results?.n) { res.current?.scrollIntoView({ block: 'start' }); res.current?.focus({ preventScroll: true }); } }, [results?.n]);
  // «عدّل السؤال» من النتائج: تُزال التصفية ويُفتح السؤال ويُعرض بعد أن يظهر في القائمة
  const goCase = (id) => {
    if (!set?.cases.some((c) => c.id === id)) { toast('السؤال لم يعد في المجموعة الحالية'); return; }
    setKind('all'); setAll(true); setOpen((o) => (o.includes(id) ? o : [...o, id])); setGoal({ id, n: Date.now() });
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const el = document.getElementById(`gd-case-${id}`);
      el?.scrollIntoView({ block: 'start' });
      el?.querySelector('.stg-open')?.focus({ preventScroll: true });
    }));
  };
  const shown = results && <Results r={results} headRef={res} onClose={ev.closeResults} onRetry={() => ev.showResults(results.run)} onCase={set ? goCase : null} canWrite={canWrite && d?.can_edit} />;
  if (!d) return <StagePage className="gx-pg" side={side} sideLabel="التقييم">{shown}<p className="gx-lead-p" role="status">لحظة…</p></StagePage>;
  if (!set) return <StagePage className="gx-pg" side={side} sideLabel="التقييم">{shown}{d.success ? <p className="gx-lead-p">لم تصل أسئلة الاختبار</p> : <LoadError message={d.message} onRetry={ev.reload} />}</StagePage>;
  const errors = Array.isArray(set.errors) ? set.errors : [];
  const draft = set.status !== 'approved', count = (k) => set.cases.filter((c) => c.kind === k).length;
  const rows = set.cases.filter((c) => kind === 'all' || c.kind === kind), visible = new Set((all ? rows : rows.slice(0, FIRST)).map((c) => c.id));
  const day = dayMonth(draft ? set.updated_at : set.approved_at), left = rows.length - visible.size;
  return (
    <StagePage className="gx-pg" side={side} sideLabel="التقييم">
      {shown}
      <section aria-labelledby="gd-set-h">
        <div className="gx-lead">
          <h2 id="gd-set-h">{set.cases.length ? `${questionsAr(set.cases.length)} يُختبر بها المساعد` : 'لا أسئلة في المجموعة'}</h2>
          <p className="stg-m">{draft ? `مسودة${day ? `، آخر تعديل ${day}` : ''}` : <>معتمدة{day ? ` في ${day}` : ''}{set.approved_by && <>، باسم <bdi dir="ltr">{set.approved_by}</bdi></>}</>}</p>
        </div>
        {errors.length > 0 && <p className="gx-err" role="alert">أخطاء تمنع الاعتماد: {errors.slice(0, 5).join('؛ ')}</p>}
        {draft && (!d.can_approve ? <p className="stg-m">الاعتماد للمالك وحده.</p> : !canWrite ? <p className="stg-m">أكّد هويتك لتعتمد المجموعة.</p>
          : !goldApprove && !errors.length && <button type="button" className="stg-act" onClick={ev.approve}>اعتمد الأسئلة باسمك</button>)}
        <Pick wide label="تصفية بالنوع" value={kind} onPick={(k) => { setKind(k); setAll(false); }} options={[['all', 'الكل', set.cases.length], ...FIELD_KIND.map(([k, t]) => [k, t, count(k)]).filter(([, , n]) => n > 0)]} />
        <ol className="stg-rows gx-cases">
          {set.cases.map((c) => <CaseRow key={c.id} c={c} hidden={!visible.has(c.id)} open={open.includes(c.id)} editNow={goal?.id === c.id ? goal.n : 0} canWrite={canWrite && d.can_edit} onSaved={ev.changed}
            onToggle={() => setOpen((o) => (o.includes(c.id) ? o.filter((x) => x !== c.id) : [...o, c.id]))} />)}
        </ol>
        {left > 0 && <button type="button" className="stg-act" onClick={() => setAll(true)}>اعرض {questionsAr(left)} {left === 1 ? 'آخر' : left === 2 ? 'آخرين' : unitAr(left, 'أخرى', 'آخر')}</button>}
        <details className="gx-fold"><summary>عن هذه المجموعة</summary>
          <dl className="stg-dl">
            <div><dt>النسخة</dt><dd><bdi dir="ltr">{set.version}</bdi></dd></div>
            {set.updated_by && set.updated_by !== 'seed' && <div><dt>آخر من عدّلها</dt><dd><bdi dir="ltr">{set.updated_by}</bdi></dd></div>}
          </dl>
          <p className="stg-m">{set.source === 'file' ? 'جدول المجموعة لم يُرحَّل بعد، فلا تعديل ولا اعتماد حتى يُطبَّق ترحيله.' : 'كل تعديل يُسجَّل، ويُسقط نجاح التقييم السابق حتى يُشغَّل من جديد.'}</p>
        </details>
      </section>
    </StagePage>
  );
}
