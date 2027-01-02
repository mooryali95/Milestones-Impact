// ════════════════════════════════════════════════════════════════
// واجهات مشتركة: الإشعار السريع، ونافذة التأكيد والإدخال، وسلوك كل نافذة حوارية
// ════════════════════════════════════════════════════════════════
// useUI().toast(نص) · toast(نص, 'error') لما تعذّر · await useUI().confirm(نص, {danger}) · await useUI().prompt(نص, قيمة)
// confirm بـlines: سطور تحت السؤال (نص، أو { text, tone: 'warn' })، وبـcheck: { label, help?, checked } مربع اختيار داخل النافذة،
// فيعود التأكيد بـ{ checked } بدل true (اختيار «أبلغ المدعوين» قبل إلغاء جلسة)
// no: اسم زر التراجع حين يلتبس «إلغاء» بالفعل نفسه («أبقِها سارية»). need: رسالة الحقل المطلوب في prompt، فلا تُغلق النافذة قبل كتابته
// useEscape(إغلاق) ← Esc يغلق العليا وحدها · useUnsavedGuard(تغيّرت؟, إغلاق) ← إغلاق يسأل قبل أن يضيع ما كُتب، والرجوع وإعادة التحميل محميان
// التركيز في كل نافذة role="dialog" aria-modal="true" من useModalFocus (shared/ui/modal-focus.js) يُركَّب هنا، بلا سطر في النافذة نفسها.
import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { hardReload, isChunkError, reloadOnce } from './lazy-retry.js';
import { dayLong, riyadhWhen } from './dates.js';
import { phoneUiNow, usePhoneUi } from './mobile-ui.js';
import { useModalFocus } from '../../shared/ui/modal-focus.js';
import { useUnsavedFlag } from '../../shared/ui/unsaved-registry.js';
import { LEVELS, PARTICIPANT_STATUS, PARTICIPANT_STATUS_TONE } from '../../supabase/functions/leaders-api/labels.js';

const Ctx = createContext(null);
export const useUI = () => useContext(Ctx);

// التركيز في النوافذ الحوارية من الوحدة المشتركة مع تطبيق القادة (shared/ui/modal-focus.js)

function Dialog({ d, onDone }) {
  const [value, setValue] = useState(d.value || '');
  const [checked, setChecked] = useState(d.check ? d.check.checked !== false : false);
  const field = useRef(null);
  const no = useRef(null);
  const yes = useRef(null);
  // التركيز الأول بحسب النوع: الحقل، أو «إلغاء» في الخطِر، أو «تأكيد». حبسه وعودته إلى ما فتحها من useModalFocus
  useEffect(() => {
    (field.current || (d.danger ? no.current : yes.current))?.focus();
    field.current?.select();
  }, [d]);
  const [missing, setMissing] = useState(false);
  const accept = () => {
    if (d.input && d.need && !value.trim()) { setMissing(true); field.current?.focus(); return; }
    onDone(d.input ? value : d.check ? { checked } : true);
  };
  const cancel = () => onDone(d.input ? null : false);
  useEscape(cancel);
  const key = (e) => {
    if (e.key === 'Enter' && e.target !== no.current) { e.preventDefault(); accept(); }
  };
  return (
    <div className="mid-ov" onMouseDown={(e) => e.target === e.currentTarget && cancel()} onKeyDown={key}>
      <div className="mid-box" role={d.input ? 'dialog' : 'alertdialog'} aria-modal="true" aria-labelledby="mid-msg">
        <p className="mid-msg" id="mid-msg">{d.msg}</p>
        {/* سطور الأثر تحت السؤال (معاينة قبل الحفظ): كل سطر جملة برقمها */}
        {d.lines?.length > 0 && <ul className="mid-lines" data-testid="confirm-lines">{d.lines.map((x) => (typeof x === 'string' ? <li key={x}>{x}</li> : <li key={x.text} className={x.tone === 'warn' ? 'warn' : ''}>{x.tone === 'warn' && <span aria-hidden="true">! </span>}{x.text}</li>))}</ul>}
        {d.check && (
          <label className="mid-check" data-testid="confirm-check">
            <input type="checkbox" checked={checked} aria-describedby={d.check.help ? 'mid-check-help' : undefined} onChange={(e) => setChecked(e.target.checked)} />
            <span><b>{d.check.label}</b>{d.check.help && <small id="mid-check-help">{d.check.help}</small>}</span>
          </label>
        )}
        {d.input && <input ref={field} className="mid-in" value={value} aria-required={d.need ? true : undefined} aria-invalid={missing || undefined} aria-describedby={missing ? 'mid-need' : undefined} onChange={(e) => { setValue(e.target.value); setMissing(false); }} />}
        {missing && <p id="mid-need" className="mid-need" role="alert">{d.need}</p>}
        <div className="mid-act">
          <button ref={yes} className={`mid-btn ${d.danger ? 'danger' : 'ok'}`} onClick={accept}>{d.ok || 'تأكيد'}</button>
          {/* only: خبر يُقرأ لا سؤال، فزر واحد */}
          {!d.only && <button ref={no} className="mid-btn" onClick={cancel}>{d.no || 'إلغاء'}</button>}
        </div>
      </div>
    </div>
  );
}

