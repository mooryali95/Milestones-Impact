// البريد المجمّع لما ينتظر القرار (تصور طابور القرار، اعتمده المالك 2026-12-04، المرحلة أ): الإمساك عند الكتابة في
// «ينتظرك»، والمسح الساعي برسالة واحدة بالعدد، وإسقاط ما أُنجز أو قُرئ، والسقف والهدوء ونافذة البطاقة، ومنع التكرار،
// وإعادة تعيين المستشار برسالة واحدة، والفوري لكل عنصر والمفتاح المطفأ كما كانا، وما قبل الترحيل. قاعدة في الذاكرة
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake, resendCalls, withNet } from './_fake_db.ts';
const { CONFIG, sendMail } = await import('./core.ts');
const { resetSettingsCache } = await import('./settings.ts');
const DQ = await import('./decision-queue.ts');
const X = await import('./capstone.ts');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const E = U(950001), P1 = U(950011), P2 = U(950012), C = U(950020);
// ساعة بالرياض في 2026-12-05 (UTC+3)
const at = (h: number, m = 17) => Date.UTC(2026, 11, 5, h - 3, m);
const iso = (t: number) => new Date(t).toISOString();
const UNTIL = '2099-01-01T00:00:00.000Z';

function world(dq: Row | null = { experts: [E] }, extra: Record<string, Row[]> = {}, opts: Row = {}) {
  resetSettingsCache();
  const tables: Record<string, Row[]> = {
    app_settings: dq ? [{ key: 'decision_queue', value: dq }] : [],
    experts: [{ id: E, full_name: 'منى القحطاني', email: 'mona@example.sa', status: 'active', roles: ['advisor'] }],
    participants: [], capstones: [], cohorts: [], enrollments: [], cohort_group_members: [], cohort_groups: [], model_submissions: [],
    participant_notifications: [], participant_mail_prefs: [], audit_log: [], mail_events: [], mail_queue: [], participant_emails: [],
    ...extra,
  };
  const w = installFake(tables, { ...opts, embed: (t, r, all) => (t === 'capstones' ? { participants: all.participants.find((x) => x.id === r.participant_id) || null } : null) });
  return { tables, restore: () => { w.restore(); resetSettingsCache(); } };
}
async function withMail<T>(fn: (calls: { url: string; body: any }[]) => Promise<T>) {
  const saved = { resendKey: CONFIG.resendKey, mailDailyCap: CONFIG.mailDailyCap, alertEmail: CONFIG.alertEmail };
  Object.assign(CONFIG, { resendKey: 're_test', mailDailyCap: 100, alertEmail: '' });
  try { return await withNet(fn); } finally { Object.assign(CONFIG, saved); }
}
const decisionMail = (ref: string) => sendMail('mona@example.sa', 'وثيقة مبادرة بانتظار مراجعتك: سارة', '<p>سارة</p>', [],
  { category: 'expert_work', recipient: { kind: 'expert', id: E }, about: P1, actionUntil: UNTIL, noteRef: ref });
const held = (id: string, ref: string, created: number, more: Row = {}): Row =>
  ({ id, expert_id: E, ref, category: 'expert_work', title: 't', emailed: false, action_until: UNTIL, resolved_at: null, read_at: null, created_at: iso(created), mail_held_at: iso(created), mail_done_at: null, ...more });

Deno.test('الإمساك: عنصر «ينتظرك» لخبير التجربة يُكتب في صندوقه بلا بريد فوري', async () => {
  const w = world();
  try {
    await withMail(async (calls) => {
      assertEquals(await decisionMail(`capstone:${P1}`), 'held');
      assertEquals(resendCalls(calls).length, 0);
      const [n] = w.tables.participant_notifications;
      assertEquals([n.expert_id, n.ref, n.emailed, !!n.mail_held_at, n.action_until], [E, `capstone:${P1}`, false, true, UNTIL]);
    });
  } finally { w.restore(); }
});

