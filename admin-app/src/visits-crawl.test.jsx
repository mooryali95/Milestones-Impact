// @vitest-environment jsdom
// قناة الزحف اليومية في تبويب البوتات (البوتات المرحلة 3): القسم بعنوانه المميز «من سجل Cloudflare اليومي»، ومنفصل عن زيارات
// JavaScript، وحالته قبل أول تشغيل، وتعليم المحجوب في robots الذي طلب صفحات غير ملفات السياسة، والتصدير، وتشكيل الخادم (k).
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OTHER, shapeCrawl, shapeReport } from '../../supabase/functions/leaders-api/visit-report.js';

const report = vi.hoisted(() => ({ current: null }));
vi.mock('./leaders.js', async (orig) => ({ ...(await orig()), L: vi.fn(() => Promise.resolve(report.current)) }));
vi.mock('./ui.jsx', async (orig) => ({ ...(await orig()), useUI: () => ({ toast: () => {}, confirm: () => Promise.resolve(true), prompt: () => Promise.resolve('') }) }));

const S = await import('./screens/Visits.jsx');
const V = await import('./visits.js');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const ON = (over = {}) => ({
  success: true, v: 2, days: 30, edge_since: '2026-11-01T00:00:00Z', from: '2026-11-06T21:00:00.000Z', to: '2026-12-06T21:00:00.000Z',
  filters: { class: 'likely_human' }, dropped: [], totals: { visits: 40, views: 90 }, prev: { visits: 30, views: 70 },
  daily: [], prev_daily: [], pages: [], landing: [], dims: {}, prev_by: null,
  classes: [], bots: [], bot_pages: [], reasons: [], rejections: [], rejections_daily: [], datacenter: [], anomalies: [], dwell: [], events: [],
  ...over,
});
const CRAWL = {
  bots: [
    { class: 'ai_agent', label: 'GPTBot', cf_category: '', ai_kind: 'training', robots: 'disallow', requests: 12, page_requests: 8, paths: 3, days: 2 },
    { class: 'ai_agent', label: 'ClaudeBot', cf_category: '', ai_kind: 'training', robots: 'disallow', requests: 6, page_requests: 0, paths: 1, days: 1 },
    { class: 'verified_bot', label: 'Accessibility', cf_category: 'Accessibility', ai_kind: '', robots: '', requests: 9, page_requests: 9, paths: 1, days: 1 },
  ],
  pages: [{ label: '/', requests: 20 }, { label: '/robots.txt', requests: 7 }],
  daily: [{ day: '2026-12-05', requests: 27, ai: 18 }], since: '2026-12-05', last: '2026-12-05',
};

let host, root;
beforeEach(() => { sessionStorage.clear(); localStorage.clear(); host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });
const open = async (d) => {
  report.current = d;
  window.location.hash = '#/visits?tab=bots';
  await act(async () => { root.render(<S.default />); });
  for (let i = 0; i < 4; i += 1) await act(async () => {});
  return host.querySelector('[data-testid="vs-crawl"]');
};

