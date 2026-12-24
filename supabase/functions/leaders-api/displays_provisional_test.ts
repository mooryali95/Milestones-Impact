// المستوى المبدئي في ما يُعرض (المرحلة أ2): الجهة تراه بكلمة «مبدئي» أو لا تراه، والشهادة بلا مساره، ومن لم تُحفظ قراءة دليله
// لا يصل القارئ من نتيجة قياسه شيء، من أي نقطة. ولا يتغير رد لا مبدئي فيه. قاعدة في الذاكرة بلا شبكة
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const { DEMO_MAIL_DOMAIN } = await import('./core.ts');
const CERT = await import('./certificates.ts');
const CO = await import('./coordinator.ts');
const F = await import('./file.ts');
const X = await import('./experts.ts');
const A = await import('./admin.ts');
const { participantsExport, coordParticipantsExport } = await import('./participants-export.ts');
const { resetFallbackCache } = await import('./fallback-advisor.ts');
const { resetSettingsCache } = await import('./settings.ts');
const L = await import('./labels.js');
const { stageOf } = await import('./participant-stage.js');
const { fullTimelineOf } = await import('./observations.js');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const DIMS = ['milestone', 'impact', 'leadership'];
const ORG = U(970001), C = U(970002), OPEN = U(970011), DONE = U(970012), EXAM = U(970021), REQ = U(970031);
// خبير جديد لكل عالم: قائمة «مشاركيه» تُحفظ ثوانيَ لكل خبير
let ADV = '', seq = 970200;
const AT = '2026-12-01T00:00:00Z', TITLE = 'عنوان مسار سري', PCT = 61.37;
const ago = (d: number) => new Date(Date.now() - d * 864e5).toISOString();

