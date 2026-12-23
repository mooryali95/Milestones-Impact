// صندوق الخبير الموحد (المرحلة 2): expertQueue مصدر كل عداد، وneedsFor غلاف رقيق عليه، و«تكليفاتي» تقرأ طلبات الخدمة
// المقبولة (R5) فلا يغيب الموجّه المسند فرديًا في دفعة لم يُضَف إلى فريقها
import { installFake } from './_fake_db.ts';
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
const peerMod: any = await import('./peer.js');
const { expertQueue, needsFor, queueItemsFor } = peerMod;
const { assignmentsOf } = await import('./team.ts');

Deno.test('needsFor = queueItemsFor بلا النوع، والصندوق يجمع الأعداد ويستبعد حساب الاختبار والعالق من total', () => {
  const src = { submissions: [{ status: 'submitted' }], milestones: [{ done: true, scores: {} }], capstone: { status: 'submitted' } };
  assertEquals(needsFor(src), queueItemsFor(src).map(({ type: _t, since: _s, ...x }: any) => x));
  const late = [{ id: 'm1', status: 'late', late_days: 9, title_ar: 'م١', due: '2026-11-01' }];
  const q: any = expertQueue({
    people: [{ id: 'a', name: 'أ', src, milestones: late }, { id: 't', name: 'ت', is_test: true, src, milestones: late }],
    offers: [{ id: 'r1', role: 'coach', role_ar: 'موجّه' }],
  });
  assertEquals(q.total, 4);
  assertEquals(q.per.a, 3);
  assertEquals(q.by_type, { capstone: 1, card: 0, gate: 1, model: 1, final_vote: 0, peer: 0, offer: 1 });
  assertEquals(q.participants_waiting, 1);
  // by_key: العدّ نفسه بمفتاح البند بلا حساب الاختبار، ومجموعه total
  assertEquals(q.by_key, { submissions: 1, rubric: 1, capstone: 1, offer: 1 });
  assertEquals(Object.values(q.by_key).reduce((a: number, b: any) => a + b, 0), q.total);
  assertEquals(q.stuck.map((x: any) => [x.participant_id, x.days]), [['a', 9]]);
  assertEquals(q.items[0].type, 'capstone');
  assert(q.items.at(-1).is_test);
});

Deno.test('R5: «تكليفاتي» تعرض الموجّه المسند فرديًا في الدفعة المفتوحة مع تكليف الفريق في دفعة أخرى', async () => {
  installFake({
    cohorts: [
      { id: 'c1', name: 'دفعة الجهة', status: 'running', organization_id: null, advisor_expert_id: null },
      { id: 'c0', name: 'الدفعة المفتوحة', status: 'open', is_default: true, advisor_expert_id: null },
    ],
    cohort_experts: [{ cohort_id: 'c1', expert_id: 'e1' }],
    cohort_groups: [],
    expert_requests: [{ participant_id: 'p1', role: 'coach', expert_id: 'e1', status: 'accepted' }, { participant_id: 'p2', role: 'coach', expert_id: 'e1', status: 'offered' }],
    enrollments: [],
    organizations: [],
  });
  const list: any[] = await assignmentsOf('e1');
  assertEquals(list.map((x) => x.cohort_id).sort(), ['c0', 'c1']);
  const open = list.find((x) => x.cohort_id === 'c0');
  assertEquals(open.individual, [{ role: 'coach', role_ar: 'موجّه', count: 1 }]);
  assertEquals(open.member, false);
});

