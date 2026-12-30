// قرار الإدارة على درجة وثيقة (قرار المالك 2026-12-29): التظلّم والرأي الثاني يظهران في صندوق الإدارة وقائمة المبادرات وصفحتها من
// قاعدة واحدة، ومن أعطى الدرجة لا يحسم التظلّم منها، والوثيقة تُعتمد فور الحسم، والتقييم الختامي لا يُرفع ولا يُعتمد قبله
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake, withNet } from './_fake_db.ts';
import { Fail, hash, publicDb } from './core.ts';
const X = await import('./capstone.ts');
const A = await import('./admin.ts');
const IL = await import('./initiative-list.ts');
const F = await import('./final.ts');
const { invalidateListCache } = await import('./list-cache.ts');
const G = await import('./grade-wait.js');
const { RUBRIC } = await import('./capstone.js');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const P = U(971001), C = U(971010), PR = U(971030), E2 = U(971041);
const DAY = 864e5;
const iso = (ms: number) => new Date(Date.now() + ms).toISOString();
const day = (ms: number) => iso(ms).slice(0, 10);
const ALL = (n: number) => Object.fromEntries(RUBRIC.map((r: Row) => [r.key, n]));
const SCORER = 'scorer@example.sa', OTHER = 'other@example.sa';
const who = (email: string) => ({ email, role: 'admin' }) as any;
const REASON = 'معيار القيمة: المؤشرات بخط أساس ومصدر في الفصل الثالث';
const WHY = 'راجعنا الأدلة والدرجة تعكسها بوضوح';

function world(o: { review?: Row; cap?: Row; admins?: Row[] | null; second?: Row[]; final?: Row[]; fail?: (t: string) => boolean } = {}) {
  const tables: Record<string, Row[]> = {
    participants: [{ id: P, full_name: 'قائد التجربة', email: 'p1@example.sa', is_demo: false, is_test: false, status: 'active', organization_id: null }],
    capstones: [{ id: P, participant_id: P, status: 'accepted', revisions: 0, submitted_at: iso(-20 * DAY), reviewed_at: iso(-12 * DAY), reviewed_by: SCORER, score: 75, scores: ALL(3), notes: {}, sponsor_status: null,
      doc_options: { review: { appeal: { status: 'open', reason: REASON, at: iso(-9 * DAY) }, ...(o.review || {}) } }, ...(o.cap || {}) }],
    cohorts: [{ id: C, name: 'الدفعة', is_default: false, organization_id: null, starts_on: '2026-01-01', ends_on: null, advisor_expert_id: null, program_id: PR, delivery: { pass: { formula: 2 } } }],
    enrollments: [{ participant_id: P, cohort_id: C, status: 'active', created_at: iso(-90 * DAY) }],
    programs: [{ id: PR, name: 'برنامج القادة', is_default: true, capstone_settings: { second_opinion: true, doc_threshold: 60 }, final_eval: null }],
    capstone_second_opinions: o.second || [], final_evaluations: o.final || [],
    cohort_group_members: [], cohort_groups: [], app_settings: [], model_submissions: [], learning_models: [], audit_log: [], mail_events: [], mail_queue: [], participant_emails: [], points_ledger: [],
    participant_notifications: [], participant_mail_prefs: [], capstone_versions: [], capstone_assessments: [], capstone_change_requests: [], capstone_ai_evals: [], capstone_ai_eval_items: [], experts: [], placements: ['milestone', 'impact', 'leadership'].map((dimension) => ({ participant_id: P, dimension, level: 'intermediate', approved_at: iso(-60 * DAY) })), assessments: [],
    certificates: [], certificate_decision_log: [], consent_events: [],
  };
  const fake = installFake(tables, { fail: (x) => (o.fail?.(x) ? { message: 'down' } : null), embed: (t, r, all) => (t === 'capstones' ? { participants: all.participants.find((x) => x.id === r.participant_id) || null } : null) });
  const saved = (publicDb as any).from;
  const admins = o.admins === undefined ? [{ email: SCORER, role_id: 'admin', is_active: true }, { email: OTHER, role_id: 'super_admin', is_active: true }] : o.admins;
  (publicDb as any).from = (t: string) => {
    let rows: Row[] | null = t === 'admin_users' ? admins : [];
    const q: any = { select: () => q, eq: (c: string, v: unknown) => { rows = rows && rows.filter((r) => r[c] === v); return q; }, in: (c: string, v: unknown[]) => { rows = rows && rows.filter((r) => v.includes(r[c])); return q; }, limit: () => q,
      then: (ok: any, bad: any) => Promise.resolve(rows ? { data: rows, error: null } : { data: null, error: { message: 'down' } }).then(ok, bad) };
    return q;
  };
  invalidateListCache();
  return { t: tables, restore: () => { (publicDb as any).from = saved; fake.restore?.(); } };
}
const run = async (o: Parameters<typeof world>[0], fn: (t: Record<string, Row[]>) => Promise<void>) => {
  const w = world(o), e = console.error; console.error = () => {};
  try { await fn(w.t); } finally { console.error = e; w.restore(); }
};
const pending = { status: 'pending', triggers: ['borderline'], at: iso(-6 * DAY) };
const box = async () => (await A.inbox() as any);
const kinds = (b: any) => b.items.filter((x: Row) => x.kind.startsWith('capstone_')).map((x: Row) => x.kind);

