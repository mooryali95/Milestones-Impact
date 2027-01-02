// استرداد Creem على قاعدة مزيفة بحالتها وشبكة محاكاة: الكامل يسحب الحق ويعلّم الدفعة مستردة ويرسل بريد الاسترداد،
// والجزئي يبقي الدفعة مدفوعة وحقها قائمًا ويجمع المسترد في refund_cents ويرسل بريده الجزئي، وما بلغ المدفوع منه كامل.
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
const { adminHeld, adminPaymentRemind, expireAbandoned, webhook } = await import('./payments.ts');
const { CONFIG, db } = await import('./core.ts');
const { noticesIdle } = await import('./notify.ts');
const { refundOutcome, paymentTimeline, revenueKpis, netCents } = await import('./payments-ledger.js');

const SECRET = 'whsec-test';
async function sign(raw: string) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return Array.from(new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(raw))), (b) => b.toString(16).padStart(2, '0')).join('');
}

type Row = Record<string, any>;
// جداول بحالتها: الفلاتر eq وis وin تُطبق على القراءة والتحديث، وما سواها يُتجاهل.
// rpc: 'fn' دالة settle_payment كما في ترحيل 20261204150000 (معاملة واحدة: يتعذر الحق فلا أثر)، و'missing' قبل تطبيقه.
// grantFails: إدراج الحق يتعذر (عطل في القاعدة) فيُختبر أن الدفعة لا تبقى مسوّاة بلا حق
// linkFails: ربط الحدث بدفعته (payment_events.payment_id) يتعذر
type Opts = { rpc?: 'fn' | 'missing'; grantFails?: () => boolean; linkFails?: () => boolean };
function install(tables: Record<string, Row[]>, opts: Opts = {}) {
  const grantFails = () => opts.grantFails?.() ?? false;
  const from = (table: string) => {
    const st = { op: 'select', payload: null as any, filters: [] as ((r: Row) => boolean)[], single: false, head: false };
    const rows = () => (tables[table] ||= []);
    const exec = () => {
      const hit = rows().filter((r) => st.filters.every((f) => f(r)));
      if (st.op === 'insert') {
        const list = ([] as Row[]).concat(st.payload);
        if (table === 'payment_events' && list.some((x) => rows().some((r) => r.event_id === x.event_id))) return { error: { code: '23505', message: 'duplicate' } };
        if (table === 'entitlements' && grantFails()) return { error: { code: '08006', message: 'connection lost' } };
        rows().push(...list.map((x) => ({ ...x })));
        return { error: null };
      }
      if (st.op === 'update' && table === 'payment_events' && st.payload && 'payment_id' in st.payload && opts.linkFails?.()) return { data: null, error: { code: '08006', message: 'connection lost' } };
      if (st.op === 'update') { hit.forEach((r) => Object.assign(r, st.payload)); return { data: hit.map((r) => ({ ...r })), error: null }; }
      if (st.head) return { data: null, count: table === 'mail_events' ? 0 : hit.length, error: null };
      return { data: st.single ? (hit[0] ?? null) : hit, count: hit.length, error: null };
    };
    const q: any = new Proxy({}, {
      get(_t, k: string) {
        if (k === 'then') return (ok: any, bad: any) => Promise.resolve().then(exec).then(ok, bad);
        return (...a: any[]) => {
          if (k === 'insert' || k === 'update') { st.op = k; st.payload = a[0]; }
          else if (k === 'select' && a[1]?.head) st.head = true;
          else if (k === 'eq') st.filters.push((r) => r[a[0]] === a[1]);
          else if (k === 'like') st.filters.push((r) => String(r[a[0]] ?? '').startsWith(String(a[1]).replace(/%$/, '')));
          else if (k === 'is') st.filters.push((r) => (r[a[0]] ?? null) === a[1]);
          else if (k === 'in') st.filters.push((r) => (a[1] as unknown[]).includes(r[a[0]]));
          else if (k === 'maybeSingle' || k === 'single') st.single = true;
          return q;
        };
      },
    });
    return q;
  };
  const rpc = (name: string, args: any) => Promise.resolve().then(() => {
    if (name !== 'settle_payment' || opts.rpc === 'missing') return { data: null, error: { code: 'PGRST202', message: `rpc ${name} missing` } };
    const pay = (tables.payments || []).find((r) => r.id === args.p_id && ['pending', 'expired', 'failed'].includes(r.status));
    if (!pay) return { data: false, error: null };
    if (pay.participant_id && grantFails()) return { data: null, error: { code: '08006', message: 'connection lost' } };
    const p = args.p_patch || {};
    Object.assign(pay, { status: 'paid', paid_at: new Date().toISOString(), order_id: p.order_id || pay.order_id, customer_id: p.customer_id || pay.customer_id,
      amount_cents: p.amount_cents ?? pay.amount_cents, currency: p.currency || pay.currency, ...('note' in p ? { note: p.note } : {}) });
    const ents = (tables.entitlements ||= []);
    if (pay.participant_id && !ents.some((e) => e.participant_id === pay.participant_id && e.item === pay.item && !e.revoked_at)) {
      ents.push({ id: `e_${ents.length + 1}`, participant_id: pay.participant_id, item: pay.item, source: 'paid', payment_id: pay.id, granted_by: 'creem', revoked_at: null });
    }
    return { data: true, error: null };
  });
  const saved = (db as any).schema;
  Object.assign(db as any, { from, rpc, schema: () => ({ from, rpc }) });
  return () => { delete (db as any).from; delete (db as any).rpc; (db as any).schema = saved; };
}

async function withMail<T>(fn: (mails: { to: string[]; subject: string; html: string }[]) => Promise<T>) {
  const real = globalThis.fetch;
  const mails: any[] = [];
  globalThis.fetch = ((url: string | URL, init?: RequestInit) => {
    if (String(url).includes('resend.com')) { mails.push(JSON.parse(String(init?.body))); return Promise.resolve(new Response('{"id":"re_1"}', { status: 200 })); }
    return Promise.resolve(new Response('ok', { status: 200 }));
  }) as typeof fetch;
  try { return await fn(mails); } finally { globalThis.fetch = real; }
}

