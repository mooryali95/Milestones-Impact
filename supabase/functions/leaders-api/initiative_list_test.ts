// قائمة المبادرات على الخادم (initiative-list.ts، تصور صفحة المبادرات المرحلة 1أ): صفحات لا تتداخل ولا تُسقط صفًا، وعدادات
// وجهية صادقة، و«لم يبدأ» داخل المجموعة، ونطاق الخبير مشاركوه وحدهم، والوضع القديم كما كان، وسطر تدقيق التنزيل. بقاعدة في الذاكرة
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const IL = await import('./initiative-list.ts');
// تعديل الجداول مباشرة في الاختبار ليس كتابة تمر بالخادم: تُفرغ ذاكرة المجموعة صراحة كما تفرغها الكتابة (list-cache.ts)
const { invalidateListCache } = await import('./list-cache.ts');
const { myParticipantIds } = await import('./advisor.ts');
const { CHARTER_KEY } = await import('./capstone.js');
const { INITIATIVE_STAGE_KEYS } = await import('./capstone-stage.js');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const O1 = U(970001), O2 = U(970002), C0 = U(970010), C1 = U(970011), E = U(970020), M = U(970030);
const DAY = 86400000;
const iso = (ms: number) => new Date(Date.now() + ms).toISOString();

// n مشارك على جهتين، ومراحل الوثيقة كلها بالتناوب: لم يبدأ، بطاقة، فصول، مقدَّمة، معادة، مقيَّمة، معتمدة. وحساب عرض لا يُعدّ
function world(n = 130) {
  const people: Row[] = [], caps: Row[] = [], subs: Row[] = [], enr: Row[] = [];
  const cycle = ['none', 'card', 'draft', 'submitted', 'returned', 'accepted', 'approved'];
  for (let i = 1; i <= n; i++) {
    const id = U(971000 + i), kind = cycle[i % cycle.length];
    people.push({ id, full_name: `قائد ${String(i).padStart(3, '0')}`, email: `p${i}@example.sa`, organization_id: i % 2 ? O1 : O2, organization_name: i % 2 ? 'جهة أ' : 'جهة ب', work_scope: 'project', is_demo: false, is_test: false, status: 'enrolled' });
    // جهة أ ملحقة بدفعتها ذات المستشار، وجهة ب في العامة بلا مستشار
    if (i % 2) enr.push({ id: U(973000 + i), participant_id: id, cohort_id: C1, status: 'active', created_at: '2026-01-02T00:00:00Z' });
    if (kind !== 'none') subs.push({ id: U(972000 + i), participant_id: id, model_id: M, answers: { title: `مبادرة ${i}` }, status: 'submitted' });
    if (!['none', 'card'].includes(kind)) {
      caps.push({ id, participant_id: id, status: kind, readiness: 50, revisions: 0, submitted_at: kind === 'draft' ? null : iso(-(i % 20) * DAY), reviewed_at: ['returned', 'accepted', 'approved'].includes(kind) ? iso(-(i % 9) * DAY) : null,
        reviewed_by: ['returned', 'accepted', 'approved'].includes(kind) ? 'adv@example.sa' : null, score: kind === 'accepted' || kind === 'approved' ? 70 : null, sponsor_status: null, doc_options: {} });
    }
  }
  people.push({ id: U(979999), full_name: 'عرض', organization_id: O1, organization_name: 'جهة أ', is_demo: true, is_test: false });
  caps.push({ id: U(979999), participant_id: U(979999), status: 'submitted', submitted_at: iso(-DAY), doc_options: {} });
  const tables: Record<string, Row[]> = {
    participants: people, capstones: caps, model_submissions: subs,
    learning_models: [{ id: M, key: CHARTER_KEY, title_ar: 'بطاقة المبادرة' }],
    cohorts: [
      { id: C0, name: 'العامة', is_default: true, organization_id: null, starts_on: '2026-01-01', ends_on: null, advisor_expert_id: null },
      { id: C1, name: 'دفعة أ', is_default: false, organization_id: O1, starts_on: '2026-01-01', ends_on: null, advisor_expert_id: E },
    ],
    experts: [{ id: E, full_name: 'منى القحطاني', email: 'mona@example.sa', status: 'active', roles: ['advisor'] }],
    enrollments: enr, cohort_group_members: [], cohort_groups: [], app_settings: [], audit_log: [], placements: [],
  };
  installFake(tables, {
    embed: (t, r, all) => (t === 'model_submissions' ? { learning_models: all.learning_models.find((x) => x.id === r.model_id) || null } : null),
  });
  return { tables, n };
}
const ids = (r: any) => r.rows.map((x: Row) => x.participant_id);

