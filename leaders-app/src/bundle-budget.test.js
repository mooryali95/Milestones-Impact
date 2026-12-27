// سقف قطعة الدخول لتطبيق المشارك (المرحلة 1 من تصور السرعة): ما يُحمَّل عند كل فتح لا يكبر بلا قرار.
// شاشات ما قبل الرحلة (الدخول، الملف، القياس، الرسم) والشعار الأفقي في قطعها، فلا يحملها مشارك في رحلته
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(__dirname, '../..');
const read = (p) => readFileSync(join(root, p), 'utf8');
// القطعة 561 ك.ب عند وضع السقف (كانت 678). رفعه قرار يُكتب هنا بسببه، لا تعديل عابر
const ENTRY_MAX_KB = 600;

describe('قطعة الدخول لتطبيق المشارك', () => {
  it(`لا تتجاوز ${ENTRY_MAX_KB} ك.ب في الناتج المودع`, () => {
    const entry = read('leaders/index.html').match(/assets\/index-[^"]+\.js/)[0];
    expect(Math.round(statSync(join(root, 'leaders', entry)).size / 1024)).toBeLessThanOrEqual(ENTRY_MAX_KB);
  });
  it('شاشات ما قبل الرحلة تُحمَّل عند الطلب، لا مع الفتح', () => {
    const app = read('leaders-app/src/App.jsx');
    for (const s of ['SignIn', 'Profile', 'MyData', 'Assessment', 'Paywall']) {
      expect(app, s).not.toMatch(new RegExp(`^import [^\\n]*from './screens/${s}\\.jsx';`, 'm'));
      expect(app, s).toContain(`import('./screens/${s}.jsx')`);
    }
    // ملف الدخول يُطلب مع الإقلاع للجميع بلا شرط: «ادخل بحساب آخر» تعمل بلا اتصال لصاحب الجلسة
    expect(app).toMatch(/^signInFile\(\)\.catch\(/m);
  });
  it('الجولة التجريبية ونصوصها قطعة لحساب العرض وحده، لا مع الفتح', () => {
    for (const f of ['App', 'DemoBar', 'tour-gate']) expect(read(`leaders-app/src/${f}.jsx`), f).not.toMatch(/^import [^\n]*from '\.\/(LiveTour\.jsx|tour-steps\.js)'/m);
    expect(read('leaders-app/src/App.jsx')).toContain("lazyView(() => import('./LiveTour.jsx'))");
  });
  it('«رحلتي» لا تجرّ شاشة الأثر والقياس البعدي، والشعار الأفقي خارج ملف العلامة المشترك', () => {
    expect(read('leaders-app/src/screens/Journey.jsx')).not.toContain("from './Impact.jsx'");
    expect(read('leaders-app/src/screens/Journey.jsx')).not.toContain("from '../SusCard.jsx'");
    expect(read('leaders-app/src/BrandMark.jsx')).not.toContain('pm-leaders-horizontal');
    expect(read('leaders-app/src/screens/SignIn.jsx')).toContain("from '../PmLeadersLogo.jsx'");
  });
});
