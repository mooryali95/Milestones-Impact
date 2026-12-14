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

function setup(fail: any = undefined) {
  const tables: Record<string, any[]> = {
    participants: [PART],
    placements: ['milestone', 'impact', 'leadership'].map((dimension) => ({ participant_id: PID, dimension, level: 'beginner', approved_at: '2026-10-01T00:00:00Z' })),
    learning_models: [{ id: 'ch', key: 'initiative-charter', dimension: 'leadership', min_level: 'beginner', active: true, sort: 1, fields: FIELDS, points: 10 }],
    model_submissions: [], points_ledger: [], audit_log: [], app_settings: [], cohorts: [], cohort_members: [], notifications: [], experts: [],
  };
  installFake(tables, { fail, embed: (t, r, all) => (t === 'model_submissions' ? { learning_models: all.learning_models.find((m) => m.id === r.model_id) || null } : null) });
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

// النسخة السابقة من البطاقة (20261214090000، قرار المالك 2026-12-14): تُحفظ عند إرسال البطاقة المعادة وحده، ولبطاقة المبادرة وحدها
Deno.test('النسخة السابقة: إرسال البطاقة المعادة يحفظ إجاباتها المعادة، والمسودة والتسليم الأول وتحديث المسلّم لا', async () => {
  await withMail(async () => {
    const t = setup();
    await P.modelSave(PART, { id: 'ch', answers: { title: 'أ' } });
    await P.modelSave(PART, { id: 'ch', answers: { title: 'ب' }, submit: true });
    await P.modelSave(PART, { id: 'ch', answers: { title: 'ج' }, submit: true });
    assertEquals(t.model_submissions[0].previous_answers, undefined, 'لا نسخة لغير المعادة');
    t.model_submissions[0].status = 'returned';
    await P.modelSave(PART, { id: 'ch', answers: { title: 'د' } });
    assertEquals(t.model_submissions[0].previous_answers, undefined, 'حفظ المسودة لا ينسخ');
    const r: any = await P.modelSave(PART, { id: 'ch', answers: { title: 'هـ' }, submit: true }); await settle();
    assertEquals(['previous_answers' in r.submission, 'previous_at' in r.submission], [false, false], 'لا يُرسل للمشارك');
    assertEquals([t.model_submissions[0].previous_answers, t.model_submissions[0].answers.title, typeof t.model_submissions[0].previous_at], [{ title: 'د' }, 'هـ', 'string']);
  });
});

Deno.test('النسخة السابقة لغير البطاقة لا تُحفظ', async () => {
  await withMail(async () => {
    const t = setup();
    t.learning_models.push({ id: 'oth', key: 'theory-of-change', dimension: 'leadership', min_level: 'beginner', active: true, sort: 2, fields: FIELDS, points: 10 });
    t.model_submissions.push({ id: 'x1', participant_id: PID, model_id: 'oth', status: 'returned', answers: { title: 'قديم' } });
    await P.modelSave(PART, { id: 'oth', answers: { title: 'جديد' }, submit: true }).catch(() => null); await settle();
    assertEquals(t.model_submissions.find((r) => r.id === 'x1')?.previous_answers, undefined);
  });
});

Deno.test('النسخة السابقة متسامحة: بلا العمود يُحفظ الإرسال كما كان', async () => {
  await withMail(async () => {
    const t = setup((tb: string, op: any) => (tb === 'model_submissions' && op.kind === 'upsert' && op.value && 'previous_answers' in op.value ? { code: 'PGRST204', message: "Could not find the 'previous_answers' column" } : null));
    t.model_submissions.push({ id: 'c1', participant_id: PID, model_id: 'ch', status: 'returned', answers: { title: 'قديم' } });
    const r: any = await P.modelSave(PART, { id: 'ch', answers: { title: 'جديد' }, submit: true }); await settle();
    assertEquals([r.success, t.model_submissions[0].status, t.model_submissions[0].answers.title, t.model_submissions[0].previous_answers], [true, 'submitted', 'جديد', undefined]);
  });
});
