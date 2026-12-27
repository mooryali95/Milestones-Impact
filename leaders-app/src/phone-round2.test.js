// تدقيق الهاتف، الجولة 2: منطق «ينتظرك» للمشارك، وسطر بيانات الرسالة، ومتغير ارتفاع الشريط، والأرقام اللاتينية
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { participantAnchor } from './screens/Messages.jsx';
import { metaLine } from './screens/MessageCenter.jsx';
import { writeVar } from './measure-var.js';

const src = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('«ينتظرك» للمشارك يفتح شاشته بمرجعه', () => {
  it('المرجع المعروف إلى قسمه، وغير المعروف إلى «رحلتي»', () => {
    expect(participantAnchor('capstone:card')).toBe('capstone');
    expect(participantAnchor('card-reopen:1')).toBe('capstone');
    // مراجع عناصر المشارك من الخادم (participant-waiting.js): إعادة الوثيقة والبطاقة المعادة تفتحان صفحة المبادرة
    expect(participantAnchor('capstone-return:p1')).toBe('capstone');
    expect(participantAnchor('card-pending:p1')).toBe('capstone');
    expect(participantAnchor('model:x')).toBe('handbook');
    expect(participantAnchor('lab:x')).toBe('lab');
    expect(participantAnchor('agreement:p1')).toBe('profile');
    expect(participantAnchor('participant:p1')).toBe('home');
    expect(participantAnchor(null)).toBe('home');
  });
});

describe('سطر بيانات الرسالة', () => {
  it('بلا فاصل فارغ لفئة غير معروفة', () => {
    expect(metaLine([undefined, '18 ديسمبر', false])).toBe('18 ديسمبر');
    expect(metaLine(['رحلتك', '18 ديسمبر', 'أُنجز'])).toBe('رحلتك · 18 ديسمبر · أُنجز');
  });
});

describe('ارتفاع شريط «خطوتك التالية» من مصدر واحد', () => {
  it('يكتب الارتفاع الفعلي ويزيله بغياب الشريط', () => {
    const props = {};
    const root = { style: { setProperty: (k, v) => { props[k] = v; }, removeProperty: (k) => { delete props[k]; } } };
    writeVar(root, '--next-bar-h', 89.6);
    expect(props['--next-bar-h']).toBe('90px');
    writeVar(root, '--next-bar-h', 0);
    expect(props).toEqual({});
  });
});

describe('الأرقام اللاتينية والنصوص', () => {
  it('عداد الاعتراض وعناوين 360 بأرقام لاتينية', () => {
    expect(src('./screens/Capstone.jsx')).not.toMatch(/٢٠ حرفًا/);
    // عناوين 360 بلا ترقيم منذ صارت سؤالًا في كل شاشة، ولا رقم هندي في نصها ولا تاريخها
    const f = src('./screens/Feedback360.jsx');
    expect(f).toMatch(/title="من يقيّمك؟"/);
    expect(f).toMatch(/pos="تقديرك لنفسك"/);
    expect(f).not.toMatch(/[٠-٩۰-۹]/);
    expect(f).toMatch(/toLocaleDateString\('ar-SA-u-ca-gregory-nu-latn'/);
    expect(f).not.toMatch(/-nu-arab/);
  });
  it('كاتون: علامة نسبة واحدة، وبلا مصطلح Brier، وعدد الأحكام بالمطابقة', () => {
    const k = src('./screens/Katon.jsx');
    expect(k).not.toMatch(/٪/);
    expect(k).not.toMatch(/Brier/);
    expect(k).toMatch(/countAr\(sm\.judged, 'حكم واحد', 'حكمين', 'أحكام', 'حكمًا'\)/);
  });
  it('التنبيهات تُعلن لقارئ الشاشة', () => {
    expect(src('./screens/Discovery.jsx')).toMatch(/<CalmScreen[\s\S]*?note=\{err\}/);
    expect(src('./calm.jsx')).toMatch(/className="calm-note" role="alert"/);
    expect(src('./screens/Handbook.jsx').match(/alert err" role="alert"/g).length).toBeGreaterThanOrEqual(2);
  });
});
