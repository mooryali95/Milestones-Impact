// لجنة التحكيم في لوحة الإدارة (التصور 2026-12-06، المرحلة الثانية): العرض لا يظهر إلا والدفعة المصفّاة لجنتها مفعّلة،
// وبنود الصندوق الخمسة معرّفة بتبويب قائم (فلا يتغير جدول العدّادات)، والكتلة في لوحة القرار لا تظهر بلا لجنة،
// ولا ترحيل ولا بذرة يفعّلان لجنة افتراضيًا
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CAP_VIEWS, PANEL_PRESET, panelInScope } from '../../supabase/functions/leaders-api/capstone-views.js';
import { INBOX_KINDS } from '../../supabase/functions/leaders-api/inbox.js';
import { PANEL_ITEM_STATES, PANEL_STATE_AR } from '../../supabase/functions/leaders-api/panel-admin.js';

const reply = { current: { success: true, panel: null } };
const calls = [];
vi.mock('./leaders.js', async (orig) => ({ ...(await orig()), date: (x) => String(x || ''), L: vi.fn((action, body) => { calls.push([action, body]); return Promise.resolve(reply.current); }) }));
vi.mock('./ui.jsx', async (orig) => ({ ...(await orig()), useUI: () => ({ toast: () => {}, confirm: () => Promise.resolve(true) }) }));
const { PanelBlock } = await import('./screens/DecisionPanel.jsx');
const { default: PanelBar } = await import('./screens/PanelBar.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); calls.length = 0; });
afterEach(() => { act(() => root.unmount()); host.remove(); });
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

describe('عرض اللجنة في قائمة المبادرات', () => {
  it('خارج شريط العروض، ويظهر بدفعة مصفّاة لجنتها مفعّلة وحدها', () => {
    expect(CAP_VIEWS.some((v) => v.key === PANEL_PRESET.key)).toBe(false);
    expect(PANEL_PRESET.states).toEqual(PANEL_ITEM_STATES);
    for (const k of PANEL_ITEM_STATES) expect(PANEL_STATE_AR[k]).toBeTruthy();
    expect(panelInScope('', { success: true, settings: { enabled: true } })).toBe(false);
    expect(panelInScope('c1', { success: true, settings: { enabled: false } })).toBe(false);
    expect(panelInScope('c1', { success: false })).toBe(false);
    expect(panelInScope('c1', { success: true, settings: { enabled: true } })).toBe(true);
  });
  it('الشريط لا يرسم شيئًا والدفعة بلا لجنة مفعّلة', async () => {
    reply.current = { success: true, settings: { enabled: false } };
    await act(async () => root.render(<PanelBar cohortId="c1" sel={{ all: false, ids: [] }} canWrite />));
    await flush();
    expect(host.querySelector('[data-testid="panel-bar"]')).toBeNull();
    reply.current = { success: true, settings: { enabled: true }, line: 'مفعّلة · 1/3 مقاعد', states: { late: 2 }, accepted: 1 };
    await act(async () => root.render(<PanelBar cohortId="c2" sel={{ all: false, ids: ['p1'] }} canWrite />));
    await flush();
    expect(host.querySelector('[data-testid="panel-bar"]').textContent).toContain('متأخر: 2');
    expect(host.querySelector('[data-testid="panel-bar-preview"]').textContent).toContain('المحددة (1)');
  });
  it('إلغاء إسناد المحددة: معاينة بالعدد ثم تطبيق، ولا زر بلا تحديد', async () => {
    reply.current = { success: true, settings: { enabled: true }, line: 'مفعّلة', states: {}, accepted: 2, open: 2, items: 1, released: 2 };
    await act(async () => root.render(<PanelBar cohortId="c3" sel={{ all: false, ids: ['p1'] }} canWrite />));
    await flush();
    calls.length = 0;
    await act(async () => host.querySelector('[data-testid="panel-bar-unassign"]').click());
    await flush(); await flush();
    expect(calls.filter((c) => c[0] === 'admin.panel-unassign').map((c) => c[1].dry_run)).toEqual([true, false]);
    expect(calls[0][1].participant_ids).toEqual(['p1']);
    await act(async () => root.render(<PanelBar cohortId="c4" sel={{ all: true }} canWrite />));
    await flush();
    expect(host.querySelector('[data-testid="panel-bar-unassign"]')).toBeNull();
  });
});

describe('كتلة اللجنة في لوحة القرار', () => {
  it('بلا لجنة على المبادرة: لا شيء', async () => {
    reply.current = { success: true, panel: null };
    await act(async () => root.render(<PanelBlock id="p1" canWrite />));
    await flush();
    expect(calls[0]).toEqual(['admin.panel-item', { participant_id: 'p1' }]);
    expect(host.innerHTML).toBe('');
  });
  it('المحكّمون بالإسناد والفتح والتسليم، والنتيجة بعددها وثقتها', async () => {
    reply.current = { success: true, panel: { state: 'provisional', enabled: true, pool: [], judges: [
      { id: 'a1', name: 'محكّم 1', status: 'submitted', assigned_at: 'd1', opened_at: 'd2', submitted_at: 'd3', score: 70 },
      { id: 'a2', name: 'محكّم 2', status: 'released', assigned_at: 'd1', opened_at: null },
    ], result: { score: 70, n: 1, n_assigned: 2, spread: 0, confidence: 'quorum', reason: 'deadline', published: false, provisional_until: 'd9' }, override: null } };
    await act(async () => root.render(<PanelBlock id="p1" canWrite />));
    await flush();
    const judges = [...host.querySelectorAll('[data-testid="dec-panel-judge"]')].map((x) => x.textContent);
    expect(judges[0]).toContain('سلّم d3');
    expect(host.querySelector('[data-testid="dec-panel-judge"] .pnl-n').textContent).toBe('70');
    expect(judges[1]).toContain('لم يُفتح');
    expect(judges[1]).toContain('أُعيد للمجمع');
    expect(host.querySelector('[data-testid="dec-panel-result"]').textContent).toContain('مؤقتة حتى d9');
    // T-04: الوسم الاستشاري على النتيجة، والسطر الذي يذكّر أن القرار في مراجعة الوثيقة
    expect(host.querySelector('[data-testid="dec-panel-advisory"]').textContent).toBe('استشارية');
    expect(host.querySelector('[data-testid="dec-panel-advisory-note"]').textContent).toContain('القرار في مراجعة الوثيقة');
  });
  it('التجاوز موسوم استشاريًّا كذلك (T-04)', async () => {
    reply.current = { success: true, panel: { state: 'closed', enabled: true, pool: [], judges: [],
      result: null, override: { score: 60, reason: 'سبب التجاوز' } } };
    await act(async () => root.render(<PanelBlock id="p1" canWrite={false} />));
    await flush();
    expect(host.querySelector('[data-testid="dec-panel-override"]').textContent).toContain('استشارية');
    expect(host.querySelector('[data-testid="dec-panel-advisory"]')).toBeNull();
    expect(host.querySelector('[data-testid="dec-panel-advisory-note"]')).not.toBeNull();
  });
  it('بند بلا إسناد: الإسناد اليدوي وحده، بلا إغلاق ولا تجاوز', async () => {
    reply.current = { success: true, panel: { unassigned: true, state: null, enabled: true, cohort_id: 'c1', judges: [], result: null, override: null, preview: null,
      pool: [{ id: 'e1', full_name: 'محكّم 1', advisor: false }] } };
    await act(async () => root.render(<PanelBlock id="p1" canWrite />));
    await flush();
    expect(host.textContent).toContain('لم يُسند إلى محكّم بعد');
    expect(host.querySelector('select[aria-label="أسند إلى محكّم"]')).not.toBeNull();
    expect(host.textContent).not.toContain('أغلق اللجنة');
    expect(host.querySelector('input[aria-label="درجة التجاوز"]')).toBeNull();
  });
});

describe('بنود الصندوق والبذرة', () => {
  it('خمسة أنواع للجنة على تبويب المبادرات القائم', () => {
    const keys = ['panel_volunteers_pending', 'panel_overdue', 'panel_stuck', 'panel_below_quorum', 'panel_no_summary'];
    for (const k of keys) expect(INBOX_KINDS[k]?.tab).toBe('capstones');
  });
  it('الترحيل لا يُدرج صف لجنة، والافتراضي مطفأة', () => {
    const sql = readFileSync(join(__dirname, '../../supabase/migrations/20261206100000_leaders_judging_panel.sql'), 'utf8');
    expect(sql).not.toMatch(/insert\s+into\s+leaders\.cohort_panels/i);
    expect(sql).toMatch(/enabled\s+boolean not null default false/);
  });
});
