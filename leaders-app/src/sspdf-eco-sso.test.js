// SSPDF يستقبل تذكرة العبور من المنظومة (SSPDF/src/lib/ecoSso.js): تُمسح من العنوان قبل الطلب، وتُستبدل مرة واحدة عند
// دالة المشروع نفسه، وأي فشل لا يرمي ولا يدخل. الاختبار هنا لأن مجلد SSPDF بلا مشغّل اختبارات.
import { describe, expect, it } from 'vitest';
import { consumeEcoSso, takeEcoTicket } from '../../SSPDF/src/lib/ecoSso.js';

const T = 'A'.repeat(43);
function env(hash, { redeem, verify } = {}) {
  const log = { replaced: [], fetched: [], verified: [] };
  const win = { location: { hash, pathname: '/', search: '' },
    history: { state: null, replaceState: (_s, _t, u) => { log.replaced.push(u); win.location.hash = u.includes('#') ? '#' + u.split('#')[1] : ''; } } };
  const client = { auth: { verifyOtp: async (a) => { log.verified.push(a); return verify || { data: { session: { user: {} } }, error: null }; } } };
  const fetchImpl = async (u, o) => { log.fetched.push({ u, o, body: JSON.parse(o.body), hashAtFetch: win.location.hash }); return { json: async () => redeem || { success: true, ok: true, token_hash: 'TH' } }; };
  return { log, client, opts: { win, fetchImpl, url: 'https://proj.supabase.co/', key: 'ANON' } };
}

describe('SSPDF: الدخول من المنظومة', () => {
  it('التذكرة تُفصل وحدها وتبقى بقية العنوان', () => {
    expect(takeEcoTicket('#p=1&eco=' + T)).toEqual({ ticket: T, found: true, rest: 'p=1' });
    expect(takeEcoTicket('#eco=short')).toEqual({ ticket: null, found: true, rest: '' });
    expect(takeEcoTicket('#p=1').found).toBe(false);
    expect(takeEcoTicket(undefined).found).toBe(false);
  });
  it('دخول ناجح: تُمسح التذكرة قبل الطلب، والطلب eco.redeem لـsspdf بلا كوكيز، ثم magiclink', async () => {
    const { log, client, opts } = env('#p=1&eco=' + T);
    expect(await consumeEcoSso(client, opts)).toBe(true);
    expect(log.replaced).toEqual(['/#p=1']);
    expect(log.fetched[0].hashAtFetch).toBe('#p=1');
    expect(log.fetched[0].u).toBe('https://proj.supabase.co/functions/v1/leaders-api');
    expect(log.fetched[0].body).toEqual({ action: 'eco.redeem', app: 'sspdf', ticket: T });
    expect(log.fetched[0].o.credentials).toBe('omit');
    expect(log.verified).toEqual([{ token_hash: 'TH', type: 'magiclink' }]);
  });
  it('الرفض والتذكرة الفاسدة وانقطاع الشبكة وغياب العميل: لا دخول ولا رمي', async () => {
    let e = env('#eco=' + T, { redeem: { success: true, ok: false } });
    expect(await consumeEcoSso(e.client, e.opts)).toBe(false);
    expect(e.log.verified).toEqual([]);
    e = env('#eco=bad');
    expect(await consumeEcoSso(e.client, e.opts)).toBe(false);
    expect([e.log.replaced.length, e.log.fetched.length]).toEqual([1, 0]);
    e = env('#eco=' + T);
    expect(await consumeEcoSso(e.client, { ...e.opts, fetchImpl: async () => { throw new TypeError('x'); } })).toBe(false);
    e = env('#eco=' + T);
    expect(await consumeEcoSso(null, e.opts)).toBe(false);
    expect([e.log.replaced.length, e.log.fetched.length]).toEqual([1, 0]);
    e = env('#eco=' + T, { verify: { data: null, error: { message: 'x' } } });
    expect(await consumeEcoSso(e.client, e.opts)).toBe(false);
  });
  it('بلا تذكرة لا يمس العنوان ولا يطلب شيئًا', async () => {
    const e = env('#p=1');
    expect(await consumeEcoSso(e.client, e.opts)).toBe(false);
    expect([e.log.replaced.length, e.log.fetched.length]).toEqual([0, 0]);
  });
});
