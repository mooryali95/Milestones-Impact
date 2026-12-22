// مرشح الدفعة في «صندوقك» (xp-scope.js): العنوان، والأعداد من توزيع الخادم لا من المحمّل، والإخراج المحلي ينقص الموضع معه
import { describe, expect, it } from 'vitest';
import { narrowPanel, narrowQueue, narrowReviews, panelCohorts } from './xp-scope.js';
import { inboxTally } from './xp-inbox.js';
import { reviewTally } from './xp-today.js';
import { decisionQueue, filterQueue, settleDoc, settleItem } from './xp-queue.js';
import { mergeXpSearch, parseXpRoute, viewPatch } from './xp-route.js';

const at = '2026-12-20T09:00:00Z';
const A = { org_id: 'o1', org_name: 'جهة الأفق', cohort_id: 'cA', cohort_name: 'دفعة أ' };
const B = { org_id: null, org_name: null, cohort_id: 'cB', cohort_name: 'دفعة ب' };
const card = (id, s) => ({ id, participant_id: `p-${id}`, status: 'submitted', submitted_at: at, participants: { full_name: id }, learning_models: { key: 'initiative-charter' }, ...s });
// المحمّل بطاقة من كل دفعة، والخادم يعدّ أكثر
const D = {
  success: true, advisor: true, items: [card('g1', A), card('g2', B)], capstones: [{ participant_id: 'd1', submitted_at: at, participants: {}, ...B }], team_items: [], team_finals: [],
  gates_total: 9, gates_counted: 9, gates_late: 0, gates_late_counted: 0, capstones_total: 1, capstones_counted: 1, capstones_late: 0, capstones_late_counted: 0, queue_total: 10, queue_counted: 10,
  read_total: 4, read_counted: 4, core_updates_counted: 1, core_updates_late_counted: 1, card_reopens_counted: 0, card_reopens_late_counted: 0, f360_counted: 0, f360_late_counted: 0,
  scopes: [{ ...A, card: 6, card_all: 6, reading: 4, reading_all: 4 }, { ...B, card: 3, card_all: 3, doc: 1, doc_all: 1, core_update: 1, core_update_late: 1 }],
};

describe('العنوان', () => {
  it('cohort يُقرأ ويُكتب ويبقى مع تغيير العرض وفتح ملف، والمشوّه يُهمل', () => {
    expect(parseXpRoute('/x', '?cohort=c-1&k=card')).toMatchObject({ cohort: 'c-1', k: 'card' });
    expect(parseXpRoute('/x/p/abc', '?cohort=c-1')).toMatchObject({ cohort: 'c-1', file: 'abc' });
    for (const bad of ['', '?cohort=', '?cohort=%3Cb%3E', '?cohort=a%20b']) expect(parseXpRoute('/x', bad).cohort).toBe('');
    expect(mergeXpSearch('?cohort=c-1', viewPatch('sessions'))).toContain('cohort=c-1');
    expect(mergeXpSearch('?cohort=c-1&k=doc', { cohort: '' })).toBe('?k=doc');
  });
});

describe('narrowReviews', () => {
  it('بلا دفعة تعود الحمولة نفسها، ومعها القوائم والأعداد لها وحدها ولو لم تُحمَّل كلها', () => {
    expect(narrowReviews(D, '')).toBe(D);
    const a = narrowReviews(D, 'cA'), b = narrowReviews(D, 'cB');
    expect(a.items.map((x) => x.id)).toEqual(['g1']);
    expect([a.gates_counted, a.capstones_counted, a.queue_total, a.read_counted, a.core_updates_counted]).toEqual([6, 0, 6, 4, 0]);
    expect([b.gates_counted, b.capstones_counted, b.queue_total, b.read_counted, b.core_updates_late_counted]).toEqual([3, 1, 4, 0, 1]);
    const n = (d) => inboxTally({ reviews: d, late: reviewTally(d).late }).total;
    expect(n(a) + n(b)).toBe(n(D));
    expect(reviewTally(b).late).toBe(1);
  });
  it('خادم بلا توزيع: يُعدّ المحمّل وحده ولا يُدّعى إجمالي', () => {
    const b = narrowReviews({ ...D, scopes: undefined }, 'cB');
    expect(b.queue_total).toBeUndefined();
    expect(inboxTally({ reviews: b }).by).toMatchObject({ card: 1, doc: 1 });
  });
  it('القرار المحلي ينقص موضعه، فعدد الدفعة ينزل معه وغيرها كما هو', () => {
    const s = settleDoc(settleItem(D, 'g1', { status: 'reviewed' }), 'd1');
    expect([narrowReviews(s, 'cA').gates_counted, narrowReviews(s, 'cB').gates_counted, narrowReviews(s, 'cB').capstones_counted, s.gates_counted]).toEqual([5, 3, 0, 8]);
  });
});

it('صندوق الخادم والتحكيم لدفعة: بنودها وأعدادها، والاختبار لا يُعدّ', () => {
  const q = { items: [{ key: 'rubric', n: 2, ...A }, { key: 'rubric', n: 9, is_test: true, ...A }, { key: 'card_reopen', n: 1, ...B }], by_key: { rubric: 2, card_reopen: 1 }, raters: 3, raters_by: { cA: 1, cB: 2 } };
  expect(narrowQueue(q, '')).toBe(q);
  expect(narrowQueue(q, 'cA')).toMatchObject({ by_key: { rubric: 2 }, raters: 1 });
  const p = panelCohorts([{ cohort_id: 'cB', cohort: 'دفعة ب', can: { ack: true } }, { cohort_id: 'cB', can: { withdraw: true } }], { cohorts: [{ id: 'cA', name: 'دفعة أ', open: 3, late: 1 }], summaries: [{ cohort_id: 'cA' }] });
  expect(p).toEqual([{ id: 'cA', name: 'دفعة أ', n: 4, late: 1 }, { id: 'cB', name: 'دفعة ب', n: 1, late: 0 }]);
  expect([narrowPanel({ n: 5, late: 1, cohorts: p }), narrowPanel({ n: 5, late: 1, cohorts: p }, 'cB'), narrowPanel(null, 'x')]).toEqual([{ n: 5, late: 1 }, { n: 1, late: 0 }, { n: 0, late: 0 }]);
});

it('صفوف الطابور تحمل سطر الجهة والدفعة، والبحث يجد الجهة المسجلة و«أفراد»', () => {
  const rows = decisionQueue({ gates: D.items, caps: D.capstones });
  expect(rows.map((r) => r.scope).sort()).toEqual(['أفراد · دفعة ب', 'أفراد · دفعة ب', 'جهة الأفق · دفعة أ']);
  expect(filterQueue(rows, { q: 'الأفق' })).toHaveLength(1);
  expect(filterQueue(rows, { q: 'أفراد' })).toHaveLength(2);
});
