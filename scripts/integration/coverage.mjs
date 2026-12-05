// مؤشر تغطية التكامل وحارس القائمة الحرجة (OPS-08): يقارن critical-actions.json بالإجراءات التي تستدعيها فعلًا
// سكربتات scripts/integration/*.mjs، ويطبع العدد والنسبة (للحرجة ولكل إجراءات leaders-api)، ويفشل برمز 1 إن نقص إجراء حرج.
// ثابت بلا قاعدة ولا شبكة:  node scripts/integration/coverage.mjs
import { appendFileSync, readdirSync, readFileSync } from 'node:fs';

const here = new URL('./', import.meta.url);
const root = new URL('../../', import.meta.url);
const list = JSON.parse(readFileSync(new URL('critical-actions.json', here), 'utf8'));

// إجراءات leaders-api كما يعرّفها الموجّه: مفاتيح 'x.y': في index.ts
const index = readFileSync(new URL('supabase/functions/leaders-api/index.ts', root), 'utf8');
const ACTION = /^\s*'([a-z][a-z0-9-]*(?:\.[a-z0-9-]+)+)'\s*:/gm;
const all = new Set([...index.matchAll(ACTION)].map((m) => m[1]));

// ما تستدعيه السكربتات: اسم إجراء نصًا أول وسيط لاستدعاء (call('x' / admin('x' ...)، أو action: 'x'.
// ونوع حدث Creem في ملف يخاطب creem-webhook: event('type' أو type/eventType: 'type'
const scripts = readdirSync(here).filter((f) => f.endsWith('.mjs') && f !== 'coverage.mjs');
const called = new Set();
for (const f of scripts) {
  const src = readFileSync(new URL(f, here), 'utf8');
  for (const m of src.matchAll(/(?:\(\s*|\baction\s*:\s*)'([a-z][a-z0-9-]*(?:\.[a-z0-9-]+)+)'/g)) if (all.has(m[1])) called.add(`leaders-api:${m[1]}`);
  if (src.includes('creem-webhook')) for (const m of src.matchAll(/(?:\bevent\(\s*|\b(?:type|eventType)\s*:\s*)'([a-z]+\.[a-z_.]+)'/g)) called.add(`creem-webhook:${m[1]}`);
}

let missing = 0, total = 0;
const lines = [];
for (const p of list.paths) {
  const gaps = p.actions.filter((a) => !called.has(a));
  total += p.actions.length; missing += gaps.length;
  lines.push(`${gaps.length ? '✗' : '✓'} ${p.title}: ${p.actions.length - gaps.length}/${p.actions.length}${gaps.length ? ` — ينقصه ${gaps.join('، ')}` : ''}`);
}
const unknown = list.paths.flatMap((p) => p.actions).filter((a) => a.startsWith('leaders-api:') && !all.has(a.slice(12)));
const apiCovered = [...called].filter((a) => a.startsWith('leaders-api:')).length;
const pct = (n, d) => (d ? Math.round((n / d) * 1000) / 10 : 0);
lines.push(`الحرجة: ${total - missing}/${total} (${pct(total - missing, total)}%)`);
lines.push(`كل إجراءات leaders-api: ${apiCovered}/${all.size} (${pct(apiCovered, all.size)}%)`);
for (const u of unknown) lines.push(`✗ إجراء في القائمة الحرجة لا يعرفه الموجّه: ${u}`);
console.log(lines.join('\n'));
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### تغطية التكامل\n\n${lines.map((l) => `- ${l}`).join('\n')}\n`);
process.exit(missing || unknown.length ? 1 : 0);
