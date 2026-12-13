// تصور لوحة الخبير، المرحلة 3 (الخادم): ما تغيّر في الواجهة لتقرأ صفحات الطابور وإجمالياته الصادقة.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compareQueue, mergeQueuePage, QUEUE_ORDERS, QUEUE_SLA } from '../../supabase/functions/leaders-api/queue-order.js';
import { readingList } from '../../supabase/functions/leaders-api/model-review.js';
import { XP_QUEUE_AR } from '../../supabase/functions/leaders-api/labels.js';
import { decisionQueue, filterQueue, mergeQueueMore, queueHasMore, queueLoaded, queueNextOffset, QUEUE_OVERLAP, queueTotalFor, settleDoc, settleItem, settleMany, sortQueue } from './xp-queue.js';
import { reviewTally } from './xp-today.js';
import { waitingAction } from './xp-triage.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const NOW = Date.parse('2026-12-12T09:00:00Z');
const ago = (days, min = 0) => new Date(NOW - days * 864e5 - min * 6e4).toISOString();
const card = (id, pid, days, extra = {}) => ({ id, participant_id: pid, status: 'submitted', submitted_at: ago(days, Number(id.replace(/\D/g, '')) || 0), participants: { full_name: `م ${pid}`, organization_name: '' }, learning_models: { key: 'initiative-charter' }, ...extra });
const readItem = (id, pid, days, extra = {}) => ({ id, participant_id: pid, status: 'submitted', submitted_at: ago(days), participants: { full_name: `م ${pid}` }, learning_models: { key: 'swot', title_ar: 'سوات' }, ...extra });
const cap = (pid, days, extra = {}) => ({ participant_id: pid, status: 'submitted', submitted_at: ago(days, 7), participants: { full_name: `م ${pid}`, organization_name: '' }, ...extra });
const src = read('./screens/ExpertPortal.jsx');

describe('ترتيب الواجهة هو ترتيب الخادم (queue-order.js)', () => {
  const gates = Array.from({ length: 30 }, (_, i) => card(`g${i}`, `p${i}`, i % (QUEUE_SLA.gate + 5)));
  const caps = Array.from({ length: 10 }, (_, i) => cap(`d${i}`, i % (QUEUE_SLA.doc + 4)));
  it('لكل ترتيب: sortQueue في الشاشة يطابق صفحات mergeQueuePage التي يقطع بها الخادم', () => {
    for (const order of QUEUE_ORDERS) {
      const ui = decisionQueue({ gates, caps }, NOW, order).map((r) => r.key);
      const parts = [
        { kind: 'gate', rows: gates.map((x) => ({ key: `gate:${x.id}`, at: x.submitted_at, name: x.participants.full_name })) },
        { kind: 'doc', rows: caps.map((x) => ({ key: `doc:${x.participant_id}`, at: x.submitted_at, name: x.participants.full_name })) },
      ];
      const server = [...mergeQueuePage(parts, { order, offset: 0, limit: 25, now: NOW }), ...mergeQueuePage(parts, { order, offset: 25, limit: 25, now: NOW })].map((r) => r.key);
      expect(server, order).toEqual(ui);
    }
  });
  it('late المتأخر أولًا، وdue ما لم يتأخر أولًا، وoldest بالأقدم تسليمًا', () => {
    const q = (order) => decisionQueue({ gates: [card('a1', 'a', 0), card('b2', 'b', QUEUE_SLA.gate + 3)], caps: [cap('c', 1)] }, NOW, order).map((r) => r.key);
    expect(q('late')[0]).toBe('gate:b2');
    expect(q('due').at(-1)).toBe('gate:b2');
    expect(q('oldest')).toEqual(['gate:b2', 'doc:c', 'gate:a1']);
    expect(sortQueue(decisionQueue({ gates: [card('a1', 'a', 0)] }, NOW))).toHaveLength(1);
    expect(typeof compareQueue('late')).toBe('function');
  });
  it('الصف يحمل وسم الاختبار والدفعة، والشريحة بالدفعة', () => {
    const q = decisionQueue({ gates: [card('a1', 'a', 1, { cohort_id: 'c1', participants: { full_name: 'أ', is_test: true } }), card('b2', 'b', 1, { cohort_id: 'c2' })] }, NOW);
    expect(q.find((r) => r.id === 'a1')).toMatchObject({ test: true, cohort: 'c1' });
    expect(filterQueue(q, { cohort: 'c2' }).map((r) => r.id)).toEqual(['b2']);
  });
});

