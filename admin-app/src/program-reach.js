// ════════════════════════════════════════════════════════════════
// لمن يسري البرنامج، ومن يصله تعديل رحلته (P9 في تصور البرامج والجهات والدفعات)
// ════════════════════════════════════════════════════════════════
// المصدر الواحد لـ«من يتبع البرنامج الآن» هو عدد أعضاء كل دفعة كما يحسبه الخادم بقاعدة الالتحاق (members في
// admin.programs، memberCounts وpickCohort): المسجّل صراحة ومن يتبع الدفعة بجهته. فلا يُعد هنا شيء من جديد، ولا يُقال
// «يسري على» دفعة لا عضو فيها.
import { countAr } from '../../supabase/functions/leaders-api/labels.js';
import { peopleAr, peopleGenAr } from './team.js';

const membersOf = (c) => Number(c?.members ?? c?.enrolled ?? 0) || 0;
const liveOn = (pid, cohorts) => (cohorts || []).filter((c) => c.program_id === pid && c.status !== 'closed');

/**
 * سطر «يسري على» في بطاقة البرنامج: الأعضاء الفعليون مقسمين بدفعاتهم، لا عدد الدفعات.
 * @param {{ id: string }} p @param {any[]} cohorts @param {(id: string) => string} orgName
 * @returns {{ on: boolean, total: number, text: string }}
 */
export function programReach(p, cohorts, orgName = () => '') {
  const live = liveOn(p?.id, cohorts);
  if (!live.length) return { on: false, total: 0, text: 'لا توجد دفعة على هذا البرنامج بعد، فلا يسري على أي مشارك. أنشئ له دفعة لجهة أو لأفراد متى احتجته.' };
  const withPeople = live.filter((c) => membersOf(c) > 0);
  const total = withPeople.reduce((n, c) => n + membersOf(c), 0);
  if (!total) return { on: false, total: 0, text: `${live.length === 1 ? 'دفعته' : 'دفعاته'} بلا أعضاء بعد، فلا يسري الآن على أي مشارك.` };
  const where = (c) => (c.is_default ? 'الدفعة المفتوحة' : c.organization_id ? orgName(c.organization_id) || c.name : `«${c.name}»`);
  const parts = withPeople.sort((a, b) => membersOf(b) - membersOf(a)).map((c) => `${where(c)} ${membersOf(c)}`);
  return { on: true, total, text: `يسري على ${peopleGenAr(total)}: ${parts.join('، ')}` };
}

/**
 * من يصله تعديل رحلة البرنامج: كل دفعة غير مغلقة باسمها ونسختها وأعضائها. المثبتة على نسخة لا يصلها التعديل حتى
 * تُنشر نسخة (وتنتقل إليها تلقائيًا إن كان آمنًا)، وغير المثبتة (إن بقيت) يصلها فورًا فتُسمّى أولًا.
 * @param {string} pid @param {any[]} programs @param {any[]} cohorts
 */
export function journeyAudience(pid, programs, cohorts) {
  const prog = (programs || []).find((p) => p.id === pid);
  const numberOf = (c) => prog?.versions?.find((v) => v.id === c.program_version_id)?.number ?? null;
  const rows = liveOn(pid, cohorts).map((c) => ({ id: c.id, name: c.name, members: membersOf(c), version: numberOf(c), pinned: !!c.program_version_id }));
  return {
    immediate: rows.filter((r) => !r.pinned),
    pinned: rows.filter((r) => r.pinned),
    latest: prog?.versions?.[0]?.number ?? null,
  };
}

const membersSum = (rows) => rows.reduce((n, r) => n + r.members, 0);
const cohortsInAr = (n) => countAr(n, 'دفعة واحدة', 'دفعتين', 'دفعات', 'دفعة');
const whoseAr = (rows, plural) => (rows.length === 1 ? `«${rows[0].name}»` : plural);

/** حال الدفعة من تعديل المسودة، بجملة لصفها في «من يصله التعديل» */
export function audienceRowAr(r, latest) {
  if (!r.pinned) return 'غير مثبتة على نسخة، ويصلها التعديل فورًا';
  if (r.version == null) return 'على نسخة منشورة';
  return latest != null && r.version < latest ? `على النسخة ${r.version}، والأحدث ${latest}` : `على النسخة ${r.version}`;
}

/**
 * جملة رأس الرحلة: من يصله التعديل الآن. لا تقول «فورًا» إلا لدفعة غير مثبتة فيها أعضاء.
 * state من versionState، وbuild وضع التحرير، وmine لمن يملك التعديل (والقارئ لا يُخاطب به)، وpin الدفعات التي ينقصها التثبيت.
 * @param {{ immediate: any[], pinned: any[] }} a
 * @param {{ state?: string, build?: boolean, mine?: boolean }} [o]
 * @returns {{ say: string, sub: string, pin: any[] }}
 */
export function journeySceneAr(a, { state = 'saved', build = false, mine = true } = {}) {
  const edit = mine ? 'تعديلك' : 'أي تعديل';
  const now = membersSum(a.immediate), later = membersSum(a.pinned);
  const draft = state === 'draft';
  if (build && draft) {
    const sub = now ? `تصل فورًا إلى ${peopleGenAr(now)} في ${whoseAr(a.immediate, cohortsInAr(a.immediate.length))}${a.pinned.length ? '، وإلى بقية الدفعات بعد النشر' : ''}.`
      : a.pinned.length ? 'لا تتغير رحلة أحد حتى تنشر نسخة.' : 'تأخذ الدفعة الجديدة آخر نسخة منشورة، فانشرها قبل أن تنشئ الدفعة.';
    return { say: 'تعديلاتك محفوظة ولم تُنشر بعد', sub, pin: [] };
  }
  if (now) return { say: `${edit} يصل فورًا إلى ${peopleGenAr(now)}`, sub: `لأن ${whoseAr(a.immediate, `${countAr(a.immediate.length, 'دفعة', 'دفعتين', 'دفعات', 'دفعة')} فيه`)} غير ${a.immediate.length === 2 ? 'مثبتتين' : 'مثبتة'} على نسخة.`, pin: a.immediate };
  if (a.immediate.length) return { say: `${edit} لا يصل أحدًا الآن`, sub: `من يلتحق ${a.immediate.length === 1 ? `بـ«${a.immediate[0].name}»` : 'بالدفعات غير المثبتة'} يصله كل تعديل فورًا.`, pin: a.immediate };
  if (a.pinned.length) {
    return { say: draft ? 'تعديلات محفوظة تنتظر النشر' : mine ? 'تعديلك لا يصل أحدًا حتى تنشره' : 'لا يصل أي تعديل أحدًا حتى يُنشر', pin: [],
      sub: later ? `${peopleAr(later)} في ${cohortsInAr(a.pinned.filter((r) => r.members).length)} على نسخة منشورة، ولا يتغير شيء قبل ذلك.` : 'الدفعات القائمة على نسخة منشورة، وبلا أعضاء بعد.' };
  }
  return { say: 'لا دفعة على هذا البرنامج بعد', sub: `تأخذ الدفعة الجديدة آخر نسخة منشورة منه${mine ? '، فانشر نسخة بعد التعديل' : ''}.`, pin: [] };
}
