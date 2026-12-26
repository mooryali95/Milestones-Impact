// ════════════════════════════════════════════════════════════════
// الإعدادات العامة: القيم التي يضبطها المالك (تقييم 360، وزمن الإجابة في مراجعة القياس)
// ════════════════════════════════════════════════════════════════
// المحرر يُرسم من التعريف نفسه الذي يتحقق به الخادم (SETTINGS في settings.js)، فلا قائمة حقول ثانية هنا.
// التصميم الذي اعتمده المالك 2026-12-24: مجموعة واحدة أمامك، وكل إعداد جملة قيمتها تحتها خط. الرقم والمفتاح يُحفظان وحدهما
// ويُتراجع عنهما من سطرهما، والنص والقوائم والفترات واختيار الخبير بزر حفظ. يُرسل ما تغيّر وحده، ويُسجَّل بالقيمة قبل وبعد (settings.ts).
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { date, L } from '../leaders.js';
import { Spinner, useBeforeUnload, useUI } from '../ui.jsx';
import { Stage, StagePage } from '../Stage.jsx';
import { useUnsavedFlag } from '../../../shared/ui/unsaved-registry.js';
import { navigate } from '../route.js';
import { cleanField, cleanGroup, SETTINGS } from '../../../supabase/functions/leaders-api/settings.js';
import { countAr } from '../../../supabase/functions/leaders-api/labels.js';
import { AUDIENCE_AR, VISIBILITY } from '../../../supabase/functions/leaders-api/visibility.js';
import { hijriBreaks } from '../../../supabase/functions/leaders-api/blackout.js';
import { featureFlags } from '../../../supabase/functions/leaders-api/features.js';
import '../settings.css';

// الميزات قيد البناء (مفاتيح الميزات P2): ثلاثة مفاتيح متجاورة، لكل ميزة مفتاح واحد في المخزن. القاعة وكاتون في مجموعة
// features، و360 هو feedback360.enabled نفسه (الخيار أ)، فلا يُعرض مرة ثانية في مجموعة 360. كل نقرة تحفظ فورًا وتُسجَّل في السجل
export const FEATURE_SWITCHES = [
  // حال كل مفتاح بجنس اسمه كما في عنوان حقله (settings.js): القاعة ظاهرة، وكاتون و360 ظاهر
  { key: 'hall', group: 'features', field: 'hall', title: 'القاعة الحية', on_ar: 'ظاهرة للمستخدمين', off_ar: 'مخفية عن المستخدمين' },
  { key: 'katon', group: 'features', field: 'katon', title: 'كاتون', on_ar: 'ظاهر للمستخدمين', off_ar: 'مخفي عن المستخدمين' },
  { key: 'f360', group: 'feedback360', field: 'enabled', title: 'تقييم 360', on_ar: 'ظاهر للمستخدمين', off_ar: 'مخفي عن المستخدمين' },
];
// حقول تُرسم في «الميزات قيد البناء» وحدها، فلا تُعرض مرتين
const IN_FEATURES = { feedback360: new Set(['enabled']) };

