// حراس المشاركين الأحياء: عدّ من ينقلهم فتح دفعة جهة على برنامج آخر، وكشف الإخفاء الذي يكسر مرحلة، وسؤال التأكيد
import { describe, expect, it, vi } from 'vitest';
import { cohortProgressCount, cohortsAfter, hideBreaksStage, moveConfirmText, moveImpact, newlyBroken, orgMoveImpact, programLockedText } from '../../supabase/functions/leaders-api/logic.js';
import { confirmMoveText, MOVE_CANCELLED, saveCohort } from './cohort-guard.js';

const old = { id: 'c1', name: 'سفراء 2026', organization_id: 'o1', program_id: 'pa', status: 'running', starts_on: '2026-09-01' };
const people = [
  { id: 'p1', organization_id: 'o1' }, { id: 'p2', organization_id: 'o1' }, { id: 'p3', organization_id: 'o1' },
  { id: 'p4', organization_id: 'o2' },
];
// p1 وp2 لهما تقدم، وp3 بلا تقدم، وp2 ملحق يدويًا بالدفعة القائمة فيبقى فيها
const world = {
  cohorts: [old, { id: 'c0', is_default: true, program_id: 'pa', status: 'running' }],
  participants: people,
  enrollments: [{ participant_id: 'p2', cohort_id: 'c1', status: 'active', created_at: '2026-09-02' }],
  progress: [{ participant_id: 'p1' }, { participant_id: 'p2' }, { participant_id: 'p4' }],
};

describe('orgMoveImpact', () => {
  // تصور المرحلة 4: الدفعة إلحاق صريح لا استنتاج بالجهة، ففتح دفعة جهة أحدث أو أولى لا ينقل أحدًا، ولا يُسأل تأكيد نقل
  it('دفعة جهة أحدث على برنامج آخر لا تنقل أحدًا: الملحق باقٍ في دفعته وغير الملحق على الاحتياط العام', () => {
    const next = { id: 'new', name: 'دفعة 2027', organization_id: 'o1', program_id: 'pb', status: 'open', starts_on: '2027-01-01' };
    expect(orgMoveImpact(world, next)).toEqual({ count: 0, from: [] });
  });
  it('على البرنامج نفسه لا نقل يُعد', () => {
    expect(orgMoveImpact(world, { id: 'new', organization_id: 'o1', program_id: 'pa', status: 'open', starts_on: '2027-01-01' }).count).toBe(0);
  });
  it('دفعة أقدم، ودفعة بلا جهة، لا تمس أحدًا', () => {
    expect(orgMoveImpact(world, { id: 'new', organization_id: 'o1', program_id: 'pb', status: 'open', starts_on: '2025-01-01' }).count).toBe(0);
    expect(orgMoveImpact(world, { id: 'new', organization_id: null, program_id: 'pb', status: 'open' }).count).toBe(0);
  });
  it('أول دفعة للجهة لا تنقل من على الدفعة المفتوحة', () => {
    const w = { ...world, cohorts: [world.cohorts[1]] };
    expect(orgMoveImpact(w, { id: 'new', organization_id: 'o1', program_id: 'pb', status: 'open' })).toEqual({ count: 0, from: [] });
  });
});

