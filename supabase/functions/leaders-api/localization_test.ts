// المرحلة 4 (التوطين) في الخادم: رفض الدرجة خارج المدى، و«لا ينطبق» في معيار المعالم، وتمييز العدد
import './_test_env.ts';
import { assert, assertEquals, assertThrows } from 'jsr:@std/assert@1.0.19';
const { cleanAdjust, scoreRangeError } = await import('./final.js');
const { cleanRubricScores, rubricVerdict } = await import('./continuous.js');
const { cohortAr, daysCountAr, RUBRIC_NA, yearsAr } = await import('./labels.js');

Deno.test('cleanAdjust يرفض 150 برسالة عربية', () => {
  assertThrows(() => cleanAdjust({ components: { project: { value: 150, reason: 'تعليل كاف للتعديل' } } }, {}, {}), Error, 'خارج هذا المدى');
  assertEquals(scoreRangeError('99', 'x'), '');
});

Deno.test('«لا ينطبق» يُحفظ ويُستثنى من المتوسط', () => {
  const s = cleanRubricScores({ understanding: 4, structure: 4, execution: 4, impact: RUBRIC_NA, presentation: 4, bogus: RUBRIC_NA }) as Record<string, unknown>;
  assertEquals(s.impact, RUBRIC_NA);
  assert(!('bogus' in s));
  const v = rubricVerdict(s);
  assert(v.complete); assertEquals(v.avg, 4);
});

Deno.test('تمييز العدد والدفعة', () => {
  assertEquals(daysCountAr(4), '4 أيام');
  assertEquals(yearsAr(5), '5 سنوات');
  assertEquals(cohortAr('دفعة سفراء'), 'دفعة سفراء');
});
