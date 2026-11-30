// ملاحق وثيقة المبادرة بعد اعتمادها (تصور تعديل الوثيقة بعد التقديم، المرحلة 3، قرار المالك 2026-11-30)
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { ANNEX_AR, ANNEX_KIND_AR, annexOpenItems, annexTimeline, isClosingAnnex, withoutAnnexes } from '../../supabase/functions/leaders-api/capstone-annexes.js';

const APPROVED = '2026-10-01T10:00:00Z';
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('ملاحق ما بعد الاعتماد', () => {
  it('الخط الزمني: تحديثات التنفيذ والفصل الختامي بعد الاعتماد، الأحدث أولًا', () => {
    const items = annexTimeline({
      approvedAt: APPROVED,
      checkpoints: [{ key: 'd90', title: 'مراجعة اليوم 90' }],
      updates: [
        { id: 'u1', period: '2026-10', benefits: { b0: { value: '5', evidence: 'رابط' }, b1: { value: '2' } }, narrative: 'بدأنا', updated_at: '2026-10-20T00:00:00Z' },
        { id: 'u2', period: '2026-12', checkpoint: 'd90', benefits: {}, updated_at: '2026-12-30T00:00:00Z', verify_status: 'confirmed' },
      ],
      closing: [
        { learning_models: { key: 'impact-report', title_ar: 'تقرير الأثر' }, answers: { a: 'نص' }, updated_at: '2026-11-15T00:00:00Z', status: 'draft' },
        { learning_models: { key: 'transformation-story', title_ar: 'قصة التحول' }, answers: { a: 'قديم' }, updated_at: '2026-09-01T00:00:00Z' },
        { learning_models: { key: 'charter', title_ar: 'البطاقة' }, answers: { a: 'x' }, updated_at: '2026-11-16T00:00:00Z' },
      ],
    });
    expect(items.map((x) => [x.kind, x.title])).toEqual([['checkpoint', 'مراجعة اليوم 90'], ['closing', 'تقرير الأثر'], ['tracking', 'تحديث 2026-10']]);
    expect(items[2].evidence).toBe(1);
    expect(items[0].verify).toBe('confirmed');
    // لا يحمل إلا ما في الصفوف أصلًا: لا درجة ولا بصمة ولا إجابات الفصل
    expect(JSON.stringify(items)).not.toMatch(/score|fingerprint|answers/);
  });

  it('قبل الاعتماد لا ملاحق، والفصل الختامي الفارغ ليس ملحقًا', () => {
    expect(annexTimeline({ approvedAt: null, updates: [{ id: 'u', period: '2026-10' }] })).toEqual([]);
    expect(isClosingAnnex({ key: 'impact-report', answers: { a: ' ' }, updated_at: '2026-11-01' }, APPROVED)).toBe(false);
    expect(isClosingAnnex({ key: 'impact-report', answers: { a: 'نص' }, updated_at: '2026-11-01' }, APPROVED)).toBe(true);
  });

  it('المفتوح للمشارك: الفصلان الختاميان، المؤجل بتاريخ فتحه', () => {
    const items = annexOpenItems([
      { id: '1', key: 'charter', title: 'البطاقة' },
      { id: '2', key: 'impact-report', title: 'تقرير الأثر', closing: true, updated_at: 'x' },
      { id: '3', key: 'transformation-story', title: 'قصة التحول', deferred: true, opens_at: '2027-01-01' },
    ]);
    expect(items).toEqual([
      { id: '2', title: 'تقرير الأثر', open: true, opens_at: null, written: true },
      { id: '3', title: 'قصة التحول', open: false, opens_at: '2027-01-01', written: false },
    ]);
  });

  it('الملخص اليومي لا يذكر الفصل الختامي بعد الاعتماد، ويبقي ما قبله وغيره', () => {
    const rows = [
      { id: 'a', participant_id: 'p1', learning_models: { key: 'impact-report' }, updated_at: '2026-11-01T00:00:00Z' },
      { id: 'b', participant_id: 'p1', learning_models: { key: 'raid' }, updated_at: '2026-11-01T00:00:00Z' },
      { id: 'c', participant_id: 'p2', learning_models: { key: 'impact-report' }, updated_at: '2026-11-01T00:00:00Z' },
    ];
    expect(withoutAnnexes(rows, { p1: APPROVED }).map((r) => r.id)).toEqual(['b', 'c']);
  });

  it('نصوص بلا شرطات ولا أرقام نسخ', () => {
    const all = [...Object.values(ANNEX_AR).map((v) => (typeof v === 'function' ? v('س', 'ص') : v)), ...Object.values(ANNEX_KIND_AR)];
    for (const t of all) { expect(t).not.toMatch(/[-–—]/); expect(t).not.toMatch(/نسخة|النسخة/); }
  });

  it('الواجهات: المفتوح للمشارك، والخط الزمني في الإدارة وعند المستشار المسند وحده', () => {
    expect(read('./screens/Capstone.jsx')).toMatch(/annexOpenItems\(d\.sections\)/);
    expect(read('../../admin-app/src/screens/Capstones.jsx')).toMatch(/<AnnexTimeline annexes=\{d\.annexes\} \/>/);
    // الخادم يحسم من يراه: المراجع الفعلي (advisorOf) وحده
    expect(read('./screens/ExpertFile.jsx')).toMatch(/d\.capstone\?\.status === 'approved' && <AnnexTimeline/);
    expect(read('../../supabase/functions/leaders-api/file.ts')).toMatch(/reviewer && doc\?\.meta\?\.status === 'approved' \? await annexesFor/);
  });
});
