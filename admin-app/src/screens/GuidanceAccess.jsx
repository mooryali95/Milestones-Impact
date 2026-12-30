// ════════════════════════════════════════════════════════════════
// «الإتاحة» تحت «المساعد الذكي»: الجهات (مفتاحها القائم) والدفعات التجريبية، ومن يطّلع على المحادثات
// ════════════════════════════════════════════════════════════════
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { L } from '../leaders.js';
import { useUI } from '../ui.jsx';
import { accessSay } from '../agent-view.js';
import { aiLoad } from '../ai-hub-data.js';
import { guideWord } from '../ai-words.js';
import { transcriptAccess } from '../GuideTranscripts.jsx';
import { navigate } from '../route.js';
import SquareSwitch from '../SquareSwitch.jsx';
import { Stage, StagePage } from '../Stage.jsx';
import '../agent-stage.css';
import AccessReaders from './AccessReaders.jsx';
import { ReadError, StageLoading } from './AgentParts.jsx';

const FIRST = 12;
const get = (action) => L(action).then((r) => r || { success: false }, () => ({ success: false }));

// مفاتيح قسم واحد: اسمه يبدّل كالمفتاح، والكثير منها خلف «اعرض الباقي»
function Switches({ rows, prefix, on, off, disabled, onFlip, label }) {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, FIRST);
  return (
    <>
      <ul className="stg-rows ags-sws" aria-label={label}>
        {shown.map((x) => (
          <li key={x.id}>
            <label className="stg-n" id={`${prefix}-${x.id}-l`} htmlFor={`${prefix}-${x.id}`}>{x.label}</label>
            <span className={`ags-st${x.on ? ' is-on' : ''}`}>{x.on ? on : off}</span>
            <SquareSwitch id={`${prefix}-${x.id}`} labelledBy={`${prefix}-${x.id}-l`} checked={x.on} disabled={disabled} onChange={(v) => onFlip(x.row, v)} />
          </li>
        ))}
      </ul>
      {rows.length > FIRST && <button type="button" className="stg-act" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'اعرض أوائلها فقط' : `اعرض الباقي ${rows.length - FIRST}`}</button>}
    </>
  );
}

