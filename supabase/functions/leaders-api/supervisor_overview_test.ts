// «نظرة المشرف» (قرار المالك 2026-11-30): المشرف العام يرى كل المشاركين بمحكّميهم، والخبير العادي نطاقه وحده،
// والاستشارة المعروضة على غيره لا تصله، وإعادة الإسناد للمشرف العام وحده
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
const { db } = await import('./core.ts');
const { isSupervisor, overview, overviewAct } = await import('./supervisor.ts');
const { resetFallbackCache } = await import('./fallback-advisor.ts');
const { overviewOf } = await import('./supervisor-view.js');

type Row = Record<string, any>;
const FB = '00000000-0000-0000-0000-0000000000fb';
const ADV = '00000000-0000-0000-0000-0000000000a1';

function install(tables: Record<string, Row[]>, fail: (t: string) => boolean = () => false) {
  const from = (table: string) => {
    const filters: ((r: Row) => boolean)[] = [];
    let range: [number, number] | null = null;
    let single = false;
    const run = () => {
      if (fail(table)) return { data: null, error: { code: 'XX000', message: 'boom' } };
      let rows = (tables[table] || []).filter((r) => filters.every((f) => f(r)));
      if (table === 'cohort_group_members') {
        rows = rows.map((r) => ({ ...r, cohort_groups: { advisor_expert_id: (tables.cohort_groups || []).find((g) => g.id === r.group_id)?.advisor_expert_id ?? null } }));
      }
      if (range) rows = rows.slice(range[0], range[1] + 1);
      return { data: single ? rows[0] ?? null : rows, error: null };
    };
    const q: any = {
      select: () => q, order: () => q, limit: () => q,
      eq: (c: string, v: unknown) => { filters.push((r) => (r[c] ?? null) === v || (v === false && !r[c])); return q; },
      in: (c: string, vs: unknown[]) => { filters.push((r) => vs.includes(r[c])); return q; },
      not: (c: string, op: string, v: unknown) => { if (op === 'is' && v === null) filters.push((r) => r[c] != null); return q; },
      range: (f: number, t: number) => { range = [f, t]; return q; },
      maybeSingle: () => { single = true; return q; },
      then: (ok: (x: unknown) => unknown, bad: (e: unknown) => unknown) => Promise.resolve(run()).then(ok, bad),
    };
    return q;
  };
  Object.assign(db as any, { from });
  resetFallbackCache();
  return { restore: () => { delete (db as any).from; resetFallbackCache(); } };
}

const OLD = new Date(Date.now() - 10 * 864e5).toISOString();
const NEW = new Date().toISOString();
function world(): Record<string, Row[]> {
  return {
    app_settings: [{ key: 'fallback_advisor', value: { expert_id: FB } }],
    experts: [
      { id: FB, full_name: 'المشرف', email: 'fb@example.test', status: 'active', roles: ['advisor'] },
      { id: ADV, full_name: 'محكّم', email: 'a@example.test', status: 'active', roles: ['advisor'] },
    ],
    cohorts: [
      { id: 'open', name: 'المفتوحة', is_default: true, organization_id: null, status: 'running', advisor_expert_id: null, created_at: '2026-10-01' },
      { id: 'cA', name: 'دفعة أ', is_default: false, organization_id: 'A', status: 'running', advisor_expert_id: ADV, starts_on: '2026-11-01' },
    ],
    participants: [
      { id: 'p1', full_name: 'سالم', organization_id: null, is_demo: false },
      { id: 'p2', full_name: 'نورة', organization_id: 'A', organization_name: 'جهة أ', is_demo: false },
      { id: 'p3', full_name: 'تجريبي', organization_id: null, is_demo: true },
    ],
    enrollments: [{ id: 'e1', participant_id: 'p2', cohort_id: 'cA', status: 'active', created_at: '2026-11-05' }], cohort_groups: [], cohort_group_members: [],
    model_submissions: [
      { id: 's1', participant_id: 'p1', status: 'submitted', submitted_at: OLD, learning_models: { key: 'initiative-charter', title_ar: 'بطاقة المبادرة' } },
      { id: 's2', participant_id: 'p2', status: 'submitted', submitted_at: NEW, learning_models: { key: 'm2', title_ar: 'نموذج' } },
    ],
    capstones: [], feedback_cycles: [], peer_requests: [],
    expert_requests: [{ id: 'r1', participant_id: 'p2', role: 'coach', status: 'offered', expert_id: FB, created_at: NEW }],
  };
}

