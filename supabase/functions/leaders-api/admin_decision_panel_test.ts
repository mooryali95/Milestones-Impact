// لوحة القرار في صفحة المبادرة عند الإدارة (تدقيق نقاط القرار 2026-11-30): الحالة الواحدة من الخادم (decisionState)،
// وقرار البطاقة من الإدارة بسبب مكتوب ونسبته إليها، والصلاحية. قاعدة في الذاكرة وشبكة محاكاة، فلا يخرج طلب حقيقي.
import './_test_env.ts';
const { placeOrgMembers } = await import('./_fake_db.ts');
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
const { CONFIG, db, decidersOf, reviewMail } = await import('./core.ts');
const A = await import('./admin.ts');
const V = await import('./advisor.ts');
const FB = await import('./feedback360.ts');
const X = await import('./capstone.ts');
const { decidedByAr, doerAr, DECIDER_AR } = await import('./labels.js');

type Row = Record<string, any>;
const val = (r: Row, c: string) => c.split('.').reduce((o: any, k) => (o == null ? undefined : o[k]), r);
function fakeFrom(tables: Record<string, Row[]>) {
  placeOrgMembers(tables);
  return (table: string) => {
    const filters: ((r: Row) => boolean)[] = [];
    let mode: 'select' | 'insert' | 'update' = 'select';
    let payload: any = null;
    let single = false, limit = Infinity;
    const run = () => {
      const rows = tables[table] ||= [];
      if (mode === 'insert') { const add = (Array.isArray(payload) ? payload : [payload]).map((x) => ({ created_at: new Date().toISOString(), ...x })); rows.push(...add); return { data: single ? add[0] : add, error: null }; }
      const out = rows.filter((r) => filters.every((f) => f(r)));
      if (mode === 'update') { for (const r of out) Object.assign(r, payload); return { data: single ? out[0] ?? null : out, error: null }; }
      const lim = out.slice(0, limit);
      return { data: single ? lim[0] ?? null : lim, error: null };
    };
    const q: any = {
      select: () => q,
      insert: (x: any) => { mode = 'insert'; payload = x; return q; },
      upsert: (x: any) => { mode = 'insert'; payload = x; return q; },
      update: (x: any) => { mode = 'update'; payload = x; return q; },
      eq: (c: string, v: unknown) => { filters.push((r) => val(r, c) === v); return q; },
      in: (c: string, vs: unknown[]) => { filters.push((r) => vs.includes(val(r, c))); return q; },
      neq: (c: string, v: unknown) => { filters.push((r) => val(r, c) !== v); return q; },
      is: () => q, not: () => q, gte: () => q, order: () => q, range: () => q,
      limit: (n: number) => { limit = n; return q; },
      maybeSingle: () => { single = true; return q; },
      single: () => { single = true; return q; },
      then: (ok: (x: unknown) => unknown, bad: (e: unknown) => unknown) => Promise.resolve(run()).then(ok, bad),
    };
    return q;
  };
}
function install(tables: Record<string, Row[]>) {
  const from = fakeFrom(tables);
  const real = { from: (db as any).from, schema: (db as any).schema };
  Object.assign(db as any, { from, schema: () => ({ from }) });
  return () => Object.assign(db as any, real);
}
async function withMail<T>(fn: (mails: any[]) => Promise<T>) {
  const real = globalThis.fetch;
  const mails: any[] = [];
  globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
    if (String(url).includes('resend.com')) { mails.push(JSON.parse(String(init?.body))); return new Response('{"id":"re_1"}'); }
    return new Response('ok');
  }) as typeof fetch;
  try { return await fn(mails); } finally { globalThis.fetch = real; }
}
const saved = { alertEmail: CONFIG.alertEmail, resendKey: CONFIG.resendKey };
const setEnv = () => Object.assign(CONFIG, { alertEmail: 'team@program.sa', resendKey: 're_test' });
const resetEnv = () => Object.assign(CONFIG, saved);

