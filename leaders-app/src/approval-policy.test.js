// تصور قرار الشهادة، المرحلة 2أ: المحلل الخالص resolvePolicy وcanSign بلا تغيير سلوك.
// جدول المطابقة: لكل (طريقة الاعتماد × حجم اللجنة × التعديل الكبير × الأصوات) نتيجة canSign = نتيجة approvalState الحالية
import { describe, expect, it } from 'vitest';
import { approvalState, canSign, decisionEvaluators, resolvePolicy, SIGNER_ROLES } from '../../supabase/functions/leaders-api/logic.js';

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
