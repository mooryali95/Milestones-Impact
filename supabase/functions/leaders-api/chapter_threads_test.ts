// سلسلة ملاحظات الفصل (صفحة المبادرة، المرحلة 7، قرار المالك 2026-12-15): ملاحظة الفريق رسالة في السلسلة وfeedback_ar آخرها،
// والمشارك يرد على المفتوحة وحدها في فصله وحده، و«تمت» للفريق وحده، ولا بريد للفريق في حمولة المشارك، وقبل الترحيل الملاحظة الواحدة.
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
const { installFake, withNet, resendCalls } = await import('./_fake_db.ts');
const { CONFIG } = await import('./core.ts');
const A = await import('./admin.ts');
const N = await import('./chapter-notes.ts');
const V2 = await import('./advisor.ts');
const { cleanBody, collapseRace, fallbackThread, lastOpenStaff, openRootOf, reconcile, replyBlock, replyRate, threadsView, authorView, visibleThread, REPLY_BURST, REPLY_CAP } = await import('./chapter-threads.js');

const ADMIN = { email: 'admin@x.sa', role: 'super_admin', method: 'passkey' } as any;
const VIEWER = { email: 'v@x.sa', role: 'viewer', method: 'passkey' } as any;
const P1 = { id: 'p1', full_name: 'سارة', email: 'sara@x.sa', organization_id: null, is_demo: false, status: 'active' };
const P2 = { id: 'p2', full_name: 'هند', email: 'hind@x.sa', organization_id: null, is_demo: false, status: 'active' };
const CH = { id: 'm-raid', key: 'raid', title_ar: 'سجل المخاطر', capstone_sort: 5 };
const CARD = { id: 'm-card', key: 'initiative-charter', title_ar: 'بطاقة المبادرة', capstone_sort: 1 };
const world = (extra: Record<string, any[]> = {}) => ({
  audit_log: [] as any[], participants: [P1, P2], points_ledger: [] as any[], notifications: [] as any[], participant_notifications: [] as any[],
  learning_models: [CH, CARD], capstones: [] as any[], chapter_notes: [] as any[],
  model_submissions: [
    { id: 's1', participant_id: 'p1', model_id: 'm-raid', status: 'submitted', feedback_ar: null, learning_models: CH, participants: P1 },
    { id: 's2', participant_id: 'p1', model_id: 'm-card', status: 'submitted', learning_models: CARD, participants: P1 },
  ],
  ...extra,
});
const settle = () => new Promise((r) => setTimeout(r, 50));
const note = (b: string) => A.reviewSubmission(ADMIN, { id: 's1', status: 'reviewed', feedback: b, note_only: true });

Deno.test('النقي: النص والجذر المفتوح وسبب منع الرد وصفة الكاتب بلا بريد', () => {
  assertEquals(cleanBody('  ').error, 'empty');
  assertEquals(cleanBody('x'.repeat(2001)).error, 'tooLong');
  assertEquals(cleanBody(' رد ').body, 'رد');
  const root = { id: 'n1', participant_id: 'p1', parent_id: null, status: 'open' };
  assertEquals(replyBlock(root, 'p1', 'draft', ['submitted']), null);
  assertEquals(replyBlock(root, 'p2', 'draft', ['submitted']), 'notFound');
  assertEquals(replyBlock({ ...root, status: 'resolved' }, 'p1', null, []), 'closed');
  assertEquals(replyBlock(root, 'p1', 'submitted', ['submitted']), 'locked');
  assertEquals(replyBlock({ ...root, parent_id: 'x' }, 'p1', null, []), 'notFound');
  assertEquals(openRootOf([{ id: 'a', status: 'open', created_at: '1' }, { id: 'b', status: 'open', created_at: '2' }, { id: 'c', status: 'resolved', created_at: '3' }])?.id, 'b');
  const staff = { author_kind: 'staff', author_ref: 'mona@x.sa', author_as: 'expert' };
  assertEquals(authorView(staff, { viewer: 'participant' }).kind, 'expert');
  assertEquals(authorView({ ...staff, author_as: 'admin' }, { viewer: 'participant' }).label, 'فريق البرنامج');
  assert(!JSON.stringify(authorView(staff, { viewer: 'participant' })).includes('@'));
  const people = new Map([['mona@x.sa', { name: 'منى', kind: 'expert' }]]);
  assertEquals(authorView(staff, { viewer: 'staff', people, me: 'MONA@x.sa' }), { kind: 'expert', name: 'منى', label: 'منى', mine: true });
  const t = threadsView([
    { id: 'r', submission_id: 's1', parent_id: 'n', author_kind: 'participant', body: 'رد', created_at: '2' },
    { id: 'n', submission_id: 's1', parent_id: null, author_kind: 'staff', author_ref: 'a@x', author_as: 'admin', body: 'ملاحظة', status: 'open', created_at: '1' },
  ], { viewer: 'participant' }).get('s1')!;
  assertEquals([t.length, t[0].replies.length, t[0].replies[0].by.label], [1, 1, 'أنت']);
  assertEquals(fallbackThread({ feedback_ar: 'قديمة', reviewed_at: 'x' })[0].synthetic, true);
  assertEquals(fallbackThread({ feedback_ar: null }), []);
});

