// الوثيقة الحية، المرحلة الرابعة (قرار المالك 2026-12-04): الرأي الثاني عند الاستثناء، وتقرير النمو للمشارك بأسماء المستويات،
// وتقرير المعايرة للإدارة، وملف أي نسخة من لقطتها. الترحيل 20261204120100
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';
import { ASSESSMENT_DECISIONS } from '../../supabase/functions/leaders-api/capstone-assessments.js';
import { CAPSTONE_DEFAULTS, capstoneConfig, capstoneSettingsDiff } from '../../supabase/functions/leaders-api/capstone.js';
import { SECOND_AR, TRIGGER_AR } from '../../supabase/functions/leaders-api/capstone-second.js';
import { JOURNEY_AR, MILESTONE_AR } from '../../supabase/functions/leaders-api/capstone-journey.js';
import { DOC_SAVED_AR } from '../../supabase/functions/leaders-api/labels.js';
import { capstoneReport } from '../../src/lib/brand/capstone.js';

const root = join(__dirname, '../..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const NAME = '20261204120100_leaders_capstone_second_opinion';
const SQL = read(`supabase/migrations/${NAME}.sql`);
const SUPABASE = `create role anon; create role authenticated; create role service_role; create schema auth; create schema extensions;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql as 'select null::uuid';
  create function auth.role() returns text language sql as 'select null::text';
  create function auth.jwt() returns jsonb language sql as 'select null::jsonb';`;
const list = (xs) => xs.map((k) => `'${k}'`).join(', ');

describe('إعداد البرنامج والنص', () => {
  it('مطفأ افتراضيًا، ويُحفظ ما خالف الافتراض وحده', () => {
    expect(CAPSTONE_DEFAULTS.second_opinion).toBe(false);
    expect(capstoneConfig({ second_opinion: 'yes' }).second_opinion).toBe(false);
    expect(capstoneSettingsDiff({ second_opinion: true })).toEqual({ second_opinion: true });
    expect(capstoneSettingsDiff({ second_opinion: false })).toEqual({});
  });
  it('النص المعروض عربي بلا شرطات', () => {
    for (const v of [...Object.values(SECOND_AR), ...Object.values(TRIGGER_AR), JOURNEY_AR.growthEmpty, ...JOURNEY_AR.growthCols, MILESTONE_AR.opinion, MILESTONE_AR.final_adjust, DOC_SAVED_AR.stamp, DOC_SAVED_AR.closing('التقديم', '1 نوفمبر 2026')]) {
      expect(String(v)).not.toMatch(/[–—]| - /);
    }
  });
});

describe('الربط', () => {
  const idx = read('supabase/functions/leaders-api/index.ts');
  it('الإسناد والإلغاء والقرار للكاتب، والمعايرة وملف النسخة قراءة، وأفعال الخبير بطلب مسند إليه وحده', () => {
    expect(idx).toMatch(/'admin\.capstone-second-request': \(a, b\) => A\.writer\(a, SO\.adminSecondRequest, b\)/);
    expect(idx).toMatch(/'admin\.capstone-second-cancel': \(a, b\) => A\.writer\(a, SO\.adminSecondCancel, b\)/);
    expect(idx).toMatch(/'admin\.capstone-second-decide': \(a, b\) => A\.writer\(a, X\.adminSecondDecide, b\)/);
    const so = read('supabase/functions/leaders-api/capstone-second.ts');
    expect(so).toMatch(/if \(!row \|\| row\.expert_id !== e\.id \|\| row\.status !== 'open'\) throw new Fail/);
    expect(read('supabase/functions/leaders-api/file.ts')).toMatch(/export async function capstoneSavedDoc[\s\S]{0,120}await requireTeamOfDoc\(e, pid\)/);
  });
  it('لا شاشة جديدة: لوحة في صفحة المبادرة، وصندوق في لوحة الخبير، وتقرير مطوي في إعداد الوثيقة', () => {
    expect(read('admin-app/src/screens/Capstones.jsx')).toMatch(/\{d\.second && <SecondOpinionPanel /);
    expect(read('leaders-app/src/screens/ExpertPortal.jsx')).toMatch(/<SecondOpinionInbox initial=\{pre\.second\} rev=\{revs\.second\} .*?\/>/);
    expect(read('admin-app/src/screens/CapstoneSettings.jsx')).toMatch(/<CalibrationPanel \/>/);
  });
  it('المشارك لا يرى الرأي الثاني ولا محفزاته ولا أرقام نسخ، ونموه بلا نسب', () => {
    const part = read('leaders-app/src/screens/Capstone.jsx');
    const card = part.slice(part.indexOf('export function DocJourneyCard'), part.indexOf('// درجة الوثيقة وحقوق ما بعد التقييم'));
    expect(card).not.toMatch(/second|SECOND_AR|x\.version|from_n|٪|%/);
    expect(read('supabase/functions/leaders-api/participant.ts')).not.toMatch(/capstone-second/);
  });
});

describe('ملف النسخة المحفوظة', () => {
  const doc = {
    meta: { ref: 'MI-CP-1', status: 'saved', status_title: 'التقديم', version: 2, initiative: 'رقمنة الخدمات', participant: { name: 'قائد' },
      saved: { label: 'التقديم', at: '2026-11-01T00:00:00Z', fingerprint: 'AAAA-BBBB-CCCC-DDDD', version: 2 } },
    summary: 'خلاصة', sections: [], checks: [], decisions: [], cost: null, review: null, rubric: [],
  };
  it('ختم «نسخة محفوظة»، وصف المحطة والبصمة بدل الحالة، والبصمة في التذييل، وبلا تنبيه المسودة', () => {
    const r = capstoneReport(doc, { appendix: false, annex: false });
    expect(r.meta.stamp).toBe(DOC_SAVED_AR.stamp);
    expect(r.meta.rows.map(([k]) => k)).toEqual(expect.arrayContaining([DOC_SAVED_AR.row, DOC_SAVED_AR.fingerprint]));
    expect(r.meta.rows.map(([k]) => k)).not.toContain('الحالة');
    expect(r.meta.footer).toContain('AAAA-BBBB-CCCC-DDDD');
    expect(r.meta.closing).toContain('التقديم');
    expect(r.body).not.toContain('class="cp-draft"');
  });
});

describe('الترحيل', () => {
  it('متسامح، ويسجل اسمه، ويوسّع قيد القرار بلا حذف ولا نقل', () => {
    expect(SQL.split('\n').slice(0, 6).join('\n')).toMatch(/^-- deploy-gate: tolerant/m);
    expect(SQL).toContain(`insert into leaders.schema_migrations (name) values ('${NAME}')`);
    expect(SQL).toContain(`decision in (${list(ASSESSMENT_DECISIONS.filter((k) => !['panel_close', 'override', 'panel_summary'].includes(k)))})`);
    const code = SQL.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n');
    expect(code).not.toMatch(/\b(drop table|delete from|truncate|update leaders\.)/i);
  });
  it('على البنية المرجعية: الرأي الثاني رأي وحده، وطلب قائم واحد لكل مشارك، وبلا منح للعملاء، ويُحذف مع المشارك', async () => {
    const db = new PGlite();
    await db.exec(SUPABASE);
    await db.exec(read('supabase/schema/baseline.sql'));
    for (const m of ['20261204100000_leaders_capstone_assessments', '20261204100100_leaders_capstone_baseline', '20261204100200_leaders_capstone_change_requests', '20261204120000_leaders_capstone_ai_suggest']) await db.exec(read(`supabase/migrations/${m}.sql`));
    await db.exec(SQL);
    await db.exec(SQL);
    const P = '00000000-0000-4000-8000-000000000001';
    const V = '00000000-0000-4000-8000-0000000000c1';
    await db.query(`insert into leaders.participants (id, email, full_name) values ($1, 'p@example.sa', 'قائد')`, [P]);
    await db.query(`insert into leaders.capstone_versions (id, participant_id, version, kind, snapshot) values ($1, $2, 1, 'submit', '{}')`, [V, P]);
    const { rows: [ex] } = await db.query(`insert into leaders.experts (email, full_name, status, roles) values ('x@example.sa', 'خبير ثانٍ', 'active', '{advisor}') returning id`);
    const add = (kind, decision) => db.query(`insert into leaders.capstone_assessments (participant_id, version_id, kind, decision, scores, rubric_fingerprint, scale)
      values ($1, $2, $3, $4, '{"a": 3}', 'X', '1:linear') returning id`, [P, V, kind, decision]);
    await expect(add('second', 'accept')).rejects.toThrow();
    await expect(add('expert', 'opinion')).rejects.toThrow();
    const { rows: [first] } = await add('expert', 'accept');
    const { rows: [op] } = await add('second', 'opinion');
    await add('expert', 'final_adjust');
    const req = (status = 'open', triggers = '{borderline}') => db.query(`insert into leaders.capstone_second_opinions (participant_id, version_id, first_id, triggers, expert_id, status) values ($1, $2, $3, $4, $5, $6) returning id`, [P, V, first.id, triggers, ex.id, status]);
    await expect(req('open', '{}')).rejects.toThrow();
    await expect(req('open', '{robot}')).rejects.toThrow();
    const { rows: [r1] } = await req();
    await expect(req('submitted')).rejects.toThrow();                      // طلب قائم واحد
    await db.query(`update leaders.capstone_second_opinions set status = 'decided', outcome = 'adjust', opinion_id = $2 where id = $1`, [r1.id, op.id]);
    await req();                                                           // بعد القرار يُسند غيره
    const { rows: grants } = await db.query(`select grantee from information_schema.role_table_grants where table_schema = 'leaders' and table_name = 'capstone_second_opinions'`);
    expect(grants.filter((g) => ['anon', 'authenticated'].includes(g.grantee))).toEqual([]);
    expect((await db.query(`select relrowsecurity from pg_class where relname = 'capstone_second_opinions'`)).rows[0].relrowsecurity).toBe(true);
    // حذف الخبير لا يحذف الطلب، وحذف المشارك يحذف كل شيء
    await db.query('delete from leaders.experts where id = $1', [ex.id]);
    expect((await db.query('select count(*)::int n from leaders.capstone_second_opinions where expert_id is null')).rows[0].n).toBe(2);
    await db.query('delete from leaders.participants where id = $1', [P]);
    expect((await db.query('select count(*)::int n from leaders.capstone_second_opinions')).rows[0].n).toBe(0);
  }, 60000);
});
