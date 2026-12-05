// تصور قرار الشهادة، المرحلة 2أ: المحلل الخالص resolvePolicy وcanSign بلا تغيير سلوك.
// جدول المطابقة: لكل (طريقة الاعتماد × حجم اللجنة × التعديل الكبير × الأصوات) نتيجة canSign = نتيجة approvalState الحالية
import { describe, expect, it } from 'vitest';
import { approvalState, canSign, decisionEvaluators, frozenPolicy, policyMethod, policySnapshot, resolvePolicy, SIGNER_ROLES } from '../../supabase/functions/leaders-api/logic.js';

const MODES = ['expert', 'committee_majority', 'committee_unanimous'];
const SIZES = [1, 2, 3, 4, 5, 7];
const votesOf = (yes, no) => [
  ...Array.from({ length: yes }, (_, i) => ({ by: `y${i}@x.sa`, vote: 'approve' })),
  ...Array.from({ length: no }, (_, i) => ({ by: `n${i}@x.sa`, vote: 'return' })),
];

describe('resolvePolicy: ترتيب القراءة ومصدره', () => {
  it('بلا إعداد: الافتراض الثابت', () => {
    expect(resolvePolicy({}).source).toBe('default');
    expect(resolvePolicy({ program: { final_eval: null } }).source).toBe('default');
  });
  it('إعداد البرنامج يُرد كما هو بلا ترجمة، ومصدره program', () => {
    const r = resolvePolicy({ program: { final_eval: { approval: 'committee_majority', committee_size: 3 } } });
    expect(r.source).toBe('program');
    expect(r.final_eval).toMatchObject({ approval: 'committee_majority', committee_size: 3 });
  });
});

describe('canSign: جدول المطابقة مع approvalState', () => {
  for (const approval of MODES) for (const committee_size of SIZES) for (const largeAdjust of [false, true]) {
    it(`${approval} × ${committee_size} × large_adjust=${largeAdjust}`, () => {
      const cfg = { approval, committee_size };
      const policy = resolvePolicy({ program: { final_eval: cfg } });
      for (let yes = 0; yes <= committee_size + 1; yes++) for (let no = 0; no <= committee_size + 1; no++) {
        const votes = votesOf(yes, no);
        const want = approvalState(votes, cfg, { largeAdjust });
        for (const role of ['lead', 'admin']) {
          const got = canSign(policy, role, { votes, largeAdjust });
          expect(got.allowed).toBe(true);
          expect(got.state).toEqual(want);
        }
      }
    });
  }
  it('الافتراض الثابت يطابق approvalState بلا إعداد', () => {
    const votes = votesOf(1, 0);
    expect(canSign(resolvePolicy({}), 'lead', { votes }).state).toEqual(approvalState(votes, null));
    expect(canSign(resolvePolicy({}), 'lead', { votes, largeAdjust: true }).state).toEqual(approvalState(votes, null, { largeAdjust: true }));
  });
});

describe('canSign: الإعدادات الناقصة والخاطئة تطابق approvalState', () => {
  const BAD = [{}, 'x', { approval: 'bogus' }, { committee_size: 0 }, { committee_size: 10 }, { committee_size: '3' }, { committee_size: NaN }, { approval: 'committee_majority' }];
  for (const cfg of BAD) for (const largeAdjust of [false, true]) {
    it(`${JSON.stringify(cfg)} × large_adjust=${largeAdjust}`, () => {
      const policy = resolvePolicy({ program: { final_eval: cfg } });
      for (let yes = 0; yes <= 4; yes++) for (let no = 0; no <= 4; no++) {
        const votes = votesOf(yes, no);
        expect(canSign(policy, 'lead', { votes, largeAdjust }).state).toEqual(approvalState(votes, cfg, { largeAdjust }));
      }
    });
  }
});

describe('canSign: من لا يوقّع', () => {
  it('أي دور خارج lead|deputy_approved|reviewer بمفتاح|admin يرد false', () => {
    expect(SIGNER_ROLES).toEqual(['lead', 'deputy_approved', 'admin']);
    const p = resolvePolicy({});
    for (const r of ['deputy', 'reviewer', 'coordinator', 'supervisor', 'sponsor', 'participant', null, undefined, 'advisor']) {
      expect(canSign(p, r, { votes: [] }).allowed).toBe(false);
    }
    expect(canSign(p, 'reviewer', { votes: [], reviewerKey: true }).allowed).toBe(true);
  });
});

describe('من قيّم: يشمل مقرر الوثيقة', () => {
  it('محرر الختامي ومقرر الوثيقة بالبريد وحده', () => {
    const rec = { submitted_by: 'A@x.sa', adjust: { edited_by: ['b@x.sa'] } };
    expect(decisionEvaluators(rec, 'C@x.sa')).toEqual(['a@x.sa', 'b@x.sa', 'c@x.sa']);
    expect(decisionEvaluators(rec, 'system')).toEqual(['a@x.sa', 'b@x.sa']);
    expect(decisionEvaluators(rec, 'sponsor:d@x.sa')).toEqual(['a@x.sa', 'b@x.sa']);
    expect(decisionEvaluators(rec, null)).toEqual(['a@x.sa', 'b@x.sa']);
  });
});

