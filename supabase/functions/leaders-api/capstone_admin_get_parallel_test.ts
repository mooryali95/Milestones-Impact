// قراءات صفحة المبادرة للإدارة متوازية (تصور صفحة المبادرة، المرحلة ج): الرد مطابق تمامًا لخط أساس سُجّل من التنفيذ المتتابع
// على عدة حالات (مسودة، مقدَّمة بملاحظة فصل، معادة بطلب تعديل، معتمدة)، والخطأ يسقط كما كان، وعدد الرحلات المتتابعة أقل.
// تسجيل خط الأساس (من الشفرة المتتابعة وحدها): RECORD_ADMIN_GET=1 مع --allow-write
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const X = await import('./capstone.ts');
const { db, publicDb } = await import('./core.ts');
const { resetSettingsCache } = await import('./settings.ts');
const { resetFallbackCache } = await import('./fallback-advisor.ts');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const P = U(982001), C = U(982010), XA = U(982020), MD = U(982030), MS = U(982031), SD = U(982040), SS = U(982041);
const ADMIN = { id: 'adm1', email: 'a@example.sa', role: 'admin' } as any;
const BASE = new URL('./_fixtures/capstone_admin_get_baseline.json', import.meta.url);

const CAPS: Record<string, Row> = {
  draft: { status: 'draft' },
  submitted: { status: 'submitted', submitted_at: '2026-12-10T00:00:00Z', revisions: 1, sponsor_status: null },
  returned: { status: 'returned', submitted_at: '2026-12-08T00:00:00Z', reviewed_at: '2026-12-09T00:00:00Z', reviewed_by: 'xa@example.test', revisions: 1 },
  approved: { status: 'approved', submitted_at: '2026-12-01T00:00:00Z', reviewed_at: '2026-12-02T00:00:00Z', approved_at: '2026-12-02T00:00:00Z', approved_by: 'xa@example.test', approved_role: 'advisor', revisions: 0 },
};

function world(kind: string, opts: { fail?: (t: string) => boolean; latency?: number } = {}) {
  const tables: Record<string, Row[]> = {
    experts: [{ id: XA, full_name: 'خبير', email: 'xa@example.test', status: 'active', roles: ['advisor'] }],
    cohorts: [{ id: C, name: 'دفعة', status: 'running', is_default: false, organization_id: null, advisor_expert_id: XA }],
    participants: [{ id: P, full_name: 'قائد', email: 'leader@example.test', organization_id: null, is_demo: false, is_test: false, status: 'active' }],
    enrollments: [{ participant_id: P, cohort_id: C, status: 'active', created_at: '2026-10-01T00:00:00Z' }],
    learning_models: [
      { id: MD, key: 'raid', title_ar: 'المخاطر', fields: [{ key: 'risk', label: 'الخطر', type: 'text' }], capstone_sort: 1, dimension: 'milestone', active: true, sort: 1, min_level: 'beginner' },
      { id: MS, key: 'milestone-register', title_ar: 'المعالم', fields: [{ key: 'x', label: 'س', type: 'text' }], capstone_sort: 2, dimension: 'milestone', active: true, sort: 2, min_level: 'beginner' },
    ],
    model_submissions: [
      { id: SD, participant_id: P, model_id: MD, status: 'draft', answers: { risk: 'نص لم يُرسل' }, updated_at: '2026-12-15T00:00:00Z', submitted_at: null },
      { id: SS, participant_id: P, model_id: MS, status: kind === 'draft' ? 'submitted' : 'reviewed', answers: { x: 'نص مُرسل' }, updated_at: '2026-12-14T00:00:00Z', submitted_at: '2026-12-14T00:00:00Z',
        ...(kind === 'draft' ? {} : { feedback_ar: 'ملاحظة الخبير', reviewed_by: 'xa@example.test', reviewed_at: '2026-12-14T06:00:00Z' }) },
    ],
    capstones: [{ participant_id: P, ...CAPS[kind] }],
    app_settings: [],
    placements: ['milestone', 'impact', 'leadership'].map((dimension) => ({ participant_id: P, dimension, level: 'intermediate', approved_at: '2026-10-01T00:00:00Z' })),
    admin_users: [], admin_roles: [], cohort_groups: [], cohort_group_members: [], cohort_experts: [], final_evaluations: [], organizations: [],
    audit_log: kind === 'draft' ? [] : [
      { id: 'au1', entity_id: SS, action: 'submission.review', actor: 'xa@example.test', created_at: '2026-12-14T06:00:00Z', after: { feedback_ar: 'ملاحظة الخبير', status: 'reviewed' } },
      { id: 'au2', entity_id: P, action: 'capstone.submit', actor: 'leader@example.test', actor_type: 'participant', created_at: CAPS[kind].submitted_at, after: {} },
      ...(kind === 'returned' ? [{ id: 'au3', entity_id: P, action: 'capstone.return', actor: 'xa@example.test', actor_type: 'expert', created_at: '2026-12-09T00:00:00Z', after: {} }] : []),
      ...(kind === 'approved' ? [{ id: 'au4', entity_id: P, action: 'capstone.approve', actor: 'xa@example.test', actor_type: 'expert', created_at: '2026-12-02T00:00:00Z', after: {} }] : []),
    ],
    change_requests: kind === 'returned' ? [{ id: 'cr1', participant_id: P, status: 'open', sections: ['raid'], created_at: '2026-12-09T00:00:00Z' }] : [],
    programs: [{ id: 'prog', is_default: true, name: 'البرنامج' }],
  };
  const fake = installFake(tables, {
    latency: opts.latency,
    fail: (t) => (opts.fail?.(t) ? { message: `boom ${t}` } : null),
    embed: (t, r, all) => (t === 'model_submissions'
      ? { participants: all.participants.find((p) => p.id === r.participant_id) || null, learning_models: all.learning_models.find((m) => m.id === r.model_id) || null }
      : null),
  });
  // دليل الفريق (admin_users) من القاعدة العامة: من القاعدة المحاكاة نفسها، لا شبكة
  const pub = (publicDb as any).from;
  (publicDb as any).from = (db as any).from;
  resetSettingsCache(); resetFallbackCache?.();
  return { ...fake, restore: () => { fake.restore(); (publicDb as any).from = pub; } };
}

