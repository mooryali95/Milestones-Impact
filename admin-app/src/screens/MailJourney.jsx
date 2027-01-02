// ════════════════════════════════════════════════════════════════
// «رحلة البريد» في مركز البريد (تصور طابور القرار، اعتمده المالك 2026-12-04، المرحلة ج)
// ════════════════════════════════════════════════════════════════
// كل نوع بريد من الفهرس الواحد (mail-catalog.js) الذي يصنّف به الخادم كل رسالة عند إرسالها: متى يخرج، ولمن، وطبقته، ومفتاحه
// الحي من مصدره (سياسة البريد المركزية، وطابور القرار، و«التوجيه»)، وعدد سبعة أيامه من سجل البريد، وعيّنته من معرض القوالب
// نفسه مع «أرسل نسخة لي». ورحلة المشارك مرحلةً مرحلة: ما يصله، وما يصل خبيره والإدارة ومن خارج المنصة في كل مرحلة.
// قراءة وحدها: المفاتيح تُغيَّر في مواضعها («التوجيه»، ومركز رسائل صاحب البريد)، فلا نسخة ثانية لأي إعداد هنا.
import React, { useEffect, useMemo, useState } from 'react';
import { L } from '../leaders.js';
import { Empty, Spinner, useUI } from '../ui.jsx';
import { StagePage } from '../Stage.jsx';
import { MAIL_AUDIENCE_AR } from '../../../supabase/functions/leaders-api/mail-catalog.js';
import { unitAr } from '../../../supabase/functions/leaders-api/count-ar.js';

const AUDIENCES = ['participant', 'expert', 'ops', 'external', 'coordinator'];
// المعدود بعد الرقم كما في countAr (labels.js)، والرقم يبقى بارزًا وحده: 1 نوع، 2 نوعان، 3 إلى 10 أنواع، 11 فأكثر نوعًا
const TYPE_NOUN = ['نوع', 'نوعان', 'أنواع', 'نوعًا'];
const MAIL_NOUN = ['رسالة', 'رسالتان', 'رسائل', 'رسالة'];
// والفعل بعده يطابقه: الجمع لغير العاقل مؤنث مفرد، والمثنى بألفه
const UNSENT_VERB = ['لا يُرسل', 'لا يُرسلان', 'لا تُرسل', 'لا يُرسل'];
const reaches = (a) => (a === 'external' ? 'من هو خارج المنصة' : MAIL_AUDIENCE_AR[a]);
const countedNoun = (n, [one, two, few, many]) => (n === 1 ? one : n === 2 ? two : n === 0 ? few : unitAr(n, few, many));
const SWITCH_TONE = { on: '', partial: 'is-warn', off: 'is-bad' };

function Sample({ k, canWrite }) {
  const { toast } = useUI();
  const [m, setM] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { L('admin.mail-gallery', { key: k }).then((r) => setM(r.success ? r.mails[0] : { error: r.message })); }, [k]);
  if (!m) return <Spinner />;
  if (m.error) return <p className="la-err">{m.error}</p>;
  const send = async () => {
    setBusy(true);
    const r = await L('admin.mail-send-test', { key: k });
    setBusy(false);
    toast(r.success ? `أُرسلت نسخة تجريبية إلى ${r.to}` : r.message, !r.success && 'error');
  };
  return (
    <div className="mj-sample">
      <div className="stg-h">
        <p><span className="stg-m">العنوان في صندوق الوارد: </span><b>{m.subject}</b></p>
        {canWrite && <button type="button" className="stg-act" disabled={busy} onClick={send}>{busy ? 'لحظة…' : 'أرسل نسخة لي'}</button>}
      </div>
      <iframe className="ml-frame mj-frame" title={`معاينة: ${m.label}`} srcDoc={m.html} sandbox="" />
      <p className="stg-note">بيانات تجريبية. الرسالة الحقيقية تُبنى بالدالة نفسها ببيانات المستلم.</p>
    </div>
  );
}

