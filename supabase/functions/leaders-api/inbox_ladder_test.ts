// صندوق الإدارة ونظرة المشرف وصندوق الخبير على القاعدة نفسها: صاحب كل بند واحد، ولا بند بلا صاحب (سلّم الملكية)
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
const { installFake } = await import('./_fake_db.ts');
const A = await import('./admin.ts');
const SV = await import('./supervisor.ts');
const TD = await import('./today-desk.ts');
const { digestRows } = await import('./digest.ts');
const { heldTurns, snapshotOf, REVIEW_WHY }: any = await import('./cohort-changes.js');
const { heldElsewhere } = await import('./review-owners.ts');
const AD = await import('./advisor.ts');
const { resetFallbackCache } = await import('./fallback-advisor.ts');
const { resetSettingsCache } = await import('./settings.ts');
const { INBOX_LADDER_AR } = await import('./labels.js');
const { ROSTER_PRESETS, rosterFields }: any = await import('../../../admin-app/src/cohort-roster.js');

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const SUP = id(0xfb), ADV = id(0xa1), P1 = id(1), P2 = id(2), TEST = id(3), DEMO = id(4), CA = id(0xca), ORG = id(0xc0);
const ago = (d: number) => new Date(Date.now() - d * 864e5 - 36e5).toISOString();
const sup = { id: SUP, full_name: 'المشرف', email: 's@example.test', status: 'active', roles: ['advisor'] };
const adv = { id: ADV, full_name: 'محكّم الدفعة', email: 'a@example.test', status: 'active', roles: ['advisor'] };
const charter = { key: 'initiative-charter', title_ar: 'بطاقة المبادرة' }, reading = { key: 'm2', title_ar: 'نموذج قراءة' };
const sub = (n: number, pid: string, at: string, m: any = charter, extra = {}) => ({ id: id(n), participant_id: pid, status: 'submitted', submitted_at: at, review_owner: null, learning_models: m, ...extra });

type Setup = { supervisor?: boolean; f360?: boolean; fail?: (t: string, op: any) => any; more?: (w: any) => void };
function setup({ supervisor = true, f360 = false, fail, more }: Setup = {}) {
  const w: any = {
    app_settings: [...(supervisor ? [{ key: 'fallback_advisor', value: { expert_id: SUP } }] : []), { key: 'feedback360', value: { enabled: f360 } }], experts: [{ ...sup }, { ...adv }],
    cohorts: [{ id: 'open', name: 'المفتوحة', is_default: true, status: 'running', advisor_expert_id: null, created_at: '2026-10-01' }, { id: CA, name: 'أ', is_default: false, organization_id: ORG, status: 'running', advisor_expert_id: ADV, starts_on: '2026-11-01' }],
    participants: [{ id: P1, full_name: 'بلا مراجع', is_demo: false, is_test: false }, { id: P2, full_name: 'له مراجع', organization_id: ORG, is_demo: false, is_test: false }, { id: TEST, full_name: 'اختبار', is_demo: false, is_test: true }, { id: DEMO, full_name: 'عرض', is_demo: true }],
    enrollments: [{ id: 'e', participant_id: P2, cohort_id: CA, status: 'active', created_at: '2026-11-05' }],
    model_submissions: [sub(11, P2, ago(1)), sub(12, P2, ago(5)), sub(13, P2, ago(8)), sub(14, P1, ago(0)), sub(15, P2, ago(0), charter, { review_owner: 'team' }), sub(16, P2, ago(40), reading), sub(17, TEST, ago(0)), sub(18, DEMO, ago(9))],
    capstones: [{ participant_id: P2, status: 'submitted', submitted_at: ago(9) }, { participant_id: P1, status: 'approved', pending_update: { sent_at: ago(20) } }, { participant_id: TEST, status: 'approved', pending_update: { note: 'لم يُرسل' } }],
    final_evaluations: [{ participant_id: P2, status: 'pending', submitted_at: ago(30) }], card_reopen_requests: [{ participant_id: P2, status: 'pending', created_at: ago(7) }],
    feedback_cycles: [], peer_requests: [], expert_requests: [], cohort_group_members: [], audit_log: [],
  };
  more?.(w);
  const f = installFake(w, { fail, embed: (t, row, all) => (['model_submissions', 'capstones', 'feedback_cycles'].includes(t) ? { participants: all.participants.find((p) => p.id === row.participant_id) || null } : null) });
  resetFallbackCache(); resetSettingsCache();
  return f;
}
const key = (x: any) => `${x.kind}:${x.id}`;

