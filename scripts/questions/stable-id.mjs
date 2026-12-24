// معرّف الفقرة الثابت من الأداة والرمز، كما في build-v5.mjs (ذاك يكتب ملفاته عند استيراده، فلا يُستورد منه)
import { createHash } from 'node:crypto';

export function stableId(instrument, code) {
  const h = createHash('sha1').update(`milestone-impact/leaders/${instrument}/${code}`).digest('hex');
  const v = ((parseInt(h[16], 16) & 0x3) | 0x8).toString(16);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${v}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}
