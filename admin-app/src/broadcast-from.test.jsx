// @vitest-environment jsdom
// «أرسل تنبيهًا» من مكانك: الدفعة والمجموعة والجهة والمحددون يصلون النموذج بلا اختيار ثانٍ، ومعهم طريق العودة. وبعد الإرسال
// يُعرف من قرأه في المنصة، ويُرسل لمن لم يقرأه، ويُنسخ نصه
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const net = vi.hoisted(() => ({ calls: [], reply: {} }));
vi.mock('./leaders.js', async (orig) => ({ ...(await orig()), L: vi.fn((a, b) => { net.calls.push([a, b]); const r = net.reply[a]; return Promise.resolve(typeof r === 'function' ? r(b) : r ?? { success: true }); }) }));
const { UIProvider, useUI } = await import('./ui.jsx');
const { useLeaveGuard } = await import('./leave-guard.js');
const { default: Broadcast } = await import('./screens/Broadcast.jsx');
const { GroupsPanel } = await import('./screens/Groups.jsx');
const { default: Orgs } = await import('./screens/Orgs.jsx');
const { clearSeed, keepIds, seedAudience, seedBroadcast, seeded, SEND_HREF } = await import('./broadcast-seed.js');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.CSS ||= { escape: String };
window.HTMLElement.prototype.scrollIntoView = () => {};
let host, root;
const flush = async () => { for (let i = 0; i < 8; i += 1) await act(async () => { await Promise.resolve(); }); };
const show = async (el) => { await act(async () => root.render(<UIProvider>{el}</UIProvider>)); await flush(); };
const press = async (el) => { await act(async () => { el.click(); }); await flush(); };
const type = async (el, v) => { await act(async () => { Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); }); await flush(); };
const btn = (t, at = document) => [...at.querySelectorAll('button')].find((b) => b.textContent === t);
const sent = (a) => net.calls.filter(([x]) => x === a).map(([, b]) => b);
const title = () => document.getElementById('bc-title');
const body = () => document.getElementById('bc-body');
const AIM = { kind: 'cohort', id: '11111111-1111-4111-8111-111111111111', label: 'سفراء الأثر', note: '24 مشاركًا في الدفعة الآن.' };
const BACK = { href: '#/leaders/programs/c1?view=follow', label: 'سفراء الأثر' };
const OLD = '22222222-2222-4222-8222-222222222222';
const item = (x = {}) => ({ id: OLD, title: 'تغيّر الموعد', body: 'الورشة الثلاثاء', target: 'capstone', channel: 'both', who: 'سفراء الأثر', sent_by: 'a@x.com', recipients: 24, reached: 24, read: 15, created_at: '2026-12-30T08:00:00Z', finished_at: '2026-12-30T08:01:00Z', delivery: {}, tally: { sent: 24, pending: 0 }, ...x });

beforeEach(() => {
  net.calls.length = 0;
  net.reply = {
    'admin.broadcast-options': { success: true, people: [{ id: '33333333-3333-4333-8333-333333333333', name: 'سارة' }], cohorts: [{ id: AIM.id, name: AIM.label }], groups: [], orgs: [] },
    'admin.broadcast-log': { success: true, ready: true, items: [item()] },
    'admin.broadcast-preview': { success: true, count: 9, names: ['سارة'], skipped: [], muted: 0, bounced: 0, mails: 9, later: 0, html: '' },
    'admin.broadcast-send': { success: true, count: 9 },
  };
  sessionStorage.clear(); localStorage.clear(); window.history.replaceState(null, '', '/#/'); clearSeed(); keepIds([]);
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); });

