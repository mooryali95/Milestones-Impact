// @vitest-environment jsdom
// لوحة الجهة بعروضها: طلب واحد عند الفتح، والدفعة تحكم الصفحة، والراعي التنفيذي بلا بطاقات ميتة، والجهة الفارغة ببطاقة بداية،
// والمسودة لا يظهر منها شيء في أي عرض
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ORG_VIEW_AR as V } from '../../supabase/functions/leaders-api/labels.js';
import { orgMe } from '../../e2e/org-fixture.js';

let me; const calls = []; let wait = {};
vi.mock('./api.js', async (orig) => ({ ...(await orig()), coordCall: vi.fn(async (action, body) => {
  calls.push([action, body]);
  if (wait[action]) return wait[action](body);
  if (action === 'coord.me') return me;
  if (action === 'coord.cohort-export') return { success: true, counts: { approved: 1, preview: 1, skipped: 0 }, skipped: [] };
  return { success: true };
}) }));
const { coordSession } = await import('./api.js');
const { default: OrgPortal } = await import('./screens/OrgPortal.jsx');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let el, root;
beforeEach(() => { calls.length = 0; wait = {}; coordSession.set('t'.repeat(40)); window.scrollTo = () => {}; Element.prototype.scrollIntoView = () => {}; globalThis.requestAnimationFrame = (f) => f(); });
afterEach(() => { act(() => root.unmount()); el.remove(); });
const open = async (url, o = {}) => { me = o.me || orgMe(o); history.replaceState(null, '', url); el = document.createElement('div'); document.body.append(el); root = createRoot(el); await act(async () => { root.render(<OrgPortal />); }); await act(async () => {}); };
const q = (id) => el.querySelector(`[data-testid="${id}"]`);
const pick = (x, v) => act(async () => { Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(x, v); x.dispatchEvent(new Event('change', { bubbles: true })); });
const cohort = (id) => click(el.querySelector(`[data-testid="org-cohort"] [data-cohort="${id}"]`));
const click = (x) => act(async () => { x.click(); });

