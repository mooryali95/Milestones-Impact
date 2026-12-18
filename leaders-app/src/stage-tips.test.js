// بطاقات البداية بحسب المرحلة (تصور صدق التجربة، المرحلة 3): دالة واحدة tipVisible لكل بطاقات أول فتح
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { tipVisible } from './guide.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('tipVisible', () => {
  it('«مختصر» يخفي بطاقات البداية كلها', () => {
    for (const id of ['capstone', 'handbook', 'hall']) expect(tipVisible(id, {}, 'brief')).toBe(false);
    expect(tipVisible('capstone', {}, 'auto')).toBe(true);
    expect(tipVisible('capstone', null, 'full')).toBe(true);
  });
  it('المبادرة تتقاعد عند أول تقديم أو جاهزية 10٪', () => {
    expect(tipVisible('capstone', { submitted: false, readiness: 9 })).toBe(true);
    expect(tipVisible('capstone', { submitted: true, readiness: 0 })).toBe(false);
    expect(tipVisible('capstone', { submitted: false, readiness: 10 })).toBe(false);
  });
  it('الكتاب يتقاعد بعد أول باب مقروء', () => {
    expect(tipVisible('handbook', { chaptersRead: 0 })).toBe(true);
    expect(tipVisible('handbook', { chaptersRead: 1 })).toBe(false);
  });
  it('القاعة تتقاعد بعد أول جلسة محضورة', () => {
    expect(tipVisible('hall', { sessionsAttended: 0 })).toBe(true);
    expect(tipVisible('hall', { sessionsAttended: 1 })).toBe(false);
  });
  it('شاشة بلا قاعدة تقاعد تبقى بطاقتها ما لم يُختر «مختصر»', () => {
    expect(tipVisible('other', { submitted: true })).toBe(true);
  });
});

describe('ربط الشاشات', () => {
  it('FirstOpen يقرر بـ tipVisible ويبقي المحتوى في رابط مطوي', () => {
    const f = read('./FirstOpen.jsx');
    expect(f).toContain('tipVisible(id, me, readGuidancePref())');
    expect(f).toContain('<summary>{CAPSTONE_HELP_TITLE}</summary>');
    expect(read('./labels.js')).toContain("CAPSTONE_HELP_TITLE = 'كيف تعمل هذه الصفحة؟'");
    expect(f).toContain('فهمت');
  });
  it('كل بطاقة بداية تمرر حقائق مرحلتها', () => {
    expect(read('./screens/Capstone.jsx')).toMatch(/<FirstOpen id="capstone"[^>]*me=\{\{ submitted:[^}]*readiness: d\.readiness/);
    expect(read('./screens/Handbook.jsx')).toMatch(/<FirstOpen id="handbook"[^>]*me=\{\{ chaptersRead: doneN \}\}/);
    expect(read('./screens/Hall.jsx')).toMatch(/<FirstOpen id="hall"[^>]*me=\{\{ sessionsAttended:/);
  });
  it('سطر التحسين في تأكيد التقديم لا في البطاقة، وطور الراعي لمن له راعٍ', () => {
    const c = read('./screens/Capstone.jsx');
    expect(c).not.toContain('REVISIONS_AR');
    expect(c).toContain("FLOW.filter(([k]) => k !== 'accepted')");
    expect(c).toContain('flowFor(hasSponsor)');
  });
});
