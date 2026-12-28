// @vitest-environment jsdom
// جملة مساعد الموقع وفعلها لكل حال، ورسم الإنفاق بلا صفر كاذب، وأسماء ما يعود رمزًا، وجملة الإتاحة، ورسم الشاشتين بردود ناقصة
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { enableBlock } from './agent-admin.js';
import { accessSay, chartSay, convMeta, keyWord, localeAr, modelName, money, monthNums, pageAr, share, siteCause, siteSay, siteState, siteUsage, spendChart, spendDays, todaySay, withList } from './agent-view.js';
import { UIProvider } from './ui.jsx';

const calls = [];
let reply = {};
vi.mock('./leaders.js', async (orig) => ({
  ...(await orig()),
  L: vi.fn(async (action, body) => { calls.push([action, body]); const r = reply[action]; return (typeof r === 'function' ? r(body) : r) ?? { success: true }; }),
}));
const { default: Agent } = await import('./screens/Agent.jsx');
const { default: GuidanceAccess } = await import('./screens/GuidanceAccess.jsx');
const { resetAiData } = await import('./ai-hub-data.js');

const raw = (o = {}) => ({ success: true, ready: true, env_mode: 'allow', enabled: false, effective: false, enabled_at: '2026-12-24T09:00:00Z', model: 'claude-haiku-5-5', known_model: true, cap_cents: 100, total_cases: 60,
  key: { source: 'env', ok_at: '2026-12-26T09:00:00Z', env_present: true }, gate: { ok: false, reason: 'none' }, versions: {}, can_write: true, ...o });
const use = (o = {}) => siteUsage({ success: true, today: { day: '2026-12-27', spent_micros: 0, cap_micros: 1e6 }, series: [], conversations: 4, ...o });
const ok = { gate: { ok: true, run: null } };
const live = { enabled: true, effective: true, ...ok };
const sayOf = (o, u = use(), run) => siteSay(siteState(raw(o)), u, run);

