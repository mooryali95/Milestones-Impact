// لجنة التحكيم، إصلاحات التحقق الطرفي: بند بلا محكّم قائم يُنبَّه به ويُعرض متأخرًا، والنتيجة المنشورة لا تختفي خلف مؤقتة أحدث،
// والتطبيق ينفّذ الخطة المعاينة بعينها، وإشعار الدعوة وحفظ الملخص بعنوان فيه الاسم
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
const { itemState, panelInboxSrc, samePlan } = await import('./panel-admin.js');
const { panelCurrent } = await import('./panel.js');
const { noteOf } = await import('./panel-judge.js');

const DAY = 864e5;
const now = Date.parse('2026-12-10T12:00:00Z');
const iso = (t: number) => new Date(t).toISOString();

Deno.test('itemState: أُعيد كل محكّم بانقضاء الموعد والمهلة الإضافية جارية: متأخر لا «عاد إلى المقرّر الواحد»', () => {
  const as = [{ status: 'released', release_reason: 'expired', due_date: iso(now - DAY), settings_snapshot: { grace_days: 2 } }];
  assertEquals(itemState(as, [], now), 'late');
  assertEquals(itemState(as, [], now + 2 * DAY), 'routed');
  assertEquals(itemState([{ ...as[0], release_reason: 'panel_off' }], [], now), 'routed');
});

Deno.test('panelInboxSrc: بند بلا محكّم قائم في المهلة الإضافية عالق للإدارة، ولا يُعد إن كان مغلقًا أو أُسند من جديد', () => {
  const base = { members: [], capstones: {}, names: { p1: 'س' }, experts: {}, cohorts: {}, now };
  const rel = { participant_id: 'p1', version_id: 'v1', status: 'released', release_reason: 'expired', due_date: iso(now - DAY), settings_snapshot: { grace_days: 2 } };
  assertEquals(panelInboxSrc({ ...base, assignments: [rel], closes: [] }).panel_stuck.length, 1);
  assertEquals(panelInboxSrc({ ...base, assignments: [rel, { ...rel, status: 'assigned', due_date: iso(now + 5 * DAY) }], closes: [] }).panel_stuck.length, 0);
  assertEquals(panelInboxSrc({ ...base, assignments: [rel], closes: [{ decision: 'panel_close', version_id: 'v1', participant_id: 'p1', created_at: iso(now) }] }).panel_stuck.filter((x: any) => x.sub.includes('لا محكّم')).length, 0);
  // المتأخر القائم يبقى كما كان، والمستقبلي لا
  const out = panelInboxSrc({ ...base, assignments: [{ ...rel, status: 'assigned', release_reason: null }, { ...rel, version_id: 'v2', status: 'assigned', due_date: iso(now + DAY) }], closes: [] });
  assertEquals(out.panel_overdue.length, 1);
});

Deno.test('panelCurrent: نتيجة مؤقتة لنسخة أحدث لا تُخفي المنشورة قبلها', () => {
  const rows = [
    { kind: 'panel', decision: 'panel_close', version_id: 'v1', score: 70, created_at: iso(now - 10 * DAY), meta: {} },
    { kind: 'panel', decision: 'panel_close', version_id: 'v2', score: 50, created_at: iso(now - DAY), meta: { provisional_until: iso(now + DAY) } },
  ];
  assertEquals(panelCurrent(rows, now)?.version_id, 'v1');
  assertEquals(panelCurrent(rows, now + 2 * DAY)?.version_id, 'v2');
});

Deno.test('samePlan: التطبيق يطابق المعاينة بعينها والترتيب لا يهم', () => {
  const a = [{ version_id: 'v1', expert_id: 'A' }, { version_id: 'v2', expert_id: 'B' }];
  assert(samePlan([...a].reverse(), a));
  assert(!samePlan(a, [{ version_id: 'v1', expert_id: 'A' }, { version_id: 'v2', expert_id: 'C' }]));
  assert(!samePlan(a.slice(0, 1), a));
});

Deno.test('noteOf: إشعار الدعوة في مركز الرسائل، وحفظ الملخص بعنوان فيه اسم المشارك', () => {
  assert(noteOf('call', { name: '«الدفعة»' })!.title.includes('الدفعة'));
  const s = noteOf('summary_done', { name: 'سارة' })!;
  assert(s.title.includes('سارة'));
  assert(s.resolve);
});
