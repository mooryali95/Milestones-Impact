import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { CARDS_NO_REVIEWER_KEY, UNROUTED_REPLIES_KEY, opsVerdict, uncoveredActions, FALLBACK_SETTING_HREF } from '../../supabase/functions/leaders-api/ops-health.js';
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
    // روابط الدفعات على سطر «بلا أحد» وحده، فلا تتكرر في البطاقة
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

describe('fallback advisor alarm states', () => {
  const COV = new Set(['fallback_advisor', 'uncovered', UNROUTED_REPLIES_KEY, CARDS_NO_REVIEWER_KEY]);
  const covIssues = (cov) => opsVerdict({ coverage: cov }).issues.filter((i) => COV.has(i.key));
  const fbOf = (cov) => opsVerdict({ coverage: cov }).issues.find((i) => i.key === 'fallback_advisor');
  it('ok: no fallback alarm; unset, missing, unapproved: red with the cause and the settings link', () => {
    expect(fbOf({ fallback: 'ok', nobody: 0 })).toBeUndefined();
    for (const st of ['unset', 'missing', 'unapproved']) {
      const i = fbOf({ fallback: st, nobody: 0 });
      expect(i.level).toBe('red');
      expect(i.text).toMatch(/^المشرف الافتراضي/);
      expect(i.actions[0]).toEqual({ label: 'اضبطه الآن', href: FALLBACK_SETTING_HREF });
    }
    expect(opsVerdict({ coverage: { fallback: 'missing', nobody: 0 } }).level).toBe('red');
  });
  it('the alarm counts the affected participants (non-demo nobody)', () => {
    expect(fbOf({ fallback: 'unset', nobody: 1 }).text).toMatch(/ويمس مشاركًا واحدًا$/);
    expect(fbOf({ fallback: 'unapproved', nobody: 12 }).text).toMatch(/ويمس 12 مشاركًا$/);
    expect(fbOf({ fallback: 'unset', nobody: 0 }).text).not.toMatch(/يمس/);
    expect(fbOf({ fallback: 'unset', nobody: 2 }).text).toMatch(/ويمس مشاركَين$/);
    expect(fbOf({ fallback: 'unset', nobody: 5 }).text).toMatch(/ويمس 5 مشاركين$/);
    // affected (بلا حسابات الاختبار) يسبق nobody في العدّ؛ وصفر affected لا يذكر العدد
    expect(fbOf({ fallback: 'unset', nobody: 7, affected: 4 }).text).toMatch(/ويمس 4 مشاركين$/);
    expect(fbOf({ fallback: 'unset', nobody: 3, affected: 0 }).text).not.toMatch(/يمس/);
  });
  it('fallback ok but nobody > 0: red uncovered alarm only; null (unreadable) counts nothing', () => {
    const v = opsVerdict({ coverage: { fallback: 'ok', nobody: 3, nobody_cohorts: [] } });
    expect(v.level).toBe('red');
    expect(covIssues({ fallback: 'ok', nobody: 3, nobody_cohorts: [] }).map((i) => i.key)).toEqual(['uncovered']);
    expect(covIssues({ fallback: null, nobody: null })).toEqual([]);
    // تعذّر قراءة الخبير (fallback: null) لا يرفع إنذار المشرف الافتراضي
    expect(fbOf({ fallback: null, nobody: 0 })).toBeUndefined();
  });
  it('unrouted replies in 30 days: amber with the settings link; 0 or null: nothing', () => {
    const i = opsVerdict({ coverage: { fallback: 'ok', nobody: 0, unrouted_replies_30d: 3 } }).issues.find((x) => x.key === UNROUTED_REPLIES_KEY);
    expect(i.level).toBe('amber');
    expect(i.text).toMatch(/^3 ردود بلا مستلم في آخر 30 يومًا/);
    expect(i.actions).toEqual([{ label: 'اضبطه الآن', href: FALLBACK_SETTING_HREF }]);
    for (const n of [0, null]) expect(covIssues({ fallback: 'ok', nobody: 0, unrouted_replies_30d: n })).toEqual([]);
  });
});
