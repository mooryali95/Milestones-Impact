// أعداد الخبير، المرحلة 2 (الفروق الثلاثة) في الخادم: نظرة المشرف تجمع التقييم الختامي، وإجماليات xp.reviews الجديدة (قوائم 360
// وطلب تعديل البطاقة بمتأخره) من kindTotals بحد المهلة نفسه، فيساوي رأس اللوحة (inboxTally) نظرة المشرف للنطاق نفسه
import { assertEquals } from 'jsr:@std/assert@1.0.19';
import { countsOf, kindTotals, lateDays } from './expert-counts.js';
import { OVERVIEW_KINDS, overviewOf } from './supervisor-view.js';
import { lateCutoff, QUEUE_SLA } from './queue-order.js';
import { inboxTally } from '../../../leaders-app/src/xp-inbox.js';
import { reviewTally } from '../../../leaders-app/src/xp-today.js';

const NOW = Date.parse('2026-12-13T09:00:00Z');
const ago = (d: number) => new Date(NOW - d * 864e5).toISOString();
const people = ['p1', 'p2', 'p3'].map((id) => ({ id, name: id, judge_id: 'x', judge: 'خ' }));

Deno.test('kindTotals: حد المهلة نفسه في نظرة المشرف (lateDays) وفي الطابور (lateCutoff)، وحساب الاختبار لا يُعدّ', () => {
  for (const kind of ['card_reopen', 'f360', 'core_update']) {
    for (let d = 0; d < 12; d++) {
      const t = kindTotals(kind, [{ at: ago(d) }, { at: ago(d), participants: { is_test: true } }], NOW);
      assertEquals(t.counted, 1);
      assertEquals(t.late, lateDays(kind, ago(d), NOW) > 0 ? 1 : 0, `${kind} ${d}`);
    }
  }
  for (let d = 0; d < 12; d++) assertEquals(kindTotals('card_reopen', [{ at: ago(d) }], NOW).late, ago(d) <= lateCutoff(QUEUE_SLA.gate as number, NOW) ? 1 : 0);
});

Deno.test('رأس اللوحة = نظرة المشرف: 360 والختامي وقرار الفريق وطلب التعديل المتأخر', () => {
  const kt = (kind: string, ds: number[]) => kindTotals(kind, ds.map((d) => ({ at: ago(d) })), NOW);
  const reopen = kt('card_reopen', [20]), f3 = kt('f360', [0]), core = kt('core_update', [40]);
  const reviews = {
    success: true, advisor: true, items: [], capstones: [], gates_counted: 2, gates_late_counted: 1, capstones_counted: 1, capstones_late_counted: 0,
    to_read: 0, to_decide: 1, team_items: [], team_finals: [{ participant_id: 'p3', submitted_at: ago(3) }],
    core_updates_counted: core.counted, core_updates_late_counted: core.late, card_reopens_counted: reopen.counted, card_reopens_late_counted: reopen.late,
    f360_counted: f3.counted, f360_late_counted: f3.late, read_counted: 1,
  };
  const items = [
    { kind: 'model_gate', id: 'g1', participant_id: 'p1', at: ago(30) }, { kind: 'model_gate', id: 'g2', participant_id: 'p2', at: ago(0) },
    { kind: 'capstone', id: 'p2', participant_id: 'p2', at: ago(1) }, { kind: 'capstone', id: 'p3', participant_id: 'p3', at: ago(2) },
    { kind: 'final', id: 'p3', participant_id: 'p3', at: ago(3) }, { kind: 'core_update', id: 'p1', participant_id: 'p1', at: ago(40) },
    { kind: 'card_reopen', id: 'p2', participant_id: 'p2', at: ago(20) }, { kind: 'f360', id: 'c1', participant_id: 'p1', at: ago(0) },
    { kind: 'model', id: 'm1', participant_id: 'p1', at: ago(50) },
  ];
  const ov = overviewOf({ items, people, now: NOW });
  const head = inboxTally({ reviews, late: reviewTally(reviews, { finals: true }, NOW)!.late, now: NOW });
  assertEquals([head.blocking, head.late], [ov.blocking, ov.blocking_late]);
  assertEquals([ov.blocking, ov.blocking_late, ov.reading], [8, 3, 1]);
  assertEquals(countsOf(items, { now: NOW }).blocking, ov.blocking);
  assertEquals((OVERVIEW_KINDS as any).final.label, 'التقييم الختامي');
});