const PAY_ID = '11111111-2222-4333-8444-555555555555';
const world = (over: Row = {}): Record<string, Row[]> => ({
  payments: [{ id: PAY_ID, participant_id: 'p1', item: 'program', status: 'paid', amount_cents: 9900, currency: 'USD', mode: 'live', order_id: 'ord_1', checkout_id: 'ch_1', email: 'sara@example.com', refund_cents: null, ...over }],
  entitlements: [{ id: 'e1', participant_id: 'p1', item: 'program', source: 'paid', payment_id: PAY_ID, revoked_at: null }],
  participants: [{ id: 'p1', full_name: 'سارة', email: 'sara@example.com' }],
  payment_settings: [{ id: true, enabled: true, currency: 'USD', notify: { refund: true, owner: true } }],
  certificates: [{ id: 'cert1', participant_id: 'p1', status: 'valid' }],
  payment_events: [], audit_log: [], mail_events: [],
});
const refundEvent = (id: string, amount: number | null, type = 'refund.created') => {
  const raw = JSON.stringify({ id, eventType: type, object: { id: `ref_${id}`, order: 'ord_1', checkout: 'ch_1', ...(amount == null ? {} : { refund_amount: amount }), reason: 'طلب العميل' } });
  return raw;
};
// إشعار المالك بالدفعة يُطلق بلا انتظار (ownerNoticeLater) فلا يتأخر رد الخطاف، والاختبار ينتظره
async function send(raw: string) { const r = await webhook(raw, new Headers({ 'creem-signature': await sign(raw) })); await noticesIdle(); return r; }

function setupEnv() {
  Deno.env.set('CREEM_WEBHOOK_SECRET', SECRET);
  const saved = { resendKey: CONFIG.resendKey, alertEmail: CONFIG.alertEmail };
  Object.assign(CONFIG, { resendKey: 're_test', alertEmail: 'owner@example.com' });
  return () => Object.assign(CONFIG, saved);
}

Deno.test('refundOutcome: الكامل والجزئي والمجموع والنزاع والمبلغ المجهول', () => {
  const pay = { status: 'paid', amount_cents: 9900, refund_cents: null };
  assertEquals(refundOutcome(pay, { refund_cents: 9900 }, 'refund.created'), { full: true, cents: 9900, total: 9900 });
  assertEquals(refundOutcome(pay, { refund_cents: 2000 }, 'refund.created'), { full: false, cents: 2000, total: 2000 });
  // جزئي سابق يُجمع، وما بلغ المدفوع كامل، ولا يتجاوز المدفوع
  assertEquals(refundOutcome({ ...pay, refund_cents: 2000 }, { refund_cents: 3000 }, 'refund.created'), { full: false, cents: 3000, total: 5000 });
  assertEquals(refundOutcome({ ...pay, refund_cents: 5000 }, { refund_cents: 9000 }, 'refund.created'), { full: true, cents: 9000, total: 9900 });
  // النزاع كامل دائمًا، والمبلغ المجهول كامل (السلوك السابق الآمن)
  assertEquals(refundOutcome(pay, { refund_cents: 100 }, 'dispute.created').full, true);
  assertEquals(refundOutcome(pay, { refund_cents: null }, 'refund.created'), { full: true, cents: 9900, total: 9900 });
  // دفعة مستردة كاملة: الإشعار اللاحق تكرار للكامل، فلا ينزل المسترد ولا يصير جزئيًا
  assertEquals(refundOutcome({ ...pay, status: 'refunded', refund_cents: 9900 }, { refund_cents: 100 }, 'refund.created'), { full: true, repeat: true, cents: 100, total: 9900 });
  assertEquals(refundOutcome({ ...pay, status: 'refunded', refund_cents: null }, { refund_cents: 2000 }, 'refund.created'), { full: true, repeat: true, cents: 2000, total: 9900 });
});

Deno.test('استرداد كامل: الدفعة مستردة، والحق مسحوب، والشهادة ملغاة، وأثر في السجل، وبريد الاسترداد للعميل والإدارة', async () => {
  const restoreEnv = setupEnv();
  const t = world();
  const restore = install(t);
  try {
    await withMail(async (mails) => {
      const r: any = await send(refundEvent('evt_full', 9900));
      assertEquals(r.success, true);
      const pay = t.payments[0];
      assertEquals([pay.status, pay.refund_cents, pay.refund_reason, !!pay.refunded_at], ['refunded', 9900, 'طلب العميل', true]);
      assert(t.entitlements[0].revoked_at, 'الحق مسحوب');
      assertEquals(t.entitlements[0].revoked_by, 'creem');
      assertEquals(t.certificates[0].status, 'revoked');
      const log = t.audit_log.find((a) => a.action === 'payment.refunded');
      assertEquals(log?.after, { refund_cents: 9900, total_refunded_cents: 9900, paid_cents: 9900 });
      assertEquals(t.audit_log.some((a) => a.action === 'payment.partially-refunded'), false);
      assertEquals(mails.map((m) => m.subject).sort(), ['استُردّت دفعتك', 'استرداد عملية دفع'].sort());
      const toClient = mails.find((m) => m.to[0] === 'sara@example.com')!;
      assert(toClient.html.includes('99.00 USD'));
      assert(toClient.html.includes('أُقفل ما فتحه'));
      assert(t.payment_events[0].processed_at);
      // الإشعار نفسه مكررًا: لا معالجة ثانية ولا بريد
      assertEquals(((await send(refundEvent('evt_full', 9900))) as any).duplicate, true);
      assertEquals(mails.length, 2);
    });
  } finally { restore(); restoreEnv(); }
});

