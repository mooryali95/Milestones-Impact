// @vitest-environment jsdom
// سهولة اللوحة، المجموعة هـ: المدفوعات والخبراء والجهات والرعاية. كل فحص هنا يثبت سلوكًا يراه المدير على الشاشة نفسها
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let reply = {};
const sent = [];
vi.mock('./leaders.js', async (orig) => ({ ...(await orig()), L: vi.fn(async (action, body = {}) => {
  sent.push({ action, ...body });
  const r = reply[action];
  return (typeof r === 'function' ? r(body) : r) ?? { success: true };
}) }));
const { UIProvider } = await import('./ui.jsx');
const { default: Payments, PersonAccess, SponsorRequests } = await import('./screens/Payments.jsx');
const { default: PaymentFile } = await import('./screens/PaymentFile.jsx');
const { default: Experts } = await import('./screens/Experts.jsx');
const { RequestsBoard } = await import('./screens/ExpertMatch.jsx');
const { default: Orgs } = await import('./screens/Orgs.jsx');
const { default: OrgJourney } = await import('./screens/OrgJourney.jsx');
const { default: OrgTeam } = await import('./screens/OrgTeam.jsx');
const { default: SponsorCodes } = await import('./screens/SponsorCodes.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
window.scrollTo = () => {};
let host, root;
beforeEach(() => {
  sent.length = 0; reply = {}; sessionStorage.clear(); localStorage.clear();
  window.history.replaceState(null, '', '#/');
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); });

const tick = () => act(async () => { for (let i = 0; i < 5; i += 1) await new Promise((r) => setTimeout(r, 0)); });
const render = async (el) => { await act(async () => { root.render(<UIProvider>{el}</UIProvider>); }); await tick(); };
const btn = (text, at = host) => [...at.querySelectorAll('button')].find((b) => b.textContent.trim() === text);
const starts = (text) => [...host.querySelectorAll('button')].find((b) => b.textContent.trim().startsWith(text));
const click = async (el) => { expect(el).toBeTruthy(); await act(async () => { el.click(); }); await tick(); };
const type = async (el, value) => {
  const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement : el.tagName === 'SELECT' ? HTMLSelectElement : HTMLInputElement;
  await act(async () => { Object.getOwnPropertyDescriptor(proto.prototype, 'value').set.call(el, value); el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); });
};
const dialog = () => host.querySelector('.mid-box');
const inDialog = (text) => click(btn(text, dialog()));
const of = (action) => sent.filter((x) => x.action === action);
const start = (hash) => window.history.replaceState(null, '', hash);
const goto = async (hash) => { await act(async () => { window.location.hash = hash; }); await tick(); };
const field = (label) => [...host.querySelectorAll('label')].find((l) => l.textContent.trim().startsWith(label))?.querySelector('input, textarea, select');

// ── المدفوعات ──
const settings = { enabled: true, assessment_product: 'a1', program_product: 'p1', assessment_cents: 1000, program_cents: 9900, eco_discount_pct: 10, notify: { receipt: false } };
const pay = (o) => ({ id: 'x', item: 'program', amount_cents: 9900, currency: 'USD', mode: 'live', status: 'paid', paid_at: '2026-12-01', created_at: '2026-12-01', email: 'x@x.com', participants: { full_name: 'نورة' }, ...o });
const payments = (o = {}) => ({ success: true, payments: [pay({ id: 'p1' }), pay({ id: 'p2', status: 'refunded' }), pay({ id: 'p3', status: 'pending', note: 'held: المبلغ 5000 أقل من 9900' })], entitlements: [{ id: 'e1', participant_id: 'u1', item: 'program', source: 'paid', created_at: '2026-12-01', participants: { full_name: 'نورة العتيبي', email: 'n@x.com' } }],
  sponsors: [], review: [], settings, health: { api_key: true, mode: 'live', webhook_secret: true, failed_events: 0, webhook_url: 'https://x' }, kpis: null, ...o });
const openSettings = async () => { start('#/leaders/payments'); await render(<Payments canWrite onPerson={() => {}} />); await click(btn('الأسعار والإعدادات')); };

