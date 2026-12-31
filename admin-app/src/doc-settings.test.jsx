// @vitest-environment jsdom
// «إعداد الوثيقة» من المبادرات ونافذته، وما محرره في «المساعد الذكي» وحده (المرحلة 6)
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UIProvider } from './ui.jsx';

const calls = [];
let reply = {};
vi.mock('./leaders.js', async (orig) => ({
  ...(await orig()),
  L: vi.fn(async (action, body) => { calls.push([action, body]); const r = reply[action]; return (typeof r === 'function' ? r(body) : r) ?? { success: false, message: 'غير متوقع' }; }),
}));
const { default: DocSetup } = await import('./screens/DocSetup.jsx');
const { default: CapstoneSettings } = await import('./screens/CapstoneSettings.jsx');
const { default: AppSettings } = await import('./screens/AppSettings.jsx');
const { resetAiData } = await import('./ai-hub-data.js');
const { default: GuidanceAdmin } = await import('./screens/GuidanceAdmin.jsx');
const { BLOCKABLE_CHECKS, CAPSTONE_DEFAULTS, capstoneConfig, effectiveRubric, RUBRIC_LEVEL_NAMES_AR } = await import('../../supabase/functions/leaders-api/capstone.js');
const { DEFAULTS } = await import('../../supabase/functions/leaders-api/settings.js');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); localStorage.clear(); sessionStorage.clear(); calls.length = 0; reply = {}; window.history.replaceState(null, '', '#/leaders/capstones'); });
afterEach(() => { act(() => root.unmount()); host.remove(); });
const settle = async (n = 6) => { for (let i = 0; i < n; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 5)); }); };
const show = async (el) => { await act(async () => root.render(<UIProvider>{el}</UIProvider>)); await settle(); };
const btn = (t) => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === t);
const click = async (el) => { await act(async () => el.click()); await settle(); };
const settings = (c = {}) => ({ success: true, settings: capstoneConfig(c), custom: c, defaults: CAPSTONE_DEFAULTS, blockable: BLOCKABLE_CHECKS, rubric_base: effectiveRubric(null), rubric_limits: { min: 4, max: 6 },
  rubric_levels: RUBRIC_LEVEL_NAMES_AR, rubric_lock: null, weights_preview: null, grace_days: 30, preview: [{ level: 'advanced', minutes: { project: 1, program: 2, portfolio: 3 }, target: 2, over: true }], ai_gate: null });
const P = (id, x = {}) => ({ id, name: `برنامج ${id}`, archived_at: null, ...x });
const val = (id) => document.getElementById(`sd-h-${id}`).closest('summary').querySelector('.sd-val').textContent;

describe('«إعداد الوثيقة»', () => {
  it('برنامج واحد: تفتح نافذته مباشرة، ولا يُسأل «أي برنامج» ولو لحظة القراءة', async () => {
    let done; reply['admin.programs'] = () => new Promise((r) => { done = r; });
    reply['admin.capstone-settings'] = settings();
    await show(<DocSetup canWrite onClose={() => {}} />);
    expect(host.textContent).not.toContain('أي برنامج');
    expect(host.querySelectorAll('[role="dialog"]')).toHaveLength(1);
    await act(async () => done({ success: true, programs: [P('a'), P('b', { archived_at: '2026-01-01' })] })); await settle();
    expect(calls.filter(([a]) => a === 'admin.capstone-settings')).toEqual([['admin.capstone-settings', { program_id: 'a' }]]);
    expect(host.querySelector('.sd-head').textContent).toBe('وثيقة المبادرةبرنامج a');
  });
  it('أكثر من برنامج: يُختار، وما خُصّص يُقال بجوار اسمه', async () => {
    reply['admin.programs'] = { success: true, programs: [P('a'), P('b', { capstone_settings: { ready_min: 90 } })] };
    reply['admin.capstone-settings'] = settings();
    await show(<DocSetup canWrite onClose={() => {}} />);
    expect([...host.querySelectorAll('.ds-pick li')].map((x) => x.textContent)).toEqual(['برنامج aالإعداد الافتراضي', 'برنامج bإعداد مخصص']);
    await click(host.querySelectorAll('.ds-pick li button')[1]);
    expect(calls.filter(([a]) => a === 'admin.capstone-settings')).toEqual([['admin.capstone-settings', { program_id: 'b' }]]);
  });
  it('لا برنامج يُقال، والتعذّر يُعاد', async () => {
    reply['admin.programs'] = { success: false, message: 'انقطع' };
    await show(<DocSetup canWrite onClose={() => {}} />);
    expect(host.querySelector('.load-err').textContent).toContain('انقطع');
    reply['admin.programs'] = { success: true, programs: [] };
    await click(btn('حاول مرة أخرى'));
    expect(host.querySelector('[role="dialog"]').textContent).toContain('لا برنامج قائمًا');
  });
});