// أيام التذكير تُعرض مفصولة بفاصلة وتُحرَّر نصًا، ويحولها التحقق نفسه (cleanField) إلى قائمة
const asText = (v) => (Array.isArray(v) ? v.join('، ') : String(v ?? ''));
// ما يُحفظ من سطره وحده، وما سواه (نص، ومراسٍ، وفترات، وخبير يصله بريد) ينتظر زر الحفظ
const QUICK = new Set(['bool', 'int', 'number', 'days']);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// «مهلة رد الخبير بالساعات» ← «مهلة رد الخبير 48 ساعة»: الوحدة من عنوان الحقل نفسه، وتمييزها بعددها
const UNITS = { بالثواني: ['ثانية', 'ثوانٍ', 'ثانية'], بالساعات: ['ساعة', 'ساعات', 'ساعة'], بالأيام: ['يوم', 'أيام', 'يومًا'], بالدولار: ['دولار', 'دولارات', 'دولارًا'] };
/** @returns {{ text: string, unit: string }} عنوان الحقل كما يُقرأ في جملته، ووحدته بعد القيمة */
export function sentence(label, value) {
  const pct = label.match(/^(.*) \(٪\)$/);
  if (pct) return { text: pct[1], unit: '٪' };
  const word = Object.keys(UNITS).find((w) => label.endsWith(` ${w}`));
  if (!word) return { text: label, unit: '' };
  const n = Number(value), m = n % 100;
  const [one, few, many] = UNITS[word];
  return { text: label.slice(0, -word.length - 1), unit: !Number.isInteger(n) || m < 3 ? one : m <= 10 ? few : many };
}
// نسب مخزونة كسرًا (0.3) تُعرض وتُكتب مئوية (30٪) كسائر النسب، والمخزون وما يصل الخادم كما هو
const PERCENT = new Set(['answer_review.fast_ratio', 'answer_review.effort_low_share']);
export const toPercent = (v) => Math.round(Number(v) * 1000) / 10;
export const fromPercent = (x) => { const t = String(x ?? '').trim(); return t && Number.isFinite(Number(t)) ? Math.round(Number(t) * 10) / 1000 : x; };
// روابط القفز في «الرؤية»: الاسم القصير لكل من تخصه المفاتيح (عناوين الأقسام من AUDIENCE_AR)
const JUMP_AR = { advisor: 'المستشار', assigned: 'الخبير', coordinator: 'مسؤول الجهة', participant: 'المشارك' };

