// حد الإرسال من سجل التدقيق (مصدر واحد: التواصل من ملف المشارك contact.ts، و«ذكّره» للمراجع supervisor.ts):
// السطر يُكتب قبل الإرسال ثم تُعاد القراءة، ولا يُرسل إلا من رأى العدد القائم كله ضمن الحد. ترتيب created_at وحده لا يكفي: هو وقت
// بدء المعاملة لا إتمامها، فقد يُتم الأسبق بعد أن قرأ اللاحق ومضى. فعند الزيادة يُرفض اللاحق فورًا ويُلغي سطره، وينتظر الأسبق
// إلغاءه لحظات (SETTLE_MS) ثم يمضي، أو يُرفض إن بقيت الزيادة. فلا يتجاوز الحدَّ متزامنان، وقد يُرفض اثنان معًا نادرًا.
// والسجل لا يُحذف منه ولا يُعدَّل (محفز في القاعدة): ما لم يُرسل يُلغيه سطر ثانٍ يحمل معرّفه (after.claim)، فلا يُحسب ولا يُعرض
import { audit, db, Fail } from './core.ts';

// قراءات الأسبق المتباعدة بانتظار أن يُلغي اللاحق سطره
const SETTLE_MS = [100, 200, 400];

type Where = { action: string; released: string; ids: string[]; actor?: string | null; since?: string | null };

/** الأسطر القائمة بترتيبها، بلا ما ألغاه سطر لاحق */
export function liveClaims(rows: any[], action: string, released: string): any[] {
  const gone = new Set(rows.filter((r) => r.action === released).map((r) => String(r.after?.claim ?? '')));
  return rows.filter((r) => r.action === action && !gone.has(String(r.id)));
}

/** السطور القائمة لكيانات بعينها، الأحدث أولًا: سطر الإلغاء أحدث من سطره، فلا يُقطع عنه بالسقف. تعذّر القراءة يرمي busy */
export async function claimRows({ action, released, ids, actor = null, since = null }: Where, busy: () => Fail): Promise<any[]> {
  let q = db.from('audit_log').select('id, action, entity_id, after, created_at').in('action', [action, released]).in('entity_id', ids);
  if (actor) q = q.eq('actor', actor);
  if (since) q = q.gte('created_at', since);
  const { data, error } = await q.order('created_at', { ascending: false }).order('id', { ascending: false }).limit(1000);
  if (error) throw busy();
  return liveClaims((data || []) as any[], action, released);
}

type Claim = {
  action: string; released: string; actor: string; entity: string; entityId: string; after: Record<string, unknown>;
  // perActor: الحد لكل مرسل على الكيان، وإلا فلكل كيان أيًا كان المرسل
  limit: number; windowMs: number; perActor?: boolean;
  limited: () => Fail; busy: () => Fail; unlogged: () => Fail;
};

/** أبلغ الحد؟ قبل أي تحضير للإرسال، فلا يُكتب سطر لمن بلغه */
export async function claimOpen(c: Omit<Claim, 'after' | 'unlogged' | 'entity'>): Promise<any[]> {
  const rows = await claimRows({ action: c.action, released: c.released, ids: [c.entityId], actor: c.perActor ? c.actor : null, since: new Date(Date.now() - c.windowMs).toISOString() }, c.busy);
  if (rows.length >= c.limit) throw c.limited();
  return rows;
}

/** يحجز سطرًا ثم يرسل: يرمي limited متى زاد القائم على الحد، ويلغي السطر بسطر إن تعذّر الإرسال @returns سطر الحجز */
export async function withClaim(c: Claim, send: (row: { id: string; created_at?: string }) => Promise<unknown>): Promise<{ id: string; created_at?: string }> {
  await claimOpen(c);
  const { data, error } = await db.from('audit_log').insert({ actor_type: 'system', actor: c.actor, action: c.action, entity: c.entity, entity_id: c.entityId, before: null, after: c.after }).select('id, created_at').single();
  if (error || !(data as any)?.id) throw c.unlogged();
  const row = { ...(data as any), id: String((data as any).id) };
  try {
    for (let i = 0; ; i++) {
      const rows = await claimRows({ action: c.action, released: c.released, ids: [c.entityId], actor: c.perActor ? c.actor : null, since: new Date(Date.now() - c.windowMs).toISOString() }, c.busy);
      if (rows.length <= c.limit) break;
      if (i >= SETTLE_MS.length || !rows.reverse().slice(0, c.limit).some((r) => String(r.id) === row.id)) throw c.limited();
      await new Promise((res) => setTimeout(res, SETTLE_MS[i]));
    }
    await send(row);
  } catch (err) {
    await audit('system', c.actor, c.released, c.entity, c.entityId, null, { claim: row.id, reason: (err as any)?.code || 'error' })
      .catch((x) => console.error(`claim release ${c.action}:`, x?.message || x));
    throw err;
  }
  return row;
}