Deno.test('استرداد جزئي: الدفعة تبقى مدفوعة وحقها قائم، والمسترد يُجمع، وبريد جزئي، ثم ما بلغ المدفوع يصير كاملًا', async () => {
  const restoreEnv = setupEnv();
  const t = world();
  const restore = install(t);
  try {
    await withMail(async (mails) => {
      await send(refundEvent('evt_p1', 2000));
      const pay = t.payments[0];
      assertEquals([pay.status, pay.refund_cents, pay.refunded_at ?? null, pay.note], ['paid', 2000, null, 'refund.created partial']);
      assertEquals(t.entitlements[0].revoked_at, null);
      assertEquals(t.certificates[0].status, 'valid');
      assertEquals(t.audit_log.filter((a) => a.action === 'payment.partially-refunded').map((a) => a.after), [{ refund_cents: 2000, total_refunded_cents: 2000, paid_cents: 9900 }]);
      assertEquals(t.audit_log.some((a) => a.action === 'payment.refunded'), false);
      assertEquals(mails.map((m) => m.subject).sort(), ['استرداد جزء من عملية دفع', 'استُردّ جزء من دفعتك'].sort());
      const toClient = mails.find((m) => m.to[0] === 'sara@example.com')!;
      assert(toClient.html.includes('20.00 USD') && toClient.html.includes('99.00 USD'));
      assert(!toClient.html.includes('أُقفل'), 'الحق باقٍ فلا يقول البريد أُقفل');

      // جزئي ثانٍ يُجمع
      await send(refundEvent('evt_p2', 3000));
      assertEquals([pay.status, pay.refund_cents], ['paid', 5000]);
      assertEquals(t.entitlements[0].revoked_at, null);

      // الباقي: المجموع بلغ المدفوع فصار كاملًا
      await send(refundEvent('evt_p3', 4900));
      assertEquals([pay.status, pay.refund_cents], ['refunded', 9900]);
      assert(t.entitlements[0].revoked_at);
      assertEquals(t.certificates[0].status, 'revoked');
      assertEquals(t.audit_log.find((a) => a.action === 'payment.refunded')?.after, { refund_cents: 4900, total_refunded_cents: 9900, paid_cents: 9900 });
      assertEquals(mails.filter((m) => m.subject === 'استُردّت دفعتك').length, 1);

      // الخط الزمني يذكر الجزئيين بمبالغهما
      const tl = paymentTimeline(pay, [], [], t.audit_log.map((a) => ({ ...a, created_at: '2026-11-16T09:00:00Z' })));
      const partials = tl.filter((x: any) => x.text.startsWith('استُردّ جزء'));
      assertEquals(partials.length, 2);
      assert(partials[0].detail.includes('20 دولارًا من 99 دولارًا'));
    });
  } finally { restore(); restoreEnv(); }
});

Deno.test('نزاع بعد استرداد جزئي: كامل، والحق مسحوب', async () => {
  const restoreEnv = setupEnv();
  const t = world({ refund_cents: 2000 });
  const restore = install(t);
  try {
    await withMail(async () => {
      await send(refundEvent('evt_d', 9900, 'dispute.created'));
      assertEquals(t.payments[0].status, 'refunded');
      assert(t.entitlements[0].revoked_at);
    });
  } finally { restore(); restoreEnv(); }
});

Deno.test('استرداد بمبلغ أصغر بعد استرداد كامل (نزاع): تكرار للكامل، لا ينزل المسترد ولا بريد جزئي', async () => {
  const restoreEnv = setupEnv();
  const t = world();
  const restore = install(t);
  try {
    await withMail(async (mails) => {
      await send(refundEvent('evt_d1', null, 'dispute.created'));
      const pay = t.payments[0];
      assertEquals([pay.status, pay.refund_cents], ['refunded', 9900]);
      const sent = mails.length;
      await send(refundEvent('evt_r2', 2000));
      assertEquals([pay.status, pay.refund_cents, pay.note], ['refunded', 9900, 'refund.created']);
      assertEquals(mails.length, sent, 'لا بريد ثانٍ');
      assertEquals(mails.some((m) => m.subject === 'استُردّ جزء من دفعتك' || m.subject === 'استرداد جزء من عملية دفع'), false);
      assertEquals(t.audit_log.some((a) => a.action === 'payment.partially-refunded'), false);
      assertEquals(t.audit_log.filter((a) => a.action === 'payment.refunded').at(-1)?.after?.repeat, true);
    });
  } finally { restore(); restoreEnv(); }
});

Deno.test('revenueKpis: الإيراد صافٍ بعد الجزئي، والكامل يخرج منه، والمسترد يجمع الاثنين بالمعنى نفسه', () => {
  const p = (o: Row) => ({ status: 'paid', amount_cents: 9900, refund_cents: null, ...o });
  assertEquals(revenueKpis([p({}), p({ refund_cents: 2000 })]), { revenue_cents: 17800, refunds_cents: 2000 });
  assertEquals(revenueKpis([p({}), p({ status: 'refunded', refund_cents: 9900 })]), { revenue_cents: 9900, refunds_cents: 9900 });
  assertEquals(revenueKpis([p({ status: 'pending' })]), { revenue_cents: 0, refunds_cents: 0 });
  // مسترد مسجل أكبر من المدفوع لا يجعل الصافي سالبًا
  assertEquals(netCents(p({ refund_cents: 12000 })), 0);
  assertEquals(revenueKpis([]), { revenue_cents: 0, refunds_cents: 0 });
});

