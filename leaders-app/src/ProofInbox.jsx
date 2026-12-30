// أدلة المستوى التي تنتظر المستشار في «صندوقك» (xp.proofs): قراءة إجابة أو حديث قصير. خارج أعداد الرأس كالقراءة وكبريده اليومي،
// فرحلة المشارك لا تتوقف عليها. لا يظهر القسم إلا وفيه أحد، وتعذّر القراءة العابر سطر وزر لا صمت.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { DIM_AR, EXPERT_DAILY_AR } from '../../supabase/functions/leaders-api/labels.js';
import { PROOF_AR, PROOF_WORK_AR } from '../../shared/ui/proof-reading.js';
import { xpCall } from './api.js';
import { readWithRetry, transientFail, waitAgeAr } from './xp-triage.js';
import { PhoneRow } from './screens/PhoneRow.jsx';
import { usePhone } from './xp-sheet.js';

const days = (iso) => { const t = Date.parse(iso || ''); return Number.isFinite(t) ? Math.max(0, Math.floor((Date.now() - t) / 864e5)) : null; };

// initial: من الطلب المجمّع (preload.proofs) فلا طلب ثانٍ عند فتح اللوحة؛ يُطلب وحده إن أُرجئ أو عند الرجوع إلى الصندوق
export default function ProofInbox({ initial, onOpen, onCount = null, onFail = null }) {
  const [r, setR] = useState(initial ?? null);
  const given = useRef(initial !== undefined);
  const load = useCallback(() => readWithRetry(() => xpCall('xp.proofs')).catch((e) => ({ success: false, code: 'network', message: e.message })).then(setR), []);
  useEffect(() => { if (given.current) given.current = false; else load(); }, [load]);
  const phone = usePhone();
  const items = r?.success ? r.items || [] : [];
  const read = !!r;
  useEffect(() => { if (read) onCount?.(items.length); }, [read, items.length, onCount]);
  // تعذّر عابر: لا يُقال «اكتمل يومك» وما ينتظره لم يُقرأ
  const lost = transientFail(r);
  useEffect(() => { onFail?.(lost); }, [lost]);
  if (!items.length && !lost) return null;
  // التعذّر وإعادة المحاولة لا يُطويان. وعلى الهاتف سطر بعدد من ينتظر، وتفسيره في «ما معنى الأرقام؟»
  const head = !phone || !items.length;
  const section = (
    <section className="card stack" aria-labelledby="xp-proofs" data-testid="xp-proofs">
      {head && <h2 className="as-h3" id="xp-proofs">{PROOF_AR.title}{items.length > 0 && <small className="muted"> · <bdi>{items.length}</bdi></small>}</h2>}
      {!items.length ? <p className="small muted" role="alert">{PROOF_AR.loadFailed} <button type="button" className="link small" onClick={load}>{PROOF_AR.retry}</button></p> : <>
        {!phone && <p className="small muted">{PROOF_AR.going}</p>}
        {items.map((x) => (
          <div key={x.participant.id} className="xpp-torate" data-inbox-key={`proof::${x.participant.id}`}>
            <div className="row between">
              <span><b>{x.participant.full_name}</b> <small className="muted">{[...x.dims.map((d) => `${DIM_AR[d.dimension]}: ${PROOF_WORK_AR[d.work]}`), waitAgeAr(days(x.waiting_since))].filter(Boolean).join(' · ')}</small></span>
              <button type="button" className="btn ghost sm" aria-label={`افتح إثبات ${x.participant.full_name}`} onClick={() => onOpen(x.participant.id)}>افتح</button>
            </div>
          </div>
        ))}
      </>}
    </section>
  );
  return items.length ? <PhoneRow id="proofs" title={PROOF_AR.title} titleId="xp-proofs" value={EXPERT_DAILY_AR.people(items.length)} data-testid="xp-proofs-row">{section}</PhoneRow> : section;
}
