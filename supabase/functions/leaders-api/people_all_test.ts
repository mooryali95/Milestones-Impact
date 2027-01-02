// قائمة المشاركين كاملة (المرحلة 1ج، 2027-01-02): كانت أحدث خمسمئة، فأعدادها وتصفيتها و«تحديد الكل» تنقص بلا أن يُقال.
// القاعدة هنا ترد ألف صف في الطلب كما ترد قاعدة الإنتاج، فقراءة بلا صفحات تسقط من هذا الاختبار
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';

const { DEMO_MAIL_DOMAIN } = await import('./core.ts');
const A = await import('./admin.ts');
const SCD = await import('./scorecard.ts');

const DAY = 864e5, ago = (d: number) => new Date(Date.now() - d * DAY).toISOString();
const pid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const C1 = '00000000-0000-4000-8000-0000000000c1', INST = '00000000-0000-4000-8000-0000000000d1';
const N = 2300;

function world() {
  const participants = Array.from({ length: N }, (_, i) => ({ id: pid(i), full_name: `مشارك ${i}`, email: `p${i}@${DEMO_MAIL_DOMAIN}`, phone: '+15550000000', job_title: 'مدير', organization_name: 'جهة',
    status: i % 4 === 0 ? 'pending_approval' : i % 4 === 1 ? 'assessing' : 'registered', is_demo: false, is_test: i === 7, merged_into: null, organization_id: null, years_experience: 3,
    created_at: ago(30 + i / 1000), last_login_at: ago(i % 3 === 0 ? 2 : 20), placements: [] }));
  const assessments = participants.filter((p) => p.status === 'assessing').map((p, i) => ({ id: `a${i}`, participant_id: p.id, instrument_id: INST, status: 'in_progress', started_at: ago(20), submitted_at: null,
    form: null, effort: null, retake_requested_at: null, retake_reason: null, instruments: { kind: 'baseline' }, assessment_answers: [{ count: 5 }] }));
  const tables: Record<string, any[]> = {
    participants, assessments, questions: Array.from({ length: 48 }, (_, i) => ({ id: `q${i}`, instrument_id: INST, form: null, active: true })), organizations: [],
    cohorts: [{ id: C1, name: 'الأولى', organization_id: null, status: 'running', starts_on: '2026-10-01', is_default: false }],
    enrollments: participants.map((p) => ({ participant_id: p.id, cohort_id: C1, status: 'active', created_at: ago(20) })),
    programs: [], journey_stages: [], nudges: [], audit_log: [], capstones: [], final_evaluations: [], workshop_sessions: [], workshop_attendance: [], cohort_snapshots: [],
    participant_requirements: [], model_submissions: [], learning_models: [], auth_sessions: [], tracks: [],
  };
  return { tables, fake: installFake(tables, { maxRows: 1000 }) };
}

Deno.test('admin.participants: كل المشاركين لا أحدثهم، بتقدم كل واحد وحكمه، ولا يُقال إنها ناقصة', async () => {
  const { fake } = world();
  try {
    const t = performance.now();
    const r: any = await A.participants({}, { email: 'o@x', role: 'owner' } as any);
    const ms = performance.now() - t;
    assertEquals(r.participants.length, N);
    assertEquals(new Set(r.participants.map((p: any) => p.id)).size, N, 'لا صف مكرر ولا ناقص بين الصفحات');
    assertEquals(r.capped, undefined);
    const doing = r.participants.filter((p: any) => p.status === 'assessing');
    assertEquals(doing.filter((p: any) => p.onboarding.answered !== 5).length, 0, 'تقدم القياس لمن بعد الألف الأول أيضًا: ' + JSON.stringify(doing.find((p: any) => p.onboarding.answered !== 5)?.onboarding));
    assert(ms < 8000, `القائمة كلها في ${Math.round(ms)}ms`);
    console.log(`people-all: ${Math.round(ms)}ms, ${fake.stats.trips} trips, ${Math.round(JSON.stringify(r).length / 1024)}KB`);
  } finally { fake.restore(); }
});

Deno.test('المتوقفون: عدد الرئيسية وصفحتهم هو نفسه عدد المعلَّمين متوقفين في قائمة المشاركين', async () => {
  const { fake } = world();
  try {
    const list: any = await A.participants({}, { email: 'o@x', role: 'owner' } as any);
    const score: any = await SCD.adminScorecard(null, {});
    const n = list.participants.filter((p: any) => p.is_test !== true && p.waiting?.verdict?.state === 'stuck').length;
    assert(n > 1000, `عيّنة تتجاوز صفحة واحدة: ${n}`);
    assertEquals(score.stuck_total, n);
    assertEquals(score.cohorts[0].stuck, n);
    assertEquals(score.stuck.length, 1000, 'القائمة المعروضة أقدم ألف، والعدد كامل');
    assert(score.stuck.every((s: any) => s.stopped), 'المتوقفون أولًا');
  } finally { fake.restore(); }
});

Deno.test('البحث السريع (brief): الأسماء والتواصل وحدها بلا تقدم ولا حكم', async () => {
  const { fake } = world();
  try {
    const r: any = await A.participants({ brief: true }, { email: 'o@x', role: 'owner' } as any);
    assertEquals(r.participants.length, N);
    assertEquals(['waiting' in r.participants[0], 'placements' in r.participants[0], 'full_name' in r.participants[0]], [false, false, true]);
    assert(fake.stats.trips <= 4, `رحلات قليلة: ${fake.stats.trips}`);
  } finally { fake.restore(); }
});