// ── الدفع الزائد (المرحلة 1 من تصور مصدر السعر، 2026-11-23): يُمنح الحق، وتُعلَّم الدفعة بالمطلوب والمدفوع، وتنبيه واحد ──
const paidEvent = (id: string, payId: string, order: Row) => JSON.stringify({ id, eventType: 'checkout.completed', object: {
  id: 'ch_over', request_id: payId, mode: 'prod', product: { id: 'prod_a' }, customer: { id: 'cus_1', country: 'SA', name: 'Sara' },
  order: { id: 'ord_over', currency: 'USD', product: 'prod_a', ...order },
} });
const pendingWorld = (payId: string, over: Row = {}): Record<string, Row[]> => ({
  ...world(),
  payments: [{ id: payId, participant_id: 'p1', item: 'assessment', status: 'pending', amount_cents: 100, currency: 'USD', mode: 'live', product_id: 'prod_a', checkout_id: 'ch_over', email: 'sara@example.com', note: null, ...over }],
  entitlements: [],
  payment_settings: [{ id: true, enabled: true, currency: 'USD', notify: { receipt: true, owner: true } }],
});

Deno.test('دفع زائد: يُمنح الحق، والمطلوب محفوظ في note، وأثر payment.overpaid، وتنبيه مرة واحدة مع إعادة الإشعار', async () => {
  const restoreEnv = setupEnv();
  const id = '21111111-2222-4333-8444-555555555555';
  const t = pendingWorld(id);
  const restore = install(t);
  try {
    await withMail(async (mails) => {
      const raw = paidEvent('evt_over_1', id, { amount: 199, sub_total: 199, tax_amount: 30, amount_paid: 229 });
      assertEquals((await send(raw) as any).success, true);
      const pay = t.payments[0];
      assertEquals([pay.status, pay.amount_cents, pay.note], ['paid', 199, 'overpaid expected=100 paid=199']);
      assertEquals([pay.subtotal_cents, pay.tax_cents], [199, 30]);
      assertEquals(t.entitlements.map((e) => [e.item, e.source]), [['assessment', 'paid']]);
      assertEquals(t.audit_log.filter((a) => a.action === 'payment.overpaid').map((a) => a.after), [{ expected_cents: 100, paid_cents: 199, currency: 'USD' }]);
      const alerts = () => t.audit_log.filter((a) => a.action === 'system.alert' && a.entity_id === `payment_mismatch:${id}`);
      assertEquals(alerts().length, 1);
      assert(String(alerts()[0].after.issues[0]).includes('أعلى من 100'));
      const owner = mails.find((m) => m.subject === 'عملية دفع أعلى من المطلوب');
      assert(owner, 'إشعار المالك بعنوان الدفع الزائد');
      for (const s of ['1.00 USD', '1.99 USD', '0.30 USD', '2.29 USD', 'مُنح الحق']) assert(owner!.html.includes(s), s);
      const n = mails.length;
      // إعادة الإشعار نفسه (حجز بلا معالجة) وإشعار مكرر بمعرّف جديد: لا تنبيه ثانٍ ولا بريد ثانٍ
      t.payment_events.forEach((e) => { e.processed_at = null; });
      await send(raw);
      await send(paidEvent('evt_over_2', id, { amount: 199, sub_total: 199, tax_amount: 30, amount_paid: 229 }));
      assertEquals(alerts().length, 1);
      assertEquals(t.audit_log.filter((a) => a.action === 'payment.overpaid').length, 1);
      assertEquals(mails.length, n);
      // الاسترداد اللاحق لا يمحو علامة المطلوب
      await send(JSON.stringify({ id: 'evt_over_ref', eventType: 'refund.created', object: { id: 'ref_o', order: 'ord_over', checkout: 'ch_over', refund_amount: 99 } }));
      assert(String(t.payments[0].note).startsWith('overpaid expected=100 paid=199'), String(t.payments[0].note));
    });
  } finally { restore(); restoreEnv(); }
});

Deno.test('دفع أقل من المطلوب: يبقى معلّقًا بلا حق كما كان، ولا علامة دفع زائد؛ والمساوي بلا علامة ولا تنبيه', async () => {
  const restoreEnv = setupEnv();
  const id = '31111111-2222-4333-8444-555555555555';
  const t = pendingWorld(id, { amount_cents: 199 });
  const restore = install(t);
  try {
    await withMail(async () => {
      await send(paidEvent('evt_under', id, { amount: 100, amount_paid: 100 }));
      assertEquals([t.payments[0].status, t.entitlements.length], ['pending', 0]);
      assert(String(t.payments[0].note).startsWith('held'));
      assertEquals(t.audit_log.some((a) => a.action === 'payment.overpaid'), false);
      t.payments[0].note = null;
      await send(paidEvent('evt_equal', id, { amount: 199, amount_paid: 199 }));
      assertEquals([t.payments[0].status, t.payments[0].note, t.entitlements.length], ['paid', null, 1]);
      assertEquals(t.audit_log.some((a) => a.action === 'payment.overpaid'), false);
    });
  } finally { restore(); restoreEnv(); }
});

Deno.test('بريد «وصلنا دفعك»: المدفوع شامل الضريبة وسطر الضريبة، وبلا ضريبة سطر المدفوع وحده، وبلا amount_paid المبلغ المسجل', async () => {
  const restoreEnv = setupEnv();
  const cases: [string, Row, string[], string[]][] = [
    ['41111111-2222-4333-8444-555555555555', { amount: 199, sub_total: 199, tax_amount: 30, amount_paid: 229 }, ['المبلغ قبل الضريبة', '1.99 USD', 'الضريبة', '0.30 USD', 'المدفوع شامل الضريبة', '2.29 USD'], []],
    ['51111111-2222-4333-8444-555555555555', { amount: 199, sub_total: 199, tax_amount: 0, amount_paid: 199 }, ['المبلغ المدفوع', '1.99 USD'], ['الضريبة']],
    ['61111111-2222-4333-8444-555555555555', { amount: 199, sub_total: 199, tax_amount: 30 }, ['المبلغ', '1.99 USD'], ['الضريبة', 'المدفوع', '2.29']],
  ];
  try {
    for (const [id, order, has, lacks] of cases) {
      const t = pendingWorld(id, { amount_cents: 199 });
      const restore = install(t);
      try {
        await withMail(async (mails) => {
          await send(paidEvent(`evt_r_${id.slice(0, 2)}`, id, order));
          const m = mails.find((x) => x.subject === 'وصلنا دفعك');
          assert(m, 'بريد الإيصال');
          for (const s of has) assert(m!.html.includes(s), `${id.slice(0, 2)} ${s}`);
          for (const s of lacks) assert(!m!.html.includes(s), `${id.slice(0, 2)} بلا ${s}`);
        });
      } finally { restore(); }
    }
  } finally { restoreEnv(); }
});

