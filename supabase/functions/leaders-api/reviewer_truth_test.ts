// صدق حالة المراجع (تصور تجربة المشارك، المرحلة 1): حالة المراجع الثلاث، وتنبيه حين لا مستلم، وإعادة إشعار الوثائق
// اليتيمة مرة واحدة، والمراجع في قائمة الإدارة. بقاعدة في الذاكرة (_fake_db.ts)
import './_test_env.ts';
import { assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake, withNet } from './_fake_db.ts';
const X = await import('./capstone.ts');
const { CONFIG } = await import('./core.ts');
async function withMail<T>(fn: () => Promise<T>) {
  const saved = { resendKey: CONFIG.resendKey, mailDailyCap: CONFIG.mailDailyCap, alertEmail: CONFIG.alertEmail };
  Object.assign(CONFIG, { resendKey: 're_test', mailDailyCap: 100, alertEmail: '' });
  try { return await withNet(fn); } finally { Object.assign(CONFIG, saved); }
}
const { reviewerState } = await import('./model-review.js');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const P = U(940001), C = U(940010), E = U(940020);

function world(advisor: string | null) {
  const tables: Record<string, Row[]> = {
    participants: [{ id: P, full_name: 'قائد', email: 'p1@example.sa', is_demo: false, is_test: false, status: 'enrolled', organization_id: null }],
    capstones: [{ id: P, participant_id: P, status: 'submitted', submitted_at: '2026-11-01T00:00:00Z' }],
    cohorts: [{ id: C, name: 'العامة', is_default: true, organization_id: null, starts_on: '2026-01-01', ends_on: null, advisor_expert_id: advisor }],
    experts: [{ id: E, full_name: 'منى القحطاني', email: 'mona@example.sa', status: 'active', roles: ['advisor'] }],
    enrollments: [], cohort_group_members: [], cohort_groups: [], app_settings: [], model_submissions: [],
    audit_log: [], mail_events: [], mail_queue: [], participant_emails: [], participant_notifications: [], participant_mail_prefs: [],
  };
  installFake(tables, { embed: (t, r, all) => (t === 'capstones' ? { participants: all.participants.find((x) => x.id === r.participant_id) || null } : null) });
  return tables;
}

Deno.test('reviewerState: assigned وfallback وnone، والمجهول null', () => {
  assertEquals(reviewerState({ id: E }), 'assigned');
  assertEquals(reviewerState({ id: E, via: 'fallback' }), 'fallback');
  assertEquals(reviewerState(null), 'none');
  assertEquals(reviewerState(undefined), null);
});

Deno.test('تقديم بلا مستلم: سطر تخطٍّ وتنبيه تشغيلي، والرد يقول إن الإشعار لم يصل', async () => {
  const t = world(null);
  const r = await withNet(() => X.submitMails(t.participants[0], 'مبادرة', false));
  assertEquals(r.reviewer_notified, false);
  assertEquals(t.audit_log.filter((x) => x.action === X.CAPSTONE_MAIL_SKIPPED).map((x) => JSON.stringify(x).includes('no_recipient') ? 'no_recipient' : 'other'), ['no_recipient']);
  assertEquals(t.audit_log.filter((x) => x.action === 'system.alert').map((x) => x.entity_id), [`${X.CAPSTONE_NO_REVIEWER_ALERT}:${P}`]);
});

Deno.test('تعيين مستشار: بريد «بانتظار مراجعتك» مرة واحدة للوثيقة اليتيمة', async () => {
  const t = world(E);
  const first = await withMail(() => X.renotifyOrphans({ cohortId: C }));
  assertEquals(first.sent, 1);
  const again = await withMail(() => X.renotifyOrphans({ cohortId: C }));
  assertEquals(again.sent, 0);
  assertEquals(t.audit_log.filter((x) => x.action === X.CAPSTONE_RENOTIFY_ACTION).map((x) => x.entity_id), [X.renotifyKey(P, E)]);
});

Deno.test('بلا مستشار: لا إعادة إشعار', async () => {
  world(null);
  assertEquals((await withNet(() => X.renotifyOrphans())).sent, 0);
});

Deno.test('قائمة الإدارة تعيد المراجع وحالته', async () => {
  world(E);
  const a = await withNet(() => X.adminList({ status: 'submitted' }));
  assertEquals(a.capstones.map((x: any) => x.reviewer), [{ state: 'assigned', name: 'منى القحطاني' }]);
  world(null);
  const b = await withNet(() => X.adminList({ status: 'submitted' }));
  assertEquals(b.capstones.map((x: any) => x.reviewer?.state), ['none']);
});
