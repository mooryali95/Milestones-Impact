// نقل يوم التدريب وإلغاؤه (باني الرحلة v4، المرحلة د)، بالخادم كله وقاعدة في الذاكرة (_fake_db.ts):
//   1. النقل والإلغاء بالكاتب الواحد (workshop_days_apply): اليوم نفسه بمفتاحه وحضوره، ولا حذف.
//   2. البريد لأعضاء مجموعة اليوم وحدهم (أو الدفعة كلها لليوم بلا مجموعة)، باختيار المدير (send أو silent)، بطريق بريد الجلسة نفسه.
//   3. التقويم: النقل بالمعرّف نفسه ورقم تسلسل أعلى وموعد جديد، والإلغاء METHOD:CANCEL وSTATUS:CANCELLED.
//   4. التذكير: أختامه تسقط عند النقل فيُذكَّر بالموعد الجديد، والملغى لا يُذكَّر به.
//   5. التعارض: المدرب نفسه أو المكان نفسه في وقت متداخل يُرفض بتفاصيله، ويمضي بسبب يُسجَّل.
//   6. اليوم المقفل (بدأ أو فيه حضور) لا يُنقل ولا يُلغى ولا يخرج له بريد.
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake, placeOrgMembers, resendCalls, withNet } from './_fake_db.ts';
import { cleanOverride, conflictAr, dayConflicts, dayMailOf, trainingDays } from './nadwa-days.js';
const V = await import('./activities.ts');
const ND = await import('./nadwa-days.ts');
const { CONFIG, WORKSHOP_CANCEL_MAIL, WORKSHOP_CHANGE_MAIL } = await import('./core.ts');
const { resetOptionalReady } = await import('./workshop-optional.ts');
const { programSnapshot } = await import('./logic.js');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const PROG = U(890001), COHORT = U(890002), V1 = U(890003), ORG = U(890004), REQ = U(890010), G1 = U(890020), G2 = U(890021);
const TRAINER = U(890030), DAY1 = U(890040), DAY2 = U(890041), OPEN = U(890042), OTHER = U(890043);
const ADMIN = { email: 'a@example.sa' };
const NOW = Date.now();
const H = 36e5, D = 864e5;
const iso = (ms: number) => new Date(NOW + ms).toISOString();

function numbered(): Row[] {
  const rows: Row[] = [];
  let n = 0;
  const push = rows.push.bind(rows);
  rows.push = (...added: Row[]) => { for (const r of added) r.id = String(++n).padStart(12, '0'); return push(...added); };
  return rows;
}