Deno.test('لوحة الفرز: since أقدم ما ينتظر في البند، وidle الساكن سبعة أيام فأكثر منفصل عن المتأخر', () => {
  const { idleDaysOf, IDLE_DAYS } = peerMod;
  const its: any[] = queueItemsFor({ submissions: [{ status: 'submitted', submitted_at: '2026-11-20T10:00:00Z' }, { status: 'submitted', submitted_at: '2026-11-10T10:00:00Z' }], peerAnswers: [{ status: 'pending' }] });
  assertEquals(its.find((x) => x.type === 'model').since, '2026-11-10T10:00:00Z');
  assertEquals(its.find((x) => x.type === 'peer').since, null);
  const now = Date.parse('2026-11-29T00:00:00Z');
  assertEquals(idleDaysOf({ milestones: [{ done: true, done_at: '2026-11-19' }, { done: false }] }, now), 10);
  assertEquals(idleDaysOf({ milestones: [{ done: false }], joined_at: '2026-11-27T00:00:00Z' }, now), 2);
  assertEquals(idleDaysOf({ milestones: [{ done: true, done_at: '2026-10-01' }] }, now), null);
  const q: any = expertQueue({ now, people: [
    { id: 'a', name: 'أ', mentor: true, milestones: [{ done: false }], joined_at: '2026-11-01T00:00:00Z' },
    { id: 'b', name: 'ب', milestones: [{ done: false }], joined_at: '2026-11-25T00:00:00Z' },
    { id: 't', name: 'ت', is_test: true, milestones: [{ done: false }], joined_at: '2026-10-01T00:00:00Z' },
  ] });
  // عمله الفعلي يغلب تاريخ معلمه غير المؤكَّد، ومن سلّم ما بيده لا يُقال عنه عالق
  assertEquals(idleDaysOf({ milestones: [{ done: false }], joined_at: '2026-10-01', active_at: '2026-11-28T00:00:00+00:00' }, now), 1);
  assertEquals(idleDaysOf({ milestones: [{ done: true, done_at: '2026-11-19' }, { done: false }], active_at: '2026-11-01' }, now), 10);
  assertEquals(idleDaysOf({ milestones: [{ done: false }], joined_at: '2026-10-01', handed: true }, now), null);
  assertEquals(q.idle.map((x: any) => [x.participant_id, x.mentor]), [['a', true]]);
  assert(q.idle[0].days >= IDLE_DAYS);
  assertEquals(q.total, 0);
});

Deno.test('ذاكرة الصندوق: participants تُقرأ من الذاكرة حتى يفرغها فعل كتابة (invalidateQueue)، والقراءات وحدها لا تفرغها', async () => {
  installFake({ experts: [], cohorts: [], cohort_groups: [], expert_requests: [] });
  const FL: any = await import('./file.ts');
  FL.invalidateQueue();
  const e = { id: 'x-cache', email: 'x@example.com', status: 'active', roles: ['mentor'] };
  const a = await FL.participants(e);
  assert(a === await FL.participants(e), 'الطلب الثاني من الذاكرة');
  FL.invalidateQueue('x-cache');
  assert(a !== await FL.participants(e), 'بعد الإفراغ يُحسب من جديد');
  assertEquals(FL.QUEUE_TTL_MS, 30_000);
  const src = await Deno.readTextFile(new URL('./index.ts', import.meta.url));
  assert(src.includes('if (!isQueueRead(action)) FL.invalidateQueue();'));
  const reads = src.match(/const QUEUE_READS = new Set\(\[([\s\S]*?)\]\)/)![1];
  for (const w of ['xp.review', 'xp.review-bulk', 'xp.capstone-review', 'xp.respond', 'xp.rate', 'xp.nudge']) assert(!reads.includes(`'${w}'`), w);
});

Deno.test('مراجعة عدد الرحلة بند بموعده في «بانتظارك»: قبل نهاية الثاني، وبعدها يُقال مضى موعدها، ولا بند حين تُغلق', async () => {
  const { sprintReviewNeed } = await import('./sprint.js');
  const { nothingAtHand } = await import('./journey-map.js');
  const s = (n: number, to: string, status = 'active', items: any[] = []) => ({ key: `s${n}`, title_ar: `س${n}`, status, sprint: { n, of: 3, unit: 'سبرنت', ask: '' }, window: { to }, items });
  const j = [s(1, '2027-01-10', 'done'), s(2, '2027-01-24'), s(3, '2027-02-07', 'locked')];
  assertEquals(sprintReviewNeed(j, '2027-01-10'), null);
  assertEquals(sprintReviewNeed(j, '2027-01-20'), { due: '2027-01-24', text: 'راجع عدد رحلته قبل نهاية 24 يناير' });
  assert(sprintReviewNeed(j, '2027-01-26')?.text.startsWith('راجع عدد رحلته: مضى موعدها في 24 يناير'));
  assertEquals(sprintReviewNeed(j, '2027-02-08'), null);
  const q: any = expertQueue({ people: [{ id: 'a', name: 'أ', milestones: [], src: { sprintReview: sprintReviewNeed(j, '2027-01-20') } }] });
  assertEquals([q.total, q.per.a, q.by_key.sprint_review], [1, 1, 1]);
  const it = (status: string) => ({ id: status, kind: 'model', required: true, status });
  assertEquals(nothingAtHand([s(1, '', 'active', [it('submitted'), it('done')]), s(2, '', 'locked')]), true);
  assertEquals(nothingAtHand([s(1, '', 'active', [it('submitted'), it('pending')])]), false);
  assertEquals(nothingAtHand([{ key: 'x', status: 'active', items: [it('submitted')] }]), false);
});
