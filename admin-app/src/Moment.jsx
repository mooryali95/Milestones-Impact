// لحظة حدث وقع بتوقيت المشاهد (localMoment)، وتلميح بتوقيت الرياض إن اختلفت منطقته
import React from 'react';
import { localMoment } from './dates.js';

export default function Moment({ at }) {
  const m = localMoment(at);
  if (!m) return null;
  return <time dateTime={m.iso} title={m.riyadh || undefined} aria-label={m.riyadh ? `${m.text} (${m.riyadh})` : undefined}>{m.text}</time>;
}

const TOKEN = '\u0000moment\u0000';
/**
 * يبني سطرًا نصيًّا من دالة تأخذ مُنسِّق تاريخ (itemWhoLine وstageWhoLine) ويضع مكان التاريخ <Moment>.
 * @param {(fmt: (d: string) => string) => string|null} build
 */
export function withMoment(build) {
  let at = null;
  const line = build((d) => { at = d; return TOKEN; });
  if (!line) return null;
  const [a, b] = line.split(TOKEN);
  return b === undefined ? line : <>{a}<Moment at={at} />{b}</>;
}
