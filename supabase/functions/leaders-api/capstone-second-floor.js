// ════════════════════════════════════════════════════════════════
// محفز floor للرأي الثاني (P-04 المرحلة 4، م8): منطق خالص بلا قاعدة
// ════════════════════════════════════════════════════════════════
// الرسوب بحد المعيار وحده (الدرجة المقرّبة تبلغ العتبة ومعيار بالمستوى الأول) يُعلَّم للإدارة حيث القاعدة نافذة.
// الحكم من pass.js floorOnlyFail وحدها (docPasses وminLevelOf)، فلا يُعرَّف الحد هنا. ملف مستقل عن capstone-second.js
// لأن الواجهتين تستوردان منه نصوصه وحدها.
import { floorOnlyFail } from './pass.js';
import { nextMark, secondMark, secondTriggers } from './capstone-second.js';

/**
 * محفزات القبول وعلامته (capstone.ts adminReview): المصدر الواحد لما يُكتب في doc_options.review.second عند القبول.
 * المفتاح (second_opinion) يشغّل ai_gap وborderline خارج تأييد الراعي. ومحفز floor مستقل عنهما: يعمل حيث حد المعيار نافذ
 * (cfg.pass_floor) ولو أُطفئ المفتاح، ولا يُستثنى منه مسار تأييد الراعي (توصية المراجع، افتراض بانتظار المالك)
 * @param {{ cfg: any, endorse?: boolean, aiReview?: any, score?: unknown, scores?: any, prev?: any, at: string }} x
 * @returns {{ secondOn: boolean, floor: boolean, triggers: string[], prevPending: boolean, mark: any }}
 */
export function acceptSecond({ cfg, endorse = false, aiReview = null, score = null, scores = null, prev = null, at }) {
  const secondOn = cfg?.second_opinion === true && !endorse;
  const floor = floorOnlyFail({ score, threshold: cfg?.doc_threshold, floor: cfg?.pass_floor === true, scores, criteria: cfg?.floor_rubric });
  const triggers = secondOn ? secondTriggers({ aiReview, score, threshold: cfg?.doc_threshold, floorOnly: floor }) : floor ? secondTriggers({ floorOnly: true }) : [];
  const prevPending = prev?.status === 'pending';
  const mark = secondOn || prevPending || floor ? nextMark(prev || null, triggers, at) : prev || null;
  return { secondOn, floor, triggers, prevPending, mark };
}

/**
 * علامة floor بعد إعادة تقييم في قبول تحديث جوهري (capstone.ts coreUpdateDecide): الدرجة الجديدة الراسبة بالحد وحده تُعلَّم
 * للإدارة، وما سواها يُبقي العلامة كما كانت. null: لا تغيير
 * @param {{ cfg: any, score?: unknown, scores?: any, at: string }} x
 */
export function regradeSecond({ cfg, score = null, scores = null, at }) {
  const floor = floorOnlyFail({ score, threshold: cfg?.doc_threshold, floor: cfg?.pass_floor === true, scores, criteria: cfg?.floor_rubric });
  return floor ? secondMark(['floor'], at) : null;
}

// قيد capstone_second_opinions.triggers قبل ترحيل 20261207130000 لا يعرف floor: الإدراج يُرد بـ23514
const triggersCheck = (/** @type {any} */ e) => e?.code === '23514' && (!e.message || /triggers/.test(String(e.message)));
/**
 * إدراج طلب الرأي الثاني متحملًا القيد القديم: إن رُفض لـfloor يُعاد مرة بلا floor بسطر في السجل. وإن لم يبق محفز غيره
 * لا يُدرج شيء ويُرد الخطأ (floor_pending)، فتبقى العلامة المعلقة والقرار دون إسناد للإدارة. أي خطأ آخر يُرد كما كان
 * @param {(row: any) => Promise<any>} insert @param {any} row
 * @returns {Promise<{ data?: any, error: any, dropped: string[] }>}
 */
export async function insertSecondRequest(insert, row) {
  const first = await insert(row);
  const triggers = Array.isArray(row?.triggers) ? row.triggers : [];
  if (!(triggersCheck(first?.error) && triggers.includes('floor'))) return { ...first, error: first?.error || null, dropped: [] };
  console.error('capstone second: triggers check lacks floor (migration 20261207130000 pending)');
  const rest = triggers.filter((k) => k !== 'floor');
  if (!rest.length) return { data: null, error: { code: 'floor_pending', message: 'floor trigger not accepted yet' }, dropped: ['floor'] };
  const again = await insert({ ...row, triggers: rest });
  return { ...again, error: again?.error || null, dropped: ['floor'] };
}
