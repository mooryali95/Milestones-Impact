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
  it('الفعل الذهبي «اعرض المتأخرين»: العدد في الجملة، ويفتح العرض القائم ثم يغيب والتركيز على تبويبه، ويغيب حين لا متأخر، والتصدير رابط في المشهد', async () => {
    reply['admin.programs'] = { success: true, cohorts: [] };
    reply['admin.progress-table'] = page;
    await act(async () => root.render(<ProgressTable canWrite />));
    await flush();
    const late = () => host.querySelector('[data-testid="pt-late"]');
    expect(late().textContent).toBe('اعرض المتأخرين');
    expect(host.querySelector('.stg-line').textContent).toBe('كل أعضائها متأخرون عن موعدهم');
    expect(host.querySelectorAll('.stg-go, .dy-gold, .btn-sm.primary')).toHaveLength(1);
    expect(host.querySelector('.stg-links-in [data-testid="pt-export"]').textContent).toBe('تصدير Excel');
    await act(async () => late().click());
    await flush();
    expect(calls.at(-1)[1]).toEqual({ cohort_id: 'c1', preset: 'late' });
    expect(window.location.hash).toContain('preset=late');
    expect(late()).toBeNull();
    expect(document.activeElement).toBe(host.querySelector('[data-testid="pt-preset-late"]'));
    act(() => root.unmount()); root = createRoot(host); window.location.hash = '#/leaders/progress?cohort=c1';
    reply['admin.progress-table'] = (b) => ({ ...page(b), counts: { ...page(b).counts, late: 0 } });
    await act(async () => root.render(<ProgressTable canWrite />));
    await flush();
    expect(host.querySelector('[data-testid="pt-export"]')).toBeTruthy();
    expect(late()).toBeNull();
    expect(host.querySelector('.stg-line').textContent).toBe('لا أحد متأخر عن موعده');
  });
  it('بلا دفعة: سؤال واحد، وأسماء الدفعات بعدد أعضائها أزرار تفتحها، والعودة إليها من قائمة الدفعة', async () => {
    window.location.hash = '#/leaders/progress';
    reply['admin.programs'] = { success: true, cohorts: [{ id: 'c1', name: 'دفعة أ', members: 24 }, { id: 'c2', name: 'دفعة ب' }, { id: 'c0', name: 'المفتوحة', is_default: true }] };
    reply['admin.progress-table'] = page;
    await act(async () => root.render(<ProgressTable canWrite />));
    await flush();
    expect(host.querySelector('.stg-line').textContent).toBe('أي دفعة تريد؟');
    expect(host.textContent.split('أي دفعة').length - 1).toBe(1);
    const pick = [...host.querySelectorAll('[data-testid="pt-pick"] button')];
    expect(pick.map((b) => b.textContent)).toEqual(['دفعة أ24 عضوًا', 'دفعة ب']);
    await act(async () => pick[1].click());
    await flush();
    expect(calls.at(-1)).toEqual(['admin.progress-table', { cohort_id: 'c2' }]);
    const sel = host.querySelector('[data-testid="pt-cohort"]');
    expect([sel.getAttribute('aria-label'), sel.value]).toEqual(['الدفعة', 'c2']);
    // الزر المضغوط غاب: التركيز إلى جملة الصفحة لا إلى أول المستند
    expect(document.activeElement).toBe(host.querySelector('.stg-line'));
    await act(async () => { sel.value = ''; sel.dispatchEvent(new Event('change', { bubbles: true })); });
    expect(host.querySelector('[data-testid="pt-pick"]')).toBeTruthy();
    expect(document.activeElement.textContent).toBe('أي دفعة تريد؟');
  });
  it('الترتيب في سطر الأدوات لا بين المرشحات', async () => {
    reply['admin.programs'] = { success: true, cohorts: [] };
    reply['admin.progress-table'] = page;
    await act(async () => root.render(<ProgressTable canWrite />));
    await flush();
    expect(host.querySelector('.prt-bar [data-testid="pt-sort"]')).toBeTruthy();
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
    expect(btn.textContent).toContain('غير جاهزة 60٪');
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
    expect([none.tagName, none.textContent]).toEqual(['DIV', 'جاهز ولم يُرسل لم يُحسب بعد']);
    expect(late.getAttribute('aria-pressed')).toBe('false');
    await act(async () => late.click());
    await flush();
    expect(calls.filter(([a]) => a === 'admin.progress-table').at(-1)[1]).toEqual({ cohort_id: 'c1', preset: 'late' });
    expect(host.querySelector('[data-testid="pt-preset-late"]').getAttribute('aria-pressed')).toBe('true');
    await act(async () => host.querySelector('[data-testid="pt-preset-late"]').click());
    await flush();
    expect(calls.filter(([a]) => a === 'admin.progress-table').at(-1)[1]).toEqual({ cohort_id: 'c1' });
  });
  it('الحالات كلمات بلونها، والتقدم رقم وشريط، والتأخر كلمة حمراء أول سطر الرحلة، والاكتمال بوحدته', async () => {
    reply['admin.programs'] = { success: true, cohorts: [] };
    reply['admin.progress-table'] = page;
    await act(async () => root.render(<ProgressTable />));
    await flush();
    const td = (l) => host.querySelector(`tbody td[data-label="${l}"]`);
    expect(td('البطاقة').querySelector('[data-tone="ok"]').textContent).toBe('معتمدة');
    expect(td('الوثيقة').querySelector('.prt-w').textContent).toBe('مسودة');
    expect(td('التقدم في الرحلة').querySelector('.prt-line i').style.inlineSize).toBe('40%');
    expect(td('التقدم في الرحلة').querySelector('b').textContent).toBe('40٪');
    expect(td('التقدم في الرحلة').querySelector('.is-late em').textContent).toBe('متأخر');
    expect(td('التقدم في الرحلة').querySelector('p').textContent).toBe('متأخر، 5 أيام في المرحلة');
    expect(td('المشارك').textContent).toContain('جهة أ');
  });
  it('كل حقل من حقول الجدول السابق يُقرأ في خليته: الجهة والمسار والحالة والأيام والاكتمال وآخر نشاط', async () => {
    reply['admin.programs'] = { success: true, cohorts: [] };
    reply['admin.progress-table'] = (b) => ({ ...page(b), rows: [
      { ...R('p1'), track: 'مسار القائد', completeness: { done: 8, total: 18 }, last_active_at: null },
      { ...R('p2'), state: 'finished', late: false, days: 0, organization: 'جهة ب', card_state: null, doc_state: null, doc_label: null, ready: null, readiness: null },
      { ...R('p3'), state: 'ontime', late: false, ready: null, readiness: 94, readiness_shown: true, doc_state: 'submitted', doc_label: 'قيد المراجعة' }] });
    await act(async () => root.render(<ProgressTable />));
    await flush();
    const text = [...host.querySelectorAll('tbody tr')].map((tr) => [...tr.children].map((x) => x.textContent));
    // المدة النسبية لا تخفي تاريخها
    expect(host.querySelectorAll('td.prt-c-seen')[1].firstChild.title).toBe('2026-12-01');
    expect(text[0]).toEqual(['قائد p1جهة أمسار القائد', '40٪متأخر، 5 أيام في المرحلة', 'معتمدة', 'مسودة8 من 18 فصلًا', 'غير جاهزة 60٪', 'لم يدخل']);
    expect(text[1].slice(0, 5)).toEqual(['قائد p2جهة ب', '40٪أتم الرحلة، أول يوم في المرحلة', 'لم تبدأ', 'لم تبدأ', '']);
    expect(text[2].slice(1, 5)).toEqual(['40٪على الموعد، 5 أيام في المرحلة', 'معتمدة', 'قيد المراجعة', '94٪بعد التقديم']);
  });
  it('منتقي الأعمدة يخفي ويظهر، والكثافة تتبدل، وكلاهما محفوظ لهذا المدير ويعود عند الفتح', async () => {
    reply['admin.programs'] = { success: true, cohorts: [] };
    reply['admin.progress-table'] = page;
    await act(async () => root.render(<ProgressTable />));
    await flush();
    expect(host.querySelector('table').className).toContain('is-compact');
    const btn = host.querySelector('[data-testid="pt-cols"]');
    await act(async () => btn.click());
    expect(btn.getAttribute('aria-expanded')).toBe('true');
    expect(host.querySelector('[data-testid="pt-col-name"]')).toBeNull();
    expect(document.activeElement).toBe(host.querySelector('#prg-cols-menu input'));
    await act(async () => host.querySelector('[data-testid="pt-col-org"]').click());
    expect(host.querySelector('tbody').textContent).not.toContain('جهة أ');
    expect(JSON.parse(localStorage.getItem(PREFS_KEY)).hidden).toEqual(['org']);
    // العمود يغيب حين تغيب حقوله كلها
    await act(async () => host.querySelector('[data-testid="pt-col-seen"]').click());
    expect(host.querySelector('th.prt-c-seen')).toBeNull();
    expect(btn.textContent).toBe('الأعمدة (9 من 11)');
    await act(async () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
    expect(document.activeElement).toBe(btn);
    await act(async () => host.querySelector('[data-testid="pt-density-comfy"]').click());
    expect(host.querySelector('table').className).not.toContain('is-compact');
    expect(host.querySelector('[data-testid="pt-density-compact"]').textContent).toBe('عرض مضغوط');
    expect(JSON.parse(localStorage.getItem(PREFS_KEY)).density).toBe('comfy');
    act(() => root.unmount());
    root = createRoot(host);
    await act(async () => root.render(<ProgressTable />));
    await flush();
    expect(host.querySelector('tbody').textContent).not.toContain('جهة أ');
    expect(host.querySelector('th.prt-c-seen')).toBeNull();
    expect(host.querySelector('th.prt-c-name')).not.toBeNull();
    expect(host.querySelector('table').className).not.toContain('is-compact');
  });
  it('التخزين المحجوب لا يكسر الشاشة: الافتراضي مضغوط وكل الأعمدة', async () => {
    const get = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    const put = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    reply['admin.programs'] = { success: true, cohorts: [] };
    reply['admin.progress-table'] = page;
    try {
      await act(async () => root.render(<ProgressTable />));
      await flush();
      expect(host.querySelector('table').className).toContain('is-compact');
      await act(async () => host.querySelector('[data-testid="pt-density-comfy"]').click());
      expect(host.querySelector('table').className).not.toContain('is-compact');
    } finally { get.mockRestore(); put.mockRestore(); }
  });
  it('الهاتف (usePhoneUi): سطر مكثف لكل عضو بالاسم والحالات الثلاث والجاهزية، بلا جدول ولا أدوات الأعمدة', async () => {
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
    for (const s of ['قائد p1', 'متأخر، 5 أيام في المرحلة', '40٪', 'البطاقة معتمدة', 'الوثيقة مسودة', 'غير جاهزة 60٪']) expect(t).toContain(s);
    expect(cards[0].querySelector('[data-testid="pt-ready-toggle"]').tagName).toBe('BUTTON');
    expect(host.querySelector('[data-testid="pt-summary"]')).not.toBeNull();
  });
  it('بطاقة معتمدة ووثيقة معتمدة في الملخص بعددي الخادم، والنقر يطبق عرضهما', async () => {
    reply['admin.programs'] = { success: true, cohorts: [] };
    reply['admin.progress-table'] = page;
    await act(async () => root.render(<ProgressTable />));
    await flush();
    const bar = host.querySelector('[data-testid="pt-summary"]');
    expect(bar.querySelector('[data-testid="pt-preset-card_ok"]').textContent).toBe('بطاقة معتمدة 60');
    expect(bar.querySelector('[data-testid="pt-preset-doc_ok"]').textContent).toBe('وثيقة معتمدة 3');
    await act(async () => bar.querySelector('[data-testid="pt-preset-doc_ok"]').click());
    await flush();
    expect(calls.filter(([a]) => a === 'admin.progress-table').at(-1)[1]).toEqual({ cohort_id: 'c1', preset: 'doc_ok' });
    expect(window.location.hash).toContain('preset=doc_ok');
  });
  for (const on of [true, false]) {
    it(`التصفية لوح واحد خلف زر «تصفية» بعدد المفعل منها (${on ? 'الهاتف' : 'الحاسوب'}): يفتحه ويطويه بحالة مقروءة، وفيه القوائم السبع`, async () => {
      phoneOn = on;
      window.location.hash = '#/leaders/progress?cohort=c1&card=approved&late=1';
      reply['admin.programs'] = { success: true, cohorts: [] };
      reply['admin.progress-table'] = page;
      await act(async () => root.render(<ProgressTable />));
      await flush();
      const btn = host.querySelector('[data-testid="pt-filter-toggle"]');
      expect(btn.tagName).toBe('BUTTON');
      expect(btn.textContent).toBe('تصفية (2)');
      expect(btn.getAttribute('aria-expanded')).toBe('false');
      const sheet = () => host.querySelector(`#${btn.getAttribute('aria-controls')}`);
      expect(sheet()).toBeNull();
      await act(async () => btn.click());
      expect(btn.getAttribute('aria-expanded')).toBe('true');
      expect([sheet().getAttribute('role'), sheet().getAttribute('aria-label')]).toEqual(['group', 'خيارات التصفية والترتيب']);
      expect([...sheet().querySelectorAll('select')].map((x) => x.getAttribute('aria-label'))).toEqual(['حالة الرحلة', 'متأخر', 'حالة البطاقة', 'حالة الوثيقة', 'الجاهزية', 'اكتمال الوثيقة', 'الجهة']);
      expect(sheet().querySelector('[data-testid="pt-f-late"]').value).toBe('1');
      await act(async () => { const sel = sheet().querySelector('[data-testid="pt-f-card"]'); sel.value = ''; sel.dispatchEvent(new Event('change', { bubbles: true })); });
      await flush();
      expect(btn.textContent).toBe('تصفية (1)');
      expect(calls.at(-1)[1]).toEqual({ cohort_id: 'c1', late: '1' });
      // Escape من داخل اللوح يطويه ويعيد التركيز إلى زره
      sheet().querySelector('select').focus();
      await act(async () => sheet().querySelector('select').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
      expect(sheet()).toBeNull();
      expect(document.activeElement).toBe(btn);
    });
  }
  it('مسح التصفية يعيد الدفعة كلها ويبقي الترتيب، والعدد يُقال حين لا يُعرض الكل وحده', async () => {
    window.location.hash = '#/leaders/progress?cohort=c1&late=1&preset=late&sort=-progress';
    reply['admin.programs'] = { success: true, cohorts: [] };
    reply['admin.progress-table'] = (b) => ({ ...page(b), rows: [R('p1')], total: 1, members: 1, next_cursor: null });
    await act(async () => root.render(<ProgressTable />));
    await flush();
    const count = host.querySelector('[data-testid="pt-count"]');
    expect([count.getAttribute('role'), count.textContent]).toEqual(['status', '1 من 1']);
    await act(async () => [...host.querySelectorAll('button')].find((b) => b.textContent === 'امسح التصفية').click());
    await flush();
    expect(calls.at(-1)[1]).toEqual({ cohort_id: 'c1', sort: '-progress' });
    expect(host.querySelector('[data-testid="pt-count"]').textContent).toBe('');
    expect(host.querySelector('[data-testid="pt-preset-all"]').getAttribute('aria-pressed')).toBe('true');
    expect(document.activeElement).toBe(host.querySelector('[data-testid="pt-filter-toggle"]'));
  });
  it('لا أحد بهذه التصفية: جملة مسموعة وفعل واحد يمسحها، بلا «0 من 0»', async () => {
    window.location.hash = '#/leaders/progress?cohort=c1&card=returned';
    reply['admin.programs'] = { success: true, cohorts: [] };
    reply['admin.progress-table'] = (b) => (b.card ? { ...page(b), rows: [], total: 0, next_cursor: null } : page(b));
    await act(async () => root.render(<ProgressTable />));
    await flush();
    expect([...host.querySelectorAll('[role="status"]')].map((x) => x.textContent)).toEqual(['', 'لا أحد بهذه التصفية. امسح التصفية']);
    const clears = [...host.querySelectorAll('button')].filter((b) => b.textContent === 'امسح التصفية');
    expect(clears).toHaveLength(1);
    await act(async () => clears[0].click());
    await flush();
    expect(calls.at(-1)[1]).toEqual({ cohort_id: 'c1' });
    expect(host.querySelectorAll('tbody tr')).toHaveLength(1);
  });
  it('الرسم: عدد كل مجموعة مكتوب بجوار أعمدتها، والأعمدة زخرف لقارئ الشاشة، والأعداد التي لا تجتمع لا تُرسم والعروض تبقى', async () => {
    reply['admin.programs'] = { success: true, cohorts: [] };
    reply['admin.progress-table'] = (b) => ({ ...page(b), members: 24, counts: { late: 0, card_ok: 9, doc_ok: 2, card_ok_doc_not: 7, idle: 1 } });
    await act(async () => root.render(<ProgressTable />));
    await flush();
    const fig = host.querySelector('[data-testid="pt-fig"]');
    expect([...fig.querySelectorAll('li')].map((x) => [x.textContent, x.querySelectorAll('i').length])).toEqual([['15 لم تُعتمد بطاقتهم', 15], ['7 اعتُمدت بطاقتهم وحدها', 7], ['2 اعتُمدت وثيقتهم', 2]]);
    expect([...fig.querySelectorAll('.prt-ticks')].every((x) => x.getAttribute('aria-hidden') === 'true')).toBe(true);
    act(() => root.unmount()); root = createRoot(host);
    reply['admin.progress-table'] = (b) => ({ ...page(b), members: 5, counts: { late: 0, card_ok: 9, doc_ok: 2, card_ok_doc_not: 7, idle: 1 } });
    await act(async () => root.render(<ProgressTable />));
    await flush();
    expect(host.querySelector('[data-testid="pt-fig"]')).toBeNull();
    expect(host.querySelector('[data-testid="pt-preset-doc_ok"]').textContent).toBe('وثيقة معتمدة 2');
  });
  it('الجهة الواحدة تُكتب مرة تحت الجملة لا في كل سطر، و«المزيد» الذي يفشل يقول ويعيد', async () => {
    reply['admin.programs'] = { success: true, cohorts: [] };
    reply['admin.progress-table'] = (b) => ({ ...page(b), rows: [R('p1'), R('p2')], total: 2, members: 2, next_cursor: null });
    await act(async () => root.render(<ProgressTable />));
    await flush();
    expect(host.querySelector('.prt-scope').textContent).toContain('جهة أ');
    expect(host.querySelector('tbody').textContent).not.toContain('جهة أ');
    act(() => root.unmount()); root = createRoot(host);
    reply['admin.progress-table'] = (b) => (b.cursor ? { success: false, message: 'انقطع الاتصال' } : page(b));
    await act(async () => root.render(<ProgressTable />));
    await flush();
    // لم يصل الأعضاء كلهم: لا يُقال إن الجهة واحدة
    expect(host.querySelector('.prt-scope').textContent).not.toContain('جهة أ');
    await act(async () => host.querySelector('[data-testid="pt-more"]').click());
    await flush();
    expect(host.querySelector('[role="alert"]').textContent).toContain('تعذّر تحميل المزيد: انقطع الاتصال');
    reply['admin.progress-table'] = page;
    await act(async () => host.querySelector('[role="alert"] button').click());
    await flush();
    expect(host.querySelectorAll('tbody tr')).toHaveLength(2);
  });
  it('صفحة «المزيد» التي تصل بعد تغيّر التصفية لا تختلط بصفوفها، و«المزيد» لا يُطلب والجدول ينتظر', async () => {
    reply['admin.programs'] = { success: true, cohorts: [] };
    reply['admin.progress-table'] = page;
    await act(async () => root.render(<ProgressTable />));
    await flush();
    let late, filtered;
    reply['admin.progress-table'] = (b) => new Promise((ok) => { if (b.cursor) late = () => ok(page(b)); else filtered = () => ok({ ...page(b), rows: [R('p7')], total: 60 }); });
    const more = () => host.querySelector('[data-testid="pt-more"]');
    await act(async () => more().click());
    await act(async () => host.querySelector('[data-testid="pt-preset-late"]').click());
    await flush();
    expect(more().disabled).toBe(true);
    await act(async () => filtered());
    await flush();
    await act(async () => late());
    await flush();
    expect([...host.querySelectorAll('tbody tr .stg-n')].map((x) => x.firstChild.textContent)).toEqual(['قائد p7']);
    expect([more().disabled, host.querySelector('[data-testid="pt-count"]').textContent]).toEqual([false, '1 من 60']);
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
