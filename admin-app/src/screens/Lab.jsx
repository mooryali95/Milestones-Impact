// ════════════════════════════════════════════════════════════════
// مختبر القائد: لمن يُفتح، وكيف يؤدي المشاركون فيه (الصورة التي اعتمدها المالك 2026-12-27)
// ════════════════════════════════════════════════════════════════
// المختبر قسم مستقل في تطبيق القادة. تفتحه هنا لجهة كاملة أو لمشارك بعينه،
// للمختبر كله أو لأداة منه، ولمدة مفتوحة أو حتى تاريخ. والأداة "لكل المعتمدين"
// تظهر أيضًا لكل من اعتُمد مستواه في إطارها دون منح.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { L } from '../leaders.js';
import { LoadError } from '../ui.jsx';
import { Stage, StagePage } from '../Stage.jsx';
import { labSay } from '../lab-view.js';
import { HOW_TO_READ_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { GrantForm, GrantList } from './LabGrants.jsx';
import { LabTools, useItemSaves } from './LabTools.jsx';
import LabPreview from './LabPreview.jsx';
import LabCards from './LabCards.jsx';
import '../lab-stage.css';

const NAME = 'مختبر القائد';

function How() {
  const box = useRef(null);
  // على الهاتف يُفتح تحت المشهد كله، فيُنقل إليه من طلبه
  useEffect(() => { box.current?.focus(); }, []);
  return <section className="lx-how" id="lx-how" ref={box} tabIndex={-1} aria-label="كيف يعمل المختبر"><p>{HOW_TO_READ_AR.lab}</p></section>;
}

export default function Lab({ canWrite }) {
  const [data, setData] = useState(null);
  const [how, setHow] = useState(false);
  const [form, setForm] = useState(false);
  const [open, setOpen] = useState(null);   // { id, view }: صفحة أداة، المعاينة أو تحليل البطاقات
  const back = useRef(null), asked = useRef(0);
  // حفظان متقاربان يقرآن مرتين: يُعرض رد آخر قراءة طُلبت، فلا يعيد رد متأخر قيمة قبل الحفظ
  const load = useCallback(async () => { const n = ++asked.current, r = await L('admin.lab'); if (n === asked.current) setData(r); }, []);
  useEffect(() => { load(); }, [load]);
  // هنا لا في القائمة: حفظ بدأ قبل فتح صفحة أداة يكتمل ويُقال حين يعود صاحبه
  const saves = useItemSaves(load);
  // العودة إلى القائمة تعيد التركيز إلى الزر الذي فُتحت منه الصفحة
  useEffect(() => {
    if (open || !back.current) return;
    const btn = [...document.querySelectorAll('[data-lab-open]')].find((b) => b.dataset.labOpen === back.current);
    back.current = null;
    btn?.scrollIntoView?.({ block: 'center' });
    btn?.focus({ preventScroll: true });
  }, [open]);

  if (!data) return <Stage low title={NAME} busy say="نقرأ المختبر" />;
  if (!data.success) return <><Stage low title={NAME} say="لم تصل بيانات المختبر" /><StagePage><LoadError message={data.message} onRetry={load} /></StagePage></>;

  const items = Array.isArray(data.items) ? data.items : null;
  const show = (id, view) => { back.current ??= `${view}:${id}`; setOpen({ id, view }); };
  const tool = open && items?.find((x) => x.id === open.id);
  if (tool) {
    const Page = open.view === 'cards' ? LabCards : LabPreview;
    return <Page key={`${open.view}:${tool.id}`} item={tool} onClose={() => setOpen(null)} onOther={() => show(tool.id, open.view === 'cards' ? 'preview' : 'cards')} />;
  }

  const { say, sub } = labSay(data);
  return (
    <>
      <Stage low className="lx" title={NAME} say={say} sub={sub} linksClose
        links={<button type="button" aria-expanded={how} aria-controls={how ? 'lx-how' : undefined} onClick={() => setHow(!how)}>كيف يعمل المختبر؟</button>}
        act={canWrite && Array.isArray(data.orgs) && <button type="button" className="stg-go" onClick={() => setForm(true)}>افتحه لجهة أو لمشارك</button>} />
      <StagePage className="lx-pg" sideLabel="لمن هو مفتوح" side={<GrantList data={data} reload={load} canWrite={canWrite} />}>
        {how && <How />}
        {items ? <LabTools data={data} items={items} saves={saves} canWrite={canWrite} onOpen={show} /> : <LoadError message="لم تصل أدوات المختبر" onRetry={load} />}
      </StagePage>
      {form && <GrantForm data={data} reload={load} onClose={() => setForm(false)} />}
    </>
  );
}
