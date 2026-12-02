// المنظومة من داخل SSPDF (SSPDF/src/lib/ecoHub.js): المعيّن للعضو ولصاحب حساب القادة وحدهما، والإثبات جلسة الدخول،
// والعبور بتذكرة في جزء الرابط بعد #. الاختبار هنا لأن مجلد SSPDF بلا مشغّل اختبارات.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { hubCross, hubJoin, hubState, hubVisible, toolNote } from '../../SSPDF/src/lib/ecoHub.js';

const T = 'A'.repeat(43);
function env(reply, { session = { access_token: 'tok.en.jwt' } } = {}) {
  const log = { fetched: [], opened: [], replaced: [], closed: 0, assigned: [] };
  const client = { auth: { getSession: async () => ({ data: { session } }) } };
  const fetchImpl = async (u, o) => { log.fetched.push({ u, o, body: JSON.parse(o.body) }); return { json: async () => reply }; };
  const tab = { opener: {}, close: () => { log.closed += 1; }, location: { replace: (u) => log.replaced.push(u) } };
  const win = { open: (...a) => { log.opened.push(a); return tab; }, location: { assign: (u) => log.assigned.push(u) } };
  return { log, client, tab, opts: { fetchImpl, url: 'https://proj.supabase.co/', key: 'ANON', win } };
}

describe('SSPDF: المنظومة من داخل الأداة', () => {
  it('المعيّن للعضو ولمن له حساب في القادة وحدهما', () => {
    expect(hubVisible({ success: true, ready: true, member: true })).toBe(true);
    expect(hubVisible({ success: true, ready: true, member: false, invite: true })).toBe(true);
    for (const s of [null, undefined, { success: true, ready: false }, { success: true, ready: true, member: false, invite: false }, { success: false, ready: true, member: true }])
      expect(hubVisible(s)).toBe(false);
  });
  it('الطلب يحمل جلسة الدخول واسم الأداة، بلا بريد وبلا كوكيز', async () => {
    const { log, client, opts } = env({ success: true, ready: true, member: true, apps: [] });
    await hubState(client, opts); await hubJoin(client, opts);
    expect(log.fetched.map((f) => f.body)).toEqual([
      { action: 'eco.tool.state', from: 'sspdf', access_token: 'tok.en.jwt' }, { action: 'eco.tool.join', from: 'sspdf', access_token: 'tok.en.jwt' }]);
    expect(log.fetched[0].u).toBe('https://proj.supabase.co/functions/v1/leaders-api');
    expect(log.fetched[0].o.credentials).toBe('omit');
    expect(JSON.stringify(log.fetched[0].body)).not.toMatch(/email/);
  });
  it('بلا جلسة أو بلا إعداد لا يُرسل طلب', async () => {
    const a = env({}, { session: null });
    expect(await hubState(a.client, a.opts)).toBe(null);
    const b = env({});
    expect(await hubState(b.client, { ...b.opts, url: '' })).toBe(null);
    expect(await hubState(null, b.opts)).toBe(null);
    expect(a.log.fetched.length + b.log.fetched.length).toBe(0);
  });
  it('العبور: التبويب يُفتح قبل الطلب، ثم يُوجَّه إلى الأداة والتذكرة بعد #، ويُقطع عنه opener', async () => {
    const { log, client, tab, opts } = env({ success: true, ticket: T, url: 'https://planner.example/#old' });
    expect(await hubCross(client, { key: 'planner' }, opts)).toEqual({ ok: true });
    expect(log.opened).toEqual([['', '_blank']]);
    expect(log.fetched[0].body).toEqual({ action: 'eco.tool.ticket', from: 'sspdf', access_token: 'tok.en.jwt', app: 'planner' });
    expect(log.replaced).toEqual(['https://planner.example/#eco=' + T]);
    expect(tab.opener).toBe(null);
  });
  it('فشل العبور يغلق التبويب ويعيد رسالة الخادم', async () => {
    const { log, client, opts } = env({ success: false, message: 'هذه الأداة ليست مفتوحة لك بعد' });
    expect(await hubCross(client, { key: 'planner' }, opts)).toEqual({ ok: false, message: 'هذه الأداة ليست مفتوحة لك بعد' });
    expect(log.closed).toBe(1); expect(log.replaced).toEqual([]);
  });
  it('حال كل أداة بسطر: المفتوح والمدفوع والمؤجل', () => {
    expect(toolNote({ open: true, cross: true })).toBe('يُفتح بحسابك مباشرة');
    expect(toolNote({ open: true, cross: false })).toBe('يُفتح بدخوله المعتاد');
    expect(toolNote({ open: false, gate: 'subscription' })).toBe('باشتراك');
    expect(toolNote({ open: false, gate: 'program' })).toBe('يُفتح لك عند اعتماد مسارك');
  });
  it('الخادم: الدعوة لصاحب حساب القادة وحده، والانضمام من الأداة يُرفض لغيره', () => {
    const eco = readFileSync(join(process.cwd(), 'supabase/functions/leaders-api/eco.ts'), 'utf8');
    expect(eco).toContain("invite: s?.member !== true && acct.known");
    expect(eco).toContain("if (!acct.known) throw new Fail('المنظومة لأصحاب حساب القادة', 403, 'eco_unknown');");
    const app = readFileSync(join(process.cwd(), 'SSPDF/src/App.jsx'), 'utf8');
    expect(app).toContain('<EcoHub client={supabase} active={authState === "ready"} />');
    const css = readFileSync(join(process.cwd(), 'SSPDF/src/index.css'), 'utf8');
    expect(css).toMatch(/\.eco-door \{[^}]*width: 44px; height: 44px/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: no-preference\) \{\s*\.eco-door::before \{ animation: eco-breath/);
  });
});
