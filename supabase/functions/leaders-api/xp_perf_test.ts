// R8/H15: أداء لوحة الخبير. عدد الاستعلامات في «مشاركوك» و«تكليفاتي» لا يكبر بعدد المشاركين أو الدفعات إلا بقراءة
// الرحلة نفسها (mePayload، مصدرها الواحد)، وزمن أفعال xp.* في ترويسة Server-Timing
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
  // كلفة قراءة الرحلة لمشارك واحد (mePayload) تُقاس وحدها: هي وحدها ما يُسمح أن يتكرر لكل مشارك
  const { mePayload } = await import('./participant.ts');
  const w = world(1);
  installFake(w);
  const c = countReads();
  try { await mePayload(w.participants[0], 'admin'); } finally { c.restore(); }
  for (const t of PER_PERSON) {
    const perPerson = ((big[t] || 0) - (small[t] || 0)) / 10;
    assertEquals(perPerson, c.n[t] || 0, `${t}: ${small[t]} → ${big[t]}، وقراءة الرحلة وحدها ${c.n[t] || 0}`);
  }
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