describe('الأسعار والإعدادات', () => {
  beforeEach(() => { reply = { 'admin.payments': () => payments() }; });
  it('إيقاف الدفع يسأل، ويرسل الإيقاف وحده فلا يحفظ سعرًا عُدّل', async () => {
    await openSettings();
    await type(field('سعر القياس'), '5');
    await click(starts('أوقف الدفع'));
    expect(of('admin.payment-settings')).toHaveLength(0);
    expect(dialog().textContent).toContain('يدخل كل مشارك جديد القياس والبرنامج مجانًا');
    await inDialog('إلغاء');
    expect(of('admin.payment-settings')).toHaveLength(0);
    await click(starts('أوقف الدفع'));
    await inDialog('أوقف الدفع');
    expect(of('admin.payment-settings')).toEqual([{ action: 'admin.payment-settings', enabled: false }]);
    expect(field('سعر القياس').value).toBe('5');
  });
  it('«احفظ» و«تجاهل التعديل» بعد أول تغيير وحده، والسعر الجديد يُؤكَّد بقيمته', async () => {
    await openSettings();
    expect(btn('احفظ')).toBeUndefined();
    await type(field('سعر القياس'), '10.00');
    expect(btn('احفظ')).toBeUndefined();
    await type(field('سعر القياس'), '5');
    await click(btn('تجاهل التعديل'));
    expect(field('سعر القياس').value).toBe('10');
    await type(field('سعر القياس'), '5');
    await click(btn('احفظ'));
    expect(dialog().textContent).toContain('سعر القياس المبدئي الجديد 5 دولارات يسري على كل عملية دفع تُفتح بعد الآن');
    await inDialog('احفظ السعر');
    expect(of('admin.payment-settings')[0]).toMatchObject({ enabled: true, assessment_cents: 500, program_cents: 9900 });
  });
  it('فشل الحفظ يبقى بجوار الزر', async () => {
    reply['admin.payment-settings'] = { success: false, message: 'الخادم مشغول' };
    await openSettings();
    await click(host.querySelector('.pay-notify input'));
    await click(btn('احفظ'));
    expect(host.querySelector('.act-err').textContent).toContain('لم يُحفظ: الخادم مشغول');
  });
  it('الرجوع وفي الصفحة تعديل يسأل قبل أن يضيع، بالزر وبرجوع المتصفح', async () => {
    await openSettings();
    await type(field('سعر البرنامج'), '120');
    await click(host.querySelector('.stg-back'));
    expect(dialog().textContent).toContain('لديك تعديلات لم تُحفظ في الأسعار');
    await inDialog('إلغاء');
    expect(field('سعر البرنامج').value).toBe('120');
    await goto('#/leaders/payments');
    expect(dialog()).toBeTruthy();
    await inDialog('إلغاء');
    expect(window.location.hash).toBe('#/leaders/payments?tab=settings');
    await click(host.querySelector('.stg-back'));
    await inDialog('مغادرة دون حفظ');
    expect(window.location.hash).toBe('#/leaders/payments');
    expect(btn('الأسعار والإعدادات')).toBeTruthy();
  });
});

