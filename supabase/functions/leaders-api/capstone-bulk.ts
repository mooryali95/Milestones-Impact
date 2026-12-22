// ════════════════════════════════════════════════════════════════
// الإجراءات الجماعية على المبادرات (تصور صفحة المبادرات، المرحلة 5، قرار المالك 4)
// ════════════════════════════════════════════════════════════════
// admin.capstones-bulk (A.writer) وxp.capstones-bulk (نطاق الخبير myParticipantIds، وفحص advisorOf لكل بند عند التنفيذ).
// الجسم: { op: remind|assign_reviewer|approve, ids? | filters?, expert_id?, dry, batch_id?, offset? }. غير ذلك 400: القبول والإعادة لا جماعي لهما.
// المعاينة (dry) تعيد العدد والمؤهل وأول 50 اسمًا والمستثنى بسببه. التنفيذ 50 بندًا في الطلب على الأكثر، لكل بند محاولته وسطر تدقيقه
// بـbatch_id والطريقة bulk والصفة، بلا أسماء (المعرّفات وحدها). والمجموعة المؤهلة تُحسب في المعاينة والتنفيذ بالدالة نفسها (eligibility).
import { audit, db, Fail } from './core.ts';
import type { Admin } from './admin.ts';
import { BULK_ACTIONS, BULK_IDS_MAX, BULK_MAX, BULK_NAMES_MAX, BULK_REFUSED_AR, BULK_XP_ACTIONS } from './capstone-bulk.js';
import { canDecide } from './logic.js';
import { NOT_DECIDER_AR } from './labels.js';

type Body = Record<string, any>;
export type BulkActor = { kind: 'admin'; admin: Admin } | { kind: 'xp'; expert: { id: string; email: string; full_name?: string | null; status?: string | null; roles?: string[] | null } };
// key: مفتاح الصف المحجوب عن المحكّم، يخرج في الرد بدل معرّف المشارك
type Item = { id: string; name: string | null; key?: string };
type Skip = Item & { reason: string; why?: string };

const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);
const cleanIds = (v: unknown) => [...new Set((Array.isArray(v) ? v : []).map(String).filter(isUuid))].slice(0, BULK_IDS_MAX);

// للاختبارات: بدائل أفعال البند (التذكير والإسناد والاعتماد) دون بريد ولا شبكة
type Doers = { approve: (actor: BulkActor, p: any) => Promise<'done' | 'stale'>; remind: (actor: BulkActor, p: any) => Promise<'done' | 'skipped'>; assign: (actor: BulkActor, p: any, b: Body) => Promise<void> };
let doers: Doers | null = null;
export function _bulkDoers(d: Partial<Doers> | null) { doers = d ? { ...defaultDoers, ...d } as Doers : null; }

const defaultDoers: Doers = {
  approve: async (actor, p) => {
    const { approveAccepted } = await import('./capstone.ts');
    return await approveAccepted(p, actor.kind === 'admin' ? { email: actor.admin.email, role: 'admin' } : { email: actor.expert.email, role: (p as any)._as === 'deputy' ? 'deputy' : 'advisor' });
  },
  remind: async (actor, p) => {
    const { sendNudges, adminSender } = await import('./nudges.ts');
    const sender = actor.kind === 'admin' ? adminSender(actor.admin)
      : { kind: 'expert' as const, label: `المستشار ${String(actor.expert.full_name || '').trim().split(/\s+/)[0] || ''}`.trim(), by: actor.expert.email, ref: actor.expert.id, signature: actor.expert.full_name ? `— ${actor.expert.full_name}، مستشارك في برنامج القادة` : '— مستشارك في برنامج القادة' };
    const r: any = await sendNudges(sender, [p.id]);
    return r.sent ? 'done' : 'skipped';
  },
  assign: async (actor, p, b) => {
    if (actor.kind !== 'admin') throw new Fail('الإسناد للإدارة وحدها', 403, 'forbidden');
    const { adminAssign } = await import('./experts.ts');
    await adminAssign(actor.admin, { participant_id: p.id, role: 'advisor', expert_id: b.expert_id, reason: b.reason });
  },
};
const act = () => doers || defaultDoers;

