// ════════════════════════════════════════════════════════════════
// روابط لوحة الجهة العميقة: كل عرض له عنوان يُنسخ ويُرجع إليه بزر الرجوع، والتحديث يبقيه (كنمط xp-route.js)
// ════════════════════════════════════════════════════════════════
//   /org                          «اليوم»
//   ?view=people|initiatives|impact   بقية العروض (ORG_VIEWS)، و?tab= بأسمائها نفسها رابط مقبول
//   ?cohort=<معرف>                نطاق الصفحة كلها، وغيابه «كل الدفعات»
//   ?q=&state=&stage=&track=&sort= تصفية «المشاركون»، ولا تبقى في غيره
//   ?person=<معرف>                رحلة مشارك مفتوحة في «المشاركون»
//   ?tab=messages&prefs=          بريد الجهة (رابط ذيل الملخص الأسبوعي)
//   ?tab=guide                    دليل مسؤول الجهة
//   #ra-h                         المقيّمون المنتظرون (رابط الملخص الأسبوعي)، وبقية مراسي الصفحة الواحدة القديمة تُقرأ إلى عرضها
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { mergeXpSearch as mergeSearch } from './xp-route.js';

export { mergeSearch };
export const ORG_BASE = '/org';
export const ORG_VIEWS = Object.freeze(['', 'people', 'initiatives', 'impact']);
export const ORG_SORTS = Object.freeze(['name', 'progress', 'recent']);
export const ORG_STATES = Object.freeze(['', 'stuck', 'moving', 'done']);
const ID_RE = /^[A-Za-z0-9-]{1,64}$/;
const HASH_VIEW = Object.freeze({ 'op-people-h': 'people', 'op-init-h': 'initiatives', 'op-stats-h': 'initiatives', 'op-xp-h': 'initiatives', 'op-dl-h': 'impact', 'op-ind-h': 'impact', 'op-team-h': 'impact', 'op-f360': 'impact' });

/** @returns {{ view: string, cohort: string|null, q: string, state: string, stage: string, track: string, sort: string, person: string|null, msgs: boolean, guide: boolean }} */
export function parseOrgRoute(search = '', hash = '') {
  const s = new URLSearchParams(search || '');
  const id = (k) => (ID_RE.test(s.get(k) || '') ? s.get(k) : null);
  const text = (k, n) => (s.get(k) || '').slice(0, n);
  const asked = s.get('view') ?? s.get('tab');
  const person = id('person');
  const view = asked && ORG_VIEWS.includes(asked) ? asked : person || s.has('stage') || s.has('q') ? 'people' : HASH_VIEW[String(hash || '').replace(/^#/, '')] || '';
  return {
    view, cohort: id('cohort'), person: view === 'people' ? person : null,
    q: text('q', 80), state: ORG_STATES.includes(s.get('state')) ? s.get('state') : '', stage: text('stage', 80), track: text('track', 40), sort: ORG_SORTS.includes(s.get('sort')) ? s.get('sort') : 'name',
    msgs: s.get('tab') === 'messages', guide: s.get('tab') === 'guide',
  };
}

/** عنوانان بالمفاتيح نفسها، مهما كان ترتيبها */
export const sameSearch = (a, b) => { const of = (s) => { const p = new URLSearchParams(s || ''); p.sort(); return p.toString(); }; return typeof a === 'string' && of(a) === of(b); };
const LIST_KEYS = { q: null, state: null, stage: null, track: null, sort: null, person: null };
/** ما يُكتب في العنوان عند فتح عرض: الدفعة تبقى، وتصفية «المشاركون» لا تبقى في غيره */
export const orgViewPatch = (view) => ({ view: view || null, tab: null, prefs: null, ...LIST_KEYS });
/** عنوان عرض بدفعته: لروابط الشريط والمؤشرات */
export const orgHref = (view, cohort = null) => ORG_BASE + mergeSearch('', { view: view || null, cohort });
/** رابط قديم يُكتب بعنوان عرضه الحالي، وغيره يعود كما هو */
export function orgUrl(pathname, search, hash) {
  const s = new URLSearchParams(search || '');
  const { view, msgs, guide } = parseOrgRoute(search, hash);
  const old = (!s.has('view') && view) || (s.has('tab') && !msgs && !guide);
  if (!old) return pathname + (search || '') + (hash || '');
  return pathname + mergeSearch(search, { view: view || null, tab: null }) + (HASH_VIEW[String(hash || '').replace(/^#/, '')] ? '' : hash || '');
}

/** العرض المفتوح وتصفيته من العنوان، فالتحديث والرجوع والرابط المنسوخ تعيده كما كان.
 *  go(patch): مدخل تاريخ جديد من أعلى الصفحة بتركيز على عنوان العرض، وset(patch): تصفية بلا مدخل جديد */
export function useOrgRoute() {
  const [route, setRoute] = useState(() => {
    try { const u = orgUrl(location.pathname, location.search, location.hash); if (u !== location.pathname + location.search + location.hash) history.replaceState(history.state, '', u); } catch { /* عنوان بلا تغيير */ }
    return parseOrgRoute(location.search, location.hash);
  });
  const after = useRef(null);
  const read = () => setRoute(parseOrgRoute(location.search, location.hash));
  const keepScroll = () => { try { history.replaceState({ ...(history.state || {}), orgScroll: window.scrollY }, ''); } catch { /* لا شيء */ } };
  useEffect(() => {
    const on = () => { after.current = { y: history.state?.orgScroll ?? 0 }; read(); };
    window.addEventListener('popstate', on);
    window.addEventListener('pagehide', keepScroll);
    // الموضع تعيده اللوحة نفسها (المحفوظ في المدخل)، فلا يسابقها استرجاع المتصفح
    let prev = null;
    try { prev = history.scrollRestoration; history.scrollRestoration = 'manual'; } catch { /* متصفح بلا الخاصية */ }
    return () => { window.removeEventListener('popstate', on); window.removeEventListener('pagehide', keepScroll); try { if (prev) history.scrollRestoration = prev; } catch { /* لا شيء */ } };
  }, []);
  useLayoutEffect(() => {
    const a = after.current; after.current = null;
    if (!a) return;
    try { window.scrollTo(0, a.y || 0); } catch { /* بيئة بلا تمرير */ }
    if (a.focus) document.getElementById(a.focus)?.focus?.({ preventScroll: true });
  }, [route]);
  const write = (patch, push, state = null) => {
    const url = location.pathname + mergeSearch(location.search, patch);
    try { if (push) { const orgFrom = location.search; keepScroll(); history.pushState({ ...state, orgFrom }, '', url); } else history.replaceState(history.state, '', url); } catch { /* عنوان بلا تغيير */ }
    read();
  };
  return {
    route,
    go: (patch, { focus = 'op-view-h', state = { orgIn: true } } = {}) => { after.current = { y: 0, focus }; write(patch, true, state); },
    set: (patch) => write(patch, false),
    // الإغلاق رجوع في التاريخ حين يكون المدخل السابق هو الصفحة نفسها بلا ما يُغلق، وإلا يبدّل العنوان في مكانه: فلا يفتح مشاركًا
    // فُتح قبله، ولا يُسقط تصفية كُتبت بعد الفتح. focus: null لما يعيد تركيزه بنفسه، فيبقى موضع الصفحة
    close: (patch, { focus = 'op-view-h' } = {}) => {
      if (history.state?.orgIn && sameSearch(history.state.orgFrom, mergeSearch(location.search, patch))) { history.back(); return; }
      if (focus) after.current = { y: 0, focus };
      write(patch, false);
    },
  };
}