Deno.test('نظرة المشرف: المشرف العام يرى الكل بمحكّميهم والمتأخر أولًا', async () => {
  const f = install(world());
  try {
    const r: any = await overview({ id: FB, email: 'fb@example.test', status: 'active', roles: ['advisor'] });
    assert(r.supervisor);
    assertEquals(r.items.map((x: any) => x.id), ['s1', 's2', 'r1']);
    assertEquals(r.items[0].kind, 'model_gate');
    assert(r.items[0].late > 0);
    assertEquals(r.items[0].judge, 'المشرف العام');
    assertEquals(r.items[1].judge, 'محكّم');
    assert(r.items.every((x: any) => x.participant_id !== 'p3'));
  } finally { f.restore(); }
});

Deno.test('نظرة المشرف: الخبير العادي نطاقه وحده، ولا يرى استشارة غيره ولا زر إعادة الإسناد', async () => {
  const f = install(world());
  try {
    const e = { id: ADV, email: 'a@example.test', status: 'active', roles: ['advisor'] };
    const r: any = await overview(e);
    assertEquals(r.supervisor, false);
    assertEquals(r.items.map((x: any) => x.id), ['s2']);
    assert(r.items.every((x: any) => !x.actions.includes('reassign')));
    await assertRejects(() => overviewAct(e, { kind: 'consultation', id: 'r1', action: 'reassign', note: 'سبب كاف' }));
  } finally { f.restore(); }
});

Deno.test('overviewOf: التصفية بالنوع والمحكّم، ووسم تجاوز المهلة', () => {
  const people = [{ id: 'p', name: 'أ', judge_id: 'j', judge: 'ج', cohort_id: 'c' }, { id: 'q', name: 'ب', judge_id: 'k', judge: 'ك', cohort_id: 'c' }];
  const old = new Date(Date.now() - 8 * 864e5).toISOString();
  const items = [{ kind: 'model', id: '1', participant_id: 'p', at: old }, { kind: 'f360', id: '2', participant_id: 'q', at: new Date().toISOString() }, { kind: 'model_gate', id: '3', participant_id: 'p', at: old }];
  const all = overviewOf({ items, people });
  // النموذج للقراءة لا يتأخر أبدًا (تصور أرقام الخبير، المرحلة 1)، والبطاقة تتأخر بمهلتها
  assertEquals(all.items[0].id, '3');
  assertEquals(all.items[0].late_ar, 'تجاوز المهلة بـ5 أيام');
  assertEquals(all.items.find((x: any) => x.id === '1')?.late, 0);
  assertEquals([all.blocking, all.blocking_late, all.reading, all.late], [2, 1, 1, 1]);
  assertEquals(overviewOf({ items, people, filters: { judge: 'k' } }).items.map((x: any) => x.id), ['2']);
  assertEquals(overviewOf({ items, people, filters: { kind: 'model' } }).items.map((x: any) => x.id), ['1']);
});

Deno.test('نظرة المشرف: تحديث الوثيقة المعتمدة المرسل للقرار يظهر، وما لم يُرسل بعد لا ينتظر أحدًا', async () => {
  const w: any = world();
  w.capstones = [
    { participant_id: 'p1', status: 'approved', pending_update: { reason: 'سبب', at: OLD, sent_at: OLD } },
    { participant_id: 'p2', status: 'approved', pending_update: { reason: 'سبب', at: NEW } },
  ];
  const f = install(w);
  try {
    const r: any = await overview({ id: FB, email: 'fb@example.test', status: 'active', roles: ['advisor'] });
    const up = r.items.filter((x: any) => x.kind === 'core_update');
    assertEquals(up.map((x: any) => x.participant_id), ['p1']);
    assertEquals(up[0].kind_ar, 'تحديث وثيقة معتمدة');
    assertEquals(up[0].actions, []);
  } finally { f.restore(); }
});

