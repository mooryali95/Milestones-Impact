// ════════════════════════════════════════════════════════════════
// ملاحظات التحسين على فصول الوثيقة: المصدر الواحد لشارة الفصل في الخط ولما يظهر داخل الفصل (تقرير المالك 2026-12-06)
// ════════════════════════════════════════════════════════════════
// منطق خالص بلا واجهة ولا أنماط: يقرؤه خط الوثيقة (InitiativeMap.jsx) وكتلة الفصل (ChapterChecks.jsx) وخط الخبير، ويعيد spine.js تصديره.
// الفحوص من الخادم (capstoneChecks) كما هي: هذا عرض لا حكم، فالجاهزية ومنع التقديم وقائمة «ما بقي» لا تتغير به.
import { chapterState } from '../../../functions/leaders-api/chapter-state.js';
import { CHECK_CHAPTERS } from '../../../functions/leaders-api/stuck.js';

/** الفحوص المفتوحة التي تخص فصلًا: من خريطة الفحوص (stuck.js CHECK_CHAPTERS) */
export function checksOn(checks, key, map = CHECK_CHAPTERS) {
  return (checks || []).filter((x) => !x.ok && (map[x.key] || []).includes(key));
}

const writable = (s) => !!s && !s.outside && !s.deferred;

/**
 * الفحوص المفتوحة على فصل مقسومة: active ما يُعمل به الآن (وهو ما تعدّه شارة الخط)، وwaiting ما ينتظر بدء فصل يقرؤه الفحص.
 * فصل لم يبدأ لا شارة عليه (حالته «لم يبدأ» تقول ما بقي، وفحص جدوله الفارغ يكرر ذلك بلفظ آخر)، وفحص يقرأ فصلًا آخر لم يبدأ
 * لا يُحتسب بعد (تغطية المصفوفة لحزم هيكل لم يُكتب). لكن بند «ما بقي على وثيقتك» قد يقفز إلى الفصل بفحص منتظر، فيظهر داخله
 * في waiting بالفصل الذي ينتظره، فلا يُفتح فصل من بند أو شارة ولا يوجد فيه شيء.
 * فصل لا يُكتب الآن (خارج طلب التعديل أو مؤجل) لا ملاحظة عليه.
 * @param {any[]} checks فحوص الخادم (d.checks) @param {any} section الفصل @param {any[]} sections فصول الوثيقة @param {Record<string, string[]>} [map]
 * @returns {{ active: any[], waiting: { check: any, waits: any[] }[] }}
 */
export function chapterCheckGroups(checks, section, sections, map = CHECK_CHAPTERS) {
  if (!writable(section)) return { active: [], waiting: [] };
  const by = Object.fromEntries((sections || []).map((s) => [s.key, s]));
  const active = [];
  const waiting = [];
  for (const c of checksOn(checks, section.key, map)) {
    // الفصول التي يقرؤها الفحص ولم تبدأ، مما في الوثيقة (الفصل نفسه أولها إن لم يبدأ)
    const keys = [section.key, ...(map[c.key] || []).filter((k) => k !== section.key)];
    const waits = keys.map((k) => (k === section.key ? section : by[k])).filter((s) => s && chapterState(s) === 'empty');
    if (waits.length) waiting.push({ check: c, waits }); else active.push(c);
  }
  return { active, waiting };
}

/** ما تعدّه شارة الفصل في الخط، وهو أول ما يظهر داخل الفصل بعينه */
export const chapterChecks = (checks, section, sections, map = CHECK_CHAPTERS) => chapterCheckGroups(checks, section, sections, map).active;

/** الفصول الأخرى التي يُصلح فيها الفحص نفسه، مما في الوثيقة ويُكتب الآن: زر «افتح» من داخل الفصل */
export const checkOtherChapters = (check, section, sections, map = CHECK_CHAPTERS) =>
  (map[check?.key] || []).filter((k) => k !== section?.key).map((k) => (sections || []).find((s) => s.key === k)).filter(writable);

/** تفصيل الفحص للعرض: قائمة فارغة بعد النقطتين («حزم بلا مالك: ») لا تقول شيئًا فلا تُعرض */
export const checkDetailAr = (detail) => { const d = String(detail || '').trim(); return !d || /[:：]\s*\.?$/.test(d) ? null : d; };
