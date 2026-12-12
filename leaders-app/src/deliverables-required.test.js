// جدول المخرجات إلزامي للتأسيسي بصيغة مخففة (20261212110000_leaders_deliverables_required، الخيار ب، قرار المالك 2026-12-12)
// كل ترحيلات المستودع تُعاد على البنية المرجعية (PGlite) كما في foundational-core.test.js، ثم يُطبَّق الترحيل مرة ثانية.
// الحراس: التأسيسي الجديد لا يسلّم البطاقة بجدول فارغ، وعموداه «ما الذي ستسلّمه» و«متى» بصف واحد على الأقل، ووقت التأسيسي ≤ 120،
// والمتوسط والمتقدم لا يتغير لهما الجدول، والترحيل لا يغيّر شيئًا إذا أعيد.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';
import { missingFields, reqColumns } from '../../supabase/functions/leaders-api/logic.js';
import { CHARTER_KEY, docMinutes, modelFields } from '../../supabase/functions/leaders-api/capstone.js';

const ROOT = join(__dirname, '../..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const MIG = '20261212110000_leaders_deliverables_required';
const PRELUDE = `create role anon; create role authenticated; create role service_role; create schema auth; create schema extensions;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql as 'select null::uuid';
  create function auth.role() returns text language sql as 'select null::text';
  create function auth.jwt() returns jsonb language sql as 'select null::jsonb';`;
const snap = async (db) => (await db.query('select id, key, dimension, min_level, sort, capstone_sort, scopes, active, title_ar, fields from leaders.learning_models order by key')).rows;
const BEGINNER = { milestone: 'beginner', impact: 'beginner', leadership: 'beginner' };
const ADVANCED = { milestone: 'advanced', impact: 'advanced', leadership: 'advanced' };
const NEW = '2099-01-01T00:00:00.000Z';
const NOW = Date.parse('2027-01-01'), END = Date.parse('2027-06-01');
let before, after, again;

beforeAll(async () => {
  const db = new PGlite();
  await db.exec(PRELUDE);
  await db.exec(read('supabase/schema/baseline.sql'));
  for (const x of read('server/leaders-011-book-and-models.sql').match(/insert into leaders\.learning_models[\s\S]*?on conflict \(key\) do nothing;/g)) await db.exec(x);
  const files = readdirSync(join(ROOT, 'supabase/migrations')).filter((x) => x.endsWith('.sql')).sort();
  for (const f of files.filter((x) => x < `${MIG}.sql`)) {
    try { await db.exec(read(`supabase/migrations/${f}`)); } catch { await db.exec('rollback').catch(() => {}); }
    await db.exec('discard temp').catch(() => {});
  }
  before = await snap(db);
  await db.exec(read(`supabase/migrations/${MIG}.sql`));
  after = await snap(db);
  await db.exec(read(`supabase/migrations/${MIG}.sql`));
  again = await snap(db);
}, 180000);

const charter = (rows) => rows.find((m) => m.key === CHARTER_KEY);
const deliv = (rows, levels) => modelFields(charter(rows), levels, 'project', null, null, NEW).find((f) => f.key === 'deliverables');

describe('جدول المخرجات للتأسيسي', () => {
  it('كان «تعمّق إن شئت» قبل الترحيل، وصار إلزاميًا بعده', () => {
    expect(deliv(before, BEGINNER).required).toBe(false);
    const f = deliv(after, BEGINNER);
    expect(f.required).not.toBe(false);
    expect(f.deepen).toBeFalsy();
    expect(f.min_rows).toBe(1);
  });
  it('عمودان للتأسيسي: «ما الذي ستسلّمه» و«متى»', () => {
    const f = deliv(after, BEGINNER);
    expect(reqColumns(f).map((i) => f.col_labels[i])).toEqual(['ما الذي ستسلّمه', 'متى']);
  });
  it('لا تُسلَّم البطاقة بجدول فارغ', () => {
    const fields = modelFields(charter(after), BEGINNER, 'project', null, null, NEW);
    const missing = missingFields(fields, { deliverables: [] });
    expect(missing.some((x) => x.startsWith(deliv(after, BEGINNER).label))).toBe(true);
  });
  it('المتقدم لا يتغير له الجدول', () => {
    const b = deliv(before, ADVANCED), a = deliv(after, ADVANCED);
    expect({ required: a.required, min_rows: a.min_rows, columns: a.columns }).toEqual({ required: b.required, min_rows: b.min_rows, columns: b.columns });
  });
  it('وقت التأسيسي في التقديم الأول يبقى ≤ 120 دقيقة', () => {
    for (const scope of ['project', 'program', 'portfolio']) for (const priority of [null, 'milestone', 'impact', 'leadership']) {
      expect(docMinutes(after, BEGINNER, scope, priority, NEW, END, NOW), `${scope} ${priority}`).toBeLessThanOrEqual(120);
    }
  });
  it('إعادة الترحيل لا تغيّر شيئًا', () => {
    expect(again).toEqual(after);
  });
});