describe('تبويبات المدفوعات في العنوان', () => {
  beforeEach(() => { reply = { 'admin.payments': () => payments(), 'admin.sponsor-requests': { success: true, orgs: [], requests: [{ id: 'r1', status: 'pending', suggestions: [] }, { id: 'r2', status: 'pending', suggestions: [] }, { id: 'r3', status: 'approved', suggestions: [] }] } }; });
  const on = () => host.querySelector('.stg-tabs [aria-pressed="true"]').textContent;
  it('كل تبويب يُكتب في العنوان، والرابط والرجوع يفتحانه', async () => {
    start('#/leaders/payments');
    await render(<Payments canWrite onPerson={() => {}} />);
    await click(starts('الحقوق'));
    expect(window.location.hash).toBe('#/leaders/payments?tab=entitlements');
    await click(starts('مستردة'));
    expect(window.location.hash).toBe('#/leaders/payments?view=refunded');
    await goto('#/leaders/payments?tab=entitlements');
    expect(on()).toContain('الحقوق');
    await goto('#/leaders/payments');
    expect(on()).toContain('معلّقة');
  });
  it('فتح الصفحة برابط ?view= يعرض تبويبه', async () => {
    start('#/leaders/payments?view=paid');
    await render(<Payments canWrite onPerson={() => {}} />);
    expect(on()).toContain('مدفوعة');
  });
  it('الرجوع من صفحة العملية بزرها يعيد التبويب وعنوانه', async () => {
    start('#/leaders/payments');
    const at = (payId) => <Payments canWrite onPerson={() => {}} payId={payId} />;
    reply['admin.payment'] = { success: false, message: 'x' };
    await render(at(null));
    await click(starts('الكل'));
    await goto('#/leaders/payments/p1'); await render(at('p1'));
    await goto('#/leaders/payments'); await render(at(null));
    expect(window.location.hash).toBe('#/leaders/payments?view=all');
    expect(on()).toContain('الكل');
  });
  it('«طلبات الرعاية» بعدد ما ينتظر، والفعل الذهبي يختفي داخلها', async () => {
    start('#/leaders/payments');
    await render(<Payments canWrite onPerson={() => {}} />);
    expect(starts('طلبات الرعاية').textContent).toBe('طلبات الرعاية 2');
    expect(host.querySelector('.stg-go')).toBeTruthy();
    await click(starts('طلبات الرعاية'));
    expect(host.querySelector('.stg-go')).toBeNull();
  });
  it('تعذّر عدّ الطلبات يعني لا عدد، لا صفرًا', async () => {
    reply['admin.sponsor-requests'] = { success: false };
    start('#/leaders/payments');
    await render(<Payments canWrite onPerson={() => {}} />);
    expect(starts('طلبات الرعاية').textContent).toBe('طلبات الرعاية');
  });
  it('سحب الحق هادئ، ويقول ماذا يتوقف', async () => {
    start('#/leaders/payments?tab=entitlements');
    await render(<Payments canWrite onPerson={() => {}} />);
    expect(btn('اسحبه').className).toContain('quiet');
    await click(btn('اسحبه'));
    expect(dialog().textContent).toContain('سحب حق إكمال البرنامج من نورة العتيبي؟ يتوقف الوصول حتى الدفع أو المنح من جديد');
    expect(btn('اسحب الحق', dialog()).className).toContain('danger');
    await inDialog('اسحب الحق');
    expect(of('admin.payment-grant')[0]).toMatchObject({ participant_id: 'u1', revoke: true });
  });
});