const P1 = { id: 'p1', full_name: 'سارة', email: 'sara@x.sa', organization_id: null, is_demo: false };
const MREG = { id: 'm-reg', key: 'milestone-register', title_ar: 'سجل المعالم' };
const CARD = { id: 'm-card', key: 'initiative-charter', title_ar: 'بطاقة المبادرة' };
function world(): Record<string, Row[]> {
  const now = new Date().toISOString();
  return {
    audit_log: [], mail_events: [], mail_queue: [], participant_notifications: [], cohort_group_members: [], cohort_groups: [], participants: [P1],
    cohorts: [{ id: 'cA', advisor_expert_id: 'xA', status: 'running' }],
    enrollments: [{ participant_id: 'p1', cohort_id: 'cA', status: 'active', created_at: now }],
    experts: [{ id: 'xA', full_name: 'د. منى', email: 'advisor@x.sa', status: 'active', roles: ['advisor'] }],
    model_submissions: [
      { id: 's1', participant_id: 'p1', model_id: 'm-reg', status: 'submitted', submitted_at: now, participants: P1, learning_models: MREG },
      // البطاقة سُلّمت للتو: الإدارة تعتمدها نيابةً بلا مهلة يومين
      { id: 's2', participant_id: 'p1', model_id: 'm-card', status: 'submitted', submitted_at: now, participants: P1, learning_models: CARD },
    ],
    feedback_cycles: [{ id: '11111111-1111-4111-8111-111111111111', participant_id: 'p1', status: 'approval' }],
  };
}
// بريد المراجعة لا يُنتظر (sendMail بلا await)، فيُترك له زمن يسير قبل القراءة
const settle = () => new Promise((r) => setTimeout(r, 50));
const mailTo = (mails: any[], to: string) => mails.filter((m) => [m.to].flat()[0] === to);

const { decisionState, DECISION_STAGE_AR, DECISION_NOTES_AR } = await import('./capstone.js');
const ADMIN = { email: 'admin@x.sa', role: 'admin', method: 'passkey' } as any;
const VIEWER = { email: 'v@x.sa', role: 'viewer', method: 'passkey' } as any;
const refused = async (fn: () => Promise<unknown>, re: RegExp) => {
  let err: any = null;
  try { await fn(); } catch (e) { err = e; }
  assert(err && re.test(String(err.message)), `توقعت رفضًا ${re}، وكان ${err?.message}`);
  return err;
};

Deno.test('decisionState: المرحلة ومن ينتظر ومنذ متى لكل حالة، ومن قرر من السجل', () => {
  const card = { id: 's2', status: 'submitted', submitted_at: '2026-11-20T08:00:00Z' };
  const draft = decisionState({ capstone: null, card, cardOpen: true });
  assertEquals([draft.stage, draft.waiting_on, draft.since, draft.line], ['draft', 'reviewer', card.submitted_at, DECISION_STAGE_AR.draft]);
  assertEquals([draft.card!.decidable, draft.card!.reassign_open, draft.decided_by], [true, true, null]);
  const building = decisionState({ capstone: { status: 'draft', updated_at: '2026-11-01' }, card: { ...card, status: 'reviewed', reviewed_at: '2026-11-21' }, cardDecider: 'admin' });
  assertEquals([building.waiting_on, building.since, building.card!.decidable, building.card!.decided_by], ['participant', '2026-11-01', false, 'admin']);
  const sub = decisionState({ capstone: { status: 'submitted', submitted_at: '2026-11-25' } });
  assertEquals([sub.stage, sub.waiting_on, sub.since, sub.final], ['submitted', 'reviewer', '2026-11-25', false]);
  const ret = decisionState({ capstone: { status: 'returned', reviewed_at: '2026-11-26' }, capDecider: 'admin' });
  assertEquals([ret.waiting_on, ret.decided_by, ret.decided_at], ['participant', 'admin', '2026-11-26']);
  const acc = decisionState({ capstone: { status: 'accepted', reviewed_at: '2026-11-26', sponsor_status: 'pending', sponsor_invited_at: '2026-11-27' } });
  assertEquals([acc.waiting_on, acc.since, acc.decided_by], ['sponsor', '2026-11-27', 'advisor']);
  // بعد قرار 2026-12-02: المقيَّمة بلا راعٍ مدعو تنتظر المشارك في مهلة إعادة التقديم
  const held = decisionState({ capstone: { status: 'accepted', reviewed_at: '2026-11-26' } });
  assertEquals([held.waiting_on, held.since], ['participant', '2026-11-26']);
  const app = decisionState({ capstone: { status: 'approved', reviewed_at: '2026-11-26', approved_at: '2026-11-28' }, capDecider: 'admin' });
  assertEquals([app.waiting_on, app.final, app.since], ['none', true, '2026-11-28']);
  assertEquals(decisionState({ capstone: { status: 'approved' }, coreUpdate: { sent: true } }).waiting_on, 'reviewer');
  // لا شرطة في نصوص اللوحة، ولا يُقال إن لا مراجع
  for (const t of [...Object.values(DECISION_STAGE_AR), ...Object.values(DECISION_NOTES_AR)]) { assert(!/[—–]/.test(t as string)); assert(!(t as string).includes('بلا مراجع')); }
});