describe('جملة الصدر: الحال وسببه، وفعل يزيل السبب الحالي وحده', () => {
  it.each([
    ['يعمل', live, 'مساعد الموقع يعمل ويرد الآن', null],
    ['مطفأ وجاهز', ok, 'مساعد الموقع مطفأ وجاهز للتشغيل', 'enable'],
    ['بلا تقييم', {}, 'مساعد الموقع مطفأ حتى ينجح تقييمه', 'eval'],
    ['رسب', { gate: { ok: false, reason: 'failed' } }, 'مساعد الموقع مطفأ، ورسب آخر تقييم له', 'eval'],
    ['تغيّر إعداده', { enabled: true }, 'مساعد الموقع متوقف حتى ينجح تقييمه', 'eval'],
    ['نجح إعداده الجديد', { enabled: true, ...ok }, 'مساعد الموقع متوقف حتى تشغّله من جديد', 'enable'],
    ['بلا مفتاح', { key: { source: null } }, 'مساعد الموقع مطفأ بلا مفتاح', 'key'],
    ['يعمل بلا مفتاح', { ...live, key: { source: null } }, 'مساعد الموقع مشغّل بلا مفتاح', 'key'],
    ['مفتاح مرفوض', { ...live, key: { source: 'env', error: 'http_401', error_at: '2026-12-26T10:00:00Z', ok_at: '2026-12-26T09:00:00Z' } }, 'مساعد الموقع مشغّل، ومفتاحه مرفوض', 'key'],
    ['الطوارئ', { ...live, env_mode: 'off', effective: false }, 'مفتاح الطوارئ يوقف مساعد الموقع', null],
    ['نموذج بلا سعر', { known_model: false }, 'مساعد الموقع مطفأ، ونموذجه بلا سعر', null],
    ['سقفه صفر', { ...live, cap_cents: 0 }, 'سقف مساعد الموقع صفر، فلا يجيب', null],
    ['حال ناقصة', { key: null }, 'لم تصل حال مساعد الموقع كاملة', null],
  ])('%s', (_, o, say, act) => { const r = sayOf(o); expect([r.say, r.act]).toEqual([say, act]); expect(!!r.label).toBe(!!act); });

  it('بلغ السقف: يقول ما يراه الزائر، والتقييم لا يُعرض حين لا يتسع له السقف', () => {
    const full = use({ today: { day: '2026-12-27', spent_micros: 1e6, cap_micros: 1e6 } });
    expect(sayOf(live, full)).toMatchObject({ say: 'بلغ مساعد الموقع سقف اليوم', act: null });
    expect(sayOf({}, full)).toMatchObject({ act: null, sub: 'لا يتسع سقف اليوم للتقييم، فيُشغَّل غدًا' });
  });
  it('سقف أقل من تكلفة التقييم: لا يُقال «غدًا»، فالغد لا يغيّره', () => {
    const tiny = use({ today: { day: '2026-12-27', spent_micros: 0, cap_micros: 5e4 } });
    expect(sayOf({ cap_cents: 5 }, tiny)).toMatchObject({ act: null, sub: 'السقف اليومي أقل من تكلفة التقييم، ويُضبط في الخادم' });
  });
  it('تعذّر آخر رد ثم وُضع مفتاح جديد: الصدر والمفتاح لا يقولان إنه تعذّر', () => {
    const key = { source: 'db', error: 'timeout', error_at: '2026-12-26T10:00:00Z', ok_at: '2026-12-26T09:00:00Z', last4: 'abcd' };
    expect(sayOf({ ...live, key })).toMatchObject({ say: 'مساعد الموقع مشغّل، وتعذّر آخر رد', act: null });
    const fresh = { ...key, set_at: '2026-12-26T11:00:00Z' };
    expect(sayOf({ ...live, key: fresh }).say).toBe('مساعد الموقع يعمل ويرد الآن');
    expect(keyWord(fresh).tone).not.toBe('warn');
  });
  it('مفتاح مرفوض سابقًا ونجح بعده استدعاء أو وُضع غيره: ليس مرفوضًا', () => {
    const old = { error: 'http_401', error_at: '2026-12-25T10:00:00Z' };
    expect(siteCause(siteState(raw({ ...live, key: { source: 'env', ...old, ok_at: '2026-12-26T09:00:00Z' } })))).toBe('live');
    expect(siteCause(siteState(raw({ ...live, key: { source: 'db', ...old, set_at: '2026-12-26T09:00:00Z' } })))).toBe('live');
  });
  it('التقييم الجاري: المتابعة لمن يجري عنده، والإكمال لما بدأه غيره', () => {
    expect(sayOf({}, use(), { done_cases: 24, total: 60, live: true })).toMatchObject({ act: 'watch', sub: '24 من 60 حالة' });
    expect(sayOf({}, use(), { done_cases: 24, total: 60, live: false }).act).toBe('resume');
    expect(sayOf(live, use(), { done_cases: 1, total: 60, live: true })).toMatchObject({ say: 'مساعد الموقع يعمل ويرد الآن', act: null });
  });
  it('التشغيل لا يُعرض فعلًا إلا حين لا يمنعه enableBlock', () => {
    const bits = [[{}, { known_model: false }], [{}, { env_mode: 'off' }], [{}, { key: { source: null } }], [{}, ok], [{}, { enabled: true }]];
    for (let n = 0; n < 32; n += 1) {
      const s = siteState(raw(Object.assign({}, ...bits.map((b, i) => b[(n >> i) & 1]))));
      if (siteSay(s, use()).act === 'enable') expect(enableBlock(s)).toBeNull();
      if (!s.enabled && enableBlock(s) === null) expect(siteSay(s, use()).act).toBe('enable');
    }
  });
});