/** open: حال من بين يديك (approved كما كان، أو provisional) · read: حُفظت قراءة أدلته */
function world({ open = 'provisional', read = false }: { open?: 'provisional' | 'approved'; read?: boolean } = {}) {
  ADV = U(++seq);
  const person = (id: string, full_name: string, x: Row = {}) => ({ id, full_name, email: `${id.slice(-3)}@${DEMO_MAIL_DOMAIN}`, phone: '0500', job_title: 'مدير', status: 'placed', is_demo: false, is_test: false, merged_into: null,
    organization_id: ORG, organization_name: 'هيئة المثال', org_via: 'link', org_share_consented_at: AT, created_at: ago(40), joined_at: ago(40), last_login_at: ago(1), profile_completed_at: ago(39), ...x });
  const place = (participant_id: string, approved: boolean) => DIMS.map((dimension) => ({ participant_id, dimension, level: 'intermediate', source: approved ? 'admin' : 'provisional', approved_at: approved ? AT : null, decided_at: AT, assessment_id: EXAM }));
  const tables: Record<string, Row[]> = {
    participants: [person(OPEN, 'سارة'), person(DONE, 'خالد')],
    organizations: [{ id: ORG, name: 'هيئة المثال', status: 'active' }],
    cohorts: [{ id: C, name: 'دفعة الجهة', organization_id: ORG, status: 'running', is_default: false, starts_on: '2026-10-01', ends_on: null, program_id: 'prog', advisor_expert_id: ADV, team_enabled: true, created_at: ago(60) }],
    enrollments: [OPEN, DONE].map((participant_id) => ({ participant_id, cohort_id: C, status: 'active', created_at: ago(30) })),
    programs: [{ id: 'prog', is_default: true, name: 'البرنامج', archived_at: null, final_eval: null, capstone_settings: {} }], journey_stages: [], stage_requirements: [],
    placements: [...place(OPEN, open === 'approved'), ...place(DONE, true)],
    level_proofs: open === 'approved' ? [] : DIMS.map((dimension, i) => ({ id: U(970100 + i), participant_id: OPEN, dimension, status: read ? 'talk' : 'submitted', talk_reason: null, read_at: read ? AT : null, exam_level: 'intermediate', submitted_at: AT })),
    assessments: [{ id: EXAM, participant_id: OPEN, status: 'submitted', started_at: AT, submitted_at: AT, instruments: { kind: 'baseline', key: 'b' }, assessment_results: DIMS.map((dimension) => ({ dimension, level: 'intermediate', composite_pct: PCT })) }],
    assessment_results: DIMS.map((dimension) => ({ assessment_id: EXAM, dimension, level: 'intermediate', composite_pct: PCT })),
    tracks: [{ key: 'M2I2L2', title_ar: TITLE, title_en: 'Secret Track' }], track_profiles: [],
    experts: [{ id: ADV, email: 'adv@example.test', full_name: 'مستشار', status: 'active', roles: ['advisor'] }], cohort_experts: [],
    expert_requests: [{ id: REQ, participant_id: OPEN, expert_id: ADV, role: 'coach', dimension: 'leadership', status: 'accepted', accepted_at: AT, updated_at: AT, expires_at: ago(-5) }],
    consent_events: [{ id: U(970080), subject: 'expert', subject_id: ADV, kind: 'accept', version: '2099-01-01', created_at: AT }],
    app_settings: [], audit_log: [], capstones: [], final_evaluations: [], model_submissions: [], learning_models: [], participant_notifications: [], cohort_groups: [], cohort_group_members: [], raters: [],
    certificate_settings: [{ id: 1, enabled: true }], certificates: [], workshop_sessions: [], workshop_attendance: [], sponsor_requests: [], cohort_snapshots: [], nudges: [],
  };
  const byP = (t: Record<string, Row[]>, id: string) => { const p = t.participants.find((x) => x.id === id); return p && { ...p, placements: t.placements.filter((x) => x.participant_id === id) }; };
  const fake = installFake(tables, { embed: (n: string, r: Row, t: Record<string, Row[]>) => (n === 'participants' ? { placements: t.placements.filter((x) => x.participant_id === r.id) } : n !== 'assessments' && r.participant_id ? { participants: byP(t, r.participant_id) } : null) } as any);
  resetFallbackCache(); resetSettingsCache();
  return { tables, fake, e: tables.experts[0] as any };
}
const quiet = async <T>(fn: () => Promise<T>) => { const real = console.error; console.error = () => {}; try { return await fn(); } finally { console.error = real; } };
const run = async (o: Parameters<typeof world>[0], fn: (w: ReturnType<typeof world>) => Promise<void>) => { const w = world(o); try { await quiet(() => fn(w)); } finally { w.fake.restore(); } };
/** لا أثر لنتيجة القياس ولا لمستواها ولا لمساره في الرد كله */
const blind = (r: unknown, what: string) => { const s = JSON.stringify(r); for (const x of [TITLE, String(PCT), 'M2I2L2', '"intermediate"', '"المتوسط"', '"متوسط"']) assert(!s.includes(x), `${what}: ${x}`); };
const COORD = { id: U(970090), email: 'c@x', organization_id: ORG, permissions: { list: true, activity: true, scores: true, contact: true }, template: 'program' };

Deno.test('الكلمة من مصدر واحد: من يحمل الصف علامته لا تُقرأ حاله «معتمد المستوى»، وغيره كما كان', () => {
  const p = { status: 'placed', level_provisional: true };
  assertEquals([L.participantStatusAr(p), stageOf(p)], [L.PROVISIONAL_STATUS_AR, L.PROVISIONAL_STATUS_AR]);
  assertEquals(L.participantStatusAr({ status: 'placed' }), (L.PARTICIPANT_STATUS as Row).placed);
  assertEquals(L.participantStatusAr({ status: 'enrolled', level_provisional: true }), (L.PARTICIPANT_STATUS as Row).enrolled);
  assertEquals([L.markProvisional('متوسط', true), L.markProvisional('متوسط', false), L.markProvisional('' as any, true) || null], ['متوسط (مبدئي)', 'متوسط', null]);
});