// ── جاهزية الإطلاق 2026-12-04: التسوية ذرية، والاسترداد الجزئي بمفتاحه، والمطابقة اليدوية للمنتهية ──
for (const mode of ['fn', 'missing'] as const) {
  Deno.test(`تسوية ذرية (${mode === 'fn' ? 'دالة القاعدة' : 'قبل الترحيل'}): تعذّر الحق يُبقي الدفعة غير مسوّاة، وإعادة Creem للحدث نفسه تسوّيها`, async () => {
    const restoreEnv = setupEnv();
    const id = mode === 'fn' ? '71111111-2222-4333-8444-555555555555' : '81111111-2222-4333-8444-555555555555';
    const t = pendingWorld(id, { amount_cents: 199 });
    let down = true;
    const restore = install(t, { rpc: mode, grantFails: () => down });
    try {
      await withMail(async (mails) => {
        const raw = paidEvent(`evt_atomic_${mode}`, id, { amount: 199, amount_paid: 199 });
        let threw = false;
        try { await send(raw); } catch { threw = true; }
        assert(threw, 'الخطأ يصل إلى الخطاف فيرد 500 ويعيد Creem المحاولة');
        assertEquals([t.payments[0].status, t.payments[0].paid_at ?? null, t.entitlements.length], ['pending', null, 0]);
        assertEquals(t.payment_events[0].processed_at ?? null, null);
        assertEquals(mails.length, 0);
        down = false;
        assertEquals(((await send(raw)) as any).retried, true);
        assertEquals([t.payments[0].status, t.entitlements.map((e) => e.source)], ['paid', ['paid']]);
        assert(t.payment_events[0].processed_at);
        assertEquals(mails.filter((m) => m.subject === 'وصلنا دفعك').length, 1);
      });
    } finally { restore(); restoreEnv(); }
  });
}

Deno.test('تسوية سبقتها أخرى (الحالة تغيرت بين القراءة والتحديث): لا حق ثانٍ ولا بريد ثانٍ', async () => {
  const restoreEnv = setupEnv();
  const id = '91111111-2222-4333-8444-555555555555';
  const t = pendingWorld(id, { amount_cents: 199 });
  const restore = install(t, { rpc: 'fn' });
  try {
    await withMail(async (mails) => {
      await send(paidEvent('evt_race_1', id, { amount: 199, amount_paid: 199 }));
      // الإشعار الثاني قرأ الدفعة معلّقة قبل أن يسوّيها الأول: الدالة ترجع false
      const real = t.payments[0];
      t.payments[0] = { ...real, status: 'paid' };
      const n = mails.length;
      await send(paidEvent('evt_race_2', id, { amount: 199, amount_paid: 199 }));
      assertEquals(t.entitlements.length, 1);
      assertEquals(mails.length, n);
    });
  } finally { restore(); restoreEnv(); }
});

Deno.test('استرداد جزئي يُعاد بعد تعذّر جزء من معالجته، أو يصل بإشعار آخر للاسترداد نفسه: لا يُجمع مرتين ولا يُسحب الحق ولا يتكرر البريد', async () => {
  const restoreEnv = setupEnv();
  const t = world();
  const restore = install(t);
  try {
    await withMail(async (mails) => {
      const raw = refundEvent('evt_pr', 5000);
      await send(raw);
      const pay = t.payments[0];
      assertEquals([pay.status, pay.refund_cents], ['paid', 5000]);
      // إعادة Creem للحدث نفسه (لم يُعلَّم معالجًا)
      t.payment_events.forEach((e) => { e.processed_at = null; });
      await send(raw);
      assertEquals([pay.status, pay.refund_cents], ['paid', 5000]);
      assertEquals(t.entitlements[0].revoked_at, null);
      // إشعار آخر بمعرّف جديد للاسترداد نفسه (ref_evt_pr)
      await send(JSON.stringify({ id: 'evt_pr_again', eventType: 'refund.created', object: { id: 'ref_evt_pr', order: 'ord_1', checkout: 'ch_1', refund_amount: 5000 } }));
      assertEquals([pay.status, pay.refund_cents], ['paid', 5000]);
      assertEquals(t.entitlements[0].revoked_at, null);
      assertEquals(mails.filter((m) => m.subject === 'استُردّ جزء من دفعتك').length, 2, 'إعادة الحدث نفسه وحدها قد تكرر البريد، والإشعار الآخر لا');
      // استرداد جديد حقيقي يُجمع
      await send(refundEvent('evt_pr2', 2000));
      assertEquals([pay.status, pay.refund_cents], ['paid', 7000]);
    });
  } finally { restore(); restoreEnv(); }
});

