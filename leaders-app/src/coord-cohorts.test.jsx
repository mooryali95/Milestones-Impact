// @vitest-environment jsdom
// دفعات الجهة في بوابة المنسق (تصور لوحة الإدارة 2026-12-14، المرحلة 5): الشاشة تعرض أرقام coord.scorecard كما هي ولا تحسب،
// والتذكير الجماعي coord.remind-stuck بالدفعة والسبب بعد تأكيد، ويختفي زره مع إيقاف الإدارة أو نفاد حد اليوم
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { COORD_COHORTS_AR } from '../../supabase/functions/leaders-api/labels.js';

const calls = [];
let board;
vi.mock('./api.js', () => ({ coordCall: vi.fn((action, body) => {
  calls.push([action, body]);
  if (action === 'coord.scorecard') return Promise.resolve(board);
  if (action === 'coord.remind-stuck') return Promise.resolve({ success: true, matched: 2, sent: 1, skipped: { recent: 1 }, left: 59 });
  return Promise.resolve({ success: true });
}) }));
const { default: CoordCohorts } = await import('./screens/CoordCohorts.jsx');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const row = (id, name, stuck) => ({ cohort_id: id, name, members: 7, stage: 'enrolled', stage_ar: 'في البرنامج', completion: { pct: 71 }, initiatives: { submitted: 3, approved: 1 }, impact: null, rater: null, attendance: null, stuck });
const S = (n, cohort, reason, remindable = true) => ({ participant_id: `p${n}`, name: `مشارك ${n}`, cohort_id: cohort, cohort: cohort === 'c1' ? 'الأولى' : 'الثانية', reason, days: n, owner: remindable ? 'participant' : 'admin', remindable });
const fresh = (remind = { enabled: true, left: 60 }) => ({ success: true, cohorts: [row('c1', 'الأولى', 2), row('c2', 'الثانية', 1)],
  stuck: [S(1, 'c1', 'profile'), S(2, 'c1', 'approval', false), S(3, 'c2', 'profile')], stuck_total: 3, remind });

let host, root;
beforeEach(() => { calls.length = 0; host = document.createElement('div'); document.body.append(host); root = createRoot(host); globalThis.requestAnimationFrame = (f) => f(); });
afterEach(() => { act(() => root.unmount()); host.remove(); });
const mount = async () => {
  const before = calls.length;
  await act(async () => { root.render(<CoordCohorts />); });
  // لا طلب قبل الفتح: لوحة الجهة تفتح بطلب واحد
  expect(calls.length).toBe(before);
  await act(async () => { host.querySelector('[data-testid="cc-open"]').click(); });
};
const q = (id) => host.querySelector(`[data-testid="${id}"]`);
const qa = (id) => [...host.querySelectorAll(`[data-testid="${id}"]`)];
const pick = async (id, v) => { const el = q(id); await act(async () => { Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('change', { bubbles: true })); }); };
const click = async (el) => { await act(async () => { el.click(); }); };

describe('دفعات الجهة للمنسق', () => {
  it('الأرقام من الخادم كما هي: صف لكل دفعة بعدد متعثريها، و«لم يُقس بعد» لا صفر', async () => {
    board = fresh();
    await mount();
    expect(calls[0]).toEqual(['coord.scorecard', undefined]);
    expect(qa('cc-cohort').map((x) => x.dataset.cohort)).toEqual(['c1', 'c2']);
    expect(qa('cc-stuck-n').map((x) => x.textContent)).toEqual(['2', '1']);
    expect(q('cc-stuck-total').textContent).toBe('3');
    expect(host.textContent).toContain('لم يُقس بعد');
  });

  it('التذكير بالدفعة والسبب بعد تأكيد، والنتيجة من رد الخادم', async () => {
    board = fresh();
    await mount();
    await pick('cc-cohort-pick', 'c1');
    await pick('cc-reason-pick', 'profile');
    expect(qa('cc-stuck-row').length).toBe(1);
    await click(q('cc-remind'));
    expect(q('cc-confirm')).toBeTruthy();
    expect(calls.some(([a]) => a === 'coord.remind-stuck')).toBe(false);
    await click(q('cc-send'));
    expect(calls.find(([a]) => a === 'coord.remind-stuck')[1]).toEqual({ cohort_id: 'c1', reason: 'profile' });
    expect(q('cc-remind-done').textContent).toBe(COORD_COHORTS_AR.done(1, 2));
  });

  it('لا دفعات: تبقى البطاقة وتقول ذلك بعد ضغط زرها', async () => {
    board = { success: true, cohorts: [], stuck: [], stuck_total: 0, remind: { enabled: true, left: 5 } };
    await mount();
    expect(q('coord-cohorts')).toBeTruthy();
    expect(q('cc-empty').textContent).toBe('لا دفعات جارية بعد.');
  });

  it('إيقاف الإدارة ونفاد الحد: لا زر، وسطر يشرح السبب', async () => {
    board = fresh({ enabled: false, left: 0 });
    await mount();
    expect(q('cc-remind')).toBeNull();
    expect(q('cc-remind-off').textContent).toBe(COORD_COHORTS_AR.off);
    await act(async () => root.unmount());
    root = createRoot(host);
    board = fresh({ enabled: true, left: 0 });
    await mount();
    expect(q('cc-remind')).toBeNull();
    expect(q('cc-remind-limit')).toBeTruthy();
  });

  it('مسجل فعل قراءة للمنسق، والبوابة تعرضها لمن يرى القائمة وحده', () => {
    const kinds = readFileSync(join(__dirname, '../../supabase/functions/_shared/action-kinds.js'), 'utf8');
    expect(kinds).toMatch(/'coord\.scorecard'/);
    expect(readFileSync(join(__dirname, 'screens/OrgPortal.jsx'), 'utf8')).toContain('{perms.list !== false && <CoordCohorts />}');
  });
});