Deno.test('«ينتظرني» ما بلغ الإدارة وحده، والباقي ظاهر بصاحبه وموعد وصوله، والأعداد مما عندها', async () => {
  const f = setup();
  try {
    const b: any = await A.inbox();
    assertEquals(b.skipped, []);
    assertEquals(Object.fromEntries(b.items.map((i: any) => [key(i), i.why_ar])), {
      [`model_gate:${id(13)}`]: INBOX_LADDER_AR.why.late, [`model_gate:${id(15)}`]: INBOX_LADDER_AR.why.team, [`model_gate:${id(17)}`]: INBOX_LADDER_AR.why.nobody,
      [`core_update:${P1}`]: INBOX_LADDER_AR.why.late, [`card_reopen:${P2}`]: INBOX_LADDER_AR.why.late,
    });
    assertEquals([b.total, b.counts.model_gate, b.counts.model, b.late, b.by_tab.handbook], [5, 3, 0, 3, { n: 3, late: 1 }]);
    const away = Object.fromEntries(b.elsewhere.items.map((i: any) => [key(i), i]));
    assertEquals(Object.fromEntries(Object.entries(away).map(([k, i]: any) => [k, i.owner])), {
      [`model_gate:${id(11)}`]: 'reviewer', [`model_gate:${id(12)}`]: 'supervisor', [`model_gate:${id(14)}`]: 'supervisor', [`model:${id(16)}`]: 'reviewer', [`capstone:${P2}`]: 'supervisor', [`final:${P2}`]: 'reviewer',
    });
    assertEquals([away[`model_gate:${id(11)}`].holder_ar, away[`model_gate:${id(12)}`].overdue, away[`model:${id(16)}`].reaches_at], ['عند محكّم الدفعة', true, null]);
    // الوجهة كما كانت: البطاقة ملف المشارك، والوثيقة وطلب التعديل صفحة المبادرة حيث يُقرَّر
    assertEquals([away[`model_gate:${id(11)}`].to, away[`capstone:${P2}`].to, b.items.find((i: any) => i.kind === 'card_reopen').to], [{ tab: 'participants', id: P2 }, { tab: 'capstones', id: P2 }, { tab: 'capstones', id: P2 }]);
  } finally { f.restore(); }
});

// قوائم 360 في كل درجات السلّم، والختامي بمن أعدّه: المستشار، أو المشرف، أو كلاهما، أو غيرهما
const cyc = (n: number, pid: string, at: string) => ({ id: id(n), participant_id: pid, status: 'approval', submitted_at: at });
const EDITORS: [any, string, string][] = [
  [{ submitted_by: 'x@example.test' }, 'reviewer', 'reviewer'],
  [{ submitted_by: 'A@Example.test', adjust: { score: { value: 80 } } }, 'supervisor', 'admin'],
  [{ submitted_by: 'x@example.test', adjust: { edited_by: ['a@example.test'] } }, 'supervisor', 'admin'],
  [{ submitted_by: 's@example.test' }, 'reviewer', 'reviewer'],
  [{ submitted_by: 'a@example.test', adjust: { edited_by: ['s@example.test'] } }, 'admin', 'admin'],
];
Deno.test('الختامي لا يُسمّى عند من أعدّه أو عدّله: يأخذه المشرف، والإدارة حيث لا مشرف أو كان المشرف منهم', async () => {
  for (const supervisor of [true, false]) for (const [rec, withSup, without] of EDITORS) {
    const f = setup({ supervisor, more: (w) => { Object.assign(w.final_evaluations[0], rec); } });
    try {
      const b: any = await A.inbox();
      const want = supervisor ? withSup : without, label = JSON.stringify([supervisor, rec]);
      const mine = b.items.find((i: any) => i.kind === 'final'), away = b.elsewhere.items.find((i: any) => i.kind === 'final');
      assertEquals([mine ? 'admin' : away?.owner, !!mine, !!away], [want, want === 'admin', want !== 'admin'], label);
      if (mine) assertEquals([mine.why_ar, mine.late], [supervisor ? INBOX_LADDER_AR.why.edited : INBOX_LADDER_AR.why.nobody, false], label);
      if (supervisor) assertEquals((await SV.overview(sup) as any).items.find((x: any) => x.kind === 'final')?.owner, want, label);
      assert(!/@example\.test/i.test(JSON.stringify(b)), 'لا بريد في الرد');
    } finally { f.restore(); }
  }
});