describe('moveImpact', () => {
  const newer = { id: 'c2', name: 'دفعة 2027', organization_id: 'o1', program_id: 'pb', status: 'running', starts_on: '2027-01-01' };
  const cohorts = [...world.cohorts, newer];
  // تصور المرحلة 4: العضوية إلحاق صريح، فتغيير حال الدفعة أو جهتها أو بدايتها لا يُخرج أحدًا منها (القرار 5: الإغلاق لا يسحب)
  it('إغلاق دفعة الجهة أو إرجاعها مخططًا لها أو نقلها لجهة أخرى أو تبكيرها لا ينقل أحدًا', () => {
    const w = { ...world, enrollments: [...world.enrollments, { participant_id: 'p1', cohort_id: 'c2', status: 'active', created_at: '2027-01-02' }] };
    for (const change of [{ status: 'closed' }, { status: 'planned' }, { organization_id: null }, { organization_id: 'o2' }, { starts_on: '2025-01-01' }]) {
      expect(moveImpact(w, cohorts, cohortsAfter(cohorts, { ...newer, ...change }))).toEqual({ moved: 0, stay: 0, from: [], to: [] });
    }
  });
  it('تغيير برنامج الدفعة يُعد بقاءً على برنامج آخر لأعضائها الملحقين، ومنه الدفعة المفتوحة لمن على احتياطها', () => {
    const w = { ...world, enrollments: [...world.enrollments, { participant_id: 'p1', cohort_id: 'c2', status: 'active', created_at: '2027-01-02' }] };
    expect(moveImpact(w, cohorts, cohortsAfter(cohorts, { ...newer, program_id: 'pa' }))).toMatchObject({ moved: 0, stay: 1 });
    const def = world.cohorts[1];
    const solo = { ...world, participants: [{ id: 'p1', organization_id: null }] };
    expect(moveImpact(solo, world.cohorts, cohortsAfter(world.cohorts, { ...def, program_id: 'pb' }))).toMatchObject({ moved: 0, stay: 1 });
  });
  it('بلا تغيير ولا تقدم: لا شيء', () => {
    expect(moveImpact(world, cohorts, cohorts)).toEqual({ moved: 0, stay: 0, from: [], to: [] });
    expect(moveImpact({ ...world, progress: [] }, cohorts, cohortsAfter(cohorts, { ...newer, status: 'closed' })).moved).toBe(0);
  });
});

describe('cohortProgressCount', () => {
  it('أعضاء الدفعة فعلًا (الملحقون بها) ولهم تقدم', () => {
    expect(cohortProgressCount(world, 'c1')).toBe(1);
    expect(cohortProgressCount({ ...world, progress: [] }, 'c1')).toBe(0);
  });
});

describe('hideBreaksStage', () => {
  const stages = [
    { key: 's1', title_ar: 'التمهيد' },
    { key: 's2', title_ar: 'التطبيق', rules: { complete: 'any' } },
    { key: 's3', title_ar: 'الختام' },
  ];
  const reqs = [
    { code: 'A', stage_key: 's1', required: true }, { code: 'B', stage_key: 's1', required: false },
    { code: 'C', stage_key: 's2', required: true },
    { code: 'D', stage_key: 's3', required: true }, { code: 'E', stage_key: 's3', required: true },
  ];
  it('إخفاء آخر بند إلزامي في مرحلة تكتمل بإلزاميتها يكسرها', () => {
    expect(hideBreaksStage(stages, reqs, ['A'])).toEqual([{ key: 's1', title_ar: 'التمهيد' }]);
    expect(hideBreaksStage(stages, reqs, ['D', 'E']).map((s) => s.key)).toEqual(['s3']);
  });
  it('مرحلة تكتمل بأي بند تنكسر بإخفاء كل بنودها', () => {
    expect(hideBreaksStage(stages, reqs, ['C']).map((s) => s.key)).toEqual(['s2']);
    // قاعدة «الاختياري لا يُحسب» (2026-11-21): بند اختياري باقٍ لا يكمل المرحلة ولو كانت «بأي بند»، فإخفاء آخر إلزامي يكسرها
    const more = [...reqs, { code: 'F', stage_key: 's2', required: false }];
    expect(hideBreaksStage(stages, more, ['C']).map((s) => s.key)).toEqual(['s2']);
    // وبند إلزامي آخر باقٍ يبقيها سليمة
    expect(hideBreaksStage(stages, [...reqs, { code: 'G', stage_key: 's2', required: true }], ['C'])).toEqual([]);
  });
  it('مرحلة اختيارية لا يقف عليها شيء يُخفى ما فيها، والمسماة في «بعد مراحل» تُحرس', () => {
    const opt = [{ key: 's1', title_ar: 'إثراء', rules: { mode: 'optional' } }, { key: 's2', title_ar: 'التطبيق' }];
    const r = [{ code: 'A', stage_key: 's1', required: true }, { code: 'C', stage_key: 's2', required: true }];
    expect(hideBreaksStage(opt, r, ['A'])).toEqual([]);
    const gated = [opt[0], { key: 's2', title_ar: 'التطبيق', rules: { unlock: 'stages', after: ['s1'] } }];
    expect(hideBreaksStage(gated, r, ['A']).map((s) => s.key)).toEqual(['s1']);
  });
  it('البنود المقيدة بمستوى: إخفاء بند المتقدمين وحده يكسر مرحلتهم ولو بقي بند المبتدئين', () => {
    const lv = [
      { code: 'R1', stage_key: 's1', required: true, dimension: 'milestone', level: 'beginner' },
      { code: 'R2', stage_key: 's1', required: true, dimension: 'milestone', level: 'advanced' },
    ];
    expect(hideBreaksStage([stages[0]], lv, ['R2']).map((s) => s.key)).toEqual(['s1']);
    // بند عام إلزامي ظاهر يكمل المرحلة للجميع
    expect(hideBreaksStage([stages[0]], [...lv, { code: 'G', stage_key: 's1', required: true }], ['R2'])).toEqual([]);
  });
  it('newlyBroken: ما كان مكسورًا قبل الحفظ لا يُحتسب', () => {
    expect(newlyBroken([{ key: 's1' }, { key: 's2' }], [{ key: 's1' }])).toEqual([{ key: 's2' }]);
    expect(newlyBroken([{ key: 's1' }], [{ key: 's1' }])).toEqual([]);
  });
  it('يبقى بند إلزامي ظاهر، أو البند اختياري: لا كسر', () => {
    expect(hideBreaksStage(stages, reqs, ['D'])).toEqual([]);
    expect(hideBreaksStage(stages, reqs, ['B'])).toEqual([]);
    expect(hideBreaksStage(stages, reqs, [])).toEqual([]);
  });
});