describe('إجماليات الخادم و«اعرض المزيد» من الخادم', () => {
  const d = { success: true, advisor: true, items: [card('g1', 'a', 1), readItem('r1', 'a', 2)], capstones: [cap('d', 1)],
    gates_total: 120, gates_late: 30, capstones_total: 20, capstones_late: 4, queue_total: 140, queue_counted: 138, queue_offset: 0 };
  it('الإجمالي الصادق للشرائح المعروفة في الخادم، وnull للبحث والدفعة والمحال', () => {
    expect(queueTotalFor(d, {}, 2)).toBe(142);
    expect(queueTotalFor(d, { kind: 'gate' })).toBe(120);
    expect(queueTotalFor(d, { kind: 'doc', late: true })).toBe(4);
    expect(queueTotalFor(d, { late: true })).toBe(34);
    expect(queueTotalFor(d, { q: 'م' })).toBeNull();
    expect(queueTotalFor(d, { cohort: 'c1' })).toBeNull();
    expect(queueTotalFor(d, { ref: true })).toBeNull();
    expect(queueTotalFor({ items: [] }, {})).toBeNull();
  });
  it('الإزاحة التالية ما حُمِّل وما زال منتظرًا، والدمج بلا تكرار والأعداد من الأحدث', () => {
    expect(queueLoaded(d)).toBe(2);
    expect(queueHasMore(d)).toBe(true);
    const page = { success: true, part: 'queue', items: [card('g1', 'a', 1), card('g2', 'b', 3)], capstones: [cap('d', 1), cap('e', 2)], queue_total: 139, cohorts: [{ id: 'c1', name: 'أ' }] };
    const m = mergeQueueMore(d, page);
    expect(m.items.map((x) => x.id)).toEqual(['g1', 'r1', 'g2']);
    expect(m.capstones.map((x) => x.participant_id)).toEqual(['d', 'e']);
    expect([m.queue_total, m.part, m.cohorts]).toEqual([139, undefined, [{ id: 'c1', name: 'أ' }]]);
    // صفحة أولى بترتيب جديد تحل محل الطابور وتبقي القراءة
    const r = mergeQueueMore(d, { ...page, items: [card('g9', 'z', 4)], capstones: [] }, { replace: true });
    expect(r.items.map((x) => x.id)).toEqual(['r1', 'g9']);
    expect(r.capstones).toEqual([]);
    expect(mergeQueueMore(d, { success: false })).toBe(d);
  });
  it('الصفحة التالية تتداخل مع آخر المحمّل، فما قُضي فيه من غير الخبير لا يُسقط بندًا لم يُحمَّل، والمكرر يُزال', () => {
    expect(queueNextOffset(d)).toBe(0);
    // 30 بطاقة محمّلة بالترتيب، وفي الخادم 31؛ قضى الفريق في الخامسة فصار ترتيب الخادم بلاها
    const server = Array.from({ length: 31 }, (_, i) => card(`k${i}`, `n${i}`, 40 - i));
    const loaded = { success: true, advisor: true, items: server.slice(0, 30), capstones: [], queue_total: 31 };
    const after = server.filter((x) => x.id !== 'k4');
    const off = queueNextOffset(loaded);
    expect(off).toBe(30 - QUEUE_OVERLAP);
    const m = mergeQueueMore(loaded, { success: true, part: 'queue', items: after.slice(off, off + 100), capstones: [], queue_total: 30 });
    const ids = m.items.map((x) => x.id);
    expect(ids).toContain('k30');
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('واجهة «اعرض المزيد» تطلب صفحة الطابور من الخادم بعد المحمّل، وتغيير الترتيب يعيد الصفحة الأولى', () => {
    expect(src).toContain("xpCall('xp.reviews', { part: 'queue', order: by, offset: replace ? 0 : queueNextOffset(d) })");
    // الطابور محمّل كله: يُرتَّب محليًا ولو جاء بعد «اعرض المزيد» (إزاحته ليست صفرًا)
    expect(src).toContain('if (!serverMore) { setOrder(o); return; }');
    expect(src).toContain('if (limit + QUEUE_PAGE > rows.length && serverMore && !(await fetchQueue())) return;');
    expect(src).toContain('testid="xp-queue-order"');
    expect(src).toContain('data-testid="xp-queue-cap"');
  });
});

describe('الإخراج المحلي يحدّث الإجماليات الصادقة', () => {
  const base = { success: true, advisor: true, items: [card('g1', 'a', QUEUE_SLA.gate + 2), card('g2', 't', 1, { participants: { full_name: 'ت', is_test: true } }), readItem('r1', 'a', 1), readItem('r2', 'a', 1)],
    capstones: [cap('d', QUEUE_SLA.doc + 1)], gates_total: 2, gates_counted: 1, gates_late: 1, gates_late_counted: 1, read_total: 2, read_counted: 2, read_shown: 2,
    capstones_total: 1, capstones_counted: 1, capstones_late: 1, capstones_late_counted: 1, queue_total: 3, queue_counted: 2, pending_total: 4, pending_shown: 4, pending_counted: 3 };
  it('قرار البطاقة المتأخرة ينقص البطاقات ومتأخرها والطابور، والاختبار ينقص الإجمالي وحده', () => {
    const a = settleItem(base, 'g1', { status: 'reviewed' }, new Date(NOW));
    expect([a.gates_total, a.gates_counted, a.gates_late, a.gates_late_counted, a.queue_total, a.queue_counted, a.read_total]).toEqual([1, 0, 0, 0, 2, 1, 2]);
    const b = settleItem(base, 'g2', { status: 'reviewed' }, new Date(NOW));
    expect([b.gates_total, b.gates_counted, b.queue_counted]).toEqual([1, 1, 2]);
  });
  it('«قرأتها كلها» بمعرّفات المعروض تنقص ما للقراءة وحده وتنقلها إلى «آخر ما قُرئ»', () => {
    const m = settleMany(base, ['r1', 'r2'], { status: 'reviewed' }, new Date(NOW));
    expect([m.read_total, m.read_counted, m.read_shown, m.gates_total]).toEqual([0, 0, 0, 2]);
    expect(m.items.filter((x) => x.status === 'reviewed').map((x) => x.id)).toEqual(['r1', 'r2']);
    expect(readingList(m.items).groups).toEqual([]);
  });
  it('قرار الوثيقة يخرجها محليًا بأعدادها', () => {
    const m = settleDoc(base, 'd', NOW);
    expect([m.capstones.length, m.capstones_total, m.capstones_counted, m.capstones_late, m.queue_total, m.queue_counted]).toEqual([0, 0, 0, 0, 2, 1]);
    expect(settleDoc(base, 'zz')).toBe(base);
  });
  it('حمولة بلا إجماليات (أقدم) لا تكتسب حقولًا', () => {
    const old = { success: true, items: [card('g1', 'a', 1)], pending_total: 1 };
    expect(Object.keys(settleItem(old, 'g1', { status: 'reviewed' }))).toEqual(['success', 'items', 'pending_total']);
  });
});

describe('العدّاد الصادق الواحد (البند 8)', () => {
  it('مربعات «يومك» ورأس القسم من إجماليات الخادم بلا حساب الاختبار، لا من المحمّل', () => {
    const d = { success: true, advisor: true, items: [card('g1', 'a', QUEUE_SLA.gate + 4)], capstones: [], gates_counted: 57, capstones_counted: 3, gates_late_counted: 9, capstones_late_counted: 1, read_counted: 210 };
    const t = reviewTally(d, { finals: false }, NOW);
    expect(t).toMatchObject({ decisions: 60, late: 10, reading: 210 });
    // أقدم المتأخر لا يُقال ما دام في الخادم متأخر لم يُحمَّل
    expect(t.oldest).toBeNull();
    const all = reviewTally({ ...d, gates_late_counted: 1, capstones_late_counted: 0 }, { finals: false }, NOW);
    expect(all.oldest).toBe(QUEUE_SLA.gate + 4);
    // بلا إجماليات: المحمّل كما كان
    expect(reviewTally({ success: true, advisor: true, items: [card('g1', 'a', 1)], capstones: [] }, { finals: false }, NOW).decisions).toBe(1);
    expect(src).toContain("const all = reviewTally(d, { finals: !!onFile })");
    expect(src).toContain('<bdi>{tally.decisions}</bdi>');
  });
  it('بند البطاقة في «ينتظرني» يقفز إلى صفها في الطابور', () => {
    expect(waitingAction({ type: 'card', participant_id: 'p1' })).toMatchObject({ anchor: 'xp-reviews', row: { pid: 'p1', type: 'card' } });
    expect(src).toContain("const reading = reveal.type === 'model' && groups.some((g) => g.id === reveal.pid);");
  });
});

describe('قائمة خفيفة، و«قرأتها كلها» بمعرّفات المعروض', () => {
  it('الإجابات تُجلب عند الفتح (xp.review-item) وتُحفظ في ذاكرة القسم، والحمولة الأقدم تُعرض كما هي', () => {
    expect(src).toContain("xpCall('xp.review-item', { id: x.id })");
    // رد بلا بند لا يُسقط القسم كله: يظهر خطأ قابل لإعادة المحاولة
    expect(src).toContain('if (!r.success || !r.item) return');
    expect(src).toContain('const inline = x.answers !== undefined;');
    expect(src).toContain('<ItemAnswers x={x} cache={cache} />');
    expect(src).toContain('<ItemAnswers x={m.items[at]} fields={m.model?.fields} cache={answers} />');
    const portal = src.slice(src.indexOf('function AdvisorReviews'), src.indexOf('// مشاركو الخبير'));
    expect(portal).not.toContain('answers={x.answers}');
  });
  it('يرسل معرّفات المعروض، ويقول العدد الذي عُلِّم فعلًا', () => {
    expect(src).toContain("xpCall('xp.review-bulk', { participant_id: g.id, ids })");
    expect(XP_QUEUE_AR.readMarked(2, 2, 'سارة')).toBe('عُلّم ما سلّمه سارة مقروءًا.');
    expect(XP_QUEUE_AR.readMarked(1, 3, 'سارة')).toContain('1 من 3');
  });
  it('قرار الوثيقة وقرار البطاقة لا يعيدان قراءة القائمة كلها', () => {
    expect(src).toContain('setD((cur) => settleDoc(cur, r.pid)); dirty.current = true; sync();');
    expect(src).toContain('const sync = () => { if (dirty.current) { dirty.current = false; if (onChanged) { skipRev.current = true; onChanged(); } } };');
  });
});
