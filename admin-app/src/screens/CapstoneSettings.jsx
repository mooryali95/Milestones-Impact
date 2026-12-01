// شاشة «وثيقة المبادرة» للبرنامج (تصور الوثيقة الموحد 4.6، م5): حد الجاهزية، وجولات التحسين، واشتراط الراعي، والفحوص المانعة،
// والتعديل بعد الإرسال والاعتماد (تصور تعديل الوثيقة، المرحلة 5)
// من قائمة مسموحة، ومهلة إعادة الإرسال بعد انتهاء الدفعة، ومعاينة الوقت بالمستويات الثلاثة. الافتراض والتنظيف من capstone.js وحده
// (capstoneConfig)، والمهلة من إعداد التقييم النهائي (final_eval) فلا تُكتب في مكانين. يصل الدفعات بعد حفظ نسخة للبرنامج
import React, { useEffect, useState } from 'react';
import { L, withRunningReason } from '../leaders.js';
import { Spinner, useEscape, useGuardedClose, useUI } from '../ui.jsx';
import { capstoneConfig, capstoneSettingsDiff } from '../../../supabase/functions/leaders-api/capstone.js';
import { LEVELS } from '../../../supabase/functions/leaders-api/labels.js';
import { INITIATIVE_TYPES, INITIATIVE_TYPE_OTHER } from '../../../supabase/functions/leaders-api/initiative-type.js';

const levelAr = (k) => LEVELS.find((l) => l.key === k)?.title || k;

const EDITS_AR = { revision_request: 'الفصول الختامية، واقتراح تحديث لفصول الوثيقة بسبب يقرره المستشار', closing_only: 'الفصول الختامية وحدها', off: 'لا شيء، وتبقى الوثيقة المعتمدة كما هي' };

const SCOPE_AR = { project: 'مشروع', program: 'برنامج', portfolio: 'محفظة' };
const EDITS_SHORT = { revision_request: 'تحديث بعد الاعتماد بطلب', closing_only: 'الختامية وحدها بعد الاعتماد', off: 'لا تعديل بعد الاعتماد' };

// ملخص ما يختلف عن الافتراض: من capstoneSettingsDiff وحده (ما يُحفظ فعلًا)، فلا يُحسب الفرق في مكانين
function customChips(c) {
  const x = capstoneSettingsDiff(c);
  const out = [];
  if ('ready_min' in x) out.push(`جاهزية ${x.ready_min}٪`);
  if ('max_revisions' in x) out.push(`جولات التحسين: ${x.max_revisions}`);
  if ('sponsor_required' in x) out.push(x.sponsor_required ? 'الراعي مشترط' : 'الراعي اختياري');
  if ('withdraw_before_review' in x) out.push(x.withdraw_before_review ? 'السحب قبل المراجعة متاح' : 'السحب قبل المراجعة مغلق');
  if ('post_approval_edits' in x) out.push(EDITS_SHORT[x.post_approval_edits]);
  if ('max_post_approval_revisions' in x) out.push(`تحديثات بعد الاعتماد: ${x.max_post_approval_revisions}`);
  if ('initiative_types' in x) out.push(`أنواع المبادرة: ${x.initiative_types.length}`);
  if ('blocking' in x) out.push(`فحوص مانعة: ${x.blocking.length}`);
  return out;
}

