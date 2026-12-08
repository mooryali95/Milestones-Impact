// @vitest-environment node
// كل ترحيل مطبّق على الإنتاج (applied-manifest.json) عند نقطة اللقطة أو قبلها يجب أن تحمل اللقطة ما أنشأه.
// البناء المحلي (snapshot.mjs --from-migrations) يطبّق ما بعد سطر as-of وحده، فالترحيل الذي يُدمج برقم أقدم من نقطة
// لقطة سبقته لا يدخلها أبدًا، ويحمرّ الفحص الليلي بالحية وحدها (leaders.agreement_confirmations من 20261203120100، أحمر
// منذ 2026-11-27 حتى 2026-12-07). الإصلاح: node scripts/db/snapshot.mjs --from-migrations --fold <الاسم>.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AS_OF_RE, localQuery, migrationNames } from '../db/local-db.mjs';
import { DATA_ONLY } from '../db/data-only.mjs';

const ROOT = join(__dirname, '../..');
const MIG = join(ROOT, 'supabase/migrations');
const BASELINE = readFileSync(join(ROOT, 'supabase/schema/baseline.sql'), 'utf8');
const applied = Object.keys(JSON.parse(readFileSync(join(ROOT, 'scripts/db/applied-manifest.json'), 'utf8')).migrations);
const names = readdirSync(MIG).filter((f) => f.endsWith('.sql')).map((f) => f.replace(/\.sql$/, '')).sort();
const text = (n) => readFileSync(join(MIG, `${n}.sql`), 'utf8').replace(/--[^\n]*/g, '');