describe('طلبات الرعاية أسطر بقرار ذهبي واحد', () => {
  const orgs = [{ id: 'o1', name: 'هيئة المثال' }];
  const near = [{ id: 'o1', name: 'هيئة المثال', score: 0.9 }];
  const req = (id, day, x = {}) => ({ id, status: 'pending', kind: null, participant_id: `u${id}`, typed_name: 'الهيئة', created_at: `2026-11-${day}T10:00:00Z`, participants: { full_name: `صاحب ${id}`, email: `${id}@x.org` }, suggestions: near, ...x });
  const held = (id, day) => req(id, day, { kind: 'contract', organization_id: 'o1', exception: 'after', contract: {}, suggestions: [] });
  const show = async (requests, p = {}) => { reply['admin.sponsor-requests'] = { success: true, orgs, requests }; await render(<SponsorRequests canWrite {...p} />); };
  const golds = () => [...host.querySelectorAll('.dy-gold, .stg-go, .sp-bulk .primary')];
  const rows = () => [...host.querySelectorAll('[data-req]')].map((x) => x.dataset.req);

  it('الأقدم أولًا وعليه الذهبي وحده، وكل طلب بقراريه', async () => {
    await show([req('b', '20'), req('a', '10'), req('c', '22')]);
    expect(rows()).toEqual(['a', 'b', 'c']);
    expect(golds()).toHaveLength(1);
    expect(golds()[0].closest('[data-req]').dataset.req).toBe('a');
    for (const li of host.querySelectorAll('[data-req]')) { expect(btn('اربط وأعفِ', li)).toBeTruthy(); expect(btn('ارفض', li)).toBeTruthy(); }
    expect(host.querySelector('table')).toBeNull();
  });
  it('المنتقي باسم الجهة وحده، ونسبة التطابق سطر تحته، وتغيب حين لا اقتراح', async () => {
    await show([req('a', '10'), req('b', '20', { suggestions: [] })]);
    const cell = (id) => host.querySelector(`[data-req="${id}"] .pay-rq-match`);
    expect([...cell('a').querySelectorAll('option')].map((o) => o.textContent)).toEqual(['اختر الجهة', 'هيئة المثال', 'هيئة المثال']);
    expect(cell('a').querySelector('.dy-s').textContent).toBe('تطابق 90٪');
    expect(cell('b').querySelector('.dy-s')).toBeNull();
  });
  it('بلا جهة مختارة: لا ذهبي، والقبول يقود إلى الاختيار ولا يُرسل', async () => {
    await show([req('a', '10', { suggestions: [] })]);
    expect(golds()).toHaveLength(0);
    await click(btn('اربط وأعفِ'));
    expect(of('admin.sponsor-decide')).toEqual([]);
    expect(host.textContent).toContain('اختر الجهة أولًا');
    const select = host.querySelector('[data-req="a"] select');
    expect(document.activeElement).toBe(select);
    await type(select, 'o1');
    expect(golds()).toHaveLength(1);
    await click(golds()[0]);
    await inDialog('اربطه وأعفه');
    expect(of('admin.sponsor-decide')[0]).toMatchObject({ id: 'a', approve: true, organization_id: 'o1' });
  });
  it('نموذج القبول والتحديد يأخذان الذهبي من السطر', async () => {
    await show([req('a', '10'), held('h', '12')]);
    await click(btn('اقبل استثناءً'));
    expect(golds()).toHaveLength(1);
    expect(golds()[0].closest('form').querySelector('textarea')).toBe(document.activeElement);
    await click(btn('إلغاء'));
    await click(host.querySelector('[data-req="h"] input[type=checkbox]'));
    expect(golds()).toHaveLength(1);
    expect(golds()[0].closest('[data-req]')).toBeNull();
  });
  it('القراءة فقط: الحالة ظاهرة ولا قرار ولا تحديد', async () => {
    await show([req('a', '10'), held('h', '12')], { canWrite: false });
    expect(rows()).toEqual(['a', 'h']);
    expect(host.textContent).toContain('قيد المراجعة');
    expect(golds()).toHaveLength(0);
    expect(btn('اربط وأعفِ')).toBeUndefined();
    expect(btn('ارفض')).toBeUndefined();
    expect(host.querySelector('[data-req] input[type=checkbox]')).toBeNull();
    expect(host.querySelector('[data-req="a"] select').disabled).toBe(true);
  });
});

describe('طلبات الرعاية والمنح والملاحظة', () => {
  it('تعذّر التحميل بزر إعادة، والرفض بنافذة اللوحة باسم صاحبه', async () => {
    reply = { 'admin.sponsor-requests': { success: false, message: 'انقطع' } };
    await render(<SponsorRequests canWrite />);
    reply = { 'admin.sponsor-requests': { success: true, orgs: [], requests: [{ id: 'r1', status: 'pending', typed_name: 'سفراء', suggestions: [], participants: { full_name: 'خالد الشهري' } }] } };
    await click(btn('حاول مرة أخرى'));
    const native = vi.spyOn(window, 'prompt').mockReturnValue('');
    await click(btn('ارفض'));
    expect(native).not.toHaveBeenCalled();
    native.mockRestore();
    expect(dialog().textContent).toContain('رفض طلب خالد الشهري؟ يصله السبب إن كتبته');
    await type(dialog().querySelector('input'), 'الجهة لا ترعى');
    await inDialog('ارفض الطلب');
    expect(of('admin.sponsor-decide')[0]).toMatchObject({ id: 'r1', approve: false, reason: 'الجهة لا ترعى' });
  });
  it('المنح من ملف المشارك يسأل ويذكر طريق السحب', async () => {
    reply = { 'admin.payments': { success: true, entitlements: [], payments: [] } };
    await render(<PersonAccess participantId="u1" name="خالد" canWrite />);
    await click(btn('امنح'));
    expect(of('admin.payment-grant')).toHaveLength(0);
    expect(dialog().textContent).toContain('منح خالد «القياس المبدئي» دون دفع؟');
    expect(dialog().textContent).toContain('السحب من صفحة المدفوعات');
    await inDialog('امنح');
    expect(of('admin.payment-grant')[0]).toMatchObject({ participant_id: 'u1', item: 'assessment' });
  });
  it('ملاحظة العملية: المغادرة قبل حفظها تسأل', async () => {
    reply = { 'admin.payment': { success: true, item_ar: 'إكمال البرنامج', payment: pay({ id: 'p1', admin_note: '' }), participant: null, events: [], timeline: [], entitlements: [] } };
    start('#/leaders/payments/p1');
    await render(<PaymentFile id="p1" canWrite onBack={() => {}} onPerson={() => {}} />);
    await type(host.querySelector('.payf-note textarea'), 'اتصلت به');
    await goto('#/leaders/payments');
    expect(dialog().textContent).toContain('لديك تعديلات لم تُحفظ في ملاحظة العملية');
    await inDialog('إلغاء');
    expect(window.location.hash).toBe('#/leaders/payments/p1');
  });
});

