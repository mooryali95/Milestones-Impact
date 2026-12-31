// «أرسل تنبيهًا» (تصور التنبيهات، المرحلة ب): من يصله ومن يُستثنى، وما تفعله كل قناة فعلًا، ولا يُرسل مرتين، وما انقطع يُكمل
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
const { CONFIG, mailsIdle } = await import('./core.ts');
const { installFake } = await import('./_fake_db.ts');
const BC = await import('./broadcast.ts');
const { BROADCAST_BODY_MAX, cleanAudience, cleanMessageDraft, skipReason } = await import('./broadcast.js');
const ST = await import('./settings.ts');

type Row = Record<string, any>;
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ADMIN = { email: 'boss@x.test', role: 'admin', method: 'passkey' } as any;
const ORG = id(900), OTHER = id(901);
const person = (n: number, x: Row = {}): Row => ({ id: id(n), full_name: `شخص ${n}`, email: `p${n}@company.test`, status: 'active', is_demo: false, is_test: false, merged_into: null, organization_id: ORG, organization_name: 'جهة', ...x });
const draft = (x: Row = {}) => ({ audience: { kind: 'org', id: ORG }, channel: 'both', title: 'تغيّر الموعد', body: 'سطر أول\nسطر <b>ثانٍ</b>', target: 'capstone', request_id: id(500), ...x });

async function world(fn: (t: Record<string, Row[]>, mails: Row[]) => Promise<void>, opts: Row = {}) {
  const t: Record<string, Row[]> = {
    participants: [person(1), person(2), person(3, { status: 'suspended' }), person(4, { is_test: true }), person(5, { is_demo: true }), person(6, { organization_id: OTHER })],
    organizations: [{ id: ORG, name: 'جهة الأثر' }, { id: OTHER, name: 'أخرى' }], participant_mail_prefs: [{ id: 'm', participant_id: id(2), muted: ['journey'] }],
    participant_notifications: [], admin_broadcasts: [], admin_broadcast_recipients: [], audit_log: [], mail_events: [], mail_queue: [], app_settings: [], cohorts: [], cohort_groups: [], cohort_group_members: [], enrollments: [],
  };
  const fake = installFake(t, opts);
  const real = { fetch: globalThis.fetch, key: CONFIG.resendKey, cap: CONFIG.mailDailyCap };
  const mails: Row[] = [];
  Object.assign(CONFIG, { resendKey: 're_test', mailDailyCap: 100 });
  globalThis.fetch = (async (u: string | URL, i?: RequestInit) => {
    if (String(u).includes('resend.com')) { mails.push(JSON.parse(String(i?.body))); return new Response('{"id":"re_1"}'); }
    return new Response('ok');
  }) as typeof fetch;
  ST.resetSettingsCache();
  try { await fn(t, mails); } finally {
    await mailsIdle(); globalThis.fetch = real.fetch; Object.assign(CONFIG, { resendKey: real.key, mailDailyCap: real.cap });
    ST.resetSettingsCache(); (fake as any)?.restore?.();
  }
}
const results = (t: Record<string, Row[]>) => Object.fromEntries(t.admin_broadcast_recipients.map((r) => [r.participant_id, r.result]));

Deno.test('المسودة: الجمهور والنص والقناة والزر تُفحص، ولا رابط يُكتب باليد', () => {
  assert(cleanAudience({ kind: 'all' }).error);
  assert(cleanAudience({ kind: 'people', ids: ['x'] }).error);
  assert(cleanAudience({ kind: 'org', id: 'x' }).error);
  assertEquals(cleanAudience({ kind: 'people', ids: [id(1), id(1)] }).ids, [id(1)]);
  assert(cleanMessageDraft(draft({ title: ' ' })).error);
  assert(cleanMessageDraft(draft({ body: 'س'.repeat(BROADCAST_BODY_MAX + 1) })).error);
  assert(cleanMessageDraft(draft({ target: 'https://evil.test' })).error);
  assert(cleanMessageDraft(draft({ channel: 'constructor' })).error);
  assertEquals(skipReason(person(1, { is_test: true }), { kind: 'people', channel: 'both' }), null);
});

