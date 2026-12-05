// OPS-N03: إجراء الاستعادة في مشروع Supabase جديد موجود في RUNBOOK.md بخطواته الأربع عشرة، وقائمة أسرار الدوال فيه
// تطابق ما تقرؤه supabase/functions بالاسم، فسرٌّ جديد في الدوال لا يغيب عن إجراء يوم الفقد
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });

export function functionSecrets(dir = join(root, 'supabase/functions')) {
  const names = new Set();
  for (const f of walk(dir).filter((p) => /\.(ts|js)$/.test(p) && !/test/.test(p))) {
    const s = readFileSync(f, 'utf8');
    for (const m of s.matchAll(/(?:Deno\.env\.get|\benv|\bsecret|(?<![.\w])get)\(([^()]*)\)/g)) for (const n of m[1].matchAll(/['"]([A-Z][A-Z0-9]*_[A-Z0-9_]+)['"]/g)) names.add(n[1]);
    for (const m of s.matchAll(/SECRETS\s*=\s*\[([^\]]*)\]/g)) for (const n of m[1].matchAll(/['"]([A-Z][A-Z0-9_]+)['"]/g)) names.add(n[1]);
  }
  return [...names].sort();
}

const section = () => {
  const r = read('RUNBOOK.md');
  const i = r.indexOf('### 4.1 الاستعادة في مشروع Supabase جديد');
  expect(i, 'قسم الاستعادة في مشروع جديد غائب من RUNBOOK.md').toBeGreaterThan(-1);
  return r.slice(i, r.indexOf('\n## ', i));
};

describe('RUNBOOK: الاستعادة في مشروع Supabase جديد (OPS-N03)', () => {
  it('القسم موجود بخطواته الأربع عشرة بالترتيب', () => {
    const s = section();
    const steps = [...s.matchAll(/^\| (\d+) \|/gm)].map((m) => Number(m[1]));
    expect(steps).toEqual(Array.from({ length: 14 }, (_, k) => k + 1));
  });

  it('قائمة أسرار الدوال تطابق ما تقرؤه supabase/functions، بالأسماء وحدها', () => {
    const s = section();
    const block = s.match(/<!-- function-secrets -->([\s\S]*?)<!-- \/function-secrets -->/);
    expect(block, 'علامتا قائمة الأسرار غائبتان').toBeTruthy();
    const listed = [...block[1].matchAll(/`([A-Z][A-Z0-9_]+)`/g)].map((m) => m[1]).sort();
    const code = functionSecrets();
    expect(code.length).toBeGreaterThan(20);
    expect(listed).toEqual(code);
    // أسماء لا قيم: لا شيء غير الأسماء والفواصل بين العلامتين
    expect(block[1].replace(/`[A-Z][A-Z0-9_]+`/g, '').replace(/[\s،,]/g, '')).toBe('');
  });

  it('كل دالة في supabase/functions مذكورة في خطوة النشر', () => {
    const s = section();
    const step11 = s.split('\n').find((l) => l.startsWith('| 11 |'));
    const fns = readdirSync(join(root, 'supabase/functions')).filter((f) => !f.startsWith('_') && statSync(join(root, 'supabase/functions', f)).isDirectory());
    expect(fns.length).toBeGreaterThan(5);
    for (const f of fns) expect(step11, f).toContain(`\`${f}\``);
  });
});