Deno.test('المشرف والخبير والإدارة متفقون على صاحب كل بند، بمشرف وبلا مشرف، وقوائم 360 بميزتها مطفأة ومُظهرة', async () => {
  for (const supervisor of [true, false]) for (const f360 of [true, false]) {
    const f = setup({ supervisor, f360, more: (w) => { w.feedback_cycles = [cyc(21, P2, ago(1)), cyc(22, P2, ago(3)), cyc(23, P2, ago(6)), cyc(24, P1, ago(0)), cyc(25, P1, ago(6))]; w.peer_requests = [{ id: id(31), participant_id: P2, status: 'open', created_at: ago(9) }]; w.expert_requests = [{ id: id(32), participant_id: P2, role: 'coach', status: 'offered', expert_id: ADV, created_at: ago(9), updated_at: ago(9) }]; Object.assign(w.final_evaluations[0], EDITORS[1][0]); } });
    try {
      const b: any = await A.inbox();
      const owner = new Map([...b.items.map((i: any) => [key(i), 'admin']), ...b.elsewhere.items.map((i: any) => [key(i), i.owner])] as [string, string][]);
      if (!supervisor) assert(![...owner.values()].includes('supervisor'), 'لا مشرف فلا بند عنده');
      const views = [await SV.overview(adv), ...(supervisor ? [await SV.overview(sup)] : [])] as any[];
      let seen = 0;
      // البنود نفسها لا أصحابها وحدهم: لا قائمة 360 عند أحد والميزة مطفأة، وكلها عند الجميع حين تُظهر
      const n360 = (xs: any[]) => xs.filter((x) => x.kind === 'f360').length;
      assertEquals([n360([...b.items, ...b.elsewhere.items]), ...views.map((v) => n360(v.items)), (await AD.f360For([P2])).counted], f360 ? [5, 3, ...(supervisor ? [5] : []), 3] : [0, 0, ...(supervisor ? [0] : []), 0]);
      if (f360) assertEquals(b.counts.f360, supervisor ? 2 : 4);
      for (const v of views) for (const x of v.items) {
        // ما هو للعلم ليس نوعًا في صندوق الإدارة، فلا تقول شاشة إنه عندها
        assertEquals(x.owner, x.bucket === 'fyi' ? (supervisor ? 'supervisor' : 'reviewer') : owner.get(key(x)), `${key(x)} ${supervisor}`);
        seen += 1;
      }
      assert(seen >= 7);
    } finally { f.restore(); }
  }
});

Deno.test('جهة صاحب البند تصل معه من صفه نفسه، عند الإدارة وعند غيرها، ومن لا جهة له بلا حقل', async () => {
  const f = setup({ more: (w) => {
    w.participants.find((p: any) => p.id === P2).organization_name = 'جهة أ';
    w.participants.push({ id: id(5), full_name: 'طلب', status: 'pending_approval', organization_name: 'جهة ب', updated_at: ago(1), is_demo: false, is_test: false });
  } });
  try {
    const b: any = await A.inbox();
    const of = (list: any[], k: string) => list.find((i) => key(i) === k);
    assertEquals([of(b.items, `approval:${id(5)}`).org, of(b.items, `approval:${id(5)}`).sub], ['جهة ب', 'جهة ب']);
    assertEquals([of(b.items, `model_gate:${id(13)}`).org, of(b.elsewhere.items, `model_gate:${id(11)}`).org], ['جهة أ', 'جهة أ']);
    assertEquals('org' in of(b.items, `core_update:${P1}`), false);
  } finally { f.restore(); }
});

Deno.test('تعذّر معرفة المراجع: بنود المراجعة كلها عند الإدارة لا تضيع', async () => {
  const f = setup({ fail: (t) => (t === 'enrollments' ? { message: 'down' } : null) });
  try {
    const b: any = await A.inbox();
    assertEquals([b.elsewhere.total, b.counts.model_gate, b.counts.capstone, b.items[0].why_ar], [0, 6, 1, INBOX_LADDER_AR.why.unread]);
  } finally { f.restore(); }
});

