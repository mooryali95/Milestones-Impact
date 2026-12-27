// ════════════════════════════════════════════════════════════════
// «قواعد التنبيهات»: ما تقوله الصفحة من بياناتها، بلا متصفح ليُختبر
// ════════════════════════════════════════════════════════════════
// القنوات والأعداد من _shared/notify-routing.js نفسه (route وimpactOf)، والقناة لكل تنبيه من participant-alerts.js،
// وساعات الهدوء من حكم الإرسال نفسه (inQuiet). هنا الجمع والصياغة وحدهما.
import {
  CATEGORIES, CHANNELS, compactRows, impactOf, matrixOf, PRESETS, route, TIERS,
} from '../../supabase/functions/_shared/notify-routing.js';
import { ALERTS, alertChannel } from '../../supabase/functions/leaders-api/participant-alerts.js';
import { inQuiet } from '../../supabase/functions/leaders-api/decision-queue.js';
import { countAr } from '../../supabase/functions/leaders-api/labels.js';

// لكل تبويب رابطه، و«/routing» القديم يفتح «الإدارة»
export const RULE_TABS = [['routing', 'الإدارة'], ['routing-people', 'المشاركون'], ['routing-experts', 'الخبراء']];
export const ruleTab = (v) => (RULE_TABS.some(([k]) => k === v) ? v : 'routing');

// اسم القناة القصير على الصفحة، والاسم الكامل (CHANNEL_AR) لقارئ الشاشة
export const CHANNEL_SHORT = { email: 'بريد', slack: 'Slack', digest: 'الملخص' };
const CHANNEL_THE = { email: 'البريد', slack: 'Slack', digest: 'الملخص اليومي' };
export const TIER_THE = { critical: 'الحرج', important: 'المهم', info: 'المعلوماتي', log: 'السجل' };
export const PRESET_HINT = { quiet: 'المعلوماتي لا يصل', balanced: 'المعلوماتي في الملخص اليومي', all: 'المهم بالبريد، والمعلوماتي فورًا' };
export const hourAr = (h) => `${String(h).padStart(2, '0')}:00`;
export const pendingAr = (n) => countAr(n, 'تعديل واحد ينتظر الحفظ', 'تعديلان ينتظران الحفظ', 'تعديلات تنتظر الحفظ', 'تعديلًا ينتظر الحفظ');
export const eventsAr = (n) => countAr(n, 'حدث واحد', 'حدثان', 'أحداث', 'حدثًا');
const mailsAr = (n) => countAr(n, 'رسالة واحدة', 'رسالتان', 'رسائل', 'رسالة');
export const daysAr = (days) => (days > 0 ? `آخر ${countAr(days, 'يوم', 'يومين', 'أيام', 'يومًا')}` : 'آخر الأيام');
/** ما كُتب للمشارك بلا بريد في المدة */
export const writtenAr = (n) => (n > 0 ? `كُتب ${countAr(n, 'مرة', 'مرتين', 'مرات', 'مرة')} بلا بريد` : '');

// المسودة كما تُحفظ: الإعداد الجاهز، والصفوف المخالفة له وحدها، وساعة الملخص
export const draftValue = (d) => ({ preset: d.preset, rows: compactRows(d.preset, d.rows), digest_hour: d.digest_hour });

// حال Slack المفترضة للمعاينة من صحة القنوات: يعمل إن ضُبط بوته أو الرابط، وإلا غير مضبوط. وما لم تصل حاله يُفترض عاملًا
export const previewState = (h) => (h?.slack || h?.alerts ? (h.slack?.configured || h.alerts?.webhook ? 'ok' : 'unconfigured') : 'ok');

/** بصمة قيم محفوظة: القاعدة تعيد المفاتيح بترتيب آخر، وهي القيم نفسها */
export const stable = (v) => JSON.stringify(v, (_, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));

const on = (want) => CHANNELS.filter((c) => want[c]);
const listAr = (names) => names.join(' و');
export const channelsAr = (want) => listAr(on(want).map((c) => CHANNEL_THE[c])) || 'السجل وحده';

