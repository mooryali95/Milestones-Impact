// الجلسة الفردية من أولها إلى آخرها: إضافة الإدارة تُبلغ الطرفين، والتذكير يصل الخبير مرة، والإلغاء يزيل الموعد، والجلسة التي
// يقترحها الخبير بموعد تُسجَّل في رحلته وتُنقل ولا تتكرر (session-mails.ts وactivities.ts وcontact.ts)
import './_test_env.ts';
import { assert, assertEquals, assertRejects, assertStringIncludes } from 'jsr:@std/assert@1.0.19';
const { installFake, withNet, resendCalls } = await import('./_fake_db.ts');
const { CONFIG } = await import('./core.ts');
const { resetSettingsCache } = await import('./settings.ts');
const V: any = await import('./activities.ts');
const CT: any = await import('./contact.ts');
const { CONTACT_AR, CONTACT_ACTIONS, CONTACT_LIMITS, isMeetingLink, sessionSlot } = await import('./contact.js');
const { COACH_EXPERT_MAIL, COACH_SESSION_MAIL } = await import('./session-mails.ts');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const HOUR = 36e5, DAY = 24 * HOUR;
const iso = (ms: number) => new Date(Date.now() + ms).toISOString();
const ADMIN = { email: 'admin@example.sa', role: 'admin' };
const X = U(501), Y = U(502), TWIN = U(503), P = U(1), TESTER = U(2), DEMO = U(3), GONE = U(4), REQ = U(701), REQ2 = U(702), REQA = U(703);
const expert = (id: string, name: string, email: string) => ({ id, full_name: name, email, status: 'active', roles: ['coach'] });
const EX = expert(X, 'د. منى القحطاني', 'mona@example.sa');

