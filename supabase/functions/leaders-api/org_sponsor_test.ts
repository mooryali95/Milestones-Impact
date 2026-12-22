// سجل رعاية الجهة (org-sponsor.js): كل فئة، والوسم المحسوب لما ثُبّت قبل المرحلة 1، والمدموج خارج العد، والمجموع يجتمع
import './_test_env.ts';
import { assertEquals } from 'jsr:@std/assert@1.0.19';
import { breakdownAddsUp, contractState, derivedKind, localDay, orgSponsorBreakdown } from './org-sponsor.js';
import { isOrgVisible } from './counting.ts';
const { breakdownsFor } = await import('./org-sponsor.ts');

const org = { id: 'o1', seats: 60, contract_starts: '2026-01-01', contract_ends: '2026-11-30' };
const today = '2026-12-09';
const both = (pid: string, x: Record<string, unknown>) => ['assessment', 'program'].map((item) => ({ participant_id: pid, item, revoked_at: null, ...x }));
const sp = { source: 'sponsor', organization_id: 'o1' };

const members = ['in', 'after', 'before', 'over', 'old', 'pend', 'cov', 'rej', 'rev', 'none'].map((id) => ({ id, full_name: id, created_at: '2026-05-01T00:00:00Z', status: 'enrolled' }));
const ents = [
  ...both('in', { ...sp, created_at: '2026-06-01T00:00:00Z' }),
  ...both('after', { ...sp, created_at: '2026-12-05T00:00:00Z', exception_kind: 'after', exception_reason: 'موافقة المدير', exception_by: 'a@x' }),
  ...both('before', { ...sp, created_at: '2025-12-20T00:00:00Z', exception_kind: 'before', exception_reason: 'تسجيل مبكر', exception_by: 'a@x' }),
  ...both('over', { ...sp, created_at: '2026-06-01T00:00:00Z', exception_kind: 'over_seats', exception_reason: 'مقعد إضافي', exception_by: 'b@x' }),
  ...both('old', { ...sp, created_at: '2026-12-02T00:00:00Z' }),   // قبل المرحلة 1 بلا وسم وبعد نهاية العقد
  ...both('cov', { source: 'paid', organization_id: null, created_at: '2026-04-01T00:00:00Z' }),
  ...both('rev', { ...sp, created_at: '2026-04-01T00:00:00Z', revoked_at: '2026-08-01T00:00:00Z', revoked_by: 'admin' }),
];
const reqs = [
  { participant_id: 'pend', organization_id: 'o1', status: 'pending', kind: 'contract', created_at: '2026-12-06' },
  { participant_id: 'rej', organization_id: null, status: 'rejected', kind: 'claim', decided_by: 'c@x', decided_at: '2026-07-01', reason: 'لا ترشيح' },
  { participant_id: 'stranger', organization_id: 'o1', status: 'pending', kind: 'seats', created_at: '2026-12-07' },
];

Deno.test('org sponsor: كل فئة في مكانها والمجموع يجتمع', () => {
  const { summary: s, rows } = orgSponsorBreakdown({ org, members, ents, reqs, seatsUsed: 5, pendingApprovals: 2, today });
  const cat = Object.fromEntries(rows.map((r: any) => [r.id, r.category]));
  assertEquals(cat, { in: 'inside', after: 'exception', before: 'exception', over: 'exception', old: 'exception', pend: 'pending', cov: 'covered', rej: 'rejected', rev: 'rejected', none: 'other' });
  assertEquals(s.total, 10);
  assertEquals(s.seat_inside, 1);
  assertEquals(s.seat_exception, { after: 2, before: 1, over_seats: 1, total: 4 });
  assertEquals([s.pending_sponsorship, s.covered_elsewhere, s.rejected_or_revoked, s.other], [1, 1, 2, 1]);
  assertEquals(breakdownAddsUp(s), true);
  assertEquals(s.contract, { state: 'ended', starts: '2026-01-01', ends: '2026-11-30', seats: 60, seats_used: 5, ending: null });
  // الطلب المعلق لغير العضو (طلب مقعد الجهة) يُعدّ في «ينتظرك» لا في المسجلين
  assertEquals(s.pending, { approvals: 2, sponsorship: 2, members: 1, unlinked: 1 });
});

Deno.test('org sponsor: ما ثُبّت قبل المرحلة 1 بلا وسم يُحسب من التاريخ ويُعلَّم derived', () => {
  const { rows, summary } = orgSponsorBreakdown({ org, members, ents, reqs, today });
  const old = rows.find((r: any) => r.id === 'old') as any;
  assertEquals([old.exception_kind, old.derived], ['after', true]);
  const after = rows.find((r: any) => r.id === 'after') as any;
  assertEquals([after.derived, after.approved_by, after.reason], [false, 'a@x', 'موافقة المدير']);
  assertEquals(summary.derived, 1);
  assertEquals(derivedKind('2025-12-31T20:00:00Z', org), 'before');
  assertEquals(derivedKind('2026-11-30T10:00:00Z', org), null);
});

Deno.test('org sponsor: حال العقد', () => {
  assertEquals(contractState(org, '2026-06-01').state, 'in_term');
  assertEquals(contractState(org, '2025-06-01').state, 'before');
  assertEquals(contractState(org, today).state, 'ended');
  assertEquals(contractState({}, today).state, 'none');
});

