// إضافة مفتاح مرور لهذا الجهاز: من الإعدادات، ومن نافذة التأكيد لمن لا يملك طريقة، ومن الشريط بعد الدخول
import { call } from './api.js';
import { passkeyCancelled, passkeyCreate } from './passkey.js';

const NAMES = [[/iPhone/, 'آيفون'], [/iPad/, 'آيباد'], [/Android/, 'هاتف أندرويد'], [/Mac/, 'ماك'], [/Windows/, 'ويندوز']];
export const deviceName = (ua = globalThis.navigator?.userAgent || '') => NAMES.find(([re]) => re.test(ua))?.[1] || '';

/** @returns {Promise<{ ok: boolean, message?: string, cancelled?: boolean }>} direct: من داخل نافذة التأكيد، فلا يفتح الرد نافذة فوقها */
export async function addPasskey(label = deviceName(), opts = {}) {
  try {
    const o = await call('passkey-register-options', {}, opts);
    if (!o.success) return { ok: false, message: o.message, code: o.code };
    const response = await passkeyCreate(o.options);
    const d = await call('passkey-register-verify', { response, label }, opts);
    return { ok: !!d.success, message: d.message };
  } catch (e) {
    if (e?.name === 'InvalidStateError') return { ok: false, message: 'هذا الجهاز مسجّل مسبقًا' };
    return passkeyCancelled(e) ? { ok: false, cancelled: true } : { ok: false, message: e?.message || 'تعذّر حفظ المفتاح' };
  }
}