Deno.test('gradeWait: التظلّم أولًا، والرأي الثاني ما لم يكن عند خبيره، ولا شيء لغيرهما', () => {
  const cap = (review: Row, status = 'accepted') => ({ status, doc_options: { review } });
  const today = '2026-12-29';
  const ap = { appeal: { status: 'open', at: 'A' } }, sec = { second: { status: 'pending', at: 'S' } };
  assertEquals(G.gradeWait(cap({ ...ap, ...sec }), null, today), { kind: 'appeal', at: 'A' });
  assertEquals(G.gradeWait(cap(ap, 'approved'), null, today)?.kind, 'appeal', 'المعتمدة قد تحمل تظلّمًا');
  assertEquals(G.gradeWait(cap(ap, 'returned'), null, today), null);
  assertEquals(G.gradeWait(cap(sec), null, today), { kind: 'second', at: 'S', why: 'new' });
  assertEquals(G.gradeWait(cap(sec), { status: 'open', due_date: '2026-12-29' }, today), null, 'يوم موعده ما زال عنده');
  assertEquals(G.gradeWait(cap(sec), { status: 'open', due_date: '2026-12-28' }, today)?.why, 'overdue');
  assertEquals(G.gradeWait(cap(sec), { status: 'submitted', submitted_at: 'V' }, today), { kind: 'second', at: 'V', why: 'arrived' });
  assertEquals(G.gradeWait(cap({ appeal: { status: 'upheld' }, second: { status: 'decided' } }), null, today), null);
  assertEquals(G.gradeWait(null), null);
  assert(G.GRADE_SLA_DAYS < G.APPEAL_REPLY_DAYS, 'يُنبَّه الفريق قبل أن يتأخر على المشارك');
});

Deno.test('gradeAuthors: من قيّم ومن عدّل في الرأي الثاني، بلا حالة أحرف ولا بادئة صفة', () => {
  const cap = { reviewed_by: 'expert:Scorer@Example.sa', doc_options: { review: { second: { outcome: 'adjust', decided_by: OTHER } } } };
  assertEquals(G.gradeAuthors(cap), [SCORER, OTHER]);
  assertEquals(G.isGradeAuthor(cap, 'SCORER@example.sa'), true);
  assertEquals(G.gradeAuthors({ reviewed_by: SCORER, doc_options: { review: { second: { outcome: 'keep', decided_by: OTHER } } } }), [SCORER], 'من ثبّت لم يعطِ درجة');
  assertEquals(G.isGradeAuthor({}, ''), false);
});