describe('الإنفاق: الناقص ناقص، والصفر صفر', () => {
  it('ثلاثون خانة تنتهي باليوم، وما لم يصل بلا عمود', () => {
    const days = spendDays({ today: { day: '2026-12-27' }, series: [{ day: '2026-12-27', micros: 0 }, { day: '2026-12-26', micros: 5e5, eval_micros: 1e5 }, { day: '2026-12-25', micros: null }, { day: 'x', micros: 9 }, null] });
    expect(days).toHaveLength(30);
    const c = spendChart(days, 1e6);
    expect(c.bars.slice(-3).map((b) => b.h)).toEqual([null, 50, 0]);
    expect(c.bars.at(-2).eval).toBe(10);
    expect([c.capAt, c.missing, c.hasEval, c.total]).toEqual([100, 28, true, 5e5]);
    expect(chartSay(c, null, null)).toContain('28 يومًا لم يصل إنفاقها');
    expect(c.bars.at(-3).title).toContain('لم يصل');
  });
  it('فوق السقف: خط السقف ينزل عن القمة، وبلا سقف لا خط', () => {
    const days = spendDays({ series: [{ day: '2026-12-27', micros: 2e6 }] });
    expect(spendChart(days, 1e6).capAt).toBe(50);
    expect(spendChart(days, null).capAt).toBeNull();
    expect(spendChart(spendDays({}), 1e6)).toBeNull();
  });
  it('المبلغ دون السنت لا يصير صفرًا، والغائب ليس صفرًا', () => {
    expect([money(1300), money(30000), money(0), money(null), money('x')]).toEqual(['0.0013', '0.03', '0.00', null, null]);
    expect(use({ today: {} }).spent).toBeNull();
    expect(siteState(raw({ cap_cents: null })).cap_micros).toBeNull();
  });
  it('إنفاق اليوم من سقفه: السقف الصفر سقف لا غيابه', () => {
    expect([todaySay(42e4, 2e6), todaySay(0, 0), todaySay(0, null), todaySay(null, 1e6)]).toEqual(['اليوم 0.42 من 2.00 دولار، ضمن السقف', 'اليوم 0.00 دولار، والسقف صفر', 'اليوم 0.00 دولار، والسقف لم يصل', 'إنفاق اليوم لم يصل']);
  });
  it('أرقام الشهر: الغائب باسمه، وبلا محادثات لا نسبة ولا متوسط', () => {
    expect(monthNums(use({ conversations: 0, avg_cost_micros: 0, canned_share: 0 }))).toEqual({ none: true, nums: [], lost: [] });
    const m = monthNums(use({ handoffs: 2 }));
    expect([m.nums.map((x) => x.value), m.lost]).toEqual([[4, 2], ['نسبة الأجوبة الجاهزة', 'متوسط التكلفة']]);
  });
});

describe('الأسماء', () => {
  it('النموذج: مقروء إن عُرف، وإلا اسمه كما هو', () => {
    expect(['claude-haiku-5-5', 'claude-opus-4-5-20260101', 'claude-sonnet-5', 'other-model', ''].map(modelName)).toEqual(['Haiku 5.5', 'Opus 4.5', 'Sonnet 5', 'other-model', 'لم يصل اسمه']);
  });
  it('الصفحة واللغة والرسائل بلا رمز', () => {
    expect([pageAr('MI-HOME'), pageAr('X'), localeAr('ur')]).toEqual(['من الصفحة الرئيسية', 'من صفحة أخرى', 'بلغة أخرى']);
    expect(convMeta({ visitor_messages: 2, rating: 4 })).toBe('رسالتان، قُيّمت 4 من 5');
  });
  it('كل صفحة يقبلها المساعد لها اسم، والنسبة برمز واحد', () => {
    const src = readFileSync(resolve(process.cwd(), 'supabase/functions/agent-chat/handler.ts'), 'utf8');
    const pages = src.match(/const PAGES = [^;]*;/)[0].match(/MI-[A-Z]+/g);
    expect(pages.length).toBeGreaterThan(6);
    expect(pages.filter((p) => pageAr(p) === 'من صفحة أخرى')).toEqual([]);
    expect(share(0.889)).toBe('88.9%');
  });
  it('المفتاح بكلمة', () => {
    expect([keyWord(null), keyWord({}), keyWord({ source: 'env' }), keyWord({ source: 'env', ok_at: '2' })].map((x) => x.word)).toEqual(['لم يصل', 'غير موضوع', 'لم يُستعمل بعد', 'سليم']);
    expect(keyWord({ source: 'env', ok_at: '1', error_at: '2', error: 'timeout' }).tone).toBe('warn');
  });
  it('رد ناجح بلا قائمته نقص لا قائمة فارغة', () => {
    const norm = (r) => ({ success: !!r });
    expect(withList(norm, 'rows', 'ناقص')({ success: true })).toEqual({ success: false, message: 'ناقص' });
    expect(withList(norm, 'rows', 'ناقص')({ success: true, rows: [] })).toEqual({ success: true });
  });
});