/** صفوف كل قسم بمسودتها: ما تغير عن المحفوظ (was)، ومجموع كل قناة */
export function ruleGroups(saved, draft) {
  const before = Object.fromEntries(matrixOf(saved).map((e) => [e.key, e.want]));
  const rows = matrixOf(draft).map((e) => {
    const changed = CHANNELS.some((c) => e.want[c] !== before[e.key][c]);
    // تبديل الإعداد الجاهز يحرك عشرات الأحداث معًا، وهو تعديل واحد: لا يُعد منها إلا ما عُدّل صفه
    const edited = changed && (e.custom || saved.preset === draft.preset);
    return { ...e, edited, was: edited ? before[e.key] : null };
  });
  return Object.entries(CATEGORIES).map(([key, label]) => {
    const list = rows.filter((e) => e.category === key);
    return { key, label, rows: list, custom: list.filter((e) => e.custom).length, sum: Object.fromEntries(CHANNELS.map((c) => [c, list.filter((e) => e.want[c]).length])) };
  }).filter((g) => g.rows.length);
}

function rowLine(e) {
  const plus = CHANNELS.filter((c) => e.want[c] && !e.was[c]);
  const minus = CHANNELS.filter((c) => !e.want[c] && e.was[c]);
  if (!on(e.want).length) return `«${e.label}» في السجل وحده`;
  if (plus.length && !minus.length) return `يُضاف ${listAr(plus.map((c) => CHANNEL_THE[c]))} إلى «${e.label}»`;
  if (minus.length && !plus.length) return `يُرفع ${listAr(minus.map((c) => CHANNEL_THE[c]))} عن «${e.label}»`;
  return `«${e.label}» في ${channelsAr(e.want)} بدل ${channelsAr(e.was)}`;
}

/** كل تعديل غير محفوظ في قواعد الإدارة بجملته */
export function ruleEdits(saved, draft) {
  const out = [];
  if (saved.preset !== draft.preset) out.push(`الإعداد «${PRESETS[draft.preset].label}» بدل «${PRESETS[saved.preset].label}»`);
  if (saved.digest_hour !== draft.digest_hour) out.push(`الملخص اليومي ${hourAr(draft.digest_hour)} بدل ${hourAr(saved.digest_hour)}`);
  for (const g of ruleGroups(saved, draft)) for (const e of g.rows) if (e.edited) out.push(rowLine(e));
  return out;
}
export const editsLine = (edits) => (edits.length > 1 ? `${edits[0]}، ومعه ${countAr(edits.length - 1, 'تعديل آخر', 'تعديلان آخران', 'تعديلات أخرى', 'تعديلًا آخر')}` : edits[0] || '');

/**
 * رسم الإدارة: من كل درجة إلى قنواتها كما يقررها route لأحداثها، والعدد من impactOf على أحداث المدة.
 * most: القناة لنصف أحداث الدرجة فأكثر. mark: new يضيفها تعديل لم يُحفظ، وless يرفع بعض أحداثها، وgone يرفعها كلها.
 */
export function flowOf({ counts, partial = false, saved, draft, state = 'ok', days }) {
  const all = matrixOf(draft);
  const tiers = TIERS.filter((t) => all.some((e) => e.tier === t));
  const lines = [];
  for (const tier of tiers) {
    const events = all.filter((e) => e.tier === tier);
    for (const channel of CHANNELS) {
      const was = events.map((e) => route(e.key, saved, state)[channel]);
      const now = events.map((e) => route(e.key, draft, state)[channel]);
      const [w, n] = [was.filter(Boolean).length, now.filter(Boolean).length];
      if (!w && !n) continue;
      const added = now.some((x, i) => x && !was[i]);
      lines.push({ tier, channel, most: Math.max(w, n) * 2 >= events.length, solid: w > 0 && n > 0, mark: added ? 'new' : w && !n ? 'gone' : n < w ? 'less' : null });
    }
  }
  const total = counts && typeof counts === 'object' ? Object.values(counts).reduce((n, x) => n + (Number(x) || 0), 0) : null;
  // مصدر تعذرت قراءته ولا عدد من غيره: غير معروف لا صفر
  const known = total != null && (total > 0 || !partial);
  return { tiers, lines, now: known ? impactOf(counts, draft, state, days || 7) : null, was: known ? impactOf(counts, saved, state, days || 7) : null,
    total: known ? total : null };
}
export const FLOW_UNIT = {
  email: (n) => countAr(n, 'رسالة بريد', 'رسائل بريد', 'رسائل بريد', 'رسالة بريد').replace(/^\d+ /, ''),
  slack: (n) => countAr(n, 'سطر في Slack', 'أسطر في Slack', 'أسطر في Slack', 'سطرًا في Slack').replace(/^\d+ /, ''),
  digest: () => 'في الملخص اليومي',
};
/** بديل الرسم المسموع: قنوات كل درجة، ثم الأعداد وما كانت عليه */
export function flowText(f) {
  const ways = f.tiers.map((t) => `${TIER_THE[t]}: ${listAr(f.lines.filter((l) => l.tier === t && l.mark !== 'gone').map((l) => CHANNEL_THE[l.channel])) || 'السجل وحده'}`).join('. ');
  if (!f.now) return `${ways}.`;
  const nums = CHANNELS.map((c) => `${CHANNEL_THE[c]} ${f.now[c]}${f.now[c] !== f.was[c] ? ` بدل ${f.was[c]}` : ''}`).join('، ');
  return `${ways}. ${nums}.`;
}
/** سطر تحت الرسم: مداه، وما وصل فعلًا، وما نقص منه */
export function flowCap(d, f, state) {
  const slack = state === 'ok' ? '' : '. Slack غير مضبوط، فالمهم يتحول إلى البريد';
  if (!f.now) return `لم تصل أعداد الأحداث، فلا يُقدَّر ما يصلك${slack}`;
  const real = d.alert_mail_week == null ? '' : d.alert_mail_week > 0 ? `، ووصلت فعلًا ${mailsAr(d.alert_mail_week)}` : '، ولم تصل فعلًا أي رسالة';
  return `${f.total ? `تقدير ل${daysAr(d.days)}` : `لا أحداث في ${daysAr(d.days)}`}${f.total || d.alert_mail_week ? real : ''}${slack}`;
}

