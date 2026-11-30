// ════════════════════════════════════════════════════════════════
// حالة المرحلة وعدّها كما تُعرض لغير المشارك (M1 وH3، المرحلة 4): منطق خالص للتطبيق ولوحة الإدارة
// ════════════════════════════════════════════════════════════════
// M1: «مقفلة · 2/2» تناقض: الحالة المعروضة تُشتق من التقدم. ما اكتملت بنوده المعدودة «مكتملة» وإن بقي قفلها الزمني،
//     وما أُنجز منه شيء وهو مقفل «بدأها قبل موعدها». لا يغيّر resolveStages ولا القفل الفعلي في رحلة المشارك.
// H3: العدد من بنود المرحلة المعدودة (countedProgress في optional.js) كما بُنيت من نسخة خطة دفعته (journeyDefinition: النسخة
//     المثبّتة للدفعة ومستويات محتواه)، لا من رقم محفوظ؛ وplanBasisAr يسمّي النسخة بجانب العدد، فلا يُقارن عدّان من نسختين بلا بيان.
import { STAGE_STATUS_AR } from './labels.js';
import { countedProgress } from './optional.js';

export const STAGE_EARLY_AR = 'بدأها قبل موعدها';

/** done/total للمرحلة: من بنودها المعدودة إن وصلت، وإلا من الرقمين المحسوبين في الخادم */
export function stageCount(s) {
  if (Array.isArray(s?.items) && s.items.length) { const n = countedProgress(s.items); return { done: n.done, total: n.total }; }
  return { done: Number(s?.done) || 0, total: Number(s?.total) || 0 };
}

/** الحالة المعروضة مشتقة من التقدم: done | early | الحالة كما هي */
export function stageStateOf(s) {
  const { done, total } = stageCount(s);
  if (s?.status === 'done' || (total > 0 && done >= total)) return 'done';
  if (s?.status === 'locked' && done > 0) return 'early';
  return s?.status || 'locked';
}

export const stageStateAr = (s) => (stageStateOf(s) === 'early' ? STAGE_EARLY_AR : STAGE_STATUS_AR[stageStateOf(s)] || '');

/** سطر المرحلة: «الحالة · 3/7». المكتملة بلا عدد مكرر حين يساوي المنجز المطلوب */
export function stageLineAr(s) {
  const { done, total } = stageCount(s);
  const st = stageStateOf(s);
  return `${stageStateAr(s)}${total && st !== 'done' ? ` · ${done}/${total}` : ''}`;
}

/** أساس العدد: نسخة خطة الدفعة إن عُرفت */
export function planBasisAr(version) {
  if (!version || !version.number) return null;
  return `الأعداد حسب نسخة الخطة ${version.number}${version.label ? ` «${version.label}»` : ''}`;
}