Deno.test('الصندوق: بند التظلّم يفتح موضع القرار، ومتأخر بعد مهلته، ولا بند ثانٍ للرأي الثاني معه', async () => {
  await run({ review: { second: pending } }, async () => {
    const b = await box();
    assertEquals(kinds(b), ['capstone_appeal']);
    const it = b.items.find((x: Row) => x.kind === 'capstone_appeal');
    assertEquals([it.id, it.title, it.late], [P, 'قائد التجربة', true]);
    assertEquals(it.to, { tab: 'capstones', id: P, query: 'at=grade' });
    assert(!JSON.stringify(it).includes(REASON), 'سبب المشارك لا يخرج من صفحته');
  });
});

Deno.test('الصندوق: الرأي الثاني ينتظر الإدارة حين يصل أو يتجاوز موعده أو لم يُسند، لا وهو عند خبيره', async () => {
  const only = { appeal: undefined, second: pending };
  const req = (x: Row) => [{ id: U(971099), participant_id: P, expert_id: E2, status: 'open', due_date: day(5 * DAY), submitted_at: null, created_at: iso(-DAY), ...x }];
  await run({ review: only }, async () => assertEquals((await box()).items.find((x: Row) => x.kind === 'capstone_second')?.sub, G.SECOND_WHY_AR.new));
  await run({ review: only, second: req({}) }, async () => assertEquals(kinds(await box()), []));
  await run({ review: only, second: req({ due_date: day(-3 * DAY) }) }, async () => assertEquals((await box()).items.find((x: Row) => x.kind === 'capstone_second')?.sub, G.SECOND_WHY_AR.overdue));
  await run({ review: only, second: req({ status: 'submitted', submitted_at: iso(-DAY) }) }, async () => {
    const it = (await box()).items.find((x: Row) => x.kind === 'capstone_second');
    assertEquals([it?.sub, it?.late], [G.SECOND_WHY_AR.arrived, false], 'تُحسب مهلته من وصول الرأي لا من القبول');
  });
});

Deno.test('قائمة المبادرات: التظلّم «تنتظرك» بعلمه ومهلته، ولا يصل الخبير منه شيء', async () => {
  await run({}, async (t) => {
    t.experts.push({ id: E2, full_name: 'منى', email: 'mona@example.sa', status: 'active', roles: ['advisor'] });
    t.cohorts[0].advisor_expert_id = E2;
    const r: any = await IL.listInitiatives({ kind: 'admin' } as any, { page: 1, per: 25, view: 'appeal' });
    assertEquals(r.rows.map((x: Row) => [x.participant_id, x.grade_wait, x.turn, x.waiting.over, x.waiting.party]), [[P, 'appeal', 'mine', true, 'team']]);
    assertEquals(r.counts.flags.appeal, 1);
    const x: any = await IL.listInitiatives({ kind: 'xp', expertId: E2 } as any, { page: 1, per: 25 });
    assertEquals(x.rows.map((y: Row) => y.participant_id), [P]);
    assert(!JSON.stringify(x).includes('grade_wait'));
  });
});

Deno.test('صفحة المبادرة: تقول من ينتظر ومتى، وهل الناظر من أعطى الدرجة', async () => {
  await run({}, async () => {
    const g: any = await withNet(() => X.adminGet({ participant_id: P }, who(SCORER)));
    assertEquals([g.grade_wait.kind, g.grade_same, g.grade_wait.waiting.over], ['appeal', { state: 'blocked', part: 'grade' }, true]);
    assertEquals((await withNet(() => X.adminGet({ participant_id: P }, who(OTHER))) as any).grade_same, null);
  });
  await run({ review: { appeal: { status: 'upheld' } } }, async () => assertEquals((await withNet(() => X.adminGet({ participant_id: P }, who(OTHER))) as any).grade_wait, null));
});

