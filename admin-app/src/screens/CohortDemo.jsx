// ════════════════════════════════════════════════════════════════
// الحساب التجريبي للدفعة (تصور الحساب التجريبي 2026-11-19، المرحلة 2): بطاقته في ملف الدفعة
// ════════════════════════════════════════════════════════════════
// لكل دفعة حسابها التجريبي: يُنشأ عند أول فتح من هنا، ويعرض رحلة هذه الدفعة كما يراها أعضاؤها (نسخة برنامجها وخطتها
// ومواعيدها وما أُوقف من مراحلها وجلساتها). سطر الحالة: هل هو قائم، وعند أي مرحلة، ومتى استُعمل آخر مرة ومن فتحه.
// الفتح والروابط للمدير بصلاحية الكتابة، وإعادة الضبط للمدير العام وحده (الخادم هو الحارس). الدفعة المفتوحة حسابها هو
// الحساب التجريبي العام القائم. قبل ترحيل قاعدة البيانات تعرض البطاقة «غير مفعّلة بعد» ولا تفتح شيئًا.
import React, { useCallback, useEffect, useState } from 'react';
import { isSuperAdmin, L } from '../leaders.js';
import { dateTime } from '../dates.js';
import { useUI } from '../ui.jsx';
import { cohortResetConfirmAr, DemoLinks, resetConfirmAr } from '../DemoLinks.jsx';
import { DEMO_DIM_KEYS, DEMO_LEVEL_ASK_AR, DEMO_LEVEL_NONE_AR } from '../../../supabase/functions/leaders-api/demo-stage.js';
import { DIM_AR } from '../../../supabase/functions/leaders-api/labels.js';

/** خيارات قائمة بُعد كما تُعرض: مستويات الدفعة بعددها متاحة، وما ليس فيها رمادي بسببه (تصور «اعرض كما يراه»، المرحلة 1) */
export function levelChoiceRows(options, dim) {
  return (options?.[dim] || []).map((o) => ({ value: o.level, label: o.count ? `${o.title} (${o.count})` : `${o.title}، ${DEMO_LEVEL_NONE_AR}`, disabled: !o.count }));
}

/** سطر الحالة كما يُعرض، من رد admin.demo-cohort */
export function cohortDemoLine(s) {
  if (!s || s.failed) return '';
  if (!s.ready) return 'غير مفعّلة بعد';
  if (s.closed) return s.exists ? 'الدفعة مغلقة وحسابها التجريبي ما زال قائمًا: يحذفه المدير العام بإعادته إلى البداية' : 'الدفعة مغلقة: حُذف حسابها التجريبي عند إغلاقها، ولا يُفتح لدفعة مغلقة';
  if (!s.exists) return 'لم يُنشأ بعد: يُنشأ عند أول فتح';
  return ['قائم', s.stage ? `عند: ${s.stage}` : '', s.last_used_at ? `آخر استعمال ${dateTime(s.last_used_at)}` : 'لم يُستعمل بعد',
    s.last_opened_by ? `آخر فتح من اللوحة ${dateTime(s.last_opened_at)}` : ''].filter(Boolean).join(' · ');
}

/** الحالة شارات قصيرة: القائم ومرحلته وآخر استعمال وآخر فتح. من فتحه يُعرض «الإدارة» وبريده في التلميح وحده */
export function cohortDemoChips(s) {
  if (!s || s.failed) return [];
  if (!s.ready || s.closed || !s.exists) return [{ key: 'state', text: cohortDemoLine(s), tone: s.closed ? 'warn' : '' }];
  return [
    { key: 'state', text: 'قائم', tone: 'ok' },
    s.stage && { key: 'stage', text: `المرحلة: ${s.stage}` },
    { key: 'used', text: s.last_used_at ? `آخر استعمال ${dateTime(s.last_used_at)}` : 'لم يُستعمل بعد' },
    s.last_opened_by && { key: 'opened', text: `فتحته الإدارة ${dateTime(s.last_opened_at)}`, title: s.last_opened_by },
  ].filter(Boolean);
}

