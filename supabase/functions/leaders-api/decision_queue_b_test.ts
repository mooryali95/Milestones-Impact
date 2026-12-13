// طابور القرار، المرحلة ب (اعتمده المالك 2026-12-04): ملخص «للاطلاع» بسطر عدد ما ينتظر القرار وتفضيله (يومي، أسبوعي،
// مطفأ) لمن فُعّل له وحده، وبريد الإدارة عن المبادرة عبر «التوجيه» حين يُفعَّل (والمعلّقة بعد انتهاء الدفعة سطر في الملخص
// اليومي والمستشار يصله بريده)، وما سواه كما كان بالمفتاح المطفأ. قاعدة في الذاكرة وشبكة محاكاة
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake, placeOrgMembers, resendCalls, withNet } from './_fake_db.ts';
const { CONFIG, db } = await import('./core.ts');
const { resetSettingsCache } = await import('./settings.ts');
const MD = await import('./model-digest.ts');
const X = await import('./capstone.ts');
const DQ = await import('./decision-queue.ts');
const { digestDue, pendingLineAr, DQ_WEEKLY_DAY, riyadhWeekday } = await import('./decision-queue.js');
const { dayPlus, todayUtc } = await import('./final.js');

type Row = Record<string, any>;
const val = (r: Row, c: string) => c.split('.').reduce((o: any, k) => (o == null ? undefined : o[k]), r);
// قاعدة مسطحة كقاعدة اختبار الملخص (model_review_test.ts): الأعمدة المضمّنة محمولة في الصف نفسه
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
  resetSettingsCache();
  const from = fakeFrom(tables);
  const real = { from: (db as any).from, schema: (db as any).schema };
  Object.assign(db as any, { from, schema: () => ({ from }) });
  return () => { Object.assign(db as any, real); resetSettingsCache(); };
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
const saved = { alertEmail: CONFIG.alertEmail, resendKey: CONFIG.resendKey, mailDailyCap: CONFIG.mailDailyCap, expertDaily: CONFIG.expertDaily };
// ملخص النماذج القديم بمساره (البريد اليومي الواحد مطفأ، LEADERS_EXPERT_DAILY=0): تفضيل الطابور فيه كما كان
const setEnv = () => Object.assign(CONFIG, { alertEmail: 'team@program.sa', resendKey: 're_test', mailDailyCap: 100, expertDaily: false });
const resetEnv = () => Object.assign(CONFIG, saved);

const XA = '00000000-0000-4000-8000-000000960050';
const P1 = { id: 'p1', full_name: 'سارة', organization_id: null, is_demo: false };
const P2 = { id: 'p2', full_name: 'خالد', organization_id: null, is_demo: false };
const MREG = { id: 'm-reg', key: 'milestone-register', title_ar: 'سجل المعالم' };
// ساعة بالرياض في يوم بعينه: 2026-11-24 ثلاثاء، و2026-11-29 أحد (يوم الأسبوعي)
const at = (day: string, riyadhHour: number) => Date.parse(`${day}T00:00:00Z`) + (riyadhHour - 3) * 36e5 + 17 * 6e4;
const TUE = '2026-11-24', SUN = '2026-11-29';
const UNTIL = '2099-01-01T00:00:00.000Z';
function world(dq: Row | null, prefs: Row[] = []): Record<string, Row[]> {
  const t = new Date(at(TUE, 7)).toISOString();
  return {
    app_settings: dq ? [{ key: 'decision_queue', value: dq }] : [],
    participant_mail_prefs: prefs, participant_emails: [],
    // ما ينتظر قرار المستشار في «ينتظرك»: وثيقة وبطاقة، وثالث أُغلق فلا يُعد
    participant_notifications: [
      { id: 'n1', expert_id: XA, ref: 'capstone:p1', action_until: UNTIL, resolved_at: null, created_at: t },
      { id: 'n2', expert_id: XA, ref: 'model:p1:m-card', action_until: UNTIL, resolved_at: null, created_at: t },
      { id: 'n3', expert_id: XA, ref: 'peer:9', action_until: UNTIL, resolved_at: t, created_at: t },
    ],
    audit_log: [], mail_events: [], mail_queue: [], cohort_group_members: [], cohort_groups: [], participants: [P1, P2],
    cohorts: [{ id: 'cA', advisor_expert_id: XA, status: 'running' }, { id: 'cB', advisor_expert_id: null, status: 'running' }],
    enrollments: [{ participant_id: 'p1', cohort_id: 'cA', status: 'active', created_at: t }, { participant_id: 'p2', cohort_id: 'cB', status: 'active', created_at: t }],
    experts: [{ id: XA, full_name: 'د. منى', email: 'advisor@x.sa', status: 'active', roles: ['advisor'] }],
    model_submissions: [
      { id: 's1', participant_id: 'p1', status: 'submitted', submitted_at: t, digested_at: null, participants: P1, learning_models: MREG },
      { id: 's3', participant_id: 'p2', status: 'submitted', submitted_at: t, digested_at: null, participants: P2, learning_models: MREG },
    ],
  };
}
const toOf = (m: any) => [m.to].flat()[0];
const LINE = pendingLineAr(2);