Deno.test('الفوري كما كان: «فوري لكل عنصر»، والمفتاح المطفأ، وعرض الخدمة برابطه', async () => {
  for (const [label, dq, prefs, ref] of [
    ['فوري لكل عنصر', { experts: [E] }, [{ expert_id: E, muted: [], delivery: { mode: 'instant' } }], `capstone:${P1}`],
    ['مطفأ', null, [], `capstone:${P1}`],
    ['عرض الخدمة', { enabled: true }, [], 'offer:1'],
  ] as const) {
    const w = world(dq as Row | null, { participant_mail_prefs: [...prefs] as Row[] });
    try {
      await withMail(async (calls) => {
        assertEquals(await decisionMail(ref), undefined, label);
        assertEquals(resendCalls(calls).length, 1, label);
        const [n] = w.tables.participant_notifications;
        assertEquals([n.emailed, n.mail_held_at ?? null], [true, null], label);
      });
    } finally { w.restore(); }
  }
});

Deno.test('قبل الترحيل: تعذّر عمود الإمساك يعيد الإدراج بلاه ويرسل الفوري كما كان', async () => {
  resetSettingsCache();
  const tables: Record<string, Row[]> = { app_settings: [{ key: 'decision_queue', value: { experts: [E] } }], participant_notifications: [], participant_mail_prefs: [], audit_log: [], mail_events: [], mail_queue: [] };
  const w = installFake(tables, { fail: (t, op) => (t === 'participant_notifications' && op.kind === 'insert' && op.value?.mail_held_at ? { code: 'PGRST204', message: "Could not find the 'mail_held_at' column" } : t === 'participant_mail_prefs' && op.cols?.includes('delivery') ? { code: '42703', message: 'column delivery does not exist' } : null) });
  try {
    await withMail(async (calls) => {
      assertEquals(await decisionMail(`capstone:${P1}`), undefined);
      assertEquals(resendCalls(calls).length, 1);
      assertEquals(tables.participant_notifications.map((n) => n.emailed), [true]);
    });
  } finally { w.restore(); resetSettingsCache(); }
});

Deno.test('المسح: رسالة واحدة بعدد «ينتظرك» كله بلا أسماء، تُعلَّم عناصرها فلا تتكرر', async () => {
  const w = world({ experts: [E] }, {
    participant_notifications: [
      held('a', `capstone:${P1}`, at(8)), held('b', `peer:9`, at(8, 30)),
      // عرض خدمة في الصندوق نفسه بلا إمساك: يُعدّ في الإجمالي
      { id: 'c', expert_id: E, ref: 'offer:1', action_until: UNTIL, resolved_at: null, created_at: iso(at(9)), emailed: true },
    ],
  });
  try {
    await withMail(async (calls) => {
      const r = await DQ.decisionSweep(at(12));
      assertEquals([r.experts, r.sent], [1, 1]);
      const m = resendCalls(calls);
      assertEquals(m.length, 1);
      assertEquals(m[0].body.subject, 'بانتظار قرارك: 3 عناصر');
      assert(!m[0].body.html.includes('سارة'));
      assert(m[0].body.html.includes('/x?tab=messages'));
      const t = w.tables;
      assertEquals(t.participant_notifications.filter((n) => n.mail_held_at).map((n) => [n.emailed, n.mail_done_at]), [[true, iso(at(12))], [true, iso(at(12))]]);
      assertEquals(t.audit_log.filter((a) => a.action === DQ.DQ_SENT_ACTION).map((a) => [a.entity_id, a.after.items, a.after.open]), [[E, 2, 3]]);
      // لا إشعار في الصندوق عن البريد المجمّع نفسه
      assertEquals(t.participant_notifications.length, 3);
      const again = await DQ.decisionSweep(at(16));
      assertEquals([again.experts, resendCalls(calls).length], [0, 1]);
    });
  } finally { w.restore(); }
});