Deno.test('ملاحظة الفريق: جذر ثم رد على المفتوحة، وfeedback_ar آخرها، والنص نفسه لا يتكرر، والبريد القائم وحده', async () => {
  Object.assign(CONFIG, { resendKey: 're_test' });
  const f = installFake(world());
  try {
    await withNet(async (calls) => {
      await note('أضف مالكًا لكل خطر'); await settle();
      await note('أضف مالكًا لكل خطر'); await settle();
      await note('وحدد موعدًا'); await settle();
      const rows = f.tables.chapter_notes;
      assertEquals(rows.length, 2);
      assertEquals([rows[0].parent_id, rows[1].parent_id], [null, rows[0].id]);
      assertEquals([rows[0].author_as, rows[0].author_ref], ['admin', 'admin@x.sa']);
      assertEquals(f.tables.model_submissions[0].feedback_ar, 'وحدد موعدًا');
      // بريد «ملاحظة على نموذجك» القائم لكل ملاحظة كما كان، لا نوع جديد
      assert(resendCalls(calls).every((c: any) => JSON.stringify(c).includes('ملاحظة على نموذجك')));
      // البطاقة لا سلسلة لها
      await A.reviewSubmission(ADMIN, { id: 's2', status: 'reviewed', feedback: 'معتمدة' }); await settle();
      assertEquals(f.tables.chapter_notes.length, 2);
    });
  } finally { f.restore(); }
});

Deno.test('رد المشارك: على المفتوحة في فصله وحده، ولا بعد «تمت» ولا والوثيقة مقفلة، ولا بريد', async () => {
  Object.assign(CONFIG, { resendKey: 're_test' });
  const f = installFake(world());
  try {
    await withNet(async (calls) => {
      await note('ملاحظة'); await settle();
      const root = f.tables.chapter_notes[0];
      const before = resendCalls(calls).length;
      const r = await N.participantReply(P1, { note_id: root.id, body: 'أضفت المالكين' }); await settle();
      assert((r as any).success);
      const reply = f.tables.chapter_notes.at(-1) as any;
      assertEquals([reply.author_kind, reply.author_ref, reply.parent_id], ['participant', null, root.id]);
      assertEquals(resendCalls(calls).length, before);
      await assertRejects(() => N.participantReply(P2, { note_id: root.id, body: 'ليس لي' }), Error);
      await assertRejects(() => N.participantReply(P1, { note_id: reply.id, body: 'على رد' }), Error);
      await assertRejects(() => N.participantReply(P1, { note_id: root.id, body: '   ' }), Error);
      f.tables.capstones.push({ participant_id: 'p1', status: 'submitted' });
      await assertRejects(() => N.participantReply(P1, { note_id: root.id, body: 'مقفلة' }), Error);
      f.tables.capstones.length = 0;
      await N.setState('admin', 'admin@x.sa', { note_id: root.id, state: 'resolved' }, N.chapterGuard);
      assertEquals(root.status, 'resolved');
      await assertRejects(() => N.participantReply(P1, { note_id: root.id, body: 'بعد تمت' }), Error);
      await N.setState('admin', 'admin@x.sa', { note_id: root.id, state: 'open' }, N.chapterGuard);
      assertEquals([root.status, root.resolved_at], ['open', null]);
      assert(f.tables.audit_log.some((e: any) => e.action === 'chapter_note.participant_reply' && e.actor === null));
      // بلا مستشار ولا مشرف افتراضي: سطر «رد بلا مستلم» لكل رد، بمعرّف الرد ودون نصه
      const un = f.tables.audit_log.filter((e: any) => e.action === 'chapter_note.reply_unrouted');
      assertEquals(un.length, 1);
      assertEquals([un[0].actor_type, un[0].entity, un[0].entity_id], ['system', 'chapter_notes', reply.id]);
      assert(!JSON.stringify(un[0].after).includes('أضفت'));
      // حساب الاختبار وحساب العرض لا يكتبان سطر «رد بلا مستلم»، فلا يرفعان إنذارًا كاذبًا
      await N.participantReply({ ...P1, is_test: true }, { note_id: root.id, body: 'اختبار' }); await settle();
      await N.participantReply({ ...P1, is_demo: true }, { note_id: root.id, body: 'عرض' }); await settle();
      assertEquals(f.tables.audit_log.filter((e: any) => e.action === 'chapter_note.reply_unrouted').length, 1);
    });
  } finally { f.restore(); }
});

