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
import { MAIL_AUDIENCE_AR } from '../../../supabase/functions/leaders-api/mail-catalog.js';

const AUDIENCES = ['participant', 'expert', 'ops', 'external', 'coordinator'];
// المعدود بعد الرقم كما في countAr (labels.js)، والرقم يبقى بارزًا وحده: 1 نوع، 2 نوعان، 3 إلى 10 أنواع، 11 فأكثر نوعًا
const TYPE_NOUN = ['نوع', 'نوعان', 'أنواع', 'نوعًا'];
const MAIL_NOUN = ['رسالة', 'رسالتان', 'رسائل', 'رسالة'];
// والفعل بعده يطابقه: الجمع لغير العاقل مؤنث مفرد، والمثنى بألفه
const UNSENT_VERB = ['لا يُرسل', 'لا يُرسلان', 'لا تُرسل', 'لا يُرسل'];
const countedNoun = (n, [one, two, few, many]) => (n === 1 ? one : n === 2 ? two : (n >= 3 && n <= 10) || n === 0 ? few : many);
const SWITCH_TONE = { on: 'ok', partial: 'warn', off: '' };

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
    toast(r.success ? `أُرسلت نسخة تجريبية إلى ${r.to}` : r.message);
  };
  return (
    <div className="mj-sample">
      <div className="la-row between">
        <div><small className="la-muted">العنوان في صندوق الوارد</small><h4>{m.subject}</h4></div>
        {canWrite && <button type="button" className="btn-sm primary" disabled={busy} onClick={send}>{busy ? 'لحظة…' : 'أرسل نسخة لي'}</button>}
      </div>
      <iframe className="mg-frame mj-frame" title={`معاينة: ${m.label}`} srcDoc={m.html} sandbox="" />
      <p className="la-muted small">بيانات تجريبية. الرسالة الحقيقية تُبنى بالدالة نفسها ببيانات المستلم.</p>
    </div>
  );
}