describe('النموذج ومستلموه محددون', () => {
  it('يقول إلى من، ولا يسأل «لمن؟»، ويُرسل إلى الدفعة نفسها، والعودة إلى الصفحة التي جاء منها', async () => {
    seedAudience(AIM, BACK);
    await show(<Broadcast canWrite />);
    expect(host.querySelector('.bc-aim').textContent).toContain('إلى سفراء الأثر');
    expect(host.querySelector('input[name="bc-kind"]')).toBeNull();
    expect(host.querySelector('.bc-back a').getAttribute('href')).toBe(BACK.href);
    await type(title(), 'موعد'); await type(body(), 'نص');
    await press(btn('عاين قبل الإرسال'));
    expect(sent('admin.broadcast-preview')[0].audience).toEqual({ kind: 'cohort', id: AIM.id, ids: [] });
    await press(btn('أرسل إلى 9'));
    expect(sent('admin.broadcast-send')[0].audience.id).toBe(AIM.id);
    // خرج التنبيه: النموذج يفرغ من مستلميه، وطريق العودة باقٍ
    expect(host.querySelector('.bc-aim')).toBeNull();
    expect(host.querySelector('.bc-back')).toBeTruthy();
    // ومن فتح النموذج لاحقًا من «البريد» لا يجد طريق عودة قديمًا
    await show(<i />); await show(<Broadcast canWrite />);
    expect(host.querySelector('.bc-back')).toBeNull();
  });
  it('«غيّر المستلمين» يفتح القائمة على الدفعة نفسها وينقل التركيز إليها', async () => {
    seedAudience(AIM, BACK);
    await show(<Broadcast canWrite />);
    await press(btn('غيّر المستلمين'));
    expect(document.getElementById('bc-who').value).toBe(AIM.id);
    expect(document.activeElement.id).toBe('bc-who');
  });
  it('الخروج والعودة قبل الإرسال: المستلمون والنص كما كانا، و«ابدأ من جديد» يمسح النص وحده', async () => {
    seedAudience(AIM, BACK);
    await show(<Broadcast canWrite />);
    await type(title(), 'موعد');
    await show(<i />); await show(<Broadcast canWrite />);
    expect([title().value, !!host.querySelector('.bc-aim')]).toEqual(['موعد', true]);
    await press(btn('ابدأ من جديد'));
    expect([title().value, !!host.querySelector('.bc-aim')]).toEqual(['', true]);
    await type(title(), 'م'); await type(body(), 'ن'); await press(btn('عاين قبل الإرسال'));
    expect(sent('admin.broadcast-preview')[0].audience.id).toBe(AIM.id);
  });
  it('الترتيب: لمن، ثم النص، ثم كيف يصل، وشرح القناة المختارة وحدها', async () => {
    await show(<Broadcast canWrite />);
    const form = host.querySelector('.bc-form').textContent;
    expect(form.indexOf('لمن؟')).toBeLessThan(form.indexOf('العنوان'));
    expect(form.indexOf('العنوان')).toBeLessThan(form.indexOf('كيف يصل؟'));
    expect(form).toContain('في مركز رسائله، ونسخة بالبريد.');
    expect(form).not.toContain('يراه حين يدخل');
  });
});

