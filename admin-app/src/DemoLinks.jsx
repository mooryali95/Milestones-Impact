// ════════════════════════════════════════════════════════════════
// روابط تجربة حساب العرض (تصور 2026-11-19): رابط باسم مستلمه يُرسل لشخص ليجرّب المنصة بحساب العرض
// ════════════════════════════════════════════════════════════════
// في بطاقة حساب العرض بالنظرة العامة. الرابط برمزه يُعرض مرة واحدة عند الإنشاء (الخادم لا يحفظ إلا بصمته)، والقائمة
// بالروابط النشطة: لمن، ومن أنشأه ومتى، وانتهاؤه وآخر استعمال، وزر الإلغاء. الحساب واحد مشترك الآن، والنص يقول ذلك.
import React, { useCallback, useEffect, useState } from 'react';
import { L } from './leaders.js';
import { dateTime } from './dates.js';
import { useCopy, useUI } from './ui.jsx';
import { DEMO_LINK_DAYS, DEMO_LINK_DEFAULT_DAYS, DEMO_LINK_LABEL_MAX } from '../../supabase/functions/leaders-api/demo-links.js';
import { unitAr } from '../../supabase/functions/leaders-api/count-ar.js';

export const demoDaysAr = (d) => (d === 1 ? 'يوم واحد' : d === 2 ? 'يومان' : `${d} ${unitAr(d, 'أيام', 'يومًا')}`);
// أسماء الروابط النشطة كما تُذكر في تأكيد إعادة الضبط: «مدير الدفعة»، «مسؤول الجهة»
export const linkNamesAr = (links) => (links || []).map((l) => `«${l.label}»`).join('، ');
export const resetConfirmAr = (links) => ((links || []).length
  ? `إعادة الحساب التجريبي إلى البداية؟ تُمسح إجاباته وتقدمه وما تُخطي أو فُتح من مراحله. الحساب واحد مشترك، فتنتهي الآن تجربة من يستعمل ${links.length === 1 ? 'الرابط النشط' : 'الروابط النشطة'}: ${linkNamesAr(links)}. يبقى ${links.length === 1 ? 'رابطه صالحًا ويبدأ' : 'روابطهم صالحة ويبدؤون'} من البداية.`
  : 'إعادة الحساب التجريبي إلى البداية؟ تُمسح إجاباته وتقدمه وما تُخطي أو فُتح من مراحله، ويبدأ العرض التالي من شاشة الدخول.');
// وتأكيد إعادة ضبط حساب دفعة: يسمّي الدفعة، فلا يُظن أنه الحساب العام ولا حساب دفعة أخرى
export const cohortResetConfirmAr = (name, links) => `إعادة الحساب التجريبي لدفعة «${name}» إلى البداية؟ تُمسح إجاباته وتقدمه وما تُخطي أو فُتح من مراحله، ويُنشأ من جديد عند الفتح التالي. حسابات الدفعات الأخرى والحساب العام لا تُمس.${(links || []).length
  ? ` تنتهي الآن تجربة من يستعمل ${links.length === 1 ? 'الرابط النشط' : 'الروابط النشطة'}: ${linkNamesAr(links)}، و${links.length === 1 ? 'يبقى رابطه صالحًا' : 'تبقى روابطهم صالحة'}.` : ''}`;

// القائمة تُقرأ مع فتح البطاقة وبعد كل إنشاء وإلغاء. state: null قبل الوصول، وfailed حين تتعذر القراءة
export function useDemoLinks() {
  const [state, setState] = useState(null);
  const load = useCallback(async () => {
    const r = await L('admin.demo-links').catch((e) => ({ success: false, message: e?.message }));
    setState(r.success ? r : { failed: true, message: r.message, links: [] });
    return r;
  }, []);
  useEffect(() => { load(); }, [load]);
  return { state, load };
}

