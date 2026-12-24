// ════════════════════════════════════════════════════════════════
// خط كل دفعة في «البرامج والدفعات»: أين هي اليوم من جدولها، ومتى تبدأ كل مرحلة وتنتهي (منطق خالص بلا قاعدة)
// ════════════════════════════════════════════════════════════════
// لا قاعدة ثانية: المراحل من نسخة الدفعة المثبتة كما يعيشها المشارك (cohortDefinition)، والنوافذ من خطتها (stageWindows)،
// ومرحلة اليوم من todayStage التي تقرؤها خريطة الرحلة. موقع الجدول لا موقع الأشخاص.
import { cohortDefinition } from './logic.js';
import { planService, planTrack, stageWindows, todayStage } from './stage-windows.js';

/** @param {any} cohort @param {any} version صف program_versions بـdata @param {string} today YYYY-MM-DD
 * @returns {{ now: string | null, end: string | null, marks: { from: string, to: string, title: string }[] } | null} null: لا جدول يُحسب */
export function cohortLine(cohort, version, today) {
  if (!cohort?.starts_on || cohort.is_default || !version?.data) return null;
  const { stages } = cohortDefinition({ live: null, version, cohort });
  const list = [...stages].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
  const windows = stageWindows(list, cohort);
  // المسار المستمر والخدمة بلا محطة على الخط، والمراحل التي تبدأ معًا محطة واحدة باسم أولها
  const marks = list.filter((s) => windows[s.key] && !planTrack(s) && !planService(s))
    .map((s) => ({ from: windows[s.key].from, to: windows[s.key].to, title: s.title_ar || s.key }))
    .sort((a, b) => a.from.localeCompare(b.from))
    .filter((m, i, all) => i === 0 || all[i - 1].from !== m.from);
  if (!marks.length) return null;
  const now = todayStage(list, windows, today);
  return { now: now ? list.find((s) => s.key === now)?.title_ar || null : null, end: marks.reduce((e, m) => (m.to > e ? m.to : e), marks[0].to), marks };
}