Deno.test('إعادة البطاقة من الإدارة تحتاج سببًا، وتصل المشارك من «فريق البرنامج»، ويُنسب القرار للإدارة', async () => {
  setEnv();
  const tables = world();
  const restore = install(tables);
  try {
    await withMail(async (mails) => {
      await refused(() => A.reviewSubmission(ADMIN, { id: 's2', status: 'returned', feedback: '  ' }), /سبب إعادة البطاقة/);
      assertEquals(tables.model_submissions[1].status, 'submitted');
      // النموذج العادي خارج البطاقة: لا يُشترط السبب كما كان
      await A.reviewSubmission(ADMIN, { id: 's1', status: 'returned' });
      await A.reviewSubmission(ADMIN, { id: 's2', status: 'returned', feedback: 'حدّد مؤشر الأثر بأرقام' }); await settle();
      assertEquals(tables.model_submissions[1].status, 'returned');
      assertEquals((await decidersOf(['submission.review'], ['s2'])).s2, 'admin');
      const html = mailTo(mails, 'sara@x.sa').at(-1).html;
      assert(html.includes('فريق البرنامج') && !html.includes('admin@x.sa'));
    });
  } finally { restore(); resetEnv(); }
});

// البطاقة لا تُعاد وحدها والوثيقة مقفلة (CAPSTONE_LOCKED: عند المراجعة ومقبولة ومعتمدة): المشارك لا يستطيع تعديلها حينها.
// في دفعة with_document تبقى البطاقة مسلَّمة والوثيقة مقبولة إن تعذّر حسمها بالقبول، فإعادتها تتركها عالقة بلا فعل للمشارك
Deno.test('إعادة البطاقة وحدها مرفوضة في كل حالة قفل للوثيقة، من الإدارة ومن المستشار، والاعتماد متاح', async () => {
  setEnv();
  const { CAPSTONE_LOCKED } = await import('./participant.ts');
  const { cardReturnLockedAr, CARD_RETURN_LOCKED_AR, CARD_RETURN_ACCEPTED_AR } = await import('./capstone.js');
  assertEquals([...CAPSTONE_LOCKED], ['submitted', 'accepted', 'approved']);
  try {
    for (const status of CAPSTONE_LOCKED) {
      const tables = world();
      tables.capstones = [{ participant_id: 'p1', status }];
      const restore = install(tables);
      try {
        await withMail(async (mails) => {
          const want = status === 'submitted' ? CARD_RETURN_LOCKED_AR : CARD_RETURN_ACCEPTED_AR;
          assertEquals(cardReturnLockedAr(status), want);
          let err: any = null;
          try { await A.reviewSubmission(ADMIN, { id: 's2', status: 'returned', feedback: 'حدّد مؤشر الأثر بأرقام' }); } catch (e) { err = e; }
          assertEquals([err?.message, err?.status, err?.code], [want, 409, 'capstone_locked']);
          err = null;
          try { await A.reviewSubmissionBy('advisor@x.sa', 'system', { id: 's2', status: 'returned', feedback: 'حدّد مؤشر الأثر بأرقام' }); } catch (e) { err = e; }
          assertEquals(err?.code, 'capstone_locked');
          await settle();
          assertEquals(tables.model_submissions[1].status, 'submitted');
          assertEquals(mailTo(mails, 'sara@x.sa').length, 0);
          // النموذج العادي لا يمسه الحارس، واعتماد البطاقة متاح كما هو
          await A.reviewSubmission(ADMIN, { id: 's2', status: 'reviewed' }); await settle();
          assertEquals(tables.model_submissions[1].status, 'reviewed');
        });
      } finally { restore(); }
    }
    // وثيقة غير مقفلة (معادة أو مسودة): البطاقة تُعاد كما كانت
    for (const status of ['returned', 'draft']) {
      const tables = world();
      tables.capstones = [{ participant_id: 'p1', status }];
      const restore = install(tables);
      try {
        await withMail(async () => {
          await A.reviewSubmission(ADMIN, { id: 's2', status: 'returned', feedback: 'حدّد مؤشر الأثر بأرقام' }); await settle();
          assertEquals(tables.model_submissions[1].status, 'returned');
        });
      } finally { restore(); }
    }
  } finally { resetEnv(); }
});

