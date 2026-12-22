// جهة كل بند يراه الخبير ودفعته من مصدر واحد في الخادم (person-scope)، والعدد الموزع على الجهات والدفعات يساوي إجمالي الصندوق دائمًا،
// والتقييم الختامي المنتظر للمستشار في صندوقه مرة واحدة. قاعدة في الذاكرة (installFake)، بلا شبكة.
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
import { cohortsIn, orgLabel, orgTotals, SCOPE_FIELDS, scopeCounts, scopeLine, scopeSum, scopeTake } from './person-scope.js';
import { inboxTally } from '../../../leaders-app/src/xp-inbox.js';
import { reviewTally } from '../../../leaders-app/src/xp-today.js';
import { INBOX_SCOPE_FIELDS, inboxCohorts, inboxScopes, narrowQueue, narrowReviews } from '../../../leaders-app/src/xp-scope.js';
const V = await import('./advisor.ts');
const { personScopes, stampScope } = await import('./person-scope.ts');
const { resetFallbackCache } = await import('./fallback-advisor.ts');
const { READ_CAP } = await import('./model-review.js');

type Row = Record<string, any>;
const ago = (d: number, min = 0) => new Date(Date.now() - d * 864e5 - min * 6e4).toISOString();
const adv = { id: 'xA', full_name: 'خبير', email: 'xa@example.test', status: 'active', roles: ['advisor'] };

function world(n = 6) {
  const people = Array.from({ length: n }, (_, i) => `p${i}`);
  const tables: Record<string, Row[]> = {
    experts: [adv],
    organizations: [{ id: 'o1', name: 'جهة الأفق' }, { id: 'o2', name: 'جهة البحر' }],
    cohorts: [
      { id: 'cA', name: 'دفعة أ', status: 'running', is_default: false, organization_id: null, advisor_expert_id: adv.id },
      { id: 'cB', name: 'دفعة ب', status: 'running', is_default: false, organization_id: null, advisor_expert_id: adv.id },
    ],
    // الجهة والدفعة مستقلتان: o1 في الدفعتين، وكل ثالث بلا جهة مسجلة ولو كتب اسم جهة، وp5 حساب اختبار
    participants: people.map((id, i) => ({ id, full_name: `قائد ${id}`, organization_name: `ما كتبه ${id}`, organization_id: i % 3 === 2 ? null : i % 3 ? 'o2' : 'o1', is_demo: false, is_test: id === 'p5', status: 'active' })),
    enrollments: people.map((id, i) => ({ participant_id: id, cohort_id: i % 2 ? 'cB' : 'cA', status: 'active', created_at: '2026-10-01T00:00:00Z' })),
    learning_models: [{ id: 'm-card', key: 'initiative-charter', title_ar: 'بطاقة المبادرة', fields: [] }, { id: 'm-reg', key: 'milestone-register', title_ar: 'سجل المعالم', fields: [] }],
    model_submissions: [], capstones: [], cohort_groups: [], cohort_group_members: [], cohort_experts: [], app_settings: [], audit_log: [],
    final_evaluations: [], programs: [{ id: 'prog', is_default: true, name: 'البرنامج' }],
  };
  installFake(tables, {
    embed: (t, r, all) => (t === 'model_submissions'
      ? { participants: all.participants.find((p) => p.id === r.participant_id) || null, learning_models: all.learning_models.find((m) => m.id === r.model_id) || null }
      : ['capstones', 'final_evaluations'].includes(t) ? { participants: all.participants.find((p) => p.id === r.participant_id) || null }
      : t === 'cohort_group_members' ? { cohort_groups: null } : null),
  });
  resetFallbackCache?.();
  let k = 0;
  const sub = (pid: string, model: string, at: string) => tables.model_submissions.push({ id: `s${++k}`, participant_id: pid, model_id: model, status: 'submitted', submitted_at: at, answers: {} });
  return { tables, people, sub };
}