Deno.test('الصفحات: per=50 تمشي المجموعة كلها بلا تداخل ولا سقوط، والعرض خارجها، والترتيب مستقر', async () => {
  const { n } = world(130);
  const seen: string[] = [];
  let total = 0, pages = 0;
  for (let page = 1; ; page++) {
    const r: any = await IL.listInitiatives({ kind: 'admin' }, { page, per: 50, sort: 'name' });
    total = r.total; pages = r.pages;
    seen.push(...ids(r));
    if (page >= r.pages) break;
  }
  assertEquals(total, n);
  assertEquals(pages, 3);
  assertEquals(new Set(seen).size, n);
  assertEquals(seen.includes(U(979999)), false);
  const again: any = await IL.listInitiatives({ kind: 'admin' }, { page: 1, per: 50, sort: 'name' });
  assertEquals(ids(again), seen.slice(0, 50));
});

Deno.test('العدادات الوجهية: مجموع المراحل يساوي الكل بلا فلتر مرحلة، ولم يبدأ والبطاقة داخلها، وكل بعد بغير شرطه', async () => {
  world(70);
  const r: any = await IL.listInitiatives({ kind: 'admin' }, { page: 1, per: 10 });
  assertEquals(Object.keys(r.counts.stages), [...INITIATIVE_STAGE_KEYS]);
  assertEquals(Object.values(r.counts.stages).reduce((a: number, x: any) => a + x, 0), r.total);
  assertEquals([r.counts.stages.not_started, r.counts.stages.card, r.counts.stages.chapters], [10, 10, 10]);
  const s: any = await IL.listInitiatives({ kind: 'admin' }, { page: 1, per: 10, stage: 'submitted' });
  assertEquals(s.total, 10);
  assert(s.rows.every((x: Row) => x.initiative_stage === 'submitted'));
  // فلتر المرحلة لا يغيّر عدادات المراحل، وفلتر الجهة يغيّرها
  assertEquals(s.counts.stages, r.counts.stages);
  const o: any = await IL.listInitiatives({ kind: 'admin' }, { page: 1, per: 10, org: O1 });
  assertEquals(Object.values(o.counts.stages).reduce((a: number, x: any) => a + x, 0), o.total);
  assert(o.total < r.total);
  assertEquals(r.facets.orgs.map((x: Row) => x.id).sort(), [O1, O2].sort());
  // view وstatus القديمان يُترجمان إلى المرحلة
  assertEquals((await IL.listInitiatives({ kind: 'admin' }, { page: 1, view: 'submitted' }) as any).total, 10);
});

Deno.test('البحث على الخادم بالاسم والجهة واسم المبادرة، بنص مطبَّع', async () => {
  world(30);
  const r: any = await IL.listInitiatives({ kind: 'admin' }, { page: 1, q: 'مبادره 15' });
  assertEquals(r.rows.map((x: Row) => x.initiative), ['مبادرة 15']);
  assertEquals((await IL.listInitiatives({ kind: 'admin' }, { page: 1, q: 'جهة ب' }) as any).total, 15);
});

