// وثيقة المبادرة عند انتهاء الدفعة (قرار المالك 2026-11-29): المرسلة معلّقة، والمعادة بمهلة، وغير المرسلة صفر
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { dayPlus, capstoneEndState, capstoneGraceUntil, computeFinal, FINAL_DEFAULTS, finalComponents, finalConfig } from '../../supabase/functions/leaders-api/final.js';

const api = (f) => readFileSync(join(__dirname, '../../supabase/functions/leaders-api', f), 'utf8');
const ENDS = '2026-12-01';
const src = (capstone) => finalComponents({ continuous: { index: 80, components: [] }, milestones: { total: 4, done: 4 }, capstone, post: { pct: 80, test_post: 70 } });
const at = (today, extra = {}) => ({ ended: today > ENDS, ends: ENDS, today, ...extra });
const project = (r) => r.components.find((x) => x.key === 'project');

describe('حالة الوثيقة بعد نهاية الدفعة', () => {
  it('الافتراضي 14 يومًا في مصدر واحد، ويُقرأ من إعداد البرنامج', () => {
    expect(FINAL_DEFAULTS.capstone_grace_days).toBe(14);
    expect(finalConfig({}).capstone_grace_days).toBe(14);
    expect(finalConfig({ capstone_grace_days: 7 }).capstone_grace_days).toBe(7);
    expect(finalConfig({ capstone_grace_days: 'x' }).capstone_grace_days).toBe(14);
    expect(capstoneGraceUntil(ENDS)).toBe('2026-12-15');
    expect(capstoneGraceUntil(ENDS, { capstone_grace_days: 3 })).toBe('2026-12-04');
    expect(dayPlus('2026-12-31', 1)).toBe('2027-01-01');
  });
  it('قبل النهاية ويوم النهاية: مفتوحة لكل الحالات', () => {
    for (const today of ['2026-11-30', ENDS]) for (const s of [null, 'draft', 'submitted', 'returned', 'approved']) {
      expect(capstoneEndState(s, { ends: ENDS, today }).state).toBe('open');
    }
    expect(capstoneEndState('returned', { ends: null, today: '2030-01-01' }).state).toBe('open');
  });
  it('بعد النهاية: المرسلة معلّقة أبدًا، وغير المرسلة صفر، والمقبولة محسوبة', () => {
    expect(capstoneEndState('submitted', { ends: ENDS, today: '2027-06-01' })).toEqual({ state: 'review', until: null });
    expect(capstoneEndState('draft', { ends: ENDS, today: '2026-12-02' }).state).toBe('zero');
    expect(capstoneEndState(null, { ends: ENDS, today: '2026-12-02' }).state).toBe('zero');
    expect(capstoneEndState('accepted', { ends: ENDS, today: '2026-12-02' }).state).toBe('scored');
  });
  it('المعادة: داخل المهلة حتى آخر يوم، ثم صفر، والمهلة من الإعداد', () => {
    expect(capstoneEndState('returned', { ends: ENDS, today: '2026-12-02' })).toEqual({ state: 'grace', until: '2026-12-15' });
    expect(capstoneEndState('returned', { ends: ENDS, today: '2026-12-15' }).state).toBe('grace');
    expect(capstoneEndState('returned', { ends: ENDS, today: '2026-12-16' }).state).toBe('zero');
    const c = { capstone_grace_days: 3 };
    expect(capstoneEndState('returned', { ends: ENDS, today: '2026-12-04', config: c }).state).toBe('grace');
    expect(capstoneEndState('returned', { ends: ENDS, today: '2026-12-05', config: c }).state).toBe('zero');
    expect(capstoneEndState('returned', { ends: ENDS, today: '2026-12-02', config: { capstone_grace_days: 0 } }).state).toBe('zero');
  });
});

