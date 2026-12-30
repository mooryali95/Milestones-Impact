import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
import { MAIL_SEND_TOPICS, MAIL_TOPIC_POLICY, mailTopicPolicy } from './core.ts';
import { weeklyDigest } from './journey-digest.js';

// الحارس: أي موضوع بريد للمشارك غير مدرج في القائمة يُكتب في المنصة وحدها، ولا يُرسل بالبريد
Deno.test('القائمة المركزية: غير المدرج لا يُرسل بالبريد', () => {
  for (const t of MAIL_SEND_TOPICS) assertEquals(mailTopicPolicy(t), 'send');
  for (const t of Object.keys(MAIL_TOPIC_POLICY)) { assert(!MAIL_SEND_TOPICS.includes(t), t); assert(mailTopicPolicy(t) !== 'send', t); }
  assertEquals(mailTopicPolicy('any-new-topic'), 'platform');
});

Deno.test('كل موضوع مكتوب في الشفرة إما في القائمة أو في سياسة المنصة', async () => {
  const seen = new Set<string>();
  for await (const f of Deno.readDir(new URL('./', import.meta.url))) {
    if (!f.isFile || !/\.(ts|js)$/.test(f.name) || f.name.endsWith('_test.ts')) continue;
    const src = await Deno.readTextFile(new URL(`./${f.name}`, import.meta.url));
    for (const m of src.matchAll(/topic:\s*([^,}]+)/g)) for (const t of m[1].matchAll(/(?<!=== )'([a-z][a-z-]+)'/g)) if (!['off', 'platform', 'send'].includes(t[1])) seen.add(t[1]);
  }
  for (const t of seen) assert(MAIL_SEND_TOPICS.includes(t) || t in MAIL_TOPIC_POLICY, `موضوع غير مصنف: ${t}`);
});

const SITES: Array<[string, string]> = [
  ['admin.ts', "'review-approved'"], ['admin.ts', "'stage-move'"], ['admin.ts', "'model-approved'"],
  ['track-history.ts', "'track-change'"], ['service-unlock.ts', "'service-unlock'"], ['observations.ts', "'system-notice'"],
  ['share.ts', "'share-note'"], ['commitments.ts', "'commitment-check'"],
  ['capstone.ts', "'capstone-submitted'"], ['capstone.ts', "'capstone-approved'"], ['sponsor.ts', "'sponsor-approved'"],
];
Deno.test('الرسائل الإعلامية تحمل موضوعها فلا تصل بالبريد', async () => {
  for (const [f, t] of SITES) {
    const src = await Deno.readTextFile(new URL(`./${f}`, import.meta.url));
    assert(src.includes(`topic: ${t}`) || src.includes(`? ${t}`) || src.includes(`: ${t}`), `${f} ${t}`);
    assert(mailTopicPolicy(t.slice(1, -1)) === 'platform', t);
  }
  // التذكير الموحد يخرج بريدًا (تصحيح المالك 2026-12-21)، ويحمل موضوعه فيبقى قرار قناته في مكان واحد
  const nu = await Deno.readTextFile(new URL('./nudges.ts', import.meta.url));
  assert(nu.includes("topic: 'nudge'"));
  assert(mailTopicPolicy('nudge') === 'send');
  const sp = await Deno.readTextFile(new URL('./sponsor.ts', import.meta.url));
  assert(sp.includes("category: 'journey', topic: 'sponsor-declined'"));
});

Deno.test('ملخص الأسبوع: من رسائل المنصة وحدها في سبعة أيام، ولا بطاقة بلا جديد', () => {
  const now = Date.parse('2026-12-01T10:00:00Z');
  const d = (days: number) => new Date(now - days * 86400000).toISOString();
  assertEquals(weeklyDigest([], now), null);
  assertEquals(weeklyDigest([{ title: 'x', emailed: true, created_at: d(1) }, { title: 'y', emailed: false, created_at: d(9) }], now), null);
  const g = weeklyDigest([
    { title: 'اعتُمد بند في رحلتك', emailed: false, created_at: d(1), read_at: null },
    { title: 'اعتُمد بند في رحلتك', emailed: false, created_at: d(2), read_at: d(1) },
    { title: 'فُتحت خدمة', emailed: false, created_at: d(3), read_at: d(2) },
  ], now)!;
  assertEquals(g.total, 3);
  assertEquals(g.lines[0], { title: 'اعتُمد بند في رحلتك', count: 2, unread: 1 });
  assert(g.fresh);
  assertEquals(g.more, 0);
  // ما ينتظر فعلًا لا يتكرر في البطاقة، والزائد عن السقف سطر واحد بعدده
  assertEquals(weeklyDigest([{ id: 'a', title: 'x', emailed: false, created_at: d(1) }], now, new Set(['a'])), null);
  const many = weeklyDigest(Array.from({ length: 7 }, (_, k) => ({ title: `t${k}`, emailed: false, created_at: d(1) })), now)!;
  assertEquals([many.lines.length, many.more, many.total], [5, 2, 7]);
});