Deno.test('حمولة المشارك بلا بريد الفريق، و«عرض فقط» لا يغيّر الحالة، والخبير غير المستشار مرفوض', async () => {
  const f = installFake(world());
  try {
    await withNet(async () => {
      await note('ملاحظة'); await settle();
      const subs = [{ id: 's1', feedback_ar: 'ملاحظة' }];
      const t = await N.threadsFor(subs, { viewer: 'participant' });
      assert(t.ready);
      const json = JSON.stringify([...t.by.values()]);
      assert(!json.includes('@'), json);
      assert(!json.includes('author_ref'));
      const root = f.tables.chapter_notes[0];
      await assertRejects(async () => A.writer(VIEWER, (w: any, x: any) => N.setState('admin', w.email, x, N.chapterGuard), { note_id: root.id, state: 'resolved' }), Error);
      assertEquals(root.status, 'open');
      await assertRejects(() => V2.chapterNoteState({ id: 'other-expert', email: 'o@x.sa' }, { note_id: root.id, state: 'resolved' }), Error);
      assertEquals(root.status, 'open');
    });
  } finally { f.restore(); }
});

Deno.test('قبل الترحيل: القراءة من feedback_ar، وكتابة الملاحظة تمر، والرد و«تمت» 409', async () => {
  const missing = { code: '42P01', message: 'relation "leaders.chapter_notes" does not exist' };
  const f = installFake(world(), { fail: (t) => (t === 'chapter_notes' ? missing : null) });
  try {
    await withNet(async () => {
      await note('ملاحظة قديمة'); await settle();
      assertEquals(f.tables.model_submissions[0].feedback_ar, 'ملاحظة قديمة');
      const t = await N.threadsFor([{ id: 's1', feedback_ar: 'ملاحظة قديمة' }], { viewer: 'participant' });
      assertEquals([t.ready, t.by.get('s1')?.[0].body, t.by.get('s1')?.[0].synthetic], [false, 'ملاحظة قديمة', true]);
      const e1 = await assertRejects(() => N.participantReply(P1, { note_id: '00000000-0000-4000-8000-000000000001', body: 'رد' })) as any;
      assertEquals(e1.status, 409);
      assert(/غير متاح/.test(e1.message));
      const e2 = await assertRejects(() => N.setState('admin', 'a@x', { note_id: '00000000-0000-4000-8000-000000000001', state: 'resolved' }, N.chapterGuard)) as any;
      assert(/غير متاح/.test(e2.message));
    });
  } finally { f.restore(); }
});

