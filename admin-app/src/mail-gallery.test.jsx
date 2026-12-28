// @vitest-environment jsdom
// قوالب البريد: العائلات والبحث والتالية وارتفاع الرسالة، وحالات الشاشة كلها
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

const net = vi.hoisted(() => ({ calls: [], reply: {} }));
vi.mock('./leaders.js', async (orig) => ({ ...(await orig()), L: vi.fn((action, body) => { net.calls.push([action, body]); const r = net.reply[action]; return typeof r === 'function' ? r(body) : Promise.resolve(r ?? { success: true }); }) }));
const { UIProvider } = await import('./ui.jsx');
const { default: MailGallery } = await import('./screens/MailGallery.jsx');
const { familiesOf, galleryLine, nextMail, searchMails } = await import('./mail-gallery.js');
const { letterHeight, outline } = await import('./letter-height.js');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const MAILS = [
  { key: 'a', family: 'access', label: 'رمز دخول المشارك', subject: 'رمز الدخول إلى رحلتك', html: '<p>رمزك</p>' },
  { key: 's', family: 'sessions', label: 'دعوة الجلسة', subject: 'دعوتك', html: '<p>الجلسة</p>' },
  { key: 'b', family: 'access', label: 'إكمال التسجيل', subject: 'أكمل تسجيلك', html: '<p>أكمل</p>' },
  { key: 'j', family: 'journey', label: 'اعتماد المستوى', subject: 'اعتُمد مستواك', html: '<p>اعتُمد</p>' },
];
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('منطق المعرض', () => {
  it('العائلات بترتيبها وما فيه رسائل وحده، والمجهولة في «عامة» بلا رمزها', () => {
    expect(familiesOf(MAILS).map((f) => [f.label, f.list.map((m) => m.key)])).toEqual([['الدخول والأمان', ['a', 'b']], ['الرحلة', ['j']], ['الجلسات', ['s']]]);
    const f = familiesOf([{ key: 'x', family: 'new_family' }, null, { label: 'بلا مفتاح' }]);
    expect(f).toHaveLength(1); expect(f[0].label).toBe('عامة'); expect(f[0].list[0].label).toBe('رسالة بلا اسم');
    expect(familiesOf(undefined)).toEqual([]);
  });
  it('البحث في الاسم والعنوان من كل العائلات، بلا فرق في الهمزة والتاء', () => {
    const f = familiesOf(MAILS);
    expect(searchMails(f, 'الجلسه').map((m) => [m.key, m.familyAr])).toEqual([['s', 'الجلسات']]);
    expect(searchMails(f, 'اكمل').map((m) => m.key)).toEqual(['b']);
    expect(searchMails(f, '  ')).toEqual([]);
  });
  it('التالية: عائلة بعد عائلة، وفي نتائج البحث إن كانت منها، والأخيرة لا تالية لها', () => {
    const f = familiesOf(MAILS);
    expect(['a', 'b', 'j', 's'].map((k) => nextMail(f, [], k)?.key)).toEqual(['b', 'j', 's', undefined]);
    expect(nextMail(f, [f[0].list[0], f[2].list[0]], 'a').key).toBe('s');
    expect(nextMail(f, [], 'none')).toBeNull();
  });
  it('جملة العدد متفقة', () => {
    expect([0, 1, 2, 3, 75].map(galleryLine)).toEqual(['لا رسائل في المعرض الآن', 'رسالة واحدة، كما تصل إلى صاحبها', 'رسالتان، كما تصلان إلى صاحبهما', '3 رسائل، كما تصل إلى صاحبها', '75 رسالة، كما تصل إلى صاحبها']);
  });
});

describe('ارتفاع الرسالة', () => {
  const body = (h) => new DOMParser().parseFromString(h, 'text/html').body;
  it('مخطط القياس نص ومقاسات وحدها: لا رابط ولا صورة ولا سكربت ولا سمة حدث', () => {
    const o = outline(body(`<table width="100%" cellpadding="0" onclick="x()"><tr><td style="padding:40px 12px;background:url(https://a.example/p.png);font-family:'Noto Kufi Arabic',Tahoma"><a href="https://a.example" style="display:inline-block;font-size:15px">ادخل<br>الآن</a><img src="https://a.example/i.png" onerror="x()"><script>x()</script><style>p{}</style></td></tr></table>`));
    expect(o.querySelector('script, style, img, [href], [src], [onclick], [onerror]')).toBeNull();
    expect(o.innerHTML).not.toMatch(/example|url\(|x\(\)|Kufi/);
    expect(o.textContent).toBe('ادخلالآن');
    const td = o.querySelector('td');
    expect([td.style.paddingTop, td.style.paddingLeft, td.style.fontFamily]).toEqual(['40px', '12px', 'Tahoma']);
    expect(o.querySelector('table').getAttribute('width')).toBe('100%'); expect(o.querySelector('a').style.fontSize).toBe('15px');
  });
  it('يقيس على العرض المعطى ثم يزيل أثره، ونص ناقص أو عرض مجهول بلا قياس', () => {
    const was = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight');
    let host = '';
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get() { host = this.getRootNode().host.style.width; return 700; } });
    const n = document.body.childElementCount;
    expect(letterHeight('<p>رمزك</p>', 366)).toBe(716); expect(host).toBe('366px');
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', was);
    expect(document.body.childElementCount).toBe(n);
    expect([letterHeight(undefined, 360), letterHeight('<p>رمزك</p>', 0), letterHeight('<p>رمزك</p>', undefined)]).toEqual([0, 0, 0]);
  });
});

