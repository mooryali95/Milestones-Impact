// @vitest-environment jsdom
// شاشة جدول التقدم الموحد: الدفعة والتصفية في الرابط، والعرض الجاهز يُطلب من الخادم، و«المزيد» بالمؤشر، والتنزيل من النقطة نفسها
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let reply = {};
const calls = [];
vi.mock('./leaders.js', async (orig) => ({
  ...(await orig()),
  date: (x) => String(x || ''),
  L: vi.fn((action, body) => { calls.push([action, body]); return Promise.resolve(typeof reply[action] === 'function' ? reply[action](body) : reply[action] ?? { success: true }); }),
}));
const wrote = [];
vi.mock('../../src/lib/brand/xlsx.js', () => ({ exportWorkbook: vi.fn((meta, head, body) => { wrote.push({ meta, head, body }); return Promise.resolve(); }) }));
vi.mock('./ui.jsx', async (orig) => ({ ...(await orig()), useUI: () => ({ toast: () => {}, confirm: () => Promise.resolve(true), prompt: () => Promise.resolve('') }) }));
let phoneOn = false;
vi.mock('./mobile-ui.js', async (orig) => ({ ...(await orig()), usePhoneUi: () => phoneOn }));
const { default: ProgressTable } = await import('./screens/ProgressTable.jsx');
const { PREFS_KEY } = await import('./progress-table.js');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
const flush = async () => { for (let i = 0; i < 8; i += 1) await act(async () => { await Promise.resolve(); }); };
const R = (id) => ({ participant_id: id, name: `قائد ${id}`, organization: 'جهة أ', state: 'late', progress: 40, late: true, days: 5, card_state: 'approved', doc_status: 'draft', doc_state: 'draft', doc_label: 'مسودة', derived: true, readiness: 60, ready: false, readiness_reason: 'الجاهزية 60% وتلزم 80%.', last_active_at: '2026-12-01' });
const page = (body) => ({ success: true, members: 60, total: 60, per: 50, counts: { card_ok: 60, doc_ok: 3, late: 60, card_ok_doc_not: 60, idle: 0, ready_unsent: null, complete_waiting: null },
  rows: body.export ? Array.from({ length: 60 }, (_, i) => ({ ...R(`e${i}`), email: 'x@y.sa', phone: null })) : body.cursor ? [R('p51')] : [R('p1')], next_cursor: body.cursor || body.export ? null : '1e', cohort: { id: 'c1', name: 'دفعة أ' } });

beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); window.location.hash = '#/leaders/progress?cohort=c1'; calls.length = 0; wrote.length = 0; });
afterEach(() => { act(() => root.unmount()); host.remove(); reply = {}; phoneOn = false; localStorage.clear(); });