export function UIProvider({ children }) {
  const [msg, setMsg] = useState('');
  const [failed, setFailed] = useState('');
  const [dialog, setDialog] = useState(null);
  const timer = useRef(null);

  // toast(نص) نجاح يمر ويختفي. toast(نص, 'error') تعذّر يبقى حتى يُغلق أو تأتي نتيجة بعده، فلا يفوت من لم ينظر في لحظته.
  // toast(r.success ? تم : r.message, !r.success && 'error') للصيغة الواحدة
  const toast = useCallback((m, kind) => {
    clearTimeout(timer.current);
    if (kind === 'error') { setMsg(''); setFailed(String(m || 'تعذّر التنفيذ، حاول مرة أخرى').replace(/^❌\s*/, '')); return; }
    setFailed('');
    setMsg(m);
    timer.current = setTimeout(() => setMsg(''), 2500);
  }, []);
  // لكل سؤال مفتاحه: سؤال يتبع سؤالًا مباشرة (تأكيد ثم اسم) نافذة جديدة بقيمتها الأولى، لا الأولى بحالتها
  const seq = useRef(0);
  const ask = useCallback((d) => new Promise((resolve) => {
    const id = (seq.current += 1);
    // سؤال حلّ محل سؤال مفتوح: الأول يُجاب بالإلغاء، فلا يبقى من ينتظره معلقًا
    setDialog((open) => { open?.resolve(open.input ? null : false); return { ...d, resolve, id }; });
  }), []);
  const confirm = useCallback((m, o = {}) => ask({ msg: m, ...o }), [ask]);
  const prompt = useCallback((m, value = '', o = {}) => ask({ msg: m, value, input: true, ...o }), [ask]);

  useModalFocus();

  return (
    <Ctx.Provider value={{ toast, confirm, prompt }}>
      {children}
      {dialog && <Dialog key={dialog.id} d={dialog} onDone={(v) => { dialog.resolve(v); setDialog((open) => (open?.id === dialog.id ? null : open)); }} />}
      <div className={`toast${msg ? ' show' : ''}`} role="status" aria-live="polite">{msg}</div>
      {failed && (
        <div className="toast show fail" role="alert" data-testid="toast-error">
          <span>{failed}</span>
          <button type="button" onClick={() => setFailed('')}>إغلاق</button>
        </div>
      )}
    </Ctx.Provider>
  );
}

// حقل التاريخ يُقرأ بعده يومه واسمه بالعربية، فلا يلتبس اليوم بالشهر أيًّا كانت لغة المتصفح (المرحلة الثانية، اعتماد المالك 2027-01-02).
// time: قيمة بوقت (datetime-local) تُقرأ بتوقيت الرياض
export const DateRead = ({ v, time = false }) => <small className="dy-date">{v ? (time ? riyadhWhen(v) && `${riyadhWhen(v)} بتوقيت الرياض` : dayLong(v)) : ''}</small>;

// حقل تاريخ فارغ: «اختر اليوم» مكان صيغة المتصفح (dialogs.css)
export const dateHint = (v, time = false) => (v ? {} : { 'data-empty': time ? 'اختر اليوم والوقت' : 'اختر اليوم' });