// الجداول والدوال (ومعها الفهارس والمحفزات والسياسات) التي ينشئها ترحيل في leaders وpublic (اللقطة تستثني جداول النسخ الاحتياطية، backup في اسمها)
export function created(sql) {
  const out = [];
  for (const m of sql.matchAll(/create\s+table\s+(?:if\s+not\s+exists\s+)?(leaders|public)\.(\w+)\s*\(/gi)) {
    if (!/backup/.test(m[2])) out.push({ kind: 'table', schema: m[1].toLowerCase(), name: m[2].toLowerCase() });
  }
  for (const m of sql.matchAll(/create\s+(?:or\s+replace\s+)?function\s+(leaders|public)\.(\w+)\s*\(/gi)) {
    out.push({ kind: 'function', schema: m[1].toLowerCase(), name: m[2].toLowerCase() });
  }
  // والفهارس والمحفزات والسياسات على جداول leaders وpublic (باسمها وجدولها)
  for (const m of sql.matchAll(/create\s+(?:unique\s+)?index\s+(?:concurrently\s+)?(?:if\s+not\s+exists\s+)?"?(\w+)"?\s+on\s+(?:only\s+)?(leaders|public)\.(\w+)/gi)) {
    if (!/backup/.test(m[3])) out.push({ kind: 'index', schema: m[2].toLowerCase(), name: m[1].toLowerCase(), table: m[3].toLowerCase() });
  }
  for (const m of sql.matchAll(/create\s+(?:or\s+replace\s+)?(?:constraint\s+)?trigger\s+"?(\w+)"?\s[^;]*?\son\s+(leaders|public)\.(\w+)/gi)) {
    if (!/backup/.test(m[3])) out.push({ kind: 'trigger', schema: m[2].toLowerCase(), name: m[1].toLowerCase(), table: m[3].toLowerCase() });
  }
  for (const m of sql.matchAll(/create\s+policy\s+"([^"]+)"\s+on\s+(leaders|public)\.(\w+)/gi)) {
    if (!/backup/.test(m[3])) out.push({ kind: 'policy', schema: m[2].toLowerCase(), name: m[1], table: m[3].toLowerCase() });
  }
  return out;
}

// أُسقط بعد إنشائه (في ترحيله نفسه، كالدوال المساعدة المؤقتة، أو بترحيل لاحق) أو أُعيدت تسميته: غيابه عن اللقطة صحيح
const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const droppedLater = (o, from) => names.filter((n) => n >= from).some((n) => {
  const t = text(n);
  const q = `${o.schema}\\.${o.name}\\b`;
  if (o.table) {
    // جدوله أُسقط أو أُعيدت تسميته، أو أُسقط هو أو أُعيدت تسميته
    if (droppedLater({ kind: 'table', schema: o.schema, name: o.table }, from)) return true;
    const nm = `"?${esc(o.name)}"?`;
    return new RegExp(`drop\\s+${o.kind}\\s+(?:concurrently\\s+)?(?:if\\s+exists\\s+)?(?:${o.schema}\\.)?${nm}(\\s|;)`, 'i').test(t)
      || new RegExp(`alter\\s+(?:index|policy|trigger)\\s+(?:if\\s+exists\\s+)?(?:${o.schema}\\.)?${nm}\\s+(?:on\\s+\\S+\\s+)?rename\\s+to`, 'i').test(t);
  }
  return new RegExp(`drop\\s+${o.kind}\\s+(?:if\\s+exists\\s+)?${q}`, 'i').test(t)
    || (o.kind === 'table' && new RegExp(`alter\\s+table\\s+(?:if\\s+exists\\s+)?${q}\\s+rename\\s+to`, 'i').test(t));
});

export function inBaseline(o, baseline = BASELINE) {
  if (o.kind === 'table') return baseline.includes(`create table if not exists ${o.schema}.${o.name} (`);
  if (o.kind === 'function') return new RegExp(`^CREATE OR REPLACE FUNCTION ${o.schema}\\.${o.name}\\(`, 'm').test(baseline);
  const on = `${o.schema}.${o.table}`;
  if (o.kind === 'index') return new RegExp(`^CREATE (?:UNIQUE )?INDEX IF NOT EXISTS ${o.name} ON (?:ONLY )?${esc(on)} `, 'm').test(baseline);
  if (o.kind === 'trigger') return new RegExp(`^CREATE OR REPLACE (?:CONSTRAINT )?TRIGGER ${o.name} [^\\n]* ON ${esc(on)} `, 'm').test(baseline);
  return baseline.includes(`create policy "${o.name}" on ${on} `);
}

describe('اللقطة تحمل كل ترحيل مطبّق عند نقطتها أو قبلها', () => {
  const asOf = BASELINE.match(AS_OF_RE)?.[1];

  it('للقطة نقطة as-of', () => { expect(asOf).toBeTruthy(); });

  it('ما أنشأه كل ترحيل مطبّق حتى نقطة اللقطة (جداول ودوال) موجود فيها', () => {
    const missing = [];
    for (const n of applied.filter((x) => x <= asOf && !DATA_ONLY.has(x) && names.includes(x))) {
      for (const o of created(text(n))) {
        if (!inBaseline(o) && !droppedLater(o, n)) missing.push(`${n}: ${o.kind} ${o.schema}.${o.name}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('الحارس يكشف ترحيلًا تخطته نقطة اللقطة', () => {
    const o = created('create table if not exists leaders.folded_late (\n  id int\n);')[0];
    expect(o).toEqual({ kind: 'table', schema: 'leaders', name: 'folded_late' });
    expect(inBaseline(o)).toBe(false);
    expect(inBaseline(o, 'create table if not exists leaders.folded_late (\n  id int\n);')).toBe(true);
    expect(created('create or replace function public.f_x(a int) returns int')).toEqual([{ kind: 'function', schema: 'public', name: 'f_x' }]);
    const ix = created('create index if not exists late_idx on leaders.items (owner_id);')[0];
    expect(ix).toEqual({ kind: 'index', schema: 'leaders', name: 'late_idx', table: 'items' });
    expect(inBaseline(ix)).toBe(false);
    expect(inBaseline(ix, 'CREATE INDEX IF NOT EXISTS late_idx ON leaders.items USING btree (owner_id);')).toBe(true);
    const tg = created('create trigger late_tg before update on leaders.items for each row execute function leaders.touch();')[0];
    expect(tg).toEqual({ kind: 'trigger', schema: 'leaders', name: 'late_tg', table: 'items' });
    expect(inBaseline(tg, 'CREATE OR REPLACE TRIGGER late_tg BEFORE UPDATE ON leaders.items FOR EACH ROW EXECUTE FUNCTION leaders.touch();')).toBe(true);
  });

  it('الطي يقبل ترحيلًا عند نقطة اللقطة أو قبلها وحده، ولا يحرك النقطة', async () => {
    await expect(localQuery({ fold: ['20990101000000_none'] })).rejects.toThrow(/لا ترحيل بهذا الاسم/);
    const all = migrationNames();
    const later = all.find((n) => n > asOf);
    if (later) await expect(localQuery({ fold: [later] })).rejects.toThrow(/بعد نقطة اللقطة/);
    const q = await localQuery({ fold: ['20261203120100_leaders_agreement_manager_confirm'] });
    expect(q.asOf).toBe(all.filter((n) => n > asOf).at(-1) || asOf);
    expect((await q(`select to_regclass('leaders.agreement_confirmations') is not null as ok`))[0].ok).toBe(true);
  }, 60000);

  // حالة في الحية لم يُنشئها ترحيل هنا (منح المخطط لعمود في planner_projects، فحص schema-check الليلي 47918764214)
  // تدخل اللقطة بـ snapshot.mjs --from-migrations --apply <ملف>، قبل الطي والترحيلات، ولا تحرك النقطة
  it('apply يطبّق حالة الحية على اللقطة قبل الترحيلات، ويرفض ملفًا لا يُنفَّذ', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'apply-'));
    const ok = join(dir, 'live.sql');
    writeFileSync(ok, 'revoke update on table public.planner_projects from authenticated;\ngrant update (name) on table public.planner_projects to authenticated;');
    const q = await localQuery({ apply: [ok] });
    expect(q.asOf).toBe(migrationNames().filter((n) => n > asOf).at(-1) || asOf);
    const [r] = await q(`select has_table_privilege('authenticated', 'public.planner_projects', 'UPDATE') t,
      has_column_privilege('authenticated', 'public.planner_projects', 'name', 'UPDATE') c,
      has_column_privilege('authenticated', 'public.planner_projects', 'owner', 'UPDATE') o`);
    expect(r).toEqual({ t: false, c: true, o: false });
    const bad = join(dir, 'bad.sql');
    writeFileSync(bad, 'grant update (nope) on table public.planner_projects to authenticated;');
    await expect(localQuery({ apply: [bad] })).rejects.toThrow(/--apply/);
  }, 60000);

  // الطي والتطبيق للتوليد وحده: مع --check يخفيان انحرافًا، ودون --from-migrations يُهملان بصمت
  it('snapshot.mjs يرفض --fold و--apply مع --check أو دون --from-migrations', () => {
    const run = (...a) => spawnSync(process.execPath, [join(ROOT, 'scripts/db/snapshot.mjs'), ...a], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, SUPABASE_ACCESS_TOKEN: '' } });
    for (const a of [['--from-migrations', '--check', '--apply', 'x.sql'], ['--from-migrations', '--check', '--fold', 'x'], ['--apply', 'x.sql'], ['--check', '--fold', 'x']]) {
      const r = run(...a);
      expect(r.status, a.join(' ')).toBe(2);
      expect(r.stderr).toMatch(/للتوليد وحده/);
    }
  });
});