describe('جدول التقدم الموحد', () => {
  it('يفتح الدفعة من الرابط، والعرض الجاهز يُطلب ويُكتب في الرابط، والمزيد بالمؤشر، والتنزيل بأعمدة الشاشة والتواصل للكاتب', async () => {
    reply['admin.programs'] = { success: true, cohorts: [{ id: 'c1', name: 'دفعة أ' }] };
    reply['admin.progress-table'] = page;
    await act(async () => root.render(<ProgressTable canWrite onPerson={() => {}} />));
    await flush();
    const first = calls.filter(([a]) => a === 'admin.progress-table');
    expect(first[0][1]).toEqual({ cohort_id: 'c1' });
    expect(host.querySelector('tbody').textContent).toContain('قائد p1');
    // السبب في التنزيل وحده، لا عمود له في الشاشة
    expect(host.querySelector('tbody').textContent).not.toContain('الجاهزية 60% وتلزم 80%.');
    await act(async () => host.querySelector('[data-testid="pt-preset-late"]').click());
    await flush();
    expect(calls.filter(([a]) => a === 'admin.progress-table').at(-1)[1]).toEqual({ cohort_id: 'c1', preset: 'late' });
    expect(window.location.hash).toContain('preset=late');
    await act(async () => host.querySelector('[data-testid="pt-more"]').click());
    await flush();
    expect(calls.at(-1)[1]).toEqual({ cohort_id: 'c1', preset: 'late', cursor: '1e' });
    expect(host.querySelectorAll('tbody tr').length).toBe(2);
    await act(async () => host.querySelector('[data-testid="pt-export"]').click());
    await flush();
    await act(async () => host.querySelector('form[aria-label="تصدير Excel"]').requestSubmit());
    await flush();
    expect(calls.at(-1)[1]).toEqual({ cohort_id: 'c1', preset: 'late', export: true });
    expect(wrote[0].body.length).toBe(60);
    expect(wrote.length).toBe(1);
    expect(JSON.stringify(wrote[0].head)).toContain('حالة البطاقة');
  });
  it('الفعل الذهبي «افتح المتأخرين» بعددهم: يفتح العرض القائم ثم يغيب، ويغيب حين لا متأخر، و«تصدير» نص', async () => {
    reply['admin.programs'] = { success: true, cohorts: [] };
    reply['admin.progress-table'] = page;
    await act(async () => root.render(<ProgressTable canWrite />));
    await flush();
    const late = () => host.querySelector('[data-testid="pt-late"]');
    expect(late().textContent).toBe('افتح المتأخرين (60)');
    expect(host.querySelectorAll('.dy-gold, .btn-sm.primary')).toHaveLength(1);
    expect(host.querySelector('[data-testid="pt-export"]').className).toBe('dy-txt');
    await act(async () => late().click());
    await flush();
    expect(calls.at(-1)[1]).toEqual({ cohort_id: 'c1', preset: 'late' });
    expect(window.location.hash).toContain('preset=late');
    expect(late()).toBeNull();
    act(() => root.unmount()); root = createRoot(host); window.location.hash = '#/leaders/progress?cohort=c1';
    reply['admin.progress-table'] = (b) => ({ ...page(b), counts: { ...page(b).counts, late: 0 } });
    await act(async () => root.render(<ProgressTable canWrite />));
    await flush();
    expect(host.querySelector('[data-testid="pt-export"]')).toBeTruthy();
    expect(late()).toBeNull();
  });
  it('بلا دفعة: أسماء الدفعات أزرار تفتحها، والجملة لا تُكرر', async () => {
    window.location.hash = '#/leaders/progress';
    reply['admin.programs'] = { success: true, cohorts: [{ id: 'c1', name: 'دفعة أ' }, { id: 'c2', name: 'دفعة ب' }] };
    reply['admin.progress-table'] = page;
    await act(async () => root.render(<ProgressTable canWrite />));
    await flush();
    expect(host.textContent.split('اختر دفعة').length - 1).toBeLessThanOrEqual(1);
    const pick = [...host.querySelectorAll('[data-testid="pt-pick"] button')];
    expect(pick.map((b) => b.textContent)).toEqual(['دفعة أ', 'دفعة ب']);
    await act(async () => pick[1].click());
    await flush();
    expect(calls.at(-1)).toEqual(['admin.progress-table', { cohort_id: 'c2' }]);
  });
  it('الترتيب في سطر العدد لا بين المرشحات', async () => {
    reply['admin.programs'] = { success: true, cohorts: [] };
    reply['admin.progress-table'] = page;
    await act(async () => root.render(<ProgressTable canWrite />));
    await flush();
    expect(host.querySelector('.prg-bar-row [data-testid="pt-sort"]')).toBeTruthy();
    expect(host.querySelectorAll('[data-testid="pt-sort"]')).toHaveLength(1);
  });
  it('من لا يكتب لا يجد التواصل خيارًا في التنزيل', async () => {
    reply['admin.programs'] = { success: true, cohorts: [] };
    reply['admin.progress-table'] = page;
    await act(async () => root.render(<ProgressTable canWrite={false} />));
    await flush();
    await act(async () => host.querySelector('[data-testid="pt-export"]').click());
    await flush();
    await act(async () => host.querySelector('form[aria-label="تصدير Excel"]').requestSubmit());
    await flush();
    expect(JSON.stringify(wrote[0].head)).not.toContain('البريد');
  });
  it('خلية الجاهزية زر يفتح الفحوص المفتوحة لهذا العضو وحده عند الطلب، ويغلقها، ولا يعيد الطلب', async () => {
    reply['admin.programs'] = { success: true, cohorts: [] };
    reply['admin.progress-table'] = page;
    reply['admin.progress-readiness'] = (b) => ({ success: true, participant_id: b.participant_id, readiness: 60, ready_min: 80,
      required: [{ key: 'readiness', title: 'ارفع الجاهزية إلى 80% (هي الآن 60%)', detail: null }], improve: [{ key: 'check:kpi', title: 'مؤشر بلا خط أساس', detail: null }] });
    await act(async () => root.render(<ProgressTable />));
    await flush();
    expect(calls.some(([a]) => a === 'admin.progress-readiness')).toBe(false);
    const btn = host.querySelector('[data-testid="pt-ready-toggle"]');
    expect(btn.tagName).toBe('BUTTON');
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    expect(btn.textContent).toContain('غير جاهزة 60%');
    btn.focus();
    await act(async () => btn.click());
    await flush();
    expect(btn.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(btn);
    const panel = host.querySelector('[data-testid="pt-checks"]');
    expect(btn.getAttribute('aria-controls')).toBe(panel.id);
    expect(panel.getAttribute('role')).toBe('region');
    expect(calls.filter(([a]) => a === 'admin.progress-readiness')).toEqual([['admin.progress-readiness', { participant_id: 'p1' }]]);
    expect(host.querySelector('[data-testid="pt-checks-required"]').textContent).toContain('ارفع الجاهزية إلى 80%');
    expect(host.querySelector('[data-testid="pt-checks-improve"]').textContent).toContain('مؤشر بلا خط أساس');
    expect(host.querySelector('td[data-label="سبب عدم الجاهزية"]')).toBeNull();
    await act(async () => btn.click());
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    expect(host.querySelector('[data-testid="pt-checks"]')).toBeNull();
    await act(async () => btn.click());
    await flush();
    expect(calls.filter(([a]) => a === 'admin.progress-readiness').length).toBe(1);
  });

  it('شريط الملخص بأعداد العروض الجاهزة من رد الخادم نفسه، والنقر على عدد يطبق عرضه ويلغيه', async () => {
    reply['admin.programs'] = { success: true, cohorts: [] };
    reply['admin.progress-table'] = page;
    await act(async () => root.render(<ProgressTable />));
    await flush();
    const bar = host.querySelector('[data-testid="pt-summary"]');
    expect(bar.getAttribute('role')).toBe('group');
    const late = bar.querySelector('[data-testid="pt-preset-late"]');
    expect(late.querySelector('b').textContent).toBe('60');
    expect(bar.querySelector('[data-testid="pt-preset-idle"] b').textContent).toBe('0');
    // ما لم يُحسب ليس زرًا ولا نقطة
    const none = bar.querySelector('[data-testid="pt-preset-ready_unsent"]');
    expect([none.tagName, none.textContent]).toEqual(['DIV', 'لم يُحسب بعدجاهز ولم يرسل']);
    expect(late.getAttribute('aria-pressed')).toBe('false');
    await act(async () => late.click());
    await flush();
    expect(calls.filter(([a]) => a === 'admin.progress-table').at(-1)[1]).toEqual({ cohort_id: 'c1', preset: 'late' });
    expect(host.querySelector('[data-testid="pt-preset-late"]').getAttribute('aria-pressed')).toBe('true');
    await act(async () => host.querySelector('[data-testid="pt-preset-late"]').click());
    await flush();
    expect(calls.filter(([a]) => a === 'admin.progress-table').at(-1)[1]).toEqual({ cohort_id: 'c1' });
  });
  it('الحالات شرائح ملونة، والتقدم رقم وشريط، والتأخر نقطة حمراء', async () => {
    reply['admin.programs'] = { success: true, cohorts: [] };
    reply['admin.progress-table'] = page;
    await act(async () => root.render(<ProgressTable />));
    await flush();
    const td = (l) => host.querySelector(`tbody td[data-label="${l}"]`);
    expect(td('حالة البطاقة').querySelector('.la-chip.ok').textContent).toBe('معتمدة');
    expect(td('حالة الرحلة').querySelector('.la-chip.bad').textContent).toBe('متأخر');
    expect(td('حالة الوثيقة').querySelector('.la-chip')).not.toBeNull();
    expect(td('تقدم الرحلة %').querySelector('.prg-bar i').style.inlineSize).toBe('40%');
    expect(td('متأخر').querySelector('.prg-late')).not.toBeNull();
  });
  it('منتقي الأعمدة يخفي ويظهر، والكثافة تتبدل، وكلاهما محفوظ لهذا المدير ويعود عند الفتح', async () => {
    reply['admin.programs'] = { success: true, cohorts: [] };
    reply['admin.progress-table'] = page;
    await act(async () => root.render(<ProgressTable />));
    await flush();
    expect(host.querySelector('table').className).toContain('prg-compact');
    const btn = host.querySelector('[data-testid="pt-cols"]');
    await act(async () => btn.click());
    expect(btn.getAttribute('aria-expanded')).toBe('true');
    expect(host.querySelector('[data-testid="pt-col-name"]')).toBeNull();
    expect(document.activeElement).toBe(host.querySelector('#prg-cols-menu input'));
    await act(async () => host.querySelector('[data-testid="pt-col-org"]').click());
    expect(host.querySelector('th.prg-c-org')).toBeNull();
    expect(JSON.parse(localStorage.getItem(PREFS_KEY)).hidden).toEqual(['org']);
    await act(async () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
    expect(document.activeElement).toBe(btn);
    await act(async () => host.querySelector('[data-testid="pt-density-comfy"]').click());
    expect(host.querySelector('table').className).not.toContain('prg-compact');
    expect(host.querySelector('[data-testid="pt-density-comfy"]').getAttribute('aria-pressed')).toBe('true');
    expect(JSON.parse(localStorage.getItem(PREFS_KEY)).density).toBe('comfy');
    act(() => root.unmount());
    root = createRoot(host);
    await act(async () => root.render(<ProgressTable />));
    await flush();
    expect(host.querySelector('th.prg-c-org')).toBeNull();
    expect(host.querySelector('th.prg-c-name')).not.toBeNull();
    expect(host.querySelector('table').className).not.toContain('prg-compact');
  });
  it('التخزين المحجوب لا يكسر الشاشة: الافتراضي مضغوط وكل الأعمدة', async () => {
    const get = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    const put = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    reply['admin.programs'] = { success: true, cohorts: [] };
    reply['admin.progress-table'] = page;
    try {
      await act(async () => root.render(<ProgressTable />));
      await flush();
      expect(host.querySelector('table').className).toContain('prg-compact');
      await act(async () => host.querySelector('[data-testid="pt-density-comfy"]').click());
      expect(host.querySelector('table').className).not.toContain('prg-compact');
    } finally { get.mockRestore(); put.mockRestore(); }
  });
  it('الهاتف (usePhoneUi): بطاقة لكل عضو بالاسم والحالات الثلاث والجاهزية، بلا جدول ولا أدوات الأعمدة', async () => {
    phoneOn = true;
    reply['admin.programs'] = { success: true, cohorts: [] };
    reply['admin.progress-table'] = page;
    await act(async () => root.render(<ProgressTable onPerson={() => {}} />));
    await flush();
    expect(host.querySelector('table')).toBeNull();
    expect(host.querySelector('[data-testid="pt-cols"]')).toBeNull();
    const cards = host.querySelectorAll('[data-testid="pt-card"]');
    expect(cards.length).toBe(1);
    const t = cards[0].textContent;
    for (const s of ['قائد p1', 'حالة الرحلة', 'حالة البطاقة', 'حالة الوثيقة', 'الجاهزية', 'معتمدة', 'مسودة', 'غير جاهزة 60%']) expect(t).toContain(s);
    expect(cards[0].querySelector('[data-testid="pt-ready-toggle"]').tagName).toBe('BUTTON');
    expect(host.querySelector('[data-testid="pt-summary"]')).not.toBeNull();
  });
  it('بطاقة معتمدة ووثيقة معتمدة في الملخص بعددي الخادم، والنقر يطبق عرضهما', async () => {
    reply['admin.programs'] = { success: true, cohorts: [] };
    reply['admin.progress-table'] = page;
    await act(async () => root.render(<ProgressTable />));
    await flush();
    const bar = host.querySelector('[data-testid="pt-summary"]');
    expect(bar.querySelector('[data-testid="pt-preset-card_ok"]').textContent).toBe('60بطاقة معتمدة');
    expect(bar.querySelector('[data-testid="pt-preset-doc_ok"]').textContent).toBe('3وثيقة معتمدة');
    await act(async () => bar.querySelector('[data-testid="pt-preset-doc_ok"]').click());
    await flush();
    expect(calls.filter(([a]) => a === 'admin.progress-table').at(-1)[1]).toEqual({ cohort_id: 'c1', preset: 'doc_ok' });
    expect(window.location.hash).toContain('preset=doc_ok');
  });
  it('الهاتف: التصفية مطوية خلف زر «تصفية» بعدد المفعل منها، يفتحها ويطويها بحالة مقروءة', async () => {
    phoneOn = true;
    window.location.hash = '#/leaders/progress?cohort=c1&card=approved&late=1';
    reply['admin.programs'] = { success: true, cohorts: [] };
    reply['admin.progress-table'] = page;
    await act(async () => root.render(<ProgressTable />));
    await flush();
    const btn = host.querySelector('[data-testid="pt-filter-toggle"]');
    expect(btn.tagName).toBe('BUTTON');
    expect(btn.textContent).toBe('تصفية (2)');
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    const sheet = host.querySelector(`#${btn.getAttribute('aria-controls')}`);
    expect(sheet.hidden).toBe(true);
    await act(async () => btn.click());
    expect(btn.getAttribute('aria-expanded')).toBe('true');
    expect(sheet.hidden).toBe(false);
    expect(sheet.querySelector('[role="group"]').getAttribute('aria-label')).toBe('خيارات التصفية والترتيب');
    await act(async () => { const sel = sheet.querySelector('[data-testid="pt-f-card"]'); sel.value = ''; sel.dispatchEvent(new Event('change', { bubbles: true })); });
    await flush();
    expect(host.querySelector('[data-testid="pt-filter-toggle"]').textContent).toBe('تصفية (1)');
    await act(async () => btn.click());
    expect(sheet.hidden).toBe(true);
  });
  it('الحاسوب: التصفية ظاهرة كما هي بلا زر الهاتف', async () => {
    reply['admin.programs'] = { success: true, cohorts: [] };
    reply['admin.progress-table'] = page;
    await act(async () => root.render(<ProgressTable />));
    await flush();
    expect(host.querySelector('[data-testid="pt-filter-toggle"]')).toBeNull();
    expect(host.querySelector('[data-testid="pt-filters"]')).not.toBeNull();
  });
  it('تغيير التصفية يُبقي الصفوف ظاهرة حتى يصل الرد، وكتابة من اللوحة تجعل القراءة التالية fresh مرة واحدة', async () => {
    const { noteWrite, takeProgressWritten } = await import('./query-cache.js');
    reply['admin.programs'] = { success: true, cohorts: [] };
    reply['admin.progress-table'] = page;
    await act(async () => root.render(<ProgressTable />));
    await flush();
    expect(host.querySelector('[data-testid="pt-scroll"]').getAttribute('aria-busy')).toBe('false');
    // رد معلّق: الجدول باقٍ بصفوفه ومعلَّم بالانتظار، بلا دوّار
    let done;
    reply['admin.progress-table'] = (b) => new Promise((ok) => { done = () => ok(page(b)); });
    await act(async () => host.querySelector('[data-testid="pt-preset-late"]').click());
    await flush();
    expect(host.querySelector('tbody').textContent).toContain('قائد p1');
    expect(host.querySelector('[data-testid="pt-scroll"]').getAttribute('aria-busy')).toBe('true');
    await act(async () => done());
    await flush();
    expect(host.querySelector('[data-testid="pt-scroll"]').getAttribute('aria-busy')).toBe('false');
    // كتابة من أي شاشة: القراءة التالية وحدها تحمل fresh
    reply['admin.progress-table'] = page;
    noteWrite();
    await act(async () => host.querySelector('[data-testid="pt-preset-late"]').click());
    await flush();
    expect(calls.filter(([a]) => a === 'admin.progress-table').at(-1)[1]).toEqual({ cohort_id: 'c1', fresh: 1 });
    await act(async () => host.querySelector('[data-testid="pt-preset-late"]').click());
    await flush();
    expect(calls.filter(([a]) => a === 'admin.progress-table').at(-1)[1]).toEqual({ cohort_id: 'c1', preset: 'late' });
    // قراءة أخذت العلم وفشلت: يعود العلم فتحمله القراءة التالية
    noteWrite();
    reply['admin.progress-table'] = { success: false, message: 'تعذّر' };
    await act(async () => host.querySelector('[data-testid="pt-preset-late"]').click());
    await flush();
    expect(calls.filter(([a]) => a === 'admin.progress-table').at(-1)[1].fresh).toBe(1);
    expect(host.querySelector('[role="alert"]').textContent).toBe('تعذّر تحميل البيانات: تعذّرحاول مرة أخرى');
    expect(takeProgressWritten()).toBe(true);
  });
});