describe('الشاشة', () => {
  let host, root;
  beforeEach(() => { net.calls = []; net.reply = { 'admin.mail-gallery': { success: true, mails: MAILS } }; window.history.replaceState(null, '', '#/leaders/mail'); Element.prototype.scrollIntoView = vi.fn(); host = document.body.appendChild(document.createElement('div')); });
  afterEach(async () => { await act(async () => root.unmount()); host.remove(); });
  const show = async (el) => { root = createRoot(host); await act(async () => root.render(<UIProvider>{el}</UIProvider>)); };
  const btn = (t, by = 'button') => [...host.querySelectorAll(by)].find((b) => b.textContent.trim() === t);
  const click = (b) => act(async () => (typeof b === 'string' ? btn(b) : b).click());
  const type = (t) => act(async () => { const i = host.querySelector('input[type="search"]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, t); i.dispatchEvent(new Event('input', { bubbles: true })); });
  const listed = () => [...host.querySelectorAll('.mg-list button')].map((b) => b.firstChild.data);
  const seen = () => host.querySelector('section[aria-label]').getAttribute('aria-label');
  const keyNow = () => new URLSearchParams(window.location.hash.split('?')[1]).get('key');

  it('الصدر بعدد الرسائل، والتبويب يفتح عائلته وأول رسائلها، والاختيار في الرابط', async () => {
    await show(<MailGallery canWrite />);
    expect(host.querySelector('#mg-h').textContent).toBe('4 رسائل، كما تصل إلى صاحبها');
    expect([...host.querySelectorAll('[role="tab"]')].map((t) => t.textContent)).toEqual(['الدخول والأمان 2', 'الرحلة 1', 'الجلسات 1']);
    expect(listed()).toEqual(['رمز دخول المشارك', 'إكمال التسجيل']);
    await click(host.querySelector('#mg-tab-sessions'));
    expect(listed()).toEqual(['دعوة الجلسة']); expect(seen()).toBe('معاينة: دعوة الجلسة'); expect(keyNow()).toBe('s');
    expect(host.querySelector('#mg-tab-sessions').getAttribute('aria-controls')).toBe(host.querySelector('[role="tabpanel"]').id);
  });
  it('المفتاح في الرابط يفتح عائلته، ورابط يتغير والصفحة مفتوحة يُتبع، والمجهول يفتح الأولى', async () => {
    window.history.replaceState(null, '', '#/leaders/mail?key=j');
    await show(<MailGallery canWrite />);
    expect(host.querySelector('[role="tab"][aria-selected="true"]').id).toBe('mg-tab-journey');
    expect(host.querySelector('[role="tabpanel"] select').value).toBe('j');
    await act(async () => { window.history.replaceState(null, '', '#/leaders/mail?key=b'); window.dispatchEvent(new Event('hashchange')); });
    expect(seen()).toBe('معاينة: إكمال التسجيل'); expect(host.querySelector('.mg-pick').textContent).toContain('2 من 2');
    await act(async () => { window.history.replaceState(null, '', '#/leaders/mail?key=gone'); window.dispatchEvent(new Event('hashchange')); });
    expect(seen()).toBe('معاينة: رمز دخول المشارك');
  });
  it('الإطار معزول كليًا: sandbox فارغ، وإطار جديد لكل رسالة', async () => {
    await show(<MailGallery canWrite />);
    const f = host.querySelector('iframe');
    expect(f.getAttribute('sandbox')).toBe(''); expect(f.getAttribute('srcdoc')).toBe('<p>رمزك</p>');
    await click('إكمال التسجيل');
    expect(host.querySelector('iframe')).not.toBe(f);
    expect(read('./screens/MailGallery.jsx')).not.toMatch(/sandbox=["{][^"]*allow|dangerouslySetInnerHTML/);
  });
  it('البحث في كل الرسائل بعائلاتها، والفتح منه يحرّك التبويب، وEsc والمسح والتبويب تنهيه', async () => {
    await show(<MailGallery canWrite />);
    await type('دعوة');
    expect(listed()).toEqual(['دعوة الجلسة']); expect(host.querySelector('.mg-list small').textContent).toBe('الجلسات');
    expect(host.querySelector('.mg-count [role="status"]').textContent).toBe('رسالة واحدة');
    await click(host.querySelector('.mg-list button'));
    expect(host.querySelector('[role="tab"][aria-selected="true"]').id).toBe('mg-tab-sessions');
    await type('لا شيء كهذا');
    expect(host.textContent).toContain('لا رسالة بهذا الاسم أو العنوان'); expect(seen()).toBe('معاينة: دعوة الجلسة');
    await click('امسح البحث');
    expect(document.activeElement).toBe(host.querySelector('input[type="search"]')); expect(listed()).toEqual(['دعوة الجلسة']);
    await type('رمز');
    await act(async () => host.querySelector('input[type="search"]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    expect(listed()).toEqual(['دعوة الجلسة']);
  });
  it('«التالية» تفتح ما بعدها وتنقل التركيز إلى عنوانها، والأخيرة بلا تالية', async () => {
    await show(<MailGallery canWrite />);
    for (const t of ['إكمال التسجيل', 'اعتماد المستوى', 'دعوة الجلسة']) await click(`التالية: ${t}`);
    expect(document.activeElement.textContent).toBe('دعوتك'); expect(keyNow()).toBe('s');
    expect([...host.querySelectorAll('button')].some((b) => b.textContent.startsWith('التالية'))).toBe(false);
  });
  it('«أرسل نسخة لي»: للرسالة المفتوحة، ويُعطّل أثناء الإرسال، ويقول ما جرى، ولا يظهر لمن لا يعدّل', async () => {
    let done; net.reply['admin.mail-send-test'] = () => new Promise((r) => { done = r; });
    await show(<MailGallery canWrite />);
    await click('إكمال التسجيل'); await click('أرسل نسخة لي');
    expect(net.calls.at(-1)).toEqual(['admin.mail-send-test', { key: 'b' }]);
    expect(btn('لحظة…').disabled).toBe(true);
    await act(async () => done({ success: true, to: 'me@example.org' }));
    expect(document.body.textContent).toContain('أُرسلت نسخة تجريبية إلى me@example.org'); expect(btn('أرسل نسخة لي').disabled).toBe(false);
    net.reply['admin.mail-send-test'] = { success: false, message: 'لا بريد لحسابك' };
    await click('أرسل نسخة لي');
    expect(document.body.textContent).toContain('لا بريد لحسابك');
    net.reply['admin.mail-send-test'] = { success: true };
    await click('أرسل نسخة لي');
    expect(document.body.textContent).toContain('إلى بريدك'); expect(document.body.textContent).not.toContain('undefined');
    await act(async () => root.unmount()); host.innerHTML = '';
    await show(<MailGallery canWrite={false} />);
    expect(btn('أرسل نسخة لي')).toBeUndefined(); expect(listed()).toHaveLength(2);
  });
  it('رد بلا قائمة رسائل خطأ قراءة يُعاد لا انهيار، والخطأ برسالته، والفارغ يقول ذلك', async () => {
    net.reply['admin.mail-gallery'] = { success: true };
    await show(<MailGallery canWrite />);
    expect(host.querySelector('[role="alert"]').textContent).toContain('لم تصل قائمة الرسائل'); expect(host.querySelector('[role="tab"]')).toBeNull();
    net.reply['admin.mail-gallery'] = { success: false, message: 'الخادم مشغول' };
    await click('حاول مرة أخرى');
    expect(host.querySelector('[role="alert"]').textContent).toContain('الخادم مشغول');
    net.reply['admin.mail-gallery'] = { success: true, mails: [] };
    await click('حاول مرة أخرى');
    expect(host.querySelector('#mg-h').textContent).toBe('لا رسائل في المعرض الآن');
    net.reply['admin.mail-gallery'] = { success: true, mails: [{ key: 'x', family: 'zz' }] };
    await click('حاول مرة أخرى');
    expect(host.textContent).toContain('لم يصل عنوان هذه الرسالة'); expect(host.textContent).toContain('لم يصل نص هذه الرسالة');
    expect(host.querySelector('iframe')).toBeNull(); expect(host.textContent).not.toContain('هنا للتجربة'); expect(host.textContent).not.toMatch(/undefined|NaN|zz/);
  });
  it('ملف الشكل مسجل في طبقة الهاتف الداكنة، ورموز لا قيم لون', () => {
    expect(read('../../scripts/brand/admin-phone-dark.mjs')).toContain("'admin-app/src/mail-gallery.css'");
    expect(read('./mail-gallery.css')).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
  });
});
