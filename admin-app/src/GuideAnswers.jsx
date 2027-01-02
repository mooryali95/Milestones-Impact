// ════════════════════════════════════════════════════════════════
// «بطاقات الإجابة» في لوحة المساعد (المرحلة 3، تصور 2026-11-30، قرار المالك)
// ════════════════════════════════════════════════════════════════
// البطاقة سؤال كما يسأله المشارك وصيغه، وكلمات لازمة، ومرجع إلى قسم في الكتاب، وسطر خلاصة اختياري. لا يُكتب الجواب هنا:
// يُعرض للمشارك القسم نفسه حيًا بمستواه. الحفظ مسودة دائمًا، والنشر نسخة ببصمة القسم، ولا يُنشر شيء آليًا.
import React, { useEffect, useRef, useState } from 'react';
import { L } from './leaders.js';
import { LoadError, useUI } from './ui.jsx';
import { useLeaveGuard } from './leave-guard.js';
import { countAr, daysCountAr } from '../../supabase/functions/leaders-api/labels.js';
import { StagePage } from './Stage.jsx';
import { unitAr } from '../../supabase/functions/leaders-api/count-ar.js';

const STATUS_AR = { draft: 'مسودة', published: 'منشورة', paused: 'موقوفة' };
const SUMMARY_MAX = 300;
const blank = { id: null, title_ar: '', phrasings: '', must_terms: '', module_id: '', section: '', summary_ar: '' };
const formOf = (c) => ({ id: c.id, title_ar: c.title_ar || '', phrasings: (c.phrasings || []).join('\n'), must_terms: (c.must_terms || []).join('\n'),
  module_id: c.module_id || '', section: c.section || '', summary_ar: c.summary_ar || '' });
const cardsAr = (n) => countAr(n, 'بطاقة واحدة', 'بطاقتان', 'بطاقات', 'بطاقة');

function CardForm({ init, modules, canWrite, onDone, leave }) {
  const { toast, confirm } = useUI();
  const [v, setV] = useState(init);
  const [busy, setBusy] = useState(false);
  // المحوّلة من سؤال بلا إجابة تُملأ قبل أن يكتب أحد، فهي تعديل من أولها
  const dirty = Object.keys(v).some((k) => v[k] !== (init.id ? init : blank)[k]);
  const mayLeave = useLeaveGuard(dirty, confirm, 'في بطاقة الإجابة');
  useEffect(() => { leave.current = mayLeave; return () => { leave.current = null; }; }, []); // eslint-disable-line
  const head = useRef(null);
  useEffect(() => { head.current?.focus(); }, []);
  const set = (k) => (e) => setV({ ...v, [k]: e.target.value, ...(k === 'module_id' ? { section: '' } : {}) });
  const mod = modules.find((m) => m.id === v.module_id);
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    const r = await L('admin.guide-answer-save', { ...v, id: v.id || undefined, phrasings: v.phrasings.split('\n'), must_terms: v.must_terms.split('\n'), module_id: v.module_id || null, section: v.section || null });
    setBusy(false);
    if (!r.success) { toast(r.message, 'error'); return; }
    toast('حُفظت مسودة. المنشور يبقى كما اعتُمد حتى تنشرها');
    onDone();
  };
  return (
    <form className="gx-form" onSubmit={save} aria-label={init.id ? `تعديل البطاقة: ${init.title_ar}` : 'بطاقة جديدة'}>
      <label className="gx-f"><span>العنوان (يراه المشارك في «هل تقصد...؟»)</span>
        <input ref={head} value={v.title_ar} maxLength={140} disabled={!canWrite} onChange={set('title_ar')} /></label>
      <label className="gx-f"><span>صيغ السؤال كما يكتبها المشارك (صيغة في كل سطر، وصيغتان عاميتان ترفعان التغطية)</span>
        <textarea rows={4} value={v.phrasings} disabled={!canWrite} onChange={set('phrasings')} /></label>
      <label className="gx-f"><span>كلمات لازمة (كلمة في كل سطر، لا تُطابق البطاقة سؤالًا يخلو من إحداها)</span>
        <textarea rows={2} value={v.must_terms} disabled={!canWrite} onChange={set('must_terms')} /></label>
      <div className="gx-form-row">
        <label className="gx-f"><span>الباب</span>
          <select value={v.module_id} disabled={!canWrite} onChange={set('module_id')}><option value="">اختر</option>
            {modules.map((m) => <option key={m.id} value={m.id}>{m.title_ar}</option>)}</select></label>
        <label className="gx-f"><span>القسم</span>
          <select value={v.section} disabled={!canWrite || !mod} onChange={set('section')}><option value="">اختر</option>
            {(mod?.sections || []).map((k) => <option key={k} value={k}>{k}</option>)}</select></label>
      </div>
      <label className="gx-f"><span>سطر الخلاصة (اختياري، يظهر فوق القسم ويُخفى إن تغير القسم بعد النشر)</span>
        <textarea rows={2} value={v.summary_ar} disabled={!canWrite} onChange={set('summary_ar')} /></label>
      <p className={`gx-count${v.summary_ar.length > SUMMARY_MAX ? ' is-over' : ''}`}><bdi dir="ltr">{v.summary_ar.length} / {SUMMARY_MAX}</bdi></p>
      <div className="stg-line-acts">{canWrite && <button className="stg-do" disabled={busy}>{busy ? 'لحظة…' : 'احفظ مسودة'}</button>}
        <button type="button" className="stg-act quiet" onClick={async () => { if (await mayLeave()) onDone(true); }}>إلغاء</button></div>
    </form>
  );
}

