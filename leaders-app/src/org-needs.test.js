// عدد «المتوقفون» وتصفية قائمة المشاركين في لوحة الجهة: كل رقم من مصدر واحد، ولا يُعدّ شيء مرتين
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { filterRows, NOT_STARTED, scopeOf, STALE, stageOf, stuckTotal } from './coord.js';
import { stageOf as serverStage } from '../../supabase/functions/leaders-api/participant-stage.js';
import { ORG_STUCK_REASON_AR, ORG_STUCK_NEXT_AR, PARTICIPANT_STATUS } from '../../supabase/functions/leaders-api/labels.js';
import { ORG_VIEW_AR } from '../../supabase/functions/leaders-api/org-view-text.js';
import { ORG_STUCK_REASON_KEYS } from '../../supabase/functions/leaders-api/scorecard.js';
import { orgReport } from '../../src/lib/brand/reports.js';
import { orgMe } from '../../e2e/org-fixture.js';

const NOW = Date.parse('2026-11-10T08:00:00Z');
const day = (n) => new Date(NOW - n * 864e5).toISOString();
const people = [
  { status: 'registered', last_login_at: day(1) }, { status: 'profiled', last_login_at: day(2) }, { status: 'assessing', last_login_at: day(20) },
  { status: 'enrolled', last_login_at: day(15) }, { status: 'enrolled', last_login_at: day(3) }, { status: 'completed', last_login_at: day(40) },
];

describe('من توقف: عدّ واحد', () => {
  const sc = { success: true, stuck: [{ cohort_id: 'c1', reason: 'profile' }], stuck_counts: [{ cohort_id: 'c1', reason: 'profile', n: 7 }, { cohort_id: 'c2', reason: 'idle', n: 2 }, { cohort_id: null, reason: 'approval', n: 1 }] };
  it('من عدّ الخادم الكامل لا من القائمة المقصوصة، بالدفعة والسبب', () => {
    expect(stuckTotal(sc)).toBe(10);
    expect(stuckTotal(sc, { cohort: 'c1' })).toBe(7);
    expect(stuckTotal(sc, { reason: 'idle' })).toBe(2);
    expect(stuckTotal(sc, { cohort: 'c2', reason: 'profile' })).toBe(0);
  });
  it('خادم أقدم بلا العدّ: من القائمة، وما لم يصل null لا صفر', () => {
    expect(stuckTotal({ success: true, stuck: sc.stuck })).toBe(1);
    expect(stuckTotal(null)).toBeNull();
    expect(stuckTotal({ success: false })).toBeNull();
  });
  it('لكل سبب في الخادم اسم وخطوة في الصفحة', () => {
    expect(Object.keys(ORG_STUCK_REASON_AR).sort()).toEqual([...ORG_STUCK_REASON_KEYS].sort());
    expect(Object.keys(ORG_STUCK_NEXT_AR).sort()).toEqual([...ORG_STUCK_REASON_KEYS].sort());
  });
  it('مرشّحا القائمة: لم يكملوا القياس، ولم يدخلوا منذ 14 يومًا (ومن أنهى ليس منهم)', () => {
    expect(filterRows(people, { stage: NOT_STARTED }, NOW)).toHaveLength(3);
    expect(filterRows(people, { stage: STALE }, NOW)).toHaveLength(2);
  });
  it('المقاعد المنتظرة بمعدودها', () => {
    expect([1, 2, 3, 11].map(ORG_VIEW_AR.seats)).toEqual(['مشارك واحد بانتظار قرار الرعاية', 'مشاركان بانتظار قرار الرعاية', '3 مشاركين بانتظار قرار الرعاية', '11 مشاركًا بانتظار قرار الرعاية']);
  });
});

