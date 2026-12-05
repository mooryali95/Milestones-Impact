// الحلقة المنهجية لوثيقة المبادرة (تقرير خبراء الوثيقة، المرحلة 5): سطر ممارسة خطة التطوير في نقطة المراجعة يُكتب متسامحًا
// قبل ترحيله وبعده، والتقييم الذاتي يُقرأ من doc_options.self للمراجع وحده. بقاعدة في الذاكرة (_fake_db.ts)
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const X = await import('./capstone.ts');
const T = await import('./tracking.ts');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const P = U(970001);
const SNAP = { meta: { ref: 'MI-CP-L', initiative: 'مبادرة الحلقة', status: 'approved' }, sections: [] };
const NARRATIVE = 'ما تغيّر في الجهة فعلًا: فريق التشغيل صار يقرر وحده في مواعيد الصيانة الدورية';
const me = { id: P, email: 'loop@example.sa', full_name: 'قائد', is_demo: false, is_test: false };

function world(fail: ((t: string, op: any) => any) | null = null) {
  // اليوم 95 من الاعتماد: مراجعة اليوم 90 حان موعدها
  const approved = new Date(Date.now() - 95 * 864e5).toISOString();
  const tables: Record<string, Row[]> = {
    participants: [{ ...me, status: 'enrolled' }],
    capstones: [{ participant_id: P, status: 'approved', approved_at: approved, snapshot: SNAP, sponsor_name: null, sponsor_email: null, doc_options: { self: { scores: { strategy: 3 }, at: approved } } }],
    capstone_updates: [], points_ledger: [], audit_log: [], mail_events: [], mail_queue: [],
  };
  installFake(tables, fail ? { fail } : {});
  return tables;
}

Deno.test('سطر الممارسة يُحفظ مع مراجعة الأثر ويُقرأ في السجل', async () => {
  const t = world();
  const r: any = await T.save(me, { checkpoint: true, narrative: NARRATIVE, practice: 'طلبت ملاحظات أسبوعية من نائبي، وتركت له قرار جدول الصيانة' });
  assert(r.success);
  assertEquals(t.capstone_updates[0].checkpoint, 'd90');
  assertEquals(t.capstone_updates[0].practice, 'طلبت ملاحظات أسبوعية من نائبي، وتركت له قرار جدول الصيانة');
  assertEquals(r.tracking.updates[0].practice, t.capstone_updates[0].practice);
});

Deno.test('قبل الترحيل: المراجعة تُكتب وتُقرأ بلا العمود', async () => {
  const t = world((table, op) => (table === 'capstone_updates' && (String(op.cols || '').includes('practice') || (op.kind !== 'select' && op.value && 'practice' in (Array.isArray(op.value) ? op.value[0] : op.value)))
    ? { code: '42703', message: 'column practice does not exist' } : null));
  const r: any = await T.save(me, { checkpoint: true, narrative: NARRATIVE, practice: 'مثال' });
  assert(r.success);
  assertEquals(t.capstone_updates.length, 1);
  assert(!('practice' in t.capstone_updates[0]));
  assertEquals(r.tracking.updates[0].practice, null);
});

Deno.test('التقدير الذاتي للمراجع من doc_options.self وحده', async () => {
  const t = world();
  assertEquals(await X.selfAssessmentFor(P), { strategy: 3 });
  t.capstones[0].doc_options = {};
  assertEquals(await X.selfAssessmentFor(P), null);
  assertEquals(X.selfOf({ doc_options: { self: { scores: { value: 2 } } } }), { scores: { value: 2 }, at: null });
});