Deno.test('المعاينة: العدد والمستثنون بأسبابهم والبريد كما سيصل، ولا شيء يُكتب ولا يُرسل', () => world(async (t, mails) => {
  const r = await BC.preview(ADMIN, draft()) as Row;
  assertEquals([r.count, r.muted, r.mails, r.label], [2, 1, 1, 'جهة الأثر']);
  assertEquals(r.skipped.map((x: Row) => x.why).sort(), ['حساب اختبار', 'موقوف أو منسحب']);
  assert(r.html.includes('/?tab=capstone') && r.html.includes('&lt;b&gt;ثانٍ&lt;/b&gt;') && !r.html.includes('<b>ثانٍ'));
  assert(!JSON.stringify({ ...r, html: '' }).includes('@company.test'));
  assertEquals([mails.length, t.admin_broadcasts.length, t.participant_notifications.length], [0, 0, 0]);
}));

Deno.test('المنصة والبريد: يصل بالقناتين، ومن أوقف البريد يراه في المنصة وحدها، والسجل يقول من ولمن وبأي قناة', () => world(async (t, mails) => {
  const r = await BC.send(ADMIN, draft({ expect: 2 })) as Row;
  await mailsIdle();
  assertEquals([r.count, mails.length, mails[0].to[0], t.participant_notifications.length], [2, 1, 'p1@company.test', 2]);
  assertEquals(results(t), { [id(1)]: 'sent', [id(2)]: 'muted' });
  assert(t.admin_broadcasts[0].finished_at);
  // النص كامل في مركز الرسائل بزره
  assert(t.participant_notifications[0].excerpt.includes('سطر أول') && t.participant_notifications[0].excerpt.includes('tab=capstone'));
  const row = ((await BC.log(ADMIN, {})) as Row).items[0];
  assertEquals([row.sent_by, row.who, row.channel, row.tally.sent, row.tally.muted], ['boss@x.test', 'جهة الأثر', 'both', 1, 1]);
  assert(!('people' in row));
  assertEquals(((await BC.log(ADMIN, { id: r.id })) as Row).items[0].people.length, 2);
}));

Deno.test('المنصة وحدها بلا بريد، والبريد وحده بلا أثر في مركز الرسائل ولا يصل من أوقفه', () => world(async (t, mails) => {
  await BC.send(ADMIN, draft({ channel: 'platform', expect: 2 })); await mailsIdle();
  assertEquals([mails.length, t.participant_notifications.length, t.participant_notifications.every((n) => n.emailed === false)], [0, 2, true]);
  await assertRejects(() => BC.send(ADMIN, draft({ channel: 'email', expect: 2, request_id: id(501) })), Error, 'تغيّر عدد المستلمين');
  await BC.send(ADMIN, draft({ channel: 'email', expect: 1, request_id: id(501) })); await mailsIdle();
  assertEquals([mails.length, t.participant_notifications.length], [1, 2]);
  assert(mails[0].headers?.['List-Unsubscribe']);
}));

Deno.test('نقرة ثانية بالمسودة نفسها لا ترسل مرتين', () => world(async (t, mails) => {
  await BC.send(ADMIN, draft({ expect: 2 })); await mailsIdle();
  const again = await BC.send(ADMIN, draft({ expect: 2 })) as Row; await mailsIdle();
  assertEquals([again.repeated, mails.length, t.admin_broadcasts.length], [true, 1, 1]);
}));

Deno.test('ما انقطع يُكمل لمن لم يصله وحده، وما بدأ قبل قليل يُترك لصاحبه', () => world(async (t, mails) => {
  const base = { sent_by: 'boss@x.test', audience_kind: 'people', channel: 'both', title: 'ع', body: 'ن', target: null, recipients: 2, finished_at: null };
  t.admin_broadcasts.push({ id: id(700), created_at: new Date(Date.now() - 36e5).toISOString(), ...base }, { id: id(701), created_at: new Date().toISOString(), ...base });
  t.admin_broadcast_recipients.push({ broadcast_id: id(700), participant_id: id(1), result: 'sent' }, { broadcast_id: id(700), participant_id: id(6), result: null }, { broadcast_id: id(701), participant_id: id(1), result: null });
  assertEquals(await BC.resumeStale(), { resumed: 1 });
  assertEquals(mails.map((m) => m.to[0]), ['p6@company.test']);
  assert(t.admin_broadcasts[0].finished_at && !t.admin_broadcasts[1].finished_at);
}));

