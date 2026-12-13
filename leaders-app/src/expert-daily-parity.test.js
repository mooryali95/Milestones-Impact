// أعداد الخبير، المرحلة 2 (الفروق الثلاثة): رأس اللوحة يساوي نظرة المشرف للنطاق نفسه وفيه قوائم 360 والتقييم الختامي وقرارات
// الفريق وطلب تعديل البطاقة المتأخر بمهلته. الإجماليات تُبنى كما يبنيها الخادم (kindTotals ومهلة lateCutoff)، والنظرة من overviewOf
import { describe, expect, it } from 'vitest';
import { countsOf, INBOX_BLOCKING, kindTotals } from '../../supabase/functions/leaders-api/expert-counts.js';
import { overviewOf } from '../../supabase/functions/leaders-api/supervisor-view.js';
import { lateCutoff, QUEUE_SLA } from '../../supabase/functions/leaders-api/queue-order.js';
import { EXPERT_DAILY_AR, XP_INBOX_AR } from '../../supabase/functions/leaders-api/labels.js';
import { inboxChips, inboxTally, INBOX_KINDS } from './xp-inbox.js';
import { reviewTally } from './xp-today.js';

const NOW = Date.parse('2026-12-13T09:00:00Z');
const ago = (d) => new Date(NOW - d * 864e5).toISOString();
// p1 وp2 من مشاركي الخبير، وp3 يقرّر وثيقته وتقييمه الختامي نائبًا في فريق الدفعة (capOnly)، وt حساب اختبار لا يُعدّ
const people = ['p1', 'p2', 'p3'].map((id) => ({ id, name: id, judge_id: 'x', judge: 'خ' }));
const T = { is_test: false };
const rows = {
  gates: [['p1', 30], ['p2', 0]],
  caps: [['p2', 1]],
  team: [['p3', 2]],
  finals: [['p3', 3]],
  core: [['p1', 40]],
  reopen: [['p2', 20]],
  f360: [['p1', 0], ['t', 0]],
  model: [['p1', 50], ['p2', 60]],
  guidance: [['p2', 9]],
};

function fixture() {
  const ok = (p) => p !== 't';
  const late = (list, sla) => list.filter(([p, d]) => ok(p) && ago(d) <= lateCutoff(sla, NOW)).length;
  const n = (list) => list.filter(([p]) => ok(p)).length;
  const kt = (kind, list) => kindTotals(kind, list.map(([p, d]) => ({ at: ago(d), participants: p === 't' ? { is_test: true } : T })), NOW);
  const reopen = kt('card_reopen', rows.reopen), f3 = kt('f360', rows.f360), core = kt('core_update', rows.core);
  // حمولة xp.reviews كما يرسلها الخادم بعد المرحلة 2
  const reviews = {
    success: true, advisor: true, items: [], capstones: [],
    gates_counted: n(rows.gates), gates_late_counted: late(rows.gates, QUEUE_SLA.gate),
    capstones_counted: n(rows.caps), capstones_late_counted: late(rows.caps, QUEUE_SLA.doc),
    to_read: 0, to_decide: n(rows.team), team_items: [], team_finals: rows.finals.map(([p, d]) => ({ participant_id: p, submitted_at: ago(d), participants: { full_name: p } })),
    core_updates_counted: core.counted, core_updates_late_counted: core.late,
    card_reopens_counted: reopen.counted, card_reopens_late_counted: reopen.late,
    f360_counted: f3.counted, f360_late_counted: f3.late, read_counted: n(rows.model),
  };
  // بنود نظرة المشرف للنطاق نفسه (supervisor.ts collect بعد المرحلة 2)
  const items = [
    ...rows.gates.map(([p, d], i) => ({ kind: 'model_gate', id: `g${i}`, participant_id: p, at: ago(d) })),
    ...[...rows.caps, ...rows.team].map(([p, d]) => ({ kind: 'capstone', id: p, participant_id: p, at: ago(d) })),
    ...rows.finals.map(([p, d]) => ({ kind: 'final', id: p, participant_id: p, at: ago(d) })),
    ...rows.core.map(([p, d]) => ({ kind: 'core_update', id: p, participant_id: p, at: ago(d) })),
    ...rows.reopen.map(([p, d]) => ({ kind: 'card_reopen', id: p, participant_id: p, at: ago(d) })),
    ...rows.f360.filter(([p]) => ok(p)).map(([p, d], i) => ({ kind: 'f360', id: `c${i}`, participant_id: p, at: ago(d) })),
    ...rows.model.map(([p, d], i) => ({ kind: 'model', id: `m${i}`, participant_id: p, at: ago(d) })),
    ...rows.guidance.map(([p, d], i) => ({ kind: 'guidance', id: `r${i}`, participant_id: p, at: ago(d) })),
  ];
  return { reviews, items };
}