Deno.test('نطاق الخبير: مشاركوه وحدهم (myParticipantIds) ولو أُرسلت جهة أخرى في الجسم', async () => {
  world(40);
  const mine = (await myParticipantIds(E)).sort();
  assert(mine.length > 0 && mine.length < 40);
  const r: any = await IL.listInitiatives({ kind: 'xp', expertId: E }, { page: 1, per: 100 });
  assertEquals(ids(r).sort(), mine);
  const other: any = await IL.listInitiatives({ kind: 'xp', expertId: E }, { page: 1, per: 100, org: O2 });
  assertEquals(ids(other).sort(), mine);
});

Deno.test('الوضع القديم (بلا page): capstones وcap وtruncated، وما بدأ وحده، والمراجع وحالته', async () => {
  world(28);
  const r: any = await IL.listInitiatives({ kind: 'admin' }, {});
  assertEquals([r.cap, r.truncated], [300, false]);
  assertEquals(r.capstones.length, 24);
  assertEquals(r.total, 24);
  assert(r.capstones.every((x: Row) => x.initiative_stage !== 'not_started'));
  const sub: any = await IL.listInitiatives({ kind: 'admin' }, { status: 'submitted' });
  assertEquals(sub.capstones.length, 4);
  // جهة أ لها مستشار دفعتها، وجهة ب بلا أحد
  assertEquals(new Set(sub.capstones.map((x: Row) => x.reviewer?.state)), new Set(['assigned', 'none']));
  assert(sub.capstones.some((x: Row) => x.reviewer?.name === 'منى القحطاني'));
});

Deno.test('التنزيل: سطر capstones.export ولو قُص، والعدد ما أُعيد، والبحث بطوله، و«عرض فقط» بلا تواصل', async () => {
  const { tables } = world(30);
  const writer = { email: 'w@x.sa', role: 'admin', id: 'a1' } as any;
  const viewer = { email: 'v@x.sa', role: 'viewer', id: 'a2' } as any;
  const w: any = await IL.exportInitiatives({ kind: 'admin', admin: writer }, { q: 'قائد', stage: 'submitted', bogus: 'x' });
  assertEquals(w.rows.length, 4);
  assert(w.rows.every((x: Row) => typeof x.email === 'string'));
  const v: any = await IL.exportInitiatives({ kind: 'admin', admin: viewer }, {});
  assert(v.rows.every((x: Row) => x.email == null && x.phone == null));
  const lines = tables.audit_log.filter((x) => x.action === 'capstones.export');
  assertEquals(lines.length, 2);
  assertEquals(lines[0].actor, 'w@x.sa');
  assertEquals(lines[0].after.count, 4);
  assertEquals(lines[0].after.filters, { stage: 'submitted', sort: 'at', q_len: 4 });
  assertEquals(JSON.stringify(lines[0]).includes('قائد'), false);
});

Deno.test('تنزيل الخبير: نطاقه، وسطره بصفة المستشار، ولا بريد', async () => {
  const { tables } = world(30);
  const r: any = await IL.exportInitiatives({ kind: 'xp', expert: { id: E, email: 'mona@example.sa' } }, {});
  const line = tables.audit_log.find((x) => x.action === 'capstones.export')!;
  assertEquals([line.actor_type, line.actor, line.after.as, line.after.count], ['system', 'expert:mona@example.sa', 'advisor', r.rows.length]);
  assert(r.rows.length > 0 && r.rows.every((x: Row) => !('email' in x)));
});

Deno.test('التنزيل المقصوص يكتب سطره وعليه truncated', async () => {
  const { tables } = world(40);
  const r: any = await IL.exportInitiatives({ kind: 'admin', admin: { email: 'w@x.sa', role: 'admin' } as any }, {}, 25);
  assertEquals([r.truncated, r.rows.length, r.total], [true, 25, 40]);
  const line = tables.audit_log.find((x) => x.action === 'capstones.export')!;
  assertEquals([line.after.truncated, line.after.count], [true, 25]);
});

