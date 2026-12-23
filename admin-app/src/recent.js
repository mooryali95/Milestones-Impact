// آخر ما فُتح في هذه الجلسة من المتصفح: المعرّف ونوعه وحدهما، بلا اسم ولا بريد. الاسم يُقرأ من فهرس البحث عند العرض،
// ويُفرَّغ عند الخروج (App.jsx)
import { parseRoute } from './route.js';

const KEY = 'mi_admin_recent';
const MAX = 6;
const KIND_OF_TAB = { participants: 'participant', orgs: 'org', experts: 'expert', programs: 'cohort', capstones: 'capstone' };

export function recentOf(hash) {
  const r = parseRoute(hash);
  const kind = r.ctx === 'leaders' ? KIND_OF_TAB[r.tab] : null;
  return kind && r.id && !r.id.includes('/') ? { kind, id: r.id } : null;
}
export function recentList() {
  try { const x = JSON.parse(sessionStorage.getItem(KEY)); return Array.isArray(x) ? x : []; } catch { return []; }
}
export function noteRecent(hash) {
  const x = recentOf(hash);
  if (!x) return;
  const list = [x, ...recentList().filter((y) => y.kind !== x.kind || y.id !== x.id)].slice(0, MAX);
  try { sessionStorage.setItem(KEY, JSON.stringify(list)); } catch { /* التخزين محجوب */ }
}
export function clearRecent() { try { sessionStorage.removeItem(KEY); } catch { /* محجوب */ } }