/** اسم المجموعة في الفهرس: ما قبل الشرح بين القوسين أو بعد النقطتين */
export const shortTitle = (t) => String(t).split(/ \(|: /)[0];

// فترات بتاريخين (الأيام المحجوبة): صف لكل فترة، و«اقترح» يضيف رمضان والعيدين للسنتين القادمتين ولا يكرر ما هو مضاف. لا يُحفظ شيء قبل «احفظ»
function Ranges({ value, disabled, onChange }) {
  const today = new Date().toISOString().slice(0, 10);
  const fresh = hijriBreaks(today, `${Number(today.slice(0, 4)) + 2}${today.slice(4, 8)}28`).filter((r) => !value.some((x) => x.title === r.title || (x.from <= r.to && x.to >= r.from)));
  const set = (i, k, v) => onChange(value.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  return (
    <>
      {!value.length && <p className="sx-none">لا فترة محجوبة بعد.</p>}
      {value.map((x, i) => (
        <div key={i} className="st-range" role="group" aria-label={x.title || `فترة ${i + 1}`}>
          <input value={x.title} maxLength={60} disabled={disabled} aria-label="اسم الفترة" placeholder="اسم الفترة" onChange={(e) => set(i, 'title', e.target.value)} />
          <label>من <input type="date" value={x.from} disabled={disabled} onChange={(e) => set(i, 'from', e.target.value)} /></label>
          <label>إلى <input type="date" value={x.to} min={x.from || undefined} disabled={disabled} onChange={(e) => set(i, 'to', e.target.value)} /></label>
          {!disabled && <button type="button" className="stg-act quiet" aria-label={`احذف ${x.title || `فترة ${i + 1}`}`} onClick={() => onChange(value.filter((_, j) => j !== i))}>احذف</button>}
        </div>
      ))}
      {!disabled && (
        <div className="stg-line-acts">
          <button type="button" className="stg-act" onClick={() => onChange([...value, { title: '', from: '', to: '' }])}>أضف فترة</button>
          {fresh.length > 0 && <button type="button" className="stg-act" onClick={() => onChange([...value, ...fresh].sort((a, b) => a.from.localeCompare(b.from)))}>اقترح رمضان والعيدين</button>}
        </div>
      )}
    </>
  );
}

const Switch = ({ id, label, on, disabled, onFlip, hint }) => (
  <input id={id} className="sx-sw" type="checkbox" role="switch" checked={on} disabled={disabled} aria-label={label} aria-describedby={hint} onChange={(e) => onFlip(e.target.checked)} />
);

// سطر الإعداد: جملته وقيمتها، وشرحه، ثم ما جرى لآخر حفظ فيه
function Row({ id, f, label, value, error, saved, dirty, busy, disabled, options, optionsError, onEdit, onCommit, onRevert, onSave, onUndo }) {
  const hint = f.hint_ar ? `${id}-h` : undefined;
  const invalid = error ? 'true' : undefined;
  const { text, unit } = sentence(label || f.label_ar, value);
  let body;
  if (f.type === 'bool') body = <p className="sx-say"><label htmlFor={id}>{text}</label></p>;
  else if (f.type === 'labels') {
    body = (
      <fieldset className="sx-set"><legend className="sx-say">{text}</legend>
        <ol className="sx-labels">{value.map((x, i) => (
          <li key={i}><b aria-hidden="true">{i + 1}</b><input value={x} disabled={disabled} maxLength={60} aria-label={`${f.label_ar}: ${i + 1}`} onChange={(e) => onEdit(value.map((y, j) => (j === i ? e.target.value : y)))} /></li>
        ))}</ol>
      </fieldset>
    );
  } else if (f.type === 'ranges') body = <fieldset className="sx-set"><legend className="sr-only">{text}</legend><Ranges value={value || []} disabled={disabled} onChange={onEdit} /></fieldset>;
  else if (f.type === 'text') {
    body = <><p className="sx-say"><label htmlFor={id}>{text}</label></p>
      <textarea id={id} rows={5} maxLength={f.max} value={value ?? ''} disabled={disabled} aria-describedby={hint} aria-invalid={invalid} onChange={(e) => onEdit(e.target.value)} /></>;
  } else if (f.type === 'expert') {
    // خبير من القائمة (المشرف الافتراضي): الخيارات من الخادم، خبراء الرحلة المعتمدون وحدهم
    const known = !value || options.some((o) => o.id === value);
    body = (
      <p className="sx-say"><label htmlFor={id}>{text}</label>{' '}
        <span className="sx-v"><select id={id} value={value || ''} disabled={disabled} aria-describedby={hint} aria-invalid={invalid} onChange={(e) => onEdit(e.target.value)}>
          <option value="">غير مضبوط</option>
          {/* تعذّر تحميل القائمة: المحفوظ يبقى بوسم محايد، لا «غير معتمد» */}
          {!known && <option value={value}>{optionsError ? 'الخبير المحفوظ' : 'خبير غير معتمد الآن'}</option>}
          {options.map((o) => <option key={o.id} value={o.id}>{o.full_name}</option>)}
        </select></span>
      </p>
    );
  } else {
    const shown = asText(value);
    body = (
      <p className="sx-say"><label htmlFor={id}>{text}</label>{' '}
        <span className="sx-v"><input id={id} dir={f.type === 'days' ? 'rtl' : 'ltr'} inputMode={f.type === 'int' ? 'numeric' : f.type === 'number' ? 'decimal' : undefined} size={Math.max(1, shown.length)} value={shown} disabled={disabled}
          aria-label={unit ? f.label_ar : undefined} aria-describedby={hint} aria-invalid={invalid} onChange={(e) => onEdit(e.target.value)} onBlur={() => onCommit(false)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); onCommit(true); } else if (e.key === 'Escape' && dirty) { e.stopPropagation(); onRevert(); } }} />{unit && <span aria-hidden="true">{unit}</span>}</span>
      </p>
    );
  }
  const quick = QUICK.has(f.type);
  return (
    <>
      <div className="sx-t">
        {body}
        {f.hint_ar && <p className="sx-hint" id={hint}>{f.hint_ar}</p>}
        {optionsError && <p className="sx-err" role="alert">{optionsError}</p>}
        {error && <p className="sx-err"><span role="alert">{error}</span>{quick && dirty && <button type="button" className="stg-act" onClick={onRevert}>أعد القيمة المحفوظة</button>}</p>}
        {!quick && dirty && !disabled && (
          <div className="stg-line-acts sx-acts">
            <button type="button" className="stg-do" disabled={busy} onClick={onSave}>{busy ? 'لحظة…' : 'احفظ'}</button>
            <button type="button" className="stg-act quiet" disabled={busy} onClick={onRevert}>تراجع</button>
          </div>
        )}
        <p className="sx-saved" role="status">{busy && quick ? 'جارٍ الحفظ…' : saved ? <>حُفظ{onUndo && <> <button type="button" className="stg-act" aria-label={`تراجع عن تعديل ${f.label_ar}`} onClick={onUndo}>تراجع</button></>}</> : null}</p>
      </div>
      {f.type === 'bool' && <Switch id={id} label={f.label_ar} on={!!value} disabled={disabled || busy} hint={hint} onFlip={onSave} />}
    </>
  );
}