/** need: ما يطلبه بند التوجيه. required: البند إلزامي */
function world({ need = 1, config = {}, required = true }: { need?: number; config?: Row; required?: boolean } = {}) {
  const who = (id: string, name: string, extra: Row = {}) => ({ id, full_name: name, email: `${id.slice(-3)}@people.sa`, organization_id: null, is_demo: false, is_test: false, status: 'enrolled',
    created_at: '2026-10-01T08:00:00Z', profile_completed_at: '2026-10-01T08:00:00Z', ...extra });
  const ps = [who(P, 'سارة الأحمد'), who(TESTER, 'حساب اختبار', { is_test: true }), who(DEMO, 'حساب عرض', { is_demo: true, email: 'demo@demo.milestone-impact.org' }), who(GONE, 'منسحب', { status: 'withdrawn' })];
  const tables: Record<string, Row[]> = {
    programs: [{ id: 'prog', is_default: true, name: 'البرنامج', katon_points: null, final_eval: null }],
    participants: ps,
    placements: ps.flatMap((p) => ['milestone', 'impact', 'leadership'].map((dimension) => ({ participant_id: p.id, dimension, level: 'intermediate', source: 'admin', approved_at: '2026-10-05T08:00:00Z' }))),
    cohorts: [{ id: U(900), name: 'الدفعة المفتوحة', is_default: true, organization_id: null, status: 'running', program_id: 'prog', starts_on: null, advisor_expert_id: null }],
    enrollments: ps.map((p) => ({ participant_id: p.id, cohort_id: U(900), status: 'active', created_at: '2026-10-06T08:00:00Z' })),
    experts: [EX, expert(Y, 'أ. خالد العتيبي', 'khaled@example.sa'), expert(TWIN, 'خبير بحساب اختبار', `${TESTER.slice(-3)}@people.sa`)],
    expert_requests: [P, TESTER, DEMO, GONE].map((id, i) => ({ id: U(600 + i), participant_id: id, expert_id: X, role: 'coach', status: 'accepted' })),
    journey_stages: [{ program_id: 'prog', key: 'training', title_ar: 'التدريب', sort: 1, active: true, phase: 'qualification', rules: {} }],
    stage_requirements: [
      { id: REQ, program_id: 'prog', stage_key: 'training', code: 'T-COACH', kind: 'coaching', dimension: null, level: null, sort: 1, required, title_ar: 'جلسات التوجيه', active: true, config: { sessions_required: need, minutes: 45, ...config } },
      { id: REQ2, program_id: 'prog', stage_key: 'training', code: 'T-X', kind: 'check', dimension: null, level: null, sort: 2, required: true, title_ar: 'بند', active: true, config: {} },
      { id: REQA, program_id: 'other', stage_key: 'x', code: 'OTHER', kind: 'coaching', dimension: null, level: null, sort: 1, required: true, title_ar: 'توجيه برنامج آخر', active: true, config: {} },
    ],
    coaching_sessions: [], coaching_groups: [], workshop_sessions: [], workshop_attendance: [], participant_requirements: [], audit_log: [], mail_events: [], mail_queue: [], mail_log: [], participant_observations: [], app_settings: [],
  };
  const fail = { insert: false };
  installFake(tables, {
    fail: (table, op) => (fail.insert && table === 'coaching_sessions' && op.kind === 'insert' ? { code: '23505', message: 'duplicate key' } : null),
    embed: (table, row, t) => (table === 'coaching_sessions' ? { participants: t.participants.find((p) => p.id === row.participant_id) || null, experts: t.experts.find((e) => e.id === row.expert_id) || null } : null),
  });
  resetSettingsCache();
  return { tables, fail };
}
type Net = Parameters<typeof withNet>[1];
async function net<T>(fn: (mail: { to: string; subject: string; html: string; ics: string }[]) => Promise<T>, opts?: Net, cap = 100): Promise<T> {
  const saved = { resendKey: CONFIG.resendKey, mailDailyCap: CONFIG.mailDailyCap, alertEmail: CONFIG.alertEmail };
  Object.assign(CONFIG, { resendKey: 're_test', mailDailyCap: cap, alertEmail: '' });
  try {
    return await withNet((calls) => {
      const view = new Proxy([] as any[], { get: (_t, k) => {
        const list = resendCalls(calls).map((c) => ({ to: [c.body.to].flat()[0], subject: c.body.subject, html: c.body.html, ics: c.body.attachments?.[0] ? new TextDecoder().decode(Uint8Array.from(atob(c.body.attachments[0].content), (x) => x.charCodeAt(0))) : '' }));
        const v = (list as any)[k]; return typeof v === 'function' ? v.bind(list) : v;
      } });
      return fn(view);
    }, opts);
  } finally { Object.assign(CONFIG, saved); }
}
const quiet = async <T>(fn: () => Promise<T>) => { const e = console.error; console.error = () => {}; try { return await fn(); } finally { console.error = e; } };
const uid = (ics: string) => /UID:([^\r\n@]+)@/.exec(ics)?.[1];
const seq = (ics: string) => Number(/SEQUENCE:(\d+)/.exec(ics)?.[1]);
const add = (extra: Row = {}) => V.coachingAdd(ADMIN, { requirement_id: REQ, participant_id: P, expert_id: X, status: 'booked', starts_at: iso(3 * DAY), minutes: 45, join_url: 'https://meet.example.sa/a', ...extra });
const propose = (extra: Row = {}, e: Row = EX) => CT.proposeSession(e, { participant_id: P, starts_at: iso(3 * DAY), ...extra });

Deno.test('إضافة الإدارة جلسة قادمة: دعوة بملف تقويم للمشارك وللخبير بمعرّف الصف، والرد يقول من أُبلغ', () => net(async (mail) => {
  const { tables } = world();
  const r = await add();
  const row = tables.coaching_sessions[0];
  assertEquals([r.success, r.mail, r.past], [true, { participant: 'sent', expert: 'sent' }, false]);
  assertEquals([row.status, row.expert_id, row.kind, row.provider], ['booked', X, 'manual', 'manual']);
  assertEquals(mail.map((m) => [m.to, m.subject]), [['001@people.sa', COACH_SESSION_MAIL.invite.subject], ['mona@example.sa', COACH_EXPERT_MAIL.invite.subject]]);
  for (const m of mail) {
    assertEquals([uid(m.ics), seq(m.ics) > 0, m.ics.includes('METHOD:PUBLISH')], [row.id, true, true]);
    assertStringIncludes(m.html, 'https://meet.example.sa/a');
  }
  assertStringIncludes(mail[0].html, 'د. منى القحطاني');
  assertStringIncludes(mail[1].html, 'سارة الأحمد');
}));

