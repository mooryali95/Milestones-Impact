// @vitest-environment jsdom
// صدق شاشات البريد وصحة المنصة والإعدادات: لا يُقال «يعمل» عما لم يُقرأ، ووقت آخر حالة تسليم يبقى مع المرتد،
// والتراجع في الإعدادات يعيد كل ما أُرسل في الحفظ نفسه
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanGroup, DEFAULTS, SETTINGS } from '../../supabase/functions/leaders-api/settings.js';

const srv = vi.hoisted(() => ({ calls: [], reply: () => ({ success: true }) }));
vi.mock('./leaders.js', async (orig) => ({ ...(await orig()), L: vi.fn((action, b) => { srv.calls.push({ action, ...b }); return Promise.resolve(srv.reply(action, b)); }) }));
vi.mock('./ui.jsx', async (orig) => ({ ...(await orig()), useUI: () => ({ toast: () => {}, confirm: () => Promise.resolve(true), prompt: () => Promise.resolve('') }), useCopy: () => () => {} }));

const { default: AppSettings } = await import('./screens/AppSettings.jsx');
const { default: MailCenter } = await import('./screens/MailCenter.jsx');
const { MailHead } = await import('./screens/MailStage.jsx');
const { default: PlatformHealth, healthSay } = await import('./screens/PlatformHealth.jsx');
const { resetOpsWatch } = await import('./ops-watch.js');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
beforeEach(() => { srv.calls = []; resetOpsWatch(); host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); resetOpsWatch(); });
const settle = async () => { for (let i = 0; i < 6; i += 1) await act(async () => {}); };
const show = async (el) => { await act(async () => { root.render(el); }); await settle(); };

const budget = (over = {}) => ({ cap: 80, sent: 46, remaining: 34, codes: 6, nonCode: 40, nonCodeLimit: 40, state: 'ok', ...over });
const mail = (over = {}) => ({
  success: true, counter_ok: true, budget: budget(), budget_ar: '', next_free_at: null, by_kind: {}, by_source: {}, blocked_24h: 0, failed_24h: 0, series: [], queue: [], lost: [],
  provider: { readable: true, reason: null, domains: [], quota: {}, usage: null }, delivery: { hook: true, last_at: '2026-12-24T09:00:00Z', events: [] }, bounced: { ready: true, items: [] }, alert_channel: true, ...over,
});

describe('مشهد البريد: «يعمل» بحكم مقروء وحده', () => {
  const say = (over, verdict) => { const t = document.createElement('div'); t.innerHTML = renderToStaticMarkup(<MailHead d={mail(over)} verdict={verdict} canWrite tab="status" onView={() => {}} />); return t.querySelector('h2').textContent; };
  const ok = { level: 'green', issues: [] };
  it('بحكم مقروء يُقال، وبلا حكم يُقال المتبقي وحده', () => {
    expect(say({}, ok)).toBe('البريد يعمل، وبقيت 34 رسالة لليوم');
    expect(say({ budget: budget({ state: 'share' }) }, ok)).toBe('البريد يعمل، وبقيت 34 رسالة لرموز الدخول');
    expect(say({}, null)).toBe('بقيت 34 رسالة لليوم');
    expect(say({ budget: budget({ remaining: 1 }) }, null)).toBe('بقيت رسالة واحدة لليوم');
    expect(say({ budget: budget({ remaining: 2 }) }, ok)).toBe('البريد يعمل، وبقيت رسالتان لليوم');
    expect(say({ budget: budget({ remaining: 5, state: 'share' }) }, null)).toBe('بقيت 5 رسائل لرموز الدخول');
  });
  it('عداد غير مقروء: لا «يعمل» ولا متبقٍّ، والتوقف والسقف يسبقانه', () => {
    expect(say({ counter_ok: false }, ok)).toBe('عداد البريد غير مقروء الآن');
    expect(say({ counter_ok: false, budget: budget({ remaining: 0, state: 'full' }) }, ok)).toBe('بلغ البريد سقف اليوم');
    expect(say({ counter_ok: false }, { level: 'red', issues: [{ level: 'red', key: 'mail_key' }] })).toBe('البريد متوقف الآن');
  });
  it('المراقب، ومن تعذّرت عليه قراءة الصحة: لا «البريد يعمل» في الصفحة', async () => {
    srv.reply = (a) => (a === 'admin.mail-center' ? mail() : { success: false, message: 'تعذّر' });
    for (const canWrite of [false, true]) {
      await show(<MailCenter key={String(canWrite)} canWrite={canWrite} view="lost" />);
      expect(host.querySelector('h2').textContent).toBe('بقيت 34 رسالة لليوم');
    }
  });
});

