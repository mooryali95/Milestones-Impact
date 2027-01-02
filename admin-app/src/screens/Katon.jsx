// ════════════════════════════════════════════════════════════════
// بنك «كاتون»: المواضيع، وجملها الست بمفاتيحها ومهام الفرق، وتوزيع الأحكام والمواقف، وجدول النقاط الثلاثي
// ════════════════════════════════════════════════════════════════
// البنك المستورد من ملف الأسس يبدأ مسودة: يراجع الأدمن الجمل ويضبط المفاتيح ثم ينشر. لا يُنشر موضوع
// بأقل من جملتين خاطئتين محوّطتين وصحيحة حازمة (حارس الصياغة)، ولا يُحفظ جدول نقاط ليس قاعدة تسجيل سليمة.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { DIM, L } from '../leaders.js';
import Form from '../Form.jsx';
import { Empty, LoadError, useUI } from '../ui.jsx';
import { Stage, StagePage } from '../Stage.jsx';
import { answersAr, answersOf, CONF_AR, firstTab, GROUPS, katonSay, tabOf } from '../katon-view.js';
import { KATON_KEY_AR, KATON_QUESTION_AR } from '../../../supabase/functions/leaders-api/logic.js';
import KatonTopic from './KatonTopic.jsx';
import KatonPoints from './KatonPoints.jsx';
import '../katon.css';

const NAME = 'بنك «كاتون»';
const STATUS = { draft: 'مسودة', published: 'منشور', archived: 'مؤرشف' };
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

const NONE_AR = { draft: 'لا مسودات. الموضوع الجديد يبدأ هنا حتى يُنشر.', live: 'لا موضوع منشورًا، فلا يرى المشاركون في «كاتون» شيئًا.', off: 'لا موضوعات مؤرشفة.' };

function How() {
  const box = useRef(null);
  useEffect(() => { box.current?.focus(); }, []);
  return <section className="kt-how" id="kt-how" ref={box} tabIndex={-1} aria-label="كيف يعمل"><p>كل موضوع ست جمل تجيب عن الأسئلة الستة (لماذا، ماذا، كيف، ماذا لو، من، متى). يحكم المشارك على كل جملة، صحيحة أو خاطئة، بدرجة ثقة من ثلاث، ويضع وسوم موقفه بلا نقاط، ويُكشف المفتاح بعد إتمامه الموضوع. البنك المستورد من ملف الأسس يبدأ مسودة.</p></section>;
}

