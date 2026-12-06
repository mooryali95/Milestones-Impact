// تصور قرار الشهادة، المرحلة 1 (DB-N03): اعتماد وثيقة المبادرة ذري، الحالة واللقطة والنقاط معًا أو لا شيء.
// إعادة إنتاج repro-capstone-approve-half: settleHeldAccepted الحقيقية في عالم لا تكتمل فيه اللقطة (docFor ترمي، أو كتابة اللقطة
// أو النقاط تتعذر). قبل الإصلاح بقيت «approved» بلا لقطة ولا نسخة ولا نقاط ولا يصلحها تشغيل تالٍ؛ بعده تعود «مقيَّمة» فيعيدها المجدول
import './_test_env.ts';
import { assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const X = await import('./capstone.ts');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const P = U(970001), C = U(970010);

function world(fail: ((t: string, op: any) => { code?: string; message: string } | null) | null = null, cap: Row = {}, placed = true) {
  const tables: Record<string, Row[]> = {
    participants: [{ id: P, full_name: 'قائد', email: 'p1@example.sa', is_demo: false, is_test: false, status: 'enrolled', organization_id: null }],
    capstones: [{ id: P, participant_id: P, status: 'accepted', revisions: 0, submitted_at: '2026-10-01T00:00:00Z', reviewed_at: '2026-10-02T00:00:00Z', score: 70, sponsor_status: null, sponsor_waived: null, doc_options: { review: { held_at: '2026-10-02T00:00:00Z' } }, ...cap }],
    cohorts: [{ id: C, name: 'العامة', is_default: true, organization_id: null, starts_on: '2026-01-01', ends_on: null, advisor_expert_id: null }],
    placements: (placed ? ['self', 'team', 'org'] : []).map((d) => ({ participant_id: P, dimension: d, level: 'intermediate', approved_at: '2026-09-01T00:00:00Z' })),
    enrollments: [], cohort_group_members: [], cohort_groups: [], app_settings: [], model_submissions: [], programs: [], final_evaluations: [],
    audit_log: [], mail_events: [], mail_queue: [], participant_emails: [], participant_notifications: [], participant_mail_prefs: [], points_ledger: [], capstone_versions: [],
  };
  installFake(tables, {
    embed: (t, r, all) => (t === 'capstones' ? { participants: all.participants.find((x) => x.id === r.participant_id) || null } : null),
    fail: (t, op) => fail?.(t, op) ?? null,
  });
  return tables;
}
const quiet = async <T>(f: () => Promise<T>) => { const real = console.error; console.error = () => {}; try { return await f(); } finally { console.error = real; } };
const half = (c: Row) => c.status === 'approved' && !c.snapshot;

Deno.test('تعذّر كتابة اللقطة بعد الحالة: تعود الوثيقة «مقيَّمة» بلا اعتماد ولا نقاط ولا نسخة ولا سطر، لا «معتمدة بلا لقطة»', async () => {
  const t = world((tb, op) => (tb === 'capstones' && op.kind === 'update' && op.value?.snapshot ? { code: '08006', message: 'connection lost' } : null));
  const r = await quiet(() => X.settleHeldAccepted());
  assertEquals(r.approved, 0);
  const c = t.capstones[0];
  assertEquals(half(c), false);
  assertEquals([c.status, c.approved_at ?? null, c.approved_by ?? null, c.snapshot ?? null], ['accepted', null, null, null]);
  assertEquals(t.points_ledger.length, 0);
  assertEquals(t.capstone_versions.length, 0);
  assertEquals(t.audit_log.filter((x) => x.action === 'capstone.approve-held').length, 0);
});

Deno.test('تعذّر منح النقاط (غير التكرار): يُرد الاعتماد كله مع لقطته، فلا «معتمدة بلا نقاط»', async () => {
  let snapOk = false;
  const t = world((tb, op) => {
    if (tb === 'capstones' && op.kind === 'update' && op.value?.snapshot) snapOk = true;
    return tb === 'points_ledger' && op.kind === 'insert' ? { code: '57014', message: 'timeout' } : null;
  });
  await quiet(() => X.settleHeldAccepted());
  const c = t.capstones[0];
  assertEquals(half(c), false);
  assertEquals([c.status, c.snapshot ?? null], ['accepted', null]);
  assertEquals(t.points_ledger.length, 0);
  assertEquals(snapOk, true, 'اللقطة كُتبت ثم رُدت');
});

Deno.test('ما علق قبل الإصلاح (معتمدة بلا لقطة) يلتقطه المجدول ولا يتركه: لا يُرد الاعتماد، ويُحاوَل إكماله', async () => {
  const t = world(null, { status: 'approved', approved_at: '2026-11-01T00:00:00.000Z', approved_by: 'system', snapshot: null });
  const r = await quiet(() => X.repairHalfApproved());
  assertEquals(r, { repaired: 1, failed: 0 });
  assertEquals(t.capstones[0].status, 'approved');
  assertEquals(!!t.capstones[0].snapshot?.issued, true);
  assertEquals(t.points_ledger.length, 1);
  assertEquals(t.capstone_versions.filter((v) => v.kind === 'approve').length, 1);
  // تشغيل ثانٍ لا يجد شيئًا
  assertEquals(await quiet(() => X.repairHalfApproved()), { repaired: 0, failed: 0 });
});

Deno.test('repro-capstone-approve-half: docFor ترمي بعد كتابة الحالة، فتعود «مقيَّمة» ولا تبقى معتمدة بلا لقطة', async () => {
  const t = world(null, {}, false);
  const r = await quiet(() => X.settleHeldAccepted());
  assertEquals(r.approved, 0);
  assertEquals([t.capstones[0].status, t.capstones[0].snapshot ?? null, t.points_ledger.length, t.capstone_versions.length], ['accepted', null, 0, 0]);
});

Deno.test('بلا عطل: الاعتماد يكتب الحالة واللقطة والنقاط والنسخة معًا', async () => {
  const t = world();
  const r = await quiet(() => X.settleHeldAccepted());
  assertEquals(r.approved, 1);
  const c = t.capstones[0];
  assertEquals([c.status, !!c.snapshot?.issued, t.points_ledger.length, t.capstone_versions.length], ['approved', true, 1, 1]);
});

Deno.test('الرد يعيد قيمة الإعفاء السابقة (غير الفارغة) كما كانت', async () => {
  let approvedWith: unknown = null;
  const t = world((tb, op) => {
    if (tb === 'capstones' && op.kind === 'update' && op.value?.status === 'approved') approvedWith = op.value.sponsor_waived;
    return tb === 'points_ledger' && op.kind === 'insert' ? { code: '57014', message: 'timeout' } : null;
  }, { sponsor_waived: 'x' });
  await quiet(() => X.settleHeldAccepted());
  assertEquals(typeof approvedWith === 'string' && approvedWith !== 'x', true, 'الاعتماد كتب إعفاءً آخر ثم رُد');
  assertEquals([t.capstones[0].status, t.capstones[0].sponsor_waived], ['accepted', 'x']);
});

Deno.test('الرد لا يمس اعتمادًا آخر سبقه إلى الصف (approved_at غير وقتنا)', async () => {
  let t: Record<string, Row[]> = {};
  t = world((tb, op) => {
    if (tb === 'capstones' && op.kind === 'update' && op.value?.snapshot) {
      t.capstones[0].approved_at = '2026-12-05T09:00:00.000Z';
      return { code: '08006', message: 'connection lost' };
    }
    return null;
  });
  await quiet(() => X.settleHeldAccepted());
  assertEquals([t.capstones[0].status, t.capstones[0].approved_at], ['approved', '2026-12-05T09:00:00.000Z']);
});

Deno.test('المجدول: تعذّر صف لا يوقف البقية ولا يرد اعتماده، ويُعد في failed', async () => {
  const P2 = U(970002);
  const t = world((tb, op) => (tb === 'points_ledger' && op.kind === 'insert' && op.value?.participant_id === P ? { code: '57014', message: 'timeout' } : null),
    { status: 'approved', approved_at: '2026-11-01T00:00:00.000Z', approved_by: 'system', snapshot: null });
  t.participants.push({ ...t.participants[0], id: P2, email: 'p2@example.sa' });
  t.capstones.push({ ...t.capstones[0], id: P2, participant_id: P2 });
  t.placements.push(...t.placements.map((x) => ({ ...x, participant_id: P2 })));
  const r = await quiet(() => X.repairHalfApproved());
  assertEquals(r, { repaired: 1, failed: 1 });
  const [a, b] = t.capstones;
  assertEquals(a.status, 'approved', 'المجدول لا يرد اعتمادًا حقيقيًا');
  assertEquals(t.points_ledger.map((x) => x.participant_id), [P2]);
  assertEquals([b.status, !!b.snapshot?.issued], ['approved', true]);
  assertEquals(t.capstone_versions.filter((v) => v.kind === 'approve').length >= 1, true);
});

Deno.test('المجدول لا يزاحم اعتمادًا حيًا (أحدث من عشر دقائق)', async () => {
  const t = world(null, { status: 'approved', approved_at: new Date().toISOString(), approved_by: 'system', snapshot: null });
  assertEquals(await quiet(() => X.repairHalfApproved()), { repaired: 0, failed: 0 });
  assertEquals(t.points_ledger.length, 0);
});

Deno.test('كتابة اللقطة لا تطابق صفًا لأن اعتمادًا آخر سبق إليه: 409 stale ولا يُمس اعتماده', async () => {
  let t: Record<string, Row[]> = {};
  t = world((tb, op) => {
    if (tb === 'capstones' && op.kind === 'update' && op.value?.snapshot) Object.assign(t.capstones[0], { approved_at: '2026-12-05T09:00:00.000Z', snapshot: { other: true } });
    return null;
  });
  const p = t.participants[0];
  const e = await assertRejects(() => quiet(() => X.approveAccepted(p, { email: 'admin@example.sa', role: 'admin' }))) as any;
  assertEquals([e.status, e.code], [409, 'stale']);
  assertEquals([t.capstones[0].status, t.capstones[0].approved_at, t.points_ledger.length], ['approved', '2026-12-05T09:00:00.000Z', 0]);
});

Deno.test('سبقه المجدول إلى إكمال الاعتماد نفسه: لا رمي ولا رد، ونسخة واحدة ونقاط واحدة', async () => {
  let t: Record<string, Row[]> = {};
  t = world((tb, op) => {
    if (tb === 'capstones' && op.kind === 'update' && op.value?.snapshot && !t.capstones[0].snapshot) {
      t.capstones[0].snapshot = { issued: 'by-repair' };
      t.points_ledger.push({ participant_id: P, source: 'capstone', ref_id: P, points: 1 });
    }
    return null;
  });
  const p = t.participants[0];
  assertEquals(await quiet(() => X.approveAccepted(p, { email: 'admin@example.sa', role: 'admin' })), 'done');
  assertEquals([t.capstones[0].status, t.capstones[0].snapshot?.issued, t.points_ledger.length], ['approved', 'by-repair', 1]);
});

// DB-N04 (تحكيم ب3 #722، edge-stale-snapshot): صف «مقيَّمة» عليه لقطة باقية من اعتماد سابق. قبل الإصلاح اعتُمد بلقطته القديمة بلا نقاط ولا نسخة؛
// بعده تُصفَّر اللقطة مع كتابة الحالة فتُكتب لقطة جديدة وتُمنح النقاط وتُحفظ النسخة
Deno.test('DB-N04: لقطة باقية لا تُبقى عند اعتماد جديد', async () => {
  const OLD = { marker: 'لقطة قديمة من اعتماد سابق', issued: { fingerprint: 'OLD' } };
  const t = world(null, { snapshot: OLD });
  await quiet(() => X.settleHeldAccepted());
  const c = t.capstones[0];
  assertEquals(c.status, 'approved');
  assertEquals(c.snapshot?.marker, undefined);
  assertEquals(!!c.snapshot?.issued && c.snapshot.issued.fingerprint !== 'OLD', true);
  assertEquals(t.points_ledger.length, 1);
  assertEquals(t.capstone_versions.length, 1);
});

// خط أساس المنافع (قرار المالك 2026-12-06، المرحلة 1): يُثبَّت مع لقطة الاعتماد في الكتابة نفسها، وقبل الترحيل يمضي الاعتماد بلاه
Deno.test('خط أساس المنافع: يُكتب مع لقطة الاعتماد', async () => {
  const t = world();
  await quiet(() => X.settleHeldAccepted());
  const c = t.capstones[0];
  assertEquals(c.status, 'approved');
  assertEquals([c.benefit_plan?.v, c.benefit_plan?.origin, Array.isArray(c.benefit_plan?.benefits)], [1, 'approval', true]);
  assertEquals(Date.parse(c.benefit_plan.pinned_at), Date.parse(c.approved_at));
});

Deno.test('خط أساس المنافع: قبل الترحيل (العمود غائب) يكتمل الاعتماد بلاه', async () => {
  const t = world((tb, op) => (tb === 'capstones' && op.kind === 'update' && op.value && 'benefit_plan' in op.value ? { code: 'PGRST204', message: "Could not find the 'benefit_plan' column" } : null));
  await quiet(() => X.settleHeldAccepted());
  const c = t.capstones[0];
  assertEquals([c.status, !!c.snapshot, c.benefit_plan ?? null, t.points_ledger.length, t.capstone_versions.length], ['approved', true, null, 1, 1]);
});