describe('نافذة «وثيقة المبادرة»', () => {
  it('كل الأقسام مطوية وقيمتها في سطرها، وما خُصّص يُقرأ بلا فتح', async () => {
    reply['admin.capstone-settings'] = settings({ ready_min: 90, max_revisions: 2, sponsor_required: true, withdraw_before_review: false, sla_reviewer_days: 10, blocking: [], initiative_types: [CAPSTONE_DEFAULTS.initiative_types[0]] });
    await show(<CapstoneSettings program={P('a')} canWrite onClose={() => {}} />);
    expect(host.querySelectorAll('details').length).toBeGreaterThanOrEqual(8);
    expect(host.querySelectorAll('details[open]')).toHaveLength(0);
    expect(val('send')).toBe('جاهزية 90٪، جولتا تحسين، الراعي مشترط');
    expect(val('edit')).toContain('لا سحب بعد الإرسال');
    expect(val('types')).toBe('نوع واحد');
    expect(val('block')).toBe('لا فحص مانع');
    expect(val('sla')).toMatch(/^المراجع /);
    expect(val('time')).toMatch(/^يتجاوز المستهدف: /);
    expect(host.querySelector('[data-testid="capstone-custom"]').textContent).toContain('يختلف عن الافتراض في: ');
  });
  it('القالب يكتب حقوله ويظهر أثره في السطر، ولا يُحفظ إلا بزر واحد', async () => {
    reply['admin.capstone-settings'] = settings();
    reply['admin.capstone-settings-save'] = { success: true };
    const onClose = vi.fn();
    await show(<CapstoneSettings program={P('a')} canWrite onClose={onClose} />);
    expect(host.querySelector('[data-testid="preset-basic"]').getAttribute('aria-pressed')).toBe('true');
    expect(btn('حفظ').disabled).toBe(true);
    await click(host.querySelector('[data-testid="preset-org"]'));
    expect([...host.querySelectorAll('[aria-pressed="true"]')].map((b) => b.dataset.testid)).toEqual(['preset-org']);
    expect(val('send')).toContain('الراعي مشترط، يؤيد الراعي بعد القبول، طلب تعديل فصول');
    expect(calls.some(([a]) => a.endsWith('-save'))).toBe(false);
    expect(host.querySelectorAll('.btn-sm.primary')).toHaveLength(1);
    await click(btn('حفظ'));
    expect(calls.at(-1)[1]).toMatchObject({ program_id: 'a', settings: { sponsor_required: true, sponsor_endorsement: true, change_requests: true } });
    expect(onClose).toHaveBeenCalledWith(true);
  });
  it('للقراءة: لا حفظ، والقوالب والحقول معطلة، والقيم مقروءة', async () => {
    reply['admin.capstone-settings'] = settings();
    await show(<CapstoneSettings program={P('a')} canWrite={false} onClose={() => {}} />);
    expect(btn('حفظ')).toBeUndefined();
    expect([...host.querySelectorAll('.sd-pre button')].every((b) => b.disabled)).toBe(true);
    expect(host.querySelector('fieldset.sd-fields').disabled).toBe(true);
    expect(val('score')).toBe('العتبة 60 من 100، المعيار الأصل');
  });
});

describe('ما محرره في «المساعد الذكي»', () => {
  const values = structuredClone(DEFAULTS);
  const rows = () => [...host.querySelectorAll('[data-type="homed"]')];
  it('الإعدادات العامة تعرض القيمة ورابطها، ومن لا تُفتح له الصفحة يرى القيمة بلا رابط يعيده إلى الرئيسية', async () => {
    reply['admin.settings'] = { success: true, ready: true, values: { ...values, guidance: { ...values.guidance, enabled: true, extra_rules: 'اختصر' } } };
    await show(<AppSettings canWrite isSuper focus="guidance" />);
    expect(rows().map((r) => r.dataset.setting)).toEqual(['guidance.enabled', 'guidance.extra_rules']);
    expect(rows()[0].querySelector('.sx-is').textContent).toBe('مفعّل');
    expect(rows()[1].textContent).toContain('«اختصر»');
    expect(rows().every((r) => !r.querySelector('input, textarea'))).toBe(true);
    await click(rows()[0].querySelector('button'));
    expect(window.location.hash).toBe('#/leaders/ai/guidance');
    act(() => root.unmount()); root = createRoot(host);
    await show(<AppSettings canWrite={false} isSuper={false} focus="guidance" />);
    expect(rows()).toHaveLength(2);
    expect(rows().flatMap((r) => [...r.querySelectorAll('button')])).toHaveLength(0);
    expect(rows()[1].textContent).toContain('«اختصر»');
  });
  const dash = (x) => ({ success: true, blockers: ['المفتاح متوقف'], settings: { enabled: false, cap_usd: 5, daily: 8, monthly: 30, retention_days: 90, extra_rules: '' }, gate: { eval_ok: false, pilots: 0, has_key: true }, today: { usd: 0 }, report: { windows: [], spend: [] }, breakdown: { days: 30, orgs: [], cohorts: [] }, model: 'm', ...x });
  it('المالك الذي ليس مديرًا عامًا يحرر المفتاح بمسار الإعدادات نفسه، والمدير العام بمسار المساعد، والقارئ لا', async () => {
    reply['admin.settings-save'] = { success: true }; reply['admin.guide-toggle'] = { success: true };
    for (const [can_write, canSet, want] of [[false, true, ['admin.settings-save', { group: 'guidance', values: { enabled: true } }]], [true, true, ['admin.guide-toggle', { on: true }]], [false, false, null]]) {
      reply['admin.guide-dashboard'] = dash({ can_write });
      resetAiData();
      await show(<GuidanceAdmin canSet={canSet} />);
      const sw = document.getElementById('gd-enable');
      expect(sw.disabled).toBe(!want);
      calls.length = 0;
      if (want) { await click(sw); expect(calls[0]).toEqual(want); }
      // إعادة القراءة بعد الحفظ تصل قبل مسح المخزن، فلا يرث الدور التالي ردها
      act(() => root.unmount()); root = createRoot(host); await settle();
    }
  });
});
