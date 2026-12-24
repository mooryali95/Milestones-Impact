// البريد اليومي الواحد للخبير (تصور بريد الخبير وأرقامه، المرحلة 2): رأس بأعداد countsOf، وثلاثة أقسام بترتيب ثابت، والفارغ
// يُحذف من المتن ويبقى صفره في الرأس، ولا بريد إن فرغت الثلاثة، وواحد في اليوم، والعلم يوقف ملخصي الخبير القديمين، والسقف يحكم.
// قاعدة في الذاكرة وشبكة محاكاة، والمصادر محقونة (نطاق كل خبير بنود overviewOf كما تعيدها نظرة المشرف)
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake, resendCalls, withNet } from './_fake_db.ts';
const { CONFIG } = await import('./core.ts');
const ED = await import('./expert-daily.ts');
const MD = await import('./model-digest.ts');
const { countsOf } = await import('./expert-counts.js');
const { overviewOf } = await import('./supervisor-view.js');
const { EXPERT_DAILY_AR } = await import('./labels.js');

type Row = Record<string, any>;
const at = (day: string, riyadhHour: number) => Date.parse(`${day}T00:00:00Z`) + (riyadhHour - 3) * 36e5 + 17 * 6e4;
const TUE = '2026-11-24', WED = '2026-11-25';
const NOW = at(TUE, 8);
const ago = (d: number) => new Date(NOW - d * 864e5).toISOString();
const XA = '00000000-0000-4000-8000-000000970001';
const XB = '00000000-0000-4000-8000-000000970002';
const EXA = { id: XA, full_name: 'د. منى العتيبي', email: 'mona@x.sa', status: 'active', roles: ['advisor'] };
const EXB = { id: XB, full_name: 'د. فهد', email: 'fahd@x.sa', status: 'active', roles: ['advisor'] };

// نطاق الخبير الأول بنود نظرة المشرف نفسها: بطاقة متأخرة، ووثيقة، و360، وطلب تعديل متأخر، وقراءة، وتوجيه
const people = [{ id: 'p1', name: 'سارة', judge_id: XA, judge: 'د. منى' }, { id: 'p2', name: 'خالد', judge_id: XA, judge: 'د. منى' }];
const raw = [
  { kind: 'model_gate', id: 'g1', participant_id: 'p1', at: ago(6), sub: 'بطاقة المبادرة' },
  { kind: 'capstone', id: 'p2', participant_id: 'p2', at: ago(1) },
  { kind: 'f360', id: 'c1', participant_id: 'p2', at: ago(0) },
  { kind: 'card_reopen', id: 'p1', participant_id: 'p1', at: ago(9) },
  { kind: 'model', id: 'm1', participant_id: 'p1', at: ago(30) },
  { kind: 'guidance', id: 'r1', participant_id: 'p2', at: ago(1) },
];
const scopeA = () => overviewOf({ items: raw, people, now: NOW }).items;
const readingA = { key: XA, kind: 'advisor', reviewer: EXA, total: 2, ids: ['s1', 's2'], participants: [{ id: 'p1', name: 'سارة', count: 2, titles: ['خريطة الأثر', 'سجل المعالم'] }] };

function world(): Row {
  return installFake({
    app_settings: [], audit_log: [], mail_events: [], mail_queue: [], participant_mail_prefs: [], participant_emails: [], expert_mail_prefs: [],
    model_submissions: [{ id: 's1', digested_at: null }, { id: 's2', digested_at: null }],
  });
}
const saved = { resendKey: CONFIG.resendKey, mailDailyCap: CONFIG.mailDailyCap, alertEmail: CONFIG.alertEmail, expertDaily: CONFIG.expertDaily };
const setEnv = (extra: Row = {}) => Object.assign(CONFIG, { resendKey: 're_test', mailDailyCap: 100, alertEmail: 'team@program.sa', expertDaily: true, ...extra });
const resetEnv = () => Object.assign(CONFIG, saved);
const toOf = (c: any) => [c.body.to].flat()[0];
const src = (experts: Row[], reading: Row[] = []) => async () => ({ experts, reading } as any);
const plainOf = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/g, ' ').replace(/\s+/g, ' ');

Deno.test('البريد اليومي: الرأس بأعداد countsOf نفسها، والأقسام الثلاثة بترتيبها، والمتأخر موسوم، ويُعلَّم ما قُرئ', async () => {
  setEnv(); ED.resetExpertDaily();
  const w = world();
  try {
    await withNet(async (calls) => {
      const items = scopeA();
      const r = await ED.expertDaily(NOW, src([{ expert: EXA, items, supervised: 0 }], [readingA]));
      assertEquals([r.sent, r.marked], [1, 2]);
      const mails = resendCalls(calls);
      assertEquals(mails.map(toOf), ['mona@x.sa']);
      const c = countsOf(items, { now: NOW });
      assertEquals([c.blocking, c.blocking_late, c.reading, c.fyi], [4, 2, 1, 1]);
      const text = plainOf(mails[0].body.html);
      const head = EXPERT_DAILY_AR.header(4, 1, 1);
      assert(text.includes(head), text);
      const iB = text.indexOf(EXPERT_DAILY_AR.blockingTitle, text.indexOf(head) + head.length);
      const iR = text.indexOf(`${EXPERT_DAILY_AR.readingTitle} `, iB);
      const iF = text.indexOf(`${EXPERT_DAILY_AR.fyiTitle} `, iR);
      assert(iB > 0 && iR > iB && iF > iR, `${iB} ${iR} ${iF}`);
      assert(text.includes('تجاوز المهلة'), 'المتأخر موسوم');
      assert(text.includes('خريطة الأثر'));
      assertEquals(mails[0].body.subject, EXPERT_DAILY_AR.subject(4));
      assert(w.tables.model_submissions.every((s: Row) => s.digested_at));
      assert(!/[–—]/.test(text));
    });
  } finally { w.restore(); resetEnv(); }
});