Deno.test('الحكم الصافي: المطفأ يومي كما كان، والأسبوعي يوم الأحد وحده، والمطفأ للملخص off، والسطر بالعدد', () => {
  const s = { experts: [XA] };
  assertEquals(riyadhWeekday(at(SUN, 8)), DQ_WEEKLY_DAY);
  assertEquals(digestDue({ now: at(TUE, 8), delivery: { digest: 'weekly' }, settings: null, expertId: XA }), 'send');
  assertEquals(digestDue({ now: at(TUE, 8), delivery: { digest: 'weekly' }, settings: s, expertId: XA }), 'hold');
  assertEquals(digestDue({ now: at(SUN, 8), delivery: { digest: 'weekly' }, settings: s, expertId: XA }), 'send');
  assertEquals(digestDue({ now: at(TUE, 8), delivery: { digest: 'off' }, settings: s, expertId: XA }), 'off');
  assertEquals(digestDue({ now: at(TUE, 8), delivery: null, settings: s, expertId: XA }), 'send');
  assertEquals(LINE, 'وفي «ينتظرك» عنصران بانتظار قرارك.');
  assertEquals(pendingLineAr(0), '');
  assert(!/[–—]/.test(LINE));
});

Deno.test('ملخص «للاطلاع»: سطر عدد ما ينتظر القرار لمن فُعّل له وحده، والفريق وغير المفعّل كما كانا', async () => {
  for (const [label, dq, want] of [['مفعّل', { experts: [XA] }, true], ['مطفأ', null, false]] as const) {
    setEnv(); MD.resetModelDigest();
    const restore = install(world(dq as Row | null));
    try {
      await withMail(async (mails) => {
        const r = await MD.modelDigest(at(TUE, 8));
        assertEquals(r.sent, 2, label);
        const adv = mails.find((m) => toOf(m) === 'advisor@x.sa');
        const team = mails.find((m) => toOf(m) === 'team@program.sa');
        assertEquals(adv.html.includes(LINE), want, label);
        assert(!team.html.includes('«ينتظرك»'), label);
        assert(adv.subject.startsWith('ما سُلّم من نماذج منذ أمس'), label);
      });
    } finally { restore(); resetEnv(); }
  }
});

Deno.test('ملخص «للاطلاع» أسبوعي: ينتظر الأحد بما تجمّع ولا يُعلَّم، ثم يخرج بعنوان الأسبوع', async () => {
  setEnv(); MD.resetModelDigest();
  const tables = world({ experts: [XA] }, [{ expert_id: XA, muted: [], delivery: { digest: 'weekly' } }]);
  const restore = install(tables);
  try {
    await withMail(async (mails) => {
      const r = await MD.modelDigest(at(TUE, 8));
      assertEquals(mails.map(toOf), ['team@program.sa']);
      assertEquals([r.sent, tables.model_submissions.find((s) => s.id === 's1')!.digested_at], [1, null]);
      MD.resetModelDigest();
      await MD.modelDigest(at(SUN, 8));
      const adv = mails.find((m) => toOf(m) === 'advisor@x.sa');
      assert(adv.subject.startsWith('ما سُلّم من نماذج هذا الأسبوع'), adv.subject);
      assert(adv.html.includes('منذ ملخصك الأسبوعي السابق') && adv.html.includes(LINE));
      assert(tables.model_submissions.find((s) => s.id === 's1')!.digested_at);
    });
  } finally { restore(); resetEnv(); }
});

Deno.test('ملخص «للاطلاع» مطفأ: لا يصل، ويُعلَّم ما فيه فلا يتراكم', async () => {
  setEnv(); MD.resetModelDigest();
  const tables = world({ experts: [XA] }, [{ expert_id: XA, muted: [], delivery: { digest: 'off' } }]);
  const restore = install(tables);
  try {
    await withMail(async (mails) => {
      await MD.modelDigest(at(TUE, 8));
      assertEquals(mails.map(toOf), ['team@program.sa']);
      assert(tables.model_submissions.find((s) => s.id === 's1')!.digested_at);
    });
  } finally { restore(); resetEnv(); }
});