describe('لوحة الجهة', () => {
  it('الفتح طلب واحد، وعد التصدير عند فتح «المبادرات» وحده', async () => {
    await open('/org');
    expect(calls.map((c) => c[0])).toEqual(['coord.me']);
    expect(['active', 'stuck', 'approved'].map((k) => q(`org-kpi-${k}`).textContent)).toEqual([String(me.preload.dashboard.kpis.active_week), '5', '2']);
    expect(q('cc-stuck-total').textContent).toBe('5');
    await click(q('org-tab-people')); await click(q('org-tab-impact'));
    expect(calls).toHaveLength(1);
    await click(q('org-tab-initiatives'));
    expect(calls).toHaveLength(1);
    await click(q('org-docs'));
    expect(calls.slice(1)).toEqual([['coord.cohort-export', { scope: 'organization', include: 'all', count_only: true }]]);
    expect(location.search).toBe('?view=initiatives');
  });
  it('الدفعة من العنوان تحكم المؤشرات والقائمة والبطاقات، ودفعة مجهولة تعود إلى الكل', async () => {
    await open('/org?cohort=c2');
    expect(['active', 'stuck', 'approved'].map((k) => q(`org-kpi-${k}`).textContent)).toEqual([String(me.preload.dashboard.by_cohort[1].kpis.active_week), '1', '1']);
    expect(q('cc-stuck-total').textContent).toBe('1');
    await click(q('org-tab-impact'));
    expect(location.search).toBe('?cohort=c2&view=impact');
    expect(q('cc-stuck-n').textContent).toBe('1');
    act(() => root.unmount()); el.remove();
    await open('/org?cohort=zz');
    expect(location.search).toBe('');
    expect(q('org-cohort').dataset.value).toBe('');
  });
  it('راعٍ تنفيذي (بلا «القائمة»): الأرقام والأثر بلا أسماء ولا تبويب «المشاركون» ولا تذكير', async () => {
    await open('/org?view=people', { perms: { list: false, activity: false, initiatives: false } });
    expect(q('org-tab-people')).toBeNull();
    expect(location.search).toBe('');
    expect(q('org-kpi-stuck').textContent).toBe('5');
    expect(q('org-sponsor')).toBeTruthy();
    for (const id of ['org-stuck', 'cc-remind']) expect(q(id), id).toBeNull();
    expect(el.textContent).toContain(V.aggregateNote);
    expect(el.textContent).not.toContain('سارة العتيبي');
    await click(q('org-tab-impact'));
    expect(q('coord-cohorts')).toBeNull();
    expect([...el.querySelectorAll('button')].some((b) => b.textContent === V.report)).toBe(false);
  });
  it('جهة بلا مشاركين: بطاقة بداية واحدة والترويسة، بلا مؤشرات ولا تبويبات', async () => {
    await open('/org', { empty: true });
    expect(q('org-start').textContent).toContain('https://leaders.example.org/?org=tw01');
    for (const id of ['org-tabs', 'org-kpis', 'org-downloads']) expect(q(id), id).toBeNull();
    expect([...el.querySelectorAll('button')].map((b) => b.textContent)).toEqual(expect.arrayContaining(['خروج', 'بريد الجهة']));
  });
  it('مشاركون بلا دفعة: بطاقة تقول ذلك', async () => {
    await open('/org', { cohorts: false });
    // المشاركون في المفتوحة العامة، وليست دفعة للجهة
    expect(me.preload.dashboard.by_cohort.map((g) => g.cohort_id)).toEqual(['d0']);
    expect(q('org-no-cohort')).toBeTruthy();
    expect(q('org-cohort')).toBeNull();
    act(() => root.unmount()); el.remove();
    await open('/org');
    expect(q('org-no-cohort')).toBeNull();
  });
  it('دفعة مختارة بلا خريطة من الخادم: أعمدة مراحلها بأرقامها، لا فراغ', async () => {
    const fresh = orgMe();
    fresh.preload.dashboard.by_cohort.push({ ...fresh.preload.dashboard.by_cohort[1], cohort_id: 'c3', name: 'دفعة ثالثة', funnel: { registered: 3, approved: 1, completed: 0 } });
    const funnel = () => [...el.querySelectorAll('h2')].find((h) => h.textContent === 'مراحل الرحلة')?.closest('section');
    await open('/org?cohort=c1');
    expect([!!el.querySelector('section.jm'), !!funnel()]).toEqual([true, false]);
    act(() => root.unmount()); el.remove();
    await open('/org?cohort=c3', { me: fresh });
    expect(el.querySelector('section.jm')).toBeNull();
    expect([...funnel().querySelectorAll('em')].map((x) => x.textContent)).toContain('3');
  });
  it('رد تذكير متأخر بعد تبديل الدفعة لا يظهر تحت الدفعة الجديدة', async () => {
    let reply; wait = { 'coord.remind-stuck': () => new Promise((r) => { reply = r; }), 'coord.scorecard': async () => me.preload.scorecard };
    await open('/org?cohort=c1');
    await click(q('cc-remind')); await click(q('cc-send'));
    expect(calls.at(-1)).toEqual(['coord.remind-stuck', { cohort_id: 'c1' }]);
    await cohort('c2');
    await act(async () => { reply({ success: true, matched: 7, sent: 7 }); });
    expect(location.search).toBe('?cohort=c2');
    expect(q('cc-remind-done')).toBeNull();
    expect(q('cc-remind').disabled).toBe(false);
    expect(calls.some((c) => c[0] === 'coord.scorecard')).toBe(true);
  });
  it('رد تصدير متأخر بعد تبديل الدفعة أو الحالة: لا تقدم ولا رسالة تحت النطاق الجديد، والتشغيل لا يُكمل', async () => {
    const replies = [];
    wait = { 'coord.cohort-export': (b) => (b.count_only ? Promise.resolve({ success: true, counts: { approved: 1, preview: 1, skipped: 0 }, skipped: [] }) : new Promise((r) => { replies.push(r); })) };
    await open('/org?view=initiatives&cohort=c1');
    await click(q('org-docs'));
    const box = () => q('org-export');
    const run = () => click([...box().querySelectorAll('button')].find((b) => b.textContent.startsWith('تصدير')));
    for (const change of [() => cohort('c2'), () => pick(box().querySelector('select'), 'approved')]) {
      await run();
      expect(box().querySelector('progress')).toBeTruthy();
      await change();
      expect(box().querySelector('progress')).toBeNull();
      await act(async () => { replies.at(-1)({ success: true, cohort: { id: 'c1', name: 'د' }, rows: [{ participant_id: 'p1', full_name: 'س' }] }); });
      await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
      expect(box().querySelector('progress')).toBeNull();
      expect(box().querySelector('[role="status"]')).toBeNull();
    }
    expect(calls.some((c) => c[0] === 'coord.doc-export')).toBe(false);
  });
  it('الحال مرشّح بعدده، والعنوان يحفظه، والمتوقف بسببه ومدته في صفه', async () => {
    await open('/org?view=people');
    const seg = (k) => q('org-state').querySelector(`[data-state="${k}"]`);
    expect(seg('stuck').textContent).toContain('5');
    await click(seg('stuck'));
    expect(location.search).toBe('?view=people&state=stuck');
    const rows = [...el.querySelectorAll('.op-people tbody tr')];
    expect(rows).toHaveLength(5);
    expect(rows.every((r) => /منذ/.test(r.querySelector('[data-testid="org-person-state"]').textContent))).toBe(true);
    const n = ['', 'stuck', 'moving', 'done'].map((k) => Number(seg(k).querySelector('small').textContent));
    expect(n[1] + n[2] + n[3]).toBe(n[0]);
  });
  it('تذكير واحد بخطوتين: لمن عليه الخطوة وحده، ومن خطوته على غيره يُقال عند من هي', async () => {
    wait = { 'coord.remind-one': async () => ({ success: true, matched: 1, sent: 1 }), 'coord.scorecard': async () => me.preload.scorecard };
    await open('/org');
    const row = (reason) => el.querySelector(`[data-testid="cc-stuck-row"][data-reason="${reason}"]`);
    expect(row('approval').querySelector('[data-testid="cc-one"]')).toBeNull();
    expect(row('approval').textContent).toContain(V.waitsOn.admin);
    const at = me.preload.scorecard.stuck.find((s) => s.owner === 'participant');
    await click(row(at.reason).querySelector('[data-testid="cc-one"]'));
    expect(calls.some((c) => c[0] === 'coord.remind-one')).toBe(false);
    await click(row(at.reason).querySelector('[data-testid="cc-one-send"]'));
    expect(calls.find((c) => c[0] === 'coord.remind-one')[1]).toEqual({ participant_id: at.participant_id });
    expect(row(at.reason).querySelector('[data-testid="cc-one-done"]').textContent).toBe(V.one.done);
  });
  it('مبادرة برنامج سابق في السجل بوسم «سابقة»، ولا وثيقة تُفتح منها، والجارية لصاحبها نفسه كما هي', async () => {
    const m = orgMe({}), d = m.preload.dashboard, live = d.initiatives.find((x) => x.status === 'approved');
    d.initiatives = [live, { ...live, archive_id: 'r1', initiative: 'مبادرة برنامج سابق' }];
    await open('/org?view=initiatives', { me: m });
    const rows = [...el.querySelectorAll('.op-inits tbody tr')];
    expect(rows).toHaveLength(2);
    expect(rows.map((r) => [!!r.querySelector('[data-testid="org-previous"]'), r.querySelectorAll('button').length > 0])).toEqual([[false, true], [true, false]]);
  });
  it('المسودة بوسمها مرة واحدة في السجل: الحالة تقولها، ومكان الاسم يقول إنه لم يُرسل', async () => {
    await open('/org?view=initiatives');
    expect(q('org-card-draft').textContent).toBe('لم يُرسل اسمها بعد');
    expect(q('org-card-draft').closest('tr').textContent.split('البطاقة · مسودة')).toHaveLength(2);
  });
});