Deno.test('ما أنجزه الخبير أو قرأه قبل الإرسال لا يُرسل، ويُعلَّم فلا يُعاد', async () => {
  const w = world({ experts: [E] }, {
    participant_notifications: [held('a', `capstone:${P1}`, at(8), { resolved_at: iso(at(9)) }), held('b', 'peer:9', at(8), { read_at: iso(at(10)) })],
  });
  try {
    await withMail(async (calls) => {
      const r = await DQ.decisionSweep(at(12));
      assertEquals([r.sent, r.dropped], [0, 2]);
      assertEquals(resendCalls(calls).length, 0);
      assertEquals(w.tables.participant_notifications.map((n) => [n.emailed, !!n.mail_done_at]), [[false, true], [false, true]]);
    });
  } finally { w.restore(); }
});

Deno.test('النافذة: ينتظر قبل ثلاث ساعات، والبطاقة بساعة واحدة', async () => {
  const w = world({ experts: [E] }, { participant_notifications: [held('a', `capstone:${P1}`, at(11))] });
  try {
    await withMail(async (calls) => {
      assertEquals((await DQ.decisionSweep(at(12))).waiting, 1);
      assertEquals(resendCalls(calls).length, 0);
      // بطاقة مبادرة تصل: تسحب الوثيقة معها بنافذتها القصيرة
      w.tables.participant_notifications.push(held('b', `model:${P2}:m1`, at(11, 10)));
      const r = await DQ.decisionSweep(at(12));
      assertEquals(r.sent, 1);
      const [m] = resendCalls(calls);
      assertEquals(m.body.subject, 'بانتظار قرارك: عنصران');
      assert(m.body.html.includes('بطاقات المبادرة'));
    });
  } finally { w.restore(); }
});

Deno.test('السقف: ثلاث رسائل في اليوم، والهدوء: لا شيء بعد العاشرة مساءً', async () => {
  const sent = [at(8), at(11), at(14)].map((t, i) => ({ id: `s${i}`, action: 'mail.decision-queue', entity_id: E, after: { at: iso(t) }, created_at: iso(t) }));
  const w = world({ experts: [E] }, { participant_notifications: [held('a', `capstone:${P1}`, at(9))], audit_log: sent });
  try {
    await withMail(async (calls) => {
      assertEquals((await DQ.decisionSweep(at(18))).waiting, 1);
      w.tables.audit_log = [];
      assertEquals((await DQ.decisionSweep(at(22))).waiting, 1);
      assertEquals(resendCalls(calls).length, 0);
      assertEquals(w.tables.participant_notifications[0].mail_done_at, null);
      // يخرج في أول دورة صباحًا
      assertEquals((await DQ.decisionSweep(at(7) + 864e5)).sent, 1);
    });
  } finally { w.restore(); }
});

Deno.test('إعادة تعيين المستشار: رسالة واحدة بعدد الوثائق بدل رسالة لكل وثيقة', async () => {
  const people = [P1, P2].map((id, i) => ({ id, full_name: `قائد ${i + 1}`, email: `p${i}@example.sa`, is_demo: false, is_test: false, status: 'enrolled', organization_id: null }));
  // بلا ساعات هدوء: الإعادة تُرسل بالوقت الفعلي (Date.now)، فلا يتوقف الاختبار على ساعة تشغيله
  const w = world({ experts: [E], quiet_from: 0, quiet_to: 0 }, {
    participants: people,
    capstones: people.map((p) => ({ id: p.id, participant_id: p.id, status: 'submitted', submitted_at: '2026-11-01T00:00:00Z' })),
    cohorts: [{ id: C, name: 'العامة', is_default: true, organization_id: null, starts_on: '2026-01-01', ends_on: null, advisor_expert_id: E }],
  });
  try {
    await withMail(async (calls) => {
      const r = await X.renotifyOrphans({ cohortId: C });
      assertEquals([r.sent, (r as Row).grouped], [2, 1]);
      const m = resendCalls(calls);
      assertEquals(m.length, 1);
      assertEquals(m[0].body.subject, 'بانتظار قرارك: عنصران');
      assertEquals(w.tables.participant_notifications.map((n) => [n.ref, n.emailed, !!n.mail_done_at]).sort(), [[`capstone:${P1}`, true, true], [`capstone:${P2}`, true, true]]);
    });
  } finally { w.restore(); }
});