Deno.test('قبل الترحيل: السجل يقول إنه غير جاهز، ولا يُرسل شيء، والمهمة الساعية لا تتعطل', () => world(async (t, mails) => {
  assertEquals((await BC.log(ADMIN, {}) as Row).ready, false);
  await assertRejects(() => BC.send(ADMIN, draft({ expect: 2 })), Error, 'ينتظر تطبيق ترحيله');
  assertEquals(await BC.resumeStale(), { resumed: 0 });
  assertEquals([mails.length, t.participant_notifications.length], [0, 0]);
}, { fail: (table: string) => (table.startsWith('admin_broadcast') ? { code: '42P01', message: 'missing' } : null) }));

Deno.test('المجموعة: عضو نُقل إلى دفعة أخرى لا يصله، وحساب الاختبار يُستثنى', () => world(async (t) => {
  const C1 = id(800), C2 = id(801), G = id(810);
  t.cohorts.push({ id: C1, name: 'الأولى', status: 'active', created_at: '2026-01-01' }, { id: C2, name: 'الثانية', status: 'active', created_at: '2026-01-02' });
  t.cohort_groups.push({ id: G, name: 'أ', cohort_id: C1, sort: 0 });
  for (const n of [1, 2, 4]) t.cohort_group_members.push({ cohort_id: C1, participant_id: id(n), group_id: G });
  for (const [n, c] of [[1, C1], [2, C2], [4, C1]] as [number, string][]) t.enrollments.push({ participant_id: id(n), cohort_id: c, status: 'active', created_at: '2026-02-01' });
  const r = await BC.preview(ADMIN, draft({ audience: { kind: 'group', id: G } })) as Row;
  assertEquals([r.names, r.label, r.skipped.map((x: Row) => x.why)], [['شخص 1'], 'أ، الأولى', ['حساب اختبار']]);
}));

Deno.test('السجل يعدّ من قرأه في المنصة، و«من لم يقرأه» يحسبه الخادم وحده بلا أسمائهم في السجل', () => world(async (t) => {
  const r = await BC.send(ADMIN, draft({ expect: 2 })) as Row; await mailsIdle();
  const row = async () => ((await BC.log(ADMIN, {})) as Row).items.find((x: Row) => x.id === r.id);
  assertEquals([(await row()).read, (await row()).reached], [0, 2]);
  t.participant_notifications.find((n) => n.participant_id === id(1))!.read_at = new Date().toISOString();
  assertEquals([(await row()).read, (await row()).reached], [1, 2]);
  assert(!JSON.stringify(await row()).includes(id(2)));
  const again = draft({ audience: { kind: 'people', unread_of: r.id }, title: 'تذكير', request_id: id(502) });
  const pv = await BC.preview(ADMIN, again) as Row;
  assertEquals([pv.count, pv.names, pv.label], [1, ['شخص 2'], 'من لم يقرأ «تغيّر الموعد»']);
  // قرأه بين المعاينة والإرسال: لا يُرسل بلا معاينة جديدة، ولا يصله ما قرأه
  t.participant_notifications.find((n) => n.participant_id === id(2))!.read_at = new Date().toISOString();
  await assertRejects(() => BC.send(ADMIN, { ...again, expect: 1 }), Error, 'لا مستلم');
  t.participant_notifications.find((n) => n.participant_id === id(2))!.read_at = null;
  await BC.send(ADMIN, { ...again, expect: 1 }); await mailsIdle();
  assertEquals([t.admin_broadcasts[1].audience_kind, t.admin_broadcasts[1].audience_label, t.admin_broadcast_recipients.filter((x) => x.broadcast_id === t.admin_broadcasts[1].id).map((x) => x.participant_id)], ['people', 'من لم يقرأ «تغيّر الموعد»', [id(2)]]);
}));

