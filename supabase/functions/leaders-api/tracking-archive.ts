// متابعة المبادرة السابقة إلى نهايتها: من أنهى برنامجًا وبدأ غيره تُؤرشف مبادرته المعتمدة، ويبقى شهرها ومراجعتا أثرها لها كما كانت.
// التحديثات تُكتب في صف الأرشيف نفسه (capstone_resets.archived.capstone_updates)، فلا مصدر ثانٍ لها: يقرؤها الأثر والجهة السابقة من هناك
import { db, Fail, must } from './core.ts';
import { missingTable } from './missing-column.ts';
import { NEW_PROGRAM } from './initiative-archive.ts';

type Row = Record<string, any>;
const COLS = 'id, participant_id, archived';
const moved = (q: any) => q.eq('archived->context->>reason', NEW_PROGRAM);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** وثيقة مؤرشفة معتمدة لصاحبها: صفها بشكل صف capstones ومعه archive_id، وتحديثاتها. null: ليست له أو ليست معتمدة */
export async function archivedCapstone(participantId: string, archiveId: unknown): Promise<{ cap: Row; updates: Row[] } | null> {
  if (!UUID.test(String(archiveId || ''))) return null;
  const r = must(await moved(db.from('capstone_resets').select(COLS).eq('id', String(archiveId)).eq('participant_id', participantId)).maybeSingle()) as Row | null;
  const c = r?.archived?.capstone;
  if (!r || c?.status !== 'approved' || !c.snapshot) return null;
  return { cap: { ...c, participant_id: r.participant_id, archive_id: r.id }, updates: [...(r.archived.capstone_updates || [])].sort((a: Row, b: Row) => String(a.period).localeCompare(String(b.period))) };
}

/**
 * تعديل صف الأرشيف بمقارنة ثم كتابة (tracking_rev): كتابتان متزامنتان (القائد والراعي) لا تمحو إحداهما الأخرى. fn تعيد الأرشيف الجديد، أو null حين
 * لم يعد الشرط قائمًا فلا كتابة، ويعود false
 */
export async function patchArchive(id: string, fn: (archived: Row) => Row | null): Promise<boolean> {
  for (let i = 0; i < 4; i++) {
    const r = must(await moved(db.from('capstone_resets').select(COLS).eq('id', id)).maybeSingle()) as Row | null;
    if (!r) return false;
    const rev = r.archived.tracking_rev ?? null;
    const next = fn(r.archived);
    if (!next) return false;
    const q = db.from('capstone_resets').update({ archived: { ...next, tracking_rev: Number(rev || 0) + 1 } }).eq('id', id);
    const hit = must(await (rev == null ? q.is('archived->>tracking_rev', null) : q.eq('archived->>tracking_rev', String(rev))).select('id')) as Row[] | null;
    if (hit?.length) return true;
  }
  throw new Fail('تعذّر الحفظ الآن، حاول بعد قليل', 503, 'busy');
}

/** صف الشهر في الأرشيف: يُحدَّث إن وُجد وإلا يُضاف. يعيد معرّفه. لو سبقه الراعي بقراره (تأكيد) لا يُكتب فوقه */
export async function putArchivedUpdate(id: string, period: string, patch: Row): Promise<string> {
  let uid = '';
  const now = new Date().toISOString();
  const ok = await patchArchive(id, (a) => {
    const list: Row[] = a.capstone_updates || [];
    const old = list.find((u) => u.period === period);
    if (old?.verify_status === 'confirmed') return null;
    uid = old?.id || crypto.randomUUID();
    const row = { ...(old || { id: uid, participant_id: a.capstone?.participant_id, period, created_at: now }), ...patch };
    return { ...a, capstone_updates: old ? list.map((u) => (u === old ? row : u)) : [...list, row] };
  });
  if (!ok) throw new Fail('أكّد الراعي هذه المراجعة، فلا تُعدَّل', 409, 'verifying');
  return uid;
}

/** تعديل تحديث بعينه في الأرشيف حين يصدق شرطه */
export const patchArchivedUpdate = (id: string, updateId: string, patch: Row, when: (u: Row) => boolean = () => true) => patchArchive(id, (a) => {
  const list: Row[] = a.capstone_updates || [];
  const old = list.find((u) => u.id === updateId);
  return old && when(old) ? { ...a, capstone_updates: list.map((u) => (u === old ? { ...u, ...patch } : u)) } : null;
});

/** رابط الراعي لمراجعة مبادرة أُرشفت: التحديث ببصمة رابطه ومعه archive_id */
export async function archivedByToken(hashed: string): Promise<Row | null> {
  const r: any = await moved(db.from('capstone_resets').select(COLS)).contains('archived->capstone_updates', JSON.stringify([{ verify_token_hash: hashed }])).limit(1).maybeSingle();
  if (missingTable(r?.error)) return null;
  const row = must(r) as Row | null;
  const u = (row?.archived?.capstone_updates || []).find((x: Row) => x.verify_token_hash === hashed);
  return row && u ? { ...u, participant_id: row.participant_id, archive_id: row.id } : null;
}