Deno.test('من أعطى الدرجة لا يحسم التظلّم وغيره موجود، لا من بابه ولا من باب الرأي الثاني', async () => {
  await run({ review: { second: pending } }, async (t) => {
    for (const confirm_same of [undefined, true]) {
      const e: any = await assertRejects(() => withNet(() => X.adminAppeal(who('Scorer@example.sa'), { participant_id: P, decision: 'uphold', note: WHY, confirm_same })), Fail);
      assertEquals([e.status, e.code], [409, 'same_person']);
    }
    const s: any = await assertRejects(() => withNet(() => X.adminSecondDecide(who(SCORER), { participant_id: P, decision: 'keep', note: WHY })), Fail);
    assertEquals(s.code, 'same_person');
    assertEquals(t.capstones[0].doc_options.review.appeal.status, 'open');
  });
});

Deno.test('لا مدير غيره: يحسم بعد تأكيد صريح، ويُسجَّل أنه من قيّم وحسم', async () => {
  // الموقوف ودور القراءة لا يُعدّان مديرًا آخر
  const admins = [{ email: SCORER, role_id: 'admin', is_active: true }, { email: OTHER, role_id: 'admin', is_active: false }, { email: 'view@example.sa', role_id: 'viewer', is_active: true }];
  await run({ admins }, async (t) => {
    const e: any = await assertRejects(() => withNet(() => X.adminAppeal(who(SCORER), { participant_id: P, decision: 'uphold', note: WHY })), Fail);
    assertEquals([e.status, e.code], [409, 'same_person_confirm']);
    await withNet(() => X.adminAppeal(who(SCORER), { participant_id: P, decision: 'uphold', note: WHY, confirm_same: true }));
    assertEquals([t.capstones[0].doc_options.review.appeal.status, t.capstones[0].doc_options.review.appeal.same_person], ['upheld', true]);
    assertEquals(t.audit_log.find((x) => x.action === 'capstone.appeal-decide')?.after?.same_person, true);
  });
});

Deno.test('تعذّر قراءة حسابات الإدارة يوقف القرار ولا يجيزه', async () => {
  await run({ admins: null }, async (t) => {
    const e: any = await assertRejects(() => withNet(() => X.adminAppeal(who(SCORER), { participant_id: P, decision: 'uphold', note: WHY, confirm_same: true })), Fail);
    assertEquals([e.status, e.code], [503, 'same_person_check']);
    assertEquals(t.capstones[0].doc_options.review.appeal.status, 'open');
  });
});

Deno.test('بعد الحسم: تُعتمد الوثيقة فورًا بلا رأي ثانٍ معلّق، وتبقى إن بقي سبب آخر', async () => {
  await run({}, async (t) => {
    await withNet(() => X.adminAppeal(who(OTHER), { participant_id: P, decision: 'uphold', note: WHY }));
    assertEquals([t.capstones[0].status, t.capstones[0].score], ['approved', 75]);
    assertEquals(t.capstones[0].doc_options.review.appeal.same_person, undefined);
    assertEquals(kinds(await box()), []);
  });
  // دون العتبة وحق إعادة التقديم قائم: تبقى
  await run({ cap: { score: 50, scores: ALL(2), reviewed_at: iso(-3 * DAY) } }, async (t) => {
    await withNet(() => X.adminAppeal(who(OTHER), { participant_id: P, decision: 'uphold', note: WHY }));
    assertEquals([t.capstones[0].status, t.capstones[0].doc_options.review.appeal.status], ['accepted', 'upheld']);
  });
});

