// بطاقة مبادرة سُلّمت ولم يُبلَّغ بها أحد (المرحلة ج2): سطر تخطٍّ وتنبيه تشغيلي مهدَّأ بالمشارك حين لا مستلم أو تعذّر
// تحديد المستشار أو الإرسال، ولا تنبيه حين يصل البريد أو يحملها ملخص المشرف الافتراضي. وبتعيين مستشار يصله بريدها مرة
// واحدة (renotifyOrphans نفسه الذي يعيد الوثائق). بقاعدة في الذاكرة (_fake_db.ts)
import './_test_env.ts';
import { assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake, resendCalls, withNet } from './_fake_db.ts';
const G = await import('./model-digest.ts');
const X = await import('./capstone.ts');
const { CONFIG } = await import('./core.ts');
const { CHARTER_KEY } = await import('./capstone.js');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const C = U(950010), E = U(950020), E2 = U(950021), M = U(950030);

async function env<T>(alertEmail: string, fn: (calls: { url: string; body: any }[]) => Promise<T>, resendStatus = 200) {
  const saved = { resendKey: CONFIG.resendKey, mailDailyCap: CONFIG.mailDailyCap, alertEmail: CONFIG.alertEmail };
  Object.assign(CONFIG, { resendKey: 're_test', mailDailyCap: 100, alertEmail });
  try { return await withNet(fn, { resendStatus }); } finally { Object.assign(CONFIG, saved); }
}

// لكل اختبار مشاركه: مهلة التنبيه في الذاكرة بمفتاح المشارك، فلا يكبح اختبار تنبيه غيره
function world(pid: string, advisor: string | null, extra: Row = {}) {
  const tables: Record<string, Row[]> = {
    participants: [{ id: pid, full_name: 'قائد', email: 'p1@example.sa', is_demo: false, is_test: false, status: 'enrolled', organization_id: null, ...extra }],
    cohorts: [{ id: C, name: 'العامة', is_default: true, organization_id: null, starts_on: '2026-01-01', ends_on: null, advisor_expert_id: advisor }],
    experts: [{ id: E, full_name: 'منى القحطاني', email: 'mona@example.sa', status: 'active', roles: ['advisor'] },
      { id: E2, full_name: 'سارة العتيبي', email: 'sara@example.sa', status: 'active', roles: ['advisor'] }],
    learning_models: [{ id: M, key: CHARTER_KEY, title_ar: 'بطاقة المبادرة' }],
    model_submissions: [{ id: U(950040), participant_id: pid, model_id: M, status: 'submitted', submitted_at: '2026-11-01T00:00:00Z' }],
    capstones: [], enrollments: [], cohort_group_members: [], cohort_groups: [], app_settings: [],
    audit_log: [], mail_events: [], mail_queue: [], participant_emails: [], participant_notifications: [], participant_mail_prefs: [],
  };
  installFake(tables, { embed: (t, r, all) => (t === 'model_submissions' ? {
    participants: all.participants.find((x) => x.id === r.participant_id) || null,
    learning_models: all.learning_models.find((x) => x.id === r.model_id) || null,
  } : null) });
  return tables;
}
const alerts = (t: Record<string, Row[]>) => t.audit_log.filter((x) => x.action === 'system.alert').map((x) => x.entity_id);
const skips = (t: Record<string, Row[]>) => t.audit_log.filter((x) => x.action === G.GATE_MAIL_SKIPPED).length;

Deno.test('بلا مستشار ولا بريد فريق: لا بريد، وسطر تخطٍّ وتنبيه تشغيلي واحد ولو أُعيد التسليم', async () => {
  const P = U(950001), t = world(P, null);
  const r = await env('', async (calls) => {
    const first = await G.notifyGate(t.participants[0], 'بطاقة المبادرة', M);
    await G.notifyGate(t.participants[0], 'بطاقة المبادرة', M);
    assertEquals(resendCalls(calls).length, 0);
    return first;
  });
  assertEquals([r.sent, r.to, (r as any).reason], [false, null, 'no_recipient']);
  assertEquals(alerts(t), [`${G.CARD_NO_REVIEWER_ALERT}:${P}`]);
  assertEquals(t.audit_log.filter((x) => x.action === G.GATE_MAIL_SKIPPED).length, 2);
  assertEquals(JSON.stringify(t.audit_log.find((x) => x.action === G.GATE_MAIL_SKIPPED)).includes('no_recipient'), true);
  // الاسم لا يدخل سجل التدقيق: معرّف المشارك وسببه وحدهما
  assertEquals(JSON.stringify(t.audit_log).includes('قائد'), false);
});

