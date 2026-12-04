// ════════════════════════════════════════════════════════════════
// الإجراءات الجماعية على المبادرات (تصور صفحة المبادرات، المرحلة 5، قرار المالك 4)
// ════════════════════════════════════════════════════════════════
// admin.capstones-bulk (A.writer) وxp.capstones-bulk (نطاق الخبير myInitiativeParticipantIds، وفحص initiativeReviewerOf لكل بند عند التنفيذ).
// الجسم: { op: remind|assign_reviewer|approve, ids? | filters?, expert_id (assign_reviewer: معرّف خبير معتمد للرحلة، أو null لإعادة الافتراضي), dry, batch_id?, offset? }. غير ذلك 400: القبول والإعادة لا جماعي لهما.
// المعاينة (dry) تعيد العدد والمؤهل وأول 50 اسمًا والمستثنى بسببه. التنفيذ 50 بندًا في الطلب على الأكثر، لكل بند محاولته وسطر تدقيقه
// بـbatch_id والطريقة bulk والصفة، بلا أسماء (المعرّفات وحدها). والمجموعة المؤهلة تُحسب في المعاينة والتنفيذ بالدالة نفسها (eligibility).
import { audit, db, Fail } from './core.ts';
import type { Admin } from './admin.ts';
import { BULK_ACTIONS, BULK_IDS_MAX, BULK_MAX, BULK_NAMES_MAX, BULK_REFUSED_AR, BULK_XP_ACTIONS } from './capstone-bulk.js';

type Body = Record<string, any>;
export type BulkActor = { kind: 'admin'; admin: Admin } | { kind: 'xp'; expert: { id: string; email: string; full_name?: string | null } };
type Item = { id: string; name: string | null };
type Skip = Item & { reason: string };

const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);
const cleanIds = (v: unknown) => [...new Set((Array.isArray(v) ? v : []).map(String).filter(isUuid))].slice(0, BULK_IDS_MAX);

// للاختبارات: بدائل أفعال البند (التذكير والإسناد والاعتماد) دون بريد ولا شبكة
type Doers = { approve: (actor: BulkActor, p: any) => Promise<'done' | 'stale'>; remind: (actor: BulkActor, p: any) => Promise<'done' | 'skipped'>; assign: (actor: BulkActor, p: any, expertId: string | null, batchId: string) => Promise<'done' | 'same'> };
let doers: Doers | null = null;
export function _bulkDoers(d: Partial<Doers> | null) { doers = d ? { ...defaultDoers, ...d } as Doers : null; }

const defaultDoers: Doers = {
  approve: async (actor, p) => {
    const { approveAccepted } = await import('./capstone.ts');
    return await approveAccepted(p, actor.kind === 'admin' ? { email: actor.admin.email, role: 'admin' } : { email: actor.expert.email, role: 'advisor' });
  },
  remind: async (actor, p) => {
    const { sendNudges, adminSender } = await import('./nudges.ts');
    const sender = actor.kind === 'admin' ? adminSender(actor.admin)
      : { kind: 'expert' as const, label: `المستشار ${String(actor.expert.full_name || '').trim().split(/\s+/)[0] || ''}`.trim(), by: actor.expert.email, ref: actor.expert.id, signature: actor.expert.full_name ? `— ${actor.expert.full_name}، مستشارك في برنامج القادة` : '— مستشارك في برنامج القادة' };
    const r: any = await sendNudges(sender, [p.id]);
    return r.sent ? 'done' : 'skipped';
  },
  // إسناد مراجع المبادرة (المستوى الرابع، initiativeReviewerOf) بالدالة الواحدة نفسها التي يستدعيها الإسناد الفردي.
  // كان يفتح طلب خبير (adminAssign)، فلا يغيّر من يراجع المبادرة؛ adminAssign باقٍ لطلبات الخدمة كما هو
  assign: async (actor, p, expertId, batchId) => {
    if (actor.kind !== 'admin') throw new Fail('الإسناد للإدارة وحدها', 403, 'forbidden');
    return await setReviewer({ email: actor.admin.email }, p, expertId, { method: 'bulk', batch_id: batchId });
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

/** المؤهل والمستثنى بسببه، بالقاعدة نفسها في المعاينة والتنفيذ. forbidden: خارج نطاق الخبير (يُذكر في التنفيذ 403 لكل بند) */
async function eligibility(actor: BulkActor, action: string, items: Item[]) {
  const skipped: Skip[] = [];
  let pool = items;
  if (actor.kind === 'xp') {
    // journey-guard: xp.capstones-bulk خارج XP_NO_JOURNEY، فيرفض الموجّه من لا خدمة رحلة له قبل الوصول هنا
    // نطاق المبادرات (myInitiativeParticipantIds): المُسنَدة إليه معها، والمُسنَدة لغيره خارجها
    const { myInitiativeParticipantIds } = await import('./advisor.ts');
    const mine = new Set(await myInitiativeParticipantIds(actor.expert.id));
    pool = items.filter((x) => mine.has(x.id) || (skipped.push({ id: x.id, name: null, reason: 'forbidden' }), false));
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
        db.from('participants').select('id, full_name, email, organization_id, is_demo, is_test, status').in('id', part),
      ]);
      if (c.error || p.error) throw new Fail('تعذّر قراءة المحددة الآن، حاول بعد قليل', 503, 'busy');
      for (const r of (c.data || []) as any[]) st.set(r.participant_id, r.status);
      for (const r of (p.data || []) as any[]) ps.set(r.id, r);
    }
    for (const x of pool) {
      if (!ps.has(x.id)) { skipped.push({ ...x, reason: 'missing' }); continue; }
      const s = st.get(x.id) || null;
      if (action === 'remind' && s && !['draft', 'returned'].includes(s)) { skipped.push({ ...x, reason: 'in_review' }); continue; }
      // الإسناد على صف المبادرة نفسه: من لم يبدأ لا صف له، ولا يُنشأ له صف بالإسناد
      if (action === 'assign_reviewer' && !s) { skipped.push({ ...x, reason: 'not_started' }); continue; }
      eligible.push(x); people.set(x.id, ps.get(x.id));
    }
  }
  return { eligible, skipped, people };
}

