// ════════════════════════════════════════════════════════════════
// «ساعدني أختار»: من أسئلة قصيرة إلى توصية واحدة بسببها وبديل (منطق خالص بلا واجهة)
// ════════════════════════════════════════════════════════════════
// لا قالب هنا ولا برنامج: يوصي بما في SPRINT_TEMPLATES وبما في قائمة البرامج وحدهما، والمدة من مدة السبرنت في القالب.
// والقواعد يحرسها journey-advice.test.js بمحرك السبرنتات نفسه: ما لا يُنبَّه إلى ثقله لا يتجاوز سقف الساعات لأصحابه.
// ولا يحفظ شيئًا ولا ينشر: يملأ حقول النموذج، والمدير يراجع وينشئ.
import { countAr, LEVEL_AR } from '../../supabase/functions/leaders-api/labels.js';
import { SPRINT_CAP_DEFAULT } from '../../supabase/functions/leaders-api/sprint.js';
import { SPRINT_DAYS, SPRINT_TEMPLATES } from '../../supabase/functions/leaders-api/sprint-template.js';
import { cohortReadiness } from '../../supabase/functions/leaders-api/cohort-readiness.js';
import { itemMissing } from '../../supabase/functions/leaders-api/cohort-setup.js';
import { wizardBody } from './cohort-hub.js';

const sprintsAr = (n) => countAr(n, 'سبرنت واحد', 'سبرنتان', 'سبرنتات', 'سبرنتًا');
const weeksAr = (n) => countAr(n, 'أسبوع واحد', 'أسبوعان', 'أسابيع', 'أسبوعًا');
/** أسابيع التأهيل لعدد من السبرنتات @param {number} n */
export const weeksOf = (n) => Math.round((n * SPRINT_DAYS) / 7);
export const lengthAr = (n) => `${sprintsAr(n)} في ${weeksAr(weeksOf(n))}`;

const WHO = { key: 'who', title: 'من المشاركون؟', options: [
  { key: 'start', title: `أغلبهم في مستوى «${LEVEL_AR.beginner}»` },
  { key: 'mixed', title: 'مستويات متفاوتة، أو لا أعرف بعد' },
  { key: 'senior', title: `أغلبهم في مستوى «${LEVEL_AR.advanced}»` },
] };
const WEEKS = { key: 'weeks', title: 'كم أسبوعًا عندك للتأهيل؟', options: [
  { key: '6', title: 'نحو 6 أسابيع' }, { key: '10', title: 'نحو 10 أسابيع' }, { key: '12', title: '12 أسبوعًا أو أكثر' },
] };
const GOAL = { key: 'goal', title: 'أي محتوى تريد؟', options: [
  { key: 'full', title: 'المحتوى المعتمد كاملًا، موزعًا وجاهزًا' }, { key: 'own', title: 'محتوى أختاره بنفسي من المكتبة' },
] };
// معالج الدفعة يختار من برامج قائمة، والمحتوى محسوم فيها: سؤال لا يغيّر الجواب لا يُسأل
export const PROGRAM_QUESTIONS = Object.freeze([WHO, WEEKS, GOAL]);
export const COHORT_QUESTIONS = Object.freeze([WHO, WEEKS]);
/** @param {readonly { key: string }[]} questions @param {Record<string, string>} a */
export const answered = (questions, a) => questions.every((q) => !!a[q.key]);

const HEAVY = `يحمل السبرنت ساعات أكثر من السقف المعتاد (${SPRINT_CAP_DEFAULT} ساعة) لبعض المستويات أو كلها.`;
const WHY = {
  light: `من كان في مستوى «${LEVEL_AR.beginner}» يتلقى ${sprintsAr(3)} وإن زاد العدد، فهذا يكفيه بحمل خفيف.`,
  short: 'المحتوى نفسه كاملًا في الوقت الذي عندك.',
  each: 'يُحسب عدد كل مشارك من مستواه بعد القياس، فلا يثقل على المبتدئ ولا يقصر عن المتقدم.',
  senior: 'أصحاب المستوى الأعلى يتلقون المحتوى كله، والمدة الأطول تخفف حمل كل سبرنت.',
  own: 'القبول والأثر جاهزان، والسبرنتات فارغة تملؤها من المكتبة بالسحب.',
};
const LEADER = SPRINT_TEMPLATES[0].count;
const SHORT = /** @type {{ count: number }} */ (SPRINT_TEMPLATES.find((t) => t.key === 'intensive')).count;
/** @typedef {{ template: string, count: number, title: string, why: string, heavy: boolean }} Tpl */
/** @param {string} template @param {number} count @param {string} why @param {boolean} [heavy] @returns {Tpl} */
const tpl = (template, count, why, heavy = false) => {
  const t = SPRINT_TEMPLATES.find((x) => x.key === template);
  return { template, count, title: `«${t?.title}»: ${lengthAr(count)}`, why: heavy ? `${why} ${HEAVY}` : why, heavy };
};

