// شاشة «وثيقة المبادرة» للبرنامج (تصور الوثيقة الموحد 4.6، م5): حد الجاهزية، وجولات التحسين، واشتراط الراعي، والفحوص المانعة،
// والتعديل بعد الإرسال والاعتماد (تصور تعديل الوثيقة، المرحلة 5)
// من قائمة مسموحة، ومهلة إعادة الإرسال بعد انتهاء الدفعة، ومعاينة الوقت بالمستويات الثلاثة. الافتراض والتنظيف من capstone.js وحده
// (capstoneConfig)، والمهلة من إعداد التقييم النهائي (final_eval) فلا تُكتب في مكانين. يصل الدفعات بعد حفظ نسخة للبرنامج
import React, { useEffect, useState } from 'react';
import { L, withRunningReason } from '../leaders.js';
import { Spinner, useEscape, useGuardedClose, useUI } from '../ui.jsx';
import { capstoneConfig } from '../../../supabase/functions/leaders-api/capstone.js';
import { LEVELS } from '../../../supabase/functions/leaders-api/labels.js';
import { INITIATIVE_TYPES, INITIATIVE_TYPE_OTHER } from '../../../supabase/functions/leaders-api/initiative-type.js';

const levelAr = (k) => LEVELS.find((l) => l.key === k)?.title || k;

const EDITS_AR = { revision_request: 'الفصول الختامية، واقتراح تحديث لفصول الوثيقة بسبب يقرره المستشار', closing_only: 'الفصول الختامية وحدها', off: 'لا شيء، وتبقى الوثيقة المعتمدة كما هي' };

const SCOPE_AR = { project: 'مشروع', program: 'برنامج', portfolio: 'محفظة' };