Deno.test('org sponsor: المدموج خارج العد، وقراءة الجهات المجمعة تفصل كل جهة', () => {
  const people = [
    { id: 'a', organization_id: 'o1', merged_into: null, is_demo: false, is_test: false },
    { id: 'b', organization_id: 'o1', merged_into: 'a', is_demo: false, is_test: false },
    { id: 'c', organization_id: 'o2', merged_into: null, is_demo: false, is_test: false },
  ].filter((p) => isOrgVisible(p));
  const data = { ents: [...both('a', { ...sp, created_at: '2026-06-01' }), ...both('b', { ...sp, created_at: '2026-06-01' })], reqs: [] };
  const out = breakdownsFor([org, { id: 'o2', seats: null }], people, data, { o1: 2 });
  assertEquals(out.o1.summary.total, 1);
  assertEquals(out.o1.summary.seat_inside, 1);
  assertEquals(out.o2.summary.other, 1);
  assertEquals(out.o2.summary.contract.seats_used, 0);
  assertEquals(breakdownAddsUp(out.o1.summary) && breakdownAddsUp(out.o2.summary), true);
});

Deno.test('org sponsor: طلبات معلقة من غير المرتبطين ومن عضو بمقعد تُفصل عن فئة «رعاية معلّقة»', () => {
  const members = [{ id: 'a' }, { id: 'b' }];
  const ents = both('a', { ...sp, created_at: '2026-02-01T10:00:00Z' });
  const reqs = ['a', 'b', 'x'].map((p) => ({ participant_id: p, organization_id: 'o1', status: 'pending', kind: 'seats', created_at: '2026-12-01' }));
  const { summary } = orgSponsorBreakdown({ org, members, ents, reqs, today });
  assertEquals(summary.pending_sponsorship, 1);
  // a له مقعد حي من الجهة: طلبه المعلق قديم حسمه المقعد فلا يُعد في «ينتظرك»
  assertEquals(summary.pending, { approvals: 0, sponsorship: 2, members: 1, unlinked: 1 });
  assertEquals(breakdownAddsUp(summary), true);
});

Deno.test('org sponsor: حد اليوم بتوقيت الرياض', () => {
  assertEquals(derivedKind('2025-12-31T21:30:00Z', org), null);
  assertEquals(derivedKind('2025-12-31T20:30:00Z', org), 'before');
  assertEquals(contractState(org, localDay(new Date('2026-11-30T21:30:00Z'))).state, 'ended');
  assertEquals(contractState(org, localDay(new Date('2026-11-30T20:30:00Z'))).state, 'in_term');
});

Deno.test('org sponsor: breakdownsFor يفهرس مرة ويطابق الحساب المنفرد', () => {
  const o2 = { ...org, id: 'o2' };
  const members = [{ id: 'a', organization_id: 'o1' }, { id: 'b', organization_id: 'o2' }];
  const data = { ents: both('a', { ...sp, created_at: '2026-02-01T10:00:00Z' }), reqs: [{ participant_id: 'z', organization_id: 'o2', status: 'pending', created_at: '2026-12-01' }] };
  const out = breakdownsFor([org, o2], members as any, data, { o1: 1 });
  assertEquals(out.o1.summary.seat_inside, 1);
  assertEquals(out.o2.summary.pending, { approvals: 0, sponsorship: 1, members: 0, unlinked: 1 });
  assertEquals(out.o2.summary.other, 1);
});

Deno.test('org sponsor: الطلب المعلق لمن له مقعد حي لا يُعد، والملحق بدفعة الجهة يُوسم بالمقعد', () => {
  const extra = [
    { participant_id: 'in', organization_id: 'o1', status: 'pending', kind: 'seats', created_at: '2026-12-08' },
  ];
  const { summary: s, rows } = orgSponsorBreakdown({ org, members, ents, reqs: [...reqs, ...extra], seatsUsed: 5, today, cohortSeat: new Set(['pend']) });
  assertEquals(s.pending.sponsorship, 2);
  assertEquals(rows.find((r: any) => r.id === 'in')!.category, 'inside');
  assertEquals((rows.find((r: any) => r.id === 'pend') as any).holds_seat, true);
  assertEquals(s.pending_holding_seat, 1);
  assertEquals(breakdownAddsUp(s), true);
});

Deno.test('org sponsor: لا يُسقط من «ينتظرك» إلا طلب المقعد/العقد لهذه الجهة ممن له مقعد فيها', () => {
  const extra = [
    { participant_id: 'in', organization_id: 'o1', status: 'pending', kind: 'seats', created_at: '2026-12-08' },
    { participant_id: 'after', organization_id: 'o1', status: 'pending', kind: 'claim', created_at: '2026-12-08' },
    { participant_id: 'before', organization_id: 'o9', status: 'pending', kind: 'contract', created_at: '2026-12-08' },
  ];
  const { summary } = orgSponsorBreakdown({ org, members, ents, reqs: [...reqs, ...extra], today });
  // in: يغلقه الإغلاق الآلي فلا يُعد؛ after (claim) وbefore (جهة أخرى) يبقيان معدودين
  assertEquals(summary.pending, { approvals: 0, sponsorship: 4, members: 3, unlinked: 1 });
});