/** قالب البرنامج الجديد وعدده @param {{ who?: string, weeks?: string, goal?: string }} a @returns {{ pick: Tpl, alt: Tpl }} */
export function templateAdvice({ who = 'mixed', weeks = '10', goal = 'full' }) {
  if (goal === 'own') return { pick: tpl('blank', Math.floor((Number(weeks) * 7) / SPRINT_DAYS), WHY.own), alt: templateAdvice({ who, weeks }).pick };
  const each = tpl('leader', LEADER, WHY.each);
  if (who === 'start') return { pick: tpl('intensive', SHORT, WHY.light), alt: each };
  const short = tpl('intensive', SHORT, WHY.short, true);
  if (weeks === '6') return { pick: short, alt: each };
  const long = tpl('leader', LEADER + 1, WHY.senior);
  if (who === 'senior') return weeks === '12' ? { pick: long, alt: each } : { pick: each, alt: long };
  return { pick: each, alt: short };
}

/** البرنامج القائم الأقرب لدفعة جديدة. لا يُنسب للقائم إلا ما تقوله قائمته (عدد سبرنتاته ونسخته): مدده ومن يتلقاها قد
 * تكون عُدّلت بعد القالب. والمنشور أولًا، فالبرنامج غير المنشور قد لا يقبل دفعة. ولا قائم يطابق: يُقال، ومعه القالب الذي يُنشأ منه
 * @param {{ who?: string, weeks?: string }} a @param {any[]} programs
 * @returns {{ pick: { program_id: string, title: string, why: string } | null, alt: { program_id: string, title: string, why: string } | null, build: string }} */
export function programAdvice(a, programs = []) {
  const want = templateAdvice(a).pick;
  const ready = programs.filter((p) => !p.archived_at && p.requirements > 0);
  const live = (p) => !!p.versions?.length;
  const far = (p) => (p.sprints > 0 ? Math.abs(p.sprints - want.count) : Infinity);
  const by = (x, y) => Number(live(y)) - Number(live(x)) || (far(x) === far(y) ? 0 : far(x) - far(y))
    || Number(!!x.draft_changed) - Number(!!y.draft_changed) || Number(!!y.is_default) - Number(!!x.is_default);
  const rank = [...ready].sort(by);
  const fit = (p) => (p.sprints == null ? 'تعذّرت قراءة عدد سبرنتاته الآن، فراجعه من لوحته.'
    : p.sprints === 0 ? 'رحلته بمراحل لا بسبرنتات، فراجع مدتها من محررها.'
      : p.sprints === want.count ? 'عدده هو الموصى به لهم. راجع مدته من لوحته.'
        : `الموصى به لهم ${sprintsAr(want.count)}، وهذا ${p.sprints > want.count ? 'أكثر' : 'أقل'}.`);
  const row = (p) => ({
    program_id: p.id, title: p.sprints > 0 ? `«${p.name}»: ${sprintsAr(p.sprints)}` : `«${p.name}»`,
    why: [fit(p), !live(p) ? 'لم يُنشر بعد: أكمله وانشره من لوحته قبل الدفعة.' : p.draft_changed ? 'فيه تعديلات لم تُنشر، والدفعة تبدأ على آخر نسخة منشورة، فقد يختلف عددها.' : ''].filter(Boolean).join(' '),
  });
  const settled = ready.some((p) => p.sprints == null || (live(p) && p.sprints === want.count));
  return {
    pick: rank[0] ? row(rank[0]) : null, alt: rank[1] ? row(rank[1]) : null,
    build: settled ? '' : `لا برنامج منشور عندك بالعدد الموصى به. تنشئه من «+ برنامج جديد» بقالب ${want.title}.`,
  };
}

/** ما يبقى على الدفعة بعد إنشائها، من قائمة جاهزيتها نفسها (cohortReadiness) على ما اختاره المدير، قبل أن تُحفظ.
 * البرنامج ونسخته يثبتهما الإنشاء نفسه، والالتحاق تقوله تنبيهات المعالج (wizardNotes) في الخطوة نفسها، والجلسات تُفحص بعده لأنها تُقرأ من الخادم
 * @param {{ v: any, cohorts?: any[], orgs?: any[], programs?: any[] }} d @returns {{ key: string, title: string, detail: string }[]} */
export function leftAfterCreate({ v, cohorts = [], orgs = [], programs = [] }) {
  const adv = v.kind === 'org' ? orgs.find((o) => o.id === v.organization_id)?.default_advisor : null;
  const draft = { ...wizardBody(v), id: 'new', created_at: new Date().toISOString(), members: 0, pending_approval: 0, advisor_expert_id: adv?.id || null, advisor_name: adv?.full_name || null };
  return cohortReadiness({ cohort: draft, cohorts: [draft, ...cohorts], orgs, programs }).items
    .filter((x) => itemMissing(x) && !['program', 'intake'].includes(x.key)).map(({ key, title, detail }) => ({ key, title, detail }));
}
