// الحالة المحسوبة (فجوة الحالة 2026-12-01): مصفوفة كل حالة × إلحاق × بدء الدفعة × اجتياز ختامي، والتطابق مع final.js
import { describe, expect, it } from 'vitest';
import { programState, toolsEligible, programStateCounts, finalPassed, cohortStarted } from '../../supabase/functions/leaders-api/logic.js';
import { PASSING, statusAfterFinal } from '../../supabase/functions/leaders-api/final.js';
import { PARTICIPANT_STATUS } from '../../supabase/functions/leaders-api/labels.js';
import { pipelineStage } from '../../supabase/functions/leaders-api/insight.js';

const TODAY = '2026-12-01';
const cohorts = [{ id: 'on', starts_on: '2026-11-01' }, { id: 'soon', starts_on: '2027-01-01' }, { id: 'def', is_default: true, starts_on: '2099-01-01' }, { id: 'open', starts_on: null }];
const STATUSES = Object.keys(PARTICIPANT_STATUS);
const APPROVED = ['placed', 'enrolled', 'completed'];

describe('programState: المصفوفة', () => {
  for (const status of STATUSES) for (const enrolled of [true, false]) for (const started of [true, false]) for (const passed of [true, false]) {
    it(`${status} إلحاق=${enrolled} بدأت=${started} اجتاز=${passed}`, () => {
      const enr = enrolled ? [{ cohort_id: started ? 'on' : 'soon', status: 'active' }] : [];
      const fin = passed ? { status: 'approved', decision: 'pass' } : null;
      const got = programState({ status }, enr, cohorts, fin, TODAY);
      let want;
      if (['withdrawn', 'suspended'].includes(status)) want = 'out';
      else if (!APPROVED.includes(status)) want = 'before';
      else if (status === 'completed' || passed) want = 'completed';
      else want = enrolled && started ? 'in_program' : 'approved';
      expect(got).toBe(want);
      expect(toolsEligible({ status }, enr, cohorts, TODAY)).toBe(APPROVED.includes(status) && enrolled && started);
    });
  }
});

describe('حدود الإلحاق والدفعة', () => {
  it('الافتراضية والمفتوحة بلا تاريخ تُعدّان بدأتا، واليوم نفسه بداية', () => {
    expect(cohortStarted(cohorts[2], TODAY)).toBe(true);
    expect(cohortStarted(cohorts[3], TODAY)).toBe(true);
    expect(cohortStarted({ starts_on: TODAY }, TODAY + 'T08:00:00Z')).toBe(true);
    expect(cohortStarted(null, TODAY)).toBe(false);
  });
  it('الإلحاق المنسحب لا يُعدّ، وإلحاق في دفعة غير معروفة لا يُعدّ', () => {
    expect(programState({ status: 'placed' }, [{ cohort_id: 'on', status: 'withdrawn' }], cohorts, null, TODAY)).toBe('approved');
    expect(programState({ status: 'placed' }, [{ cohort_id: 'x', status: 'active' }], cohorts, null, TODAY)).toBe('approved');
  });
  it('الختامي: المعتمد بقرار ناجح وحده، وPASSING نفسها في final.js', () => {
    for (const d of PASSING) expect(finalPassed({ status: 'approved', decision: d })).toBe(true);
    expect(finalPassed({ status: 'pending', decision: 'pass' })).toBe(false);
    expect(finalPassed({ status: 'approved', decision: 'fail' })).toBe(false);
    // تطابق مع statusAfterFinal: ما يجعله «أنهى البرنامج» مكتوبًا هو ما تعدّه الدالة اجتيازًا
    for (const d of ['pass', 'pass_notes', 'extend', 'fail']) expect(finalPassed({ status: 'approved', decision: d })).toBe(statusAfterFinal('enrolled', d) === 'completed');
  });
});

describe('التطابق: لا حالة مخزنة تتغير', () => {
  it('programState وtoolsEligible وprogramStateCounts لا تعدّل صف المشارك ولا الإلحاقات', () => {
    const rows = STATUSES.map((status, i) => ({ id: 'p' + i, status }));
    const enrBy = new Map(rows.map((r) => [r.id, [{ cohort_id: 'on', status: 'active' }]]));
    const snap = JSON.stringify([rows, [...enrBy], cohorts]);
    const counts = programStateCounts(rows, enrBy, cohorts, new Map(), TODAY);
    expect(JSON.stringify([rows, [...enrBy], cohorts])).toBe(snap);
    expect(Object.values(counts).reduce((a, b) => a + b, 0)).toBe(rows.length);
    for (const r of rows) toolsEligible(r, enrBy.get(r.id), cohorts, TODAY);
    expect(JSON.stringify([rows, [...enrBy], cohorts])).toBe(snap);
  });
  it('pipelineStage يقرأ الحالة المحسوبة إن وُجدت، وإلا المخزنة كما كان', () => {
    expect(pipelineStage({ status: 'placed', program_state: 'in_program' })).toBe('enrolled');
    expect(pipelineStage({ status: 'enrolled', program_state: 'approved' })).toBe('placed');
    expect(pipelineStage({ status: 'placed' })).toBe('placed');
    expect(pipelineStage({ status: 'suspended', program_state: 'out' })).toBe('out');
  });
});
