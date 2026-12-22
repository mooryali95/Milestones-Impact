// حمل كل باب وفصل على كل مسار من الـ27 بالدقائق، من المحتوى الحي: القراءة بكلماته كما يراها مستواه (180 كلمة في الدقيقة)،
// والكتابة بزمن حقول الفصل المطلوبة (workMinutes) كما تقوله بطاقة المسار. نقي: يستدعيه sprints.ts، وتقرأ اللوحة ناتجه
import { DIMENSIONS, filterHandbookMd, handbookModulesFor, modelsFor, priorityFor, trackLevels, workMinutes } from './logic.js';
import { modelFields } from './capstone.js';
import { withBridges } from './track-manifest.js';
import { TRACK_KEYS } from './sprint.js';

export const READ_WPM = 180;
/** كلمات النص المقروءة: بلا علامات Markdown ولا وسوم الكتل @param {string} s */
export const readWords = (s) => String(s || '').replace(/^@\w+/gm, ' ').replace(/[|#>*`_~\-=]+/g, ' ').split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

/** @param {{ modules: any[], models: any[], tracks?: any[], since?: string }} src modules بنصوصها، tracks لمحور الأولوية الافتراضي
 * @returns {Record<string, { read: Record<string, number>, write: Record<string, number> }>} */
export function sprintLoads({ modules, models, tracks = [], since = new Date().toISOString() }) {
  const fallback = new Map(tracks.map((t) => [t.key, t.priority_dimension || null]));
  const docs = (models || []).filter((m) => m.active !== false && m.capstone_sort != null);
  // النص نفسه لمستويين متطابقين في إطاره يُحسب مرة، إلا ما فيه كتل مشروطة بإطار آخر (when=)
  const memo = new Map();
  const text = new Map();
  // واختبار الباب وسؤاله يُقرآن معه
  const extra = new Map();
  const minutes = (m, levels) => {
    if (!text.has(m.id)) { text.set(m.id, withBridges(m)); extra.set(m.id, readWords(m.quiz_md) + readWords(m.reflection_ar)); }
    const body = text.get(m.id);
    const cross = /when=/.test(body);
    const k = `${m.id}|${cross ? DIMENSIONS.map((d) => levels[d]).join() : levels[m.dimension]}`;
    if (!memo.has(k)) memo.set(k, Math.round(((readWords(filterHandbookMd(body, levels[m.dimension], 'project', levels)) + (extra.get(m.id) || 0)) / READ_WPM) * 10) / 10);
    return memo.get(k);
  };
  const out = {};
  for (const key of TRACK_KEYS) {
    const levels = trackLevels(key);
    const priority = priorityFor(levels, null, fallback.get(key) || null);
    out[key] = {
      read: Object.fromEntries(handbookModulesFor(modules || [], levels).map((m) => [m.id, minutes(m, levels)])),
      write: Object.fromEntries(modelsFor(docs, levels, 'project').map((m) => [m.key, workMinutes(modelFields(m, levels, 'project', priority, null, since))])),
    };
  }
  return out;
}
