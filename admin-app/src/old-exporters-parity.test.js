// إحلال المصدّرات القديمة (قرار المالك 2026-12-03): لا يُزال مصدّر قديم إلا إن غطاه التنزيل الموحد (participants-export.js) كله.
// الفحص يوثّق ما ينقص الموحدَ من أعمدة كل مصدّر قائم، فيبقى. إن اكتملت التغطية يفشل هنا فيُراجَع الإزالة بقرار.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { exportColumns, PEXPORT_GROUP_KEYS } from '../../supabase/functions/leaders-api/participants-export.js';
import { rosterExportCols } from './cohort-roster.js';
import { CSV_HEAD_AR } from '../../supabase/functions/leaders-api/cohort-map.js';

const unified = new Set(exportColumns(PEXPORT_GROUP_KEYS).map((c) => c.label));
const missing = (labels) => labels.filter((l) => !unified.has(l));
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('المصدّرات القديمة لا يغطيها التنزيل الموحد كاملًا فتبقى', () => {
  it('قائمة المشاركين في الإدارة: جهة العمل والدولة والخبرة والمسار وأين توقف والتسجيل', () => {
    const src = read('./screens/Participants.jsx');
    for (const l of ['جهة العمل', 'الدولة', 'سنوات الخبرة', 'رمز المسار', 'أين توقف', 'جدية الإجابة', 'طلب الإعادة', 'التسجيل']) {
      expect(src).toContain(`label: '${l}'`);
      expect(unified.has(l), l).toBe(false);
    }
  });
  it('كشف الدفعة في الإدارة: المجموعة وعلى من الدور وسبب التوقف والاستشارة', () => {
    const gap = missing(rosterExportCols({ date: (d) => d }).map((c) => c.label));
    for (const l of ['المجموعة', 'على من الدور', 'سبب التوقف', 'الاستشارة']) expect(gap).toContain(l);
  });
  it('خريطة الدفعة للخبير (CSV): أيام التأخر والدولة وجهة العمل', () => {
    expect(missing(CSV_HEAD_AR)).toEqual(expect.arrayContaining(['أيام التأخر', 'الدولة', 'جهة العمل']));
  });
  // اكتملت التغطية فأُزيل (قرار المالك 2026-12-12): الموحد يحمل المسار وتاريخ التسجيل وتصفية الشاشة (only_ids)
  it('تصدير لوحة الجهة أُحلّ: الموحد يحمل عمودَيه ولا مصدّر محلي', () => {
    for (const l of ['المسار', 'تاريخ التسجيل']) expect(unified.has(l), l).toBe(true);
    expect(read('../../leaders-app/src/screens/OrgPortal.jsx')).not.toContain('exportWorkbook');
  });
});
