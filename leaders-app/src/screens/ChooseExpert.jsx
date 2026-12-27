// ════════════════════════════════════════════════════════════════
// اطلب استشارة: متى احتاجها المشارك، خلال البرنامج أو أثناء بناء المبادرة أو تنفيذها
// ════════════════════════════════════════════════════════════════
// سؤال واحد وزر واحد باسم أنسب خبير (تصور «شكل يناسب كل صفحة»، المرحلة 4د): «ما الذي تحتاجه؟» ثم «أرسل إلى فلان».
// ومن أراد غيره فتح «غيّر الخبير أو الموعد»: نوع الدعم والإطار والموضع، والخبراء الثلاثة من محرك المطابقة.
// يرى الاسم والنبذة فقط. تقييم الخبير يعمل داخل الترتيب ولا يُعرض نجومًا (تصور 360، المرحلة 0ب)؛
// التكلفة والساعات للإدارة.
// الاختيار يُعرض على الخبير مع وصف الحاجة، فإن اعتذر انتقل للتالي آليًا.
// الأدوار والمواضع والحالات كلها من الخادم (labels.js).
import React, { useEffect, useId, useRef, useState } from 'react';
import { call } from '../api.js';
import { CONTACT_EMAIL } from '../../../supabase/functions/leaders-api/labels.js';
import { yearsExpAr } from '../../../supabase/functions/leaders-api/labels.js';
import { initialsOf } from '../initials.js';

// مهلة الرد بالأيام (يومان لا «48 ساعة»): لا يُعرض للمشارك ما يشبه ساعات الخبير أو كلفته، والمهلة ليست منهما
export const replyWithin = (h) => {
  const d = h / 24;
  if (!Number.isInteger(d)) return `${h} ساعة`;
  return d === 1 ? 'يوم' : d === 2 ? 'يومين' : d <= 10 ? `${d} أيام` : `${d} يومًا`;
};
// الحرفان الأولان من الاسم للصورة الرمزية: من initials.js (مصدر واحد مع طابور قرارات الخبير)
export { initialsOf };