describe('saveCohort', () => {
  it('confirm_move يُعرض بعدده، ولا يُرسل التأكيد إلا بالموافقة', async () => {
    const refused = { success: false, code: 'confirm_move', affected: 3, from: [{ id: 'c1', name: 'سفراء 2026' }] };
    const call = vi.fn().mockResolvedValueOnce(refused).mockResolvedValueOnce({ success: true });
    const confirm = vi.fn().mockResolvedValue(true);
    expect(await saveCohort({ name: 'د' }, confirm, call)).toEqual({ success: true });
    expect(confirm.mock.calls[0][0]).toBe(confirmMoveText(refused));
    expect(confirm.mock.calls[0][0]).toContain('3 مشاركين');
    expect(confirm.mock.calls[0][0]).toContain('«سفراء 2026»');
    expect(call.mock.calls[1][1]).toEqual({ name: 'د', confirm_move: true });
  });
  it('الرفض يبقي الدفعة بلا حفظ، وأي رد آخر يمر كما هو', async () => {
    const call = vi.fn().mockResolvedValue({ success: false, code: 'confirm_move', affected: 1 });
    expect(await saveCohort({}, vi.fn().mockResolvedValue(false), call)).toEqual({ success: false, message: MOVE_CANCELLED });
    expect(call).toHaveBeenCalledTimes(1);
    const other = vi.fn().mockResolvedValue({ success: false, message: 'خطأ' });
    const ask = vi.fn();
    expect(await saveCohort({}, ask, other)).toEqual({ success: false, message: 'خطأ' });
    expect(ask).not.toHaveBeenCalled();
  });
});

