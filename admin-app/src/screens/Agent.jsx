// ════════════════════════════════════════════════════════════════
// مساعد الموقع: مشهد يقول الحال وسببه وفعلًا يزيله، وتحته خمسة ألسنة (الحالة، المحادثات، التقييم، الإنفاق، المفتاح)
// ════════════════════════════════════════════════════════════════
// للمدير الأعلى والمالك (المالك بدور آخر يرى بلا كتابة). الحقائق من admin.agent-* والحكم في agent-admin.js، وجملة الصدر في agent-view.js.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import StepUp from '../StepUp.jsx';
import { useUI } from '../ui.jsx';
import { siteSay, siteState, siteUsage, spendChart } from '../agent-view.js';
import { aiLoad } from '../ai-hub-data.js';
import { readQuery, writeQuery } from '../route.js';
import { Stage, StagePage } from '../Stage.jsx';
import '../agent-stage.css';
import { A, ReadError, SpendBars, StageLoading } from './AgentParts.jsx';
import ConversationsTab, { monthFilter, readConversations, Transcript } from './AgentConversations.jsx';
import EvalTab, { EvalSide, useAgentEval } from './AgentEval.jsx';
import KeyTab, { KeySide } from './AgentKey.jsx';
import SpendTab, { SpendSide } from './AgentSpend.jsx';
import StatusTab, { StatusSide } from './AgentStatus.jsx';

const TITLE = 'مساعد الموقع';
const VIEWS = [['state', 'الحالة'], ['conversations', 'المحادثات'], ['eval', 'التقييم'], ['spend', 'الإنفاق'], ['key', 'المفتاح']];
const asked = () => { const v = new URLSearchParams(readQuery()).get('view'); return VIEWS.some(([k]) => k === v) ? v : 'state'; };

