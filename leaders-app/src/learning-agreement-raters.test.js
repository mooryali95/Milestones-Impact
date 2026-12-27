// اتفاق التعلم، المرحلة 3: السلوكان سياقًا لمدير قياس الأثر وحده بلا سؤال جديد، وعدّاد الدفعة في ملفها
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { RATER_SHARE_AR, raterBehaviors, raterSeesAgreement } from '../../supabase/functions/leaders-api/learning-agreement.js';

const read = (p) => readFileSync(resolve(__dirname, p), 'utf8');

describe('learning agreement phase 3: behaviors for the impact manager rater', () => {
  it('only the manager slot of pre and post sees them', () => {
    expect(raterSeesAgreement({ relation: 'manager', phase: 'pre' })).toBe(true);
    expect(raterSeesAgreement({ relation: 'manager', phase: 'post' })).toBe(true);
    expect(raterSeesAgreement({ relation: 'manager', phase: null })).toBe(true);
    expect(raterSeesAgreement({ relation: 'peer', phase: 'post' })).toBe(false);
    expect(raterSeesAgreement({ relation: 'report', phase: 'post' })).toBe(false);
    expect(raterSeesAgreement({ relation: 'manager', phase: 'f360' })).toBe(false);
    expect(raterSeesAgreement(null)).toBe(false);
  });

  it('behaviors become trimmed lines, nothing else from the answers', () => {
    expect(raterBehaviors({ behaviors: ' أفوض \n\n أستمع ', manager: 'دعم', review: '2027-01-01', project: 'سر' })).toEqual(['أفوض', 'أستمع']);
    expect(raterBehaviors({ manager: 'دعم' })).toEqual([]);
    expect(raterBehaviors(null)).toEqual([]);
    expect(raterBehaviors({ behaviors: Array.from({ length: 9 }, (_, i) => `س${i}`).join('\n') })).toHaveLength(6);
  });

  it('copy has no dashes and the participant is told who sees them', () => {
    expect(RATER_SHARE_AR).toContain('مديرك');
    expect(RATER_SHARE_AR).not.toMatch(/[-–—]/);
  });

  it('wired in the rater page, the agreement card, the invite mail and the cohort file', () => {
    expect(read('./screens/Rater.jsx')).toContain('data-testid="rater-behaviors"');
    expect(read('./screens/Models.jsx')).toContain('d.rater_note_ar');
    const core = read('../../supabase/functions/leaders-api/core.ts');
    expect(core).toMatch(/behaviors: string\[\] = \[\]/);
    const impact = read('../../supabase/functions/leaders-api/impact.ts');
    expect(impact.match(/behaviorsOf\(/g)?.length).toBe(3);
    expect(read('../../admin-app/src/screens/CohortSetup.jsx')).toContain('data-testid="cohort-agreements"');
    expect(read('../../supabase/functions/leaders-api/programs.ts')).toContain('agreements: agreeSub && agreeOk');
  });
});
