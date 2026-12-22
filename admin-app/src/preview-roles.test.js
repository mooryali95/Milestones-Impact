// «عاين بعين…» لمنسق الجهة والمشرف العام (المرحلة 3 من مستوى الحساب التجريبي): ما يراه كل قالب، وأن الشاشة طبقة فوق
// معاينة الخبير القائمة بلا حساب ولا جلسة. سلوك الخادم في preview_roles_test.ts (Deno)
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { coordParticipant } from '../../supabase/functions/leaders-api/logic.js';
import { coordPermsOf, coordSees, coordTemplate, supervisorSees } from '../../supabase/functions/leaders-api/preview-roles.js';

const DASH = new RegExp(`[${String.fromCharCode(0x2013, 0x2014)}]`);
const read = (p) => readFileSync(join(__dirname, '../..', p), 'utf8');
const P = { id: 'p1', full_name: 'سارة', status: 'in_program', progress: 40, stage: 'التدريب', email: 's@x.com', last_login_at: '2026-11-20T00:00:00Z', levels: { a: 'L1' } };
const seen = (r) => Object.fromEntries(r.sees.map((x) => [x.label, x.visible]));

describe('معاينة منسق الجهة بقوالبه', () => {
  it('القالب المجهول يرجع إلى مدير البرنامج', () => {
    expect(coordTemplate('x')).toBe('program');
    expect(coordTemplate('hr')).toBe('hr');
  });
  it('مدير البرنامج: الاسم وآخر دخول، بلا تواصل ولا مستويات', () => {
    const perms = coordPermsOf('program');
    const s = seen(coordSees({ perms, row: coordParticipant(P, perms), consent: true }));
    expect(s['الاسم والمسمى والمرحلة ونسبة الإنجاز']).toBe(true);
    expect(s['آخر دخول']).toBe(true);
    expect(s['وسائل التواصل']).toBe(false);
    expect(s['المستويات والمسار']).toBe(false);
  });
  it('الموارد البشرية: التواصل بلا فريق البرنامج', () => {
    const perms = coordPermsOf('hr');
    const r = coordSees({ perms, row: coordParticipant(P, perms) });
    expect(seen(r)['وسائل التواصل']).toBe(true);
    expect(seen(r)['فريق البرنامج']).toBe(false);
  });
  it('الراعي التنفيذي: لا اسم ولا تصدير، ومفتاح الرؤية المحجوب يحجب المبادرات', () => {
    const perms = coordPermsOf('executive');
    const r = coordSees({ perms, row: coordParticipant(P, perms), vis: { coord_initiatives: false } });
    expect(seen(r)['الاسم والمسمى والمرحلة ونسبة الإنجاز']).toBe(false);
    expect(seen(r)['مبادرته المعتمدة وأثرها']).toBe(false);
    expect(r.can).toEqual([]);
    expect(r.note).toContain('لا يظهر له اسم');
  });
  it('بلا جهة لا منسق يراه', () => {
    expect(coordSees({ perms: coordPermsOf('program'), row: null, hasOrg: false }).note).toContain('لا جهة');
  });
});

describe('معاينة المشرف العام', () => {
  it('خارج النظرة لمن لا يُعد، وبنوده وتصرفاته لمن يظهر', () => {
    expect(supervisorSees({ listed: false }).sees).toEqual([]);
    const r = supervisorSees({ listed: true, judge: 'المشرف العام', items: [{ kind_ar: 'بطاقة المبادرة', sub: '', late_ar: 'تجاوز المهلة بيومين', waiting_ar: '', actions: ['approve', 'return', 'reassign'] }] });
    expect(r.sees.map((x) => x.label)).toEqual(['محكّمه', 'بطاقة المبادرة']);
    expect(r.can).toEqual(['الاعتماد', 'الإعادة بملاحظة', 'إعادة الإسناد']);
    expect(supervisorSees({ listed: true, items: [] }).note).toContain('لا بند معلق');
  });
});

describe('الشاشة طبقة فوق المعاينة القائمة', () => {
  const ui = read('admin-app/src/screens/CohortVisibility.jsx');
  const lib = read('supabase/functions/leaders-api/preview-roles.js');
  it('الأدوار الأربعة وقوالب المنسق، والفعل نفسه admin.preview-as', () => {
    expect(ui).toContain('ROLE_AR.advisor');
    for (const t of ['خبير مسند بطلب', 'مسؤول الجهة', 'المشرف العام', 'قالب صلاحيات مسؤول الجهة']) expect(ui).toContain(t);
    expect(ui).toContain("L('admin.preview-as'");
    expect(ui).not.toMatch(/sessions?\.(create|login)|coord\.auth/);
  });
  it('بلا شرطات في النصوص', () => {
    expect(ui).not.toMatch(DASH);
    expect(lib).not.toMatch(DASH);
  });
});

describe('معاينة المنسق تحترم قاعدة العدّ', () => {
  it('حساب العرض أو الاختبار لا يراه منسق ولو كانت له جهة', async () => {
    const { coordSees, coordPermsOf } = await import('../../supabase/functions/leaders-api/preview-roles.js');
    const r = coordSees({ perms: coordPermsOf('full'), row: null, hasOrg: true, counted: false });
    expect(r.sees).toEqual([]);
    expect(r.note).toContain('لا يراه أي مسؤول جهة');
  });
});
