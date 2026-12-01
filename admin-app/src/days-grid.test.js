// شبكة الأيام (باني الرحلة v4، المرحلة 1): نموذج العرض النقي ومدخلات المولد
import { describe, expect, it } from 'vitest';
import { cellState, generatorBody, gridModel, nextSunday } from './days-grid.js';

describe('شبكة الأيام', () => {
  const r = {
    groups: [{ id: 'g1', name: 'المجموعة 1' }, { id: 'g2', name: 'المجموعة 2' }],
    days: [
      { id: 'a', group_id: 'g1', day_key: 'يوم 2', starts_at: '2027-01-05T06:00:00Z', ends_at: '2027-01-05T12:00:00Z', active: true },
      { id: 'b', group_id: 'g1', day_key: 'يوم 1', starts_at: '2027-01-03T06:00:00Z', ends_at: '2027-01-03T12:00:00Z', active: true },
      { id: 'c', group_id: 'g2', day_key: 'يوم 10', starts_at: null, ends_at: null, active: false },
    ],
  };
  it('الأعمدة بترتيب الأيام والمجموعات صفوف، والملغى لا يُعد', () => {
    const m = gridModel(r);
    expect(m.columns).toEqual(['يوم 1', 'يوم 2', 'يوم 10']);
    expect(m.rows.map((x) => x.count)).toEqual([2, 0]);
    expect(m.rows[1].cells['يوم 10'].id).toBe('c');
  });
  it('حالة الخلية بكلمة واحدة', () => {
    expect(cellState(null).tone).toBe('empty');
    expect(cellState({ active: false }).label).toBe('ملغى');
    expect(cellState({ active: true, starts_at: '2020-01-01T00:00:00Z', ends_at: '2020-01-01T01:00:00Z', attended: 3 }).label).toBe('حضر 3');
  });
  it('جسم المولد: الأهداف سطر لكل يوم والمدة بالدقائق', () => {
    const b = generatorBody({ group_id: 'g1', start: '2027-01-03', weekdays: ['0', '2'], count: '3', hours: '1.5', goals: 'أ\nب', capacity: '' }, { cohort_id: 'c' });
    expect(b).toMatchObject({ cohort_id: 'c', weekdays: [0, 2], count: 3, minutes: 90, goals: ['أ', 'ب'], capacity: null, mode: 'in_person' });
  });
  it('أقرب أحد بعد اليوم', () => {
    expect(nextSunday(new Date('2026-12-01T10:00:00Z'))).toBe('2026-12-06');
    expect(nextSunday(new Date('2026-12-06T10:00:00Z'))).toBe('2026-12-13');
  });
});

import { generatorFromDays as gfd } from './days-grid.js';
describe('generatorFromDays', () => {
  it('يملأ «أعد التوليد» من الأيام القائمة', () => {
    const d = (k, iso, extra = {}) => ({ group_id: 'g', day_key: k, title_ar: `يوم التدريب ${k.slice(-1)}`, starts_at: iso, ends_at: new Date(Date.parse(iso) + 4 * 36e5).toISOString(), active: true, mode: 'online', join_url: 'https://x.y', capacity: 20, ...extra });
    const v = gfd('g', [d('يوم 2', '2027-01-05T06:00:00Z'), d('يوم 1', '2027-01-03T06:00:00Z', { day_goal_ar: 'أ' }), d('يوم 3', '2027-01-07T06:00:00Z', { active: false })]);
    expect(v).toMatchObject({ start: '2027-01-03', time: '09:00', hours: 4, count: 2, weekdays: [0, 2], mode: 'online', join_url: 'https://x.y', capacity: '20', title: 'يوم التدريب', goals: 'أ' });
  });
  it('بلا أيام: الافتراضي', () => { expect(gfd('g', []).count).toBe(3); });
});

// نقل اليوم وإلغاؤه (المرحلة د): سطور المعاينة واختيار البريد ونتيجته
import { affectedAr, mailAsk, mailDoneAr, previewLines } from './days-grid.js';
describe('معاينة نقل اليوم وإلغائه', () => {
  it('من يتأثر: العدد والمدرب، أو سبب ألا بريد', () => {
    expect(affectedAr({ notify: { members: 12, trainer: 'د. منى' } })).toBe('يتأثر 12 مشاركًا والمدرب د. منى');
    expect(affectedAr({ notify: { members: 1, trainer: null } })).toBe('يتأثر مشارك واحد');
    expect(affectedAr({ notify: null, skipped: 'unannounced' })).toBe('لم تُرسل دعوته بعد، فلا بريد الآن');
    expect(affectedAr(null)).toBeNull();
  });
  it('التعارض سطر تنبيه بتفاصيله', () => {
    const lines = previewLines({ mail: { notify: { members: 2 } }, conflicts: [{ kind: 'trainer', title: 'ورشة', starts_at: null, cohort: 'دفعة ب', day_key: 'يوم 2' }] });
    expect(lines[0]).toBe('يتأثر مشاركان');
    expect(lines[1]).toEqual({ text: 'تعارض: المدرب نفسه في «ورشة» يُحدد لاحقًا (دفعة ب) (يوم 2)', tone: 'warn' });
  });
  it('اختيار البريد يُعرض حين يصل أحدًا', () => {
    expect(mailAsk({ mail: { notify: { members: 0, trainer: null } } })).toBe(false);
    expect(mailAsk({ mail: { notify: { members: 0, trainer: 'م' } } })).toBe(true);
    expect(mailAsk({ mail: { notify: null } })).toBe(false);
  });
  it('نتيجة البريد', () => {
    expect(mailDoneAr({ change: { sent: 2, queued: 1 } })).toBe('أُبلغ 3 مشاركين');
    expect(mailDoneAr({ sent: 2 })).toBe('أُبلغ مشاركان');
    expect(mailDoneAr({ change: { skipped: 'opted_out' } })).toBe('بلا بريد');
    expect(mailDoneAr({ error: true })).toBe('حُفظ، وتعذّر البريد');
    expect(mailDoneAr(undefined)).toBe('');
  });
});
