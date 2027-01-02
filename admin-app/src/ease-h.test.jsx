// إطار اللوحة: القائمة والبحث والعناوين ولوحة المفاتيح والنوافذ (سهولة الاستخدام)
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let answers = {};
const calls = [];
vi.mock('./leaders.js', async (orig) => ({ ...(await orig()), L: vi.fn(async (action, body = {}) => {
  calls.push([action, body]);
  const a = answers[action];
  return typeof a === 'function' ? a(body) : a || { success: true };
}) }));
vi.mock('./api.js', async (orig) => ({ ...(await orig()), call: vi.fn(async () => ({ success: true, method: 'passkey', can_write: true })) }));
// شاشات بديلة: ما يُختبر هنا الإطار حولها
vi.mock('./screens/Contacts.jsx', () => ({ default: () => <p id="screen">طلبات</p> }));
vi.mock('./screens/Settings.jsx', () => ({ default: () => <div id="account">نافذة الحساب</div> }));
vi.mock('./screens/Tracks.jsx', () => ({ default: () => <p id="tracks">مسارات</p> }));

const { default: App } = await import('./App.jsx');
const { default: Leaders } = await import('./screens/Leaders.jsx');
const { default: CalendarLink } = await import('./screens/CalendarLink.jsx');
const { default: ItemQuality } = await import('./screens/ItemQuality.jsx');
const { default: Palette, ACCOUNT_EVENT } = await import('./Palette.jsx');
const { default: Sidebar } = await import('./Sidebar.jsx');
const { Stage } = await import('./Stage.jsx');
const { PageHeader, RecordName } = await import('./PageHeader.jsx');
const { Spinner, UIProvider } = await import('./ui.jsx');
const { CONTACTS, dailyKeys, PLATFORMS, TAB_LABEL } = await import('./leaders-tabs.js');
const { clearRecent } = await import('./recent.js');
const { resetNav } = await import('./nav-state.js');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const css = (f) => readFileSync(join(__dirname, f), 'utf8');
let host, root;
const setPhone = (on) => { window.matchMedia = on === undefined ? undefined : (q) => ({ matches: on && /max-width/.test(q), addEventListener() {}, removeEventListener() {} }); };
beforeEach(() => {
  answers = {}; calls.length = 0; clearRecent(); resetNav(); sessionStorage.clear(); localStorage.clear(); setPhone(undefined);
  window.history.replaceState(null, '', '#/');
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); });
const flush = (ms = 0) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const show = async (el) => { act(() => root.render(<UIProvider>{el}</UIProvider>)); await flush(); };
const btn = (t) => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === t);
const click = async (b) => { act(() => b.click()); await flush(); };
const until = async (get) => { for (let i = 0; i < 100 && !get(); i++) await flush(10); return get(); };

describe('البحث الشامل', () => {
  const open = async (p = {}) => { await show(<Palette owner canWrite {...p} />); act(() => { window.dispatchEvent(new Event('mi:search')); }); await flush(); };
  const type = async (v) => { const el = document.querySelector('.pal-in'); act(() => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); }); await flush(); };
  const rows = () => [...document.querySelectorAll('.pal-list li b')].map((b) => b.textContent);

  it('قبل الكتابة: أمرا الإضافة ثم أقسام العمل اليومي بترتيب القائمة', async () => {
    await open();
    const daily = dailyKeys().map((k) => (k === CONTACTS[0] ? CONTACTS[1] : TAB_LABEL[k]));
    expect(rows()).toHaveLength(8);
    expect(rows().slice(2)).toEqual(daily.slice(0, 6));
  });
  it.each(PLATFORMS.map((p) => [p[1]]))('«%s» يوجد في البحث كما في القائمة', async (title) => {
    await open(); await type(title);
    expect(rows()).toContain(title);
  });
  it.each([['الدفع', 'payments'], ['رعاية', 'orgs']])('كلمة العمل «%s» تفتح قسمها أولًا', async (word, tab) => {
    await open(); await type(word);
    expect(rows()[0]).toBe(TAB_LABEL[tab]);
  });
  it('«استيراد» فيها أمر الإضافة وقسم المشاركين', async () => {
    await open(); await type('استيراد');
    expect(rows()).toEqual(expect.arrayContaining(['أضف مشاركين', TAB_LABEL.participants]));
  });
  it('«الإعدادات»: قسمها أولًا، وحساب المدير بعده', async () => {
    await open(); await type('الإعدادات');
    expect(rows()).toEqual([TAB_LABEL.settings, 'حسابي والدخول']);
  });
  it('«كلمة المرور» تصل إلى «حسابي والدخول»، وتفتح نافذة الحساب', async () => {
    const heard = vi.fn(); window.addEventListener(ACCOUNT_EVENT, heard);
    await open(); await type('كلمة المرور');
    expect(rows()[0]).toBe('حسابي والدخول');
    act(() => { document.querySelector('.pal-hit').dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true })); }); await flush();
    window.removeEventListener(ACCOUNT_EVENT, heard);
    expect(heard).toHaveBeenCalledOnce();
    expect(document.querySelector('.pal')).toBeNull();
  });
  it('على الهاتف زر «إغلاق» مكان تلميح المفاتيح، وعلى المكتب التلميح باقٍ', async () => {
    await open();
    expect(document.querySelector('.pal-foot kbd')).toBeTruthy();
    expect(document.querySelector('.pal-x')).toBeNull();
    act(() => root.unmount()); root = createRoot(host); setPhone(true);
    await open();
    expect(document.querySelector('.pal-foot kbd')).toBeNull();
    await click(document.querySelector('.pal-x'));
    expect(document.querySelector('.pal')).toBeNull();
  });
});