describe('رأس اللوحة يساوي نظرة المشرف بعد إغلاق الفروق الثلاثة', () => {
  it('الحابس ومتأخره متساويان، وفيهما 360 والختامي وقرار الفريق وطلب التعديل المتأخر', () => {
    const { reviews, items } = fixture();
    const ov = overviewOf({ items, people, now: NOW });
    const head = inboxTally({ reviews, late: reviewTally(reviews, { finals: true }, NOW).late, now: NOW });
    expect(head.blocking).toBe(ov.blocking);
    expect(head.late).toBe(ov.blocking_late);
    expect([ov.blocking, ov.blocking_late]).toEqual([8, 3]);
    expect(ov.by_kind.final).toBe(1);
    expect(head.by.f360).toBe(1);
    expect(head.by.change).toBe(2);
    // قسم «راجع» يعدّ ما يسرده: بلا قرار الفريق (قسمه منفصل) وبلا قوائم 360 (قسمها في «مشاركوك»)
    expect(reviewTally(reviews, { finals: true }, NOW).decisions).toBe(ov.blocking - head.by.team - head.by.f360);
    expect(countsOf(items, { now: NOW }).reading).toBe(head.by.reading);
  });

  it('طلب التعديل لا يُعدّ مرتين حين يحمله صندوق الخادم أيضًا', () => {
    const { reviews } = fixture();
    expect(inboxTally({ reviews, queue: { by_key: { card_reopen: 1 } }, now: NOW }).by.change).toBe(2);
    // حمولة أقدم بلا الإجمالي المنفصل: صندوق الخادم مصدره
    const { card_reopens_counted: _a, card_reopens_late_counted: _b, ...old } = reviews;
    expect(inboxTally({ reviews: old, queue: { by_key: { card_reopen: 1 } }, now: NOW }).by.change).toBe(2);
  });

  it('قوائم 360 تُعدّ في الحابس بلا شريحة تفتح صندوقًا فارغًا، ونصوصها بلا شَرطة', () => {
    expect(INBOX_BLOCKING).toContain('f360');
    expect(INBOX_KINDS).toContain('f360');
    const { reviews } = fixture();
    const t = inboxTally({ reviews, now: NOW });
    expect(inboxChips(t, XP_INBOX_AR).map(([k]) => k)).not.toContain('f360');
    const all = [XP_INBOX_AR.kind.f360, EXPERT_DAILY_AR.header(3, 2, 1), EXPERT_DAILY_AR.subject(11), EXPERT_DAILY_AR.more(2), EXPERT_DAILY_AR.footnote, EXPERT_DAILY_AR.readingNote].join(' ');
    expect(all).not.toMatch(/[–—]/);
    expect(EXPERT_DAILY_AR.header(3, 2, 1)).toBe('يحبس مشاركًا وينتظرك 3 · للقراءة 2 · للعلم 1');
    expect(EXPERT_DAILY_AR.subject(11)).toBe('بريدك اليومي · 11 بندًا ينتظرك');
    expect(EXPERT_DAILY_AR.subject(0)).toBe('بريدك اليومي');
  });
});
