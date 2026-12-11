// حماية التكرار (اعتمدها المالك 2026-11-30): الوسم عند القراءة لمن سجّل بنفسه، والدمج بلا حذف ولا كتابة فوق ما للباقي،
// بنسخة احتياطية وسطر تدقيق للإدارة، و«ليس مكررًا». بقاعدة في الذاكرة (_fake_db.ts)
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const A = await import('./admin.ts');
const D = await import('./duplicates.ts');
const S = await import('./system.ts');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ORG = U(1), COH = U(2), M1 = U(11), M2 = U(12), R1 = U(21);
const ADMIN = { email: 'admin@x.sa', role: 'admin', method: 'passkey' } as any;
const who = (n: number, full_name: string, extra: Row = {}) => ({
  id: U(880100 + n), full_name, email: `p${n}@example.sa`, phone: null, job_title: 'مدير', organization_id: ORG, organization_name: 'سفراء', years_experience: 5,
  status: 'pending_approval', created_at: `2026-11-0${n}T08:00:00Z`, last_login_at: null, is_test: false, is_demo: false, ...extra,
});
function world() {
  const a = who(1, 'يوسف أبو بكر شريف');
  // سجّل بنفسه برابط الدعوة: الاسم بهمزة ومسافة مختلفتين
  const b = who(2, 'يوسف ابوبكر شريف', { source: 'invite', status: 'registered' });
  const c = who(3, 'منى العلي');
  return {
    a, b, c,
    tables: {
      participants: [a, b, c], assessments: [], questions: [], placements: [], audit_log: [], observations: [], participant_notifications: [], mail_queue: [], entitlements: [],
      cohorts: [{ id: COH, name: 'الدفعة الأولى', status: 'running', is_default: false, organization_id: ORG, starts_on: '2026-10-01', created_at: '2026-09-01T00:00:00Z' }],
      enrollments: [a, b, c].map((p) => ({ participant_id: p.id, cohort_id: COH, status: 'active', created_at: p.created_at })),
      handbook_progress: [
        { participant_id: a.id, module_id: M1, quiz_score: 9, reflection: 'للباقي' },
        { participant_id: b.id, module_id: M1, quiz_score: 2, reflection: 'للمكرر' },
        { participant_id: b.id, module_id: M2, quiz_score: 7, reflection: 'جديد' },
      ],
      reading_progress: [],
      participant_requirements: [{ participant_id: b.id, requirement_id: R1, status: 'done' }],
    } as Record<string, Row[]>,
  };
}
const flags = (r: any) => Object.fromEntries(r.participants.map((p: Row) => [p.full_name, p.maybe_duplicate_of]));

Deno.test('من سجّل بنفسه باسم مطابق في الجهة والدفعة يُوسم للإدارة في القائمة، والمختلف لا', async () => {
  const w = world();
  const f = installFake(w.tables);
  try {
    const r = flags(await A.participants({}));
    assertEquals(r['يوسف أبو بكر شريف'], [w.b.id]);
    assertEquals(r['يوسف ابوبكر شريف'], [w.a.id]);
    assertEquals(r['منى العلي'], []);
    assertEquals((await S.health() as any).suspected_duplicates, 2);
    // التسجيل لا يكتب شيئًا عن التكرار: لا سطر تدقيق ولا إشعار للمشارك
    assertEquals(w.tables.audit_log.length, 0);
    assertEquals(w.tables.participant_notifications.length, 0);
  } finally { f.restore(); }
});

Deno.test('دفعة مختلفة لا توسم', async () => {
  const w = world();
  w.tables.enrollments[1].cohort_id = U(3);
  w.tables.cohorts.push({ id: U(3), name: 'الثانية', status: 'running', is_default: false, organization_id: ORG, starts_on: '2026-12-01', created_at: '2026-09-02T00:00:00Z' });
  const f = installFake(w.tables);
  try { assertEquals(flags(await A.participants({}))['يوسف أبو بكر شريف'], []); } finally { f.restore(); }
});

