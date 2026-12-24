// تنبيهات المشارك (تصور التنبيهات، المرحلة أ): القناة المضبوطة من اللوحة هي ما يفعله sendMail فعلًا، وملاحظة الإدارة تصل
// بالبريد كما يقول نصها، وتنبيه النظام في المنصة وحدها، والإطفاء لا يكتب شيئًا، ومهلة «ينتظرك» تبقى حين تُطفأ قناة البريد
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
const { CONFIG, db, sendMail } = await import('./core.ts');
const ST = await import('./settings.ts');
const OB = await import('./observations.ts');
const NC = await import('./notify-center.ts');

type Row = Record<string, any>;
const PID = '00000000-0000-4000-8000-000000000001';
const MAIL = 'sara@company.test';
async function world(rows: Record<string, string>, fn: (t: Record<string, Row[]>, mails: Row[]) => Promise<void>) {
  const t: Record<string, Row[]> = {
    participants: [{ id: PID, full_name: 'سارة', email: MAIL, is_demo: false }], participant_notifications: [], participant_observations: [], audit_log: [], mail_events: [],
    app_settings: Object.keys(rows).length ? [{ key: 'participant_alerts', value: { rows, day_max: 10 }, updated_by: 'o@x', updated_at: '2026-12-24T00:00:00Z' }] : [],
  };
  const from = (table: string) => {
    const list = t[table] ||= [];
    const f: ((r: Row) => boolean)[] = [];
    let ins: Row | null = null, up: Row | null = null, one = false, head = false;
    const run = () => {
      if (ins) { const x = { id: `${table}-${list.length + 1}`, created_at: new Date().toISOString(), ...ins }; list.push(x); return { data: one ? x : [x], error: null }; }
      const hit = list.filter((r) => f.every((g) => g(r)));
      if (up) { const old = list.findIndex((r) => r.key === up!.key); if (old >= 0) list[old] = up; else list.push(up); return { data: [up], error: null }; }
      return head ? { count: hit.length, error: null } : { data: one ? hit[0] ?? null : hit, error: null };
    };
    const q: any = new Proxy({}, { get: (_x, k: string) => {
      if (k === 'then') return (ok: any, bad: any) => Promise.resolve(run()).then(ok, bad);
      if (k === 'insert') return (x: Row) => { ins = x; return q; };
      if (k === 'upsert') return (x: Row) => { up = x; return q; };
      if (k === 'select') return (_c?: string, o?: Row) => { head = !!o?.head; return q; };
      if (k === 'eq') return (c: string, v: unknown) => { f.push((r) => r[c] === v); return q; };
      if (k === 'single' || k === 'maybeSingle') return () => { one = true; return q; };
      return () => q;
    } });
    return q;
  };
  const real = { from: (db as any).from, schema: (db as any).schema, fetch: globalThis.fetch, key: CONFIG.resendKey, cap: CONFIG.mailDailyCap };
  const mails: Row[] = [];
  Object.assign(db as any, { from, schema: () => ({ from }) });
  Object.assign(CONFIG, { resendKey: 're_test', mailDailyCap: 100 });
  globalThis.fetch = (async (u: string | URL, i?: RequestInit) => {
    if (String(u).includes('resend.com')) { mails.push(JSON.parse(String(i?.body))); return new Response('{"id":"re_1"}'); }
    return new Response('ok');
  }) as typeof fetch;
  ST.resetSettingsCache();
  try { await fn(t, mails); } finally {
    globalThis.fetch = real.fetch; Object.assign(db as any, { from: real.from, schema: real.schema });
    Object.assign(CONFIG, { resendKey: real.key, mailDailyCap: real.cap }); ST.resetSettingsCache();
  }
}
const send = (topic: string, extra: Row = {}) => sendMail(MAIL, 'عنوان', '<p>نص</p>', [], { category: 'journey', ref: `participant:${PID}`, topic, ...extra } as any);

Deno.test('بلا تعديل: الإعلام في المنصة وحدها، وما ينتظر فعلًا بريد وإشعار', () => world({}, async (t, mails) => {
  await send('stage-move');
  assertEquals([mails.length, t.participant_notifications.length, t.participant_notifications[0].emailed], [0, 1, false]);
  await send('review-returned', { noteRef: 'submission:1' });
  assertEquals([mails.length, t.participant_notifications.length, t.participant_notifications[1].emailed], [1, 2, true]);
}));