describe('القائمة الجانبية على الهاتف', () => {
  it('البند المفتوح يعود إلى وسط الصف حين تصل الأعداد فتزيحه، ولا يعود مع كل تحديث', async () => {
    const side = (pending) => show(<Sidebar user={{ name: 'م', email: 'a@x', role_id: 'super_admin' }} ctx="leaders" route={{ ctx: 'leaders', tab: 'orgs' }} pending={pending} onContext={() => {}} onSettings={() => {}} onLogout={() => {}} />);
    const box = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function rect() { return this.matches('.la-tabs-grouped') ? { left: 0, width: 300 } : { left: 500, width: 100 }; });
    vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockReturnValue(2000);
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(300);
    await side(null);
    const row = host.querySelector('.la-tabs-grouped');
    row.scrollLeft = 0;
    await side({ contacts: 2, badges: { total: 1, late: 0, tabs: {} } });
    expect(row.scrollLeft).toBe(400);
    row.scrollLeft = 7;
    await side({ contacts: 3, badges: { total: 4, late: 0, tabs: {} } });
    expect(row.scrollLeft).toBe(7);
    box.mockRestore(); vi.restoreAllMocks();
  });
});

describe('منطقة المحتوى', () => {
  const open = async (hash) => {
    sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: 'admin' }, ts: Date.now() }));
    window.history.replaceState(null, '', hash);
    act(() => root.render(<App />)); await flush();
  };
  it('منطقة رئيسية واحدة، ورابط يتخطى القائمة إليها دون أن يغيّر العنوان', async () => {
    await open('#/contacts');
    await until(() => host.querySelector('#screen'));
    const main = host.querySelectorAll('main, [role="main"]');
    expect(main).toHaveLength(1);
    expect(main[0].querySelector('#screen')).toBeTruthy();
    const skip = host.querySelector('a[href], button');
    expect(skip.textContent).toBe('تخطَّ إلى المحتوى');
    act(() => skip.click());
    expect(document.activeElement).toBe(main[0]);
    expect(window.location.hash).toBe('#/contacts');
  });
  it('حدث الحساب من البحث يفتح نافذة الترس نفسها', async () => {
    await open('#/contacts');
    act(() => { window.dispatchEvent(new Event(ACCOUNT_EVENT)); });
    expect(await until(() => host.querySelector('#account'))).toBeTruthy();
  });
});

describe('أسماء السجلات في العناوين', () => {
  // كما يفعل Leaders.jsx: المشهد يعلن الاسم، والترويسة تأخذه
  function Page({ on = true, ...stage }) {
    const [name, set] = React.useState(null);
    return <RecordName.Provider value={on ? set : null}><PageHeader title="الجهات" record={name} under={!!name} /><Stage title="الجهات" back={{ label: 'كل الجهات', onClick() {} }} {...stage} /></RecordName.Provider>;
  }
  const level = (el) => el.getAttribute('aria-level') || el.tagName.slice(1);
  it('ملف مفتوح: اسمه أول عنوان المستند والعنوان الأول في الصفحة', async () => {
    await show(<Page say="هيئة التطوير" />);
    expect(document.title).toMatch(/^هيئة التطوير، الجهات/);
    expect(level(host.querySelector('h2'))).toBe('1');
    expect(level(host.querySelector('.page-title'))).toBe('2');
  });
  it('أثناء القراءة وفي القوائم: اسم القسم وحده', async () => {
    await show(<Page busy say="نقرأ الجهة" />);
    expect(document.title).toMatch(/^الجهات/);
    expect(level(host.querySelector('h2'))).toBe('2');
    await show(<Page on={false} say="جهتان" />);
    expect(document.title).toMatch(/^الجهات/);
    expect(level(host.querySelector('.page-title'))).toBe('1');
  });
  it('المسار المفتوح: اسمه من الكتالوج', async () => {
    answers = { 'admin.catalog': { success: true, tracks: [{ key: 'growth', title_ar: 'مسار النمو' }] }, 'admin.orgs': { success: true, orgs: [], unassigned: {} } };
    window.history.replaceState(null, '', '#/leaders/tracks/growth');
    await show(<Leaders canWrite />);
    await until(() => host.querySelector('#tracks'));
    expect(document.title).toMatch(/^مسار النمو، /);
  });
});

