// P-05 ب3 م3: المجدول نفسه (runSignReminders) ومنع تكراره بمرجع البريد (mailRefSeen) في سجله وطابوره
import './_test_env.ts';
import { assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
installFake({});
const { runSignReminders, mailRefSeen, signRef } = await import('./final.ts');

const H = 36e5, T0 = Date.parse('2026-12-01T00:00:00Z'), SUB = new Date(T0).toISOString();
const row = { participant_id: 'p1', program_id: 'g', status: 'pending', votes: [], submitted_at: SUB, snapshot: { policy: { source: 'cohort', signers: 'all', quorum: 1, notified: { lead: SUB } } } };
const holders = { lead: 'l@x.test', deputy: [] };

// قاعدة مزيفة لسجل البريد وطابوره: المراجع الموجودة في كل منهما، أو خطأ قراءة
function client({ events = [] as string[], queue = [] as string[], fail = false } = {}) {
  return {
    from: (t: string) => {
      let ref = '';
      const q: any = {
        select: () => q, is: () => q,
        eq: (_k: string, v: string) => { ref = v; return q; },
        then: (ok: (x: unknown) => void) => ok(fail ? { count: null, error: { message: 'down' } }
          : { count: (t === 'mail_events' ? events : queue).filter((r) => r === ref).length, error: null }),
      };
      return q;
    },
  };
}
async function run(c: any, { demo = false, now = T0 + 130 * H } = {}) {
  const sends: string[] = [];
  const r = await runSignReminders([row], {
    participant: async (id: string) => ({ id, is_demo: demo, full_name: 'م' }),
    holders: async () => holders,
    seen: (ref: string) => mailRefSeen(ref, c),
    send: (_p: any, seat: string, emails: string[]) => { sends.push(`${seat}:${emails.join(',')}`); },
  }, now);
  return { ...r, sends };
}
const REF = signRef('p1', SUB, true, 'lead');

Deno.test('عند الموعد: إرسال واحد للمقعد بمرجعه', async () => {
  assertEquals(await run(client()), { sent: 1, sends: ['lead:l@x.test'] });
  assertEquals(REF, `final-sign-reminder:p1:${SUB}:lead`);
});
Deno.test('قبل الموعد لا إرسال', async () => {
  assertEquals((await run(client(), { now: T0 + 100 * H })).sent, 0);
});
Deno.test('لا ثانٍ والمرجع في mail_events', async () => {
  assertEquals((await run(client({ events: [REF] }))).sent, 0);
});
Deno.test('لا ثانٍ والمرجع في mail_queue', async () => {
  assertEquals((await run(client({ queue: [REF] }))).sent, 0);
});
Deno.test('تعذر قراءة سجل البريد: لا إرسال', async () => {
  assertEquals((await run(client({ fail: true }))).sent, 0);
});
Deno.test('المشارك التجريبي يُتخطى', async () => {
  assertEquals((await run(client(), { demo: true })).sent, 0);
});
// ب3 م4: صياغة المدة في التذكير
const { finalSignMail } = await import('./core.ts');
Deno.test('نص التذكير: «خلال يومين» لا «خلال 2 أيام»، و«يوم» لساعات أقل', () => {
  assertEquals(finalSignMail('م', 'lead', { reminder: true, hoursLeft: 48 }).html.includes('خلال يومين'), true);
  assertEquals(finalSignMail('م', 'lead', { reminder: true, hoursLeft: 48 }).html.includes('2 أيام'), false);
  assertEquals(finalSignMail('م', 'lead', { reminder: true, hoursLeft: 20 }).html.includes('خلال يوم '), true);
});
