// الوثيقة الحية، المرحلة الأولى (قرار المالك 2026-12-03): خط الأساس (تجميد عند اعتماد البطاقة، و«معاد بناؤه» لمن سبق، وإعادة
// تحديد بسبب يبقي القديم مؤرشفًا)، ونسخ مسماة عند المحطات، ومقارنة أي نسختين للمستشار والإدارة، و«مسيرة وثيقتك» للمشارك بالتواريخ
// وأسماء المحطات وحدها، والنمو بأسماء المستويات. الترحيل 20261204100100
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';
import { compareOptions, compareView, currentBaseline, defaultPair, growthView, journeyItems, JOURNEY_AR, LIVE, MILESTONE_AR } from '../../supabase/functions/leaders-api/capstone-journey.js';
import { ASSESSMENT_DECISIONS, ASSESSMENT_KINDS } from '../../supabase/functions/leaders-api/capstone-assessments.js';
import { VERSION_KINDS } from '../../supabase/functions/leaders-api/capstone-versions.js';

const root = join(__dirname, '../..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const NAME = '20261204100100_leaders_capstone_baseline';
const SQL = read(`supabase/migrations/${NAME}.sql`);
const PREV = read('supabase/migrations/20261204100000_leaders_capstone_assessments.sql');
const SUPABASE = `create role anon; create role authenticated; create role service_role; create schema auth; create schema extensions;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql as 'select null::uuid';
  create function auth.role() returns text language sql as 'select null::text';
  create function auth.jwt() returns jsonb language sql as 'select null::jsonb';`;

const V = (version, kind, at, extra = {}) => ({ id: `v${version}`, version, kind, created_at: at, ...extra });
const A = (id, version_id, decision, at, scores, extra = {}) => ({ id, version_id, kind: 'expert', decision, created_at: at, scores, rubric: [{ key: 'a', title: 'الأثر' }, { key: 'b', title: 'الخطة' }], rubric_fingerprint: 'R1', score: 50, author: 'x@x.sa', author_role: 'advisor', ...extra });

describe('المسيرة من النسخ والقرارات', () => {
  const versions = [V(1, 'submit', '2026-10-05'), V(2, 'submit', '2026-11-01'), V(3, 'approve', '2026-11-10'), V(4, 'baseline', '2026-10-05', { origin: 'rebuilt' }), V(5, 'baseline', '2026-11-20', { origin: 'reset', reason: 'تغيّر النطاق' }), V(6, 'update', '2026-12-01', { outcome: 'kept' })];
  const assessments = [A('a1', 'v1', 'return', '2026-10-10', null), A('a2', 'v2', 'accept', '2026-11-05', { a: 3, b: 2 }), A('a3', 'v5', 'baseline', '2026-11-21', { a: 1, b: 2 }), A('a4', 'v2', 'suggest', '2026-11-06', { a: 4, b: 4 }, { kind: 'ai' })];
  it('المشارك: التاريخ واسم المحطة وحدهما، بلا رأي آلي ولا تقييم خط الأساس ولا خط مؤرشف', () => {
    const items = journeyItems({ versions, assessments }, 'participant');
    // الخط المؤرشف للفريق وحده: يرى المشارك خطه الحالي
    expect(items.map((x) => x.key)).toEqual(['submit', 'return', 'resubmit', 'accept', 'approve', 'baseline', 'update_kept']);
    for (const x of items) expect(Object.keys(x).sort()).toEqual(['at', 'key', 'label']);
    expect(items.map((x) => x.label)).toContain(MILESTONE_AR.resubmit);
  });
  it('الفريق: الأرقام والوسوم، والقديم مؤرشف، والرأي الآلي محطة له وحده', () => {
    const items = journeyItems({ versions, assessments }, 'staff');
    const bases = items.filter((x) => x.key === 'baseline');
    expect(bases.map((x) => [x.version, x.tags])).toEqual([[4, [JOURNEY_AR.rebuilt, JOURNEY_AR.archived]], [5, []]]);
    expect(items.some((x) => x.kind === 'ai')).toBe(true);
    expect(currentBaseline(versions).id).toBe('v5');
  });
  it('الطرفان الافتراضيان خط الأساس الحالي مقابل الأحدث، وأي نسختين بعدها، والنص الحالي خيار', () => {
    expect(defaultPair(versions)).toEqual({ from: 'v5', to: 'v6' });
    expect(defaultPair([V(1, 'baseline', 'x', { origin: 'auto' })])).toEqual({ from: 'v1', to: LIVE });
    expect(defaultPair([])).toBe(null);
    expect(compareOptions(versions, true).at(-1)).toEqual({ id: LIVE, label: JOURNEY_AR.live, at: null, version: null, tags: [] });
    const snap = (v) => ({ summary: '', sections: [{ key: 's', title: 'ف', fields: [{ key: 'f', label: 'ح', value: v }] }] });
    const c = compareView({ id: 'v5', label: 'خط الأساس', snapshot: snap('أ') }, { id: 'v2', label: 'التقديم', snapshot: snap('ب') }, assessments);
    expect(c.chapters[0].fields[0]).toMatchObject({ before: 'أ', after: 'ب' });
    expect(c.rubric_mismatch).toBe(false);
    const other = [...assessments, A('a5', 'v5', 'baseline', '2026-11-22', { a: 2, b: 2 }, { rubric_fingerprint: 'R2' })];
    expect(compareView({ id: 'v5', snapshot: snap('أ') }, { id: 'v2', snapshot: snap('ب') }, other).rubric_mismatch).toBe(true);
  });
  it('النمو بأسماء المستويات من تقييم خط الأساس الحالي إلى آخر حكم بشري، بلا أرقام للمشارك', () => {
    const g = growthView({ versions, assessments }, 'participant');
    expect(g.dims).toEqual([{ key: 'a', title: 'الأثر', from: 'دون المطلوب', to: 'متقن', trend: 'up' }, { key: 'b', title: 'الخطة', from: 'مقبول', to: 'مقبول', trend: 'same' }]);
    expect(JSON.stringify(g)).not.toMatch(/_n"|same_standard/);
    const s = growthView({ versions, assessments }, 'staff');
    expect([s.same_standard, s.dims[0].from_n, s.dims[0].to_n]).toEqual([true, 1, 3]);
    // بلا تقييم لخط الأساس الحالي لا نمو (تقييم المؤرشف لا يُحسب)
    expect(growthView({ versions, assessments: assessments.filter((a) => a.id !== 'a3') }, 'participant')).toBe(null);
  });
});

describe('الربط في الخادم والواجهات', () => {
  const cap = read('supabase/functions/leaders-api/capstone.ts');
  it('التجميد عند اعتماد البطاقة من المسارين، وإعادة البناء قبل التسليم الأول، والقرار لا يُربط بالخط', () => {
    expect(read('supabase/functions/leaders-api/admin.ts')).toMatch(/if \(gate && status === 'reviewed'\) await import\('\.\/capstone\.ts'\)\.then\(\(X\) => X\.freezeBaseline\(s\.participant_id, \{ origin: 'auto'/);
    expect(cap).toMatch(/if \(settled\) await freezeBaseline\(participantId, \{ origin: 'auto'/);
    expect(cap).toMatch(/await freezeBaseline\(p\.id, \{ origin: 'rebuilt', freshOrigin: 'auto', by: 'system', fallback: subSnap \}\);\n\s+const subVersion = await recordVersion\(p\.id, 'submit', subSnap/);
    expect(cap).toMatch(/select\('id'\)\.eq\('participant_id', p\.id\)\.neq\('kind', 'baseline'\)/);
    expect(cap).toMatch(/select\('version, kind, snapshot, created_at'\)\.eq\('participant_id', participantId\)\.neq\('kind', 'baseline'\)/);
  });
  it('الأفعال: المشارك يقرأ مسيرته، والمراجع الفعلي يقارن ويقيّم الخط، والإدارة تعيد تحديده بكتابة', () => {
    const idx = read('supabase/functions/leaders-api/index.ts');
    expect(idx).toMatch(/'capstone\.journey': \(p\) => X\.journey\(p\)/);
    expect(idx).toMatch(/'admin\.capstone-baseline-reset': \(a, b\) => A\.writer\(a, X\.adminBaselineReset, b\)/);
    expect(idx).toMatch(/'admin\.capstone-baseline-assess': \(a, b\) => A\.writer\(a, X\.adminBaselineAssess, b\)/);
    expect(read('supabase/functions/leaders-api/file.ts')).toMatch(/if \(!t\.decides\) throw new Fail\(/);
  });
  it('لا شاشة جديدة: قسم في صفحة المبادرة، وفي ملف المشارك وصندوق المراجعة بالبوابة، وبطاقة في صفحة الوثيقة', () => {
    expect(read('admin-app/src/screens/Capstones.jsx')).toMatch(/<DocJourney key=\{id\} id=\{id\} canWrite=\{canWrite\} hidden=\{[^}]*draft_hidden[^/]*\/>/);
    expect(read('leaders-app/src/screens/ExpertFile.jsx')).toMatch(/<DocJourney pid=\{p\.id\} \/>/);
    expect(read('leaders-app/src/screens/ExpertPortal.jsx')).toMatch(/<DocJourney pid=\{r\.pid\} \/>/);
    const part = read('leaders-app/src/screens/Capstone.jsx');
    expect(part).toMatch(/<DocJourneyCard \/>/);
    // المشارك لا يرى أرقام نسخ ولا وسومًا ولا درجات في مسيرته
    const card = part.slice(part.indexOf('export function DocJourneyCard'), part.indexOf('// درجة الوثيقة وحقوق ما بعد التقييم'));
    expect(card).not.toMatch(/x\.version|x\.tags|score|from_n/);
  });
});

describe('الترحيل', () => {
  it('متسامح، ويسجل اسمه، ويوسّع القيدين بلا حذف، وبنسخة احتياطية وأمر إرجاع', () => {
    expect(SQL.split('\n').slice(0, 6).join('\n')).toMatch(/^-- deploy-gate: tolerant/m);
    expect(SQL).toContain(`insert into leaders.schema_migrations (name) values ('${NAME}')`);
    expect(SQL).toContain(`kind in (${VERSION_KINDS.map((k) => `'${k}'`).join(', ')})`);
    expect(SQL).toContain(`decision in (${ASSESSMENT_DECISIONS.filter((k) => !['request', 'suggest', 'opinion', 'final_keep', 'final_adjust', 'panel_close', 'override', 'panel_summary'].includes(k)).map((k) => `'${k}'`).join(', ')})`);
    expect(PREV).toContain(`kind in (${ASSESSMENT_KINDS.filter((k) => k !== 'panel').map((k) => `'${k}'`).join(', ')})`);
    expect(SQL).toMatch(/^-- restore: delete from leaders\.capstone_versions v using leaders\.backup_20261203_capstone_baseline/m);
    const code = SQL.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n');
    expect(code).not.toMatch(/\b(drop table|delete from|truncate|update leaders\.)/i);
  });
  it('على البنية المرجعية: «معاد بناؤه» من أقدم نسخة بتاريخها مرة واحدة، والخط التلقائي واحد، وإعادة التحديد بلا حد، وإعادة التشغيل آمنة', async () => {
    const db = new PGlite();
    await db.exec(SUPABASE);
    await db.exec(read('supabase/schema/baseline.sql'));
    await db.exec(PREV);
    const P = '00000000-0000-4000-8000-000000000001', Q = '00000000-0000-4000-8000-000000000002';
    await db.query(`insert into leaders.participants (id, email, full_name) values ($1, 'p@example.sa', 'قائد'), ($2, 'q@example.sa', 'قائد ثان')`, [P, Q]);
    await db.query(`insert into leaders.capstone_versions (participant_id, version, kind, snapshot, fingerprint, created_at) values
      ($1, 1, 'approve', '{"summary": "أول"}', 'F1', '2026-10-01'), ($1, 2, 'update', '{"summary": "ثان"}', 'F2', '2026-11-01')`, [P]);
    await db.exec(SQL);
    await db.exec(SQL);
    const { rows } = await db.query(`select participant_id, version, origin, snapshot->>'summary' s, fingerprint, created_at::date::text d from leaders.capstone_versions where kind = 'baseline'`);
    expect(rows).toEqual([{ participant_id: P, version: 3, origin: 'rebuilt', s: 'أول', fingerprint: 'F1', d: '2026-10-01' }]);
    const add = (pid, v, origin) => db.query(`insert into leaders.capstone_versions (participant_id, version, kind, origin, snapshot) values ($1, $2, 'baseline', $3, '{}')`, [pid, v, origin]);
    await expect(add(P, 4, 'auto')).rejects.toThrow();
    await add(P, 4, 'reset');
    await add(P, 5, 'reset');
    await add(Q, 1, 'auto');
    await expect(add(Q, 2, 'rebuilt')).rejects.toThrow();
    await expect(add(Q, 3, 'guess')).rejects.toThrow();
    await db.query(`insert into leaders.capstone_assessments (participant_id, kind, decision, rubric_fingerprint, scale) values ($1, 'expert', 'baseline', 'X', '1:linear')`, [P]);
    expect((await db.query(`select count(*)::int n from leaders.backup_20261203_capstone_baseline`)).rows[0].n).toBe(1);
    await db.query('delete from leaders.participants where id = $1', [P]);
    expect((await db.query(`select count(*)::int n from leaders.backup_20261203_capstone_baseline`)).rows[0].n).toBe(0);
  }, 60000);
});