Deno.test('refundedBefore وrefundKey: كل استرداد مرة بمفتاحه، والحالي خارج المجموع، والنزاع خارجه', async () => {
  const { refundedBefore, refundKey } = await import('./payments-ledger.js');
  const ev = (event_id: string, id: string, amount: number, type = 'refund.created') => ({ event_id, type, payload: { object: { id, refund_amount: amount } } });
  assertEquals(refundKey('e1', 'refund.created', { id: 'ref_1' }), 'refund:ref_1');
  assertEquals(refundKey('e1', 'refund.created', { id: 'ch_1' }), 'event:e1');
  assertEquals(refundKey('e1', 'dispute.created', { id: 'dp_1' }), 'event:e1');
  const rows = [ev('e1', 'ref_1', 2000), ev('e1b', 'ref_1', 2000), ev('e2', 'ref_2', 3000), ev('e3', 'dp_1', 9900, 'dispute.created')];
  assertEquals(refundedBefore(rows, 'refund:ref_9'), 5000);
  assertEquals(refundedBefore(rows, 'refund:ref_2'), 2000);
  assertEquals(refundedBefore([], 'refund:ref_1'), 0);
  // prior يقدَّم على refund_cents المخزن (المضاعف من قبل)
  assertEquals(refundOutcome({ status: 'paid', amount_cents: 9900, refund_cents: 10000 }, { refund_cents: 2000 }, 'refund.created', 2000), { full: false, cents: 2000, total: 4000 });
});

Deno.test('المطابقة اليدوية: المنتهية التي دُفعت في Creem تُسوّى، والمسوّاة ترفض بـ 409', async () => {
  const restoreEnv = setupEnv();
  const { adminReconcile } = await import('./payments.ts');
  const admin = { email: 'owner@example.com', role: 'super_admin', method: 'passkey' } as any;
  const id = 'a1111111-2222-4333-8444-555555555555';
  const t = pendingWorld(id, { status: 'expired', amount_cents: 199 });
  const restore = install(t, { rpc: 'fn' });
  const real = globalThis.fetch;
  Deno.env.set('CREEM_API_KEY', 'creem_test_x');
  globalThis.fetch = ((url: string | URL) => {
    if (String(url).includes('/v1/checkouts')) return Promise.resolve(new Response(JSON.stringify({ status: 'completed', mode: 'test', order: { id: 'ord_exp', amount: 199, currency: 'USD', product: 'prod_a' } }), { status: 200 }));
    return Promise.resolve(new Response('{"id":"re_1"}', { status: 200 }));
  }) as typeof fetch;
  try {
    t.payments[0].mode = 'test';
    const r: any = await adminReconcile(admin, { id });
    await noticesIdle();
    assertEquals([r.success, r.status, r.settled], [true, 'completed', true]);
    assertEquals([t.payments[0].status, t.entitlements.length], ['paid', 1]);
    assertEquals(t.audit_log.find((a) => a.action === 'payment.reconcile')?.after, { status: 'completed', from: 'expired', settled: true });
    let code = '';
    try { await adminReconcile(admin, { id }); } catch (e) { code = (e as any).code; }
    assertEquals(code, 'not_pending');
  } finally { globalThis.fetch = real; Deno.env.delete('CREEM_API_KEY'); restore(); restoreEnv(); }
});

Deno.test('تعذّر ربط إشعار الاسترداد بدفعته: المعالجة تسقط ويعيدها Creem، فلا يخرج استرداد من المجموع ويُكمل ما بعده الاسترداد كاملًا', async () => {
  const restoreEnv = setupEnv();
  const t = world();
  let broken = true;
  const restore = install(t, { linkFails: () => broken });
  try {
    await withMail(async () => {
      const raw = refundEvent('evt_l1', 5000);
      let threw = false;
      try { await send(raw); } catch { threw = true; }
      assert(threw, 'تعذّر الربط يُسقط المعالجة');
      const pay = t.payments[0];
      assertEquals([pay.status, pay.refund_cents], ['paid', null]);
      assertEquals(t.payment_events.find((e) => e.event_id === 'evt_l1')?.processed_at ?? null, null);
      // Creem يعيد الحدث نفسه والربط عاد
      broken = false;
      await send(raw);
      assertEquals([pay.status, pay.refund_cents], ['paid', 5000]);
      assertEquals(t.payment_events.find((e) => e.event_id === 'evt_l1')?.payment_id, PAY_ID);
      // الباقي يُكمل الاسترداد ويُسحب الحق
      await send(refundEvent('evt_l2', 4900));
      assertEquals([pay.status, pay.refund_cents], ['refunded', 9900]);
      assert(t.entitlements[0].revoked_at, 'الحق مسحوب');
    });
  } finally { restore(); restoreEnv(); }
});

// ── الدفعة المعلّقة: وصل مالها ولم يطابق المطلوب، فتبقى حتى تقرر الإدارة ──
const ADMIN: any = { email: 'admin@example.com', role: 'super_admin', method: 'passkey' };
const heldEvent = (id: string, order: Row = {}) => JSON.stringify({ id, eventType: 'checkout.completed', object: { id: 'ch_1', request_id: PAY_ID, mode: 'live', product: 'prod_1',
  order: { id: 'ord_9', amount: 5000, amount_paid: 5750, tax_amount: 750, currency: 'USD', product: 'prod_1', ...order }, customer: { id: 'cus_1' } } });
const heldWorld = () => { const t = world({ status: 'pending', order_id: null, product_id: 'prod_1' }); t.entitlements = []; t.payments[0].note = null; return t; };
const code = async (p: Promise<unknown>) => { try { await p; return 'ok'; } catch (e) { return (e as any).code || (e as Error).message; } };

Deno.test('المعلّقة: القبول يفتح الحق بالمدفوع فعلًا ويدخل الإيراد، ولا يُقرَّر مرتين، والاسترداد بعده يسحب الحق', async () => {
  const restoreEnv = setupEnv();
  const t = heldWorld();
  const restore = install(t, { rpc: 'fn' });
  try {
    await withMail(async (mails) => {
      await send(heldEvent('evt_low'));
      const pay = t.payments[0];
      assertEquals([pay.status, pay.note, t.entitlements.length], ['pending', 'held: المبلغ 5000 أقل من 9900', 0]);
      assertEquals(await code(adminPaymentRemind(ADMIN, { id: PAY_ID })), 'held');
      assertEquals(await adminHeld(ADMIN, { id: PAY_ID, decision: 'accept' }), { success: true, decision: 'accept' });
      assertEquals([pay.status, pay.amount_cents, pay.order_id, pay.note], ['paid', 5000, 'ord_9', 'accepted: المبلغ 5000 أقل من 9900']);
      assertEquals(t.entitlements.filter((e) => !e.revoked_at).length, 1);
      assert(t.audit_log.some((a) => a.action === 'payment.held-accepted' && a.actor === ADMIN.email));
      assertEquals(await code(adminHeld(ADMIN, { id: PAY_ID, decision: 'close' })), 'not_held');
      await noticesIdle();
      assert(mails.length >= 1);
      await send(JSON.stringify({ id: 'evt_back', eventType: 'refund.created', object: { id: 'ref_9', order: 'ord_9', checkout: 'ch_1', refund_amount: 5000 } }));
      assertEquals([pay.status, t.entitlements.filter((e) => !e.revoked_at).length], ['refunded', 0]);
    });
  } finally { restore(); restoreEnv(); }
});