Deno.test('النقي (مراجعة): سقف الفريق 4000، والتوفيق مع feedback_ar، والحذف، والحد، و«ينتظرك»، ومنع التكرار في المفتوحة وحدها', () => {
  assertEquals(cleanBody('x'.repeat(3000), 4000).body?.length, 3000);
  assertEquals(cleanBody('x'.repeat(4001), 4000).error, 'tooLong');
  const rows = [
    { id: 'n', submission_id: 's1', parent_id: null, author_kind: 'staff', author_ref: 'a@x', author_as: 'admin', body: 'قديمة', status: 'open', created_at: '1' },
    { id: 'r', submission_id: 's1', parent_id: 'n', author_kind: 'participant', body: 'رد', created_at: '2' },
  ];
  const t = threadsView(rows, { viewer: 'staff' }).get('s1')!;
  assertEquals(t[0].awaiting, true);
  // feedback_ar غير آخر رسالة من الفريق (كتبه مسار آخر أو تعذّرت كتابة الصف): يُلحق للعرض بصفة كاتبه، لا رد عليه
  const r = reconcile(t, rows, { feedback_ar: 'جديدة من محرر الكتاب', reviewed_at: '3' }, 'admin');
  assertEquals([r.length, r[1].synthetic, r[1].body, r[1].by.kind], [2, true, 'جديدة من محرر الكتاب', 'admin']);
  assertEquals(reconcile(t, rows, { feedback_ar: 'قديمة' }).length, 1);
  // حُذفت: لا يُعرض إلا ما رد عليه المشارك
  assertEquals(visibleThread(t, { feedback_ar: '' }).length, 1);
  assertEquals(visibleThread([{ ...t[0], replies: [] }], { feedback_ar: null }).length, 0);
  // حُذفت ثم كُتبت ملاحظة جديدة على الفصل: المحذوفة بلا رد لا تعود، والجديدة تُعرض، وما رد عليه المشارك يبقى
  const later = threadsView([
    { id: 'x', submission_id: 's2', parent_id: null, author_kind: 'staff', author_ref: 'a@x', author_as: 'admin', body: 'محذوفة', status: 'resolved', resolved_by: 'withdrawn:a@x', created_at: '1' },
    { id: 'y', submission_id: 's2', parent_id: null, author_kind: 'staff', author_ref: 'e@x', author_as: 'expert', body: 'جديدة', status: 'open', created_at: '5' },
    { id: 'z', submission_id: 's2', parent_id: null, author_kind: 'staff', author_ref: 'a@x', author_as: 'admin', body: 'تمت عادية', status: 'resolved', resolved_by: 'a@x', created_at: '3' },
  ], { viewer: 'participant' }).get('s2')!;
  assertEquals(visibleThread(later, { feedback_ar: 'جديدة' }).map((x: any) => x.body), ['تمت عادية', 'جديدة']);
  assertEquals(visibleThread([{ ...later[0], replies: [{ by: { kind: 'participant' } }] }], { feedback_ar: 'جديدة' }).length, 1);
  // الحد
  const now = Date.parse('2026-12-15T10:00:00Z');
  const recent = Array.from({ length: REPLY_BURST }, () => ({ created_at: '2026-12-15T09:58:00Z' }));
  assertEquals(replyRate(recent, now), 'rateLimited');
  assertEquals(replyRate(recent.map(() => ({ created_at: '2026-12-15T09:00:00Z' })), now), null);
  assertEquals(replyRate(Array.from({ length: REPLY_CAP }, () => ({ created_at: '2026-12-01' })), now), 'rateLimited');
  // آخر رسالة للفريق في المفتوحة وحدها
  assertEquals(lastOpenStaff([{ ...rows[0], status: 'resolved' }]), null);
  assertEquals(lastOpenStaff(rows)?.id, 'n');
});

Deno.test('المراجعة: ملاحظة طويلة كاملة، والنص نفسه بعد «تمت» ملاحظة جديدة، والحذف يُغلق ويُخفي، والحد 429', async () => {
  Object.assign(CONFIG, { resendKey: 're_test' });
  const f = installFake(world());
  try {
    await withNet(async () => {
      const long = 'ط'.repeat(3000);
      await note(long); await settle();
      assertEquals(f.tables.chapter_notes[0].body.length, 3000);
      const root = f.tables.chapter_notes[0];
      await N.setState('admin', 'admin@x.sa', { note_id: root.id, state: 'resolved' }, N.chapterGuard);
      await note(long); await settle();
      assertEquals(f.tables.chapter_notes.length, 2);
      const root2 = f.tables.chapter_notes[1];
      assertEquals([root2.parent_id, root2.status], [null, 'open']);
      // الحذف (feedback فارغ) يُغلق المفتوحة بسجل، والسلسلة بلا رد لا تُعرض
      await note(''); await settle();
      assertEquals(root2.status, 'resolved');
      assert(f.tables.audit_log.some((e: any) => e.action === 'chapter_note.withdraw'));
      const t = await N.threadsFor([{ id: 's1', feedback_ar: null }], { viewer: 'participant' });
      assertEquals(t.by.get('s1'), undefined);
      // الحد: خمسة ردود متتالية ثم 429
      await note('ملاحظة'); await settle();
      const open: any = f.tables.chapter_notes.find((x: any) => !x.parent_id && x.status === 'open');
      for (let i = 0; i < 5; i++) await N.participantReply(P1, { note_id: open.id, body: `رد ${i}` });
      const e = await assertRejects(() => N.participantReply(P1, { note_id: open.id, body: 'سادس' })) as any;
      assertEquals(e.status, 429);
      // feedback_ar يكتبه مسار آخر: يظهر في السلسلة ولا يضيع
      f.tables.model_submissions[0].feedback_ar = 'من محرر الكتاب';
      const t2 = await N.threadsFor([f.tables.model_submissions[0]], { viewer: 'participant' });
      assertEquals(t2.by.get('s1')!.at(-1).body, 'من محرر الكتاب');
    });
  } finally { f.restore(); }
});