export default function CapstoneSettings({ program, canWrite = true, onClose }) {
  const { toast, prompt } = useUI();
  const [d, setD] = useState(null);
  const [c, setC] = useState(null);
  const [grace, setGrace] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    L('admin.capstone-settings', { program_id: program.id }).then((r) => {
      if (!r.success) { toast(r.message); onClose(false); return; }
      setD(r); setC(r.settings); setGrace(String(r.grace_days));
    });
  }, [program.id]);
  const dirty = !!d && (JSON.stringify(capstoneConfig(c)) !== JSON.stringify(d.settings) || String(grace) !== String(d.grace_days));
  const close = useGuardedClose(dirty, () => onClose(false));
  useEscape(close);
  if (!d || !c) return <div className="mid-ov"><div className="la-form mi-form" role="dialog" aria-modal="true" aria-label="وثيقة المبادرة"><Spinner /></div></div>;
  const save = async () => {
    setBusy(true);
    const r = await withRunningReason((extra) => L('admin.capstone-settings-save', { program_id: program.id, settings: capstoneConfig(c), grace_days: grace, ...extra }), prompt);
    setBusy(false);
    if (r.cancelled) return;
    if (!r.success) return toast(r.message);
    toast('حُفظ إعداد الوثيقة. يصل دفعات البرنامج بعد حفظ نسخة له');
    onClose(true);
  };
  const types = c.initiative_types || [];
  const toggleType = (k) => setC({ ...c, initiative_types: types.includes(k) ? types.filter((x) => x !== k) : [...types, k] });
  const toggle = (k) => setC({ ...c, blocking: c.blocking.includes(k) ? c.blocking.filter((x) => x !== k) : [...c.blocking, k] });
  return (
    <div className="mid-ov" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="la-form mi-form" role="dialog" aria-modal="true" aria-label="وثيقة المبادرة">
        <h3>وثيقة المبادرة: «{program.name}»</h3>
        <p className="la-muted">بلا تخصيص يأخذ البرنامج الافتراض: جاهزية {d.defaults.ready_min}%، وتحسين واحد، والراعي اختياري، والفحوص الأربعة مانعة، والسحب قبل المراجعة متاح، وتحديث واحد لفصول الوثيقة بعد اعتمادها. التعديل يصل الدفعات بعد حفظ نسخة للبرنامج.</p>
        <fieldset disabled={!canWrite || busy}>
          <label className="field"><span>أقل جاهزية للإرسال (٪)</span><input type="number" min="50" max="100" value={c.ready_min} onChange={(e) => setC({ ...c, ready_min: e.target.value })} /></label>
          <label className="field"><span>جولات التحسين بعد ملاحظات المستشار</span><input type="number" min="0" max="5" value={c.max_revisions} onChange={(e) => setC({ ...c, max_revisions: e.target.value })} /></label>
          <label className="field"><span><input type="checkbox" checked={!!c.sponsor_required} onChange={(e) => setC({ ...c, sponsor_required: e.target.checked })} /> يشترط راعيًا للمبادرة (بريده في البطاقة) قبل الإرسال</span></label>
          <h4>التعديل بعد الإرسال والاعتماد</h4>
          <label className="field"><span><input type="checkbox" checked={!!c.withdraw_before_review} onChange={(e) => setC({ ...c, withdraw_before_review: e.target.checked })} /> يسحب المشارك تقديمه للتعديل ما لم تبدأ مراجعته</span></label>
          <label className="field"><span>ما يُفتح بعد الاعتماد</span>
            <select value={c.post_approval_edits} onChange={(e) => setC({ ...c, post_approval_edits: e.target.value })}>
              {Object.entries(EDITS_AR).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select></label>
          {c.post_approval_edits === 'revision_request' && <label className="field"><span>تحديثات فصول الوثيقة المقبولة بعد الاعتماد</span><input type="number" min="0" max="5" value={c.max_post_approval_revisions} onChange={(e) => setC({ ...c, max_post_approval_revisions: e.target.value })} /></label>}
          <label className="field"><span>مهلة إعادة الإرسال بعد انتهاء الدفعة (أيام، من إعداد التقييم النهائي)</span><input type="number" min="0" max="180" value={grace} onChange={(e) => setGrace(e.target.value)} /></label>
          {/* نوع المبادرة (م6): يغيّر الأمثلة وحدها للتأسيسي، لا المطلوب ولا الفحوص ولا الدرجة */}
          <h4>أنواع المبادرة المتاحة</h4>
          <p className="la-muted">يختار المشارك التأسيسي نوع مبادرته فتقترب الأمثلة منها، ولا يتغير المطلوب ولا الفحوص ولا الدرجة. «{INITIATIVE_TYPE_OTHER}» متاح دائمًا ويرى صاحبه الأمثلة العامة.</p>
          {INITIATIVE_TYPES.map((t) => (
            <label key={t.key} className="field"><span><input type="checkbox" checked={types.includes(t.key)} onChange={() => toggleType(t.key)} /> {t.label}</span></label>
          ))}
          <h4>الفحوص المانعة</h4>
          <p className="la-muted">المانع لا يُرسل معه. يبقى تنبيهًا لمن مستواه تأسيسي في إطار فصله.</p>
          {Object.entries(d.blockable).map(([k, l]) => (
            <label key={k} className="field"><span><input type="checkbox" checked={c.blocking.includes(k)} onChange={() => toggle(k)} /> {l}</span></label>
          ))}
        </fieldset>
        <h4>الوقت المحسوب للتقديم الأول</h4>
        <table className="la-table"><thead><tr><th>المستوى</th>{Object.values(SCOPE_AR).map((x) => <th key={x}>{x}</th>)}<th>المستهدف</th></tr></thead>
          <tbody>{d.preview.map((p) => (
            <tr key={p.level}><td>{levelAr(p.level)}</td>{Object.keys(SCOPE_AR).map((s) => <td key={s}>{p.minutes[s]} د</td>)}
              <td>{p.target} د{p.over && <small className="la-err"> يتجاوز بأكثر من 20%</small>}</td></tr>
          ))}</tbody></table>
        <div className="la-row">{canWrite && <button className="btn-sm primary" disabled={busy || !dirty} onClick={save}>حفظ</button>}<button className="btn-sm ghost" onClick={close}>إغلاق</button></div>
      </div>
    </div>
  );
}
