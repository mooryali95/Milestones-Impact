// اتفاق التعلم مع مديرك، المرحلة 1: المقدمة بحسب بدء التدريب، والموعد القادم، والربط بالبطاقة بلا فقد
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { agreementIntroAr, dueDay, INTRO_AFTER_AR, INTRO_BEFORE_AR, pastDueFields, reviewAr, trainingStarted } from '../../supabase/functions/leaders-api/learning-agreement.js';
import { bindAnswers, charterBinds } from '../../supabase/functions/leaders-api/capstone.js';
import { cleanModelFieldsOf, missingFields } from '../../supabase/functions/leaders-api/logic.js';

const MIG = readFileSync(resolve(__dirname, '../../supabase/migrations/20261203120000_leaders_learning_agreement_manager.sql'), 'utf8');
const FIELDS = [
  { key: 'project', type: 'text', label: 'مبادرتك', required: false, bind: 'initiative', keep: true },
  { key: 'behaviors', type: 'textarea', label: 'السلوكان', required: true },
  { key: 'manager', type: 'textarea', label: 'ما يقدمه مديرك', required: true },
  { key: 'sponsor', type: 'text', label: 'راعي مبادرتك', required: false, bind: 'sponsor', keep: true },
  { key: 'review', type: 'date', future: true, label: 'موعد المراجعة', required: true },
];

describe('اتفاق التعلم: المقدمة بحسب الموقع من التدريب', () => {
  it('قبل التدريب وبلا جدول: الاتفاق المسبق، وبعد بدئه: ما تبقى من الرحلة', () => {
    expect(agreementIntroAr(null, '2026-12-03')).toBe(INTRO_BEFORE_AR);
    expect(agreementIntroAr('2026-12-10', '2026-12-03')).toBe(INTRO_BEFORE_AR);
    expect(agreementIntroAr('2026-12-03', '2026-12-03')).toBe(INTRO_AFTER_AR);
    expect(trainingStarted('2026-11-01', '2026-12-03')).toBe(true);
    expect(INTRO_AFTER_AR).toContain('اتفق مع مديرك الآن على ما تبقى من الرحلة');
  });
});

describe('اتفاق التعلم: موعد المراجعة قادم', () => {
  it('التاريخ الماضي واليوم يُرفضان، والقادم يُقبل، والأسبوع يُقرأ من بداية الدفعة', () => {
    expect(pastDueFields(FIELDS, { review: '2026-12-01' }, '2026-12-03')).toEqual(['موعد المراجعة']);
    expect(pastDueFields(FIELDS, { review: '2026-12-03' }, '2026-12-03')).toEqual(['موعد المراجعة']);
    expect(pastDueFields(FIELDS, { review: '2026-12-04' }, '2026-12-03')).toEqual([]);
    expect(dueDay('الأسبوع 3', '2026-11-01')).toBe('2026-11-15');
    expect(pastDueFields(FIELDS, { review: 'الأسبوع 3' }, '2026-12-03', '2026-11-01')).toEqual(['موعد المراجعة']);
    // بلا بداية دفعة، والنص القديم: لا يُحكم عليه
    expect(pastDueFields(FIELDS, { review: 'الأسبوع 3' }, '2026-12-03')).toEqual([]);
    expect(pastDueFields(FIELDS, { review: 'منتصف الرحلة' }, '2026-12-03')).toEqual([]);
  });
});

describe('اتفاق التعلم: الموعد بقراءة واحدة', () => {
  it('المدى يُقرأ ببدايته كما في parseWhen، والتاريخ بصيغه كلها كما في parseDate', () => {
    expect(dueDay('الأسبوع ٣–٥', '2026-11-01')).toBe('2026-11-15');
    expect(dueDay('15/3/2027')).toBe('2027-03-15');
    expect(pastDueFields(FIELDS, { review: '1/12/2026' }, '2026-12-03')).toEqual(['موعد المراجعة']);
  });
  it('المدير يقرأ تاريخًا لا رقم أسبوع، وما لا يُفهم يبقى كما كُتب', () => {
    expect(reviewAr('2027-01-10')).toBe('10 يناير 2027');
    expect(reviewAr('الأسبوع 3', '2026-11-01')).toBe('الأسبوع الذي يبدأ في 15 نوفمبر 2026');
    expect(reviewAr('الأسبوع 3–5', '2026-11-01')).toBe('ابتداءً من الأسبوع الذي يبدأ في 15 نوفمبر 2026');
    expect(reviewAr('الأسبوع 6')).toBe('الأسبوع 6');
    expect(reviewAr('منتصف الرحلة')).toBe('منتصف الرحلة');
  });
});

describe('اتفاق التعلم: المشروع والراعي من البطاقة بلا فقد', () => {
  const src = charterBinds({ title: 'نادي القراءة', sponsor: 'وكيل الخدمات', sponsor_email: 'x@y.sa' });
  it('الراعي من البطاقة، وبريده لا يُنقل', () => {
    expect(src.sponsor).toBe('وكيل الخدمات');
    expect(JSON.stringify(src)).not.toContain('x@y.sa');
  });
  it('الفارغ يأخذ المصدر، والإجابة القديمة تبقى كما كُتبت', () => {
    expect(bindAnswers(FIELDS, {}, src)).toMatchObject({ project: 'نادي القراءة', sponsor: 'وكيل الخدمات' });
    expect(bindAnswers(FIELDS, { project: 'مشروعي القديم', sponsor: 'مديري' }, src)).toMatchObject({ project: 'مشروعي القديم', sponsor: 'مديري' });
  });
  it('المطلوب ثلاثة: السلوكان وما يقدمه المدير والموعد', () => {
    expect(missingFields(FIELDS, {})).toEqual(['السلوكان', 'ما يقدمه مديرك', 'موعد المراجعة']);
  });
  it('حفظ اللوحة يبقي الربط والتاريخ القادم', () => {
    const out = cleanModelFieldsOf(FIELDS);
    expect(out.find((f) => f.key === 'sponsor')).toMatchObject({ bind: 'sponsor', keep: true });
    expect(out.find((f) => f.key === 'review')).toMatchObject({ type: 'date', future: true });
  });
});

describe('اتفاق التعلم: الترحيل', () => {
  it('اسم واحد، ومرجع، و10 نقاط، وكل تعديل مشروط بأصله مع نسخة احتياطية', () => {
    expect(MIG).toContain("title_ar = 'اتفاق التعلم مع مديرك'");
    expect(MIG).toContain('Broad & Newstrom (1992)');
    expect(MIG).toMatch(/points = 10 where key = 'learning-agreement' and points = 20/);
    expect(MIG).toContain('backup_20261203_learning_agreement');
    expect(MIG).toMatch(/^-- restore:/m);
    expect(MIG).not.toMatch(/\bdelete\b|\bdrop table\b(?! if exists pg_temp)/i);
  });
});
