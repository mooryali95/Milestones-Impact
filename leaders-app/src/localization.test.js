// المرحلة 4 (التوطين): تمييز العدد من مصدر واحد، والبادئة المكررة، ورسائل التحقق العربية، ورفض الدرجة خارج المدى،
// و«لا ينطبق» في معيار المعالم، ونزع علامات الاتجاه عند التصدير
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cohortAr, daysCountAr, daysGenAr, daysObjAr, timesObjAr, lastDaysAr, RUBRIC_NA, rubricScaleAr, rubricScoresAr, sourcesAr, testsAr, timesAr, toolsAr, yearsAr, yearsExpAr, milestonesAr } from '../../supabase/functions/leaders-api/labels.js';
import { cleanAdjust, finalFlowAr, scoreRangeError } from '../../supabase/functions/leaders-api/final.js';
import { cleanRubricScores, rubricPct, rubricVerdict } from '../../supabase/functions/leaders-api/continuous.js';
import { installArabicValidity, validityAr } from '../../shared/ui/arabic-validity.js';
import { stripBidi } from '../../src/lib/brand/doc.js';
import { paras } from '../../src/lib/brand/capstone.js';

const root = join(__dirname, '..', '..');
const src = (p) => readFileSync(join(root, p), 'utf8');

describe('تمييز العدد (L3)', () => {
  it('1 و2 بالاسم، و3–10 جمع، و11 فأكثر مفرد منصوب', () => {
    expect(daysCountAr(4)).toBe('4 أيام');
    expect(daysCountAr(11)).toBe('11 يومًا');
    expect(daysObjAr(2)).toBe('يومين');
    expect(yearsAr(5)).toBe('5 سنوات');
    expect(yearsAr(15)).toBe('15 سنة');
    expect(yearsExpAr('5')).toBe('5 سنوات خبرة');
    expect(yearsExpAr(0)).toBe('أقل من سنة خبرة');
    expect(toolsAr(8)).toBe('8 أدوات');
    expect(testsAr(21)).toBe('21 اختبارًا');
    expect(milestonesAr(4)).toBe('4 معالم');
    expect(sourcesAr(2)).toBe('مصدران');
    expect(timesAr(1)).toBe('مرة واحدة');
    expect(timesAr(2)).toBe('مرتان');
    expect(timesObjAr(2)).toBe('مرتين');
    expect(daysGenAr(1)).toBe('يوم واحد');
    expect(daysGenAr(2)).toBe('يومين');
    expect(lastDaysAr(7)).toBe('آخر 7 أيام');
    expect(lastDaysAr(30)).toBe('آخر 30 يومًا');
  });
  it('غير الرقم لا يُظهر NaN', () => { expect(yearsAr('')).toBe(''); expect(daysCountAr(null)).toBe(''); expect(yearsExpAr(undefined)).toBe(''); });
  it('الشاشات المصلحة لا تعود إلى «${n} يومًا» و«${n} سنة»', () => {
    for (const f of ['leaders-app/src/screens/ExpertFile.jsx', 'leaders-app/src/screens/ExpertPortal.jsx', 'leaders-app/src/screens/CohortMap.jsx', 'admin-app/src/screens/Milestones.jsx', 'admin-app/src/screens/Experts.jsx']) {
      expect(src(f)).not.toMatch(/\$\{[\w.]+\} (يومًا|سنة)|\{[\w.]+\} يومًا/);
    }
  });
});

describe('الدفعة بلا بادئة مكررة (L2)', () => {
  it('cohortAr', () => {
    expect(cohortAr('سفراء')).toBe('دفعة سفراء');
    expect(cohortAr('دفعة سفراء')).toBe('دفعة سفراء');
    expect(cohortAr('الدفعة الأولى')).toBe('الدفعة الأولى');
    expect(cohortAr('دفعات')).toBe('دفعة دفعات');
    expect(cohortAr('')).toBe('');
  });
});