// البحث في الإعدادات (المرحلة 3 من تدقيق اللوحة): يطابق اسم الحقل وشرحه، أو عنوان المجموعة ووصفها فتظهر كاملة
const norm = (t) => String(t || '').toLowerCase().replace(/[ًٌٍَُِّْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
// ما محرره في صفحة أخرى: المفتاح وتبويبه في «المساعد الذكي»
const HOMED = { 'guidance.enabled': 'guidance', 'guidance.extra_rules': 'guidance' };
const HOMED_AR = { enabled: 'المساعد الذكي للمشاركين' };
const clip = (s) => (String(s).length > 90 ? `${String(s).slice(0, 90)}…` : String(s));
export const hits = (q, ...texts) => { const n = norm(q).trim(); return !n || texts.some((t) => norm(t).includes(n)); };
/** ما يظهر من مجموعة عند البحث: null إن لم يطابق شيء، وإلا مفاتيح الحقول الظاهرة */
export function groupMatch(group, q) {
  const def = SETTINGS[group];
  const keys = Object.keys(def.fields).filter((k) => !IN_FEATURES[group]?.has(k));
  if (hits(q, def.title_ar, def.note_ar)) return keys;
  const some = keys.filter((k) => hits(q, def.fields[k].label_ar, def.fields[k].hint_ar));
  return some.length ? some : null;
}

function Group({ group, values, updated, canWrite, onSaved, onDirty, enqueue, show, options = {}, optionsError = null, aiOpen = false }) {
  const { toast, confirm } = useUI();
  const def = SETTINGS[group];
  // ما كُتب ولم يُحفظ بعد، فوق القيم المحفوظة: حفظ سطر لا يمس ما يُكتب في غيره
  const [edits, setEdits] = useState({});
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState('');
  const [last, setLast] = useState(null);   // آخر سطر حُفظ وقيمته قبله، للتراجع
  const tried = useRef({});                 // ما رُفض آخر مرة: مغادرة الحقل لا تعيد إرساله كما هو، وEnter تعيده
  const dirty = Object.keys(edits).length > 0;
  // تعديل قائم في الإعدادات: تنبيه قبل إعادة التحميل، ولا تحديث تلقائي تحته
  useUnsavedFlag(dirty || !!busy);
  useBeforeUnload(dirty || !!busy);
  useEffect(() => { onDirty(group, dirty); }, [dirty]);
  const isPct = (k) => PERCENT.has(`${group}.${k}`);
  const stored = (k, x) => (isPct(k) ? fromPercent(x) : x);
  const drop = (cur, keys) => Object.fromEntries(Object.entries(cur).filter(([k]) => !keys.includes(k)));
  const edit = (k, x) => {
    setLast((p) => (p?.key === k ? null : p));
    setEdits((cur) => (same(x, values[k]) ? drop(cur, [k]) : { ...cur, [k]: x }));
    if (errors[k]) setErrors((cur) => drop(cur, [k]));
  };
  const revert = (k) => { delete tried.current[k]; setEdits((cur) => drop(cur, [k])); setErrors((cur) => drop(cur, [k])); };

  // k: السطر الذي طُلب حفظه، وraw: قيمه. ما بقي مكتوبًا في سطر سريع آخر يُرسل معه، فقاعدة بين حقلين تُحل بتعديلهما معًا
  // undo: القيم السابقة لكل ما أُرسل في حفظ يُتراجع عنه، تُرسل وحدها ومعًا
  const save = async (k, input, undo = null) => {
    const more = undo ? {} : Object.fromEntries(Object.entries(edits).filter(([x, v]) => x !== k && QUICK.has(def.fields[x].type) && cleanField(def.fields[x], stored(x, v)).ok));
    // typed: كما كُتب، وraw: كما يُخزن
    const typed = undo || { ...more, [k]: input };
    const raw = undo || Object.fromEntries(Object.entries(typed).map(([x, v]) => [x, stored(x, v)]));
    // التحقق نفسه الذي يجريه الخادم، قبل الإرسال، فيظهر الخطأ بجوار حقله
    const c = cleanGroup(group, raw, values);
    // مدى النسبة يُقال بما يُكتب في الخانة: «بين 5 و90» لا «بين 0.05 و0.9»
    const inPct = (errs) => Object.fromEntries(Object.entries(errs || {}).map(([x, m]) => [x, isPct(x) && String(m).startsWith('بين ') ? `بين ${toPercent(def.fields[x].min)} و${toPercent(def.fields[x].max)}` : m]));
    const fail = (list, message) => { const errs = inPct(list); tried.current[k] = JSON.stringify(input); setErrors((cur) => ({ ...cur, ...drop(errs, ['_']), ...(errs[k] ? {} : { [k]: errs._ || message }) })); };
    if (!c.ok) { fail(c.errors); return; }
    const send = Object.fromEntries(Object.keys(raw).map((x) => [x, c.value[x]]));
    if (Object.keys(send).every((x) => same(send[x], values[x]))) { setEdits((cur) => drop(cur, Object.keys(raw))); return; }
    const before = Object.fromEntries(Object.keys(send).map((x) => [x, values[x]]));
    setBusy(k); setLast(null);
    setErrors((cur) => drop(cur, Object.keys(raw)));
    const r = await enqueue(async () => {
      const a = await L('admin.settings-save', { group, values: send });
      // تغيير المشرف الافتراضي أو إفراغه: الخادم يطلب تأكيدًا بعدد من يغطيهم الآن قبل الحفظ
      if (a.code !== 'confirm_needed') return a;
      return (await confirm(`${a.message}. المتابعة؟`, { danger: true, ok: 'احفظ' })) ? L('admin.settings-save', { group, values: send, confirm: true }) : null;
    });
    setBusy('');
    if (!r) return;
    if (!r.success) { fail(r.errors, r.message); toast(r.message, 'error'); return; }
    tried.current = {};
    setErrors({});
    setEdits((cur) => drop(cur, Object.keys(raw).filter((x) => same(cur[x], typed[x]))));
    // ما يصل صاحبه بريد (الخبير) لا يُعرض له تراجع بنقرة
    setLast({ key: k, before: undo || def.fields[k].type === 'expert' ? null : before });
    // سطر إعلامي من الخادم (info): المشرف العام محكّم صريح أيضًا، مسموح ويُقال
    if (r.fallback?.affected || r.info) toast([r.fallback?.affected ? `حُفظ. المتأثرون: ${r.fallback.affected}` : 'حُفظ', r.info].filter(Boolean).join('. '));
    onSaved(r);
  };
  const commit = (k, again) => { if (k in edits && busy !== k && (again || tried.current[k] !== JSON.stringify(edits[k]))) save(k, edits[k]); };
  // التراجع يعيد كل ما أُرسل في ذلك الحفظ
  const undo = () => save(last.key, last.before[last.key], last.before);

  const rows = Object.entries(def.fields).filter(([k]) => !IN_FEATURES[group]?.has(k))
    .sort(([a], [b]) => Number(!!HOMED[`${group}.${b}`]) - Number(!!HOMED[`${group}.${a}`]));
  // ما محرره في «المساعد الذكي»: قيمته هنا ورابطه إليه، فلا يُحرَّر من مكانين. ومن لا تُفتح له صفحته يرى القيمة وحدها
  const row = ([k, f], label) => (HOMED[`${group}.${k}`] ? (
    <div key={k} className="sx-row" hidden={!!show && !show.includes(k)} data-setting={`${group}.${k}`} data-type="homed">
      <div className="sx-t"><p className="sx-say">{HOMED_AR[k] || f.label_ar}{f.type === 'bool' && <> <span className={`sx-is ${values[k] ? 'on' : 'off'}`}>{values[k] ? 'مفعّل' : 'متوقف'}</span></>}</p>
        {f.type !== 'bool' && <p className="sx-hint">{values[k] ? `«${clip(values[k])}»` : 'لا توجيهات إضافية'}</p>}</div>
      {aiOpen && <button type="button" className="stg-act" onClick={() => navigate({ ctx: 'leaders', tab: 'ai', id: HOMED[`${group}.${k}`] })}>{!canWrite ? 'افتح «المساعد الذكي»' : f.type === 'bool' ? (values[k] ? 'أوقفه من «المساعد الذكي»' : 'شغّله من «المساعد الذكي»') : 'عدّلها في «المساعد الذكي»'}</button>}
    </div>
  ) : (
    // السطر المحجوب بالبحث يبقى في النموذج (hidden) فلا تضيع قيمته المحرَّرة
    <div key={k} className="sx-row" hidden={!!show && !show.includes(k)} data-setting={`${group}.${k}`} data-type={f.type}>
      <Row id={`sx-${group}-${k}`} f={isPct(k) ? { ...f, label_ar: `${f.label_ar} (٪)` } : f} label={label} value={k in edits ? edits[k] : isPct(k) ? toPercent(values[k]) : values[k]} error={errors[k]} saved={last?.key === k} dirty={k in edits} busy={busy === k} disabled={!canWrite}
        options={options[k] || []} optionsError={f.type === 'expert' ? optionsError : null}
        onEdit={(x) => edit(k, x)} onCommit={(again) => commit(k, again)} onRevert={() => revert(k)} onSave={(x) => save(k, f.type === 'bool' ? x : edits[k])} onUndo={last?.before && canWrite ? undo : null} />
    </div>
  ));
  // الرؤية: مفاتيحها تحت من تخصه، فلا يتكرر اسمه في كل سطر
  const sections = group === 'visibility' ? Object.entries(AUDIENCE_AR).map(([a, label]) => [label, rows.filter(([k]) => VISIBILITY[k].audience === a), a]) : [[null, rows]];
  const hiddenSec = (list) => !!show && !list.some(([k]) => show.includes(k));
  const jump = (a) => { const h = document.getElementById(`sx-sec-${a}`); h?.scrollIntoView?.({ block: 'start' }); h?.focus({ preventScroll: true }); };
  const offAr = (list) => { const n = list.filter(([k]) => !values[k]).length; return n ? countAr(n, 'مفتاح مطفأ', 'مفتاحان مطفآن', 'مفاتيح مطفأة', 'مفتاحًا مطفأً') : 'لا مفتاح مطفأ'; };
  return (
    <form className="sx-group" onSubmit={(e) => e.preventDefault()} aria-labelledby={`st-${group}`} hidden={!show} data-group={group}>
      <h2 id={`st-${group}`} tabIndex={-1}>{def.title_ar}</h2>
      <p className="sx-note">{def.note_ar}</p>
      {def.super && !canWrite && <p className="sx-note">التعديل للمدير الأعلى والمالك وحدهما.</p>}
      {group === 'visibility' && (
        <nav className="stg-line-acts sx-jump" aria-label="انتقل إلى ما يراه">
          {sections.filter(([, list]) => !hiddenSec(list)).map(([, list, a]) => <button key={a} type="button" className="stg-act" onClick={() => jump(a)}>{JUMP_AR[a]} <small>{offAr(list)}</small></button>)}
        </nav>
      )}
      {sections.map(([label, list, a]) => (label
        ? <section key={label} className="sx-sec" aria-label={label} hidden={hiddenSec(list)}><h3 id={`sx-sec-${a}`} tabIndex={-1}>{label}</h3>{list.map((x) => row(x, VISIBILITY[x[0]].label_ar))}</section>
        : <React.Fragment key="all">{list.map((x) => row(x))}</React.Fragment>))}
      {updated && <p className="sx-by">آخر تعديل: <bdi>{updated.by}</bdi>، {date(updated.at)}</p>}
    </form>
  );
}

// التوجيه والإرشاد داخل الرحلة: سقفه منفصل عن سقف هذا المساعد، ومصدره الإعدادات العامة وحدها (settings.js)
export function GuidanceCap() {
  const [g, setG] = useState(null);
  useEffect(() => { L('admin.settings').then((r) => setG(r?.success ? r.values?.guidance || null : null)); }, []);
  if (!g) return null;
  return (
    <p className="la-muted small ag-guidance">
      سقف «التوجيه والإرشاد» داخل الرحلة منفصل: {Number(g.daily_spend_usd).toFixed(2)} دولار يوميًا، و{g.monthly_questions} سؤالًا شهريًا و{g.daily_questions} يوميًا لكل مشارك.{' '}
      <button type="button" className="link" onClick={() => navigate({ ctx: 'leaders', tab: 'ai', id: 'guidance' })}>افتح «التوجيه والإرشاد»</button>
    </p>
  );
}

function FeatureSwitches({ d, canWrite, onSaved, enqueue }) {
  const { toast } = useUI();
  const [busy, setBusy] = useState('');
  const flags = featureFlags(d.values);
  const def = SETTINGS.features;
  const flip = async (s, on) => {
    setBusy(s.key);
    const r = await enqueue(() => L('admin.settings-save', { group: s.group, values: { [s.field]: on } }));
    setBusy('');
    if (!r.success) { toast(r.message, 'error'); return; }
    toast(`${s.title}: ${on ? s.on_ar : s.off_ar}`);
    onSaved(r);
  };
  return (
    <section className="sx-group" aria-labelledby="st-features">
      <h2 id="st-features" tabIndex={-1}>{def.title_ar}</h2>
      <p className="sx-note">{def.note_ar}</p>
      {FEATURE_SWITCHES.map((s) => {
        const on = flags[s.key];
        const upd = d.updated?.[s.group];
        return (
          <div key={s.key} className="sx-row" data-feature={s.key} data-type="bool">
            <div className="sx-t">
              <p className="sx-say"><label htmlFor={`ft-${s.key}`}>{s.title}</label> <span className={`sx-is ${on ? 'on' : 'off'}`}>{on ? s.on_ar : s.off_ar}</span></p>
              <p className="sx-hint" id={`ft-${s.key}-h`}>{SETTINGS[s.group].fields[s.field].hint_ar}</p>
              {upd && <p className="sx-by">آخر تعديل: <bdi>{upd.by}</bdi>، {date(upd.at)}</p>}
            </div>
            <Switch id={`ft-${s.key}`} label={s.title} on={on} disabled={!canWrite || !d.ready || busy === s.key} hint={`ft-${s.key}-h`} onFlip={(x) => flip(s, x)} />
          </div>
        );
      })}
    </section>
  );
}

// سجل التغييرات في «الرؤية الشاملة»: يُفتح على قسمه مباشرة
const openLog = () => { try { sessionStorage.setItem('mi_admin_insight_view', 'changes'); } catch { /* يفتح على القسم الأول */ } navigate({ ctx: 'leaders', tab: 'insight' }); };

// onSettings: يُبلَّغ به قسم القادة بعد كل حفظ، فتتحدث شارات «مخفي عن المستخدمين» على الأقسام فورًا
export default function AppSettings({ canWrite, onSettings, isSuper = false, focus = null }) {
  const [d, setRaw] = useState(null);
  const setD = (r) => { setRaw(r); if (r?.success) onSettings?.(r); };
  useEffect(() => { L('admin.settings').then(setD); }, []);
  const [q, setQ] = useState('');
  const [unsaved, setUnsaved] = useState({});
  // حفظ بعد حفظ: الخادم يدمج ما أُرسل فوق صف المجموعة، فلا يسبق حفظ سطر حفظ سطر قبله
  const line = useRef(Promise.resolve());
  const enqueue = (fn) => { const p = line.current.then(fn, fn); line.current = p.catch(() => {}); return p; };
  // مجموعة لها لوحتها (panel: توجيه الإشعارات في مركز البريد) لا تُرسم هنا
  const groups = useMemo(() => Object.keys(SETTINGS).filter((g) => g !== 'features' && !SETTINGS[g].panel), []);
  // المجموعة المفتوحة من الرابط (#/leaders/settings/<group>)، فزر الرجوع يعيد ما قبلها
  const on = groups.includes(focus) ? focus : 'features';
  const searching = q.trim() !== '';
  const featuresHit = hits(q, SETTINGS.features.title_ar, SETTINGS.features.note_ar, ...FEATURE_SWITCHES.flatMap((x) => [x.title, SETTINGS[x.group].fields[x.field]?.hint_ar]));
  const found = Object.fromEntries(groups.map((g) => [g, groupMatch(g, q)]));
  const index = [['features', featuresHit], ...groups.map((g) => [g, !!found[g]])];
  const nav = useRef(null);
  useEffect(() => { const el = nav.current?.querySelector('[aria-current]'); if (el && el.parentElement.parentElement.scrollWidth > el.parentElement.parentElement.clientWidth) el.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); }, [on, d]);
  // العنوان يأخذ التركيز بعد أن تظهر مجموعته، والرابط يغيّرها في دورة تالية
  const next = useRef(null);
  const focusHead = (g) => document.getElementById(`st-${g}`)?.focus({ preventScroll: true });
  useEffect(() => { if (next.current === on) focusHead(on); next.current = null; }, [on]);
  const open = (g) => {
    if (searching) document.getElementById(`st-${g}`)?.scrollIntoView({ block: 'start' });
    if (searching || g === on) { focusHead(g); return; }
    next.current = g;
    navigate({ ctx: 'leaders', tab: 'settings', id: g === 'features' ? null : g });
  };
  const head = (sub) => <Stage low title="" say="الإعدادات" sub={sub} links={<button type="button" onClick={openLog}>سجل التغييرات</button>} />;
  if (!d) return <>{head(null)}<StagePage><Spinner /></StagePage></>;
  if (!d.success) return <>{head(null)}<StagePage><p className="sx-err" role="alert">{d.message}</p></StagePage></>;
  const none = !featuresHit && !groups.some((g) => found[g]);
  const visible = (g) => (searching ? found[g] : g === on ? groupMatch(g, '') : null);
  return (
    <>
      {head(!d.ready ? <em role="status">مخزن الإعدادات لم يُرحَّل بعد، فتعمل القيم الافتراضية ولا يُحفظ تعديل حتى يُطبَّق ترحيله.</em>
        : canWrite ? 'غيّر القيمة التي تحتها خط، وتُحفظ وحدها' : 'للقراءة في حسابك، والتعديل لمن له صلاحية الكتابة')}
      <StagePage className="sx-pg">
        <nav className="sx-index" aria-label="فهرس الإعدادات" ref={nav}>
          <input className="sx-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث في الإعدادات" aria-label="ابحث في الإعدادات" />
          <ul>
            {index.map(([g, hit]) => (
              <li key={g} hidden={!hit}><button type="button" aria-current={!searching && g === on ? 'true' : undefined} onClick={() => open(g)}>{shortTitle(SETTINGS[g].title_ar)}{unsaved[g] && <small> لم يُحفظ</small>}</button></li>
            ))}
          </ul>
        </nav>
        <div className="sx-main">
          {none && <p className="sx-none" role="status">لا إعداد يطابق «{q}».</p>}
          <div hidden={searching ? !featuresHit : on !== 'features'}><FeatureSwitches d={d} canWrite={canWrite} onSaved={setD} enqueue={enqueue} /></div>
          {groups.map((g) => (
            <Group key={g} group={g} show={visible(g)} options={d.options?.[g]} optionsError={d.options_error?.[g] || null} values={d.values[g]} updated={d.updated?.[g]} canWrite={canWrite && d.ready && (!SETTINGS[g].super || isSuper)} aiOpen={isSuper}
              onSaved={setD} enqueue={enqueue} onDirty={(k, x) => setUnsaved((cur) => ({ ...cur, [k]: x }))} />
          ))}
        </div>
      </StagePage>
    </>
  );
}
