// @vitest-environment jsdom
// مختبر القائد بشكل المشهد: ما يُعرض من الرد، وما يبقى حين ينقص
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const srv = vi.hoisted(() => ({ L: {}, sent: [] }));
vi.mock('./leaders.js', async (orig) => ({ ...(await orig()), L: (a, b) => { srv.sent.push([a, b]); const r = srv.L[a]; return Promise.resolve(typeof r === 'function' ? r(b) : r ?? { success: true }); } }));
const { UIProvider } = await import('./ui.jsx');
const { default: Lab } = await import('./screens/Lab.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
beforeEach(() => { srv.L = {}; srv.sent = []; host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });
const tick = () => act(async () => { await new Promise((r) => setTimeout(r, 5)); });
const show = async (p) => { act(() => root.render(<UIProvider><Lab canWrite {...p} /></UIProvider>)); await tick(); };
const all = (s) => [...host.querySelectorAll(s)];
const btn = (t) => all('button').find((b) => b.textContent.trim() === t || b.getAttribute('aria-label') === t);
const click = async (t) => { const b = btn(t); expect(b, t).toBeTruthy(); await act(async () => { b.click(); }); await tick(); };

const ITEM = { id: 't1', title_ar: 'خريطة', kind: 'tool', dimension: 'milestone', min_level: 'beginner', minutes: 5, points: 10, audience: 'all', active: true, stats: { people: 4, attempts: 6, avg_best: 50, mastered: 1 } };
const LAB = { success: true, mastery: 70, audiences: { all: 'لكل المعتمدين بحسب المستوى', granted: 'لمن تُفتح لهم فقط' }, items: [ITEM], orgs: [{ id: 1, name: 'جهة أولى' }], grants: [] };
const grant = (id, x) => ({ id, organization_id: 1, item_id: null, live: true, created_at: '2026-12-01T08:00:00Z', created_by: 'a@x', ...x });

describe('الرد الناقص', () => {
  it('{success:true} وحدها: قول صريح لا انهيار ولا أصفار', async () => {
    srv.L['admin.lab'] = { success: true };
    await show();
    expect(host.querySelector('.stg-say').textContent).toContain('لم تصل قائمة من فُتح لهم المختبر');
    expect(host.textContent).toContain('لم تصل أدوات المختبر');
    expect(host.textContent).not.toMatch(/undefined|NaN|0%/);
    expect(btn('افتحه لجهة أو لمشارك')).toBeUndefined();
  });
  it('المعاينة وتحليل البطاقات بردّ ناقص: خطأ وإعادة محاولة', async () => {
    srv.L['admin.lab'] = LAB;
    await show();
    await click('حلّل بطاقات خريطة');
    expect(host.textContent).toContain('لم يصل تحليل البطاقات');
    await click('عاينها كمشارك');
    expect(btn('حاول مرة أخرى')).toBeTruthy();
    // العودة إلى الزر الذي بدأ منه، ولو مرّ بالصفحة الأخرى
    await click('مختبر القائد');
    expect(document.activeElement).toBe(btn('حلّل بطاقات خريطة'));
  });
  it('تعذّر القراءة يُعاد من مكانه', async () => {
    srv.L['admin.lab'] = { success: false, message: 'تعطل' };
    await show();
    srv.L['admin.lab'] = LAB;
    await click('حاول مرة أخرى');
    expect(btn('عاين خريطة كمشارك')).toBeTruthy();
  });
});

describe('ما يُعرض', () => {
  it('أداة بلا محاولات لا تعرض 0%', async () => {
    srv.L['admin.lab'] = { ...LAB, items: [{ ...ITEM, stats: { people: 0, attempts: 0, avg_best: null, mastered: 0 } }] };
    await show();
    expect(host.textContent).not.toContain('%0'); expect(host.textContent).not.toMatch(/(^|\D)0%/);
    expect(host.querySelector('.lx-who i')).toBeNull();
    expect(host.textContent).toContain('لم يجرّبها أحد');
  });
  it('المنحة المنتهية وحدها لا تفتح شيئًا، وتُزال من القائمة بتأكيدها', async () => {
    srv.L['admin.lab'] = { ...LAB, grants: [grant('g1', { live: false, expires_at: '2026-12-10T20:59:59Z' })] };
    await show();
    expect(host.querySelector('.stg-say').textContent).toContain('المختبر غير مفتوح الآن');
    expect(host.querySelector('.lx-gr .stg-late').textContent).toContain('انتهى');
    await click('أغلق المختبر كله عن جهة أولى');
    expect(host.querySelector('.mid-box').textContent).toContain('إغلاق المختبر عن جهة أولى؟ تبقى محاولاته ونقاطه السابقة.');
    await click('أغلقه');
    expect(srv.sent.filter(([a]) => a === 'admin.lab-revoke')).toEqual([['admin.lab-revoke', { id: 'g1' }]]);
  });
  it('من فتحه ومتى بطلب، ولا يظهر قبله', async () => {
    srv.L['admin.lab'] = { ...LAB, grants: [grant('g1')] };
    await show();
    expect(host.textContent).not.toContain('a@x');
    await click('من فتحه ومتى');
    expect(host.querySelector('.lx-gr').textContent).toMatch(/فتحه a@x في/);
  });
  it('تنبيه طول الجواب بمعناه، وأسئلته في تحليل البطاقات', async () => {
    srv.L['admin.lab'] = { ...LAB, items: [{ ...ITEM, length_cues: [{ step: 2, prompt: 'أي قرار أنسب؟' }] }] };
    srv.L['admin.lab-cards'] = { success: true, boards: [] };
    await show();
    expect(host.textContent).toContain('تُعرف إجابة خطوة واحدة من طولها');
    await click('حلّل بطاقات خريطة');
    expect(host.querySelector('.lx-cues').textContent).toContain('الخطوة 2أي قرار أنسب؟');
  });
  it('من يعرض ولا يكتب: لا فتح ولا إغلاق ولا حفظ، والمعاينة والتحليل له', async () => {
    srv.L['admin.lab'] = { ...LAB, grants: [grant('g1')] };
    await show({ canWrite: false });
    expect(btn('افتحه لجهة أو لمشارك')).toBeUndefined();
    expect(btn('أغلق المختبر كله عن جهة أولى')).toBeUndefined();
    expect(btn('تفعيل خريطة').disabled).toBe(true);
    expect(host.querySelector('.lx-sel select')?.disabled ?? true).toBe(true);
    expect(btn('عاين خريطة كمشارك')).toBeTruthy(); expect(btn('حلّل بطاقات خريطة')).toBeTruthy();
  });
  it('مستوى المعاينة بالأسهم، والتركيز معه، ويُسأل الخادم عن المستوى المختار', async () => {
    srv.L['admin.lab'] = LAB;
    srv.L['admin.lab-preview'] = { success: true, spec: { steps: [] } };
    await show();
    await click('عاين خريطة كمشارك');
    const on = () => host.querySelector('[role="radio"][aria-checked="true"]');
    expect(on().textContent).toBe('تأسيسي');
    act(() => on().focus());
    await act(async () => { on().dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true })); }); await tick();
    expect(on().textContent).toBe('متوسط');
    expect(document.activeElement).toBe(on());
    expect(srv.sent.filter(([a]) => a === 'admin.lab-preview').map(([, b]) => b.level)).toEqual(['beginner', 'intermediate']);
  });
});