Deno.test('طابور التنقل (ids:1، المرحلة 2): ترتيب المعرّفات للمجموعة كلها يطابق ترتيب الصفحات عبر حدودها، وبلا ids لا يُرسل', async () => {
  world(130);
  for (const body of [{ sort: 'name' }, { sort: '-at', stage: 'submitted' }, { sort: 'waited' }]) {
    const seen: string[] = [];
    for (let page = 1; ; page++) {
      const r: any = await IL.listInitiatives({ kind: 'admin' }, { ...body, page, per: 7 });
      seen.push(...ids(r));
      if (page >= r.pages) break;
    }
    const q: any = await IL.listInitiatives({ kind: 'admin' }, { ...body, page: 1, per: 1, ids: 1 });
    assertEquals(q.ids, seen);
    assertEquals(q.ids_truncated, false);
    assertEquals(q.total, seen.length);
  }
  const plain: any = await IL.listInitiatives({ kind: 'admin' }, { page: 1, per: 5 });
  assertEquals('ids' in plain, false);
});

// المرحلة 4: التجميع من المجموعة المفلترة كلها، ومهل الانتظار لكل طرف من إعداد البرنامج، و«قرره» باسم المستشار
Deno.test('4 التجميع: عدّ المجموعات يساوي المجموع، والصفوف بالمجموعة ثم بالترتيب عبر الصفحات، ومفتاح مجهول بلا تجميع', async () => {
  world(70);
  for (const group of ['org', 'cohort', 'reviewer', 'stage']) {
    const r: any = await IL.listInitiatives({ kind: 'admin' }, { page: 1, per: 100, group });
    assertEquals(r.group, group);
    assertEquals(r.groups.reduce((a: number, g: Row) => a + g.count, 0), r.total);
    const keys = r.rows.map((x: Row) => x.group_key);
    // كل مجموعة متصلة في الصفوف وبترتيب groups
    assertEquals([...new Set(keys)], r.groups.map((g: Row) => g.key));
  }
  const s: any = await IL.listInitiatives({ kind: 'admin' }, { page: 1, per: 100, group: 'stage', org: O1 });
  assertEquals(s.groups.reduce((a: number, g: Row) => a + g.count, 0), s.total);
  const none: any = await IL.listInitiatives({ kind: 'admin' }, { page: 1, per: 10, group: 'bad' });
  assertEquals(none.groups, undefined);
});

Deno.test('4 مهل الانتظار: المقدَّمة للمراجع والمعادة للمشارك، والمهلة من البرنامج، وعلم «تجاوز المهلة»', async () => {
  const { tables } = world(70);
  tables.programs = [{ id: 'prog-default', is_default: true, capstone_settings: {} }];
  invalidateListCache();
  const r: any = await IL.listInitiatives({ kind: 'admin' }, { page: 1, per: 100 });
  for (const x of r.rows as Row[]) {
    if (x.initiative_stage === 'submitted') assertEquals([x.waiting.party, x.waiting.limit, x.waiting.over], ['reviewer', 7, x.waited_days > 7]);
    else if (x.initiative_stage === 'returned') assertEquals([x.waiting.party, x.waiting.limit], ['participant', 14]);
    else assertEquals(x.waiting, null);
  }
  const over = r.rows.filter((x: Row) => x.waiting?.over).length;
  assert(over > 0);
  assertEquals(r.counts.flags.over_sla, over);
  // برنامج بمهلة مراجع 30 يومًا: لا تجاوز للمقدَّمة
  tables.programs[0].capstone_settings = { sla_reviewer_days: 30, sla_participant_days: 1 };
  invalidateListCache();
  const t: any = await IL.listInitiatives({ kind: 'admin' }, { page: 1, per: 100 });
  assertEquals(t.rows.filter((x: Row) => x.initiative_stage === 'submitted' && x.waiting.over).length, 0);
  assert(t.rows.some((x: Row) => x.initiative_stage === 'returned' && x.waiting.limit === 1));
  const f: any = await IL.listInitiatives({ kind: 'admin' }, { page: 1, per: 100, flag: 'over_sla' });
  assert(f.rows.every((x: Row) => x.waiting?.over));
});