Deno.test('التزامن: المسح الساعي وإعادة التعيين معًا على العناصر نفسها يخرجان بريدًا واحدًا', async () => {
  const w = world({ experts: [E], quiet_from: 0, quiet_to: 0 }, { participant_notifications: [held('a', `capstone:${P1}`, at(8)), held('b', 'peer:9', at(8))] });
  try {
    await withMail(async (calls) => {
      const [f, s] = await Promise.all([DQ.flushExperts([E], at(12)), DQ.decisionSweep(at(12))]);
      assertEquals(resendCalls(calls).length, 1);
      assertEquals(f.sent + s.sent, 1);
      assertEquals(s.waiting, 0);
      assertEquals(w.tables.audit_log.filter((a) => a.action === DQ.DQ_SENT_ACTION).length, 1);
      assertEquals(w.tables.participant_notifications.map((n) => !!n.mail_done_at), [true, true]);
    });
  } finally { w.restore(); }
});

Deno.test('تعذّر علامة الصندوق بعد الإرسال لا يعيد البريد، وتعذّر الإرسال يفك العناصر للدورة التالية', async () => {
  const failEmailed = (t: string, op: Row) => (t === 'participant_notifications' && op.kind === 'update' && op.value?.emailed ? { message: 'down' } : null);
  const w = world({ experts: [E], quiet_from: 0, quiet_to: 0 }, { participant_notifications: [held('a', `capstone:${P1}`, at(8))] }, { fail: failEmailed });
  try {
    await withMail(async (calls) => {
      assertEquals((await DQ.decisionSweep(at(12))).sent, 1);
      assertEquals((await DQ.decisionSweep(at(16))).experts, 0);
      assertEquals(resendCalls(calls).length, 1);
      assertEquals(w.tables.participant_notifications[0].mail_done_at, iso(at(12)));
    });
  } finally { w.restore(); }
  const w2 = world({ experts: [E], quiet_from: 0, quiet_to: 0 }, { participant_notifications: [held('a', `capstone:${P1}`, at(8))] });
  const saved = CONFIG.resendKey;
  try {
    Object.assign(CONFIG, { resendKey: '' });
    const r = await DQ.decisionSweep(at(12));
    assertEquals([r.sent, (r as Row).failed], [0, 1]);
    assertEquals(w2.tables.participant_notifications[0].mail_done_at, null);
    assertEquals(w2.tables.audit_log.filter((a) => a.action === DQ.DQ_SENT_ACTION).length, 0);
  } finally { Object.assign(CONFIG, { resendKey: saved }); w2.restore(); }
});

Deno.test('التفضيل: يُحفظ ما صح فوق المحفوظ، ويُرفض «مطفأ»، ويُعرض بافتراضي الإدارة', async () => {
  const w = world({ experts: [E], quiet_from: 21 });
  try {
    const MS = await import('./messages.ts');
    const v = await DQ.deliveryView(E);
    assertEquals([v.active, v.mode, v.quiet_from, v.quiet_to, v.digest], [true, 'grouped', 21, 7, 'daily']);
    const r: Row = await MS.savePrefs({ kind: 'expert', id: E }, { delivery: { mode: 'daily', quiet_to: 8 } });
    assertEquals([r.delivery.mode, r.delivery.quiet_to, r.delivery.quiet_from], ['daily', 8, 21]);
    await MS.savePrefs({ kind: 'expert', id: E }, { delivery: { digest: 'weekly' } });
    assertEquals(w.tables.participant_mail_prefs[0].delivery, { mode: 'daily', quiet_to: 8, digest: 'weekly' });
    let err = '';
    try { await MS.savePrefs({ kind: 'expert', id: E }, { delivery: { mode: 'off' } }); } catch (e) { err = (e as Error).message; }
    assert(err);
  } finally { w.restore(); }
});