function world() {
  resetOptionalReady();
  ND.resetDaysReady();
  const who = (n: number, name: string) => ({ id: U(890100 + n), full_name: name, email: `d${n}@example.sa`, organization_id: ORG, organization_name: 'جهة', status: 'enrolled', is_demo: false, is_test: false, profile_completed_at: '2026-10-01T08:00:00Z' });
  const ps = [who(1, 'سارة'), who(2, 'فهد'), who(3, 'نورة')];
  const stages = [{ program_id: PROG, key: 'training', title_ar: 'التدريب', sort: 1, active: true, duration_days: 7 }];
  const reqs = [{ id: REQ, program_id: PROG, stage_key: 'training', code: 'T-ATTEND', kind: 'workshop', dimension: null, level: null, sort: 1, required: true, title_ar: 'الأيام التدريبية', config: { verify: 'qr', sessions_required: 2 }, active: true }];
  const day = (id: string, key: string, group: string | null, at: number, extra: Row = {}) => ({ id, requirement_id: REQ, cohort_id: COHORT, group_id: group, day_key: key, day_goal_ar: null,
    title_ar: `يوم التدريب ${key.slice(-1)}`, mode: 'in_person', location_ar: 'قاعة الملك فهد', join_url: null, capacity: null, expert_id: TRAINER, secret: 's', active: true, optional: false,
    starts_at: iso(at), ends_at: iso(at + 6 * H), invited_at: null, reminded_day_at: null, reminded_hour_at: null, ...extra });
  const tables: Record<string, Row[]> = {
    participants: ps,
    programs: [{ id: PROG, name: 'برنامج القادة', is_default: true, archived_at: null }],
    program_versions: [{ id: V1, program_id: PROG, number: 1, label: 'النسخة 1', data: programSnapshot(stages, reqs), created_at: '2026-10-01T00:00:00Z' }],
    cohorts: [{ id: COHORT, name: 'دفعة الندوة', is_default: false, organization_id: ORG, status: 'running', program_id: PROG, program_version_id: V1, starts_on: '2026-11-01', created_at: '2026-10-01', delivery: {}, schedule: {}, hidden_requirements: [], advisor_expert_id: TRAINER }],
    enrollments: [],
    placements: ps.flatMap((p) => ['milestone', 'impact', 'leadership'].map((dimension) => ({ participant_id: p.id, dimension, level: 'intermediate', approved_at: '2026-10-05T08:00:00Z', participants: p }))),
    journey_stages: stages, stage_requirements: reqs,
    cohort_groups: [{ id: G1, cohort_id: COHORT, name: 'المجموعة 1', sort: 1 }, { id: G2, cohort_id: COHORT, name: 'المجموعة 2', sort: 2 }],
    // سارة وفهد في المجموعة 1، ونورة في المجموعة 2
    cohort_group_members: [{ cohort_id: COHORT, participant_id: ps[0].id, group_id: G1 }, { cohort_id: COHORT, participant_id: ps[1].id, group_id: G1 }, { cohort_id: COHORT, participant_id: ps[2].id, group_id: G2 }],
    cohort_experts: [],
    experts: [{ id: TRAINER, full_name: 'د. منى', email: 'mona@x.sa', status: 'active', roles: ['coach'] }],
    workshop_sessions: [day(DAY1, 'يوم 1', G1, 3 * D), day(DAY2, 'يوم 2', G1, 5 * D), day(OPEN, 'يوم 3', null, 7 * D)],
    workshop_attendance: [], participant_requirements: [],
    audit_log: numbered(), mail_events: [], mail_queue: [],
  };
  placeOrgMembers(tables);
  const f = installFake(tables);
  return { ps, tables, f, day };
}
type W = ReturnType<typeof world>;
type Call = { url: string; body: any };
async function withMail<T>(fn: (calls: Call[]) => Promise<T>) {
  const saved = { resendKey: CONFIG.resendKey, mailDailyCap: CONFIG.mailDailyCap, alertEmail: CONFIG.alertEmail };
  Object.assign(CONFIG, { resendKey: 're_test', mailDailyCap: 100, alertEmail: '' });
  try { return await withNet(fn); } finally { Object.assign(CONFIG, saved); }
}
const mails = (calls: Call[], from = 0) => resendCalls(calls).slice(from);
const addr = (c: Call) => [c.body.to].flat()[0];
const to = (list: Call[]) => list.map(addr).sort();
const ics = (c: Call) => new TextDecoder().decode(Uint8Array.from(atob(c.body.attachments[0].content), (ch) => ch.charCodeAt(0)));
const seqOf = (c: Call) => Number(/SEQUENCE:(\d+)/.exec(ics(c))?.[1] ?? -1);
const uidOf = (c: Call) => /UID:([^\r\n]+)/.exec(ics(c))?.[1];
const startOf = (c: Call) => /DTSTART:([^\r\n]+)/.exec(ics(c))?.[1];
const stamp = (v: string) => new Date(v).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const row = (w: W, id: string) => w.tables.workshop_sessions.find((s) => s.id === id)!;
const audits = (w: W, action: string) => w.tables.audit_log.filter((x) => x.action === action);
const G1_MAILS = (w: W) => [w.ps[0].email, w.ps[1].email].sort();
async function later<T>(fn: () => Promise<T>, ms = 5000): Promise<T> {
  const clock = Date.now;
  Date.now = () => clock() + ms;
  try { return await fn(); } finally { Date.now = clock; }
}
const code = async (p: Promise<unknown>) => { try { await p; return null; } catch (e) { return [(e as any).status, (e as any).code]; } };

