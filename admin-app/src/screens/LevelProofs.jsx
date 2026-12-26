// ════════════════════════════════════════════════════════════════
// «إثبات المستوى»: من بدأ رحلته بمستوى مبدئي، وما ينتظر قراءته أو حديثه أو حسم اعتراضه (#/leaders/proofs[/<مشارك>])
// ════════════════════════════════════════════════════════════════
// القراءة عند مستشار الدفعة أولًا، وللإدارة هنا أن تقرأ أو تتحدث أو تحسم في أي وقت. لوح القراءة هو نفسه في بوابة الخبير
// (shared/ui/ProofReading.jsx)، ويزيد هنا إقرار «لم أطّلع على نتيجة قياسه» قبل القراءة. لا أحد يتوقف لأن مستواه لم يثبت.
import React, { useCallback, useEffect, useState } from 'react';
import '../level-proofs.css';
import ProofReading from '../../../shared/ui/ProofReading.jsx';
import { PROOF_AR, PROOF_WORK_AR, PROOF_WORK_TONE, proofPeopleAr } from '../../../shared/ui/proof-reading.js';
import { date, DIM, L } from '../leaders.js';
import { readQuery, writeQuery } from '../route.js';
import { Empty, LoadError, Spinner, useUI, useUnsavedGuard } from '../ui.jsx';

/** تبويبات القائمة: مفتاح كل منها هو ما ينتظره الإطار (work من الخادم) */
export const PROOF_TABS = Object.freeze([['read', 'ينتظر قراءة'], ['talk', 'ينتظر حديثًا'], ['objection', 'اعتراضات'], ['waiting_offer', 'ينتظر رده على العرض'], ['waiting_answer', 'لم يجب بعد']]);
const EMPTY_AR = { read: 'لا إجابة تنتظر قراءة', talk: 'لا أحد ينتظر حديثًا', objection: 'لا اعتراض ينتظر حسمًا', waiting_offer: 'لا عرض ينتظر ردًا', waiting_answer: 'أجاب الجميع' };
const TAB_KEYS = PROOF_TABS.map(([k]) => k);
export const inTab = (items, tab) => (items || []).filter((x) => x.dims.some((d) => d.work === tab));
const ACTIONS = { read: 'admin.proof-read', talk: 'admin.proof-talk', start: 'admin.proof-start', objection: 'admin.proof-objection' };

// مفتاح البداية: يحكم من يسلّم قياسه بعد الحفظ وحده، فلا يمس رحلة قائمة
export const OPENING_AR = Object.freeze({
  title: 'كيف تبدأ الرحلة',
  approval: ['بعد اعتماد المستوى', 'يسلّم قياسه، ثم ينتظر اعتمادكم فتبدأ رحلته.'],
  provisional: ['فورًا بمستوى مبدئي', 'يسلّم قياسه فتبدأ رحلته، ويثبت مستواه من إجاباته عن مبادرته.'],
  who: { approval: 'يسري على من يسلّم قياسه من الآن في كل الدفعات، فينتظر اعتمادكم قبل أن تبدأ رحلته. من بدأ بمستوى مبدئي يكمل كما هو.',
    provisional: 'يسري على من يسلّم قياسه من الآن في كل الدفعات، فتبدأ رحلته في الحال. من سلّم قبل ذلك وينتظر الاعتماد يبقى كما هو.' },
  notReady: 'البداية بمستوى مبدئي غير متاحة بعد: ينقصها تحديث لقاعدة البيانات.',
});
function OpeningSwitch({ canWrite, onSaved }) {
  const { toast, confirm } = useUI();
  const [d, setD] = useState(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => setD(await L('admin.level-opening')), []);
  useEffect(() => { load(); }, [load]);
  const pick = async (mode) => {
    if (busy || mode === d.mode || !(await confirm(`${OPENING_AR.title}: ${OPENING_AR[mode][0]}؟ ${OPENING_AR.who[mode]}`, { ok: 'غيّرها' }))) return;
    setBusy(true);
    const r = await L('admin.level-opening-save', { mode });
    setBusy(false);
    toast(r.success ? 'حُفظ' : r.message, !r.success && 'error');
    if (r.success) { load(); onSaved(); }
  };
  return (
    <section className="la-card" aria-labelledby="lp-mode-h" data-testid="opening-switch">
      <h3 id="lp-mode-h">{OPENING_AR.title}</h3>
      {!d ? <Spinner /> : !d.success ? <LoadError message={d.message} onRetry={load} /> : <>
        <fieldset className="lp-mode" disabled={!canWrite || busy} aria-labelledby="lp-mode-h">
          {['approval', 'provisional'].map((m) => (
            <label key={m}>
              <input type="radio" name="lp-mode" value={m} checked={d.mode === m} disabled={m === 'provisional' && !d.ready && d.mode !== m} onChange={() => pick(m)} />
              <span><b>{OPENING_AR[m][0]}</b><small>{OPENING_AR[m][1]}</small></span>
            </label>
          ))}
        </fieldset>
        {!d.ready && <p className="la-muted">{OPENING_AR.notReady}</p>}
        {d.updated_at && <p className="la-muted">آخر تغيير {date(d.updated_at)}</p>}
      </>}
    </section>
  );
}

