// SSPDF يستقبل تذكرة العبور من المنظومة (SSPDF/src/lib/ecoSso.js): تُمسح من العنوان قبل الطلب، وتُستبدل مرة واحدة عند
// دالة المشروع نفسه، وأي فشل لا يرمي ولا يدخل. الاختبار هنا لأن مجلد SSPDF بلا مشغّل اختبارات.
import { describe, expect, it } from 'vitest';
import { consumeEcoSso, stashEcoTicket, takeEcoTicket } from '../../SSPDF/src/lib/ecoSso.js';

const T = 'A'.repeat(43);
function env(hash, { redeem, verify, session = null } = {}) {
  const log = { replaced: [], fetched: [], verified: [] };
  const win = { location: { hash, pathname: '/', search: '' },
    history: { state: null, replaceState: (_s, _t, u) => { log.replaced.push(u); win.location.hash = u.includes('#') ? '#' + u.split('#')[1] : ''; } } };
  const client = { auth: { getSession: async () => ({ data: { session } }), verifyOtp: async (a) => { log.verified.push(a); return verify || { data: { session: { user: {} } }, error: null }; } } };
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
  it('الجلسة القائمة تغلب: تُمسح التذكرة ولا تُستبدل ولا يتغير الداخل', async () => {
    const e = env('#p=1&eco=' + T, { session: { user: { id: 'u1' } } });
    expect(await consumeEcoSso(e.client, e.opts)).toBe(false);
    expect(e.log.replaced).toEqual(['/#p=1']);
    expect([e.log.fetched.length, e.log.verified.length]).toEqual([0, 0]);
  });
  it('الالتقاط قبل أول رسم: تُمسح التذكرة فورًا وتُستهلك المحفوظة مرة واحدة', async () => {
    const e = env('#p=1&eco=' + T);
    expect(stashEcoTicket(e.opts.win)).toBe(true);
    expect(e.log.replaced).toEqual(['/#p=1']);
    expect(e.opts.win.location.hash).toBe('#p=1');
    expect(e.log.fetched.length).toBe(0);
    expect(await consumeEcoSso(e.client, { ...e.opts, stashed: true })).toBe(true);
    expect(e.log.fetched[0].body).toEqual({ action: 'eco.redeem', app: 'sspdf', ticket: T });
    expect(e.log.replaced.length).toBe(1);
    expect(await consumeEcoSso(e.client, { ...e.opts, stashed: true })).toBe(false);
    expect(e.log.fetched.length).toBe(1);
    const n = env('#p=1');
    expect(stashEcoTicket(n.opts.win)).toBe(false);
    expect(await consumeEcoSso(n.client, { ...n.opts, stashed: true })).toBe(false);
    expect([n.log.replaced.length, n.log.fetched.length]).toEqual([0, 0]);
  });
  it('المحفوظة مع جلسة قائمة لا تُستبدل', async () => {
    const e = env('#eco=' + T, { session: { user: { id: 'u1' } } });
    stashEcoTicket(e.opts.win);
    expect(await consumeEcoSso(e.client, { ...e.opts, stashed: true })).toBe(false);
    expect([e.log.replaced.length, e.log.fetched.length]).toEqual([1, 0]);
  });
  it('الاستبدال بمهلة وبلا إعادة محاولة: الخطأ والمهلة يُرسلان مرة واحدة', async () => {
    for (const status of [500, 503]) {
      const e = env('#eco=' + T);
      let n = 0;
      const fetchImpl = async () => { n += 1; return { status, json: async () => ({ ok: false }) }; };
      expect(await consumeEcoSso(e.client, { ...e.opts, fetchImpl })).toBe(false);
      expect(n).toBe(1);
    }
    const e = env('#eco=' + T);
    let n = 0, signal = null;
    const fetchImpl = (_u, o) => { n += 1; signal = o.signal; return new Promise(() => {}); };
    expect(await consumeEcoSso(e.client, { ...e.opts, fetchImpl, timeoutMs: 15 })).toBe(false);
    expect(n).toBe(1);
    expect(signal.aborted).toBe(true);
    expect(e.log.verified).toEqual([]);
  });
});