Deno.test('من لم يقرأ: موقوف الآن يُستثنى بسببه، والبريد وحده وما لم يكتمل والمحذوف يُرفض', () => world(async (t) => {
  const r = await BC.send(ADMIN, draft({ expect: 2 })) as Row; await mailsIdle();
  const ask = (of: unknown) => BC.preview(ADMIN, draft({ audience: { kind: 'people', unread_of: of } })) as Promise<Row>;
  t.participants[0].status = 'suspended';
  assertEquals([(await ask(r.id)).names, (await ask(r.id)).skipped], [['شخص 2'], [{ name: 'شخص 1', why: 'موقوف أو منسحب' }]]);
  t.admin_broadcasts[0].finished_at = null;
  await assertRejects(() => ask(r.id), Error, 'ما زال');
  Object.assign(t.admin_broadcasts[0], { finished_at: '2026-12-31', channel: 'email' });
  await assertRejects(() => ask(r.id), Error, 'بالبريد وحده');
  assert(!('read' in ((await BC.log(ADMIN, {})) as Row).items[0]));
  await assertRejects(() => ask(id(999)), Error, 'لم يعد في السجل');
  await assertRejects(() => ask('x'), Error, 'غير معروف');
}));

Deno.test('تعذّر قراءة من قرأ: السجل باقٍ بلا عدد، ولا يُقال صفر', () => world(async (t) => {
  t.admin_broadcasts.push({ id: id(700), created_at: new Date().toISOString(), finished_at: new Date().toISOString(), sent_by: 'boss@x.test', audience_kind: 'org', audience_label: 'جهة', channel: 'both', title: 'ع', body: 'ن', target: null, recipients: 1 });
  const x = ((await BC.log(ADMIN, {})) as Row).items[0];
  assertEquals([x.title, 'read' in x], ['ع', false]);
}, { fail: (table: string) => (table === 'participant_notifications' ? { code: '500', message: 'down' } : null) }));

Deno.test('أُعيد النص نفسه: من قرأ النسخة الثانية لا يصله ثالثة، ولا يُعدّ ممن لم يقرأ الأولى', () => world(async (t) => {
  const r = await BC.send(ADMIN, draft({ expect: 2 })) as Row; await mailsIdle();
  t.admin_broadcasts[0].created_at = '2026-12-30T08:00:00.000Z';
  const again = draft({ audience: { kind: 'people', unread_of: r.id }, expect: 2, request_id: id(502) });
  const two = await BC.send(ADMIN, again) as Row; await mailsIdle();
  t.admin_broadcasts[1].created_at = '2026-12-31T08:00:00.000Z';
  t.participant_notifications.find((n) => n.participant_id === id(1) && n.ref === `broadcast:${two.id}`)!.read_at = new Date().toISOString();
  const items = ((await BC.log(ADMIN, {})) as Row).items as Row[];
  assertEquals(items.map((x) => [x.read, x.reached]), [[1, 2], [1, 2]]);
  assertEquals((await BC.preview(ADMIN, { ...again, request_id: id(503) }) as Row).names, ['شخص 2']);
  // نص آخر بالعنوان نفسه تنبيه آخر
  t.admin_broadcasts[1].body = 'نص آخر';
  assertEquals((await BC.preview(ADMIN, { ...again, request_id: id(504) }) as Row).count, 2);
}));

Deno.test('أسماء من لم يقرأ لمن يملك الإرسال وحده: المراقب يرى العدد في السجل', () => world(async () => {
  const r = await BC.send(ADMIN, draft({ expect: 2 })) as Row; await mailsIdle();
  const viewer = { ...ADMIN, role: 'viewer' };
  await assertRejects(() => BC.preview(viewer, draft({ audience: { kind: 'people', unread_of: r.id } })), Error, 'للعرض فقط');
  assertEquals((await BC.preview(viewer, draft()) as Row).count, 2);
  assertEquals(((await BC.log(viewer, {})) as Row).items[0].reached, 2);
}));
