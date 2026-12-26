// ════════════════════════════════════════════════════════════════
// «بطاقات الإجابة» في لوحة المساعد (المرحلة 3، تصور 2026-11-30، قرار المالك)
// ════════════════════════════════════════════════════════════════
// البطاقة سؤال كما يسأله المشارك وصيغه، وكلمات لازمة، ومرجع إلى قسم في الكتاب، وسطر خلاصة اختياري. لا يُكتب الجواب هنا:
// يُعرض للمشارك القسم نفسه حيًا بمستواه. الحفظ مسودة دائمًا، والنشر نسخة ببصمة القسم، ولا يُنشر شيء آليًا.
import React, { useEffect, useState } from 'react';
import { L } from './leaders.js';
import { useUI } from './ui.jsx';
import TableWrap from './TableWrap.jsx';

const STATUS_AR = { draft: 'مسودة', published: 'منشورة', paused: 'موقوفة' };
const SUMMARY_MAX = 300;
const blank = { id: null, title_ar: '', phrasings: '', must_terms: '', module_id: '', section: '', summary_ar: '' };
const formOf = (c) => ({ id: c.id, title_ar: c.title_ar || '', phrasings: (c.phrasings || []).join('\n'), must_terms: (c.must_terms || []).join('\n'),
  module_id: c.module_id || '', section: c.section || '', summary_ar: c.summary_ar || '' });

function CardForm({ init, modules, canWrite, onDone }) {
  const { toast } = useUI();
  const [v, setV] = useState(init);
  const [busy, setBusy] = useState(false);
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
    <form className="stack gd-case-form" onSubmit={save}>
      <label className="of-field"><span className="of-label">العنوان (يراه المشارك في «هل تقصد...؟»)</span>
        <input value={v.title_ar} maxLength={140} disabled={!canWrite} onChange={set('title_ar')} /></label>
      <label className="of-field"><span className="of-label">صيغ السؤال كما يكتبها المشارك (صيغة في كل سطر، وصيغتان عاميتان ترفعان التغطية)</span>
        <textarea rows={4} value={v.phrasings} disabled={!canWrite} onChange={set('phrasings')} /></label>
      <label className="of-field"><span className="of-label">كلمات لازمة (كلمة في كل سطر، لا تُطابق البطاقة سؤالًا يخلو من إحداها)</span>
        <textarea rows={2} value={v.must_terms} disabled={!canWrite} onChange={set('must_terms')} /></label>
      <div className="gd-case-row">
        <label className="of-field"><span className="of-label">الباب</span>
          <select value={v.module_id} disabled={!canWrite} onChange={set('module_id')}><option value="">اختر</option>
            {modules.map((m) => <option key={m.id} value={m.id}>{m.title_ar}</option>)}</select></label>
        <label className="of-field"><span className="of-label">القسم</span>
          <select value={v.section} disabled={!canWrite || !mod} onChange={set('section')}><option value="">اختر</option>
            {(mod?.sections || []).map((k) => <option key={k} value={k}>{k}</option>)}</select></label>
      </div>
      <label className="of-field"><span className="of-label">سطر الخلاصة (اختياري، يظهر فوق القسم ويُخفى إن تغير القسم بعد النشر)</span>
        <textarea rows={2} value={v.summary_ar} disabled={!canWrite} onChange={set('summary_ar')} /></label>
      <span className={`small ${v.summary_ar.length > SUMMARY_MAX ? 'bad' : 'la-muted'}`}>{v.summary_ar.length} / {SUMMARY_MAX}</span>
      {canWrite && <div className="la-row"><button className="btn-sm primary" disabled={busy}>{busy ? 'لحظة…' : 'احفظ مسودة'}</button>
        <button type="button" className="btn-sm" onClick={() => onDone(true)}>إلغاء</button></div>}
    </form>
  );
}

