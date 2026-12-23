// ════════════════════════════════════════════════════════════════
// رابط التقويم (الاشتراك): أحداث المنصة ملفَّ تقويم يقرؤه Google وApple وOutlook ويحدّثه بنفسه
// ════════════════════════════════════════════════════════════════
// دوال نقية: من صفوف الدفعات والجلسات والإعداد إلى نص iCalendar. القراءة والرمز في calendar-feed.ts.
// المحتوى يُخزَّن عند مزود التقويم، فلا يدخله اسم شخص ولا بريد ولا رابط اجتماع: العنوان والموعد والمكان والدفعة وحدها.
// الجلسة الملغاة والمحذوفة تغيب من الملف، فتغيب من التقويم في تحديثه التالي (الاشتراك يستبدل ما قبله كله).
import { ICS_DOMAIN, ICS_PRODID, icsDay, icsFile, icsStamp, icsText } from '../_shared/ics.js';
import { SITES } from '../_shared/sites.js';
import { hijriAr, hijriBreaks, hijriMonths } from './blackout.js';
import { ICS_REMOTE_AR, riyadhDay } from './labels.js';
import { isSprint } from './sprint.js';
import { sprintOpens } from './stage-windows.js';

export const FEED_NAME_AR = 'برنامج القادة';
export const FEED_PAST_DAYS = 90;
export const FEED_AHEAD_DAYS = 400;
const DAY = 864e5;
/** @param {string} iso @param {number} n */
const addDays = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const LINK = Object.freeze({ sessions: `${SITES.admin}/#/leaders/activities`, settings: `${SITES.admin}/#/leaders/settings`, cohort: (/** @type {string} */ id) => `${SITES.admin}/#/leaders/programs/${id}` });

/** @typedef {{ uid: string, title: string, start?: string, end?: string, from?: string, to?: string, location?: string | null, note?: string | null, url?: string | null }} FeedEvent
 * start وend لحدث بساعته، وfrom وto (شاملان) لحدث يوم كامل */
/** @typedef {{ id: string, name: string, starts_on: string | null, ends_on: string | null, stages: any[], requirements: any[], windows: Record<string, { from?: string | null, to?: string | null }>, cohort: any }} FeedCohort */

// رابط اجتماع كُتب في خانة المكان أو العنوان (يوم حضوري يُبث أيضًا) لا يخرج إلى مزود التقويم
const noLinks = (/** @type {unknown} */ s) => String(s || '').replace(/(?:https?:\/\/|www\.)\S+/gi, '').replace(/\s+/g, ' ').trim();
/** @param {string} s بصمة قصيرة تميّز فترتين بالتاريخين نفسيهما */
const tag = (s) => { let h = 0; for (const ch of s) h = (h * 31 + (ch.codePointAt(0) || 0)) >>> 0; return h.toString(36); };
/** @param {any} s @param {string} place */
const sessionEvent = (s, place) => ({
  uid: s.id, title: `${noLinks(s.title_ar)} · ${place}`, start: s.starts_at, end: s.ends_at || new Date(Date.parse(s.starts_at) + 36e5).toISOString(),
  location: s.mode === 'online' ? ICS_REMOTE_AR : noLinks(s.location_ar), url: LINK.sessions,
});

/** بداية الدفعة ونهايتها، وأول كل سبرنت وآخره، ويوم الختام ما لم تكن له جلسة مؤرخة تغني عنه
 * @param {FeedCohort} c @param {Set<string>} datedReqs متطلبات لها جلسة مؤرخة في هذه الدفعة @returns {FeedEvent[]} */
function cohortEvents(c, datedReqs) {
  const url = LINK.cohort(c.id);
  /** @type {FeedEvent[]} */
  const out = [];
  const day = (/** @type {string} */ key, /** @type {string} */ title, /** @type {string | null | undefined} */ on, /** @type {string | null | undefined} */ last = on) => { if (on) out.push({ uid: `${key}-${c.id}`, title: `${title} · ${c.name}`, from: on, to: last || on, url }); };
  day('cohort-start', 'بداية الدفعة', c.starts_on);
  day('cohort-end', 'نهاية الدفعة', c.ends_on);
  const opens = sprintOpens(c.stages, c.cohort);
  for (const s of c.stages.filter((x) => opens[x.key])) {
    const w = c.windows[s.key] || {};
    if (isSprint(s)) {
      day(`sprint-start-${s.key}`, `بداية «${s.title_ar}»`, w.from);
      day(`sprint-end-${s.key}`, `نهاية «${s.title_ar}»`, w.to);
    } else if (!c.requirements.some((r) => r.stage_key === s.key && datedReqs.has(r.id))) day(`closing-${s.key}`, s.title_ar, w.from, w.to);
  }
  return out;
}