Deno.test('مكان الجلسة الحضورية من إعداد بندها في الدعوة', () => net(async (mail) => {
  world({ config: { mode: 'in_person', location_ar: 'الرياض، مكتب التوجيه' } });
  await add({ join_url: '' });
  assertStringIncludes(mail[0].html, 'الرياض، مكتب التوجيه');
}));

Deno.test('لا بريد: لمنعقدة، ولا لموعد مضى، ولا لحساب اختبار أو عرض وخبيرهما، ولا لخارج البرنامج، ولا لخبير بحساب اختبار', () => net(async (mail) => {
  world();
  assertEquals(await add({ status: 'attended' }), { success: true });
  assertEquals([await add({ starts_at: iso(-DAY) })].map((r) => [r.success, r.mail, r.past]), [[true, null, true]]);
  assertEquals((await add({ participant_id: TESTER })).mail, { participant: 'test', expert: 'test' });
  assertEquals((await add({ participant_id: DEMO })).mail, { participant: 'test', expert: 'test' });
  assertEquals((await add({ participant_id: GONE })).mail, { participant: 'outside', expert: 'outside' });
  assertEquals(mail.length, 0);
  assertEquals((await add({ expert_id: TWIN })).mail, { participant: 'sent', expert: 'test' });
  assertEquals(mail.map((m) => m.to), ['001@people.sa']);
}));

Deno.test('تعذّر البريد لا يُسقط الجلسة، ويُقال في الرد', () => quiet(() => net(async () => {
  const { tables } = world();
  const r = await add();
  assertEquals([r.success, r.mail], [true, { participant: 'failed', expert: 'failed' }]);
  assertEquals(tables.coaching_sessions.length, 1);
}, { resendStatus: 422 })));

Deno.test('التذكير قبل يوم: المشارك والخبير مرة واحدة، بمعرّف الدعوة ورقم تسلسلها، والعدّ للمشاركين', () => net(async (mail) => {
  const { tables } = world();
  await add({ starts_at: iso(DAY) });
  const invite = mail[0].ics;
  assertEquals(await V.sessionReminders(), 1);
  assertEquals(await V.sessionReminders(), 0);
  const sent = mail.slice(2);
  assertEquals(sent.map((m) => [m.to, m.subject]), [['001@people.sa', 'جلستك غدًا'], ['mona@example.sa', COACH_EXPERT_MAIL.reminder.subject]]);
  for (const m of sent) assertEquals([uid(m.ics), seq(m.ics)], [uid(invite), seq(invite)]);
  assert(tables.coaching_sessions[0].reminded_at);
}));

Deno.test('التذكير: خبير حساب الاختبار وخبير حجز منصة المواعيد لا يُذكَّران من هنا، والمنسحب وخبيره لا يُذكَّران', () => net(async (mail) => {
  const { tables } = world();
  const s = (n: number, participant_id: string, extra: Row = {}) => ({ id: U(800 + n), participant_id, requirement_id: REQ, kind: 'manual', provider: 'manual', status: 'booked', expert_id: X, starts_at: iso(DAY), ends_at: iso(DAY + HOUR), reminded_at: null, updated_at: iso(-DAY), ...extra });
  tables.coaching_sessions.push(s(1, TESTER), s(2, P, { kind: 'booked', provider: 'calcom', external_id: 'calcom:1' }), s(3, GONE));
  assertEquals(await V.sessionReminders(), 2);
  assertEquals(mail.map((m) => m.to).sort(), ['001@people.sa', '002@people.sa']);
}));