Deno.test('بلا مستشار وبريد الفريق مضبوط: يصل الفريق ولا تنبيه', async () => {
  const P = U(950002), t = world(P, null);
  const r = await env('team@example.sa', async (calls) => {
    const out = await G.notifyGate(t.participants[0], 'بطاقة المبادرة', M);
    assertEquals(resendCalls(calls).map((c) => [c.body.to].flat()[0]), ['team@example.sa']);
    return out;
  });
  assertEquals([r.sent, r.to], [true, 'team']);
  assertEquals(alerts(t), []);
  assertEquals(skips(t), 0);
});

Deno.test('له مستشار: يصله البريد ولا تنبيه، وتعذّر الإرسال يرفع التنبيه', async () => {
  const P = U(950003), t = world(P, E);
  const ok = await env('', () => G.notifyGate(t.participants[0], 'بطاقة المبادرة', M));
  assertEquals([ok.sent, ok.to], [true, 'advisor']);
  assertEquals(alerts(t), []);
  const P2 = U(950004), t2 = world(P2, E);
  const bad = await env('', () => G.notifyGate(t2.participants[0], 'بطاقة المبادرة', M), 500);
  assertEquals(bad.sent, false);
  assertEquals([(bad as any).reason, bad.to], ['send_failed', 'advisor']);
  assertEquals(alerts(t2), [`${G.CARD_NO_REVIEWER_ALERT}:${P2}`]);
});

Deno.test('تعذّر تحديد المستشار: تنبيه بسببه، لا تحويل إلى الفريق بتخمين', async () => {
  const P = U(950005), t = world(P, E);
  installFake(t, { fail: (table) => (table === 'experts' ? { message: 'down' } : null) });
  const r = await env('team@example.sa', async (calls) => {
    const out = await G.notifyGate(t.participants[0], 'بطاقة المبادرة', M);
    assertEquals(resendCalls(calls).filter((c) => String(c.body?.subject || '').includes('بطاقة مبادرة بانتظار')).length, 0);
    return out;
  });
  assertEquals((r as any).reason, 'advisor_unknown');
  assertEquals(alerts(t), [`${G.CARD_NO_REVIEWER_ALERT}:${P}`]);
});

Deno.test('حساب العرض لا شيء، وحساب الاختبار سطر بلا تنبيه', async () => {
  const P = U(950006), t = world(P, null, { is_demo: true });
  await env('', () => G.notifyGate(t.participants[0], 'بطاقة المبادرة', M));
  assertEquals(t.audit_log.length, 0);
  const P2 = U(950007), t2 = world(P2, null, { is_test: true });
  await env('', () => G.notifyGate(t2.participants[0], 'بطاقة المبادرة', M));
  assertEquals(alerts(t2), []);
  assertEquals(t2.audit_log.filter((x) => x.action === G.GATE_MAIL_SKIPPED).length, 1);
});

Deno.test('تعيين مستشار: بريد «بانتظار اعتمادك» مرة واحدة للبطاقة اليتيمة، ومستشار آخر يُبلَّغ مرة', async () => {
  const P = U(950008), t = world(P, null);
  assertEquals((await env('', () => G.renotifyGateOrphans({ cohortId: C }))).sent, 0);
  t.cohorts[0].advisor_expert_id = E;
  const first = await env('', async (calls) => {
    const out = await X.renotifyOrphans({ cohortId: C });
    assertEquals(resendCalls(calls).map((c) => [c.body.to].flat()[0]), ['mona@example.sa']);
    return out;
  });
  assertEquals([first.sent, (first as any).cards], [0, 1]);
  const again = await env('', () => X.renotifyOrphans({ cohortId: C }));
  assertEquals((again as any).cards, undefined);
  assertEquals(t.audit_log.filter((x) => x.action === G.GATE_RENOTIFY_ACTION).map((x) => x.entity_id), [G.gateRenotifyKey(P, M, E)]);
  // دفعة أخرى لا تمسها، ومستشار جديد للدفعة يصله مرة
  assertEquals((await env('', () => G.renotifyGateOrphans({ cohortId: U(950099) }))).sent, 0);
  t.cohorts[0].advisor_expert_id = E2;
  assertEquals((await env('', () => G.renotifyGateOrphans({ cohortId: C }))).sent, 1);
});

Deno.test('من وصله بريد التسليم لا يُعاد إشعاره، والبطاقة المعتمدة لا تُعاد', async () => {
  const P = U(950009), t = world(P, E);
  t.participant_notifications.push({ id: U(950050), ref: G.gateNoteRef(P, M), expert_id: E });
  assertEquals((await env('', () => G.renotifyGateOrphans())).sent, 0);
  const P2 = U(950011), t2 = world(P2, E);
  t2.model_submissions[0].status = 'reviewed';
  assertEquals((await env('', () => G.renotifyGateOrphans())).sent, 0);
});
