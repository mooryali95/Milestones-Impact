// قرار المالك 2026-12-03: في الصيغة المركّبة لا تُعتمد المقيَّمة ما دامت نافذة تظلمها مفتوحة (التظلم متاح ولم يُقدَّم)،
// حتى تنقضي النافذة أو يُحسم التظلم. المجدول الأسبوعي يحترمه، وزر الإدارة يستثنيها افتراضيًا ويعتمدها بتأكيد صريح.
import './_test_env.ts';
import { assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const X = await import('./capstone.ts');
const { holdBeforeApproval, holdReason, PASS_FORMULA } = await import('./pass.js');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const DAY = 864e5;
const iso = (ms: number) => new Date(Date.now() + ms).toISOString();

Deno.test('سبب الإبقاء من مساعد واحد: التظلم المفتوح ثم إعادة التقديم ثم نافذة التظلم', () => {
  const cfg = { doc_threshold: 60, resubmit_days: 14, appeal_days: 7 };
  const hi = { status: 'accepted', score: 80, reviewed_at: '2026-12-01T10:00:00Z' };
  const C = PASS_FORMULA.combined;
  assertEquals(holdReason(hi, {}, cfg, '2026-12-05', C), 'appeal_window');
  assertEquals(holdBeforeApproval(hi, {}, cfg, '2026-12-05', C), true, 'فوق العتبة ونافذة التظلم مفتوحة: لا اعتماد بعد');
  assertEquals(holdReason(hi, {}, cfg, '2026-12-09', C), null, 'انقضت النافذة');
  assertEquals(holdReason(hi, { appeal: { status: 'open' } }, cfg, '2026-12-05', C), 'appeal_open');
  assertEquals(holdReason(hi, { appeal: { status: 'rejected' } }, cfg, '2026-12-05', C), null, 'حُسم التظلم');
  assertEquals(holdReason({ ...hi, score: 50 }, {}, cfg, '2026-12-05', C), 'resubmit');
  assertEquals(holdReason(hi, {}, cfg, '2026-12-05', PASS_FORMULA.legacy), null, 'الصيغة القائمة بلا حق تظلم');
  assertEquals(holdReason(hi, {}, cfg, '2026-12-05', C, true), null, 'التقييم الختامي مجمد');
  assertEquals(holdReason({ ...hi, status: 'approved' }, {}, cfg, '2026-12-05', C), null);
});

function world(caps: Row[]) {
  const tables: Record<string, Row[]> = {
    participants: caps.map((c, i) => ({ id: c.participant_id, full_name: `قائد ${i}`, email: `l${i}@example.sa`, is_demo: false, is_test: false, status: 'active' })),
    enrollments: caps.map((c) => ({ participant_id: c.participant_id, cohort_id: 'c2', status: 'active', created_at: iso(-90 * DAY) })),
    cohorts: [{ id: 'c2', is_default: false, starts_on: '2026-10-01', delivery: { pass: { formula: 2 } } }],
    final_evaluations: [], participant_emails: [], capstones: caps, programs: [], consent_events: [], audit_log: [], mail_events: [], mail_queue: [], points_ledger: [],
  };
  installFake(tables, { embed: (t, r, all) => (t === 'capstones' ? { participants: all.participants.find((x) => x.id === r.participant_id) || null } : null) });
  return tables;
}

Deno.test('زر الإدارة: يعدّ ما في نافذة التظلم منفصلًا ويستثنيه افتراضيًا', async () => {
  world([
    { participant_id: U(930001), status: 'accepted', sponsor_status: null, score: 85, reviewed_at: iso(-2 * DAY), doc_options: {} },
    { participant_id: U(930002), status: 'accepted', sponsor_status: null, score: 85, reviewed_at: iso(-30 * DAY), doc_options: {} },
  ]);
  const r: any = await X.adminApprovePending({ email: 'a@example.sa' } as any, { dry: true });
  assertEquals([r.count, r.held, r.appeal_window], [1, 1, 1]);
});

Deno.test('المجدول الأسبوعي لا يعتمد ما أبقاه القبول ونافذة تظلمه مفتوحة', async () => {
  const tables = world([{ participant_id: U(930003), status: 'accepted', sponsor_status: null, score: 85, reviewed_at: iso(-1 * DAY), doc_options: { review: { held_at: iso(-1 * DAY) } } }]);
  const r = await X.settleHeldAccepted();
  assertEquals(r.approved, 0);
  assertEquals(tables.capstones[0].status, 'accepted');
});
