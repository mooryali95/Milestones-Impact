// ════════════════════════════════════════════════════════════════
// غرفة تحكم القاعة: ما يُقال في كل مرحلة وزرها الواحد (HallRoom.jsx يرسمه)
// ════════════════════════════════════════════════════════════════
// دالة صافية من حالة الخادم: العنوان، والرقم الكبير، والجملة، والصفوف، والزر. لا تقرر ما يُسمح به: الحراس في useHall.js والخادم
import { HALL_SPLIT_AR } from '../../supabase/functions/leaders-api/hall.js';

const MARK = { true: 'صحيحة', false: 'خاطئة' };
const CONF = ['', 'أرجّح', 'واثق', 'متيقن'];
/** تعذّر يصلحه السؤال التالي، لا رفض من الخادم */
export const hallTransient = (code) => code === 'network' || code === 'busy';

const DUAL = (n, one, two, few, many) => (n === 1 ? one : n === 2 ? two : `${n} ${n % 100 >= 3 && n % 100 <= 10 ? few : many}`);

export const HALL_ROOM_AR = Object.freeze({
  title: 'القاعة الحية', self: 'المسار الذاتي', none: 'لا قاعة مفتوحة لهذه الدفعة', running: (stage) => `القاعة قائمة الآن: ${stage}`,
  open: 'افتح القاعة', enter: 'ادخل القاعة', watch: 'تابع القاعة', opening: 'فتح القاعة', cohort: 'الدفعة',
  noControl: 'إدارة القاعة لهذه الدفعة عند إدارة البرنامج.', seeOnly: 'ترى حالها هنا.',
  topic: 'موضوع الجلسة', topicPick: 'اختر الموضوع', topicNone: 'لا موضوع منشورًا', topicNeed: 'اختر موضوع الجلسة أولًا: منه تأتي جمل الجولات.',
  topicEmpty: 'القاعة على موضوع منشور من بنك «كاتون». يُنشر من لوحة الإدارة، ثم تُفتح.',
  mode: 'كيف تُعقد؟', modes: [['live', 'قاعة حية', 'تقودها أنت مرحلة مرحلة'], ['self', 'مسار ذاتي', 'تبقى الفرق، ويجيبون دون اجتماع']],
  where: 'الحضور', whereLabel: 'الجلسة التي يُكتب فيها الحضور', whereAuto: 'الجلسة الجارية الآن', whereNone: 'لا يُكتب من القاعة', whereRule: 'عند الإغلاق يُكتب حضور من أجاب عن 60% من الجولات المكشوفة.',
  people: 'المشاركون والفرق', hands: 'رفعوا أيديهم', away: 'خارج القاعة', out: 'لم يدخلوا', free: 'بلا فريق', pending: 'لم يجيبوا', all: 'الكل',
  teams: 'الحاضرون من كل فريق', find: 'ابحث باسم المشارك', nobody: 'لا أحد بهذه التصفية.', back: 'عودة إلى القاعة', inTeam: 'الفريق', leader: 'اجعله قائد الجولة', persona: 'أسند إليه شخصية', personaEnd: 'أنهِ الشخصية',
  personaAsk: 'أي شخصية يتقمّص؟ مثل راعي المشروع أو صانع القرار', personaOk: 'أسند الشخصية',
  only: 'لك وحدك', onlyRule: 'لا يظهر هذا على شاشة العرض قبل الكشف.', more: 'المزيد', wait: 'تراجع', plus: '+30 ثانية', plused: 'مُدّد الوقت 30 ثانية',
  sentences: 'اعرض جملة أخرى', sentencePick: 'الجملة المعروضة', sentenceShow: 'اعرض الجملة المختارة', noSentences: 'فُتحت هذه القاعة بلا موضوع، فلا جمل فيها. أغلقها وافتحها بموضوع.',
  stages: 'انتقل إلى مرحلة', resplit: 'غيّر التقسيم', close: 'أغلق القاعة', code: 'رمز القاعة',
  screen: 'شاشة العرض', screenOpen: 'افتح شاشة العرض', screenHow: 'على الحاسوب الموصول بالشاشة: ادخل بحسابك، وافتح «الجلسات والحضور»، ثم «افتح شاشة العرض». وتبقى أنت على جوالك. سجّل خروجك منه بعد الجلسة.',
  seen: 'ما يراه المشاركون', splitHow: 'كيف تقسّم الفرق؟', splitGo: 'وزّع الفرق', splitOpen: 'افتح الاختيار', splitManual: 'أوزّعهم بنفسي', splitKeep: 'أبقِ الفرق',
  splitRule: 'أربعة فرق، وكل فريق طاولات من خمسة إلى سبعة. القيادة أصغر الفرق، وقائد الجولة يتبدّل مع كل جولة، والمتأخر يُلحق بأصغر طاولة.',
  ended: 'أُغلقت القاعة', endedElse: 'أُغلقت من جهاز آخر، أو بعد انقطاع الاتصال. راجع الحضور من «الجلسات والحضور».', lost: 'انقطع الاتصال، ونعيد المحاولة', again: 'أعد فتح الغرفة',
  soon: 'تبدأ القاعة بعد لحظات', over: 'انتهت الجلسة. شكرًا لحضوركم', full: 'ملء الشاشة', portal: 'بوابة الخبير',
});