describe('قسم ما زحفته البوتات من سجل Cloudflare', () => {
  it('العنوان المميز والملاحظة: طلبات خادم يومية لا تُجمع مع الزيارات', async () => {
    const sec = await open(ON({ crawl: CRAWL }));
    expect(sec.querySelector('h3').textContent).toBe('ما زحفته البوتات (من سجل Cloudflare اليومي)');
    expect(sec.textContent).toContain('طلبات لا زيارات');
    expect(sec.textContent).toContain('فلا تُجمع مع الأرقام أعلاه');
    expect(S.CRAWL_NOTE + S.CRAWL_TITLE + S.CRAWL_OFF_AR + S.CRAWL_ERR_AR + S.BOTS_JS_LINE).not.toMatch(/[–—]| - /);
  });
  it('الجدول بالطلبات والفئة وسياسة robots، والمحجوب الذي طلب صفحات وحده يُعلَّم', async () => {
    const sec = await open(ON({ crawl: CRAWL }));
    const rows = [...sec.querySelectorAll('tbody tr')].map((r) => r.textContent);
    expect(rows[0]).toContain('GPTBot');
    expect(rows[0]).toContain('محجوب في robots');
    expect(rows[0]).toContain('12');
    expect(rows[2]).toContain('Accessibility');
    expect(sec.querySelector('thead').textContent).toContain('الطلبات');
    // ClaudeBot جلب robots.txt وحده: ليس زحفًا رغم الحجب
    expect(sec.textContent).toContain('طلب صفحات رغم حجبه في robots.txt: GPTBot');
    expect(sec.querySelector('.vs-warn').textContent).not.toContain('ClaudeBot');
    expect(sec.textContent).toContain('/robots.txt');
  });
  it('قبل الترحيل أو أول تشغيل: حالة صريحة لا صفر', async () => {
    expect((await open(ON({ crawl: null }))).textContent).toContain(S.CRAWL_OFF_AR);
  });
  it('تعذر القراءة يُقال بحاله، لا «لم تبدأ»', async () => {
    const t = (await open(ON({ crawl: { error: true } }))).textContent;
    expect(t).toContain(S.CRAWL_ERR_AR);
    expect(t).not.toContain(S.CRAWL_OFF_AR);
  });
  it('الفئة في جدول الزحف نص لا زر: مرشح الجمهور لا يقيد هذا القسم', async () => {
    const sec = await open(ON({ crawl: CRAWL }));
    expect(sec.querySelectorAll('tbody button').length).toBe(0);
    expect(sec.querySelector('tbody tr').textContent).toContain('وكيل ذكاء اصطناعي');
  });
  it('المدة بلا طلبات بعد بدء القناة', async () => {
    expect((await open(ON({ crawl: { bots: [], pages: [], daily: [], since: '2026-12-01', last: '2026-12-05' } }))).textContent).toContain('لا طلبات بوتات مسجلة في هذه المدة');
  });
  it('التصدير: قسم مستقل ببعد «طلبات»', () => {
    const rows = V.reportRows(ON({ crawl: CRAWL })).filter((r) => r.section === 'ما زحفته البوتات من سجل Cloudflare');
    expect(rows.map((r) => [r.dim, r.label, r.visits])).toEqual([
      ['طلبات، وكيل ذكاء اصطناعي', 'GPTBot', 12], ['طلبات، وكيل ذكاء اصطناعي', 'ClaudeBot', 6], [expect.stringMatching(/^طلبات، /), 'Accessibility', 9],
      ['طلبات، الصفحة', '/', 20], ['طلبات، الصفحة', '/robots.txt', 7],
    ]);
  });
});

describe('تشكيل الخادم', () => {
  it('shapeCrawl: الأقل من 5 طلبات يُدمج في «أخرى»، والاسم الفارغ يأخذ فئة Cloudflare، وغياب القسم null', () => {
    const c = shapeCrawl({ bots: [{ class: 'ai_agent', label: 'GPTBot', requests: 9 }, { class: 'verified_bot', label: '', cf_category: 'Accessibility', requests: 7 }, { class: 'declared_bot', label: 'X', requests: 2 }], pages: [{ label: '/', requests: 1 }], daily: [{ day: '2026-12-05', requests: '12', ai: null }], since: '2026-12-05', last: '2026-12-05' });
    expect(c.bots.map((b) => b.label)).toEqual(['GPTBot', 'Accessibility', OTHER]);
    expect(c.pages).toEqual([{ label: OTHER, merged: 1, small: true, requests: null }]);
    expect(c.daily).toEqual([{ day: '2026-12-05', requests: 12, ai: 0 }]);
    expect(shapeCrawl(null)).toBeNull();
    expect(shapeReport({}, {}, { crawl: null }).crawl).toBeNull();
    expect(shapeReport({}, {}, { crawl: { bots: [], since: null } }).crawl).toMatchObject({ bots: [], since: null });
  });
});
