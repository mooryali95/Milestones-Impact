// @vitest-environment jsdom
// دفعات الجهة في بوابة المنسق (تصور لوحة الإدارة 2026-12-14، المرحلة 5): الشاشة تعرض أرقام coord.scorecard كما هي ولا تحسب، وقائمة واحدة لمن توقف،
// والتذكير الجماعي coord.remind-stuck بالدفعة والسبب بعد تأكيد، ويختفي زره مع إيقاف الإدارة أو نفاد حد اليوم
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { COORD_COHORTS_AR } from '../../supabase/functions/leaders-api/labels.js';
import { ORG_VIEW_AR } from '../../supabase/functions/leaders-api/org-view-text.js';

const calls = [];
vi.mock('./api.js', () => ({ coordCall: vi.fn((action, body) => {
  calls.push([action, body]);
  if (action === 'coord.remind-stuck') return Promise.resolve({ success: true, matched: 2, sent: 1, skipped: { recent: 1 }, left: 59 });
  return Promise.resolve({ success: true });
}) }));
const { default: CohortResults, OrgStuck } = await import('./screens/CoordCohorts.jsx');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const row = (id, name) => ({ cohort_id: id, name, members: 7, stage: 'enrolled', stage_ar: 'في البرنامج', completion: { pct: 71 }, initiatives: { submitted: 3, approved: 1 }, impact: null, rater: { n: 3, min: 5 }, attendance: null, stuck: 99 });
const S = (n, cohort, reason, owner = 'participant') => ({ participant_id: `p${n}`, name: `مشارك ${n}`, cohort_id: cohort, cohort: cohort === 'c1' ? 'الأولى' : 'الثانية', reason, days: n, owner, remindable: owner === 'participant' });
const fresh = (remind = { enabled: true, left: 60 }) => ({ success: true, cohorts: [row('c1', 'الأولى'), row('c2', 'الثانية')],
  stuck: [S(1, 'c1', 'profile'), S(2, 'c1', 'approval', 'admin'), S(3, 'c2', 'profile')], stuck_total: 3,
  stuck_counts: [{ cohort_id: 'c1', reason: 'profile', n: 1 }, { cohort_id: 'c1', reason: 'approval', n: 1 }, { cohort_id: 'c2', reason: 'profile', n: 1 }],
  remind_counts: [{ cohort_id: 'c1', reason: 'profile', n: 1 }, { cohort_id: 'c2', reason: 'profile', n: 1 }], remind });

let host, root;
beforeEach(() => { calls.length = 0; host = document.createElement('div'); document.body.append(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });
const show = (x) => act(async () => { root.render(x); });
const q = (id) => host.querySelector(`[data-testid="${id}"]`);
const qa = (id) => [...host.querySelectorAll(`[data-testid="${id}"]`)];
const pick = async (id, v) => { const el = q(id); await act(async () => { Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('change', { bubbles: true })); }); };
const click = async (el) => { await act(async () => { el.click(); }); };

describe('نتائج الدفعات', () => {
  it('صف لكل دفعة، وعدد المتوقفين فيها من عدّ القائمة نفسها لا من رقم ثانٍ، ولا طلب عند الرسم', async () => {
    const onStuck = vi.fn();
    await show(<CohortResults sc={fresh()} onStuck={onStuck} />);
    expect(calls).toEqual([]);
    expect(qa('cc-cohort').map((x) => x.dataset.cohort)).toEqual(['c1', 'c2']);
    expect(qa('cc-stuck-n').map((x) => x.textContent)).toEqual(['2', '1']);
    expect(host.textContent).toContain('لم يُقس بعد');
    // متوسط دون الحد الأدنى يقول متى يظهر
    expect(host.textContent).toContain(COORD_COHORTS_AR.suppressed(5));
    expect(q('cc-defs').textContent).toContain(COORD_COHORTS_AR.stuckDef);
    await click(qa('cc-stuck-n')[1].closest('button'));
    expect(onStuck).toHaveBeenCalledWith('c2');
  });
  it('دفعة الصفحة وحدها، ومبادرات محجوبة بلا خانة، ولا دفعات: تقول ذلك', async () => {
    const sc = fresh(); sc.cohorts[0].initiatives = null;
    await show(<CohortResults sc={sc} cohort="c1" onStuck={() => {}} />);
    expect(qa('cc-cohort')).toHaveLength(1);
    expect(host.querySelector('[data-k="initiatives"]')).toBeNull();
    await show(<CohortResults sc={{ ...sc, cohorts: [] }} onStuck={() => {}} />);
    expect(q('cc-empty').textContent).toBe(COORD_COHORTS_AR.empty);
  });
});