// Esc يغلق آخر نافذة فُتحت وحدها: كل نافذة تسجّل إغلاقها عند فتحها، فالتأكيد فوق النموذج يُلغى ولا يُغلق النموذج تحته.
// كان الشرط «لا .mid-box في الصفحة»، فلا تُغلق بـEsc أبدًا نافذة صندوقها نفسه .mid-box (إعادة إصدار الشهادة).
// يُسجَّل مرة عند الفتح ويُقرأ آخر إغلاق من المرجع، فإعادة رسم النافذة لا تنقلها فوق ما فُتح بعدها.
const escapes = [];
const onEscape = (e) => {
  if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing || !escapes.length) return;
  e.preventDefault();
  escapes[escapes.length - 1].current?.();
};
export function useEscape(onClose, active = true) {
  const fn = useRef(onClose);
  useLayoutEffect(() => { fn.current = onClose; });
  // قبل الرسم لا بعده: نافذة أُغلقت الآن لا تبتلع Esc التالي عن التي تحتها
  useLayoutEffect(() => {
    if (!active) return undefined;
    if (!escapes.length) document.addEventListener('keydown', onEscape);
    escapes.push(fn);
    return () => {
      escapes.splice(escapes.lastIndexOf(fn), 1);
      if (!escapes.length) document.removeEventListener('keydown', onEscape);
    };
  }, [active]);
}

