// لجنة التحكيم (التصور 2026-12-06، المرحلة الأولى): المنطق الخالص في panel.js — التجميع، والمقاعد والدعوة، والرئيس، والتوزيع،
// وسُلّم عدم التوقف بمسح الزمن: كل مبادرة مسندة تصل حالة نهائية خلال «المهلة + المهلة الإضافية + ساعة»
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
import {
  aggregate, balance, callState, effectiveSettings, eligibleJudges, expectedLoad, mergeMemberStatus, mergeAssignmentStatus, panelCurrent, panelStep,
  participantSafe, resolveChair, seatsLeft, settingsSnapshot, settingsWarnings, PANEL_DEFAULTS, highSpread,
} from './panel.js';

const RUB = [{ key: 'a', weight: 1 }, { key: 'b', weight: 2 }, { key: 'c', weight: 1 }];
const ex = (aid: string, scores: Record<string, number>, at = '2026-12-01T00:00:00Z', extra: Record<string, unknown> = {}) => ({ kind: 'expert', assignment_id: aid, scores, created_at: at, ...extra });

Deno.test('aggregate: المتوسط لكل معيار أولًا ثم الوزن', () => {
  const r = aggregate([ex('1', { a: 4, b: 2, c: 3 }), ex('2', { a: 2, b: 4, c: 3 })], RUB, { per_initiative: 2 });
  assertEquals(r.per_criterion, { a: 3, b: 3, c: 3 });
  assertEquals(r.score, 75);
  assertEquals(r.n, 2);
  assertEquals(r.confidence, 'full');
});

Deno.test('aggregate: المعيار الغائب يُتجاهل للمحكّم وحده', () => {
  const r = aggregate([ex('1', { a: 4, b: 4 }), ex('2', { a: 2, b: 4, c: 2 })], RUB);
  assertEquals(r.per_criterion, { a: 3, b: 4, c: 2 });
  // (3 + 2*4 + 2) / (4*4) = 13/16
  assertEquals(r.score, 81.3);
});

Deno.test('aggregate: n=1 وn=k، والأحدث لكل إسناد، وتجاهل override والرأي الثاني وغير المربوط', () => {
  const one = aggregate([ex('1', { a: 4, b: 4, c: 4 })], RUB, { per_initiative: 2, n_assigned: 2 });
  assertEquals([one.n, one.n_assigned, one.confidence, one.score], [1, 2, 'quorum', 100]);
  const rows = [
    ex('1', { a: 1, b: 1, c: 1 }, '2026-12-01T00:00:00Z'), ex('1', { a: 4, b: 4, c: 4 }, '2026-12-02T00:00:00Z'),
    ex('2', { a: 4, b: 4, c: 4 }), ex('3', { a: 4, b: 4, c: 4 }),
    { kind: 'panel', decision: 'override', scores: { a: 1, b: 1, c: 1 }, assignment_id: '9' },
    { kind: 'second', decision: 'opinion', scores: { a: 1, b: 1, c: 1 }, assignment_id: '8' },
    { kind: 'expert', scores: { a: 1, b: 1, c: 1 } },
  ];
  const k = aggregate(rows, RUB, { per_initiative: 3 });
  assertEquals([k.n, k.score, k.confidence], [3, 100, 'full']);
  assertEquals(aggregate([], RUB).confidence, 'none');
  assertEquals(aggregate([], RUB).score, null);
});

Deno.test('aggregate: التباين من الدرجات الكلية، والعلامة عند تجاوز العتبة', () => {
  const r = aggregate([ex('1', { a: 4, b: 4, c: 4 }, undefined, { score: 100 }), ex('2', { a: 1, b: 2, c: 2 }, undefined, { score: 45 })], RUB);
  assertEquals(r.spread, 55);
  assert(highSpread(r, effectiveSettings(null)));
  assert(!highSpread({ spread: 10 } as any, effectiveSettings(null)));
});