function TypeRow({ t, canWrite, onRouting, open, onOpen }) {
  const [pick, setPick] = useState(t.samples[0]?.key || null);
  const sw = t.switch;
  return (
    <li className={`mj-row${open ? ' open' : ''}`} id={`mj-${t.key}`} data-type={t.key}>
      <div className="mj-name">
        <h3>{t.label}</h3>
        <p>{t.when}</p>
      </div>
      <p className="mj-who"><span>{t.layer_ar}</span>{t.dq && <span>{t.dq}</span>}{t.category_ar && <span>{t.category_ar}</span>}</p>
      <p className="mj-sw">
        <b className={SWITCH_TONE[sw.state] || ''} data-switch={sw.state}>{sw.state === 'off' ? 'مطفأ' : sw.state === 'partial' ? 'جزئي' : 'يعمل'}</b>
        <small>{sw.label}</small>
        {sw.where === 'routing' && <button type="button" className="stg-act" onClick={onRouting}>غيّره من «قواعد التنبيهات»</button>}
      </p>
      <p className="mj-count">
        {t.sent7 != null && <b>{t.sent7}</b>}
        {t.lost7 > 0 && <small className="is-bad">{t.lost7} لم يخرج</small>}
      </p>
      {t.samples.length > 0 && <button type="button" className="stg-act" aria-expanded={open} onClick={onOpen}>{open ? 'أخفِ العيّنة' : 'العيّنة'}</button>}
      {open && pick && (
        <div className="mj-open">
          {t.samples.length > 1 && (
            <select aria-label={`عيّنة ${t.label}`} value={pick} onChange={(e) => setPick(e.target.value)}>
              {t.samples.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
            </select>
          )}
          <Sample key={pick} k={pick} canWrite={canWrite} />
        </div>
      )}
    </li>
  );
}

function Timeline({ d, byKey, onJump }) {
  return (
    <ol className="mj-timeline" aria-label="رحلة المشارك وبريدها">
      {d.stages.map((s, i) => {
        const lanes = AUDIENCES.filter((a) => s.lanes[a]?.length);
        return (
          <li key={s.key} className="mj-stage" data-stage={s.key}>
            <span className="mj-no" aria-hidden="true">{i + 1}</span>
            <div>
              <h3>{s.label}</h3>
              <p className="stg-m">{s.hint}</p>
              {lanes.length === 0 ? <p className="stg-note">لا بريد في هذه المرحلة.</p> : (
                <div className="mj-lanes">
                  {lanes.map((a) => (
                    <div key={a} className={`mj-lane ${a}`}>
                      <b>{a === 'participant' ? 'يصل المشارك' : `ويصل ${reaches(a)}`}</b>
                      <ul>
                        {s.lanes[a].map((k) => {
                          const t = byKey[k];
                          return (
                            <li key={k}>
                              <button type="button" onClick={() => onJump(k)}>{t.label}</button>
                              <small>{t.layer_ar}{t.sent7 != null ? `، ${t.sent7} في 7 أيام` : ''}</small>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export default function MailJourney({ canWrite, onView = () => {} }) {
  const [d, setD] = useState(null);
  const [view, setView] = useState('types');
  const [who, setWho] = useState('all');
  const [open, setOpen] = useState(null);
  const load = () => L('admin.mail-journey').then(setD);
  useEffect(() => { load(); }, []);
  const byKey = useMemo(() => Object.fromEntries((d?.types || []).map((t) => [t.key, t])), [d]);
  if (!d) return <StagePage className="ml-pg"><Spinner /></StagePage>;
  if (!d.success) return <StagePage className="ml-pg"><p className="la-err" role="alert">{d.message} <button type="button" className="stg-act" onClick={load}>حاول مرة أخرى</button></p></StagePage>;
  const types = d.types || [];
  const shown = who === 'all' ? types : types.filter((t) => t.audience === who);
  const grouped = types.filter((t) => t.layer === 'grouped').length;
  const off = types.filter((t) => t.switch.state === 'off').length;
  const total = d.counts_ready ? types.reduce((n, t) => n + (t.sent7 || 0), 0) : null;
  const jump = (k) => {
    setView('types'); setWho('all'); setOpen(k);
    setTimeout(() => document.getElementById(`mj-${k}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 0);
  };
  const n = (v, noun) => <span><b>{v}</b>{noun}</span>;
  const rows = (a) => shown.filter((t) => t.audience === a);
  return (
    <StagePage className="ml-pg mj">
      <div className="mj-top">
        <div className="mj-seg" role="group" aria-label="العرض">
          <button type="button" aria-pressed={view === 'types'} onClick={() => setView('types')}>كل رسالة</button>
          <button type="button" aria-pressed={view === 'timeline'} onClick={() => setView('timeline')}>رحلة المشارك</button>
        </div>
        {view === 'types' && (
          <div className="mj-seg is-quiet" role="group" aria-label="الجمهور">
            <button type="button" aria-pressed={who === 'all'} onClick={() => setWho('all')}>الكل</button>
            {AUDIENCES.map((a) => <button key={a} type="button" aria-pressed={who === a} onClick={() => setWho(a)}>{MAIL_AUDIENCE_AR[a]}</button>)}
          </div>
        )}
        <button type="button" className="stg-act" onClick={load}>حدّث</button>
      </div>
      {view === 'timeline' ? <Timeline d={d} byKey={byKey} onJump={jump} /> : <>
        <p className="mj-kpis">
          {n(types.length, countedNoun(types.length, TYPE_NOUN))}
          {n(total ?? '·', `أُرسل في آخر ${d.days} أيام`)}
          {n(grouped, `${countedNoun(grouped, TYPE_NOUN)} في طابور القرار`)}
          {n(off, `${countedNoun(off, TYPE_NOUN)} ${countedNoun(off, UNSENT_VERB)} الآن`)}
          {n(d.unclassified7 ?? '·', `${d.unclassified7 == null ? MAIL_NOUN[2] : countedNoun(d.unclassified7, MAIL_NOUN)} بلا نوع`)}
        </p>
        {!d.counts_ready && <p className="is-warn" role="status">العدّ ينتظر ترحيل نوع الرسالة في سجل البريد، والباقي يعمل.</p>}
        {shown.length === 0 && <Empty compact title="لا أنواع لهذا الجمهور" />}
        {AUDIENCES.filter((a) => rows(a).length > 0).map((a) => (
          <section key={a} className="stg-sec" aria-labelledby={`mj-a-${a}`}>
            <h2 id={`mj-a-${a}`}>ما يصل {reaches(a)}</h2>
            <ul className="stg-rows mj-list">
              {rows(a).map((t) => (
                <TypeRow key={t.key} t={t} canWrite={canWrite} open={open === t.key} onOpen={() => setOpen(open === t.key ? null : t.key)} onRouting={() => onView('routing')} />
              ))}
            </ul>
          </section>
        ))}
      </>}
    </StagePage>
  );
}