// تنبيه المتصفح قبل إعادة التحميل أو مغادرة الصفحة ما دام في النموذج تعديل لم يُحفظ
export function useBeforeUnload(dirty) {
  useEffect(() => {
    if (!dirty) return undefined;
    const h = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);
}

// إيماءة الرجوع وزره يغلقان الورقة المفتوحة بدل تغيير الصفحة تحتها (تصور الإدارة على الهاتف، المرحلة 4).
// عند الفتح يُضاف إلى سجل المتصفح قيد بالعنوان نفسه يحمل علامة الورقة، فالرجوع يزيله وحده ولا يغيّر الشاشة.
// الرجوع يعيد العلامة ثم يطلب الإغلاق: إن أُلغي (تأكيد التعديلات) بقيت الورقة وعلامتها، وإن أُغلقت أُزيل القيد عند التفكيك.
// العليا وحدها تستجيب، كـEsc. وهو من طبقة الهاتف: يعمل بالعلم وعرض الهاتف معًا (usePhoneUi)، فالحاسوب ومن أطفأ العلم
// يبقى رجوعهم كما كان قبل الطبقة.
// ورقة تُغلق وتُفتح أخرى في الرسم نفسه (اختيار النوع ثم لوحته) ترث قيدها بدل رجوع غير متزامن يغلق الجديدة.
const sheets = [];
const orphans = new Set();
let sheetSeq = 0;
let ignorePops = 0;
const pageOf = () => window.location.hash.split('?')[0];
const markSheet = (id) => {
  try {
    const st = window.history.state || {};
    if (orphans.has(st.adminSheet)) { orphans.delete(st.adminSheet); window.history.replaceState({ ...st, adminSheet: id }, '', window.location.href); }
    else window.history.pushState({ ...st, adminSheet: id }, '', window.location.href);
  } catch { /* سجل غير متاح */ }
};
const onSheetPop = () => {
  if (ignorePops) { ignorePops -= 1; return; }
  const top = sheets[sheets.length - 1];
  if (!top || window.history.state?.adminSheet === top.id) return;
  // قيد الورقة بعنوان صفحتها، فالرجوع لا يغيّر الصفحة. وصفحة أخرى انتقال من داخل الورقة (أنشأت برنامجًا ففُتحت لوحته) لا رجوع:
  // المتصفح يعلنه قبل أن تُفكَّك الورقة، فلا يُسأل صاحبها عن تعديل حُفظ
  if (pageOf() !== top.page) return;
  markSheet(top.id);
  top.fn.current?.();
};
export function useBackClose(onClose, active = true) {
  const fn = useRef(onClose);
  useLayoutEffect(() => { fn.current = onClose; });
  const on = usePhoneUi() && active;
  useEffect(() => {
    if (!on || typeof window === 'undefined' || !window.history?.pushState) return undefined;
    const id = `s${++sheetSeq}`;
    markSheet(id);
    if (!sheets.length) window.addEventListener('popstate', onSheetPop);
    const me = { id, fn, page: pageOf() };
    sheets.push(me);
    return () => {
      sheets.splice(sheets.lastIndexOf(me), 1);
      if (!sheets.length) window.removeEventListener('popstate', onSheetPop);
      if (window.history.state?.adminSheet !== id) return;
      orphans.add(id);
      setTimeout(() => {
        if (!orphans.delete(id) || window.history.state?.adminSheet !== id) return;
        if (sheets.length) ignorePops += 1;
        try { window.history.back(); } catch { /* لا شيء */ }
      }, 0);
    };
  }, [on]);
}

// خطاف الحماية المشترك لكل محرر يعدّل بيانات: إغلاق يسأل قبل أن يضيع ما كُتب (Esc والنقر خارجها و«إلغاء»، والرجوع في طبقة الهاتف)،
// وتنبيه المتصفح عند إعادة التحميل، وتسجيل التعديل فلا يقع تحديث تلقائي تحته (shared/ui/unsaved-registry.js، المرحلة 5).
// open=false لورقة تُعرض داخل شاشة ولم تُفتح بعد، فلا يُضاف قيد الرجوع.
export function useUnsavedGuard(dirty, onClose, { open = true, back = true } = {}) {
  const { confirm } = useUI();
  useUnsavedFlag(dirty);
  useBeforeUnload(!!dirty && open);
  const close = async () => {
    if (dirty && !(await confirm('لديك تعديلات لم تُحفظ. إغلاق دون حفظ؟', { danger: true, ok: 'إغلاق دون حفظ' }))) return;
    onClose();
  };
  useBackClose(close, open && back);
  return close;
}
// الاسم القديم باقٍ لكل النوافذ التي تستعمله
export const useGuardedClose = (dirty, onClose, opts) => useUnsavedGuard(dirty, onClose, opts);

// النص المخفي هو ما يُقرأ عند ظهورها: role="status" يعلن محتواه لا اسمه
export const Spinner = () => <div className="spinner" role="status"><span className="sr-only">جارٍ التحميل</span></div>;
// هيكل صفوف للتحميل الأول في جدول (مشترك): يحجز الارتفاع فلا تقفز الصفحة، ويعلن التحميل مرة واحدة
export function SkeletonRows({ rows = 6, cols = 5 }) {
  return Array.from({ length: rows }, (_, i) => (
    <tr key={i} className="sk-row" aria-hidden={i > 0 || undefined}>
      {Array.from({ length: cols }, (__, j) => <td key={j}>{i === 0 && j === 0 && <span className="sr-only">جارٍ التحميل</span>}<span className="sk" /></td>)}
    </tr>
  ));
}
// خطأ تحميل (مشترك): role=alert وزر إعادة. stale=true حين تبقى البيانات السابقة ظاهرة تحته
export function LoadError({ message, onRetry, stale = false }) {
  return (
    <div className="load-err" role="alert">
      <span>{stale ? 'تعذّر التحديث، والظاهر آخر ما حُمّل' : 'تعذّر تحميل البيانات'}{message ? `: ${message}` : ''}</span>
      {onRetry && <button className="btn-sm ghost" type="button" onClick={onRetry}>حاول مرة أخرى</button>}
    </div>
  );
}

// فعل لم يتم (مشترك): سطر ثابت بجوار الزر الذي فشل، يبقى حتى تنجح المحاولة أو يُغيَّر المكتوب. ما كُتب لا يُمس.
// lead: ما لم يحدث («لم يُحفظ» افتراضًا، «لم يصل قرارك»). onRetry: يعيد الفعل نفسه
export function ActionError({ message, lead = 'لم يُحفظ', onRetry, busy = false }) {
  if (!message) return null;
  return (
    <div className="act-err" role="alert">
      <span>{lead ? `${lead}: ` : ''}{message}</span>
      {onRetry && <button className="btn-sm ghost" type="button" disabled={busy} onClick={onRetry}>حاول مرة أخرى</button>}
    </div>
  );
}

// حالة فارغة واحدة لكل الشاشات: ماذا يظهر هنا، ولماذا هو فارغ، وما الخطوة التالية.
// كانت كل شاشة تكتب سطرها («لا نتائج») أو تترك جدولًا برؤوسه وحدها أو مساحة بيضاء.
// القائمة فيها بيانات والفلاتر لم تُبقِ منها شيئًا: رسالة واحدة في كل اللوحة
// التنقل بين صفحات قائمة على الخادم (مشترك): السابق والتالي و«صفحة n من m». صفحة واحدة: لا شيء
export const pageAr = (page, pages) => `صفحة ${page} من ${pages}`;
export function Pager({ page = 1, pages = 1, onPage, busy = false }) {
  if (!pages || pages <= 1) return null;
  return (
    <nav className="la-row ag-pager" aria-label="الصفحات" data-testid="pager">
      <button type="button" className="btn-sm ghost" disabled={busy || page <= 1} onClick={() => onPage(page - 1)}>السابق</button>
      <span aria-live="polite">{pageAr(page, pages)}</span>
      <button type="button" className="btn-sm ghost" disabled={busy || page >= pages} onClick={() => onPage(page + 1)}>التالي</button>
    </nav>
  );
}
export const NoMatch = ({ what = 'نتائج' }) => <Empty compact title={`لا ${what} لهذه الفلاتر`} hint="جرّب مسحها أو تغيير البحث." />;

export function Empty({ title, hint, children, compact = false }) {
  return (
    <div className={`la-blank${compact ? ' compact' : ''}`}>
      <b>{title}</b>
      {hint && <p>{hint}</p>}
      {children && <div className="la-blank-actions">{children}</div>}
    </div>
  );
}

// فهرس أقسام صفحة طويلة: ينقل إلى القسم ويضع التركيز عليه. sections: [[معرّف العنصر، الاسم]]، وما ليس في الصفحة يُخفى
export function SectionIndex({ label, sections }) {
  const [here, setHere] = useState(null);
  useEffect(() => { setHere(sections.filter(([id]) => document.getElementById(id)).map(([id]) => id)); }, [sections]);
  const go = (id) => { const el = document.getElementById(id); if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); el.setAttribute('tabindex', '-1'); el.focus({ preventScroll: true }); } };
  return (
    <nav className="pf-index" aria-label={label}>
      {sections.filter(([id]) => !here || here.includes(id)).map(([id, name]) => <button key={id} type="button" className="la-pill" onClick={() => go(id)}>{name}</button>)}
    </nav>
  );
}

