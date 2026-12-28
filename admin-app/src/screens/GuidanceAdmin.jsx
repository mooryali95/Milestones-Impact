// ════════════════════════════════════════════════════════════════
// «التوجيه والإرشاد» في لوحة الإدارة (H1، قرار المالك 2026-11-16، والشكل اعتمده في 2026-12-27)
// ════════════════════════════════════════════════════════════════
// الرأس: مسار شروط الفتح الستة، والزر الذهبي للشرط الحالي وحده لمن يملكه. وتحته ألسنة: الاستعمال، والدقة، وبطاقات الإجابة،
// ومراجعة الأسبوع، والمحادثات. أعداد وكلفة بلا نص محادثة، وسجل المحادثات (H3) للمالك وللمدير الأعلى بمنحه، وكل فتح يُسجَّل.
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { L } from '../leaders.js';
import { LoadError, useUI } from '../ui.jsx';
import { navigate, readQuery, writeQuery } from '../route.js';
import { aiLoad } from '../ai-hub-data.js';
import { Stage, StagePage } from '../Stage.jsx';
import AnswersTab from '../GuideAnswers.jsx';
import { FlagAdded, GuideConversations, transcriptAccess, WeeklyReview } from '../GuideTranscripts.jsx';
import { useGuideEval } from '../use-guide-eval.js';
import { guideLine, guidePath, nowLine, plainBlocker, rulesCount, stepNote, withEnabled } from '../guidance-view.js';
import { countAr } from '../../../supabase/functions/leaders-api/labels.js';
import GuidanceUsage, { RunSide } from './GuidanceUsage.jsx';
import GuidanceAccuracy from './GuidanceAccuracy.jsx';
import EvalSide from './GuidanceEval.jsx';
import { RulesEditor, saveGuidance } from './GuidanceRules.jsx';
import '../guidance-stage.css';

export { RulesEditor };

const TITLE = 'التوجيه والإرشاد';
const TABS = [['usage', 'الاستعمال'], ['accuracy', 'الدقة'], ['answers', 'بطاقات الإجابة'], ['week', 'مراجعة الأسبوع'], ['talks', 'المحادثات']];
const PRIVATE = ['week', 'talks'];
const toAccess = () => navigate({ ctx: 'leaders', tab: 'ai', id: 'access' });
const SAID = { done: 'مكتمل', blocked: 'لم يكتمل', after: 'لم يحن', unknown: 'غير معروف' };

function Path({ d, path, health, canApprove }) {
  return (
    <>
      <ol className="gx-path" aria-label="شروط الفتح">{path.steps.map((s) => {
        const now = s.key === path.now;
        return (
          <li key={s.key} className={s.state === 'done' ? 'is-done' : now ? 'is-now' : undefined} aria-current={now ? 'step' : undefined}>
            <i aria-hidden="true" />
            <span title={s.text || undefined}>
              {s.key === 'pilot' ? <button type="button" className="stg-in-link" onClick={toAccess}>{s.label}</button> : s.label}
              <span className="sr-only">، {now ? 'الآن' : SAID[s.state]}: </span>
              <small title={s.key === 'policy' && d.policy_version ? String(d.policy_version) : undefined}>{stepNote(s, d, { now: path.now, health, canApprove })}</small>
            </span>
          </li>
        );
      })}</ol>
      {/* مانع لا يعرفه المسار يُقال بنصه، فلا يضيع سبب الإغلاق */}
      {path.extra.length > 0 && <ul className="gx-extra" aria-label="موانع أخرى">{path.extra.map((t) => <li key={t} title={t}>{plainBlocker(t)}</li>)}</ul>}
    </>
  );
}

// الزر الذهبي: فعل الشرط الحالي لمن يملكه، أو لا شيء. لا يُعرض معطلًا
function goldOf({ d, path, ev, tab, maySet, busy, flip, setTab }) {
  const errors = ev.set?.errors?.length > 0;
  if (path.now === 'on') return maySet && !busy && { label: 'شغّل المساعد', run: () => flip(true) };
  if (path.now === 'pilot') return d.can_write && { label: 'اختر دفعة تجريبية', run: toAccess };
  if (path.now === 'key') return d.can_write && { label: 'اضبط المفتاح', run: () => navigate({ ctx: 'leaders', tab: 'ai', id: 'site' }) };
  if (path.now === 'approve') {
    if (!d.can_write || !ev.c?.can_approve || !ev.set || ev.set.status === 'approved') return null;
    if (tab !== 'accuracy') return { label: 'راجع الأسئلة واعتمدها', run: () => setTab('accuracy') };
    return !errors && { label: 'اعتمد الأسئلة باسمك', run: ev.approve, is: 'approve' };
  }
  if (path.now === 'eval') {
    const failed = d.gate?.eval_reason === 'failed' && (ev.s?.runs || []).find((r) => !r.diagnostic && r.current && r.status === 'failed');
    if (!d.can_write || ev.busy || !ev.s?.ready) return null;
    if (failed) return ev.results?.run.id !== failed.id && { label: 'اقرأ الأسئلة الراسبة', run: () => { setTab('accuracy'); ev.showResults(failed); } };
    return !ev.s.set?.errors?.length && { label: 'شغّل التقييم', run: () => { setTab('accuracy'); ev.run(); }, is: 'run' };
  }
  return null;
}

