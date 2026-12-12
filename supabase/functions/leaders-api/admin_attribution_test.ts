// الحلقة الكاملة للإسناد (قرار المالك 2026-11-30): المشارك يسلّم، فيقرر المستشار أو المشرف العام أو الإدارة،
// ويقرأ المشارك الفاعل الفعلي بالدور وحده («فريق البرنامج» للإدارة)، وتقرأ الإدارة «من قرر» من السجل نفسه.
// قاعدة في الذاكرة وشبكة محاكاة، فلا يخرج طلب حقيقي.
import './_test_env.ts';
const { placeOrgMembers } = await import('./_fake_db.ts');
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
const { CONFIG, db, decidersOf, reviewMail } = await import('./core.ts');
const A = await import('./admin.ts');
const V = await import('./advisor.ts');
const FB = await import('./feedback360.ts');
const X = await import('./capstone.ts');
const { CARD_ON_BEHALF_AR, decidedByAr, doerAr, DECIDER_AR } = await import('./labels.js');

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

// المستشار بمعرّف UUID كما في القاعدة: صندوق الخبير يرفض غيره (notifyStaff)
const XA = '7a000000-0000-4000-8000-0000000000a1';
const P1 = { id: 'p1', full_name: 'سارة', email: 'sara@x.sa', organization_id: null, is_demo: false };
const MREG = { id: 'm-reg', key: 'milestone-register', title_ar: 'سجل المعالم' };
const CARD = { id: 'm-card', key: 'initiative-charter', title_ar: 'بطاقة المبادرة' };
function world(): Record<string, Row[]> {
  const now = new Date().toISOString();
  return {
    audit_log: [], mail_events: [], mail_queue: [], participant_notifications: [], cohort_group_members: [], cohort_groups: [], participants: [P1],
    cohorts: [{ id: 'cA', advisor_expert_id: XA, status: 'running' }],
    enrollments: [{ participant_id: 'p1', cohort_id: 'cA', status: 'active', created_at: now }],
    experts: [{ id: XA, full_name: 'د. منى', email: 'advisor@x.sa', status: 'active', roles: ['advisor'] }],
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

Deno.test('النص الواحد للفاعل: الدور للمشارك و«فريق البرنامج» للإدارة، و«اعتمدته الإدارة» في السجل', () => {
  assertEquals(doerAr('advisor'), 'المستشار');
  assertEquals(doerAr('supervisor'), 'المشرف العام');
  assertEquals(doerAr('admin'), 'فريق البرنامج');
  assertEquals(doerAr('غريب'), 'المستشار');
  assertEquals(DECIDER_AR.admin, 'الإدارة');
  assertEquals(decidedByAr('admin'), 'اعتمدته الإدارة');
  assertEquals(decidedByAr('advisor', { returned: true, obj: 'ها' }), 'أعادها المستشار');
  assert(reviewMail('سارة', 'وثيقة مبادرتك', true, 'حسّن الأثر', undefined, null, 'admin').includes('فريق البرنامج'));
  assert(!reviewMail('سارة', 'وثيقة مبادرتك', true, 'حسّن الأثر', undefined, null, 'admin').includes('المستشار'));
  assertEquals(X.noSponsorWaiverAr('admin').endsWith('قبول الإدارة'), true);
  assertEquals(X.sponsorSelfWaiverAr('advisor').endsWith('قبول المستشار'), true);
  assert(X.sponsorMail('خالد', 'سارة', 'مبادرة', 'https://x.test/s', 'admin').includes('راجعها <bdi>فريق البرنامج</bdi>'));
});

Deno.test('الحلقة: المشارك يسلّم ← المستشار يقترح تعديلًا ← المشرف العام ← الإدارة تعتمد البطاقة نيابةً فورًا، وكل قرار بفاعله', async () => {
  setEnv();
  const tables = world();
  const restore = install(tables);
  try {
    await withMail(async (mails) => {
      // 1) المستشار من بوابته: «مستشارك» في البريد، و«من قرر» المستشار
      await V.review({ id: XA, email: 'advisor@x.sa' }, { id: 's1', status: 'returned', feedback: 'أضف معلمًا' }); await settle();
      assert(mailTo(mails, 'sara@x.sa').at(-1).html.includes('مستشارك'));
      assertEquals((await decidersOf(['submission.review'], ['s1'])).s1, 'advisor');
      // 2) المشرف العام من «نظرة المشرف»: بصفته لا باسمه
      tables.model_submissions[0].status = 'submitted';
      await A.reviewSubmissionBy('chief@x.sa', 'system', { id: 's1', status: 'reviewed', feedback: 'أحسنت' }, 'supervisor'); await settle();
      const sup = mailTo(mails, 'sara@x.sa').at(-1).html;
      assert(sup.includes('المشرف العام') && !sup.includes('chief@x.sa'));
      assertEquals((await decidersOf(['submission.review'], ['s1'])).s1, 'supervisor');
      // 3) الإدارة تعتمد البطاقة نيابةً لحظة تسليمها، بسبب يُسجَّل
      await A.cardAction({ email: 'admin@x.sa', role: 'super_admin', method: 'passkey' } as any, { id: 's2', action: 'approve', reason: 'قرار الإدارة المباشر' }); await settle();
      assertEquals(tables.model_submissions[1].status, 'reviewed');
      assert(tables.audit_log.some((x) => x.action === 'card.approve-on-behalf' && x.after?.reason === 'قرار الإدارة المباشر'));
      // الاعتماد في مركز الرسائل وحده (قائمة البريد المركزية): لا بريد، والفاعل في نص الإشعار
      assert(!mailTo(mails, 'sara@x.sa').some((m: any) => m.subject === 'اعتُمد نموذجك'));
      const note: any = tables.participant_notifications.at(-1) ?? {};
      const card = String(note.title) + ' ' + String(note.excerpt);
      assert(note.emailed === false && card.includes('فريق البرنامج') && !card.includes('المستشار') && !card.includes('admin@x.sa'), card);
      // والمستشار يصله سطر في صندوقه بلا بريد أن الإدارة اعتمدتها نيابةً عنه (تصور البطاقة والوثيقة، المرحلة 4)، مرة واحدة
      const xp = tables.participant_notifications.filter((x) => x.expert_id === XA && x.ref === 'card-on-behalf:s2');
      assertEquals(xp.length, 1);
      assertEquals([xp[0].category, xp[0].emailed, xp[0].about_participant_id], ['expert_work', false, 'p1']);
      assertEquals(xp[0].title, CARD_ON_BEHALF_AR.subject('سارة'));
      assert(!mailTo(mails, 'advisor@x.sa').some((m: any) => m.subject === CARD_ON_BEHALF_AR.subject('سارة')));
      // قرار المشرف العام على غير البطاقة لا يكتب هذا السطر
      assertEquals(tables.participant_notifications.filter((x) => String(x.ref || '').startsWith('card-on-behalf:')).length, 1);
      // «من قرر» في شاشة الإدارة من السجل نفسه
      assertEquals((await A.submission({ id: 's2' })).submission.decided_by, 'admin');
      assertEquals((await A.submission({ id: 's1' })).submission.decided_by, 'supervisor');
    });
  } finally { restore(); resetEnv(); }
});

Deno.test('360 للإدارة: إعادة القائمة بإسنادها، والمشارك يقرأ «فريق البرنامج»، والسجل actor=admin', async () => {
  setEnv();
  const tables = world();
  const restore = install(tables);
  try {
    await withMail(async (mails) => {
      const id = '11111111-1111-4111-8111-111111111111';
      const r = await FB.advisorDecide({ email: 'admin@x.sa' }, { cycle_id: id, decision: 'return', note: 'أضف مديرك المباشر' }, false, true);
      assertEquals(r.decision, 'return');
      const row = tables.audit_log.find((x) => x.action === 'f360.return')!;
      assertEquals([row.actor_type, row.actor, row.after.as], ['admin', 'admin:admin@x.sa', 'admin']);
      const m = mailTo(mails, 'sara@x.sa').at(-1);
      assert(m.subject.includes('فريق البرنامج') && !m.subject.includes('مستشارك'));
    });
  } finally { restore(); resetEnv(); }
});
