// P-04 ش4 ربط الواجهة: حال حد المعيار للدفعة، وإعفاؤها من الإدارة مع قفله بعد أول قرار مجمَّد
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { passFloorOf, passFloorState } from '../../supabase/functions/leaders-api/pass.js';
import { cleanCohortPass } from '../../supabase/functions/leaders-api/pass-settings.js';
import { FLOOR_STATE_AR } from '../../admin-app/src/screens/CohortPass.jsx';

const co = (starts_on, pass = {}) => ({ id: 'c', starts_on, delivery: { pass: { formula: 2, ...pass } } });
const FROM = '2027-02-01';

describe('passFloorState', () => {
  it('يطابق passFloorOf في كل حال', () => {
    for (const c of [co('2027-03-01'), co('2027-01-15'), co('2027-03-01', { floor: false }), co('2027-03-01', { formula: 1 }), { ...co('2027-03-01'), is_default: true }]) {
      for (const f of [null, FROM]) expect(passFloorState(c, f).state === 'on').toBe(passFloorOf(c, f));
    }
  });
  it('يسمي الحال', () => {
    expect(passFloorState(co('2027-03-01'), null)).toMatchObject({ state: 'not_activated', eligible: false });
    expect(passFloorState(co('2027-03-01'), FROM)).toMatchObject({ state: 'on', eligible: true });
    expect(passFloorState(co('2027-03-01', { floor: false }), FROM)).toMatchObject({ state: 'waived', eligible: true });
    expect(passFloorState(co('2027-01-15'), FROM)).toMatchObject({ state: 'before', eligible: false });
    expect(passFloorState(co('2027-03-01', { formula: 1 }), FROM)).toMatchObject({ state: 'not_combined', eligible: false });
    expect(passFloorState(null, FROM).state).toBe('not_combined');
  });
  it('لكل حال نص في الواجهة', () => {
    for (const s of ['on', 'waived', 'not_activated', 'before', 'not_combined']) expect(FLOOR_STATE_AR[s]).toBeTruthy();
  });
});

describe('cleanCohortPass: إعفاء حد المعيار', () => {
  const c = co('2027-03-01');
  const w = co('2027-03-01', { floor: false });
  it('false وحدها تُخزَّن', () => {
    expect(cleanCohortPass({ formula: 2, floor: false }, c).floor).toBe(false);
    expect('floor' in cleanCohortPass({ formula: 2, floor: true }, c)).toBe(false);
  });
  it('غياب الحقل يُبقي الإعفاء القائم (حفظ من واجهة لا تعرفه لا يطمسه)', () => {
    expect(cleanCohortPass({ formula: 2 }, w).floor).toBe(false);
    expect('floor' in cleanCohortPass({ formula: 2 }, c)).toBe(false);
  });
  it('يُقفل التغيير بعد قرار مجمَّد، ويقبل إعادة الحال نفسها', () => {
    expect(() => cleanCohortPass({ formula: 2, floor: false }, c, { floorLocked: true })).toThrow(/قرارات/);
    expect(() => cleanCohortPass({ formula: 2, floor: true }, w, { floorLocked: true })).toThrow(/قرارات/);
    expect(cleanCohortPass({ formula: 2, floor: false }, w, { floorLocked: true }).floor).toBe(false);
    expect('floor' in cleanCohortPass({ formula: 2, floor: true }, c, { floorLocked: true })).toBe(false);
  });
  it('يرفض قيمة غير منطقية', () => {
    expect(() => cleanCohortPass({ formula: 2, floor: 'no' }, c)).toThrow();
  });
});

describe('الخادم يربط الحال والقفل', () => {
  const src = readFileSync(join(__dirname, '../../supabase/functions/leaders-api/capstone-settings.ts'), 'utf8');
  it('الحال في القراءة والقفل في الحفظ', () => {
    expect(src).toMatch(/floor: \{ \.\.\.passFloorState\(c\), locked: await floorLockedOf\(c\.id\) \}/);
    expect(src).toMatch(/floorLocked: await floorLockedOf\(c\.id\)/);
    expect(src).toMatch(/\.in\('status', \['pending', 'approved'\]\)/);
  });
});
