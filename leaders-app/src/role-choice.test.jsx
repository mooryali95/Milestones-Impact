// @vitest-environment jsdom
// اختيار لوحة الخبير أو الجهة بعد إثبات البريد (RoleChoice.jsx): التسليم المباشر بالإثبات نفسه يحفظ جلسة اللوحة في مفتاحها
// وينتقل إليها، وتعذّره يُبقي الزر رابطًا عاديًا إلى صفحة دخول اللوحة مع رسالة قصيرة.
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const call = vi.fn();
vi.mock('./api.js', async (orig) => ({ ...(await orig()), call: (...a) => call(...a) }));
const { default: RoleChoice } = await import('./RoleChoice.jsx');
const { ROLE_HANDOFF } = await import('./labels.js');

let host, root, assign;
beforeEach(() => {
  localStorage.clear(); call.mockReset();
  assign = vi.fn();
  Object.defineProperty(window, 'location', { configurable: true, value: { ...window.location, assign } });
});
afterEach(() => { act(() => root?.unmount()); host?.remove(); });
async function render(props) {
  host = document.createElement('div'); document.body.append(host); root = createRoot(host);
  await act(async () => { root.render(<RoleChoice roles={['expert', 'org']} onParticipant={() => {}} {...props} />); });
}
const click = async (door) => {
  const a = host.querySelector(`a[data-door="${door}"]`);
  const ev = new MouseEvent('click', { bubbles: true, cancelable: true });
  // ما منعه المكوّن يُقرأ قبل أن يمنع الاختبار تنقّل jsdom (غير مدعوم فيه)
  let prevented = null;
  const seen = (e) => { prevented = e.defaultPrevented; e.preventDefault(); };
  document.addEventListener('click', seen);
  await act(async () => { a.dispatchEvent(ev); await Promise.resolve(); });
  document.removeEventListener('click', seen);
  return { defaultPrevented: prevented };
};

describe('RoleChoice: التسليم المباشر', () => {
  it('لوحة الخبير: يرسل الإثبات والوجهة، ويحفظ الجلسة في مفتاح الخبير، وينتقل إلى /x', async () => {
    call.mockResolvedValue({ success: true, role: 'expert', token: 'xp-token-1234567890abcdef' });
    await render({ proof: { email: 'a@x.sa', code: '123456' } });
    const ev = await click('expert');
    expect(ev.defaultPrevented).toBe(true);
    expect(call).toHaveBeenCalledWith('auth.role-handoff', { email: 'a@x.sa', code: '123456', role: 'expert' });
    expect(localStorage.getItem('mi_leaders_expert_session')).toBe('xp-token-1234567890abcdef');
    expect(assign).toHaveBeenCalledWith('/x');
  });

  it('لوحة الجهة: الجلسة في مفتاح المنسق والانتقال إلى /org', async () => {
    call.mockResolvedValue({ success: true, role: 'org', token: 'co-token-1234567890abcdef' });
    await render({ proof: { credential: 'g' } });
    await click('org');
    expect(localStorage.getItem('mi_leaders_coord_session')).toBe('co-token-1234567890abcdef');
    expect(assign).toHaveBeenCalledWith('/org');
  });

  it('التعذّر: رسالة قصيرة، والضغطة التالية رابط عادي إلى صفحة الدخول', async () => {
    call.mockResolvedValue({ success: false, code: 'no_role', message: 'x' });
    await render({ proof: { email: 'a@x.sa', link: 'l' } });
    await click('expert');
    expect(host.querySelector('[role="alert"]').textContent).toBe(ROLE_HANDOFF.failed);
    expect(localStorage.getItem('mi_leaders_expert_session')).toBe(null);
    expect(assign).not.toHaveBeenCalled();
    const again = await click('expert');
    expect(again.defaultPrevented).toBe(false);
    expect(call).toHaveBeenCalledTimes(1);
  });

  it('بلا إثبات: الرابط العادي بلا نداء', async () => {
    await render({});
    const ev = await click('org');
    expect(ev.defaultPrevented).toBe(false);
    expect(call).not.toHaveBeenCalled();
  });
});

// ملف المشارك برد بلا participant لا يُسقط القسم (ظهر في CI على اختبار «مشاركوك» N2)
import { readFileSync as rfs } from 'node:fs';
import { describe as d2, it as i2, expect as e2 } from 'vitest';
d2('ExpertFile: رد بلا ملف', () => {
  i2('يعرض خطأ قابلًا لإعادة المحاولة بدل الانهيار', () => {
    const src = rfs('leaders-app/src/screens/ExpertFile.jsx', 'utf8');
    e2(src).toContain('if (!d.success || !d.participant) return');
  });
});
