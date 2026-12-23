import { ICS_DOMAIN, ICS_PRODID, icsFile, icsStamp, icsText } from '../../supabase/functions/_shared/ics.js';
import { SITES } from '../../supabase/functions/_shared/sites.js';
import { ADD_TO_CALENDAR_AR, ICS_REMOTE_AR, icsDescriptionAr, riyadhDay } from '../../supabase/functions/leaders-api/labels.js';

export { ADD_TO_CALENDAR_AR };
export const ICS_ROUTE = `${SITES.leaders}/`;
// اسم ملف التقويم الواحد للشاشتين: «برنامج القادة - <الجلسة> - YYYY-MM-DD.ics» بتاريخ الجلسة بتوقيت الرياض
// لاتيني عمدًا: Chromium يُسقط الاسم غير اللاتيني في a[download]
export const icsFileName = (_title, start) => `${['milestone-impact-session', start ? riyadhDay(start) : null].filter(Boolean).join('_')}.ics`;
// جلسة الرحلة إلى حدث التقويم المشترك: الموقع «عن بعد» للجلسة الإلكترونية، والوصف باسم البرنامج ورابط الرحلة
export const sessionEvent = (x) => ({ uid: x.id, title: x.title, start: x.starts_at, end: x.ends_at, location: x.mode === 'online' ? ICS_REMOTE_AR : x.location, url: ICS_ROUTE, sequence: x.sequence, description: icsDescriptionAr(ICS_ROUTE) });

// دعوة تقويم (.ics) لجلسة قادمة: تعمل مع Google وOutlook وتقويم Apple،
// وفيها تذكيران (قبل يوم وقبل ساعة) فلا يحتاج المشارك تذكيرًا منفصلًا.
// الكتابة نفسها (التهريب والطي والمعرّف) من المصدر الواحد _shared/ics.js

// جلسة بلا موعد بعد (J1) لا ملف تقويم لها: نص فارغ، وdownloadIcs لا ينزّل شيئًا
// sequence: رقم تسلسل أعلى مما نُزّل قبله، فيحدّث التقويم الموعد المنقول بدل أن يضيف ثانيًا (المرحلة د).
// cancelled: ملف إلغاء (METHOD:CANCEL وSTATUS:CANCELLED) بالمعرّف نفسه، فيُزال اليوم الملغى من التقويم
export function icsFor({ uid, title, start, end, location, url, description, sequence, cancelled = false }) {
  if (!start || Number.isNaN(new Date(start).getTime())) return '';
  const seq = sequence != null ? Math.max(0, Math.floor(Number(sequence) || 0)) : cancelled ? Math.floor(Date.now() / 1000) : null;
  return icsFile([
    'BEGIN:VCALENDAR', 'VERSION:2.0', `PRODID:${ICS_PRODID}`, 'CALSCALE:GREGORIAN', `METHOD:${cancelled ? 'CANCEL' : 'PUBLISH'}`,
    'BEGIN:VEVENT',
    `UID:${uid}@${ICS_DOMAIN}`,
    `DTSTAMP:${icsStamp(Date.now())}`,
    `DTSTART:${icsStamp(start)}`,
    `DTEND:${icsStamp(end || new Date(start).getTime() + 36e5)}`,
    seq != null && `SEQUENCE:${seq}`,
    cancelled && 'STATUS:CANCELLED',
    `SUMMARY:${icsText(title)}`,
    location && `LOCATION:${icsText(location)}`,
    url && `URL:${url}`,
    `DESCRIPTION:${icsText(description)}`,
    ...(cancelled ? [] : ['-P1D', '-PT1H'].flatMap((at) => ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsText(title)}`, `TRIGGER:${at}`, 'END:VALARM'])),
    'END:VEVENT', 'END:VCALENDAR',
  ]);
}

export function downloadIcs(ev, name = 'session.ics') {
  const text = icsFor(ev);
  if (!text) return false;
  const blob = new Blob([text], { type: 'text/calendar;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  return true;
}