describe('رسائل التحقق العربية (VAL-1)', () => {
  const field = (html) => { const d = document.createElement('div'); d.innerHTML = html; document.body.append(d); return d.firstElementChild; };
  it('الحقل المطلوب والمدى', () => {
    expect(validityAr(field('<input required>'))).toBe('هذا الحقل مطلوب.');
    expect(validityAr(field('<select required><option value="">-</option></select>'))).toBe('اختر من القائمة.');
    const n = field('<input type="number" min="0" max="100">'); n.value = '150';
    expect(validityAr(n)).toBe('أعلى قيمة مسموحة 100.');
  });
  it('المستمع يضع الرسالة ويمسحها عند الكتابة، ولا يطغى على رسالة الحقل نفسه', () => {
    const off = installArabicValidity(document);
    const el = field('<input required>');
    el.checkValidity();
    expect(el.validationMessage).toBe('هذا الحقل مطلوب.');
    el.value = 'x'; el.dispatchEvent(new Event('input', { bubbles: true }));
    expect(el.validity.valid).toBe(true);
    const own = field('<input>'); own.setCustomValidity('رسالتي'); own.checkValidity();
    expect(own.validationMessage).toBe('رسالتي');
    off();
  });
  it('مركَّب في التطبيقين', () => {
    expect(src('leaders-app/src/main.jsx')).toContain('installArabicValidity()');
    expect(src('admin-app/src/main.jsx')).toContain('installArabicValidity()');
  });
});

describe('الدرجة خارج المدى تُرفض (NEW-1)', () => {
  it('scoreRangeError', () => {
    expect(scoreRangeError('150', '«المشروع»')).toContain('خارج هذا المدى');
    expect(scoreRangeError('-1', 'x')).toBeTruthy();
    expect(scoreRangeError('100', 'x')).toBe('');
    expect(scoreRangeError('', 'x')).toBe('');
  });
  it('cleanAdjust يرفض 150 لا يقصها إلى 100', () => {
    expect(() => cleanAdjust({ components: { project: { value: 150, reason: 'تعليل كاف للتعديل' } } }, {}, {})).toThrow(/خارج هذا المدى/);
    expect(() => cleanAdjust({ score: { value: 150, reason: 'تعليل كاف للتعديل' } }, {}, {})).toThrow(/الدرجة النهائية/);
  });
  it('شرط الشهادة نص ظاهر (L6)', () => { expect(finalFlowAr()).toContain('تُصدر الشهادة'); expect(finalFlowAr()).toContain('اجتاز'); });
});

describe('«لا ينطبق» في معيار المعالم (M3)', () => {
  const all = { understanding: 3, structure: 3, execution: 3, presentation: 3 };
  it('يكمل البند ولا يدخل المتوسط ولا النسبة', () => {
    const s = cleanRubricScores({ ...all, impact: RUBRIC_NA });
    expect(s.impact).toBe(RUBRIC_NA);
    const v = rubricVerdict(s);
    expect(v.complete).toBe(true); expect(v.avg).toBe(3); expect(v.pass).toBe(true);
    expect(rubricPct(s)).toBe(rubricPct(all));
    expect(rubricScoresAr(s)).toContain('الأثر لا ينطبق');
  });
  it('كل البنود «لا ينطبق» لا يكتمل', () => {
    const v = rubricVerdict(Object.fromEntries(Object.keys({ ...all, impact: 1 }).map((k) => [k, RUBRIC_NA])));
    expect(v.complete).toBe(false); expect(v.missing_ar.length).toBe(1);
  });
  it('السلّم يُعرض بجانب الدرجة (R66vs70)', () => { expect(rubricScaleAr()).toMatch(/^السلّم: 1 = \d+٪/); });
  it('قائمة المعيار لها اسم صريح (M7)', () => { expect(src('leaders-app/src/screens/ExpertFile.jsx')).toContain('aria-label={`مستوى ${r.title}`}'); });
});

describe('نزع علامات الاتجاه عند التصدير (M6)', () => {
  it('stripBidi وparas', () => {
    expect(stripBidi('⁧من⁩ ‏يغطي')).toBe('من يغطي');
    expect(paras('⁦نص⁩')).toBe('<p class="cp-p">نص</p>');
  });
});