describe('بعد الإرسال', () => {
  const row = () => host.querySelector('.bc-row');
  it('عدد من قرأه، ولا سطر لما لا يُعرف ولا لما لم يكتمل', async () => {
    await show(<Broadcast canWrite />);
    expect(row().querySelector('.bc-read').textContent).toBe('مقروء في المنصة عند 15 من 24');
    for (const [x, t, again] of [[{ read: 24 }, 'مقروء في المنصة عند الكل', false], [{ read: 0 }, 'لم يُقرأ في المنصة بعد', true], [{ channel: 'email', read: undefined, reached: undefined }, undefined, false], [{ finished_at: null }, undefined, false]]) {
      net.reply['admin.broadcast-log'] = { success: true, ready: true, items: [item(x)] };
      await show(<i />); await show(<Broadcast canWrite />);
      expect(row().querySelector('.bc-read')?.textContent).toBe(t);
      expect(!!btn('أرسله لمن لم يقرأه')).toBe(again);
    }
  });
  it('«أرسله لمن لم يقرأه»: النص نفسه، والخادم وحده يعرفهم، والمعاينة لازمة', async () => {
    await show(<Broadcast canWrite />);
    await press(btn('أرسله لمن لم يقرأه'));
    expect(host.querySelector('.bc-aim').textContent).toContain('من لم يقرأ «تغيّر الموعد»');
    expect(host.querySelector('.bc-aim').textContent).toContain('9 أشخاص حتى الآن، وقد يكون بعضهم قرأه في بريده');
    expect([title().value, body().value]).toEqual(['تغيّر الموعد', 'الورشة الثلاثاء']);
    expect(sent('admin.broadcast-send')).toEqual([]);
    await press(btn('عاين قبل الإرسال'));
    expect(sent('admin.broadcast-preview')[0]).toMatchObject({ audience: { kind: 'people', ids: [], unread_of: OLD }, target: 'capstone' });
    // تغيير المستلمين يترك من لم يقرأ
    await press(btn('غيّر المستلمين')); await press(btn('عاين قبل الإرسال'));
    expect(sent('admin.broadcast-preview')).toHaveLength(1);
    expect(host.textContent).toContain('اختر شخصًا واحدًا على الأقل');
  });
  it('معاينة طُلبت ثم تغيّر النموذج: لا تُعرض، فلا يُرسل ما لم يُرَ', async () => {
    let answer;
    net.reply['admin.broadcast-preview'] = () => new Promise((ok) => { answer = ok; });
    seedAudience(AIM, BACK);
    await show(<Broadcast canWrite />);
    await type(title(), 'موعد'); await type(body(), 'نص');
    await press(btn('عاين قبل الإرسال'));
    expect(btn('أرسله لمن لم يقرأه').disabled).toBe(true);
    await press(btn('غيّر المستلمين')); await press(host.querySelector('input[name="bc-kind"]'));
    await act(async () => { answer({ success: true, count: 9, names: ['سارة'], skipped: [], muted: 0, bounced: 0, mails: 9, later: 0, html: '' }); }); await flush();
    expect(host.querySelector('[data-testid="bc-preview"]')).toBeNull();
    expect(btn('عاين قبل الإرسال').disabled).toBe(false);
  });
  it('المحددون من جدول: «ابدأ من جديد» يمسح النص ولا ينساهم', async () => {
    seedAudience(AIM, BACK); await show(<Broadcast canWrite />); await type(title(), 'موعد');
    await show(<i />); seedBroadcast(['33333333-3333-4333-8333-333333333333'], BACK); await show(<Broadcast canWrite />);
    await press(btn('ابدأ من جديد'));
    expect(title().value).toBe('');
    await type(title(), 'ع'); await type(body(), 'ن'); await press(btn('عاين قبل الإرسال'));
    expect(sent('admin.broadcast-preview')[0].audience).toEqual({ kind: 'people', id: '', ids: ['33333333-3333-4333-8333-333333333333'] });
  });
  it('النسخ لا يمحو ما كُتب إلا بسؤال، والمراقب لا يرى أزراره', async () => {
    await show(<Broadcast canWrite />);
    await type(title(), 'عنواني');
    await press(btn('انسخه إلى تنبيه جديد'));
    await press(btn('إلغاء', document.querySelector('[role="dialog"], [role="alertdialog"]')));
    expect(title().value).toBe('عنواني');
    await press(btn('انسخه إلى تنبيه جديد'));
    await press(btn('ضع نصه'));
    await act(async () => { await new Promise((ok) => { setTimeout(ok, 5); }); });
    expect(document.activeElement.className).toContain('bc-form');
    expect([title().value, body().value]).toEqual(['تغيّر الموعد', 'الورشة الثلاثاء']);
    await show(<i />); await show(<Broadcast canWrite={false} />);
    expect(row().querySelector('.bc-read')).toBeTruthy();
    expect([btn('انسخه إلى تنبيه جديد'), btn('أرسله لمن لم يقرأه')]).toEqual([undefined, undefined]);
  });
});

