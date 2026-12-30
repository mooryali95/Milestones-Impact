// شاشة الخبير وتصدير البيانات (ب3 من تصور السرعة): قياس الإنتاج 2026-12-27 كان 2580 قراءة لفتح «مشاركوك» مرة واحدة، و944 للتصدير،
// لأن رحلة كل مشارك تُقرأ وحدها. في نطاق withBatchedReads العدد بأشكال القراءة لا بعدد المشاركين، والنتيجة نفسها حرفًا بحرف
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
const { installFake } = await import('./_fake_db.ts');
const { db } = await import('./core.ts');
const FL: any = await import('./file.ts');
const PX: any = await import('./participants-export.ts');
const { journeyFor, rosterPayload } = await import('./participant.ts');
const { stageNow } = await import('./journey-map.js');

const E1 = { id: 'e1', email: 'e1@example.com', status: 'active', roles: ['mentor'] };
const pid = (i: number) => `00000000-0000-0000-0000-${String(i + 1).padStart(12, '0')}`;
// السقف: العدد المقيس وقليل فوقه لميزة جديدة، وقبل ب3 كان يكبر بنحو ثلاثين قراءة لكل مشارك
const ROSTER_60 = 170, ROSTER_100 = 200, EXPORT_60 = 60;
const DIMS = ['milestone', 'impact', 'leadership'];
// مشاركون متفاوتون: من أكمل ملفه ومن لم يكمله، ومن قيس، ومن اعتُمد مساره، ومن سلّم
function world(k: number): Record<string, any[]> {
  const ps = Array.from({ length: k }, (_, i) => ({ id: pid(i), full_name: `مشارك ${String(i).padStart(3, '0')}`, email: `p${i}@example.com`, status: i % 3 ? 'enrolled' : 'profile', is_demo: false, is_test: false, organization_id: null, profile_completed_at: i % 3 ? '2026-10-01T08:00:00Z' : null, created_at: '2026-09-30T08:00:00Z' }));
  const some = (f: (i: number) => boolean) => ps.filter((_, i) => f(i));
  return {
    experts: [{ id: 'e1', email: 'e1@example.com', status: 'active', roles: ['mentor'] }],
    participants: ps, organizations: [], cohort_groups: [], cohort_experts: [],
    programs: [{ id: 'prog', is_default: true, name: 'البرنامج', status: 'active', final_eval: null }],
    cohorts: [{ id: 'c1', name: 'الدفعة', is_default: false, organization_id: null, status: 'running', program_id: 'prog', starts_on: '2026-10-01', created_at: '2026-09-01T00:00:00Z' }],
    enrollments: ps.map((p) => ({ id: `en-${p.id}`, participant_id: p.id, cohort_id: 'c1', status: 'active', created_at: '2026-10-01T00:00:00Z' })),
    journey_stages: [{ program_id: 'prog', key: 'start', sort: 1, title_ar: 'البداية', active: true }, { program_id: 'prog', key: 'path', sort: 2, title_ar: 'المسار', active: true }],
    stage_requirements: [
      { id: 'r1', program_id: 'prog', stage_key: 'start', code: 'P-INFO', kind: 'auto', sort: 1, title_ar: 'الملف', active: true },
      { id: 'r2', program_id: 'prog', stage_key: 'start', code: 'A-DONE', kind: 'auto', sort: 2, title_ar: 'القياس', active: true },
      { id: 'r3', program_id: 'prog', stage_key: 'path', code: 'AP-OK', kind: 'auto', sort: 1, title_ar: 'اعتماد المسار', active: true },
    ],
    program_milestones: [{ id: 'm1', program_id: 'prog', active: true, sort: 1, complete: 'stage', stage_key: 'start', title_ar: 'إتمام البداية' }],
    assessments: some((i) => i % 2 === 1).map((p) => ({ id: `a-${p.id}`, participant_id: p.id, status: 'submitted', submitted_at: '2026-10-03T08:00:00Z', instruments: { kind: 'baseline' } })),
    placements: some((i) => i % 4 === 1).flatMap((p) => DIMS.map((dimension) => ({ participant_id: p.id, dimension, level: 'intermediate', approved_at: '2026-10-05T08:00:00Z' }))),
    expert_requests: ps.map((p) => ({ id: `x-${p.id}`, participant_id: p.id, role: 'mentor', expert_id: 'e1', status: 'accepted' })),
    model_submissions: some((i) => i % 5 === 0).map((p) => ({ id: `s-${p.id}`, participant_id: p.id, status: 'submitted', submitted_at: '2026-11-20T00:00:00Z' })),
    peer_requests: [], final_evaluations: [],
  };
}
function count() {
  let n = 0;
  const orig = (db as any).from;
  (db as any).from = (t: string) => { n++; return orig(t); };
  return { get n() { return n; }, stop: () => { (db as any).from = orig; } };
}
const roster = async (k: number) => {
  installFake(world(k)); FL.invalidateQueue();
  const c = count();
  try { return { r: await FL.participants(E1), n: c.n }; } finally { c.stop(); }
};

