import { describe, it, expect, vi, afterEach } from 'vitest';
import { printFinalTable } from './print.js';
import { REPORT_AR } from '../../supabase/functions/leaders-api/labels.js';

afterEach(() => vi.unstubAllGlobals());

describe('printFinalTable بلا عمليات مجدولة', () => {
  it('يُعلم برسالة عربية ولا يفتح نافذة', async () => {
    const alert = vi.fn(); const open = vi.fn();
    vi.stubGlobal('alert', alert); vi.stubGlobal('window', { ...globalThis.window, open });
    expect(await printFinalTable({ name: 'x' }, [], {}, {})).toBe(false);
    expect(alert).toHaveBeenCalledWith(REPORT_AR.noRows);
    expect(open).not.toHaveBeenCalled();
  });
});
