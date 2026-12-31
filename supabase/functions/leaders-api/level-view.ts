// ════════════════════════════════════════════════════════════════
// عرض المستوى المبدئي لمن ليس صاحبه: من يحمل الصف العلامة، وما تراه الجهة منه
// ════════════════════════════════════════════════════════════════
// المبدئي وحده يُعلَّم (تسكين بمصدر provisional بلا approved_at، approvalOf في logic.js)، فلا يتغير رد لا مبدئي فيه.
// والحجب عن القراء قبل حفظ القراءة من hiddenFor (level-proofs.ts)، لا من هنا
import { allFor, db } from './core.ts';
import { coordParticipant } from './logic.js';
import { proofWork, PROVISIONAL } from './level-proof.js';

/** من مستواه مبدئي من هؤلاء، أو من الجميع بـnull. قراءة واحدة لا يعود منها إلا صفوف المبدئيين */
export async function provisionalSet(ids: string[] | null): Promise<Set<string>> {
  if (ids && !ids.length) return new Set();
  const rows = await allFor(ids, () => db.from('placements').select('participant_id, dimension').eq('source', PROVISIONAL).is('approved_at', null)
    .order('participant_id').order('dimension'));
  return new Set(rows.map((r: any) => r.participant_id));
}

/** العلامة على الصف حين يكون مبدئيًا، والصف نفسه لغيره @param set من provisionalSet */
export const flagRows = <T extends { id: string }>(rows: T[], set: Set<string>): (T & { level_provisional?: true })[] =>
  (set.size ? rows.map((r) => (set.has(r.id) ? { ...r, level_provisional: true as const } : r)) : rows);

/** من يُحجب مستواه ونتائج قياسه عن القراء قبل حفظ القراءة (hiddenFor في level-proofs.ts) */
export const hiddenIds = async (ids: string[]): Promise<Set<string>> => (ids.length ? (await import('./level-proofs.ts')).hiddenFor(ids) : new Set<string>());
/** يوم فُتحت رحلة كل من بدأ بمستوى مبدئي، ثابت قبل الإثبات وبعده. للتواريخ وحدها، فتعذّره {} */
export const openedDates = async (ids: string[]): Promise<Record<string, string>> =>
  (ids.length ? await (await import('./level-proofs.ts')).openedDates(ids).catch((e) => { console.error('opened dates:', e?.message || e); return {}; }) : {});
export const isLevelHidden = async (id: string) => (await hiddenIds([id])).has(id);
/** وصل دليله وينتظر من يقرؤه (proofWork): ما يُطلب من مستشاره الآن. ومن لم يرسل بعد لا شيء عنده يُقرأ */
export const proofToRead = async (id: string) => ((await (await import('./level-proofs.ts')).proofRows([id]))[id] || []).some((r: any) => proofWork(r) === 'read');

/** صف المشارك كما يخرج إلى الجهة (coordParticipant بصلاحياتها) ومعه علامة المبدئي */
export function orgRowOf(p: any, perms: any) {
  const row: any = coordParticipant(p, perms);
  return row && p.level_provisional ? { ...row, level_provisional: true } : row;
}