export default function Agent({ isSuper = false, nav }) {
  const { confirm, toast } = useUI();
  const [s, setS] = useState(null);
  const [u, setU] = useState(null);
  const [recent, setRecent] = useState(null);
  const [view, setView] = useState(asked);
  const [filter, setFilter] = useState(monthFilter);
  const [talk, setTalk] = useState(null);
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState(null);
  const [toKey, setToKey] = useState(0);
  const turn = useRef(0);
  // القراءة الأولى تنضم إلى طلب جارٍ (ai-hub-data.js)، وإعادة التحميل بعد أي تغيير طلب جديد دائمًا. والرد المتأخر لقراءة أقدم يُهمل
  const load = useCallback(async (first) => {
    turn.current += 1;
    const mine = turn.current;
    const o = { reuse: first === true };
    const read = (action, norm) => aiLoad(action, o).then(norm, () => norm(null));
    const [a, b] = await Promise.all([read('admin.agent-state', siteState), read('admin.agent-usage', siteUsage)]);
    if (mine !== turn.current) return;
    setS(a); setU(b);
  }, []);
  const loadRecent = useCallback(() => { setRecent(null); readConversations(monthFilter()).then(setRecent); }, []);
  useEffect(() => { load(true); }, [load]);
  const ready = !!s?.success && s.ready;
  useEffect(() => { if (ready) loadRecent(); }, [ready, loadRecent]);
  // اللسان في العنوان، فالتحديث والرابط المنسوخ يعودان إليه
  const open = (v) => { setToKey(0); setView(v); writeQuery(v === 'state' ? '' : `view=${v}`); };
  useEffect(() => {
    const on = () => setView(asked());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const ev = useAgentEval({ s, reload: load, onStart: () => open('eval') });

  if (!s) return <StageLoading nav={nav} title={TITLE} say="نقرأ حال مساعد الموقع" />;
  if (!s.success && s.code !== 'not_migrated') return <><Stage title={TITLE} nav={nav} className="ags" say={<>تعذّرت قراءة حال مساعد الموقع</>} /><StagePage className="ags-pg"><ReadError message={s.message} onRetry={load} /></StagePage></>;
  if (!ready) {
    return (
      <>
        <Stage title={TITLE} nav={nav} className="ags" say={<>مساعد الموقع لم يُجهَّز بعد</>} />
        <StagePage className="ags-pg"><h2>لم يُطبَّق ترحيل 20261115230000 بعد</h2><p>طبّقه من <bdi>RUNBOOK §7</bdi>، ثم أعد فتح الشاشة.</p><button type="button" className="stg-act" onClick={load}>أعد القراءة</button></StagePage>
      </>
    );
  }
  const writable = isSuper && s.can_write;
  const toggle = async (on) => {
    if (!(await confirm(on ? 'تفعيل المساعد الآلي للزوار الآن؟ يظهر الزر في الموقع خلال دقيقة.' : 'إطفاء المساعد الآلي الآن؟ يتوقف عن الرد خلال دقيقة، ويختفي الزر من الصفحات المفتوحة خلال 10 دقائق.', { ok: on ? 'فعّل' : 'أطفئ', danger: !on }))) return;
    setBusy(true);
    const r = await A('admin.agent-enable', { enabled: on });
    setBusy(false);
    toast(r.success ? (on ? 'فُعّل المساعد' : 'أُطفئ المساعد') : r.message, !r.success && 'error');
    load();
  };
  const say = siteSay(s, u, ev.run);
  const key = () => { open('key'); setToKey(Date.now()); };
  const DO = { eval: ev.start, resume: () => { open('eval'); ev.resume(); }, watch: () => open('eval'), key, enable: () => toggle(true) };
  const gold = writable && !(say.act === 'watch' && view === 'eval') ? say.act : null;
  const cap = s.cap_micros ?? (u.success ? u.cap : null);
  const TAB = {
    state: [<StatusTab u={u} recent={recent} reload={load} reloadRecent={loadRecent} onOpen={setTalk} onAll={() => open('conversations')} />, <StatusSide s={s} writable={writable} busy={busy} onToggle={toggle} onKey={() => open('key')} />, 'التشغيل والإعداد'],
    conversations: [<ConversationsTab f={filter} setF={setFilter} onOpen={setTalk} />],
    eval: [<EvalTab s={s} ev={ev} writable={writable} gold={gold} />, <EvalSide s={s} ev={ev} writable={writable} gold={gold === 'eval'} />, 'تشغيل التقييم وشرطه'],
    spend: [<SpendTab u={u} cap={cap} reload={load} />, <SpendSide u={u} />, 'ما خفّف التكلفة والفاتورة'],
    key: [<KeyTab s={s} reload={load} writable={writable} ask={setAsk} focus={toKey} />, <KeySide />, 'كيف يُحفظ المفتاح'],
  };
  const [body, side, sideLabel] = TAB[view];
  return (
    <>
      <Stage title={TITLE} nav={nav} className={`ags on-${view}`} aria="ag" brief={view !== 'state'} say={<>{say.say}</>} sub={say.sub}
        more={<>{s.lost.length > 0 && <p className="ags-ro"><button type="button" className="stg-in-link ags-see" onClick={() => load()}>أعد القراءة</button></p>}{!writable && <p className="ags-ro"><b>عرض فقط.</b> {isSuper ? 'الكتابة تتطلب الدخول بمفتاح المرور أو تطبيق المصادقة.' : 'الكتابة للمدير الأعلى وحده، وأنت ترى كل شيء للاطلاع.'}</p>}</>}
        act={gold && <button type="button" className="stg-go" disabled={busy || ev.starting} onClick={DO[gold]}>{say.label}</button>}
        fig={u.success && spendChart(u.days, cap) && <SpendBars u={u} cap={cap} split={view === 'spend'} />}
        tabs={VIEWS.map(([k, label]) => ({ key: k, label, n: k === 'conversations' && u.success && u.conversations != null ? u.conversations : undefined, hint: k === 'conversations' ? `${u.conversations} في 30 يومًا` : undefined }))}
        on={view} onTab={open} tabsLabel="أقسام مساعد الموقع" />
      <div role="tabpanel" id={`ag-panel-${view}`} aria-labelledby={`ag-tab-${view}`}>
        <StagePage className={`ags-pg is-${view}`} side={side} sideLabel={sideLabel}>{body}</StagePage>
      </div>
      {talk && <Transcript id={talk} onClose={() => setTalk(null)} />}
      {ask && <div className="ags-step"><StepUp title={ask.title} onCancel={() => setAsk(null)} onDone={() => { const { done } = ask; setAsk(null); done(); }} /></div>}
    </>
  );
}