/** الأحداث كلها مرتبة بتاريخها، ولا يتكرر معرّف
 * @param {{ cohorts: FeedCohort[], names: Record<string, string>, sessions: any[], groups: any[], blackout: { title: string, from: string, to: string }[], today: string }} w
 * @returns {FeedEvent[]} */
export function feedEvents({ cohorts, names, sessions, groups, blackout, today }) {
  const from = addDays(today, -FEED_PAST_DAYS), to = addDays(today, FEED_AHEAD_DAYS);
  const live = sessions.filter((s) => s.active !== false && s.starts_at);
  const place = (/** @type {any} */ s) => (s.cohort_id ? names[s.cohort_id] || FEED_NAME_AR : 'كل الدفعات');
  const own = blackout.filter((r) => r.to >= from);
  // رمضان والعيدان من أم القرى ما لم يحفظها المدير باسمها وبمدتها (بفرق يومين لإعلان الرؤية)، فلا تظهر الفترة مرتين.
  // وفترة تغطي بعضها وحده («العشر الأواخر من رمضان») تظهر معها
  const breaks = hijriBreaks(from, to).filter((b) => !own.some((r) => r.from <= addDays(b.from, 2) && r.to >= addDays(b.to, -2) && r.title.includes(b.title.replace(/ \d+$/, ''))));
  /** @type {FeedEvent[]} */
  const all = [
    ...live.map((s) => sessionEvent(s, place(s))),
    ...groups.filter((g) => g.status === 'scheduled' && g.starts_at).map((g) => sessionEvent(g, place(g))),
    ...cohorts.flatMap((c) => cohortEvents(c, new Set(live.filter((s) => !s.cohort_id || s.cohort_id === c.id).map((s) => s.requirement_id)))),
    ...own.map((r) => ({ uid: `blackout-${r.from}-${r.to}-${tag(r.title)}`, title: `${r.title} · أيام محجوبة`, from: r.from, to: r.to, url: LINK.settings })),
    ...breaks.map((r) => ({ uid: `hijri-${r.from}`, title: r.title, from: r.from, to: r.to, note: 'بتقويم أم القرى، والإعلان الرسمي قد يقدّم يومًا أو يؤخره' })),
    ...hijriMonths(from, to).filter((m) => !/^(رمضان|شوال) /.test(m.title)).map((m) => ({ uid: `month-${m.date}`, title: `أول ${m.title}`, from: m.date, to: m.date })),
  ];
  const seen = new Set();
  const lastDay = (/** @type {FeedEvent} */ e) => e.to || riyadhDay(/** @type {string} */ (e.end));
  return all.filter((e) => lastDay(e) >= from && !seen.has(e.uid) && seen.add(e.uid))
    .sort((a, b) => (a.from || riyadhDay(/** @type {string} */ (a.start))).localeCompare(b.from || riyadhDay(/** @type {string} */ (b.start))) || a.uid.localeCompare(b.uid));
}

// ── تقويم المشارك ──
// رحلته هو: بداية كل سبرنت ونهايته، ويوم الختام، وجلساته، وموعد مراجعته مع مديره. عدد سبرنتاته يدل على مستواه، ومن يفتح له
// تقويمه في العمل يراه، فما لا يتلقاه الجميع يُكتب بعنوان عام بلا اسم السبرنت ولا الجلسة
export const MY_FEED_AR = Object.freeze({
  start: 'المبادرة: بداية مرحلة', end: 'المبادرة: نهاية مرحلة', session: 'المبادرة: جلسة', coaching: 'جلسة توجيه', review: 'مراجعة التطبيق مع المدير',
});
/** @param {{ stages: any[], opens: Record<string, string>, windows: Record<string, { from?: string | null, to?: string | null }>, shared: Set<string>, ext: Record<string, string>,
 *   sessions: { id: string, stage_key: string, title: string, starts_at: string, ends_at?: string | null, mode?: string, location?: string | null }[],
 *   coaching: { id: string, starts_at: string, ends_at?: string | null, mode?: string, location?: string | null }[], review: string | null, today: string }} w
 * @returns {FeedEvent[]} */