Deno.test('التذكير: تعذّر بريد المشارك يعيده للساعة التالية بلا بريد للخبير، فلا يُذكَّر الخبير مرتين', async () => {
  const { tables } = world();
  tables.coaching_sessions.push({ id: U(801), participant_id: P, requirement_id: REQ, kind: 'manual', provider: 'manual', status: 'booked', expert_id: X, starts_at: iso(DAY), ends_at: iso(DAY + HOUR), reminded_at: null, updated_at: iso(-DAY) });
  await quiet(() => net(async (mail) => { assertEquals([await V.sessionReminders(), mail.map((m) => m.to)], [0, ['001@people.sa']]); }, { resendStatus: 422 }));
  await net(async (mail) => { assertEquals([await V.sessionReminders(), mail.map((m) => m.to)], [1, ['001@people.sa', 'mona@example.sa']]); });
});

Deno.test('إلغاء الإدارة لموعد قادم: إلغاء تقويم للطرفين برقم أعلى، ومرة واحدة، وإعادته دعوة من جديد', () => net(async (mail) => {
  const { tables } = world();
  await add();
  const row = tables.coaching_sessions[0], first = seq(mail[0].ics);
  row.updated_at = iso(-60e3);
  const r = await V.coachingMark(ADMIN, { id: row.id, status: 'cancelled' });
  assertEquals(r, { success: true, mail: { participant: 'sent', expert: 'sent' } });
  const cancels = mail.slice(2);
  assertEquals(cancels.map((m) => [m.to, m.subject]), [['001@people.sa', COACH_SESSION_MAIL.cancel.subject], ['mona@example.sa', COACH_EXPERT_MAIL.cancel.subject]]);
  for (const m of cancels) assert(m.ics.includes('METHOD:CANCEL') && uid(m.ics) === row.id && seq(m.ics) >= first);
  assertEquals(await V.coachingMark(ADMIN, { id: row.id, status: 'cancelled' }), { success: true });
  assertEquals(mail.length, 4);
  assertEquals((await V.coachingMark(ADMIN, { id: row.id, status: 'booked' })).mail, { participant: 'sent', expert: 'sent' });
  assertEquals(mail.length, 6);
}));

Deno.test('الإلغاء بلا بريد: حجز منصة المواعيد تُبلغ عنه منصته ويُقال ذلك، وموعد مضى، وما أُكّد حضوره', () => net(async (mail) => {
  const { tables } = world();
  const s = (n: number, extra: Row) => ({ id: U(800 + n), participant_id: P, requirement_id: REQ, kind: 'manual', provider: 'manual', status: 'booked', expert_id: X, starts_at: iso(DAY), ends_at: iso(DAY + HOUR), updated_at: iso(-DAY), ...extra });
  tables.coaching_sessions.push(s(1, { kind: 'booked', provider: 'calendly', external_id: 'calendly:1' }), s(2, { starts_at: iso(-DAY), ends_at: iso(-DAY + HOUR) }), s(3, { status: 'attended' }));
  assertEquals(await V.coachingMark(ADMIN, { id: U(801), status: 'cancelled' }), { success: true, mail: null, external: true });
  for (const n of [2, 3]) assertEquals(await V.coachingMark(ADMIN, { id: U(800 + n), status: 'cancelled' }), { success: true });
  assertEquals(mail.length, 0);
}));

Deno.test('دعوة ما زالت في الطابور لا تخرج بعد الإلغاء', () => net(async () => {
  const { tables } = world();
  await add();
  const row = tables.coaching_sessions[0];
  tables.mail_queue.push({ id: 'q1', ref: row.id, to_email: '001@people.sa', subject: COACH_SESSION_MAIL.invite.subject, sent_at: null, gave_up_at: null });
  await V.coachingMark(ADMIN, { id: row.id, status: 'cancelled' });
  assertEquals(tables.mail_queue[0].last_error, 'superseded');
}));