Deno.test('الموضع: الجهة المسجلة باسمها، ومن لا جهة له «أفراد» ولو كتب اسم جهة، والدفعة دفعته، وما لا يُعرف لا يُخترع', async () => {
  world();
  const s = await personScopes(['p0', 'p1', 'p2', null, 'p0', 'nobody']);
  assertEquals(s.of.get('p0'), { org_id: 'o1', org_name: 'جهة الأفق', cohort_id: 'cA', cohort_name: 'دفعة أ' });
  assertEquals(s.of.get('p2'), { org_id: null, org_name: null, cohort_id: 'cA', cohort_name: 'دفعة أ' });
  const [a, b, c] = stampScope([{ participant_id: 'p1' }, { participant_id: 'p2' }, { participant_id: 'nobody' }], s);
  assertEquals([scopeLine(a), scopeLine(b), scopeLine(c)], ['جهة البحر · دفعة ب', 'أفراد · دفعة أ', '']);
  assertEquals(orgLabel(c, 'ما كتبه'), 'ما كتبه');
  assertEquals(orgLabel({ independent: true, org_id: 'o1', org_name: 'جهة الأفق' }), '');
});

Deno.test('xp.reviews: كل بند من كل نوع يحمل جهته ودفعته، والمجموع على الجهات والدفعات يساوي أعداد الخادم ولو قُطعت القائمة', async () => {
  const w = world();
  for (let i = 0; i < READ_CAP + 12; i++) w.sub(w.people[i % 6], 'm-reg', ago(3, i));
  for (const [p, d] of [['p0', 30], ['p1', 0], ['p2', 1], ['p5', 40]] as const) w.sub(p, 'm-card', ago(d));
  w.tables.capstones.push({ participant_id: 'p3', status: 'submitted', submitted_at: ago(60), revisions: 0 }, { participant_id: 'p4', status: 'submitted', submitted_at: ago(0), revisions: 0 },
    { participant_id: 'p1', status: 'approved', pending_update: { sent_at: ago(2) } });
  w.tables.final_evaluations.push({ participant_id: 'p0', status: 'pending', submitted_at: ago(1), submitted_by: 'admin@example.test' }, { participant_id: 'p5', status: 'pending', submitted_at: ago(1), submitted_by: 'admin@example.test' });
  const r: any = await V.reviews(adv);
  for (const x of [...r.items, ...r.capstones, ...r.team_finals]) for (const f of SCOPE_FIELDS) assert(f in x, `${f} غائب`);
  assert(r.items.filter((x: Row) => x.model_id === 'm-reg').length < r.read_total, 'القائمة مقطوعة');
  const sums = Object.fromEntries([['card', r.gates_counted], ['card_all', r.gates_total], ['card_late', r.gates_late_counted], ['doc', r.capstones_counted], ['doc_late', r.capstones_late_counted],
    ['reading', r.read_counted], ['reading_all', r.read_total], ['core_update', r.core_updates_counted], ['card_reopen', r.card_reopens_counted], ['f360', r.f360_counted]]);
  for (const [f, n] of Object.entries(sums)) assertEquals(scopeSum(r.scopes, f), n, f);
  assertEquals([sums.card, sums.doc, sums.core_update], [3, 2, 1]);
  assertEquals(r.cohorts, [{ id: 'cA', name: 'دفعة أ' }, { id: 'cB', name: 'دفعة ب' }]);

  // الصندوق كله: مجموع الجهات مع المستقل = الإجمالي، والدفعتان مع المستقل كذلك
  const queue = { items: [{ key: 'rubric', n: 2, participant_id: 'p0', org_id: 'o1', org_name: 'جهة الأفق', cohort_id: 'cA', cohort_name: 'دفعة أ' }, { key: 'final_returned', n: 1, participant_id: 'p1', org_id: 'o2', org_name: 'جهة البحر', cohort_id: 'cB', cohort_name: 'دفعة ب' }, { key: 'rubric', n: 5, participant_id: 'p5', is_test: true, org_id: null, cohort_id: 'cB' }], by_key: { rubric: 2, final_returned: 1 } };
  const peers = [{ id: 'r1', status: 'open', pending: 2, org_id: null, org_name: null, cohort_id: 'cA', cohort_name: 'دفعة أ' }];
  const rate = [{ id: 'x1', org_id: 'o2', org_name: 'جهة البحر', cohort_id: 'cB', cohort_name: 'دفعة ب' }];
  const tally = (reviews: any, q: any, o: Row = {}) => inboxTally({ reviews, queue: q, late: reviewTally(reviews, { finals: true })!.late, ...o } as any);
  const all = tally(r, queue, { peers: 2, rate: 1, offers: 1, second: 2, panel: 3 });
  const by = orgTotals(inboxScopes({ reviews: r, queue, peers, rate, offers: 1, second: 2, panel: 3 }), [...INBOX_SCOPE_FIELDS]);
  assertEquals(by.reduce((n: number, x: any) => n + x.n, 0), all.total);
  assertEquals(by.find((x: any) => x.independent)?.n, 6);
  assertEquals(by.map((x: any) => x.org_name).sort(), ['أفراد', 'بنود مستقلة', 'جهة الأفق', 'جهة البحر'].sort());
  // مرشح الدفعة: كل نوع وعدده يتبعها، ومجموع الدفعتين مع المستقل هو الإجمالي
  const inC = (c: string) => tally(narrowReviews(r, c), narrowQueue(queue, c), { peers: peers.filter((x) => x.cohort_id === c).length * 2, rate: rate.filter((x) => x.cohort_id === c).length });
  const [a, b] = [inC('cA'), inC('cB')];
  for (const k of ['card', 'doc', 'final', 'change', 'rate', 'peer', 'reading']) assertEquals(a.by[k] + b.by[k], all.by[k], k);
  assertEquals(a.total + b.total + 6, all.total);
  assertEquals(a.late + b.late, all.late);
  assertEquals(inboxCohorts({ reviews: r, queue, peers, rate }).map((c: any) => c.id), ['cA', 'cB']);
});