// حاجز أخطاء لمنطقة الشاشة: خطأ في رسم شاشة واحدة يعرض رسالة وزر إعادة، ولا يُسقط اللوحة كلها صفحةً بيضاء.
// يُعطى key بالتبويب فيُصفَّر عند الانتقال، والترويسة والتنقل خارجه فيبقيان يعملان.
// خطأ تحميل ملف القسم (نشر أحدث حذف الملف القديم) لا يصلحه «حاول مرة أخرى» (React.lazy يحفظ الوعد المرفوض):
// رسالته تطلب إعادة تحميل الصفحة. وأي خطأ آخر يُعرض نوعه ورسالته مختصرين، فتدل لقطة الشاشة على سببه
// scope="app" (main.jsx): الحاجز الأخير حول اللوحة كلها، فما فات حواجز الشاشات (سياق أو نافذة أو الإطار نفسه) لا يترك صفحة
// بيضاء. هناك خطأ الملف يعيد تحميل الصفحة مرة واحدة بنفسه (reloadOnce، بلا حلقة)، وإن سبقته إعادة قريبة بقي الزر
// خطأ حقل ناقص: TypeError يقرأ خاصية من قيمة غير موجودة أو يمر على غير قائمة (رد ناقص من الخادم).
// «is not a function» وأمثاله خطأ برمجي لا رد ناقص، فيبقى رسالة العطل المعتادة
export const missingField = (e) => e instanceof TypeError && !isChunkError(e)
  && /Cannot read propert(?:y|ies) of (?:undefined|null)|can't access property|\bis (?:undefined|null)$|is not iterable|(?:undefined|null) is not an object/i.test(String(e?.message || ''));

