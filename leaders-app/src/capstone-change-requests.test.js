// الوثيقة الحية، المرحلة الثانية (قرار المالك 2026-12-03): طلب التعديل الموحد بنطاق وسبب وموعد وحالة ومصدر، قرارًا ثالثًا في
// لوحة القرار للخبير والإدارة، يُفعَّل لكل برنامج، ويفتح للمشارك ما طُلب وحده. الترحيل 20261204100200
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';
import { CHANGE_REQUEST_AR, CHANGE_REQUEST_SCOPES, CHANGE_REQUEST_SOURCES, CHANGE_REQUEST_STATUSES } from '../../supabase/functions/leaders-api/capstone-change-request.js';
import { ASSESSMENT_DECISIONS } from '../../supabase/functions/leaders-api/capstone-assessments.js';
import { CAPSTONE_DEFAULTS, capstoneConfig, capstoneSettingsDiff } from '../../supabase/functions/leaders-api/capstone.js';
import { ARCHIVE_PARTS, DELETE_STEPS } from '../../supabase/functions/leaders-api/initiative-parts.js';

const root = join(__dirname, '../..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const NAME = '20261204100200_leaders_capstone_change_requests';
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
    expect(cap).toMatch(/const crP = later\(changeRequestPanel\(p\.id, c\?\.status \|\| null, state\)\)/);
    expect(cap).toMatch(/change_request: changeRequest,/);
    expect(read('supabase/functions/leaders-api/file.ts')).toMatch(/changeRequestPanel\(pid/);
    expect(part).toMatch(/if \(outsideRequest\(m, edit\)\) throw new Fail\(CHANGE_REQUEST_AR\.outside, 409, 'chapter_outside'\)/);
    // والأرشيف يشمله، ويُحذف قبل النسخ التي يشير إليها
    const order = DELETE_STEPS.map((x) => x.table);
    expect(ARCHIVE_PARTS).toContain('capstone_change_requests');
    expect(order.indexOf('capstone_change_requests')).toBeLessThan(order.indexOf('capstone_versions'));
  });
  it('الواجهات: الزر الثالث للخبير والإدارة، و«مطلوب تعديله قبل» للمشارك بلا معرّف ولا صاحب فعل', () => {
    // القرار الثالث في مكوّن القرار الواحد، ويظهر بإعداد البرنامج وحده ولا بعد استنفاد التحسين
    const form = read('shared/ui/DecisionForm.jsx');
    expect(form).toMatch(/const canRequest = !!changeRequest\?\.enabled && !exceptional;/);
    expect(form).toMatch(/data-testid=\{k === 'request' \? 'decision-request'/);
    expect(read('leaders-app/src/screens/CapstoneReview.jsx')).toMatch(/changeRequest=\{x\.changeRequest\}/);
    expect(read('admin-app/src/screens/Capstones.jsx')).toMatch(/changeRequest=\{d\.change_request\?\.enabled === true \? d\.change_request : null\}/);
    const card = read('leaders-app/src/screens/Capstone.jsx');
    const body = card.slice(card.indexOf('export function ChangeRequestCard'), card.indexOf('export function DocJourneyCard'));
    expect(body).toMatch(/dueLineAr\(dateAr\(r\.due_date\)\)/);
    expect(body).not.toMatch(/r\.id|r\.by|r\.source|version/);
    // تعليمات واحدة: الطلب مكان تذييل بطاقة الملاحظات العام، وما خارجه لا يُقترح فتحه، والملخص خارجه لا يُحفظ
    expect(card).toMatch(/d\.change_request && <ChangeRequestCard inline/);
    expect(card).toMatch(/<TaskList tasks=\{d\.tasks\} sections=\{openSecs\}/);
    expect(card).toMatch(/!x\.chapter\?\.outside/);
    // الملخص فصل بالحفظ التلقائي (المرحلة 2): خارج الطلب يُقرأ ولا يُحفظ
    expect(card).toMatch(/<SummaryChapter[^>]*locked=\{summaryLocked\}/);
    expect(read('leaders-app/src/screens/SummaryChapter.jsx')).toMatch(/const can = editable && !locked;[\s\S]*disabled=\{!can\}/);
    const map = read('leaders-app/src/screens/InitiativeMap.jsx');
    expect(map).toMatch(/x\.outside \? CHANGE_REQUEST_AR\.locked/);
    // سؤال التأكيد من مكوّن القرار الواحد، وجولة ما بعد الراعي من نوع الإعادة الذي يحسمه الخادم (round.kind)
    expect(read('shared/ui/DecisionForm.jsx')).toMatch(/sponsorRound \? CHANGE_REQUEST_AR\.confirmSponsor : CHANGE_REQUEST_AR\.confirm/);
    expect(read('admin-app/src/screens/Capstones.jsx')).toMatch(/const round = \{ kind, revisions: c\.revisions \|\| 0, max: d\.max_revisions \};/);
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
    expect(SQL).toContain(`decision in (${list(ASSESSMENT_DECISIONS.filter((k) => !['suggest', 'opinion', 'final_keep', 'final_adjust', 'panel_close', 'override', 'panel_summary'].includes(k)))})`);
    const code = SQL.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n');
    expect(code).not.toMatch(/\b(drop table|delete from|truncate|update leaders\.)/i);
  });
  it('على البنية المرجعية: طلب مفتوح واحد، والطلب لا يُعدَّل بعد إنشائه ولا يُعاد فتحه، ومحجوب عن العملاء، ويُحذف مع المشارك', async () => {
    const db = new PGlite();
    await db.exec(SUPABASE);
    await db.exec(read('supabase/schema/baseline.sql'));
    await db.exec(read('supabase/migrations/20261204100000_leaders_capstone_assessments.sql'));
    await db.exec(read('supabase/migrations/20261204100100_leaders_capstone_baseline.sql'));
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
  it('دمج الحسابين وفكه ينقلان سجل التقييمات والطلب كما هما، وحذف النسخة يفرغ رابط الطلب بها', async () => {
    const db = new PGlite();
    await db.exec(SUPABASE);
    await db.exec(read('supabase/schema/baseline.sql'));
    await db.exec(read('supabase/migrations/20261204100000_leaders_capstone_assessments.sql'));
    await db.exec(read('supabase/migrations/20261204100100_leaders_capstone_baseline.sql'));
    await db.exec(SQL);
    const K = '00000000-0000-4000-8000-00000000000a';
    const D = '00000000-0000-4000-8000-00000000000b';
    const V = '00000000-0000-4000-8000-0000000000c1';
    const V2 = '00000000-0000-4000-8000-0000000000c2';
    await db.query(`insert into leaders.participants (id, email, full_name) values ($1, 'keep@example.sa', 'قائد'), ($2, 'dup@example.sa', 'قائد')`, [K, D]);
    await db.query(`insert into leaders.capstone_assessments (participant_id, kind, decision, rubric_fingerprint, scale) values ($1, 'expert', 'request', 'X', '1:linear')`, [D]);
    await db.query(`insert into leaders.capstone_change_requests (participant_id, scope, chapters, reason, due_date, source) values ($1, 'chapters', '{raid}', 'وضّح المالك', '2027-01-01', 'expert')`, [D]);
    const owner = async (t) => (await db.query(`select participant_id p from leaders.${t}`)).rows.map((r) => r.p);
    // ما سوى participant_id يبقى مردودًا
    await expect(db.query(`update leaders.capstone_assessments set decision = 'accept'`)).rejects.toThrow(/لا يُعدَّل/);
    await expect(db.query(`update leaders.capstone_change_requests set participant_id = $1, reason = 'غيره'`, [K])).rejects.toThrow(/لا يُعدَّل/);
    const { rows: [m] } = await db.query(`select leaders.merge_participants($1, $2, 't') mid`, [K, D]);
    expect(await owner('capstone_assessments')).toEqual([K]);
    expect(await owner('capstone_change_requests')).toEqual([K]);
    await db.query(`select leaders.unmerge_participants($1, 'system', 't')`, [m.mid]);
    expect(await owner('capstone_assessments')).toEqual([D]);
    expect(await owner('capstone_change_requests')).toEqual([D]);
    // on delete set null يأخذ أثره في الطلب المفتوح والمغلق، ولا يُربط الطلب بنسخة أخرى
    await db.query(`insert into leaders.capstone_versions (id, participant_id, version, kind, snapshot) values ($1, $3, 1, 'submit', '{}'), ($2, $3, 2, 'submit', '{}')`, [V, V2, D]);
    await expect(db.query(`update leaders.capstone_change_requests set version_id = $1`, [V])).rejects.toThrow(/لا يُعدَّل/);
    await db.query(`delete from leaders.capstone_change_requests`);
    await db.query(`insert into leaders.capstone_change_requests (participant_id, scope, chapters, reason, due_date, source, version_id) values ($1, 'chapters', '{raid}', 'وضّح المالك', '2027-01-01', 'expert', $2)`, [D, V]);
    await db.query(`update leaders.capstone_change_requests set status = 'closed', closed_at = now(), close_version_id = $1`, [V2]);
    await expect(db.query(`update leaders.capstone_change_requests set close_version_id = $1`, [V])).rejects.toThrow(/لا يُعاد فتحه/);
    await db.query('delete from leaders.capstone_versions where id = $1', [V]);
    await db.query('delete from leaders.capstone_versions where id = $1', [V2]);
    const { rows: [r] } = await db.query('select version_id, close_version_id, status from leaders.capstone_change_requests');
    expect(r).toEqual({ version_id: null, close_version_id: null, status: 'closed' });
  }, 60000);
});