describe('صياغة العدد', () => {
  it('المفرد والمثنى والجمع والتمييز، في السؤال ورفض تغيير البرنامج', () => {
    const t = (n) => moveConfirmText({ affected: n, from: [{ id: 'c1', name: 'أ' }], to: [{ id: 'c2', name: 'ب' }] });
    expect(t(1)).toContain('ينتقل تلقائيًا مشارك واحد من «أ» إلى «ب»');
    expect(t(1)).toContain('ويفقد ما أنجزه');
    expect(t(2)).toContain('مشاركان');
    expect(t(7)).toContain('7 مشاركين');
    expect(t(11)).toContain('11 مشاركًا');
    expect(moveConfirmText({ affected: 3, from: [{ id: 'c1', name: 'أ' }], to: [{ id: null, name: '' }] })).toContain('إلى بلا دفعة');
    expect(programLockedText(1)).toContain('فيها مشارك واحد');
    expect(programLockedText(4)).toContain('فيها 4 مشاركين');
    expect(t(5)).not.toMatch(/[\u2013\u2014]/);
  });
});

import { enrollCohort, ENROLL_CANCELLED } from './cohort-guard.js';
describe('الإلحاق بدفعة بحارس النقل (enrollCohort)', () => {
  // من أنهى برنامجه وله مبادرة: نافذة واحدة فيها الاختيار، والجديدة هي المحددة ابتداءً، والاختيار يُرسل دائمًا
  it('finished: الاختيار داخل السؤال نفسه، ويُرسل new أو keep مع التأكيد', async () => {
    for (const [answer, initiative] of [[{ checked: true }, 'new'], [{ checked: false }, 'keep']]) {
      const call = vi.fn().mockResolvedValueOnce({ success: false, code: 'confirm_move', affected: 0, finished: 1, from: [], to: [{ id: 'c2', name: 'ب' }] }).mockResolvedValueOnce({ success: true, enrolled: 1 });
      const ask = vi.fn().mockResolvedValue(answer);
      expect((await enrollCohort({ cohort_id: 'c2', participant_ids: ['p1'] }, ask, call)).success).toBe(true);
      const [text, opts] = ask.mock.calls[0];
      expect(text).toContain('اعتُمد تقييمه الختامي في برنامجه السابق');
      expect(text).not.toContain('يفقد');
      expect([opts.danger, opts.check.checked]).toEqual([false, true]);
      expect(call.mock.calls[1]).toEqual(['admin.cohort-enroll', { cohort_id: 'c2', participant_ids: ['p1'], confirm_move: true, initiative }]);
    }
  });
  it('finished مع من يفقد رحلته: النصان معًا والسؤال خطِر، والإلغاء لا يرسل شيئًا', async () => {
    const call = vi.fn().mockResolvedValue({ success: false, code: 'confirm_move', affected: 2, finished: 3, from: [{ id: 'c1', name: 'أ' }], to: [{ id: 'c2', name: 'ب' }] });
    const ask = vi.fn().mockResolvedValue(false);
    expect(await enrollCohort({ cohort_id: 'c2', participant_ids: ['p1'] }, ask, call)).toEqual({ success: false, message: ENROLL_CANCELLED });
    expect(ask.mock.calls[0][0]).toMatch(/مشاركان من «أ»[\s\S]*3 مشاركين من المنقولين/);
    expect(ask.mock.calls[0][1].danger).toBe(true);
    expect(call).toHaveBeenCalledTimes(1);
  });
  it('confirm_move يُسأل عنه، والموافقة تعيد الإرسال بالتأكيد على admin.cohort-enroll', async () => {
    const call = vi.fn().mockResolvedValueOnce({ success: false, code: 'confirm_move', affected: 1, from: [{ id: 'c1', name: 'سفراء' }], to: [{ id: 'c2', name: 'أفراد' }] }).mockResolvedValueOnce({ success: true, enrolled: 1 });
    const ask = vi.fn().mockResolvedValue(true);
    const r = await enrollCohort({ cohort_id: 'c2', participant_ids: ['p1'] }, ask, call);
    expect(r).toEqual({ success: true, enrolled: 1 });
    expect(ask.mock.calls[0][0]).toMatch(/مشارك واحد من «سفراء» إلى «أفراد»/);
    expect(call.mock.calls[1]).toEqual(['admin.cohort-enroll', { cohort_id: 'c2', participant_ids: ['p1'], confirm_move: true }]);
  });
  it('الرفض لا يرسل شيئًا ويقول لم يُنقل أحد', async () => {
    const call = vi.fn().mockResolvedValue({ success: false, code: 'confirm_move', affected: 2 });
    expect(await enrollCohort({ cohort_id: 'c2', participant_ids: ['p1'] }, async () => false, call)).toEqual({ success: false, message: ENROLL_CANCELLED });
    expect(call).toHaveBeenCalledTimes(1);
  });
});