Deno.test('صلاحية لوحة القرار: المراقب لا يقرر في البطاقة ولا يعيدها، والاعتماد نيابةً بسبب لا يقل عن عشرة أحرف', async () => {
  setEnv();
  const tables = world();
  const restore = install(tables);
  try {
    await withMail(async () => {
      await refused(() => A.reviewSubmission(VIEWER, { id: 's2', status: 'returned', feedback: 'سبب واضح للإعادة' }), /للعرض فقط/);
      await refused(() => A.cardAction(VIEWER, { id: 's2', action: 'approve', reason: 'سبب واضح للاعتماد' }), /للعرض فقط/);
      await refused(() => A.cardAction(ADMIN, { id: 's2', action: 'approve', reason: 'قصير' }), /عشرة أحرف/);
      assertEquals(tables.model_submissions[1].status, 'submitted');
      await A.cardAction(ADMIN, { id: 's2', action: 'approve', reason: 'قرار الإدارة بعد مراجعة البطاقة' }); await settle();
      assertEquals(tables.model_submissions[1].status, 'reviewed');
      assert(tables.audit_log.some((x) => x.action === 'card.approve-on-behalf' && x.actor === 'admin@x.sa'));
      assertEquals((await decidersOf(['submission.review'], ['s2'])).s2, 'admin');
      // بعد القرار لا قرار ثانٍ: البطاقة ليست بانتظار المراجعة
      await refused(() => A.cardAction(ADMIN, { id: 's2', action: 'approve', reason: 'قرار الإدارة مرة أخرى' }), /ليست بانتظار المراجعة/);
    });
  } finally { restore(); resetEnv(); }
});

Deno.test('admin.card-action عبر الموجّه: الإجراء في card_action لأن action اسم العملية نفسها', async () => {
  setEnv();
  const tables = world();
  const restore = install(tables);
  try {
    await withMail(async () => {
      // ما يصل الخادم فعلًا من العميل: action = اسم العملية، فلا يُقرأ منه نوع الإجراء
      await refused(() => A.cardAction(ADMIN, { action: 'admin.card-action', id: 's2', reason: 'قرار الإدارة بعد المراجعة' }), /إجراء غير معروف/);
      await A.cardAction(ADMIN, { action: 'admin.card-action', card_action: 'approve', id: 's2', reason: 'قرار الإدارة بعد المراجعة' }); await settle();
      assertEquals(tables.model_submissions[1].status, 'reviewed');
    });
  } finally { restore(); resetEnv(); }
});
