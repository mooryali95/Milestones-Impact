// H12/NEW-2/H8/NUM-1: مساعدات قائمة القراءة المشتركة بين الخادم والواجهة
import { assertEquals } from 'jsr:@std/assert@1.0.19';
import { fmtNum, READ_CAP, readCapAr, readerTable, readingByModel } from './model-review.js';

Deno.test('readingByModel: النموذج الواحد متتاليًا والأقدم أولًا، والبطاقة والمقروء خارجه', () => {
  const s = (id: string, key: string, at: string, status = 'submitted') => ({ id, participant_id: id, status, submitted_at: at, participants: { full_name: id }, learning_models: { key, title_ar: key } });
  const m = readingByModel([s('1', 'x', '2026-11-02'), s('2', 'x', '2026-11-01'), s('3', 'x', '2026-11-03', 'reviewed')]);
  assertEquals(m.length, 1);
  assertEquals(m[0].items.map((x: any) => x.id), ['2', '1']);
});

Deno.test('readCapAr وfmtNum وreaderTable', () => {
  assertEquals(READ_CAP, 200);
  assertEquals(readCapAr(200, 200), null);
  assertEquals(fmtNum(1234567), '1,234,567');
  const t = readerTable({ type: 'table', columns: ['أ', 'ب'] }, [['1', '2'], ['', '']]);
  assertEquals(t, { head: ['أ', 'ب'], rows: [['1', '2']] });
});