// صف إعداد: التسمية ووصفها في جهة، والتحكم في الجهة الأخرى على السطر نفسه
function Row({ label, hint, children, check = false }) {
  return (
    <label className={`sd-row${check ? ' sd-check' : ''}`}>
      {check && children}
      <span className="sd-lbl"><b>{label}</b>{hint && <small>{hint}</small>}</span>
      {!check && children}
    </label>
  );
}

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
  const chips = customChips(c);
  return (
    <div className="mid-ov" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="la-form mi-form sd-dialog" role="dialog" aria-modal="true" aria-label="وثيقة المبادرة">
        <header className="sd-head">
          <div className="sd-title">
            <small className="sd-eyebrow">إعداد البرنامج</small>
            <h3>وثيقة المبادرة: «{program.name}»</h3>
          </div>
          {dirty && <span className="la-chip warn sd-dirty" role="status">تعديلات غير محفوظة</span>}
        </header>
        <div className="sd-body">
          <p className="la-muted sd-intro">بلا تخصيص يأخذ البرنامج الافتراض: جاهزية {d.defaults.ready_min}%، وتحسين واحد، والراعي اختياري، والفحوص الأربعة مانعة، والسحب قبل المراجعة متاح، وتحديث واحد لفصول الوثيقة بعد اعتمادها. التعديل يصل الدفعات بعد حفظ نسخة للبرنامج.</p>
          <div className="sd-chips" role="group" aria-label="ما يختلف عن الافتراض">
            {chips.length ? chips.map((x) => <span key={x} className="la-chip">{x}</span>) : <span className="la-chip ok">على الافتراض كاملًا</span>}
          </div>
          <fieldset className="sd-fields" disabled={!canWrite || busy}>
            <section className="sd-sec" aria-labelledby="sd-h-send">
              <h4 id="sd-h-send">الإرسال والتحسين</h4>
              <p className="sd-help">متى يُرسل المشارك وثيقته، وكم مرة يحسّنها بعد ملاحظات المستشار.</p>
              <Row label="أقل جاهزية للإرسال (٪)" hint="من 50 إلى 100"><input className="sd-num" type="number" min="50" max="100" value={c.ready_min} onChange={(e) => setC({ ...c, ready_min: e.target.value })} /></Row>
              <Row label="جولات التحسين بعد ملاحظات المستشار" hint="من 0 إلى 5"><input className="sd-num" type="number" min="0" max="5" value={c.max_revisions} onChange={(e) => setC({ ...c, max_revisions: e.target.value })} /></Row>
              <Row check label="يشترط راعيًا للمبادرة قبل الإرسال" hint="بريد الراعي في البطاقة"><input type="checkbox" className="sd-switch" role="switch" checked={!!c.sponsor_required} onChange={(e) => setC({ ...c, sponsor_required: e.target.checked })} /></Row>
            </section>
            <section className="sd-sec" aria-labelledby="sd-h-edit">
              <h4 id="sd-h-edit">التعديل بعد الإرسال والاعتماد</h4>
              <p className="sd-help">ما يبقى مفتوحًا للمشارك بعد أن يرسل وثيقته أو تُعتمد.</p>
              <Row check label="يسحب المشارك تقديمه للتعديل" hint="ما لم تبدأ مراجعته"><input type="checkbox" className="sd-switch" role="switch" checked={!!c.withdraw_before_review} onChange={(e) => setC({ ...c, withdraw_before_review: e.target.checked })} /></Row>
              <Row label="ما يُفتح بعد الاعتماد">
                <select className="sd-sel" value={c.post_approval_edits} onChange={(e) => setC({ ...c, post_approval_edits: e.target.value })}>
                  {Object.entries(EDITS_AR).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select></Row>
              {c.post_approval_edits === 'revision_request' && <Row label="تحديثات فصول الوثيقة المقبولة بعد الاعتماد" hint="من 0 إلى 5"><input className="sd-num" type="number" min="0" max="5" value={c.max_post_approval_revisions} onChange={(e) => setC({ ...c, max_post_approval_revisions: e.target.value })} /></Row>}
              <Row label="مهلة إعادة الإرسال بعد انتهاء الدفعة (أيام)" hint="من إعداد التقييم النهائي، من 0 إلى 180"><input className="sd-num" type="number" min="0" max="180" value={grace} onChange={(e) => setGrace(e.target.value)} /></Row>
            </section>
            {/* نوع المبادرة (م6): يغيّر الأمثلة وحدها للتأسيسي، لا المطلوب ولا الفحوص ولا الدرجة */}
            <section className="sd-sec" aria-labelledby="sd-h-types">
              <h4 id="sd-h-types">أنواع المبادرة المتاحة</h4>
              <p className="sd-help">يختار المشارك التأسيسي نوع مبادرته فتقترب الأمثلة منها، ولا يتغير المطلوب ولا الفحوص ولا الدرجة. «{INITIATIVE_TYPE_OTHER}» متاح دائمًا ويرى صاحبه الأمثلة العامة.</p>
              <div className="sd-grid">
                {INITIATIVE_TYPES.map((t) => (
                  <Row key={t.key} check label={t.label}><input type="checkbox" checked={types.includes(t.key)} onChange={() => toggleType(t.key)} /></Row>
                ))}
              </div>
            </section>
            <section className="sd-sec" aria-labelledby="sd-h-block">
              <h4 id="sd-h-block">الفحوص المانعة</h4>
              <p className="sd-help">المانع لا يُرسل معه. يبقى تنبيهًا لمن مستواه تأسيسي في إطار فصله.</p>
              {Object.entries(d.blockable).map(([k, l]) => (
                <Row key={k} check label={l}><input type="checkbox" checked={c.blocking.includes(k)} onChange={() => toggle(k)} /></Row>
              ))}
            </section>
          </fieldset>
          <section className="sd-sec" aria-labelledby="sd-h-time">
            <h4 id="sd-h-time">الوقت المحسوب للتقديم الأول</h4>
            <div className="sd-table">
              <table className="la-table"><thead><tr><th scope="col">المستوى</th>{Object.values(SCOPE_AR).map((x) => <th key={x} scope="col">{x}</th>)}<th scope="col">المستهدف</th></tr></thead>
                <tbody>{d.preview.map((p) => (
                  <tr key={p.level}><th scope="row">{levelAr(p.level)}</th>{Object.keys(SCOPE_AR).map((s) => <td key={s}>{p.minutes[s]} د</td>)}
                    <td>{p.target} د{p.over && <small className="la-err"> يتجاوز بأكثر من 20%</small>}</td></tr>
                ))}</tbody></table>
            </div>
          </section>
        </div>
        <footer className="sd-foot">
          {canWrite && <button className="btn-sm primary" disabled={busy || !dirty} onClick={save}>{busy ? 'لحظة…' : 'حفظ'}</button>}
          <button className="btn-sm ghost" onClick={close}>إغلاق</button>
        </footer>
      </div>
    </div>
  );
}
