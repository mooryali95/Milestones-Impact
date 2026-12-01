// ملاحظات فحص الهاتف للوحة الجهة (2026-11-30)
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { needsYou, barPct } from './screens/OrgPortal.jsx';

const src = readFileSync('leaders-app/src/screens/OrgPortal.jsx', 'utf8');
const css = readFileSync('leaders-app/src/styles.css', 'utf8');
const d = (n) => ({ permissions: { list: true }, kpis: { seats_waiting: n }, raters_pending: Array.from({ length: n }, (_, i) => ({ id: i })), participants: Array.from({ length: n }, () => ({ status: 'registered' })) });

describe('لوحة الجهة على الهاتف', () => {
  it('العدد يطابق المعدود في «يحتاج تدخلك»', () => {
    const one = Object.fromEntries(needsYou(d(1)).map((x) => [x.key, x.label]));
    expect(one.raters).toBe('مقيّم واحد ينتظر تأكيدك');
    expect(one.seats).toBe('مشارك واحد بانتظار قرار الرعاية');
    expect(one.baseline).toBe('مشارك واحد سجّل ولم يكمل القياس المبدئي');
    const two = Object.fromEntries(needsYou(d(2)).map((x) => [x.key, x.label]));
    expect(two.raters).toBe('مقيّمان ينتظران تأكيدك');
    expect(Object.fromEntries(needsYou(d(3)).map((x) => [x.key, x.label])).raters).toBe('3 مقيّمين ينتظرون تأكيدك');
    expect(src).toContain('{x.label}');
  });
  it('الأشرطة لا تمتلئ حين يغيب المجموع', () => {
    expect(barPct(3, undefined, [3, 1])).toBe(100);
    expect(barPct(1, undefined, [3, 1])).toBeCloseTo(33.33, 1);
    expect(barPct(2, 10, [2])).toBe(20);
    expect(barPct(0, 0, [0])).toBe(0);
    expect(barPct(5, 2, [5])).toBe(100);
  });
  it('الأرقام الغائبة صفر لا فراغ ولا «undefined%»', () => {
    expect(src).toContain('kpis.avg_progress ?? 0');
    expect(src).toContain('p.progress ?? 0');
  });
  it('لا علامتا تنصيص فارغتان حين يغيب اسم الموقّع', () => {
    expect(src).toContain('{p.signed ? <>موقّعًا «{p.signed}»</> :');
  });
  it('صفحة خطأ اللوحة فيها خروج', () => {
    expect(src).toMatch(/!d\.success\) return[^\n]*onLogout/);
  });
  it('الترويسة مضغوطة على الهاتف', () => {
    expect(css).toMatch(/@media \(max-width: 600px\) \{[^\n]*\.op-hero/);
  });
});
