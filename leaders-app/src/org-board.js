// لوحة «أين وصلت كل دفعة» بلا واجهة: من خرائط الرحلة التي يرسلها الخادم (journey_maps) كما هي، بلا حساب ثانٍ.
// عمود لكل مرحلة من مراحل الرحلة، والتي «تسير معًا» عمود واحد يُعدّ فيه الشخص مرة، والمسار المستمر والخدمة والموقوفة ليست مواضع
import { ORG_VIEW_AR as V } from '../../supabase/functions/leaders-api/org-view-text.js';

export const DONE = '@done';
const uniq = (list) => [...new Map(list.map((x) => [x.id, x])).values()];

function columnsOf(map) {
  const tg = map.lanes?.together || {}, tracks = map.lanes?.tracks || [];
  const today = map.cohort?.today_stages || (map.cohort?.today_stage ? [map.cohort.today_stage] : []);
  const cols = new Map();
  for (const s of map.stages || []) {
    if (s.off || s.service || tracks.includes(s.key)) continue;
    const key = tg[s.key] || s.key;
    const c = cols.get(key) || { key, titles: [], people: [], here: 0, now: false };
    c.titles.push(s.title);
    c.people.push(...(s.people || []));
    c.here = Math.max(c.here, s.here || 0);
    c.now = c.now || today.includes(s.key);
    cols.set(key, c);
  }
  return [...cols.values()].map((c) => {
    const people = uniq(c.people);
    return { key: c.key, title: c.titles.join(' و'), now: c.now, people, n: Math.max(map.here_by_group?.[c.key] ?? c.here, people.length) };
  });
}

/** جداول اللوحة: دفعات البرنامج الواحد في جدول، والمختلفة مراحلها كل في جدوله
 * @param {any} d لوحة النطاق @param {any} sc @param {string|null} [cohort]
 * @returns {{ key: string, cols: { key: string, title: string, n: number }[], rows: { id: string, name: string, members: number, cells: any[] }[] }[]} */
export function boardOf(d, stuck = new Map(), cohort = null) {
  const only = d?.export_cohorts?.[0];
  const maps = d?.journey_maps?.length ? d.journey_maps
    : d?.journey_map ? [{ cohort_id: only?.cohort_id || null, name: d.journey_map.cohort?.name || only?.name || d.journey_map.program?.name || '', members: d.journey_map.totals?.total || 0, map: d.journey_map }] : [];
  const tables = new Map();
  for (const m of maps) {
    if (cohort && m.cohort_id !== cohort) continue;
    const cells = columnsOf(m.map);
    if (!cells.length) continue;
    const finished = m.map.totals?.finished || 0;
    cells.push({ key: DONE, title: V.board.finished, now: false, n: finished, people: [] });
    // المتوقف أولًا في خانته، ثم من لا اسم له بعدد ما بقي
    const row = { id: m.cohort_id || 'all', name: m.name, members: m.members,
      cells: cells.map((c) => ({ ...c, people: c.people.map((p) => ({ id: p.id, name: p.name, stuck: stuck.get(p.id) || null })).sort((a, b) => (b.stuck ? 1 : 0) - (a.stuck ? 1 : 0)) })) };
    const key = cells.map((c) => c.title).join('|');
    const t = tables.get(key) || { key, cols: cells.map(({ key: k, title }) => ({ key: k, title, n: 0 })), rows: [] };
    row.cells.forEach((c, i) => { t.cols[i].n += c.n; });
    t.rows.push(row);
    tables.set(key, t);
  }
  return [...tables.values()];
}

/** مدى رسم «قبل وبعد» من القيم نفسها، فلا يبدو الفرق أكبر مما هو: هامش 8 نقاط على الطرفين، وبين 0 و100 */
export function spanOf(rows) {
  const xs = rows.flatMap((r) => [r.pre, r.post]).filter((x) => Number.isFinite(x));
  if (!xs.length) return null;
  const from = Math.max(0, Math.floor((Math.min(...xs) - 8) / 10) * 10), to = Math.min(100, Math.ceil((Math.max(...xs) + 8) / 10) * 10);
  return { from, to: Math.max(to, from + 10) };
}
export const at = (v, s) => Math.max(0, Math.min(100, ((v - s.from) / (s.to - s.from)) * 100));
