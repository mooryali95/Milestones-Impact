import { describe, it, expect, vi } from 'vitest';
import { createSheetHistory, PHONE_SHEET_Q } from './xp-sheet.js';

function fakeWin() {
  const stack = [{ s: null }];
  let at = 0;
  const ls = new Set();
  const win = {
    history: {
      get state() { return stack[at].s; },
      pushState(s) { stack.splice(at + 1); stack.push({ s }); at += 1; },
      back() { if (at > 0) { at -= 1; ls.forEach((f) => f()); } },
    },
    addEventListener: (_, f) => ls.add(f),
    removeEventListener: (_, f) => ls.delete(f),
  };
  return { win, depth: () => at, listeners: () => ls.size };
}

describe('ورقة القرار على الهاتف: سجل المتصفح', () => {
  it('الحد نفسه الذي في CSS', () => expect(PHONE_SHEET_Q).toBe('(max-width: 620px)'));
  it('الفتح يدفع مدخلًا واحدًا، والرجوع يغلق الورقة ولا يغادر', () => {
    const f = fakeWin();
    const c = createSheetHistory(f.win);
    const onBack = vi.fn();
    expect(c.open(onBack)).toBe(true);
    expect(c.open(onBack)).toBe(false);
    expect(f.depth()).toBe(1);
    f.win.history.back();
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(c.active).toBe(false);
    expect(f.listeners()).toBe(0);
    expect(f.depth()).toBe(0);
  });
  it('الإغلاق من الواجهة يستهلك المدخل ولا يستدعي الإغلاق مرة ثانية', () => {
    const f = fakeWin();
    const c = createSheetHistory(f.win);
    const onBack = vi.fn();
    c.open(onBack);
    expect(c.release()).toBe(true);
    expect(onBack).not.toHaveBeenCalled();
    expect(f.depth()).toBe(0);
    expect(c.release()).toBe(false);
  });
  it('يحفظ حالة السجل القائمة (موضع اللوحة)', () => {
    const f = fakeWin();
    f.win.history.pushState({ xpScroll: 120 });
    createSheetHistory(f.win).open(() => {});
    expect(f.win.history.state).toEqual({ xpScroll: 120, xpSheet: true });
  });
});

describe('trapTab', () => {
  const key = (shiftKey) => ({ key: 'Tab', shiftKey, preventDefault: vi.fn() });
  it('Tab من آخر زر يعود إلى أوله، وShift+Tab من العنوان إلى آخره', async () => {
    const { trapTab } = await import('./xp-sheet.js');
    const root = document.createElement('li');
    root.innerHTML = '<h4 tabindex="-1">ع</h4><button>أ</button><button disabled>ب</button><button>ج</button>';
    document.body.append(root);
    const [h, a, , c] = root.children;
    c.focus(); let e = key(false); trapTab(e, root); expect(e.preventDefault).toHaveBeenCalled(); expect(document.activeElement).toBe(a);
    h.focus(); e = key(true); trapTab(e, root); expect(document.activeElement).toBe(c);
    a.focus(); e = key(false); trapTab(e, root); expect(e.preventDefault).not.toHaveBeenCalled();
    root.remove();
  });
});
