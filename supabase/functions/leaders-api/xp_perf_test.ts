// R8/H15: أداء لوحة الخبير. عدد الاستعلامات في «مشاركوك» و«تكليفاتي» لا يكبر بعدد المشاركين أو الدفعات إلا بقراءة
// الرحلة نفسها (rosterPayload من journeyFor، المصدر نفسه لـmePayload، N2)، وزمن أفعال xp.* في ترويسة Server-Timing
import './_test_env.ts';
import { assert, assertEquals, assertMatch } from 'jsr:@std/assert@1.0.19';
const { installFake } = await import('./_fake_db.ts');
const { db } = await import('./core.ts');

// يعدّ كل db.from لكل جدول بعد تركيب القاعدة الوهمية
function countReads() {
  const n: Record<string, number> = {};
  const orig = (db as any).from;
  (db as any).from = (t: string) => { n[t] = (n[t] || 0) + 1; return orig(t); };
  return { n, restore: () => { (db as any).from = orig; } };
}

function world(k: number) {
  const ps = Array.from({ length: k }, (_, i) => ({ id: `00000000-0000-0000-0000-${String(i + 1).padStart(12, '0')}`, full_name: `مشارك ${i + 1}`, status: 'active', is_demo: false, is_test: false, created_at: '2026-11-01T00:00:00Z' }));
  return {
    experts: [{ id: 'e1', email: 'e1@example.com', status: 'active', roles: ['mentor'] }],
    cohorts: [], cohort_groups: [], cohort_experts: [], enrollments: [], organizations: [],
    participants: ps,
    expert_requests: ps.map((p) => ({ participant_id: p.id, role: 'mentor', expert_id: 'e1', status: 'accepted' })),
    model_submissions: ps.map((p) => ({ participant_id: p.id, status: 'submitted', submitted_at: '2026-11-20T00:00:00Z' })),
    peer_requests: ps.map((p, i) => ({ id: `r${i}`, participant_id: p.id, status: 'answered', updated_at: '2026-11-21T00:00:00Z' })),
    final_evaluations: [], programs: [{ id: 'pg1', is_default: true, status: 'active' }],
  };
}

const PER_PERSON = ['model_submissions', 'final_evaluations', 'peer_requests', 'experts'];

Deno.test('R8: «مشاركوك» تقرأ التسليمات والتقييم الختامي وإجابات الزملاء مجمّعة، فلا يكبر عددها بعدد المشاركين', async () => {
  const FL: any = await import('./file.ts');
  const run = async (k: number) => {
    installFake(world(k));
    FL.invalidateQueue();
    const c = countReads();
    try {
      const r = await FL.participants({ id: 'e1', email: 'e1@example.com', status: 'active', roles: ['mentor'] });
      assert(r.success, JSON.stringify(r).slice(0, 300));
      assertEquals(r.items.length, k);
      assertEquals(r.queue.per[r.items[0].id] > 0, true);
    } finally { c.restore(); }
    return c.n;
  };
  const small = await run(2), big = await run(12);
  // وقراءات الرحلة نفسها مجمّعة منذ ب3 (withBatchedReads): اثنا عشر في الشريحة نفسها بلا قراءة زائدة واحدة عن اثنين
  for (const t of PER_PERSON) assertEquals(big[t] || 0, small[t] || 0, `${t}: ${small[t]} → ${big[t]}`);
});

// N2 (ملاحظة الخبير 2026-12-12): «مشاركوك» فشلت ثلاث جلسات بـ«الخادم مشغول» و«تعذّر الاتصال». كانت تبني لكل مشارك حمولة
// رئيسيته كاملة (mePayload). الآن موجز الرحلة وحده: ما يخص الرئيسية لا يُقرأ أبدًا، وكلفة المشارك الواحد أقل من حمولته
const HOME_ONLY = ['grid_cells', 'passkeys', 'payment_settings', 'entitlements', 'sponsor_requests', 'track_history', 'feature_flags'];
Deno.test('N2: «مشاركوك» لا تقرأ ما يخص رئيسية المشارك، وكلفة المشارك فيها أقل من حمولة رئيسيته', async () => {
  const FL: any = await import('./file.ts');
  const run = async (k: number) => {
    installFake(world(k));
    FL.invalidateQueue();
    const c = countReads();
    try { assert((await FL.participants({ id: 'e1', email: 'e1@example.com', status: 'active', roles: ['mentor'] })).success); } finally { c.restore(); }
    return c.n;
  };
  const small = await run(2), big = await run(12);
  for (const t of HOME_ONLY) assertEquals(big[t] || 0, 0, `${t} يُقرأ ${big[t]} مرة`);
  const total = (n: Record<string, number>) => Object.values(n).reduce((a, b) => a + b, 0);
  const perRoster = (total(big) - total(small)) / 10;
  const { mePayload } = await import('./participant.ts');
  const w = world(1);
  installFake(w);
  const c = countReads();
  try { await mePayload(w.participants[0], 'admin', { checklist: false }); } finally { c.restore(); }
  console.log(`N2 reads per participant: roster ${perRoster}, home payload ${total(c.n)}`);
  assert(perRoster <= total(c.n) - 10, `كلفة المشارك في القائمة ${perRoster} وحمولة رئيسيته ${total(c.n)}`);
});