/** الأهداف: المعرّفات المرسلة، أو نتائج الفلتر كلها بقاعدة القائمة نفسها (filtered في initiative-list.ts) */
async function targets(actor: BulkActor, b: Body): Promise<Item[]> {
  if (Array.isArray(b.ids)) {
    const ids = cleanIds(b.ids);
    if (!ids.length) throw new Fail('اختر مبادرة واحدة على الأقل');
    const out: Item[] = [];
    for (let i = 0; i < ids.length; i += 200) {
      // counting-exempt: أسماء المعرّفات المختارة نفسها للمعاينة والتأكيد، لا عدّ
      const { data, error } = await db.from('participants').select('id, full_name').in('id', ids.slice(i, i + 200));
      if (error) throw new Fail('تعذّر قراءة المحددة الآن، حاول بعد قليل', 503, 'busy');
      out.push(...((data || []) as any[]).map((p) => ({ id: p.id, name: p.full_name || null })));
    }
    const known = new Set(out.map((x) => x.id));
    return [...out, ...ids.filter((id) => !known.has(id)).map((id) => ({ id, name: null }))].sort((x, y) => (x.id < y.id ? -1 : 1));
  }
  if (b.filters && typeof b.filters === 'object') {
    const { filteredItems } = await import('./initiative-list.ts');
    const scope = actor.kind === 'admin' ? { kind: 'admin' as const } : { kind: 'xp' as const, expertId: actor.expert.id };
    const got = await filteredItems(scope, b.filters);
    if (got.length > BULK_IDS_MAX) throw new Fail(`نتائج الفلتر ${got.length}، والحد ${BULK_IDS_MAX} في الإجراء الواحد. ضيّق الفلاتر`, 400, 'too_many');
    return got.sort((x, y) => (x.id < y.id ? -1 : 1));
  }
  throw new Fail('اختر المبادرات أو الفلتر');
}

/** أدوار الخبير لمعرّفات بحساب مجمّع واحد (initiativeRolesFor): صفوف المشاركين بصفحات من 200، ثم المحلّل مرة */
async function rolesOf(actor: BulkActor, ids: string[]) {
  if (actor.kind !== 'xp' || !ids.length) return new Map<string, any>();
  const people: any[] = [];
  for (let i = 0; i < ids.length; i += 200) {
    // counting-exempt: صفوف المحددة نفسها لتحديد الدور، لا عدّ
    const { data, error } = await db.from('participants').select('id, organization_id, is_demo').in('id', ids.slice(i, i + 200));
    if (error) throw new Fail('تعذّر قراءة المحددة الآن، حاول بعد قليل', 503, 'busy');
    people.push(...((data || []) as any[]));
  }
  const { initiativeRolesFor } = await import('./advisor.ts');
  return await initiativeRolesFor(actor.expert, people);
}

