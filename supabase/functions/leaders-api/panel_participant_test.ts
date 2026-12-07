// لجنة التحكيم، المرحلة الرابعة: حمولة المشارك بلا هوية محكّم ولا عدد، وحمولة الفريق بلا هوية محكّم
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
import { participantPanelView, staffSafe } from './panel.js';
import { journeyItems } from './capstone-journey.js';
import { journeyPanelLine } from './panel-admin.js';

const V = 'v1';
const H = 3600e3;
const judge = (e: string, s: number) => ({ id: `j-${e}`, kind: 'expert', decision: 'accept', author: `${e}@x.sa`, author_role: 'panel', version_id: V, score: s, scores: { a: 3 }, created_at: '2026-12-01T00:00:00Z' });
const close = (score: number | null, until: string | null) => ({ id: 'c', kind: 'panel', decision: 'panel_close', author: 'system', version_id: V, score, meta: { n: 2, n_assigned: 2, spread: 4, judges: ['e1', 'e2'], provisional_until: until }, created_at: '2026-12-02T00:00:00Z' });
const summary = { id: 's', kind: 'panel', decision: 'panel_summary', author: 'chair@x.sa', version_id: V, note: 'مبادرة متينة', created_at: '2026-12-03T00:00:00Z' };
const LEAK = /@x\.sa|e1|e2|chair|judge|"n"|n_assigned|spread|meta|author/;

Deno.test('participant: pending while assigned, nothing about judges', () => {
  const v = participantPanelView([judge('e1', 80)], true);
  assertEquals(v, { state: 'pending' });
  assertEquals(participantPanelView([], false), null);
});

Deno.test('participant: provisional hidden until 72h, then score + summary only', () => {
  const now = Date.parse('2026-12-02T10:00:00Z');
  const rows = [judge('e1', 80), judge('e2', 84), close(82, new Date(now + 10 * H).toISOString()), summary];
  assertEquals(participantPanelView(rows, true, now), { state: 'pending' });
  const v = participantPanelView(rows, true, now + 11 * H);
  assertEquals(v, { state: 'closed', advisory: true, score: 82, summary: 'مبادرة متينة' });
  assert(!LEAK.test(JSON.stringify(v)));
});

Deno.test('participant: override wins; routed close (no score) falls back to existing view', () => {
  const o = { id: 'o', kind: 'panel', decision: 'override', author: 'admin@x.sa', version_id: V, score: 70, meta: { reason: 'سبب طويل كاف' }, created_at: '2026-12-04T00:00:00Z' };
  const v = participantPanelView([judge('e1', 80), close(82, null), o], true);
  assertEquals(v, { state: 'closed', advisory: true, score: 70, summary: null });
  assertEquals(participantPanelView([close(null, null)], true), null);
});

Deno.test('staff journey: no judge identities', () => {
  const rows = [judge('e1', 80), judge('e2', 84), close(82, null), summary];
  const items = journeyItems({ versions: [{ id: V, version: 1, kind: 'submit', created_at: '2026-11-30T00:00:00Z' }], assessments: staffSafe(rows), requests: [] }, 'staff');
  const s = JSON.stringify(items);
  assert(!/@x\.sa|chair|e1|e2/.test(s), s);
});

Deno.test('admin journey line: names for admin, counts and published score', () => {
  const line = journeyPanelLine({ state: 'closed', judges: [{ name: 'أ', status: 'submitted' }, { name: 'ب', status: 'submitted' }, { name: 'ج', status: 'released' }], result: { score: 82, published: true }, override: null });
  assertEquals(line, 'لجنة التحكيم: أُغلقت النتيجة · سلّم 2 من 2 · الدرجة 82 استشارية · المحكّمون: أ، ب');
  assertEquals(journeyPanelLine(null), null);
});
