// أعمدة المبادرة (قرار المالك 2026-12-02): قاعدة «أتمّ» الواحدة، وحضور الأعمدة في قائمة الجهة وتنزيل المشاركين
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { capstoneDone } from '../../supabase/functions/leaders-api/capstone.js';
import { exportColumns, exportPolicy, exportRows, pickGroups } from '../../supabase/functions/leaders-api/participants-export.js';

describe('capstoneDone', () => {
  it('المسودة والمعادة وما لم يبدأ: لا، وما قُدّم فما بعده: نعم', () => {
    for (const s of [null, undefined, '', 'draft', 'returned']) expect(capstoneDone(s)).toBe(false);
    for (const s of ['submitted', 'accepted', 'approved']) expect(capstoneDone(s)).toBe(true);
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
    expect(cols.map((c) => c.label)).toEqual(['اسم المبادرة', 'حالة الوثيقة', 'أتمّ', 'نسبة الإكمال']);
    const rows = exportRows({ people: [{ id: 'a' }, { id: 'b' }], initiatives: { a: { initiative: 'م', doc_stage: 'قيد المراجعة', doc_done: true, completion: 70 } } }, cols, exportPolicy({ kind: 'admin' }));
    expect(rows).toEqual([['م', 'قيد المراجعة', 'نعم', 70], [null, null, null, null]]);
  });
});
