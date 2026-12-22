// وثيقة المبادرة عند انتهاء الدفعة (قرار المالك 2026-11-29): المرسلة غير المقيّمة تنبيه واحد للمستشار وفريق البرنامج، بلا تكرار.
// بقاعدة في الذاكرة (_fake_db.ts)
import './_test_env.ts';
import { assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake, withNet } from './_fake_db.ts';
const X = await import('./capstone.ts');
const { capstoneEndState, computeFinal, finalComponents, todayUtc, dayPlus } = await import('./final.js');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const P = U(920001), P2 = U(920002), C = U(920010);

function world(endsOn: string | null, status = 'submitted') {
  const mk = (id: string) => ({ id, full_name: 'قائد', email: `${id.slice(-3)}@example.sa`, is_demo: false, is_test: false, status: 'enrolled' });
  const tables: Record<string, Row[]> = {
    participants: [mk(P), mk(P2)],
    capstones: [{ id: P, participant_id: P, status }, { id: P2, participant_id: P2, status: 'draft' }],
    cohorts: [{ id: C, name: 'العامة', is_default: true, starts_on: '2026-01-01', ends_on: endsOn }],
    enrollments: [], experts: [], coaching_group_members: [], coaching_groups: [],
    audit_log: [], mail_events: [], mail_queue: [], participant_emails: [],
  };
  installFake(tables, { embed: (t, r, all) => (t === 'capstones' ? { participants: all.participants.find((x) => x.id === r.participant_id) || null } : null) });
  return tables;
}
const marks = (t: Record<string, Row[]>) => t.audit_log.filter((r) => r.action === X.CAPEND_PENDING_ACTION).map((r) => r.entity_id);

Deno.test('مرسلة لم تُقيَّم بعد انتهاء الدفعة: تنبيه واحد ثم لا تكرار', async () => {
  const t = world(dayPlus(todayUtc(), -1));
  const first = await withNet(() => X.endPendingAlerts());
  assertEquals(first.sent, 1);
  assertEquals(marks(t), [P]);
  const again = await withNet(() => X.endPendingAlerts());
  assertEquals(again.sent, 0);
  assertEquals(marks(t), [P]);
});

Deno.test('يوم النهاية نفسه لا تنبيه، ولا للمعادة', async () => {
  assertEquals((await withNet(() => (world(todayUtc()), X.endPendingAlerts()))).sent, 0);
  const t = world(dayPlus(todayUtc(), -5), 'returned');
  assertEquals((await withNet(() => X.endPendingAlerts())).sent, 0);
  assertEquals(marks(t), []);
});

Deno.test('الحساب على الخادم: المرسلة معلّقة والمعادة بمهلتها', () => {
  const ends = '2026-12-01';
  assertEquals(capstoneEndState('returned', { ends, today: '2026-12-15' }).state, 'grace');
  assertEquals(capstoneEndState('returned', { ends, today: '2026-12-16' }).state, 'zero');
  const comps = finalComponents({ capstone: { status: 'submitted' } });
  const r = computeFinal(comps, {}, {}, { ended: true, ends, today: '2027-01-01' });
  assertEquals([r.project_pending?.state, r.suggested, r.components.find((x: any) => x.key === 'project')?.zeroed], ['review', null, false]);
});


Deno.test('التنبيه يقرأ بالصفحات: أكثر من 500 مرسلة لا تحجب ما بعدها', async () => {
  const t = world(dayPlus(todayUtc(), -1));
  for (let i = 0; i < 520; i++) {
    const id = U(930000 + i);
    t.participants.push({ id, full_name: 'قائد', email: `${i}@example.sa`, is_demo: false, is_test: false, status: 'enrolled' });
    t.capstones.push({ id, participant_id: id, status: 'submitted', submitted_at: `2026-01-01T00:00:${String(i % 60).padStart(2, '0')}Z` });
  }
  const r = await withNet(() => X.endPendingAlerts());
  assertEquals(r.sent, 521);
});

Deno.test('رحلة سبرنتات يمتد أثرها بعد نهاية الدفعة: لا تنبيه انتهاء قبل نهاية خطتها، وبعدها ينبَّه', async () => {
  const sprintWorld = (impact: number) => {
    const t = world(dayPlus(todayUtc(), -1));
    const s = (key: string, sort: number, duration_days: number, phase: string, rules: Row = {}) => ({ key, sort, title_ar: key, active: true, duration_days, phase, rules });
    t.program_versions = [{ id: U(920030), data: { stages: [s('s1', 1, 10, 'qualification', { sprint: {} }), s('s2', 2, 10, 'qualification', { sprint: {} }), s('evaluation', 3, impact, 'impact')], requirements: [] } }];
    t.cohorts.push({ id: U(920011), name: 'سبرنتات', is_default: false, status: 'open', starts_on: dayPlus(todayUtc(), -20), ends_on: dayPlus(todayUtc(), -1), schedule: {}, program_version_id: U(920030) });
    t.enrollments.push({ participant_id: P, cohort_id: U(920011), status: 'active', created_at: '2026-01-01' });
    return t;
  };
  sprintWorld(30);
  assertEquals((await withNet(() => X.endPendingAlerts())).sent, 0);
  // الخطة نفسها بلا أثر ممتد: نهاية الدفعة هي الحد
  const t = sprintWorld(0);
  t.program_versions[0].data.stages.pop();
  assertEquals((await withNet(() => X.endPendingAlerts())).sent, 1);
});
