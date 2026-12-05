import { describe, it, expect } from 'vitest';
import { health, classify, report } from './ci-health.mjs';

describe('مؤشر خضرة ci (OPS-06)', () => {
  it('يحسب النسبة ويصنف بوابة الترحيل منفصلة عن الفحوص', () => {
    const runs = [
      { id: 1, conclusion: 'success', failures: [] },
      { id: 2, conclusion: 'failure', failures: [{ job: 'deploy', step: 'Every repo migration is recorded as applied' }] },
      { id: 3, conclusion: 'failure', failures: [{ job: 'web', step: 'Test' }] },
      { id: 4, conclusion: 'cancelled', failures: [] },
    ];
    const h = health(runs);
    expect(h.total).toBe(3);
    expect(h.rate).toBe(33.3);
    expect(h.causes.map(([k]) => k.split(' | ')[0])).toEqual([classify('deploy', 'Every repo migration is recorded as applied'), 'فحص']);
    expect(report(h, 90)).toContain('33.3%');
  });
  it('تحت العتبة بنسب main الحالية (12 من 35) فيفشل المؤشر', () => {
    const runs = Array.from({ length: 35 }, (_, i) => ({ id: i, conclusion: i < 12 ? 'success' : 'failure', failures: [{ job: 'deploy', step: 'Pending migrations block deploy' }] }));
    expect(health(runs).rate).toBeLessThan(90);
  });
});