Deno.test('«مشاركوك» لستين: صف كل مشارك كرحلته مقروءة وحدها، والقراءات تحت السقف', async () => {
  const { r, n } = await roster(60);
  assertEquals(r.items.length, 60);
  installFake(world(60));
  for (const p of world(60).participants) {
    const st: any = await rosterPayload(p), it = r.items.find((x: any) => x.id === p.id), now = stageNow(st.journey);
    assertEquals([it.stage, it.progress, it.approved, it.cohort_id, it.late], [now.stage, st.progress, !!st.profile?.approved, st.program?.cohort?.id || null, st.milestone_summary?.late || 0], p.full_name);
  }
  assert(new Set(r.items.map((x: any) => `${x.stage}|${x.progress}`)).size > 1, 'العيّنة متفاوتة، وإلا فالمقارنة لا تثبت شيئًا');
  assert(n <= ROSTER_60, `${n} قراءة، والسقف ${ROSTER_60}`);
});

Deno.test('من قُطع من القائمة بعد الستين: يشمله الصندوق كله، بقراءات مجمّعة كذلك', async () => {
  const { r, n } = await roster(100);
  assertEquals([r.items.length, r.total, r.truncated], [60, 100, true]);
  assert(n <= ROSTER_100, `${n} قراءة، والسقف ${ROSTER_100}`);
});

Deno.test('طلبان معًا يحسبان الصندوق مرة، والتفريغ أثناء الحساب يُسقطه فلا يُحفظ ما قُرئ قبل الكتابة', async () => {
  const one = (await roster(5)).n;
  installFake(world(5)); FL.invalidateQueue();
  const c = count();
  try {
    const [a, b] = await Promise.all([FL.participants(E1), FL.participants(E1)]);
    assertEquals(a, b);
    assertEquals(c.n, one);
    FL.invalidateQueue();
    const slow = FL.participants(E1);
    FL.invalidateQueue();
    await slow;
    const before = c.n;
    await FL.participants(E1);
    assert(c.n > before, 'حساب بدأ قبل الكتابة بقي في الذاكرة بعدها');
  } finally { c.stop(); }
});

Deno.test('التصدير بمجموعة الحالة: مرحلة كل صف ونسبته من رحلته، والقراءات تحت السقف', async () => {
  const w = world(60);
  installFake(w);
  const c = count();
  let out: any;
  try { out = await PX.load(w.participants, ['status']); } finally { c.stop(); }
  installFake(world(60));
  for (const p of w.participants) {
    const j: any = await journeyFor(p, { lite: true });
    assertEquals([out.journeys[p.id].stage, out.journeys[p.id].progress], [stageNow(j.journey || []).stage, j.progress ?? null], p.full_name);
  }
  assert(c.n <= EXPORT_60, `${c.n} قراءة، والسقف ${EXPORT_60}`);
});
