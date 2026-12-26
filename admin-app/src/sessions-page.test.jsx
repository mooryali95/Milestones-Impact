// @vitest-environment jsdom
// «الحضور والجلسات»: «افتح» يصل إلى الجلسة الفردية نفسها، والشهر الذي لم يُقرأ كاملًا لا يُقال إنه بلا جلسات
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let reply = {};
vi.mock('./leaders.js', async (orig) => ({ ...(await orig()), L: vi.fn((action) => Promise.resolve(reply[action] ?? { success: true })) }));
vi.mock('./ui.jsx', async (orig) => ({ ...(await orig()), useUI: () => ({ toast: () => {}, confirm: () => Promise.resolve(true), prompt: () => Promise.resolve('') }) }));
const { default: Activities } = await import('./screens/Activities.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
const NOW = Date.parse('2026-12-24T09:00:00Z');
const at = (h) => new Date(NOW + h * 36e5).toISOString();
const flush = async () => { for (let i = 0; i < 6; i += 1) await act(async () => { await Promise.resolve(); }); };
const click = async (el) => { await act(async () => el.click()); await flush(); };
const button = (t, within = host) => [...within.querySelectorAll('button')].find((b) => b.textContent.trim() === t);
const one = (id, status, h) => ({ id, requirement_id: 'r', status, starts_at: at(h), ends_at: at(h + 1), participants: { full_name: `مشارك ${id}` } });
const open = async (coaching) => {
  reply = { 'admin.activities': { success: true, programs: [], cohorts: [], archived_programs: [], workshops: [], coaching_groups: [], coaching,
    requirements: [{ id: 'r', kind: 'coaching', code: 'C', title_ar: 'جلسات التوجيه', active: true, config: {} }] } };
  await act(async () => root.render(<Activities canWrite />));
  await flush();
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW });
  Element.prototype.scrollIntoView = () => {};
  window.location.hash = '#/leaders/activities';
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); delete Element.prototype.scrollIntoView; vi.useRealTimers(); });

describe('«افتح» لجلسة فردية', () => {
  it('جلسة أقدم من آخر 15 تظهر وعليها التركيز', async () => {
    // الأقدم أولًا كما يعيدها الخادم: s0 قبل ثلاثة أيام، وبعدها 17 جلسة
    await open(Array.from({ length: 18 }, (_, i) => one(`s${i}`, 'attended', -72 + i)));
    await click(button('اعرض الشهر'));
    const row = [...host.querySelectorAll('.ses-rows > li')].find((li) => li.textContent.includes('مشارك s0'));
    await click(button('افتح', row));
    expect(document.activeElement.id).toBe('cs-s0');
    expect(host.querySelectorAll('.ses-people > li').length).toBe(16);
  });
  it('طلب لم يُؤكَّد ونهايته لم تأتِ يظهر بين القادمة بحاله', async () => {
    await open([one('q', 'requested', 0.5)]);
    await click(button('افتح الجلسة'));
    expect(document.activeElement.id).toBe('cs-q');
    expect(document.activeElement.querySelector('.la-chip')).not.toBeNull();
  });
});

describe('شهر أبعد من القراءة', () => {
  it('لا يُقال إنه بلا جلسات، ويُقال ما لا يظهر منه', async () => {
    await open([one('s', 'booked', 5)]);
    await click(button('اعرض الشهر'));
    await click(button('الشهر التالي'));
    expect(host.textContent).toContain('لا جلسات في هذا الشهر.');
    for (let i = 0; i < 6; i += 1) await click(button('الشهر السابق'));
    expect(host.textContent).not.toContain('لا جلسات في هذا الشهر.');
    expect(host.textContent).toContain('لا تظهر هنا جلسات في هذا الشهر.');
    expect(host.textContent).toContain('الجماعية مع المستشار الأقدم من 120 يومًا');
  });
});