Deno.test('الشهادة: مستواه غير مثبت فلا مسار فيها ولا تُمنع، ومن ثبت مساره كما كان', async () => {
  const snap = async (open: 'provisional' | 'approved') => { let out: any; await run({ open }, async (w) => { out = await CERT.demoPreview({ ...w.tables.participants[0], is_demo: true }); }); return out.certificate; };
  const no = await snap('provisional'), yes = await snap('approved');
  assertEquals([no.kind, no.track_ar ?? null, no.track_en ?? null], ['completion_success', null, null]);
  assert(!JSON.stringify(no).includes(TITLE));
  assertEquals([yes.track_ar, yes.track_en], [TITLE, 'Secret Track']);
  assertEquals({ ...no, track_ar: 0, track_en: 0, issued_at: 0, end: 0 }, { ...yes, track_ar: 0, track_en: 0, issued_at: 0, end: 0 });
});

Deno.test('لوحة الجهة: المبدئي بعلامته، ولا يُعدّ في «اعتُمد مسارهم» ولا في توزيع المسارات', async () => {
  await run({}, async () => {
    const d: any = await CO.dashboard(COORD);
    const row = (id: string) => d.participants.find((p: any) => p.id === id);
    assertEquals([row(OPEN).level_provisional, row(OPEN).approved, 'level_provisional' in row(DONE), row(DONE).approved], [true, false, false, true]);
    assertEquals([d.funnel.approved, d.kpis.approved, d.funnel.provisional, d.by_track], [1, 1, 1, { M2I2L2: 1 }]);
    assertEquals(stageOf({ ...row(OPEN), stage: null }), L.PROVISIONAL_STATUS_AR);
  });
  await run({ open: 'approved' }, async () => {
    const d: any = await CO.dashboard(COORD);
    assertEquals([d.funnel.approved, d.by_track], [2, { M2I2L2: 2 }]);
    assert(!/provisional|مبدئي/.test(JSON.stringify(d.participants) + JSON.stringify(d.funnel)));
  });
});

Deno.test('تفاصيل المشارك عند جهته وجهته في الإدارة: العلامة نفسها، والقمع بلا المبدئي', async () => {
  await run({}, async () => {
    const o: any = await A.org({ id: ORG });
    assertEquals(o.participants.filter((p: any) => p.level_provisional).map((p: any) => p.id), [OPEN]);
    assertEquals([o.funnel.approved, o.funnel.provisional, o.by_track], [1, 1, { M2I2L2: 1 }]);
    const v: any = await CO.dashboardFor({ ...COORD, permissions: { list: true } });
    assert(!JSON.stringify(v.participants).includes(TITLE), 'بلا صلاحية المستويات لا مسار أصلًا');
  });
});

const table = (r: any) => Object.fromEntries(r.rows.map((row: any[]) => [row[0], Object.fromEntries(r.columns.map((c: any, i: number) => [c.key, row[i]]))]));
Deno.test('التنزيل: الجهة والإدارة يصلهما المسار بكلمة «مبدئي»، والمستشار لا يصله مستوى من لم تُحفظ قراءته', async () => {
  const groups = ['identity', 'levels', 'status'];
  await run({}, async () => {
    const org = table(await coordParticipantsExport(COORD, { groups }));
    assertEquals([org['سارة'].track, org['سارة'].status, org['سارة'].leadership_level], [`${TITLE} (مبدئي)`, L.PROVISIONAL_STATUS_AR, 'متوسط (مبدئي)']);
    assertEquals([org['خالد'].track, org['خالد'].status, org['خالد'].leadership_level], [TITLE, (L.PARTICIPANT_STATUS as Row).placed, 'متوسط']);
    // الحالة وحدها بلا مجموعة القياس تقولها كذلك
    assertEquals(table(await participantsExport({ kind: 'admin', actor: 'm@x.sa', role: 'admin' }, { scope: 'all', groups: ['identity', 'status'] }))['سارة'].status, L.PROVISIONAL_STATUS_AR);
    const adv = table(await participantsExport({ kind: 'advisor', actor: 'adv@example.test', expertId: ADV } as any, { scope: 'cohort', cohort_id: C, groups }));
    assertEquals(adv['سارة'].track, L.LEVEL_HIDDEN_AR);
    blind(adv['سارة'], 'صف المستشار');
    assertEquals(adv['خالد'].track, TITLE);
  });
  await run({ read: true }, async () => {
    const adv = table(await participantsExport({ kind: 'advisor', actor: 'adv@example.test', expertId: ADV } as any, { scope: 'cohort', cohort_id: C, groups }));
    assertEquals(adv['سارة'].track, `${TITLE} (مبدئي)`, 'بعد حفظ القراءة يظهر بكلمته');
  });
});

