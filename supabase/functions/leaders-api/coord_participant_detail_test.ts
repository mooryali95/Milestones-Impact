// صفحة المشارك التفصيلية للمشرف (المرحلة 3 من صفحة الجهة): الإذن والجهة، والحقول بقائمة صريحة بلا إجابات ولا ملفات
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const C = await import('./coordinator.ts');

const ORG = '00000000-0000-4000-8000-000000770001';
const PID = '00000000-0000-4000-8000-000000770002';
const OTHER = '00000000-0000-4000-8000-000000770003';

Deno.test('participantDetail: بلا إذن «النشاط» أو «القائمة» يُرفض قبل أي قراءة', async () => {
  installFake({ participants: [] });
  await assertRejects(() => C.participantDetail({ organization_id: ORG, permissions: { list: true, activity: false } }, { participant_id: PID }), Error, 'فريق البرنامج');
  await assertRejects(() => C.participantDetail({ organization_id: ORG, permissions: { list: false, activity: true } }, { participant_id: PID }), Error, 'فريق البرنامج');
});

Deno.test('participantDetail: معرّف غير صالح، ومشارك من جهة أخرى، مرفوضان', async () => {
  installFake({ participants: [{ id: OTHER, organization_id: 'x', is_demo: false, is_test: false },
    // حساب اختبار ومدموج من الجهة نفسها: خارج ما تراه الجهة (orgVisible)، كلوحتها وتصديرها
    { id: PID, organization_id: ORG, is_demo: false, is_test: true, merged_into: null }] });
  const c = { organization_id: ORG, permissions: { list: true, activity: true } };
  await assertRejects(() => C.participantDetail(c, { participant_id: 'abc' }), Error, 'غير معروف');
  await assertRejects(() => C.participantDetail(c, { participant_id: OTHER }), Error, 'ليس من جهتك');
  await assertRejects(() => C.participantDetail(c, { participant_id: PID }), Error, 'ليس من جهتك');
});

Deno.test('participantJourneyView: الحقول بقائمة صريحة، بلا إجابات ولا ملاحظات ولا ملفات، والخدمة خارجها', () => {
  const j = {
    progress: 40,
    journey: [
      { key: 's1', title_ar: 'التهيئة', status: 'done', done: 2, total: 2, window: { from: '2026-01-01', to: '2026-01-10' },
        items: [{ title_ar: 'الملف', status: 'done', required: true, completed_at: '2026-01-02T00:00:00Z', answers: { q: 'سر' }, note: 'ملاحظة', evidence_path: 'x/y.pdf', file: { path: 'p' } }] },
      { key: 's2', title_ar: 'التدريب', status: 'active', done: 0, total: 3, items: [{ title_ar: 'ورشة', status: 'pending', required: false }] },
      { key: 'svc', title_ar: 'استشارة', lane: 'service', status: 'available', items: [] },
    ],
    milestone_summary: { done: 1, total: 4, late: 1, delay: { days: 3 } },
  };
  const v: any = C.participantJourneyView({ id: PID, full_name: 'أ', job_title: 'مدير', last_login_at: null, email: 'a@b.c', phone: '1', status: 'active' }, j);
  // من خرج من البرنامج: لا «مرحلة حالية»، كصف القائمة
  assertEquals((C.participantJourneyView({ id: PID, status: 'withdrawn' }, j) as any).stage, null);
  assertEquals(v.stages.map((s: any) => s.key), ['s1', 's2']);
  assertEquals(v.stages[0].window, { from: '2026-01-01', to: '2026-01-10' });
  assertEquals(v.stages[0].items[0], { title: 'الملف', status: 'done', state: 'done', required: true, completed_at: '2026-01-02T00:00:00Z' });
  assertEquals(v.milestones, { done: 1, total: 4, late: 1 });
  const flat = JSON.stringify(v);
  for (const k of ['سر', 'ملاحظة', 'y.pdf', 'a@b.c', '"phone"', '"email"']) assert(!flat.includes(k), `تسرب ${k}`);
});