Deno.test('4 «قرره»: اسم المستشار من سطر القرار، والإدارة بصفتها بلا اسم ولا بريد', async () => {
  const { tables } = world(14);
  const ret = tables.capstones.filter((c) => c.status === 'returned' || c.status === 'accepted');
  assert(ret.length >= 2);
  tables.audit_log.push({ id: U(978001), entity_id: ret[0].participant_id, action: 'capstone.return', actor: 'mona@example.sa', actor_type: 'system', after: { as: 'advisor' }, created_at: iso(-DAY) });
  tables.audit_log.push({ id: U(978002), entity_id: ret[1].participant_id, action: 'capstone.accept', actor: 'boss@example.sa', actor_type: 'admin', after: { as: 'admin' }, created_at: iso(-DAY) });
  const r: any = await IL.listInitiatives({ kind: 'admin' }, { page: 1, per: 100 });
  const by = new Map(r.rows.map((x: Row) => [x.participant_id, x]));
  assertEquals([(by.get(ret[0].participant_id) as Row).decided_by, (by.get(ret[0].participant_id) as Row).decider_name], ['advisor', 'منى القحطاني']);
  assertEquals([(by.get(ret[1].participant_id) as Row).decided_by, (by.get(ret[1].participant_id) as Row).decider_name], ['admin', null]);
  assert(!JSON.stringify(r.rows).includes('boss@example.sa'));
});

Deno.test('حالة البطاقة لكل صف له بطاقة (تصور البطاقة والوثيقة، المرحلة 3): فلترها، و«بطاقة معتمدة ولم تُقدَّم الوثيقة»، وتفصيل «البطاقة» كما كان', async () => {
  const { tables } = world(70);
  const before: any = await IL.listInitiatives({ kind: 'admin' }, { page: 1, per: 100 });
  // كل البطاقات معتمدة: «البطاقة» و«الفصول» في العرض الجاهز، وما قُدّم خارجه
  for (const s of tables.model_submissions) s.status = 'reviewed';
  invalidateListCache();
  const r: any = await IL.listInitiatives({ kind: 'admin' }, { page: 1, per: 100 });
  assertEquals(r.counts.stages, before.counts.stages);
  assertEquals(r.counts.cards.approved, r.counts.stages.card);
  assertEquals(Object.values(r.counts.cards).reduce((a: number, x: any) => a + x, 0), r.counts.stages.card);
  const chapters = r.rows.find((x: Row) => x.initiative_stage === 'chapters');
  assertEquals(chapters.card_state, 'approved');
  assertEquals(r.rows.find((x: Row) => x.initiative_stage === 'not_started').card_state, null);
  assertEquals(r.counts.flags.card_ready, r.counts.stages.card + r.counts.stages.chapters);
  const ready: any = await IL.listInitiatives({ kind: 'admin' }, { page: 1, per: 100, flag: 'card_ready' });
  assertEquals(ready.total, r.counts.flags.card_ready);
  assert(ready.rows.every((x: Row) => ['card', 'chapters'].includes(x.initiative_stage)));
  // فلتر الحالة مع «البطاقة»: عدده تفصيلها، والتفصيل لا يتغير بالفلتر
  const picked: any = await IL.listInitiatives({ kind: 'admin' }, { page: 1, per: 100, stage: 'card', card: 'approved' });
  assertEquals(picked.total, r.counts.cards.approved);
  assertEquals(picked.counts.cards, r.counts.cards);
  const none: any = await IL.listInitiatives({ kind: 'admin' }, { page: 1, per: 100, stage: 'card', card: 'waiting' });
  assertEquals(none.total, 0);
});

