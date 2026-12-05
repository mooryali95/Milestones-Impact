// «طريقك إلى الشهادة» (تصور توحيد التقدم، المرحلة 3): passChecklist إسقاط لـ passOutcome وreviewRights بلا حساب جديد
import { assertEquals, assert } from 'jsr:@std/assert@1.0.19';
import { passChecklist, passOutcome } from './pass.js';
import { DOC_RETURNED_AR } from './labels.js';

const tr = (count: number, total: number) => ({ completed: count >= total, count, total });
const doc = (o: Record<string, unknown> = {}) => ({ enabled: true, status: 'draft', score: null, threshold: 60, ...o });

Deno.test('الصيغة 2: التدريب ثم درجة الوثيقة ثم الاعتماد', () => {
  const c = passChecklist({ formula: 2, days: 60, training: tr(12, 12), document: doc() });
  assertEquals(c.items.map((x) => x.key), ['training', 'document', 'approval']);
  assertEquals(c.items[0], { key: 'training', label: 'أتممت التدريب المطلوب (12 من 12)', done: true });
  assertEquals(c.items[1].done, false);
  assertEquals(c.items[1].note, 'لم تُقيَّم بعد');
  assertEquals(c.items[1].label, 'درجة وثيقتك 60 فأكثر');
  assertEquals([c.done, c.total, c.complete, c.passed, c.note], [1, 3, false, null, null]);
});

Deno.test('الصيغة 2: اكتمال المتطلبات قبل الاعتماد يطابق passOutcome', () => {
  const f = { formula: 2, days: 60, training: tr(3, 3), document: doc({ status: 'approved', score: 72 }) };
  const c = passChecklist(f);
  assertEquals(passOutcome(f).passed, true);
  assertEquals(c.items[1].done, true);
  assertEquals(c.items[1].note, '72 من 100');
  assertEquals(c.note, 'اكتملت المتطلبات، بانتظار اعتماد النتيجة');
  assertEquals([c.done, c.total], [2, 3]);
});

Deno.test('الصيغة 1: المكوّنات بأوزانها وقيمها المحتسبة وحدها، بلا مجموع', () => {
  const c = passChecklist({ formula: 1, pass_cut: 70, components: [
    { key: 'continuous', label: 'الأداء المستمر', weight: 30, value: 78.4 },
    { key: 'post', label: 'القياس النهائي', weight: 40, value: null },
    { key: 'x', label: 'صفر', weight: 0, value: 50 },
  ] });
  assertEquals(c.items.map((x) => x.label), ['الأداء المستمر 78 (وزنه 30٪)', 'القياس النهائي لم يُحتسب بعد (وزنه 40٪)', 'اعتماد النتيجة']);
  assertEquals(c.items[0].done, null);
  assertEquals([c.note, c.done, c.total], ['يلزم 70 للاجتياز', 0, 1]);
});

Deno.test('final_alt: الدفعة القصيرة بند واحد هو النتيجة الختامية', () => {
  const c = passChecklist({ formula: 2, days: 10, training: { completed: true, count: 0, total: 0, none: true }, document: doc() });
  assertEquals(c.basis, 'final_alt');
  assertEquals(c.items.map((x) => x.key), ['final', 'approval']);
  assertEquals(c.items[0].done, false);
});

Deno.test('قرار المسؤول المعتمد يحسم ولو خالف البنود', () => {
  const c = passChecklist({ formula: 2, days: 60, training: tr(2, 12), document: doc(), final: { status: 'approved', decision: 'pass_notes' } });
  assertEquals([c.complete, c.passed], [true, true]);
  assertEquals(c.items.at(-1)!.done, true);
  const n = passChecklist({ formula: 1, final: { status: 'approved', decision: 'extend' } });
  assertEquals([n.complete, n.passed], [true, false]);
  const pending = passChecklist({ formula: 1, final: { status: 'pending', decision: 'pass' } });
  assertEquals([pending.complete, pending.passed], [false, null]);
});

Deno.test('الوثيقة المعادة: نص الإرجاع لا درجة', () => {
  const c = passChecklist({ formula: 2, days: 60, training: tr(1, 1), document: doc({ status: 'returned', score: 40 }), cap: { status: 'returned' } });
  assertEquals(c.items[1].note, DOC_RETURNED_AR);
  assertEquals(c.items[1].done, false);
});

Deno.test('تحت العتبة ضمن النافذة: حق الإعادة وحق الاعتراض بتاريخيهما من reviewRights', () => {
  const cap = { status: 'accepted', score: 50, reviewed_at: '2026-12-01T10:00:00Z' };
  const base = { formula: 2, days: 60, training: tr(1, 1), document: doc({ status: 'accepted', score: 50 }), cap, docCfg: { resubmit_days: 14, appeal_days: 7 } };
  const c = passChecklist({ ...base, review: {}, today: '2026-12-03' });
  assertEquals(c.items[1].note, '50 من 100. يحق لك إعادة التقديم مرة واحدة حتى 2026-12-15. يحق لك الاعتراض حتى 2026-12-08');
  const late = passChecklist({ ...base, review: {}, today: '2026-12-10' });
  assertEquals(late.items[1].note, '50 من 100. يحق لك إعادة التقديم مرة واحدة حتى 2026-12-15');
  const used = passChecklist({ ...base, review: { resubmission: { used: true }, appeal: { status: 'open' } }, today: '2026-12-03' });
  assertEquals(used.items[1].note, '50 من 100');
  const frozen = passChecklist({ ...base, review: {}, today: '2026-12-03', finalFrozen: true });
  assert(!frozen.items[1].note!.includes('يحق'));
});
