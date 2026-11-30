// سبب تعذّر النموذج للمدير: النوع والرسالة مختصرة بلا مفتاح، وتلميح بما يُفعل، ولا يصل شيء منه إلى المشارك
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
import { causeLine, modelCause, redactKey } from './guide-error.js';

const apiErr = (status: number, type: string, message: string) =>
  Object.assign(new Error(`${status} ${JSON.stringify({ type: 'error', error: { type, message } })}`), { status, error: { type: 'error', error: { type, message } } });

Deno.test('الرصيد النافد: النوع والرسالة وتلميح الشحن', () => {
  const c = modelCause(apiErr(400, 'invalid_request_error', 'Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits.'));
  assertEquals([c.status, c.type], [400, 'invalid_request_error']);
  assert(c.message.length <= 160);
  assertEquals(c.hint, 'رصيد حساب Anthropic نفد، اشحنه من لوحة Anthropic ثم أعد التشغيل');
  assert(causeLine(c).startsWith('تعذّر النموذج (400): invalid_request_error: Your credit balance'));
});

Deno.test('المفتاح والنموذج والمعامل', () => {
  assertEquals(modelCause(apiErr(401, 'authentication_error', 'invalid x-api-key')).hint, 'مفتاح النموذج غير صالح، حدّثه من إعدادات المساعد');
  assertEquals(modelCause(apiErr(404, 'not_found_error', 'model: claude-opus-5-5')).hint, 'النموذج غير متاح لهذا الحساب');
  assertEquals(modelCause(apiErr(403, 'permission_error', 'Your organization does not have access')).hint, 'النموذج غير متاح لهذا الحساب');
  assertEquals(modelCause(apiErr(400, 'invalid_request_error', 'inference_geo: Extra inputs are not permitted')).hint, 'المعامل inference_geo غير مدعوم لهذا الحساب أو النموذج');
  assertEquals(modelCause(apiErr(400, 'invalid_request_error', 'output_config.effort: not supported for this model')).hint, 'المعامل output_config.effort غير مدعوم لهذا الحساب أو النموذج');
});

Deno.test('المفتاح محجوب والرسالة مقطوعة، والخطأ بلا جسم يبقى مقروءًا', () => {
  const c = modelCause(apiErr(401, 'authentication_error', `bad key sk-ant-api03-AbC_d-123 and Bearer eyJ.abc-def ${'x'.repeat(300)}`));
  assert(!/sk-ant|eyJ/.test(c.message), c.message);
  assertEquals(c.message.length, 160);
  assertEquals(redactKey('x-api-key: sk-ant-zz'), '[محجوب]');
  const bare = modelCause(Object.assign(new Error('400 {"type":"error","error":{"type":"invalid_request_error","message":"boom sk-ant-1"}}'), { status: 400 }));
  assertEquals(bare.message, 'boom [محجوب]');
  assertEquals(causeLine(modelCause(new Error('network'))), 'تعذّر النموذج: network');
});

Deno.test('فحص الاتصال: نداء أدنى بمعاملات الإنتاج، والسبب للمدير، والسجل بلا مفتاح، ومرة كل نصف دقيقة', async () => {
  const { db } = await import('./core.ts');
  const G = await import('./guide.ts');
  const GA = await import('./guide-admin.ts');
  const prev = { ...G.GD, from: (db as any).from };
  const sent: any[] = [];
  const rows: any[] = [];
  (db as any).from = () => ({ insert: (r: any) => { rows.push(r); return Promise.resolve({ error: null }); } });
  G.GD.key = async () => 'sk-ant-secret-1';
  G.GD.model = async (p: any) => { sent.push(p); throw apiErr(400, 'invalid_request_error', 'Your credit balance is too low'); };
  let t = 1_000_000;
  G.GD.now = () => t;
  try {
    const a: any = { email: 'o@x', role: 'super_admin', method: 'passkey' };
    const r: any = await GA.probe(a);
    assertEquals([r.ok, r.status, sent[0].max_tokens, sent[0].model, sent[0].inference_geo], [false, 400, 16, 'claude-opus-5-5', 'us']);
    assertEquals(sent[0].output_config, G.GUIDE_PARAMS.output_config);
    assert(r.line.includes('رصيد حساب Anthropic نفد'));
    assertEquals(rows[0].action, 'guide.probe');
    assert(!JSON.stringify(rows).includes('sk-ant'));
    let limited = false;
    try { await GA.probe(a); } catch (e) { limited = (e as any).status === 429; }
    assert(limited);
    t += 31_000;
    G.GD.model = async () => ({ content: [] });
    assertEquals((await GA.probe(a) as any).ok, true);
  } finally { (db as any).from = prev.from; Object.assign(G.GD, prev); }
});
