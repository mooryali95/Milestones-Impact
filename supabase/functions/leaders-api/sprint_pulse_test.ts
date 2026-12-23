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
}) as any;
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
  assertEquals(s, { s1: { useful: { n: 5, pct: 80 }, hours: null } });
  assertEquals(pulseLine(s.s1), '80% سيستعملون ما عملوه (5 مشاركين)');
  assertEquals(pulseSummary([1, 1, 2, 3, 4, 4].map((hours) => ({ stage_key: 's1', hours }))).s1.hours, { n: 6, mid: 2 });
});