/** طرق التقسيم في صفحتها: ما في الفرق الآن أو من جلسة سابقة أولًا، ثم الطرق الأربع */
export function splitChoices(v) {
  const auto = ['mixed', 'level'].includes(v.session.split_method);
  const seated = (v.people || []).filter((p) => p.team).length;
  return [
    ...(auto && seated ? [{ k: 'stay', name: 'التقسيم الحالي كما هو', say: `${seated} في فرقهم الآن`, go: HALL_ROOM_AR.splitKeep }]
      : v.previous > 0 ? [{ k: 'keep', name: 'فرق الجلسة السابقة', say: `${v.previous} كانوا في فرقهم`, go: HALL_ROOM_AR.splitKeep }] : []),
    { k: 'mixed', name: HALL_SPLIT_AR.mixed, say: 'يخلط المستويات في كل فريق', go: HALL_ROOM_AR.splitGo },
    { k: 'level', name: HALL_SPLIT_AR.level, say: 'يجمع المتقاربين', go: HALL_ROOM_AR.splitGo },
    { k: 'choose', name: HALL_SPLIT_AR.choose, say: 'من جواله الآن', go: HALL_ROOM_AR.splitOpen },
    { k: 'manual', name: HALL_SPLIT_AR.manual, say: 'توزعهم أنت من «المشاركون والفرق»', go: HALL_ROOM_AR.splitManual },
  ];
}

const sum = (d, k) => (d?.[`${k}1`] || 0) + (d?.[`${k}2`] || 0) + (d?.[`${k}3`] || 0);

/** ما للخبير وحده قبل الكشف: الأحكام بعددها، وتفصيلها بالثقة */
export function ownFigures(v) {
  const d = v.distribution;
  if (!d || !v.sentence || v.revealed) return null;
  const by = (k) => [3, 2, 1].filter((c) => d[k + c]).map((c) => `${CONF[c]} ${d[k + c]}`).join('، ');
  return { line: `صحيحة ${sum(d, 'true')}، خاطئة ${sum(d, 'false')}`, by: ['true', 'false'].filter((k) => by(k)).map((k) => `${MARK[k]}: ${by(k)}`) };
}

/** المرحلة الآن: { title, big, unit, over, say, note, text, rows:[[تصفية, عدد]], go:[فعل, نص], more30 }
 *  @param {object} v حالة xp.hall بقاعة قائمة @param {number|null} left ثواني المؤقت @param {string} clock نصه */