Deno.test('الدمج: نسخة احتياطية أولًا، نقل ما ليس للباقي وحده، أرشفة بلا إشعار، تدقيق للإدارة، ولا حذف', async () => {
  const w = world();
  (w.tables as any).organizations = [{ id: ORG, name: 'سفراء' }];
  const f = installFake(w.tables);
  try {
    await assertRejects(() => D.mergeDuplicate(ADMIN, { keep_id: w.a.id, other_id: w.b.id, reason: '' }));
    await assertRejects(() => D.mergeDuplicate({ ...ADMIN, role: 'viewer' }, { keep_id: w.a.id, other_id: w.b.id, reason: 'حساب مكرر' }));
    await assertRejects(() => D.mergeDuplicate(ADMIN, { keep_id: w.a.id, other_id: w.c.id, reason: 'حساب مكرر' }));
    const r: any = await D.mergeDuplicate(ADMIN, { keep_id: w.a.id, other_id: w.b.id, reason: 'سجّل مرتين ببريدين' });
    assertEquals(r.moved, { handbook_progress: 1, reading_progress: 0, participant_requirements: 1 });
    assertEquals(r.left_on_archived.handbook_progress, 1);
    assertEquals(f.writes.filter((x) => x.kind === 'delete').length, 0);
    assertEquals(w.tables.participants.length, 3);
    // لا كتابة فوق ما للباقي: M1 كما كان، وM1 الآخر باقٍ على المؤرشف
    const hp = w.tables.handbook_progress;
    assertEquals(hp.find((x) => x.participant_id === w.a.id && x.module_id === M1)!.reflection, 'للباقي');
    assertEquals(hp.find((x) => x.participant_id === w.b.id && x.module_id === M1)!.reflection, 'للمكرر');
    assertEquals(hp.find((x) => x.module_id === M2)!.participant_id, w.a.id);
    assertEquals(w.tables.participant_requirements[0].participant_id, w.a.id);
    assertEquals(w.tables.participants.find((p) => p.id === w.b.id)!.status, 'withdrawn');
    // يُعلَّم بالباقي (merged_into): يبقى في قائمة المدير التشغيلية، ويخرج من صفحة الجهة وأرقامها
    assertEquals(w.tables.participants.find((p) => p.id === w.b.id)!.merged_into, w.a.id);
    assertEquals(w.tables.participants.find((p) => p.id === w.a.id)!.merged_into ?? null, null);
    const orgIds = ((await A.org({ id: ORG })) as any).participants.map((p: any) => p.id);
    assert(orgIds.includes(w.a.id) && !orgIds.includes(w.b.id), 'المدموج خارج صفحة الجهة');
    const log = w.tables.audit_log;
    const backup = log.find((x) => x.action === 'participant.merge-backup')!;
    assert(log.indexOf(backup) === 0, 'النسخة الاحتياطية أول سطر');
    assertEquals(backup.before.handbook_progress.length, 2);
    assertEquals(backup.actor_type, 'admin');
    assert(log.some((x) => x.action === 'participant.merge' && x.actor === 'admin@x.sa' && x.after.archived === w.b.id));
    assertEquals(w.tables.participant_notifications.length, 0);
    assertEquals(w.tables.observations.length, 0);
    // الوسم يزول: المؤرشف خارج الكشف
    assertEquals(flags(await A.participants({}))['يوسف أبو بكر شريف'], []);
  } finally { f.restore(); }
});

Deno.test('«ليس مكررًا» يُسقط الوسم بسطر تدقيق', async () => {
  const w = world();
  const f = installFake(w.tables);
  try {
    await D.dismissDuplicate(ADMIN, { keep_id: w.b.id, other_id: w.a.id });
    assert(w.tables.audit_log.some((x) => x.action === 'participant.not-duplicate'));
    assertEquals(flags(await A.participants({}))['يوسف أبو بكر شريف'], []);
    assertEquals(w.tables.participants.length, 3);
  } finally { f.restore(); }
});

Deno.test('الدمج يرفض إبقاء حساب منسحب أو موقوف', async () => {
  const w = world();
  w.a.status = 'withdrawn';
  const f = installFake(w.tables);
  try {
    const e: any = await assertRejects(() => D.mergeDuplicate(ADMIN, { keep_id: w.a.id, other_id: w.b.id, reason: 'سجّل مرتين' }));
    assertEquals(e.code, 'keep_archived');
    assertEquals(w.tables.audit_log.length, 0);
  } finally { f.restore(); }
});

Deno.test('الدمج لا يرد مقعد من فتح بابًا في الحساب المؤرشف، ويرده لمن لم يبدأ', async () => {
  for (const started of [true, false]) {
    const w = world();
    if (!started) w.tables.handbook_progress = w.tables.handbook_progress.filter((x) => x.participant_id !== w.b.id);
    w.tables.entitlements.push({ participant_id: w.b.id, organization_id: ORG, source: 'sponsor', item: 'handbook', revoked_at: null });
    const f = installFake(w.tables);
    try {
      await D.mergeDuplicate(ADMIN, { keep_id: w.a.id, other_id: w.b.id, reason: 'سجّل مرتين ببريدين' });
      assertEquals(w.tables.entitlements[0].revoked_at === null, started);
    } finally { f.restore(); }
  }
});