Deno.test('المضبوط هو ما يجري: بريد لما فُعّل، ولا شيء لما أُوقف، والمنصة وحدها تحفظ مهلة «ينتظرك»', () =>
  world({ 'stage-move': 'email', 'track-change': 'off', 'capstone-notes': 'platform' }, async (t, mails) => {
    await send('stage-move');
    assertEquals([mails.length, t.participant_notifications.at(-1)!.emailed], [1, true]);
    await send('track-change');
    assertEquals([mails.length, t.participant_notifications.length], [1, 1]);
    const until = new Date(Date.now() + 864e5).toISOString();
    await send('capstone-notes', { noteRef: 'capstone-return:1', actionUntil: until });
    assertEquals(mails.length, 1);
    const n = t.participant_notifications.at(-1)!;
    assertEquals([n.ref, n.action_until, n.emailed], ['capstone-return:1', until, false]);
  }));

Deno.test('المقفل والمحفوظ التالف: التذكير وتأكيد الاتفاق بريد دائمًا، واطلاع الجهة موقوف دائمًا', () =>
  world({ nudge: 'off', 'agreement-confirm': 'off', 'org-access': 'email', 'review-returned': 'off' }, async (t, mails) => {
    for (const k of ['nudge', 'agreement-confirm', 'review-returned']) await send(k);
    assertEquals(mails.length, 3);
    const before = t.participant_notifications.length;
    await send('org-access');
    assertEquals([mails.length, t.participant_notifications.length], [3, before]);
  }));

Deno.test('ملاحظة الإدارة المرئية تصل بالبريد، والداخلية لا تصل، وتنبيه النظام في المنصة وحدها', () => world({}, async (t, mails) => {
  const a = { email: 'o@x' };
  const add = (visible: boolean) => OB.advisorAdd({ email: a.email }, { participant_id: PID, kind: 'note', body: 'نص الملاحظة هنا', visible });
  await add(false);
  assertEquals([mails.length, t.participant_notifications.length], [0, 0]);
  await add(true);
  assertEquals([mails.length, t.participant_notifications.length], [1, 1]);
  await OB.record(PID, { code: 'milestone_late', ref: 'm1', title: 'معلم متأخر', body: 'نص' });
  assertEquals([mails.length, t.participant_notifications.length], [1, 2]);
}));

Deno.test('الحفظ: للمدير الأعلى والمالك، ويرفض قناة غير مسموحة، ويخزّن المخالف وحده، ويسري فورًا', () => world({}, async (t, mails) => {
  const boss = { email: 'b@x', role: 'super_admin', owner: false, method: 'passkey' } as any;
  const save = (a: any, values: Row) => ST.adminSave(a, { group: 'participant_alerts', values });
  await assertRejects(() => save({ ...boss, role: 'admin' }, { rows: {} }), Error);
  await assertRejects(() => save(boss, { rows: { nudge: 'platform' } }), Error, 'مقفل');
  await assertRejects(() => save(boss, { rows: { 'review-returned': 'off' } }), Error, 'لا يقبل');
  await assertRejects(() => save(boss, { gap_days: 0 }), Error);
  await save(boss, { rows: { 'stage-move': 'email', 'track-change': 'platform' }, gap_days: 5 });
  assertEquals(t.app_settings[0].value, { rows: { 'stage-move': 'email' }, auto_enabled: true, gap_days: 5, never_max: 2, day_max: 2 });
  assert(t.audit_log.some((r) => r.action === 'admin.settings-save' && r.entity_id === 'participant_alerts'));
  await send('stage-move');
  assertEquals(mails.length, 1);
}));

Deno.test('قراءة اللوحة: المحفوظ، ومن يحرر، وعدّ ما كُتب بلا بريد لكل تنبيه', () => world({ 'stage-move': 'email' }, async (t) => {
  t.audit_log.push({ action: 'mail.suppressed', after: { topic: 'track-change' } }, { action: 'mail.suppressed', after: { topic: 'track-change' } }, { action: 'mail.suppressed', after: { topic: 'org-access' } });
  const v = (await NC.routingState({ email: 'x', role: 'admin', owner: false } as any) as any).participant_alerts;
  assertEquals([v.values.rows, v.can_edit, v.counts, v.updated.by], [{ 'stage-move': 'email' }, false, { 'track-change': 2 }, 'o@x']);
}));