// ── الخبراء ──
const expert = { id: 'e1', full_name: 'د. سارة الحربي', email: 's@x.com', title: 'مستشارة', roles: ['advisor'], dimensions: ['impact'], levels: [], sectors: [], languages: ['ar'], committees: [], status: 'active', source: 'admin', created_at: '2026-10-01', updated_at: 'a' };
const expertFile = (o = {}) => ({ success: true, expert, activity: [], assignments: [{ cohort_id: 'c1', cohort: 'دفعة', status: 'running', serves: 6, individual: [], groups: [] }], ratings: null, service: null, ...o });
describe('ملف الخبير', () => {
  beforeEach(() => { reply = { 'admin.expert': () => expertFile(), 'admin.experts': { success: true, experts: [expert], committees: null }, 'admin.expert-requests': { success: true, requests: [] } }; start('#/leaders/experts/e1'); });
  const file = <Experts canWrite expertId="e1" onOpen={() => {}} onPerson={() => {}} />;
  it('الخروج وفي النموذج تعديل يسأل', async () => {
    await render(file);
    await click(btn('ملفه'));
    await type(field('الاسم'), 'سارة');
    await goto('#/leaders/experts');
    expect(dialog().textContent).toContain('لديك تعديلات لم تُحفظ في ملف الخبير');
    await inDialog('إلغاء');
    expect(window.location.hash).toContain('#/leaders/experts/e1');
    expect(field('الاسم').value).toBe('سارة');
  });
  it('فشل الحفظ سطر ثابت بجوار الزر، ويزول حين يُغيَّر المكتوب', async () => {
    reply['admin.expert-save'] = { success: false, message: 'رقم الجوال غير صحيح' };
    await render(file);
    await click(btn('ملفه'));
    await type(field('الجوال'), '12');
    await click(btn('حفظ الملف'));
    expect(host.querySelector('.act-err').textContent).toContain('لم يُحفظ: رقم الجوال غير صحيح');
    await type(field('الجوال'), '0500000000');
    expect(host.querySelector('.act-err')).toBeNull();
  });
  it('الإيقاف المؤقت يسأل بالاسم وعدد من يخدمهم', async () => {
    await render(file);
    await click(btn('إيقاف مؤقت'));
    expect(of('admin.expert-set-status')).toHaveLength(0);
    expect(dialog().textContent).toContain('إيقاف د. سارة الحربي مؤقتًا؟ يخدم 6 مشاركين الآن.');
    await inDialog('إيقاف مؤقت');
    expect(of('admin.expert-set-status')[0]).toMatchObject({ id: 'e1', status: 'paused' });
  });
  it('تغيير حالته أثناء التعديل لا يمحو ما كُتب', async () => {
    let status = 'active';
    reply['admin.expert'] = () => expertFile({ expert: { ...expert, status, updated_at: status } });
    reply['admin.expert-set-status'] = () => { status = 'paused'; return { success: true }; };
    await render(file);
    await click(btn('ملفه'));
    await type(field('الاسم'), 'سارة');
    await click(btn('إيقاف مؤقت')); await inDialog('إيقاف مؤقت');
    expect(field('الاسم').value).toBe('سارة');
  });
  it('القسم المفتوح في العنوان، والرابط يفتحه', async () => {
    await render(file);
    await click(btn('السجل'));
    expect(window.location.hash).toBe('#/leaders/experts/e1?view=log');
    act(() => root.unmount()); root = createRoot(host);
    start('#/leaders/experts/e1?view=file');
    await render(file);
    expect(window.location.hash).toBe('#/leaders/experts/e1?view=file');
    expect(btn('ملفه').getAttribute('aria-selected')).toBe('true');
  });
  it('خبير جديد: «إلغاء» وتبويب آخر يسألان إن كُتب فيه شيء', async () => {
    start('#/leaders/experts');
    await render(<Experts canWrite onOpen={() => {}} onPerson={() => {}} />);
    await click(btn('ادعُ خبيرًا'));
    await type(field('الاسم'), 'خالد');
    await click(btn('إلغاء'));
    expect(dialog()).toBeTruthy();
    await inDialog('إلغاء');
    expect(field('الاسم').value).toBe('خالد');
    await click([...host.querySelectorAll('[role="tab"]')].at(-1));
    await inDialog('مغادرة دون حفظ');
    expect(field('الاسم *')).toBeUndefined();
  });
});
describe('طلبات الإسناد', () => {
  it('المشكلة تُقال مرة واحدة بلون التنبيه، والعرض الافتراضي ليس تصفية', async () => {
    const data = { success: true, requests: [{ id: 'q1', status: 'unmatched', role: 'coach', participant_id: 'u1', participants: { full_name: 'هند' }, created_at: '2026-12-01' }] };
    await render(<RequestsBoard canWrite onPerson={() => {}} data={data} onReload={() => {}} />);
    const line = host.querySelector('.xm-now');
    expect(line.textContent).toBe('لا خبير مطابق');
    expect(line.querySelector('.stg-late')).toBeTruthy();
    expect(host.textContent).not.toContain('امسح الكل');
    expect(host.textContent).not.toContain('حفظ هذا العرض');
    expect(host.textContent).toContain('تصدير الطلبات');
    await render(<RequestsBoard canWrite onPerson={() => {}} data={{ success: true, requests: [] }} onReload={() => {}} />);
    expect(host.textContent).not.toContain('تصدير الطلبات');
  });
});