Deno.test('التقييم الختامي المنتظر للمستشار: في صندوقه مرة واحدة وبعدد واحد، ومن أعدّه لا ينتظره، وحساب الاختبار يُعرض ولا يُعدّ', async () => {
  const w = world();
  w.tables.final_evaluations.push({ participant_id: 'p0', status: 'pending', submitted_at: ago(1), submitted_by: 'admin@example.test' },
    { participant_id: 'p1', status: 'pending', submitted_at: ago(1), submitted_by: adv.email }, { participant_id: 'p2', status: 'approved', submitted_at: ago(1), submitted_by: 'admin@example.test' },
    { participant_id: 'p5', status: 'pending', submitted_at: ago(2), submitted_by: 'admin@example.test' });
  const r: any = await V.reviews(adv);
  assertEquals(r.team_finals.map((x: Row) => x.participant_id), ['p5', 'p0']);
  // بند الصندوق نفسه (final) في حمولة المشاركين لا يُضاف: العدد من xp.reviews وحده
  const t = inboxTally({ reviews: r, queue: { items: [{ key: 'final', n: 1, participant_id: 'p0' }], by_key: { final: 1 } }, late: 0 } as any);
  assertEquals([t.by.final, t.total, reviewTally(r, { finals: true })!.decisions, scopeSum(r.scopes, 'final')], [1, 1, 1, 1]);
});