Deno.test('المعلّقة: الإغلاق بلا حق ولا إيراد وسببها باقٍ، والقارئ لا يقرر، والتجريبية على حقيقية لا تُقبل', async () => {
  const restoreEnv = setupEnv();
  const t = heldWorld();
  const restore = install(t, { rpc: 'fn' });
  try {
    await withMail(async () => {
      await send(heldEvent('evt_low'));
      assert(await code(adminHeld({ email: 'v@example.com', role: 'viewer', method: 'passkey' } as any, { id: PAY_ID, decision: 'close' })) !== 'ok');
      assertEquals(t.payments[0].status, 'pending');
      assertEquals(await adminHeld(ADMIN, { id: PAY_ID, decision: 'close' }), { success: true, decision: 'close' });
      assertEquals([t.payments[0].status, t.payments[0].note, t.entitlements.length], ['failed', 'closed: المبلغ 5000 أقل من 9900', 0]);
      assertEquals(await code(adminHeld(ADMIN, { id: PAY_ID, decision: 'accept' })), 'not_held');
      // حدث تجريبي على عملية حقيقية
      Object.assign(t.payments[0], { status: 'pending', note: 'held: الوضع test لا live' });
      const ev = JSON.parse(heldEvent('evt_test')); ev.object.mode = 'test';
      t.payment_events.push({ event_id: 'evt_test', type: 'checkout.completed', payment_id: PAY_ID, payload: ev, received_at: '2999-01-01' });
      t.payment_events.splice(0, 1);
      assertEquals(await code(adminHeld(ADMIN, { id: PAY_ID, decision: 'accept' })), 'not_acceptable');
      assertEquals(t.entitlements.length, 0);
      // عملة أخرى: لا تُجمع مع الإيراد فلا تُقبل من هنا
      Object.assign(t.payments[0], { note: 'held: العملة SAR لا USD' });
      t.payment_events[0].payload = JSON.parse(heldEvent('evt_sar', { amount: 37100, currency: 'SAR' }));
      assertEquals(await code(adminHeld(ADMIN, { id: PAY_ID, decision: 'accept' })), 'not_acceptable');
      assertEquals(t.payments[0].status, 'pending');
    });
  } finally { restore(); restoreEnv(); }
});

Deno.test('المعلّقة: ما استُرد كله يخرجها من «ينتظرني» بلا حق، وما استُرد بعضه يبقيها، ولا تنتهي بمرور الأيام', async () => {
  const restoreEnv = setupEnv();
  const t = heldWorld();
  const restore = install(t, { rpc: 'fn' });
  const back = (id: string, amount: number) => JSON.stringify({ id, eventType: 'refund.created', object: { id: `ref_${id}`, order: 'ord_9', checkout: 'ch_1', refund_amount: amount } });
  try {
    await withMail(async (mails) => {
      await send(heldEvent('evt_low'));
      const pay = t.payments[0];
      pay.created_at = '2020-01-01T00:00:00Z';
      assertEquals(await expireAbandoned(), { expired: 0 });
      await send(back('r1', 2000));
      assertEquals([pay.status, pay.note, pay.refund_cents], ['pending', 'held: المبلغ 5000 أقل من 9900', 2000]);
      await send(back('r2', 3000));
      assertEquals([pay.status, pay.refund_cents, pay.amount_cents], ['refunded', 5000, 5000]);
      // لم تدخل الإيراد فلا تُعدّ في المسترد منه، ولا يقال لصاحبها إن شيئًا بقي أو أُقفل
      assertEquals(revenueKpis([pay]), { revenue_cents: 0, refunds_cents: 0 });
      assertEquals(mails.filter((m) => m.to[0] === 'sara@example.com').length, 2);
      assert(!mails.some((m) => /ما فتحه هذا الدفع|99\.00/.test(m.html)));
      assertEquals(t.audit_log.find((a) => a.action === 'payment.partially-refunded')?.after.paid_cents, 5000);
      assertEquals(await code(adminHeld(ADMIN, { id: PAY_ID, decision: 'accept' })), 'not_held');
      assertEquals(t.entitlements.length, 0);
    });
  } finally { restore(); restoreEnv(); }
});

Deno.test('المعلّقة: تسويتها بإشعار صحيح تمحو ملاحظة التعليق، وما أُغلق لا يعود معلّقًا بالسبب نفسه', async () => {
  const restoreEnv = setupEnv();
  const t = heldWorld();
  const restore = install(t, { rpc: 'fn' });
  try {
    await withMail(async () => {
      await send(heldEvent('evt_low'));
      await adminHeld(ADMIN, { id: PAY_ID, decision: 'close' });
      await send(heldEvent('evt_low2'));
      assertEquals(t.payments[0].note, 'closed: المبلغ 5000 أقل من 9900');
      Object.assign(t.payments[0], { status: 'pending', note: 'held: بلا مبلغ' });
      await send(heldEvent('evt_full', { amount: 9900 }));
      assertEquals([t.payments[0].status, t.payments[0].note, t.entitlements.length], ['paid', null, 1]);
    });
  } finally { restore(); restoreEnv(); }
});