export function GuideAnswers({ draft = null }) {
  const { toast } = useUI();
  const [d, setD] = useState(null);
  const [edit, setEdit] = useState(null);
  const [busy, setBusy] = useState(false);
  const leave = useRef(null), box = useRef(null);
  const load = () => L('admin.guide-answers', {}).then(setD);
  useEffect(() => { load(); }, []);
  // بطاقة مفتوحة بتعديل لم يُحفظ تُسأل قبل أن تحل محلها أخرى
  const openForm = async (x) => { if (leave.current && !(await leave.current())) return; setEdit({ ...x, n: Date.now() }); };
  // «حوّلها إلى بطاقة» من «أسئلة بلا إجابة»: مسودة بالسؤال عنوانًا وصيغة، والمرجع يختاره المدير
  useEffect(() => { if (draft?.text) { box.current?.scrollIntoView?.({ block: 'start' }); openForm({ ...blank, title_ar: draft.text.slice(0, 140), phrasings: draft.text }); } }, [draft]); // eslint-disable-line
  if (!d) return <p className="gx-lead-p" role="status">لحظة…</p>;
  if (!d.success) return <LoadError message={d.message} onRetry={() => { setD(null); load(); }} />;
  if (d.ready === false) return <p className="gx-lead-p">لم يُرحَّل جدول البطاقات بعد</p>;
  const act = async (action, body, done) => {
    setBusy(true);
    const r = await L(action, body);
    setBusy(false);
    if (!r.success) { toast(r.message, 'error'); return; }
    toast(done(r));
    load();
  };
  const cards = Array.isArray(d.cards) ? d.cards : null, modules = Array.isArray(d.modules) ? d.modules : [];
  if (!cards) return <p className="gx-lead-p">لم تصل بطاقات الإجابة</p>;
  const modTitle = (id) => modules.find((m) => m.id === id)?.title_ar || 'باب لم يصل اسمه';
  const shown = cards.filter((c) => c.status === 'published').length;
  const form = (e) => { const { n, ...init } = e; return <CardForm key={`${e.id || 'new'}-${n}`} init={init} modules={modules} canWrite={d.can_write} leave={leave} onDone={(cancel) => { setEdit(null); if (!cancel) load(); }} />; };
  return (
    <section aria-labelledby="gd-cards-h" ref={box}>
      <div className="gx-lead">
        <h2 id="gd-cards-h">{!cards.length ? 'لا بطاقات بعد' : shown === cards.length ? `${cardsAr(shown)}، وكلها منشورة` : shown ? `${cardsAr(shown)} ${shown === 2 ? 'منشورتان' : 'منشورة'} من ${cards.length}` : `${cardsAr(cards.length)}، ولا منشورة`}</h2>
        {d.can_write && <div className="stg-line-acts">
          <button type="button" className="stg-act" onClick={() => openForm(blank)}>بطاقة جديدة</button>
          {d.seedable > 0 && <button type="button" className="stg-act" disabled={busy}
            onClick={() => act('admin.guide-answer-seed', {}, (r) => `أُضيفت من حالات «يجيب»: ${countAr(r.added, 'مسودة واحدة', 'مسودتان', 'مسودات', 'مسودة')}، ولا يُنشر شيء منها حتى تراجعه`)}>أضف {countAr(d.seedable, 'مسودة واحدة', 'مسودتين', 'مسودات', 'مسودة')} من أسئلة الاختبار</button>}
        </div>}
      </div>
      {edit && !edit.id && form(edit)}
      <ul className="stg-rows gx-cards" aria-label="بطاقات الإجابة">{cards.map((c) => {
        const notes = [c.missing && 'مرجع مفقود', c.stale && 'تحتاج مراجعة', c.dirty && 'تعديل لم يُنشر'].filter(Boolean);
        return (
          <li key={c.id} className={edit?.id === c.id ? 'is-open' : undefined}>
            <div className="stg-n">{c.title_ar || 'بلا عنوان'}<small title={c.seed ? `من سؤال الاختبار ${c.seed}` : undefined}>{countAr((c.phrasings || []).length, 'صيغة واحدة', 'صيغتان', 'صيغ', 'صيغة')}، {c.module_id ? `${modTitle(c.module_id)}${c.section ? `: ${c.section}` : ''}` : 'بلا مرجع'}</small></div>
            <p className="gx-state" data-on={c.status === 'published' ? 'yes' : undefined}><b>{STATUS_AR[c.status] || 'حالها لم تصل'}</b>{c.live ? `، النسخة ${c.live.version}` : '، لم تُنشر'}
              {notes.length > 0 && <em>{notes.join('، ')}</em>}
              {c.live?.approved_by && <small><span className="sr-only">نشرها </span><bdi dir="ltr">{c.live.approved_by}</bdi></small>}</p>
            {d.can_write && <div className="stg-line-acts" role="group" aria-label={`أفعال: ${c.title_ar}`}>
              <button type="button" className="stg-act" onClick={() => openForm(formOf(c))}>عدّل</button>
              <button type="button" className="stg-act" disabled={busy} onClick={() => act('admin.guide-answer-publish', { id: c.id }, (r) => `نُشرت النسخة ${r.version}`)}>{c.live ? 'انشر من جديد' : 'انشر'}</button>
              {c.status === 'published' && <button type="button" className="stg-act quiet" disabled={busy} onClick={() => act('admin.guide-answer-status', { id: c.id, status: 'paused' }, () => 'أُوقفت البطاقة')}>أوقف</button>}
              {c.status === 'paused' && c.live && <button type="button" className="stg-act quiet" disabled={busy} onClick={() => act('admin.guide-answer-status', { id: c.id, status: 'published' }, () => 'استُؤنفت البطاقة')}>استأنف</button>}
            </div>}
            {edit?.id === c.id && <div className="gx-ref">{form(edit)}</div>}
          </li>
        );
      })}</ul>
    </section>
  );
}