Deno.test('التقييم الختامي: لا يُرفع ولا يُعتمد والتظلّم مفتوح، ويُعاد ويُحفظ، والخبير لا يُخبَر بالتظلّم', async () => {
  await run({}, async () => {
    const e: any = await assertRejects(() => withNet(() => F.save(who(OTHER), { participant_id: P, adjust: {}, submit: true })), Fail);
    assertEquals([e.status, e.code], [409, 'doc_hold']);
    assert(e.message.includes('تظلّم'));
    const x: any = await assertRejects(() => withNet(() => F.save({ email: 'x@example.sa', actor: 'system' } as any, { participant_id: P, adjust: {}, submit: true })), Fail);
    assert(x.code === 'doc_hold' && !x.message.includes('تظلّم'));
    assertEquals((await withNet(() => F.save(who(OTHER), { participant_id: P, adjust: {} })) as any).status, 'draft');
    assertEquals((await withNet(() => F.get({ participant_id: P }, who(OTHER))) as any).doc_hold, G.docHoldAr({ status: 'accepted', doc_options: { review: { appeal: { status: 'open' } } } }));
  });
  const rec = { participant_id: P, program_id: PR, adjust: {}, score: 75, decision: 'pass', status: 'pending', votes: [], submitted_by: 'e1@example.sa', submitted_at: iso(-DAY), updated_at: iso(-DAY), snapshot: { decision: 'pass', score: 75, config_version: 1, large_adjust: false } };
  await run({ final: [rec] }, async (t) => {
    const e: any = await assertRejects(() => withNet(() => F.vote(who(OTHER), { participant_id: P, vote: 'approve' })), Fail);
    assertEquals(e.code, 'doc_hold');
    await withNet(() => F.vote(who(OTHER), { participant_id: P, vote: 'return', note: 'يُعاد حتى يُحسم التظلّم' }));
    assertEquals(t.final_evaluations[0].status, 'returned');
  });
});

Deno.test('gradeAuthors: ما سبق آخر تقييم لا يُحسب، ومن غيّر الدرجة مع التحديث يُحسب', () => {
  const at = '2026-12-10T00:00:00Z';
  const cap = (review: Row) => ({ reviewed_by: SCORER, reviewed_at: at, doc_options: { review } });
  assertEquals(G.gradeAuthors(cap({ second: { outcome: 'adjust', decided_by: OTHER, decided_at: '2026-12-01T00:00:00Z' } })), [SCORER], 'عدّل درجة نسخة سابقة');
  assertEquals(G.gradeAuthors(cap({ second: { outcome: 'adjust', decided_by: OTHER, decided_at: '2026-12-12T00:00:00Z' } })), [SCORER, OTHER]);
  assertEquals(G.gradeAuthors(cap({ regraded: { by: OTHER, at: '2026-12-12T00:00:00Z' } })), [SCORER, OTHER]);
  assertEquals(G.gradeAuthors(cap({ regraded: { by: OTHER, at: '2026-12-01T00:00:00Z' } })), [SCORER]);
});

Deno.test('تحديث الوثيقة المعتمدة لا يغيّر درجة متظلَّمًا منها بيد من أعطاها ولا بيد خبير', async () => {
  const cap = { status: 'approved', approved_at: iso(-8 * DAY), snapshot: { meta: { version: 1 } }, pending_update: { sent_at: iso(-DAY), reason: 'سبب التحديث', base: {} } };
  const body = { participant_id: P, decision: 'accept', regrade: true, scores: ALL(4), reason: 'سبب القرار مكتوب بطوله' };
  await run({ cap }, async (t) => {
    const e: any = await assertRejects(() => withNet(() => X.coreUpdateDecide(who(SCORER), body)), Fail);
    assertEquals([e.status, e.code], [409, 'same_person']);
    const x: any = await assertRejects(() => withNet(() => X.coreUpdateDecide({ email: 'x@example.sa' }, body, 'advisor')), Fail);
    assert(x.code === 'doc_hold' && !x.message.includes('تظلّم'));
    assertEquals([t.capstones[0].score, !!t.capstones[0].pending_update], [75, true]);
    // ومدير غيره يعيد تقييمها، ثم يحسم التظلّم نفسه بلا مانع
    await withNet(() => X.coreUpdateDecide(who(OTHER), body));
    assertEquals([t.capstones[0].score, t.capstones[0].doc_options.review.regraded], [100, undefined]);
    await withNet(() => X.adminAppeal(who(OTHER), { participant_id: P, decision: 'uphold', note: WHY }));
    assertEquals(t.capstones[0].doc_options.review.appeal.status, 'upheld');
  });
  // بلا تظلّم: صاحب الدرجة الجديدة يُعرف بها، فلا يحسم ما يأتي منها
  await run({ cap, review: { appeal: undefined } }, async (t) => {
    await withNet(() => X.coreUpdateDecide(who(OTHER), body));
    assertEquals(t.capstones[0].doc_options.review.regraded.by, OTHER);
    assertEquals(G.isGradeAuthor(t.capstones[0], OTHER), true);
  });
});

