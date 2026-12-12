// تنزيل مشرف الجهة (تصور صفحة مشرف الجهة، المرحلة 1، قرار المالك 2026-12-12): أعمدة المبادرة لمن يرى كل حالاتها، والنطاق
// فوق حد الطلب الواحد على أجزاء في ملف واحد، وExcel كله من التنزيل الموحد بالمسار وتاريخ التسجيل وتصفية الشاشة (قرار المالك 2026-12-12)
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

  it('Excel كله من التنزيل الموحد: لا مصدّر محلي، وتصفية الشاشة تمر إليه (shown)', () => {
    const portal = read('leaders-app/src/screens/OrgPortal.jsx');
    expect(portal).not.toContain('exportXlsx');
    expect(portal).toContain('shown={{ ids: rows.map((p) => p.id), total: d.participants.length }}');
    const dl = read('leaders-app/src/ParticipantsDownload.jsx');
    expect(dl).toContain('only_ids: shown.ids');
    expect(dl).toContain('المعروضون على الشاشة فقط');
    // تصفية بلا نتائج تبقى تصفية: لا رجوع صامت إلى الجهة كلها
    expect(dl).toContain('shown.ids.length < shown.total');
    expect(dl).toContain('لا مشارك معروض على الشاشة بهذه التصفية');
  });
});

describe('عمودا المسار وتاريخ التسجيل في التنزيل الموحد', () => {
  it('تاريخ التسجيل في الهوية، والمسار في القياس ببوابته ويُحجب كالمستوى', async () => {
    const { exportColumns, exportRows, onlyIdsOf, PEXPORT_ONLY_MAX } = await import('../../supabase/functions/leaders-api/participants-export.js');
    const id = exportColumns(['identity']).map((c) => c.key);
    expect(id).toContain('joined');
    expect(id).not.toContain('track');
    const cols = exportColumns(['identity', 'levels'], { levelOnly: true });
    expect(cols.find((c) => c.key === 'track')).toMatchObject({ label: 'المسار', group: 'levels' });
    const p = { id: U(1), full_name: 'أ', created_at: '2026-11-03T10:00:00Z', org_share_consented_at: '2026-11-03' };
    const placements = ['milestone', 'impact', 'leadership'].map((dimension) => ({ participant_id: U(1), dimension, level: 'beginner' }));
    const keys = cols.map((c) => c.key);
    const row = exportRows({ people: [p], placements, trackTitles: { M1I1L1: 'القائد المؤسس' } }, cols, { consent: false, groups: ['identity', 'levels'] })[0];
    expect(row[keys.indexOf('joined')]).toBe('2026-11-03');
    expect(row[keys.indexOf('track')]).toBe('القائد المؤسس');
    const none = exportRows({ people: [p], placements: placements.slice(0, 2), trackTitles: { M1I1L1: 'x' } }, cols, { consent: false, groups: ['identity', 'levels'] })[0];
    expect(none[keys.indexOf('track')]).toBeNull();
    expect(onlyIdsOf({ only_ids: [U(1), 'x; drop', U(2)] })).toEqual(new Set([U(1), U(2)]));
    expect(onlyIdsOf({})).toBeNull();
    expect(onlyIdsOf({ only_ids: Array.from({ length: PEXPORT_ONLY_MAX + 9 }, (_, i) => U(i)) }).size).toBe(PEXPORT_ONLY_MAX);
  });
});
