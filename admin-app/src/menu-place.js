// موضع القائمة المنسدلة داخل الشاشة: إزاحة أفقية (بكسل) تعيد صندوقها داخل حدود العرض بهامش، أو 0 إن كان داخلها. منطق خالص
/** @param {{ left: number, right: number, width?: number }} rect @param {number} vw @param {number} [margin] */
export function menuShift(rect, vw, margin = 8) {
  if (!rect || !Number.isFinite(vw)) return 0;
  const width = rect.width ?? rect.right - rect.left;
  if (width >= vw - 2 * margin) return Math.round(margin - rect.left);
  if (rect.left < margin) return Math.round(margin - rect.left);
  if (rect.right > vw - margin) return Math.round(vw - margin - rect.right);
  return 0;
}