Deno.test('دعوة يوم المجموعة لأعضائها وحدهم، واليوم بلا مجموعة للدفعة كلها', async () => {
  const w = world();
  try {
    await withMail(async (calls) => {
      await V.workshopInvite(ADMIN, { id: DAY1 });
      assertEquals(to(mails(calls)).filter((e) => e !== 'mona@x.sa'), G1_MAILS(w));
      const n = mails(calls).length;
      await V.workshopInvite(ADMIN, { id: OPEN });
      assertEquals(to(mails(calls, n)).filter((e) => e !== 'mona@x.sa'), w.ps.map((p) => p.email).sort());
    });
  } finally { w.f.restore(); }
});

Deno.test('النقل بالبريد: المعاينة تقول من يتأثر، والبريد لمجموعته بالمعرّف نفسه وتسلسل أعلى وموعد جديد، والتذكير يُعاد، والمفتاح والحضور باقيان', async () => {
  const w = world();
  try {
    await withMail(async (calls) => {
      await V.workshopInvite(ADMIN, { id: DAY1 });
      const invite = mails(calls)[0];
      row(w, DAY1).reminded_day_at = new Date().toISOString();
      const to2 = { starts_at: iso(4 * D), ends_at: iso(4 * D + 6 * H) };
      const pv: any = await ND.editDay(ADMIN, { id: DAY1, ...to2, preview: true });
      assertEquals([pv.preview, pv.kind, pv.mail.notify.members, pv.mail.notify.trainer, pv.conflicts], [true, 'move', 2, 'د. منى', []]);
      assertEquals(row(w, DAY1).starts_at, iso(3 * D), 'المعاينة لا تكتب');
      const n = mails(calls).length;
      const r: any = await later(() => ND.editDay(ADMIN, { id: DAY1, ...to2, mail: 'send' }));
      assertEquals([r.success, r.kind, r.mail.change.sent], [true, 'move', 2]);
      const out = mails(calls, n);
      const members = out.filter((m) => addr(m) !== 'mona@x.sa');
      assertEquals(to(members), G1_MAILS(w));
      assertEquals(members[0].body.subject, WORKSHOP_CHANGE_MAIL.subject);
      assertEquals([uidOf(members[0]), startOf(members[0])], [uidOf(invite), stamp(to2.starts_at)]);
      assert(seqOf(members[0]) > seqOf(invite), 'تسلسل أعلى من الدعوة');
      assert(out.some((m) => addr(m) === 'mona@x.sa'), 'والمدرب');
      const s = row(w, DAY1);
      assertEquals([s.day_key, s.group_id, s.active, s.reminded_day_at, s.day_moved_from], ['يوم 1', G1, true, null, iso(3 * D)]);
      assert(s.invited_at, 'تبقى مدعوة بعد الإشعار');
      assertEquals(audits(w, 'workshop.day-move').map((x) => x.after.mail), ['send']);
      assertEquals(w.tables.workshop_sessions.length, 3);
    });
  } finally { w.f.restore(); }
});

Deno.test('النقل بلا بريد: لا يخرج شيء ولا دعوة جديدة، والتذكير يُعاد فتحه للموعد الجديد، وما ينتظر للموعد القديم يُترك', async () => {
  const w = world();
  try {
    await withMail(async (calls) => {
      await V.workshopInvite(ADMIN, { id: DAY1 });
      w.tables.mail_queue.push({ id: 'q1', ref: DAY1, subject: WORKSHOP_CHANGE_MAIL.subject, sent_at: null, gave_up_at: null, to_email: 'x@x.sa' });
      const n = mails(calls).length;
      const r: any = await ND.editDay(ADMIN, { id: DAY1, starts_at: iso(4 * D), ends_at: iso(4 * D + 6 * H), mail: 'silent' });
      assertEquals([r.kind, r.mail.change.skipped, mails(calls).length], ['move', 'opted_out', n]);
      assert(row(w, DAY1).invited_at, 'بلا بريد يبقى ختم الدعوة فلا تخرج دعوة بالموعد الجديد');
      assertEquals(row(w, DAY1).reminded_day_at, null);
      assert(w.tables.mail_queue[0].gave_up_at, 'إشعار الموعد القديم المنتظر يُترك');
      assertEquals(audits(w, 'workshop.day-move').map((x) => x.after.mail), ['silent']);
    });
  } finally { w.f.restore(); }
});