export class ScreenBoundary extends React.Component {
  constructor(props) { super(props); this.state = { error: null }; }
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error) {
    console.error(this.props.scope === 'app' ? 'تعذّر رسم اللوحة:' : 'تعذّر رسم الشاشة:', error?.message || error, error);   // eslint-disable-line no-console
    if (this.props.scope === 'app' && isChunkError(error)) (this.props.reloadPage || reloadOnce)({ error });
  }
  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const app = this.props.scope === 'app';
    if (isChunkError(error)) {
      return (
        <div className={`la-err${app ? ' la-err-app' : ''}`} role="alert">
          {app ? 'صدر تحديث للوحة، فأعد تحميل الصفحة. بياناتك لم تتأثر.' : 'صدر تحديث للوحة، فأعد تحميل الصفحة لتفتح هذه الشاشة. بياناتك لم تتأثر.'}{' '}
          <button className="btn-sm ghost" type="button" onClick={() => window.location.reload()}>أعد تحميل الصفحة</button>
          {/* إن تكررت الرسالة: تحديث كامل يتجاوز مخزن المتصفح (hardReload، shared/ui/lazy-retry.js) */}
          <button className="btn-sm ghost" type="button" onClick={() => hardReload()}>تحديث كامل</button>
        </div>
      );
    }
    const detail = String(`${error?.name || 'Error'}: ${error?.message || error}`).slice(0, 200);
    // المرحلة 6 (طبقة الهاتف وحدها): حقل ناقص في رد الخادم يُعرض حالة فارغة هادئة لا رسالة عطل، بزر إعادة وتفاصيله مطوية.
    // الحاسوب ومن أطفأ العلم يرون رسالة العطل المعتادة كما كانت
    if (!app && missingField(error) && phoneUiNow()) {
      return (
        <div className="la-err la-err-empty" role="alert" data-state="empty">
          <b>لا بيانات تُعرض هنا الآن.</b> تعذّر عرض هذه الشاشة لأن الرد وصل ناقصًا، وبقية اللوحة تعمل وبياناتك لم تتأثر.{' '}
          <button className="btn-sm ghost" type="button" onClick={() => this.setState({ error: null })}>حاول مرة أخرى</button>
          <details className="la-err-more"><summary>تفاصيل تقنية</summary><small className="la-err-detail" dir="ltr">{detail}</small></details>
        </div>
      );
    }
    return (
      <div className={`la-err${app ? ' la-err-app' : ''}`} role="alert">
        {app ? 'تعذّر عرض اللوحة. بياناتك لم تتأثر.' : 'تعذّر عرض هذه الشاشة. بقية اللوحة تعمل، وبياناتك لم تتأثر.'}{' '}
        <button className="btn-sm ghost" type="button" onClick={() => this.setState({ error: null })}>حاول مرة أخرى</button>
        {app && <button className="btn-sm ghost" type="button" onClick={() => window.location.reload()}>أعد تحميل الصفحة</button>}
        {/* نص الخطأ التقني (TypeError…) لا يُعرض في وجه المدير: مطوي تحت «تفاصيل تقنية» لمن يبلّغ عنه (تدقيق 2026-11-23) */}
        <details className="la-err-more"><summary>تفاصيل تقنية</summary><small className="la-err-detail" dir="ltr">{detail}</small></details>
      </div>
    );
  }
}

// نسخ رابط إلى الحافظة، وإن منعها المتصفح يُعرض الرابط لينسخه المدير بنفسه (صفحة الجهة وملف الدفعة)
// reveal=false لبيانات شخصية (البريد): عند الفشل يُعلن الفشل ولا يُعرض النص في نافذة
export function useCopy() {
  const { toast, prompt } = useUI();
  return async (text, ok, { reveal = true } = {}) => {
    try { await navigator.clipboard.writeText(text); toast(ok); } catch { if (reveal) await prompt('انسخ الرابط:', text); else toast('تعذّر النسخ'); }
  };
}