async function quiet<T>(fn: () => Promise<T>): Promise<T> {
  const e = console.error, w = console.warn; console.error = () => {}; console.warn = () => {};
  try { return await fn(); } finally { console.error = e; console.warn = w; }
}
// مقارنة حتمية: JSON (undefined يسقط كما يسقط في الرد)، ووقت توليد الوثيقة (ساعة الجدار) يُثبَّت
const norm = (x: unknown) => JSON.parse(JSON.stringify(x, (k, v) => (k === 'generated_at' ? 'T' : v)));
const run = (kind: string) => { const f = world(kind); return quiet(() => X.adminGet({ participant_id: P }, ADMIN)).then((g) => { f.restore(); return norm(g); }); };

Deno.test('adminGet المتوازي يطابق خط الأساس المتتابع في كل الحالات', async () => {
  const out: Record<string, unknown> = {};
  for (const kind of Object.keys(CAPS)) out[kind] = await run(kind);
  if (Deno.env.get('RECORD_ADMIN_GET') === '1') { await Deno.writeTextFile(BASE, JSON.stringify(out, null, 1) + '\n'); return; }
  const base = JSON.parse(await Deno.readTextFile(BASE));
  for (const kind of Object.keys(CAPS)) assertEquals(out[kind], base[kind], kind);
  // الخط لا يُختبر بنفسه فارغًا: الحالات تختلف فعلًا
  assert(JSON.stringify(base.approved) !== JSON.stringify(base.draft));
});

Deno.test('adminGet: تعذّر قراءة أساسية يسقط الطلب كما كان، وما يتسامح معه يبقى متسامحًا', async () => {
  // صف المشارك: يسقط
  let f = world('submitted', { fail: (t) => t === 'participants' });
  await quiet(() => assertRejects(() => X.adminGet({ participant_id: P }, ADMIN)));
  f.restore();
  // السجل (المسار والكاتب): متسامح، والرد يكتمل
  f = world('approved', { fail: (t) => t === 'audit_log' });
  const g: any = await quiet(() => X.adminGet({ participant_id: P }, ADMIN));
  f.restore();
  assertEquals(g.success, true);
  assert(Array.isArray(g.path));
});