// hint: ما يصل الخبير مع الطلب. need: اختيار نوع الحاجة (NeedPicker) حين يُفتح من فصل، مكانه مع بقية ما يُغيَّر.
// titled=false: عنوان المكان فوقه يقول الاسم نفسه، فيبقى هنا لقارئ الشاشة وحده. closable=false: للمكان زر رجوع أو إغلاق خاص به
export default function ChooseExpert({ context = 'program', note: presetNote = '', dimension: presetDim = '', role: presetRole = 'coach', title = 'اطلب استشارة', open: startOpen = false,
  hint = 'يصل ما تكتبه إلى الخبير مع طلبك.', need = null, titled = true, closable = true }) {
  const [d, setD] = useState(null);
  const [form, setForm] = useState({ role: presetRole, dimension: presetDim, context, note: presetNote });
  const [open, setOpen] = useState(startOpen);
  const [busy, setBusy] = useState(false);
  const [stale, setStale] = useState(true);       // قائمة الخبراء تُجلب من جديد: لا يُرسل إلى مرشح الاختيار السابق
  const [failed, setFailed] = useState('');
  const [msg, setMsg] = useState(null);
  const [picked, setPicked] = useState(null);
  const [more, setMore] = useState(false);
  const [asked, setAsked] = useState(false);      // ضغط الإرسال والخانة فارغة
  const uid = useId();
  const seq = useRef(0);
  const said = useRef(null);
  const field = useRef(null);
  const box = useRef(null);
  const now = useRef(form);
  now.current = form;                             // آخر اختيار، لا ما كان لحظة الضغط: يُغيَّر والإرسال جارٍ
  const load = async () => {
    const f = now.current, n = ++seq.current;
    setStale(true); setFailed('');
    const r = await call('experts.suggest', { role: f.role, dimension: f.dimension || null });
    if (n !== seq.current) return;                // رد أقدم من آخر اختيار
    setStale(false);
    // تعثر بعد أول تحميل يبقي ما كتبه المشارك أمامه
    if (r?.success && Array.isArray(r.roles) && Array.isArray(r.requests)) setD({ ...r, candidates: r.candidates || [] }); else setFailed(r?.message || 'تعذّر تحميل الخبراء.');
  };
  useEffect(() => { load(); }, [form.role, form.dimension]);
  useEffect(() => () => { seq.current = -1; }, []);
  useEffect(() => { setForm((f) => ({ ...f, note: presetNote || f.note })); }, [presetNote]);
  // الدور المختار من نوع الحاجة (stuck.js roleForNeed) يتبع تغيّره
  useEffect(() => { setPicked(null); setForm((f) => ({ ...f, role: presetRole })); }, [presetRole]);
  const busyRole = d?.requests.find((x) => x.role === form.role);
  // لا خبير لهذا الاختيار، أو له طلب قائم بالدور نفسه: يُفتح ما يُغيَّر، ولا يُطوى وحده على من يختار
  const stuck = !!d && !stale && (!!busyRole || !d.candidates.length);
  useEffect(() => { if (stuck) setMore(true); }, [stuck]);
  useEffect(() => { if (msg?.ok) said.current?.focus(); }, [msg]);   // النموذج طُوي، فالتركيز على خبر الإرسال
  const again = async () => { box.current?.focus(); await load(); };   // زر المحاولة يزول، فالتركيز على القسم نفسه
  const retry = failed && <p className="small" role="alert">{failed} <button type="button" className="link" onClick={again}>أعد المحاولة</button></p>;
  if (!d) return open ? <section className="cx" ref={box} tabIndex={-1} aria-label={title}>{retry}<p className="small muted" role="status">{failed ? '' : 'جارٍ التحميل…'}</p></section> : null;

  const hours = Number(d.offer_hours) || 48;
  const within = replyWithin(hours);
  const to = d.candidates.find((e) => e.id === picked) || d.candidates[0] || null;
  const choose = async () => {
    if (busy || stale) return;
    if (!form.note.trim()) { setAsked(true); field.current?.focus(); return; }
    // to غائب: «لا خبير متاح الآن»، فيُحفظ الطلب لدى فريق البرنامج بدل أن يضيع (myChoose)
    setBusy(true); setMsg(null);
    const r = await call('experts.choose', { ...form, dimension: form.dimension || null, ...(to ? { expert_id: to.id } : {}) });
    setBusy(false);
    const shut = () => { setOpen(false); setMore(false); setPicked(null); load(); };
    // ما يحدث فعلًا بعد الاختيار: إن اعتذر الخبير أو انقضت مهلته عُرض الطلب على التالي، وحالته تبقى هنا
    if (r.success && !r.expert) { setMsg({ ok: 'وصل طلبك إلى فريق البرنامج مع ما كتبته، ويسنده إلى خبير. تابع حالته هنا.' }); shut(); return; }
    if (r.success) { setMsg({ ok: `أرسلنا طلبك إلى ${r.expert} مع ما كتبته. يصلك بريد حين يقبله، وإن اعتذر أو لم يرد خلال ${within} عرضناه على التالي الأنسب تلقائيًا. تابع حالته هنا.` }); shut(); } else setMsg({ err: r.message });
  };
  // طلبات انتهت بلا خدمة مؤخرًا («لا خبير مطابق» أو ألغاها الفريق): تبقى ظاهرة بسببها، ولا تحجز الدور
  const ended = Array.isArray(d.recent) ? d.recent : [];
  const about = (e) => [e.title || 'خبير البرنامج', e.years ? yearsExpAr(e.years) : null].filter(Boolean).join(' · ');
  const blank = !form.note.trim();

  return (
    <section className="cx" ref={box} tabIndex={-1} aria-labelledby="cx-h">
      <div className="cx-top">
        <h2 id="cx-h" className={titled || !open ? 'as-h3' : 'sr-only'}>{title}</h2>
        {!open && <button type="button" className="btn ghost sm" onClick={() => { setOpen(true); setMsg(null); }}>اطلب الآن</button>}
      </div>
      <p className="cx-said" role="status" tabIndex={-1} ref={said}>{msg?.ok}</p>
      {d.requests.length + ended.length > 0 && (
        <ul className="cx-live">
          {[...d.requests, ...ended].map((x) => (
            <li key={x.id} data-request={x.status}><b>{x.role_ar}</b>{x.dimension ? ` · ${d.dimensions[x.dimension]}` : ''}{x.expert ? <> · {x.expert}{x.title ? ` (${x.title})` : ''}</> : ''} · <span className={ended.includes(x) ? 'cx-st warn' : 'cx-st'}>{x.status_ar}</span>
              {x.note && <small className="muted"> {x.note}</small>}
              {x.hint && <small className="muted cx-hint">{x.hint}</small>}</li>
          ))}
        </ul>
      )}

      {open && (
        <div className="cx-ask">
          <label className="field"><span>ما الذي تحتاجه؟</span>
            <textarea className="input" ref={field} rows={3} maxLength={1000} value={form.note} aria-describedby={`${uid}-h`} aria-invalid={(asked && blank) || undefined} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="مثال: أحتاج مراجعة سجل المخاطر قبل عرضه على الراعي" /></label>
          <p id={`${uid}-h`} className={`small ${asked && blank ? 'bad' : 'muted'}`}>{asked && blank ? 'اكتب ما تحتاجه أولًا ليُعرف كيف نستعد لك.' : hint}</p>

          {busyRole ? (
            <p className="cx-to">لديك طلب {busyRole.role_ar} قائم ({busyRole.status_ar}). {busyRole.hint || ''} اختر نوع دعم آخر في الأثناء إن احتجت.</p>
          ) : (
            <>
              {to ? (
                <p className="cx-to" data-testid="cx-to"><b>{to.full_name}</b><span>{about(to)}</span>
                  <small className="muted">{to === d.candidates[0] ? 'الأنسب لطلبك' : 'اخترته أنت'}{to.team ? ' من فريق دفعتك' : ''}. يرد عادة خلال {within}، وإلا انتقل طلبك للتالي تلقائيًا.</small></p>
              ) : <p className="cx-to">أرسل طلبك وما كتبته إلى فريق البرنامج ليسنده إلى من يخدمه، أو جرّب نوع دعم آخر. وللتواصل المباشر <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.</p>}
              {msg?.err && <p className="small bad" role="alert">{msg.err}</p>}
              {retry}
              <button type="button" className="btn gold cx-send" data-testid={to ? 'cx-send' : 'cx-queue'} aria-disabled={busy || stale || !!failed || blank || undefined} onClick={failed ? undefined : choose}>
                {busy ? 'جارٍ الإرسال…' : to ? `أرسل إلى ${to.full_name}` : 'أرسل طلبك'}</button>
            </>
          )}

          <details className="cx-more" open={more} onToggle={(e) => setMore(e.currentTarget.open)}>
            <summary><span>غيّر الخبير أو الموعد</span></summary>
            <div className="cx-form">
              {need}
              {!busyRole && d.candidates.length > 0 && (
                <fieldset className="cx-opts">
                  <legend>الخبير</legend>
                  {d.candidates.map((e, k) => (
                    <label key={e.id} data-testid="cx-card">
                      <input type="radio" name={`${uid}-e`} checked={to?.id === e.id} onChange={() => setPicked(e.id)} />
                      <span><b>{e.full_name}</b>
                        <small>{about(e)}</small>
                        <small>{[k === 0 && 'الأنسب لطلبك', e.team && 'من فريق دفعتك', ...(e.sectors || []).slice(0, 2)].filter(Boolean).join(' · ')}</small>
                        <small className="cx-bio">{e.bio || 'ملف مختصر: يعرّفك بنفسه حين يقبل طلبك.'}</small></span>
                    </label>
                  ))}
                  {/* كيف نرشّح: التقييم داخل الترتيب ولا يُعرض نجومًا (MATCH_WEIGHTS في logic.js) */}
                  <details className="small muted"><summary>كيف نرشّح؟</summary>
                    <p>نرشّح من فريق دفعتك، ونرتّبهم بتخصصهم في الإطار ومستواك، ثم بوقتهم المتاح هذا الأسبوع، ثم بتقييم المشاركين لجلساتهم، ثم بخبرتهم في قطاعك وبخدمتهم لك من قبل. لا نعرض تقييم الخبير لأنه أداة لجودة الترشيح لا سمعة عامة.</p>
                  </details>
                </fieldset>
              )}
              <label className="field"><span>متى</span>
                <select className="input" value={form.context} onChange={(e) => setForm({ ...form, context: e.target.value })}>
                  {Object.entries(d.contexts).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
                </select></label>
              <label className="field"><span>نوع الدعم</span>
                <select className="input" value={form.role} onChange={(e) => { setPicked(null); setForm({ ...form, role: e.target.value }); }}>
                  {d.roles.map((r) => <option key={r.key} value={r.key}>{r.title}: {r.hint}</option>)}
                </select></label>
              <label className="field"><span>الإطار</span>
                <select className="input" value={form.dimension} onChange={(e) => { setPicked(null); setForm({ ...form, dimension: e.target.value }); }}>
                  <option value="">أي إطار</option>
                  {Object.entries(d.dimensions).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
                </select></label>
            </div>
          </details>
          {closable && <button type="button" className="link" onClick={() => { setOpen(false); setMsg(null); }}>إغلاق</button>}
        </div>
      )}
    </section>
  );
}
