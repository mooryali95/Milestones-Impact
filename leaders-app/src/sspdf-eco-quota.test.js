// SSPDF: حد المشاريع وطلب الترقية (SSPDF/src/lib/ecoQuota.js). الاختبار هنا لأن مجلد SSPDF بلا مشغّل اختبارات.
import { describe, expect, it } from 'vitest';
import { isProjectLimit, limitMessage, limitOf, offerUpgrade } from '../../SSPDF/src/lib/ecoQuota.js';

const ERR = { message: 'ECO_PROJECT_LIMIT: بلغت حد المشاريع في حسابك (5). اطلب ترقية لتنشئ مشروعًا جديدًا.' };
function env({ answer = true, res = { data: { ok: true }, error: null }, boom = false } = {}) {
  const log = { asked: [], notes: [], calls: [] };
  const client = { schema: (s) => ({ rpc: async (fn, args) => { log.calls.push([s, fn, args]); if (boom) throw new Error('net'); return res; } }) };
  return { log, client, ui: { ask: (m) => { log.asked.push(m); return answer; }, notify: (m) => log.notes.push(m) } };
}

describe('SSPDF: حد المشاريع', () => {
  it('خطأ الحد يُعرف من نصه، والحد يُقرأ منه، والرسالة تطمئن على القائم', () => {
    expect([isProjectLimit(ERR), isProjectLimit({ message: 'permission denied' }), isProjectLimit(null)]).toEqual([true, false, false]);
    expect([limitOf(ERR), limitOf({ message: 'x' })]).toEqual([5, null]);
    expect(limitMessage(ERR)).toContain('(5)');
    expect(limitMessage(ERR)).toContain('مشاريعك القائمة كما هي');
  });
  it('وافق: الطلب بدالة القاعدة في مخطط public لـsspdf، وإشعار نجاح', async () => {
    const e = env();
    expect(await offerUpgrade(ERR, e.client, e.ui)).toBe('requested');
    expect(e.log.calls).toEqual([['public', 'eco_request_upgrade', { p_app: 'sspdf' }]]);
    expect(e.log.notes).toHaveLength(1);
  });
  it('أجّل: لا طلب. وتعذّر الطلب أو انقطاع الشبكة: إشعار بلا رمي', async () => {
    let e = env({ answer: false });
    expect(await offerUpgrade(ERR, e.client, e.ui)).toBe('later');
    expect([e.log.calls.length, e.log.notes.length]).toEqual([0, 0]);
    e = env({ res: { data: { ok: false }, error: null } });
    expect(await offerUpgrade(ERR, e.client, e.ui)).toBe('later');
    expect(e.log.notes[0]).toContain('تعذّر');
    e = env({ boom: true });
    expect(await offerUpgrade(ERR, e.client, e.ui)).toBe('later');
  });
});
