// صفحة قراءة إثبات المستوى للمستشار (/x/l/<مشارك>): المكوّن المشترك نفسه في لوحة الإدارة (shared/ui/ProofReading.jsx) بأفعال الخبير.
// الخادم يرد من ليس مشاركه بـ404، ولا يرسل نتيجة قياسه قبل حفظ القراءة.
// الهاتف: إطار واحد في كل مرة، وحال كل إطار تحت اسمه، ثم زر يفتح التالي. الأطر كلها تبقى مركّبة ويُخفى ما ليس مفتوحًا
// (xp-stage.css: .lpx)، فلا تضيع مسودة إطار بالانتقال إلى غيره ولا بتدوير الجهاز. والحاسوب كما هو
import React, { useCallback, useEffect, useState } from 'react';
import ProofReading from '../../../shared/ui/ProofReading.jsx';
import { firstDim, nextDim, PROOF_AR, proofStep, STEP_AR } from '../../../shared/ui/proof-reading.js';
import { DIM_AR, DIMENSION_SHORT_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { xpCall } from '../api.js';
import { useUnsavedGuard } from '../unsaved.js';
import { usePhone } from '../xp-sheet.js';
import '../calm.css';

const ACTIONS = { read: 'xp.proof-read', talk: 'xp.proof-talk' };
// ما يفعله الخبير بعد القراءة: الحديث وحده، فالاعتراض تحسمه الإدارة
const AFTER = ['talk'];
const FORM = new Set(['read', ...AFTER]);
const tabId = (k) => `lpx-tab-${k}`;

function DimTabs({ dims, on, onPick }) {
  const keys = (e) => {
    const i = dims.findIndex((d) => tabId(d.dimension) === e.target.id);
    const to = { ArrowLeft: i + 1, ArrowRight: i - 1, Home: 0, End: dims.length - 1 }[e.key];
    if (i < 0 || to == null) return;
    e.preventDefault();
    const k = dims[(to + dims.length) % dims.length].dimension;
    onPick(k); document.getElementById(tabId(k))?.focus();
  };
  return (
    <div className="lpx-tabs" role="tablist" aria-label="الأطر" onKeyDown={keys}>
      {dims.map((d) => { const k = d.dimension, sel = k === on; return (
        <button key={k} type="button" role="tab" id={tabId(k)} aria-selected={sel} aria-controls={sel ? 'lpx-panel' : undefined} tabIndex={sel ? 0 : -1} data-step={proofStep(d)} onClick={() => onPick(k)}>
          {DIMENSION_SHORT_AR[k]} <small>{STEP_AR[proofStep(d)] || PROOF_AR.yours}</small>
        </button>
      ); })}
    </div>
  );
}

// onDirty: قراءة بدأت ولم تُحفظ، فتسأل اللوحة قبل مغادرتها أيًا كان الطريق (ExpertPortal: mayLeave)
export default function LevelProofs({ id, onBack, backLabel, onDirty = null }) {
  const phone = usePhone();
  const [dirty, setDirty] = useState(false);
  const [v, setV] = useState(null);
  const [dim, setDim] = useState(null);
  useUnsavedGuard(dirty);
  // إلى اللوحة في اللحظة نفسها، فلا يسبقها زر الجهاز
  const mark = useCallback((on) => { setDirty(on); onDirty?.(on); }, [onDirty]);
  useEffect(() => () => onDirty?.(false), [onDirty]);
  const load = useCallback(async () => {
    const r = await xpCall('xp.proof', { participant_id: id });
    const ok = r?.success && Array.isArray(r.dims);
    // تحديث تعذّر والإجابات أمامه: تبقى كما هي، فلا يضيع ما كُتب
    setV((cur) => (ok ? r : cur));
    if (ok) setDim((d) => (r.dims.some((x) => x.dimension === d) ? d : firstDim(r.dims, null, AFTER)?.dimension || null));
    return r;
  }, [id]);

  const dims = v?.dims || [];
  const now = dims.find((d) => d.dimension === dim);
  const one = phone && !!now;
  const step = now ? proofStep(now) : null;
  const next = one && !FORM.has(step) ? nextDim(dims, dim, AFTER) : null;
  // الحاسوب والهاتف المائل يعرضان الأطر كلها: ما يُكتب فيه هو المفتوح، فلا يختفي حين يعود الهاتف قائمًا
  const track = (e) => { const c = e.target.closest?.('.pfr-card'); const d = c && dims.find((x) => c.dataset.testid === `proof-card-${x.dimension}`); if (d && d.dimension !== dim) setDim(d.dimension); };
  // الزر يختفي بعد الضغط، فينتقل التركيز إلى تبويب الإطار الذي فتحه
  const goNext = () => { setDim(next.dimension); setTimeout(() => document.getElementById(tabId(next.dimension))?.focus(), 0); };
  return (
    <div className={`page wide stack xpf${phone ? ' stp' : ''}`} data-testid="xp-proof-page">
      <button type="button" className="link small" onClick={onBack}>{backLabel}</button>
      <p className="eyebrow">{PROOF_AR.title}</p>
      {one && <header className="lpx-head">
        <h1>{v.participant.full_name}</h1>
        {v.initiative_title && <p>{PROOF_AR.initiative}: <b>{v.initiative_title}</b></p>}
        <p className="lpx-fine">{PROOF_AR.going}</p>
      </header>}
      {one && dims.length > 1 && <DimTabs dims={dims} on={dim} onPick={setDim} />}
      <div className={one ? 'lpx' : undefined} data-now={one ? dim : undefined} onFocus={track} {...(one && dims.length > 1 && { role: 'tabpanel', id: 'lpx-panel', 'aria-labelledby': tabId(dim) })}>
        <ProofReading load={load} call={(kind, body) => xpCall(ACTIONS[kind], body)} role="expert" heading="h1" onDirty={mark} onChanged={setV} />
      </div>
      {one && step !== 'saved' && dims.some((d) => proofStep(d) === 'read') && <p className="lpx-fine">{PROOF_AR.after}</p>}
      {next && <div className="stp-act"><button type="button" className="btn gold" onClick={goNext} data-testid="proof-next">{`افتح ${DIM_AR[next.dimension]}`}</button></div>}
      {one && !next && !FORM.has(step) && <p className="lpx-fine" data-testid="proof-none">{PROOF_AR.nothing}</p>}
    </div>
  );
}