describe('العناوين المرتدة: وقت آخر حالة وصلت', () => {
  const bounced = { ready: true, items: [{ id: 41, at: '2026-12-24T08:00:00Z', delivery: 'bounced', subject: 'خطوتك التالية', to_domain: 'x.com', who: null }] };
  const box = async (over) => { srv.reply = (a) => (a === 'admin.mail-center' ? mail({ bounced, ...over }) : { success: true }); await show(<MailCenter canWrite view="lost" />); return host.querySelector('[data-section="bounced"]').textContent; };
  it('يبقى ظاهرًا مع وجود عنوان مرتد', async () => {
    const t = await box();
    expect(t).toContain('x.com');
    expect(t).toContain('آخر حالة وصلت');
  });
  it('لا يُقال حين لا تُقرأ حالة التسليم', async () => {
    expect(await box({ delivery: { hook: false, last_at: '2026-12-24T09:00:00Z', events: [] }, provider: { ...mail().provider, readable: false } })).not.toContain('آخر حالة وصلت');
  });
});

describe('جملة صحة المنصة', () => {
  const bad = { key: 'ops-red', level: 'bad', where: 'البريد' };
  it('«كل شيء يعمل عدا» حين قُرئ كل ما سواه وسلم وحده', () => {
    expect(healthSay({ rows: [bad], level: 'bad', unread: false })).toBe('كل شيء يعمل عدا البريد');
    expect(healthSay({ rows: [{ key: 'ph-undelivered', level: 'bad', where: 'صحة المنصة' }], level: 'bad', unread: false })).toBe('تنبيهات لم تصلك');
    expect(healthSay({ rows: [bad, { key: 'system-unread', level: 'warn' }], level: 'bad', unread: true })).toBe('عطل في البريد');
    expect(healthSay({ rows: [bad, { key: 'system', level: 'warn' }], level: 'bad', unread: false })).toBe('عطل في البريد');
    expect(healthSay({ rows: [bad], level: 'bad', unread: true })).toBe('عطل في البريد');
    expect(healthSay({ rows: [bad], level: 'bad', unread: false, checking: true })).toBe('عطل في البريد');
  });
  it('في الصفحة: عطل واحد والجهات لم تصل بعد لا يُقال معه إن ما سواه يعمل', async () => {
    const ph = { success: true, level: 'bad', checks: [{ key: 'cron', label: 'المهمة الساعية', level: 'bad', line: 'متوقفة' }] };
    srv.reply = (a) => (a === 'admin.platform-health' ? ph
      : a === 'admin.health' ? { success: true, readiness: [], pending_migrations: [], migrations_ledger: true, missing_secrets: [], mail: { today: 3, cap: 80 } }
        : a === 'admin.ops-health' ? { success: true, mail: { key: true, cap: 80, sent: 3, queue: { waiting: 0 } }, slack: { configured: true, missing: [] }, alerts: { email: true } } : { success: true });
    await show(<PlatformHealth canWrite orgsLoaded={false} />);
    expect(host.querySelector('h2').textContent).toBe('عطل في المهمة الساعية');
    await show(<PlatformHealth canWrite orgsLoaded />);
    expect(host.querySelector('h2').textContent).toBe('كل شيء يعمل عدا المهمة الساعية');
  });
  it('تنبيهات لم تصل: زر لمكان الإصلاح لمن يفتحه، ونص الخطوة حين لا شاشة لها، ولا «كل شيء يعمل» حين لم تُقرأ', async () => {
    const at = '2026-12-28T08:00:00Z';
    const row = (kind, screen) => ({ kind, title: kind, since: at, at, critical: false, screen, button: 'افتح', fix: `خطوة ${kind}` });
    let undelivered = [row('mail_failed', '#/leaders/mailcenter'), row('agent_eval_stale', '#/leaders/ai/site'), row('internal', '#/leaders/health')];
    srv.reply = (a) => (a === 'admin.platform-health' ? { success: true, level: 'ok', checks: [], undelivered }
      : a === 'admin.health' ? { success: true, readiness: [], pending_migrations: [], migrations_ledger: true, missing_secrets: [], mail: { today: 3, cap: 80 } }
        : a === 'admin.ops-health' ? { success: true, mail: { key: true, cap: 80, sent: 3, queue: { waiting: 0 } }, slack: { configured: true, missing: [] }, alerts: { email: true } } : { success: true });
    const list = () => [...host.querySelectorAll('[data-testid="ph-undelivered"] li')].map((li) => li.querySelector('a')?.getAttribute('href') || li.querySelector('.hx-remedy').textContent);
    await show(<PlatformHealth canWrite orgsLoaded isOwner />);
    expect(list()).toEqual(['#/leaders/mailcenter', '#/leaders/ai/site', 'خطوة internal']);
    await show(<PlatformHealth canWrite orgsLoaded />);
    expect(list()[1]).toBe('يصلحه المدير العام');
    undelivered = null;
    await show(<PlatformHealth key="again" canWrite orgsLoaded isOwner />);
    expect(host.querySelector('h2').textContent).toBe('المنصة تعمل، وبعض فحوصها لم يُقرأ');
  });
});

