// تنزيل مشرف الجهة (تصور صفحة مشرف الجهة، المرحلة 1، قرار المالك 2026-12-12): أعمدة المبادرة لمن يرى كل حالاتها، والنطاق
// فوق حد الطلب الواحد على أجزاء في ملف واحد، و«تصدير Excel» المحلي باقٍ لعموديه
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { exportChunks, exportPolicy, fetchExport, mergeExportParts, PEXPORT_CHUNK, PEXPORT_STATUS_MAX } from '../../supabase/functions/leaders-api/participants-export.js';

const root = join(__dirname, '../..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

describe('الأجزاء', () => {
  it('تُقسَّم بحد الطلب الواحد وتُجمع بترتيبها، وفشل جزء فشل التنزيل كله', () => {
    expect(PEXPORT_CHUNK).toBe(PEXPORT_STATUS_MAX);
    const ids = Array.from({ length: 2 * PEXPORT_CHUNK + 5 }, (_, i) => U(i));
    expect(exportChunks(ids).map((c) => c.length)).toEqual([PEXPORT_CHUNK, PEXPORT_CHUNK, 5]);
    expect(exportChunks([])).toEqual([]);
    const ok = mergeExportParts([{ success: true, columns: ['a'], groups: ['identity'], rows: [[1]] }, { success: true, columns: ['a'], rows: [[2], [3]] }]);
    expect(ok).toMatchObject({ success: true, columns: ['a'], groups: ['identity'], rows: [[1], [2], [3]] });
    expect(mergeExportParts([{ success: true, rows: [] }, { success: false, message: 'x' }])).toEqual({ success: false, message: 'x' });
  });

  it('طلب واحد حين يتسع، وأجزاء متتالية بالنطاق نفسه ومعرّفات المعاينة حين يتجاوز، ويتوقف عند أول فشل', async () => {
    const sent = [];
    const call = async (b) => { sent.push(b); return { success: true, columns: ['c'], rows: (b.chunk_ids || ['one']).map((x) => [x]) }; };
    const one = await fetchExport(call, { scope: 'cohort', cohort_id: U(9), groups: ['status'] }, { success: true, over: false });
    expect(sent).toHaveLength(1);
    expect(one.rows).toEqual([['one']]);
    sent.length = 0;
    const ids = Array.from({ length: PEXPORT_CHUNK + 3 }, (_, i) => U(i));
    const parts = [];
    const r = await fetchExport(call, { scope: 'cohort', cohort_id: U(9), groups: ['status'], scope_name: 'دفعة' }, { success: true, over: true, ids }, (i, n) => parts.push(`${i}/${n}`));
    expect(parts).toEqual(['1/2', '2/2']);
    // النطاق الأصلي (الدفعة) باقٍ في كل جزء: منح المبادرة وهدف التدقيق كما في الطلب الواحد
    expect(sent.map((b) => [b.scope, b.cohort_id, b.chunk_ids.length, b.part, b.scope_name])).toEqual([['cohort', U(9), PEXPORT_CHUNK, '1/2', 'دفعة'], ['cohort', U(9), 3, '2/2', 'دفعة']]);
    expect(r.rows.map(([x]) => x)).toEqual(ids);
    let n = 0;
    const flaky = async () => (++n === 1 ? { success: false, message: 'تعذّر' } : { success: true, rows: [] });
    expect(await fetchExport(flaky, {}, { success: true, over: true, ids })).toEqual({ success: false, message: 'تعذّر' });
    expect(n).toBe(1);
  });

  it('بلا معاينة بعد يطلبها أولًا ثم يقسّم، فلا يُرسل طلب واحد يرفضه الخادم لحجمه', async () => {
    const ids = Array.from({ length: PEXPORT_CHUNK + 1 }, (_, i) => U(i));
    const sent = [];
    const call = async (b) => { sent.push(b); return b.preview ? { success: true, preview: true, over: true, ids } : { success: true, rows: b.chunk_ids.map((x) => [x]) }; };
    const r = await fetchExport(call, { scope: 'cohort', cohort_id: U(9), groups: ['status'], format: 'xlsx', scope_name: 'دفعة' }, null);
    expect(sent[0]).toEqual({ scope: 'cohort', cohort_id: U(9), groups: ['status'], preview: true });
    expect(sent.slice(1).map((b) => b.part)).toEqual(['1/2', '2/2']);
    expect(r.rows).toHaveLength(ids.length);
    expect(await fetchExport(async () => ({ success: false, message: 'لا' }), {}, null)).toEqual({ success: false, message: 'لا' });
  });
});

describe('الشاشة', () => {
  // قراءة الخادم واختبار الأجزاء فيه: participants_export_chunks_test.ts
  it('مجموعة المبادرة متاحة للمنسق ذي إذن المبادرات، وتعرضها الشاشة له', () => {
    expect(exportPolicy({ kind: 'coordinator', perms: { list: true, export: true, initiatives: true } }).groups).toContain('initiative');
    expect(exportPolicy({ kind: 'coordinator', perms: { list: true, export: true } }).groups).not.toContain('initiative');
    const portal = read('leaders-app/src/screens/OrgPortal.jsx');
    expect(portal).toMatch(/coordSeesAllStates\(perms\) \? \['initiative'\] : \[\]/);
    expect(portal).toContain('groups={exportGroups}');
  });

  it('«تصدير Excel» المحلي باقٍ: يحمل المسار وتاريخ التسجيل اللذين لا يحملهما التنزيل الموحد (old-exporters-parity)', () => {
    const portal = read('leaders-app/src/screens/OrgPortal.jsx');
    expect(portal).toContain('onClick={exportXlsx}>تصدير Excel</button>');
  });
});
