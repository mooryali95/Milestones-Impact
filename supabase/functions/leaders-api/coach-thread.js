// ════════════════════════════════════════════════════════════════
// خيط واحد بين جلسات المشارك مع خبيره: ما قبل الجلسة، وتأكيدها، والخطوة المتفق عليها. نقي بلا قاعدة، يقرؤه الخادم والشاشات
// ════════════════════════════════════════════════════════════════
// الجلسة الفردية وحدها: الجماعية لها ورقتها (coaching-groups.ts). ولا حقل جديد: الخطوة في coaching_sessions.commitment.
// من يراها: المشارك ومستشاره وفريق البرنامج. لا تدخل الرحلة (journeyFor) فلا تصل إلى جهة ولا إلى خبير آخر.
import { countedItems } from './optional.js';
import { currentStages, handedIn, itemState } from './journey-map.js';

export const STEP_MAX = 300;
export const MARK_DAYS = 7;            // كورقة الجلسة الجماعية: أسبوع بعد الجلسة، ثم يصححها فريق الإدارة
export const THREAD_AR = Object.freeze({
  seen: 'تراها أنت ومستشارك وفريق البرنامج، ولا تراها جهتك.',
  seenXp: 'يراها المشارك ومستشاره وفريق البرنامج، ولا تراها جهته.',
  again: 'تبدأ جلستك القادمة بسؤال: هل تمت؟',
  closed: `يُؤكَّد الحضور بعد بدء الجلسة وحتى ${MARK_DAYS} أيام من انتهائها. بعد ذلك يسجّله فريق الإدارة`,
});
export const cleanStep = (v) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, STEP_MAX);

/** ما يفعله الخبير في جلسته الآن: confirm يؤكدها، وedit يعدّل ما أكده هو، وstep يكتب الخطوة وحدها (أكدها غيره)، وnull لا شيء
 * @param {any} s صف coaching_sessions @returns {'confirm'|'edit'|'step'|null} */
export function markState(s, email, now = Date.now()) {
  if (!s?.starts_at || s.group_id) return null;
  const from = Date.parse(s.starts_at), to = Date.parse(s.ends_at || s.starts_at) + MARK_DAYS * 864e5;
  if (now < from || now > to) return null;
  if (s.status === 'booked') return 'confirm';
  if (!['attended', 'no_show'].includes(s.status)) return null;
  if (s.confirmed_by && String(s.confirmed_by).toLowerCase() === String(email || '').toLowerCase()) return 'edit';
  return s.status === 'attended' ? 'step' : null;
}

/** آخر خطوة اتفقا عليها: من آخر جلسة فردية حضرها. الجلسة التي بلا خطوة تطوي ما قبلها، فلا يُسأل عن قديم @param {any[]} rows */
export function lastStep(rows) {
  const last = (rows || []).filter((s) => s.status === 'attended' && !s.group_id && s.starts_at)
    .sort((a, b) => String(b.starts_at).localeCompare(String(a.starts_at)))[0];
  return last?.commitment ? { text: last.commitment, at: last.starts_at, session_id: last.id } : null;
}

/** أين هو قبل الجلسة: السبرنت الذي يقود (أو مرحلته) وسؤاله، وما بقي بيده بالاسم، وما ينتظر المراجعة @param {any[]} journey */
export function briefOf(journey, now = new Date()) {
  const active = (journey || []).filter((s) => s.sprint && s.status === 'active');
  const stage = active.find((s) => !handedIn(s, now)) || active.at(-1) || currentStages(journey || []).stages?.[0] || null;
  if (!stage) return null;
  const items = countedItems(stage.items);
  const by = (st) => items.filter((i) => itemState(i, now) === st).map((i) => i.title_ar);
  return {
    title: stage.title_ar, no: stage.sprint ? `${stage.sprint.unit} ${stage.sprint.n} من ${stage.sprint.of}` : '', ask: stage.sprint?.ask || '',
    left: by('todo'), review: by('review'),
  };
}