// ── اقتراح الخبير ──
Deno.test('اقتراح بموعد لمن له جلسة توجيه مفتوحة: يُسجَّل جلسة محجوزة باسم الخبير، ويصل المشارك بملف التقويم', () => net(async (mail) => {
  const { tables } = world();
  const at = iso(3 * DAY);
  const r = await propose({ starts_at: at, link: 'https://meet.google.com/abc-defg-hij', note: 'نراجع خطتك' });
  const row = tables.coaching_sessions[0];
  assertEquals([row.participant_id, row.requirement_id, row.expert_id, row.kind, row.provider, row.status, row.coach, row.starts_at, row.join_url], [P, REQ, X, 'manual', 'manual', 'booked', 'mona@example.sa', at, 'https://meet.google.com/abc-defg-hij']);
  assertEquals(Date.parse(row.ends_at) - Date.parse(row.starts_at), 45 * 6e4);
  assertEquals([r.success, r.recorded, r.session_id], [true, true, row.id]);
  assertStringIncludes(r.message, 'سُجّلت الجلسة في «الجلسات والحضور»');
  assertEquals(mail.map((m) => m.to), ['001@people.sa']);
  assertEquals(uid(mail[0].ics), row.id);
  assertStringIncludes(mail[0].html, 'إن لم يناسبك الموعد فراسل');
  assertStringIncludes(mail[0].html, 'بتوقيت الرياض');
  const claim = tables.audit_log.find((a) => a.action === CONTACT_ACTIONS.session)!;
  assertEquals([claim.after.session_id, claim.after.requirement_id], [row.id, REQ]);
  // ويصل طرفيها تذكير اليوم السابق كأي جلسة محجوزة
  Object.assign(row, { starts_at: iso(DAY), ends_at: iso(DAY + HOUR) });
  assertEquals(await V.sessionReminders(), 1);
}));

Deno.test('اقتراح ثانٍ ينقل الجلسة نفسها ولا يكررها: المعرّف نفسه والرقم أعلى، والتذكير يعود، والموعد نفسه لا يُكتب', () => net(async (mail) => {
  const { tables } = world({ need: 3 });
  await propose();
  const row = tables.coaching_sessions[0];
  Object.assign(row, { reminded_at: iso(0), updated_at: iso(-60e3) });
  const at = iso(5 * DAY);
  const r = await propose({ starts_at: at });
  assertEquals([tables.coaching_sessions.length, row.starts_at, row.reminded_at, Date.parse(row.ends_at) - Date.parse(row.starts_at)], [1, at, null, 45 * 6e4]);
  assertStringIncludes(r.message, 'نُقلت جلستكما');
  assertEquals([mail[1].subject, uid(mail[1].ics)], ['تغيّر موعد جلستك مع د. منى القحطاني', row.id]);
  assert(seq(mail[1].ics) > Date.parse(iso(-60e3)) / 1000);
  assertStringIncludes((await propose({ starts_at: at })).message, 'مسجلة في هذا الموعد');
  assertEquals(tables.coaching_sessions.length, 1);
  // وبلوغ حد الاقتراح اليومي يمنع الكتابة لا البريد وحده
  assertEquals(CONTACT_LIMITS.session, 3);
  assertEquals((await assertRejects(() => propose({ starts_at: iso(6 * DAY) })) as any).code, 'limited');
  assertEquals(row.starts_at, at);
}));