// شارة الحالة الواحدة (المرحلة 6): التسمية والنبرة من labels (PARTICIPANT_STATUS وPARTICIPANT_STATUS_TONE) لا من الشاشة.
// labels/tones لخريطة حالة أخرى من labels نفسها. لا تُكسر الشارة على سطرين (nowrap في CSS).
const TONES = new Set(['', 'ok', 'warn', 'bad']);
export function statusTone(status, tones = PARTICIPANT_STATUS_TONE) {
  const t = tones?.[status] || '';
  return TONES.has(t) ? t : '';
}
export function StatusChip({ status, labels = PARTICIPANT_STATUS, tones = PARTICIPANT_STATUS_TONE, className = '' }) {
  if (status == null || status === '') return null;
  const tone = statusTone(status, tones);
  return <span className={`la-chip st-chip${tone ? ` ${tone}` : ''}${className ? ` ${className}` : ''}`} data-status={status}>{labels?.[status] || status}</span>;
}

// نسبة عرض الشريط (0 إلى 100، عدد صحيح): المقام صفر أو غير رقم يعطي 0، وما فوق المقام يقف عند 100،
// والقيمة الموجبة الصغيرة جدًا تظهر 1 فلا تبدو صفرًا.
export function barPct(value, max) {
  const v = Number(value); const m = Number(max);
  if (!Number.isFinite(v) || !Number.isFinite(m) || m <= 0 || v <= 0) return 0;
  const p = Math.round((v / m) * 100);
  return Math.min(100, Math.max(1, p));
}

// مقياس بمقام صريح (المرحلة 6): شريط ونص «القيمة من المقام» ظاهر، وrole=meter لقارئ الشاشة.
// label يسمي ما يُقاس. tone اختيارية (ok/warn/bad).
// بريد حساب، أو بيانه حين يحجبه الخادم في جلسة الاطلاع (contact-mask.js)
export const Mail = ({ v }) => (v ? <bdi dir="ltr">{v}</bdi> : <span className="la-muted">بريد محجوب</span>);

export function Meter({ value, max, label, tone = '', unit = '' }) {
  // role=meter لا progressbar: القيمة مقدار ضمن مدى معلوم (3 من 10) لا تقدم مهمة جارية. aria-valuetext يعلن المقام صريحًا.
  const v = Math.max(0, Number(value) || 0); const m = Math.max(0, Number(max) || 0);
  const pct = barPct(v, m);
  const text = `${v} من ${m}${unit ? ` ${unit}` : ''}`;
  return (
    <span className={`la-meter${TONES.has(tone) && tone ? ` ${tone}` : ''}`} role="meter" aria-valuemin={0} aria-valuemax={m > 0 ? m : 1} aria-valuenow={m > 0 ? Math.min(v, m) : 0}
      aria-valuetext={text} aria-label={label ? `${label}: ${text}` : text}>
      <span className="la-meter-bar" aria-hidden="true"><i style={{ width: `${pct}%` }} /></span>
      <span className="la-meter-num" aria-hidden="true">{text}</span>
    </span>
  );
}

// مستوى الوثيقة بالمكون Meter (المرحلة 24): خطوة المستوى من ثلاث بالاسم، الشكل نفسه في ملحق المراجع وشارة الإدارة
export function DocLevelMeter({ level, bare = false }) {
  const l = LEVELS.find((x) => x.key === level);
  if (!l) return null;
  if (bare) return l.title;
  return <span className="la-chip">مستوى الوثيقة: {l.title} <Meter value={l.step} max={LEVELS.length} label="مستوى الوثيقة" /></span>;
}

// خانة غائبة (المرحلة 15) بثلاث حالات بدل «·» التي كانت تخلط «يحمّل» بـ«لا قيمة»:
// loading: هيكل خافت يعلن التحميل · none: علامة خافتة سببها في title ونص مقروء «غير محدد» · later: نص صريح لما لم يحدث بعد
export const MISSING_SR = 'غير محدد';
export function Missing({ state = 'none', reason = '', text = 'لم يحدث بعد' }) {
  if (state === 'loading') return <span className="la-missing loading" aria-busy="true"><span className="sk" aria-hidden="true" /><span className="sr-only">جارٍ التحميل</span></span>;
  if (state === 'later') return <span className="la-missing later">{text}</span>;
  return (
    <span className="la-missing" title={reason || MISSING_SR} data-reason={reason || undefined}>
      <span className="la-missing-mark" aria-hidden="true" /><span className="sr-only">{reason ? `${MISSING_SR}: ${reason}` : MISSING_SR}</span>
    </span>
  );
}

