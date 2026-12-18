import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { withRubricReason } from './rubric-reason.js';

describe('withRubricReason: سبب مكتوب عند قفل المعيار', () => {
  it('rubric_locked يسأل عن السبب ويعيد الإرسال به', async () => {
    const send = vi.fn().mockResolvedValueOnce({ success: false, code: 'rubric_locked' }).mockResolvedValueOnce({ success: true });
    const ask = vi.fn().mockResolvedValueOnce('قصير').mockResolvedValueOnce('  تعديل بقرار اللجنة  ');
    const r = await withRubricReason(send, ask);
    expect(r.success).toBe(true);
    expect(ask).toHaveBeenCalledTimes(2);
    expect(send).toHaveBeenLastCalledWith({ rubric_reason: 'تعديل بقرار اللجنة' });
  });
  it('إلغاء السؤال لا يرسل ويعيد رسالة', async () => {
    const send = vi.fn().mockResolvedValue({ success: false, code: 'rubric_locked' });
    const r = await withRubricReason(send, async () => null);
    expect(r).toMatchObject({ success: false, cancelled: true });
    expect(r.message).toBeTruthy();
    expect(send).toHaveBeenCalledTimes(1);
  });
  it('غير المقفل يمر بلا سؤال', async () => {
    const ask = vi.fn();
    expect(await withRubricReason(async () => ({ success: true }), ask)).toEqual({ success: true });
    expect(ask).not.toHaveBeenCalled();
  });
  it('حفظ الورشة في رحلة الدفعة والأنشطة يمر بسؤال السبب', () => {
    // الإضافة وحدها تنشئ نشاط الورش الإضافية فتصطدم بقفل المعيار (extraWorkshopReq)
    const sites = { 'screens/CohortJourney.jsx': "L('admin.workshop-save', { ...bodyOf(v), ...more })", 'screens/Activities.jsx': "L('admin.workshop-save', { ...saveBody(v, base), ...more })" };
    for (const [f, call] of Object.entries(sites)) {
      const src = readFileSync(new URL(f, import.meta.url), 'utf8');
      expect(src).toContain(`withRubricReason((more) => ${call}, prompt)`);
    }
  });
});