Deno.test('البريد اليومي: القسم الفارغ يُحذف من المتن ويبقى صفره في الرأس، ولا بريد إن فرغت الثلاثة', async () => {
  setEnv(); ED.resetExpertDaily();
  const w = world();
  try {
    await withNet(async (calls) => {
      const r = await ED.expertDaily(NOW, src([{ expert: EXA, items: [], supervised: 3 }, { expert: EXB, items: [], supervised: 0 }]));
      assertEquals([r.sent, r.empty], [1, 1]);
      const mails = resendCalls(calls);
      assertEquals(mails.map(toOf), ['mona@x.sa']);
      const text = plainOf(mails[0].body.html);
      assert(text.includes(EXPERT_DAILY_AR.header(0, 0, 3)));
      assert(!text.includes(`${EXPERT_DAILY_AR.blockingTitle} ${EXPERT_DAILY_AR.blockingTitle}`));
      // في الترويسة المخفية (preheader) وسطر الرأس وحدهما، لا عنوان قسم
      assertEquals(text.split(EXPERT_DAILY_AR.blockingTitle).length, 3, 'عنوان الحابس في الرأس وحده');
      assert(!text.includes('سُلّم أو تغيّر'));
      assert(text.includes(EXPERT_DAILY_AR.supervised) && text.includes('3 مشاركين'));
    });
  } finally { w.restore(); resetEnv(); }
});

Deno.test('البريد اليومي: واحد في اليوم بعلامته ولو أُعيد التشغيل، ويعود في الغد', async () => {
  setEnv(); ED.resetExpertDaily();
  const w = world();
  try {
    await withNet(async (calls) => {
      const s = src([{ expert: EXA, items: scopeA() }]);
      await ED.expertDaily(NOW, s);
      ED.resetExpertDaily();
      assertEquals((await ED.expertDaily(NOW + 36e5, s)).due, false, 'علامة اليوم');
      // انقطع التشغيل قبل علامة اليوم: سطر الخبير يمنع الثاني
      w.tables.audit_log = w.tables.audit_log.filter((a: Row) => a.action !== ED.EXPERT_DAILY_ACTION);
      ED.resetExpertDaily();
      await ED.expertDaily(NOW + 2 * 36e5, s);
      assertEquals(resendCalls(calls).length, 1);
      assertEquals(w.tables.audit_log.filter((a: Row) => a.action === ED.EXPERT_DAILY_SENT).map((a: Row) => a.entity_id), [`${XA}:${TUE}`]);
      ED.resetExpertDaily();
      await ED.expertDaily(at(WED, 8), s);
      assertEquals(resendCalls(calls).length, 2);
      assertEquals((await ED.expertDaily(at(WED, 7) - 864e5, s)).due, false, 'قبل الساعة 8 لا شيء');
    });
  } finally { w.restore(); resetEnv(); }
});

Deno.test('البريد اليومي: العلم يوقف ملخصي الخبير القديمين ويبقي فريق البرنامج، ومطفأً يعودان كما كانا', async () => {
  for (const on of [true, false]) {
    setEnv({ expertDaily: on }); ED.resetExpertDaily(); MD.resetModelDigest();
    const w = world();
    try {
      await withNet(async () => {
        const fb = await MD.fallbackDigest(NOW);
        const ed = await ED.expertDaily(NOW, src([{ expert: EXA, items: scopeA() }]));
        if (on) { assertEquals(fb, { due: false }); assertEquals(ed.sent, 1); } else { assertEquals(ed, { due: false, off: true }); }
      });
    } finally { w.restore(); resetEnv(); }
  }
});

Deno.test('البريد اليومي: السقف اليومي يحكم، فما زاد ينتظر الطابور ولا يخرج', async () => {
  setEnv({ mailDailyCap: 5 }); ED.resetExpertDaily();
  const w = world();
  w.tables.mail_events = Array.from({ length: 5 }, () => ({ id: crypto.randomUUID(), kind: 'notify', status: 'sent', source: 'leaders-api', created_at: new Date(Date.now() - 6e4).toISOString() }));
  try {
    await withNet(async (calls) => {
      const r = await ED.expertDaily(NOW, src([{ expert: EXA, items: scopeA() }]));
      assertEquals(resendCalls(calls).filter((c) => toOf(c) === 'mona@x.sa').length, 0);
      assertEquals([r.sent, r.queued], [0, 1]);
      assertEquals(w.tables.mail_queue.length, 1);
    });
  } finally { w.restore(); resetEnv(); }
});

Deno.test('إثبات المستوى: سطر بعدده خارج أعداد الرأس، ويكفي وحده لإرسال البريد، ولا سطر بلا عدد', async () => {
  setEnv(); ED.resetExpertDaily();
  const w = world();
  try {
    await withNet(async (calls) => {
      const r = await ED.expertDaily(NOW, src([{ expert: EXA, items: [], supervised: 0, proofs: 3 }, { expert: EXB, items: scopeA(), supervised: 0, proofs: 0 }]));
      assertEquals([r.sent, r.empty], [2, 0]);
      const [a, b] = ['mona@x.sa', 'fahd@x.sa'].map((to) => plainOf(resendCalls(calls).find((c: any) => toOf(c) === to)!.body.html));
      assert(a.includes(EXPERT_DAILY_AR.header(0, 0, 0)) && a.includes(EXPERT_DAILY_AR.proofs(3)), a);
      assert(!b.includes(EXPERT_DAILY_AR.proofTitle));
    });
  } finally { w.restore(); resetEnv(); }
});