export default function GuidanceAccess({ nav }) {
  const { toast } = useUI();
  const [orgs, setOrgs] = useState(null);
  const [pilots, setPilots] = useState(null);
  const [canWrite, setCanWrite] = useState(false);
  const [owner, setOwner] = useState(false);
  const [dash, setDash] = useState(null);
  const orgBox = useRef(null), pilotBox = useRef(null);
  const takeDash = (r) => { setCanWrite(!!r?.can_write); setDash(r); };
  const readDash = () => aiLoad('admin.guide-dashboard').then(takeDash, () => takeDash({ success: false }));
  // ما يمنع فتح التوجيه يتبع الجهات والدفعات (guide-admin.ts)، فكل تغيير ناجح هنا يقرأ لوحته من جديد: تتحدث جملة
  // الصدر، ولا يأخذ تبويب «التوجيه والإرشاد» ردًا قديمًا
  const refreshDash = () => aiLoad('admin.guide-dashboard').then(takeDash, () => {});
  const loadOrgs = useCallback(() => get('admin.guide-orgs').then(setOrgs), []);
  const loadPilots = useCallback(() => get('admin.guide-pilots').then(setPilots), []);
  useEffect(() => {
    transcriptAccess().then((r) => setOwner(!!r?.owner));
    loadOrgs();
    loadPilots();
    aiLoad('admin.guide-dashboard', { reuse: true }).then(takeDash, () => takeDash({ success: false }));
  }, [loadOrgs, loadPilots]);
  if (!orgs || !pilots) return <StageLoading nav={nav} title="الإتاحة" say="نقرأ الجهات والدفعات" />;
  const flipOrg = async (o, on) => {
    setOrgs((x) => ({ ...x, orgs: x.orgs.map((y) => (y.id === o.id ? { ...y, allowed: on } : y)) }));
    const r = await L('admin.guide-org-set', { org_id: o.id, on });
    if (!r.success) { toast(r.message, 'error'); loadOrgs(); return; }
    toast(on ? `فُتح المساعد لمشاركي «${o.name}»` : `أُغلق المساعد لمشاركي «${o.name}»`);
    refreshDash();
  };
  const flipPilot = async (c, on) => {
    setPilots((x) => ({ ...x, cohorts: x.cohorts.map((y) => (y.id === c.id ? { ...y, pilot: on } : y)) }));
    const r = await L('admin.guide-pilot-set', { cohort_id: c.id, on });
    if (!r.success) { toast(r.message, 'error'); loadPilots(); return; }
    toast(on ? `«${c.name}» دفعة تجريبية للمساعد` : `أُوقف المساعد لـ«${c.name}»`);
    refreshDash();
  };
  // ما لم يُرحَّل يعود قائمة فارغة: ليس «لا جهات»
  const orgList = orgs.success && orgs.ready !== false && Array.isArray(orgs.orgs) ? orgs.orgs : null;
  const cohList = pilots.success && pilots.ready !== false && Array.isArray(pilots.cohorts) ? pilots.cohorts : null;
  const gOpen = dash?.success && Array.isArray(dash.blockers) ? dash.blockers.length === 0 : null;
  const say = accessSay(orgList, cohList);
  // الفعل ينقل إلى مفاتيح ما ينقص، والاختيار نفسه بالمفتاح
  const jump = () => {
    const el = (say.act === 'org' ? orgBox : pilotBox).current?.querySelector('[role="switch"]');
    el?.scrollIntoView?.({ block: 'center' });
    el?.focus({ preventScroll: true });
  };
  return (
    <>
      <Stage title="الإتاحة" nav={nav} low className="ags" say={<>{orgs.ready === false && pilots.ready === false ? 'إتاحة المساعد لم تُجهَّز بعد' : say.say}</>}
        sub={gOpen == null ? 'الجهة تسمح به، والدفعة تفعّله' : <>التوجيه والإرشاد {guideWord(gOpen)}{!gOpen && <>، <button type="button" className="stg-in-link ags-see" onClick={() => navigate({ ctx: 'leaders', tab: 'ai', id: 'guidance' })}>انظر شروط فتحه</button></>}</>}
        more={dash && !canWrite && (dash.success ? <p className="ags-ro"><b>عرض فقط.</b> التغيير لمن يملك الكتابة.</p>
          : <p className="ags-ro"><b>المفاتيح للعرض الآن.</b> تعذّرت قراءة صلاحيتك، <button type="button" className="stg-in-link ags-see" onClick={readDash}>أعد القراءة</button></p>)}
        act={canWrite && say.act && <button type="button" className="stg-go" onClick={jump}>{say.act === 'org' ? 'اسمح لجهة' : 'فعّل دفعة'}</button>} />
      <StagePage className="ags-pg is-access" sideLabel="من يطّلع على المحادثات" side={owner && (
        <section aria-labelledby="gd-tg-h">
          <h2 id="gd-tg-h">الاطلاع على المحادثات</h2>
          <p>أنت تطّلع دائمًا. امنح مديرًا عامًا الاطلاع على نص المحادثات أو اسحبه، ويسري فورًا. كل فتح يُسجَّل باسم صاحبه.</p>
          <AccessReaders />
        </section>
      )}>
        <section aria-labelledby="gd-orgs-h" ref={orgBox}>
          <div className="stg-h"><h2 id="gd-orgs-h">الجهات</h2>{orgList?.length > 0 && <span className="stg-m">مسموح {orgList.filter((o) => o.allowed).length} من {orgList.length}</span>}</div>
          <p className="stg-m">الجهة المغلقة لا يعمل المساعد لأي من مشاركيها، أيًا كانت دفعته. الأفراد بلا جهة تحكمهم الدفعة وحدها.</p>
          {orgs.success && orgs.ready === false ? <p className="ags-nil">مفتاح الجهات لم يُرحَّل بعد.</p> : !orgList ? <ReadError message={orgs.success ? 'وصل الرد بلا جهات' : orgs.message} onRetry={loadOrgs} /> : !orgList.length ? <p className="ags-nil">لا جهات بعد. تظهر هنا كل جهة تُضاف من «الجهات».</p>
            : <Switches prefix="gd-org" label="الجهات" on="مسموح" off="مغلق" disabled={!canWrite} onFlip={flipOrg} rows={orgList.map((o) => ({ id: o.id, label: o.name, on: !!o.allowed, row: o }))} />}
        </section>
        <section className="stg-sec" aria-labelledby="gd-pilots-h" ref={pilotBox}>
          <div className="stg-h"><h2 id="gd-pilots-h">الدفعات التجريبية</h2>{cohList?.length > 0 && <span className="stg-m">مفعّل {cohList.filter((c) => c.pilot).length} من {cohList.length}</span>}</div>
          <p className="stg-m">المساعد لا يعمل إلا لأعضاء دفعة مفعّلة هنا، وبعد اجتياز التقييم ونسخة السياسة. كل تغيير يُسجَّل.</p>
          {pilots.success && pilots.ready === false ? <p className="ags-nil">عمود الدفعة التجريبية لم يُرحَّل بعد.</p> : !cohList ? <ReadError message={pilots.success ? 'وصل الرد بلا دفعات' : pilots.message} onRetry={loadPilots} /> : !cohList.length ? <p className="ags-nil">لا دفعات بعد. تظهر هنا كل دفعة تُنشأ من «البرامج والدفعات».</p>
            : <Switches prefix="gd-coh" label="الدفعات" on="مفعّل" off="متوقف" disabled={!canWrite} onFlip={flipPilot} rows={cohList.map((c) => ({ id: c.id, label: `${c.name}${c.is_default ? ' (المفتوحة)' : ''}`, on: !!c.pilot, row: c }))} />}
        </section>
      </StagePage>
    </>
  );
}