describe('الدفعة تبدّل أرقام الصفحة كلها ولا تحسبها', () => {
  const d = orgMe({ now: NOW }).preload.dashboard;
  it('أرقام الدفعة وصفوفها ومبادراتها وفريقها من ردّ الخادم، ومجموع الدفعتين هو الجهة', () => {
    const [a, b] = ['c1', 'c2'].map((c) => scopeOf(d, c));
    expect(a.scope).toEqual({ id: 'c1', name: 'دفعة الخريف' });
    expect(a.kpis).toMatchObject(d.by_cohort[0].kpis);
    expect(a.participants.every((p) => p.cohort_id === 'c1')).toBe(true);
    for (const f of ['participants', 'initiatives', 'program_team']) expect(a[f].length + b[f].length, f).toBe(d[f].length);
    for (const k of ['total', 'active_week', 'initiatives_approved']) expect(a.kpis[k] + b.kpis[k], k).toBe(d.kpis[k]);
  });
  it('بلا دفعة أو بدفعة لا تعرفها اللوحة: الجهة كلها', () => {
    for (const c of [null, 'x']) { const r = scopeOf(d, c); expect(r.scope).toBeNull(); expect(r.participants).toBe(d.participants); expect(r.kpis).toBe(d.kpis); }
  });
});

describe('«المرحلة» واحدة في الشاشة وExcel والتقرير المطبوع', () => {
  const cases = [
    { id: 'a', full_name: 'أ', status: 'enrolled', stage: 'التعلم والتطبيق' }, { id: 'b', full_name: 'ب', status: 'registered', stage: null },
    { id: 'c', full_name: 'ج', status: 'withdrawn', stage: 'التعلم والتطبيق' }, { id: 'd', full_name: 'د', status: 'suspended', stage: 'مبادرة التخرج' },
    { id: 'e', full_name: 'هـ', status: 'completed', stage: null }, { id: 'f', full_name: 'و', status: 'enrolled', stage: null },
  ];
  it('الدالة نفسها، ومن خرج بحالته لا بمرحلته', () => {
    expect(stageOf).toBe(serverStage);
    expect(stageOf(cases[2])).toBe(PARTICIPANT_STATUS.withdrawn);
    expect(stageOf(cases[0])).toBe('التعلم والتطبيق');
  });
  it('المصدّر والتقرير يعرضان لكل مشارك ما تعرضه الشاشة', () => {
    // وعمود Excel بالدالة نفسها، ومساواته لصفوف اللوحة في org_views_test.ts
    expect(readFileSync('supabase/functions/leaders-api/participants-export.js', 'utf8')).toContain('stageOf({ status: p.status, stage: j?.stage, level_provisional: provisional })');
    for (const audience of ['coordinator', 'admin']) {
      const { body } = orgReport({ org: { name: 'جهة' }, permissions: { scores: false }, participants: cases, funnel: {}, by_via: {}, kpis: { total: cases.length } }, audience);
      const rows = [...body.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map((m) => m[1].replace(/<[^>]+>/g, '|'));
      for (const p of cases) expect(rows.find((r) => r.includes(`|${p.full_name}|`)), p.full_name).toContain(`|${stageOf(p)}|`);
    }
  });
  it('تقرير الدفعة بأرقامها واسمها، وعدد صفوفه هو عدد مشاركيها في الملخص', () => {
    const d = scopeOf(orgMe({ now: NOW }).preload.dashboard, 'c1');
    const { meta, body } = orgReport({ ...d, scope_name: d.scope.name }, 'coordinator');
    expect(meta.title).toContain('دفعة الخريف');
    expect(meta.rows).toContainEqual(['الدفعة', 'دفعة الخريف']);
    expect(body).toContain('8 مشاركين، مرتبون');
    expect(d.kpis.total).toBe(8);
    expect(body).not.toContain('من 20 مقعد');
  });
});

it('نص الشارة الصغير بدرجة تبلغ تباين 4.5 إلى 1', () => {
  const css = readFileSync('leaders-app/src/styles.css', 'utf8');
  expect(css).toContain('.chip.warn { background: var(--st-warn-bg); color: var(--st-warn-text); }');
  expect(css).toContain('.chip.ok { background: var(--st-ok-bg); color: var(--st-ok-text); }');
});
