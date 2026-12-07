// البريد المتكرر (قرار المالك 2026-12-07، الخيار أ): بريد «بانتظار اعتمادك» عند الانتقال إلى «مسلّم» وحده.
// «تحديث التقديم» لبطاقة مسلّمة يحفظ ولا يرسل بريدًا ثانيًا، وما أُعيد للتعديل ثم سُلّم يُبلَّغ به من جديد
import './_test_env.ts';
const { installFake } = await import('./_fake_db.ts');
import { assertEquals } from 'jsr:@std/assert@1.0.19';
import { CONFIG } from './core.ts';
const P = await import('./participant.ts');

const PID = '00000000-0000-4000-8000-0000000000d1';
const PART = { id: PID, email: 'l@x.sa', full_name: 'سارة', is_demo: false, work_scope: null };
const FIELDS = [{ key: 'title', label: 'اسم المبادرة', type: 'text', required: false }];

function setup() {
  const tables: Record<string, any[]> = {
    participants: [PART],
    placements: ['milestone', 'impact', 'leadership'].map((dimension) => ({ participant_id: PID, dimension, level: 'beginner', approved_at: '2026-10-01T00:00:00Z' })),
    learning_models: [{ id: 'ch', key: 'initiative-charter', dimension: 'leadership', min_level: 'beginner', active: true, sort: 1, fields: FIELDS, points: 10 }],
    model_submissions: [], points_ledger: [], audit_log: [], app_settings: [], cohorts: [], cohort_members: [], notifications: [], experts: [],
  };
  installFake(tables, { embed: (t, r, all) => (t === 'model_submissions' ? { learning_models: all.learning_models.find((m) => m.id === r.model_id) || null } : null) });
  return tables;
}

async function withMail<T>(fn: (mails: any[]) => Promise<T>) {
  const real = globalThis.fetch;
  const mails: any[] = [];
  globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
    if (String(url).includes('resend.com')) { mails.push(JSON.parse(String(init?.body))); return new Response('{"id":"re_1"}'); }
    return new Response('ok');
  }) as typeof fetch;
  try { return await fn(mails); } finally { globalThis.fetch = real; }
}
// الإشعار يُرسل بعد الرد (بلا انتظار) وبعد استيراد متأخر: يُنتظر حتى تهدأ الطلبات
const settle = () => new Promise((r) => setTimeout(r, 500));

Deno.test('البريد المتكرر: التسليم يرسل مرة، و«تحديث التقديم» لا يرسل، وإعادة التسليم بعد الإرجاع ترسل', async () => {
  const keep = { alertEmail: CONFIG.alertEmail, resendKey: CONFIG.resendKey };
  Object.assign(CONFIG, { alertEmail: 'team@x.sa', resendKey: 're_test' });
  try {
    await withMail(async (mails) => {
      const t = setup();
      const gate = () => mails.filter((m) => String(m.subject || '').includes('بانتظار اعتمادك')).length;
      await P.modelSave(PART, { id: 'ch', answers: { title: 'نادي القراءة' }, submit: true }); await settle();
      assertEquals(gate(), 1);
      await P.modelSave(PART, { id: 'ch', answers: { title: 'نادي القراءة الموسّع' }, submit: true }); await settle();
      assertEquals(gate(), 1);
      assertEquals(t.model_submissions[0].answers.title, 'نادي القراءة الموسّع');
      t.model_submissions[0].status = 'returned';
      await P.modelSave(PART, { id: 'ch', answers: { title: 'نادي القراءة' }, submit: true }); await settle();
      assertEquals(gate(), 2);
    });
  } finally { Object.assign(CONFIG, keep); }
});