function RulesPart({ d, canWrite, draft, onSaved, open, setOpen }) {
  // المحرر يبقى بمسودته حين يُغلق أو يُفتح لسان آخر، فلا يضيع ما كُتب
  const [ever, setEver] = useState(false);
  const [dirty, setDirty] = useState(false);
  useEffect(() => { if (open) setEver(true); }, [open]);
  // نص لم يصل لا يُفتح للتعديل، فحفظه كان يمحو المحفوظ
  const came = d.settings.extra_rules !== undefined, n = rulesCount(d.settings.extra_rules);
  return (
    <section className="stg-sec">
      {!open && <>
        <h2>توجيهات إضافية</h2>
        <p>{!came ? 'لم تصل التوجيهات' : n ? `${countAr(n, 'سطر واحد يلتزمه', 'سطران يلتزمهما', 'أسطر يلتزمها', 'سطرًا يلتزمها')} المساعد مع قواعده` : 'لا توجيهات مع قواعده'}</p>
        {dirty && <p className="gx-err">تعديلات لم تُحفظ</p>}
        {came && <button type="button" className="stg-act" onClick={() => setOpen(true)} aria-label={canWrite ? 'عدّلها، توجيهات المساعد' : 'اقرأها، توجيهات المساعد'}>{canWrite ? 'عدّلها' : 'اقرأها'}</button>}
      </>}
      {came && (open || ever) && <div hidden={!open}><RulesEditor d={d} canWrite={canWrite} draft={draft} onSaved={onSaved} onDirty={setDirty} onClose={() => setOpen(false)} /></div>}
    </section>
  );
}