import { enrollImpact } from '../../supabase/functions/leaders-api/logic.js';
describe('أثر الإلحاق (enrollImpact)', () => {
  const cohorts = [
    { id: 'c1', name: 'سفراء', organization_id: 'o1', program_id: 'A', status: 'running', created_at: '2026-09-01' },
    { id: 'c2', name: 'أفراد ب', organization_id: null, program_id: 'B', status: 'open', created_at: '2026-10-01' },
    { id: 'c3', name: 'أفراد أ', organization_id: null, program_id: 'A', status: 'open', created_at: '2026-10-01' },
  ];
  const world = { cohorts, participants: [{ id: 'p1', organization_id: 'o1' }, { id: 'p2', organization_id: 'o1' }], enrollments: [], progress: [{ participant_id: 'p1' }] };
  it('غير الملحق لا يُعد منقولًا: لا دفعة له يُنقل منها (تصور المرحلة 4)', () => {
    expect(enrollImpact(world, cohorts[1]).moved).toBe(0);
  });
  it('يُعد من له تقدم ويتغير برنامجه وحده، والبرنامج نفسه لا يُعد', () => {
    const world = { cohorts, participants: [{ id: 'p1', organization_id: 'o1' }, { id: 'p2', organization_id: 'o1' }],
      enrollments: [{ participant_id: 'p1', cohort_id: 'c1', status: 'active', created_at: '2026-09-02' }], progress: [{ participant_id: 'p1' }] };
    expect(enrollImpact(world, cohorts[1])).toEqual({ moved: 1, from: [{ id: 'c1', name: 'سفراء' }], to: [{ id: 'c2', name: 'أفراد ب' }] });
    expect(enrollImpact(world, cohorts[2]).moved).toBe(0);
    expect(enrollImpact(world, cohorts[0]).moved).toBe(0);
  });
});

import { assignOrgGuarded, ORG_MOVE_CANCELLED } from './cohort-guard.js';
describe('نقل الجهة بحارس الدفعة (assignOrgGuarded، تصور المرحلة 4)', () => {
  it('confirm_move يُسأل بنص الخادم نفسه، ثم يُعاد بالتأكيد', async () => {
    const call = vi.fn().mockResolvedValueOnce({ success: false, code: 'confirm_move', message: 'نقل الجهة ينقل مشاركًا واحدًا من «أ» إلى «ب» مع جهته. أكّد النقل إن كان مقصودًا.', affected: 1 })
      .mockResolvedValueOnce({ success: true, moved: 1 });
    const ask = vi.fn().mockResolvedValue(true);
    expect(await assignOrgGuarded({ participant_ids: ['p1'], organization_id: 'o2' }, ask, call)).toEqual({ success: true, moved: 1 });
    expect(ask.mock.calls[0][0]).toContain('من «أ» إلى «ب»');
    expect(call.mock.calls[1]).toEqual(['admin.assign-org', { participant_ids: ['p1'], organization_id: 'o2', confirm_move: true }]);
  });
  it('الرفض لا يعيد الإرسال', async () => {
    const call = vi.fn().mockResolvedValue({ success: false, code: 'confirm_move', message: 'x' });
    expect(await assignOrgGuarded({ participant_ids: ['p1'] }, async () => false, call)).toEqual({ success: false, message: ORG_MOVE_CANCELLED });
    expect(call).toHaveBeenCalledTimes(1);
  });
});