Deno.test('scopeTake: ما خرج محليًا ينقص من موضعه وحده فلا يختلف المجموع، وcohortsIn بلا دفعة بلا اسم', () => {
  const rows = [{ kind: 'card', org_id: 'o1', org_name: 'أ', cohort_id: 'c1', cohort_name: 'دفعة' }, { kind: 'card', late: true, org_id: 'o1', org_name: 'أ', cohort_id: 'c1', cohort_name: 'دفعة' }, { kind: 'card', org_id: null, cohort_id: null }];
  const s = scopeTake(scopeCounts(rows), [rows[1]]);
  assertEquals([scopeSum(s, 'card'), scopeSum(s, 'card_late'), scopeSum(s, 'card_all', 'c1')], [2, 0, 1]);
  assertEquals(scopeTake(undefined, rows), undefined);
  assertEquals(cohortsIn(rows), [{ id: 'c1', name: 'دفعة' }]);
});

Deno.test('الختامي المنتظر: ما لا يقبل الخادم صوته فيه لا يُعرض ولا يُعدّ، في الصندوق وصندوق المشاركين والملف بقاعدة واحدة', async () => {
  const F = await import('./file.ts');
  const { overview } = await import('./supervisor.ts');
  const { resetSettingsCache } = await import('./settings.ts');
  const run = async (set: (t: Record<string, Row[]>) => void) => {
    const w = world(2);
    Object.assign(w.tables, { expert_requests: [], peer_requests: [], peer_answers: [], card_reopen_requests: [], placements: [], coaching_sessions: [], cohort_roles: [] });
    w.tables.final_evaluations.push({ participant_id: 'p0', program_id: 'prog', status: 'pending', submitted_at: ago(1), submitted_by: 'admin@example.test', votes: [], adjust: {}, snapshot: {} });
    set(w.tables); resetSettingsCache(); F.invalidateQueue();
    const real = console.error; console.error = () => {};
    try {
      const r: any = await V.reviews(adv), q: any = await F.participants(adv, { fresh: true }), o: any = await overview(adv);
      return [r.team_finals.length, scopeSum(r.scopes, 'final'), (q.queue.items || []).filter((x: Row) => x.key === 'final').length, o.items.filter((x: Row) => x.kind === 'final').length];
    } finally { console.error = real; }
  };
  assertEquals(await run(() => {}), [1, 1, 1, 1], 'ينتظره');
  assertEquals(await run((t) => { t.final_evaluations[0].votes = [{ by: 'XA@example.test', vote: 'approve', as: 'lead', at: ago(0) }]; }), [0, 0, 0, 0], 'صوّت وينتظر توقيعًا ثانيًا');
  assertEquals(await run((t) => { t.programs[0].final_eval = { approval: 'committee', committee: ['other@example.test'] }; }), [0, 0, 0, 0], 'لجنة اعتماد ليس فيها');
  assertEquals(await run((t) => { t.cohorts[0].visibility = { adv_final_edit: false }; }), [0, 0, 0, 0], 'محجوب بإعداد الرؤية');
});

Deno.test('المحال إليّ: التقييم الختامي يحمل سبب إحالته كالبطاقة، فيُصفّى ويُعدّ معها', async () => {
  const w = world(2);
  for (const c of w.tables.cohorts) c.advisor_expert_id = null;
  const sup = { ...adv, id: '00000000-0000-4000-8000-000000000077' };
  w.tables.experts.push(sup);
  w.tables.app_settings.push({ key: 'fallback_advisor', value: { expert_id: sup.id } });
  w.tables.final_evaluations.push({ participant_id: 'p0', status: 'pending', submitted_at: ago(1), submitted_by: 'admin@example.test' });
  w.sub('p1', 'm-card', ago(1));
  resetFallbackCache?.();
  const r: any = await V.reviews(sup);
  resetFallbackCache?.();
  assertEquals([r.supervisor, r.team_finals.length], [true, 1]);
  assert(r.items[0].referred, 'البطاقة');
  assertEquals(r.team_finals[0].referred, r.items[0].referred);
});