describe('النتيجة الختامية بحالة الوثيقة', () => {
  it('قبل النهاية: المعلّقة تغيب ولا تُصفَّر ولا تعلّق القرار (كما كان)', () => {
    const r = computeFinal(src({ status: 'submitted' }), {}, {}, at(ENDS));
    expect(r).toMatchObject({ ended: false, project_pending: null, zeroed: [] });
    expect(project(r).value).toBeNull();
  });
  it('مرسلة بعد النهاية: معلّقة بلا صفر ولا قرار مقترح', () => {
    const r = computeFinal(src({ status: 'submitted' }), {}, {}, at('2027-03-01'));
    expect(r.zeroed).toEqual([]);
    expect(r.project_pending).toMatchObject({ state: 'review', until: null });
    expect(r.suggested).toBeNull();
    expect(project(r)).toMatchObject({ value: null, zeroed: false });
  });
  it('معادة داخل المهلة: معلّقة بتاريخها، وبعدها صفر معلن', () => {
    const inGrace = computeFinal(src({ status: 'returned' }), {}, {}, at('2026-12-15'));
    expect(inGrace.project_pending).toMatchObject({ state: 'grace', until: '2026-12-15' });
    expect(inGrace.suggested).toBeNull();
    const after = computeFinal(src({ status: 'returned' }), {}, {}, at('2026-12-16'));
    expect(after.project_pending).toBeNull();
    expect(after.zeroed).toEqual(['المشروع (وثيقة المبادرة بمعيارها)']);
    expect(project(after).reason).toMatch(/انقضت مهلة/);
    expect(after.suggested).not.toBeNull();
  });
  it('تغير المهلة من الإعداد يغير الحساب', () => {
    const cfg = { capstone_grace_days: 30 };
    expect(computeFinal(src({ status: 'returned' }), cfg, {}, at('2026-12-20')).project_pending).toMatchObject({ state: 'grace', until: '2026-12-31' });
    expect(computeFinal(src({ status: 'returned' }), cfg, {}, at('2027-01-01')).zeroed).toHaveLength(1);
  });
  it('لم تُرسل أصلًا: صفر بعد النهاية كما اليوم', () => {
    for (const cap of [null, { status: 'draft' }]) {
      const r = computeFinal(src(cap), {}, {}, at('2026-12-02'));
      expect(r.project_pending).toBeNull();
      expect(r.zeroed).toEqual(['المشروع (وثيقة المبادرة بمعيارها)']);
    }
  });
  it('تعديل الخبير للمشروع يرفع التعليق', () => {
    const r = computeFinal(src({ status: 'submitted' }), {}, { components: { project: { value: 70, reason: 'قيّمها الخبير خارج المنصة' } } }, at('2027-01-01'));
    expect(r.project_pending).toBeNull();
    expect(r.suggested).not.toBeNull();
  });
});

describe('ثغرات المراجعة', () => {
  it('القاعدة لا تتبع zero_after_end: المعادة بعد المهلة صفر ولو أُزيل المشروع من القائمة', () => {
    const cfg = { zero_after_end: ['post'] };
    expect(computeFinal(src({ status: 'returned' }), cfg, {}, at('2026-12-16')).zeroed).toEqual(['المشروع (وثيقة المبادرة بمعيارها)']);
    expect(computeFinal(src({ status: 'submitted' }), cfg, {}, at('2027-01-01')).project_pending).toMatchObject({ state: 'review' });
  });
  it('بلا يوم نهاية والدفعة منتهية: المعادة صفر لا معلّقة بلا حد، والمرسلة معلّقة', () => {
    const ended = { ended: true };
    expect(computeFinal(src({ status: 'returned' }), {}, {}, ended)).toMatchObject({ project_pending: null, zeroed: ['المشروع (وثيقة المبادرة بمعيارها)'] });
    expect(computeFinal(src({ status: 'submitted' }), {}, {}, ended).project_pending).toMatchObject({ state: 'review' });
  });
  it('تاريخ المهلة بالعربية للإدارة والخبير', () => {
    const r = computeFinal(src({ status: 'returned' }), {}, {}, at('2026-12-10'));
    expect(r.project_pending.until_ar).toMatch(/ديسمبر 2026/);
    expect(r.project_pending.reason).not.toMatch(/\d{4}-\d{2}-\d{2}/);
  });
  it('الإرسال يُغلق بعد النهاية لغير المرسلة والمعادة المنقضية مهلتها، والتنبيه بالصفحات', () => {
    const c = api('capstone.ts');
    expect(c).toMatch(/st\.state === 'zero'\) throw new Fail\(CAPSTONE_CLOSED_AR, 409, 'capstone_closed'\)/);
    expect(c).toMatch(/\.order\('submitted_at'[^)]*\)\.order\('participant_id'[^)]*\)\.range\(/);
  });
});

describe('ربط الخادم والواجهات', () => {
  it('السياق يحمل يوم النهاية واليوم، والرفع يُمنع والوثيقة معلّقة', () => {
    const f = api('final.ts');
    expect(f).toMatch(/ctx: \{ ended, ends: ends \|\| null, today,/);
    expect(f).toMatch(/if \(submit && live\.project_pending\) throw/);
  });
  it('تنبيه واحد للمرسلة غير المقيّمة في المجدول، والمهلة للمشارك من capstoneEndState', () => {
    const c = api('capstone.ts');
    expect(c).toMatch(/CAPEND_PENDING_ACTION = 'capstone\.end-pending'/);
    expect(c).toMatch(/resubmit_until: st\.state === 'grace' \? st\.until : null/);
    expect(api('index.ts')).toMatch(/capstone_end_pending: await X\.endPendingAlerts\(\)/);
    expect(readFileSync(join(__dirname, 'screens/Capstone.jsx'), 'utf8')).toMatch(/data-testid="resubmit-until"/);
  });
});
