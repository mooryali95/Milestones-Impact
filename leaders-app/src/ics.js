// دعوة تقويم (.ics) لجلسة قادمة: تعمل مع Google وOutlook وتقويم Apple،
// وفيها تذكيران (قبل يوم وقبل ساعة) فلا يحتاج المشارك تذكيرًا منفصلًا.
const stamp = (d) => new Date(d).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
// النصوص تُهرَّب وفق RFC 5545، والسطور الطويلة تُطوى عند 75 بايتًا
const text = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
function fold(line) {
  const bytes = new TextEncoder().encode(line);
  if (bytes.length <= 75) return line;
  const out = [];
  let cur = '';
  for (const ch of line) {
    if (new TextEncoder().encode(cur + ch).length > (out.length ? 74 : 75)) { out.push(cur); cur = ch; } else cur += ch;
  }
  out.push(cur);
  return out.join('\r\n ');
}

// جلسة بلا موعد بعد (J1) لا ملف تقويم لها: نص فارغ، وdownloadIcs لا ينزّل شيئًا
// sequence: رقم تسلسل أعلى مما نُزّل قبله، فيحدّث التقويم الموعد المنقول بدل أن يضيف ثانيًا (المرحلة د).
// cancelled: ملف إلغاء (METHOD:CANCEL وSTATUS:CANCELLED) بالمعرّف نفسه، فيُزال اليوم الملغى من التقويم
export function icsFor({ uid, title, start, end, location, url, description, sequence, cancelled = false }) {
  if (!start || Number.isNaN(new Date(start).getTime())) return '';
  const seq = sequence != null ? Math.max(0, Math.floor(Number(sequence) || 0)) : cancelled ? Math.floor(Date.now() / 1000) : null;
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Milestone Impact//Leaders//AR', 'CALSCALE:GREGORIAN', `METHOD:${cancelled ? 'CANCEL' : 'PUBLISH'}`,
    'BEGIN:VEVENT',
    `UID:${uid}@leaders.sunkvalue.com`,
    `DTSTAMP:${stamp(Date.now())}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(end || new Date(new Date(start).getTime() + 36e5))}`,
    seq != null ? `SEQUENCE:${seq}` : null,
    cancelled ? 'STATUS:CANCELLED' : null,
    `SUMMARY:${text(title)}`,
    location ? `LOCATION:${text(location)}` : null,
    url ? `URL:${url}` : null,
    `DESCRIPTION:${text(description || '')}`,
    ...(cancelled ? [] : ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${text(title)}`, 'TRIGGER:-P1D', 'END:VALARM',
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${text(title)}`, 'TRIGGER:-PT1H', 'END:VALARM']),
    'END:VEVENT', 'END:VCALENDAR',
  ].filter(Boolean);
  return lines.map(fold).join('\r\n') + '\r\n';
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