/** المؤهل والمستثنى بسببه، بالقاعدة نفسها في المعاينة والتنفيذ. forbidden: خارج نطاق الخبير (يُذكر في التنفيذ 403 لكل بند) */
async function eligibility(actor: BulkActor, action: string, items: Item[]) {
  const skipped: Skip[] = [];
  let pool = items;
  let roles: Map<string, any> | null = null;
  if (actor.kind === 'xp') {
    // journey-guard: xp.capstones-bulk خارج XP_NO_JOURNEY، فيرفض الموجّه من لا خدمة رحلة له قبل الوصول هنا
    // نطاق المبادرات (فرق الخبراء، المرحلة 1): مشاركوه وفريق دفعاته المفعّلة، والأدوار للمجموعة كلها بحساب مجمّع واحد.
    // من يطّلع ولا يقرّر يُستثنى بحالته not_decider، غير forbidden (خارج النطاق)
    const { myTeamParticipantIds, notDeciderAr } = await import('./advisor.ts');
    // من يحكم على العمل لا يعرف صاحبه من هنا: ما أُرسل بمعرّف المشارك يعود بلا اسم (ولا رقمه المحايد، فلا يُطابَق به)، وما جاء من
    // الفلتر بمفتاح صفه واسمه المحايد كما في القائمة (initiative-list.ts)
    const { blindScope } = await import('./panel-judge.ts');
    const { nameless } = await blindScope(actor.expert.id);
    const mine = new Set(await myTeamParticipantIds(actor.expert.id));
    const inScope = items.filter((x) => mine.has(x.id) || (skipped.push({ id: x.id, name: null, reason: 'forbidden' }), false));
    const got = await rolesOf(actor, inScope.map((x) => x.id));
    roles = got;
    pool = inScope.filter((x) => {
      const r = got.get(x.id)?.role ?? null;
      if (canDecide(r)) return true;
      skipped.push({ id: x.key ?? x.id, name: r && (x.key != null || !nameless.has(x.id)) ? x.name : null, reason: r ? 'not_decider' : 'forbidden', ...(r ? { why: notDeciderAr(got.get(x.id)) } : {}) });
      return false;
    });
  }
  const ids = pool.map((x) => x.id);
  const eligible: Item[] = [];
  const people = new Map<string, any>();
  if (action === 'approve') {
    const { pendingAccepted } = await import('./capstone.ts');
    const ready = new Map((await pendingAccepted(false, ids)).map((x) => [x.p.id, x]));
    // حالة الوثيقة لما لم يُعد (غير مقبولة أو في برنامج تأييد الراعي)
    const st = new Map<string, string | null>();
    for (let i = 0; i < ids.length; i += 200) {
      const { data, error } = await db.from('capstones').select('participant_id, status').in('participant_id', ids.slice(i, i + 200));
      if (error) throw new Fail('تعذّر قراءة المحددة الآن، حاول بعد قليل', 503, 'busy');
      for (const c of (data || []) as any[]) st.set(c.participant_id, c.status);
    }
    for (const x of pool) {
      const r = ready.get(x.id);
      if (r && !r.held) { eligible.push(x); people.set(x.id, r.p); continue; }
      skipped.push({ ...x, reason: r ? 'held' : st.get(x.id) === 'accepted' ? 'sponsor' : 'not_accepted' });
    }
  } else {
    // التذكير والإسناد لمن ينتظر منه العمل: لا وثيقة، أو مسودة، أو معادة. المقدَّمة والمقبولة والمعتمدة عند غيره
    const st = new Map<string, string | null>();
    const ps = new Map<string, any>();
    for (let i = 0; i < ids.length; i += 200) {
      const part = ids.slice(i, i + 200);
      const [c, p] = await Promise.all([
        db.from('capstones').select('participant_id, status').in('participant_id', part),
        // counting-exempt: صفوف المحددة نفسها لفعل البند، لا عدّ
        db.from('participants').select('id, full_name, email, organization_id, is_demo').in('id', part),
      ]);
      if (c.error || p.error) throw new Fail('تعذّر قراءة المحددة الآن، حاول بعد قليل', 503, 'busy');
      for (const r of (c.data || []) as any[]) st.set(r.participant_id, r.status);
      for (const r of (p.data || []) as any[]) ps.set(r.id, r);
    }
    for (const x of pool) {
      if (!ps.has(x.id)) { skipped.push({ ...x, reason: 'missing' }); continue; }
      const s = st.get(x.id) || null;
      if (action === 'remind' && s && !['draft', 'returned'].includes(s)) { skipped.push({ ...x, reason: 'in_review' }); continue; }
      eligible.push(x); people.set(x.id, ps.get(x.id));
    }
  }
  return { eligible, skipped, people, roles };
}

const ACTION_AUDIT: Record<string, string> = { remind: 'capstone.bulk-remind', assign_reviewer: 'capstone.bulk-assign-reviewer', approve: 'capstone.bulk-approve' };

async function auditItem(actor: BulkActor, action: string, id: string, before: string | null, after: Record<string, unknown>, as: 'advisor' | 'deputy' = 'advisor') {
  if (actor.kind === 'admin') await audit('admin', actor.admin.email, ACTION_AUDIT[action], 'capstones', id, { status: before }, { ...after, role: 'admin', method: 'bulk' });
  else await audit('system', `expert:${actor.expert.email}`, ACTION_AUDIT[action], 'capstones', id, { status: before }, { as, ...after, role: as, method: 'bulk' });
}