Deno.test('الخبير قبل حفظ القراءة: لا قائمة ولا ملف ولا وثيقة ولا طلب يحمل نتيجة قياسه، وإجاباته مرفوضة بسبب واضح', async () => {
  await run({}, async ({ e, tables }) => {
    const roster: any = await F.participants(e);
    const mine = roster.items.find((x: any) => x.id === OPEN), other = roster.items.find((x: any) => x.id === DONE);
    assertEquals([mine.level_hidden, mine.level_provisional, mine.level_ar], [true, true, null]);
    blind(mine, 'roster');
    assert(other.level_ar && !('level_hidden' in other) && !('level_provisional' in other));
    const file: any = await F.participant(e, { id: OPEN });
    assertEquals([file.success, file.level_hidden, file.profile, file.assessments, file.effort, file.can.answers], [true, true, null, [], null, false]);
    blind(file, 'participant');
    const doc: any = await F.capstoneDoc(e, { participant_id: OPEN });
    assertEquals([doc.success, doc.doc.meta.level_hidden, doc.doc.meta.track_key], [true, true, null]);
    blind(doc, 'capstone-doc');
    const home: any = await X.portalDashboard(e);
    const req = home.requests.find((x: any) => x.id === REQ);
    assertEquals([req.level_ar, req.level_hidden], [null, true]);
    blind(home, 'dashboard');
    const err: any = await assertRejects(() => F.assessmentAnswers(e, { participant_id: OPEN, assessment_id: EXAM }));
    assertEquals([err.status, err.code, err.message], [403, 'level_hidden', 'تظهر إجاباته بعد قراءة دليله']);
    assertEquals(tables.audit_log.filter((x) => /answers/.test(x.action)), [], 'ولا يُكتب اطلاع لم يقع');
  });
});

Deno.test('بعد حفظ القراءة، ومع من لا مبدئي له: الملف والقائمة بنتائجه وبلا علامة حجب', async () => {
  for (const o of [{ read: true }, { open: 'approved' as const }]) {
    await run(o, async ({ e }) => {
      const mine = (await F.participants(e)).items.find((x: any) => x.id === OPEN);
      assert(mine.level_ar && !('level_hidden' in mine));
      assertEquals('level_provisional' in mine, 'read' in o);
      const file: any = await F.participant(e, { id: OPEN });
      assertEquals(['level_hidden' in file, file.assessments[0].results[0].composite_pct], [false, PCT]);
      const req = (await X.portalDashboard(e) as any).requests.find((x: any) => x.id === REQ);
      assertEquals([req.level_ar, 'level_hidden' in req], ['read' in o ? 'متوسط (مبدئي)' : 'متوسط', false]);
    });
  }
});

Deno.test('ملف الإدارة يبقى كاملًا وعليه علامة الطي حتى تُحفظ القراءة، ولا علامة لغير المبدئي', async () => {
  for (const [o, hidden] of [[{}, true], [{ read: true }, undefined], [{ open: 'approved' as const }, undefined]] as const) {
    await run(o, async () => {
      const r: any = await F.participantFile(OPEN, 'admin', { viewer: { email: 'm@x.sa' } });
      assertEquals(r.level_proof?.hidden, hidden);
      assert(JSON.stringify(r).includes(String(PCT)), 'البيانات كما هي للإدارة');
      assertEquals(r.participant.level_provisional, 'open' in o ? undefined : true);
    });
  }
});

Deno.test('ملفه عبر الزمن: «اعتُمد مستواه» حين تثبت الأطر كلها، لا حين يثبت واحد', () => {
  const at = (n: number) => DIMS.map((dimension, i) => ({ dimension, approved_at: i < n ? `2026-12-0${i + 1}T00:00:00Z` : null, source: i < n ? 'admin' : 'provisional' }));
  const has = (n: number) => JSON.stringify((fullTimelineOf as any)({ placements: at(n) })).includes('اعتُمد مستواه');
  assertEquals([has(1), has(3)], [false, true]);
});