Deno.test('حفظان متزامنان لرسالة الفريق: النص المكرر يُحذف، والجذر الثاني بنص آخر يصير ردًا على الأقدم، والسابق يبقى', () => {
  const a = { id: 'a', parent_id: null, author_kind: 'staff', body: 'راجع الأهداف', status: 'open', created_at: '2026-12-17T10:00:00.000Z' };
  // نقرتان: جذران بالنص نفسه
  const b = { ...a, id: 'b', created_at: '2026-12-17T10:00:00.050Z' };
  assertEquals(collapseRace([a, b], b), { drop: true });
  assertEquals(collapseRace([a, b], a), null);
  // مدير ومستشار معًا بنصين مختلفين: الثاني ردٌّ على الأول
  const c = { ...b, id: 'c', body: 'وأضف مؤشرًا' };
  assertEquals(collapseRace([a, c], c), { reparent: 'a' });
  // رد مكرر على جذر قائم
  const r1 = { id: 'r1', parent_id: 'a', author_kind: 'staff', body: 'تذكير', status: 'open', created_at: '2026-12-17T11:00:00Z' };
  const r2 = { ...r1, id: 'r2' };
  assertEquals(collapseRace([a, r1, r2], r2), { drop: true });
  // وقت واحد: المعرّف الأصغر يبقى
  assertEquals(collapseRace([a, r1, r2], r1), null);
  // جذر جديد بعد «تمت» لا يُطوى في المغلق
  assertEquals(collapseRace([{ ...a, status: 'resolved' }, b], b), null);
  // تكرار مشروع غير متجاور بعد مدة: «أحسنت» ثم رد المشارك ثم رسالة أخرى ثم «أحسنت» مجددًا يُسلَّم
  const g1 = { id: 'g1', parent_id: 'a', author_kind: 'staff', body: 'أحسنت', status: 'open', created_at: '2026-12-17T12:00:00Z' };
  const pr = { id: 'pr', parent_id: 'a', author_kind: 'participant', body: 'شكرًا', status: 'open', created_at: '2026-12-17T12:05:00Z' };
  const o = { id: 'o', parent_id: 'a', author_kind: 'staff', body: 'وأضف مؤشرًا', status: 'open', created_at: '2026-12-17T12:10:00Z' };
  const g2 = { ...g1, id: 'g2', created_at: '2026-12-17T12:20:00.000Z' };
  assertEquals(collapseRace([a, g1, pr, o, g2], g2), null);
  // والنقرة المزدوجة الحقيقية لها نفسها تُطوى
  const g3 = { ...g2, id: 'g3', created_at: '2026-12-17T12:20:00.300Z' };
  assertEquals(collapseRace([a, g1, pr, o, g2, g3], g3), { drop: true });
});

Deno.test('ملاحظة الفريق بنقرتين متزامنتين: الثانية تُحذف، وتعذّر الحذف العابر يُعاد فلا تبقى نسختان', async () => {
  const older = new Date(Date.now() - 1000).toISOString();
  let deletes = 0;
  let sneaked = false;
  const tables = world();
  const f = installFake(tables, {
    fail: (t, op) => {
      // النقرة الأخرى كتبت النص نفسه قبلنا بعد قراءتنا الأولى
      if (t === 'chapter_notes' && op.kind === 'insert' && !sneaked) {
        sneaked = true;
        tables.chapter_notes.push({ id: 'other', participant_id: 'p1', submission_id: 's1', parent_id: null, author_kind: 'staff', author_ref: 'admin@x.sa', author_as: 'admin', body: 'أضف مالكًا', status: 'open', created_at: older });
      }
      if (t === 'chapter_notes' && op.kind === 'delete' && (deletes += 1) === 1) return { message: 'transient' };
      return null;
    },
  });
  const err = console.error;
  console.error = () => {};
  try {
    const r = await N.staffMessage('s1', 'p1', 'admin@x.sa', 'admin', 'أضف مالكًا');
    assertEquals(r, false);
    assertEquals(deletes, 2);
    assertEquals(f.tables.chapter_notes.map((x: any) => x.id), ['other']);
  } finally { console.error = err; f.restore(); }
});
