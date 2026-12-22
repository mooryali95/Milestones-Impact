// أيام العمل (الأحد إلى الخميس بتوقيت الرياض): مصدر واحد لمهل البطاقات (capstone.js) والرعاية (inbox.js)، بلا اعتماد على غيره
const WEEKEND = new Set([5, 6]);
/** أيام العمل الكاملة المنقضية من لحظة إلى أخرى (بتوقيت الرياض)، بلا الجمعة والسبت @param {string | number} from @param {number} [now] */
export function workingDaysSince(from, now = Date.now()) {
  const t0 = typeof from === 'number' ? from : Date.parse(String(from || ''));
  if (!Number.isFinite(t0) || now <= t0) return 0;
  const KSA = 3 * 36e5, day = (t) => Math.floor((t + KSA) / 864e5);
  let n = 0;
  for (let d = day(t0) + 1; d <= day(now); d++) if (!WEEKEND.has((d + 4) % 7)) n++;
  return n;
}
