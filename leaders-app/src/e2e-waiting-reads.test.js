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

// نمطان خطران آخران (T-26، تتمة):
// (أ) شرط على قراءة لحظية: if (await X.count()) أو if (await X.isVisible()) بلا انتظار سابق لـX في الاختبار نفسه
//     (await X.waitFor أو await expect(...X...)): إن سبق الشرطُ الرسمَ تخطى الاختبار فرعه بصمت.
// (ب) expect(arr.filter(...)).toHaveLength(n) أو expect(arr.filter(...).length): قراءة لحظية لنداءات قد لا تكون وصلت؛ البديل expect.poll.
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const SCOPE = /^\s*(test(\.\w+)*\(|it\(|(export )?(const|let) \w+ = async\b|(export )?async function )/;
export function riskyReads(src) {
  const lines = src.split('\n');
  const out = [];
  lines.forEach((l, i) => {
    if (/^\s*expect\([\w.]+\.filter\(.*(\)\)\.toHaveLength\(|\.length\)\.to\w+\()/.test(l)) { out.push(i + 1); return; }
    const m = /if\s*\(\s*!?\s*\(?\s*await\s+([\w.]+?)\.(count|isVisible)\(/.exec(l);
    if (!m) return;
    let k = i;
    while (k > 0 && !SCOPE.test(lines[k])) k--;
    const before = [...lines.slice(k, i), l.slice(0, m.index)].join('\n');
    const x = esc(m[1]);
    const waited = new RegExp(`await\\s+(expect(\\.poll)?\\([^;\\n]*\\b${x}\\b|${x}\\b[^;\\n]*\\.waitFor\\()`).test(before);
    if (!waited) out.push(i + 1);
  });
  return out;
}

describe('T-26: اختبارات المتصفح تقرأ بانتظار', () => {
  it('الفاحص (أ) يلتقط الشرط على قراءة لحظية بلا انتظار سابق ويترك المنتظَر', () => {
    const bad = [
      "test('x', async ({ page }) => {",
      "  const btn = page.getByRole('button');",
      "  if (await btn.count()) await btn.click();",
      "  if (!(await btn.isVisible())) await other.click();",
      "  if ((await field.count()) > 0) {}",
      "});",
    ].join('\n');
    expect(riskyReads(bad)).toEqual([3, 4, 5]);
    const good = [
      "test('x', async ({ page }) => {",
      "  const btn = page.getByRole('button');",
      "  await expect(btn).toBeVisible();",
      "  if (await btn.count()) await btn.click();",
      "  await field.first().waitFor();",
      "  if ((await field.count()) > 0) {}",
      "  await expect(btn.or(other).first()).toBeVisible();",
      "  if (!(await btn.isVisible())) await other.click();",
      "});",
    ].join('\n');
    expect(riskyReads(good)).toEqual([]);
    // الانتظار في اختبار سابق لا يُحسب لاختبار لاحق
    expect(riskyReads("test('a', async () => {\n  await expect(btn).toBeVisible();\n});\ntest('b', async () => {\n  if (await btn.count()) await btn.click();\n});")).toEqual([5]);
  });
  it('الفاحص (ب) يلتقط عد النداءات اللحظي ويترك expect.poll', () => {
    expect(riskyReads("  expect(calls.filter((c) => c.action === 'a')).toHaveLength(1);\n  expect(srv.calls.filter((c) => c.ok).length).toBe(2);")).toEqual([1, 2]);
    expect(riskyReads("  await expect.poll(() => calls.filter((c) => c.action === 'a').length).toBe(1);\n  expect(calls.filter((c) => c.a).map((c) => c.id)).toEqual(['x']);\n  await expect(rows.filter({ hasText: 'x' })).toHaveCount(1);")).toEqual([]);
  });
  it('لا شرط على قراءة لحظية ولا عد نداءات لحظي في e2e', () => {
    const bad = readdirSync(dir).filter((f) => f.endsWith('.spec.js')).flatMap((f) => riskyReads(readFileSync(join(dir, f), 'utf8')).map((n) => `${f}:${n}`));
    expect(bad).toEqual([]);
  });

  it('الفاحص يلتقط القراءة التي لا تنتظر ويترك المنتظرة', () => {
    expect(nonWaitingReads("  expect(await rows.count()).toBe(3);\n  expect(page.url()).toContain('x');\n  expect(DASH.test(await b.innerText())).toBe(false);")).toEqual([1, 2, 3]);
    expect(nonWaitingReads("  await expect.poll(async () => await rows.count()).toBe(3);\n  await expect(rows).toHaveCount(3);\n  expect(r.height, await b.innerText()).toBeGreaterThan(1);")).toEqual([]);
  });
  it('لا قراءة لا تنتظر في e2e', () => {
    const bad = readdirSync(dir).filter((f) => f.endsWith('.spec.js')).flatMap((f) => nonWaitingReads(readFileSync(join(dir, f), 'utf8')).map((n) => `${f}:${n}`));
    expect(bad).toEqual([]);
  });
});
