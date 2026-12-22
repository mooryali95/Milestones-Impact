// لوحة المراحل: كل مشارك معيّن واحد في مرحلة واحدة، والمتوقف بلونه، والأعداد لا تزيد عن أعضاء الدفعة
import { describe, expect, it } from 'vitest';
import { at, boardOf, spanOf } from './org-board.js';
import { stuckById } from './coord.js';
import { orgMe } from '../../e2e/org-fixture.js';

const { dashboard, scorecard } = orgMe().preload;
describe('لوحة مراحل الجهة', () => {
  it('كل مشارك مرة واحدة في دفعته، والمتوقفون بعددهم نفسه', () => {
    const tables = boardOf(dashboard, stuckById(scorecard), null);
    const cells = tables.flatMap((t) => t.rows.flatMap((r) => r.cells.flatMap((c) => c.people || [])));
    expect(new Set(cells.map((p) => p.id)).size).toBe(cells.length);
    expect(cells).toHaveLength(dashboard.participants.length);
    expect(cells.filter((p) => p.tone === 'bad' || p.bad || p.stuck)).toHaveLength(scorecard.stuck.length);
  });
  it('الدفعة المختارة وحدها', () => {
    const rows = boardOf(dashboard, stuckById(scorecard), 'c2').flatMap((t) => t.rows);
    expect(rows).toHaveLength(1);
  });
  it('مدى القياس: النقطتان داخل المحور', () => {
    const s = spanOf([{ pre: 48, post: 60 }, { pre: 55, post: 63 }]);
    for (const v of [48, 63]) { expect(at(v, s)).toBeGreaterThanOrEqual(0); expect(at(v, s)).toBeLessThanOrEqual(100); }
    expect(at(48, s)).toBeLessThan(at(63, s));
  });
});
