// M8/M4 وتعديل ملاحظات الملف (المرحلة 3): عمودان بشريط ثابت، ونماذج تُفتح في مكانها بالقارئ الواحد، وملاحظة الكاتب تُعدَّل وتُحذف
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { AUDIT_AR } from '../../supabase/functions/leaders-api/observations.js';
import { MIGRATIONS, MIGRATION_GATES } from '../../supabase/functions/leaders-api/migrations.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const file = read('./screens/ExpertFile.jsx');
const portal = read('./screens/ExpertPortal.jsx');
const css = read('./styles.css');
const index = read('../../supabase/functions/leaders-api/index.ts');
const fl = read('../../supabase/functions/leaders-api/file.ts');

describe('M8: ملف المشارك بعمودين', () => {
  it('شبكة بعمود رئيسي وشريط جانبي فيه التقييم والملاحظات والتواصل', () => {
    expect(file).toMatch(/className="xf-grid"/);
    expect(file).toMatch(/className="xf-main stack"/);
    const aside = file.slice(file.indexOf('<aside className="xf-aside'));
    expect(aside.indexOf('<FinalEval')).toBeGreaterThan(-1);
    expect(aside.indexOf('<AdvisorNotes')).toBeGreaterThan(-1);
    expect(aside.indexOf('<ContactCard')).toBeGreaterThan(-1);
  });
  it('عمود واحد على الهاتف، والشريط ثابت على العريضة', () => {
    expect(css).toMatch(/\.xf-grid \{[^}]*grid-template-columns: minmax\(0, 1fr\);/);
    expect(css).toMatch(/@media \(min-width: 1180px\) \{[\s\S]*?\.xf-aside \{[^}]*position: sticky/);
  });
  it('التواصل زر بريد، ولا تظهر الوسيلة المحجوبة', () => {
    expect(file).toMatch(/href=\{`mailto:\$\{p\.email\}`\}/);
    expect(file).toMatch(/وسائل التواصل محجوبة بإعداد البرنامج/);
  });
});

describe('M4: النماذج تُفتح في الملف', () => {
  it('كل نموذج زر يتوسع بالقارئ الواحد، بلا قص للقائمة', () => {
    expect(file).toMatch(/aria-expanded=\{isOpen\}/);
    expect(file).toMatch(/xpCall\('xp\.model-read'/);
    expect(file).toMatch(/<ModelAnswers /);
    expect(file).not.toMatch(/d\.models\.slice\(/);
  });
  it('القارئ مصدر واحد للبوابة والملف', () => {
    expect(portal).toMatch(/import \{ AnswerVal \} from '\.\/ModelAnswers\.jsx'/);
    expect(portal).not.toMatch(/function AnswerVal/);
  });
  it('الفعل مسجّل قراءةً ويتحقق من النطاق ومفتاح asg_models', () => {
    expect(index).toMatch(/'xp\.model-read': \(e, b\) => FL\.modelRead\(e, b\)/);
    expect(index).toMatch(/'xp\.model-read'[,\]]/);
    // قراءة التسليم الواحد من «راجع» (المرحلة 3) قراءةٌ لا تفرغ ذاكرة الصندوق
    expect(index).toMatch(/'xp\.review-item'\]\)/);
    const fn = fl.slice(fl.indexOf('export async function modelRead'), fl.indexOf('export async function participantFile'));
    expect(fn).toMatch(/expertScope\(e\)/);
    expect(fn).toMatch(/'asg_models'/);
    expect(fn).toMatch(/\.eq\('participant_id', pid\)/);
  });
});

describe('ملاحظات الملف: تعديل وحذف للكاتب', () => {
  it('الأفعال مسجلة وتمر بالبوابة نفسها للإضافة', () => {
    expect(index).toMatch(/'xp\.observation-edit'/);
    expect(index).toMatch(/'xp\.observation-remove'/);
    expect(fl).toMatch(/async function observationGate[\s\S]*?requireAdvisorOf[\s\S]*?adv_observations_write/);
  });
  it('الزران لملاحظة الناظر وحده، والحذف بتأكيد', () => {
    expect(file).toMatch(/\{o\.mine && <span/);
    expect(file).toMatch(/await askConfirm\(NOTE_EDIT_AR\.confirm, \{ ok: 'احذف الملاحظة', danger: true \}\)/);
  });
  it('لا قص صامت لقائمة الملاحظات', () => {
    expect(file).toMatch(/اعرض كل الملاحظات \(\$\{list\.length\}\)/);
  });
  it('فعل التعديل مسمّى في الخط الزمني، والترحيل مسجل بوسمه', () => {
    expect(AUDIT_AR['observation.edit']).toBeTruthy();
    expect(MIGRATIONS).toContain('20261130190000_leaders_observation_edited');
    expect(MIGRATION_GATES['20261130190000_leaders_observation_edited'][0]).toBe('tolerant');
  });
});
