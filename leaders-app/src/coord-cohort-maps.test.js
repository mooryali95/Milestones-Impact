// خريطة المنسق لكل دفعة (تصور المرحلة 4، م5): دفعات الجهة الحالية (مفتوحة أو جارية، ومعها الاستقبال)، والأعضاء بإلحاقهم لا بجهتهم،
// والافتراضي في المحوّل أكبرها عددًا (القرار 6)
import { describe, expect, it } from 'vitest';
import { orgMapCohorts } from '../../supabase/functions/leaders-api/journey-map.js';

const cohorts = [
  { id: 'a', name: 'دفعة الربيع', organization_id: 'o1', status: 'running', starts_on: '2026-03-01' },
  { id: 'b', name: 'دفعة الخريف', organization_id: 'o1', status: 'open', starts_on: '2026-10-01' },
  { id: 'i', name: 'الاستقبال', organization_id: 'o1', status: 'open', is_intake: true },
  { id: 'x', name: 'مغلقة', organization_id: 'o1', status: 'closed' },
  { id: 'd', name: 'المنصة العامة', is_default: true, status: 'open' },
];
const enr = (p, c, status = 'active') => ({ participant_id: p, cohort_id: c, status, created_at: '2026-10-02' });

describe('orgMapCohorts', () => {
  it('جهة بدفعتين: خريطة لكل منهما بأعضائها، والأكبر عددًا أولًا', () => {
    const r = orgMapCohorts({ cohorts, orgId: 'o1', ids: ['p1', 'p2', 'p3', 'p4'], enrollments: [enr('p1', 'a'), enr('p2', 'b'), enr('p3', 'b'), enr('p4', 'a', 'withdrawn'), enr('p4', 'd')] });
    expect(r.map((x) => [x.cohort.id, x.ids])).toEqual([['b', ['p2', 'p3']], ['a', ['p1']], ['d', ['p4']]]);
  });
  it('الاستقبال يظهر حين فيه أعضاء، والمغلقة بلا أعضاء لا خريطة لها', () => {
    const r = orgMapCohorts({ cohorts, orgId: 'o1', ids: ['p1'], enrollments: [enr('p1', 'i')] });
    expect(r.map((x) => x.cohort.id)).toEqual(['i']);
  });
  it('لا يسقط عضو من الخريطة: من إلحاقه في مغلقة للجهة أو في العامة يظهر في خريطة دفعته بعد الدفعات الحالية', () => {
    const r = orgMapCohorts({ cohorts, orgId: 'o1', ids: ['p1', 'p2', 'p3', 'p4'], enrollments: [enr('p1', 'a'), enr('p2', 'a'), enr('p3', 'x'), enr('p4', 'd')] });
    expect(r.map((x) => [x.cohort.id, x.ids])).toEqual([['a', ['p1', 'p2']], ['x', ['p3']], ['d', ['p4']]]);
  });
  it('لا إلحاق لأحد: قائمة فارغة فيبقى الملاذ خريطة دفعة الجهة الواحدة', () => {
    expect(orgMapCohorts({ cohorts, orgId: 'o1', ids: ['p1'], enrollments: [] })).toEqual([]);
  });
});

describe('محوّل الدفعات في بوابة المنسق', () => {
  it('البوابة تعرض خريطة دفعة الصفحة، وخريطة لكل دفعة حين لا دفعة مختارة، بلا مبدّل ثانٍ', async () => {
    const { readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const src = readFileSync(join(__dirname, 'screens/OrgPortal.jsx'), 'utf8');
    expect(src).toContain('<CohortMaps key={scope?.id || \'\'} d={d} cohort={scope?.id || null} />');
    expect(src.match(/data-testid="org-cohort"/g)).toHaveLength(1);
    expect(src.slice(src.indexOf('export function CohortMaps'), src.indexOf('export default function OrgPortal'))).not.toContain('<select');
    const server = readFileSync(join(__dirname, '../../supabase/functions/leaders-api/coordinator.ts'), 'utf8');
    expect(server).toMatch(/orgMapCohorts\(\{ cohorts: inCohorts\.map/);
    expect(server).toMatch(/journey_maps: journey_maps\.length > 1/);
  });
});
