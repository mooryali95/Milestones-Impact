// تبويب «لجنة التحكيم» في فريق الدفعة: يُرسم بعد وصول بياناته، ولا خطاف بعد خروج مبكر في أي شاشة
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const reply = { current: null };
vi.mock('./leaders.js', async (orig) => ({ ...(await orig()), L: vi.fn(() => Promise.resolve(reply.current)) }));
vi.mock('./ui.jsx', async (orig) => ({ ...(await orig()), useUI: () => ({ toast: () => {}, confirm: () => Promise.resolve(true) }) }));
const { default: CohortPanel } = await import('./screens/CohortPanel.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });
const show = async () => {
  await act(async () => root.render(<CohortPanel cohort={{ id: 'c1', name: 'دفعة' }} />));
  await act(async () => { await Promise.resolve(); await Promise.resolve(); });
};
const settings = { enabled: true, seats: 3, per_initiative: 2, review_days: 7, brief_note: '' };

describe('تبويب لجنة التحكيم', () => {
  it('يُرسم بعد وصول البيانات', async () => {
    reply.current = { success: true, settings, line: 'مفعّلة', states: {}, members: [], accepted: 0, seats_left: 3, pool: [], call_allowed: true };
    await show();
    expect(host.querySelector('[data-testid="cohort-panel"]').dataset.enabled).toBe('1');
    expect(host.querySelector('[data-testid="panel-settings"]')).toBeTruthy();
  });
  it('تعذر القراءة يظهر برسالته', async () => {
    reply.current = { success: false, message: 'تعذرت القراءة' };
    await show();
    expect(host.textContent).toContain('تعذرت القراءة');
  });
});

// كل خطاف قبل أول خروج مبكر من المكوّن: خطاف بعده يغيّر عدد الخطافات بين رسمتين فتسقط الشاشة
const HOOK = /^ {2}(const .*= )?(React\.)?use[A-Z]\w*\(/;
const lateHooks = (src) => {
  let left = false; const out = [];
  src.split('\n').forEach((l, i) => {
    if (/^(export |default |async )*(function|const) |^\}/.test(l)) left = false;
    if (/^ {2}(if \(.*\) )?return\b/.test(l)) left = true;
    else if (left && HOOK.test(l)) out.push(i + 1);
  });
  return out;
};
describe('ترتيب الخطافات', () => {
  it('الحارس يلتقط الخطاف المتأخر', () => {
    expect(lateHooks('function A() {\n  if (!d) return null;\n  const [x] = useState(1);\n}')).toEqual([3]);
    expect(lateHooks('function A() {\n  const [x] = useState(1);\n  if (!d) return null;\n}')).toEqual([]);
  });
  it('لا خطاف بعد خروج مبكر في شاشات الإدارة والقادة', () => {
    const bad = [];
    for (const dir of [__dirname, join(__dirname, '../../leaders-app/src')]) {
      for (const f of readdirSync(dir, { recursive: true })) {
        if (!f.endsWith('.jsx') || f.includes('.test.')) continue;
        for (const n of lateHooks(readFileSync(join(dir, f), 'utf8'))) bad.push(`${f}:${n}`);
      }
    }
    expect(bad).toEqual([]);
  });
});