Deno.test('القراءة المتراكمة لا تزاحم البطاقات: لكل منهما قراءته وحدّه، والقراءة لا تتأخر عند الإدارة', async () => {
  const old = Array.from({ length: 1005 }, (_, n) => sub(1000 + n, n % 2 ? P2 : TEST, ago(60 + n), reading));
  const f = setup({ more: (w) => { w.model_submissions.push(...old); } });
  try {
    const b: any = await A.inbox();
    assertEquals([b.capped, b.counts.model_gate, b.elsewhere.counts.model_gate], [['model'], 3, 3]);
    // قراءة وصلت الإدارة (حساب بلا مشرف يغطيه) بعمر شهور: بلا تأخر ولا احمرار، كنظرة المشرف
    assert(b.counts.model > 400);
    assertEquals([b.items.some((i: any) => i.kind === 'model' && i.late), b.late, b.by_tab.handbook.late], [false, 3, 1]);
    // المرسَل من «عند غيرك» بحد لكل نوع، فلا يختفي نوع له عدد
    for (const [k, n] of Object.entries(b.elsewhere.counts)) assertEquals(b.elsewhere.items.filter((i: any) => i.kind === k).length, Math.min(n as number, 60), k);
  } finally { f.restore(); }
});

Deno.test('تحديث الوثيقة: المرسل وحده وبوقته بلا محتواه، ومسوداته لا تستهلك الحد', async () => {
  const cols: string[] = [];
  const f = setup({
    fail: (t, op) => { if (t === 'capstones' && op.kind === 'select') cols.push(op.cols || ''); return null; },
    more: (w) => { w.capstones.push(...Array.from({ length: 250 }, (_, n) => ({ participant_id: `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`, status: 'approved', pending_update: { note: 'مسودة' } }))); },
  });
  try {
    const b: any = await A.inbox();
    assertEquals([b.capped, b.items.filter((i: any) => i.kind === 'core_update').map((i: any) => i.id)], [[], [P1]]);
    const q = cols.filter((c) => c.includes('pending_update'));
    assert(q.length > 0 && q.every((c) => c.includes('sent_at:pending_update->>sent_at')), JSON.stringify(q));
  } finally { f.restore(); }
});

Deno.test('الملخص اليومي ومكتب اليوم ولقطة الدفعة بأعداد الصندوق نفسها', async () => {
  const f = setup();
  let held: any;
  try {
    const b: any = await A.inbox();
    held = await heldElsewhere();
    const { rows } = await digestRows(ago(1), new Set(['stale_cards']));
    assert(/، منها [12] وصل الإدارة$/.test(rows[0].text || ''), JSON.stringify(rows));
    assertEquals((await (TD as any).LOADERS.inbox()).items.length, b.total);
  } finally { f.restore(); }
  // P1: ما عليه وثيقته عند الإدارة فليس محجوزًا، ومن كل بنوده عند غيرها محجوز
  assertEquals([...held].includes(P1), false);
  const m = (pid: string, stuck: any[]) => ({ id: pid, state: 'ontime', turns: stuck.map((x) => x.turn), turn: stuck[0].turn, why: stuck[0].why, stuck });
  const roster = [m('a', [{ turn: 'admin', why: REVIEW_WHY }]), m('b', [{ turn: 'admin', why: REVIEW_WHY }]), m('c', [{ turn: 'admin', why: REVIEW_WHY }, { turn: 'admin', why: 'اعتماد المسار' }])];
  // القاعدة الواحدة: عدد الملخص الأسبوعي هو عدد رقاقة «ينتظرونني» وفلتر الدور على الصفوف نفسها، والعمود لا يقول «عليك» لما عند غيرك
  const preset = ROSTER_PRESETS.find((p: any) => p.key === 'mine').test;
  for (const [h, want] of [[null, 3], [new Set(['a', 'c']), 2]] as [Set<string> | null, number][]) {
    const rows = heldTurns(roster, h);
    const turnOf = rosterFields({ stages: [] }, rows).find((x: any) => x.key === 'turn').get;
    assertEquals([snapshotOf(rows, { stages: [] }, { since: ago(1) }).waiting, rows.filter(preset).length, rows.filter((r: any) => turnOf(r).includes('admin')).length], [want, want, want]);
  }
  const [a, , c] = heldTurns(roster, new Set(['a', 'c']));
  assertEquals([a.turn, a.turns, c.turns, c.stuck.map((x: any) => x.turn)], ['expert', ['expert'], ['expert', 'admin'], ['expert', 'admin']]);
});
