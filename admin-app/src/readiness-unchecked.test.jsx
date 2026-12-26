// خطة مواعيد تعذّرت قراءتها (session_plan_failed): الشاشات تقول «لم تُفحص»، لا «مكتملة» ولا «بقي بند»
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { cohortHub, hubSummary } from './cohort-hub.js';
import { orgsReadinessRows } from './today.js';
import { readinessSummary } from './org-hub.js';
import { CohortColumns } from './screens/ProgramsBoard.jsx';
import OrgJourney from './screens/OrgJourney.jsx';
import { cohortSetup, setupMissing } from '../../supabase/functions/leaders-api/cohort-setup.js';

const cohort = { id: 'c1', name: 'دفعة', starts_on: '2026-12-01', ends_on: '2027-03-01', advisor_expert_id: 'e1', session_plan_failed: true };
const setup = cohortSetup({ cohort, members: 3, upcomingSessions: 2 });

describe('بند الجلسات الذي لم يُقرأ', () => {
  it('صفحة الجهة: لا تقول الدفعة مكتملة، ولا تعدّ البند ناقصًا', () => {
    expect(setupMissing(setup)).toBe(0);
    const html = (list) => renderToStaticMarkup(<OrgJourney orgId="o1" data={{ success: true, cohort: { id: 'c1', name: 'دفعة' }, setup: list, setup_missing: setupMissing(list), journey_map: null }} />);
    expect(html(setup)).toContain('لم تُفحص جلسات الدفعة الآن.');
    expect(html(setup)).not.toContain('مكتملة الإعداد');
    expect(html(setup.filter((x) => !x.unchecked))).toContain('الدفعة مكتملة الإعداد.');
  });

  it('عمود الدفعة: ما لم يُفحص تنبيه بنصه، والمكتملة الجارية بلا سطر، والمكتملة القادمة تُقال', () => {
    const x = (h) => ({ hub: () => h, orgName: () => 'ج', progName: () => 'ب', versionOf: () => ({ id: 'v', number: 1 }), latestOf: () => null });
    const row = (h, c = {}) => renderToStaticMarkup(<CohortColumns rows={[{ ...cohort, status: 'running', members: 3, ...c }]} today="2026-12-24" pulse={null} x={x(h)} on={{}} menu={() => []} />);
    expect(row({ missing: 0, unchecked: 1 })).toContain('<small class="pg-warn">لم تُفحص الجلسات</small>');
    expect(row({ missing: 0, unchecked: 0 })).not.toContain('pg-warn');
    expect(row({ missing: 0, unchecked: 0 }, { starts_on: '2027-01-10' })).toContain('مكتملة الإعداد');
  });

  it('سطر الجهة في صحة المنصة، وملف الدفعة: غير مفحوصة لا جاهزة', () => {
    const o = { id: 'o1', name: 'ج', status: 'active', invite_code: 'x', seats: 10, seats_used: 1, contract_ends: '2099-01-01', cert_cobrand: false, access: { state: 'active', n: 1 },
      cohort_setup: { cohort: { id: 'c1', name: 'دفعة' }, setup, setup_missing: 0 } };
    const [{ r }] = orgsReadinessRows([o]);
    expect([r.missing, r.unchecked, readinessSummary(r)]).toEqual([0, 1, 'لم تُفحص جلسات الدفعة']);
    // تعذّر عدد الجلسات معها لا يُسقط البند فيختفي ما لم يُفحص
    const hub = cohortHub({ cohort: { ...cohort, upcoming_sessions: null } });
    expect(hub.items.find((x) => x.key === 'sessions')).toMatchObject({ ok: false, unchecked: true, action: null });
  });
});
