// ════════════════════════════════════════════════════════════════
// «إثبات المستوى»: من بدأ رحلته بمستوى مبدئي، وما ينتظر قراءته أو حديثه أو حسم اعتراضه (#/leaders/proofs[/<مشارك>])
// ════════════════════════════════════════════════════════════════
// القراءة عند مستشار الدفعة أولًا، وللإدارة هنا أن تقرأ أو تتحدث أو تحسم في أي وقت. المشهد يقول من ينتظر ومنذ متى وزره يفتح
// الأقدم، والصفوف بأيام انتظارها. قراءة المشارك في ProofPerson.jsx، وخيار البداية في ProofOpening.jsx، والحساب في proofs-view.js
import React, { useCallback, useEffect, useState } from 'react';
import '../level-proofs.css';
import { PROOF_AR } from '../../../shared/ui/proof-reading.js';
import { L } from '../leaders.js';
import { byWait, dimsOf, inTab, ours, PROOF_TABS, sayOf, subOf, TAB_KEYS, waitDays, waitParts } from '../proofs-view.js';
import { readQuery, writeQuery } from '../route.js';
import { Stage, StagePage } from '../Stage.jsx';
import { LoadError, Spinner } from '../ui.jsx';
import ProofOpening from './ProofOpening.jsx';
import ProofPerson from './ProofPerson.jsx';

export { inTab, PROOF_TABS } from '../proofs-view.js';
export { OPENING_AR } from './ProofOpening.jsx';

const VERB = { read: 'اقرأ', talk: 'سجّل الحديث', objection: 'احسم' };
const tabOfQuery = () => { const v = new URLSearchParams(readQuery()).get('view'); return TAB_KEYS.includes(v) ? v : null; };

function Row({ x, tab, canWrite, onOpen }) {
  const wait = ours(tab) && waitParts(waitDays(x)), { main, rest } = dimsOf(x, tab);
  return (
    <li className={ours(tab) ? undefined : 'is-theirs'}>
      {ours(tab) && <p className="stg-v lp-days">{wait && <><span className="sr-only">ينتظر </span>{wait.word ? <span className="lp-word">{wait.word}</span> : <>{wait.n} <small>{wait.unit}</small></>}</>}</p>}
      <p className="stg-n"><button type="button" className="stg-open" onClick={() => onOpen(x.participant.id)}>{x.participant.full_name}</button><small>{x.organization_name || 'بلا جهة'}</small></p>
      <p className="lp-dims">{main}{rest.map((t) => <small key={t}>{t}</small>)}</p>
      <span className="stg-verb" aria-hidden="true">{(canWrite && VERB[tab]) || 'افتح'}</span>
    </li>
  );
}

export default function LevelProofs({ canWrite, personId = null, onOpen, onPerson }) {
  const [d, setD] = useState(null);
  const [tab, setTab] = useState(tabOfQuery);
  const load = useCallback(async () => setD(await L('admin.proofs')), []);
  useEffect(() => { load(); }, [load]);
  const items = d?.success && Array.isArray(d.items) ? d.items : null;
  // بلا اختيار: أول تبويب فيه عمل، فلا تُفتح الشاشة على قائمة فارغة والعمل في التي بجوارها
  const now = tab || TAB_KEYS.find((k) => inTab(items, k).length) || TAB_KEYS[0];
  if (personId) {
    return <ProofPerson key={personId} id={personId} name={items?.find((x) => x.participant?.id === personId)?.participant.full_name} mode={d?.mode} want={items && now}
      canWrite={canWrite} onBack={() => onOpen(null)} onPerson={onPerson} onChanged={load} />;
  }

  const rows = byWait(inTab(items, now));
  const pick = (k) => { setTab(k); writeQuery(`view=${k}`); };
  return (
    <div data-testid="level-proofs">
      <Stage low className="lp-stage" title={PROOF_AR.title} busy={!d}
        say={!d ? 'نقرأ ما ينتظر القراءة' : items ? sayOf(now, rows.length, canWrite) : 'تعذّرت قراءة القائمة'} sub={items && subOf(now, rows, d.mode, { canWrite })}
        act={canWrite && ours(now) && rows.length > 0 && <button type="button" className="stg-go" onClick={() => onOpen(rows[0].participant.id)}>{now === 'read' ? 'اقرأ الأقدم' : 'افتح الأقدم'}</button>}
        tabs={PROOF_TABS.map(([key, label]) => ({ key, label, n: inTab(items, key).length || null }))} on={now} onTab={pick} aria="lp" />
      <StagePage className="lp-pg" sideLabel="خيار البداية" side={<ProofOpening canWrite={canWrite} onSaved={load} />}>
        <div role="tabpanel" id={`lp-panel-${now}`} aria-labelledby={`lp-tab-${now}`}>
          {!d ? <Spinner /> : !items ? <LoadError message={d.success ? 'لم تصل القائمة.' : d.message} onRetry={() => { setD(null); load(); }} />
            : !rows.length ? <p className="stg-m">من بدأ رحلته بمستوى مبدئي يثبت مستواه هنا من عمله.</p> : <>
              {d.capped && <p className="stg-m lp-cap">القائمة طويلة، والمعروض أقدمها. ما بعده يظهر بعد إنجاز ما فيها.</p>}
              <ul className="stg-rows lp-rows">{rows.map((x) => <Row key={x.participant.id} x={x} tab={now} canWrite={canWrite} onOpen={onOpen} />)}</ul>
            </>}
          {d?.capped && !rows.length && <p className="stg-m lp-cap">القائمة طويلة، والمعروض أقدمها. ما بعده يظهر بعد إنجاز ما فيها.</p>}
        </div>
      </StagePage>
    </div>
  );
}
