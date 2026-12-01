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
  ['track-history.ts', "'track-change'"], ['service-unlock.ts', "'service-unlock'"], ['observations.ts', "'observation'"],
  ['share.ts', "'share-note'"], ['commitments.ts', "'commitment-check'"], ['nudges.ts', "'nudge'"],
  ['capstone.ts', "'capstone-submitted'"], ['capstone.ts', "'capstone-approved'"], ['sponsor.ts', "'sponsor-approved'"],
];
Deno.test('الرسائل الإعلامية تحمل موضوعها فلا تصل بالبريد', async () => {
  for (const [f, t] of SITES) {
    const src = await Deno.readTextFile(new URL(`./${f}`, import.meta.url));
    assert(src.includes(`topic: ${t}`) || src.includes(`? ${t}`) || src.includes(`: ${t}`), `${f} ${t}`);
    assert(mailTopicPolicy(t.slice(1, -1)) === 'platform', t);
  }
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
});