function Person({ id, canWrite, onBack, onPerson, onChanged }) {
  const [dirty, setDirty] = useState(false);
  // الشاشة برابطها، فلا قيد رجوع إضافي (back: false). المغادرة بزرّيها تسأل عن قراءة لم تُحفظ
  const back = useUnsavedGuard(dirty, onBack, { back: false });
  const toFile = useUnsavedGuard(dirty, () => onPerson(id), { back: false });
  const load = useCallback(() => L('admin.proof', { participant_id: id }), [id]);
  return (
    <div className="lp">
      <div className="la-row between">
        <button type="button" className="btn-sm ghost" onClick={back}>رجوع إلى القائمة</button>
        <button type="button" className="btn-sm ghost" onClick={toFile}>ملف المشارك</button>
      </div>
      {!canWrite ? <p className="la-muted" role="note">قراءة الإثبات لمن له صلاحية الكتابة.</p>
        : <ProofReading load={load} role="admin" onDirty={setDirty} onChanged={onChanged}
          call={(kind, body) => L(ACTIONS[kind], kind === 'start' ? { participant_id: id, ...body } : body)} />}
    </div>
  );
}

export default function LevelProofs({ canWrite, personId = null, onOpen, onPerson }) {
  const [d, setD] = useState(null);
  const [tab, setTab] = useState(() => { const v = new URLSearchParams(readQuery()).get('view'); return TAB_KEYS.includes(v) ? v : null; });
  const load = useCallback(async () => setD(await L('admin.proofs')), []);
  useEffect(() => { load(); }, [load]);
  if (personId) return <Person key={personId} id={personId} canWrite={canWrite} onBack={() => onOpen(null)} onPerson={onPerson} onChanged={load} />;

  const items = d?.success ? d.items || [] : [];
  // بلا اختيار: أول تبويب فيه عمل، فلا تُفتح الشاشة على قائمة فارغة والعمل في التي بجوارها
  const now = tab || TAB_KEYS.find((k) => inTab(items, k).length) || TAB_KEYS[0];
  const rows = inTab(items, now);
  const pick = (k) => { setTab(k); writeQuery(`view=${k}`); };
  const key = (e) => {
    const i = TAB_KEYS.indexOf(now);
    const to = { ArrowLeft: i + 1, ArrowRight: i - 1, Home: 0, End: TAB_KEYS.length - 1 }[e.key];
    if (to == null) return;
    e.preventDefault();
    const k = TAB_KEYS[(to + TAB_KEYS.length) % TAB_KEYS.length];
    pick(k);
    setTimeout(() => document.getElementById(`lp-tab-${k}`)?.focus(), 0);
  };
  return (
    <div className="lp" data-testid="level-proofs">
      <p className="la-muted">من بدأ رحلته بمستوى مبدئي يثبت مستواه هنا من عمله. رحلته مستمرة ولا تتوقف على ذلك.</p>
      {!d ? <Spinner /> : !d.success ? <LoadError message={d.message} onRetry={() => { setD(null); load(); }} /> : (
        <section className="la-card" aria-label={PROOF_AR.title}>
          <div className="la-subtabs" role="tablist" aria-label={PROOF_AR.title} onKeyDown={key}>
            {PROOF_TABS.map(([k, l]) => {
              const n = inTab(items, k).length;
              return <button key={k} id={`lp-tab-${k}`} type="button" role="tab" className={now === k ? 'on' : ''} aria-selected={now === k} aria-controls="lp-panel" tabIndex={now === k ? 0 : -1} onClick={() => pick(k)}>{l}{n > 0 && <> <bdi>{n}</bdi></>}</button>;
            })}
          </div>
          <div role="tabpanel" id="lp-panel" aria-labelledby={`lp-tab-${now}`}>
            {!rows.length ? <Empty compact title={EMPTY_AR[now]} /> : <>
              <p className="la-muted">{proofPeopleAr(rows.length)}</p>
              <ul className="lp-list">
                {rows.map((x) => (
                  <li key={x.participant.id}>
                    <button type="button" className="lp-open" onClick={() => onOpen(x.participant.id)}>
                      <span className="lp-who"><b>{x.participant.full_name}</b><small>{[x.organization_name || 'بلا جهة', now !== 'waiting_answer' && x.waiting_since && `ينتظر منذ ${date(x.waiting_since)}`].filter(Boolean).join('، ')}</small></span>
                      <span className="lp-dims">{x.dims.map((p) => <React.Fragment key={p.dimension}><span className={['la-chip', PROOF_WORK_TONE[p.work]].filter(Boolean).join(' ')}>{DIM[p.dimension]}: {PROOF_WORK_AR[p.work]}</span> </React.Fragment>)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </>}
            {d.capped && <p className="la-muted">القائمة طويلة، والمعروض أقدمها. ما بعده يظهر بعد إنجاز ما فيها.</p>}
          </div>
        </section>
      )}
      <OpeningSwitch canWrite={canWrite} onSaved={load} />
    </div>
  );
}