export function roomStage(v, left, clock) {
  const T = HALL_ROOM_AR, s = v.session, people = v.people || [], list = v.sentences || [];
  const n = (f) => people.filter(f).length;
  const row = (k, f) => [k, n(f)];
  const at = v.sentence ? list.findIndex((x) => x.id === v.sentence.id) + 1 : 0;
  const last = at > 0 && at === list.length;
  const here = n((p) => p.present), all = people.length;
  const rows = (...r) => r.filter(([, c]) => c > 0);
  const hands = row('hand', (p) => p.hand), away = row('away', (p) => !p.present), free = row('free', (p) => !p.team && !p.persona);
  const onward = v.revealed ? (last ? ['close', 'اختم القاعة'] : ['next', 'الجملة التالية']) : null;
  if (s.mode !== 'self') {
    if (s.stage === 'enter') return { title: 'الدخول', big: n((p) => p.joined), unit: `من ${all} دخلوا`, say: 'يدخلون من «القاعة» في التطبيق.', rows: rows(row('out', (p) => !p.joined)), go: ['train', 'ابدأ التدريب'] };
    if (s.stage === 'train') return { title: 'التدريب', big: here, unit: 'في القاعة', say: 'الجميع أمام المنصة.', rows: rows(hands, away), go: ['split', 'قسّم الفرق'] };
    if (s.stage === 'split') {
      const go = onward || ['round', at ? `أعد عرض الجملة ${at}` : 'ابدأ الجولة الأولى'];
      if (s.split_method === 'choose') return { title: 'التقسيم', big: n((p) => p.team), unit: `من ${all} اختاروا`, say: 'يختار كل مشارك فريقه من جواله.', rows: rows(free), go };
      const tables = (v.tables || []).length, teams = new Set(people.filter((p) => p.team).map((p) => p.team)).size;
      const teamsAr = DUAL(teams, 'فريق واحد', 'فريقان', 'فرق', 'فريقًا');
      const base = { title: 'التقسيم', say: 'كل مشارك يرى فريقه وطاولته على جواله.', rows: rows(free), go };
      if (!teams) return { ...base, head: 'لا فرق بعد', say: s.split_method === 'manual' ? 'وزّعهم من «المشاركون والفرق».' : '' };
      if (tables >= 3) return { ...base, big: tables, unit: `${DUAL(tables, '', '', 'طاولات', 'طاولة').replace(/^\d+ /, '')}، ${teamsAr}` };
      return { ...base, head: [tables === 1 ? 'طاولة واحدة' : tables === 2 ? 'طاولتان' : '', teamsAr].filter(Boolean).join('، ') };
    }
  }
  const title = at ? `الجملة ${at} من ${list.length}` : s.mode === 'self' ? T.self : 'الجولة';
  if (!v.sentence) return { title, big: here, unit: 'في القاعة', say: list.length ? 'لا جملة معروضة الآن.' : T.noSentences, rows: rows(hands, away), go: list.length ? ['round', 'اعرض الجملة الأولى'] : ['close', 'أغلق القاعة'] };
  if (v.revealed) {
    const hit = sum(v.distribution, String(v.sentence.key));
    return { title, head: MARK[v.sentence.key] ? `الجملة ${MARK[v.sentence.key]}` : 'كُشف الجواب', say: v.distribution && MARK[v.sentence.key] ? `أصاب ${hit} ممن أجابوا، وهم ${v.answered}` : `أجاب ${v.answered} من ${v.total}`,
      note: last ? 'هذه آخر جملة في الموضوع.' : '', text: v.sentence.explain_ar || v.sentence.text_ar, rows: rows(hands), go: onward };
  }
  const said = `أجاب ${v.answered} من ${v.total}`;
  const timed = left != null && s.mode !== 'self';
  return { title, ...(timed && left > 0 ? { clock } : {}), head: timed ? (left === 0 ? 'انتهى الوقت' : '') : said, soon: timed && left <= 10, say: timed ? said : '',
    note: timed && left === 0 ? 'أُقفلت الإجابة. اكشف الجواب أو مدّد الوقت.' : '', text: v.sentence.text_ar, rows: rows(hands, away), own: ownFigures(v), go: ['reveal', 'اكشف الجواب'], plus: timed };
}

/** سطر الشخص في القائمة */
export const seatLine = (p, team, persona = '') => [p.team ? team[p.team] : p.was ? `بلا فريق، كان في ${team[p.was]}` : 'بلا فريق', p.table ? `طاولة ${p.table}` : '', p.leader ? 'قائد الجولة' : '', p.persona ? `يتقمّص ${persona || 'شخصية'}` : '', p.hand ? 'رفع يده' : '', !p.joined ? 'لم يدخل' : !p.present ? 'خارج القاعة' : ''].filter(Boolean).join('، ');

const FILTER = { hand: (p) => p.hand, pending: (p) => p.present && !p.answered, out: (p) => !p.joined, away: (p) => !p.present, free: (p) => !p.team && !p.persona, all: () => true };
/** تصفيات القائمة بما له عدد الآن، و«الكل» دائمًا: [مفتاح، نص، من يطابقه] */
export function peopleFilters(v, keep = '') {
  const asking = !!v.sentence && !v.revealed && (v.session.mode === 'self' || v.session.stage === 'round');
  const names = { hand: HALL_ROOM_AR.hands, pending: HALL_ROOM_AR.pending, out: HALL_ROOM_AR.out, away: HALL_ROOM_AR.away, free: HALL_ROOM_AR.free, all: HALL_ROOM_AR.all };
  return ['hand', ...(asking ? ['pending'] : []), v.session.stage === 'enter' ? 'out' : 'away', 'free', 'all']
    .map((k) => [k, names[k], (v.people || []).filter(FILTER[k])]).filter(([k, , p]) => k === 'all' || k === keep || p.length);
}
