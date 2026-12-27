// ════════════════════════════════════════════════════════════════
// «الإتاحة» تحت «المساعد الذكي»: الجهات (مفتاحها القائم) والدفعات التجريبية
// ════════════════════════════════════════════════════════════════
import React, { useEffect, useState } from 'react';
import { L } from '../leaders.js';
import { Empty, useUI } from '../ui.jsx';
import { aiLoad } from '../ai-hub-data.js';
import { AiSkeleton, guideWord, Kpis, Switch, TabIntro } from '../ai-ui.jsx';
import { TranscriptGrants, transcriptAccess } from '../GuideTranscripts.jsx';
import '../agent-admin.css';

function Section({ id, title, summary, level = 'green', children }) {
  return (
    <section className={`la-card ag-sec ag-${level}`} aria-labelledby={`${id}-h`} id={id}>
      <h3 id={`${id}-h`} className="ag-sec-h"><span className="ag-sec-title">{title}</span></h3>
      {summary && <p className="ag-sum">{summary}</p>}
      <div className="ag-sec-b">{children}</div>
    </section>
  );
}

export default function GuidanceAccess({ nav }) {
  const { toast } = useUI();
  const [orgs, setOrgs] = useState(null);
  const [pilots, setPilots] = useState(null);
  const [canWrite, setCanWrite] = useState(false);
  const [owner, setOwner] = useState(false);
  const [dash, setDash] = useState(null);
  const takeDash = (r) => { setCanWrite(!!r?.can_write); setDash(r); };
  // ما يمنع فتح التوجيه يتبع الجهات والدفعات (guide-admin.ts)، فكل تغيير ناجح هنا يقرأ لوحته من جديد: يتحدث صف المؤشرات
  // والرأس، ولا يأخذ تبويب «التوجيه والإرشاد» ردًا قديمًا
  const refreshDash = () => aiLoad('admin.guide-dashboard').then(takeDash, () => {});
  useEffect(() => {
    transcriptAccess().then((r) => setOwner(!!r?.owner));
    L('admin.guide-orgs').then(setOrgs);
    L('admin.guide-pilots').then(setPilots);
    aiLoad('admin.guide-dashboard', { reuse: true }).then(takeDash);
  }, []);
  if (!orgs || !pilots) return <AiSkeleton cards={2} />;
  const flipOrg = async (o, on) => {
    setOrgs((x) => ({ ...x, orgs: x.orgs.map((y) => (y.id === o.id ? { ...y, allowed: on } : y)) }));
    const r = await L('admin.guide-org-set', { org_id: o.id, on });
    if (!r.success) { toast(r.message, 'error'); L('admin.guide-orgs').then(setOrgs); return; }
    toast(on ? `فُتح المساعد لمشاركي «${o.name}»` : `أُغلق المساعد لمشاركي «${o.name}»`);
    refreshDash();
  };
  const flipPilot = async (c, on) => {
    setPilots((x) => ({ ...x, cohorts: x.cohorts.map((y) => (y.id === c.id ? { ...y, pilot: on } : y)) }));
    const r = await L('admin.guide-pilot-set', { cohort_id: c.id, on });
    if (!r.success) { toast(r.message, 'error'); L('admin.guide-pilots').then(setPilots); return; }
    toast(on ? `«${c.name}» دفعة تجريبية للمساعد` : `أُوقف المساعد لـ«${c.name}»`);
    refreshDash();
  };
  const orgList = orgs.ready ? orgs.orgs || [] : null;
  const cohList = pilots.ready ? pilots.cohorts || [] : null;
  const gOpen = dash?.success && Array.isArray(dash.blockers) ? dash.blockers.length === 0 : null;
  return (
    <div className="ag">
      {nav}
      <TabIntro text="لمن يعمل التوجيه والإرشاد: الجهة تسمح به، والدفعة مفعّلة تجريبيًا. يلزم الشرطان معًا، وكل تغيير يُسجَّل." readOnly={!canWrite} />
      <Kpis label="مؤشرات الإتاحة" items={[
        orgList && { label: 'الجهات المسموح لها', value: `${orgList.filter((o) => o.allowed).length} من ${orgList.length}`, tone: orgList.some((o) => o.allowed) ? 'green' : 'amber' },
        cohList && { label: 'الدفعات التجريبية', value: cohList.filter((c) => c.pilot).length, sub: `من ${cohList.length} دفعة`, tone: cohList.some((c) => c.pilot) ? 'green' : 'amber' },
        gOpen != null && { label: 'حال التوجيه', value: guideWord(gOpen), sub: gOpen ? null : 'شروط الفتح في «التوجيه والإرشاد»', tone: gOpen ? 'green' : 'amber' },
      ]} />
      <Section id="gd-orgs" title="الجهات" summary="الجهة المغلقة لا يعمل المساعد لأي من مشاركيها، أيًا كانت دفعته. الأفراد بلا جهة تحكمهم الدفعة وحدها.">
        {!orgs.ready ? <p className="la-muted small">مفتاح الجهات لم يُرحَّل بعد.</p> : !orgList.length ? <Empty compact title="لا جهات بعد" hint="تظهر هنا كل جهة تُضاف من «الجهات»." /> : (
          <ul className="gd-toggles">{orgList.map((o) => (
            <li key={o.id}><Switch id={`gd-org-${o.id}`} label={o.name} checked={!!o.allowed} on="مسموح" off="مغلق" disabled={!canWrite} onChange={(on) => flipOrg(o, on)} /></li>
          ))}</ul>
        )}
      </Section>
      <Section id="gd-pilots" title="الدفعات التجريبية" summary="المساعد لا يعمل إلا لأعضاء دفعة مفعّلة هنا، وبعد اجتياز التقييم ونسخة السياسة.">
        {!pilots.ready ? <p className="la-muted small">عمود الدفعة التجريبية لم يُرحَّل بعد.</p> : !cohList.length ? <Empty compact title="لا دفعات بعد" hint="تظهر هنا كل دفعة تُنشأ من «البرامج والدفعات»." /> : (
          <ul className="gd-toggles">{cohList.map((c) => (
            <li key={c.id}><Switch id={`gd-coh-${c.id}`} label={`${c.name}${c.is_default ? ' (المفتوحة)' : ''}`} checked={!!c.pilot} on="مفعّل" off="متوقف" disabled={!canWrite} onChange={(on) => flipPilot(c, on)} /></li>
          ))}</ul>
        )}
      </Section>
      {owner && (
        <Section id="gd-transcript-grants" title="الاطلاع على المحادثات" summary="أنت تطّلع دائمًا. امنح مديرًا أعلى الاطلاع على نص المحادثات أو اسحبه، ويسري فورًا. كل فتح يُسجَّل باسم صاحبه.">
          <TranscriptGrants />
        </Section>
      )}
    </div>
  );
}
