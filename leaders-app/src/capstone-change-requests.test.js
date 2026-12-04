// الوثيقة الحية، المرحلة الثانية (قرار المالك 2026-12-03): طلب التعديل الموحد بنطاق وسبب وموعد وحالة ومصدر، قرارًا ثالثًا في
// لوحة القرار للخبير والإدارة، يُفعَّل لكل برنامج، ويفتح للمشارك ما طُلب وحده. الترحيل 20261203130200
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';
import { CHANGE_REQUEST_AR, CHANGE_REQUEST_SCOPES, CHANGE_REQUEST_SOURCES, CHANGE_REQUEST_STATUSES } from '../../supabase/functions/leaders-api/capstone-change-request.js';
import { ASSESSMENT_DECISIONS } from '../../supabase/functions/leaders-api/capstone-assessments.js';
import { CAPSTONE_DEFAULTS, capstoneConfig, capstoneSettingsDiff } from '../../supabase/functions/leaders-api/capstone.js';

const root = join(__dirname, '../..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const NAME = '20261203130200_leaders_capstone_change_requests';
const SQL = read(`supabase/migrations/${NAME}.sql`);
const SUPABASE = `create role anon; create role authenticated; create role service_role; create schema auth; create schema extensions;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql as 'select null::uuid';
  create function auth.role() returns text language sql as 'select null::text';
  create function auth.jwt() returns jsonb language sql as 'select null::jsonb';`;
const list = (xs) => xs.map((k) => `'${k}'`).join(', ');

describe('إعداد البرنامج', () => {
  it('مطفأ افتراضيًا فتبقى اللوحة بقراريها، ويُحفظ ما خالف الافتراض وحده', () => {
    expect(CAPSTONE_DEFAULTS.change_requests).toBe(false);
    expect(capstoneConfig(null).change_requests).toBe(false);
    expect(capstoneConfig({ change_requests: 'yes' }).change_requests).toBe(false);
    expect(capstoneConfig({ change_requests: true }).change_requests).toBe(true);
    expect(capstoneSettingsDiff({ change_requests: false })).not.toHaveProperty('change_requests');
    expect(capstoneSettingsDiff({ change_requests: true }).change_requests).toBe(true);
  });
  it('الجولات من max_revisions نفسها: لا رقم ثانٍ في الإعداد', () => {
    expect(Object.keys(CAPSTONE_DEFAULTS).filter((k) => /request/.test(k))).toEqual(['change_requests']);
  });
});

describe('مواضع الاستدعاء', () => {
  const cap = read('supabase/functions/leaders-api/capstone.ts');
  const part = read('supabase/functions/leaders-api/participant.ts');
  it('القرار الثالث يمر بمسار الإعادة نفسه، ويُغلق الطلب عند التسليم، ويُعرض للمشارك وللفريق', () => {
    expect(cap).toMatch(/if \(b\.decision === 'return' \|\| request\)/);
    expect(cap).toMatch(/if \(status === 'returned'\) await closeChangeRequest\(p\.id, subVersion, p\.email\)/);
    expect(cap).toMatch(/change_request: openReq \? changeRequestView\(openReq, reqChapters, todayUtc\(\), 'participant'\)/);
    expect(cap).toMatch(/change_request: await changeRequestPanel\(p\.id/);
    expect(read('supabase/functions/leaders-api/file.ts')).toMatch(/changeRequestPanel\(pid/);
    expect(part).toMatch(/if \(outsideRequest\(m, edit\)\) throw new Fail\(CHANGE_REQUEST_AR\.outside, 409, 'chapter_outside'\)/);
    expect(read('supabase/functions/leaders-api/admin.ts')).toMatch(/'capstone_assessments', 'capstone_change_requests', 'capstone_versions'/);
  });
  it('الواجهات: الزر الثالث للخبير والإدارة، و«مطلوب تعديله قبل» للمشارك بلا معرّف ولا صاحب فعل', () => {
    expect(read('leaders-app/src/screens/CapstoneReview.jsx')).toMatch(/reqPanel\?\.enabled && <button[^\n]*data-testid="decision-request"/);
    expect(read('admin-app/src/screens/Capstones.jsx')).toMatch(/canRequest && <button[^\n]*data-testid="decision-request"/);
    const card = read('leaders-app/src/screens/Capstone.jsx');
    const body = card.slice(card.indexOf('export function ChangeRequestCard'), card.indexOf('export function DocJourneyCard'));
    expect(body).toMatch(/dueLineAr\(dateAr\(r\.due_date\)\)/);
    expect(body).not.toMatch(/r\.id|r\.by|r\.source|version/);
  });
  it('النصوص بلا شرطات', () => {
    for (const s of Object.values(CHANGE_REQUEST_AR)) expect(s).not.toMatch(/[–—]| - /);
  });
});

describe('الترحيل', () => {
  it('متسامح، ويسجل اسمه، ويوسّع قيد القرار بلا حذف ولا نقل', () => {
    expect(SQL.split('\n').slice(0, 6).join('\n')).toMatch(/^-- deploy-gate: tolerant/m);
    expect(SQL).toContain(`insert into leaders.schema_migrations (name) values ('${NAME}')`);
    expect(SQL).toContain(`scope in (${list(CHANGE_REQUEST_SCOPES)})`);
    expect(SQL).toContain(`status in (${list(CHANGE_REQUEST_STATUSES)})`);
    expect(SQL).toContain(`source in (${list(CHANGE_REQUEST_SOURCES)})`);
    expect(SQL).toContain(`decision in (${list(ASSESSMENT_DECISIONS)})`);
    const code = SQL.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n');
    expect(code).not.toMatch(/\b(drop table|delete from|truncate|update leaders\.)/i);
  });
  it('على البنية المرجعية: طلب مفتوح واحد، والطلب لا يُعدَّل بعد إنشائه ولا يُعاد فتحه، ومحجوب عن العملاء، ويُحذف مع المشارك', async () => {
    const db = new PGlite();
    await db.exec(SUPABASE);
    await db.exec(read('supabase/schema/baseline.sql'));
    await db.exec(read('supabase/migrations/20261203130000_leaders_capstone_assessments.sql'));
    await db.exec(read('supabase/migrations/20261203130100_leaders_capstone_baseline.sql'));
    await db.exec(SQL);
    await db.exec(SQL);
    const P = '00000000-0000-4000-8000-000000000001';
    await db.query(`insert into leaders.participants (id, email, full_name) values ($1, 'p@example.sa', 'قائد')`, [P]);
    const add = (o = {}) => db.query(`insert into leaders.capstone_change_requests (participant_id, scope, chapters, reason, due_date, source, status, closed_at)
      values ($1, $2, $3, $4, $5, $6, $7, $8) returning id`, [P, o.scope ?? 'chapters', o.chapters ?? ['raid'], o.reason ?? 'وضّح المالك', o.due ?? '2027-01-01', o.source ?? 'expert', o.status ?? 'open', o.closed_at ?? null]);
    const { rows: [r1] } = await add();
    await expect(add()).rejects.toThrow();                                 // مفتوحان لمشارك واحد
    await expect(add({ status: 'closed' })).rejects.toThrow();              // مغلق بلا تاريخ إغلاق
    await expect(add({ scope: 'chapters', chapters: [], status: 'cancelled', closed_at: '2026-12-01' })).rejects.toThrow(); // فصول فارغة
    await expect(add({ source: 'ai', status: 'cancelled', closed_at: '2026-12-01' })).rejects.toThrow();
    await expect(add({ reason: ' ', status: 'cancelled', closed_at: '2026-12-01' })).rejects.toThrow();
    await add({ scope: 'whole', chapters: [], status: 'cancelled', closed_at: '2026-12-01' });
    await expect(db.query(`update leaders.capstone_change_requests set reason = 'غيره' where id = $1`, [r1.id])).rejects.toThrow(/لا يُعدَّل/);
    await expect(db.query(`update leaders.capstone_change_requests set due_date = '2027-02-01' where id = $1`, [r1.id])).rejects.toThrow(/لا يُعدَّل/);
    await db.query(`update leaders.capstone_change_requests set status = 'closed', closed_at = now(), closed_by = 'p@example.sa' where id = $1`, [r1.id]);
    await expect(db.query(`update leaders.capstone_change_requests set status = 'open', closed_at = null where id = $1`, [r1.id])).rejects.toThrow(/لا يُعاد فتحه/);
    await add();                                                           // بعد الإغلاق يُفتح طلب جديد
    await db.query(`insert into leaders.capstone_assessments (participant_id, kind, decision, rubric_fingerprint, scale) values ($1, 'expert', 'request', 'X', '1:linear')`, [P]);
    const { rows: grants } = await db.query(`select grantee, privilege_type from information_schema.role_table_grants where table_schema = 'leaders' and table_name = 'capstone_change_requests' order by 1, 2`);
    expect(grants.filter((g) => ['anon', 'authenticated'].includes(g.grantee))).toEqual([]);
    expect((await db.query(`select relrowsecurity from pg_class where relname = 'capstone_change_requests'`)).rows[0].relrowsecurity).toBe(true);
    await db.query('delete from leaders.participants where id = $1', [P]);
    expect((await db.query('select count(*)::int n from leaders.capstone_change_requests')).rows[0].n).toBe(0);
  }, 60000);
});
