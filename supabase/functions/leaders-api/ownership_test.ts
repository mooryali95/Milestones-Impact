// سلّم الملكية على الخادم: الدالة نفسها التي تقرؤها الواجهات، والنتيجة ترافق بنود نظرة المشرف ولا تصفّي شيئًا
import { assertEquals } from 'jsr:@std/assert@1.0.19';
import { ownerOf } from './ownership.js';
import { slaOf } from './expert-counts.js';

const NOW = Date.parse('2026-12-21T12:00:00Z');
const ago = (d: number) => new Date(NOW - d * 864e5).toISOString();

Deno.test('ownerOf: reviewer within SLA, supervisor after it, admin after twice', () => {
  const s = Number(slaOf('model_gate'));
  const own = (d: number, x = {}) => ownerOf({ kind: 'model_gate', at: ago(d), reviewer_id: 'e1', ...x }, NOW);
  assertEquals([own(s), own(s + 1), own(2 * s), own(2 * s + 1)], ['reviewer', 'supervisor', 'supervisor', 'admin']);
  assertEquals(own(0, { reviewer_id: null }), 'supervisor');
  assertEquals(own(0, { review_owner: 'team' }), 'admin');
});