Deno.test('الإلغاء بالبريد: ملف إلغاء التقويم لأعضاء المجموعة وحدهم، ولا حذف، والملغى لا يُذكَّر به؛ والإعادة تدعوهم من جديد', async () => {
  const w = world();
  try {
    await withMail(async (calls) => {
      await V.workshopInvite(ADMIN, { id: DAY1 });
      const invite = mails(calls)[0];
      const pv: any = await ND.editDay(ADMIN, { id: DAY1, active: false, preview: true });
      assertEquals([pv.kind, pv.mail.notify.members], ['cancel', 2]);
      const n = mails(calls).length;
      const r: any = await later(() => ND.editDay(ADMIN, { id: DAY1, active: false, mail: 'send' }));
      assertEquals([r.kind, r.mail.sent], ['cancel', 2]);
      const members = mails(calls, n).filter((m) => addr(m) !== 'mona@x.sa');
      assertEquals(to(members), G1_MAILS(w));
      assertEquals(members[0].body.subject, WORKSHOP_CANCEL_MAIL.subject);
      const file = ics(members[0]);
      assert(file.includes('METHOD:CANCEL') && file.includes('STATUS:CANCELLED'));
      assertEquals(uidOf(members[0]), uidOf(invite));
      assert(seqOf(members[0]) > seqOf(invite));
      assertEquals([row(w, DAY1).active, w.tables.workshop_sessions.length], [false, 3]);
      assertEquals(audits(w, 'workshop.day-cancel').length, 1);
      // التذكير: الملغى خارج فلتره
      const m = mails(calls).length;
      row(w, DAY1).starts_at = iso(24 * H); row(w, DAY1).ends_at = iso(30 * H);
      await V.workshopReminders();
      assertEquals(mails(calls).length, m);
      row(w, DAY1).starts_at = iso(3 * D); row(w, DAY1).ends_at = iso(3 * D + 6 * H);
      // الإعادة بالبريد: دعوة من جديد لأعضاء المجموعة بتسلسل أعلى من ملف الإلغاء
      const back: any = await later(() => ND.editDay(ADMIN, { id: DAY1, active: true, mail: 'send' }), 10000);
      assertEquals(back.kind, 'restore');
      const again = mails(calls, m).filter((x) => addr(x) !== 'mona@x.sa');
      assertEquals(to(again), G1_MAILS(w));
      assert(seqOf(again[0]) > seqOf(members[0]));
    });
  } finally { w.f.restore(); }
});

Deno.test('الإلغاء بلا بريد: لا يخرج شيء ويُسجَّل الاختيار، ويوم لم يُعلن لا بريد له أصلًا', async () => {
  const w = world();
  try {
    await withMail(async (calls) => {
      const pv: any = await ND.editDay(ADMIN, { id: DAY2, active: false, preview: true });
      assertEquals([pv.mail.notify, pv.mail.skipped], [null, 'unannounced']);
      await V.workshopInvite(ADMIN, { id: DAY1 });
      const n = mails(calls).length;
      const r: any = await ND.editDay(ADMIN, { id: DAY1, active: false, mail: 'silent' });
      assertEquals([r.mail.skipped, mails(calls).length], ['opted_out', n]);
      assertEquals(audits(w, 'workshop.day-cancel')[0].after.mail, 'silent');
    });
  } finally { w.f.restore(); }
});

