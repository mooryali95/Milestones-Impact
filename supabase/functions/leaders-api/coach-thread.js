// ════════════════════════════════════════════════════════════════
// خيط واحد بين جلسات المشارك مع خبيره: ما قبل الجلسة، وتأكيدها، والخطوة المتفق عليها. نقي بلا قاعدة، يقرؤه الخادم والشاشات
// ════════════════════════════════════════════════════════════════
// الجلسة الفردية وحدها: الجماعية لها ورقتها (coaching-groups.ts). ولا حقل جديد: الخطوة في coaching_sessions.commitment.
// من يراها: المشارك ومستشاره وفريق البرنامج. لا تدخل الرحلة (journeyFor) فلا تصل إلى جهة ولا إلى خبير آخر.
import { countedItems } from './optional.js';
import { currentStages, handedIn, inHand, itemState } from './journey-map.js';
import { MARK_DAYS, THREAD_AR } from './coach-thread-copy.js';

export { MARK_DAYS, THREAD_AR };

export const STEP_MAX = 300;
// المشارك يرى الخطوة شهرًا ونصفًا (متابعة الأثر شهرية)، ثم تبقى في موجز خبيره وحده
export const STEP_DAYS = 45;
// قبل هذا اليوم كان «الالتزام» حقلًا للإدارة لا يراه المشارك، فما كُتب قبله لا يُعرض له ولا لخبيره
export const STEP_SINCE = '2026-12-23';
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

/** آخر خطوة متفق عليها. لكل خبير خيطه: آخر جلسة له مع المشارك بلا خطوة تطوي ما قبلها عنده وحده، ولا تمحو خطوة خبير آخر
 * @param {any[]} rows */
export function lastStep(rows) {
  const per = new Map();
  for (const s of (rows || []).filter((x) => x.status === 'attended' && !x.group_id && x.starts_at).sort((a, b) => Date.parse(b.starts_at) - Date.parse(a.starts_at))) if (!per.has(s.expert_id)) per.set(s.expert_id, s);
  const last = [...per.values()].find((s) => s.commitment && String(s.updated_at || '') >= STEP_SINCE);
  return last ? { text: last.commitment, at: last.starts_at, session_id: last.id, expert_id: last.expert_id } : null;
}

/** أين هو قبل الجلسة: السبرنت الذي يقود (أو مرحلته) وسؤاله، وما بقي بيده بالاسم، وما ينتظر المراجعة.
 * @param {any[]} journey */
export function briefOf(journey, now = new Date()) {
  const active = (journey || []).filter((s) => s.sprint && s.status === 'active');
  const hand = (st) => countedItems(st.items).filter((i) => inHand(i, now));
  // ما فيه عمل بيده أولًا، كخطوته التالية عنده: سبرنت لم يبق فيه إلا جلستكما لا يحجب ما فُتح بعده
  const stage = active.find((s) => hand(s).length) || active.find((s) => !handedIn(s, now)) || active.at(-1) || currentStages(journey || []).stages?.[0] || null;
  if (!stage) return null;
  return {
    title: stage.title_ar, no: stage.sprint ? `${stage.sprint.unit} ${stage.sprint.n}${stage.sprint.of ? ` من ${stage.sprint.of}` : ''}` : '', ask: stage.sprint?.ask || '',
    left: hand(stage).map((i) => i.title_ar), review: countedItems(stage.items).filter((i) => itemState(i, now) === 'review').map((i) => i.title_ar),
  };
}