Deno.test('الإعدادات: غياب الصف لجنة مطفأة بالافتراضي، وتحذير لا منع', () => {
  assertEquals(effectiveSettings(null), { ...PANEL_DEFAULTS });
  assertEquals(effectiveSettings({ enabled: true, seats: 5 }).seats, 5);
  assertEquals(settingsWarnings({ seats: 1, per_initiative: 2 }), ['per_initiative_over_seats']);
  assertEquals(settingsSnapshot({ enabled: true, per_initiative: 3 }).per_initiative, 3);
});

Deno.test('seatsLeft وcallState', () => {
  const s = { enabled: true, seats: 2, call_closes_at: '2026-12-12T00:00:00Z' };
  const now = '2026-12-06T00:00:00Z';
  assertEquals(seatsLeft(s, []), 2);
  assertEquals(callState(s, [{ status: 'accepted' }, { status: 'volunteered' }], now), 'open');
  assertEquals(callState(s, [{ status: 'accepted' }, { status: 'accepted' }], now), 'full');
  assertEquals(seatsLeft(s, [{ status: 'accepted' }, { status: 'accepted' }, { status: 'accepted' }]), 0);
  assertEquals(callState(s, [], '2026-12-13T00:00:00Z'), 'closed');
  assertEquals(callState({ ...s, call_closed: true }, [], now), 'closed');
  assertEquals(callState({ ...s, enabled: false }, [], now), 'closed');
  // رفع المقاعد قبل الإغلاق يعيد فتح الدعوة
  assertEquals(callState({ ...s, seats: 3 }, [{ status: 'accepted' }, { status: 'accepted' }], now), 'open');
});

Deno.test('resolveChair: الاختيار ثم المرشد ثم أقدم المقبولين', () => {
  const m = [{ expert_id: 'x', status: 'accepted', decided_at: '2026-12-02' }, { expert_id: 'y', status: 'accepted', decided_at: '2026-12-01' }, { expert_id: 'z', status: 'volunteered' }];
  assertEquals(resolveChair({ chair_expert_id: 'x' }, m, { advisor_expert_id: 'y' }), 'x');
  assertEquals(resolveChair({ chair_expert_id: 'z' }, m, { advisor_expert_id: 'x' }), 'x');
  assertEquals(resolveChair({}, m, { advisor_expert_id: 'z' }), 'y');
  assertEquals(resolveChair({}, [], null), null);
});

Deno.test('expectedLoad', () => {
  assertEquals(expectedLoad(40, 2, 5), 16);
  assertEquals(expectedLoad(7, 2, 0), 14);
  assertEquals(expectedLoad(0, 2, 3), 0);
});

Deno.test('eligibleJudges: التضارب والمرشد وصاحب الرأي الثاني والطاقة', () => {
  const m = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ expert_id: id, status: 'accepted' })).concat([{ expert_id: 'f', status: 'volunteered' }]);
  const item = { version_id: 'v', organization_id: 'org1', advisor_expert_id: 'b', second_expert_id: 'c' };
  assertEquals(eligibleJudges(item, m, { orgOf: { a: 'org1' }, load: { d: 3 }, capacity: 3 }), ['e']);
  // الإدارة تتجاوز استبعاد المرشد بسبب
  assertEquals(eligibleJudges(item, m, { orgOf: { a: 'org1' }, load: { d: 3 }, capacity: 3, allowAdvisor: true }), ['b', 'e']);
});

Deno.test('balance: عدالة الحمل وحتمية، والتضارب لا يُسند', () => {
  const m = ['a', 'b', 'c'].map((id) => ({ expert_id: id, status: 'accepted' }));
  const items = ['v1', 'v2', 'v3'].map((v) => ({ version_id: v, organization_id: v === 'v2' ? 'oa' : null }));
  const out = balance(items, m, { per_initiative: 2, orgOf: { a: 'oa' } });
  assertEquals(out.length, 6);
  assert(!out.some((x) => x.version_id === 'v2' && x.expert_id === 'a'));
  const load: Record<string, number> = {};
  for (const x of out) load[x.expert_id] = (load[x.expert_id] || 0) + 1;
  assertEquals(Math.max(...Object.values(load)) - Math.min(...Object.values(load)), 0);
  assertEquals(balance(items, m, { per_initiative: 2, orgOf: { a: 'oa' } }), out);
  // مقاعد أقل من المطلوب: يُسند لمن هو موجود
  assertEquals(balance([{ version_id: 'v' }], [m[0]], { per_initiative: 3 }).length, 1);
  assertEquals(balance([{ version_id: 'v' }], [], { per_initiative: 2 }), []);
});