Deno.test('تعذّر قراءة ما يُبنى عليه الاعتماد بعد الحسم: القرار محفوظ والوثيقة لا تُعتمد بالظن', async () => {
  // الختامي، والأرشيف الذي يُسقط ختاميًا قديمًا، والإلحاق والدفعة (صيغة الاجتياز)، والبرنامج (الإعداد)
  const old = [{ participant_id: P, program_id: PR, status: 'approved', decided_at: iso(-60 * DAY), adjust: {}, votes: [] }];
  for (const x of ['final_evaluations', 'capstone_resets', 'enrollments', 'cohorts', 'programs']) {
    let on = false;
    await run({ fail: (t) => on && t === x, ...(x === 'capstone_resets' ? { final: old } : {}) }, async (t) => {
      // تُقرأ الصفحة بعد القرار: التعذّر يبدأ مع أول كتابة له
      const real = t.audit_log.push.bind(t.audit_log);
      t.audit_log.push = (...r: Row[]) => { if (r.some((y) => y.action === 'capstone.appeal-decide')) on = true; return real(...r); };
      await withNet(() => X.adminAppeal(who(OTHER), { participant_id: P, decision: 'uphold', note: WHY })).catch(() => null);
      assert(on, x);
      assertEquals([t.capstones[0].status, t.capstones[0].doc_options.review.appeal.status], ['accepted', 'upheld'], x);
    });
  }
});

Deno.test('الراعي لا يعيد ولا يؤيد وثيقة درجتها متظلَّم منها، ولا يُخبَر بالسبب، ودعوته باقية. ولا تُعتمد دون تأييده قبل الحسم', async () => {
  const t0 = 'sponsor-token-of-the-appeal-test-01';
  await run({ cap: { sponsor_status: 'pending', sponsor_email: 'sp@example.sa', sponsor_sent_at: iso(-DAY), sponsor_token_hash: await hash(t0) } }, async (t) => {
    for (const decision of ['decline', 'endorse']) {
      const e: any = await assertRejects(() => withNet(() => X.sponsorSubmit({ t: t0, decision, note: 'أضف مصدر التمويل' })), Fail);
      assert(e.code === 'held' && !/تظلّ?م/.test(e.message));
    }
    for (const waive of [undefined, 'الراعي في إجازة طويلة']) {
      const e: any = await assertRejects(() => withNet(() => X.adminSponsor(who(OTHER), { participant_id: P, waive })), Fail);
      assertEquals([e.status, e.code], [409, 'appeal_open']);
    }
    assertEquals([t.capstones[0].status, t.capstones[0].sponsor_status], ['accepted', 'pending']);
  });
});

