// ════════════════════════════════════════════════════════════════
// بنك «كاتون»: المواضيع، وجملها الست بمفاتيحها ومهام الفرق، وتوزيع الأحكام والمواقف، وجدول النقاط الثلاثي
// ════════════════════════════════════════════════════════════════
// البنك المستورد من ملف الأسس يبدأ مسودة: يراجع الأدمن الجمل ويضبط المفاتيح ثم ينشر. لا يُنشر موضوع
// بأقل من جملتين خاطئتين محوّطتين وصحيحة حازمة (حارس الصياغة)، ولا يُحفظ جدول نقاط ليس قاعدة تسجيل سليمة.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { DIM, L } from '../leaders.js';
import Form from '../Form.jsx';
import '../katon.css';
import { Empty, LoadError, Spinner, useUI } from '../ui.jsx';
import { KATON_KEY_AR, KATON_QUESTION_AR } from '../../../supabase/functions/leaders-api/logic.js';
import { countAr } from '../../../supabase/functions/leaders-api/labels.js';

const STATUS = { draft: 'مسودة', published: 'منشور', archived: 'مؤرشف' };
const sign = (n) => (n > 0 ? `+${n}` : `${n}`);
const topicFields = [
  { name: 'title_ar', label: 'عنوان الموضوع' },
  { name: 'dimension', label: 'الإطار', type: 'select', options: DIM, empty: 'كل الأطر' },
  { name: 'competencies', label: 'الجدارات (سطر لكل جدارة)', type: 'textarea', rows: 3 },
  { name: 'principles', label: 'المبادئ (من 4 إلى 6، سطر لكل مبدأ)', type: 'textarea', rows: 3 },
  { name: 'assumptions', label: 'الافتراضات (سطر لكل افتراض)', type: 'textarea', rows: 3 },
  { name: 'logic', label: 'المنطق', type: 'textarea', rows: 2 },
  { name: 'status', label: 'الحالة', type: 'select', options: STATUS },
];
const sentFields = [
  { name: 'question', label: 'السؤال الذي تجيب عنه', type: 'select', options: KATON_QUESTION_AR },
  { name: 'text_ar', label: 'نص الجملة', type: 'textarea', rows: 3, help: 'الخاطئة بلا قرائن إطلاق (وحده، فقط، دائمًا…) حتى لا يُستدل على المفتاح من الصياغة؛ واجعل بعض الصحيحة حازمة.' },
  { name: 'key', label: 'المفتاح', type: 'select', options: KATON_KEY_AR, help: 'صحيحة أو خاطئة يُحكم بها بثقة مدرَّجة (أرجّح/واثق/متيقن). جملة الرأي لا تُسجَّل عليها نقاط.' },
  { name: 'explain_ar', label: 'شرح يظهر بعد كشف المفتاح', type: 'textarea', rows: 2 },
  { name: 't_support', label: 'مهمة فريق الدعم' },
  { name: 't_lead', label: 'مهمة فريق القيادة' },
  { name: 't_guide', label: 'مهمة فريق التوجيه' },
  { name: 't_eval', label: 'مهمة فريق التقييم' },
];
const lines = (a) => (a || []).join('\n');
const CONF_AR = { 1: 'أرجّح', 2: 'واثق', 3: 'متيقن' };

// توزيع جملة في سطر: الأحكام بدرجاتها ثم وسوم الموقف
function distLine(d, stances) {
  const parts = [];
  for (const v of ['true', 'false']) {
    const n = (d[`${v}1`] || 0) + (d[`${v}2`] || 0) + (d[`${v}3`] || 0);
    if (n) parts.push(`${v === 'true' ? '✓' : '✕'} ${n} (${[1, 2, 3].map((c) => `${CONF_AR[c]} ${d[`${v}${c}`] || 0}`).join('، ')})`);
  }
  if (d.none) parts.push(`• بلا حكم ${d.none}`);
  for (const s of stances) if (d[s.key]) parts.push(`${s.glyph} ${s.ar} ${d[s.key]}`);
  return parts.join('، ');
}

const GROUPS = [['draft', 'مسودات', (t) => t.status !== 'published' && t.status !== 'archived'], ['live', 'منشورة', (t) => t.status === 'published'], ['off', 'مؤرشفة', (t) => t.status === 'archived']];