Deno.test('panelCurrent: التجاوز ثم المنشور، والمؤقت قبل مهلته لا يظهر', () => {
  const close = { kind: 'panel', decision: 'panel_close', scores: { a: 3 }, created_at: '2026-12-01', meta: { provisional_until: '2026-12-04T00:00:00Z' } };
  assertEquals(panelCurrent([close], '2026-12-03T00:00:00Z'), null);
  assertEquals(panelCurrent([close], '2026-12-04T00:00:00Z'), close);
  const ov = { kind: 'panel', decision: 'override', scores: { a: 1 }, created_at: '2026-12-02' };
  assertEquals(panelCurrent([close, ov], '2026-12-03T00:00:00Z'), ov);
  assertEquals(panelCurrent([{ kind: 'expert', decision: 'accept' }]), null);
  assertEquals(participantSafe([{ kind: 'expert', author_role: 'panel' }, { kind: 'panel' }, { kind: 'expert', author_role: 'advisor' }]).length, 1);
});

Deno.test('الدمج: تبقى الحالة الأكثر تقدمًا', () => {
  assertEquals(mergeMemberStatus('volunteered', 'accepted'), 'accepted');
  assertEquals(mergeMemberStatus('accepted', 'declined'), 'accepted');
  assertEquals(mergeAssignmentStatus('released', 'submitted'), 'submitted');
});

// ── السُّلّم: محاكاة تطبيق الخطوات على حالة البند بمسح الزمن ──
const H = 3600 * 1000, D = 24 * H;
const T0 = Date.parse('2026-12-01T00:00:00Z');
const ON = { enabled: true, per_initiative: 2, review_days: 7, grace_days: 2 };
const asg = (id: string, at = T0, status = 'assigned') => ({ id, status, due_date: new Date(at + 7 * D).toISOString(), settings_snapshot: { per_initiative: 2, grace_days: 2 } });

/** يطبّق الخطوة كما تفعل النبضة، ويعيد وقت الوصول إلى حالة نهائية والخطوة النهائية */
function simulate(assignments: any[], settings: any, submitAt: Record<string, number> = {}) {
  const item: any = { assignments: structuredClone(assignments), closed: false };
  const seen: string[] = [];
  for (let t = T0; t <= T0 + 30 * D; t += H) {
    for (const a of item.assignments) if (a.status === 'assigned' && submitAt[a.id] != null && t >= submitAt[a.id]) a.status = 'submitted';
    const st = panelStep(item, t, settings);
    seen.push(st.action);
    if (st.action === 'close' || st.action === 'close_provisional') { item.closed = true; return { t, final: st.action, seen }; }
    if (st.action === 'release_expired' || st.action === 'route_single') for (const a of item.assignments) if ((st.ids || []).includes(a.id)) a.status = 'released';
    if (st.action === 'route_single' || (st.action === 'none' && st.reason === 'routed')) return { t, final: 'route_single', seen };
  }
  return { t: Infinity, final: 'stuck_forever', seen };
}
const LIMIT = T0 + (7 + 2) * D + H;

Deno.test('السُّلّم: سلّم الجميع يُغلق فورًا كاملًا', () => {
  const r = simulate([asg('1'), asg('2')], ON, { 1: T0 + 2 * D, 2: T0 + 3 * D });
  assertEquals(r.final, 'close');
  assertEquals(r.t, T0 + 3 * D);
});