Deno.test('لا تُسجَّل ويُقال السبب: رابط وحده، وبلا بند مفتوح، وبند اختياري، وجلسة قادمة من غيره، ورصيد مكتمل', async () => {
  const says = async (w: ReturnType<typeof world>, extra: Row = {}) => net(async (mail) => {
    const before = w.tables.coaching_sessions.length;
    const r = await propose(extra);
    assertEquals([r.success, r.recorded, w.tables.coaching_sessions.length, mail.length], [true, false, before, 1]);
    assertEquals(mail[0].ics, '');
    return r.message;
  });
  assertEquals(await says(world(), { starts_at: '', link: 'https://cal.example.com/me' }), CONTACT_AR.linkOnly);
  const none = world(); none.tables.stage_requirements = none.tables.stage_requirements.filter((r) => r.id !== REQ);
  assertEquals(await says(none), CONTACT_AR.noItem);
  assertEquals(await says(world({ required: false })), CONTACT_AR.noItem);
  const s = (extra: Row) => ({ id: U(810), participant_id: P, requirement_id: REQ, kind: 'manual', provider: 'manual', status: 'booked', expert_id: X, coach: ADMIN.email, starts_at: iso(DAY), ends_at: iso(DAY + HOUR), ...extra });
  const busy = world({ need: 3 }); busy.tables.coaching_sessions.push(s({}));
  assertEquals(await says(busy), CONTACT_AR.busy);
  assertEquals(busy.tables.coaching_sessions[0].coach, ADMIN.email, 'جلسة أضافتها الإدارة لا ينقلها اقتراح');
  const full = world(); full.tables.coaching_sessions.push(s({ starts_at: iso(-DAY), ends_at: iso(-DAY + HOUR) }));
  assertEquals(await says(full), CONTACT_AR.full);
});

Deno.test('ما كان خارج الرصيد لا يأخذ المتسع، وحساب العرض والمنسحب والمقيّم لا تُسجَّل لهم جلسة', () => net(async () => {
  const off = world();
  off.tables.coaching_sessions.push({ id: U(811), participant_id: P, requirement_id: REQ, kind: 'manual', provider: 'manual', status: 'booked', off_allowance: true, expert_id: Y, coach: 'khaled@example.sa', starts_at: iso(-DAY), ends_at: iso(-DAY + HOUR) });
  assertEquals((await propose()).recorded, true);
  const w = world();
  for (const id of [DEMO, GONE]) assertEquals((await propose({ participant_id: id })).recorded, false);
  w.tables.expert_requests[0].role = 'assessor';
  assertEquals((await propose()).recorded, false);
  assertEquals(w.tables.coaching_sessions, []);
}));

Deno.test('اقتراحان متزامنان: المعرّف المشتق يمنع صفين، والثاني يُرد بلا بريد ولا يُحسب عليه', () => net(async (mail) => {
  const { tables, fail } = world({ need: 3 });
  const r = await propose();
  const first = r.session_id;
  // الطلب المتزامن قرأ قبل الإدراج فاشتق المعرّف نفسه، فترده القاعدة
  tables.coaching_sessions.length = 0;
  fail.insert = true;
  const err: any = await assertRejects(() => propose());
  assertEquals([err.code, err.message, mail.length], ['changed', CONTACT_AR.raced, 1]);
  fail.insert = false;
  assertEquals((await propose()).session_id, first);
}));

Deno.test('تعذّر بريد الاقتراح: الجلسة المسجلة تبقى ويُقال للخبير', () => quiet(async () => {
  const { tables } = world();
  await net(async () => { assertStringIncludes((await propose()).message, 'وتعذّر إرسال البريد'); }, { resendStatus: 422 });
  assertEquals(tables.coaching_sessions.length, 1);
}));

Deno.test('contact.js: رابط الاجتماع يُميَّز عن رابط الحجز، والبند الإلزامي قبل الخدمة', () => {
  assertEquals(['https://us02web.zoom.us/j/1', 'https://meet.google.com/a', 'https://teams.microsoft.com/l/1', 'https://cal.com/x', 'https://notzoom.us/x', null].map((x) => isMeetingLink(x)), [true, true, true, false, false, false]);
  const item = (id: string, a: Row = {}) => ({ id, kind: 'coaching', required: true, status: 'pending', activity: { type: 'coaching', can_book: true, sessions: [], ...a } });
  const st = (key: string, items: Row[], x: Row = {}) => ({ key, status: 'active', items, ...x });
  assertEquals(sessionSlot([st('svc', [item('a')], { lane: 'service' }), st('s1', [item('b')])]).item?.id, 'b');
  assertEquals(sessionSlot([st('s1', [item('b')], { status: 'locked' })]).why, 'none');
  assertEquals(sessionSlot([st('s1', [item('b', { can_book: false })])]).why, 'full');
});