// ── الجهات ──
const member = (id, full_name) => ({ id, full_name, email: `${id}@x.com`, status: 'approved', created_at: '2026-12-01' });
const org = { id: 'o1', name: 'مؤسسة سفراء', invite_code: 'abc', status: 'active' };
const orgs = [org, { id: 'o2', name: 'جمعية النماء', invite_code: 'def', status: 'active' }];
const orgFile = { success: true, org, funnel: { pending_approval: 0, provisional: 0 }, by_track: {}, participants: [member('u1', 'نورة العتيبي'), member('u2', 'هند السالم'), member('u3', 'هند القحطاني')], sponsor: null };
const openOrg = async (tab) => {
  await render(<Orgs data={{ orgs }} orgId="o1" canWrite onOpen={() => {}} onPerson={() => {}} reload={() => {}} />);
  if (tab) await click(starts(tab));
};
describe('صفحة الجهة', () => {
  beforeEach(() => { reply = { 'admin.org': orgFile, 'admin.org-detail': orgFile, 'admin.org-journey': { success: false, message: 'انقطع' }, 'admin.assign-org': { success: true, moved: 1 } }; start('#/leaders/orgs/o1'); });
  const pickRow = (name) => click(host.querySelector(`input[aria-label="تحديد ${name}"]`));
  const move = () => [...host.querySelectorAll('.og-bulk button')].find((b) => b.textContent === 'نقل');
  it('النقل لمن يظهر وحده، ومن أخفاه البحث يُقال ولا يُنقل', async () => {
    await openOrg('المشاركون');
    await pickRow('نورة العتيبي');
    await type(host.querySelector('.og-bulk select'), 'o2');
    await type(host.querySelector('input[type="search"], .flt input'), 'هند');
    await act(async () => { await new Promise((r) => setTimeout(r, 400)); });
    expect(host.querySelector('.og-bulk').textContent).toContain('مشارك واحد محدد، لا يظهر في هذا البحث');
    expect(move().disabled).toBe(true);
    await pickRow('هند السالم');
    await click(move());
    expect(dialog().textContent).toContain('نقل هند السالم من «مؤسسة سفراء» إلى «جمعية النماء»؟');
    await inDialog('انقل');
    const ids = sent.find((x) => x.participant_ids)?.participant_ids;
    expect(ids).toEqual(['u2']);
  });
  it('العدد يُذكر مع الجهة المقصودة، و«ألغِ التحديد» يفرغه', async () => {
    await openOrg('المشاركون');
    await pickRow('نورة العتيبي'); await pickRow('هند السالم');
    await type(host.querySelector('.og-bulk select'), 'o2');
    await click(move());
    expect(dialog().textContent).toContain('نقل مشاركَين إلى «جمعية النماء»؟');
    await inDialog('إلغاء');
    await click(btn('ألغِ التحديد'));
    expect(host.querySelector('.og-bulk')).toBeNull();
  });
  it('تعذّر قراءة مسؤول الجهة لا يفتح النموذج، والإعادة تفتحه', async () => {
    let ok = false;
    reply['admin.coordinator'] = () => (ok ? { success: true, coordinator: null } : { success: false, message: 'انقطع' });
    await openOrg();
    await click(btn('تحرير'));
    expect(dialog().textContent).toContain('تعذّرت قراءة مسؤول الجهة، فلم يُفتح التحرير');
    expect(host.querySelector('.of-ov, .of-box, [aria-label*="تحرير"] form')).toBeNull();
    const before = of('admin.coordinator').length;
    ok = true;
    await inDialog('حاول مرة أخرى');
    expect(of('admin.coordinator').length).toBe(before + 1);
    expect(dialog()).toBeNull();
  });
  it('تعذّر الرحلة بزر يعيد قراءتها', async () => {
    await openOrg('الرحلة');
    const n = of('admin.org-journey').length;
    await click(btn('حاول مرة أخرى', host.querySelector('#org-journey')));
    expect(of('admin.org-journey')).toHaveLength(n + 1);
  });
});
describe('رحلة الجهة وفريقها', () => {
  it('كل بند ناقص رابط إلى مكانه في ملف الدفعة، وحاله تُقرأ', async () => {
    const data = { success: true, cohort: { id: 'c1', name: 'دفعة' }, setup_missing: 2, journey_map: null, setup: [
      { key: 'members', title: 'الأعضاء', ok: true, detail: '3' }, { key: 'advisor', title: 'المستشار الأساسي', ok: false, detail: 'غير معيَّن' },
      { key: 'schedule', title: 'جدول المراحل', ok: false, detail: 'فارغ' }, { key: 'sessions', title: 'الجلسات', ok: false, unchecked: true, detail: 'لم يُفحص' }] };
    await render(<OrgJourney orgId="o1" canWrite data={data} />);
    const rows = [...host.querySelectorAll('.oj-setup li')];
    expect(rows.map((r) => r.querySelector('.sr-only').textContent)).toEqual(['، تم', '، ناقص', '، ناقص', '، لم يُفحص']);
    expect(rows.map((r) => r.querySelector('a')?.getAttribute('href') || '')).toEqual(['', '#/leaders/programs/c1?view=team', '#/leaders/programs/c1?view=journey', '']);
    await render(<OrgJourney orgId="o1" data={data} />);
    expect(host.querySelector('.oj-setup a')).toBeNull();
  });
  it('الفريق: جملة واحدة ظاهرة، والناقص مرة واحدة', async () => {
    reply = { 'admin.org-team': { success: true, default_advisor: null, experts: [{ id: 'e1', full_name: 'سارة' }], fallback: { full_name: 'المشرف' },
      cohorts: [{ id: 'c1', name: 'دفعة', status: 'open', advisor: null, team: 0, coverage: { members: 5, groups: 2, groups_without_expert: 1, ungrouped: 3, uncovered: 5, fallback_covered: 0 } }] } };
    await render(<OrgTeam orgId="o1" canWrite />);
    expect(host.textContent.match(/بلا مجموعة/g)).toHaveLength(1);
    expect(host.textContent.match(/بلا أحد/g)).toHaveLength(1);
    const how = host.querySelector('.ot-assign details');
    expect(how.open).toBe(false);
    expect(how.textContent).toContain('المشرف العام (المشرف)');
    expect(host.querySelector('.ot-assign > p').textContent).toContain('يُكتب على الدفعات التي بلا مستشار، ولا يبدّل مستشارًا عيّنته');
  });
});
describe('رموز الرعاية', () => {
  it('بعد الإيقاف يبقى في السطر ما حدث وزر إعادته', async () => {
    let active = true;
    reply = { 'admin.sponsor-codes': () => ({ success: true, codes: [{ id: 'k1', code: 'safra-1', active, state: active ? 'active' : 'stopped', users: [] }] }), 'admin.org-intake': { success: false },
      'admin.sponsor-code-update': (b) => { active = b.active; return { success: true }; } };
    await render(<SponsorCodes org={org} canWrite />);
    btn('أوقفه').focus();
    await click(btn('أوقفه'));
    // الزر نفسه يبقى بيد من يعمل بلوحة المفاتيح
    expect(document.activeElement).toBe(btn('أعد تفعيله'));
    expect(host.querySelector('.os-codes [role="status"]').textContent).toBe('أوقفته الآن، لن يقبله أحد بعد الآن');
    await click(btn('أعد تفعيله'));
    expect(active).toBe(true);
    expect(host.querySelector('.os-codes [role="status"]')).toBeNull();
  });
  it('لكل حقل في نموذج الرمز عنوان ظاهر', async () => {
    reply = { 'admin.sponsor-codes': { success: true, codes: [] }, 'admin.org-intake': { success: true, ready: true, cohorts: [], waiting: [], intake: null } };
    await render(<SponsorCodes org={org} canWrite />);
    await click(btn('رمز جديد'));
    expect([...host.querySelectorAll('.os-form .dy-field > span')].map((x) => x.textContent)).toEqual(['الرمز', 'الدفعة', 'عدد المستخدمين', 'ينتهي في', 'ملاحظة']);
    expect(field('ينتهي في').type).toBe('date');
  });
  it('رفض الإنشاء يُقال في النافذة وما كُتب باقٍ بعد إغلاقها، والنجاح يرسل الحقول كلها ويفرغها', async () => {
    reply = { 'admin.sponsor-codes': { success: true, codes: [] }, 'admin.org-intake': { success: true, ready: true, cohorts: [{ id: 'c1', name: 'الأولى' }, { id: 'ci', name: 'استقبال', is_intake: true }], waiting: [], intake: null },
      'admin.sponsor-code-create': { success: false, message: 'هذا الرمز مستعمل' } };
    await render(<SponsorCodes org={org} canWrite />);
    await click(btn('رمز جديد'));
    await type(field('الرمز'), 'abcd-1234'); await type(field('الدفعة'), 'c1'); await type(field('عدد المستخدمين'), '5'); await type(field('ينتهي في'), '2027-02-01'); await type(field('ملاحظة'), 'تجربة');
    const dlg = () => host.querySelector('.os-new');
    await click(btn('أنشئ الرمز', dlg()));
    expect(dlg().querySelector('[role="alert"]').textContent).toBe('لم يُنشأ الرمز: هذا الرمز مستعمل');
    await click(btn('إلغاء', dlg()));
    await click(btn('رمز جديد'));
    expect(field('الرمز').value).toBe('abcd-1234');
    reply['admin.sponsor-code-create'] = { success: true, code: { code: 'abcd-1234' } };
    await click(btn('أنشئ الرمز', dlg()));
    expect(of('admin.sponsor-code-create').at(-1).body ?? of('admin.sponsor-code-create').at(-1)).toMatchObject({ org_id: org.id, code: 'abcd-1234', cohort_id: 'c1', max_uses: '5', expires_at: '2027-02-01', note: 'تجربة' });
    expect(dlg()).toBeNull();
    await click(btn('رمز جديد'));
    expect(field('الرمز').value).toBe('');
  });
});
