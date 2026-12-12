// بطاقة المبادرة لا تسقط تحت سقف القراءة (ملاحظة المالك 2026-12-11، البند 1): الطابور يُقطع عند READ_CAP بالأقدم أولًا،
// والبطاقات تُجلب وحدها وتُدمج فيه بلا تكرار
import { assertEquals } from 'jsr:@std/assert@1.0.19';
import { READ_CAP, withGates } from './model-review.js';

const row = (id: string, at: string, key = 'm') => ({ id, submitted_at: at, learning_models: { key } });

Deno.test('withGates: البطاقة الأحدث فوق السقف تظهر', () => {
  const capped = Array.from({ length: READ_CAP }, (_, i) => row(`r${i}`, `2026-10-${String((i % 28) + 1).padStart(2, '0')}`));
  const late = row('adan-card', '2026-12-10', 'initiative-charter');
  const out = withGates(capped, [late]);
  assertEquals(out.length, READ_CAP + 1);
  assertEquals(out.at(-1)!.id, 'adan-card');
});

Deno.test('withGates: البطاقة الموجودة تحت السقف لا تتكرر، والترتيب بالأقدم', () => {
  const g = row('g1', '2026-11-02', 'initiative-charter');
  const out = withGates([row('a', '2026-11-03'), g], [g, row('g2', '2026-11-01', 'initiative-charter')]);
  assertEquals(out.map((x) => x.id), ['g2', 'g1', 'a']);
});
