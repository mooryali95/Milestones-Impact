// خطأ «التتكلفة»: المصدر نظيف، والترحيل المطبّق مجمّد ببصمته، وترحيل التصحيح 20261212100000 يمس الصفوف المخطئة وحدها.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';
import { build, applyCorrections, frozenSql, frozenHash, FROZEN_CORRECTIONS } from '../../scripts/tracks/build-cards.mjs';

const root = join(__dirname, '../..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const BAD = /تتكلف(ة|ته)/;
const FIX = read('supabase/migrations/20261212100000_leaders_fix_taklifa_typo.sql');

describe('خطأ التتكلفة', () => {
  it('لا تعود الصيغ الخاطئة إلى المصدر', () => {
    const files = execFileSync('git', ['ls-files', 'supabase/content', 'leaders-app/src', 'admin-app/src', 'e2e/fixtures', 'shared', 'src'], { cwd: root, encoding: 'utf8' })
      .split('\n').filter((f) => /\.(json|js|jsx|ts|md|html)$/.test(f) && !f.endsWith('taklifa-typo.test.js'));
    expect(files.filter((f) => BAD.test(read(f)))).toEqual([]);
  });

  it('الترحيل المطبّق مجمّد ببصمته، والمولَّد من المصدر يساويه بعد التصحيحات المعلنة وحدها', () => {
    const cur = frozenSql();
    expect(createHash('sha256').update(cur).digest('hex')).toBe(frozenHash());
    expect(BAD.test(cur)).toBe(true);
    expect(cur).not.toBe(build());
    expect(applyCorrections(cur)).toBe(build());
    expect(FROZEN_CORRECTIONS.map(([a]) => a)).toEqual(['تتكلفته', 'تتكلفة']);
  });

  it('أعمدة الترحيل موجودة في المخطط', () => {
    const base = read('supabase/schema/baseline.sql');
    for (const c of ['title_ar', 'help_ar', 'summary_ar', 'steps_ar', 'fields']) expect(base).toContain(c);
    expect(FIX).not.toMatch(/program_versions\s+set|update\s+leaders\.program_versions/);
    expect(FIX).toMatch(/^-- deploy-gate: tolerant/m);
  });

  it('يصحح الصف المخطئ، ولا يمس ما عدّله المشرف ولا الفعل الصحيح، ويُعاد بلا أثر', async () => {
    const db = new PGlite();
    await db.exec(`create schema leaders;
      create table leaders.schema_migrations (name text primary key);
      create table leaders.stage_requirements (id serial primary key, code text unique, title_ar text, help_ar text);
      create table leaders.learning_models (id serial primary key, key text unique, summary_ar text, steps_ar text, fields jsonb);
      create table leaders.program_versions (id int primary key, snapshot jsonb);`);
    await db.query(`insert into leaders.stage_requirements (code, title_ar, help_ar) values
      ('O-COST', 'الموارد والتتكلفة لمشروعك', 'تتكلفته وما تتكلّف به'),
      ('O-EDIT', 'الموارد والتكلفة (عدّله المشرف)', 'نص المشرف'),
      ('O-NULL', 'بلا شرح', null)`);
    await db.query(`insert into leaders.learning_models (key, summary_ar, steps_ar, fields) values
      ('value-for-money', 'هل تبرر المنفعة تتكلفة المبادرة', null, $1),
      ('edited', 'نص المشرف', 'خطوات', '[]')`, [JSON.stringify([{ key: 'cba', label_ar: 'التتكلفة مقابل المنفعة' }])]);
    await db.query(`insert into leaders.program_versions values (1, $1)`, [JSON.stringify({ t: 'التتكلفة' })]);
    await db.exec(FIX); await db.exec(FIX);
    const r = Object.fromEntries((await db.query(`select * from leaders.stage_requirements`)).rows.map((x) => [x.code, x]));
    expect(r['O-COST']).toMatchObject({ code: 'O-COST', title_ar: 'الموارد والتكلفة لمشروعك', help_ar: 'تكلفته وما تتكلّف به' });
    expect(r['O-EDIT']).toMatchObject({ code: 'O-EDIT', title_ar: 'الموارد والتكلفة (عدّله المشرف)', help_ar: 'نص المشرف' });
    expect(r['O-NULL'].help_ar).toBeNull();
    const m = Object.fromEntries((await db.query(`select * from leaders.learning_models`)).rows.map((x) => [x.key, x]));
    expect(m['value-for-money'].summary_ar).toBe('هل تبرر المنفعة تكلفة المبادرة');
    expect(m['value-for-money'].steps_ar).toBeNull();
    expect(m['value-for-money'].fields).toEqual([{ key: 'cba', label_ar: 'التكلفة مقابل المنفعة' }]);
    expect(m.edited).toMatchObject({ key: 'edited', summary_ar: 'نص المشرف', steps_ar: 'خطوات', fields: [] });
    expect((await db.query(`select snapshot from leaders.program_versions`)).rows[0].snapshot).toEqual({ t: 'التتكلفة' });
    const bk = (await db.query(`select title_ar from leaders.backup_20261212_taklifa_requirements`)).rows;
    expect(bk).toEqual([{ title_ar: 'الموارد والتتكلفة لمشروعك' }]);
    expect((await db.query(`select name from leaders.schema_migrations`)).rows).toEqual([{ name: '20261212100000_leaders_fix_taklifa_typo' }]);
  }, 60_000);
});