function TypeCard({ t, canWrite, onRouting, open, onOpen }) {
  const [pick, setPick] = useState(t.samples[0]?.key || null);
  const sw = t.switch;
  return (
    <article className={`la-card mj-card${open ? ' open' : ''}`} id={`mj-${t.key}`} data-type={t.key} aria-labelledby={`mj-h-${t.key}`}>
      <div className="mj-head">
        <h4 id={`mj-h-${t.key}`}>{t.label}</h4>
        <span className="mj-count" title="ما أُرسل في آخر سبعة أيام">
          {t.sent7 == null ? <small className="la-muted">·</small> : <><b>{t.sent7}</b><small>في 7 أيام</small></>}
        </span>
      </div>
      <p className="mj-chips">
        <span className="la-chip">{t.audience_ar}</span>
        <span className={`la-chip mj-layer ${t.layer}`}>{t.layer_ar}</span>
        {t.dq && <span className="la-chip">{t.dq}</span>}
        {t.lost7 > 0 && <span className="la-chip warn">{t.lost7} لم يخرج</span>}
      </p>
      <dl className="mj-dl">
        <dt>متى</dt><dd>{t.when}</dd>
        <dt>المفتاح</dt>
        <dd>
          <span className={`la-chip ${SWITCH_TONE[sw.state] || ''}`} data-switch={sw.state}>{sw.state === 'off' ? 'مطفأ' : sw.state === 'partial' ? 'جزئي' : 'يعمل'}</span>{' '}
          {sw.label}
          {sw.where === 'routing' && <> · <button type="button" className="la-link" onClick={onRouting}>غيّره من «قواعد التوجيه»</button></>}
        </dd>
        {t.category_ar && <><dt>الفئة</dt><dd>{t.category_ar}</dd></>}
      </dl>
      {t.samples.length > 0 && (
        <div className="la-row mj-samples">
          {t.samples.length > 1 && (
            <select aria-label={`عيّنة ${t.label}`} value={pick || ''} onChange={(e) => setPick(e.target.value)}>
              {t.samples.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
            </select>
          )}
          <button type="button" className="btn-sm ghost" aria-expanded={open} onClick={onOpen}>{open ? 'أخفِ العيّنة' : 'العيّنة'}</button>
        </div>
      )}
      {open && pick && <Sample key={pick} k={pick} canWrite={canWrite} />}
    </article>
  );
}

function Timeline({ d, byKey, onJump }) {
  return (
    <ol className="mj-timeline" aria-label="رحلة المشارك وبريدها">
      {d.stages.map((s, i) => {
        const lanes = AUDIENCES.filter((a) => s.lanes[a]?.length);
        return (
          <li key={s.key} className="mj-stage" data-stage={s.key}>
            <span className="mj-dot" aria-hidden="true">{i + 1}</span>
            <div>
              <h4>{s.label}</h4>
              <p className="la-muted small">{s.hint}</p>
              {lanes.length === 0 ? <p className="la-muted small">لا بريد في هذه المرحلة.</p> : (
                <div className="mj-lanes">
                  {lanes.map((a) => (
                    <div key={a} className={`mj-lane ${a}`}>
                      <b>{a === 'participant' ? 'يصل المشارك' : `ويصل ${MAIL_AUDIENCE_AR[a]}`}</b>
                      <ul>
                        {s.lanes[a].map((k) => {
                          const t = byKey[k];
                          return (
                            <li key={k}>
                              <button type="button" className="la-link" onClick={() => onJump(k)}>{t.label}</button>
                              <small className="la-muted"> · {t.layer_ar}{t.sent7 != null ? ` · ${t.sent7} في 7 أيام` : ''}</small>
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
  if (!d) return <Spinner />;
  if (!d.success) return <div className="la-err" role="alert">{d.message} <button type="button" className="btn-sm ghost" onClick={load}>حاول مرة أخرى</button></div>;
  const types = d.types || [];
  const shown = who === 'all' ? types : types.filter((t) => t.audience === who);
  const grouped = types.filter((t) => t.layer === 'grouped').length;
  const off = types.filter((t) => t.switch.state === 'off').length;
  const total = d.counts_ready ? types.reduce((n, t) => n + (t.sent7 || 0), 0) : null;
  const jump = (k) => {
    setView('types'); setWho('all'); setOpen(k);
    setTimeout(() => document.getElementById(`mj-${k}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 0);
  };
  return (
    <div className="mj">
      <section className="la-card mj-intro">
        <div className="la-row between">
          <h3>رحلة البريد <small className="la-muted">· {types.length} {countedNoun(types.length, TYPE_NOUN)}</small></h3>
          <button type="button" className="btn-sm ghost" onClick={load}>حدّث</button>
        </div>
        <p className="la-muted small">كل بريد تخرجه المنصة من الفهرس نفسه الذي يصنّف به الخادم كل رسالة: متى يخرج، ولمن، وكيف، وما يحكمه الآن. المفاتيح تُغيَّر في مواضعها.</p>
        <div className="pay-kpis mj-kpis">
          <span><b>{total ?? '·'}</b>أُرسل في آخر {d.days} أيام</span>
          <span><b>{grouped}</b>{countedNoun(grouped, TYPE_NOUN)} في طابور القرار</span>
          <span><b>{off}</b>{countedNoun(off, TYPE_NOUN)} {countedNoun(off, UNSENT_VERB)} الآن</span>
          <span><b>{d.unclassified7 ?? '·'}</b>{d.unclassified7 == null ? MAIL_NOUN[2] : countedNoun(d.unclassified7, MAIL_NOUN)} بلا نوع</span>
        </div>
        {!d.counts_ready && <p className="la-chip warn" role="status">العدّ ينتظر ترحيل نوع الرسالة في سجل البريد، والباقي يعمل.</p>}
        <div className="la-row mj-bar">
          <div className="mj-seg" role="group" aria-label="العرض">
            <button type="button" aria-pressed={view === 'types'} onClick={() => setView('types')}>الأنواع</button>
            <button type="button" aria-pressed={view === 'timeline'} onClick={() => setView('timeline')}>رحلة المشارك</button>
          </div>
          {view === 'types' && (
            <div className="mj-seg" role="group" aria-label="الجمهور">
              <button type="button" aria-pressed={who === 'all'} onClick={() => setWho('all')}>الكل</button>
              {AUDIENCES.map((a) => <button key={a} type="button" aria-pressed={who === a} onClick={() => setWho(a)}>{MAIL_AUDIENCE_AR[a]}</button>)}
            </div>
          )}
        </div>
      </section>
      {view === 'timeline' ? <Timeline d={d} byKey={byKey} onJump={jump} /> : shown.length === 0 ? <Empty compact title="لا أنواع لهذا الجمهور" /> : (
        <div className="mj-grid">
          {shown.map((t) => (
            <TypeCard key={t.key} t={t} canWrite={canWrite} open={open === t.key} onOpen={() => setOpen(open === t.key ? null : t.key)} onRouting={() => onView('routing')} />
          ))}
        </div>
      )}
    </div>
  );
}
