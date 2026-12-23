// رأي المشارك بعد السبرنت: عمّا سلّمه هو وحده، نقرة لكل سؤال، ولا رقم للوحة قبل خمسة
import './_test_env.ts';
import { assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const PU = await import('./sprint-pulse.ts');
const { pulseLine, pulseSummary } = await import('./sprint-pulse.js');

type Row = Record<string, any>;
const P = '00000000-0000-4000-8000-000000000001';
const old = new Date(Date.now() - 30 * 864e5).toISOString();
const st = (key: string, sort: number) => ({ program_id: 'prog', key, sort, title_ar: key, phase: 'qualification', duration_days: 14, active: true, rules: { sprint: { unit: 'سبرنت' } } });
const rq = (id: string, stage_key: string) => ({ id, program_id: 'prog', stage_key, code: id, kind: 'check', title_ar: id, config: {}, required: true, active: true, sort: 1, dimension: null, level: null });
const world = (extra: Row = {}) => installFake({
  participants: [{ id: P, status: 'active', is_demo: false, is_test: false, created_at: old, joined_at: old }], audit_log: [], app_settings: [], sprint_pulse: [],
  programs: [{ id: 'prog', is_default: true, archived_at: null, name: 'x' }], cohorts: [], enrollments: [], experts: [], final_evaluations: [], raters: [], reports: [], assessments: [], capstone_updates: [], participant_milestones: [],
  participant_stage_overrides: [], participant_due_extensions: [], model_submissions: [], coaching_sessions: [], workshop_sessions: [], program_milestones: [],
  journey_stages: [st('s1', 1), st('s2', 2)], stage_requirements: [rq('a', 's1'), rq('b', 's2')],
  participant_requirements: [{ participant_id: P, requirement_id: 'a', status: 'done', completed_at: old }],
  placements: ['milestone', 'impact', 'leadership'].map((dimension) => ({ participant_id: P, dimension, level: 'beginner', approved_at: old })), ...extra,
}, { embed: (table: string, r: Row, t: Record<string, Row[]>) => (table === 'sprint_pulse' ? { participants: t.participants.find((x) => x.id === r.participant_id) } : null) } as any) as any;
const me = { id: P, status: 'active', is_demo: false, created_at: old, joined_at: old };

Deno.test('نقرة تحفظ سؤالها وحده، والثانية لا تمحو الأولى، والتصحيح يحل محلها', async () => {
  const db = world();
  try {
    assertEquals(await PU.mine(me, { stage_key: 's1' }), { success: true, ready: true, answers: { useful: null, hours: null } });
    await PU.save(me, { stage_key: 's1', useful: 1 });
    await PU.save(me, { stage_key: 's1', hours: 3 });
    await PU.save(me, { stage_key: 's1', useful: 2 });
    assertEquals(await PU.mine(me, { stage_key: 's1' }), { success: true, ready: true, answers: { useful: 2, hours: 3 } });
    assertEquals(db.tables.sprint_pulse.length, 1);
  } finally { db.restore(); }
});

Deno.test('لا رأي في سبرنت لم يسلّمه ولا مرحلة ليست له، ولا قيمة خارج الخيارات', async () => {
  const db = world();
  try {
    for (const key of ['s2', 'nope', null]) await assertRejects(() => PU.save(me, { stage_key: key, useful: 1 }), Error, 'بعد أن تسلّم');
    for (const bad of [{}, { useful: 4 }, { useful: '1' }, { hours: 0 }, { useful: 1, hours: 1 }]) await assertRejects(() => PU.save(me, { stage_key: 's1', ...bad }), Error, 'غير معروفة');
    assertEquals(db.tables.sprint_pulse, []);
  } finally { db.restore(); }
});

Deno.test('الخلاصة: كل سؤال وحده من خمسة، والوسيط من فئات الوقت', () => {
  const rows = (n: number, x: Row) => Array.from({ length: n }, () => ({ stage_key: 's1', ...x }));
  assertEquals(pulseSummary(rows(4, { useful: 1, hours: 2 })), {});
  const s = pulseSummary([...rows(4, { useful: 1, hours: 2 }), { stage_key: 's1', useful: 3, hours: null }, { stage_key: 's2', useful: 1, hours: 1 }]);
  assertEquals(s, { s1: { useful: { n: 5, share: 'most' }, hours: null } });
  assertEquals(pulseLine(s.s1), 'أغلبهم سيستعملون ما عملوه أو بعضه (5 مشاركين فأكثر)');
  assertEquals(pulseSummary([1, 1, 2, 3, 4, 4].map((hours) => ({ stage_key: 's1', hours }))).s1.hours, { n: 5, mid: 2 });
  // «بعضه» استعمال لا رفض، وإجماع الكل على «لا» لا يُكتب نسبة
  assertEquals(pulseSummary(rows(6, { useful: 2 })).s1.useful, { n: 5, share: 'most' });
  assertEquals(pulseLine(pulseSummary(rows(5, { useful: 3 })).s1), 'قليل منهم سيستعملون ما عملوه أو بعضه (5 مشاركين فأكثر)');
  // العددان مختلفان: لكل سؤال عدده
  assertEquals(pulseLine(pulseSummary([...rows(5, { useful: 1 }), ...rows(15, { hours: 1 })]).s1), 'أغلبهم سيستعملون ما عملوه أو بعضه (5 مشاركين فأكثر)، والوقت الفعلي غالبًا أقل من ساعتين (15 مشاركًا فأكثر)');
});
Deno.test('إجابة سادسة لا تُعرف من تغيّر السطر', () => {
  const five = [1, 1, 1, 1, 3].map((useful) => ({ stage_key: 's1', useful }));
  const line = (more: number[]) => pulseLine(pulseSummary([...five, ...more.map((useful) => ({ stage_key: 's1', useful }))]).s1);
  assertEquals(new Set([line([]), line([1]), line([3])]).size, 1);
});
Deno.test('خلاصة اللوحة: عن المحتوى الحالي وحده، وبلا حسابات العرض والاختبار', async () => {
  const live = [rq('a', 's1'), rq('b', 's2')];
  const who = (i: number, x: Row = {}) => ({ id: `p${i}`, status: 'active', is_demo: false, is_test: false, merged_into: null, created_at: old, ...x });
  const people = [...Array.from({ length: 5 }, (_, i) => who(i)), who(5, { is_test: true }), who(6, { is_demo: true })];
  const vote = (p: Row, stage_key: string, program_version_id: string | null, useful: number) => ({ participant_id: p.id, program_id: 'prog', stage_key, useful, hours: null, program_version_id, updated_at: old });
  const db = world({
    participants: people,
    program_versions: [{ id: 'v1', program_id: 'prog', number: 1, data: { stages: [], requirements: [rq('a', 's1'), rq('gone', 's2')] } }, { id: 'v2', program_id: 'prog', number: 2, data: { stages: [], requirements: live } }],
    // s1 لم يتغيّر بين النسختين، وs2 تبدّل محتواه؛ وحسابا العرض والاختبار أجابا «لا»
    sprint_pulse: people.flatMap((p, i) => [vote(p, 's1', i % 2 ? 'v1' : 'v2', i > 4 ? 3 : 1), vote(p, 's2', 'v1', 1)]),
  });
  try {
    assertEquals(await PU.boardPulse('prog', live), { s1: { useful: { n: 5, share: 'most' }, hours: null } });
    db.tables.sprint_pulse = db.tables.sprint_pulse.filter((r: Row) => r.participant_id !== 'p0');
    assertEquals(await PU.boardPulse('prog', live), {});
  } finally { db.restore(); }
});
