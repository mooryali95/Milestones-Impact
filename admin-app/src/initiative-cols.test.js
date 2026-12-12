// أعمدة المبادرة (قرار المالك 2026-12-02): قاعدة «أتمّ» الواحدة، وحضور الأعمدة في قائمة الجهة وتنزيل المشاركين
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { capstoneSubmitted } from '../../supabase/functions/leaders-api/capstone.js';
import { exportColumns, exportPolicy, exportRows, pickGroups } from '../../supabase/functions/leaders-api/participants-export.js';

// «قُدّمت» (capstoneSubmitted) فُصلت عن «أتمّ» بقرار المالك 2026-12-09، وبقيت بقاعدتها نفسها
describe('capstoneSubmitted', () => {
  it('المسودة والمعادة وما لم يبدأ: لا، وما قُدّم فما بعده: نعم', () => {
    for (const s of [null, undefined, '', 'draft', 'returned']) expect(capstoneSubmitted(s)).toBe(false);
    for (const s of ['submitted', 'accepted', 'approved']) expect(capstoneSubmitted(s)).toBe(true);
  });
});

describe('أعمدة المبادرة', () => {
  it('قائمة الجهة في لوحة الإدارة تحمل الأعمدة الأربعة بعد «معتمد»', () => {
    const src = readFileSync('admin-app/src/screens/Orgs.jsx', 'utf8');
    const at = (k) => src.indexOf(`key: '${k}'`);
    for (const k of ['initiative', 'doc_stage', 'doc_done', 'completion']) expect(at(k)).toBeGreaterThan(at('approved'));
  });
  it('مجموعة المبادرة في التنزيل: لمشرف الجهة بإذن المبادرات وحده، وليست افتراضية', () => {
    expect(exportPolicy({ kind: 'coordinator', perms: { list: true, export: true } }).groups).not.toContain('initiative');
    expect(exportPolicy({ kind: 'coordinator', perms: { list: true, export: true, initiatives: true } }).groups).toContain('initiative');
    expect(pickGroups(null, exportPolicy({ kind: 'admin', role: 'admin' }).groups)).not.toContain('initiative');
    const cols = exportColumns(['initiative']);
    expect(cols.map((c) => c.label)).toEqual(['اسم المبادرة', 'حالة الوثيقة', 'بطاقة المبادرة', 'أتمّ', 'نسبة الإكمال']);
    const rows = exportRows({ people: [{ id: 'a' }, { id: 'b' }], initiatives: { a: { initiative: 'م', doc_stage: 'قيد المراجعة', card_state: 'approved', doc_done: true, completion: 70 } } }, cols, exportPolicy({ kind: 'admin' }));
    expect(rows).toEqual([['م', 'قيد المراجعة', 'معتمدة', 'نعم', 70], [null, null, null, null, null]]);
  });
});

describe('إذن «المبادرات» لمستشار الدفعة', () => {
  it('مفتاح رؤية مغلق افتراضيًا بتسمية وتلميح، ويظهر في شاشة رؤية الدفعة', async () => {
    const { VISIBILITY, resolveVisibility } = await import('../../supabase/functions/leaders-api/visibility.js');
    expect(VISIBILITY.adv_initiatives).toMatchObject({ audience: 'advisor', label_ar: 'المبادرات', default: false });
    expect(VISIBILITY.adv_initiatives.hint_ar).toContain('يرى اسم المبادرة وحالتها ونسبة إكمالها في تصدير دفعته');
    expect(resolveVisibility(null, null).adv_initiatives).toBe(false);
    expect(resolveVisibility(null, { adv_initiatives: true }).adv_initiatives).toBe(true);
  });
  it('advisorSeesInitiatives مصدر واحد، وexportPolicy وسطر المحجوب يتبعانه', async () => {
    const { advisorSeesInitiatives, withheldLine } = await import('../../supabase/functions/leaders-api/participants-export.js');
    expect(advisorSeesInitiatives({})).toBe(false);
    expect(advisorSeesInitiatives({ adv_initiatives: true })).toBe(true);
    expect(exportPolicy({ kind: 'advisor' }).groups).not.toContain('initiative');
    expect(exportPolicy({ kind: 'advisor', initiatives: true }).groups).toContain('initiative');
    expect(withheldLine({ kind: 'advisor' })).toContain('بصلاحية المبادرات');
    expect(withheldLine({ kind: 'advisor', initiatives: true })).not.toContain('المبادرة');
  });
});
