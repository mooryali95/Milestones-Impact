// مهلة كل قسم في اللوحة المجمّعة: المتأخر يُرجأ ويُسمّى، والبطيء يُسجَّل باسمه، والواجهة تطلب المرجأ وحده
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEFERRED, preloadOf, withDeadline } from '../../supabase/functions/leaders-api/preload-deadline.js';

const later = (v, ms) => new Promise((r) => setTimeout(() => r(v), ms));

describe('withDeadline', () => {
  it('القسم السريع يرجع نتيجته بلا سطر', async () => {
    const log = vi.fn();
    expect(await withDeadline('a', later({ success: true }, 5), { ms: 200, log })).toEqual({ success: true });
    expect(log).not.toHaveBeenCalled();
  });
  it('البطيء دون المهلة يرجع ويُسجَّل باسمه وزمنه', async () => {
    const log = vi.fn();
    expect(await withDeadline('participants', later(1, 40), { ms: 500, slowMs: 20, log })).toBe(1);
    expect(log.mock.calls[0][0]).toMatch(/^leaders-api slow-part participants \d+ms$/);
  });
  it('المتأخر عن المهلة يُرجأ ويُسجَّل', async () => {
    const log = vi.fn();
    expect(await withDeadline('panel_items', later(1, 300), { ms: 20, log })).toBe(DEFERRED);
    expect(log.mock.calls.some(([m]) => /deferred-part panel_items >20ms/.test(m))).toBe(true);
  });
  it('الرفض المتأخر بعد الإرجاء لا يبقى بلا معالج', async () => {
    const onUnhandled = vi.fn();
    process.on('unhandledRejection', onUnhandled);
    const p = new Promise((_, j) => setTimeout(() => j(new Error('x')), 40));
    expect(await withDeadline('x', p, { ms: 10, log: () => {} })).toBe(DEFERRED);
    await later(null, 80);
    process.off('unhandledRejection', onUnhandled);
    expect(onUnhandled).not.toHaveBeenCalled();
  });
});

describe('preloadOf', () => {
  it('المرجأ يُحذف ويُسمّى، والباقي كما هو', () => {
    expect(preloadOf({ a: 1, b: DEFERRED, c: null })).toEqual({ a: 1, c: null, deferred: ['b'] });
    expect(preloadOf({ a: 1 })).toEqual({ a: 1 });
  });
});

describe('الربط', () => {
  it('الخادم يلف أقسام اللوحة الاثني عشر بالمهلة ويبني preload منها', () => {
    const src = readFileSync(join(__dirname, '../../supabase/functions/leaders-api/index.ts'), 'utf8');
    expect((src.match(/ W\('[a-z_0-9]+', 'xp\./g) || []).length).toBe(12);
    expect(src).toMatch(/preload: preloadOf\(\{ reviews, participants: [^,]+, peers, sus, f360, workshops, second, panel_calls: panelCalls, panel_items: panelItems, returned, proofs, bookq \}\)/);
  });
  it('الواجهة لا تفترض القسم المرجأ فارغًا', () => {
    const src = readFileSync(join(__dirname, 'screens/ExpertPortal.jsx'), 'utf8');
    expect(src).toMatch(/const bundled = \(k\) => \(pre\.carried \? k in pre : .*!\(pre\.deferred \|\| \[\]\)\.includes\(k\)\);/);
    for (const k of ['panel_calls', 'panel_items', 'f360', 'workshops', 'proofs']) expect(src).toContain(`bundled('${k}')`);
    expect(src).not.toMatch(/d\.preload \? \{ success: true/);
  });
});

describe('مهلة الأقسام قصيرة', () => {
  it('PRELOAD_DEADLINE_MS = 1.5 ث فلا يطول انتظار اللوحة', async () => {
    const { PRELOAD_DEADLINE_MS, PRELOAD_SLOW_MS } = await import('../../supabase/functions/leaders-api/preload-deadline.js');
    expect(PRELOAD_DEADLINE_MS).toBe(1_500);
    expect(PRELOAD_SLOW_MS).toBeLessThan(PRELOAD_DEADLINE_MS);
  });
});