describe('جملة الإتاحة', () => {
  const o = (n, on) => Array.from({ length: n }, (_, i) => ({ allowed: i < on, pilot: i < on }));
  it.each([
    [o(4, 1), o(3, 0), 'المساعد مسموح لجهة واحدة، ولا دفعة مفعّلة', 'pilot'],
    [o(4, 0), o(3, 1), 'المساعد مغلق لكل الجهات، ودفعة واحدة مفعّلة', 'org'],
    [o(4, 4), o(3, 2), 'المساعد مسموح للجهات كلها، ودفعتان مفعّلتان', null],
    [o(20, 11), o(12, 3), 'المساعد مسموح لـ11 جهة، و3 دفعات مفعّلة', null],
    [[], [], 'لا جهات بعد، ولا دفعات بعد', null],
    [null, o(1, 0), 'لا دفعة مفعّلة', 'pilot'],
    [null, null, 'لم تصل الجهات والدفعات', null],
  ])('%#', (a, b, say, act) => expect(accessSay(a, b)).toEqual({ say, act }));
});

describe('الشاشتان بردود ناقصة وفعل المفتاح', () => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  let host, root;
  beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); calls.length = 0; reply = {}; resetAiData(); window.history.replaceState(null, '', '#/leaders/ai/site'); });
  afterEach(() => { act(() => root.unmount()); host.remove(); });
  const settle = async () => { for (let i = 0; i < 6; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 5)); }); };
  const show = async (el) => { await act(async () => root.render(<UIProvider>{el}</UIProvider>)); await settle(); };
  const btn = (t) => [...document.querySelectorAll('button')].find((b) => b.textContent.trim().startsWith(t));
  const click = async (t) => { await act(async () => btn(t).click()); await settle(); };

  it('{success:true} وحده: لا كسر ولا رمز داخلي ولا صفر كاذب، في الشاشتين وفي كل لسان', async () => {
    await show(<Agent isSuper />);
    expect(host.textContent).toContain('لم يُطبَّق ترحيل 20261115230000 بعد');
    act(() => root.unmount()); root = createRoot(host); resetAiData();
    reply['admin.agent-state'] = { success: true, ready: true };
    await show(<Agent isSuper />);
    for (const t of ['المحادثات', 'التقييم', 'الإنفاق', 'المفتاح']) { await click(t); expect(host.textContent, t).not.toMatch(/undefined|NaN|\[object/); }
    act(() => root.unmount()); root = createRoot(host);
    await show(<GuidanceAccess />);
    expect(host.textContent).toContain('وصل الرد بلا جهات');
    expect(host.textContent).not.toMatch(/undefined|NaN/);
  });
  it('«ضع المفتاح» يفتح لسانه وينقل المؤشر إلى الحقل، ومن لا يكتب لا فعل له ولا حقل', async () => {
    reply['admin.agent-state'] = raw({ key: { source: null } });
    await show(<Agent isSuper />);
    await click('ضع المفتاح');
    expect(document.activeElement.id).toBe('ag-key-in');
    expect(window.location.hash).toBe('#/leaders/ai/site?view=key');
    act(() => root.unmount()); root = createRoot(host); resetAiData();
    await show(<Agent isSuper={false} />);
    expect(host.querySelector('.stg-go')).toBeNull();
    expect(host.querySelector('#ag-key-in')).toBeNull();
    expect(host.textContent).toContain('الكتابة للمدير الأعلى وحده');
  });
  it('التشغيل من الصدر يمر بالتأكيد نفسه، ولا يُرسل قبله', async () => {
    reply['admin.agent-state'] = raw(ok);
    await show(<Agent isSuper />);
    await click('شغّل المساعد');
    expect(document.body.textContent).toContain('تفعيل المساعد الآلي للزوار الآن؟ يظهر الزر في الموقع خلال دقيقة.');
    expect(calls.some(([a]) => a === 'admin.agent-enable')).toBe(false);
    await click('فعّل');
    expect(calls.find(([a]) => a === 'admin.agent-enable')?.[1]).toEqual({ enabled: true });
  });
  it('الأقدم وصولًا لا يغلب الأحدث: قراءتان متداخلتان تبقيان على حال الثانية', async () => {
    const wait = [];
    reply['admin.agent-state'] = raw(ok);
    await show(<Agent isSuper />);
    reply['admin.agent-enable'] = { success: true };
    reply['admin.agent-state'] = () => new Promise((r) => wait.push(r));
    for (let i = 0; i < 2; i += 1) { await click('شغّل المساعد'); await click('فعّل'); }
    expect(wait).toHaveLength(2);
    await act(async () => wait[1](raw(live))); await settle();
    expect(host.querySelector('.stg-line').textContent).toBe('مساعد الموقع يعمل ويرد الآن');
    await act(async () => wait[0](raw(ok))); await settle();
    expect(host.querySelector('.stg-line').textContent).toBe('مساعد الموقع يعمل ويرد الآن');
  });
  it('بعد «أوقف» يبدأ تقييم جديد فورًا، ولا ينتظر عودة آخر دفعة من السابق', async () => {
    const steps = [];
    let runs = 0;
    reply = { 'admin.agent-state': raw(), 'admin.agent-eval-runs': { success: true, runs: [] }, 'admin.agent-eval-cancel': { success: true },
      'admin.agent-eval-start': () => { runs += 1; return { success: true, run_id: `run-${runs}`, total: 60 }; },
      'admin.agent-eval-step': (b) => new Promise((r) => steps.push([b.run_id, r])) };
    await show(<Agent isSuper />);
    const start = async () => { await act(async () => host.querySelector('.stg-go').click()); await settle(); await act(async () => document.querySelector('[role="alertdialog"] .ok').click()); await settle(); };
    await start();
    await click('أوقف');
    expect(host.querySelector('[role="progressbar"]')).toBeNull();
    await start();
    expect(steps.map(([id]) => id)).toEqual(['run-1', 'run-2']);
    await act(async () => steps[0][1]({ success: true, run_id: 'run-1', done: false, status: 'running', done_cases: 6, total: 60 })); await settle();
    expect(host.querySelector('[role="progressbar"]')).not.toBeNull();
    expect(steps).toHaveLength(2);
  });
  it('الإتاحة: ما لم يُرحَّل ليس قائمة فارغة، وتعذر الصلاحية ليس «عرض فقط»، والعدد بجانب كل قائمة', async () => {
    reply = { 'admin.guide-orgs': { success: true, ready: false, orgs: [] }, 'admin.guide-pilots': { success: true, ready: false, cohorts: [] }, 'admin.guide-dashboard': { success: false } };
    await show(<GuidanceAccess />);
    expect(host.querySelector('.stg-line').textContent).toBe('إتاحة المساعد لم تُجهَّز بعد');
    expect(host.textContent).toContain('مفتاح الجهات لم يُرحَّل بعد');
    expect(host.textContent).toContain('تعذّرت قراءة صلاحيتك');
    expect(host.textContent).not.toContain('عرض فقط');
    act(() => root.unmount()); root = createRoot(host); resetAiData();
    reply = { 'admin.guide-orgs': { success: true, ready: true, orgs: [{ id: 'a', name: 'جهة أولى', allowed: true }, { id: 'b', name: 'جهة ثانية', allowed: false }] }, 'admin.guide-pilots': { success: true, ready: true, cohorts: [{ id: 'c', name: 'دفعة', pilot: false }] }, 'admin.guide-dashboard': { success: true, can_write: false, blockers: [] } };
    await show(<GuidanceAccess />);
    expect(host.textContent).toContain('مسموح 1 من 2');
    expect(host.textContent).toContain('مفعّل 0 من 1');
    expect(host.textContent).toContain('عرض فقط.');
    expect([...host.querySelectorAll('[role="switch"]')].every((b) => b.disabled || b.getAttribute('aria-disabled') === 'true')).toBe(true);
  });
});
