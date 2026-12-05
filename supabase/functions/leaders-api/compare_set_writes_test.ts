// كتابة بشرط الحالة نفسها (compare and set) بعد قراءة منفصلة، وإشعار المركز لا يتكرر للمرجع نفسه.
// كان قرار الراعي في تأكيد الأثر (tracking.verifySubmit) وتقدير المقيّم (impact.raterSubmit) يقرآن الحالة ثم يكتبان بالمعرّف
// وحده، فطلبان متزامنان يمران معًا (قرار يكتب فوق قرار، وتقدير فوق رابط أُلغي)، وكان notifyParticipant يكتب الإشعار
// نفسه مرتين حين يُعاد البريد نفسه. التزامن يُحاكى بتغيير الصف لحظة الكتابة (fail في _fake_db.ts يسبق التصفية)
import './_test_env.ts';
import { assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake, withNet } from './_fake_db.ts';
const T = await import('./tracking.ts');
const { raterSubmit } = await import('./impact.ts');
const { CONFIG, hash, sendMail } = await import('./core.ts');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const P = U(930001), UPD = U(930002), RID = U(930003);
const TOKEN = 'compare-set-token-0123456789-abcdef';
const iso = (ms: number) => new Date(Date.now() + ms).toISOString();

// ── تأكيد الأثر من الراعي ──
async function verifyWorld() {
  const tables: Record<string, Row[]> = {
    participants: [{ id: P, full_name: 'قائد', email: 'lead@example.sa', is_demo: false, is_test: false }],
    capstone_updates: [{ id: UPD, participant_id: P, verify_status: 'pending', verify_email: 'boss@example.sa', verify_token_hash: await hash(TOKEN), verify_expires_at: iso(5 * 864e5) }],
    consent_events: [], audit_log: [], mail_events: [], mail_queue: [], points_ledger: [], participant_notifications: [], participant_mail_prefs: [],
  };
  return tables;
}

Deno.test('تأكيد الأثر: قرار ثانٍ متزامن لا يكتب فوق الأول، ويُرد «سُجّل قرارك» بلا أثر', async () => {
  const tables = await verifyWorld();
  let raced = false;
  // طلب آخر سجّل «اعتراض» بين قراءة هذا الطلب وكتابته
  const w = installFake(tables, {
    fail: (t, op) => {
      if (t === 'capstone_updates' && op.kind === 'update' && !raced) { raced = true; Object.assign(tables.capstone_updates[0], { verify_status: 'disputed', verify_note: 'لا تطابق' }); }
      return null;
    },
  });
  try {
    const e: any = await assertRejects(() => withNet(() => T.verifySubmit({ t: TOKEN, decision: 'confirm' })));
    assertEquals([e.status, e.code], [409, 'done']);
    assertEquals([tables.capstone_updates[0].verify_status, tables.capstone_updates[0].verify_note], ['disputed', 'لا تطابق']);
    assertEquals(tables.audit_log.filter((x) => String(x.action).startsWith('tracking.verify-')).length, 0);
  } finally { w.restore(); }
});

Deno.test('تأكيد الأثر بلا تزامن: يُكتب القرار كما كان', async () => {
  const tables = await verifyWorld();
  const w = installFake(tables);
  try {
    const r: any = await withNet(() => T.verifySubmit({ t: TOKEN, decision: 'dispute', note: 'الأرقام لا تطابق' }));
    assertEquals([r.success, r.decision], [true, 'disputed']);
    assertEquals(tables.capstone_updates[0].verify_status, 'disputed');
  } finally { w.restore(); }
});

// ── تقدير المقيّم ──
async function raterWorld() {
  const tables: Record<string, Row[]> = {
    app_settings: [],
    raters: [{ id: RID, phase: 'pre', cycle_id: null, participant_id: P, instrument_id: 'i1', relation: 'peer', full_name: 'زميل', status: 'invited',
      token_hash: await hash(TOKEN), token_hashes: [], expires_at: iso(864e5), opened_at: null, participants: { full_name: 'قائد' } }],
    questions: [], audit_log: [], consent_events: [],
  };
  return tables;
}