Deno.test('معتمدة قبل حسم تظلّمها: يُعاد تقييمها، فتتغيّر الدرجة وحدها ويبقى المحتوى المعتمد وبصمته', async () => {
  const issued = { fingerprint: 'AAAA-BBBB-CCCC-DDDD', sections: [{ key: 's', fields: [] }] };
  const snapshot = { meta: { status: 'approved', version: 2 }, sections: [{ key: 's', title: 'الفصل', fields: [] }], issued, review: { score: 75, scores: ALL(3), notes: {}, note: 'ملاحظة المراجع', priority: null } };
  const at = iso(-8 * DAY);
  await run({ cap: { status: 'approved', approved_at: at, updated_at: at, snapshot } }, async (t) => {
    await withNet(() => X.adminAppeal(who(OTHER), { participant_id: P, decision: 'rescore', scores: ALL(4), note: WHY }));
    const c = t.capstones[0];
    assertEquals([c.status, c.approved_at, c.score, c.doc_options.review.appeal.status, c.doc_options.review.appeal.previous_score], ['approved', at, 100, 'rescored', 75]);
    assertEquals([c.snapshot.review.score, c.snapshot.review.note, c.snapshot.rubric.length], [100, 'ملاحظة المراجع', RUBRIC.length]);
    assertEquals([c.snapshot.issued, c.snapshot.sections, c.snapshot.meta], [issued, snapshot.sections, snapshot.meta]);
    assertEquals(t.capstone_versions.length, 0);
  });
});

// ── الرأي الثاني بالقاعدتين نفسيهما (قرار المالك 2026-12-30) ──
const SECOND = { review: { appeal: undefined, second: pending } };
const OPINER = 'opiner@example.sa', EX = U(971050), OP = U(971060), RQ = U(971070);
const THREE = [{ email: SCORER, role_id: 'admin', is_active: true }, { email: OPINER, role_id: 'admin', is_active: true }, { email: OTHER, role_id: 'super_admin', is_active: true }];
const request = (o: Row = {}) => ({ id: RQ, participant_id: P, expert_id: EX, opinion_id: OP, status: 'submitted', submitted_at: iso(-DAY), due_date: day(DAY), created_at: iso(-3 * DAY), triggers: ['borderline'], ...o });
const written = (t: Record<string, Row[]>) => {
  t.experts.push({ id: EX, full_name: 'الخبير الثاني', email: OPINER, status: 'active', roles: [] });
  t.capstone_assessments.push({ id: OP, participant_id: P, kind: 'second', decision: 'opinion', scores: ALL(2), notes: {}, author: OPINER, created_at: iso(-DAY) });
};
const decide = (email: string, b: Row = {}) => withNet(() => X.adminSecondDecide(who(email), { participant_id: P, decision: 'keep', note: WHY, ...b }));
const refused = async (fn: () => Promise<unknown>) => { const e: any = await assertRejects(fn, Fail); return [e.status, e.code, e.message]; };

Deno.test('الرأي الثاني: لا يحسمه من أعطى الدرجة ولا من كتبه وغيرهما موجود، ويحسمه غيرهما', async () => {
  await run({ ...SECOND, admins: THREE, second: [request()] }, async (t) => {
    written(t);
    for (const confirm_same of [undefined, true]) {
      assertEquals(await refused(() => decide('Scorer@example.sa', { confirm_same })), [409, 'same_person', G.sameDeciderAr('second', 'grade').blocked]);
      assertEquals(await refused(() => decide(OPINER, { confirm_same })), [409, 'same_person', G.sameDeciderAr('second', 'opinion').blocked]);
    }
    assertEquals(t.capstones[0].doc_options.review.second.status, 'pending');
    const page = async (e: string) => (await withNet(() => X.adminGet({ participant_id: P }, who(e))) as any).grade_same;
    assertEquals([await page(SCORER), await page(OPINER), await page(OTHER)], [{ state: 'blocked', part: 'grade' }, { state: 'blocked', part: 'opinion' }, null]);
    await decide(OTHER);
    assertEquals([t.capstones[0].doc_options.review.second.status, t.capstones[0].doc_options.review.second.same_person, t.capstones[0].status], ['decided', undefined, 'approved']);
  });
});

Deno.test('الرأي الثاني: من كتبه لا يحسم التظلّم الذي يحسمه معه', async () => {
  await run({ review: { second: pending }, admins: THREE, second: [request()] }, async (t) => {
    written(t);
    assertEquals(await refused(() => withNet(() => X.adminAppeal(who(OPINER), { participant_id: P, decision: 'uphold', note: WHY }))), [409, 'same_person', G.sameDeciderAr('appeal', 'opinion').blocked]);
  });
});