// المرحلة 5 من تصور لوحة الإدارة (2026-12-14): ما ينتظر كل محكّم والمتأخر منه في نظرة المشرف من backlogOf نفسه في طابور الإدارة
Deno.test('overviewOf: ينتظر ومتأخر كل محكّم يساويان طابور الإدارة (backlogOf)، و«بلا محكّم» صف وحده', async () => {
  const { backlogOf } = await import('./expert-counts.js');
  const NOW5 = Date.parse('2026-12-14T12:00:00Z');
  const ago5 = (d: number) => new Date(NOW5 - d * 864e5).toISOString();
  const people = [
    { id: 'p1', name: 'أ', judge_id: 'e1', judge: 'خبير أ', cohort_id: 'c1' },
    { id: 'p2', name: 'ب', judge_id: 'e2', judge: 'خبير ب', cohort_id: 'c1' },
    { id: 'p3', name: 'ج', judge_id: null, judge: '', cohort_id: 'c2' },
  ];
  const items = [
    { kind: 'capstone', id: 'p1', participant_id: 'p1', at: ago5(1) },
    { kind: 'model_gate', id: 'g1', participant_id: 'p1', at: ago5(20) },
    { kind: 'model', id: 'm1', participant_id: 'p1', at: ago5(40) },
    { kind: 'final', id: 'f2', participant_id: 'p2', at: ago5(5) },
    { kind: 'capstone', id: 'p3', participant_id: 'p3', at: ago5(30) },
  ];
  const o: any = overviewOf({ items, people, now: NOW5 });
  for (const b of backlogOf(items, people, NOW5)) {
    const j = o.judges.find((x: any) => x.id === b.id);
    assertEquals([j.pending, j.late], [b.open, b.overdue], b.name);
  }
  assertEquals(o.judges.find((x: any) => x.id === 'e1').reading, 1);
  const none = o.judges.find((x: any) => !x.id);
  assertEquals([none.pending, none.late], [1, 1]);
  const c2: any = overviewOf({ items, people, filters: { cohort: 'c2' }, now: NOW5 });
  assert(!c2.judges.some((x: any) => x.id === 'e1'));
});

Deno.test('التصرف من النظرة: القرار في decision، والاسم السابق يُقبل كلمةَ قرار معروفة وحدها، وصفة المشرف للوحة', async () => {
  const f = install(world());
  try {
    const fb = { id: FB, email: 'fb@example.test', status: 'active', roles: ['advisor'] };
    const adv = { id: ADV, email: 'a@example.test', status: 'active', roles: ['advisor'] };
    // تصل قاعدة النوع نفسها بالاسمين: الإعادة بلا ملاحظة تُرفض برسالتها لا بـ«إجراء غير متاح»
    for (const b of [{ decision: 'return' }, { action: 'return' }, { decision: 'return', action: 'xp.overview-act' }]) {
      await assertRejects(() => overviewAct(fb, { kind: 'model_gate', id: 's1', note: '', ...b }), Error, 'اكتب ملاحظتك');
    }
    for (const b of [{}, { action: 'xp.overview-act' }, { decision: 'delete' }, { decision: 'toString' }]) {
      await assertRejects(() => overviewAct(fb, { kind: 'model_gate', id: 's1', note: 'ملاحظة كافية', ...b }), Error, 'إجراء غير متاح لهذا البند');
    }
    assertEquals([await isSupervisor(fb), await isSupervisor(adv)], [true, false]);
  } finally { f.restore(); }
  const down = install(world(), (t) => t === 'app_settings');
  try { assertEquals(await isSupervisor({ id: FB, status: 'active', roles: ['advisor'] }), null, 'تعذّر القراءة مجهول لا «خبير»'); } finally { down.restore(); }
});

Deno.test('نظرة المشرف: الاستشارة على خبيرها لا على مستشار الدفعة، وبلا خبير مطابق على المشرف العام', async () => {
  const w = world();
  w.expert_requests.push({ id: 'r2', participant_id: 'p2', role: 'coach', status: 'unmatched', expert_id: null, created_at: NEW });
  const f = install(w);
  try {
    const r: any = await overview({ id: FB, email: 'fb@example.test', status: 'active', roles: ['advisor'] });
    const owner = Object.fromEntries(r.items.map((x: any) => [x.id, x.owner]));
    assertEquals([owner.r1, owner.r2, owner.s2], ['reviewer', 'supervisor', 'reviewer']);
  } finally { f.restore(); }
  // خبيرها مالكها ولو كان المشارك بلا مستشار (يغطيه المشرف)
  const people = [{ id: 'p', judge_id: FB, judge_fallback: true }];
  const own = (reviewer_id: string | null) => overviewOf({ people, items: [{ kind: 'consultation', id: '1', participant_id: 'p', at: NEW, reviewer_id }] }).items[0].owner;
  assertEquals([own(ADV), own(null)], ['reviewer', 'supervisor']);
});
