// R8/H15: بوابة الخبير لا تعرض صفحة فارغة أو دائرة وحدها أثناء التحميل، بل هيكلًا بشكل ما سيأتي
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('هياكل التحميل في بوابة الخبير', () => {
  const portal = read('./screens/ExpertPortal.jsx');
  const file = read('./screens/ExpertFile.jsx');
  it('لا دائرة تحميل في صفحة فارغة في البوابة أو ملف المشارك', () => {
    expect(portal).not.toMatch(/center-load/);
    expect(file).not.toMatch(/center-load/);
  });
  it('الدعوة قيد التحقق تعرض هيكل اللوحة، والملف هيكله، و«مشاركوك» هيكل قسمها', () => {
    expect(portal).toMatch(/if \(pending && !inside && !err\) return <DashboardSkeleton \/>;/);
    expect(file).toMatch(/if \(!d\) return <FileSkeleton \/>;/);
    expect(portal).toMatch(/if \(!d\) return <><SectionSkeleton label="جارٍ تحميل مشاركيك"/);
  });
  it('كل هيكل يعلن aria-busy واسمًا يُقرأ', () => {
    for (const src of [portal, file]) expect(src.match(/aria-busy="true" aria-label=/g)?.length).toBeGreaterThan(0);
  });
});

describe('قراءات «مشاركوك» مجمّعة (R8)', () => {
  const src = read('../../supabase/functions/leaders-api/file.ts');
  const loop = src.slice(src.indexOf('  const row = async (p: any) => {'), src.indexOf('() => eachLimit(ps, FACTS_CONCURRENCY'));
  it('لا استعلام لكل مشارك داخل الحلقة غير قراءة الرحلة (rosterPayload، N2)', () => {
    expect(loop.length).toBeGreaterThan(100);
    expect(loop).toContain('rosterPayload(p, defs)');
    expect(loop).not.toContain('mePayload(');
    expect(loop).not.toMatch(/db\.from\(/);
    expect(loop).not.toMatch(/visibilityOfParticipant/);
    // وقراءات الرحلة نفسها مجمّعة (ب3، العدد في roster_reads_test)
    expect(src).toContain('withBatchedReads(ps.map((p: any) => p.id), () => eachLimit(ps, FACTS_CONCURRENCY');
  });
});