describe('المداخل', () => {
  const groups = { success: true, cohort: { stage_modes: {} }, group_advisor_ready: false, experts: [], members: [{ id: 'p1', name: 'أ', group_id: 'g1', levels: {} }], groups: [{ id: 'g1', name: 'المجموعة 1' }, { id: 'g2', name: 'المجموعة 2' }], stages: [{ key: 'ojt', title_ar: 'التوجيه', default_mode: 'groups' }] };
  it('المجموعة: لمن فيها أعضاء وحدها، ولا زر لمن لا يكتب', async () => {
    net.reply['admin.cohort-groups'] = groups;
    window.location.hash = '#/leaders/programs/c1?view=team';
    await show(<GroupsPanel cohort={{ id: 'c1', name: 'سفراء الأثر' }} />);
    expect(host.querySelector('[aria-label="أرسل تنبيهًا إلى المجموعة 2"]')).toBeNull();
    await press(host.querySelector('[aria-label="أرسل تنبيهًا إلى المجموعة 1"]'));
    expect(seeded()).toMatchObject({ aim: { kind: 'group', id: 'g1', label: 'المجموعة 1، سفراء الأثر' }, back: { href: '#/leaders/programs/c1?view=team' } });
    expect(window.location.hash).toBe(SEND_HREF);
    await show(<GroupsPanel key="ro" cohort={{ id: 'c1' }} canWrite={false} />);
    expect(host.querySelector('[aria-label^="أرسل تنبيهًا"]')).toBeNull();
  });
  it('نافذة المجموعات فوق صفحة فيها تعديل لم يُحفظ: سؤال الصفحة باقٍ، والعودة باسم لا يضلل', async () => {
    net.reply['admin.cohort-groups'] = groups;
    window.location.hash = '#/leaders/orgs/o1';
    await new Promise((ok) => { setTimeout(ok, 5); });
    const Page = () => { const { confirm } = useUI(); useLeaveGuard(true, confirm, 'في الرحلة'); return <GroupsPanel cohort={{ id: 'c1', name: 'سفراء الأثر' }} />; };
    await show(<Page />);
    await press(host.querySelector('[aria-label="أرسل تنبيهًا إلى المجموعة 1"]'));
    expect(seeded().back).toEqual({ href: '#/leaders/orgs/o1', label: 'حيث كنت' });
    await act(async () => { await new Promise((ok) => { setTimeout(ok, 20); }); }); await flush();
    expect(document.body.textContent).toContain('لديك تعديلات لم تُحفظ في الرحلة');
    await press(btn('مغادرة دون حفظ'));
  });
  it('الجهة: لأهلها كلهم من رأسها، وللمحددين الظاهرين من جدولهم', async () => {
    const org = { id: 'o1', name: 'مؤسسة سفراء', invite_code: 'abc', status: 'active' };
    const member = (id, full_name) => ({ id, full_name, email: `${id}@x.com`, status: 'approved', created_at: '2026-12-01' });
    net.reply['admin.org'] = { success: true, org, funnel: {}, by_track: {}, participants: [member('u1', 'نورة'), member('u2', 'هند')], sponsor: null };
    window.location.hash = '#/leaders/orgs/o1?tab=members';
    const el = (w) => <Orgs data={{ orgs: [org] }} orgId="o1" canWrite={w} onOpen={() => {}} onPerson={() => {}} reload={() => {}} />;
    await show(el(true));
    await press(btn('أرسل تنبيهًا'));
    expect(seeded().aim).toMatchObject({ kind: 'org', id: 'o1', label: 'مؤسسة سفراء', note: 'مشاركان في الجهة الآن.' });
    await press(host.querySelector('input[aria-label="تحديد هند"]'));
    await press(btn('أرسل تنبيهًا', host.querySelector('.og-bulk')));
    expect(seeded()).toMatchObject({ ids: ['u2'], aim: null });
    await show(<i />); await show(el(false));
    expect(btn('أرسل تنبيهًا')).toBeUndefined();
  });
});