export default function CohortDemo({ c, canWrite }) {
  const { toast, confirm } = useUI();
  const [state, setState] = useState(null);
  const [busy, setBusy] = useState(false);
  // «بأي مستوى تريد أن ترى الرحلة؟»: لكل بُعد اختياره، وافتراضيه الأكثر عددًا في الدفعة (من الخادم)
  const [pick, setPick] = useState(null);
  const load = useCallback(async () => {
    const r = await L('admin.demo-cohort', { cohort_id: c.id }).catch((e) => ({ success: false, message: e?.message }));
    const next = r.success ? r : { failed: true, message: r.message, links: [] };
    setState(next);
    return next;
  }, [c.id]);
  useEffect(() => { if (canWrite) load(); }, [load, canWrite]);
  // المقدِّم يعود من نافذة الحساب إلى اللوحة: تُقرأ الحالة من جديد، فالمرحلة وآخر استعمال كما هما الآن
  useEffect(() => {
    if (!canWrite) return undefined;
    const again = () => { load(); };
    window.addEventListener('focus', again);
    return () => window.removeEventListener('focus', again);
  }, [load, canWrite]);
  if (!canWrite) return null;
  const s = state;
  const chosen = pick || s?.level_default || {};
  const hasLevels = !!s?.level_options && (s.members_approved || 0) > 0;
  const levelReady = DEMO_DIM_KEYS.every((d) => chosen[d]);
  const scope = s?.general ? {} : { cohort_id: c.id };
  const open = async () => {
    // النافذة تُفتح فورًا بضغطة المستخدم، ثم يُكتب فيها الرابط، فلا يمنعها المتصفح
    const w = window.open('', '_blank');
    setBusy(true);
    const r = await L('admin.demo-open', scope);
    setBusy(false);
    if (!r.success) { w?.close(); toast(r.message, 'error'); load(); return; }
    if (w) w.location.href = r.url; else location.href = r.url;
    load();
  };
  const reset = async () => {
    // القائمة تُقرأ من جديد قبل السؤال: رابط أنشأه مدير آخر للتو يُذكر باسمه
    const now = await load();
    const links = now?.links || [];
    if (!(await confirm(s.general ? resetConfirmAr(links) : cohortResetConfirmAr(c.name, links), { danger: true, ok: 'أعده إلى البداية' }))) return;
    setBusy(true);
    const r = await L('admin.demo-reset', scope);
    setBusy(false);
    toast(r.success ? 'أُعيد الحساب التجريبي إلى البداية' : r.message, !r.success && 'error');
    load();
  };
  // ضبط المستوى ثم الفتح: يعيد الحساب إلى البداية بتأكيد، ثم يفتحه بالمستوى المختار
  const setLevel = async () => {
    if (!(await confirm(DEMO_LEVEL_ASK_AR, { danger: true, ok: 'غيّر المستوى' }))) return;
    const w = window.open('', '_blank');
    setBusy(true);
    const r = await L('admin.demo-set', { ...scope, levels: chosen });
    if (!r.success) { setBusy(false); w?.close(); toast(r.message, 'error'); load(); return; }
    const o = await L('admin.demo-open', scope);
    setBusy(false);
    if (!o.success) { w?.close(); toast(o.message, 'error'); load(); return; }
    toast(`ضُبط الحساب التجريبي على: ${r.level}`);
    if (w) w.location.href = o.url; else location.href = o.url;
    load();
  };
  const usable = s && !s.failed && s.ready && !s.closed;
  const levelsOn = usable && hasLevels;
  return (
    <section className="cohort-demo" data-testid="cohort-demo" aria-label="الحساب التجريبي للدفعة">
      <header className="cd-head">
        <div className="cd-title">
          <b>الحساب التجريبي لهذه الدفعة</b>
          <p className="la-muted">{s?.general
            ? 'الدفعة المفتوحة حسابها هو الحساب التجريبي العام: يعرض رحلتها، وهو نفسه الذي في «صحة المنصة».'
            : 'يعرض رحلة الدفعة كما يراها أعضاؤها، لشرحها أمامهم.'}</p>
          {!s?.general && <details className="la-more small muted"><summary>ما الذي يعرضه؟</summary><p>يعرض مراحل الدفعة وخطتها ومواعيدها وجلساتها كما يرونها، وفي أعلاه شريط «حساب تجريبي» باسم الدفعة وأدوات التخطي. ليس عضوًا فيها: لا يدخل عددها ولا مقاعدها ولا حضورها ولا تقاريرها، ولا يرى أسماء أعضائها ولا بياناتهم، ولا يصله بريد.</p></details>}
        </div>
        {!s && <p className="la-muted" role="status">تُقرأ حالة الحساب…</p>}
        {s && !s.failed && (
          <div role="status"><ul className={`cd-chips ${usable && s.exists ? 'on' : ''}`} aria-label="حالة الحساب التجريبي" data-testid="cohort-demo-status">
            {cohortDemoChips(s).map((x) => <li key={x.key} className={`la-chip ${x.tone || ''}`} title={x.title}>{x.text}</li>)}
          </ul></div>
        )}
      </header>
      {s?.failed && <p className="la-note" role="status">تعذّرت قراءة حالة الحساب التجريبي الآن. {s.message || 'أعد المحاولة بعد قليل.'}</p>}
      {levelsOn && (
        <div className="cd-card cohort-demo-level" data-testid="cohort-demo-level">
          <div className="cd-card-head">
            <b>بأي مستوى تُعرض الرحلة؟</b>
            {s.level && <span className="la-chip">الآن: {s.level}</span>}
          </div>
          <p className="la-muted small">من مستويات أعضاء الدفعة المعتمدة بعددهم. المستوى غير الموجود في الدفعة لا يُختار.</p>
          <div className="cd-dims">
            {DEMO_DIM_KEYS.map((d) => (
              <label key={d} className="cd-dim">
                <span>{DIM_AR[d]}</span>
                <select value={chosen[d] || ''} disabled={busy} data-testid={`demo-level-${d}`} onChange={(e) => setPick({ ...chosen, [d]: e.target.value })}>
                  {!chosen[d] && <option value="">اختر</option>}
                  {levelChoiceRows(s.level_options, d).map((o) => <option key={o.value} value={o.value} disabled={o.disabled}>{o.label}</option>)}
                </select>
              </label>
            ))}
          </div>
        </div>
      )}
      {s && !s.failed && s.ready && (usable || (isSuperAdmin() && s.exists)) && (
        <div className="cd-actions">
          {levelsOn && <button className="btn-sm primary" type="button" disabled={busy || !levelReady} onClick={setLevel}>اضبط المستوى وافتح</button>}
          {usable && <button className={`btn-sm ${levelsOn ? 'ghost' : 'primary'}`} type="button" disabled={busy} onClick={open}>{levelsOn ? 'افتح الحساب كما هو' : 'افتح الحساب التجريبي'}</button>}
          {isSuperAdmin() && s.exists && <button className="btn-sm danger cd-reset" type="button" disabled={busy} onClick={reset}>أعِده إلى البداية</button>}
        </div>
      )}
      {s && !s.failed && !s.ready && <><p className="la-note" role="status">يُفعَّل بعد تحديث قاعدة البيانات؛ استعمل الحساب العام إلى ذلك الحين.</p><details className="la-more small muted"><summary>كيف يعمل؟</summary><p>الحساب التجريبي لكل دفعة يُفعَّل بعد تحديث قاعدة البيانات، بلا نشر جديد. إلى ذلك الحين استعمل الحساب التجريبي العام من «صحة المنصة»: يعرض رحلة الدفعة المفتوحة.</p></details></>}
      {usable && !s.general && <DemoLinks state={s} load={load} cohort={{ id: c.id, name: c.name }} />}
    </section>
  );
}