for (const [label, after] of [['أرسله طلب آخر', 'submitted'], ['ألغته الإدارة', 'revoked']] as const) {
  Deno.test(`تقدير المقيّم: رابط ${label} بين القراءة والكتابة لا يُكتب فوقه`, async () => {
    const tables = await raterWorld();
    let raced = false;
    const w = installFake(tables, {
      fail: (t, op) => {
        if (t === 'raters' && op.kind === 'update' && !raced) { raced = true; Object.assign(tables.raters[0], { status: after, answers: after === 'submitted' ? { first: true } : undefined }); }
        return null;
      },
    });
    try {
      const e: any = await assertRejects(() => raterSubmit({ t: TOKEN, contact_freq: 'weekly', answers: {} }));
      assertEquals(e.status, 409);
      assertEquals(tables.raters[0].status, after);
      assertEquals(tables.raters[0].answers, after === 'submitted' ? { first: true } : undefined);
      assertEquals(tables.audit_log.filter((x) => x.action === 'rater.submit').length, 0);
    } finally { w.restore(); }
  });
}

Deno.test('تقدير المقيّم بلا تزامن: يُحفظ كما كان', async () => {
  const tables = await raterWorld();
  const w = installFake(tables);
  try {
    assertEquals(await raterSubmit({ t: TOKEN, contact_freq: 'weekly', answers: {} }), { success: true });
    assertEquals([tables.raters[0].status, tables.raters[0].contact_freq], ['submitted', 'weekly']);
  } finally { w.restore(); }
});

// ── إشعار المركز للمرجع نفسه ──
const HTML = '<html><body><p>وصلنا دفعك</p></body></html>';
function withMail<T>(fn: () => Promise<T>) {
  const saved = { resendKey: CONFIG.resendKey, mailDailyCap: CONFIG.mailDailyCap, alertEmail: CONFIG.alertEmail };
  Object.assign(CONFIG, { resendKey: 're_test', mailDailyCap: 80, alertEmail: '' });
  return fn().finally(() => Object.assign(CONFIG, saved));
}
const notesWorld = (): Record<string, Row[]> => ({ participants: [{ id: P, email: 'lead@example.sa', is_demo: false }], participant_mail_prefs: [], participant_notifications: [], mail_events: [], mail_queue: [], audit_log: [] });

Deno.test('الإشعار نفسه للمرجع نفسه في المهلة القصيرة: صف واحد في المركز، والبريد يُرسل كما كان', async () => {
  const t = notesWorld();
  const w = installFake(t);
  try {
    await withMail(() => withNet(async (calls) => {
      await sendMail('lead@example.sa', 'جلستك غدًا', HTML, [], { category: 'sessions', ref: `participant:${P}` });
      await sendMail('lead@example.sa', 'جلستك غدًا', HTML, [], { category: 'sessions', ref: `participant:${P}` });
      assertEquals(calls.filter((c) => c.url.includes('resend.com')).length, 2);
    }));
    assertEquals(t.participant_notifications.length, 1);
  } finally { w.restore(); }
});

Deno.test('ما يختلف عنوانه أو مرجعه أو بلا مرجع أو بعد المهلة: يُكتب كل إشعار كما كان', async () => {
  const t = notesWorld();
  const w = installFake(t);
  try {
    await withMail(() => withNet(async () => {
      await sendMail('lead@example.sa', 'جلستك غدًا', HTML, [], { category: 'sessions', ref: `participant:${P}` });
      await sendMail('lead@example.sa', 'جلستك بعد ساعة', HTML, [], { category: 'sessions', ref: `participant:${P}` });
      await sendMail('lead@example.sa', 'جلستك غدًا', HTML, [], { category: 'sessions', ref: 'other' });
      await sendMail('lead@example.sa', 'جلستك غدًا', HTML, [], { category: 'sessions' });
      await sendMail('lead@example.sa', 'جلستك غدًا', HTML, [], { category: 'sessions' });
      t.participant_notifications[0].created_at = new Date(Date.now() - 3 * 36e5).toISOString();
      await sendMail('lead@example.sa', 'جلستك غدًا', HTML, [], { category: 'sessions', ref: `participant:${P}` });
    }));
    assertEquals(t.participant_notifications.length, 6);
  } finally { w.restore(); }
});