Deno.test('السُّلّم: تذكير قبل 48 ساعة، ثم إعادة للمجمع عند الاستحقاق، ثم تجميع مؤقت مما سُلّم', () => {
  const r = simulate([asg('1'), asg('2')], ON, { 1: T0 + D });
  assert(r.seen.includes('remind'));
  assert(r.seen.includes('release_expired'));
  assertEquals(r.final, 'close_provisional');
  assert(r.t <= LIMIT);
});

Deno.test('السُّلّم: لا تسليم يعود إلى المقرّر الواحد ولا درجة تلقائية', () => {
  const r = simulate([asg('1'), asg('2')], ON);
  assertEquals(r.final, 'route_single');
  assert(r.t <= LIMIT);
  assert(r.seen.includes('stuck'));
});

Deno.test('السُّلّم: الثابت لكل نمط تسليم، الحالة النهائية خلال المهلة + الإضافية + ساعة', () => {
  const offs = [null, 0, 3 * D, 6 * D + 23 * H, 7 * D + H, 8 * D, 9 * D - H, 10 * D];
  for (const x of offs) for (const y of offs) {
    const sub: Record<string, number> = {};
    if (x != null) sub['1'] = T0 + x;
    if (y != null) sub['2'] = T0 + y;
    const r = simulate([asg('1'), asg('2')], ON, sub);
    assert(r.t <= LIMIT, `x=${x} y=${y} → ${r.final} at ${(r.t - T0) / H}h`);
    assert(['close', 'close_provisional', 'route_single'].includes(r.final));
  }
});

Deno.test('السُّلّم: الإطفاء وصفر أعضاء', () => {
  assertEquals(panelStep({ assignments: [] }, T0, ON).action, 'route_single');
  assertEquals(panelStep({ assignments: [] }, T0, null).action, 'route_single');
  const off = { enabled: false };
  assertEquals(panelStep({ assignments: [asg('1'), { ...asg('2'), status: 'submitted' }] }, T0, off).action, 'close_provisional');
  const st = panelStep({ assignments: [asg('1')] }, T0, off);
  assertEquals([st.action, st.reason, st.ids], ['route_single', 'panel_off', ['1']]);
  assertEquals(panelStep({ assignments: [{ ...asg('1'), status: 'released' }] }, T0, off).action, 'none');
  assertEquals(panelStep({ assignments: [asg('1')], closed: true }, T0, ON).action, 'none');
});

Deno.test('مراجعة P1: المشارك يرى النتيجة المنشورة بلا تفاصيلها، ولا يرى المؤقتة قبل مهلتها', () => {
  const now = Date.parse('2026-12-10T00:00:00Z');
  const pub = { kind: 'panel', decision: 'panel_close', scores: { a: 3 }, author: 'x@y', created_at: '2026-12-01', meta: { n: 2, spread: 5, provisional_until: null } };
  const out = participantSafe([pub, { kind: 'expert', author_role: 'panel', scores: { a: 4 } }], now);
  assertEquals(out.length, 1);
  assertEquals(out[0].meta, undefined);
  assertEquals(out[0].author, undefined);
  const prov = { ...pub, meta: { provisional_until: '2026-12-11T00:00:00Z' } };
  assertEquals(participantSafe([prov], now).length, 0);
  assertEquals(participantSafe([prov], Date.parse('2026-12-12T00:00:00Z')).length, 1);
});

Deno.test('مراجعة P1: قرار خبير بلا درجات لا يدخل التجميع ولا العدد', () => {
  const rubric = [{ key: 'a', weight: 1 }];
  const agg = aggregate([
    { kind: 'expert', assignment_id: '1', scores: { a: 4 }, score: 100, created_at: '1' },
    { kind: 'expert', assignment_id: '2', scores: null, created_at: '1' },
  ], rubric, { per_initiative: 2 });
  assertEquals(agg.n, 1);
  assertEquals(agg.score, 100);
  assertEquals(agg.confidence, 'quorum');
});
