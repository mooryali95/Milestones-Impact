// ملاحظات فحص الهاتف للوحة الجهة (2026-11-30)
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { barPct } from './screens/OrgPortal.jsx';

const src = readFileSync('leaders-app/src/screens/OrgPortal.jsx', 'utf8');
const css = readFileSync('leaders-app/src/styles.css', 'utf8');

describe('لوحة الجهة على الهاتف', () => {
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
  it('صفحة خطأ اللوحة فيها خروج', () => {
    expect(src).toMatch(/!d\.success\) return <>\{head\}/);
    expect(src).toMatch(/const head = <>\{lead\}<OrgHead me=\{me\} onGuide=\{openGuide\} onMsgs=\{openMsgs\} onLogout=\{onLogout\}>/);
  });
  it('الترويسة مضغوطة على الهاتف', () => {
    // الاسم والدور في قائمة الحساب، والعروض شريط أسفل الشاشة
    const org = readFileSync('leaders-app/src/org-view.css', 'utf8');
    expect(org).toMatch(/@media \(max-width: 1023px\) \{\s*\.os-who \{ display: none; \}/);
    expect(org).toMatch(/\.topbar-lead \.xs-tabs \{ position: fixed; inset: auto 0 0;/);
  });
});