Deno.test('دمج تعثّر بعد الأرشفة وقبل الوسم: إعادة المحاولة تُكمله، ومؤرشف بلا دمج سابق يُرد', async () => {
  const w = world();
  (w.tables as any).organizations = [{ id: ORG, name: 'سفراء' }];
  const f = installFake(w.tables);
  try {
    await D.mergeDuplicate(ADMIN, { keep_id: w.a.id, other_id: w.b.id, reason: 'سجّل مرتين ببريدين' });
    const b = w.tables.participants.find((p) => p.id === w.b.id)!;
    b.merged_into = null; // كأن كتابة الوسم تعذّرت
    const r: any = await D.mergeDuplicate(ADMIN, { keep_id: w.a.id, other_id: w.b.id, reason: 'إعادة المحاولة' });
    assertEquals(r.success, true);
    assertEquals(b.merged_into, w.a.id);
    // وسم قائم: لا إعادة
    assertEquals((await assertRejects(() => D.mergeDuplicate(ADMIN, { keep_id: w.a.id, other_id: w.b.id, reason: 'مرة ثالثة' })) as any).code, 'already_archived');
    // منسحب فعلًا بلا نسخة دمج: لا يُدمج
    w.c.full_name = w.a.full_name; w.c.status = 'withdrawn';
    assertEquals((await assertRejects(() => D.mergeDuplicate(ADMIN, { keep_id: w.a.id, other_id: w.c.id, reason: 'سجّل مرتين' })) as any).code, 'already_archived');
  } finally { f.restore(); }
});

Deno.test('إحياء حساب مدموج يرفع الوسم بسطر تدقيق فيعود إلى أرقام الجهة', async () => {
  const w = world();
  (w.tables as any).organizations = [{ id: ORG, name: 'سفراء' }];
  const f = installFake(w.tables);
  try {
    await D.mergeDuplicate(ADMIN, { keep_id: w.a.id, other_id: w.b.id, reason: 'سجّل مرتين ببريدين' });
    await A.setStatus(ADMIN, { participant_id: w.b.id, status: 'registered' });
    assertEquals(w.tables.participants.find((p) => p.id === w.b.id)!.merged_into, null);
    const line = w.tables.audit_log.find((x) => x.action === 'participant.unmerge')!;
    assertEquals([line.entity_id, line.before.merged_into], [w.b.id, w.a.id]);
    const orgIds = ((await A.org({ id: ORG })) as any).participants.map((p: any) => p.id);
    assert(orgIds.includes(w.b.id));
  } finally { f.restore(); }
});

Deno.test('محفظة الجهة وأعمدة مبادراتها بقاعدة الجهة: المدموج خارجها', async () => {
  const w = world();
  (w.tables as any).organizations = [{ id: ORG, name: 'سفراء' }];
  for (const t of ['capstones', 'capstone_charters', 'capstone_costs', 'capstone_versions', 'capstone_reviews']) (w.tables as any)[t] ||= [];
  const f = installFake(w.tables);
  try {
    await D.mergeDuplicate(ADMIN, { keep_id: w.a.id, other_id: w.b.id, reason: 'سجّل مرتين ببريدين' });
    const C = await import('./capstone.ts');
    const { db } = await import('./core.ts');
    // ما تقرؤه المحفظة من المبادرات لمن: معرّفات مشاركي الجهة بعد قاعدتها
    let asked: string[] = [];
    const from = db.from.bind(db);
    (db as any).from = (t: string) => {
      const q: any = from(t);
      if (t !== 'capstones') return q;
      const sel = q.select.bind(q);
      q.select = (...a: any[]) => { const r = sel(...a); const inn = r.in.bind(r); r.in = (c: string, v: string[]) => { asked = v; return inn(c, v); }; return r; };
      return q;
    };
    try { await C.orgList(ORG); } finally { (db as any).from = from; }
    assert(!asked.includes(w.b.id) && asked.includes(w.a.id), JSON.stringify(asked));
    const st: any = await C.orgInitiativeStatuses(ORG);
    assertEquals(st.total, 2); // a وc، لا المدموج
  } finally { f.restore(); }
});