// cohort: { id, name } لروابط حساب دفعة (في ملفها، تحت عنوان مطويتها)، وبلاه روابط الحساب العام (النظرة العامة)
export function DemoLinks({ state, load, cohort = null }) {
  const { toast, confirm } = useUI();
  const copy = useCopy();
  const [label, setLabel] = useState('');
  const [days, setDays] = useState(DEMO_LINK_DEFAULT_DAYS);
  const [busy, setBusy] = useState(false);
  const [fresh, setFresh] = useState(null);   // { label, url }: الرابط برمزه، يُعرض مرة واحدة
  const links = state?.links || [];
  const create = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    const r = await L('admin.demo-link-create', { label, days, ...(cohort ? { cohort_id: cohort.id } : {}) });
    setBusy(false);
    if (!r.success) return toast(r.message, 'error');
    setFresh({ label: r.link.label, url: r.url });
    setLabel('');
    load();
  };
  const revoke = async (l) => {
    if (!(await confirm(`إلغاء رابط «${l.label}»؟ يتوقف الرابط الآن، وتنتهي تجربة من يستعمله.`, { danger: true, ok: 'ألغِ الرابط' }))) return;
    setBusy(true);
    const r = await L('admin.demo-link-revoke', { id: l.id });
    setBusy(false);
    toast(r.success ? 'أُلغي الرابط' : r.message, !r.success && 'error');
    load();
  };
  return (
    <div className="demo-links" data-testid="demo-links">
      {!cohort && <b>روابط التجربة</b>}
      {cohort ? <><p className="la-muted">رابط تجربة لرحلة هذه الدفعة بحسابها التجريبي المشترك.</p><details className="la-more small muted"><summary>كيف يعمل؟</summary><p>رابط ترسله لشخص ليجرّب رحلة هذه الدفعة بحسابها التجريبي، بلا رمز دخول. يرى شارة «حساب تجريبي» واسم الدفعة، ويتخطى المراحل ويفتحها داخله، ولا يبلغ شيئًا من الإدارة ولا من بيانات أعضاء الدفعة. حساب الدفعة واحد يشترك فيه كل من يُعطى رابطًا لها: ما يفعله أحدهم يراه الباقون. الرابط يتوقف عند إغلاق الدفعة.</p></details></>
      : <><p className="la-muted">رابط تجربة للمنصة بالحساب التجريبي المشترك.</p><details className="la-more small muted"><summary>كيف يعمل؟</summary><p>رابط ترسله لشخص ليجرّب المنصة بالحساب التجريبي، بلا رمز دخول. يرى شارة «حساب تجريبي» ويتخطى المراحل ويفتحها داخله، ولا يبلغ شيئًا من الإدارة. الحساب واحد مشترك الآن: ما يفعله أحدهم يراه الباقون، وإعادته إلى البداية تمسح تجربة الجميع. الروابط وفتحك للعرض لا يُخرج أحدها الآخر.</p></details></>}
      {state?.failed && <p className="la-note" role="status">تعذّرت قراءة الروابط الآن. {state.message || 'أعد المحاولة بعد قليل.'}</p>}
      {state && !state.failed && (
        <>
          <form className="demo-links-form" onSubmit={create}>
            <label>
              <span>لمن الرابط؟</span>
              <input value={label} maxLength={DEMO_LINK_LABEL_MAX} placeholder="اسم أو صفة، مثل: مدير الدفعة" onChange={(e) => setLabel(e.target.value)} required />
            </label>
            <label>
              <span>يصلح</span>
              <select value={days} onChange={(e) => setDays(Number(e.target.value))}>
                {DEMO_LINK_DAYS.map((d) => <option key={d} value={d}>{demoDaysAr(d)}</option>)}
              </select>
            </label>
            <button className="btn-sm primary" type="submit" disabled={busy || label.trim().length < 2}>أنشئ الرابط</button>
          </form>
          {fresh && (
            <div className="la-note demo-links-fresh" role="status">
              <span>رابط «{fresh.label}» جاهز. انسخه الآن: لا يُعرض مرة أخرى.</span>
              <span className="la-row">
                <input readOnly dir="ltr" value={fresh.url} aria-label="رابط التجربة" onFocus={(e) => e.target.select()} />
                <button className="btn-sm primary" type="button" onClick={() => copy(fresh.url, 'نُسخ الرابط')}>انسخ</button>
                <button className="btn-sm ghost" type="button" onClick={() => setFresh(null)}>أخفِه</button>
              </span>
            </div>
          )}
          {links.length === 0 ? <p className="demo-links-empty">لا روابط نشطة. أنشئ رابطًا لمن تريد أن يجرّب.</p> : (
            <ul className="demo-links-list" aria-label="الروابط النشطة">
              {links.map((l) => (
                <li key={l.id}>
                  <div>
                    <b>{l.label}</b>
                    <span className="la-muted">أنشأه <bdi dir="ltr">{l.created_by}</bdi>، {dateTime(l.created_at)}</span>
                    <span className="la-muted">ينتهي {dateTime(l.expires_at)}، {l.last_used_at ? `آخر استعمال ${dateTime(l.last_used_at)}` : 'لم يُستعمل بعد'}</span>
                  </div>
                  <button className="btn-sm ghost" type="button" disabled={busy} onClick={() => revoke(l)} aria-label={`ألغِ رابط ${l.label}`}>ألغِ</button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
