// حضور ينتظر تسجيل فريق البرنامج: ما يُقال لمن أنجز ما عليه ولا خطوة بيده (attendanceHold في journey-map.js). دوال صرفة
// لا يُقال إلا ما يعرفه النظام: يوم مضى بلا تسجيل، أو يوم بلا موعد، أو يوم لم يُضف بعد
import { countedSessions } from '../../supabase/functions/leaders-api/optional.js';

/** @param {any} hold @param {string} firstName */
export const holdTitleAr = (hold, firstName) => `${firstName}، ${hold.kind === 'unrecorded' ? 'بقي تسجيل حضورك' : 'بقي يوم تدريب يُحدد موعده'}`;

/** السطر تحت العنوان: ما أنجزه، ومن بيده الباقي، وما يُفتح بعده @param {any} hold @param {any[]} journey */
export function holdSayAr(hold, journey) {
  const at = (journey || []).findIndex((s) => s.key === hold.stage.key);
  const more = (journey || []).slice(at + 1).some((s) => s.status === 'locked' && s.lane !== 'service' && s.lane !== 'track');
  const then = hold.waits ? '، ثم يُفتح ما بعده.' : hold.only && more ? '، ثم تُفتح مرحلتك التالية.' : '.';
  return [
    hold.clear ? `أنجزت ما عليك في «${hold.stage.title_ar}».` : '',
    hold.kind === 'unrecorded' ? `يسجّل فريق البرنامج حضورك${then}` : `يحدد فريق البرنامج موعده ويظهر هنا${then}`,
  ].filter(Boolean).join(' ');
}

/** أيامه كلها بترتيبها، ولكل يوم حاله @param {any} hold */
export const holdDays = (hold) => {
  const left = new Set(hold.days.map((d) => d.id));
  return countedSessions(hold.item.activity?.sessions).filter((s) => s.attended || left.has(s.id))
    .sort((a, b) => String(a.starts_at || '9').localeCompare(String(b.starts_at || '9')))
    .map((s) => ({ id: s.id, title: s.title, at: s.undated ? null : s.starts_at || null, state: s.attended ? 'حضرت' : hold.kind === 'undated' ? 'يُحدد موعده لاحقًا' : 'لم يُسجَّل حضورك بعد', done: !!s.attended }));
};

export const ASK_AR = Object.freeze({ present: 'حضرتُ، راجعوا التسجيل', missed: 'فاتني يوم، ما البديل؟', other: 'حضرتُ يومًا ولم يُسجَّل' });
/** ما وصل فريق البرنامج منه @param {{ kind: string, at: string }} asked @param {(iso: string) => string} day */
export const askedAr = (asked, day) => (asked.kind === 'missed'
  ? `وصل سؤالك إلى فريق البرنامج ${day(asked.at)}. يحدد لك الفريق البديل، ويظهر هنا.`
  : `وصل طلبك إلى فريق البرنامج ${day(asked.at)}. يراجع الفريق سجل الحضور، وتُفتح خطوتك هنا حين يُسجَّل.`);