export default function KatonBank({ canWrite, programId }) {
  const { toast, confirm } = useUI();
  const [d, setD] = useState(null);
  const [form, setForm] = useState(null);
  const [open, setOpen] = useState(null);
  const [tab, setTab] = useState(null);
  const [how, setHow] = useState(false);
  const fix = useRef(null), panel = useRef(null), saving = useRef(false), asked = useRef(0);
  // رد قراءة سابقة (برنامج تغيّر، أو حفظان متقاربان) لا يكتب فوق رد أحدث منها
  const load = useCallback(async () => { const n = ++asked.current, r = await L('admin.katon', programId ? { program_id: programId } : {}); if (n === asked.current) setD(r); }, [programId]);
  useEffect(() => { load(); }, [load]);
  if (!d) return <Stage low title={NAME} busy say="نقرأ البنك" />;
  if (!d.success) return <><Stage low title={NAME} say="لم تصل بيانات البنك" /><StagePage><LoadError message={d.message} onRetry={load} /></StagePage></>;

  const topics = Array.isArray(d.topics) ? d.topics : null;
  const on = tab || firstTab(topics || []);
  const editTopic = (t = {}) => setForm({
    title: t.id ? `موضوع: ${t.title_ar}` : 'موضوع جديد', fields: topicFields,
    values: { ...t, competencies: lines(t.layers?.competencies), principles: lines(t.layers?.principles), assumptions: lines(t.layers?.assumptions), logic: t.layers?.logic || '', status: t.status || 'draft' },
    onSave: async (v) => {
      const r = await L('admin.katon-topic-save', { row: { ...v, id: t.id } });
      // الموضوع الجديد يبدأ مسودة، والمحرَّر قد تتغير حاله من النموذج: يُفتح تبويبه فيُرى ما حُفظ
      if (r.success) setTab(tabOf(r.row || (t.id ? v : {})));
      return r;
    },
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
      { name: `right${c}`, label: `${CONF_AR[c]} وأصاب`, type: 'number', dir: 'ltr', help: c === 1 ? 'الافتراضي: للصواب 1 ثم 2 ثم 3، وللخطأ 0 ثم \u2066-2\u2069 ثم \u2066-6\u2069. فيكسب «واثق» أكثر حين يكون توقع الصواب فوق 67٪، و«متيقن» فوق 80٪.' : undefined },
      { name: `wrong${c}`, label: `${CONF_AR[c]} وأخطأ`, type: 'number', dir: 'ltr' },
    ]),
    values: Object.fromEntries([1, 2, 3].flatMap((c) => [[`right${c}`, d.points.right?.[c]], [`wrong${c}`, d.points.wrong?.[c]]])),
    onSave: (v) => L('admin.katon-points', { program_id: d.program_id, points: { right: { 1: v.right1, 2: v.right2, 3: v.right3 }, wrong: { 1: v.wrong1, 2: v.wrong2, 3: v.wrong3 } } }),
  });
  const publish = async (t, status) => {
    if (saving.current) return;
    // المؤرشف لا يراه المشاركون، فإعادته مسودة بلا سؤال. والسؤال لمن يُسحب من عندهم
    if (status === 'draft' && t.status === 'published') {
      const n = answersOf(t);
      const about = ['يختفي من «كاتون» عند المشاركين حتى يُنشر من جديد.', ...(n ? [`تبقى إجاباته محفوظة (${answersAr(n)}).`] : [])];
      if (!(await confirm(`إيقاف «${t.title_ar}»؟`, { ok: 'إيقاف', lines: about }))) return;
    }
    saving.current = true;
    const r = await L('admin.katon-topic-save', { row: { id: t.id, title_ar: t.title_ar, dimension: t.dimension, ...t.layers, status } });
    saving.current = false;
    toast(r.success ? STATUS[status] : r.message, !r.success && 'error');
    if (!r.success) return;
    setTab(on);   // ينتقل الموضوع إلى تبويب حاله ويبقى المدير حيث هو، ولو كان آخر ما فيه
    await load();
    setTimeout(() => { if (!document.activeElement || document.activeElement === document.body) panel.current?.focus({ preventScroll: true }); }, 0);
  };
  // موضوع ناقص يرفض الخادم نشره: زره يفتح جمله ويضع التركيز عليها، والنواقص فوقها
  const complete = (t) => { setOpen(t.id); setTimeout(() => { fix.current?.scrollIntoView?.({ block: 'nearest' }); fix.current?.focus({ preventScroll: true }); }, 0); };

  const tabs = GROUPS.map(([key, label, test]) => ({ key, label, n: (topics || []).filter(test).length }));
  const list = (topics || []).filter(GROUPS.find(([key]) => key === on)[2]);
  const add = canWrite && topics && <button type="button" className="stg-go" onClick={() => editTopic()}>موضوع جديد</button>;
  return (
    <>
      <Stage low className="kt-top" title={NAME} say={topics ? katonSay(topics) : 'لم تصل موضوعات البنك'} sub="كل موضوع ست جمل يحكم عليها المشارك بدرجة ثقة." aria="kt" linksClose
        links={<button type="button" aria-expanded={how} aria-controls={how ? 'kt-how' : undefined} onClick={() => setHow(!how)}>كيف يعمل؟</button>}
        act={add} tabs={topics?.length ? tabs : undefined} on={on} onTab={setTab} tabsLabel="موضوعات البنك" />
      <StagePage className="kt" sideLabel="النقاط" side={<KatonPoints d={d} canWrite={canWrite} onEdit={editPoints} />}>
        {how && <How />}
        {!topics ? <LoadError message="لم تصل موضوعات البنك" onRetry={load} />
          : !topics.length ? <Empty title="لا موضوعات بعد" hint="الموضوع جلسة قاعة: جمل يجيب عنها المشاركون ثم يناقشونها. أضف موضوعًا لتفتح به قاعة." />
            : (
              <div id={`kt-panel-${on}`} role="tabpanel" aria-labelledby={`kt-tab-${on}`} ref={panel} tabIndex={-1} className="kt-panel">
                {list.length ? (
                  <>
                    <div className="kt-h" aria-hidden="true"><span>الجمل</span><span>الموضوع</span></div>
                    <ul className={`stg-rows kt-rows${on === 'off' ? ' is-old' : ''}`}>
                      {list.map((t) => <KatonTopic key={t.id} t={t} open={open === t.id} stances={d.stances} canWrite={canWrite} boxRef={fix} onToggle={() => setOpen(open === t.id ? null : t.id)} onEdit={editTopic} onPublish={publish} onComplete={complete} onSent={editSent} />)}
                    </ul>
                  </>
                ) : <p className="stg-m">{NONE_AR[on]}</p>}
              </div>
            )}
      </StagePage>
      {form && <Form {...form} className="dy-form" onClose={(saved) => { setForm(null); if (saved) { toast('تم الحفظ'); load(); } }} />}
    </>
  );
}
