// قراءة إثبات مشارك واحد في لوحة الإدارة (#/leaders/proofs/<مشارك>): الاسم والمبادرة والأطر في المشهد، وتحته إطار واحد
// لوح القراءة نفسه في بوابة الخبير (shared/ui/ProofReading.jsx) بلا تغيير، وشكله هنا أنماط محصورة في .lp-read. والأطر كلها
// تبقى مركّبة ويُخفى ما ليس مفتوحًا، فلا تضيع مسودة إطار بالانتقال إلى غيره
import React, { useCallback, useState } from 'react';
import ProofReading from '../../../shared/ui/ProofReading.jsx';
import { PROOF_AR, proofStep } from '../../../shared/ui/proof-reading.js';
import { DIM, L } from '../leaders.js';
import { firstDim, nextDim, STEP_AR } from '../proofs-view.js';
import { Stage, StagePage } from '../Stage.jsx';
import { useUnsavedGuard } from '../ui.jsx';

const ACTIONS = { read: 'admin.proof-read', talk: 'admin.proof-talk', start: 'admin.proof-start', objection: 'admin.proof-objection' };
const FORM = new Set(['read', 'talk', 'objection']);

/** name وmode من القائمة إن سبقت قراءتها، وwant: ما فُتح لأجله (تبويب القائمة)، فيُفتح إطاره لا أول إطار */
export default function ProofPerson({ id, name = '', mode = null, want = null, canWrite, onBack, onPerson, onChanged }) {
  const [dirty, setDirty] = useState(false);
  const [v, setV] = useState(null);
  const [dim, setDim] = useState(null);
  const [first] = useState(want);
  // الشاشة برابطها، فلا قيد رجوع إضافي (back: false). المغادرة بزرّيها تسأل عن قراءة لم تُحفظ
  const back = useUnsavedGuard(dirty, onBack, { back: false });
  const toFile = useUnsavedGuard(dirty, () => onPerson(id), { back: false });
  const load = useCallback(async () => {
    const r = await L('admin.proof', { participant_id: id });
    // رد ناقص يُقال خطأ يُعاد، فلوح القراءة يفترض الاسم والأطر
    const ok = r?.success && Array.isArray(r.dims) && r.participant;
    // تحديث تعذّر لا يمسح ما وصل قبله: الأطر وما كُتب فيها يبقيان، والسبب بجوار زر التحديث (ProofReading)
    setV((was) => (ok ? r : was?.success ? was : { success: false }));
    if (ok) setDim((d) => d || firstDim(r.dims, first)?.dimension || null);
    return r?.success && !ok ? { success: false, message: 'لم تصل إجاباته كاملة.' } : r;
  }, [id, first]);
  const changed = (r) => { setV(r); onChanged(); };

  const dims = v?.success ? v.dims : [];
  const now = dims.find((d) => d.dimension === dim);
  const step = now ? proofStep(now) : null;
  const next = now && !FORM.has(step) ? nextDim(dims, dim) : null;
  // الزر يختفي بعد الضغط، فينتقل التركيز إلى تبويب الإطار الذي فتحه
  const goNext = () => { setDim(next.dimension); setTimeout(() => document.getElementById(`lp-dim-tab-${next.dimension}`)?.focus(), 0); };
  const who = v?.success ? v.participant.full_name : name;
  const reading = dims.some((d) => proofStep(d) === 'read');
  return (
    <>
      <Stage low className="lp-stage" title={PROOF_AR.title} back={{ label: PROOF_AR.title, onClick: back }} busy={canWrite && !v && !who}
        links={<button type="button" onClick={toFile}>ملف المشارك</button>}
        say={who || <>{v ? 'تعذّرت قراءة الإثبات' : canWrite ? 'نقرأ إجاباته' : PROOF_AR.title}</>}
        sub={v?.initiative_title && `مبادرة «${v.initiative_title}»`}
        act={next && <button type="button" className="stg-go" onClick={goNext}>{`افتح ${DIM[next.dimension]}`}</button>}
        tabs={now ? dims.map((d) => ({ key: d.dimension, label: DIM[d.dimension], n: STEP_AR[proofStep(d)] })) : undefined} on={dim} onTab={setDim} tabsLabel="الأطر" aria="lp-dim" />
      <StagePage className="lp-pg">
        {!canWrite ? <p className="stg-m" role="note">قراءة الإثبات لمن له صلاحية الكتابة.</p> : (
          <div className="lp-read" data-now={dim} data-step={step} {...(now && { role: 'tabpanel', id: `lp-dim-panel-${dim}`, 'aria-labelledby': `lp-dim-tab-${dim}` })}>
            <ProofReading load={load} role="admin" onDirty={setDirty} onChanged={changed}
              call={(kind, body) => L(ACTIONS[kind], kind === 'start' ? { participant_id: id, ...body } : body)} />
            {now && (reading || mode === 'provisional') && <p className="stg-note">{reading && 'تظهر نتيجة قياسه بعد قراءة الأطر كلها. '}{mode === 'provisional' && PROOF_AR.going}</p>}
          </div>
        )}
      </StagePage>
    </>
  );
}