/** تنبيهات المشارك بحسب قناتها: البريد أولًا ثم المنصة ثم الموقوف، وما تغير عن المحفوظ */
export function alertSplit(saved, draft) {
  const rows = ALERTS.map((a) => { const now = alertChannel(a.key, draft); return { key: a.key, now, edited: now !== alertChannel(a.key, saved) }; });
  const by = (c) => rows.filter((r) => r.now === c);
  return { ticks: [...by('email'), ...by('platform'), ...by('off')], email: by('email').length, platform: by('platform').length, off: by('off').length, edits: rows.filter((r) => r.edited).length,
    was: ALERTS.filter((a) => alertChannel(a.key, saved) === 'email').length };
}
export const alertsSay = (s) => (s.email ? `${s.email === 1 ? 'واحد' : s.email === 2 ? 'اثنان' : s.email} من ${s.ticks.length} تنبيهًا ${s.email > 2 ? 'تصل' : s.email === 2 ? 'يصلان' : 'يصل'} بالبريد` : 'لا تنبيه يصل بالبريد');
const someAr = (n, one, two, few) => (n === 1 ? one : n === 2 ? two : `${n}${few}`);
export const alertsSub = (s) => (s.off ? `${someAr(s.platform, 'واحد', 'اثنان', '')} في المنصة وحدها، و${someAr(s.off, 'واحد موقوف', 'اثنان موقوفان', ' موقوفة')}` : 'والباقي يراه المشارك في المنصة');

/** أربع وعشرون ساعة: أي منها هادئة، وأيها يتغير بالتعديل. null حين لم تصل الساعات */
export function quietDay(saved, draft) {
  const ok = (v) => Number.isInteger(v?.quiet_from) && Number.isInteger(v?.quiet_to);
  if (!ok(draft)) return null;
  return Array.from({ length: 24 }, (_, h) => {
    const quiet = inQuiet(h, draft.quiet_from, draft.quiet_to);
    return { h, quiet, edited: ok(saved) && quiet !== inQuiet(h, saved.quiet_from, saved.quiet_to) };
  });
}
export const queueSay = (v) => (v.enabled ? 'البريد المجمّع يعمل لكل الخبراء'
  : v.experts.length ? `تجربة البريد المجمّع تعمل ل${countAr(v.experts.length, 'خبير واحد', 'خبيرين', 'خبراء', 'خبيرًا').replace(/^(?=\d)/, 'ـ')}` : 'البريد المجمّع مطفأ للجميع');
export const heldAr = (n) => (n > 0 ? countAr(n, 'عنصر واحد ينتظر الرسالة القادمة', 'عنصران ينتظران الرسالة القادمة', 'عناصر تنتظر الرسالة القادمة', 'عنصرًا ينتظر الرسالة القادمة') : 'لا شيء ينتظر الإرسال الآن');
