// ملخص المنسق الأسبوعي يحمل المقيّمين المنتظرين فعلًا: كان weeklyReports يقرأ raters_pending من dashboardFor،
// وهي لا تعيدها (تضيفها dashboard وحدها)، فبقي القسم فارغًا دائمًا. الآن بالحساب نفسه الذي تعرضه اللوحة (ratersPendingFor).
// قاعدة في الذاكرة وشبكة محاكاة (_fake_db.ts)، ولا يخرج طلب حقيقي.
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake, resendCalls, withNet } from './_fake_db.ts';
const { CONFIG } = await import('./core.ts');
const CO = await import('./coordinator.ts');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const iso = (ms: number) => new Date(Date.now() + ms).toISOString();

async function withMail<T>(fn: () => Promise<T>) {
  const saved = { resendKey: CONFIG.resendKey, mailDailyCap: CONFIG.mailDailyCap, alertEmail: CONFIG.alertEmail };
  Object.assign(CONFIG, { resendKey: 're_test', mailDailyCap: 100, alertEmail: '' });
  try { return await fn(); } finally { Object.assign(CONFIG, saved); }
}

function world(permissions: Row | null, failRaters = false) {
  const ORG = U(991010), C1 = U(991011), P1 = U(991012), R1 = U(991013);
  const t: Record<string, Row[]> = {
    mail_queue: [], mail_events: [], audit_log: [], participant_notifications: [], participant_mail_prefs: [],
    organizations: [{ id: ORG, name: 'جهة الاختبار', status: 'active' }],
    programs: [{ id: 'prog', name: 'برنامج القادة', is_default: true, archived_at: null }],
    journey_stages: [], stage_requirements: [],
    participants: [{ id: P1, organization_id: ORG, full_name: 'سارة المنتظرة', email: 'p1@example.sa', status: 'active', is_test: false, is_demo: false, created_at: iso(-30 * 864e5) }],
    raters: [{ id: R1, participant_id: P1, email: 'rater@secret.sa', full_name: 'مقيم سري', relation: 'peer', phase: 'pre', status: 'awaiting', verification_flags: [], invited_at: iso(-864e5) }],
    org_coordinators: [{ id: C1, organization_id: ORG, full_name: 'منسق الجهة', email: 'c1@example.sa', status: 'active', weekly_report: true, last_report_at: iso(-8 * 864e5), permissions, template: 'program', expires_at: null }],
  };
  const w = installFake(t, {
    // تعطّل استعلام المنتظرين وحده (أعمدة awaitingFor) ليُختبر أن الملخص يخرج بلا قسمه
    fail: (table, op) => (failRaters && table === 'raters' && op.kind === 'select' && String(op.cols || '').includes('verification_flags') ? { message: 'raters down' } : null),
    embed: (table, r, tables) => (table === 'org_coordinators' ? { organizations: tables.organizations.find((o) => o.id === r.organization_id) || null }
      : table === 'raters' ? { participants: tables.participants.find((p) => p.id === r.participant_id) || null } : null),
  });
  return { t, w, C1 };
}

const sentHtml = async () => {
  let html = '';
  await withMail(() => withNet(async (calls) => {
    assertEquals(await CO.weeklyReports(), 1);
    const mails = resendCalls(calls);
    assertEquals(mails.length, 1);
    html = String(mails[0].body.html || '');
  }));
  return html;
};

Deno.test('الملخص الأسبوعي: المقيّم المنتظر يظهر باسم المشارك، بلا بريد المقيّم ولا اسمه، كما في اللوحة', async () => {
  const { w } = world(null);
  try {
    const html = await sentHtml();
    assert(html.includes('مقيّمون ينتظرون تأكيدك'), 'قسم المنتظرين غائب عن الملخص');
    assert(html.includes('سارة المنتظرة'));
    assert(!html.includes('secret.sa') && !html.includes('مقيم سري'));
  } finally { w.restore(); }
});

Deno.test('الملخص الأسبوعي: من لا يرى قائمة المشاركين لا يرى المنتظرين، كاللوحة تمامًا', async () => {
  const { w } = world({ list: false });
  try {
    const html = await sentHtml();
    assert(!html.includes('مقيّمون ينتظرون تأكيدك'));
    assert(!html.includes('سارة المنتظرة'));
  } finally { w.restore(); }
});

Deno.test('الملخص الأسبوعي: تعطّل استعلام المنتظرين يسقط قسمهم وحده، ويخرج الملخص بمؤشراته ويُوسم الأسبوع', async () => {
  const { t, w, C1 } = world(null, true);
  const errs: unknown[] = [];
  const orig = console.error;
  console.error = (...a: unknown[]) => { errs.push(a); };
  try {
    const html = await sentHtml();
    assert(!html.includes('مقيّمون ينتظرون تأكيدك'));
    assert(!html.includes('سارة المنتظرة'));
    const c = t.org_coordinators.find((r) => r.id === C1)!;
    assert(Date.now() - new Date(c.last_report_at).getTime() < 60_000, 'لم يُوسم أسبوع مسؤول الجهة');
    assert(errs.length >= 1, 'تعطّل المنتظرين لم يُسجَّل');
  } finally { console.error = orig; w.restore(); }
});