// ── بريد الإدارة عن المبادرة ──
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const EP = U(960001), EC = U(960010);
function endWorld(dq: Row | null) {
  resetSettingsCache();
  const tables: Record<string, Row[]> = {
    app_settings: dq ? [{ key: 'decision_queue', value: dq }] : [],
    participants: [{ id: EP, full_name: 'قائد', email: 'leader@example.sa', is_demo: false, is_test: false, status: 'enrolled' }],
    capstones: [{ id: EP, participant_id: EP, status: 'submitted' }],
    cohorts: [{ id: EC, name: 'العامة', is_default: true, starts_on: '2026-01-01', ends_on: dayPlus(todayUtc(), -1) }],
    enrollments: [], experts: [], coaching_group_members: [], coaching_groups: [],
    audit_log: [], mail_events: [], mail_queue: [], participant_emails: [], participant_notifications: [], participant_mail_prefs: [],
  };
  const w = installFake(tables, { embed: (t, r, all) => (t === 'capstones' ? { participants: all.participants.find((x) => x.id === r.participant_id) || null } : null) });
  return { tables, restore: () => { w.restore(); resetSettingsCache(); } };
}
const notices = (t: Record<string, Row[]>) => t.audit_log.filter((r) => r.action === 'system.notify').map((r) => [r.entity_id, r.after?.digest, r.after?.ref]);

Deno.test('المعلّقة بعد انتهاء الدفعة: بريد مباشر للإدارة بالمفتاح المطفأ، وسطر في الملخص اليومي عبر «التوجيه» حين يُفعَّل', async () => {
  for (const [label, dq, mailed] of [['مطفأ', null, 1], ['عبر التوجيه', { admin_route: true }, 0]] as const) {
    setEnv();
    const w = endWorld(dq as Row | null);
    try {
      await withNet(async (calls) => {
        const r = await X.endPendingAlerts();
        assertEquals(r.sent, 1, label);
        const team = resendCalls(calls).filter((c) => [c.body?.to].flat().includes('team@program.sa'));
        assertEquals(team.length, mailed, label);
        assertEquals(notices(w.tables), mailed ? [] : [['capstone_end_pending', true, `participant:${EP}`]], label);
      });
    } finally { w.restore(); resetEnv(); }
  }
});

Deno.test('وثيقة بلا مستشار عبر «التوجيه»: سطر السجل بمعرّف المشارك وحده، والبريد احتياط Slack غير المضبوط باسمه في متنه', async () => {
  setEnv();
  const w = endWorld({ admin_route: true });
  try {
    await withNet(async (calls) => {
      assertEquals(await DQ.initiativeTeamMail('capstone_team_review', { subject: 'وثيقة مبادرة بانتظار مراجعتك: قائد', html: '<p>قائد</p>', about: EP }), 'routed');
      const mails = resendCalls(calls);
      assertEquals(mails.length, 1);
      assertEquals([mails[0].body.subject, [mails[0].body.to].flat()[0]], ['وثيقة مبادرة بانتظار مراجعتك: قائد', 'team@program.sa']);
      const [row] = w.tables.audit_log.filter((r) => r.action === 'system.notify');
      assertEquals([row.entity_id, row.after.ref, row.after.email], ['capstone_team_review', `participant:${EP}`, true]);
      assert(!JSON.stringify(row).includes('قائد'), 'لا اسم في سطر السجل');
    });
  } finally { w.restore(); resetEnv(); }
});

Deno.test('افتراضيات الإدارة في «التوجيه»: القيم فوق الافتراضي، وخبراء الرحلة المعتمدون، وعدد الممسَك الآن', async () => {
  const w = endWorld({ experts: [U(960099)], window_hours: 4 });
  w.tables.experts.push({ id: U(960099), full_name: 'د. منى', email: 'm@x.sa', status: 'active', roles: ['advisor'] });
  w.tables.participant_notifications.push({ id: 'h1', expert_id: U(960099), mail_held_at: '2026-12-01T00:00:00Z', mail_done_at: null });
  try {
    const v = await DQ.queueAdminView();
    assertEquals([v.values.enabled, v.values.window_hours, v.values.card_window_hours, v.values.admin_route, v.values.experts], [false, 4, 1, false, [U(960099)]]);
    assertEquals(v.experts.map((e: Row) => e.full_name), ['د. منى']);
    assert(!JSON.stringify(v.experts).includes('m@x.sa'), 'لا بريد في القائمة');
    assertEquals(v.held_now, 1);
  } finally { w.restore(); }
});
