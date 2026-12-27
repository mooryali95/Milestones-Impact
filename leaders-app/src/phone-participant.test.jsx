// تجربة المشارك على الهاتف (تدقيق 2026-12-18، الخيار ب): الحمايات من الردود المنقوصة، والتاريخ بأرقام لاتينية،
// وشارة غير المقروء، والتأخر عن موعد إعادة التقديم، وقاعدة الطبقة اللاصقة الواحدة
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./api.js', async (orig) => ({ ...(await orig()), call: vi.fn(async () => ({ success: true })) }));
const { call } = await import('./api.js');
const { default: Tracking } = await import('./screens/Tracking.jsx');
const { default: MessageCenter, withDefaults } = await import('./screens/MessageCenter.jsx');
const { fmtDate, isPastDay, PHONE_UI, RESUBMIT_OVERDUE, TRACKING_EMPTY, SECTION_SHORT_AR } = await import('./labels.js');
const { unreadBadge } = await import('./TopBar.jsx');
const { bottomRoom, consultEntry } = await import('./layers.js');
const { AwaitingApproval, SponsorshipPending } = await import('./screens/Paywall.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let root, host;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; });
const mount = async (ui) => { host = document.createElement('div'); document.body.append(host); root = createRoot(host); await act(async () => root.render(ui)); return host; };
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('الحمايات من الرد المنقوص', () => {
  it('المتابعة بلا tracking: حالة فارغة لا انهيار', async () => {
    call.mockImplementation(async (a) => (a === 'tracking.get' ? { success: true } : { success: true }));
    const h = await mount(<Tracking owner="p1" />);
    await act(async () => {});
    expect(h.querySelector('[data-testid="tracking-empty"]')?.textContent).toContain(TRACKING_EMPTY.body);
  });
  it('مركز الرسائل بلا قوائم التفضيلات: يُعرض ولا يسقط', async () => {
    const c = vi.fn(async () => ({ success: true, unread: 0 }));
    const h = await mount(<MessageCenter call={c} actions={{ list: 'me.messages', read: 'me.messages-read', prefs: 'me.mail-prefs' }} />);
    expect(h.textContent.length).toBeGreaterThan(0);
    expect(withDefaults({ success: true })).toMatchObject({ items: [], muted: [], categories: [], unread: 0 });
    expect(withDefaults({ delivery: { mode: 'x' } }).delivery).toMatchObject({ modes: [], digests: [] });
  });
  it('خادم المحاكاة بشكل الخادم: sessions.list بـsessions، وme.messages وtracking.get كاملان', async () => {
    const { createMockServer } = await import('../../shared/video/mock-server.js');
    const { reply } = createMockServer();
    expect(Array.isArray(reply({ action: 'sessions.list' }).sessions)).toBe(true);
    expect(reply({ action: 'me.messages' })).toMatchObject({ items: [], muted: [], categories: expect.any(Array) });
    expect(reply({ action: 'tracking.get' }).tracking.summary.due).toBeTruthy();
  });
});

describe('التاريخ بأرقام لاتينية', () => {
  it('fmtDate بلا أرقام هندية، والفارغ والخطأ نص فارغ', () => {
    const s = fmtDate('2026-12-21T09:00:00Z');
    expect(s).toMatch(/21/);
    expect(s).not.toMatch(/[٠-٩]/);
    expect(fmtDate(null)).toBe('');
    expect(fmtDate('x')).toBe('');
  });
  it('لا ar-SA بلا nu-latn في شاشات المشارك', () => {
    for (const p of ['./screens/Paywall.jsx', './ChapterThread.jsx', './screens/Journey.jsx', './screens/Models.jsx']) expect(read(p), p).not.toMatch(/toLocaleDateString\('ar(-SA-u-ca-gregory)?'/);
  });
  it('انتظار الاعتماد بأرقام لاتينية ومخرجان ظاهران', () => {
    const html = renderToStaticMarkup(<AwaitingApproval me={{ baseline_submitted_at: '2026-12-15T09:00:00Z', profile: {} }} onProfile={() => {}} onMessages={() => {}} />);
    expect(html).not.toMatch(/[٠-٩]/);
    expect(html).toContain('data-testid="wait-links"');
    for (const t of [PHONE_UI.profile, PHONE_UI.messages]) expect(html).toContain(t);
    expect(renderToStaticMarkup(<SponsorshipPending onProfile={() => {}} onMessages={() => {}} />)).toContain('data-testid="wait-links"');
    expect(renderToStaticMarkup(<SponsorshipPending />)).not.toContain('wait-links');
    // أوقفه امتلاء المقاعد قبل قياسه: لا يُقال إن قياسه أُنجز
    expect(renderToStaticMarkup(<SponsorshipPending />)).toContain('أنجزت 2 من 4');
    expect(renderToStaticMarkup(<SponsorshipPending />)).not.toContain('قياسك');
    expect(renderToStaticMarkup(<SponsorshipPending assessed />)).toContain('أنجزت 3 من 4');
  });
  it('أقسام القياس بأسماء عربية قصيرة', () => {
    expect(Object.values(SECTION_SHORT_AR).every((t) => /^[\u0600-\u06FF ]+$/.test(t))).toBe(true);
    expect(read('./screens/Assessment.jsx')).not.toMatch(/lang="en">\{d\.short\}/);
  });
});

describe('شارة غير المقروء', () => {
  it('العدد حتى 99 ثم 99+، ووصف الزر يذكر العدد', () => {
    expect(unreadBadge(3)).toBe('3');
    expect(unreadBadge(150)).toBe('99+');
    expect(PHONE_UI.unread(3)).toBe('قائمة الحساب: 3 رسائل غير مقروءة');
    expect(PHONE_UI.unread(1)).toContain('رسالة غير مقروءة');
  });
  it('التطبيق يمرر العدد إلى الترويسة', () => expect(read('./App.jsx')).toMatch(/unread=\{me \? unread : 0\}/));
});

describe('التأخر عن موعد إعادة التقديم', () => {
  const today = new Date('2026-12-18T10:00:00');
  it('isPastDay: قبل اليوم وحده', () => {
    expect(isPastDay('2026-12-01', today)).toBe(true);
    expect(isPastDay('2026-12-18', today)).toBe(false);
    expect(isPastDay('2026-12-30', today)).toBe(false);
    expect(isPastDay(null, today)).toBe(false);
  });
  it('سطر التأخر ومسار طلب التمديد في صفحة الوثيقة', () => {
    expect(RESUBMIT_OVERDUE.line('1 ديسمبر')).toContain('انقضى');
    const c = read('./screens/Capstone.jsx');
    expect(c).toMatch(/data-testid="resubmit-overdue"/);
    expect(c).toMatch(/data-act="extend" href=\{extendHref\}/);
  });
});

describe('طبقة لاصقة واحدة', () => {
  it('الاستشارة داخل الشريط حين يظهر على الهاتف، والحبة في غيره', () => {
    expect(consultEntry({ phone: true, nextBar: true })).toBe('bar');
    expect(consultEntry({ phone: true, spTop: true })).toBe('bar');
    expect(consultEntry({ phone: true })).toBe('fab');
    expect(consultEntry({ phone: false, nextBar: true })).toBe('fab');
    expect(consultEntry({ phone: true, consult: false })).toBe('none');
  });
  it('حشوة التمرير من المتغيرات نفسها، بلا حبة مع الشريط', () => {
    expect(bottomRoom({ tabbar: 74, bar: 76, fab: 66 })).toBe(166);
    expect(bottomRoom({ tabbar: 74, fab: 66 })).toBe(156);
  });
  it('CSS: الحبة تختفي مع الشريط، وارتفاع شريط التنقل متغير واحد', () => {
    const css = read('./styles.css');
    expect(css).toMatch(/html:has\(main \.next-bar \.nb-consult, main \.sp-top \.sp-consult\) \.cs-fab \{ display: none; \}/);
    expect(css).toMatch(/--tabbar-h: calc\(var\(--tabbar-core\) \+ max\(6px, env\(safe-area-inset-bottom\)\)\)/);
    expect(css).toMatch(/height: var\(--tabbar-h\)/);
  });
});