export function myEvents({ stages, opens, windows, shared, ext, sessions, coaching, review, today }) {
  const from = addDays(today, -FEED_PAST_DAYS), url = `${SITES.leaders}/`;
  /** @type {FeedEvent[]} */
  const out = [];
  const day = (/** @type {string} */ uid, /** @type {string} */ title, /** @type {string | null | undefined} */ on, /** @type {string | null | undefined} */ last = on) => { if (on) out.push({ uid, title, from: on, to: last || on, url }); };
  for (const s of stages.filter((x) => opens[x.key])) {
    const w = windows[s.key] || {}, open = shared.has(s.key);
    const to = ext[s.key] && (!w.to || ext[s.key] > w.to) ? ext[s.key] : w.to;
    if (isSprint(s)) {
      day(`sprint-start-${s.key}`, open ? `بداية «${s.title_ar}»` : MY_FEED_AR.start, w.from);
      day(`sprint-end-${s.key}`, open ? `نهاية «${s.title_ar}»` : MY_FEED_AR.end, to);
    } else if (!sessions.some((x) => x.stage_key === s.key)) day(`closing-${s.key}`, s.title_ar, w.from, w.to);
  }
  const timed = (/** @type {any} */ x, /** @type {string} */ title) => out.push({
    uid: x.id, title, start: x.starts_at, end: x.ends_at || new Date(Date.parse(x.starts_at) + 36e5).toISOString(), location: x.mode === 'online' ? ICS_REMOTE_AR : noLinks(x.location) || null, url,
  });
  for (const x of sessions) timed(x, shared.has(x.stage_key) ? noLinks(x.title) : MY_FEED_AR.session);
  for (const x of coaching) timed(x, MY_FEED_AR.coaching);
  day('manager-review', MY_FEED_AR.review, review);
  return out.filter((e) => (e.to || riyadhDay(/** @type {string} */ (e.end))) >= from)
    .sort((a, b) => (a.from || riyadhDay(/** @type {string} */ (a.start))).localeCompare(b.from || riyadhDay(/** @type {string} */ (b.start))) || a.uid.localeCompare(b.uid));
}

/** نص الملف. stamp لحظة إصداره (DTSTAMP)، وتُمرَّر ثابتة لحساب البصمة فلا يتغير الملف بلا تغيّر في محتواه
 * @param {FeedEvent[]} events @param {number} stamp */
export function feedText(events, stamp) {
  return icsFile([
    'BEGIN:VCALENDAR', 'VERSION:2.0', `PRODID:${ICS_PRODID}`, 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    // الاسم والتوقيت ومدة التحديث بصيغتي RFC 7986 وما يقرؤه Outlook وApple وGoogle
    `NAME:${FEED_NAME_AR}`, `X-WR-CALNAME:${FEED_NAME_AR}`, 'X-WR-TIMEZONE:Asia/Riyadh',
    'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H',
    ...events.flatMap((e) => {
      const first = e.from || riyadhDay(/** @type {string} */ (e.start));
      const last = e.from ? e.to || e.from : first;
      const hijri = last === first ? hijriAr(first) : `${hijriAr(first)} إلى ${hijriAr(last)}`;
      return [
        'BEGIN:VEVENT', `UID:${icsText(e.uid)}@${ICS_DOMAIN}`, `DTSTAMP:${icsStamp(stamp)}`,
        // نهاية اليوم الكامل غير شاملة (RFC 5545، 3.6.1)
        ...(e.from ? [`DTSTART;VALUE=DATE:${icsDay(first)}`, `DTEND;VALUE=DATE:${icsDay(addDays(last, 1))}`, 'TRANSP:TRANSPARENT']
          : [`DTSTART:${icsStamp(/** @type {string} */ (e.start))}`, `DTEND:${icsStamp(/** @type {string} */ (e.end))}`]),
        `SUMMARY:${icsText(e.title)}`, e.location && `LOCATION:${icsText(e.location)}`,
        `DESCRIPTION:${icsText([hijri, e.note, e.url && `افتحه في المنصة: ${e.url}`].filter(Boolean).join('\n'))}`,
        e.url && `URL:${e.url}`, 'END:VEVENT',
      ];
    }),
    'END:VCALENDAR',
  ]);
}

/** روابط الإضافة بنقرة لكل تقويم @param {string} url عنوان https @returns {{ webcal: string, google: string, outlook: string, office: string }} */
export function subscribeLinks(url) {
  const webcal = url.replace(/^https?:/, 'webcal:');
  const web = `url=${encodeURIComponent(url)}&name=${encodeURIComponent(FEED_NAME_AR)}`;
  return {
    webcal, google: `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcal)}`,
    outlook: `https://outlook.live.com/calendar/0/addfromweb?${web}`, office: `https://outlook.office.com/calendar/0/addfromweb?${web}`,
  };
}
