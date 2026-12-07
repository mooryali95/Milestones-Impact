// كتابة سطر سجل قرار الشهادة متحمّلةً لعمود pass_floor (P-04، ترحيل 20261207120000): إن رُفض الإدراج لعمود غائب
// (42703 أو PGRST204) يُعاد مرة بلا pass_floor بسطر في السجل، فلا يسقط صف قرار في أي ترتيب نشر. التحمل شبكة أمان لا بديل
// عن الترحيل. أي خطأ آخر يُرد للمستدعي (final.ts logDecision) كما كان.
// منطق خالص يأخذ دالة الإدراج، فيُختبر قبل الترحيل وبعده بلا قاعدة

const missingColumn = (/** @type {any} */ e) => !!e && (e.code === '42703' || e.code === 'PGRST204');

/** @param {(row: Record<string, unknown>) => Promise<{ error: any }>} insert @param {Record<string, unknown>} row
 * @returns {Promise<{ error: any, dropped: string[] }>} */
export async function insertDecisionRow(insert, row) {
  const first = await insert(row);
  if (!first?.error) return { error: null, dropped: [] };
  // عمود غائب غير pass_floor لا يُعاد له ولا يُسجَّل كأنه هو: يُرد كما كان
  if (!(missingColumn(first.error) && Object.hasOwn(row, 'pass_floor') && /pass_floor/.test(String(first.error.message || '')))) return { error: first.error, dropped: [] };
  console.error('final: certificate_decision_log.pass_floor missing (migration pending), logged without it');
  const { pass_floor: _f, ...rest } = row;
  const again = await insert(rest);
  return { error: again?.error || null, dropped: ['pass_floor'] };
}