export default function KatonBank({ canWrite, programId }) {
  const { toast, confirm } = useUI();
  const [d, setD] = useState(null);
  const [form, setForm] = useState(null);
  const [open, setOpen] = useState(null);
  const fix = useRef(null);
  const load = useCallback(async () => setD(await L('admin.katon', programId ? { program_id: programId } : {})), [programId]);
  useEffect(() => { load(); }, [load]);
  if (!d) return <Spinner />;
  if (!d.success) return <LoadError message={d.message} onRetry={load} />;

  const editTopic = (t = {}) => setForm({
    title: t.id ? `موضوع: ${t.title_ar}` : 'موضوع جديد', fields: topicFields,
    values: { ...t, competencies: lines(t.layers?.competencies), principles: lines(t.layers?.principles), assumptions: lines(t.layers?.assumptions), logic: t.layers?.logic || '', status: t.status || 'draft' },
    onSave: (v) => L('admin.katon-topic-save', { row: { ...v, id: t.id } }),
  });
  const editSent = (topic, s = {}) => setForm({
    title: s.id ? 'تحرير جملة' : `جملة جديدة في «${topic.title_ar}»`, fields: sentFields,
    values: { question: s.question || 'what', text_ar: s.text_ar || '', key: s.key || 'true', explain_ar: s.explain_ar || '',
      t_support: s.tasks?.support || '', t_lead: s.tasks?.lead || '', t_guide: s.tasks?.guide || '', t_eval: s.tasks?.eval || '' },
    onSave: (v) => L('admin.katon-sentence-save', { row: { id: s.id, topic_id: topic.id, question: v.question, text_ar: v.text_ar, key: v.key, explain_ar: v.explain_ar,
      tasks: { support: v.t_support, lead: v.t_lead, guide: v.t_guide, eval: v.t_eval } } }),
    onDelete: s.id ? () => L('admin.katon-sentence-delete', { id: s.id }) : undefined,
  });
  // جدول النقاط الثلاثي لكل برنامج: الصواب والخطأ بدرجة الثقة؛ الخادم يرفض ما ليس قاعدة تسجيل سليمة
  const editPoints = () => setForm({
    title: `جدول نقاط «كاتون»${d.program_name ? `، ${d.program_name}` : ''}`,
    fields: [1, 2, 3].flatMap((c) => [
      { name: `right${c}`, label: `${CONF_AR[c]} وأصاب`, type: 'number', help: c === 1 ? 'الافتراضي Gardner-Medwin: 1/2/3 للصواب و0/−2/−6 للخطأ؛ تقاطعا القيمة المتوقعة عند 67% و80%' : undefined },
      { name: `wrong${c}`, label: `${CONF_AR[c]} وأخطأ`, type: 'number' },
    ]),
    values: Object.fromEntries([1, 2, 3].flatMap((c) => [[`right${c}`, d.points.right[c]], [`wrong${c}`, d.points.wrong[c]]])),
    onSave: (v) => L('admin.katon-points', { program_id: d.program_id, points: { right: { 1: v.right1, 2: v.right2, 3: v.right3 }, wrong: { 1: v.wrong1, 2: v.wrong2, 3: v.wrong3 } } }),
  });
  const publish = async (t, status) => {
    // المؤرشف لا يراه المشاركون، فإعادته مسودة بلا سؤال. والسؤال لمن يُسحب من عندهم
    if (status === 'draft' && t.status === 'published') {
      const n = t.sentences.reduce((a, s) => a + s.answers, 0);
      const lines = ['يختفي من «كاتون» عند المشاركين حتى يُنشر من جديد.', ...(n ? [`تبقى إجاباته محفوظة (${countAr(n, 'إجابة واحدة', 'إجابتان', 'إجابات', 'إجابة')}).`] : [])];
      if (!(await confirm(`إيقاف «${t.title_ar}»؟`, { ok: 'إيقاف', lines }))) return;
    }
    const r = await L('admin.katon-topic-save', { row: { id: t.id, title_ar: t.title_ar, dimension: t.dimension, ...t.layers, status } });
    toast(r.success ? STATUS[status] : r.message, !r.success && 'error'); if (r.success) load();
  };
  // موضوع ناقص يرفض الخادم نشره: زره يفتح جمله ويضع التركيز عليها، والنواقص فوقها
  const complete = (t) => { setOpen(t.id); setTimeout(() => { fix.current?.scrollIntoView?.({ block: 'nearest' }); fix.current?.focus({ preventScroll: true }); }, 0); };
  const th = d.points_check?.thresholds;

  const count = (n, ar) => countAr(n, ...ar);
  const row = (t) => {
    const off = t.status === 'archived', live = t.status === 'published';
    const wrong = t.sentences.filter((s) => s.key === 'false').length, answers = t.sentences.reduce((a, s) => a + s.answers, 0);
    return (
      <li key={t.id} data-topic={t.id}>
        <div>
          <p className="dy-n">{t.title_ar}</p>
          <p className="dy-s">{[count(t.sentences.length, ['جملة واحدة', 'جملتان', 'جمل', 'جملة']), wrong ? `${wrong} منها خاطئة` : 'بلا جملة خاطئة', answers > 0 && count(answers, ['إجابة واحدة', 'إجابتان', 'إجابات', 'إجابة']), t.source?.replace(/-(?=\d)/g, '-\u2060')].filter(Boolean).join('، ')}</p>
          {t.issues?.length > 0 && <ul className="kt-issues">{t.issues.map((i) => <li key={i}>{i}</li>)}</ul>}
        </div>
        <div className="dy-a">
          <button type="button" className="stg-act quiet" onClick={() => setOpen(open === t.id ? null : t.id)} aria-expanded={open === t.id}>{open === t.id ? 'إخفاء الجمل' : 'الجمل'}</button>
          {canWrite && <button type="button" className="stg-act quiet" onClick={() => editTopic(t)}>تحرير</button>}
          {canWrite && live && <button type="button" className="stg-act quiet" onClick={() => publish(t, 'draft')}>إيقاف</button>}
          {canWrite && !live && (t.issues?.length
            ? <button type="button" className={`stg-act${off ? ' quiet' : ''}`} onClick={() => complete(t)}>أكمل الجمل</button>
            : <button type="button" className={`stg-act${off ? ' quiet' : ''}`} onClick={() => publish(t, 'published')}>نشر</button>)}
          {canWrite && off && <button type="button" className="stg-act" onClick={() => publish(t, 'draft')}>أعده مسودة</button>}
        </div>
        {open === t.id && (
          <ol className="la-reqs dy-full" ref={fix} tabIndex={-1} aria-label={`جمل «${t.title_ar}»`}>
            {t.sentences.map((s) => (
              <li key={s.id}>
                <p className="dy-s">{KATON_QUESTION_AR[s.question]}<span className={s.key === 'false' ? 'is-false' : s.key === 'true' ? 'is-true' : undefined}>{KATON_KEY_AR[s.key]}</span></p>
                <div><p className="dy-w">{s.text_ar}</p>{s.answers > 0 && <p className="dy-s">{distLine(s.distribution, d.stances)}</p>}</div>
                {canWrite && <button type="button" className="stg-act quiet" aria-label={`تحرير الجملة: ${s.text_ar}`} onClick={() => editSent(t, s)}>تحرير</button>}
              </li>
            ))}
            {canWrite && <li><button type="button" className="stg-act" onClick={() => editSent(t)}>+ جملة</button></li>}
          </ol>
        )}
      </li>
    );
  };

  return (
    <div className="dy kt">
      <div className="kt-top">
        <div>
          <p>كل موضوع ست جمل يحكم عليها المشارك بدرجة ثقة.</p>
          <details><summary>كيف يعمل؟</summary><p>كل موضوع ست جمل تجيب عن الأسئلة الستة (لماذا، ماذا، كيف، ماذا لو، من، متى). يحكم المشارك على كل جملة، صحيحة أو خاطئة، بدرجة ثقة من ثلاث، ويضع وسوم موقفه بلا نقاط، ويُكشف المفتاح بعد إتمامه الموضوع. البنك المستورد من ملف الأسس يبدأ مسودة.</p></details>
        </div>
        {canWrite && d.topics.length > 0 && <button type="button" className="dy-gold" onClick={() => editTopic()}>موضوع جديد</button>}
      </div>
      {!d.topics.length && <Empty title="لا موضوعات بعد" hint="الموضوع جلسة قاعة: جمل يجيب عنها المشاركون ثم يناقشونها. أضف موضوعًا لتفتح به قاعة.">{canWrite && <button className="dy-gold" type="button" onClick={() => editTopic()}>موضوع جديد</button>}</Empty>}
      {GROUPS.map(([key, title, test]) => {
        const list = d.topics.filter(test);
        return list.length > 0 && (
          <section key={key} aria-labelledby={`kt-${key}`} className={`kt-${key}`}>
            <h2 className="dy-h" id={`kt-${key}`}>{title} <b>{list.length}</b></h2>
            <ul className="dy-list" role="list">{list.map(row)}</ul>
          </section>
        );
      })}
      <section aria-labelledby="kt-points">
        <h2 className="dy-h" id="kt-points">النقاط{d.program_name && <small>{d.program_name}</small>}{canWrite && d.program_id && <button type="button" className="stg-act" onClick={editPoints}>تعديل النقاط</button>}</h2>
        {d.points_check && !d.points_check.ok && <p className="kt-bad" role="alert">جدول النقاط ليس قاعدة تسجيل سليمة</p>}
        <dl className="kt-points">{[1, 2, 3].map((c) => <div key={c}><dt>{CONF_AR[c]}</dt><dd><bdi dir="ltr">{sign(d.points.right[c])}</bdi> <small>للصواب</small></dd><dd><bdi dir="ltr">{sign(d.points.wrong[c])}</bdi> <small>للخطأ</small></dd></div>)}</dl>
        {th && <p className="dy-s">يربح الصدق فوق {Math.round(th.c1_c2 * 100)}% و{Math.round(th.c2_c3 * 100)}%</p>}
      </section>
      {form && <Form {...form} className="dy-form" onClose={(saved) => { setForm(null); if (saved) { toast('تم الحفظ'); load(); } }} />}
    </div>
  );
}
