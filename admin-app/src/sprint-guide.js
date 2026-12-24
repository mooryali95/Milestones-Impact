// ════════════════════════════════════════════════════════════════
// دليل لوحة السبرنتات: سطر بجوار كل قرار، وجولة أول مرة (منطق خالص بلا واجهة)
// ════════════════════════════════════════════════════════════════
// الموصى به من ثوابت المحرك والقالب نفسها، والأثر من حساب المسودة المفتوحة (analyse)، فلا رقم مكتوب هنا يختلف عما تعمل به اللوحة.
import { SPRINT_CAP_DEFAULT, SPRINT_DIM_AR, SPRINT_MIN_DEFAULT, SPRINT_UNIT_DEFAULT } from '../../supabase/functions/leaders-api/sprint.js';
import { SPRINT_DAYS, SPRINT_TEMPLATES } from '../../supabase/functions/leaders-api/sprint-template.js';
import { daysAr, hoursAr, unitCount, unitPlural } from './sprint-board.js';

const DIMS_AR = Object.values(SPRINT_DIM_AR).join(' و');
// «الموصى به 4.5 ساعات»، ولا يُعاد ذكره حين يكون هو المختار
const best = (now, want, text) => (now === want ? 'هذا هو الموصى به.' : `الموصى به ${text}.`);

// العدد لا موصى به واحد له: يتبع المشاركين والأسابيع («ساعدني أختار»)، فيُذكر عدد القالبين المملوءين
const filled = SPRINT_TEMPLATES.filter((t) => t.count > 1);
const countRef = (n) => {
  const same = filled.find((t) => t.count === n);
  return same ? `هذا عدد قالب «${same.title}».` : `للمقارنة: ${filled.map((t) => `${t.count} في قالب «${t.title}»`).join(' و')}.`;
};

/** سطر كل قرار من حال المسودة: ما يفعله للمشارك، ثم الموصى به
 * @param {{ settings: any, sprints: any[] }} d @param {{ counts: Record<string, number> }} an @returns {Record<string, string>} */
export function guideLines(d, an) {
  const { unit, cap, min, auto } = d.settings;
  const total = d.sprints.length;
  const got = Object.values(an.counts);
  const lo = Math.min(...got), hi = Math.max(...got);
  const gets = lo === hi ? `نصيب كل مشارك: ${unitCount(hi, unit)}.` : `أقل نصيب للمشارك ${lo} وأكثره ${hi}، حسب مستواه.`;
  const capText = auto ? `منه يُحسب نصيب كل مشارك: أقل عدد تبقى معه ساعات كل ${unit} ضمن السقف ما أمكن.`
    : 'المتلقون محددون باليد الآن، فلا يغيّر السقف نصيب أحد، وينبهك إلى ما يتجاوزه.';
  const minText = !auto ? 'المتلقون محددون باليد الآن، فلا يغيّر هذا الحد نصيب أحد.'
    : min > total ? 'العدد كله أقل من هذا الحد، فيتلقى كل مشارك العدد كله.'
      : `من كان محتواه قليلًا لا ينزل عن هذا العدد. ${best(min, SPRINT_MIN_DEFAULT, String(SPRINT_MIN_DEFAULT))}`;
  return {
    count: `يُوزَّع المحتوى نفسه على العدد. ${gets} ${countRef(total)}`,
    unit: `الكلمة التي يقرؤها المشارك في رحلته، ولا تغيّر المحتوى. ${best(unit, SPRINT_UNIT_DEFAULT, `«${SPRINT_UNIT_DEFAULT}»`)}`,
    cap: `${capText} ${best(cap, SPRINT_CAP_DEFAULT, hoursAr(SPRINT_CAP_DEFAULT))}`,
    min: minText,
  };
}

/** قرارات كل سبرنت، مرة واحدة فوق اللوحة لا في كل عمود @param {{ settings: any }} d @returns {{ key: string, title: string, text: string }[]} */
export function sprintLines(d) {
  const { unit } = d.settings;
  return [
    { key: 'name', title: 'الاسم والسؤال', text: 'يقرؤهما المشارك في رحلته. اكتب السؤال الذي يجيب عنه حين ينتهي.' },
    { key: 'who', title: 'من يتلقاه', text: 'الموصى به التلقائي بالساعات. ومن لا يتلقاه ينضم محتواه المشترك إلى ما قبله، أو إلى ما بعده إن كان الأول.' },
    { key: 'days', title: 'المدة', text: `الموصى به ${daysAr(SPRINT_DAYS)}. منها تُحسب مواعيد الدفعة، وزيادتها تؤخر ما بعدها.` },
    { key: 'mix', title: 'المحتوى', text: `اجمع في كل ${unit} ${DIMS_AR}، فهي تُتعلم معًا.` },
    { key: 'publish', title: 'الحفظ والنشر', text: 'المحفوظ مسودة لا تصل المشاركين. النشر نسخة تبدأ عليها الدفعات الجديدة، وترى أثره على القائمة قبل أن تؤكده.' },
  ];
}

/** خطوات الجولة بترتيب الشاشة. at: الجزء الذي تشير إليه @param {{ settings: any }} d @param {boolean} phone @returns {{ at: string, title: string, text: string }[]} */
export function tourSteps(d, phone) {
  const { unit } = d.settings;
  return [
    { at: 'set', title: 'ابدأ بالعدد', text: `غيّر عدد ال${unitPlural(unit)} فيُوزَّع المحتوى كله من جديد. ويمكنك التراجع عن كل خطوة قبل أن تحفظ.` },
    { at: 'view', title: 'انظر بعين المشارك', text: `${phone ? 'افتح «اعرض ما يصل مسارًا بعينه» و' : ''}اختر مستوى في ${DIMS_AR}، فترى ما يصل صاحبه وحده.` },
    { at: 'iss', title: 'أصلح من مكان واحد', text: 'هنا ما يمنع الحفظ وما يحسن الانتباه إليه، وبجانب أكثره زر يصلحه.' },
    { at: 'board', title: 'رتّب المحتوى', text: phone ? 'انقر أي بطاقة ثم «انقل» لتختار مكانها، و«+ أضف» لما في المكتبة.' : 'اسحب البطاقة إلى مكانها، أو انقرها ثم «انقل». وما تخرجه من المحفوظ يبقى في المكتبة.' },
    { at: 'top', title: 'احفظ ثم انشر', text: 'المحفوظ لا يصل المشاركين. «راجع وانشر» يعرض ما تغيّر وأثره على كل دفعة قبل أن تؤكد.' },
  ];
}

// ── تفضيلات الجهاز: الشرح مفتوح أو لا، والجولة ظهرت مرة ──
export const GUIDE_KEY = 'la.sprint.guide';
export const TOUR_KEY = 'la.sprint.tour';
export function readFlag(key, store = globalThis.localStorage) { try { return store.getItem(key) === '1'; } catch { return false; } }
export function writeFlag(key, on, store = globalThis.localStorage) { try { store.setItem(key, on ? '1' : '0'); return true; } catch { return false; } }
/** تظهر الجولة وحدها مرة واحدة. تخزين محجوب: لا تظهر، وإلا عادت مع كل فتح */
export const firstTour = (store = globalThis.localStorage) => !readFlag(TOUR_KEY, store) && writeFlag(TOUR_KEY, true, store);