Deno.test('adminGet: الرحلات المتزامنة أكثر والزمن أقل بزمن محاكى لكل استعلام', async () => {
  for (const kind of ['submitted', 'approved']) {
    const f = world(kind, { latency: 10 });
    const t0 = performance.now();
    await quiet(() => X.adminGet({ participant_id: P }, ADMIN));
    const ms = performance.now() - t0;
    f.restore();
    console.log(`adminGet ${kind}: trips=${f.stats.trips} maxInflight=${f.stats.maxInflight} ms=${ms.toFixed(0)} (~${Math.round(ms / 10)} sequential trips)`);
    assert(f.stats.maxInflight >= 4, `expected parallel reads, got ${f.stats.maxInflight}`);
    // التنفيذ المتتابع كان نحو 71 رحلة متتابعة (~710ms بهذا الزمن)، والمتوازي نحو 29: سقف واسع لا يتأثر بتفاوت الآلة
    assert(ms < 50 * 10, `critical path too long: ${ms.toFixed(0)}ms`);
  }
});

// المرحلة د: شريحة الفصل بعد قراءته أو ملاحظته مطابقة لما في adminGet نفسه (مصدر واحد)، فدمجها في الواجهة لا يختلف عن إعادة الجلب
Deno.test('adminChapterSlice: الفصل وحالة القرار والفحوص والجاهزية مطابقة لـadminGet', async () => {
  for (const kind of Object.keys(CAPS)) {
    for (const sub of [SS, SD]) {
      const f = world(kind);
      try {
        const g = norm(await quiet(() => X.adminGet({ participant_id: P }, ADMIN)));
        const sl = norm(await quiet(() => X.adminChapterSlice(sub, ADMIN)));
        assert(sl, `${kind}/${sub}`);
        assertEquals(sl.participant_id, P);
        assertEquals(sl.section, g.sections.find((x: any) => x.sub_id === sub), `${kind}/${sub} section`);
        assertEquals(sl.decision_state, g.decision_state, `${kind} decision_state`);
        assertEquals(sl.checks, g.checks, `${kind} checks`);
        assertEquals(sl.readiness, g.readiness, `${kind} readiness`);
      } finally { f.restore(); }
    }
  }
});

Deno.test('adminChapterSlice: تسليم ليس في الوثيقة أو مجهول يعيد null فتعود الواجهة للجلب الكامل', async () => {
  const f = world('submitted');
  try {
    assertEquals(await quiet(() => X.adminChapterSlice(U(999999), ADMIN)), null);
  } finally { f.restore(); }
});

Deno.test('adminOptions: qr_state إضافي بصيغة adminGet نفسها، والحقول السابقة باقية', async () => {
  const f = world('approved');
  try {
    // معتمدة ذات بصمة مجمدة: وحدها لها قرار رمز (optionsRow)
    await db.from('capstones').update({ snapshot: { meta: { status: 'approved' }, issued: { sections: [], fingerprint: 'ABCD-0123-4567-89EF' } }, doc_options: {} }).eq('participant_id', P);
    const r: any = await quiet(() => X.adminOptions(ADMIN, { participant_id: P, qr: 'withhold', reason: 'سبب القرار' }));
    assert(r.success && 'doc_options' in r && 'choice' in r && 'effective' in r);
    const g: any = await quiet(() => X.adminGet({ participant_id: P }, ADMIN));
    assertEquals(norm(r.qr_state), norm(g.qr_state));
    assertEquals(r.qr_state.choice, 'withhold');
  } finally { f.restore(); }
});

Deno.test('withChapterSlice: الرد كما هو لمن لا يطلب الشريحة أو عند الفشل، ومع الطلب يُضاف slice وحده', async () => {
  const A = await import('./admin.ts');
  const f = world('submitted');
  try {
    const base = { success: true };
    assertEquals(await A.withChapterSlice(base, {}, SS, ADMIN.email), base);
    assertEquals(await A.withChapterSlice({ success: false }, { slice: true }, SS, ADMIN.email), { success: false });
    assertEquals(await quiet(() => A.withChapterSlice(base, { slice: true }, U(999999), ADMIN.email)), base);
    const r: any = await quiet(() => A.withChapterSlice(base, { slice: true }, SS, ADMIN.email));
    assertEquals(Object.keys(r).sort(), ['slice', 'success']);
    assertEquals(r.slice.section.sub_id, SS);
  } finally { f.restore(); }
});