Deno.test('ما أغلقته الإدارة ثم استُرد من Creem: يصير مستردًا بما دُفع فعلًا، والمعلّقة لحساب محذوف لا تُقبل', async () => {
  const restoreEnv = setupEnv();
  const t = heldWorld();
  const restore = install(t, { rpc: 'fn' });
  try {
    await withMail(async () => {
      await send(heldEvent('evt_low'));
      const pay = t.payments[0];
      pay.participant_id = null;
      assertEquals(await code(adminHeld(ADMIN, { id: PAY_ID, decision: 'accept' })), 'not_acceptable');
      pay.participant_id = 'p1';
      await adminHeld(ADMIN, { id: PAY_ID, decision: 'close' });
      await send(JSON.stringify({ id: 'r1', eventType: 'refund.created', object: { id: 'ref_r1', order: 'ord_9', checkout: 'ch_1', refund_amount: 5000 } }));
      assertEquals([pay.status, pay.refund_cents, pay.amount_cents, t.entitlements.length], ['refunded', 5000, 5000, 0]);
      // شهادته من دفع آخر: لا يلغيها استرداد ما لم يُفتح به شيء، ولا نزاع بعده
      assertEquals([t.certificates[0].status, pay.note], ['valid', 'returned: المبلغ 5000 أقل من 9900']);
      await send(JSON.stringify({ id: 'd1', eventType: 'dispute.created', object: { id: 'dis_1', order: 'ord_9', checkout: 'ch_1' } }));
      assertEquals([t.certificates[0].status, revenueKpis([pay]).refunds_cents], ['valid', 0]);
    });
  } finally { restore(); restoreEnv(); }
});

// ── نسخة ما قُرئ والملاحظة مع القرار ──
const { adminPayment } = await import('./payments.ts');
const heldSeen = async () => (await adminPayment(ADMIN, { id: PAY_ID }) as any).held_seen as string;
Deno.test('المعلّقة: ما تغيّر سببه أو المسترد أو مبلغه بعد القراءة يُرد قبوله وإغلاقه بلا كتابة ولا بريد', async () => {
  const restoreEnv = setupEnv();
  for (const rpc of ['fn', 'missing'] as const) for (const decision of ['accept', 'close']) {
    const t = heldWorld();
    const restore = install(t, { rpc });
    try {
      await withMail(async (mails) => {
        await send(heldEvent('evt_low'));
        const pay = t.payments[0], seen = await heldSeen(), order = t.payment_events[0].payload.object.order;
        assert(/^[0-9a-f]{32}$/.test(seen));
        for (const [turn, undo] of [[() => { pay.refund_cents = 2000; }, () => { pay.refund_cents = null; }], [() => { pay.note = 'held: المبلغ 4000 أقل من 9900'; }, () => { pay.note = 'held: المبلغ 5000 أقل من 9900'; }],
          [() => { order.amount = 4000; }, () => { order.amount = 5000; }]]) {
          turn();
          const was = structuredClone(pay), logs = t.audit_log.length; mails.length = 0;
          assertEquals(await code(adminHeld(ADMIN, { id: PAY_ID, decision, seen, note: 'سبب القرار' })), 'stale_seen');
          await noticesIdle();
          assertEquals([pay, t.audit_log.length, mails.length, t.entitlements.length], [was, logs, 0, 0]);
          undo();
        }
        assertEquals(await adminHeld(ADMIN, { id: PAY_ID, decision, seen, note: `  ${'س'.repeat(1200)}` }), { success: true, decision });
        assertEquals([pay.status, pay.admin_note], [decision === 'accept' ? 'paid' : 'failed', 'س'.repeat(1000)]);
        const row = t.audit_log.find((x) => x.action === `payment.held-${decision === 'accept' ? 'accepted' : 'closed'}`);
        assertEquals(row?.after.reason, 'س'.repeat(1000));
        assertEquals(await heldSeen(), null, 'ما قُرّر فيه لا رمز له');
        // قُرّر فيها: ليس نسخة أحدث
        assertEquals(await code(adminHeld(ADMIN, { id: PAY_ID, decision, seen })), 'not_held');
      });
    } finally { restore(); }
  }
  restoreEnv();
});
Deno.test('المعلّقة: قرار بلا ملاحظة لا يمس ملاحظة الإدارة القائمة ولا يكتب سببًا', async () => {
  const restoreEnv = setupEnv();
  const t = heldWorld();
  const restore = install(t, { rpc: 'fn' });
  try {
    await withMail(async () => {
      await send(heldEvent('evt_low'));
      t.payments[0].admin_note = 'سابقة';
      await adminHeld(ADMIN, { id: PAY_ID, decision: 'accept', note: '  ' });
      assertEquals([t.payments[0].status, t.payments[0].admin_note], ['paid', 'سابقة']);
      assert(!('reason' in t.audit_log.find((x) => x.action === 'payment.held-accepted')!.after));
    });
  } finally { restore(); restoreEnv(); }
});
Deno.test('المعلّقة: تعذّر حفظ سبب القبول يوقف القرار، فلا يُفتح حق بسبب ضائع', async () => {
  const restoreEnv = setupEnv();
  const t = heldWorld();
  const restore = install(t, { rpc: 'fn' });
  try {
    await withMail(async () => {
      await send(heldEvent('evt_low'));
      Object.defineProperty(t.payments[0], 'admin_note', { enumerable: true, configurable: true, get: () => null, set: () => { throw new Error('down'); } });
      assert(await code(adminHeld(ADMIN, { id: PAY_ID, decision: 'accept', note: 'سبب مكتوب' })) !== 'ok');
      assertEquals([t.payments[0].status, t.entitlements.length, t.audit_log.some((a) => a.action === 'payment.held-accepted')], ['pending', 0, false]);
    });
  } finally { restore(); restoreEnv(); }
});