Deno.test('N2: موجز القائمة وحمولة الرئيسية من مصدر واحد: المرحلة والتقدم والمعالم والمستويات والدفعة متطابقة', async () => {
  const { mePayload, rosterPayload } = await import('./participant.ts');
  const w = world(1);
  installFake(w);
  const me: any = await mePayload(w.participants[0], 'admin', { checklist: false });
  installFake(world(1));
  const ro: any = await rosterPayload(w.participants[0]);
  assertEquals(ro.journey, me.journey);
  assertEquals(ro.progress, me.progress);
  assertEquals(ro.milestones, me.milestones);
  assertEquals(ro.milestone_summary, me.milestone_summary);
  assertEquals(ro.continuous, me.continuous);
  assertEquals(ro.program, me.program && { id: me.program.id, cohort: me.program.cohort });
  assertEquals(ro.profile?.approved ?? null, me.profile?.approved ?? null);
});

Deno.test('N2: عطل لحظي في قراءة مجمّعة لا ينقص صفًا، وتعذّر رحلة مشارك واحد صف منقوص له وحده لا سقوط «مشاركوك» كلها', async () => {
  const FL: any = await import('./file.ts');
  const who = { id: 'e1', email: 'e1@example.com', status: 'active', roles: ['mentor'] };
  const open = async (break_: (orig: any, t: string) => any) => {
    const w = world(3);
    installFake(w);
    FL.invalidateQueue();
    const orig = (db as any).from;
    (db as any).from = (t: string) => break_(orig, t);
    try { return { r: await FL.participants(who), w }; } finally { (db as any).from = orig; }
  };
  // العطل اللحظي يصيب القراءة المجمّعة التي ينتظرها الثلاثة: كل منهم يعيد وحده فلا ينقص أحد
  let left = 1;
  const once = await open((orig, t) => { if (t === 'participant_requirements' && left-- > 0) throw new Error('boom'); return orig(t); });
  assertEquals(once.r.items.filter((x: any) => x.degraded).length, 0);
  assertEquals(once.r.items.length, 3);
  // قراءة لا تنجح لمشارك بعينه: تسقط مجمّعةً، ثم تسقط له وحده
  const bad = world(1).participants[0].id;
  const { r } = await open((orig, t) => {
    if (t !== 'participant_requirements') return orig(t);
    const guard = (q: any): any => new Proxy(q, { get: (o, k) => {
      if (k === 'then') return o.then.bind(o);
      return (...a: any[]) => {
        if (k === 'in' || (k === 'eq' && a[1] === bad)) throw new Error('boom');
        return guard(o[k](...a));
      };
    } });
    return guard(orig(t));
  });
  assert(r.success);
  assertEquals(r.items.length, 3);
  const degraded = r.items.filter((x: any) => x.degraded);
  assertEquals(degraded.map((x: any) => x.id), [bad]);
  assertEquals(degraded[0].stage, null);
  assert(r.items.every((x: any) => x && x.id), 'كل صف له هوية');
  // ما ينتظر الخبير منه باقٍ في صندوقه من القراءات المجمّعة، ولا يُعد مرتين
  assert(r.queue.per[bad] > 0);
  assertEquals(r.queue.per[bad], once.r.queue.per[bad]);
});

Deno.test('R8: «تكليفاتي» تقرأ الخبراء المعتمدين مرة لكل الدفعات لا مرة لكل دفعة', async () => {
  const { assignmentsOf } = await import('./team.ts');
  const run = async (k: number) => {
    const cohorts = Array.from({ length: k }, (_, i) => ({ id: `c${i}`, name: `دفعة ${i}`, status: 'running', organization_id: null, advisor_expert_id: 'e1' }));
    installFake({ experts: [{ id: 'e1', status: 'active', roles: ['mentor'] }], cohorts, cohort_experts: [], cohort_groups: [], cohort_group_members: [], expert_requests: [], enrollments: [], organizations: [], participants: [] });
    const c = countReads();
    try {
      const list: any[] = await assignmentsOf('e1', { withCounts: true });
      assertEquals(list.length, k);
    } finally { c.restore(); }
    return c.n;
  };
  const one = await run(1), many = await run(6);
  assertEquals(many.experts || 0, one.experts || 0);
});

Deno.test('Server-Timing لأفعال xp.*: auth وrun بالمللي ثانية واسم الفعل، والترويسة معلنة للمتصفح', async () => {
  const src = await Deno.readTextFile(new URL('./index.ts', import.meta.url));
  assert(src.includes("return withTiming(res, action, tAuth, tRun);"), 'فرع الخبير يمر بـwithTiming');
  const core = await Deno.readTextFile(new URL('./core.ts', import.meta.url));
  assert(core.includes("'Access-Control-Expose-Headers': 'x-idem, x-client-build, server-timing'"));
  // دالة الترويسة نفسها منسوخة من index.ts (لا يُستورد لأنه يشغّل Deno.serve)
  const m = /export function withTiming[\s\S]*?\n}\n/.exec(src);
  assert(m);
  assertMatch(m[0], /server-timing/);
  assertMatch(m[0], /auth;dur=.*run;dur=.*desc=/);
});