describe('من توقف ولماذا', () => {
  it('كل اسم مرة، مجموع بمن عليه الخطوة، ودفعة الصفحة تحصره', async () => {
    await show(<OrgStuck sc={fresh()} showCohort />);
    expect(q('cc-stuck-total').textContent).toBe('3');
    expect(qa('cc-group').map((x) => [x.dataset.owner, x.querySelector('[data-testid="cc-group-n"]').textContent])).toEqual([['participant', '2'], ['admin', '1']]);
    expect(qa('cc-stuck-row')).toHaveLength(3);
    await show(<OrgStuck sc={fresh()} cohort="c2" cohortName="الثانية" showCohort />);
    expect(q('cc-stuck-total').textContent).toBe('1');
    expect(host.querySelector('[data-testid="cc-cohort-pick"]')).toBeNull();
  });
  it('التذكير بدفعة الصفحة والسبب بعد تأكيد، والنتيجة من رد الخادم في مكانها', async () => {
    const again = vi.fn();
    await show(<OrgStuck sc={fresh()} cohort="c1" cohortName="الأولى" onReminded={again} />);
    await pick('cc-reason-pick', 'profile');
    expect(qa('cc-stuck-row').length).toBe(1);
    await click(q('cc-remind'));
    expect(q('cc-confirm').textContent).toContain('الأولى · لم يكمل ملفه');
    expect(calls).toEqual([]);
    await click(q('cc-send'));
    expect(calls).toEqual([['coord.remind-stuck', { cohort_id: 'c1', reason: 'profile' }]]);
    expect(q('cc-remind-done').textContent).toBe(COORD_COHORTS_AR.done(1, 2));
    expect(again).toHaveBeenCalledTimes(1);
  });
  it('إيقاف الإدارة ونفاد الحد: لا زر، وسطر يشرح السبب. ولا أحد متوقف: سطر واحد', async () => {
    await show(<OrgStuck sc={fresh({ enabled: false, left: 0 })} />);
    expect(q('cc-remind')).toBeNull();
    expect(q('cc-remind-off').textContent).toBe(COORD_COHORTS_AR.off);
    await show(<OrgStuck sc={fresh({ enabled: true, left: 0 })} />);
    expect(q('cc-remind')).toBeNull();
    expect(q('cc-remind-limit')).toBeTruthy();
    await show(<OrgStuck sc={{ ...fresh(), stuck: [], stuck_counts: [], remind_counts: [] }} />);
    expect(q('cc-none').textContent).toBe(ORG_VIEW_AR.noneStuck);
  });
  it('مسجل فعل قراءة للمنسق، والبوابة تعرضها لمن يرى القائمة وحده', () => {
    const kinds = readFileSync(join(__dirname, '../../supabase/functions/_shared/action-kinds.js'), 'utf8');
    expect(kinds).toMatch(/'coord\.scorecard'/);
    const op = readFileSync(join(__dirname, 'screens/OrgPortal.jsx'), 'utf8');
    expect(op).toContain('const sees = ready && all.permissions.list !== false;');
    expect(op).toContain('{sees && <CohortResults');
  });
});
