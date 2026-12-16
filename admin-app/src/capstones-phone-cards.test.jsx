// @vitest-environment jsdom
// «وثائق المبادرات» على الهاتف (طبقة الهاتف التجريبية): العلم وعرض الهاتف معًا يعرضان كل صف بطاقة من أعمدة CAP_TABLE نفسها،
// وأزرار «عرض / تحميل» داخل البطاقة، والترتيب في قائمة «ترتيب» بمفاتيح رؤوس الأعمدة نفسها. وبغيرهما الجدول كما كان تمامًا
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const calls = [];
vi.mock('./leaders.js', async (orig) => ({
  ...(await orig()),
  date: (x) => String(x || ''),
  L: vi.fn((action, body) => { calls.push([action, body]); return Promise.resolve(action === 'admin.capstones' ? page(body) : { success: true }); }),
}));
vi.mock('./ui.jsx', async (orig) => ({ ...(await orig()), useUI: () => ({ toast: () => {}, confirm: () => Promise.resolve(true), prompt: () => Promise.resolve('') }) }));
const { default: Capstones, phoneSortOptions } = await import('./screens/Capstones.jsx');
const { PHONE_MQ } = await import('./mobile-ui.js');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const STAGES = { not_started: 0, card: 0, chapters: 0, submitted: 2, returned: 0, accepted: 0, sponsor: 0, approved: 0 };
function page(body) {
  return {
    success: true, total: 2, page: body.page, per: body.per, counts: { stages: STAGES, flags: { no_reviewer: 0, sponsor_expired: 0 } }, facets: {},
    rows: [
      { participant_id: 'p1', full_name: 'قائد أول', organization: 'وزارة', status: 'submitted', initiative_stage: 'submitted', initiative: 'مبادرة تحسين تجربة المستفيد في مراكز الخدمة', waited_days: 9, submitted_at: '2026-11-20' },
      { participant_id: 'p2', full_name: 'قائد ثان', organization: 'هيئة', status: 'submitted', initiative_stage: 'submitted', initiative: 'مبادرة ثانية', waited_days: 3, submitted_at: '2026-11-25' },
    ],
  };
}
let host, root, phone = false;
// الفلاتر تُؤخَّر قبل الطلب (150 م ث، والبحث 300): الانتظار يتجاوزها
const flush = async () => { await act(async () => { await new Promise((r) => setTimeout(r, 320)); }); for (let i = 0; i < 8; i += 1) await act(async () => { await Promise.resolve(); }); };
async function mount(onOpen = () => {}) {
  await act(async () => root.render(<Capstones canWrite onOpen={onOpen} onPerson={() => {}} />));
  await flush();
}

beforeEach(() => {
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
  localStorage.clear(); sessionStorage.clear(); window.location.hash = '#/leaders/capstones'; calls.length = 0;
  window.matchMedia = (q) => ({ matches: phone && (q === PHONE_MQ || q === '(max-width: 640px)'), addEventListener() {}, removeEventListener() {} });
});
afterEach(() => { act(() => root.unmount()); host.remove(); document.documentElement.removeAttribute('data-mobile-ui'); phone = false; });

describe('وثائق المبادرات على الهاتف', () => {
  it('العلم وعرض الهاتف: بطاقة لكل صف بلا جدول، وفيها الاسم والحالة والوثيقة، ونقرها يفتح المبادرة', async () => {
    phone = true; document.documentElement.setAttribute('data-mobile-ui', 'on');
    const opened = [];
    await mount((pid) => opened.push(pid));
    expect(host.querySelector('table.cps-table')).toBeNull();
    const cards = host.querySelectorAll('[data-testid=cap-cards] > li.cps-card');
    expect(cards).toHaveLength(2);
    const c = cards[0];
    expect(c.querySelector('.cps-card-name').textContent).toContain('مبادرة تحسين تجربة المستفيد');
    expect(c.querySelector('.cps-card-meta').textContent).toContain('قائد أول');
    expect(c.querySelector('.cps-card-meta').textContent).toContain('وزارة');
    expect(c.querySelector('[data-testid=row-view]')).not.toBeNull();
    expect(c.querySelector('[data-testid=row-pdf]')).not.toBeNull();
    // أزواج العنوان والقيمة من عناوين الأعمدة نفسها
    expect([...c.querySelectorAll('.cps-card-facts dt')].map((d) => d.textContent)).toEqual(expect.arrayContaining(['جاهزية التقديم', 'الخطوة التالية']));
    await act(async () => { c.click(); });
    expect(opened[0]).toBe('p1');
    // زر «عرض» داخل البطاقة لا يفتح المبادرة (stopPropagation في RowDoc)
    opened.length = 0;
    await act(async () => { c.querySelector('[data-testid=row-pdf]').click(); });
    expect(opened).toEqual([]);
  });

  it('الترتيب ينتقل من رؤوس الأعمدة إلى قائمة «ترتيب» بمفاتيح الخادم نفسها', async () => {
    phone = true; document.documentElement.setAttribute('data-mobile-ui', 'on');
    await mount();
    const sel = host.querySelector('[data-testid=cap-cards-sort]');
    const vals = [...sel.options].map((o) => o.value);
    expect(vals).toEqual(expect.arrayContaining(['', 'name', '-name', 'at', '-at', 'waited', '-waited']));
    await act(async () => { sel.value = '-at'; sel.dispatchEvent(new Event('change', { bubbles: true })); });
    await flush();
    const last = calls.filter(([a]) => a === 'admin.capstones').at(-1)[1];
    expect(last.sort).toBe('-at');
  });

  it('العلم مطفأ على الهاتف، أو مشغّل على الحاسوب: الجدول كما كان بلا بطاقات ولا قائمة ترتيب', async () => {
    phone = true;
    await mount();
    expect(host.querySelector('table.cps-table')).not.toBeNull();
    expect(host.querySelector('[data-testid=cap-cards]')).toBeNull();
    expect(host.querySelector('[data-testid=cap-cards-sort]')).toBeNull();
    act(() => root.unmount()); root = createRoot(host);
    phone = false; document.documentElement.setAttribute('data-mobile-ui', 'on');
    await mount();
    expect(host.querySelector('table.cps-table')).not.toBeNull();
    expect(host.querySelector('[data-testid=cap-cards]')).toBeNull();
  });

  it('phoneSortOptions: الافتراضي أولًا ثم تصاعدي وتنازلي لكل عمود له مفتاح', () => {
    const cols = [{ key: 'name', label: 'المبادرة' }, { key: 'doc', label: 'الوثيقة' }];
    expect(phoneSortOptions(cols, (c) => (c.key === 'name' ? 'name' : null))).toEqual([['', 'الترتيب الافتراضي'], ['name', 'المبادرة: تصاعدي'], ['-name', 'المبادرة: تنازلي']]);
  });
});