// المرحلة 2ج: سياسة الدفعة تُقرأ قبل البرنامج، ثلاث قيم وحدها، والتثبيت من اللقطة
describe('resolvePolicy وcanSign: سياسة الدفعة (2ج)', () => {
  const prog = { final_eval: { approval: 'committee_majority', committee_size: 5 } };
  it('سياسة الدفعة تغلب البرنامج، والقيم خارج الثلاث (ومنها majority) ترث', () => {
    expect(resolvePolicy({ program: prog, cohort: { approval_policy: { signers: 'all' } }, quorum: 2 })).toMatchObject({ source: 'cohort', signers: 'all', quorum: 2 });
    for (const bad of [null, {}, { signers: 'majority' }, { signers: 'x' }, 'all']) {
      expect(resolvePolicy({ program: prog, cohort: { approval_policy: bad } }).source).toBe('program');
    }
  });
  it('lead: النائب المعتمد وعضو الاطلاع بمفتاح لا يوقّعان، والقائد والمدير يوقّعان', () => {
    const p = resolvePolicy({ cohort: { approval_policy: { signers: 'lead' } } });
    expect(canSign(p, 'deputy_approved').allowed).toBe(false);
    expect(canSign(p, 'reviewer', { reviewerKey: true }).allowed).toBe(false);
    expect(canSign(p, 'lead').allowed).toBe(true);
    expect(canSign(p, 'admin').allowed).toBe(true);
  });
  it('all: يُعدّ مقعد الفريق لا عدد الموافقات، وصوت إعادة واحد يعيده', () => {
    const p = resolvePolicy({ cohort: { approval_policy: { signers: 'all' } }, quorum: 2 });
    const V = (as, vote = 'approve') => ({ by: `${as}@x.sa`, vote, as });
    expect(canSign(p, 'lead', { votes: [V('lead')] }).state).toMatchObject({ done: false, need: 2 });
    expect(canSign(p, 'lead', { votes: [V('lead'), V('deputy')] }).state.done).toBe(true);
    // النائب والمدير بلا القائد، والقائد والمدير بلا النائب، ومديران: لا اعتماد قبل آخر عضو
    expect(canSign(p, 'admin', { votes: [V('deputy'), V('admin')] }).state.done).toBe(false);
    expect(canSign(p, 'admin', { votes: [V('lead'), V('admin')] }).state.done).toBe(false);
    expect(canSign(p, 'admin', { votes: [{ by: 'a1@x.sa', vote: 'approve', as: 'admin' }, { by: 'a2@x.sa', vote: 'approve', as: 'admin' }] }).state.done).toBe(false);
    expect(canSign(p, 'lead', { votes: [V('lead'), V('deputy', 'return')] }).state).toMatchObject({ done: false, returned: true });
    // فريق فردي مع تعديل كبير: القائد ثم المدير للأرضية
    const p1 = resolvePolicy({ cohort: { approval_policy: { signers: 'all' } }, quorum: 1 });
    expect(canSign(p1, 'lead', { votes: [V('lead')], largeAdjust: true }).state.done).toBe(false);
    expect(canSign(p1, 'admin', { votes: [V('lead'), V('admin')], largeAdjust: true }).state.done).toBe(true);
  });
  it('any: توقيع واحد، والتعديل الكبير يرفعه إلى اثنين', () => {
    const p = resolvePolicy({ cohort: { approval_policy: { signers: 'any' } }, quorum: 2 });
    expect(canSign(p, 'deputy_approved', { votes: votesOf(1, 0) }).state.done).toBe(true);
    expect(canSign(p, 'lead', { votes: votesOf(1, 0), largeAdjust: true }).state).toMatchObject({ done: false, need: 2 });
  });
  it('frozenPolicy: من لقطة الرفع لا من الدفعة الحالية، وبلا لقطة سياسة فالبرنامج', () => {
    const snap = { policy: policySnapshot(resolvePolicy({ cohort: { approval_policy: { signers: 'all' } }, quorum: 2 })) };
    expect(snap.policy).toEqual({ source: 'cohort', signers: 'all', quorum: 2 });
    expect(frozenPolicy(snap, prog)).toMatchObject({ source: 'cohort', signers: 'all', quorum: 2 });
    expect(frozenPolicy({}, prog).source).toBe('program');
    expect(policyMethod(frozenPolicy(snap, prog))).toBe('cohort:all');
    expect(policyMethod(frozenPolicy({}, prog))).toBe('committee_majority');
  });
});
