// ════════════════════════════════════════════════════════════════
// قوالب البريد: كل رسالة كما تصل، مجمّعة بعائلاتها، مع «أرسل نسخة لي»
// ════════════════════════════════════════════════════════════════
// المعاينة من الخادم بالدوال نفسها التي تُرسل (MAIL_GALLERY في core.ts)، فلا نسخة ثانية للقالب هنا.
import React, { useEffect, useMemo, useState } from 'react';
import { L } from '../leaders.js';
import { LoadError, Spinner, useUI } from '../ui.jsx';
import { readQuery, writeQuery } from '../route.js';
import { StagePage } from '../Stage.jsx';
import { MailSub, msgs } from './MailStage.jsx';

const FAMILY_AR = { access: 'الدخول والأمان', journey: 'الرحلة', capstone: 'وثيقة المبادرة', sessions: 'الجلسات', organization: 'الجهات', experts: 'شبكة الخبراء', admin: 'تقارير الإدارة', general: 'عامة' };

export default function MailGallery({ canWrite }) {
  const { toast } = useUI();
  const [d, setD] = useState(null);
  // القالب المختار في العنوان: يبقى بعد التحديث ويُرسل رابطه
  const [pick, setKey] = useState(() => new URLSearchParams(readQuery()).get('key'));
  const setPick = (key) => { setKey(key); const q = new URLSearchParams(readQuery()); q.set('key', key); writeQuery(q.toString()); };
  const [busy, setBusy] = useState(false);
  const load = () => { setD(null); L('admin.mail-gallery').then((r) => { setD(r); if (r.success) setKey((k) => (r.mails.some((x) => x.key === k) ? k : r.mails[0]?.key)); }); };
  useEffect(load, []);
  const groups = useMemo(() => {
    const g = {};
    for (const m of d?.mails || []) (g[m.family] ||= []).push(m);
    return Object.entries(g);
  }, [d]);
  if (!d?.success) return <><MailSub id="mg-h" say="كل رسالة كما تصل" /><StagePage className="ml-pg">{d ? <LoadError message={d.message} onRetry={load} /> : <Spinner />}</StagePage></>;
  const m = d.mails.find((x) => x.key === pick);
  const send = async () => {
    setBusy(true);
    const r = await L('admin.mail-send-test', { key: m.key });
    setBusy(false);
    toast(r.success ? `أُرسلت نسخة تجريبية إلى ${r.to}` : r.message, !r.success && 'error');
  };
  return (
    <>
      <MailSub id="mg-h" say="كل رسالة كما تصل" sub={`${msgs(d.mails.length)}، بنصها وشكلها في صندوق الوارد`} />
      <StagePage className="ml-pg ml-gal">
        <nav aria-label="القوالب">
          <select aria-label="اختر رسالة" value={pick || ''} onChange={(e) => setPick(e.target.value)}>
            {groups.map(([fam, list]) => <optgroup key={fam} label={FAMILY_AR[fam] || fam}>{list.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}</optgroup>)}
          </select>
          {groups.map(([fam, list]) => (
            <div key={fam}><h2>{FAMILY_AR[fam] || fam}</h2>
              {list.map((x) => <button key={x.key} type="button" aria-pressed={x.key === pick} onClick={() => setPick(x.key)}>{x.label}</button>)}
            </div>
          ))}
        </nav>
        {m && (
          <section aria-label={`معاينة: ${m.label}`}>
            <div className="stg-h">
              <p><span className="stg-m">العنوان في صندوق الوارد</span><b>{m.subject}</b></p>
              {canWrite && <button type="button" className="stg-do" disabled={busy} onClick={send}>{busy ? 'لحظة…' : 'أرسل نسخة لي'}</button>}
            </div>
            <iframe className="ml-frame" title={`معاينة: ${m.label}`} srcDoc={m.html} sandbox="" />
            <p className="stg-note">بيانات تجريبية. الرسالة الحقيقية تُبنى بالدالة نفسها ببيانات المستلم، ومعها نسخة نصية لبرامج البريد التي لا تعرض HTML.</p>
          </section>
        )}
      </StagePage>
    </>
  );
}