// سطر تدقيق إسناد مراجع المبادرة: الجماعي والفردي (setReviewer)
export const REVIEWER_AUDIT = Object.freeze({ bulk: 'capstone.bulk-assign_reviewer', single: 'capstone.assign_reviewer' });
const ACTION_AUDIT: Record<string, string> = { remind: 'capstone.bulk-remind', assign_reviewer: REVIEWER_AUDIT.bulk, approve: 'capstone.bulk-approve' };

async function auditItem(actor: BulkActor, action: string, id: string, before: string | null, after: Record<string, unknown>) {
  if (actor.kind === 'admin') await audit('admin', actor.admin.email, ACTION_AUDIT[action], 'capstones', id, { status: before }, { ...after, role: 'admin', method: 'bulk' });
  else await audit('system', `expert:${actor.expert.email}`, ACTION_AUDIT[action], 'capstones', id, { status: before }, { as: 'advisor', ...after, role: 'advisor', method: 'bulk' });
}

export async function bulk(actor: BulkActor, b: Body) {
  // الفعل في op لا action: action اسم الإجراء في غلاف الطلب نفسه (admin.capstones-bulk)
  const action = String(b.op || '');
  if (!BULK_ACTIONS.includes(action as any)) throw new Fail(BULK_REFUSED_AR, 400, 'bad_action');
  if (actor.kind === 'xp' && !BULK_XP_ACTIONS.includes(action as any)) throw new Fail('إسناد المراجع للإدارة وحدها', 400, 'bad_action');
  // null أو '' يعيد المبادرة إلى مراجعها الافتراضي، وغيره خبير موجود معتمد للرحلة
  const expert = action === 'assign_reviewer' ? await reviewerArg(b) : null;
  const items = await targets(actor, b);
  const { eligible, skipped, people } = await eligibility(actor, action, items);
  if (b.dry !== false) {
    // optional-exempt: عدد المبادرات المحددة للمعاينة، لا عدّ نشاط ولا ورشة
    return { success: true, op: action, count: items.length, eligible: eligible.length, names: eligible.slice(0, BULK_NAMES_MAX).map((x) => x.name || '—'), skipped,
      ...(action === 'assign_reviewer' ? { expert: expert ? { id: expert.id, name: expert.full_name || null } : null } : {}) };
  }
  const batch_id = isUuid(String(b.batch_id || '')) ? String(b.batch_id) : crypto.randomUUID();
  const offset = Math.max(0, Math.floor(Number(b.offset)) || 0);
  const window = eligible.slice(offset, offset + BULK_MAX);
  const failed: { id: string; name: string | null; error: string; code?: number }[] = [];
  // خارج نطاق الخبير: 403 لكل بند في التنفيذ (مرة، في الطلب الأول)، ولا يُمس
  if (offset === 0) for (const s of skipped.filter((x) => x.reason === 'forbidden')) failed.push({ id: s.id, name: null, error: 'ليست من مشاركيك', code: 403 });
  let done = 0, stillEligible = 0;
  for (const x of window) {
    const p = people.get(x.id);
    try {
      if (!p?.id) throw new Fail('تعذّر قراءة المشارك', 503, 'busy');
      // المستشار: يُعاد الفحص لكل بند قبل الفعل (initiativeReviewerOf: المُسنَد ثم خبير المجموعة ثم مستشار الدفعة)
      if (actor.kind === 'xp') {
        const { initiativeReviewerOf } = await import('./advisor.ts');
        // يُعاد قراءة المشارك إن نقصت حقول النطاق، فلا يُحسم المستشار على قيم ناقصة
        let q = p;
        if (!('organization_id' in p) || !('is_demo' in p)) {
          const { data, error } = await db.from('participants').select('id, organization_id, is_demo').eq('id', p.id).maybeSingle();
          if (error || !data) throw new Fail('تعذّر قراءة المشارك', 503, 'busy');
          q = data;
        }
        const adv = await initiativeReviewerOf({ id: q.id, organization_id: q.organization_id ?? null, is_demo: q.is_demo ?? null });
        if (adv?.id !== actor.expert.id) throw new Fail('ليست من مشاركيك', 403, 'forbidden');
      }
      if (action === 'approve') {
        const r = await act().approve(actor, p);
        if (r === 'stale') continue;
        await auditItem(actor, action, x.id, 'accepted', { status: 'approved', batch_id });
      } else if (action === 'remind') {
        const r = await act().remind(actor, p);
        if (r !== 'done') { failed.push({ id: x.id, name: x.name, error: 'لا تذكير مناسب الآن أو ذُكّر مؤخرًا' }); continue; }
        await auditItem(actor, action, x.id, null, { batch_id });
      } else {
        // سطر التدقيق في setReviewer نفسها (الفردي والجماعي معًا)
        await act().assign(actor, p, expert?.id || null, batch_id);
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
// نطاق الخبير من جلسته وحدها (e.id): myInitiativeParticipantIds في المعاينة، وinitiativeReviewerOf لكل بند في التنفيذ
export async function xpBulk(e: any, b: Body) { return await bulk({ kind: 'xp', expert: { id: e.id, email: e.email, full_name: e.full_name || null } }, b); }

// ════════════════════════════════════════════════════════════════
// إسناد مراجع المبادرة (قرار المالك 2026-12-04): المستوى الرابع والأعلى لمراجعة المبادرة وحدها (initiativeReviewerOf)
// ════════════════════════════════════════════════════════════════
// الدالة الواحدة للإسناد الفردي (admin.capstone-reviewer) والجماعي (op assign_reviewer). تكتب capstones.reviewer_expert_id
// على صف موجود وحده، وسطر تدقيق بالمعرّفات وحدها، وإن كانت مقدَّمة وتغيّر مراجعها يصل الجديد بريد «بانتظار مراجعتك» نفسه

/** expert_id من الجسم: null أو '' يعيد الافتراضي، وغيره يجب أن يكون خبيرًا موجودًا معتمدًا للرحلة (journeyApproved) */
export async function reviewerArg(b: Body) {
  if (!('expert_id' in b)) throw new Fail('اختر المراجع');
  const raw = b.expert_id == null ? '' : String(b.expert_id).trim();
  if (!raw) return null;
  if (!isUuid(raw)) throw new Fail('المراجع غير صالح');
  const { data, error } = await db.from('experts').select('id, full_name, status, roles').eq('id', raw).maybeSingle();
  if (error) throw new Fail('تعذّر قراءة الخبير الآن، حاول بعد قليل', 503, 'busy');
  const { journeyApproved } = await import('./logic.js');
  if (!data) throw new Fail('الخبير غير موجود', 404);
  if (!journeyApproved(data)) throw new Fail('الخبير غير معتمد لخدمة الرحلة، فلا يُسند إليه', 400, 'not_approved');
  return data as { id: string; full_name: string | null };
}

export async function setReviewer(by: { email: string }, p: any, expertId: string | null, opts: { method: 'bulk' | 'single'; batch_id?: string }): Promise<'done' | 'same'> {
  const { data: c, error } = await db.from('capstones').select('participant_id, status, reviewer_expert_id').eq('participant_id', p.id).maybeSingle();
  if (error) throw new Fail('تعذّر قراءة المبادرة الآن، حاول بعد قليل', 503, 'busy');
  if (!c) throw new Fail('لم يبدأ المشارك مبادرته بعد، فلا مراجع يُسند لها', 409, 'not_started');
  const prev = (c as any).reviewer_expert_id || null;
  if (prev === expertId) return 'same';
  const { initiativeReviewerOf } = await import('./advisor.ts');
  const submitted = (c as any).status === 'submitted';
  const before = submitted ? await initiativeReviewerOf(p).catch(() => undefined) : undefined;
  const { error: wErr } = await db.from('capstones').update({ reviewer_expert_id: expertId }).eq('participant_id', p.id);
  if (wErr) throw new Fail('تعذّر حفظ المراجع الآن، حاول بعد قليل', 503, 'busy');
  await audit('admin', by.email, REVIEWER_AUDIT[opts.method], 'capstones', p.id, { expert_id: prev },
    { expert_id: expertId, prev_expert_id: prev, role: 'admin', method: opts.method, ...(opts.batch_id ? { batch_id: opts.batch_id } : {}) });
  // مقدَّمة تنتظر القرار: يصل مراجعها الجديد البريد نفسه (notifyReviewer). أفضل جهد: تعذّره يُسجَّل (CAPSTONE_MAIL_SKIPPED) ولا يُسقط الإسناد
  if (submitted) {
    const X = await import('./capstone.ts');
    let after: any;
    try { after = await initiativeReviewerOf(p); } catch (e) {
      await audit('system', 'capstone', X.CAPSTONE_MAIL_SKIPPED, 'capstones', p.id, null, { reason: 'advisor_unknown', detail: String((e as Error)?.message || e).slice(0, 300) }).catch(() => {});
      return 'done';
    }
    if (after?.id !== (before as any)?.id) {
      const { initiativeFor } = await import('./participant.ts');
      // تعذّر الإرسال يسجّله notifyReviewer نفسه (send_failed) ثم يرمي، فيُبلع هنا
      await X.notifyReviewer(p, await initiativeFor(p.id).catch(() => null), false).catch((e) => console.error('capstone reviewer notify:', (e as Error)?.message || e));
    }
  }
  return 'done';
}

/** admin.capstone-reviewer (A.writer): إسناد مراجع لمبادرة واحدة أو إعادتها إلى الافتراضي، بالدالة نفسها، والطريقة single */
export async function adminSetReviewer(a: Admin, b: Body) {
  const pid = String(b.participant_id || '');
  if (!isUuid(pid)) throw new Fail('بيانات ناقصة');
  const expert = await reviewerArg(b);
  // counting-exempt: صف المشارك نفسه لفعل الإسناد، لا عدّ
  const { data: p, error } = await db.from('participants').select('id, full_name, email, organization_id, is_demo, is_test, status').eq('id', pid).maybeSingle();
  if (error) throw new Fail('تعذّر قراءة المشارك الآن، حاول بعد قليل', 503, 'busy');
  if (!p) throw new Fail('المشارك غير موجود', 404);
  const r = await setReviewer({ email: a.email }, p, expert?.id || null, { method: 'single' });
  return { success: true, changed: r === 'done', reviewer: await reviewerView(p) };
}

/** مراجع المبادرة للعرض في صفحتها: الفعلي ومصدره، والافتراضي حين يغلبه المُسنَد. تعذّر القراءة: null */
export async function reviewerView(p: any) {
  try {
    const { advisorOf, initiativeReviewerOf } = await import('./advisor.ts');
    const { reviewerState } = await import('./model-review.js');
    const eff: any = await initiativeReviewerOf(p);
    const state = reviewerState(eff);
    const def: any = state === 'assigned_override' ? await advisorOf(p).catch(() => undefined) : null;
    return { state, id: eff?.id || null, name: eff?.full_name || null, ...(state === 'assigned_override' ? { default: def === undefined ? null : { state: reviewerState(def), name: def?.full_name || null } } : {}) };
  } catch { return null; }
}

/** المراجعون المتاحون للإسناد: الخبراء المعتمدون للرحلة وحدهم (journeyApproved)، بالاسم والمعرّف */
export async function reviewerOptions() {
  const { journeyApproved } = await import('./logic.js');
  const { data, error } = await db.from('experts').select('id, full_name, status, roles').order('full_name').limit(1000);
  if (error) throw new Fail('تعذّر قراءة الخبراء الآن، حاول بعد قليل', 503, 'busy');
  return { success: true, experts: ((data || []) as any[]).filter(journeyApproved).map((e) => ({ id: e.id, name: e.full_name || null })) };
}