export function GuideAnswers({ draft = null }) {
  const { toast } = useUI();
  const [d, setD] = useState(null);
  const [edit, setEdit] = useState(null);
  const [busy, setBusy] = useState(false);
  const load = () => L('admin.guide-answers', {}).then(setD);
  useEffect(() => { load(); }, []);
  // «حوّلها إلى بطاقة» من «أسئلة بلا إجابة»: مسودة بالسؤال عنوانًا وصيغة، والمرجع يختاره المدير
  useEffect(() => { if (draft?.text) setEdit({ ...blank, title_ar: draft.text.slice(0, 140), phrasings: draft.text }); }, [draft]);
  if (!d) return <p className="la-muted small">لحظة…</p>;
  if (!d.success) return <div className="la-err">{d.message}</div>;
  if (!d.ready) return <p className="la-muted small">لم يُرحَّل جدول البطاقات بعد.</p>;
  const act = async (action, body, done) => {
    setBusy(true);
    const r = await L(action, body);
    setBusy(false);
    if (!r.success) { toast(r.message, 'error'); return; }
    toast(done(r));
    load();
  };
  const modTitle = (id) => (d.modules || []).find((m) => m.id === id)?.title_ar || '';
  const cards = Array.isArray(d.cards) ? d.cards : [];
  const shown = cards.filter((c) => c.status === 'published').length;
  return (
    <div className="stack">
      <p className="la-muted small">يجيب المساعد من البطاقة المنشورة بلا نموذج: يعرض القسم المختار من كتاب المشارك حيًا بمستواه، وتحته سطر المصدر. منشورة الآن {shown} من {cards.length}.</p>
      {d.can_write && <div className="la-row">
        <button type="button" className="btn-sm primary" onClick={() => setEdit({ ...blank })}>بطاقة جديدة</button>
        {d.seedable > 0 && <button type="button" className="btn-sm" disabled={busy}
          onClick={() => act('admin.guide-answer-seed', {}, (r) => `أُضيفت ${r.added} مسودة من حالات «يجيب»، ولا يُنشر شيء منها حتى تراجعه`)}>ابذر {d.seedable} مسودة من التقييم</button>}
      </div>}
      {edit && <CardForm key={edit.id || 'new'} init={edit} modules={d.modules} canWrite={d.can_write} onDone={(cancel) => { setEdit(null); if (!cancel) load(); }} />}
      {cards.length === 0 ? <p className="la-muted small">لا بطاقات بعد.</p> : (
        <TableWrap><table className="la-table" aria-label="بطاقات الإجابة">
          <thead><tr><th>العنوان</th><th>المرجع</th><th>الحال</th><th>النسخة</th><th><span className="sr-only">إجراءات</span></th></tr></thead>
          <tbody>{cards.map((c) => (
            <tr key={c.id}>
              <td>{c.title_ar}<div className="la-muted small">{(c.phrasings || []).length} صيغة{c.seed ? ` · من الحالة ${c.seed}` : ''}</div></td>
              <td>{c.module_id ? `${modTitle(c.module_id)}${c.section ? `: ${c.section}` : ''}` : <span className="la-muted">بلا مرجع</span>}</td>
              <td>
                <span className="la-chip">{STATUS_AR[c.status] || c.status}</span>
                {c.missing && <span className="la-chip bad">مرجع مفقود</span>}
                {c.stale && <span className="la-chip warn">تحتاج مراجعة</span>}
                {c.dirty && <span className="la-chip">تعديل لم يُنشر</span>}
              </td>
              <td>{c.live ? <span className="small">{c.live.version} · {c.live.approved_by}</span> : <span className="la-muted small">لم تُنشر</span>}</td>
              <td>{d.can_write && <div className="la-row">
                <button type="button" className="la-link" onClick={() => setEdit(formOf(c))}>عدّل</button>
                <button type="button" className="la-link" disabled={busy}
                  onClick={() => act('admin.guide-answer-publish', { id: c.id }, (r) => `نُشرت النسخة ${r.version}`)}>{c.live ? 'انشر من جديد' : 'انشر'}</button>
                {c.status === 'published' && <button type="button" className="la-link" disabled={busy} onClick={() => act('admin.guide-answer-status', { id: c.id, status: 'paused' }, () => 'أُوقفت البطاقة')}>أوقف</button>}
                {c.status === 'paused' && c.live && <button type="button" className="la-link" disabled={busy} onClick={() => act('admin.guide-answer-status', { id: c.id, status: 'published' }, () => 'استُؤنفت البطاقة')}>استأنف</button>}
              </div>}</td>
            </tr>
          ))}</tbody>
        </table></TableWrap>
      )}
    </div>
  );
}

const usdOf = (micros) => `${(micros / 1e6).toFixed(2)} دولار`;

/** «أسئلة بلا إجابة» (المرحلة 5): مجمّعة بلا هوية، ولا يظهر سؤال سأله أقل من ثلاثة مشاركين، وتحتها توفير الإجابات المحلية */
export function GuideUnanswered({ canWrite, onConvert }) {
  const [d, setD] = useState(null);
  useEffect(() => { L('admin.guide-unanswered', {}).then(setD); }, []);
  if (!d) return <p className="la-muted small">لحظة…</p>;
  if (!d.success) return <div className="la-err">{d.message}</div>;
  const s = d.savings || {};
  const groups = Array.isArray(d.groups) ? d.groups : [];
  return (
    <div className="stack">
      <p className="small" data-testid="gd-savings">
        {s.local > 0
          ? <>أجاب المساعد محليًا {s.local} مرة في {d.days} يومًا{s.model > 0 ? <>، فوفّر نحو {usdOf(s.saved_micros)} بمتوسط كلفة رد النموذج الفعلية ({usdOf(s.avg_micros)} من {s.model} ردًا)</> : '، ولا ردود من النموذج بعد يُحسب منها التوفير'}.</>
          : <span className="la-muted">لا إجابات محلية في {d.days} يومًا بعد.</span>}
      </p>
      <p className="la-muted small">أسئلة لم يجد لها المساعد جوابًا في {d.days} يومًا، مطبّعة ومجمّعة بلا اسم ولا وقت. لا يظهر سؤال سأله أقل من {d.min} مشاركين.</p>
      {groups.length === 0 ? <p className="la-muted small">لا سؤال تكرر بما يكفي بعد.</p> : (
        <TableWrap><table className="la-table" aria-label="أسئلة بلا إجابة">
          <thead><tr><th>السؤال</th><th>المشاركون</th><th><span className="sr-only">إجراءات</span></th></tr></thead>
          <tbody>{groups.map((g) => (
            <tr key={g.text}>
              <td>{g.text}</td>
              <td>{g.count}</td>
              <td>{canWrite && <button type="button" className="la-link" onClick={() => onConvert({ text: g.text, n: Date.now() })}>حوّلها إلى بطاقة</button>}</td>
            </tr>
          ))}</tbody>
        </table></TableWrap>
      )}
    </div>
  );
}