function Loaded({ d, setD, load, canSet, nav }) {
  const { toast } = useUI();
  const ev = useGuideEval({ onGate: load });
  const [tab, setTabState] = useState(() => { const v = new URLSearchParams(readQuery()).get('view'); return TABS.some(([k]) => k === v) ? v : 'usage'; });
  const [seen, setSeen] = useState({ [tab]: true });
  const [ruleDraft, setRuleDraft] = useState(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [probe, setProbe] = useState(null);
  const [want, setWant] = useState(null);
  // لسانا المراجعة والمحادثات لا يُعرضان لمن لا صلاحية له، ويبقى نص المنع لمن يصل إلى المكون مباشرة
  const [transcripts, setTranscripts] = useState(null);
  useEffect(() => { transcriptAccess().then((a) => setTranscripts(!!a?.can_read)); }, []);
  const on = PRIVATE.includes(tab) && !transcripts ? 'usage' : tab;
  const setTab = (k) => { setTabState(k); setSeen((s) => ({ ...s, [k]: true })); writeQuery(k === 'usage' ? '' : `view=${k}`); };
  const maySet = d.can_write || canSet;
  const path = guidePath(d), health = probe || d.model_health;
  const check = async () => {
    setBusy(true);
    const r = await L('admin.guide-probe', {});
    setBusy(false);
    if (!r.success) { toast(r.message, 'error'); return; }
    setProbe({ ok: r.ok, line: r.line, at: new Date().toISOString() });
    load();
  };
  const flip = async (v) => {
    // المفتاح يتحرك فورًا، والجملة والمسار ينتظران تأكيد الخادم، فلا يقال «مفتوح» قبل أن يُفتح. ويعود المفتاح إن رُفض
    setWant(v);
    setBusy(true);
    const r = await saveGuidance(d, 'admin.guide-toggle', { on: v }, { enabled: v });
    setBusy(false);
    setWant(null);
    if (!r.success) { toast(r.message, 'error'); load(); return; }
    setD((x) => withEnabled(x, v));
    toast(v ? 'شُغّل المساعد (يعمل حين تكتمل بقية الشروط)' : 'أُوقف المساعد لكل المشاركين');
    load();
  };
  const gold = goldOf({ d, path, ev, tab: on, maySet, busy, flip, setTab });
  const canApprove = ev.c?.success ? !!ev.c.can_approve : null;
  const under = nowLine(path, { set: ev.set, canApprove, checks: ev.s?.checks });
  const panels = {
    usage: () => <GuidanceUsage d={d} side={<RunSide d={d} path={path} canSet={maySet} busy={busy} want={want} onFlip={flip} health={health} onProbe={check} />} />,
    accuracy: () => <GuidanceAccuracy ev={ev} canWrite={d.can_write} goldApprove={gold?.is === 'approve'}
      side={<><EvalSide ev={ev} canWrite={d.can_write} goldRun={gold?.is === 'run'} /><RulesPart d={d} canWrite={maySet} draft={ruleDraft} open={rulesOpen} setOpen={setRulesOpen} onSaved={() => { ev.changed(); setRulesOpen(false); }} /></>} />,
    answers: () => <AnswersTab canWrite={d.can_write} />,
    week: () => <StagePage className="gx-pg"><WeeklyReview onSuggest={d.can_write ? (line) => { setTab('accuracy'); setRulesOpen(true); setRuleDraft({ line, n: Date.now() }); } : null} /></StagePage>,
    talks: () => <StagePage className="gx-pg"><GuideConversations /></StagePage>,
  };
  const tabs = TABS.filter(([k]) => transcripts || !PRIVATE.includes(k));
  return (
    <FlagAdded.Provider value={ev.changed}>
      <Stage title={TITLE} nav={nav} className="gx" id="gd-h" brief={on !== 'usage'} aria="gd" say={<>{guideLine(path)}</>}
        sub={under || (path.open ? (d.settings.model_mode === 'off' ? 'اكتملت الشروط، وإجابة النموذج مطفأة من الإعدادات، فما لا جواب جاهزًا له يُحال إلى الكتاب' : 'اكتملت الشروط الستة، ويُوقف من مفتاحه تحت «الاستعمال»') : null)}
        more={health && !health.ok ? <p className="stg-late">تعذّر آخر اتصال مسجَّل بالنموذج، وسببه تحت «الاستعمال»</p> : null}
        act={gold ? <button type="button" className="stg-go" onClick={gold.run}>{gold.label}</button> : null}
        fig={<Path d={d} path={path} health={health} canApprove={canApprove && !d.can_write ? null : canApprove} />}
        tabs={tabs.map(([key, label]) => ({ key, label }))} on={on} onTab={setTab} tabsLabel="أقسام التوجيه والإرشاد" />
      {/* اللسان الذي فُتح يبقى مرسومًا ومخفيًا، فلا تضيع مسودة ولا نتيجة عند التبديل، وحارس المغادرة يسأل عنها */}
      {tabs.map(([k]) => (k === on || seen[k]) && <div key={k} role="tabpanel" id={`gd-panel-${k}`} aria-labelledby={`gd-tab-${k}`} hidden={k !== on}>{panels[k]()}</div>)}
    </FlagAdded.Provider>
  );
}

export default function GuidanceAdmin({ canSet = false, nav }) {
  const { toast } = useUI();
  const [d, setD] = useState(null);
  // القراءة الأولى تنضم إلى طلب رأس القسم (ai-hub-data.js)، وإعادة التحميل بعد التشغيل أو الإيقاف طلب جديد
  // ورد سابق يصل بعد أحدث منه لا يكتب فوقه
  const turn = useRef(0);
  // المشهد يُعاد رسمه حين تصل الحال: من وصل بالأسهم يبقى تركيزه على لسانه
  const held = useRef(null);
  useLayoutEffect(() => { if (held.current) document.getElementById(held.current)?.focus(); held.current = null; }, [d?.success]);
  const load = (first) => { const n = ++turn.current; return aiLoad('admin.guide-dashboard', { reuse: first === true }).then((r) => {
    if (n !== turn.current) return;
    held.current = document.activeElement?.closest?.('.ai-nav button')?.id || null;
    // تعذّر إعادة القراءة لا يمحو الصفحة ولا مسوداتها: يبقى آخر ما وصل ويُقال السبب
    if (!r.success && first !== true) toast(r.message, 'error');
    setD((old) => (r.success || !old?.success ? r : old));
  }); };
  useEffect(() => { load(true); }, []);
  if (!d) return <><Stage title={TITLE} nav={nav} className="gx" low busy say={<>لحظة…</>} /><StagePage className="gx-pg"><span className="sk" /></StagePage></>;
  if (!d.success) return <><Stage title={TITLE} nav={nav} className="gx" low say={<>لم تصل حال المساعد</>} /><StagePage className="gx-pg"><LoadError message={d.message} onRetry={() => { setD(null); load(); }} /></StagePage></>;
  // رد بلا إعدادات لا يُسقط الصفحة: كل ما يقرؤها يقول ما لم يصل
  return <Loaded d={{ ...d, settings: d.settings || {}, gate: d.gate || {} }} setD={setD} load={() => load()} canSet={canSet} nav={nav} />;
}