Deno.test('نظرة المشرف: البند يحمل جهته المسجلة ودفعته بأسمائهما كبند الصندوق', async () => {
  const { overview } = await import('./supervisor.ts');
  const w = world(3);
  w.sub('p0', 'm-card', ago(1)); w.sub('p2', 'm-card', ago(1));
  const o: any = await overview(adv);
  const line = (id: string) => scopeLine(o.items.find((x: Row) => x.participant_id === id), 'ما كان');
  assertEquals([line('p0'), line('p2')], ['جهة الأفق · دفعة أ', 'أفراد · دفعة أ']);
});

Deno.test('طلب قرين انتقل صاحبه: دفعة الطلب للاسم والمرشح معًا، ولا تُذكر جهة من خرج من نطاق الخبير', async () => {
  const { expertList } = await import('./peer.ts');
  const w = world(2);
  Object.assign(w.tables, { peer_answers: [], peer_requests: ['p0', 'p1'].map((participant_id, i) => ({ id: `r${i}`, participant_id, cohort_id: 'cA', status: 'open', text: 'طلب', created_at: ago(1), participants: { full_name: participant_id, is_demo: false } })) });
  w.tables.cohorts.push({ id: 'cX', name: 'دفعة أخرى', status: 'running', is_default: false, organization_id: null, advisor_expert_id: 'غيره' });
  w.tables.enrollments[1].cohort_id = 'cX';
  const d: any = await expertList(adv);
  const at = Object.fromEntries(d.items.map((x: Row) => [x.id, x]));
  assertEquals([at.r0.cohort_id, at.r0.cohort_name, at.r0.cohort, at.r0.org_name], ['cA', 'دفعة أ', 'دفعة أ', 'جهة الأفق']);
  assertEquals([at.r1.cohort_id, at.r1.cohort_name, at.r1.cohort, 'org_id' in at.r1, 'org_name' in at.r1], ['cA', 'دفعة أ', 'دفعة أ', false, false]);
  assertEquals([scopeLine(at.r1), inboxCohorts({ peers: d.items }).map((c: any) => c.id)], ['دفعة أ', ['cA']]);
});

Deno.test('تعذّر مواضع البنود: علامة في الرد بلا توزيع، والتصفية بالدفعة لا تُفرغ القائمة ولا تصير «أفرادًا»', async () => {
  const w = world(2);
  w.sub('p0', 'm-card', ago(1));
  installFake(w.tables, { fail: (t: string) => (t === 'organizations' ? { message: 'down' } : null), embed: (t: string, r: Row, all: any) => (t === 'model_submissions' ? { participants: all.participants.find((p: Row) => p.id === r.participant_id), learning_models: all.learning_models.find((m: Row) => m.id === r.model_id) } : null) } as any);
  const real = console.error; console.error = () => {};
  let r: any;
  try { r = await V.reviews(adv); assertEquals((await personScopes(['p0'])).error, true); } finally { console.error = real; }
  assertEquals([r.scope_error, 'scopes' in r, r.gates_counted, r.items.length], [true, false, 1, 1]);
  assertEquals(orgLabel(r.items[0], 'ما كتبه'), 'ما كتبه');
  const n: any = narrowReviews(r, 'cA');
  assertEquals([n.items.length, n.gates_counted], [1, 1]);
  assertEquals(narrowQueue({ items: [{ key: 'rubric' }], raters: 2, scope_error: true }, 'cA').items.length, 1);
  // ومن لم يُعرف موضعه وحده يُعدّ وحده، والمجموع هو الإجمالي
  const s = scopeCounts([{ kind: 'card' }, { kind: 'card', org_id: null, cohort_id: null }, { kind: 'card', org_id: 'o1', org_name: 'أ', cohort_id: 'c' }]);
  assertEquals([s.length, scopeSum(s, 'card'), orgTotals(s, ['card']).map((x: any) => x.org_name).sort()], [3, 3, ['أ', 'أفراد', 'جهة غير معروفة'].sort()]);
});