const usdOf = (micros) => `${((Number(micros) || 0) / 1e6).toFixed(2)} دولار`;

/** «أسئلة بلا إجابة» (المرحلة 5): مجمّعة بلا هوية، ولا يظهر سؤال سأله أقل من ثلاثة مشاركين. d: رد admin.guide-unanswered */
export function GuideUnanswered({ d, canWrite, onConvert, onRetry }) {
  if (!d) return <p className="stg-m" role="status">لحظة…</p>;
  if (!d.success) return <LoadError message={d.message} onRetry={onRetry} />;
  const groups = Array.isArray(d.groups) ? d.groups : null;
  if (!groups) return <p className="stg-m">لم تصل الأسئلة.</p>;
  return (
    <>
      <p className="stg-m">لم يجد لها المساعد جوابًا في {daysCountAr(d.days)}، بلا اسم ولا وقت. لا يظهر سؤال سأله أقل من {countAr(d.min, 'مشارك واحد', 'مشاركَين', 'مشاركين', 'مشاركًا')}.</p>
      {!groups.length ? <p>لا سؤال تكرر بما يكفي بعد.</p> : (
        <ul className="stg-rows gx-un" aria-label="أسئلة بلا إجابة">{groups.map((g) => (
          <li key={g.text}>
            <p className="stg-v"><bdi>{g.count}</bdi> <small>{unitAr(g.count, 'مشاركين', 'مشاركًا')}</small></p>
            <p className="stg-n">{g.text}</p>
            {canWrite && <button type="button" className="stg-act" onClick={() => onConvert({ text: g.text, n: Date.now() })}>حوّلها إلى بطاقة</button>}
          </li>
        ))}</ul>
      )}
    </>
  );
}

function Savings({ d }) {
  if (!d?.success || !d.savings) return null;
  const s = d.savings;
  return (
    <section className="stg-sec" aria-labelledby="gd-sav-h" data-testid="gd-savings">
      <h2 id="gd-sav-h">أجاب بلا نموذج</h2>
      {s.local > 0 ? <>
        <p className="gx-score">{s.local} <small>في {daysCountAr(d.days)}</small></p>
        <p className="stg-m">{s.model > 0 ? `وفّر نحو ${usdOf(s.saved_micros)}، بمتوسط ${usdOf(s.avg_micros)} لرد النموذج في ${countAr(s.model, 'رد واحد', 'ردّين', 'ردود', 'ردًا')}` : 'ولا ردود من النموذج بعد يُحسب منها التوفير'}</p>
      </> : <p className="stg-m">لا إجابات محلية في {daysCountAr(d.days)} بعد.</p>}
    </section>
  );
}

/** لسان «بطاقات الإجابة»: البطاقات، وتحتها ما تكرر سؤاله بلا جواب، وبجوارهما كيف تعمل وما وفّرته */
export default function AnswersTab({ canWrite }) {
  const [un, setUn] = useState(null);
  const [draft, setDraft] = useState(null);
  const load = () => { setUn(null); L('admin.guide-unanswered', {}).then(setUn); };
  useEffect(load, []);
  const side = <>
    <section><h2>كيف تعمل البطاقة</h2><p>يجيب المساعد منها بلا نموذج: يعرض القسم المختار من كتاب المشارك بمستواه، وتحته مصدره. ولا يُنشر شيء آليًا.</p></section>
    <Savings d={un} />
  </>;
  return (
    <StagePage className="gx-pg" side={side} sideLabel="عن البطاقات">
      <GuideAnswers draft={draft} />
      <section className="stg-sec" aria-labelledby="gd-un-h"><h2 id="gd-un-h">أسئلة بلا إجابة</h2><GuideUnanswered d={un} canWrite={canWrite} onConvert={setDraft} onRetry={load} /></section>
    </StagePage>
  );
}
