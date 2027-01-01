// الوثيقة الحية، المرحلة صفر (قرار المالك 2026-12-03): أسماء مستويات واحدة للخبير والإدارة، وسلّم الوثيقة المعروض من معادلتها،
// وسجل تقييمات يُضاف إليه ولا يُعدَّل (الترحيل 20261204100000) يُكتب مع كل مراجعة وقرار بجانب السلوك القائم
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';
import { DOC_SCALE, docLevelPct, docScaleAr, RUBRIC, RUBRIC_LEVEL_NAMES_AR, RUBRIC_MAX, rubricScore } from '../../supabase/functions/leaders-api/capstone.js';
import { RUBRIC_SCALE } from '../../supabase/functions/leaders-api/labels.js';
import { ASSESSMENT_DECISIONS, ASSESSMENT_KINDS } from '../../supabase/functions/leaders-api/capstone-assessments.js';
import { ARCHIVE_PARTS, DELETE_STEPS } from '../../supabase/functions/leaders-api/initiative-parts.js';

const root = join(__dirname, '../..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const NAME = '20261204100000_leaders_capstone_assessments';
const SQL = read(`supabase/migrations/${NAME}.sql`);
const SUPABASE = `create role anon; create role authenticated; create role service_role; create schema auth; create schema extensions;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql as 'select null::uuid';
  create function auth.role() returns text language sql as 'select null::text';
  create function auth.jwt() returns jsonb language sql as 'select null::jsonb';`;

describe('أسماء المستويات والسلّم', () => {
  it('اسم واحد لكل مستوى من RUBRIC_SCALE، ولا أثر للأسماء السابقة في الواجهتين والخادم', () => {
    expect([...RUBRIC_LEVEL_NAMES_AR]).toEqual(RUBRIC_SCALE.levels.map((l) => l.ar));
    expect(RUBRIC_LEVEL_NAMES_AR).toEqual(['دون المطلوب', 'مقبول', 'متقن', 'متميز']);
    for (const f of ['supabase/functions/leaders-api/capstone.js', 'admin-app/src/screens/CohortPass.jsx', 'leaders-app/src/screens/CapstoneReview.jsx', 'e2e/leaders-capstone.spec.js']) {
      expect(read(f), f).not.toMatch(/'بادئ'|'نامٍ'|'متمكن'/);
    }
    expect(read('admin-app/src/screens/CohortPass.jsx')).toMatch(/levels=\{RUBRIC_LEVEL_NAMES_AR\}/);
  });
  it('المعادلة مصدر سلّم الوثيقة: 25 و50 و75 و100، ودرجة الأبعاد كلها بمستوى واحد تساوي نسبته', () => {
    expect(DOC_SCALE.map((l) => [l.n, l.ar, l.pct])).toEqual([[1, 'دون المطلوب', 25], [2, 'مقبول', 50], [3, 'متقن', 75], [4, 'متميز', 100]]);
    for (let n = 1; n <= RUBRIC_MAX; n++) expect(rubricScore(Object.fromEntries(RUBRIC.map((r) => [r.key, n])))).toBe(docLevelPct(n));
    expect(docScaleAr()).toBe('نسب مستويات الوثيقة: دون المطلوب 25٪، مقبول 50٪، متقن 75٪، متميز 100٪');
    // التقييم المستمر بخريطته كما هو، فلا تتغير نتيجة محسوبة لأحد
    expect(RUBRIC_SCALE.levels.map((l) => l.pct)).toEqual([0, 40, 75, 100]);
  });
  it('مراجع الوثيقة في البوابة واللوحة يرى سلّمها المشتق', () => {
    // البوابة واللوحة بمكوّن قرار واحد (المرحلة 3 من تقرير خبراء الوثيقة)
    expect(read('shared/ui/DecisionForm.jsx')).toMatch(/docScaleAr\(\)/);
    for (const f of ['leaders-app/src/screens/CapstoneReview.jsx', 'admin-app/src/screens/Capstones.jsx']) expect(read(f)).toMatch(/<DecisionForm role=/);
  });
});

describe('سجل التقييمات', () => {
  it('الخادم يكتب صفًا مع كل مراجعة وقرار: القبول والإعادة والتظلم وقرار التحديث', () => {
    const c = read('supabase/functions/leaders-api/capstone.ts');
    for (const d of ['accept', 'update_keep', 'update_accept']) expect(c).toMatch(new RegExp(`recordAssessment\\(p, \\{ kind: 'expert', decision: '${d}'`));
    // الإعادة وطلب التعديل في الموضع نفسه (المرحلة الثانية): «request» حين حُفظ الطلب، وإلا «return»
    expect(c).toMatch(/recordAssessment\(p, \{ kind: 'expert', decision: request && requestId \? 'request' : 'return'/);
    expect(c).toMatch(/recordAssessment\(p, \{ kind: 'appeal', decision: decision === 'rescored' \? 'rescore' : 'uphold'/);
    // والأرشيف يشمله، ونسخ الوثيقة تُحذف قبله: صف اللجنة لا يُحذف إلا مع نسخته (initiative-archive-sql.test.js)
    const order = DELETE_STEPS.map((x) => x.table);
    expect(ARCHIVE_PARTS).toContain('capstone_assessments');
    expect(order.indexOf('capstone_versions')).toBeLessThan(order.indexOf('capstone_assessments'));
  });
  it('الترحيل متسامح، ويسجل اسمه، وقيود النوع والقرار تطابق المنطق', () => {
    expect(SQL.split('\n').slice(0, 15).join('\n')).toMatch(/^-- deploy-gate: tolerant/m);
    expect(SQL).toContain(`insert into leaders.schema_migrations (name) values ('${NAME}')`);
    expect(SQL).toContain(`kind in (${ASSESSMENT_KINDS.filter((k) => k !== 'panel').map((k) => `'${k}'`).join(', ')})`);
    // قرار baseline أُضيف في ترحيل المرحلة الأولى (20261204100100) الذي يوسّع القيد، فالقائمة هنا ما قبله
    expect(SQL).toContain(`decision in (${ASSESSMENT_DECISIONS.filter((k) => !['baseline', 'request', 'suggest', 'opinion', 'final_keep', 'final_adjust', 'panel_close', 'override', 'panel_summary'].includes(k)).map((k) => `'${k}'`).join(', ')})`);
    // لا حذف ولا نقل لبيانات قائمة: أوامر الترحيل (لا تعليقه) بلا drop table ولا delete ولا truncate ولا update
    const code = SQL.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n');
    expect(code).not.toMatch(/\b(drop table|delete from|truncate|update leaders\.)/i);
  });
  it('على البنية المرجعية: يُضاف ولا يُعدَّل، ويُحذف مع المشارك ومع نسخته، وإعادة التشغيل آمنة', async () => {
    const db = new PGlite();
    await db.exec(SUPABASE);
    await db.exec(read('supabase/schema/baseline.sql'));
    await db.exec(SQL);
    await db.exec(SQL);
    const P = '00000000-0000-4000-8000-000000000001', V = '00000000-0000-4000-8000-000000000002';
    await db.query(`insert into leaders.participants (id, email, full_name) values ($1, 'p@example.sa', 'قائد')`, [P]);
    await db.query(`insert into leaders.capstone_versions (id, participant_id, version, kind, snapshot) values ($1, $2, 1, 'submit', '{}')`, [V, P]);
    const ins = (kind, decision) => db.query(`insert into leaders.capstone_assessments (participant_id, version_id, kind, decision, scores, score, rubric, rubric_fingerprint, scale, author, author_role)
      values ($1, $2, $3, $4, '{"strategy": 3}', 75, '[]', 'AAAA-BBBB-CCCC-DDDD', '1:linear', 'a@example.sa', 'advisor')`, [P, V, kind, decision]);
    await ins('expert', 'accept');
    await ins('appeal', 'uphold');
    await expect(ins('robot', 'accept')).rejects.toThrow();
    await expect(ins('expert', 'maybe')).rejects.toThrow();
    await expect(db.query(`update leaders.capstone_assessments set score = 100`)).rejects.toThrow(/لا يُعدَّل/);
    const count = async () => (await db.query('select count(*)::int n from leaders.capstone_assessments')).rows[0].n;
    expect(await count()).toBe(2);
    const { rows: [g] } = await db.query(`select has_table_privilege('service_role', 'leaders.capstone_assessments', 'UPDATE') upd,
      has_table_privilege('service_role', 'leaders.capstone_assessments', 'INSERT') ins, has_table_privilege('anon', 'leaders.capstone_assessments', 'SELECT') anon,
      (select relrowsecurity from pg_class where oid = 'leaders.capstone_assessments'::regclass) rls`);
    expect(g).toEqual({ upd: false, ins: true, anon: false, rls: true });
    await db.query('delete from leaders.capstone_versions where id = $1', [V]);
    expect(await count()).toBe(0);
    await db.query(`insert into leaders.capstone_assessments (participant_id, kind, decision, rubric_fingerprint, scale) values ($1, 'expert', 'return', 'X', '1:linear')`, [P]);
    await db.query('delete from leaders.participants where id = $1', [P]);
    expect(await count()).toBe(0);
  }, 60000);
});