describe('التعذّر والانتظار والتأكيد', () => {
  it('تعذّر الكتالوج: زر يعيد القراءة ثم تفتح الشاشة', async () => {
    answers = { 'admin.catalog': { success: false, message: 'الخادم مشغول' }, 'admin.orgs': { success: true, orgs: [], unassigned: {} } };
    window.history.replaceState(null, '', '#/leaders/tracks');
    await show(<Leaders canWrite />);
    expect(host.textContent).toContain('الخادم مشغول');
    answers['admin.catalog'] = { success: true, tracks: [] };
    await click(host.querySelector('.la-err button, [role="alert"] button'));
    expect(await until(() => host.querySelector('#tracks'))).toBeTruthy();
    expect(calls.filter(([a]) => a === 'admin.catalog')).toHaveLength(2);
  });
  it('تعذّر تحليل الفقرات: زر يعيد القراءة', async () => {
    answers = { 'admin.item-analysis': { success: false, message: 'انقطع الاتصال' } };
    await show(<ItemQuality instrumentId="i1" />);
    expect(host.textContent).toContain('انقطع الاتصال');
    await click(host.querySelector('[role="alert"] button, .la-err button'));
    expect(calls.filter(([a]) => a === 'admin.item-analysis')).toHaveLength(2);
  });
  it('الدائرة المتحركة لها نص يُقرأ', async () => {
    await show(<Spinner />);
    expect(host.querySelector('[role="status"]').textContent).toBe('جارٍ التحميل');
  });
  it('زر التأكيد يقول الفعل: إيقاف رابط التقويم', async () => {
    answers = { 'admin.calendar-link': { success: true, ready: true, active: true, can_write: true, url: null } };
    await show(<CalendarLink />);
    await click(btn('أوقفه'));
    expect(document.querySelector('.mid-btn.danger').textContent).toBe('أوقف الرابط');
  });
  it('لا سؤال تأكيد بلا فعل في زره في ملفات الإطار والدفعة والحساب', () => {
    for (const f of ['BulkPeople', 'SponsorBulk', 'BulkBar', 'DemoLinks', ...['CohortDemo', 'Milestones', 'Groups', 'CohortPanel', 'DecisionPanel', 'CoordinatorPanel', 'MailCenter', 'PlatformHealth', 'Settings', 'CohortTeam', 'CalendarLink', 'ExpertMatch'].map((x) => `screens/${x}`)]) {
      const src = css(`${f}.jsx`);
      for (const m of src.matchAll(/await confirm\(/g)) {
        let i = m.index + m[0].length, d = 1;
        for (; d && i < src.length; i++) d += src[i] === '(' ? 1 : src[i] === ')' ? -1 : 0;
        expect(src.slice(m.index, i), f).toMatch(/\bok\b/);
      }
    }
  });
  it('ملاحظات فريق الدفعة: الإعلان حول القائمة، فتبقى قائمة لقارئ الشاشة', () => {
    expect(css('screens/CohortTeam.jsx')).toMatch(/<div role="status"><ul className="tm-notes">/);
    expect(css('screens/CohortTeam.jsx')).not.toMatch(/<ul[^>]*role="status"/);
  });
});

describe('قواعد الهاتف في الأنماط', () => {
  const phone = (s) => [...s.matchAll(/@media \(max-width: (?:640|720)px\) \{\n([\s\S]*?)\n\}/g)].map((m) => m[1]).join('\n');
  it('خط الحقول 16 على الهاتف، وروابط الأفعال 44', () => {
    const p = phone(css('admin.css'));
    expect(p).toMatch(/select, textarea\):not\(\.totp-input[^{]*\{ font-size: var\(--fs-body\) !important; \}/);
    expect(p).toMatch(/\.og-access[^{]*\.la-link \{[^}]*min-height: 44px/);
    expect(p).toMatch(/\.of-switch \{[^}]*min-height: 44px/);
  });
  it('نوافذ قائمة المشاركين: نص 14 وأهداف 44', () => {
    const p = phone(css('leaders-admin.css'));
    expect(p).toMatch(/\.people-body \.mi-form :is\(p, li[^{]*\{ font-size: var\(--fs-sm\); \}/);
    expect(p).toMatch(/\.people-body \.mi-form :is\(input[^{]*\{ min-height: 44px; \}/);
  });
  it('قائمة «المزيد» بلا مستطيل تحت كل بند', () => {
    // اللوحة نفسها للهاتف والحاسوب (AllSections.jsx): بنودها بلا خلفية ولا إطار، من قاعدة أزرار القائمة
    expect(css('admin-side.css')).toMatch(/\.adm-side button \{[^}]*background: none; border: 0;/);
    for (const f of ['admin-side.css', 'mobile-ui.css']) for (const [, r] of css(f).matchAll(/\.als[a-z -]* li > button[^{]*\{([^}]*)\}/g)) expect(r, f).not.toMatch(/background|border(?!-radius)/);
  });
  it('نص البحث الشامل 14 فأكثر', () => {
    const s = css('dialogs.css');
    for (const c of ['.pal-list .pal-group {', '.pal-list .pal-hit small {', '.pal :is(.pal-miss, .pal-foot) {']) expect(s.slice(s.indexOf(`\n${c}`), s.indexOf('}', s.indexOf(`\n${c}`))), c).toContain('font-size: var(--fs-md)');
  });
});