export async function bulk(actor: BulkActor, b: Body) {
  // الفعل في op لا action: action اسم الإجراء في غلاف الطلب نفسه (admin.capstones-bulk)
  const action = String(b.op || '');
  if (!BULK_ACTIONS.includes(action as any)) throw new Fail(BULK_REFUSED_AR, 400, 'bad_action');
  if (actor.kind === 'xp' && !BULK_XP_ACTIONS.includes(action as any)) throw new Fail('إسناد المراجع للإدارة وحدها', 400, 'bad_action');
  if (action === 'assign_reviewer' && !isUuid(String(b.expert_id || ''))) throw new Fail('اختر المراجع');
  const items = await targets(actor, b);
  const { eligible, skipped, people, roles } = await eligibility(actor, action, items);
  if (b.dry !== false) {
    // optional-exempt: عدد المبادرات المحددة للمعاينة، لا عدّ نشاط ولا ورشة
    return { success: true, op: action, count: items.length, eligible: eligible.length, names: eligible.slice(0, BULK_NAMES_MAX).map((x) => x.name || '—'), skipped };
  }
  const batch_id = isUuid(String(b.batch_id || '')) ? String(b.batch_id) : crypto.randomUUID();
  const offset = Math.max(0, Math.floor(Number(b.offset)) || 0);
  const window = eligible.slice(offset, offset + BULK_MAX);
  const failed: { id: string; name: string | null; error: string; code?: number }[] = [];
  // خارج نطاق الخبير: 403 لكل بند في التنفيذ (مرة، في الطلب الأول)، ولا يُمس
  if (offset === 0) for (const s of skipped.filter((x) => x.reason === 'forbidden')) failed.push({ id: s.id, name: null, error: 'ليست من مشاركيك', code: 403 });
  // يطّلع ولا يقرّر: 403 not_decider لكل بند في التنفيذ (مرة)، ولا يُمس
  if (offset === 0) for (const s of skipped.filter((x) => x.reason === 'not_decider')) failed.push({ id: s.id, name: s.name, error: s.why || NOT_DECIDER_AR.reviewer, code: 403 });
  // المستشار: بوابة القرار لكل بند على خريطة الأدوار المحسوبة في هذا الطلب نفسه (eligibility)، فلا يُعاد حلّ الأدوار للنافذة مرة ثانية
  const windowRoles = actor.kind === 'xp' ? roles : null;
  let done = 0, stillEligible = 0;
  for (const x of window) {
    const p = people.get(x.id);
    try {
      if (!p?.id) throw new Fail('تعذّر قراءة المشارك', 503, 'busy');
      let as: 'advisor' | 'deputy' | null = null;
      if (actor.kind === 'xp') {
        const role = windowRoles!.get(p.id);
        if (!role) throw new Fail('تعذّر تحديد دورك الآن، حاول بعد قليل', 503, 'busy');
        const { decisionGate } = await import('./advisor.ts');
        as = (await decisionGate(actor.expert, p, 'xp', role)).as;
      }
      if (action === 'approve') {
        const r = await act().approve(actor, as ? { ...p, _as: as } : p);
        if (r === 'stale') continue;
        await auditItem(actor, action, x.id, 'accepted', { status: 'approved', batch_id }, as || 'advisor');
      } else if (action === 'remind') {
        const r = await act().remind(actor, p);
        if (r !== 'done') { failed.push({ id: x.id, name: x.name, error: 'لا تذكير مناسب الآن أو ذُكّر مؤخرًا' }); continue; }
        await auditItem(actor, action, x.id, null, { batch_id }, as || 'advisor');
      } else {
        await act().assign(actor, p, b);
        await auditItem(actor, action, x.id, null, { expert_id: b.expert_id, batch_id });
      }
      done += 1;
    } catch (e) {
      if (!(e instanceof Fail)) console.error('capstones bulk:', action, x.id, (e as Error)?.message || e);
      failed.push({ id: x.id, name: x.name, error: e instanceof Fail ? e.message : 'تعذّر الآن', ...(e instanceof Fail ? { code: e.status } : {}) });
      if (action === 'approve') stillEligible += 1;
    }
  }
  // الاعتماد يُخرج ما تم من المجموعة المؤهلة، فالطلب التالي يبدأ بعد ما بقي منها (المتعذر)؛ وغيره يبقى مؤهلًا فيُتجاوز بعدده
  const advance = action === 'approve' ? stillEligible : window.length;
  const next = offset + window.length < eligible.length ? offset + advance : null;
  return { success: true, op: action, done, failed, batch_id, next_offset: next, total: eligible.length };
}

export const adminBulk = (a: Admin, b: Body) => bulk({ kind: 'admin', admin: a }, b);
// نطاق الخبير من جلسته وحدها (e.id): myParticipantIds في المعاينة، وadvisorOf لكل بند في التنفيذ
export async function xpBulk(e: any, b: Body) { return await bulk({ kind: 'xp', expert: { id: e.id, email: e.email, full_name: e.full_name || null, status: e.status ?? null, roles: e.roles ?? null } }, b); }
