// ════════════════════════════════════════════════════════════════
// الرأي الثاني والتحكيم على الهاتف: صفحة بملء الشاشة فوق «صندوقك»، ومعيار واحد مفتوح في كل مرة
// ════════════════════════════════════════════════════════════════
// شجرة واحدة للهاتف والحاسوب، فتدوير الجهاز لا يعيد تركيب النموذج. على الحاسوب والجهاز اللوحي يبقى النموذج في صفه كما كان.
// الرجوع (زر الجهاز أو الرابط) لا يحذف ما قُيّم: يبقى في ذاكرة الصفحة (blind-kept.js)، والحذف بزر «إلغاء» بعد سؤال. الأنماط في xp-stage.css (.bl-)
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BLIND_AR, RUBRIC_LEVEL_AR, XP_VIEW_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { RubricLevels } from '../../../shared/ui/RubricLevels.jsx';
import { dismissSheets } from '../ConfirmDialog.jsx';
import { trapTab, usePhone, useSheetHistory, useSheetShell } from '../xp-sheet.js';

export const BLIND_SHEET_AR = Object.freeze({
  start: 'ابدأ التقييم', resume: 'أكمل التقييم',
  rate: 'قيّم المعايير', rated: 'هذا تقييمك',
  progress: (/** @type {number} */ n, /** @type {number} */ all) => `${n} من ${all}`,
});

let shown = false;
/** onLeave: يغلق الصفحة ويُبقي ما قُيّم */
export function BlindSheet({ kind, name, due = null, onLeave, children }) {
  const small = usePhone();
  const root = useRef(null);
  const title = useRef(null);
  const [phone, setPhone] = useState(false);
  // صفحة واحدة في كل مرة. ما فُتح في عرض أوسع ثم أخفته التصفية أو سبقه غيره قبل تدوير الجهاز يُغلق، وتقييمه محفوظ
  useLayoutEffect(() => {
    if (!small) return undefined;
    if (shown || root.current?.closest('[hidden]')) { onLeave(); return undefined; }
    shown = true; setPhone(true);
    return () => { shown = false; setPhone(false); };
  }, [small]);
  useSheetHistory(phone, () => { dismissSheets(); onLeave(); });
  useSheetShell(phone);
  // التركيز على اسم البند حين تُفتح (لا على من يكتب ودوّر جهازه)، ويعود إلى الزر الذي فتحها، أو إلى عنوان القسم إن خرج صفه
  useEffect(() => {
    if (!phone) return undefined;
    const row = root.current?.parentElement;
    const section = root.current?.closest('section');
    if (!root.current?.contains(document.activeElement)) title.current?.focus({ preventScroll: true });
    return () => { setTimeout(() => {
      if (document.activeElement !== document.body) return;
      const h = section?.querySelector('h2');
      if (!row?.isConnected && h) h.tabIndex = -1;
      (row?.isConnected ? row.querySelector('button') : h)?.focus({ preventScroll: true });
    }, 0); };
  }, [phone]);
  const keys = (e) => { if (e.key === 'Escape') { e.stopPropagation(); onLeave(); } else trapTab(e, e.currentTarget); };
  return (
    <div ref={root} className={phone ? 'bl-sheet bl-on stp' : 'bl-sheet'} data-testid="blind-sheet" {...(phone ? { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'bl-name', onKeyDown: keys } : {})}>
      {phone && (
        <div className="bl-head">
          <button type="button" className="link bl-back" onClick={onLeave}>{XP_VIEW_AR.backTo('')}</button>
          <p className="bl-kind">{kind}</p>
          <h2 id="bl-name" ref={title} tabIndex={-1} data-testid="blind-name">{name || BLIND_AR.unknown}</h2>
          {due && <p>{due}</p>}
          <p className="bl-fine">{BLIND_AR.note}</p>
        </div>
      )}
      {children}
    </div>
  );
}

/** معايير الوثيقة بمستوياتها. على الهاتف يُطوى المعيار حين يُقيَّم ويُفتح التالي الذي لم يُقيَّم، والمستوى المختار بجانب اسمه.
 *  التنقل بالأسهم بين المستويات يختار ولا يطوي، فلا يضيع موضع التركيز. before وafter: ما يسبق مستويات المعيار المفتوح وما يليها (قرار الوثيقة) */
export function CritFolds({ rubric, scores, onPick, disabled = false, testid, before = null, after = null }) {
  const phone = usePhone();
  const [open, setOpen] = useState(() => rubric.find((r) => !scores[r.key])?.key || null);
  const [go, setGo] = useState(null);
  const list = useRef(null);
  useEffect(() => {
    if (!go) return;
    const li = [...(list.current?.children || [])].find((x) => x.dataset.key === go.key);
    li?.querySelector('.bl-crit')?.focus({ preventScroll: true });
    // اكتملت: يظهر «هذا تقييمك» وتحته المعايير بمستوياتها
    const head = go.done && list.current?.closest('.bl-form')?.querySelector('.bl-rate');
    if (head) head.scrollIntoView?.({ block: 'start' }); else li?.scrollIntoView?.({ block: 'nearest' });
  }, [go]);
  const pick = (r, i, n, by) => {
    onPick(r.key, n);
    if (!phone || by === 'keys') return;
    const next = [...rubric.slice(i + 1), ...rubric.slice(0, i)].find((x) => !scores[x.key]);
    setOpen(next?.key || null);
    setGo({ key: next?.key || r.key, done: !next });
  };
  return (
    <ol className="dz-crits" ref={list} data-testid={testid}>{rubric.map((r, i) => {
      const shown = !phone || open === r.key;
      return (
        <li key={r.key} className="dz-crit" data-key={r.key}>
          {phone
            ? <h4 className="bl-h"><button type="button" className="bl-crit" aria-expanded={shown} onClick={() => setOpen(shown ? null : r.key)}><span>{r.title}</span>{scores[r.key] ? <small>{RUBRIC_LEVEL_AR[scores[r.key]]}</small> : null}</button></h4>
            : <b>{r.title}</b>}
          <div className="bl-levels" hidden={!shown}>{shown && before?.(r)}<RubricLevels r={r} value={scores[r.key] || null} disabled={disabled} onPick={(n, by) => pick(r, i, n, by)} />{shown && after?.(r)}</div>
        </li>
      );
    })}</ol>
  );
}
