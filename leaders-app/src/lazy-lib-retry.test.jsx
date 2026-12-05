// @vitest-environment jsdom
// ملف الرسوم يُحمَّل عند الطلب (Visuals.jsx وSchedulePreview في Models.jsx): تعذّره يُعرض بإعادة محاولة لا بدوّارة بلا نهاية ولا بصمت
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/lib/brand/visuals.js', async () => {
  if (globalThis.__vizFail) throw new Error('Failed to fetch dynamically imported module');
  return { scheduleModel: () => ({}), boardsFor: () => [], ganttStats: () => ({}), ganttFromTable: () => ({ svg: '', stats: {}, missing: [] }) };
});
vi.mock('./api.js', () => ({ call: vi.fn(async () => ({ success: true, doc: {} })) }));
// حارس إعادة التحميل الواحدة (shared/ui/lazy-retry.js): false = سبقتها إعادة قريبة، true = تُعاد الصفحة الآن
const reloadOnce = vi.fn(() => false);
vi.mock('../../shared/ui/lazy-retry.js', async (orig) => ({ ...(await orig()), reloadOnce: (o) => reloadOnce(o) }));
// vitest يلف خطأ المحاكاة برسالته، فيُعاد هنا خطأ المتصفح نفسه لملف قسم حذفه نشر أحدث، ويبقى المسار المشترك حقيقيًا
vi.mock('./reload-view.js', async (orig) => {
  const real = await orig();
  return { ...real, importView: (load) => real.importView(() => load().catch(() => { throw new TypeError('Failed to fetch dynamically imported module: https://x.test/assets/visuals-abc.js'); })) };
});
globalThis.__vizFail = true;

const { default: Visuals, VIZ_LOAD_ERR } = await import('./screens/Visuals.jsx');
const { SchedulePreview } = await import('./screens/Models.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let root, host;
const flush = () => act(async () => { for (let i = 0; i < 5; i += 1) await new Promise((r) => setTimeout(r, 0)); });
const mount = async (el) => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); await act(async () => root.render(el)); await flush(); };
afterEach(() => { act(() => root?.unmount()); host?.remove(); reloadOnce.mockReset(); reloadOnce.mockImplementation(() => false); });

describe('تعذّر ملف الرسوم', () => {
  it('لوحة المبادرة: رسالة بإعادة محاولة بدل الدوّارة', async () => {
    globalThis.__vizFail = true;
    await mount(<Visuals sections={[]} onBack={() => {}} onOpenChapter={() => {}} />);
    expect(host.querySelector('.spinner')).toBeNull();
    expect(host.textContent).toContain(VIZ_LOAD_ERR);
    expect([...host.querySelectorAll('button')].some((b) => b.textContent.includes('حاول مرة أخرى'))).toBe(true);
  });
  it('معاينة المخطط: سطر بإعادة محاولة لا اختفاء صامت', async () => {
    globalThis.__vizFail = true;
    await mount(<SchedulePreview f={{ columns: [] }} rows={[]} />);
    expect(host.textContent).toContain('تعذّر تحميل معاينة المخطط');
    expect(host.textContent).not.toMatch(/[–—]/);
  });
  // ملف حذفه نشر أحدث: إعادة الاستيراد نفسه لا تصلحه، فالحل المشترك إعادة تحميل واحدة إلى القسم المطلوب (reload-view.js)
  it('لوحة المبادرة: الفشل يمر بإعادة التحميل الواحدة إلى القسم، ولا تومض الرسالة قبلها', async () => {
    globalThis.__vizFail = true;
    reloadOnce.mockImplementation(() => true);
    await mount(<Visuals sections={[]} onBack={() => {}} onOpenChapter={() => {}} />);
    expect(reloadOnce).toHaveBeenCalledTimes(1);
    expect(typeof reloadOnce.mock.calls[0][0].to).toBe('function');
    expect(host.textContent).not.toContain(VIZ_LOAD_ERR);
  });
  it('معاينة المخطط: الفشل يمر بإعادة التحميل الواحدة، والرسالة بعد استنفادها', async () => {
    globalThis.__vizFail = true;
    await mount(<SchedulePreview f={{ columns: [] }} rows={[]} />);
    expect(reloadOnce).toHaveBeenCalledTimes(1);
    expect(host.textContent).toContain('تعذّر تحميل معاينة المخطط');
  });
});
