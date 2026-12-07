// @vitest-environment node
// T-26: في اختبارات المتصفح لا يُقرأ ما ترسمه الصفحة قراءة لا تنتظر ثم يُوكَّد عليه:
// expect(await loc.count()) أو expect(page.url()) يقرآن لحظة واحدة، فيفشلان إن سبقا الرسم (ثلاثة تعثرات في 2026-12-06).
// البديل: توكيد ينتظر (toHaveCount، toHaveURL، toHaveText...) أو expect.poll.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const dir = join(__dirname, '../../e2e');
const READ = /\.(allTextContents|textContent|innerText|count|getAttribute|inputValue|isVisible|isChecked)\(|page\.url\(\)|page\.evaluate\(/;

export function nonWaitingReads(src) {
  const out = [];
  src.split('\n').forEach((l, i) => {
    const m = /^\s*expect\((.*)$/.exec(l);
    if (!m || !READ.test(l)) return;
    const head = m[1];
    if (!/^(\(?await |page\.url\(\)|[\w.]+\(await )/.test(head)) return;
    // توكيد برسالة مخصصة (expect(v, msg)) قراءة لقيمة محسوبة سلفًا، لا يمسه الفحص
    let depth = 1, j = 0, comma = false;
    for (; j < head.length && depth; j++) { const c = head[j]; if ('([{'.includes(c)) depth++; else if (')]}'.includes(c)) depth--; else if (c === ',' && depth === 1) comma = true; }
    if (!comma) out.push(i + 1);
  });
  return out;
}

describe('T-26: اختبارات المتصفح تقرأ بانتظار', () => {
  it('الفاحص يلتقط القراءة التي لا تنتظر ويترك المنتظرة', () => {
    expect(nonWaitingReads("  expect(await rows.count()).toBe(3);\n  expect(page.url()).toContain('x');\n  expect(DASH.test(await b.innerText())).toBe(false);")).toEqual([1, 2, 3]);
    expect(nonWaitingReads("  await expect.poll(async () => await rows.count()).toBe(3);\n  await expect(rows).toHaveCount(3);\n  expect(r.height, await b.innerText()).toBeGreaterThan(1);")).toEqual([]);
  });
  it('لا قراءة لا تنتظر في e2e', () => {
    const bad = readdirSync(dir).filter((f) => f.endsWith('.spec.js')).flatMap((f) => nonWaitingReads(readFileSync(join(dir, f), 'utf8')).map((n) => `${f}:${n}`));
    expect(bad).toEqual([]);
  });
});
