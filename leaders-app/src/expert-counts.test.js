// أعداد الخبير من المصدر الواحد (المرحلة 1): رأس اللوحة يساوي «يحبس مشاركًا» في نظرة المشرف للنطاق نفسه،
// والقراءة لا تتأخر، ولا رقم قبل إجماليات الخادم («جارٍ العدّ»)
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { countsOf, INBOX_BLOCKING, isCounted, totalsReady } from '../../supabase/functions/leaders-api/expert-counts.js';
import { overviewOf } from '../../supabase/functions/leaders-api/supervisor-view.js';
import { lateCutoff, QUEUE_SLA } from '../../supabase/functions/leaders-api/queue-order.js';
import { XP_COUNTS_AR, XP_TODAY_AR } from '../../supabase/functions/leaders-api/labels.js';
import { DECISION_KINDS, inboxTally } from './xp-inbox.js';
import { reviewTally, todayLine } from './xp-today.js';

const NOW = Date.parse('2026-12-13T09:00:00Z');
const ago = (d) => new Date(NOW - d * 864e5).toISOString();
const people = [{ id: 'p1' }, { id: 'p2' }, { id: 'p3' }, { id: 't', is_test: true }].map((p) => ({ ...p, name: p.id, judge_id: 'x', judge: 'خ' }));
const gates = [['p1', 10], ['p2', 1], ['t', 9]];
const caps = [['p3', 8], ['p2', 2]];
const models = Array.from({ length: 40 }, (_, i) => [['p1', 'p2', 'p3'][i % 3], 30 + i]);

function fixture() {
  const ok = new Set(people.filter(isCounted).map((p) => p.id));
  const items = [
    ...gates.map(([p, d], i) => ({ kind: 'model_gate', id: `g${i}`, participant_id: p, at: ago(d) })),
    ...caps.map(([p, d]) => ({ kind: 'capstone', id: p, participant_id: p, at: ago(d) })),
    ...models.map(([p, d], i) => ({ kind: 'model', id: `m${i}`, participant_id: p, at: ago(d) })),
  ].filter((x) => ok.has(x.participant_id));
  const cnt = (rows, sla) => { const c = rows.filter(([p]) => ok.has(p)); return [c.length, c.filter(([, d]) => ago(d) <= lateCutoff(sla, NOW)).length]; };
  const [gn, gl] = cnt(gates, QUEUE_SLA.gate); const [dn, dl] = cnt(caps, QUEUE_SLA.doc);
  const reviews = { success: true, advisor: true, items: [], capstones: [], gates_counted: gn, gates_late_counted: gl, capstones_counted: dn, capstones_late_counted: dl, read_counted: models.length };
  return { items, people: people.filter(isCounted), reviews };
}

describe('أعداد الخبير: المصدر الواحد', () => {
  it('رأس اللوحة يساوي «يحبس مشاركًا» ومتأخره في نظرة المشرف للنطاق نفسه', () => {
    const { items, people: ps, reviews } = fixture();
    const o = overviewOf({ items, people: ps, now: NOW });
    const t = reviewTally(reviews, { finals: true }, NOW);
    const head = inboxTally({ reviews, late: t.late, now: NOW });
    expect(head.blocking).toBe(o.blocking);
    expect(head.late).toBe(o.blocking_late);
    expect(head.by.reading).toBe(o.reading);
    expect([o.blocking, o.blocking_late, o.reading]).toEqual([4, 2, 40]);
    expect(DECISION_KINDS).toBe(INBOX_BLOCKING);
  });

  it('القراءة لا تُعدّ متأخرة في أي موضع', () => {
    const { items, people: ps } = fixture();
    const o = overviewOf({ items, people: ps, now: NOW });
    expect(o.items.filter((x) => x.kind === 'model').every((x) => x.late === 0)).toBe(true);
    expect(countsOf([{ kind: 'model', at: ago(999) }], { now: NOW }).blocking_late).toBe(0);
    expect(o.judges[0]).toMatchObject({ pending: 4, late: 2, reading: 40 });
  });

  it('قبل الإجماليات: لا رقم ولا «ولا شيء متأخر»، بل «جارٍ العدّ»', () => {
    const pre = { success: true, advisor: true, items: [{ id: 'x' }], capstones: [] };
    expect(totalsReady(pre)).toBe(false);
    const t = reviewTally(totalsReady(pre) ? pre : null, { finals: true }, NOW);
    expect(t).toBe(null);
    const line = todayLine({ decisions: null });
    expect(line.text).toBe(XP_COUNTS_AR.counting);
    expect(XP_TODAY_AR.unknown).toBe('جارٍ العدّ');
    expect(line.text).not.toMatch(/متأخر/);
    const src = readFileSync(join(__dirname, 'screens/ExpertPortal.jsx'), 'utf8');
    expect(src).toContain('const preRev = totalsReady(pre.reviews) ? pre.reviews : null;');
    expect(src).not.toContain('reviewTally(pre.reviews');
  });

  it('نظرة المشرف تعرض الأقسام الثلاثة بتعريفاتها', () => {
    const src = readFileSync(join(__dirname, 'screens/SupervisorOverview.jsx'), 'utf8');
    for (const k of ['XP_COUNTS_AR.blocking(', 'XP_COUNTS_AR.reading(', 'XP_COUNTS_AR.fyi(', 'XP_COUNTS_AR.blockingDef(', 'XP_COUNTS_AR.readingDef', 'XP_COUNTS_AR.fyiDef']) expect(src).toContain(k);
    expect(src).not.toContain('ينتظر قرارًا{d.late');
    for (const v of Object.values(XP_COUNTS_AR)) {
      const s = typeof v === 'function' ? v(3, 7) : v;
      expect(s).not.toMatch(/[-–—]/);
    }
  });
});

import { XP_COUNTS_AR as J } from '../../supabase/functions/leaders-api/labels.js';
import { describe as d2, it as i2, expect as e2 } from 'vitest';
d2('سطر المحكّم في نظرة المشرف', () => {
  i2('بالمطابقة وبلا شرطات، والقراءة لا تُذكر متأخرة', () => {
    const s = J.judgeLine({ participants: 1, pending: 4, late: 2, reading: 40 });
    e2(s).toBe('مشارك واحد · 4 يحبس مشاركًا · 2 تجاوز المهلة · 40 للقراءة');
    e2(J.judgeLine({ participants: 2, pending: 0, late: 0, reading: 0 })).toBe('مشاركان · 0 يحبس مشاركًا');
    e2(s).not.toMatch(/[-–—]/);
  });
});
