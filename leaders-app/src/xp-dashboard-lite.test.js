// لوحة الخبير: الكاملة أولًا بمحاولة قصيرة واحدة، وتعذّرها لثقلها يُسقطها إلى الخفيفة فتظهر اللوحة وتحمّل أقسامها نفسها
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readFullThenLite } from './xp-triage.js';

const ok = { success: true, expert: {}, preload: {} };
const net = { success: false, code: 'network', message: 'x' };

describe('readFullThenLite', () => {
  it('الكاملة الناجحة وحدها، بلا خفيفة', async () => {
    const lite = vi.fn();
    expect(await readFullThenLite(async () => ok, lite)).toBe(ok);
    expect(lite).not.toHaveBeenCalled();
  });
  it('تعذّر الشبكة أو المهلة يُسقط إلى الخفيفة', async () => {
    const liteR = { success: true, expert: {} };
    expect(await readFullThenLite(async () => net, async () => liteR)).toBe(liteR);
  });
  it('الخادم المشغول كذلك، والخفيفة تُعاد مرة إن تعذّرت', async () => {
    const lite = vi.fn().mockResolvedValueOnce({ success: false, code: 'busy' }).mockResolvedValueOnce(ok);
    expect(await readFullThenLite(async () => ({ success: false, code: 'busy' }), lite)).toBe(ok);
    expect(lite).toHaveBeenCalledTimes(2);
  });
  it('الرفض غير العابر (الجلسة) لا يُسقط إلى الخفيفة', async () => {
    const lite = vi.fn();
    const s = { success: false, code: 'session' };
    expect(await readFullThenLite(async () => s, lite)).toBe(s);
    expect(lite).not.toHaveBeenCalled();
  });
});

describe('ExpertPortal يربطها', () => {
  const src = readFileSync(join(__dirname, 'screens/ExpertPortal.jsx'), 'utf8');
  it('التحميل الأول كامل بمهلة قصيرة ثم خفيف، وبعد الإجراء خفيف مباشرة', () => {
    expect(src).toMatch(/readFullThenLite\(\(\) => xpCall\('xp\.dashboard', \{\}, \{ net: FULL_NET \}\), \(\) => xpCall\('xp\.dashboard', \{ lite: true \}\)\)/);
    expect(src).toMatch(/lite \? readWithRetry\(\(\) => xpCall\('xp\.dashboard', \{ lite: true \}\)\)/);
    expect(src).toMatch(/FULL_NET = Object\.freeze\(\{ timeout: 9_000, budget: 0 \}\)/);
  });
  it('xpCall يمرر خيارات الشبكة إلى send', () => {
    const api = readFileSync(join(__dirname, 'api.js'), 'utf8');
    expect(api).toMatch(/export async function xpCall\(action, body = \{\}, opts = null\) \{\n  const res = await send\(action, xpSession\.get\(\), body, opts\);/);
  });
});