Deno.test('الرأي الثاني: لا مدير غيرهما، فيحسم بعد تأكيد صريح يُسجَّل', async () => {
  await run({ ...SECOND, admins: THREE.slice(0, 2), second: [request()] }, async (t) => {
    written(t);
    assertEquals((await refused(() => decide(SCORER))).slice(0, 2), [409, 'same_person_confirm']);
    await decide(SCORER, { decision: 'adjust', scores: ALL(4), confirm_same: true });
    assertEquals([t.capstones[0].doc_options.review.second.outcome, t.capstones[0].doc_options.review.second.same_person], ['adjust', true]);
    assertEquals(t.audit_log.find((x) => x.action === 'capstone.second-decide')?.after?.same_person, true);
  });
});

Deno.test('الرأي الثاني: ما لم يصل بعد لا يمنع خبيره، وتعذّر قراءة من كتبه يوقف القرار', async () => {
  await run({ ...SECOND, admins: THREE, second: [request({ status: 'open', opinion_id: null, submitted_at: null })] }, async (t) => {
    written(t);
    await decide(OPINER);
    assertEquals(t.capstones[0].doc_options.review.second.status, 'decided');
  });
  await run({ ...SECOND, admins: THREE, fail: (x) => x === 'capstone_second_opinions' }, async (t) => {
    assertEquals((await refused(() => decide(OTHER))).slice(0, 2), [503, 'same_person_check']);
    assertEquals(t.capstones[0].doc_options.review.second.status, 'pending');
  });
});

Deno.test('التقييم الختامي: لا يُرفع ولا يُعتمد قبل حسم الرأي الثاني ولو كان عند خبيره، ويُرفع بعده، والخبير لا يُخبَر به', async () => {
  const save = (b: Row) => withNet(() => F.save(who(OTHER), { participant_id: P, adjust: {}, ...b }));
  await run({ ...SECOND, admins: THREE, second: [request({ status: 'open', opinion_id: null, submitted_at: null })] }, async (t) => {
    const e = await refused(() => save({ submit: true }));
    assertEquals(e.slice(0, 2), [409, 'doc_hold']);
    assert(String(e[2]).includes('رأي ثانٍ لم يُحسم'));
    const x = await refused(() => withNet(() => F.save({ email: 'x@example.sa', actor: 'system' } as any, { participant_id: P, adjust: {}, submit: true })));
    assert(x[1] === 'doc_hold' && !String(x[2]).includes('ثانٍ'));
    assertEquals((await save({}) as any).status, 'draft');
    await decide(OTHER);
    assertEquals(t.capstones[0].doc_options.review.second.status, 'decided');
    assertEquals((await withNet(() => F.get({ participant_id: P }, who(OTHER))) as any).doc_hold, null);
  });
  const rec = { participant_id: P, program_id: PR, adjust: {}, score: 75, decision: 'pass', status: 'pending', votes: [], submitted_by: 'e1@example.sa', submitted_at: iso(-DAY), updated_at: iso(-DAY), snapshot: { decision: 'pass', score: 75, config_version: 1, large_adjust: false } };
  await run({ ...SECOND, final: [rec] }, async (t) => {
    assertEquals((await refused(() => withNet(() => F.vote(who(OTHER), { participant_id: P, vote: 'approve' })))).slice(0, 2), [409, 'doc_hold']);
    await withNet(() => F.vote(who(OTHER), { participant_id: P, vote: 'return', note: 'يُعاد حتى يُحسم الرأي الثاني' }));
    assertEquals(t.final_evaluations[0].status, 'returned');
  });
  // علامة قديمة على وثيقة معتمدة لا تُقرَّر، فلا توقف التقييم إلى الأبد
  assertEquals(G.docHoldAr({ status: 'approved', doc_options: { review: { second: pending } } }), null);
});
