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
  // خطأ نهائي عند المزوّد (400) تعذّر؛ العابر (5xx) يدخل الطابور ولا يُعد تعذّرًا (sendMail)
  const bad = await env('', () => G.notifyGate(t2.participants[0], 'بطاقة المبادرة', M), 400);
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

// ── إصلاحات المراجعة (2026-11-30) ──
Deno.test('ما أُسند إلى الفريق لا يُبلَّغ به مستشار جديد، وexpertId يحصر الإعادة فيمن عُيّن للتو', async () => {
  const P = U(950012), t = world(P, E);
  t.model_submissions[0].review_owner = 'team';
  assertEquals((await env('', () => G.renotifyGateOrphans({ cohortId: C }))).sent, 0);
  assertEquals(t.audit_log.filter((x) => x.action === G.GATE_RENOTIFY_ACTION).length, 0);
  // مستشار قائم (E) لم يُعيَّن الآن: تعيين خبير آخر في الدفعة نفسها لا يعيد له بريد بطاقاته
  const P2 = U(950013), t2 = world(P2, E);
  assertEquals((await env('', () => G.renotifyGateOrphans({ cohortId: C, expertId: E2 }))).sent, 0);
  assertEquals((await env('', () => X.renotifyOrphans({ cohortId: C, expertId: E2 }) as Promise<any>)).cards, undefined);
  assertEquals((await env('', () => G.renotifyGateOrphans({ cohortId: C, expertId: E }))).sent, 1);
  assertEquals(t2.audit_log.filter((x) => x.action === G.GATE_RENOTIFY_ACTION).map((x) => x.entity_id), [G.gateRenotifyKey(P2, M, E)]);
});

Deno.test('بريد المراجع عن البطاقة يتبع إعداد الدفعة: with_document لا يقول «لا يسلّم وثيقته قبل اعتمادها»', async () => {
  const { cardGateMailLineAr } = await import('./capstone.js');
  const html = (calls: { url: string; body: any }[]) => String(resendCalls(calls)[0]?.body?.html || '');
  // الدفعة المفتوحة provisional دائمًا: الجملة كما كانت
  const P = U(950014), t = world(P, E);
  await env('', async (calls) => {
    await G.notifyGate(t.participants[0], 'بطاقة المبادرة', M);
    assertEquals(html(calls).includes(cardGateMailLineAr('provisional')), true);
  });
  // دفعة with_document بإلحاق صريح: الإشعار الفوري وإعادة الإشعار كلاهما بالجملة الأخرى
  const P2 = U(950015), t2 = world(P2, E);
  Object.assign(t2.cohorts[0], { is_default: false, status: 'running', card_gate: 'with_document' });
  t2.enrollments.push({ participant_id: P2, cohort_id: C, status: 'active', created_at: '2026-11-01T00:00:00Z' });
  await env('', async (calls) => {
    await G.notifyGate(t2.participants[0], 'بطاقة المبادرة', M);
    assertEquals(html(calls).includes(cardGateMailLineAr('with_document')), true);
    assertEquals(html(calls).includes(cardGateMailLineAr('provisional')), false);
  });
  // الإشعار الفوري ترك إشعارًا في صندوقه وسطر إرسال في نافذة الحابس (blocking-mail.js) يمنعان الإعادة؛ يُفرَّغان ليُختبر بريد الإعادة نفسه
  t2.participant_notifications.length = 0;
  t2.audit_log.splice(0, t2.audit_log.length, ...t2.audit_log.filter((x) => x.action !== 'expert.blocking-mailed'));
  await env('', async (calls) => {
    assertEquals((await G.renotifyGateOrphans({ cohortId: C })).sent, 1);
    assertEquals(html(calls).includes(cardGateMailLineAr('with_document')), true);
  });
});

Deno.test('قبول الوثيقة يحسم بطاقتها المسلَّمة: معتمدة باسم المراجع، بسطر تدقيق، بلا بريد ولا نقاط، والمقرَّرة لا تُمس', async () => {
  const P = U(950016), t = world(P, E);
  t.model_submissions[0].review_owner = 'team';
  t.participant_notifications.push({ id: U(950051), ref: G.gateNoteRef(P, M), expert_id: E, resolved_at: null });
  // «ينتظرك» البطاقة للمشارك (card-pending) يُغلق بحسمها مع الوثيقة
  t.participant_notifications.push({ id: U(950052), ref: `card-pending:${P}`, participant_id: P, action_until: '2099-01-01T00:00:00Z', resolved_at: null });
  await env('', async (calls) => {
    assertEquals(await X.settleCardWithDocument(P, 'mona@example.sa', 'system', 'advisor', '2026-12-01T10:00:00.000Z'), 1);
    assertEquals(t.participant_notifications[1].resolved_at != null, true);
    assertEquals(resendCalls(calls).length, 0);
  });
  const s = t.model_submissions[0];
  assertEquals([s.status, s.reviewed_by, s.reviewed_at, s.review_owner], ['reviewed', 'mona@example.sa', '2026-12-01T10:00:00.000Z', null]);
  assertEquals(t.participant_notifications[0].resolved_at != null, true);
  const rows = t.audit_log.filter((x) => x.action === 'submission.review');
  assertEquals(rows.map((x) => [x.entity_id, x.after?.status, x.after?.as, x.after?.via]), [[s.id, 'reviewed', 'advisor', X.CARD_SETTLED_WITH_DOC]]);
  assertEquals((t.points_ledger || []).length, 0);
  // مرة ثانية لا شيء، والبطاقة المعادة أو المعتمدة من قبل لا تُكتب فوقها
  assertEquals(await env('', () => X.settleCardWithDocument(P, 'mona@example.sa', 'system', 'advisor', '2026-12-02T10:00:00.000Z')), 0);
  assertEquals(s.reviewed_at, '2026-12-01T10:00:00.000Z');
  const P2 = U(950017), t2 = world(P2, E);
  t2.model_submissions[0].status = 'returned';
  assertEquals(await env('', () => X.settleCardWithDocument(P2, 'mona@example.sa', 'admin', 'admin', '2026-12-01T10:00:00.000Z')), 0);
  assertEquals(t2.model_submissions[0].status, 'returned');
});