Deno.test('توحيد الفلاتر 2: عدّ الأعلام على الصفحة كلها لا بالمرحلة المختارة، والمراحل بالعلم المختار', async () => {
  const { tables } = world(70);
  for (const s of tables.model_submissions) s.status = 'reviewed';
  invalidateListCache();
  const all: any = await IL.listInitiatives({ kind: 'admin' }, { page: 1, per: 10 });
  const ch: any = await IL.listInitiatives({ kind: 'admin' }, { page: 1, per: 10, stage: 'chapters' });
  // «بطاقة معتمدة ولم تُقدَّم الوثيقة» تعدّ البطاقة والفصول معًا ولو اختيرت «الفصول»
  assertEquals(ch.counts.flags, all.counts.flags);
  assertEquals(ch.counts.flags.card_ready, all.counts.stages.card + all.counts.stages.chapters);
  // الجهة تبقى شرطًا على الأعلام
  const o: any = await IL.listInitiatives({ kind: 'admin' }, { page: 1, per: 10, stage: 'chapters', org: O1 });
  assert(o.counts.flags.card_ready < all.counts.flags.card_ready);
});

Deno.test('توحيد الفلاتر 6: rows_only بلا عدادات ولا خيارات، وذاكرة المجموعة تُقرأ وتُفرغ بالكتابة وبطلب fresh', async () => {
  const { tables } = world(30);
  const full: any = await IL.listInitiatives({ kind: 'admin' }, { page: 1, per: 10, sort: 'name' });
  assert(full.counts && full.facets);
  const p2: any = await IL.listInitiatives({ kind: 'admin' }, { page: 2, per: 10, sort: 'name', rows_only: 1 });
  assertEquals([p2.counts, p2.facets, p2.rows_only, p2.total], [undefined, undefined, true, full.total]);
  assertEquals(p2.rows.length, 10);
  // تعديل مباشر بلا كتابة: الذاكرة تعرض المجموعة المحفوظة، وfresh يقرأ من القاعدة
  const victim = tables.participants.find((p) => !p.is_demo)!;
  tables.participants.splice(tables.participants.indexOf(victim), 1);
  const cached: any = await IL.listInitiatives({ kind: 'admin' }, { page: 1, per: 10 });
  assertEquals(cached.total, full.total);
  const fresh: any = await IL.listInitiatives({ kind: 'admin' }, { page: 1, per: 10, fresh: 1 });
  assertEquals(fresh.total, full.total - 1);
  // كتابة عبر القاعدة تفرغ الذاكرة
  tables.participants.push(victim);
  const { db } = await import('./core.ts');
  await db.from('app_settings').insert({ key: 'x', value: {} });
  const after: any = await IL.listInitiatives({ kind: 'admin' }, { page: 1, per: 10 });
  assertEquals(after.total, full.total);
});

Deno.test('عند من المبادرة الآن (التصميم المعتمد 2026-12-24): خانة لكل صف، ومجموعها الكل، والملخص بلا فلاتر، وللإدارة وحدها', async () => {
  world(70);
  const r: any = await IL.listInitiatives({ kind: 'admin' }, { page: 1, per: 100 });
  const sum = (o: Record<string, number>) => Object.values(o).reduce((a, n) => a + n, 0);
  assertEquals(sum(r.counts.turns), r.total);
  assertEquals(r.summary.turns, r.counts.turns);
  assert(r.rows.every((x: Row) => typeof x.turn === 'string'));
  for (const k of Object.keys(r.counts.turns)) {
    const t: any = await IL.listInitiatives({ kind: 'admin' }, { page: 1, per: 100, view: k });
    assertEquals([k, t.total], [k, r.counts.turns[k]]);
    // التبويب المختار لا يغيّر أعداد التبويبات ولا المراحل ولا الملخص
    assertEquals([t.counts.turns, t.counts.stages, t.summary], [r.counts.turns, r.counts.stages, r.summary]);
  }
  const o: any = await IL.listInitiatives({ kind: 'admin' }, { page: 1, per: 100, org: O1 });
  assertEquals(o.summary, r.summary);
  assertEquals(sum(o.counts.turns), o.total);
  const x: any = await IL.listInitiatives({ kind: 'xp', expertId: E }, { page: 1, view: 'mine' });
  assert(x.total > 0 && x.summary === undefined && x.rows.every((y: Row) => !('turn' in y)));
});