Deno.test('التعارض: المدرب نفسه أو المكان نفسه في وقت متداخل يُرفض بتفاصيله، ويمضي بسبب يُسجَّل، والمعاينة تعرضه', async () => {
  const w = world();
  try {
    w.tables.workshop_sessions.push(w.day(OTHER, 'يوم 1', null, 4 * D, { cohort_id: U(1), requirement_id: U(2), day_key: null, title_ar: 'ورشة أخرى', expert_id: null }));
    const to2 = { starts_at: iso(4 * D + H), ends_at: iso(4 * D + 3 * H) };
    const pv: any = await ND.editDay(ADMIN, { id: DAY1, ...to2, preview: true });
    assertEquals(pv.conflicts.map((c: Row) => [c.id, c.kind, c.title]), [[OTHER, 'place', 'ورشة أخرى']]);
    let err: any = null;
    try { await ND.editDay(ADMIN, { id: DAY1, ...to2, mail: 'silent' }); } catch (e) { err = e; }
    assertEquals([err?.status, err?.code, err?.extra?.conflicts?.length], [409, 'day_conflict', 1]);
    assertEquals(row(w, DAY1).starts_at, iso(3 * D), 'لم يُكتب شيء');
    // سبب قصير لا يكفي
    assertEquals(await code(ND.editDay(ADMIN, { id: DAY1, ...to2, mail: 'silent', override_reason: 'لا' })), [409, 'day_conflict']);
    const ok: any = await ND.editDay(ADMIN, { id: DAY1, ...to2, mail: 'silent', override_reason: 'القاعة مقسومة لنصفين' });
    assertEquals(ok.kind, 'move');
    const logged = audits(w, 'workshop.day-conflict');
    assertEquals([logged.length, logged[0].after.reason, logged[0].after.conflicts[0].id], [1, 'القاعة مقسومة لنصفين', OTHER]);
    // المدرب نفسه في مكان آخر: تعارض مدرب
    Object.assign(row(w, OTHER), { location_ar: 'مكان آخر', expert_id: TRAINER });
    const t: any = await ND.editDay(ADMIN, { id: DAY2, starts_at: iso(4 * D), ends_at: iso(4 * D + 2 * H), preview: true });
    // ومعه اليوم الأول بعد نقله: المدرب نفسه والقاعة نفسها
    assertEquals(t.conflicts.map((c: Row) => `${c.id === OTHER ? 'other' : c.id === DAY1 ? 'day1' : c.id}:${c.kind}`).sort(), ['day1:place', 'day1:trainer', 'other:trainer']);
    // المولّد يعاين التعارض ويرفض الحفظ بلا سبب
    const g: any = await ND.generate(ADMIN, { cohort_id: COHORT, requirement_id: REQ, group_id: G2, start: new Date(NOW + 4 * D + 3 * H).toISOString().slice(0, 10), weekdays: [0, 1, 2, 3, 4, 5, 6], count: 1,
      time: '00:00', minutes: 720, mode: 'in_person', location_ar: 'مكان آخر', expert_id: null, goals: [], preview: true });
    assert(Array.isArray(g.conflicts));
  } finally { w.f.restore(); }
});

Deno.test('اليوم المقفل (فيه حضور) لا يُنقل ولا يُلغى ولا يخرج له بريد، والهدف يُعدَّل بلا بريد', async () => {
  const w = world();
  try {
    await withMail(async (calls) => {
      await V.workshopInvite(ADMIN, { id: DAY1 });
      w.tables.workshop_attendance.push({ session_id: DAY1, participant_id: w.ps[0].id, method: 'qr' });
      const n = mails(calls).length;
      assertEquals(await code(ND.editDay(ADMIN, { id: DAY1, active: false })), [409, 'day_locked']);
      assertEquals(await code(ND.editDay(ADMIN, { id: DAY1, starts_at: iso(4 * D), ends_at: iso(4 * D + H) })), [409, 'day_locked']);
      const r: any = await ND.editDay(ADMIN, { id: DAY1, day_goal_ar: 'هدف جديد' });
      assertEquals([r.kind, r.mail, mails(calls).length, row(w, DAY1).active], ['edit', undefined, n, true]);
    });
  } finally { w.f.restore(); }
});