// الحارس المركزي للرسائل بلا موضوع: كل استدعاء sendMail بلا topic وبلا kind رمز أو تنبيه يُعدّ لكل ملف،
// ولا يزيد عن هذا السجل المراجَع: مواعيد، ومدفوعات وسجلات قانونية، وما ينتظر فعل المستخدم، ونتائج نهائية،
// وبريد غير المشارك (خبير، مقيِّم، فريق). أي بريد جديد بلا موضوع يكسر الاختبار حتى يُعطى موضوعًا من القائمة أو يُراجع هنا.
// الأرقام تنقص فقط: ما يُوسم بموضوع يُنقص عدّه من هنا.
const UNTAGGED: Record<string, number> = {
  'activities.ts': 5, 'admin.ts': 3, 'capstone.ts': 10, 'capstone-second.ts': 1, 'certificates.ts': 2, 'coaching-groups.ts': 2, 'cohort-pulse.ts': 1,
  // contact.ts: رسالة الخبير، واقتراح جلسة بالبريد وحده، وموعد جلسة سُجّلت (مع ملف التقويم)
  'contact.ts': 3, 'coordinator.ts': 2, 'decision-queue.ts': 2, 'digest.ts': 1,
  // door-sessions.ts: تنبيه الدخول من جهاز جديد للخبير ومسؤول الجهة (كتنبيه المشارك في participant.ts)
  'door-sessions.ts': 1, 'doors.ts': 1, 'entitlements.ts': 1, 'erasure.ts': 1, 'expert-daily.ts': 1, 'experts.ts': 8,
  'feedback360.ts': 6, 'final.ts': 2, 'impact.ts': 4, 'model-digest.ts': 3, 'notify.ts': 1, 'participant.ts': 1, 'passkeys.ts': 1,
  // supervisor.ts: «ذكّره» إلى مراجع لا إلى مشارك، مرة في اليوم لكل مراجع (REMIND_LIMIT)
  'payments.ts': 4, 'peer.ts': 2, 'privacy.ts': 1,
  // session-mails.ts: موعد جلسة التوجيه الفردية وإلغاؤها للمشارك، ومعهما تذكير الخبير
  'session-mails.ts': 2, 'supervisor.ts': 1, 'system.ts': 2, 'team.ts': 2, 'tracking.ts': 3,
};
Deno.test('لا بريد جديد بلا موضوع: كل إرسال بلا topic مسجل ومراجَع', async () => {
  const found: Record<string, number> = {};
  for await (const e of Deno.readDir(new URL('./', import.meta.url))) {
    if (!e.isFile || !/\.(ts|js)$/.test(e.name) || e.name.endsWith('_test.ts')) continue;
    const src = await Deno.readTextFile(new URL(`./${e.name}`, import.meta.url));
    for (const m of src.matchAll(/(?<![\w.])sendMail\(/g)) {
      let i = m.index! + m[0].length, depth = 1;
      while (i < src.length && depth > 0) { const c = src[i++]; if (c === '(') depth++; else if (c === ')') depth--; }
      const call = src.slice(m.index!, i);
      if (/^sendMail\(to: string/.test(call) || /\btopic\b/.test(call) || /kind:\s*'(code|alert)'/.test(call)) continue;
      found[e.name] = (found[e.name] || 0) + 1;
    }
  }
  for (const [f, n] of Object.entries(found)) assert(n <= (UNTAGGED[f] || 0), `${f}: ${n} بريد بلا موضوع، والمراجَع ${UNTAGGED[f] || 0}`);
});
