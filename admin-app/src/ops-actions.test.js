import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { CARDS_NO_REVIEWER_KEY, opsVerdict, uncoveredActions, FALLBACK_SETTING_HREF } from '../../supabase/functions/leaders-api/ops-health.js';
import { eventOf, screenOf } from '../../supabase/functions/_shared/notify-routing.js';

describe('طريق الإصلاح في عطل المحكّمين', () => {
  it('names the cohorts of those with nobody, most first, with a link to each cohort file', () => {
    expect(uncoveredActions([{ id: 'c1', name: 'دفعة سفراء', n: 6 }, { id: null, name: null, n: 3 }])).toEqual([
      { label: '«دفعة سفراء»: 6', href: '#/leaders/programs/c1' },
      { label: 'بلا دفعة: 3', href: null },
    ]);
    expect(uncoveredActions(null)).toEqual([]);
  });
  it('both coverage issues carry their fix, and the settings link appears once', () => {
    const v = opsVerdict({ coverage: { fallback: 'unset', nobody: 9, nobody_cohorts: [{ id: 'c1', name: 'سفراء', n: 9 }] } });
    const fb = v.issues.find((i) => i.key === 'fallback_advisor');
    const un = v.issues.find((i) => i.key === 'uncovered');
    expect(fb.actions).toEqual([{ label: 'اضبطه الآن', href: FALLBACK_SETTING_HREF }]);
    expect(un.actions).toEqual([{ label: '«سفراء»: 9', href: '#/leaders/programs/c1' }]);
    const ok = opsVerdict({ coverage: { fallback: 'ok', nobody: 2, nobody_cohorts: [{ id: 'c2', name: 'ب', n: 2 }] } });
    expect(ok.issues.find((i) => i.key === 'uncovered').actions.map((x) => x.href)).toEqual(['#/leaders/programs/c2', FALLBACK_SETTING_HREF]);
  });
  // المرحلة ج2: بطاقة مسلّمة وصاحبها بلا أحد سطر أحمر بروابط دفعات البطاقات نفسها حيث يُعيَّن المستشار
  it('submitted cards with no reviewer are a red issue linking to their cohorts', () => {
    const v = opsVerdict({ coverage: { fallback: 'ok', nobody: 5, nobody_cohorts: [{ id: 'c1', name: 'أ', n: 5 }], cards_no_reviewer: 2, cards_no_reviewer_cohorts: [{ id: 'c1', name: 'أ', n: 2 }] } });
    const i = v.issues.find((x) => x.key === CARDS_NO_REVIEWER_KEY);
    expect(i.level).toBe('red');
    expect(i.text).toBe('بطاقتا مبادرة مسلّمتان بلا مراجع: لا مستشار لأصحابها ولا مشرف افتراضي');
    expect(i.text + i.hint).not.toMatch(/[-–—]/);
    expect(i.actions).toEqual([{ label: '«أ»: 2', href: '#/leaders/programs/c1' }, { label: 'اضبطه الآن', href: FALLBACK_SETTING_HREF }]);
    // لا بطاقة، أو تعذّرت القراءة (null): لا سطر
    for (const n of [0, null, undefined]) expect(opsVerdict({ coverage: { fallback: 'ok', nobody: 5, cards_no_reviewer: n } }).issues.some((x) => x.key === CARDS_NO_REVIEWER_KEY)).toBe(false);
  });
  it('the alert is routed like the capstone one, and raised from the single gate notifier', () => {
    expect(eventOf('card_no_reviewer')).toMatchObject({ category: eventOf('capstone_no_reviewer').category, tier: eventOf('capstone_no_reviewer').tier, locked: false });
    expect(screenOf('card_no_reviewer')).toBe('#/leaders/mailcenter');
    const src = readFileSync(resolve(process.cwd(), 'supabase/functions/leaders-api/model-digest.ts'), 'utf8');
    expect(src).toMatch(/CARD_NO_REVIEWER_ALERT = 'card_no_reviewer'/);
    expect(src).toMatch(/raiseAlert\(CARD_NO_REVIEWER_ALERT, \{ participant_id: p\.id, reason \}, \{ key: p\.id/);
    const sys = readFileSync(resolve(process.cwd(), 'supabase/functions/leaders-api/system.ts'), 'utf8');
    expect(sys).toContain('cards_no_reviewer: cardsWaiting, cards_no_reviewer_cohorts: cardsCohorts');
  });
});
