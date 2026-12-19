import { describe, it, expect } from 'vitest';
import { historyLayer } from './history-layer.js';

function fakeWin() {
  const stack = [{ s: { view: 'capstone' } }];
  let at = 0;
  const ls = new Set();
  const win = {
    history: {
      get state() { return stack[at].s; },
      pushState(s) { stack.splice(at + 1); stack.push({ s }); at += 1; },
      replaceState(s) { stack[at] = { s }; },
      back() { if (at > 0) { at -= 1; ls.forEach((f) => f()); } },
      forward() { if (at < stack.length - 1) { at += 1; ls.forEach((f) => f()); } },
    },
    addEventListener: (_, f) => ls.add(f),
    removeEventListener: (_, f) => ls.delete(f),
  };
  return { win, depth: () => at, len: () => stack.length };
}

describe('طبقة داخل القسم في سجل المتصفح', () => {
  it('الفتح يدفع مدخلًا واحدًا يحفظ القسم، والتبديل يستبدل ولا يكرر', () => {
    const f = fakeWin();
    const c = historyLayer(f.win, 'cp');
    expect(c.sync('viz')).toBe('push');
    expect(f.win.history.state).toEqual({ view: 'capstone', cp: 'viz' });
    expect(c.sync('viz')).toBe(null);
    expect(c.sync('sec1')).toBe('replace');
    expect(f.len()).toBe(2);
  });
  it('الإغلاق من الواجهة رجوع خطوة واحدة، والتقدم يعيد الطبقة', () => {
    const f = fakeWin();
    const c = historyLayer(f.win, 'cp');
    const seen = [];
    f.win.addEventListener('popstate', () => seen.push(c.read()));
    c.sync('share');
    expect(c.sync(null)).toBe('back');
    expect(f.depth()).toBe(0);
    expect(f.win.history.state).toEqual({ view: 'capstone' });
    f.win.history.forward();
    expect(seen).toEqual([null, 'share']);
    expect(c.sync('share')).toBe(null);
  });
  it('الإغلاق بلا طبقة في السجل لا يرجع', () => {
    const f = fakeWin();
    expect(historyLayer(f.win, 'cp').sync(null)).toBe(null);
    expect(f.depth()).toBe(0);
  });
  it('طبقتان مستقلتان لا تمحو إحداهما الأخرى', () => {
    const f = fakeWin();
    historyLayer(f.win, 'cp').sync('viz');
    historyLayer(f.win, 'consult').sync(1);
    expect(f.win.history.state).toEqual({ view: 'capstone', cp: 'viz', consult: 1 });
  });
});