describe('الإعدادات: التراجع يعيد كل ما أُرسل في الحفظ', () => {
  const type = async (el, v) => {
    await act(async () => { el.focus(); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); });
    await act(async () => { el.blur(); });
    await settle();
  };
  const undo = async () => { const b = host.querySelector('[data-group="guidance"] button[aria-label^="تراجع عن تعديل"]'); await act(async () => { b.click(); }); await settle(); };
  const field = (k) => host.querySelector(`#sx-guidance-${k}`);
  const saves = () => srv.calls.filter((c) => c.action === 'admin.settings-save').map((c) => c.values);
  let values;
  beforeEach(async () => {
    values = { ...DEFAULTS, guidance: { ...DEFAULTS.guidance, monthly_questions: 30, daily_questions: 8 } };
    const all = () => ({ success: true, schema: SETTINGS, defaults: DEFAULTS, values, ready: true, updated: {} });
    srv.reply = (a, b) => {
      if (a !== 'admin.settings-save') return all();
      const c = cleanGroup(b.group, b.values, values[b.group]);
      if (!c.ok) return { success: false, message: 'مرفوض', errors: c.errors };
      values = { ...values, [b.group]: c.value };
      return all();
    };
    await show(<AppSettings canWrite isSuper focus="guidance" />);
  });
  it('حقلان تربطهما قاعدة حُفظا معًا: يعودان معًا', async () => {
    await type(field('daily_questions'), '35');
    expect(saves()).toEqual([]);   // رفضته القاعدة، فبقي مكتوبًا
    await type(field('monthly_questions'), '80');
    expect(saves()).toEqual([{ monthly_questions: 80, daily_questions: 35 }]);
    await undo();
    expect(saves()[1]).toEqual({ monthly_questions: 30, daily_questions: 8 });
    expect([field('monthly_questions').value, field('daily_questions').value]).toEqual(['30', '8']);
    expect(host.querySelector('[data-group="guidance"] [role="alert"]')).toBeNull();
  });
  it('حقل واحد: يعود وحده، ولا يمس ما يُكتب في غيره', async () => {
    await type(field('monthly_questions'), '50');
    await type(field('daily_questions'), '60');   // مرفوض، باقٍ مكتوبًا
    await undo();
    expect(saves()).toEqual([{ monthly_questions: 50 }, { monthly_questions: 30 }]);
    expect(field('daily_questions').value).toBe('60');
  });
});
