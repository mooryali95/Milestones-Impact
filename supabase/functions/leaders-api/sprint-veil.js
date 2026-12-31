// رحلة المشارك عند خبير لم يحفظ قراءة دليل مستواه (level-proof.js): عدد سبرنتاته يكشف مستواه، فلا يصله بأي طريق. منطق خالص بلا قاعدة
import { currentStages, stageNow } from './journey-map.js';

/** موضع من أنهى ما فُتح له وما يليه سبرنت لم يُفتح: يُقال بلا اسمه. ويُقرأ بعد «في» وبعد «المرحلة الحالية:» */
export const NEXT_WAIT_AR = 'انتظار ما يُفتح له';
export const LOCKED_MILESTONE_AR = 'مَعلم مرحلة لم تُفتح';
/** رحلته عنده: عدد سبرنتاته يتبع مستواه، فلا يصل العدد ولا ما لم يُفتح منها، ولا سبب إقفال ما بعدها (يسمّيها واحدًا واحدًا).
 * now: موضعه (stageNow). wait: ما يليه سبرنت مقفل. keep: هل بقيت مرحلة هذا البند (معلم أو تدخّل)
 * @param {any[]} journey */
export function hideSprintCount(journey) {
  const all = Array.isArray(journey) ? journey : [];
  const cut = (/** @type {any} */ s) => !!s?.sprint && s.status === 'locked';
  // folded_from يسمّي سبرنتًا ليس من رحلته
  const items = (/** @type {any} */ s) => (Array.isArray(s.items) ? { items: s.items.map(({ folded_from: _f, ...i }) => i) } : {});
  const out = all.filter((s) => !cut(s)).map(({ lock: _l, ...s }) => ({ ...s, ...items(s), lock_reason: null, ...(s.sprint ? { sprint: { ...s.sprint, of: null } } : {}) }));
  const keys = new Set(out.map((s) => s.key));
  const wait = cut(currentStages(all).stage), at = stageNow(all);
  const now = wait ? { ...at, stage: NEXT_WAIT_AR, stages: [NEXT_WAIT_AR], together: false, label: `المرحلة الحالية: ${NEXT_WAIT_AR}` } : at;
  return { journey: out, now, wait, sprints: all.some((s) => !!s?.sprint), keep: (/** @type {any} */ key) => !key || keys.has(key) };
}
/** معالمه معها: المنجز يبقى (قد ينتظر تقييمه)، والمتأخر يبقى تأخره بلا اسم مرحلته، وما سواهما من مرحلة مقطوعة يسقط
 * @param {any[]} list @param {(key: any) => boolean} keep @returns {any[]} */
export const hideSprintMilestones = (list, keep) => (list || []).filter((m) => m.done || m.status === 'late' || keep(m.stage_key))
  .map((m) => (m.done || keep(m.stage_key) ? m : { ...m, stage_key: null, title_ar: LOCKED_MILESTONE_AR, description_ar: null, approve_block: m.approve_block ? 'مرحلته لم تُفتح للمشارك بعد' : null }));
/** شروط شهادته معها: شرط التدريب يبقى بلا «كم من كم»، فالورش الخاصة بسبرنت لم يُفتح تزيد مجموعه
 * @param {any} list ناتج passChecklist @returns {any} */
export const hideTrainingCount = (list) => (list ? { ...list, items: (list.items || []).map((/** @type {any} */ i) => (i.key === 'training' ? { ...i, label: i.label.replace(/ \([^)]*\)$/, '') } : i)) } : list);
