// ════════════════════════════════════════════════════════════════
// قراءة سجل رعاية الجهات (org-sponsor.js منطقه الخالص): إعفاءات المشاركين وطلبات رعايتهم بقراءة مجمّعة
// ════════════════════════════════════════════════════════════════
// قائمة الجهات تقرأ الجداول كاملة بصفحات (all)، وصفحة الجهة الواحدة معرّفات مشاركيها بدفعات (allFor).
// المشاركون أنفسهم يقرؤهم المستدعي بقاعدة الجهة (orgVisible في counting.ts) فلا تتكرر قاعدة العد هنا.
import { all, allFor, db } from './core.ts';
import { orgSponsorBreakdown } from './org-sponsor.js';

const ENT_BASE = 'participant_id, item, source, organization_id, revoked_at, revoked_by, created_at, granted_by';
const ENT_EX = `${ENT_BASE}, exception_kind, exception_reason, exception_by`;
const REQ_COLS = 'participant_id, organization_id, status, kind, decided_by, decided_at, reason, created_at';

// ids = null: الكل. أعمدة الاستثناء غائبة (ترحيل 20261210100000 لم يُطبَّق في بيئة ما) تُقرأ بدونها فيُحسب الوسم من التواريخ
async function readEnts(ids: string[] | null) {
  const read = (cols: string) => allFor(ids, () => db.from('entitlements').select(cols).order('id'));
  try { return await read(ENT_EX); } catch (e) {
    console.error('org sponsor: exception columns', (e as Error)?.message);
    return await read(ENT_BASE);
  }
}

export async function loadSponsorRows(ids: string[] | null, orgIds: string[] | null = null) {
  const [ents, byMember, byOrg] = await Promise.all([
    ids && !ids.length ? [] : readEnts(ids),
    ids && !ids.length ? [] : allFor(ids, () => db.from('sponsor_requests').select(REQ_COLS).order('id')),
    // من طلب مقعد الجهة أو عقدها ولم يُربط بها بعد
    orgIds && !orgIds.length ? [] : all((f, t) => {
      const q = db.from('sponsor_requests').select(REQ_COLS).eq('status', 'pending');
      return (orgIds ? q.in('organization_id', orgIds) : q.not('organization_id', 'is', null)).order('id').range(f, t);
    }),
  ]);
  return { ents: ents as any[], reqs: [...(byMember as any[]), ...(byOrg as any[])] };
}

type Member = { id: string; organization_id?: string | null; full_name?: string; created_at?: string; status?: string };

/** سجل رعاية لكل جهة من قراءة واحدة: members مشاركو الجهات المرئيون، seats من seatsUsedByOrg، approvals بانتظار اعتماد المسار */
export function breakdownsFor(orgs: any[], members: Member[], data: { ents: any[]; reqs: any[] }, seats: Record<string, number> | null, approvals: Record<string, number> = {}) {
  const byOrg = new Map<string, Member[]>();
  for (const m of members) if (m.organization_id) (byOrg.get(m.organization_id) || byOrg.set(m.organization_id, []).get(m.organization_id)!).push(m);
  // فهرسة مرة واحدة: الإعفاءات والطلبات بالمشارك، والطلبات المرتبطة بالجهة بمعرّفها، فلا تُمسح المصفوفات لكل جهة
  const group = (rows: any[], k: string) => {
    const m = new Map<string, any[]>();
    for (const r of rows) if (r[k]) (m.get(r[k]) || m.set(r[k], []).get(r[k])!).push(r);
    return m;
  };
  const entsBy = group(data.ents, 'participant_id');
  const reqsBy = group(data.reqs, 'participant_id');
  const reqsByOrg = group(data.reqs, 'organization_id');
  const out: Record<string, ReturnType<typeof orgSponsorBreakdown>> = {};
  for (const o of orgs) {
    const mine = byOrg.get(o.id) || [];
    const reqs = new Set<any>(reqsByOrg.get(o.id) || []);
    const ents: any[] = [];
    for (const m of mine) { ents.push(...(entsBy.get(m.id) || [])); for (const r of reqsBy.get(m.id) || []) reqs.add(r); }
    out[o.id] = orgSponsorBreakdown({
      org: o, members: mine, ents, reqs: [...reqs],
      seatsUsed: seats ? (seats[o.id] || 0) : null, pendingApprovals: approvals[o.id] || 0,
    });
  }
  return out;
}