// طي الأعمدة الفارغة (المرحلة 17، قاعدة عامة لأي جدول): العمود الموسوم fold يُطوى إن خلا في كل الصفوف المعروضة.
// الخلو: get(row) يعطي null أو undefined أو نصًا فارغًا. لا يمس التصدير، فأعمدته تبقى كاملة من تعريفها.
export const isBlank = (v) => v == null || (typeof v === 'string' && v.trim() === '');
export function foldEmptyColumns(cols = [], rows = []) {
  return cols.filter((c) => !c.fold || (rows || []).some((r) => !isBlank(c.get ? c.get(r) : r?.[c.key])));
}

// نقل صف لأعلى أو لأسفل (المرحلة 15): هدف 32px على الأقل، وtitle يسمي ما يُنقل («انقل الباب X لأعلى»)،
// والاسم المقروء نص sr-only مطابق للـtitle (بلا aria-label يخالف المرئي). يظهر لمن يملك canWrite فقط.
// onMove(dir) يعيد الموضع الجديد (1..total) أو null، فيُعلن عبر aria-live («صار في الموضع n من m»).
// Alt مع الأسهم على الصف: onKeyDown={moveKeys(keys)} حيث keys = useRef() يُمرَّر لـMove عبر keysRef،
// فيمر نقل لوحة المفاتيح بالمعلن نفسه (go). وتقبل moveKeys دالة مباشرة أيضًا.
// أزرار الطرف aria-disabled لا disabled، فلا يضيع التركيز حين يصل الصف إلى أول الموضع أو آخره.
export const moveTitle = (name, dir) => `انقل ${name} ${dir < 0 ? 'لأعلى' : 'لأسفل'}`;
export const moveAnnounce = (name, pos, total) => (pos ? `${name} صار في الموضع ${pos} من ${total}` : '');
export function moveKeys(target) {
  return (e) => {
    if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    e.preventDefault();
    e.stopPropagation?.(); // صف داخل صف (المتطلب داخل المرحلة): ينقل الأقرب وحده
    const fn = typeof target === 'function' ? target : target?.current;
    if (fn) fn(e.key === 'ArrowUp' ? -1 : 1);
  };
}
export function Move({ name, onMove, canWrite, first = false, last = false, total = 0, keysRef = null }) {
  const [said, setSaid] = useState('');
  const go = async (dir) => {
    if (dir < 0 ? first : last) return;
    setSaid('');
    try {
      const pos = await onMove(dir);
      setSaid(moveAnnounce(name, pos, total));
    } catch {
      setSaid('');
    }
  };
  if (keysRef) keysRef.current = canWrite ? go : null;
  if (!canWrite) return null;
  return (
    <span className="la-move">
      {[-1, 1].map((dir) => {
        const edge = dir < 0 ? first : last;
        return (
          <button key={dir} type="button" className="la-move-btn" title={moveTitle(name, dir)} aria-disabled={edge ? 'true' : undefined} onClick={() => go(dir)}>
            <span aria-hidden="true">{dir < 0 ? '▲' : '▼'}</span><span className="sr-only">{moveTitle(name, dir)}</span>
          </button>
        );
      })}
      <span className="sr-only" aria-live="polite">{said}</span>
    </span>
  );
}

// الشاشة العريضة (مشتركة: التواصل، وكثافة المشاركين في المرحلة 9)
export const WIDE = '(min-width: 1100px)';
export function useWide(query = WIDE) {
  const mq = () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(query) : null);
  const [wide, setWide] = useState(() => !!mq()?.matches);
  useEffect(() => {
    const m = mq();
    if (!m) return undefined;
    const on = () => setWide(m.matches);
    m.addEventListener?.('change', on);
    return () => m.removeEventListener?.('change', on);
  }, [query]); // eslint-disable-line
  return wide;
}