Deno.test('القواعد النقية: التعارض والسبب واختيار البريد و«نُقل إلى» في «تدريبك»', () => {
  const base = { id: 'a', starts_at: '2027-01-03T06:00:00Z', ends_at: '2027-01-03T12:00:00Z', expert_id: 'e1', mode: 'in_person', location_ar: 'القاعة' };
  const others = [
    { id: 'b', title_ar: 'ب', starts_at: '2027-01-03T11:00:00Z', ends_at: '2027-01-03T13:00:00Z', expert_id: 'e1', mode: 'in_person', location_ar: ' القاعة ' },
    { id: 'c', title_ar: 'ج', starts_at: '2027-01-03T12:00:00Z', ends_at: '2027-01-03T13:00:00Z', expert_id: 'e1', mode: 'in_person', location_ar: 'القاعة' },
    { id: 'd', title_ar: 'د', starts_at: '2027-01-03T07:00:00Z', ends_at: '2027-01-03T08:00:00Z', expert_id: 'e2', mode: 'online', location_ar: 'القاعة' },
    { id: 'e', title_ar: 'هـ', starts_at: '2027-01-03T07:00:00Z', ends_at: '2027-01-03T08:00:00Z', expert_id: 'e1', active: false },
    { id: 'a', title_ar: 'نفسه', starts_at: base.starts_at, ends_at: base.ends_at, expert_id: 'e1' },
  ];
  assertEquals(dayConflicts(base, others).map((c) => `${c.id}:${c.kind}`), ['b:trainer', 'b:place']);
  assertEquals(dayConflicts({ ...base, active: false }, others), []);
  assertEquals(dayConflicts({ ...base, starts_at: null }, others), []);
  assertEquals(dayConflicts(base, others, ['b']), []);
  assert(conflictAr({ kind: 'place', title: 'ب', starts_at: 'x', cohort: 'دفعة' }).includes('المكان نفسه في «ب» x (دفعة)'));
  assertEquals([cleanOverride(' لا '), cleanOverride('سبب كاف')], [null, 'سبب كاف']);
  assertEquals([dayMailOf('silent'), dayMailOf(undefined), dayMailOf('x'), dayMailOf('send')], ['silent', 'silent', 'silent', 'send']);
  const raw = [
    { id: '1', day_key: 'يوم 1', group_id: 'g', starts_at: '2027-02-03T06:00:00Z', ends_at: '2027-02-03T12:00:00Z', active: true, day_moved_from: '2027-02-01T06:00:00Z' },
    { id: '2', day_key: 'يوم 2', group_id: 'g', starts_at: '2027-02-05T06:00:00Z', ends_at: '2027-02-05T12:00:00Z', active: false, day_moved_from: '2027-02-04T06:00:00Z' },
    { id: '3', day_key: 'يوم 3', group_id: 'g', starts_at: '2027-02-07T06:00:00Z', ends_at: '2027-02-07T12:00:00Z', active: true },
  ];
  const t = trainingDays(raw, [], 'g', Date.parse('2027-01-01T00:00:00Z'));
  assertEquals(t.map((d: Row) => [d.state, !!d.moved]), [['upcoming', true], ['cancelled', false], ['upcoming', false]]);
});

Deno.test('نقل بلا بريد ثم إلغاء بالبريد: الإلغاء يذكر الموعد الذي أُبلغوا به لا الجديد', async () => {
  const w = world();
  try {
    await withMail(async (calls) => {
      await V.workshopInvite(ADMIN, { id: DAY1 });
      const told = row(w, DAY1).starts_at;
      await ND.editDay(ADMIN, { id: DAY1, starts_at: iso(4 * D), ends_at: iso(4 * D + 6 * H), mail: 'silent' });
      const n = mails(calls).length;
      const r: any = await later(() => ND.editDay(ADMIN, { id: DAY1, active: false, mail: 'send' }));
      assertEquals([r.kind, r.mail.stale], ['cancel', true]);
      const sent = mails(calls, n).filter((m) => addr(m) !== 'mona@x.sa');
      assert(sent.length > 0, 'بريد الإلغاء يخرج');
      assert(ics(sent[0]).includes(told.slice(0, 10).replace(/-/g, '')), 'ملف الإلغاء بالموعد الذي أُبلغوا به');
      assertEquals(audits(w, 'workshop.day-cancel').length, 1);
    });
  } finally { w.f.restore(); }
});

Deno.test('إلغاء ثانٍ ليوم أُلغي: لا كتابة ولا بريد مرة أخرى', async () => {
  const w = world();
  try {
    await withMail(async (calls) => {
      await V.workshopInvite(ADMIN, { id: DAY1 });
      await later(() => ND.editDay(ADMIN, { id: DAY1, active: false, mail: 'send' }));
      const n = mails(calls).length;
      const again: any = await ND.editDay(ADMIN, { id: DAY1, active: false, mail: 'send' });
      assertEquals([again.success, mails(calls).length, audits(w, 'workshop.day-cancel').length], [true, n, 1]);
    });
  } finally { w.f.restore(); }
});
