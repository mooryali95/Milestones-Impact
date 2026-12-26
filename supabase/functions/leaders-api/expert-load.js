// حِمل الخبراء الآن لقائمة الإدارة: ما يشغل كل خبير، ومن يخدمهم، بقاعدة الترشيح نفسها (capacityOf في logic.js):
// كل طلب قائم أو جلسة قادمة وحدة واحدة، والجلسة الجماعية مرة أيًا كان عدد من فيها.
import { tallyOnce } from './logic.js';

/**
 * @param {{ requests?: any[], sessions?: any[] }} src requests: المعروض والمقبول وحدهما، وsessions: جلسات الخبراء، ولا يُحسب منها إلا القادم المحجوز
 * @returns {{ by: Record<string, { requests: number, upcoming: number, people: number }>, serving: number }} people وserving: مشاركون مختلفون،
 * والمعروض على الخبير يشغله ولا يُعد صاحبه ممن يخدمهم قبل أن يقبل
 */
export function expertLoads({ requests = [], sessions = [] }, now = Date.now()) {
  const next = (sessions || []).filter((s) => s.expert_id && s.status === 'booked' && Date.parse(s.starts_at) >= now);
  const upcoming = tallyOnce(next);
  const by = {}, people = {}, all = new Set();
  const row = (id) => (by[id] ||= { requests: 0, upcoming: upcoming[id] || 0, people: 0 });
  const serve = (id, p) => { if (!p) return; (people[id] ||= new Set()).add(p); all.add(p); };
  for (const r of requests || []) {
    if (!r.expert_id) continue;
    row(r.expert_id).requests += 1;
    if (r.status === 'accepted') serve(r.expert_id, r.participant_id);
  }
  for (const s of next) { row(s.expert_id); serve(s.expert_id, s.participant_id); }
  for (const [id, set] of Object.entries(people)) by[id].people = set.size;
  return { by, serving: all.size };
}
