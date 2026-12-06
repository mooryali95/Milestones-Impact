// الوثيقة الحية، المرحلة الثالثة (قرار المالك 2026-12-04): الرأي الآلي المقترح للمراجع وحده، خلف مفتاح لكل برنامج وبوابة
// اختبار توافق، بلا درجة كلية ولا قرار آلي، ولا يصل المشارك. الترحيل 20261204120000
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';
import { ASSESSMENT_DECISIONS } from '../../supabase/functions/leaders-api/capstone-assessments.js';
import { CAPSTONE_DEFAULTS, capstoneConfig, capstoneSettingsDiff } from '../../supabase/functions/leaders-api/capstone.js';
import { AI_AR, AI_RULES, aiFor, pinFirst, reasonsMissing } from '../../supabase/functions/leaders-api/capstone-ai.js';
import { POLICY_CHANGES } from '../../supabase/functions/leaders-api/labels.js';

const root = join(__dirname, '../..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const NAME = '20261204120000_leaders_capstone_ai_suggest';
const SQL = read(`supabase/migrations/${NAME}.sql`);
const SUPABASE = `create role anon; create role authenticated; create role service_role; create schema auth; create schema extensions;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql as 'select null::uuid';
  create function auth.role() returns text language sql as 'select null::text';
  create function auth.jwt() returns jsonb language sql as 'select null::jsonb';`;
const list = (xs) => xs.map((k) => `'${k}'`).join(', ');

describe('إعداد البرنامج والسياسة', () => {
  it('مطفأ افتراضيًا، ويُحفظ ما خالف الافتراض وحده', () => {
    expect(CAPSTONE_DEFAULTS.ai_suggest).toBe(false);
    expect(capstoneConfig(null).ai_suggest).toBe(false);
    expect(capstoneConfig({ ai_suggest: 'yes' }).ai_suggest).toBe(false);
    expect(capstoneSettingsDiff({ ai_suggest: true })).toEqual({ ai_suggest: true });
    expect(capstoneSettingsDiff({ ai_suggest: false })).toEqual({});
  });
  it('سطر واحد مجمل في سجل التغييرات بنسخة تاريخ وحده، غير جوهري، بلا أسماء أدوات', () => {
    const e = POLICY_CHANGES.find((c) => c.version === '2026-12-05');
    expect(e.material).toBe(false);
    expect(e.items).toHaveLength(1);
    expect(e.items[0]).not.toMatch(/Anthropic|Claude|نموذج لغوي|[A-Za-z]{3,}/);
    expect(e.items[0]).not.toMatch(/[–—]| - /);
  });
});

describe('لوحة القرار', () => {
  it('الرأي لا يظهر قبل اختيار المراجع مستواه، وسبب الاختلاف بمستويين إلزامي', () => {
    const panel = { status: 'ready', criteria: { a: { level: 4, level_ar: 'متميز', evidence: [], gaps: [], confidence: 'high' } } };
    expect(aiFor(panel, 'a', null)).toBeNull();
    expect(aiFor({ ...panel, status: 'pending' }, 'a', 2)).toBeNull();
    expect(aiFor(panel, 'a', 3).needsReason).toBe(false);
    expect(aiFor(panel, 'a', 2).needsReason).toBe(true);
    expect(reasonsMissing(panel, { a: 2 }, { a: 'قصير' })).toEqual(['a']);
    expect(reasonsMissing(panel, { a: 2 }, { a: 'الشواهد غير كافية' })).toEqual([]);
  });
  it('في لوحتي الخبير والإدارة وحدهما، ولا أثر له في شاشات المشارك', () => {
    // مكوّن القرار الواحد (المرحلة 3 من تقرير خبراء الوثيقة) يحمل الرأي مجمّعًا، والشاشتان تمررانه إليه
    expect(read('shared/ui/DecisionForm.jsx')).toMatch(/<AiPanel panel=\{ai\}/);
    expect(read('leaders-app/src/screens/CapstoneReview.jsx')).toMatch(/<DecisionForm role="expert"[^\n]*ai=\{x\.ai\}/);
    expect(read('admin-app/src/screens/Capstones.jsx')).toMatch(/<DecisionForm role="admin"[^\n]*ai=\{d\.ai\}/);
    for (const f of ['leaders-app/src/screens/Capstone.jsx', 'leaders-app/src/screens/Models.jsx']) expect(read(f)).not.toMatch(/capstone-ai|AiCriterion/);
    // الخادم: لوحة المراجع للمراجع الفعلي وحده، والإدارة في adminGet
    expect(read('supabase/functions/leaders-api/file.ts')).toMatch(/const ai = decides && doc\?\.meta\?\.status === 'submitted'/);
  });
  it('الاختيار الأول لحظة ظهور الرأي يُثبَّت ويُرسل مع القرار من الشاشتين، والاقتراب بعده لا يُسقط السبب', () => {
    const panel = { status: 'ready', criteria: { a: { level: 4, level_ar: 'متميز', evidence: [], gaps: [], confidence: 'high' } } };
    const first = pinFirst(panel, { a: 1 }, {});
    expect(first).toEqual({ a: 1 });
    expect(pinFirst(panel, { a: 4 }, first)).toBe(first);
    expect(reasonsMissing(panel, { a: 4 }, {}, first)).toEqual(['a']);
    expect(aiFor(panel, 'a', 4, 1).chip).toBe(AI_AR.gapFirst);
    // الشاشتان بمكوّن واحد: التثبيت فيه، والإرسال من جسم القرار الواحد (decisionBody)
    const src = read('shared/ui/DecisionForm.jsx');
    expect(src).toMatch(/pinFirst\(ai, scores, f\)/);
    expect(src).toMatch(/aiFor\(panel, r\.key, scores\[r\.key\], first\[r\.key\]\)/);
    expect(read('supabase/functions/leaders-api/decision-form.js')).toMatch(/ai_first: \{ \.\.\.\(s\.first \|\| \{\}\) \}/);
    for (const f of ['leaders-app/src/screens/CapstoneReview.jsx', 'admin-app/src/screens/Capstones.jsx']) expect(read(f)).toMatch(/<DecisionForm role=/);
  });
  it('سياسة الخصوصية تذكر الموضع الثالث بإجمال، بلا أسماء حقول', () => {
    const legal = read('leaders-app/src/screens/Legal.jsx');
    expect(legal).toMatch(/Anthropic: في ثلاثة مواضع/);
    expect(legal).toMatch(/\(3\) اقتراح قراءة أولى لمراجع وثيقة مبادرتك/);
  });
  it('النص المعروض عربي بلا شرطات، والتعليمات تمنع الدرجة الكلية والتوصية', () => {
    for (const v of Object.values(AI_AR)) expect(v).not.toMatch(/[–—]| - /);
    expect(AI_RULES).toMatch(/لا تعطِ درجة كلية، ولا توصِ بقبول الوثيقة أو إعادتها/);
  });
});

describe('الترحيل', () => {
  it('متسامح، ويسجل اسمه، ويوسّع قيد القرار بلا حذف ولا نقل', () => {
    expect(SQL.split('\n').slice(0, 6).join('\n')).toMatch(/^-- deploy-gate: tolerant/m);
    expect(SQL).toContain(`insert into leaders.schema_migrations (name) values ('${NAME}')`);
    // المرحلة الرابعة (20261204120100) وسّعت القائمة بعده
    expect(SQL).toContain(`decision in (${list(ASSESSMENT_DECISIONS.filter((k) => !['opinion', 'final_keep', 'final_adjust', 'panel_close', 'override', 'panel_summary'].includes(k)))})`);
    const code = SQL.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n');
    expect(code).not.toMatch(/\b(drop table|delete from|truncate|update leaders\.)/i);
  });
  it('على البنية المرجعية: رأي واحد لكل نسخة بلا درجة كلية، والسجل لا يُعدَّل، وبنود الاختبار تُحذف مع النسخة والمشارك', async () => {
    const db = new PGlite();
    await db.exec(SUPABASE);
    await db.exec(read('supabase/schema/baseline.sql'));
    for (const m of ['20261204100000_leaders_capstone_assessments', '20261204100100_leaders_capstone_baseline', '20261204100200_leaders_capstone_change_requests']) await db.exec(read(`supabase/migrations/${m}.sql`));
    await db.exec(SQL);
    await db.exec(SQL);
    const P = '00000000-0000-4000-8000-000000000001';
    const V = '00000000-0000-4000-8000-0000000000c1';
    await db.query(`insert into leaders.participants (id, email, full_name) values ($1, 'p@example.sa', 'قائد')`, [P]);
    await db.query(`insert into leaders.capstone_versions (id, participant_id, version, kind, snapshot) values ($1, $2, 1, 'submit', '{}')`, [V, P]);
    const add = (kind, decision, o = {}) => db.query(`insert into leaders.capstone_assessments (participant_id, version_id, kind, decision, scores, score, detail, model, ai_review, rubric_fingerprint, scale)
      values ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'X', '1:linear') returning id`, [P, o.version ?? V, kind, decision, o.scores ?? '{"a": 3}', o.score ?? null, o.detail ?? '{"a": {"evidence": []}}', o.model ?? 'm', o.ai_review ?? null]);
    await expect(add('ai', 'accept')).rejects.toThrow();                   // الرأي الآلي اقتراح وحده
    await expect(add('ai', 'suggest', { score: 75 })).rejects.toThrow();   // بلا درجة كلية
    await expect(add('expert', 'suggest')).rejects.toThrow();
    const { rows: [ai] } = await add('ai', 'suggest');
    await expect(add('ai', 'suggest')).rejects.toThrow();                  // رأي واحد للنسخة
    const { rows: [ex] } = await add('expert', 'accept', { score: 75, detail: null, model: null, ai_review: JSON.stringify({ ai_id: ai.id, second_opinion: true }) });
    await expect(db.query(`update leaders.capstone_assessments set scores = '{"a": 1}' where id = $1`, [ai.id])).rejects.toThrow(/لا يُعدَّل/);
    await expect(db.query(`update leaders.capstone_assessments set ai_review = null where id = $1`, [ex.id])).rejects.toThrow(/لا يُعدَّل/);
    const { rows: [ev] } = await db.query(`insert into leaders.capstone_ai_evals (model, prompt_version, sample) values ('m', 'p', 10) returning id`);
    await db.query(`insert into leaders.capstone_ai_eval_items (eval_id, assessment_id, version_id) values ($1, $2, $3)`, [ev.id, ex.id, V]);
    await expect(db.query(`insert into leaders.capstone_ai_eval_items (eval_id, assessment_id, version_id) values ($1, $2, $3)`, [ev.id, ex.id, V])).rejects.toThrow();
    for (const t of ['capstone_ai_evals', 'capstone_ai_eval_items']) {
      const { rows: grants } = await db.query(`select grantee from information_schema.role_table_grants where table_schema = 'leaders' and table_name = $1`, [t]);
      expect(grants.filter((g) => ['anon', 'authenticated'].includes(g.grantee))).toEqual([]);
      expect((await db.query(`select relrowsecurity from pg_class where relname = $1`, [t])).rows[0].relrowsecurity).toBe(true);
    }
    // حذف المشارك (طلب الحذف): التقييمات والنسخ تُحذف، وبنود الاختبار معها، ويبقى الاختبار بأرقامه المجمعة بلا بيانات شخصية
    await db.query('delete from leaders.participants where id = $1', [P]);
    expect((await db.query('select count(*)::int n from leaders.capstone_ai_eval_items')).rows[0].n).toBe(0);
    expect((await db.query('select count(*)::int n from leaders.capstone_assessments')).rows[0].n).toBe(0);
    expect((await db.query('select count(*)::int n from leaders.capstone_ai_evals')).rows[0].n).toBe(1);
  }, 60000);
});
