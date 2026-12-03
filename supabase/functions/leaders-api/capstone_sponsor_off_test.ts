// قرار المالك 2026-12-02: الاعتماد للمستشار أو الخبير وحده، وتأييد الراعي مفتاح إعداد مطفأ افتراضيًا (sponsor_endorsement).
// يُخفى المسار ولا يُحذف: لا دعوة ولا تذكير، ورابط قديم بعد الاعتماد يشكر، وزر «اعتماد المقبولة المعلقة» يعرض العدد أولًا.
import './_test_env.ts';
import { assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake, withNet } from './_fake_db.ts';
const X = await import('./capstone.ts');
const { CONFIG, hash } = await import('./core.ts');
const { capstoneConfig, capstoneSettingsDiff, SPONSOR_LINK_APPROVED_AR, STATUS_TITLES } = await import('./capstone.js');
const { holdBeforeApproval, PASS_FORMULA } = await import('./pass.js');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const DAY = 864e5;
const iso = (ms: number) => new Date(Date.now() + ms).toISOString();
const TOKEN = 'sponsor-token-off-0123456789-abcdef';

async function world(caps: Row[], programs: Row[] = []) {
  const tables: Record<string, Row[]> = {
    participants: caps.map((c, i) => ({ id: c.participant_id, full_name: `قائد ${i}`, email: `l${i}@example.sa`, is_demo: false, is_test: false, status: 'active' })),
    participant_emails: [], capstones: caps, programs, consent_events: [], audit_log: [], mail_events: [], mail_queue: [], points_ledger: [],
  };
  installFake(tables, { embed: (t, r, all) => (t === 'capstones' ? { participants: all.participants.find((x) => x.id === r.participant_id) || null } : null) });
  return tables;
}

Deno.test('المفتاح مطفأ افتراضيًا، ويُحفظ حين يُفعَّل وحده، و«مقبولة» تُسمى مقيَّمة', () => {
  assertEquals(capstoneConfig(null).sponsor_endorsement, false);
  assertEquals(capstoneConfig({ sponsor_endorsement: true }).sponsor_endorsement, true);
  assertEquals(capstoneSettingsDiff({ sponsor_endorsement: false }), {});
  assertEquals(capstoneSettingsDiff({ sponsor_endorsement: true }), { sponsor_endorsement: true });
  assertEquals(STATUS_TITLES.accepted, 'مقيَّمة');
});

Deno.test('الخيار الأول: ما دون العتبة في الصيغة المركّبة يبقى مقيَّمًا ما دامت نافذة إعادة التقديم مفتوحة، ثم يُعتمد', () => {
  const cfg = { doc_threshold: 60, resubmit_days: 14, appeal_days: 7 };
  const cap = { status: 'accepted', score: 50, reviewed_at: '2026-12-01T10:00:00Z' };
  assertEquals(holdBeforeApproval(cap, {}, cfg, '2026-12-05', PASS_FORMULA.combined), true);
  assertEquals(holdBeforeApproval(cap, {}, cfg, '2026-12-20', PASS_FORMULA.combined), false, 'انقضت النافذة');
  assertEquals(holdBeforeApproval({ ...cap, score: 80 }, {}, cfg, '2026-12-10', PASS_FORMULA.combined), false, 'فوق العتبة يُعتمد بعد نافذة التظلم (قرار المالك 2026-12-03)');
  assertEquals(holdBeforeApproval(cap, {}, cfg, '2026-12-05', PASS_FORMULA.legacy), false, 'الصيغة القائمة بلا حق إعادة تقديم');
  assertEquals(holdBeforeApproval(cap, { resubmission: { used: true } }, cfg, '2026-12-10', PASS_FORMULA.combined), false, 'استُعمل الحق');
  assertEquals(holdBeforeApproval({ ...cap, score: 80 }, { appeal: { status: 'open' } }, cfg, '2026-12-05', PASS_FORMULA.combined), true, 'التظلم المفتوح يُبقيها');
  assertEquals(holdBeforeApproval(cap, {}, cfg, '2026-12-05', PASS_FORMULA.combined, true), false, 'التقييم الختامي مجمد');
});

Deno.test('المفتاح مطفأ: لا تذكير للراعي، وتبقى الدعوة وسجلها كما هما', async () => {
  const saved = { resendKey: CONFIG.resendKey, mailDailyCap: CONFIG.mailDailyCap };
  Object.assign(CONFIG, { resendKey: 're_test', mailDailyCap: 100 });
  try {
    const tables = await world([{ participant_id: U(920001), status: 'accepted', sponsor_status: 'pending', sponsor_email: 's@example.sa', sponsor_token_hash: 'h',
      sponsor_invited_at: iso(-15 * DAY), sponsor_expires_at: iso(5 * DAY), sponsor_reminded_at: null }]);
    const r = await withNet(() => X.sponsorReminders());
    assertEquals(r.reminded, 0);
    assertEquals(tables.capstones[0].sponsor_token_hash, 'h');
    assertEquals(tables.capstones[0].sponsor_status, 'pending');
  } finally { Object.assign(CONFIG, saved); }
});

Deno.test('رابط راعٍ قديم بعد اعتماد المبادرة يشكر ولا يطلب قرارًا', async () => {
  await world([{ participant_id: U(920002), status: 'approved', sponsor_status: 'pending', sponsor_email: 's@example.sa', sponsor_token_hash: await hash(TOKEN),
    sponsor_invited_at: iso(-3 * DAY), sponsor_expires_at: iso(18 * DAY) }]);
  await assertRejects(() => X.sponsorGet({ t: TOKEN }), Error, SPONSOR_LINK_APPROVED_AR);
});

Deno.test('اعتماد المقبولة المعلقة: العدد قبل التنفيذ، ويستثني برنامجًا أبقى تأييد الراعي', async () => {
  await world([
    { participant_id: U(920003), status: 'accepted', sponsor_status: 'pending', score: 70, reviewed_at: iso(-2 * DAY) },
    { participant_id: U(920004), status: 'accepted', sponsor_status: 'expired', score: 75, reviewed_at: iso(-30 * DAY) },
    { participant_id: U(920005), status: 'approved', sponsor_status: null, score: 90 },
  ]);
  const r: any = await X.adminApprovePending({ email: 'a@example.sa' } as any, { dry: true });
  assertEquals([r.count, r.held], [2, 0]);
  await world([{ participant_id: U(920006), status: 'accepted', sponsor_status: 'pending', score: 70 }], [{ id: 'p', is_default: true, capstone_settings: { sponsor_endorsement: true } }]);
  const kept: any = await X.adminApprovePending({ email: 'a@example.sa' } as any, { dry: true });
  assertEquals(kept.count, 0);
});

Deno.test('المجدول الأسبوعي: يختار ما أبقاه مسار القبول وحده ولو رفضه راعٍ قبلًا، ولا يمس المقبولات السابقة', async () => {
  assertEquals(X.heldByAccept({ status: 'accepted', sponsor_status: 'declined', doc_options: { review: { held_at: iso(-40 * DAY) } } }), true);
  assertEquals(X.heldByAccept({ status: 'accepted', sponsor_status: null, doc_options: {} }), false);
  const tables = await world([{ participant_id: U(920008), status: 'accepted', sponsor_status: null, score: 80, reviewed_at: iso(-40 * DAY) }]);
  const r = await X.settleHeldAccepted();
  assertEquals(r.approved, 0, 'المقبولة السابقة لزر الإدارة بعد عرض العدد');
  assertEquals(tables.capstones[0].status, 'accepted');
  assertEquals(tables.audit_log.filter((x) => x.action === 'capstone.approve-held').length, 0);
});
